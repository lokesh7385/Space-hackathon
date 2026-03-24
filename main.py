"""
main.py -- Master Orchestrator v2
====================================
National Space Hackathon 2026 -- Satellite Constellation Manager

Integrates all modules into a single simulation loop with:
    * RK4 + J2 orbital propagation
    * KD-Tree conjunction detection (scipy)
    * Blackout-aware ground-station visibility
    * PD station-keeping controller
    * Mass-aware propulsion with fuel tracking
    * Emergency collision evasion
    * ManeuverManager burn execution (10s latency, 600s cooldown)
    * Concurrent FastAPI server with POST endpoints for grading
"""

from __future__ import annotations

import csv
import threading
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

try:
    from scipy.spatial import cKDTree
except ImportError:
    cKDTree = None
    print("[WARN] scipy not installed -- falling back to brute-force conjunction detection")

# -- Project Modules --
from earth_rotation import J2000_EPOCH, geodetic_to_ecef
from ground_station import (
    load_ground_stations,
    get_connectivity_map,
    is_in_blackout,
)
from pd_controller import compute_station_keeping_dv, eci_to_rtn_matrix
from maneuver_manager import ManeuverManager, ERR_OK
from collision_evasion import plan_emergency_evasion, CONJUNCTION_THRESHOLD_KM
from propulsion import apply_maneuver_with_fuel, FuelExhaustionError
from visualization import app as fastapi_app, set_shared_state, get_dt

# -- CORS (allow Vercel frontend to call Render backend) --
from fastapi.middleware.cors import CORSMiddleware
fastapi_app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # tighten to your Vercel URL in production
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------
# Constants
# ---------------------------------------------------------------
MU_EARTH = 398600.4418            # km^3/s^2
EARTH_RADIUS_KM = 6378.137        # exact NSH rubric
J2 = 1.08262668e-3                # exact NSH rubric
CONJUNCTION_RADIUS_KM = 0.100     # 100 meters exact threshold
EVASION_LOOKAHEAD_S = 900.0       # 15 minutes
STATUS_INTERVAL_S = 10.0          # print status every 10 sim-seconds
DEFAULT_SAT_MASS_KG = 500.0       # initial mass per satellite (kg)
DEFAULT_ISP = 3000.0              # specific impulse (s)
G0_KM_S2 = 9.80665e-3            # g0 in km/s^2


# ---------------------------------------------------------------
# RK4 + J2 Propagator
# ---------------------------------------------------------------
def _acceleration(r: np.ndarray) -> np.ndarray:
    """
    Gravitational acceleration with J2 perturbation.

    Two-body:
        a_2body = -mu / |r|^3 * r

    J2 perturbation (in ECI, spherical harmonic approximation):
        a_J2 = (3/2) * J2 * mu * R_E^2 / |r|^5 *
               [ (5*z^2/|r|^2 - 1)*x,
                 (5*z^2/|r|^2 - 1)*y,
                 (5*z^2/|r|^2 - 3)*z ]
    """
    r_norm = np.linalg.norm(r)
    if r_norm == 0:
        return np.zeros(3)

    # Two-body
    a = -MU_EARTH / r_norm**3 * r

    # J2 perturbation
    x, y, z = r
    r2 = r_norm**2
    r5 = r_norm**5
    factor = 1.5 * J2 * MU_EARTH * EARTH_RADIUS_KM**2 / r5
    z2_over_r2 = z**2 / r2

    a[0] += factor * x * (5.0 * z2_over_r2 - 1.0)
    a[1] += factor * y * (5.0 * z2_over_r2 - 1.0)
    a[2] += factor * z * (5.0 * z2_over_r2 - 3.0)

    return a


def rk4_step(state: np.ndarray, dt: float) -> np.ndarray:
    """
    Advance a 6-element state vector [x,y,z,vx,vy,vz] by dt seconds
    using the classical 4th-order Runge-Kutta method with J2 perturbation.
    """
    def deriv(s):
        return np.concatenate([s[3:], _acceleration(s[:3])])

    k1 = deriv(state)
    k2 = deriv(state + 0.5 * dt * k1)
    k3 = deriv(state + 0.5 * dt * k2)
    k4 = deriv(state + dt * k3)

    return state + (dt / 6.0) * (k1 + 2 * k2 + 2 * k3 + k4)


