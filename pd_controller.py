"""
pd_controller.py — Station-Keeping PD Controller (RTN Frame)
=============================================================
National Space Hackathon 2026 — Satellite Constellation Manager

Provides:
    eci_to_rtn_matrix(pos, vel) — build the RTN rotation matrix
    compute_station_keeping_dv(current_state, target_state, kp, kd) — PD control law
"""

import numpy as np

# ──────────────────────────────────────────────────────────────
# Constants
# ──────────────────────────────────────────────────────────────
DEADBAND_M = 100.0       # ignore position errors < 100 m  (0.1 km)
DEADBAND_KM = DEADBAND_M / 1000.0

# Default PD gains — tuned for a 10 km station-keeping box (units: 1/s, 1)
DEFAULT_KP = 2.0e-6      # proportional gain  (Δv/km → km/s per km error)
DEFAULT_KD = 1.0e-3      # derivative gain     (Δv/km/s → km/s per km/s error)


# ──────────────────────────────────────────────────────────────
# RTN frame construction
# ──────────────────────────────────────────────────────────────
def eci_to_rtn_matrix(pos: np.ndarray, vel: np.ndarray) -> np.ndarray:
    """
    Build the 3×3 rotation matrix from ECI to the RTN (Hill) frame
    of the orbit defined by *pos* and *vel*.

    RTN axes
    --------
        R̂ = r / |r|                    — Radial (outward)
        N̂ = (r × v) / |r × v|          — Normal (orbit-normal)
        T̂ = N̂ × R̂                      — Transverse (along-track in the orbit plane)

    The rows of the returned matrix are [R̂, T̂, N̂], so that:
        v_RTN = M @ v_ECI
    """
    r_hat = pos / np.linalg.norm(pos)
    h = np.cross(pos, vel)
    n_hat = h / np.linalg.norm(h)
    t_hat = np.cross(n_hat, r_hat)

    return np.array([r_hat, t_hat, n_hat])  # rows = RTN unit vectors


def transform_to_rtn(reference_pos: np.ndarray,
                     reference_vel: np.ndarray,
                     point_pos: np.ndarray,
                     point_vel: np.ndarray):
    """
    Express *point* position and velocity in the RTN frame of *reference*.

    Returns
    -------
    pos_rtn : (3,) — position in RTN (km)
    vel_rtn : (3,) — velocity in RTN (km/s)
    """
    M = eci_to_rtn_matrix(reference_pos, reference_vel)
    return M @ point_pos, M @ point_vel


# ──────────────────────────────────────────────────────────────
# PD controller
# ──────────────────────────────────────────────────────────────
def compute_station_keeping_dv(
    current_state_eci: np.ndarray,
    target_state_eci: np.ndarray,
    kp: float = DEFAULT_KP,
    kd: float = DEFAULT_KD,
) -> np.ndarray:
    """
    Proportional-Derivative station-keeping controller.

    Parameters
    ----------
    current_state_eci : (6,) — [x, y, z, vx, vy, vz] current satellite (km, km/s)
    target_state_eci  : (6,) — [x, y, z, vx, vy, vz] assigned slot     (km, km/s)
    kp                : float — proportional gain
    kd                : float — derivative gain

    Returns
    -------
    dv_rtn : (3,) — [Δv_R, Δv_T, Δv_N] in km/s

    Control Law
    -----------
        e   = r_current − r_target          (position error in RTN)
        ė   = v_current − v_target          (velocity error in RTN)
        Δv  = −Kp · e  − Kd · ė            (negative feedback)

    If |e| < 100 m the controller outputs zero to prevent actuator jitter
    and save propellant.
    """
    r_cur = current_state_eci[:3]
    v_cur = current_state_eci[3:]
    r_tgt = target_state_eci[:3]
    v_tgt = target_state_eci[3:]

    # ── Transform both states into the target's RTN frame ──
    M = eci_to_rtn_matrix(r_tgt, v_tgt)

    # Position and velocity of the current satellite *relative* to the target
    e_pos_rtn = M @ (r_cur - r_tgt)     # position error in RTN (km)
    e_vel_rtn = M @ (v_cur - v_tgt)     # velocity error in RTN (km/s)

    # ── Deadband — ignore sub-100 m errors (prevents jitter) ──
    if np.linalg.norm(e_pos_rtn) < DEADBAND_KM:
        return np.zeros(3)

    # ── PD control law ──
    dv_rtn = -kp * e_pos_rtn - kd * e_vel_rtn

    return dv_rtn


# ──────────────────────────────────────────────────────────────
# Self-test
# ──────────────────────────────────────────────────────────────
if __name__ == "__main__":
    # --- Scenario: satellite perfectly on target → Δv must be zero ---
    LEO_R = 6771.0   # km  (400 km altitude circular orbit)
    V_CIRC = 7.669   # km/s  (approx circular velocity)

    target = np.array([LEO_R, 0.0, 0.0, 0.0, V_CIRC, 0.0])
    current = target.copy()
    dv = compute_station_keeping_dv(current, target)
    assert np.allclose(dv, 0.0), f"On-target satellite should produce zero Δv, got {dv}"

    # --- Scenario: 50 m offset (below deadband) → still zero ---
    current_small = target.copy()
    current_small[0] += 0.05  # 50 m radial offset
    dv_small = compute_station_keeping_dv(current_small, target)
    assert np.allclose(dv_small, 0.0), f"Below-deadband offset should produce zero Δv, got {dv_small}"

    # --- Scenario: 5 km radial offset (above deadband) → non-zero Δv ---
    current_large = target.copy()
    current_large[0] += 5.0   # 5 km radial offset
    dv_large = compute_station_keeping_dv(current_large, target)
    assert np.linalg.norm(dv_large) > 0, "5 km offset should produce a Δv"
    # Δv should be directed to *reduce* the error (opposite sign on R)
    assert dv_large[0] < 0, "Radial Δv should be negative to push satellite inward"

    # --- RTN matrix must be orthogonal ---
    M = eci_to_rtn_matrix(target[:3], target[3:])
    assert np.allclose(M @ M.T, np.eye(3), atol=1e-12), "RTN matrix must be orthogonal"

    print("pd_controller.py -- All tests passed.")
