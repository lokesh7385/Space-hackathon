"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { MissionHeader } from "@/components/mission-control/mission-header"
import { TelemetrySidebar } from "@/components/mission-control/telemetry-sidebar"
import { CollisionWarningPanel } from "@/components/mission-control/collision-warning"
import { MiniStats } from "@/components/mission-control/mini-stats"
import type { Satellite, CollisionWarning, MissionStats } from "@/components/mission-control/types"
import { parseBackendTelemetry } from "@/lib/telemetry-parser"

// Dynamically import the 3D Globe with SSR disabled
const Globe = dynamic(
  () => import("@/components/mission-control/globe").then((mod) => mod.Globe),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full flex items-center justify-center bg-[#030712]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 border-4 border-cyan-500/30 border-t-cyan-500 rounded-full animate-spin" />
          <span className="text-sm text-cyan-400/70 font-mono">Initializing Globe...</span>
        </div>
      </div>
    ),
  }
)

export default function MissionControlDashboard() {
  const [satellites, setSatellites] = useState<Satellite[]>([])
  const [warnings, setWarnings] = useState<CollisionWarning[]>([])
  const [constellationMode, setConstellationMode] = useState<"linear" | "shell">("linear")
  const [stats, setStats] = useState<MissionStats>({
    activeSatellites: 0,
    totalOrbits: 0,
    dataTransferred: "0 kg",
    uplinkStatus: "offline"
  })

  useEffect(() => {
    let isMounted = true;

    // Poll the Python backend API
    const fetchTelemetry = async () => {
      try {
        const res = await fetch("http://localhost:8000/telemetry", {
          method: "POST",
          headers: { "Content-Type": "application/json" }
        });

        if (!res.ok) throw new Error("API not responding");

        const data = await res.json();

        if (isMounted) {
          const parsed = parseBackendTelemetry(data);
          setSatellites(parsed.satellites);
          setWarnings(parsed.warnings);
          setStats(parsed.stats);
        }
      } catch (err) {
        if (isMounted) {
          setStats(s => ({ ...s, uplinkStatus: "offline" }));
        }
      }
    };

    // Initial fetch
    fetchTelemetry();

    // Poll every 1 second
    const intervalId = setInterval(fetchTelemetry, 1000);
    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, []);

  return (
    <main className="min-h-screen bg-background p-4 flex flex-col gap-4 overflow-hidden h-screen">
      {/* Header */}
      <MissionHeader stats={{ ...stats, activeSatellites: satellites.length }} />

      {/* Main Content Area */}
      <div className="flex-1 flex gap-4 min-h-0">
        {/* Telemetry Sidebar */}
        <TelemetrySidebar satellites={satellites} />

        {/* Globe View */}
        <div className="flex-1 glass-dark rounded-lg overflow-hidden relative">
          {/* Globe Title Overlay */}
          <div className="absolute top-4 left-4 z-10 glass rounded-md px-3 py-2 pointer-events-none">
            <div className="text-xs text-muted-foreground uppercase tracking-wider">National Space Hackathon 2026</div>
            <div className="text-sm font-bold text-foreground">Global Constellation Status</div>
          </div>

          {/* Legend Overlay */}
          <div className="absolute top-4 right-4 z-10 glass rounded-md px-3 py-2 text-right pointer-events-none">
            <div className="flex items-center gap-2 justify-end mb-1">
              <span className="text-xs font-mono text-cyan-400">Connected</span>
              <div className="w-2 h-2 rounded-full bg-cyan-400"></div>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <span className="text-xs font-mono text-slate-400">Blackout (No LOS)</span>
              <div className="w-2 h-2 rounded-full bg-slate-400"></div>
            </div>
            <div className="flex items-center gap-2 justify-end mt-1">
              <span className="text-xs font-mono text-red-500">Hazard (&lt; 100m)</span>
              <div className="w-2 h-2 rounded-full bg-red-500"></div>
            </div>
          </div>

          {/* Mini Stats */}
          <div className="absolute bottom-4 left-4 z-10 pointer-events-none">
            <MiniStats />
          </div>

          {/* Mode Toggle Overlay */}
          <div className="absolute bottom-4 right-4 z-10 glass rounded-md p-1 flex gap-1">
            <button
              onClick={() => setConstellationMode("linear")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${constellationMode === "linear"
                  ? "bg-cyan-500/20 text-cyan-400 border border-cyan-500/50 shadow-[0_0_10px_rgba(6,182,212,0.2)]"
                  : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                }`}
            >
              Linear Base
            </button>
            <button
              onClick={() => setConstellationMode("shell")}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${constellationMode === "shell"
                  ? "bg-fuchsia-500/20 text-fuchsia-400 border border-fuchsia-500/50 shadow-[0_0_10px_rgba(217,70,239,0.2)]"
                  : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                }`}
            >
              Shell Projection
            </button>
          </div>

          {/* 3D Globe - passing empty warning to prevent error if warnings takes a while to load */}
          <Globe satellites={satellites} mode={constellationMode} />
        </div>
      </div>

      {/* Collision Warning Panel */}
      <div className="h-48 shrink-0">
        <CollisionWarningPanel warnings={warnings} />
      </div>

      {/* Footer */}
      <footer className="flex items-center justify-between text-xs text-muted-foreground px-2 pb-1 shrink-0">
        <div className="flex items-center gap-4">
          <span>NSH Mission Control v4.0.0</span>
          <span>•</span>
          <span className={stats.uplinkStatus === "offline" ? "text-red-500 font-semibold" : "text-green-500"}>
            {stats.uplinkStatus === "offline" ? "No API Connection (Make sure python main.py is running)" : "API Connected"}
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span>Live Telemetry Polling: 1Hz</span>
          <span>•</span>
          <span className="text-accent">All Systems Operational</span>
        </div>
      </footer>
    </main>
  )
}
