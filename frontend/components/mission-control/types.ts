export interface Satellite {
  id: string
  name: string
  designation: string
  status: "active" | "warning" | "critical"
  color: string
  altitude: number // in km
  inclination: number // in degrees
  speed: number // orbital speed multiplier
  phase: number // initial phase offset
  telemetry: {
    latitude: number
    longitude: number
    velocity: number // km/s
    fuelPercent: number
    signalStrength: number
    temperature: number
  }
}

export interface CollisionWarning {
  id: string
  satellite1: string
  satellite2: string
  probability: number
  timeToClosestApproach: number // in seconds
  distance: number // in km
  severity: "low" | "medium" | "high" | "critical"
}

export interface MissionStats {
  activeSatellites: number
  totalOrbits: number
  dataTransferred: string
  uplinkStatus: "nominal" | "degraded" | "offline"
}
