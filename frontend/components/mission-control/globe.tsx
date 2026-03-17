"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import type { Satellite } from "./types"

interface GlobeProps {
  satellites: Satellite[]
  mode?: "linear" | "shell"
}

// Country border coordinates (simplified outlines for major countries)
const countryBorders = [
  {
    name: "India",
    coords: [
      [68.1, 23.6], [70.9, 25.2], [74.6, 31.9], [77.8, 35.5], [80.1, 32.0],
      [84.2, 28.2], [88.1, 27.9], [92.0, 26.8], [97.3, 28.3], [96.2, 28.2],
      [88.9, 27.3], [88.7, 24.3], [92.4, 21.0], [87.8, 21.5], [82.3, 17.5],
      [80.0, 13.4], [77.9, 8.3], [76.5, 8.9], [74.1, 11.5], [72.8, 19.2],
      [70.5, 20.9], [68.1, 23.6]
    ],
    highlight: true
  },
  {
    name: "China",
    coords: [
      [73.5, 39.5], [80.2, 42.2], [91.2, 45.2], [105.0, 41.6], [121.0, 45.5],
      [130.4, 42.9], [124.4, 40.1], [121.2, 36.7], [121.0, 28.2], [117.1, 23.6],
      [108.0, 21.5], [97.5, 24.7], [97.3, 28.3], [84.2, 28.2], [77.8, 35.5],
      [73.5, 39.5]
    ],
    highlight: false
  },
  {
    name: "USA",
    coords: [
      [-124.7, 48.4], [-95.2, 49.0], [-82.5, 41.7], [-67.1, 45.2], [-70.7, 43.1],
      [-74.0, 39.5], [-76.4, 34.6], [-80.5, 28.0], [-82.8, 27.5], [-88.8, 30.4],
      [-97.1, 26.0], [-106.5, 31.8], [-117.1, 32.5], [-122.4, 37.8], [-124.7, 48.4]
    ],
    highlight: false
  },
  {
    name: "Russia",
    coords: [
      [28.0, 69.1], [54.0, 68.5], [95.0, 70.0], [150.0, 71.0], [180.0, 65.0],
      [160.0, 54.5], [135.0, 43.0], [117.4, 43.8], [87.3, 49.1], [50.0, 40.0],
      [37.0, 45.0], [28.0, 52.0], [28.0, 69.1]
    ],
    highlight: false
  },
  {
    name: "Brazil",
    coords: [
      [-34.8, -7.0], [-40.0, -17.5], [-48.5, -28.5], [-57.0, -30.2], [-58.0, -20.0],
      [-69.6, -10.9], [-70.0, -4.0], [-60.0, 5.0], [-50.0, 0.0], [-34.8, -7.0]
    ],
    highlight: false
  },
  {
    name: "Australia",
    coords: [
      [113.2, -26.0], [115.6, -33.6], [129.0, -32.0], [140.4, -38.0], [150.0, -37.3],
      [153.6, -28.7], [146.0, -19.3], [141.0, -12.0], [129.0, -14.9], [119.0, -17.6],
      [113.2, -26.0]
    ],
    highlight: false
  }
]

// Region labels
const regionLabels = [
  { text: "INDIA", lat: 22.0, lng: 78.0, size: 1.2, color: "#00ffff" },
  { text: "CHINA", lat: 35.0, lng: 105.0, size: 0.9, color: "rgba(0,255,255,0.7)" },
  { text: "USA", lat: 40.0, lng: -100.0, size: 0.9, color: "rgba(0,255,255,0.7)" },
  { text: "RUSSIA", lat: 62.0, lng: 100.0, size: 0.9, color: "rgba(0,255,255,0.7)" },
  { text: "BRAZIL", lat: -10.0, lng: -55.0, size: 0.8, color: "rgba(0,255,255,0.6)" },
  { text: "AUSTRALIA", lat: -25.0, lng: 135.0, size: 0.8, color: "rgba(0,255,255,0.6)" },
]

// Helper to convert hex to RGB for ring animation
function hexToRgb(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (result) {
    return `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`
  }
  return "0, 255, 255"
}

