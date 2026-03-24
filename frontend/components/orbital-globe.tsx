"use client"

import { useEffect, useRef, useState, useCallback, useMemo } from "react"
import dynamic from "next/dynamic"
import * as THREE from "three"

// Dynamically import react-globe.gl to avoid SSR issues
const Globe = dynamic(() => import("react-globe.gl"), { ssr: false })

export interface Satellite {
  id: number
  lat: number
  lng: number
  alt: number
  connected: boolean
  fuel?: number
  velocity?: number
}

export interface Debris {
  lat: number
  lng: number
  alt: number
}

interface OrbitalGlobeProps {
  satellites: Satellite[]
  debris: Debris[]
  constellationMode: "LINEAR" | "SHELL"
  onSatelliteClick?: (sat: Satellite) => void
}

// Walker Delta constellation transformation
function applyWalkerDelta(satellites: Satellite[]): Satellite[] {
  // 5-plane Walker Delta configuration for visualization
  const numPlanes = 5
  const satsPerPlane = Math.ceil(satellites.length / numPlanes)
  const shellAltitude = 0.15 // Normalized altitude for shell view
  const inclination = 53 // degrees

  return satellites.map((sat, index) => {
    const planeIndex = Math.floor(index / satsPerPlane)
    const satIndexInPlane = index % satsPerPlane

    // Calculate orbital position
    const raan = (planeIndex * 360) / numPlanes // Right Ascension of Ascending Node
    const meanAnomaly = (satIndexInPlane * 360) / satsPerPlane + (planeIndex * 360) / (numPlanes * 2)

    // Convert to lat/lng for visualization
    const lat = inclination * Math.sin((meanAnomaly * Math.PI) / 180)
    const lng = raan + meanAnomaly

    return {
      ...sat,
      lat,
      lng: ((lng + 180) % 360) - 180,
      alt: shellAltitude,
    }
  })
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
  }
]

// Region labels
const regionLabels = [
  { text: "INDIA", lat: 22.0, lng: 78.0, size: 1.2, color: "#00ffff" }
]

// Helper to convert hex to RGB for ring animation
function hexToRgb(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || "#00E5FF")
  if (result) {
    return `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`
  }
  return "0, 255, 255"
}