# ──────────────────────────────────────────────────────────────────────
# Vectorized batch RK4 for N objects simultaneously (used by predict_24h)
# states shape: (N, 6)   Returns: (N, 6)
# ──────────────────────────────────────────────────────────────────────
def _acc_batch(r: np.ndarray) -> np.ndarray:
    """Vectorized J2 acceleration for r of shape (N, 3). Returns (N, 3)."""
    r_norm = np.linalg.norm(r, axis=1, keepdims=True)          # (N,1)
    r_norm = np.where(r_norm == 0, 1e-9, r_norm)               # guard
    r2 = r_norm ** 2
    r3 = r_norm ** 3
    r5 = r_norm ** 5
    a = -MU_EARTH / r3 * r                                      # two-body (N,3)
    z = r[:, 2:3]                                               # (N,1)
    z2_r2 = z ** 2 / r2
    factor = 1.5 * J2 * MU_EARTH * EARTH_RADIUS_KM**2 / r5     # (N,1)
    a[:, 0:1] += factor * r[:, 0:1] * (5.0 * z2_r2 - 1.0)
    a[:, 1:2] += factor * r[:, 1:2] * (5.0 * z2_r2 - 1.0)
    a[:, 2:3] += factor * z          * (5.0 * z2_r2 - 3.0)
    return a


def rk4_batch(states: np.ndarray, dt: float) -> np.ndarray:
    """
    Advance N objects by dt seconds. states: (N, 6), returns (N, 6).
    This is ~100× faster than calling rk4_step in a loop.
    """
    def deriv(s):                                   # s: (N,6)
        return np.hstack([s[:, 3:], _acc_batch(s[:, :3])])

    k1 = deriv(states)
    k2 = deriv(states + 0.5 * dt * k1)
    k3 = deriv(states + 0.5 * dt * k2)
    k4 = deriv(states + dt * k3)
    return states + (dt / 6.0) * (k1 + 2 * k2 + 2 * k3 + k4)


# ---------------------------------------------------------------
# Conjunction Detection (KD-Tree)
# ---------------------------------------------------------------
def detect_conjunctions(
    sat_positions: Dict[str, np.ndarray],
    debris_positions: Dict[str, np.ndarray],
    threshold_km: float = CONJUNCTION_RADIUS_KM,
) -> List[Tuple[str, str, float]]:
    """
    Find all (satellite, debris) pairs closer than threshold_km.
    Uses scipy.spatial.cKDTree for O(N log N) with 10,000+ debris.
    """
    if not sat_positions or not debris_positions:
        return []

    sat_ids = list(sat_positions.keys())
    debris_ids = list(debris_positions.keys())
    debris_pos_array = np.array([debris_positions[d][:3] for d in debris_ids])

    conjunctions = []

    if cKDTree is not None:
        tree = cKDTree(debris_pos_array)
        for i, sid1 in enumerate(sat_ids):
            spos1 = sat_positions[sid1][:3]
            # sat-to-debris
            indices = tree.query_ball_point(spos1, r=threshold_km)
            for idx in indices:
                dist = np.linalg.norm(spos1 - debris_pos_array[idx])
                conjunctions.append((sid1, debris_ids[idx], dist))
            
            # sat-to-sat intra-constellation collision
            for sid2 in sat_ids[i+1:]:
                spos2 = sat_positions[sid2][:3]
                dist_ss = np.linalg.norm(spos1 - spos2)
                if dist_ss < threshold_km:
                    conjunctions.append((sid1, sid2, dist_ss))
    else:
        for i, sid1 in enumerate(sat_ids):
            spos1 = sat_positions[sid1][:3]
            # sat-to-debris fallback
            diffs = debris_pos_array - spos1
            dists = np.linalg.norm(diffs, axis=1)
            close = np.where(dists < threshold_km)[0]
            for idx in close:
                conjunctions.append((sid1, debris_ids[idx], dists[idx]))

            # sat-to-sat intra-constellation fallback
            for sid2 in sat_ids[i+1:]:
                spos2 = sat_positions[sid2][:3]
                dist_ss = np.linalg.norm(spos1 - spos2)
                if dist_ss < threshold_km:
                    conjunctions.append((sid1, sid2, dist_ss))

    return conjunctions


# ---------------------------------------------------------------
# CSV loader for debris
# ---------------------------------------------------------------
def load_debris(path: str = "debris.csv") -> Dict[str, np.ndarray]:
    """Load debris -> dict of id -> (6,) state vector (km, km/s)."""
    objs = {}
    with open(path, newline="") as f:
        for row in csv.DictReader(f):
            did = row["ID"].strip()
            state = np.array([
                float(row["x"]), float(row["y"]), float(row["z"]),
                float(row["vx"]), float(row["vy"]), float(row["vz"]),
            ])
            objs[did] = state
    return objs


