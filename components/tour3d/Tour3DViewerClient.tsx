'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Compass,
  Footprints,
  HelpCircle,
  Home,
  Layers,
  MapPin,
  Moon,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  X,
  ZoomIn,
} from 'lucide-react'
import {
  CATEGORY_META,
  DEFAULT_LIGHTING_CONFIG,
  HOTSPOT_CATEGORIES,
  type Hotspot3D,
  type HotspotCategory,
  type QualityPreset,
  type Scene3D,
  type TimeOfDay,
} from '@/lib/tour3d/types'
import {
  Tour3DEngine,
  type NavigationMode,
  type ProjectedPin,
} from './engine/Tour3DEngine'
import {
  FALLBACK_DEMO_HOTSPOTS,
  FALLBACK_DEMO_SCENE,
} from './engine/FallbackHouseBuilder'
import VirtualJoystick from './VirtualJoystick'

/** Lightweight HTML sanitizer for admin educational content */
function sanitizeEducationHtml(raw: string): string {
  if (!raw) return ''
  // If plain text without HTML tags, convert paragraphs nicely
  const looksLikeHtml = /<\/?[a-z][\s\S]*>/i.test(raw)
  const cleaned = raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<(iframe|object|embed|form|input|button)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')

  if (!looksLikeHtml) {
    return cleaned
      .split(/\n{2,}/)
      .map(
        (p) =>
          `<p>${p
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/\n/g, '<br/>')}</p>`
      )
      .join('')
  }
  return cleaned
}