export function OrbitalGlobe({
  satellites,
  debris,
  constellationMode,
  onSatelliteClick,
}: OrbitalGlobeProps) {
  const globeRef = useRef<any>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 600 })

  // Handle resize
  useEffect(() => {
    const updateDimensions = () => {
      if (containerRef.current) {
        setDimensions({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        })
      }
    }

    updateDimensions()
    window.addEventListener("resize", updateDimensions)
    return () => window.removeEventListener("resize", updateDimensions)
  }, [])

  // Set globe rotation and atmosphere
  useEffect(() => {
    if (globeRef.current) {
      globeRef.current.pointOfView({ lat: 20, lng: 78, altitude: 2.2 }) // Point over India
      
      // Auto-rotate
      const controls = globeRef.current.controls()
      if (controls) {
        controls.autoRotate = true
        controls.autoRotateSpeed = 0.3
      }
    }
  }, [])

  // Apply constellation transformation if needed
  const displaySatellites = useMemo(() => {
    return constellationMode === "SHELL" ? applyWalkerDelta(satellites) : satellites
  }, [satellites, constellationMode])

  // Separate connected and blackout satellites
  const connectedSats = useMemo(
    () => displaySatellites.filter((s) => s.connected),
    [displaySatellites]
  )
  const blackoutSats = useMemo(
    () => displaySatellites.filter((s) => !s.connected),
    [displaySatellites]
  )

  // Point data for connected satellites (cyan glow)
  const connectedPointsData = useMemo(
    () =>
      connectedSats.map((sat) => ({
        lat: sat.lat,
        lng: sat.lng,
        size: 0.4,
        color: "#00E5FF",
        altitude: sat.alt,
        satellite: sat,
      })),
    [connectedSats]
  )

  // HTML Element Data for custom labels (combines active UI with blackout offline dots)
  const htmlElementsData = useMemo(() => {
    const colors = ["#00E5FF", "#22c55e", "#f97316", "#a855f7", "#eab308", "#ef4444"]
    
    const activeHTML = connectedPointsData.map((p, idx) => {
      const prefix = ["HELIOS", "SENTINEL", "PHOENIX", "ARTEMIS", "TITAN", "APOLLO"][idx % 6]
      const name = `${prefix}-${p.satellite.id.toString().padStart(2, "0")}`
      return {
        lat: p.lat,
        lng: p.lng,
        altitude: p.altitude,
        name: name,
        color: colors[idx % colors.length],
        originalSat: p.satellite,
        isActive: true
      }
    })

    const blackoutHTML = blackoutSats.map((sat) => ({
      lat: sat.lat,
      lng: sat.lng,
      altitude: sat.alt,
      name: "",
      color: "#424242",
      originalSat: sat,
      isActive: false
    }))

    return [...activeHTML, ...blackoutHTML]
  }, [connectedPointsData, blackoutSats])

  // Custom Layer logic for raw high-performance THREE.Points Debris Particles
  const customLayerData = useMemo(() => {
    return debris.length > 0 ? [debris] : []
  }, [debris])

  const customThreeObject = useCallback((d: any) => {
    const geometry = new THREE.BufferGeometry()
    const positions = new Float32Array(d.length * 3)
    const GLOBE_RADIUS = 100 // three-globe default radius

    d.forEach((point: Debris, i: number) => {
      const phi = (90 - point.lat) * (Math.PI / 180)
      const theta = (point.lng + 180) * (Math.PI / 180)
      const r = GLOBE_RADIUS * (1 + point.alt)

      positions[i * 3] = -(r * Math.sin(phi) * Math.cos(theta))
      positions[i * 3 + 1] = r * Math.cos(phi)
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    })

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    
    const material = new THREE.PointsMaterial({
      size: 1.5,
      color: new THREE.Color("rgba(255, 61, 0, 0.8)"),
      transparent: true,
      opacity: 0.8,
      sizeAttenuation: true
    })

    return new THREE.Points(geometry, material)
  }, [])



  // Generate paths data for country borders
  const pathsData = countryBorders.map((country) => ({
    coords: country.coords.map(([lng, lat]) => ({ lat, lng })),
    properties: { 
      name: country.name,
      highlight: country.highlight
    }
  }))

  const labelRenderer = useCallback((label: any) => {
    return `
      <div style="color: ${label.color}; font-family: monospace; font-weight: bold; font-size: 12px; text-shadow: 0 0 10px ${label.color}, 0 0 20px ${label.color}; pointer-events: none;">
        ${label.text}
      </div>
    `
  }, [])

  const handlePointClick = useCallback(
    (point: any) => {
      if (point.satellite && onSatelliteClick) {
        onSatelliteClick(point.satellite)
      }
    },
    [onSatelliteClick]
  )

  return (
    <div ref={containerRef} className="w-full h-full relative NASA-modern">
      <Globe
        ref={globeRef}
        width={dimensions.width}
        height={dimensions.height}
        globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
        bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
        backgroundImageUrl="//unpkg.com/three-globe/example/img/night-sky.png"
        atmosphereColor="#00E5FF"
        atmosphereAltitude={0.15}
        
        // Country border paths with neon glow
        pathsData={pathsData}
        pathPoints="coords"
        pathPointLat={(p: any) => p.lat}
        pathPointLng={(p: any) => p.lng}
        pathColor={(d: any) => 
          d.properties.highlight 
            ? ["rgba(0, 229, 255, 1)", "rgba(0, 229, 255, 1)"]
            : ["rgba(0, 229, 255, 0.5)", "rgba(0, 229, 255, 0.5)"]
        }
        pathStroke={(d: any) => d.properties.highlight ? 2.5 : 1.5}
        pathDashLength={0.5}
        pathDashGap={0.1}
        pathDashAnimateTime={3000}
        
        // Pulsing rings for active markers
        ringsData={connectedPointsData}
        ringLat="lat"
        ringLng="lng"
        ringAltitude="altitude"
        ringColor={(d: any) => (t: number) => `rgba(${hexToRgb(d.color)}, ${Math.max(0, 1 - t)})`}
        ringMaxRadius={3}
        ringPropagationSpeed={3}
        ringRepeatPeriod={1000}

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

        // Custom HTML Elements (Artemis-VII Labels & Offline Markers)
        htmlElementsData={htmlElementsData}
        htmlElement={(d: any) => {
          const el = document.createElement('div');
          if (d.isActive) {
            el.innerHTML = `
              <div style="background: rgba(5, 11, 20, 0.7); border: 1px solid ${d.color}40; padding: 3px 6px; border-radius: 4px; display: flex; align-items: center; gap: 4px; font-family: monospace; transform: translate(10px, -15px); pointer-events: auto; cursor: pointer; backdrop-filter: blur(4px);">
                <div style="width: 5px; height: 5px; background: ${d.color}; border-radius: 50%; box-shadow: 0 0 8px ${d.color};"></div>
                <span style="color: white; font-weight: bold; font-size: 9px; letter-spacing: 1px;">${d.name}</span>
              </div>
            `;
          } else {
            el.innerHTML = `
              <div style="width: 4px; height: 4px; background: ${d.color}; border-radius: 50%; transform: translate(-50%, -50%); opacity: 0.5;"></div>
            `;
          }
          el.onclick = () => {
            if (onSatelliteClick) onSatelliteClick(d.originalSat)
          }
          return el;
        }}
        htmlTransitionDuration={1000}

        // Debris via high-perf custom instanced point layer (replaces laggy pointsData)
        customLayerData={customLayerData}
        customThreeObject={customThreeObject}

        // Distinctly physical Volumetric Sphere markers for spacecraft distinguishing them from 2D points
        objectsData={[...connectedPointsData, ...blackoutSats.map(sat => ({
          lat: sat.lat,
          lng: sat.lng,
          altitude: sat.alt,
          color: "#424242"
        }))]}
        objectLat="lat"
        objectLng="lng"
        objectAltitude="altitude"
        objectThreeObject={(d: any) => {
          // Satellites draw physically separate glowing 3D models floating alongside their HTML labels
          const material = new THREE.MeshBasicMaterial({ color: d.color })
          return new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 16), material)
        }}
      />
      
      {/* Glow overlay effect */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-radial from-transparent via-transparent to-[#0a0a0f] opacity-60" />
      </div>
    </div>
  )
}
