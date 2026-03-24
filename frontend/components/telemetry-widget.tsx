"use client"

import { useMemo } from "react"
import { Target, ArrowUpRight } from "lucide-react"

interface ConjunctionData {
  objectId: string
  distance: number // km
  velocity: number // km/s
  angle: number // degrees from reference
  timeToClosest: number // seconds
}

interface TelemetryWidgetProps {
  conjunction: ConjunctionData | null
}

export function TelemetryWidget({ conjunction }: TelemetryWidgetProps) {
  // Generate polar plot points
  const plotPoints = useMemo(() => {
    if (!conjunction) return []
    
    // Simulated approach vectors for visualization
    const points = []
    const numRings = 4
    const segments = 12
    
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * 2 * Math.PI
      const distance = Math.random() * 0.6 + 0.2
      points.push({
        x: Math.cos(angle) * distance * 60,
        y: Math.sin(angle) * distance * 60,
        intensity: Math.random(),
      })
    }
    
    // Add the primary conjunction point
    if (conjunction) {
      const primaryAngle = (conjunction.angle * Math.PI) / 180
      const normalizedDist = Math.min(conjunction.distance / 50, 1) // Normalize to plot size
      points.push({
        x: Math.cos(primaryAngle) * normalizedDist * 60,
        y: Math.sin(primaryAngle) * normalizedDist * 60,
        intensity: 1,
        isPrimary: true,
      })
    }
    
    return points
  }, [conjunction])

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }

  return (
    <div className={`glass rounded-lg p-4 transition-all duration-300 ${conjunction ? 'border-2 border-red-500 bg-red-950/40 shadow-[0_0_30px_rgba(255,0,0,0.4)] animate-pulse' : 'border border-cyan/20 bg-black/40 backdrop-blur-md'}`}>
      <div className="flex items-center gap-2 mb-4">
        <Target className={`w-4 h-4 ${conjunction ? 'text-red-500' : 'text-cyan'}`} />
        <h2 className={`text-xs uppercase tracking-widest font-bold ${conjunction ? 'text-red-500' : 'text-[#00ffff]'}`}>
          {conjunction ? "CRITICAL COLLISION WARNING" : "CONJUNCTION ANALYSIS"}
        </h2>
      </div>

      {/* Polar Plot */}
      <div className="relative w-full aspect-square max-w-[180px] mx-auto mb-4">
        <svg viewBox="-80 -80 160 160" className="w-full h-full">
          {/* Grid circles */}
          {[0.25, 0.5, 0.75, 1].map((r) => (
            <circle
              key={r}
              cx={0}
              cy={0}
              r={r * 60}
              fill="none"
              stroke="rgba(0, 229, 255, 0.15)"
              strokeWidth="0.5"
            />
          ))}
          
          {/* Grid lines */}
          {[0, 45, 90, 135].map((angle) => {
            const rad = (angle * Math.PI) / 180
            return (
              <line
                key={angle}
                x1={-Math.cos(rad) * 60}
                y1={-Math.sin(rad) * 60}
                x2={Math.cos(rad) * 60}
                y2={Math.sin(rad) * 60}
                stroke="rgba(0, 229, 255, 0.1)"
                strokeWidth="0.5"
              />
            )
          })}
          
          {/* Center point (our satellite) */}
          <circle
            cx={0}
            cy={0}
            r={4}
            fill="#00E5FF"
            className="animate-pulse"
          />
          
          {/* Approach vectors */}
          {plotPoints.map((point, i) => (
            <circle
              key={i}
              cx={point.x}
              cy={point.y}
              r={(point as any).isPrimary ? 5 : 2}
              fill={(point as any).isPrimary ? "#FF3D00" : `rgba(255, 61, 0, ${point.intensity * 0.6})`}
              className={(point as any).isPrimary ? "animate-pulse" : ""}
            />
          ))}
          
          {/* Direction indicators */}
          <text x="0" y="-68" fill="#6b7280" fontSize="6" textAnchor="middle">N</text>
          <text x="68" y="2" fill="#6b7280" fontSize="6" textAnchor="middle">E</text>
          <text x="0" y="72" fill="#6b7280" fontSize="6" textAnchor="middle">S</text>
          <text x="-68" y="2" fill="#6b7280" fontSize="6" textAnchor="middle">W</text>
        </svg>
        
        {/* Center label */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-center">
            <div className="text-[8px] text-muted-foreground uppercase">You</div>
          </div>
        </div>
      </div>

      {/* Conjunction Data */}
      {conjunction ? (
        <div className="space-y-2 text-xs font-mono">
          <div className="flex justify-between items-center border-b border-red-500/20 pb-1">
            <span className="text-red-300 mr-2">OBJECT ID</span>
            <span className="text-white font-bold">{conjunction.objectId}</span>
          </div>
          <div className="flex justify-between items-center border-b border-red-500/20 pb-1">
            <span className="text-red-300 mr-2">DISTANCE</span>
            <span className="text-white glows">{conjunction.distance.toFixed(1)} km</span>
          </div>
          <div className="flex justify-between items-center border-b border-red-500/20 pb-1">
            <span className="text-red-300 mr-2">REL. VELOCITY</span>
            <span className="text-white glows">{conjunction.velocity.toFixed(2)} km/s</span>
          </div>
          <div className="flex justify-between items-center pb-1">
            <span className="text-red-300 mr-2">TCA</span>
            <span className="text-red-500 font-bold flex items-center gap-1 animate-pulse">
              <ArrowUpRight className="w-3 h-3" />
              {formatTime(conjunction.timeToClosest)}
            </span>
          </div>
        </div>
      ) : (
        <div className="text-center py-4 font-mono">
          <p className="text-xs text-cyan opacity-50">SYS NOMINAL</p>
        </div>
      )}
    </div>
  )
}
