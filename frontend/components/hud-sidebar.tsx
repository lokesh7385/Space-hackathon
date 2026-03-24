"use client"

import { ScrollArea } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"
import { Satellite, Radio, AlertTriangle, Activity, Zap } from "lucide-react"

interface FleetStats {
  connected: number
  blackout: number
  debrisCount: number
}

interface EventLog {
  id: string
  timestamp: string
  type: "info" | "warning" | "critical"
  message: string
}

interface HUDSidebarProps {
  stats: FleetStats
  chaosTestActive: boolean
  events: EventLog[]
  selectedSatellite: any | null
  onDeselect: () => void
}

export function HUDSidebar({ stats, chaosTestActive, events, selectedSatellite, onDeselect }: HUDSidebarProps) {
  const totalSatellites = stats.connected + stats.blackout
  const healthPercent = totalSatellites > 0 
    ? Math.round((stats.connected / totalSatellites) * 100) 
    : 0

  return (
    <div className="h-full flex flex-col gap-4 p-4 NASA-modern bg-black/40 backdrop-blur-md rounded-lg border border-cyan/20 inset-0">
      {/* Live Telemetry Panel */}
      <div className="glass rounded-lg border-l-2 border-cyan bg-cyan/5 p-4 relative overflow-hidden">
        {selectedSatellite && (
          <button 
            onClick={onDeselect}
            className="absolute top-2 right-2 text-cyan/70 hover:text-cyan text-xs"
          >
            [X]
          </button>
        )}
        <div className="flex items-center gap-2 mb-3">
          <Activity className="w-4 h-4 text-cyan animate-pulse" />
          <h2 className="text-xs uppercase tracking-widest text-[#00ffff] font-bold">
            Live Telemetry
          </h2>
        </div>
        <div className="space-y-2 text-xs font-mono">
          <div className="flex justify-between border-b border-cyan/10 pb-1">
            <span className="text-muted-foreground mr-4">ID</span>
            <span className="text-cyan font-bold glows">
              {selectedSatellite ? `SAT-${selectedSatellite.id.toString().padStart(3, "0")}` : "SYS-ALL"}
            </span>
          </div>
          <div className="flex justify-between border-b border-cyan/10 pb-1">
            <span className="text-muted-foreground mr-4">LAT</span>
            <span className="text-white glows">{selectedSatellite ? selectedSatellite.lat.toFixed(4) : "0.0000"}°</span>
          </div>
          <div className="flex justify-between border-b border-cyan/10 pb-1">
            <span className="text-muted-foreground mr-4">LNG</span>
            <span className="text-white glows">{selectedSatellite ? selectedSatellite.lng.toFixed(4) : "0.0000"}°</span>
          </div>
          <div className="flex justify-between border-b border-cyan/10 pb-1">
            <span className="text-muted-foreground mr-4">VELOCITY</span>
            <span className="text-emerald-400 glows">7.65 km/s</span>
          </div>
          <div className="flex justify-between pb-1">
            <span className="text-muted-foreground mr-4">FUEL</span>
            <span className="text-yellow-400 glows">98.2%</span>
          </div>
        </div>
      </div>
      
      {/* Fleet Stats Panel */}
      <div className="glass rounded-lg p-4">
        <div className="flex items-center gap-2 mb-4">
          <Satellite className="w-4 h-4 text-cyan" />
          <h2 className="text-xs uppercase tracking-wider text-muted-foreground">
            Fleet Status
          </h2>
        </div>
        
        <div className="space-y-4">
          {/* Connected */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-cyan animate-pulse-glow" />
              <span className="text-xs text-muted-foreground">CONNECTED</span>
            </div>
            <span className="text-lg font-bold text-cyan">{stats.connected}</span>
          </div>
          
          {/* Blackout */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-blackout" />
              <span className="text-xs text-muted-foreground">BLACKOUT</span>
            </div>
            <span className="text-lg font-bold text-blackout">{stats.blackout}</span>
          </div>
          
          {/* Health Bar */}
          <div className="mt-4">
            <div className="flex justify-between text-xs mb-1">
              <span className="text-muted-foreground">FLEET HEALTH</span>
              <span className={cn(
                healthPercent >= 80 ? "text-cyan" : 
                healthPercent >= 50 ? "text-yellow-500" : "text-debris"
              )}>
                {healthPercent}%
              </span>
            </div>
            <div className="h-2 bg-secondary rounded-full overflow-hidden">
              <div 
                className={cn(
                  "h-full transition-all duration-500",
                  healthPercent >= 80 ? "bg-cyan" : 
                  healthPercent >= 50 ? "bg-yellow-500" : "bg-debris"
                )}
                style={{ width: `${healthPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Debris Tracker */}
      <div className="glass rounded-lg p-4">
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle className="w-4 h-4 text-debris" />
          <h2 className="text-xs uppercase tracking-wider text-muted-foreground">
            Debris Tracker
          </h2>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">TRACKED OBJECTS</span>
          <span className="text-lg font-bold text-debris">
            {stats.debrisCount.toLocaleString()}
          </span>
        </div>
      </div>

      {/* Chaos Test Status */}
      <div className={cn(
        "glass rounded-lg p-4 transition-all duration-300",
        chaosTestActive && "border-debris glow-red"
      )}>
        <div className="flex items-center gap-2 mb-3">
          <Zap className={cn(
            "w-4 h-4",
            chaosTestActive ? "text-debris" : "text-muted-foreground"
          )} />
          <h2 className="text-xs uppercase tracking-wider text-muted-foreground">
            Chaos Test
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <div className={cn(
            "w-2 h-2 rounded-full",
            chaosTestActive ? "bg-debris animate-pulse" : "bg-green-500"
          )} />
          <span className={cn(
            "text-sm font-medium",
            chaosTestActive ? "text-debris" : "text-green-500"
          )}>
            {chaosTestActive ? "ACTIVE" : "NOMINAL"}
          </span>
        </div>
      </div>

      {/* Event Log */}
      <div className="glass rounded-lg p-4 flex-1 flex flex-col min-h-0">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="w-4 h-4 text-cyan" />
          <h2 className="text-xs uppercase tracking-wider text-muted-foreground">
            Event Log
          </h2>
        </div>
        <ScrollArea className="flex-1">
          <div className="space-y-2 pr-2">
            {events.map((event) => (
              <div 
                key={event.id}
                className={cn(
                  "p-2 rounded text-xs border-l-2",
                  event.type === "critical" && "border-l-debris bg-debris/10",
                  event.type === "warning" && "border-l-yellow-500 bg-yellow-500/10",
                  event.type === "info" && "border-l-cyan bg-cyan/5"
                )}
              >
                <div className="flex justify-between mb-1">
                  <span className={cn(
                    "uppercase font-medium",
                    event.type === "critical" && "text-debris",
                    event.type === "warning" && "text-yellow-500",
                    event.type === "info" && "text-cyan"
                  )}>
                    {event.type}
                  </span>
                  <span className="text-muted-foreground">{event.timestamp}</span>
                </div>
                <p className="text-muted-foreground">{event.message}</p>
              </div>
            ))}
          </div>
        </ScrollArea>
      </div>
    </div>
  )
}
