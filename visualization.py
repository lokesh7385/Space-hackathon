"""
visualization.py — High-Performance Visualization Serializer
==============================================================
National Space Hackathon 2026 — Satellite Constellation Manager

FastAPI app serving a binary Float32 snapshot of satellites + nearby debris
for the WebGL frontend.
"""

import os
import numpy as np
from typing import List, Tuple
from fastapi import FastAPI, Query
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

# ──────────────────────────────────────────────────────────────
# FastAPI App
# ──────────────────────────────────────────────────────────────
app = FastAPI(title="NSH 2026 — Orbital Visualization API")

# Allow CORS for frontend dev server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ──────────────────────────────────────────────────────────────
# Shared state — populated by the orchestrator at runtime
# ──────────────────────────────────────────────────────────────
_shared_state = {
    "satellites": {},    # sat_id → (6,) state vector
    "debris": {},        # debris_id → (6,) state vector
    "sim_time": 0.0,
    "dt": 10.0,          # exact NSH rubric timestep (seconds)
}


def set_shared_state(satellites: dict, debris: dict, sim_time: float):
    """Called by MasterOrchestrator to push fresh data."""
    _shared_state["satellites"] = satellites
    _shared_state["debris"] = debris
    _shared_state["sim_time"] = sim_time


def set_dt(dt: float):
    """Called by the /timewarp endpoint to adjust simulation speed."""
    _shared_state["dt"] = dt


def get_dt() -> float:
    return _shared_state["dt"]


# ──────────────────────────────────────────────────────────────
# Filtering & serialization helpers
# ──────────────────────────────────────────────────────────────
PROXIMITY_RADIUS_KM = 500.0


def _filter_debris_near_constellation(
    satellites: dict,
    debris: dict,
    radius_km: float = PROXIMITY_RADIUS_KM,
) -> List[Tuple[str, np.ndarray]]:
    """
    Return only debris objects within *radius_km* of at least one satellite.

    Uses fully vectorized numpy distance computation for performance
    with 10 000+ debris objects.
    """
    if not satellites or not debris:
        return []

    # Stack satellite positions (N_sat × 3)
    sat_positions = np.array([s[:3] for s in satellites.values()])

    debris_ids = list(debris.keys())
    debris_positions = np.array([debris[d][:3] for d in debris_ids])

    # Pairwise distance: (N_debris, N_sat)
    # Using broadcasting: diff shape (N_debris, N_sat, 3)
    diff = debris_positions[:, np.newaxis, :] - sat_positions[np.newaxis, :, :]
    dists = np.linalg.norm(diff, axis=2)      # (N_debris, N_sat)

    # Keep debris where min distance to any satellite < radius
    min_dists = dists.min(axis=1)              # (N_debris,)
    mask = min_dists < radius_km

    return [(debris_ids[i], debris[debris_ids[i]]) for i in np.where(mask)[0]]


import math

def build_snapshot_bytes(satellites: dict, debris: dict) -> bytes:
    """
    Serialize to a flattened Float32 array:
        [id1, lat1, lon1, alt1, id2, lat2, lon2, alt2, ...]

    Satellite IDs are encoded as negative floats (-1, -2, …) so the
    frontend can distinguish them from debris (positive IDs).
    """
    records = []
    EARTH_RADIUS_KM = 6371.0

    def get_lat_lon_alt(state):
        x, y, z = state[0], state[1], state[2]
        r = math.sqrt(x*x + y*y + z*z)
        if r == 0: return 0.0, 0.0, 0.0
        alt = r - EARTH_RADIUS_KM
        lat = math.asin(z / r) * (180 / math.pi)
        lon = math.atan2(y, x) * (180 / math.pi)
        return lat, lon, alt

    # Satellites — use negative ids
    for i, (sid, state) in enumerate(satellites.items(), start=1):
        lat, lon, alt = get_lat_lon_alt(state)
        records.extend([-float(i), lat, lon, alt])

    # All debris
    for did, state in debris.items():
        # debris ID might be string — hash to a positive float
        try:
            numeric_id = float(did)
        except (ValueError, TypeError):
            numeric_id = float(abs(hash(did)) % 1_000_000)
        lat, lon, alt = get_lat_lon_alt(state)
        records.extend([numeric_id, lat, lon, alt])

    arr = np.array(records, dtype=np.float32)
    return arr.tobytes()


# ──────────────────────────────────────────────────────────────
# Endpoints
# ──────────────────────────────────────────────────────────────
@app.get("/api/visualization/snapshot")
async def snapshot():
    """
    Return a binary Float32 array of all visible objects.

    Array structure (stride 4):
        [id, x, y, z, id, x, y, z, ...]

    Satellite IDs are negative; debris IDs are positive.
    """
    data = build_snapshot_bytes(
        _shared_state["satellites"],
        _shared_state["debris"],
    )
    return Response(
        content=data,
        media_type="application/octet-stream",
        headers={
            "X-Sim-Time": str(_shared_state["sim_time"]),
            "X-Object-Count": str(len(data) // 16),  # 4 floats × 4 bytes
        },
    )


@app.post("/api/timewarp")
async def timewarp(factor: float = Query(1.0, ge=0.1, le=100.0)):
    """
    Adjust the simulation time-step multiplier.

    factor=1 → real-time, factor=10 → 10× faster.
    """
    set_dt(factor)
    return {"status": "ok", "dt": factor}


@app.get("/api/status")
async def status():
    return {
        "sim_time": _shared_state["sim_time"],
        "dt": _shared_state["dt"],
        "num_satellites": len(_shared_state["satellites"]),
        "num_debris": len(_shared_state["debris"]),
    }


# ──────────────────────────────────────────────────────────────
# We now serve the NextJS Static export directly from main.py
# ──────────────────────────────────────────────────────────────
# ──────────────────────────────────────────────────────────────
# Self-test
# ──────────────────────────────────────────────────────────────
if __name__ == "__main__":
    # Small test: 2 satellites, 3 debris (1 nearby, 2 far)
    sats = {
        "SAT-01": np.array([7000.0, 0.0, 0.0, 0.0, 7.5, 0.0]),
        "SAT-02": np.array([0.0, 7000.0, 0.0, -7.5, 0.0, 0.0]),
    }
    debris = {
        "D-001": np.array([7100.0, 0.0, 0.0, 0.0, 7.4, 0.0]),    # ~100 km from SAT-01
        "D-002": np.array([20000.0, 0.0, 0.0, 0.0, 3.0, 0.0]),   # far away
        "D-003": np.array([0.0, 7200.0, 0.0, -7.4, 0.0, 0.0]),   # ~200 km from SAT-02
    }

    nearby = _filter_debris_near_constellation(sats, debris, radius_km=500.0)
    nearby_ids = {did for did, _ in nearby}
    assert "D-001" in nearby_ids, "D-001 should be nearby"
    assert "D-003" in nearby_ids, "D-003 should be nearby"
    assert "D-002" not in nearby_ids, "D-002 should be filtered out"

    raw = build_snapshot_bytes(sats, debris)
    arr = np.frombuffer(raw, dtype=np.float32)
    assert len(arr) % 4 == 0, "Array length must be a multiple of 4"
    # 2 sats + 2 nearby debris = 4 objects × 4 floats = 16 floats
    assert len(arr) == 16, f"Expected 16 floats, got {len(arr)}"

    print("visualization.py -- All tests passed.")
