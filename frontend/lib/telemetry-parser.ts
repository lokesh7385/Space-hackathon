import { Satellite, MissionStats, CollisionWarning } from "./types"

// Function to calculate Latitude, Longitude, Altitude from ECI coordinates
// This is a simplified approximation for visualization purposes since proper 
// ECI to ECEF conversion requires knowing exact time and Earth rotation (GMST).
// Our Python backend does exact ECI->ECEF but only exposes ECI in /telemetry.
// We'll approximate for visual plotting on the globe.

const EARTH_RADIUS_KM = 6371.0;

export function parseBackendTelemetry(backendData: any): { 
  satellites: Satellite[], 
  stats: MissionStats,
  warnings: CollisionWarning[]
} {
  const sats: Satellite[] = [];
  
  // Parse satellites
  if (backendData.satellites) {
    Object.entries(backendData.satellites).forEach(([id, data]: [string, any], index) => {
      const state_eci = data.state_eci; // [x, y, z, vx, vy, vz]
      const px = state_eci[0];
      const py = state_eci[1];
      const pz = state_eci[2];
      const vx = state_eci[3];
      const vy = state_eci[4];
      const vz = state_eci[5];

      // Calculate distance from center of Earth
      const r = Math.sqrt(px*px + py*py + pz*pz);
      const altitude = r - EARTH_RADIUS_KM;

      // Approximate Latitude (declination)
      // sin(lat) = z / r
      const latRad = Math.asin(pz / r);
      const latitude = latRad * (180 / Math.PI);

      // Approximate Longitude (right ascension)
      // This doesn't rotate with Earth (GMST) in this simple view, 
      // but generates a visually acceptable orbit track
      const lonRad = Math.atan2(py, px);
      const longitude = lonRad * (180 / Math.PI);

      // Velocity magnitude
      const velocity = Math.sqrt(vx*vx + vy*vy + vz*vz);
      
      // Inclination (approx)
      const h_x = py*vz - pz*vy;
      const h_y = pz*vx - px*vz;
      const h_z = px*vy - py*vx;
      const h_mag = Math.sqrt(h_x*h_x + h_y*h_y + h_z*h_z);
      const incRad = Math.acos(h_z / h_mag);
      const inclination = incRad * (180 / Math.PI);

      // Fuel percentage
      const max_mass = 500.0;
      const fuelPercent = Math.max(0, Math.min(100, (data.mass_kg / max_mass) * 100));

      // Color coding based on status
      const isBlackout = data.blackout;
      let status: "active" | "warning" | "critical" = "active";
      let color = "#38bdf8"; // cyan (connected)
      
      if (isBlackout) {
        status = "warning";
        color = "#94a3b8"; // slate (blackout)
      }

      sats.push({
        id,
        name: id,
        designation: `NSH-${index+1}`,
        status,
        color,
        altitude,
        inclination,
        speed: 0.3,
        phase: 0,
        telemetry: {
          latitude,
          longitude,
          velocity,
          fuelPercent,
          signalStrength: isBlackout ? 0 : 95,
          temperature: 22.4, // Mock temperature
        }
      });
    });
  }

  // Check for hazards/warnings
  const warnings: CollisionWarning[] = [];
  if (backendData.active_conjunctions) {
    backendData.active_conjunctions.forEach((conj: any, i: number) => {
      // Find the sat and mark it critical
      const sat = sats.find(s => s.id === conj.sat_id);
      if (sat) {
        sat.status = "critical";
        sat.color = "#ef4444"; // red
      }

      warnings.push({
        id: `cw-${i}`,
        satellite1: conj.sat_id,
        satellite2: conj.debris_id,
        probability: 0.99,
        timeToClosestApproach: 0, 
        distance: conj.distance_km,
        severity: conj.distance_km < 0.1 ? "critical" : "high"
      });
    });
  }

  // Generate Stats
  const activeSats = sats.filter(s => s.status === "active").length;
  const stats: MissionStats = {
    activeSatellites: sats.length, // total
    totalOrbits: backendData.collisions_prevented || 0, // repurposed field for UI
    dataTransferred: `${backendData.total_fuel_consumed_kg ? backendData.total_fuel_consumed_kg.toFixed(2) : 0} kg`, // repurposed field to show fuel
    uplinkStatus: backendData.sim_time > 0 ? "nominal" : "offline"
  };

  return { satellites: sats, stats, warnings };
}
