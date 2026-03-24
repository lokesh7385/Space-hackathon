"use client"

import { useEffect, useRef, useState } from "react"
import { Activity } from "lucide-react"

interface SatelliteItem {
  id: number
  lat: number
  lng: number
  connected: boolean
  fuel?: number
  signal?: number
  temp?: number
  velocity?: number
}

interface TelemetrySidebarProps {
  satellites: SatelliteItem[]
  missionTime: string
  missionDate: string
}

const COLORS = ["#00E5FF", "#22c55e", "#f97316", "#a855f7", "#eab308", "#ef4444"]
const PREFIXES = ["HELIOS", "SENTINEL", "PHOENIX", "ARTEMIS", "TITAN", "APOLLO"]

function getSatName(id: number) {
  const idx = (id - 1 + PREFIXES.length) % PREFIXES.length
  return `${PREFIXES[idx]}-${id.toString().padStart(2, "0")}`
}

export function TelemetrySidebar({ satellites, missionTime, missionDate }: TelemetrySidebarProps) {
  // Track the order in which satellites became connected (most recent = first)
  const connectionOrderRef = useRef<number[]>([])
  const prevConnectedRef = useRef<Set<number>>(new Set())

  const [sortedIds, setSortedIds] = useState<number[]>([])

  useEffect(() => {
    const currentConnected = new Set(satellites.filter(s => s.connected).map(s => s.id))
    const prev = prevConnectedRef.current

    // Detect newly connected satellites this tick
    const newlyConnected: number[] = []
    currentConnected.forEach(id => {
      if (!prev.has(id)) newlyConnected.push(id)
    })

    if (newlyConnected.length > 0) {
      // Prepend newly connected sats to the front of connectionOrderRef
      connectionOrderRef.current = [
        ...newlyConnected,
        ...connectionOrderRef.current.filter(id => !newlyConnected.includes(id))
      ]
    }

    // Remove disconnected sats from the order list
    connectionOrderRef.current = connectionOrderRef.current.filter(id => currentConnected.has(id))

    prevConnectedRef.current = currentConnected

    // Build final sorted list: connected (by connection order) then offline
    const connectedSorted = connectionOrderRef.current
    const offline = satellites
      .filter(s => !s.connected)
      .sort((a, b) => a.id - b.id)
      .map(s => s.id)

    setSortedIds([...connectedSorted, ...offline])
  }, [satellites])

  // Map id -> satellite data quickly
  const satMap = new Map(satellites.map(s => [s.id, s]))

  return (
    <div className="h-full w-full flex flex-col border border-cyan/20 bg-[#0a1128]/80 rounded-xl overflow-hidden shadow-[0_0_20px_rgba(0,229,255,0.05)]">

      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-cyan/10 bg-[#050B14]">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-cyan" />
          <h2 className="text-xs uppercase tracking-widest text-white font-bold">LIVE TELEMETRY</h2>
        </div>
        <div className="flex items-center gap-1.5 text-[9px] uppercase tracking-widest text-green-400 font-bold bg-green-500/10 px-2 py-0.5 rounded">
          <div className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
          LIVE
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 space-y-6">

        {/* Mission Time */}
        <div className="bg-[#050B14] p-4 rounded-lg border border-cyan/20 shadow-[0_0_15px_rgba(0,229,255,0.1)]">
          <div className="text-[10px] text-muted-foreground uppercase tracking-widest mb-1">MISSION ELAPSED TIME</div>
          <div className="text-4xl text-cyan font-bold font-mono tracking-wider glows">{missionTime}</div>
          <div className="text-xs text-muted-foreground font-mono">{missionDate}</div>
        </div>

        {/* Satellite Cards */}
        <div className="flex flex-col gap-4">
          {sortedIds.map((id) => {
            const sat = satMap.get(id)
            if (!sat) return null

            const colorIdx = (id - 1) % COLORS.length
            const color = sat.connected ? COLORS[colorIdx] : "#424242"
            const name = getSatName(id)
            const fuel = sat.fuel ?? 0
            const velocity = sat.velocity ?? 0
            const signal = sat.connected ? Math.max(0, 99 - ((id % 50) * 0.8)) : 0
            const temp = sat.connected ? 18.1 + (id % 15) : -10.0

            const badge = sat.connected ? "ACTIVE" : "OFFLINE"
            const badgeClass = sat.connected
              ? "bg-green-500/20 text-green-400 border-green-500/50"
              : "bg-gray-500/20 text-gray-400 border-gray-500/50"

            return (
              <div
                key={id}
                className="bg-[#050B14] p-4 rounded-lg border border-white/5 relative overflow-hidden hover:border-cyan/30 transition-all duration-300"
              >
                {/* Highlight bar */}
                <div
                  className="absolute left-0 top-0 bottom-0 w-1 opacity-80"
                  style={{ backgroundColor: color }}
                />

                <div className="flex justify-between items-start mb-4 pl-2">
                  <div className="flex items-center gap-2">
                    <div
                      className={`w-2.5 h-2.5 rounded-full ${sat.connected ? "animate-pulse" : ""}`}
                      style={{ backgroundColor: color, boxShadow: sat.connected ? `0 0 10px ${color}` : "none" }}
                    />
                    <div>
                      <h3 className="text-sm font-bold text-white tracking-widest">{name}</h3>
                      <p className="text-[10px] text-muted-foreground font-mono">SAT-{id.toString().padStart(3,"0")}</p>
                    </div>
                  </div>
                  <div className={`px-2 py-0.5 rounded border text-[9px] font-bold tracking-widest ${badgeClass}`}>
                    {badge}
                  </div>
                </div>

                <div className="pl-2 space-y-2 font-mono text-xs">
                  <div className="flex justify-between items-center border-b border-white/5 pb-1">
                    <span className="text-muted-foreground flex items-center gap-2"><span className="text-cyan">∿</span> LAT</span>
                    <span className="text-white">{sat.lat.toFixed(4)}°</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-white/5 pb-1">
                    <span className="text-muted-foreground flex items-center gap-2"><span className="text-cyan">∿</span> LNG</span>
                    <span className="text-white">{sat.lng.toFixed(4)}°</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-white/5 pb-1">
                    <span className="text-muted-foreground flex items-center gap-2"><span className="text-cyan">»</span> VEL</span>
                    <span className="text-white">{velocity.toFixed(2)} km/s</span>
                  </div>

                  {/* Fuel bar */}
                  <div className="pt-1">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-muted-foreground flex items-center gap-2"><span>⛽</span> FUEL</span>
                      <span className={fuel < 20 ? "text-red-400" : "text-white"}>{fuel.toFixed(1)}%</span>
                    </div>
                    <div className="h-1 bg-white/10 rounded overflow-hidden">
                      <div
                        className="h-full transition-all duration-1000"
                        style={{
                          width: `${fuel}%`,
                          backgroundColor: fuel < 20 ? "#ef4444" : fuel < 50 ? "#f97316" : "#00E5FF"
                        }}
                      />
                    </div>
                  </div>

                  {/* Signal bar */}
                  <div className="pt-1">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-muted-foreground flex items-center gap-2"><span>⚡</span> SIG</span>
                      <span className="text-white">{signal.toFixed(0)}%</span>
                    </div>
                    <div className="h-1 bg-white/10 rounded overflow-hidden">
                      <div className="h-full bg-blue-500 transition-all duration-1000" style={{ width: `${signal}%` }} />
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-1">
                    <span className="text-muted-foreground flex items-center gap-2"><span>🌡️</span> TEMP</span>
                    <span className={temp > 30 ? "text-orange-400" : "text-white"}>{temp.toFixed(1)}°C</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
