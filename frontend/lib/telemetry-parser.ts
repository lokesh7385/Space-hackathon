import { Satellite } from "@/components/orbital-globe"

// Minimal telemetry parser for mapping Python POST /telemetry response into the UI
export function parseBackendTelemetry(backendData: any) {
  const satellites: Satellite[] = [];

  const EARTH_RADIUS_KM = 6371.0;

  if (backendData && backendData.satellites) {
    for (const [satIdStr, data] of Object.entries<any>(backendData.satellites)) {
      const state_eci = data.state_eci;
      const x = state_eci[0];
      const y = state_eci[1];
      const z = state_eci[2];

      const r = Math.sqrt(x*x + y*y + z*z);
      const alt = r > 0 ? (r - EARTH_RADIUS_KM) / EARTH_RADIUS_KM : 0.05; // normalize for Three.js
      
      let lat = 0;
      let lng = 0;
      if (r > 0) {
        lat = Math.asin(z / r) * (180 / Math.PI);
        lng = Math.atan2(y, x) * (180 / Math.PI);
      }

      // Convert "SAT-001" to number 1
      const idStrMatch = satIdStr.match(/\d+/)
      const numId = idStrMatch ? parseInt(idStrMatch[0], 10) : 0

      // Map dynamic telemetry properties from Py
      const fuelVal = (data.fuel_pct !== undefined ? data.fuel_pct * 100 : 0)
      const velVal = data.velocity_kms || 0.0

      satellites.push({
        id: numId,
        lat,
        lng,
        alt: Math.max(0.02, alt), // ensure visible
        connected: data.connected !== false, // default true unless explicitly false (blackout)
        fuel: fuelVal,
        velocity: velVal
      })
    }
  }

  const warnings = backendData && backendData.active_conjunctions ? backendData.active_conjunctions.map((c: any) => ({
    id: `${c.sat_id}-${c.debris_id}`,
    satelliteId: c.sat_id,
    debrisId: c.debris_id,
    distanceKm: parseFloat(c.distance_km).toFixed(4),
  })) : [];

  const stats = {
    activeSatellites: Object.keys(backendData?.satellites || {}).length,
    dataTransferred: `${(backendData?.total_fuel_consumed_kg || 0).toFixed(2)} kg (fuel used)`,
    uplinkStatus: "online",
    collisionsPrevented: backendData?.collisions_prevented || 0,
    debrisCount: backendData?.debris_count || 0
  };

  return { satellites, warnings, stats };
}