# ---------------------------------------------------------------
# Master Orchestrator v2
# ---------------------------------------------------------------
class MasterOrchestrator:
    """
    Central simulation engine integrating:
        - RK4 + J2 propagation
        - KD-Tree conjunction detection (100 m)
        - Blackout-aware visibility filter
        - PD station-keeping (10 km box)
        - Emergency collision evasion
        - Mass-aware propulsion (Tsiolkovsky)
        - ManeuverManager (10s latency, 600s cooldown)
    """

    def __init__(
        self,
        satellites: Dict[str, np.ndarray],
        debris: Dict[str, np.ndarray],
        ground_stations: Dict[str, dict],
        target_slots: Optional[Dict[str, np.ndarray]] = None,
        epoch: datetime = J2000_EPOCH,
        isp: float = DEFAULT_ISP,
    ):
        self.satellites = satellites
        self.debris = debris
        self.ground_stations = ground_stations
        self.target_slots = target_slots or {k: v.copy() for k, v in satellites.items()}

        self.epoch = epoch
        self.sim_time = 0.0
        self.maneuver_mgr = ManeuverManager(current_time=0.0)
        self.isp = isp

        # Fuel / mass tracking
        self.sat_mass: Dict[str, float] = {
            sid: DEFAULT_SAT_MASS_KG for sid in satellites
        }
        self.total_fuel_consumed_kg = 0.0
        self.collisions_prevented = 0

        # Bookkeeping
        self.active_conjunctions: List[Tuple[str, str, float]] = []
        self.connected_sats: Dict[str, List[str]] = {}
        self.blackout_sats: List[str] = []
        self._evading_sats: set = set()

    # -- Helpers -----------------------------------------------
    def _current_utc(self) -> datetime:
        return self.epoch + timedelta(seconds=self.sim_time)

    def _apply_burn(self, sat_id: str, dv_eci: np.ndarray):
        """
        Apply a delta-v to a satellite with mass-aware fuel tracking.
        Uses the propulsion module for Tsiolkovsky depletion.
        """
        # Convert ECI dv to RTN for propulsion module
        r = self.satellites[sat_id][:3]
        v = self.satellites[sat_id][3:]
        M = eci_to_rtn_matrix(r, v)
        dv_rtn = M @ dv_eci   # ECI -> RTN

        try:
            new_state, new_mass = apply_maneuver_with_fuel(
                self.satellites[sat_id],
                dv_rtn,
                self.sat_mass[sat_id],
                isp=self.isp,
                sat_id=sat_id,
            )
            fuel_used = self.sat_mass[sat_id] - new_mass
            self.satellites[sat_id] = new_state
            self.sat_mass[sat_id] = new_mass
            self.total_fuel_consumed_kg += fuel_used
        except FuelExhaustionError as e:
            # Log but don't crash -- satellite just can't maneuver
            print(f"[WARN] {e}")

    # -- The Tick -----------------------------------------------
    def run_simulation_step(self, dt: float):
        """
        Advance the simulation by dt seconds.

        Order of operations:
            1. Propagate all objects (RK4 + J2)
            2. Detect conjunctions (KD-Tree, 100 m)
            3. Visibility audit + blackout detection
            4. Station-keeping for connected, non-hazardous sats
            5. Emergency evasion for collision hazards with connectivity
            6. Execute queued burns from ManeuverManager
        """
        self.sim_time += dt
        self.maneuver_mgr.set_time(self.sim_time)
        utc_now = self._current_utc()

        # --- 1. PROPAGATE (RK4 + J2) ---
        for sid in self.satellites:
            self.satellites[sid] = rk4_step(self.satellites[sid], dt)
        for did in self.debris:
            self.debris[did] = rk4_step(self.debris[did], dt)
        for sid in self.target_slots:
            self.target_slots[sid] = rk4_step(self.target_slots[sid], dt)

        # --- 2. CONJUNCTION DETECTION (KD-Tree) ---
        self.active_conjunctions = detect_conjunctions(
            self.satellites, self.debris,
            threshold_km=CONJUNCTION_RADIUS_KM,
        )
        hazardous_sats = {conj[0] for conj in self.active_conjunctions}

        # --- 3. VISIBILITY AUDIT + BLACKOUT ---
        self.connected_sats = get_connectivity_map(
            self.satellites, self.ground_stations, utc_now,
        )
        self.blackout_sats = [
            sid for sid in self.satellites
            if sid not in self.connected_sats
        ]

        # --- 4. STATION-KEEPING (connected, non-hazardous only) ---
        for sid in self.satellites:
            # Skip if: hazardous, evading, or in blackout
            if sid in hazardous_sats or sid in self._evading_sats:
                continue
            if sid not in self.connected_sats:
                continue  # blackout -- can't receive commands

            dv_rtn = compute_station_keeping_dv(
                self.satellites[sid], self.target_slots[sid]
            )
            dv_mag = np.linalg.norm(dv_rtn)
            if dv_mag > 0:
                M = eci_to_rtn_matrix(
                    self.target_slots[sid][:3],
                    self.target_slots[sid][3:],
                )
                dv_eci = M.T @ dv_rtn
                exec_time = self.sim_time + 10.1
                self.maneuver_mgr.schedule_burn(sid, dv_eci, exec_time)

        # --- 5. EMERGENCY EVASION (hazardous + connected) ---
        for sid, did, dist in self.active_conjunctions:
            if sid in self._evading_sats:
                continue
            # Only schedule evasion if satellite has connectivity
            if sid not in self.connected_sats:
                continue  # in blackout -- can't command

            if did in self.debris:
                obj_state = self.debris[did]
            elif did in self.satellites:
                obj_state = self.satellites[did]
            else:
                continue

            rel_vel = np.linalg.norm(
                self.satellites[sid][3:] - obj_state[3:]
            )
            ttc = dist / rel_vel if rel_vel > 0 else float("inf")

            if ttc < EVASION_LOOKAHEAD_S:
                result = plan_emergency_evasion(
                    self.satellites[sid],
                    obj_state,
                    ttc,
                    self.maneuver_mgr,
                    sat_id=sid,
                )
                if result is not None:
                    self._evading_sats.add(sid)
                    self.collisions_prevented += 1

        # --- 6. EXECUTE QUEUED BURNS ---
        applied = self.maneuver_mgr.apply_queued_burns(self.sim_time)
        for sid, dv_eci in applied:
            self._apply_burn(sid, dv_eci)
            self._evading_sats.discard(sid)

        # --- Push data to visualization server ---
        set_shared_state(self.satellites, self.debris, self.sim_time)

    # -- Status Report -----------------------------------------
    def print_status(self):
        n_conj = len(self.active_conjunctions)
        n_conn = len(self.connected_sats)
        n_black = len(self.blackout_sats)
        fuel = self.total_fuel_consumed_kg
        prevented = self.collisions_prevented
        print(
            f"[t={self.sim_time:>10.1f}s]  "
            f"Conjunctions: {n_conj}  |  "
            f"Connected: {n_conn}  |  "
            f"Blackout: {n_black}  |  "
            f"Evasions: {prevented}  |  "
            f"Fuel: {fuel:.4f} kg"
        )

    def get_state_snapshot(self) -> dict:
        """Return full simulation state as a JSON-serializable dict."""
        return {
            "sim_time": self.sim_time,
            "satellites": {
                sid: {
                    "state_eci": s.tolist(),
                    "mass_kg": self.sat_mass.get(sid, 500.0),
                    "fuel_pct": max(0.0, (self.sat_mass.get(sid, 500.0) - 50.0) / 450.0),
                    "velocity_kms": float(np.linalg.norm(s[3:])), 
                    "connected": sid in self.connected_sats,
                    "blackout": sid in self.blackout_sats,
                }
                for sid, s in self.satellites.items()
            },
            "debris_count": len(self.debris),
            "active_conjunctions": [
                {"sat_id": s, "debris_id": d, "distance_km": dist}
                for s, d, dist in self.active_conjunctions
            ],
            "total_fuel_consumed_kg": self.total_fuel_consumed_kg,
            "collisions_prevented": self.collisions_prevented,
        }


