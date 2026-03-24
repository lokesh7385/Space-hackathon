"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { OrbitalGlobe, Satellite, Debris } from "@/components/orbital-globe"
import { TopNavbar } from "@/components/top-navbar"
import { TelemetrySidebar } from "@/components/telemetry-sidebar"
import { parseBackendTelemetry } from "@/lib/telemetry-parser"

// API endpoints — NEXT_PUBLIC_API_URL is empty locally (relative paths work)
// and set to the Railway backend URL in Vercel's environment variables
const API_BASE = process.env.NEXT_PUBLIC_API_URL || ""
const TELEMETRY_ENDPOINT = `${API_BASE}/telemetry`
const SNAPSHOT_ENDPOINT = `${API_BASE}/api/visualization/snapshot`
const POLL_INTERVAL = 1000 // 1 second

export default function MissionControlPage() {
  // State
  const [satellites, setSatellites] = useState<Satellite[]>([])
  const [debris, setDebris] = useState<Debris[]>([])
  const [constellationMode, setConstellationMode] = useState<"LINEAR" | "SHELL">("LINEAR")
  const [isConnected, setIsConnected] = useState(false)
  const [selectedSatellite, setSelectedSatellite] = useState<Satellite | null>(null)
  
  // Mission timer
  const [missionElapsed, setMissionElapsed] = useState(23235) // start mapping to 06:27:15 visually matching reference
  useEffect(() => {
    const int = setInterval(() => setMissionElapsed(t => t + 1), 1000)
    return () => clearInterval(int)
  }, [])
  
  const mHours = Math.floor(missionElapsed / 3600).toString().padStart(2, "0")
  const mMins = Math.floor((missionElapsed % 3600) / 60).toString().padStart(2, "0")
  const mSecs = (missionElapsed % 60).toString().padStart(2, "0")
  const missionTime = `${mHours}:${mMins}:${mSecs}`
  const missionDate = "2026-03-19"
  
  // Refs for cleanup
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null)
  
  // Fetch telemetry
  const fetchTelemetry = useCallback(async () => {
    try {
      const resJSON = await fetch(TELEMETRY_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      })
      if (!resJSON.ok) throw new Error("JSON API Offline")
      const backendData = await resJSON.json()

      const parsed = parseBackendTelemetry(backendData)
      setSatellites(parsed.satellites)
      
      const resBin = await fetch(SNAPSHOT_ENDPOINT)
      if (resBin.ok) {
        const buffer = await resBin.arrayBuffer()
        const floatArray = new Float32Array(buffer)
        const parsedDebris: Debris[] = []
        for (let i = 0; i < floatArray.length; i += 4) {
          if (floatArray[i] > 0) {
            parsedDebris.push({
              lat: floatArray[i + 1],
              lng: floatArray[i + 2],
              alt: Math.max(0.02, floatArray[i + 3] / 6371.0)
            })
          }
        }
        setDebris(parsedDebris)
      }
      setIsConnected(true)
    } catch (error) {
      console.log("[Error] API Offline. Waiting for backend...")
      setIsConnected(false)
    }
  }, [])
  
  useEffect(() => {
    fetchTelemetry() // Initial
    pollIntervalRef.current = setInterval(fetchTelemetry, POLL_INTERVAL)
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current)
    }
  }, [fetchTelemetry])
  
  const handleSatelliteClick = useCallback((sat: Satellite) => {
    setSelectedSatellite(sat)
  }, [])
  
  const stats = {
    connected: satellites.filter(s => s.connected).length,
    blackout: satellites.filter(s => !s.connected).length,
    debrisCount: debris.length,
  }

  return (
    <div className="h-screen w-screen flex flex-col bg-[#050B14] text-[#e0e0e0] font-sans antialiased overflow-hidden NASA-modern relative">
      <TopNavbar
        activeSatellites={stats.connected}
        totalOrbits={14523}
        dataTransferred={847.3}
      />
      
      <div className="flex-1 flex flex-row overflow-hidden p-6 gap-6 z-10 relative">
        <div className="w-[380px] h-full shrink-0">
          <TelemetrySidebar
            satellites={satellites}
            missionTime={missionTime}
            missionDate={missionDate}
          />
        </div>
        
        <div className="flex-1 relative rounded-xl border border-cyan/20 bg-[#0a1128]/50 overflow-hidden flex flex-col shadow-[0_0_30px_rgba(0,229,255,0.05)]">
          <div className="absolute top-4 left-4 z-10 p-2 border-l-2 border-white/50 bg-[#050B14]/80 backdrop-blur rounded-r">
            <div className="text-[9px] tracking-[0.2em] text-muted-foreground uppercase">Real-Time Tracking</div>
            <div className="font-bold text-sm text-white tracking-widest">Global Satellite View</div>
          </div>
          
          <div className="absolute top-4 right-4 z-10 text-right p-2 border-r-2 border-white/50 bg-[#050B14]/80 backdrop-blur rounded-l">
            <div className="text-[9px] tracking-[0.2em] text-muted-foreground uppercase">View Center</div>
            <div className="font-mono text-[10px] text-cyan tracking-widest">0.0000° N, 0.0000° E</div>
          </div>
          
          <div className="flex-1 relative scale-105 pointer-events-auto">
            <OrbitalGlobe
              satellites={satellites}
              debris={debris}
              constellationMode={constellationMode}
              onSatelliteClick={handleSatelliteClick}
            />
          </div>
        </div>
      </div>
      
      {/* Background ambient layer */}
      <div className="absolute inset-0 pointer-events-none z-0">
        <div className="absolute top-[20%] left-[50%] w-[800px] h-[800px] bg-cyan/5 rounded-full blur-[120px] -translate-x-1/2 -translate-y-1/2 opacity-30 mix-blend-screen" />
      </div>
      
      <div 
        className="absolute inset-0 pointer-events-none z-20 opacity-[0.02]"
        style={{
          backgroundImage: "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.3) 2px, rgba(0,0,0,0.3) 4px)",
        }}
      />
    </div>
  )
}