export function Globe({ satellites, mode = "linear" }: GlobeProps) {
  const globeContainerRef = useRef<HTMLDivElement>(null)
  const globeRef = useRef<{
    controls: () => { autoRotate: boolean; autoRotateSpeed: number };
    pointOfView: (coords: { lat: number; lng: number; altitude: number }, ms?: number) => void;
  }>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const [GlobeComponent, setGlobeComponent] = useState<React.ComponentType<Record<string, unknown>> | null>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 })

  // Dynamically import react-globe.gl only on client
  useEffect(() => {
    import("react-globe.gl").then((mod) => {
      setGlobeComponent(() => mod.default)
      setIsLoaded(true)
    })
  }, [])

  // Handle resize
  useEffect(() => {
    const updateDimensions = () => {
      if (globeContainerRef.current) {
        setDimensions({
          width: globeContainerRef.current.offsetWidth,
          height: globeContainerRef.current.offsetHeight
        })
      }
    }
    
    updateDimensions()
    window.addEventListener('resize', updateDimensions)
    return () => window.removeEventListener('resize', updateDimensions)
  }, [])

  // Setup globe after component loads
  useEffect(() => {
    if (globeRef.current && isLoaded) {
      const globe = globeRef.current
      
      // Auto-rotate
      const controls = globe.controls()
      controls.autoRotate = true
      controls.autoRotateSpeed = 0.3
      
      // Set initial view to show India
      globe.pointOfView({ lat: 20, lng: 78, altitude: 2.2 }, 1000)
    }
  }, [isLoaded])

  // Get visually transformed coordinates depending on the mode
  // The Walker Delta pattern here organizes 50 sats into 5 planes of 10 sats each
  const getVisualPosition = (sat: Satellite, index: number) => {
    if (mode === "linear") {
      return {
        lat: sat.telemetry.latitude,
        lng: sat.telemetry.longitude
      }
    } else {
      // "shell" constellaton mode implementation
      // 5 orbital planes, 10 satellites per plane = 50 sats
      const NUM_PLANES = 5;
      const SATS_PER_PLANE = Math.ceil(satellites.length / NUM_PLANES);
      
      const planeIndex = index % NUM_PLANES;
      const satIndexInPlane = Math.floor(index / NUM_PLANES);
      
      // 360 degrees spread perfectly across 5 planes
      const RAAN = (360 / NUM_PLANES) * planeIndex; 
      
      // Determine position within the orbit loop (0 to 360 deg)
      // Moving based on velocity over a mock rotation phase
      const timePhase = Date.now() / 10000;
      const phaseOffset = (360 / SATS_PER_PLANE) * satIndexInPlane;
      
      // Add a slight phase shift between planes (Walker Delta phasing)
      const F = 1; // phasing parameter
      const planePhaseShift = (360 / satellites.length) * F * planeIndex;
      
      const trueAnomaly = (timePhase * 360 + phaseOffset + planePhaseShift) % 360;
      const trueAnomalyRad = trueAnomaly * (Math.PI / 180);
      
      // Fixed demonstration inclination
      const INC_RAD = 55 * (Math.PI / 180); 
      
      // Map true anomaly and inclination relative to RAAN into Lat/Lon approximation
      const latRad = Math.asin(Math.sin(INC_RAD) * Math.sin(trueAnomalyRad));
      const lat = latRad * (180 / Math.PI);
      
      // Approximate Longitude
      let lon = RAAN + (Math.atan2(Math.cos(INC_RAD) * Math.sin(trueAnomalyRad), Math.cos(trueAnomalyRad)) * (180 / Math.PI));
      
      // Normalize longitude to -180 to 180
      lon = (lon + 180) % 360;
      if (lon < 0) lon += 360;
      lon -= 180;
      
      return { lat, lng: lon };
    }
  }

  // Generate satellite arcs (orbital trails)
  const arcsData = satellites.map((sat, i) => {
    const pos = getVisualPosition(sat, i);
    // Adjust trail color for shell mode
    const arcColor = mode === "shell" ? "#d946ef" : sat.color; 
    return {
      startLat: pos.lat,
      startLng: pos.lng - 80,
      endLat: pos.lat + 15,
      endLng: pos.lng + 80,
      color: arcColor,
      name: sat.name
    }
  })

  // Generate satellite points
  const satellitePoints = satellites.map((sat, i) => {
    const pos = getVisualPosition(sat, i);
    // Adjust color for shell mode unless it's critical
    const pointColor = (mode === "shell" && sat.status !== "critical") ? "#f0abfc" : sat.color;
    return {
      lat: pos.lat,
      lng: pos.lng,
      size: 0.5,
      color: pointColor,
      name: sat.name,
      altitude: 0.08
    }
  })

  // Generate paths data for country borders
  const pathsData = countryBorders.map((country) => ({
    coords: country.coords.map(([lng, lat]) => ({ lat, lng })),
    properties: { 
      name: country.name,
      highlight: country.highlight
    }
  }))

  // Custom label renderer with HTML
  const labelRenderer = useCallback((label: { text: string; color: string }) => {
    const el = document.createElement('div')
    el.innerHTML = label.text
    el.style.color = label.color
    el.style.fontFamily = 'monospace'
    el.style.fontWeight = 'bold'
    el.style.fontSize = '11px'
    el.style.textShadow = `0 0 8px ${label.color}, 0 0 16px ${label.color}`
    el.style.pointerEvents = 'none'
    return el
  }, [])

  if (!GlobeComponent) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#030712]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 border-4 border-cyan-500/30 border-t-cyan-500 rounded-full animate-spin" />
          <span className="text-sm text-cyan-400/70 font-mono">Initializing Globe...</span>
        </div>
      </div>
    )
  }

  return (
    <div ref={globeContainerRef} className="w-full h-full bg-[#030712]">
      <GlobeComponent
        ref={globeRef}
        width={dimensions.width}
        height={dimensions.height}
        backgroundColor="rgba(3, 7, 18, 1)"
        globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
        bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
        showAtmosphere={true}
        atmosphereColor="#38bdf8"
        atmosphereAltitude={0.2}
        
        // Country border paths with neon glow
        pathsData={pathsData}
        pathPoints="coords"
        pathPointLat={(p: { lat: number }) => p.lat}
        pathPointLng={(p: { lng: number }) => p.lng}
        pathColor={(d: { properties: { highlight: boolean } }) => 
          d.properties.highlight 
            ? ["rgba(0, 255, 255, 1)", "rgba(0, 255, 255, 1)"]
            : ["rgba(0, 255, 255, 0.5)", "rgba(0, 255, 255, 0.5)"]
        }
        pathStroke={(d: { properties: { highlight: boolean } }) => 
          d.properties.highlight ? 2.5 : 1.5
        }
        pathDashLength={0.5}
        pathDashGap={0.1}
        pathDashAnimateTime={3000}
        
        // Satellite orbital arcs with neon trails
        arcsData={arcsData}
        arcStartLat="startLat"
        arcStartLng="startLng"
        arcEndLat="endLat"
        arcEndLng="endLng"
        arcColor={(d: { color: string }) => [d.color, d.color]}
        arcAltitude={0.25}
        arcStroke={1.5}
        arcDashLength={0.6}
        arcDashGap={0.3}
        arcDashAnimateTime={1200}
        
        // Satellite points
        pointsData={satellitePoints}
        pointLat="lat"
        pointLng="lng"
        pointAltitude="altitude"
        pointRadius="size"
        pointColor="color"
        
        // Pulsing rings for satellites
        ringsData={satellitePoints}
        ringLat="lat"
        ringLng="lng"
        ringAltitude="altitude"
        ringColor={(d: { color: string }) => (t: number) => `rgba(${hexToRgb(d.color)}, ${Math.max(0, 1 - t)})`}
        ringMaxRadius={4}
        ringPropagationSpeed={3}
        ringRepeatPeriod={800}
        
        // Region labels
        labelsData={regionLabels}
        labelLat="lat"
        labelLng="lng"
        labelText="text"
        labelSize="size"
        labelDotRadius={0.3}
        labelColor="color"
        labelResolution={2}
        labelAltitude={0.01}
        labelLabel={labelRenderer}
        
        // HTML elements for satellite names
        htmlElementsData={satellitePoints}
        htmlLat="lat"
        htmlLng="lng"
        htmlAltitude={(d: { altitude: number }) => d.altitude + 0.05}
        htmlElement={(d: { name: string; color: string }) => {
          const el = document.createElement('div')
          el.innerHTML = `<div style="
            font-family: monospace;
            font-size: 10px;
            color: ${d.color};
            background: rgba(0,0,0,0.8);
            border: 1px solid ${d.color};
            padding: 2px 6px;
            border-radius: 4px;
            white-space: nowrap;
            box-shadow: 0 0 10px ${d.color}60;
            text-shadow: 0 0 5px ${d.color};
          ">${d.name}</div>`
          return el
        }}
      />
    </div>
  )
}
