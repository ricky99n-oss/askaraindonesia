'use client'

import React, { useRef, useState } from 'react'

interface Props {
  onMove: (x: number, y: number) => void
}

export default function VirtualJoystick({ onMove }: Props) {
  const baseRef = useRef<HTMLDivElement | null>(null)
  const activePointerId = useRef<number | null>(null)
  const [knob, setKnob] = useState({ x: 0, y: 0 })
  const maxRadius = 38

  const updateFromClient = (clientX: number, clientY: number) => {
    const base = baseRef.current
    if (!base) return
    const rect = base.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    let dx = clientX - cx
    let dy = clientY - cy
    const dist = Math.hypot(dx, dy)
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius
      dy = (dy / dist) * maxRadius
    }
    setKnob({ x: dx, y: dy })
    // Screen Y down = backward (-1), Y up = forward (+1)
    onMove(dx / maxRadius, -dy / maxRadius)
  }

  const reset = () => {
    activePointerId.current = null
    setKnob({ x: 0, y: 0 })
    onMove(0, 0)
  }

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        e.stopPropagation()
        activePointerId.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        updateFromClient(e.clientX, e.clientY)
      }}
      onPointerMove={(e) => {
        if (activePointerId.current !== e.pointerId) return
        e.stopPropagation()
        updateFromClient(e.clientX, e.clientY)
      }}
      onPointerUp={(e) => {
        if (activePointerId.current !== e.pointerId) return
        e.stopPropagation()
        reset()
      }}
      onPointerCancel={reset}
      className="relative flex h-28 w-28 touch-none select-none items-center justify-center rounded-full border border-white/25 bg-slate-950/55 shadow-2xl backdrop-blur-xl"
    >
      <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-white/15" />
      <div
        className="pointer-events-none h-11 w-11 rounded-full border border-white/40 bg-gradient-to-br from-[#3F00FF] to-[#FF8C00] shadow-lg"
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
      />
      <span className="pointer-events-none absolute -bottom-5 text-[10px] font-semibold uppercase tracking-wider text-white/75 drop-shadow">
        Gerak
      </span>
    </div>
  )
}