# ---------------------------------------------------------------
# Default constellation generator
# ---------------------------------------------------------------
def create_default_constellation(n: int = 50) -> Dict[str, np.ndarray]:
    """Create n satellites in a Walker-delta pattern at ~500 km altitude."""
    sats = {}
    r = EARTH_RADIUS_KM + 500.0
    v = np.sqrt(MU_EARTH / r)
    for i in range(n):
        theta = 2.0 * np.pi * i / n
        inc = 0.1 * np.sin(2 * np.pi * i / n)
        x = r * np.cos(theta)
        y = r * np.sin(theta)
        z = r * inc
        vx = -v * np.sin(theta)
        vy = v * np.cos(theta)
        vz = 0.0
        sats[f"SAT-{i+1:03d}"] = np.array([x, y, z, vx, vy, vz])
    return sats


# ---------------------------------------------------------------
# Global orchestrator instance (shared with FastAPI)
# ---------------------------------------------------------------
_orchestrator: Optional[MasterOrchestrator] = None


def get_orchestrator() -> MasterOrchestrator:
    global _orchestrator
    if _orchestrator is None:
        raise RuntimeError("Orchestrator not initialised")
    return _orchestrator


# ---------------------------------------------------------------
# FastAPI Endpoints (POST /telemetry, /maneuver/schedule, /simulate/step)
# ---------------------------------------------------------------
from fastapi import HTTPException
from pydantic import BaseModel


