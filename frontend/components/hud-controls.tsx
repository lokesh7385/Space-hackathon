"use client"

import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Globe, Layers, Radio, Clock } from "lucide-react"
import { cn } from "@/lib/utils"

interface HUDControlsProps {
  constellationMode: "LINEAR" | "SHELL"
  onConstellationModeChange: (mode: "LINEAR" | "SHELL") => void
  isConnected: boolean
  lastUpdate: Date | null
}

export function HUDControls({
  constellationMode,
  onConstellationModeChange,
  isConnected,
  lastUpdate,
}: HUDControlsProps) {
  return (
    <div className="glass rounded-lg p-4 flex flex-wrap items-center gap-6">
      {/* Logo / Title */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-cyan/20 flex items-center justify-center">
          <Globe className="w-5 h-5 text-cyan" />
        </div>
        <div>
          <h1 className="text-sm font-bold text-foreground tracking-wide">
            ORBITAL INSIGHT
          </h1>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider">
            Mission Control v2.0
          </p>
        </div>
      </div>

      <div className="h-8 w-px bg-border hidden sm:block" />

      {/* Constellation Mode Toggle */}
      <div className="flex items-center gap-3">
        <Layers className="w-4 h-4 text-muted-foreground" />
        <div className="flex items-center gap-2">
          <button
            onClick={() => onConstellationModeChange("LINEAR")}
            className={cn(
              "px-3 py-1.5 rounded text-xs font-medium transition-all",
              constellationMode === "LINEAR"
                ? "bg-cyan text-background"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            )}
          >
            LINEAR
          </button>
          <button
            onClick={() => onConstellationModeChange("SHELL")}
            className={cn(
              "px-3 py-1.5 rounded text-xs font-medium transition-all",
              constellationMode === "SHELL"
                ? "bg-cyan text-background"
                : "bg-secondary text-muted-foreground hover:text-foreground"
            )}
          >
            SHELL
          </button>
        </div>
      </div>

      <div className="h-8 w-px bg-border hidden sm:block" />

      {/* Connection Status */}
      <div className="flex items-center gap-3">
        <Radio className={cn(
          "w-4 h-4",
          isConnected ? "text-cyan" : "text-debris"
        )} />
        <div className="flex items-center gap-2">
          <div className={cn(
            "w-2 h-2 rounded-full",
            isConnected ? "bg-cyan animate-pulse-glow" : "bg-debris"
          )} />
          <span className="text-xs text-muted-foreground">
            {isConnected ? "LIVE" : "DISCONNECTED"}
          </span>
        </div>
      </div>

      {/* Last Update */}
      {lastUpdate && (
        <>
          <div className="h-8 w-px bg-border hidden lg:block" />
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="w-3 h-3" />
            <span>
              Last update: {lastUpdate.toLocaleTimeString()}
            </span>
          </div>
        </>
      )}
    </div>
  )
}
