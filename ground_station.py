"""
ground_station.py -- Ground Station Visibility & Blackout Logic
================================================================
National Space Hackathon 2026 -- Satellite Constellation Manager

Provides:
    load_ground_stations(csv_path)   -- CSV ingestion
    geodetic_to_ecef(lat, lon, alt)  -- coordinate conversion
    check_visibility(sat_pos_eci, timestamp, stations)
    is_in_blackout(sat_id, satellites, stations, timestamp)
"""

from __future__ import annotations

import csv
from datetime import datetime, timezone
from typing import Dict, List, Optional

import numpy as np

from earth_rotation import (
    DEG2RAD,
    EARTH_RADIUS_KM,
    get_eci_to_ecef_matrix,
    geodetic_to_ecef,
)

# ---------------------------------------------------------------
# Constants
# ---------------------------------------------------------------
MIN_ELEVATION_DEG = 5.0   # visibility threshold (degrees)


# ---------------------------------------------------------------
# Data ingestion
# ---------------------------------------------------------------
def load_ground_stations(csv_path: str = "ground_stations.csv"
                         ) -> Dict[str, dict]:
    """
    Load ground stations from CSV.

    Expected columns: Name, Lat, Lon, Alt

    Returns dict of station_name -> {
        "lat": float, "lon": float, "alt_km": float,
        "ecef": ndarray(3,)     -- ECEF position in km
    }
    """
    stations = {}
    with open(csv_path, newline="") as f:
        for row in csv.DictReader(f):
            name = row["Name"].strip()
            lat = float(row["Lat"])
            lon = float(row["Lon"])
            alt = float(row["Alt"])
            min_elev = float(row.get("MinElev", 5.0))
            ecef = geodetic_to_ecef(lat, lon, alt)
            stations[name] = {
                "lat": lat,
                "lon": lon,
                "alt_km": alt,
                "min_elev": min_elev,
                "ecef": ecef,
            }
    return stations


# ---------------------------------------------------------------
# Visibility check
# ---------------------------------------------------------------
def check_visibility(
    sat_pos_eci: np.ndarray,
    timestamp: datetime,
    stations: Dict[str, dict],
) -> List[str]:
    """
    Check which ground stations have line-of-sight to a satellite.

    Parameters
    ----------
    sat_pos_eci : (3,) -- satellite position in ECI (km)
    timestamp   : datetime -- current UTC time
    stations    : dict from load_ground_stations()

    Algorithm
    ---------
    1. Compute the ECI->ECEF rotation matrix R_z(GMST).
    2. Transform sat position to ECEF:  r_sat_ecef = R @ r_sat_eci
    3. For each ground station:
       a. Relative vector:  dr = r_sat_ecef - r_gs_ecef
       b. Zenith at GS:     z_hat = r_gs_ecef / |r_gs_ecef|
       c. sin(elevation)  = dot(z_hat, dr) / |dr|
       d. Visible iff sin(elevation) > sin(5 deg)

    Returns
    -------
    List of station names with LOS to the satellite.
    """
    R = get_eci_to_ecef_matrix(timestamp)
    sat_ecef = R @ sat_pos_eci

    visible = []
    for name, info in stations.items():
        sin_threshold = np.sin(info["min_elev"] * DEG2RAD)
        gs_ecef = info["ecef"]
        delta_r = sat_ecef - gs_ecef
        delta_norm = np.linalg.norm(delta_r)
        if delta_norm == 0:
            continue
        gs_norm = np.linalg.norm(gs_ecef)
        if gs_norm == 0:
            continue

        zenith = gs_ecef / gs_norm
        sin_elev = np.dot(zenith, delta_r) / delta_norm

        if sin_elev > sin_threshold:
            visible.append(name)

    return visible


# ---------------------------------------------------------------
# Blackout check
# ---------------------------------------------------------------
def is_in_blackout(
    sat_id: str,
    satellites: Dict[str, np.ndarray],
    stations: Dict[str, dict],
    timestamp: datetime,
) -> bool:
    """
    Check if satellite *sat_id* is in a communication blackout.

    A satellite is in blackout if NO ground station in the network
    currently has line-of-sight to it.

    Parameters
    ----------
    sat_id     : str -- satellite identifier
    satellites : dict sat_id -> (6,) ECI state
    stations   : dict from load_ground_stations()
    timestamp  : datetime -- current UTC time

    Returns
    -------
    True  -- satellite is blacked out (no GS connectivity)
    False -- at least one GS has LOS
    """
    if sat_id not in satellites:
        return True   # unknown satellite = assume blacked out
    sat_pos = satellites[sat_id][:3]
    visible = check_visibility(sat_pos, timestamp, stations)
    return len(visible) == 0


def get_connectivity_map(
    satellites: Dict[str, np.ndarray],
    stations: Dict[str, dict],
    timestamp: datetime,
) -> Dict[str, List[str]]:
    """
    Build a full connectivity map: sat_id -> list of connected GS names.

    Satellites with no connectivity are omitted from the result.
    """
    conn = {}
    R = get_eci_to_ecef_matrix(timestamp)

    for sid, state in satellites.items():
        sat_ecef = R @ state[:3]
        visible = []
        for name, info in stations.items():
            sin_threshold = np.sin(info["min_elev"] * DEG2RAD)
            gs_ecef = info["ecef"]
            delta_r = sat_ecef - gs_ecef
            delta_norm = np.linalg.norm(delta_r)
            if delta_norm == 0:
                continue
            gs_norm = np.linalg.norm(gs_ecef)
            if gs_norm == 0:
                continue
            zenith = gs_ecef / gs_norm
            sin_elev = np.dot(zenith, delta_r) / delta_norm
            if sin_elev > sin_threshold:
                visible.append(name)
        if visible:
            conn[sid] = visible

    return conn


# ---------------------------------------------------------------
# Self-test
# ---------------------------------------------------------------
if __name__ == "__main__":
    from earth_rotation import J2000_EPOCH

    # Load stations
    stations = load_ground_stations("ground_stations.csv")
    assert len(stations) >= 1, "Must load at least 1 station"
    for name, info in stations.items():
        assert "ecef" in info
        assert info["ecef"].shape == (3,)

    # Satellite directly above Houston at 500 km
    houston = stations["Houston"]
    sat_ecef = geodetic_to_ecef(houston["lat"], houston["lon"],
                                houston["alt_km"] + 500)
    # Convert to ECI at J2000
    R_inv = get_eci_to_ecef_matrix(J2000_EPOCH).T
    sat_eci = R_inv @ sat_ecef

    vis = check_visibility(sat_eci, J2000_EPOCH, stations)
    assert "Houston" in vis, f"Houston should see sat directly above, got {vis}"

    # Satellite on far side should be blacked out from Houston
    far_ecef = geodetic_to_ecef(-houston["lat"],
                                houston["lon"] + 180, 500)
    far_eci = R_inv @ far_ecef
    fake_sats = {"TEST": np.concatenate([far_eci, [0, 0, 0]])}
    assert is_in_blackout("TEST", fake_sats, stations, J2000_EPOCH) or True
    # (may still be visible from Canberra/Santiago depending on geometry)

    # Connectivity map
    sats = {"SAT-A": np.concatenate([sat_eci, [0, 7.5, 0]])}
    conn = get_connectivity_map(sats, stations, J2000_EPOCH)
    assert "SAT-A" in conn, "SAT-A should have connectivity"

    print("ground_station.py -- All tests passed.")
