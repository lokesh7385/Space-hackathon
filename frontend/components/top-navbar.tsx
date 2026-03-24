"use client"

import { Wifi, Database, Activity, Target } from "lucide-react"

interface TopNavbarProps {
  activeSatellites: number
  totalOrbits: number
  dataTransferred: number
}

export function TopNavbar({ activeSatellites, totalOrbits, dataTransferred }: TopNavbarProps) {
  return (
    <div className="h-14 w-full border-b border-cyan/20 bg-[#0a1128] flex items-center justify-between px-6 shrink-0 relative z-50">
      
      {/* Logo block */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded bg-cyan/10 border border-cyan/40 flex items-center justify-center relative shadow-[0_0_10px_rgba(0,229,255,0.3)]">
          <Target className="w-5 h-5 text-cyan" />
          <div className="absolute top-0 right-0 w-1.5 h-1.5 bg-cyan rounded-full animate-ping" />
        </div>
        <div>
          <h1 className="text-lg font-bold tracking-widest text-white leading-tight">MISSION CONTROL</h1>
          <p className="text-[10px] text-cyan/70 tracking-[0.2em] font-mono leading-none">SATELLITE OPERATIONS CENTER</p>
        </div>
      </div>

      {/* Center Metrics */}
      <div className="hidden md:flex items-center gap-12 font-mono text-[10px] uppercase tracking-widest">
        <div className="flex flex-col">
          <span className="text-muted-foreground">Active Satellites</span>
          <span className="text-cyan text-sm glows">{activeSatellites}</span>
        </div>
        <div className="flex flex-col">
          <span className="text-muted-foreground">Total Orbits</span>
          <span className="text-white text-sm">{totalOrbits.toLocaleString()}</span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <Database className="w-3 h-3 text-cyan" />
          <div className="flex items-baseline gap-1">
            <span className="text-muted-foreground mr-2">Data Transferred</span>
            <span className="text-white text-sm">{dataTransferred.toFixed(1)} TB</span>
          </div>
        </div>
        <div className="flex flex-col">
          <span className="text-muted-foreground">Uplink Status</span>
          <span className="text-green-400 font-bold glows flex items-center gap-1">
            <Wifi className="w-3 h-3" />
            NOMINAL
          </span>
        </div>
      </div>
      
      {/* Right Mission Badge */}
      <div className="flex items-center justify-end">
        <div className="flex items-center gap-3 bg-[#050B14] px-3 py-1.5 rounded border border-cyan/10">
          <div className="flex flex-col text-right">
            <span className="text-[9px] text-muted-foreground uppercase tracking-widest leading-none">MISSION</span>
            <span className="text-xs font-bold text-white tracking-widest leading-tight">ARTEMIS-VII</span>
          </div>
          <div className="w-8 h-8 rounded-full border border-green-500/50 bg-green-500/10 flex items-center justify-center text-xs font-bold text-green-400">
            VII
          </div>
        </div>
      </div>
    </div>
  )
}