export default function Tour3DViewerClient() {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<Tour3DEngine | null>(null)
  const pinElsRef = useRef<Map<string, HTMLDivElement>>(new Map())

  const [sceneData, setSceneData] = useState<Scene3D | null>(null)
  const [allHotspots, setAllHotspots] = useState<Hotspot3D[]>([])
  const [isFallbackDemo, setIsFallbackDemo] = useState(false)

  const [loading, setLoading] = useState(true)
  const [loadPercent, setLoadPercent] = useState(5)
  const [loadStage, setLoadStage] = useState('Menghubungkan ke Askara 3D Engine...')
  const [loadError, setLoadError] = useState<string | null>(null)

  const [navMode, setNavMode] = useState<NavigationMode>('orbit')
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day')
  const [quality, setQuality] = useState<QualityPreset>('medium')
  const [pointerLocked, setPointerLocked] = useState(false)

  const [selectedCategory, setSelectedCategory] = useState<HotspotCategory | 'ALL'>('ALL')
  const [selectedRoom, setSelectedRoom] = useState<string>('ALL')
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null)
  const [hoveredHotspotId, setHoveredHotspotId] = useState<string | null>(null)
  const [showFilters, setShowFilters] = useState(true)
  const [showHelp, setShowHelp] = useState(false)
  const [lightboxImage, setLightboxImage] = useState<string | null>(null)
  const [isTouchDevice, setIsTouchDevice] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const touch =
        'ontouchstart' in window ||
        navigator.maxTouchPoints > 0 ||
        window.innerWidth < 768
      setIsTouchDevice(touch)
      if (window.innerWidth < 768) {
        setShowFilters(false)
      }
    }
  }, [])

  // Derived unique rooms
  const rooms = useMemo(() => {
    const set = new Set<string>()
    for (const h of allHotspots) {
      if (h.room_name) set.add(h.room_name)
    }
    return Array.from(set)
  }, [allHotspots])

  // Filtered hotspots
  const visibleHotspots = useMemo(() => {
    return allHotspots.filter((h) => {
      if (selectedCategory !== 'ALL' && h.category !== selectedCategory) return false
      if (selectedRoom !== 'ALL' && h.room_name !== selectedRoom) return false
      return true
    })
  }, [allHotspots, selectedCategory, selectedRoom])

  const activeHotspot = useMemo(
    () => allHotspots.find((h) => h.id === activeHotspotId) ?? null,
    [allHotspots, activeHotspotId]
  )

  const activeTourIndex = useMemo(() => {
    if (!activeHotspotId) return -1
    return visibleHotspots.findIndex((h) => h.id === activeHotspotId)
  }, [visibleHotspots, activeHotspotId])

  // Initialize Three.js Engine and fetch active scene
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    let cancelled = false

    const engine = new Tour3DEngine({
      container: el,
      quality: 'medium',
      initialMode: 'orbit',
      enablePinPlacement: false,
      onLoadProgress: (pct, stage) => {
        if (!cancelled) {
          setLoadPercent(pct)
          setLoadStage(stage)
        }
      },
      onLoadComplete: () => {
        if (!cancelled) {
          setTimeout(() => setLoading(false), 260)
        }
      },
      onLoadError: (msg) => {
        if (!cancelled) {
          setLoadError(msg)
          setLoading(false)
        }
      },
      onPointerLockChange: (locked) => {
        if (!cancelled) setPointerLocked(locked)
      },
      onProjectPins: (projected: ProjectedPin[]) => {
        for (const p of projected) {
          const node = pinElsRef.current.get(p.id)
          if (!node) continue
          if (!p.visible) {
            node.style.opacity = '0'
            node.style.pointerEvents = 'none'
          } else {
            const scale = Math.max(0.75, Math.min(1.08, 12 / Math.max(5, p.distance)))
            node.style.opacity = '1'
            node.style.pointerEvents = 'auto'
            node.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%) scale(${scale.toFixed(3)})`
          }
        }
      },
    })

    engineRef.current = engine

    ;(async () => {
      try {
        setLoadPercent(10)
        setLoadStage('Mengambil konfigurasi scene aktif...')
        const res = await fetch('/api/3d/active-scene')
        const data = (await res.json().catch(() => null)) as {
          scene?: Scene3D | null
          hotspots?: Hotspot3D[]
          fallbackMode?: boolean
        } | null

        if (cancelled) return

        if (res.ok && data?.scene) {
          setSceneData(data.scene)
          setAllHotspots(Array.isArray(data.hotspots) ? data.hotspots : [])
          setIsFallbackDemo(false)
          const cfg = {
            ...DEFAULT_LIGHTING_CONFIG,
            ...(data.scene.lighting_config || {}),
          }
          setTimeOfDay(cfg.timeOfDay)
          engine.applyLighting(cfg)
          await engine.loadModel(
            data.scene.model_url,
            data.scene.hdri_url,
            data.scene.spawn_pos,
            data.scene.spawn_target
          )
        } else {
          // Photorealistic Fallback Demo House
          setSceneData(FALLBACK_DEMO_SCENE)
          setAllHotspots(FALLBACK_DEMO_HOTSPOTS)
          setIsFallbackDemo(true)
          setTimeOfDay(FALLBACK_DEMO_SCENE.lighting_config.timeOfDay)
          engine.applyLighting(FALLBACK_DEMO_SCENE.lighting_config)
          await engine.loadModel(
            '__FALLBACK_DEMO__',
            null,
            FALLBACK_DEMO_SCENE.spawn_pos,
            FALLBACK_DEMO_SCENE.spawn_target
          )
        }
      } catch {
        if (cancelled) return
        setSceneData(FALLBACK_DEMO_SCENE)
        setAllHotspots(FALLBACK_DEMO_HOTSPOTS)
        setIsFallbackDemo(true)
        await engine.loadModel(
          '__FALLBACK_DEMO__',
          null,
          FALLBACK_DEMO_SCENE.spawn_pos,
          FALLBACK_DEMO_SCENE.spawn_target
        )
      }
    })()

    return () => {
      cancelled = true
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  // Sync visible hotspots to 3D projection engine
  useEffect(() => {
    engineRef.current?.setHotspots(
      visibleHotspots.map((h) => ({ id: h.id, position: h.position }))
    )
  }, [visibleHotspots])

  const focusHotspot = useCallback((h: Hotspot3D) => {
    setActiveHotspotId(h.id)
    engineRef.current?.exitPointerLock()
    engineRef.current?.flyTo(h.camera_pos, h.camera_target, 1.2)
  }, [])

  const handleGuidedStep = (dir: -1 | 1) => {
    if (visibleHotspots.length === 0) return
    const nextIdx =
      activeTourIndex === -1
        ? dir === 1
          ? 0
          : visibleHotspots.length - 1
        : (activeTourIndex + dir + visibleHotspots.length) % visibleHotspots.length
    focusHotspot(visibleHotspots[nextIdx])
  }

  const handleSelectRoom = (room: string) => {
    setSelectedRoom(room)
    if (room === 'ALL') {
      if (sceneData) {
        engineRef.current?.flyTo(sceneData.spawn_pos, sceneData.spawn_target, 1.1)
      }
      return
    }
    const firstInRoom = allHotspots.find((h) => h.room_name === room)
    if (firstInRoom) {
      engineRef.current?.flyTo(firstInRoom.camera_pos, firstInRoom.camera_target, 1.15)
    }
  }

  const switchNavMode = (mode: NavigationMode) => {
    setNavMode(mode)
    engineRef.current?.setNavigationMode(mode)
  }

  const switchTimeOfDay = (tod: TimeOfDay) => {
    setTimeOfDay(tod)
    engineRef.current?.applyLighting({ timeOfDay: tod })
  }

  const switchQuality = (q: QualityPreset) => {
    setQuality(q)
    engineRef.current?.setQuality(q)
  }

  const resetToSpawn = () => {
    if (!sceneData) return
    setActiveHotspotId(null)
    engineRef.current?.flyTo(sceneData.spawn_pos, sceneData.spawn_target, 1.1)
  }

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#060913] text-white select-none">
      {/* Fullscreen WebGL2 3D Viewport */}
      <div ref={containerRef} className="absolute inset-0 h-full w-full" />

      {/* 3D Projected Hotspot Pins Overlay */}
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {visibleHotspots.map((h, idx) => {
          const meta = CATEGORY_META[h.category] || CATEGORY_META.STRUKTUR
          const isSelected = activeHotspotId === h.id
          const isHovered = hoveredHotspotId === h.id
          return (
            <div
              key={h.id}
              ref={(el) => {
                if (el) pinElsRef.current.set(h.id, el)
                else pinElsRef.current.delete(h.id)
              }}
              style={{ opacity: 0 }}
              className="pointer-events-auto absolute left-0 top-0"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  focusHotspot(h)
                }}
                onMouseEnter={() => setHoveredHotspotId(h.id)}
                onMouseLeave={() =>
                  setHoveredHotspotId((curr) => (curr === h.id ? null : curr))
                }
                className={`group relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-white shadow-xl transition-transform duration-200 ${
                  isSelected ? 'scale-125 ring-4 ring-white/40' : 'hover:scale-115'
                }`}
                style={{ backgroundColor: meta.color }}
              >
                {/* Pulsing radar ring */}
                <span
                  className="pointer-events-none absolute -inset-1.5 animate-ping rounded-full opacity-45"
                  style={{ backgroundColor: meta.color }}
                />
                <span className="relative z-10 text-xs font-extrabold text-white drop-shadow">
                  {idx + 1}
                </span>
              </button>

              {/* Hover Summary Tooltip */}
              {(isHovered || isSelected) && (
                <div className="pointer-events-none absolute bottom-12 left-1/2 z-30 w-56 -translate-x-1/2 rounded-2xl border border-white/20 bg-slate-950/90 p-3 text-left shadow-2xl backdrop-blur-xl">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white"
                      style={{ backgroundColor: meta.color }}
                    >
                      {meta.label}
                    </span>
                    <span className="truncate text-[10px] text-slate-400">
                      {h.room_name}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold leading-snug text-white">
                    {h.title}
                  </p>
                  {h.summary && (
                    <p className="mt-1 line-clamp-2 text-[11px] text-slate-300">
                      {h.summary}
                    </p>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* TOP HUD BAR */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-3 p-3.5 sm:p-5">
        {/* Top-Left Brand & Project Info */}
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-white/15 bg-slate-950/65 px-3.5 py-2.5 shadow-2xl backdrop-blur-xl">
          <Link
            href="/"
            title="Kembali ke Askara Indonesia"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3F00FF] to-[#FF8C00] shadow-lg"
          >
            <Box className="h-5 w-5 text-white" />
          </Link>
          <div className="min-w-0 max-w-[210px] sm:max-w-xs">
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-orange-400">
                Askara 3D Edukasi PKL
              </span>
              {isFallbackDemo && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
                  DEMO
                </span>
              )}
            </div>
            <h1 className="truncate text-xs font-bold text-white sm:text-sm">
              {sceneData?.title || '3D Interactive House Tour'}
            </h1>
          </div>
        </div>

        {/* Top-Right Controls: Nav Mode, Time of Day, Quality, Help, Admin */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {/* Navigation Mode Toggle */}
          <div className="flex items-center rounded-2xl border border-white/15 bg-slate-950/65 p-1 backdrop-blur-xl">
            <button
              type="button"
              onClick={() => switchNavMode('walk')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                navMode === 'walk'
                  ? 'bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] text-white shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Footprints className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Walkthrough</span>
            </button>
            <button
              type="button"
              onClick={() => switchNavMode('orbit')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                navMode === 'orbit'
                  ? 'bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] text-white shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Orbit 360°</span>
            </button>
          </div>

          {/* Time of Day Switcher */}
          <div className="flex items-center rounded-2xl border border-white/15 bg-slate-950/65 p-1 backdrop-blur-xl">
            {(
              [
                { id: 'morning', label: 'Pagi', Icon: Sunrise },
                { id: 'day', label: 'Siang', Icon: Sun },
                { id: 'golden', label: 'Sore', Icon: Sunset },
                { id: 'night', label: 'Malam', Icon: Moon },
              ] as Array<{ id: TimeOfDay; label: string; Icon: typeof Sun }>
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => switchTimeOfDay(id)}
                title={`Waktu: ${label}`}
                className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                  timeOfDay === id
                    ? 'bg-orange-500/30 text-orange-200 ring-1 ring-orange-400/50'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{label}</span>
              </button>
            ))}
          </div>

          {/* Quality Preset */}
          <div className="hidden sm:flex items-center rounded-2xl border border-white/15 bg-slate-950/65 p-1 backdrop-blur-xl">
            {(['low', 'medium', 'ultra'] as QualityPreset[]).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => switchQuality(q)}
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider transition ${
                  quality === q
                    ? 'bg-white/20 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {q}
              </button>
            ))}
          </div>

          {/* Action Icon Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={resetToSpawn}
              title="Kembali ke Titik Awal (Spawn)"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-950/65 text-slate-200 backdrop-blur-xl hover:bg-white/15"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              title="Filter Kategori & Ruangan"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-xl transition ${
                showFilters
                  ? 'border-orange-400/50 bg-orange-500/25 text-orange-200'
                  : 'border-white/15 bg-slate-950/65 text-slate-200 hover:bg-white/15'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              title="Panduan Kontrol"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-950/65 text-slate-200 backdrop-blur-xl hover:bg-white/15"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
            <Link
              href="/3d-admin/login"
              title="Admin Portal 3D"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-950/65 text-slate-300 backdrop-blur-xl hover:bg-white/15 hover:text-orange-300"
            >
              <Shield className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* LEFT HUD: Category Filter & Room Selector */}
      {showFilters && (
        <aside className="pointer-events-auto absolute left-3.5 top-22 z-20 flex max-h-[calc(100vh-190px)] w-60 flex-col gap-3 overflow-y-auto rounded-2xl border border-white/15 bg-slate-950/65 p-3.5 shadow-2xl backdrop-blur-xl sm:left-5">
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              <Layers className="h-3.5 w-3.5 text-orange-400" />
              Filter Bidang Ilmu PKL
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                  selectedCategory === 'ALL'
                    ? 'bg-white text-slate-950'
                    : 'bg-white/10 text-slate-300 hover:bg-white/20'
                }`}
              >
                Semua ({allHotspots.length})
              </button>
              {HOTSPOT_CATEGORIES.map((cat) => {
                const count = allHotspots.filter((h) => h.category === cat).length
                if (count === 0) return null
                const meta = CATEGORY_META[cat]
                const active = selectedCategory === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-white bg-white/20 text-white'
                        : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                    {meta.label} ({count})
                  </button>
                )
              })}
            </div>
          </div>

          {rooms.length > 0 && (
            <div className="border-t border-white/10 pt-3">
              <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Home className="h-3.5 w-3.5 text-sky-400" />
                Teleport Ruangan / Area
              </p>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => handleSelectRoom('ALL')}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition ${
                    selectedRoom === 'ALL'
                      ? 'bg-indigo-600/80 text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <span>Semua Area (Tampak Depan)</span>
                </button>
                {rooms.map((room) => (
                  <button
                    key={room}
                    type="button"
                    onClick={() => handleSelectRoom(room)}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition ${
                      selectedRoom === room
                        ? 'bg-indigo-600/80 text-white'
                        : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">{room}</span>
                    <MapPin className="h-3 w-3 shrink-0 opacity-60" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {navMode === 'walk' && !isTouchDevice && (
            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => engineRef.current?.requestPointerLock()}
                className="w-full rounded-xl border border-sky-400/35 bg-sky-500/15 py-2 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25"
              >
                {pointerLocked
                  ? 'Mode FPS Aktif (ESC keluar)'
                  : 'Kunci Kursor FPS (Game Look)'}
              </button>
            </div>
          )}
        </aside>
      )}

      {/* VIRTUAL JOYSTICK (Mobile / Touch Devices in Walkthrough Mode) */}
      {navMode === 'walk' && isTouchDevice && (
        <div className="pointer-events-auto absolute bottom-24 left-6 z-20">
          <VirtualJoystick
            onMove={(x, y) => engineRef.current?.setJoystickVector(x, y)}
          />
        </div>
      )}

      {/* BOTTOM HUD: Guided Tour Bar */}
      {visibleHotspots.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-white/15 bg-slate-950/75 px-3 py-2 shadow-2xl backdrop-blur-xl">
            <button
              type="button"
              onClick={() => handleGuidedStep(-1)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
              aria-label="Titik sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (activeHotspot) focusHotspot(activeHotspot)
                else handleGuidedStep(1)
              }}
              className="min-w-[160px] max-w-[260px] px-2 text-center"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-orange-400">
                Guided Tour •{' '}
                {activeTourIndex >= 0
                  ? `${activeTourIndex + 1} / ${visibleHotspots.length}`
                  : `${visibleHotspots.length} Titik Edukasi`}
              </p>
              <p className="truncate text-xs font-semibold text-white">
                {activeHotspot
                  ? activeHotspot.title
                  : 'Klik Next untuk mulai tur terpandu'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleGuidedStep(1)}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] text-white shadow transition hover:brightness-110"
              aria-label="Titik berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* RIGHT SIDE DRAWER: Detailed Educational Hotspot Panel */}
      {activeHotspot && (
        <aside className="pointer-events-auto absolute bottom-0 right-0 top-0 z-30 flex w-full max-w-md flex-col border-l border-white/15 bg-[#080d1a]/92 shadow-2xl backdrop-blur-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-white/10 p-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-lg px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
                  style={{
                    backgroundColor:
                      (CATEGORY_META[activeHotspot.category] || CATEGORY_META.STRUKTUR)
                        .color,
                  }}
                >
                  {(CATEGORY_META[activeHotspot.category] || CATEGORY_META.STRUKTUR).label}
                </span>
                <span className="rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                  {activeHotspot.room_name}
                </span>
              </div>
              <h2 className="mt-2.5 text-lg font-bold leading-snug text-white">
                {activeHotspot.title}
              </h2>
              {activeHotspot.summary && (
                <p className="mt-1 text-xs text-slate-400">{activeHotspot.summary}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveHotspotId(null)}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5 text-sm">
            {/* Technical Specs Table */}
            {Array.isArray(activeHotspot.specs_json) &&
              activeHotspot.specs_json.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                  <div className="border-b border-white/10 bg-white/[0.04] px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-orange-300">
                    Spesifikasi Teknis
                  </div>
                  <dl className="divide-y divide-white/5 text-xs">
                    {activeHotspot.specs_json.map((spec, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-4 px-4 py-2.5"
                      >
                        <dt className="text-slate-400">{spec.label}</dt>
                        <dd className="text-right font-semibold text-white">
                          {spec.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

            {/* Detailed Rich Explanation */}
            {activeHotspot.content_html && (
              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  Penjelasan Teknis &amp; Edukasi PKL
                </h3>
                <div
                  className="space-y-2.5 text-xs leading-relaxed text-slate-200 [&_strong]:text-white [&_ul]:list-disc [&_ul]:pl-5 [&_li]:mt-1"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeEducationHtml(activeHotspot.content_html),
                  }}
                />
              </div>
            )}

            {/* Detail / CAD Photo Gallery */}
            {Array.isArray(activeHotspot.media_urls) &&
              activeHotspot.media_urls.length > 0 && (
                <div>
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                    Foto Detail / Potongan CAD ({activeHotspot.media_urls.length})
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5">
                    {activeHotspot.media_urls.map((url, idx) => (
                      <button
                        key={url + idx}
                        type="button"
                        onClick={() => setLightboxImage(url)}
                        className="group relative aspect-video overflow-hidden rounded-xl border border-white/15 bg-slate-900"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`${activeHotspot.title} detail ${idx + 1}`}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition group-hover:opacity-100">
                          <ZoomIn className="h-5 w-5 text-white" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-white/10 p-4 text-xs">
            <button
              type="button"
              onClick={() => handleGuidedStep(-1)}
              className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 font-semibold text-slate-200 hover:bg-white/15"
            >
              <ChevronLeft className="h-4 w-4" /> Sebelumnya
            </button>
            <button
              type="button"
              onClick={() => handleGuidedStep(1)}
              className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] px-4 py-2 font-semibold text-white hover:brightness-110"
            >
              Berikutnya <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </aside>
      )}

      {/* LIGHTBOX IMAGE ZOOM */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            className="absolute right-5 top-5 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightboxImage}
            alt="Zoom detail"
            className="max-h-[90vh] max-w-[92vw] rounded-2xl border border-white/20 object-contain shadow-2xl"
          />
        </div>
      )}

      {/* CONTROLS HELP MODAL */}
      {showHelp && (
        <div
          onClick={() => setShowHelp(false)}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl border border-white/15 bg-[#0b1022] p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Panduan Kontrol 3D House Tour
              </h3>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 space-y-2.5 text-xs text-slate-300">
              <li className="rounded-xl bg-white/5 p-3">
                <strong className="text-orange-300">Mode Walkthrough (FPS):</strong>{' '}
                Gunakan <code>W A S D</code> atau tombol Panah untuk berjalan,{' '}
                <code>Shift</code> untuk berlari, tahan klik kiri + geser mouse untuk menoleh, atau klik lantai untuk <em>Click-to-Move</em>.
              </li>
              <li className="rounded-xl bg-white/5 p-3">
                <strong className="text-sky-300">Mode Orbit 360°:</strong> Geser mouse untuk memutar bangunan dari luar, scroll untuk zoom, dan klik kanan untuk menggeser (pan).
              </li>
              <li className="rounded-xl bg-white/5 p-3">
                <strong className="text-emerald-300">Pin Edukasi PKL:</strong> Klik pin angka berwarna pada struktur, arsitektur, MEP, atau material untuk terbang mulus (<em>Fly-To</em>) dan melihat spesifikasi teknisnya.
              </li>
              <li className="rounded-xl bg-white/5 p-3">
                <strong className="text-purple-300">Perangkat Mobile:</strong> Pilih mode <strong>Walkthrough</strong> untuk memunculkan <em>Virtual Joystick</em> di kiri bawah, dan geser layar kanan untuk melihat sekeliling.
              </li>
            </ul>
          </div>
        </div>
      )}

      {/* INTERACTIVE LOADING SCREEN */}
      {loading && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#060913] px-6 text-center">
          <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3F00FF] to-[#FF8C00] shadow-2xl shadow-indigo-600/40">
            <Box className="h-8 w-8 text-white" />
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.28em] text-orange-400">
            Askara Indonesia • 3D Interactive Tour
          </p>
          <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">
            Memuat Lingkungan 3D Fotorealistis
          </h2>
          <p className="mt-2 text-xs text-slate-400">{loadStage}</p>

          <div className="mt-6 h-2 w-full max-w-sm overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-[#3F00FF] via-indigo-500 to-[#FF8C00] transition-all duration-300"
              style={{ width: `${loadPercent}%` }}
            />
          </div>
          <p className="mt-2 font-mono text-xs font-semibold text-orange-300">
            {loadPercent}%
          </p>

          <div className="mt-8 grid max-w-lg grid-cols-1 gap-2 text-left text-[11px] text-slate-400 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <strong className="block text-white">WASD + Mouse</strong>
              Berjalan bebas seperti game dengan collision tembok.
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <strong className="block text-white">Klik Pin 3D</strong>
              Pelajari struktur, arsitektur, MEP &amp; spesifikasi material.
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <strong className="block text-white">Time of Day</strong>
              Ubah pencahayaan Pagi, Siang, Golden Hour &amp; Malam.
            </div>
          </div>
        </div>
      )}

      {/* LOAD ERROR FALLBACK */}
      {loadError && !loading && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center">
          <p className="text-base font-bold text-red-300">
            Gagal memuat model 3D aktif
          </p>
          <p className="mt-2 max-w-md text-xs text-slate-400">{loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            Muat Ulang Halaman
          </button>
        </div>
      )}
    </div>
  )
}
