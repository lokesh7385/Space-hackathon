"use client"

import { useEffect, useState } from "react"
import { Globe2, Zap, Radio, Target } from "lucide-react"

export function MiniStats() {
  const [orbitNumber, setOrbitNumber] = useState(14523)
  const [dataRate, setDataRate] = useState(2.4)
  
  useEffect(() => {
    const interval = setInterval(() => {
      setOrbitNumber((prev) => prev + 1)
      setDataRate((prev) => Math.max(1.8, Math.min(3.2, prev + (Math.random() - 0.5) * 0.2)))
    }, 5000)
    return () => clearInterval(interval)
  }, [])
  
  return (
    <div className="flex items-center gap-4">
      <MiniStatCard
        icon={<Globe2 className="w-4 h-4" />}
        label="Orbits Today"
        value={orbitNumber.toLocaleString()}
        color="text-primary"
      />
      <MiniStatCard
        icon={<Zap className="w-4 h-4" />}
        label="Data Rate"
        value={`${dataRate.toFixed(1)} Gbps`}
        color="text-accent"
      />
      <MiniStatCard
        icon={<Radio className="w-4 h-4" />}
        label="Ground Stations"
        value="12 / 12"
        color="text-accent"
      />
      <MiniStatCard
        icon={<Target className="w-4 h-4" />}
        label="Tracking Accuracy"
        value="99.97%"
        color="text-primary"
      />
    </div>
  )
}

interface MiniStatCardProps {
  icon: React.ReactNode
  label: string
  value: string
  color: string
}

function MiniStatCard({ icon, label, value, color }: MiniStatCardProps) {
  return (
    <div className="glass rounded-md px-3 py-2 flex items-center gap-2">
      <span className={color}>{icon}</span>
      <div>
        <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</div>
        <div className={`text-xs font-bold tabular-nums ${color}`}>{value}</div>
      </div>
    </div>
  )
}
