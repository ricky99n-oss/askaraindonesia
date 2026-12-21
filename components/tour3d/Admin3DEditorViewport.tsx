'use client'

import React, { useEffect, useRef, useState, useCallback } from 'react'
import {
  Camera,
  Crosshair,
  Edit3,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  Save,
  Sliders,
  Sun,
  Sunset,
  Moon,
  Sunrise,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import {
  CATEGORY_META,
  DEFAULT_LIGHTING_CONFIG,
  HOTSPOT_CATEGORIES,
  type Hotspot3D,
  type HotspotCategory,
  type LightingConfig,
  type Scene3D,
  type SpecItem,
  type TimeOfDay,
  type Vec3,
} from '@/lib/tour3d/types'
import {
  Tour3DEngine,
  type ProjectedPin,
  type SurfaceHitResult,
} from './engine/Tour3DEngine'
import {
  FALLBACK_DEMO_HOTSPOTS,
  FALLBACK_DEMO_SCENE,
} from './engine/FallbackHouseBuilder'
import { upload3DAssetWithProgress } from './engine/uploadClient'

interface Props {
  scenes: Scene3D[]
  selectedSceneId: string | null
  onSelectScene: (id: string) => void
  onSceneUpdated: () => Promise<void>
}

interface HotspotFormState {
  id: string | null
  title: string
  category: HotspotCategory
  room_name: string
  order_index: number
  position: Vec3
  camera_pos: Vec3
  camera_target: Vec3
  summary: string
  content_html: string
  specs_json: SpecItem[]
  media_urls: string[]
  media_storage_paths: string[]
}

const EMPTY_FORM: HotspotFormState = {
  id: null,
  title: '',
  category: 'STRUKTUR',
  room_name: 'Ruang Tamu',
  order_index: 0,
  position: { x: 0, y: 1.5, z: 0 },
  camera_pos: { x: 3, y: 2.2, z: 5 },
  camera_target: { x: 0, y: 1.5, z: 0 },
  summary: '',
  content_html: '',
  specs_json: [{ label: '', value: '' }],
  media_urls: [],
  media_storage_paths: [],
}

export default function Admin3DEditorViewport({
  scenes,
  selectedSceneId,
  onSelectScene,
  onSceneUpdated,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<Tour3DEngine | null>(null)
  const pinElsRef = useRef<Map<string, HTMLButtonElement>>(new Map())

  const activeScene =
    scenes.find((s) => s.id === selectedSceneId) ?? scenes[0] ?? null
  const isDemoMode = !activeScene

  const [hotspots, setHotspots] = useState<Hotspot3D[]>([])
  const [loadingScene, setLoadingScene] = useState(true)
  const [loadPercent, setLoadPercent] = useState(0)
  const [loadStage, setLoadStage] = useState('Menyiapkan 3D Editor...')
  const [loadError, setLoadError] = useState<string | null>(null)

  const [pinMode, setPinMode] = useState(false)
  const [showLightingPanel, setShowLightingPanel] = useState(false)
  const [lighting, setLighting] = useState<LightingConfig>({
    ...DEFAULT_LIGHTING_CONFIG,
  })
  const [savingLighting, setSavingLighting] = useState(false)
  const [savingSpawn, setSavingSpawn] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<HotspotFormState>(EMPTY_FORM)
  const [savingHotspot, setSavingHotspot] = useState(false)
  const [uploadingMedia, setUploadingMedia] = useState(false)
  const [mediaProgress, setMediaProgress] = useState(0)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text })
    setTimeout(() => {
      setToast((curr) => (curr?.text === text ? null : curr))
    }, 4000)
  }, [])

  // Fetch hotspots for selected scene
  const fetchSceneHotspots = useCallback(async (sceneId: string) => {
    try {
      const res = await fetch(`/api/3d/admin/scenes/${sceneId}/hotspots`)
      const data = (await res.json().catch(() => ({}))) as {
        hotspots?: Hotspot3D[]
      }
      if (res.ok && Array.isArray(data.hotspots)) {
        setHotspots(data.hotspots)
      }
    } catch {
      // ignore
    }
  }, [])

  const handleSurfacePick = useCallback(
    (hit: SurfaceHitResult) => {
      if (isDemoMode) {
        showToast(
          'err',
          'Unggah model .glb terlebih dahulu di Tab 2 untuk menyimpan hotspot ke database.'
        )
        return
      }
      setPinMode(false)
      engineRef.current?.setPinPlacementMode(false)
      setForm({
        ...EMPTY_FORM,
        order_index: hotspots.length + 1,
        position: hit.position,
        camera_pos: hit.cameraPos,
        camera_target: hit.cameraTarget,
        specs_json: [{ label: '', value: '' }],
      })
      setFormOpen(true)
    },
    [hotspots.length, isDemoMode, showToast]
  )

  const handleSurfacePickRef = useRef(handleSurfacePick)
  handleSurfacePickRef.current = handleSurfacePick

  // Mount Three.js Engine once
  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const engine = new Tour3DEngine({
      container: el,
      quality: 'medium',
      initialMode: 'orbit',
      enablePinPlacement: false,
      onLoadProgress: (pct, stage) => {
        setLoadPercent(pct)
        setLoadStage(stage)
      },
      onLoadComplete: () => {
        setLoadingScene(false)
        setLoadError(null)
      },
      onLoadError: (msg) => {
        setLoadingScene(false)
        setLoadError(msg)
      },
      onSurfacePick: (hit) => handleSurfacePickRef.current(hit),
      onProjectPins: (projected: ProjectedPin[]) => {
        for (const p of projected) {
          const btn = pinElsRef.current.get(p.id)
          if (!btn) continue
          if (!p.visible) {
            btn.style.opacity = '0'
            btn.style.pointerEvents = 'none'
          } else {
            btn.style.opacity = '1'
            btn.style.pointerEvents = 'auto'
            btn.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(-50%, -50%)`
          }
        }
      },
    })

    engineRef.current = engine
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  // Load selected scene (or fallback demo) whenever activeScene changes
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return

    setLoadingScene(true)
    setLoadPercent(5)
    setLoadError(null)
    setFormOpen(false)
    setPinMode(false)
    engine.setPinPlacementMode(false)

    if (!activeScene) {
      const cfg = FALLBACK_DEMO_SCENE.lighting_config
      setLighting(cfg)
      engine.applyLighting(cfg)
      setHotspots(FALLBACK_DEMO_HOTSPOTS)
      void engine.loadModel(
        '__FALLBACK_DEMO__',
        null,
        FALLBACK_DEMO_SCENE.spawn_pos,
        FALLBACK_DEMO_SCENE.spawn_target
      )
      return
    }

    const cfg: LightingConfig = {
      ...DEFAULT_LIGHTING_CONFIG,
      ...(activeScene.lighting_config || {}),
    }
    setLighting(cfg)
    engine.applyLighting(cfg)
    void fetchSceneHotspots(activeScene.id)
    void engine.loadModel(
      activeScene.model_url,
      activeScene.hdri_url,
      activeScene.spawn_pos,
      activeScene.spawn_target
    )
  }, [activeScene?.id, activeScene?.model_url, activeScene?.hdri_url, fetchSceneHotspots])

  // Sync hotspots to engine for 2D projection
  useEffect(() => {
    engineRef.current?.setHotspots(
      hotspots.map((h) => ({ id: h.id, position: h.position }))
    )
  }, [hotspots])

  // Toggle Pin Placement mode
  const togglePinMode = () => {
    const next = !pinMode
    setPinMode(next)
    engineRef.current?.setPinPlacementMode(next)
  }

  // Real-time lighting adjustment
  const updateLightingField = <K extends keyof LightingConfig>(
    key: K,
    value: LightingConfig[K]
  ) => {
    const next = { ...lighting, [key]: value }
    setLighting(next)
    engineRef.current?.applyLighting(next)
  }

  const saveLighting = async () => {
    if (!activeScene) return
    setSavingLighting(true)
    try {
      const res = await fetch(`/api/3d/admin/scenes/${activeScene.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lighting_config: lighting }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan pencahayaan.')
      await onSceneUpdated()
      showToast('ok', 'Pengaturan pencahayaan berhasil disimpan.')
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal menyimpan.')
    } finally {
      setSavingLighting(false)
    }
  }

  const saveCurrentAsSpawn = async () => {
    if (!activeScene || !engineRef.current) return
    setSavingSpawn(true)
    try {
      const cam = engineRef.current.getCurrentCameraState()
      const res = await fetch(`/api/3d/admin/scenes/${activeScene.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spawn_pos: cam.cameraPos,
          spawn_target: cam.cameraTarget,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan spawn point.')
      await onSceneUpdated()
      showToast('ok', 'Posisi kamera berhasil disimpan sebagai Spawn Point /3d.')
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal menyimpan spawn.')
    } finally {
      setSavingSpawn(false)
    }
  }

  const openEditHotspot = (h: Hotspot3D) => {
    engineRef.current?.flyTo(h.camera_pos, h.camera_target, 1.0)
    if (isDemoMode) return
    setForm({
      id: h.id,
      title: h.title,
      category: h.category,
      room_name: h.room_name,
      order_index: h.order_index,
      position: h.position,
      camera_pos: h.camera_pos,
      camera_target: h.camera_target,
      summary: h.summary,
      content_html: h.content_html,
      specs_json:
        Array.isArray(h.specs_json) && h.specs_json.length > 0
          ? h.specs_json
          : [{ label: '', value: '' }],
      media_urls: Array.isArray(h.media_urls) ? h.media_urls : [],
      media_storage_paths: Array.isArray(h.media_storage_paths)
        ? h.media_storage_paths
        : [],
    })
    setFormOpen(true)
  }

  const handleUploadHotspotMedia = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploadingMedia(true)
    setMediaProgress(0)
    try {
      const nextUrls = [...form.media_urls]
      const nextPaths = [...form.media_storage_paths]
      for (let i = 0; i < files.length; i++) {
        const f = files[i]
        const uploaded = await upload3DAssetWithProgress('media', f, (pct) => {
          setMediaProgress(pct)
        })
        nextUrls.push(uploaded.publicUrl)
        nextPaths.push(uploaded.storagePath)
      }
      setForm((prev) => ({
        ...prev,
        media_urls: nextUrls,
        media_storage_paths: nextPaths,
      }))
      showToast('ok', `${files.length} foto detail berhasil diunggah.`)
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal mengunggah foto.')
    } finally {
      setUploadingMedia(false)
      setMediaProgress(0)
    }
  }

  const handleSaveHotspot = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeScene) return
    if (!form.title.trim()) {
      showToast('err', 'Judul hotspot wajib diisi.')
      return
    }

    setSavingHotspot(true)
    try {
      const cleanedSpecs = form.specs_json.filter(
        (s) => s.label.trim() || s.value.trim()
      )
      const payload = {
        title: form.title.trim(),
        category: form.category,
        room_name: form.room_name.trim() || 'Umum',
        order_index: form.order_index,
        position: form.position,
        camera_pos: form.camera_pos,
        camera_target: form.camera_target,
        summary: form.summary.trim(),
        content_html: form.content_html.trim(),
        specs_json: cleanedSpecs,
        media_urls: form.media_urls,
        media_storage_paths: form.media_storage_paths,
      }

      const url = form.id
        ? `/api/3d/admin/hotspots/${form.id}`
        : `/api/3d/admin/scenes/${activeScene.id}/hotspots`
      const method = form.id ? 'PUT' : 'POST'

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan hotspot.')

      await fetchSceneHotspots(activeScene.id)
      await onSceneUpdated()
      setFormOpen(false)
      showToast(
        'ok',
        form.id ? 'Hotspot berhasil diperbarui.' : 'Hotspot 3D baru berhasil dipasang!'
      )
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal menyimpan hotspot.')
    } finally {
      setSavingHotspot(false)
    }
  }

  const handleDeleteHotspot = async (id: string) => {
    if (!activeScene) return
    if (!window.confirm('Hapus titik edukasi hotspot ini beserta foto pendukungnya?')) {
      return
    }
    try {
      const res = await fetch(`/api/3d/admin/hotspots/${id}`, {
        method: 'DELETE',
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(d.error || 'Gagal menghapus hotspot.')
      }
      await fetchSceneHotspots(activeScene.id)
      await onSceneUpdated()
      if (form.id === id) setFormOpen(false)
      showToast('ok', 'Hotspot berhasil dihapus.')
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Gagal menghapus.')
    }
  }

  return (
    <div className="flex h-[calc(100vh-120px)] min-h-[620px] flex-col gap-3">
      {/* Top Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-white/10 bg-slate-900/90 px-4 py-3 backdrop-blur-xl">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={activeScene?.id ?? '__demo__'}
            onChange={(e) => {
              if (e.target.value !== '__demo__') onSelectScene(e.target.value)
            }}
            className="rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-xs font-semibold text-white outline-none focus:border-indigo-500"
          >
            {scenes.length === 0 ? (
              <option value="__demo__">Demo Rumah Askara (Belum ada .glb)</option>
            ) : (
              scenes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.is_active ? '★ ' : ''}
                  {s.title} ({s.hotspot_count ?? 0} pin)
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            onClick={togglePinMode}
            disabled={isDemoMode}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              pinMode
                ? 'bg-orange-500 text-white shadow-lg shadow-orange-500/30 ring-2 ring-orange-300/60'
                : 'border border-orange-500/40 bg-orange-500/15 text-orange-300 hover:bg-orange-500/25 disabled:opacity-40'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            {pinMode ? 'Klik Permukaan 3D Sekarang...' : 'Mode Tambah Hotspot (+)'}
          </button>

          <button
            type="button"
            onClick={saveCurrentAsSpawn}
            disabled={isDemoMode || savingSpawn}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-40"
          >
            {savingSpawn ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Camera className="h-3.5 w-3.5 text-sky-400" />
            )}
            Simpan Kamera sebagai Spawn Point
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowLightingPanel((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
            showLightingPanel
              ? 'bg-indigo-600 text-white'
              : 'border border-white/10 bg-white/5 text-slate-200 hover:bg-white/10'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          Pencahayaan & Waktu
        </button>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            toast.type === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-200'
              : 'border-red-500/30 bg-red-500/15 text-red-200'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-red-400" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Main Split Workspace: 3D Viewport + Sidebar */}
      <div className="grid flex-1 grid-cols-1 gap-3 overflow-hidden lg:grid-cols-12">
        {/* Left: Interactive 3D Canvas */}
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-950 lg:col-span-8 min-h-[420px]">
          <div ref={containerRef} className="h-full w-full" />

          {/* Projected 3D Pins Overlay */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {hotspots.map((h, idx) => {
              const meta = CATEGORY_META[h.category] || CATEGORY_META.STRUKTUR
              return (
                <button
                  key={h.id}
                  type="button"
                  ref={(el) => {
                    if (el) pinElsRef.current.set(h.id, el)
                    else pinElsRef.current.delete(h.id)
                  }}
                  onClick={() => openEditHotspot(h)}
                  style={{ opacity: 0 }}
                  title={`${h.title} (${h.room_name})`}
                  className="pointer-events-auto absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[11px] font-bold text-white shadow-lg transition-transform hover:scale-110"
                >
                  <span
                    className="absolute inset-0 rounded-full opacity-90"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span className="relative z-10">{idx + 1}</span>
                </button>
              )
            })}
          </div>

          {/* Pin Placement Banner */}
          {pinMode && (
            <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full border border-orange-400/50 bg-orange-600/90 px-4 py-1.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md">
              Klik langsung pada objek 3D (kolom, dinding, atap, MEP) untuk memasang pin!
            </div>
          )}

          {/* Demo Banner */}
          {isDemoMode && !loadingScene && (
            <div className="absolute bottom-4 left-4 right-4 rounded-xl border border-amber-400/30 bg-slate-950/85 px-4 py-2.5 text-xs text-amber-200 backdrop-blur-md">
              Menampilkan <strong>Rumah Demo Bawaan</strong>. Unggah file <code>.glb</code> Anda di tab <strong>Manajemen Model 3D</strong> untuk mulai menaruh hotspot kustom.
            </div>
          )}

          {/* Real-Time Lighting Floating Panel */}
          {showLightingPanel && (
            <div className="absolute right-4 top-4 z-20 w-72 rounded-2xl border border-white/15 bg-slate-950/90 p-4 shadow-2xl backdrop-blur-xl">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
                  Lighting Real-Time
                </h3>
                <button
                  type="button"
                  onClick={() => setShowLightingPanel(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>Exposure</span>
                    <span className="font-mono text-orange-300">{lighting.exposure.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={2.4}
                    step={0.05}
                    value={lighting.exposure}
                    onChange={(e) => updateLightingField('exposure', Number(e.target.value))}
                    className="w-full accent-orange-500"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>Sun Intensity</span>
                    <span className="font-mono text-orange-300">{lighting.sunIntensity.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={6}
                    step={0.1}
                    value={lighting.sunIntensity}
                    onChange={(e) => updateLightingField('sunIntensity', Number(e.target.value))}
                    className="w-full accent-orange-500"
                  />
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-slate-300">
                    <span>Ambient Intensity</span>
                    <span className="font-mono text-orange-300">{lighting.ambientIntensity.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={lighting.ambientIntensity}
                    onChange={(e) =>
                      updateLightingField('ambientIntensity', Number(e.target.value))
                    }
                    className="w-full accent-orange-500"
                  />
                </div>

                <div>
                  <span className="mb-1.5 block text-slate-300">Time of Day</span>
                  <div className="grid grid-cols-4 gap-1.5">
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
                        onClick={() => updateLightingField('timeOfDay', id)}
                        className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-[11px] font-medium transition ${
                          lighting.timeOfDay === id
                            ? 'border-orange-400 bg-orange-500/20 text-orange-200'
                            : 'border-white/10 bg-white/5 text-slate-400 hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={saveLighting}
                  disabled={isDemoMode || savingLighting}
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-40"
                >
                  {savingLighting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Simpan Pengaturan
                </button>
              </div>
            </div>
          )}

          {/* Loading Overlay */}
          {loadingScene && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-sm">
              <Loader2 className="h-8 w-8 animate-spin text-orange-400" />
              <p className="mt-3 text-sm font-semibold text-white">{loadStage}</p>
              <div className="mt-3 h-1.5 w-56 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] transition-all duration-300"
                  style={{ width: `${loadPercent}%` }}
                />
              </div>
              <span className="mt-1.5 font-mono text-xs text-slate-400">
                {loadPercent}%
              </span>
            </div>
          )}

          {loadError && (
            <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/95 p-6 text-center">
              <AlertTriangle className="h-10 w-10 text-red-400" />
              <p className="mt-3 text-sm font-semibold text-red-200">{loadError}</p>
            </div>
          )}
        </div>

        {/* Right: Hotspot List OR Hotspot CRUD Form */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/90 lg:col-span-4">
          {formOpen ? (
            <form
              onSubmit={handleSaveHotspot}
              className="flex h-full flex-col overflow-hidden"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <h3 className="text-sm font-bold text-white">
                  {form.id ? 'Edit Titik Hotspot' : 'Tambah Titik Hotspot Baru'}
                </h3>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-3.5 overflow-y-auto p-4 text-xs">
                {/* Auto Coordinates Info */}
                <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-indigo-200">
                      Koordinat 3D Pin (Auto)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const cam = engineRef.current?.getCurrentCameraState()
                        if (cam) {
                          setForm((prev) => ({
                            ...prev,
                            camera_pos: cam.cameraPos,
                            camera_target: cam.cameraTarget,
                          }))
                          showToast('ok', 'Sudut kamera Fly-To diperbarui dari viewport.')
                        }
                      }}
                      className="rounded-lg bg-indigo-500/30 px-2 py-1 text-[11px] font-semibold text-indigo-100 hover:bg-indigo-500/50"
                    >
                      Ambil Kamera Saat Ini
                    </button>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-slate-300">
                    Pin: X:{form.position.x} Y:{form.position.y} Z:{form.position.z}
                  </p>
                  <p className="font-mono text-[11px] text-slate-400">
                    Cam: X:{form.camera_pos.x} Y:{form.camera_pos.y} Z:{form.camera_pos.z}
                  </p>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-300">
                    Judul Titik Edukasi *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    placeholder="Contoh: Kolom Struktur K1 30x30 cm"
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-300">
                      Kategori *
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          category: e.target.value as HotspotCategory,
                        })
                      }
                      className="w-full rounded-xl border border-white/10 bg-slate-950 px-2.5 py-2 text-white outline-none focus:border-indigo-500"
                    >
                      {HOTSPOT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {CATEGORY_META[c].label} ({c})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-300">
                      Ruangan / Area *
                    </label>
                    <input
                      type="text"
                      value={form.room_name}
                      onChange={(e) => setForm({ ...form, room_name: e.target.value })}
                      placeholder="Ruang Tamu / Fasad / Atap"
                      className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="mb-1 block font-semibold text-slate-300">
                      Ringkasan Singkat (Hover Tooltip)
                    </label>
                    <input
                      type="text"
                      value={form.summary}
                      onChange={(e) => setForm({ ...form, summary: e.target.value })}
                      placeholder="Ringkasan 1 kalimat saat hover..."
                      className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-300">
                      Urutan Tour
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.order_index}
                      onChange={(e) =>
                        setForm({ ...form, order_index: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-300">
                    Penjelasan Teknis Lengkap (HTML / Teks)
                  </label>
                  <textarea
                    rows={4}
                    value={form.content_html}
                    onChange={(e) =>
                      setForm({ ...form, content_html: e.target.value })
                    }
                    placeholder="Jelaskan fungsi struktural, metode pelaksanaan, standar SNI, dsb..."
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2 text-white outline-none focus:border-indigo-500"
                  />
                </div>

                {/* Dynamic Specs Builder */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="font-semibold text-slate-300">
                      Tabel Spesifikasi Teknis
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          specs_json: [...prev.specs_json, { label: '', value: '' }],
                        }))
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold text-orange-300 hover:bg-white/15"
                    >
                      <Plus className="h-3 w-3" /> Tambah Baris
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {form.specs_json.map((spec, idx) => (
                      <div key={idx} className="flex gap-1.5">
                        <input
                          type="text"
                          value={spec.label}
                          onChange={(e) => {
                            const next = [...form.specs_json]
                            next[idx] = { ...next[idx], label: e.target.value }
                            setForm({ ...form, specs_json: next })
                          }}
                          placeholder="Label (Mutu Beton)"
                          className="w-1/2 rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-white outline-none focus:border-indigo-500"
                        />
                        <input
                          type="text"
                          value={spec.value}
                          onChange={(e) => {
                            const next = [...form.specs_json]
                            next[idx] = { ...next[idx], value: e.target.value }
                            setForm({ ...form, specs_json: next })
                          }}
                          placeholder="Nilai (K-300)"
                          className="w-1/2 rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-white outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = form.specs_json.filter((_, i) => i !== idx)
                            setForm({
                              ...form,
                              specs_json: next.length ? next : [{ label: '', value: '' }],
                            })
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Detail Photo / CAD Gallery Upload */}
                <div>
                  <label className="mb-1.5 block font-semibold text-slate-300">
                    Galeri Foto Detail / Potongan CAD
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-slate-950/60 p-3 text-slate-300 transition hover:border-orange-400/60 hover:text-white">
                    <ImagePlus className="h-4 w-4 text-orange-400" />
                    <span>
                      {uploadingMedia
                        ? `Mengunggah foto... ${mediaProgress}%`
                        : 'Pilih Foto Detail / CAD (.jpg, .png, .webp)'}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      multiple
                      disabled={uploadingMedia}
                      onChange={(e) => void handleUploadHotspotMedia(e.target.files)}
                      className="hidden"
                    />
                  </label>

                  {form.media_urls.length > 0 && (
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {form.media_urls.map((url, idx) => (
                        <div
                          key={url + idx}
                          className="group relative aspect-video overflow-hidden rounded-lg border border-white/10 bg-slate-950"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={url}
                            alt={`Detail ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((prev) => ({
                                ...prev,
                                media_urls: prev.media_urls.filter((_, i) => i !== idx),
                                media_storage_paths: prev.media_storage_paths.filter(
                                  (_, i) => i !== idx
                                ),
                              }))
                            }
                            className="absolute right-1 top-1 rounded-full bg-black/75 p-1 text-red-300 hover:bg-red-600 hover:text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 border-t border-white/10 p-3.5">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="flex-1 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-semibold text-slate-300 hover:bg-white/10"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingHotspot || uploadingMedia}
                  className="flex flex-[2] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] py-2.5 text-xs font-semibold text-white shadow-lg hover:brightness-110 disabled:opacity-50"
                >
                  {savingHotspot ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  {form.id ? 'Simpan Perubahan' : 'Pasang Hotspot'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex h-full flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Daftar Hotspot ({hotspots.length})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Klik item untuk Fly-To kamera ke titik pin.
                  </p>
                </div>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto p-3">
                {hotspots.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 py-12 px-4 text-center">
                    <MapPin className="h-8 w-8 text-slate-600" />
                    <p className="mt-2 text-xs font-semibold text-slate-300">
                      Belum ada titik edukasi terpasang
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Aktifkan tombol &ldquo;Mode Tambah Hotspot (+)&rdquo; lalu klik langsung pada permukaan 3D.
                    </p>
                  </div>
                ) : (
                  hotspots.map((h, idx) => {
                    const meta = CATEGORY_META[h.category] || CATEGORY_META.STRUKTUR
                    return (
                      <div
                        key={h.id}
                        className="group rounded-xl border border-white/10 bg-slate-950/70 p-3 transition hover:border-white/25"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              engineRef.current?.flyTo(h.camera_pos, h.camera_target, 1.0)
                            }
                            className="flex-1 text-left"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                                style={{ backgroundColor: meta.color }}
                              >
                                {idx + 1}
                              </span>
                              <span className="line-clamp-1 text-xs font-semibold text-white group-hover:text-orange-300">
                                {h.title}
                              </span>
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-7">
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${meta.bg} ${meta.border} text-white`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {h.room_name}
                              </span>
                            </div>
                          </button>

                          {!isDemoMode && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditHotspot(h)}
                                title="Edit hotspot"
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteHotspot(h.id)}
                                title="Hapus hotspot"
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