class ManeuverRequest(BaseModel):
    sat_id: str
    dv_vector: List[float]       # [dvx, dvy, dvz] in km/s (ECI)
    execution_time: float        # sim-time seconds


class SimulateStepRequest(BaseModel):
    dt: float = 10.0             # seconds


@fastapi_app.post("/telemetry")
async def telemetry():
    """Return full state snapshot of the simulation."""
    orch = get_orchestrator()
    return orch.get_state_snapshot()


@fastapi_app.post("/maneuver/schedule")
async def schedule_maneuver(req: ManeuverRequest):
    """Schedule a maneuver burn via the ManeuverManager."""
    orch = get_orchestrator()

    # Blackout check
    if is_in_blackout(req.sat_id, orch.satellites,
                      orch.ground_stations, orch._current_utc()):
        raise HTTPException(
            status_code=409,
            detail=f"{req.sat_id} is in communication blackout"
        )

    dv = np.array(req.dv_vector)
    code = orch.maneuver_mgr.schedule_burn(
        req.sat_id, dv, req.execution_time
    )
    if code != ERR_OK:
        error_map = {1: "ERR_LATENCY", 2: "ERR_COOLDOWN", 3: "ERR_ALREADY_QUEUED"}
        raise HTTPException(
            status_code=400,
            detail=f"Scheduling failed: {error_map.get(code, code)}"
        )
    return {"status": "scheduled", "sat_id": req.sat_id,
            "execution_time": req.execution_time}


@fastapi_app.post("/simulate/step")
async def simulate_step(req: SimulateStepRequest):
    """
    Trigger one tick of the MasterOrchestrator and return the
    updated state of all objects as JSON.
    """
    orch = get_orchestrator()
    orch.run_simulation_step(req.dt)
    return orch.get_state_snapshot()


@fastapi_app.get("/api/predict/24h")
async def predict_24h():
    """
    Predict all conjunctions within 24 hours using vectorized NumPy batch
    propagation. Runs in a thread to keep the server event loop alive.

    - 288 time steps × 300 s resolution  (vs. old 1440 × 60 s)
    - All 10,000+ debris propagated in one NumPy call per step
    - Returns top 500 conjunctions sorted by time-to-event
    """
    orch = get_orchestrator()

    def _compute():
        LOOKAHEAD_S  = 86400.0   # 24 hours
        SCAN_DT      = 300.0     # 5-minute resolution → 288 steps
        THRESHOLD_KM = CONJUNCTION_RADIUS_KM  # 0.100 km

        # ── Build state matrices from live snapshots ──────────────────
        sat_ids  = list(orch.satellites.keys())
        deb_ids  = list(orch.debris.keys())
        sat_arr  = np.array([orch.satellites[s].copy() for s in sat_ids])  # (50, 6)
        deb_arr  = np.array([orch.debris[d].copy()     for d in deb_ids])  # (N,  6)

        predicted: list = []
        t = 0.0

        while t < LOOKAHEAD_S:
            # ── One batch RK4 step for all objects ────────────────────
            sat_arr = rk4_batch(sat_arr, SCAN_DT)
            deb_arr = rk4_batch(deb_arr, SCAN_DT)
            t += SCAN_DT

            sat_pos = sat_arr[:, :3]   # (50, 3)
            deb_pos = deb_arr[:, :3]   # (N,  3)

            # ── KD-Tree Sat ↔ Debris ─────────────────────────────────
            if cKDTree and len(deb_ids):
                tree = cKDTree(deb_pos)
                for si, sid in enumerate(sat_ids):
                    idxs = tree.query_ball_point(sat_pos[si], r=THRESHOLD_KM)
                    for i in idxs:
                        dist = float(np.linalg.norm(sat_pos[si] - deb_pos[i]))
                        predicted.append({
                            "time_s":      round(t, 1),
                            "sat_id":      sid,
                            "object_id":   deb_ids[i],
                            "distance_km": round(dist, 6),
                            "type":        "SAT-DEBRIS",
                        })

            # ── Sat ↔ Sat (O(N^2) but only 50 sats) ─────────────────
            for i in range(len(sat_ids)):
                for j in range(i + 1, len(sat_ids)):
                    d_ss = float(np.linalg.norm(sat_pos[i] - sat_pos[j]))
                    if d_ss < THRESHOLD_KM:
                        predicted.append({
                            "time_s":      round(t, 1),
                            "sat_id":      sat_ids[i],
                            "object_id":   sat_ids[j],
                            "distance_km": round(d_ss, 6),
                            "type":        "SAT-SAT",
                        })

            # Early exit if list is already large
            if len(predicted) >= 2000:
                break

        predicted.sort(key=lambda x: x["time_s"])
        return {
            "lookahead_s":              LOOKAHEAD_S,
            "scan_resolution_s":        SCAN_DT,
            "conjunction_threshold_km": THRESHOLD_KM,
            "predicted_conjunctions":   predicted[:500],
            "total_found":              len(predicted),
        }

    import asyncio
    return await asyncio.to_thread(_compute)


