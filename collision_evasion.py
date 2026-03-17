"""
collision_evasion.py — Emergency Collision Evasion Logic
========================================================
National Space Hackathon 2026 — Satellite Constellation Manager

Provides:
    plan_emergency_evasion(sat_state, debris_state, time_to_collision, mgr)
        → returns (evasion_burn, recovery_burn) or None if constraints block it
"""

import numpy as np
from typing import Optional, Tuple

from pd_controller import eci_to_rtn_matrix
from maneuver_manager import ManeuverManager, ERR_OK

# ──────────────────────────────────────────────────────────────
# Constants
# ──────────────────────────────────────────────────────────────
MU_EARTH = 398600.4418       # km³/s²  (Earth gravitational parameter)
SAFE_MISS_KM = 0.200         # 200 m  target miss distance (km)
CONJUNCTION_THRESHOLD_KM = 0.100   # 100 m  (conjunction alarm radius)
MAX_TTC_S = 900.0            # 15 minutes — evasion window


def _orbital_period(r_km: float) -> float:
    """Approximate orbital period (s) for a circular orbit at radius r."""
    return 2.0 * np.pi * np.sqrt(r_km ** 3 / MU_EARTH)


# ──────────────────────────────────────────────────────────────
# Evasion planner
# ──────────────────────────────────────────────────────────────
def plan_emergency_evasion(
    sat_state: np.ndarray,
    debris_state: np.ndarray,
    time_to_collision: float,
    manager: ManeuverManager,
    sat_id: str = "SAT-01",
) -> Optional[Tuple[dict, dict]]:
    """
    Compute an emergency out-of-plane evasion + recovery burn pair.

    Parameters
    ----------
    sat_state         : (6,) — [x,y,z,vx,vy,vz] satellite ECI (km, km/s)
    debris_state      : (6,) — [x,y,z,vx,vy,vz] debris   ECI (km, km/s)
    time_to_collision : float — seconds until predicted closest approach
    manager           : ManeuverManager — for constraint checks
    sat_id            : str — satellite identifier

    Returns
    -------
    tuple(evasion_burn_dict, recovery_burn_dict)  on success
    None  if constraints prevent scheduling

    Strategy — Normal (out-of-plane) Δv
    ------------------------------------
    A Normal burn rotates the orbital plane, maximising the
    cross-track separation at the conjunction point while leaving
    the in-plane trajectory (and thus timing) nearly unchanged.

    Minimum Δv Calculation
    ----------------------
    We approximate the relative geometry as rectilinear near the
    conjunction.  The cross-track distance accumulated by a Normal
    impulse Δv_N over a time Δt (assuming small Δv) is roughly:

        miss_cross ≈ Δv_N × Δt

    We want miss_cross = SAFE_MISS_KM, so:

        Δv_N_min = SAFE_MISS_KM / time_to_collision

    Recovery burn
    -------------
    Half an orbital period later (~180° of true anomaly) we apply
    an equal and opposite Normal burn to cancel the plane change
    and drift back toward the station-keeping box.
    """

    # ── Guard: only act if collision is within 15 minutes ──
    if time_to_collision <= 0 or time_to_collision > MAX_TTC_S:
        return None

    r_sat = sat_state[:3]
    v_sat = sat_state[3:]

    # ── Build the RTN frame of the satellite ──
    M_rtn = eci_to_rtn_matrix(r_sat, v_sat)
    n_hat_eci = M_rtn[2]    # Normal unit vector in ECI

    # ── Minimum Δv to achieve 200 m miss distance ──
    dv_magnitude = SAFE_MISS_KM / time_to_collision     # km/s
    dv_evasion_eci = dv_magnitude * n_hat_eci            # Normal direction

    # RTN representation: purely Normal
    dv_evasion_rtn = np.array([0.0, 0.0, dv_magnitude])

    # ── Timing ──
    t_now = manager.current_time
    t_evade = t_now + max(10.1, time_to_collision * 0.1)  # ASAP but after latency

    # ── Recovery burn: ~half period later ──
    r_mag = np.linalg.norm(r_sat)
    half_period = _orbital_period(r_mag) / 2.0
    t_recover = t_evade + half_period

    # ── Check constraints via ManeuverManager ──
    code_evade = manager.schedule_burn(sat_id, dv_evasion_eci, t_evade)
    if code_evade != ERR_OK:
        return None

    # Recovery burn (opposite)
    dv_recovery_eci = -dv_evasion_eci
    code_recover = manager.schedule_burn(sat_id, dv_recovery_eci, t_recover)
    if code_recover != ERR_OK:
        # Evade is already queued — this is acceptable; recovery will be
        # rescheduled on the next tick once cooldown clears.
        pass

    evasion = {
        "sat_id": sat_id,
        "dv_eci": dv_evasion_eci,
        "dv_rtn": dv_evasion_rtn,
        "execution_time": t_evade,
        "dv_magnitude_m_s": dv_magnitude * 1000.0,
    }
    recovery = {
        "sat_id": sat_id,
        "dv_eci": dv_recovery_eci,
        "dv_rtn": np.array([0.0, 0.0, -dv_magnitude]),
        "execution_time": t_recover,
        "dv_magnitude_m_s": dv_magnitude * 1000.0,
    }

    return evasion, recovery


# ──────────────────────────────────────────────────────────────
# Self-test
# ──────────────────────────────────────────────────────────────
if __name__ == "__main__":
    from maneuver_manager import ManeuverManager

    LEO_R = 6771.0
    V_CIRC = 7.669
    sat = np.array([LEO_R, 0.0, 0.0, 0.0, V_CIRC, 0.0])
    debris = np.array([LEO_R + 0.05, 0.0, 0.0, 0.0, V_CIRC, 0.0])  # 50 m away

    mgr = ManeuverManager(current_time=0.0)

    # TTC = 300 s (5 minutes) — should succeed
    result = plan_emergency_evasion(sat, debris, 300.0, mgr, sat_id="SAT-01")
    assert result is not None, "Evasion should have been planned"
    evade, recover = result
    assert evade["dv_magnitude_m_s"] > 0, "Must have a non-zero evasion Δv"
    # Δv ≈ 0.2 km / 300 s = 0.000667 km/s = 0.667 m/s
    expected_dv = (SAFE_MISS_KM / 300.0) * 1000.0
    assert abs(evade["dv_magnitude_m_s"] - expected_dv) < 0.01, \
        f"Δv mismatch: {evade['dv_magnitude_m_s']:.4f} vs {expected_dv:.4f}"

    # TTC > 15 min — should return None
    result2 = plan_emergency_evasion(sat, debris, 1000.0, mgr, sat_id="SAT-02")
    assert result2 is None, "TTC > 15 min should not trigger evasion"

    print("collision_evasion.py -- All tests passed.")
