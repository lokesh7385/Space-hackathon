"use client"

import { useEffect, useState } from "react"
import { Activity, Radio, Thermometer, Fuel, Gauge, Signal } from "lucide-react"
import type { Satellite } from "./types"

interface TelemetrySidebarProps {
  satellites: Satellite[]
}

export function TelemetrySidebar({ satellites }: TelemetrySidebarProps) {
  const [time, setTime] = useState<Date | null>(null)
  
  useEffect(() => {
    setTime(new Date())
    const interval = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(interval)
  }, [])
  
  return (
    <aside className="w-80 glass-dark rounded-lg p-4 flex flex-col gap-4 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/50 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-5 h-5 text-primary animate-pulse" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-foreground">
            Live Telemetry
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
          <span className="text-xs text-muted-foreground">LIVE</span>
        </div>
      </div>
      
      {/* Mission Time */}
      <div className="glass rounded-md p-3">
        <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
          Mission Elapsed Time
        </div>
        <div className="text-2xl font-bold text-primary tabular-nums">
          {time ? time.toISOString().split("T")[1].split(".")[0] : "--:--:--"}
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          {time ? time.toISOString().split("T")[0] : "----/--/--"}
        </div>
      </div>
      
      {/* Satellite Telemetry Cards */}
      {satellites.map((satellite) => (
        <SatelliteCard key={satellite.id} satellite={satellite} />
      ))}
      
      {/* System Status */}
      <div className="glass rounded-md p-3 mt-auto">
        <div className="text-xs text-muted-foreground uppercase tracking-wide mb-2">
          System Status
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <StatusItem label="Ground Link" status="nominal" />
          <StatusItem label="Data Rate" status="nominal" value="2.4 Gbps" />
          <StatusItem label="Encryption" status="nominal" value="AES-256" />
          <StatusItem label="Redundancy" status="nominal" value="Active" />
        </div>
      </div>
    </aside>
  )
}

interface SatelliteCardProps {
  satellite: Satellite
}

function SatelliteCard({ satellite }: SatelliteCardProps) {
  const [telemetry, setTelemetry] = useState(satellite.telemetry)
  
  // Simulate real-time telemetry updates
  useEffect(() => {
    const interval = setInterval(() => {
      setTelemetry((prev) => ({
        ...prev,
        latitude: prev.latitude + (Math.random() - 0.5) * 0.1,
        longitude: (prev.longitude + 0.05) % 180,
        velocity: prev.velocity + (Math.random() - 0.5) * 0.01,
        temperature: prev.temperature + (Math.random() - 0.5) * 0.5,
        signalStrength: Math.max(85, Math.min(100, prev.signalStrength + (Math.random() - 0.5) * 2)),
      }))
    }, 1000)
    return () => clearInterval(interval)
  }, [])
  
  const statusColor = {
    active: "bg-accent",
    warning: "bg-chart-3",
    critical: "bg-destructive animate-pulse",
  }[satellite.status]
  
  return (
    <div className="glass rounded-md p-3">
      {/* Satellite Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: satellite.color, boxShadow: `0 0 10px ${satellite.color}` }}
          />
          <div>
            <div className="text-sm font-semibold text-foreground">{satellite.name}</div>
            <div className="text-xs text-muted-foreground">{satellite.designation}</div>
          </div>
        </div>
        <div className={`px-2 py-0.5 rounded text-xs uppercase ${statusColor} text-background font-medium`}>
          {satellite.status}
        </div>
      </div>
      
      {/* Telemetry Data */}
      <div className="space-y-2">
        <TelemetryRow
          icon={<Radio className="w-3.5 h-3.5" />}
          label="LAT"
          value={`${telemetry.latitude.toFixed(4)}°`}
          color={satellite.color}
        />
        <TelemetryRow
          icon={<Radio className="w-3.5 h-3.5" />}
          label="LNG"
          value={`${telemetry.longitude.toFixed(4)}°`}
          color={satellite.color}
        />
        <TelemetryRow
          icon={<Gauge className="w-3.5 h-3.5" />}
          label="VEL"
          value={`${telemetry.velocity.toFixed(2)} km/s`}
          color={satellite.color}
        />
        <TelemetryRow
          icon={<Fuel className="w-3.5 h-3.5" />}
          label="FUEL"
          value={`${telemetry.fuelPercent.toFixed(1)}%`}
          color={telemetry.fuelPercent < 30 ? "#f97316" : satellite.color}
          showBar
          barValue={telemetry.fuelPercent}
        />
        <TelemetryRow
          icon={<Signal className="w-3.5 h-3.5" />}
          label="SIG"
          value={`${telemetry.signalStrength.toFixed(0)}%`}
          color={satellite.color}
        />
        <TelemetryRow
          icon={<Thermometer className="w-3.5 h-3.5" />}
          label="TEMP"
          value={`${telemetry.temperature.toFixed(1)}°C`}
          color={satellite.color}
        />
      </div>
    </div>
  )
}

interface TelemetryRowProps {
  icon: React.ReactNode
  label: string
  value: string
  color: string
  showBar?: boolean
  barValue?: number
}

function TelemetryRow({ icon, label, value, color, showBar, barValue }: TelemetryRowProps) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-muted-foreground">{icon}</span>
      <span className="text-muted-foreground w-10 uppercase">{label}</span>
      <span className="flex-1 text-right tabular-nums animate-data-stream" style={{ color }}>
        {value}
      </span>
      {showBar && barValue !== undefined && (
        <div className="w-12 h-1.5 bg-muted rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${barValue}%`,
              backgroundColor: color,
              boxShadow: `0 0 6px ${color}`,
            }}
          />
        </div>
      )}
    </div>
  )
}

interface StatusItemProps {
  label: string
  status: "nominal" | "degraded" | "offline"
  value?: string
}

function StatusItem({ label, status, value }: StatusItemProps) {
  const statusColors = {
    nominal: "text-accent",
    degraded: "text-chart-3",
    offline: "text-destructive",
  }
  
  return (
    <div className="flex items-center justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className={statusColors[status]}>{value || status.toUpperCase()}</span>
    </div>
  )
}
