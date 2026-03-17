"use client"

import { useEffect, useState } from "react"
import { Radar, Satellite, Database, Wifi, Activity } from "lucide-react"
import type { MissionStats } from "./types"

interface MissionHeaderProps {
  stats: MissionStats
}

export function MissionHeader({ stats }: MissionHeaderProps) {
  const [blinkState, setBlinkState] = useState(true)
  
  useEffect(() => {
    const interval = setInterval(() => setBlinkState((prev) => !prev), 500)
    return () => clearInterval(interval)
  }, [])
  
  return (
    <header className="glass-dark rounded-lg p-4 flex items-center justify-between">
      {/* Logo & Title */}
      <div className="flex items-center gap-4">
        <div className="relative">
          <div className="w-12 h-12 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/30">
            <Radar className="w-7 h-7 text-primary" />
          </div>
          <div className={`absolute -top-1 -right-1 w-3 h-3 rounded-full bg-accent ${blinkState ? "opacity-100" : "opacity-50"}`} />
        </div>
        <div>
          <h1 className="text-xl font-bold text-foreground tracking-tight">
            MISSION CONTROL
          </h1>
          <div className="text-xs text-muted-foreground uppercase tracking-widest">
            Satellite Operations Center
          </div>
        </div>
      </div>
      
      {/* Stats */}
      <div className="flex items-center gap-8">
        <StatItem
          icon={<Satellite className="w-4 h-4" />}
          label="Active Satellites"
          value={stats.activeSatellites.toString()}
        />
        <StatItem
          icon={<Activity className="w-4 h-4" />}
          label="Total Orbits"
          value={stats.totalOrbits.toLocaleString()}
        />
        <StatItem
          icon={<Database className="w-4 h-4" />}
          label="Data Transferred"
          value={stats.dataTransferred}
        />
        <StatItem
          icon={<Wifi className="w-4 h-4" />}
          label="Uplink Status"
          value={stats.uplinkStatus.toUpperCase()}
          valueColor={
            stats.uplinkStatus === "nominal"
              ? "text-accent"
              : stats.uplinkStatus === "degraded"
              ? "text-chart-3"
              : "text-destructive"
          }
        />
      </div>
      
      {/* Mission Badge */}
      <div className="flex items-center gap-3">
        <div className="text-right">
          <div className="text-xs text-muted-foreground uppercase tracking-wide">Mission</div>
          <div className="text-sm font-bold text-foreground">ARTEMIS-VII</div>
        </div>
        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center text-primary-foreground font-bold text-xs">
          VII
        </div>
      </div>
    </header>
  )
}

interface StatItemProps {
  icon: React.ReactNode
  label: string
  value: string
  valueColor?: string
}

function StatItem({ icon, label, value, valueColor = "text-foreground" }: StatItemProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-primary">{icon}</span>
      <div>
        <div className="text-xs text-muted-foreground uppercase tracking-wide">{label}</div>
        <div className={`text-sm font-bold tabular-nums ${valueColor}`}>{value}</div>
      </div>
    </div>
  )
}
