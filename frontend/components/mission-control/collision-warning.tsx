"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, Clock, Satellite, Shield, X } from "lucide-react"
import type { CollisionWarning } from "./types"

interface CollisionWarningPanelProps {
  warnings: CollisionWarning[]
}

export function CollisionWarningPanel({ warnings }: CollisionWarningPanelProps) {
  const [countdown, setCountdown] = useState<Record<string, number>>({})
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  
  useEffect(() => {
    // Initialize countdowns
    const initial: Record<string, number> = {}
    warnings.forEach((w) => {
      initial[w.id] = w.timeToClosestApproach
    })
    setCountdown(initial)
    
    // Update countdowns
    const interval = setInterval(() => {
      setCountdown((prev) => {
        const next: Record<string, number> = {}
        Object.entries(prev).forEach(([id, time]) => {
          next[id] = Math.max(0, time - 1)
        })
        return next
      })
    }, 1000)
    
    return () => clearInterval(interval)
  }, [warnings])
  
  const activeWarnings = warnings.filter((w) => !dismissed.has(w.id))
  const criticalWarnings = activeWarnings.filter((w) => w.severity === "critical" || w.severity === "high")
  
  if (activeWarnings.length === 0) {
    return (
      <div className="glass rounded-lg p-4 flex items-center gap-3">
        <Shield className="w-5 h-5 text-accent" />
        <span className="text-sm text-muted-foreground">No collision threats detected</span>
        <span className="ml-auto text-xs text-accent uppercase tracking-wider">All Clear</span>
      </div>
    )
  }
  
  return (
    <div className="space-y-2">
      {activeWarnings.map((warning) => (
        <WarningCard
          key={warning.id}
          warning={warning}
          countdown={countdown[warning.id] || 0}
          onDismiss={() => setDismissed((prev) => new Set([...prev, warning.id]))}
        />
      ))}
      
      {criticalWarnings.length > 0 && (
        <div className="flex items-center justify-center gap-2 text-xs text-destructive uppercase tracking-wider pt-2">
          <AlertTriangle className="w-4 h-4 animate-pulse" />
          <span>{criticalWarnings.length} Critical Alert{criticalWarnings.length > 1 ? "s" : ""} - Immediate Action Required</span>
        </div>
      )}
    </div>
  )
}

interface WarningCardProps {
  warning: CollisionWarning
  countdown: number
  onDismiss: () => void
}

function WarningCard({ warning, countdown, onDismiss }: WarningCardProps) {
  const severityStyles = {
    low: {
      border: "border-chart-3/50",
      bg: "bg-chart-3/10",
      icon: "text-chart-3",
      text: "text-chart-3",
    },
    medium: {
      border: "border-chart-3",
      bg: "bg-chart-3/20",
      icon: "text-chart-3",
      text: "text-chart-3",
    },
    high: {
      border: "border-destructive/70",
      bg: "bg-destructive/15",
      icon: "text-destructive",
      text: "text-destructive",
    },
    critical: {
      border: "border-destructive",
      bg: "bg-destructive/20",
      icon: "text-destructive animate-pulse",
      text: "text-destructive",
    },
  }
  
  const style = severityStyles[warning.severity]
  const isCritical = warning.severity === "critical" || warning.severity === "high"
  
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`
  }
  
  return (
    <div
      className={`
        glass rounded-lg p-4 border-2 ${style.border} ${style.bg}
        ${isCritical ? "animate-pulse-glow" : ""}
        transition-all duration-300
      `}
    >
      <div className="flex items-start gap-4">
        {/* Alert Icon */}
        <div className={`p-2 rounded-lg ${style.bg} ${style.icon}`}>
          <AlertTriangle className="w-6 h-6" />
        </div>
        
        {/* Warning Details */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-sm font-bold uppercase tracking-wider ${style.text}`}>
              Collision Warning - {warning.severity}
            </span>
          </div>
          
          <div className="flex items-center gap-4 text-sm text-muted-foreground mb-2">
            <div className="flex items-center gap-1.5">
              <Satellite className="w-4 h-4" />
              <span className="text-foreground font-medium">{warning.satellite1}</span>
            </div>
            <span className="text-destructive">↔</span>
            <div className="flex items-center gap-1.5">
              <Satellite className="w-4 h-4" />
              <span className="text-foreground font-medium">{warning.satellite2}</span>
            </div>
          </div>
          
          <div className="grid grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-muted-foreground uppercase tracking-wide mb-0.5">Probability</div>
              <div className={`font-bold tabular-nums ${style.text}`}>
                {(warning.probability * 100).toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-muted-foreground uppercase tracking-wide mb-0.5">Min Distance</div>
              <div className="font-bold tabular-nums text-foreground">
                {warning.distance.toFixed(1)} km
              </div>
            </div>
            <div>
              <div className="text-muted-foreground uppercase tracking-wide mb-0.5">Time to CPA</div>
              <div className={`font-bold tabular-nums ${style.text} flex items-center gap-1`}>
                <Clock className="w-3 h-3" />
                {formatTime(countdown)}
              </div>
            </div>
          </div>
        </div>
        
        {/* Dismiss Button */}
        <button
          onClick={onDismiss}
          className="p-1.5 rounded hover:bg-muted/50 text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Dismiss warning"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
