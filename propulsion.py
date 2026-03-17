"""
propulsion.py -- Mass-Aware Propulsion & Fuel Depletion
========================================================
National Space Hackathon 2026 -- Satellite Constellation Manager

Provides:
    apply_maneuver_with_fuel(state_eci, dv_rtn, current_mass, isp)
        -> (new_state_eci, new_mass)
    FuelExhaustionError
"""

import numpy as np
from pd_controller import eci_to_rtn_matrix

# ---------------------------------------------------------------
# Constants
# ---------------------------------------------------------------
G0_M_S2 = 9.80665           # m/s^2  standard gravity
G0_KM_S2 = G0_M_S2 / 1000.0  # km/s^2
DEFAULT_ISP = 3000.0         # s  (high-efficiency electric / ion thruster)
DRY_MASS_FRACTION = 0.10     # 10 % of initial mass is structure (cannot be burned)


# ---------------------------------------------------------------
# Custom exception
# ---------------------------------------------------------------
class FuelExhaustionError(RuntimeError):
    """Raised when a requested Delta-v requires more fuel than available."""

    def __init__(self, sat_id: str, dv_requested_m_s: float,
                 dv_available_m_s: float, mass_kg: float):
        self.sat_id = sat_id
        self.dv_requested_m_s = dv_requested_m_s
        self.dv_available_m_s = dv_available_m_s
        self.mass_kg = mass_kg
        super().__init__(
            f"FuelExhaustionError [{sat_id}]: requested dv = "
            f"{dv_requested_m_s:.4f} m/s but only "
            f"{dv_available_m_s:.4f} m/s available "
            f"(mass = {mass_kg:.2f} kg)"
        )


def max_delta_v(current_mass_kg: float, isp: float = DEFAULT_ISP,
                dry_mass_fraction: float = DRY_MASS_FRACTION) -> float:
    """
    Maximum delta-v (km/s) available given current mass and Isp.

    Uses the Tsiolkovsky rocket equation:
        dv_max = Isp * g0 * ln(m_current / m_dry)

    where m_dry = dry_mass_fraction * m_initial.
    We approximate m_dry = dry_mass_fraction * current_mass for safety.
    """
    m_dry = dry_mass_fraction * current_mass_kg
    if current_mass_kg <= m_dry:
        return 0.0
    return isp * G0_KM_S2 * np.log(current_mass_kg / m_dry)


# ---------------------------------------------------------------
# Core function
# ---------------------------------------------------------------
def apply_maneuver_with_fuel(
    state_eci: np.ndarray,
    dv_rtn: np.ndarray,
    current_mass: float,
    isp: float = DEFAULT_ISP,
    sat_id: str = "UNKNOWN",
) -> tuple:
    """
    Apply a maneuver specified in RTN to the ECI state with fuel tracking.

    Parameters
    ----------
    state_eci    : (6,) -- [x, y, z, vx, vy, vz] in km and km/s
    dv_rtn       : (3,) -- [dv_R, dv_T, dv_N] in km/s
    current_mass : float -- current wet mass in kg
    isp          : float -- specific impulse in seconds (default 3000)
    sat_id       : str   -- satellite identifier (for error messages)

    Returns
    -------
    (new_state_eci, new_mass) : (ndarray(6,), float)

    Coordinate Transform
    --------------------
    1. Build the RTN rotation matrix M from the satellite's ECI pos & vel.
       Rows of M are [R_hat, T_hat, N_hat].
    2. Convert dv_rtn to ECI:  dv_eci = M^T @ dv_rtn
    3. Apply:  v_new = v_old + dv_eci

    Mass Depletion (Tsiolkovsky Rocket Equation)
    ---------------------------------------------
        m_final = m_initial * exp( -|dv| / (Isp * g0) )

    where g0 = 9.80665 m/s^2 = 0.00980665 km/s^2

    Safety
    ------
    If the requested |dv| exceeds the remaining fuel budget, a
    FuelExhaustionError is raised instead of silently applying
    a physically impossible burn.
    """
    dv_rtn = np.asarray(dv_rtn, dtype=float)
    dv_mag = np.linalg.norm(dv_rtn)   # km/s

    if dv_mag == 0.0:
        return state_eci.copy(), current_mass

    # --- Safety check: can we afford this burn? ---
    available = max_delta_v(current_mass, isp)
    if dv_mag > available:
        raise FuelExhaustionError(
            sat_id=sat_id,
            dv_requested_m_s=dv_mag * 1000.0,
            dv_available_m_s=available * 1000.0,
            mass_kg=current_mass,
        )

    # --- Coordinate transform: RTN -> ECI ---
    r = state_eci[:3]
    v = state_eci[3:]
    M = eci_to_rtn_matrix(r, v)       # ECI -> RTN  (rows = R, T, N)
    dv_eci = M.T @ dv_rtn             # RTN -> ECI  (transpose rotates back)

    # --- Apply delta-v ---
    new_state = state_eci.copy()
    new_state[3:] += dv_eci

    # --- Mass depletion (Tsiolkovsky) ---
    #     m_f = m_i * exp(-|dv| / (Isp * g0))
    #     g0 in km/s^2 since dv is in km/s
    new_mass = current_mass * np.exp(-dv_mag / (isp * G0_KM_S2))

    return new_state, new_mass


# ---------------------------------------------------------------
# Self-test
# ---------------------------------------------------------------
if __name__ == "__main__":
    LEO_R = 6771.0
    V_CIRC = 7.669
    state = np.array([LEO_R, 0.0, 0.0, 0.0, V_CIRC, 0.0])
    mass = 500.0  # kg

    # 1. Zero maneuver -> no change
    s1, m1 = apply_maneuver_with_fuel(state, [0, 0, 0], mass)
    assert np.allclose(s1, state)
    assert m1 == mass

    # 2. Small burn -> mass decreases
    dv_small = np.array([0.0001, 0.0, 0.0])   # 0.1 m/s radial
    s2, m2 = apply_maneuver_with_fuel(state, dv_small, mass)
    assert m2 < mass, "Mass must decrease after burn"
    assert not np.allclose(s2[3:], state[3:]), "Velocity must change"

    # 3. Velocity change magnitude matches dv
    dv_applied_eci = s2[3:] - state[3:]
    assert np.isclose(np.linalg.norm(dv_applied_eci),
                      np.linalg.norm(dv_small),
                      atol=1e-12), "Applied dv magnitude must match requested"

    # 4. Excessive burn -> FuelExhaustionError
    try:
        apply_maneuver_with_fuel(state, [100.0, 0, 0], mass, sat_id="TEST")
        assert False, "Should have raised FuelExhaustionError"
    except FuelExhaustionError as e:
        assert "TEST" in str(e)

    # 5. Tsiolkovsky check
    dv_check = 0.001  # km/s
    _, m_check = apply_maneuver_with_fuel(
        state, [dv_check, 0, 0], mass, isp=3000.0
    )
    expected = mass * np.exp(-dv_check / (3000.0 * G0_KM_S2))
    assert np.isclose(m_check, expected, rtol=1e-10), \
        f"Tsiolkovsky mismatch: {m_check} vs {expected}"

    print("propulsion.py -- All tests passed.")