import os
from fastapi.staticfiles import StaticFiles

frontend_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "frontend", "out")
if os.path.exists(frontend_path):
    fastapi_app.mount("/", StaticFiles(directory=frontend_path, html=True), name="frontend")
else:
    print(f"[WARN] Next.js frontend build not found at {frontend_path}. Run 'npm run build' inside frontend/")


# ---------------------------------------------------------------
# FastAPI server in background thread
# ---------------------------------------------------------------
def _start_fastapi_server(host: str = "0.0.0.0", port: int = 8000):
    """Run uvicorn in a daemon thread."""
    import uvicorn
    uvicorn.run(fastapi_app, host=host, port=port, log_level="warning")


# ---------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------
def main():
    global _orchestrator

    print("=" * 72)
    print("  NSH 2026 -- Satellite Constellation Manager v2")
    print("  Master Orchestrator (J2 + Blackout + Propulsion)")
    print("=" * 72)

    # -- Load data --
    print("\n[INIT] Loading ground stations...")
    ground_stations = load_ground_stations("ground_stations.csv")
    print(f"       {len(ground_stations)} ground stations loaded.")

    print("[INIT] Loading debris catalogue...")
    debris = load_debris("debris.csv")
    print(f"       {len(debris)} debris objects loaded.")

    print("[INIT] Generating satellite constellation...")
    satellites = create_default_constellation(50)
    print(f"       {len(satellites)} satellites created.\n")

    # -- Orchestrator --
    _orchestrator = MasterOrchestrator(
        satellites=satellites,
        debris=debris,
        ground_stations=ground_stations,
        epoch=J2000_EPOCH,
    )

    # -- Start FastAPI in background --
    print("[API]  Starting server on http://0.0.0.0:8000 ...")
    print("       POST /telemetry          -- full state snapshot")
    print("       POST /maneuver/schedule   -- schedule a burn")
    print("       POST /simulate/step       -- advance simulation")
    print("       GET  /api/visualization/snapshot -- binary Float32")
    print("       GET  /                    -- Three.js frontend\n")

    api_thread = threading.Thread(
        target=_start_fastapi_server,
        kwargs={"host": "0.0.0.0", "port": 8000},
        daemon=True,
    )
    api_thread.start()

    # -- Simulation loop --
    print("[SIM]  Entering simulation loop (dt=10s, Ctrl+C to stop)\n")
    last_status_time = 0.0
    try:
        while True:
            dt = get_dt()
            _orchestrator.run_simulation_step(dt)

            if _orchestrator.sim_time - last_status_time >= STATUS_INTERVAL_S:
                _orchestrator.print_status()
                last_status_time = _orchestrator.sim_time

            time.sleep(0.05)  # 20 FPS backend tick. With dt=5.0 gives 100x sim acceleration

    except KeyboardInterrupt:
        print(f"\n[DONE] Simulation stopped at t = {_orchestrator.sim_time:.1f} s")
        _orchestrator.print_status()


if __name__ == "__main__":
    main()
