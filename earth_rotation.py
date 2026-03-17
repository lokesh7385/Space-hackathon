"""
earth_rotation.py — Earth Rotation & Ground Station Visibility
=============================================================
National Space Hackathon 2026 — Satellite Constellation Manager

Provides:
    get_eci_to_ecef_matrix(timestamp)  — GMST-based ECI→ECEF rotation matrix
    is_visible(sat_pos_eci, gs_pos_ecef, timestamp)  — elevation-angle visibility check
"""

import numpy as np
from datetime import datetime, timezone

# ──────────────────────────────────────────────────────────────
# Constants
# ──────────────────────────────────────────────────────────────
J2000_EPOCH = datetime(2000, 1, 1, 12, 0, 0, tzinfo=timezone.utc)  # J2000.0
EARTH_RADIUS_KM = 6371.0        # mean Earth radius (km)
DEG2RAD = np.pi / 180.0
RAD2DEG = 180.0 / np.pi
MIN_ELEVATION_DEG = 5.0          # visibility threshold


# ──────────────────────────────────────────────────────────────
# GMST Calculation
# ──────────────────────────────────────────────────────────────
def julian_centuries_since_j2000(timestamp: datetime) -> float:
    """Return Julian centuries T_UT1 elapsed since J2000.0."""
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    delta = (timestamp - J2000_EPOCH).total_seconds()
    return delta / (36525.0 * 86400.0)   # 36 525 days per Julian century


def gmst_degrees(timestamp: datetime) -> float:
    """
    Greenwich Mean Sidereal Time in *degrees* for a given UTC timestamp.

    Formula (IAU / Meeus "Astronomical Algorithms"):
        θ_GMST = 280.46061837
               + 360.98564736629 × d
               + 0.000387933 × T²
               − T³ / 38 710 000

    where d = Julian days since J2000.0 and T = Julian centuries since J2000.0.
    """
    T = julian_centuries_since_j2000(timestamp)
    d = T * 36525.0  # Julian days

    theta = (280.46061837
             + 360.98564736629 * d
             + 0.000387933 * T ** 2
             - T ** 3 / 38_710_000.0)

    return theta % 360.0  # normalise to [0, 360)


# ──────────────────────────────────────────────────────────────
# ECI → ECEF rotation matrix
# ──────────────────────────────────────────────────────────────
def get_eci_to_ecef_matrix(timestamp: datetime) -> np.ndarray:
    """
    Return the 3×3 rotation matrix that transforms a position vector
    from the Earth-Centred Inertial (ECI / J2000) frame to the
    Earth-Centred Earth-Fixed (ECEF) frame.

    Derivation
    ----------
    The only difference between ECI and ECEF (ignoring precession,
    nutation, and polar motion) is Earth's axial rotation.  At any
    instant the angle between the two x-axes equals the Greenwich
    Mean Sidereal Time θ_GMST.  The rotation is about the shared
    z-axis:

        R_z(θ) = ⎡  cos θ   sin θ   0 ⎤
                 ⎢ −sin θ   cos θ   0 ⎥
                 ⎣   0        0     1 ⎦

    Thus:  r_ECEF = R_z(θ_GMST) · r_ECI
    """
    theta = gmst_degrees(timestamp) * DEG2RAD
    cos_t = np.cos(theta)
    sin_t = np.sin(theta)

    return np.array([
        [ cos_t, sin_t, 0.0],
        [-sin_t, cos_t, 0.0],
        [  0.0,   0.0,  1.0],
    ])


# ──────────────────────────────────────────────────────────────
# Geodetic (lat, lon, alt) → ECEF helper
# ──────────────────────────────────────────────────────────────
def geodetic_to_ecef(lat_deg: float, lon_deg: float, alt_km: float) -> np.ndarray:
    """
    Convert geodetic coordinates to ECEF (km).

    Assumes a spherical Earth (radius = EARTH_RADIUS_KM).
    """
    lat = lat_deg * DEG2RAD
    lon = lon_deg * DEG2RAD
    r = EARTH_RADIUS_KM + alt_km

    x = r * np.cos(lat) * np.cos(lon)
    y = r * np.cos(lat) * np.sin(lon)
    z = r * np.sin(lat)
    return np.array([x, y, z])


# ──────────────────────────────────────────────────────────────
# Visibility check
# ──────────────────────────────────────────────────────────────
def is_visible(sat_pos_eci: np.ndarray,
               gs_pos_ecef: np.ndarray,
               timestamp: datetime) -> bool:
    """
    Determine whether a satellite is *visible* from a ground station.

    Parameters
    ----------
    sat_pos_eci  : (3,) array — satellite position in ECI (km)
    gs_pos_ecef  : (3,) array — ground-station position in ECEF (km)
    timestamp    : datetime   — current UTC time

    Returns
    -------
    bool — True if the satellite elevation angle > 5°

    Mathematical Derivation
    -----------------------
    1. Convert the satellite position to ECEF:

           r_sat_ecef = R_z(θ_GMST) · r_sat_eci

    2. Compute the *relative* vector from the ground station to the satellite:

           Δr = r_sat_ecef − r_gs_ecef

    3. On a spherical Earth the *zenith* direction at the ground station
       is simply the unit vector of the ground-station position itself:

           ẑ = r_gs_ecef / |r_gs_ecef|

       This points radially outward from Earth's centre through the GS.

    4. The sine of the elevation angle ε equals the cosine of the angle
       between the zenith and Δr:

           sin(ε) = (ẑ · Δr) / |Δr|

       Proof: if α is the angle between ẑ and Δr measured from zenith,
       then the elevation ε = 90° − α, so sin(ε) = cos(α) = ẑ·Δ̂r.

    5. Visibility requires ε > 5°  ⇒  sin(ε) > sin(5°) ≈ 0.08716.
    """
    # Step 1 — Transform satellite to ECEF
    R = get_eci_to_ecef_matrix(timestamp)
    sat_pos_ecef = R @ sat_pos_eci

    # Step 2 — Relative vector GS → satellite
    delta_r = sat_pos_ecef - gs_pos_ecef

    # Step 3 — Zenith unit vector at the ground station
    gs_norm = np.linalg.norm(gs_pos_ecef)
    if gs_norm == 0:
        return False
    zenith = gs_pos_ecef / gs_norm

    # Step 4 — Sine of elevation angle via dot product
    delta_norm = np.linalg.norm(delta_r)
    if delta_norm == 0:
        return False
    sin_elevation = np.dot(zenith, delta_r) / delta_norm

    # Step 5 — Apply the 5° threshold
    return sin_elevation > np.sin(MIN_ELEVATION_DEG * DEG2RAD)


# ──────────────────────────────────────────────────────────────
# Self-test
# ──────────────────────────────────────────────────────────────
if __name__ == "__main__":
    # Quick sanity checks
    t0 = J2000_EPOCH
    R0 = get_eci_to_ecef_matrix(t0)
    # At J2000 epoch GMST ≈ 280.46°, so matrix should NOT be identity
    assert R0.shape == (3, 3), "Rotation matrix must be 3x3"
    # R must be orthogonal: R @ R.T ≈ I
    assert np.allclose(R0 @ R0.T, np.eye(3), atol=1e-12), "R must be orthogonal"
    # det(R) = +1 (proper rotation)
    assert np.isclose(np.linalg.det(R0), 1.0), "det(R) must be 1"

    # Visibility: satellite directly above a ground station should be visible
    gs = geodetic_to_ecef(0.0, 0.0, 0.0)           # on equator, prime meridian
    # Place satellite at same lon/lat but 500 km up — in ECEF
    sat_ecef = geodetic_to_ecef(0.0, 0.0, 500.0)
    # Convert sat to ECI so we can pass it through is_visible
    R_inv = get_eci_to_ecef_matrix(t0).T             # ECEF → ECI
    sat_eci = R_inv @ sat_ecef
    assert is_visible(sat_eci, gs, t0), "Satellite directly above GS must be visible"

    # Satellite on opposite side of Earth should NOT be visible
    sat_ecef_far = geodetic_to_ecef(0.0, 180.0, 500.0)
    sat_eci_far = R_inv @ sat_ecef_far
    assert not is_visible(sat_eci_far, gs, t0), "Satellite on far side must not be visible"

    print("earth_rotation.py -- All tests passed.")
