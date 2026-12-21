'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Activity,
  AlertCircle,
  Box,
  CheckCircle2,
  CloudUpload,
  Compass,
  Edit3,
  ExternalLink,
  FileBox,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  Menu,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import {
  CATEGORY_META,
  HOTSPOT_CATEGORIES,
  type Admin3D,
  type DashboardStats3D,
  type Scene3D,
} from '@/lib/tour3d/types'
import { upload3DAssetWithProgress } from './engine/uploadClient'
import Admin3DEditorViewport from './Admin3DEditorViewport'

type AdminTab = 'overview' | 'models' | 'editor' | 'settings'

interface Props {
  initialAdmin: Admin3D
}

function formatDateId(iso: string) {
  try {
    return new Date(iso).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export default function Admin3DDashboardClient({ initialAdmin }: Props) {
  const router = useRouter()
  const [admin] = useState<Admin3D>(initialAdmin)
  const [activeTab, setActiveTab] = useState<AdminTab>('overview')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  const [stats, setStats] = useState<DashboardStats3D | null>(null)
  const [scenes, setScenes] = useState<Scene3D[]>([])
  const [selectedEditorSceneId, setSelectedEditorSceneId] = useState<string | null>(
    null
  )
  const [loadingData, setLoadingData] = useState(true)
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  )

  // Upload New Scene Form State
  const [newTitle, setNewTitle] = useState('')
  const [newDesc, setNewDesc] = useState('')
  const [newIsActive, setNewIsActive] = useState(true)
  const [glbFile, setGlbFile] = useState<File | null>(null)
  const [hdrFile, setHdrFile] = useState<File | null>(null)
  const [dragGlb, setDragGlb] = useState(false)
  const [dragHdr, setDragHdr] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadStatusText, setUploadStatusText] = useState('')

  // Edit / Replace Scene Modal State
  const [editScene, setEditScene] = useState<Scene3D | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editDesc, setEditDesc] = useState('')
  const [editGlbFile, setEditGlbFile] = useState<File | null>(null)
  const [editHdrFile, setEditHdrFile] = useState<File | null>(null)
  const [editRemoveHdr, setEditRemoveHdr] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [editProgress, setEditProgress] = useState(0)

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<Scene3D | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  const notify = useCallback((type: 'ok' | 'err', text: string) => {
    setBanner({ type, text })
    setTimeout(() => {
      setBanner((prev) => (prev?.text === text ? null : prev))
    }, 5000)
  }, [])

  const fetchAllData = useCallback(async () => {
    try {
      const [statsRes, scenesRes] = await Promise.all([
        fetch('/api/3d/admin/stats'),
        fetch('/api/3d/admin/scenes'),
      ])
      if (statsRes.status === 401 || scenesRes.status === 401) {
        router.push('/3d-admin/login')
        return
      }
      const statsData = (await statsRes.json().catch(() => null)) as DashboardStats3D | null
      const scenesData = (await scenesRes.json().catch(() => null)) as {
        scenes?: Scene3D[]
      } | null

      if (statsRes.ok && statsData) setStats(statsData)
      if (scenesRes.ok && Array.isArray(scenesData?.scenes)) {
        setScenes(scenesData.scenes)
        setSelectedEditorSceneId((curr) => {
          if (curr && scenesData.scenes!.some((s) => s.id === curr)) return curr
          const active = scenesData.scenes!.find((s) => s.is_active)
          return active?.id ?? scenesData.scenes![0]?.id ?? null
        })
      }
    } finally {
      setLoadingData(false)
    }
  }, [router])

  useEffect(() => {
    void fetchAllData()
  }, [fetchAllData])

  const validateAndSetGlb = (file: File | null, forEdit = false) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.glb')) {
      notify('err', 'Format file tidak valid! Hanya file .glb yang diperbolehkan.')
      return
    }
    if (file.size > 100 * 1024 * 1024) {
      notify('err', 'Ukuran file .glb melebihi batas maksimal 100 MB.')
      return
    }
    if (forEdit) setEditGlbFile(file)
    else setGlbFile(file)
  }

  const validateAndSetHdr = (file: File | null, forEdit = false) => {
    if (!file) return
    if (!file.name.toLowerCase().endsWith('.hdr')) {
      notify('err', 'Format HDRI tidak valid! Hanya file .hdr yang diperbolehkan.')
      return
    }
    if (file.size > 25 * 1024 * 1024) {
      notify('err', 'Ukuran file .hdr melebihi batas maksimal 25 MB.')
      return
    }
    if (forEdit) {
      setEditHdrFile(file)
      setEditRemoveHdr(false)
    } else {
      setHdrFile(file)
    }
  }

  const handleUploadNewScene = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) {
      notify('err', 'Nama proyek 3D wajib diisi.')
      return
    }
    if (!glbFile) {
      notify('err', 'File model .glb wajib dipilih terlebih dahulu.')
      return
    }

    setUploading(true)
    setUploadProgress(0)
    try {
      setUploadStatusText(`Mengunggah model ${glbFile.name}...`)
      const modelUpload = await upload3DAssetWithProgress('model', glbFile, (pct) => {
        setUploadProgress(hdrFile ? Math.round(pct * 0.75) : Math.round(pct * 0.92))
      })

      let hdriUrl: string | null = null
      let hdriStoragePath: string | null = null
      if (hdrFile) {
        setUploadStatusText(`Mengunggah pencahayaan ${hdrFile.name}...`)
        const hdrUpload = await upload3DAssetWithProgress('hdri', hdrFile, (pct) => {
          setUploadProgress(75 + Math.round(pct * 0.2))
        })
        hdriUrl = hdrUpload.publicUrl
        hdriStoragePath = hdrUpload.storagePath
      }

      setUploadStatusText('Menyimpan metadata proyek ke database...')
      setUploadProgress(96)

      const res = await fetch('/api/3d/admin/scenes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDesc.trim(),
          model_url: modelUpload.publicUrl,
          model_storage_path: modelUpload.storagePath,
          file_size_mb: modelUpload.sizeMb,
          hdri_url: hdriUrl,
          hdri_storage_path: hdriStoragePath,
          is_active: newIsActive,
        }),
      })
      const data = (await res.json().catch(() => ({}))) as {
        scene?: Scene3D
        error?: string
      }
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan model 3D.')

      setUploadProgress(100)
      setNewTitle('')
      setNewDesc('')
      setGlbFile(null)
      setHdrFile(null)
      await fetchAllData()
      if (data.scene?.id) setSelectedEditorSceneId(data.scene.id)
      notify('ok', `Model "${data.scene?.title || '3D'}" berhasil diunggah dan disimpan!`)
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengunggah model 3D.')
    } finally {
      setUploading(false)
      setUploadStatusText('')
      setTimeout(() => setUploadProgress(0), 600)
    }
  }

  const handleSetActive = async (scene: Scene3D) => {
    try {
      const res = await fetch(`/api/3d/admin/scenes/${scene.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: true }),
      })
      if (!res.ok) {
        const d = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(d.error || 'Gagal mengaktifkan model.')
      }
      await fetchAllData()
      notify('ok', `"${scene.title}" sekarang aktif di halaman publik /3d!`)
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal set aktif.')
    }
  }

  const openEditModal = (scene: Scene3D) => {
    setEditScene(scene)
    setEditTitle(scene.title)
    setEditDesc(scene.description || '')
    setEditGlbFile(null)
    setEditHdrFile(null)
    setEditRemoveHdr(false)
    setEditProgress(0)
  }

  const handleSaveEditScene = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editScene) return
    setSavingEdit(true)
    setEditProgress(0)
    try {
      const payload: Record<string, unknown> = {
        title: editTitle.trim(),
        description: editDesc.trim(),
      }
      if (editGlbFile) {
        const uploaded = await upload3DAssetWithProgress(
          'model',
          editGlbFile,
          (pct) => setEditProgress(editHdrFile ? Math.round(pct * 0.7) : pct)
        )
        payload.model_url = uploaded.publicUrl
        payload.model_storage_path = uploaded.storagePath
        payload.file_size_mb = uploaded.sizeMb
      }
      if (editHdrFile) {
        const uploaded = await upload3DAssetWithProgress('hdri', editHdrFile, (pct) =>
          setEditProgress(editGlbFile ? 70 + Math.round(pct * 0.3) : pct)
        )
        payload.hdri_url = uploaded.publicUrl
        payload.hdri_storage_path = uploaded.storagePath
      } else if (editRemoveHdr) {
        payload.remove_hdri = true
      }

      const res = await fetch(`/api/3d/admin/scenes/${editScene.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Gagal memperbarui model.')

      await fetchAllData()
      setEditScene(null)
      notify('ok', 'Data & file model 3D berhasil diperbarui.')
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memperbarui model.')
    } finally {
      setSavingEdit(false)
      setEditProgress(0)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/3d/admin/scenes/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Gagal menghapus model.')

      await fetchAllData()
      notify(
        'ok',
        `Model "${deleteTarget.title}", file fisik, dan seluruh hotspotnya telah dihapus.`
      )
      setDeleteTarget(null)
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menghapus.')
    } finally {
      setDeleting(false)
    }
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newPassword !== confirmPassword) {
      notify('err', 'Konfirmasi password baru tidak cocok.')
      return
    }
    setSavingPassword(true)
    try {
      const res = await fetch('/api/3d/auth/password', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Gagal mengganti password.')

      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      notify('ok', 'Password admin berhasil diperbarui!')
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengganti password.')
    } finally {
      setSavingPassword(false)
    }
  }

  const handleLogout = async () => {
    await fetch('/api/3d/auth/logout', { method: 'POST' })
    router.push('/3d-admin/login')
    router.refresh()
  }

  const navItems: Array<{ id: AdminTab; label: string; Icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview & Statistik', Icon: LayoutDashboard },
    { id: 'models', label: 'Manajemen Model 3D', Icon: FileBox },
    { id: 'editor', label: 'Visual 3D Hotspot Editor', Icon: Compass },
    { id: 'settings', label: 'Pengaturan & Logout', Icon: Settings },
  ]

  return (
    <div className="flex min-h-screen bg-[#070a14] text-slate-100">
      {/* Sidebar Desktop */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-68 flex-col border-r border-white/10 bg-[#0b1020]/95 backdrop-blur-2xl transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#3F00FF] to-[#FF8C00] shadow-lg shadow-indigo-600/25">
              <Box className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-orange-400">
                Askara 3D Studio
              </p>
              <h1 className="text-sm font-bold text-white">Admin Portal</h1>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 p-3.5">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveTab(id)
                  setMobileNavOpen(false)
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-xs font-semibold transition ${
                  active
                    ? 'bg-gradient-to-r from-[#3F00FF]/90 to-indigo-600/80 text-white shadow-lg shadow-indigo-600/20'
                    : 'text-slate-400 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </button>
            )
          })}
        </nav>

        <div className="border-t border-white/10 p-4 space-y-2.5">
          <Link
            href="/3d"
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-orange-500/40 bg-orange-500/10 px-3.5 py-2.5 text-xs font-semibold text-orange-300 transition hover:bg-orange-500/20"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Buka Live Tour (/3d)
          </Link>

          <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">
                {admin.name}
              </p>
              <p className="truncate text-[11px] text-slate-400">@{admin.username}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              title="Logout"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-red-500/20 hover:text-red-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Mobile Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#070a14]/85 px-4 py-3.5 backdrop-blur-xl lg:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-xl border border-white/10 p-2 text-slate-300 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-base font-bold text-white">
                {navItems.find((n) => n.id === activeTab)?.label}
              </h2>
              <p className="text-xs text-slate-400">
                askaraindonesia.com/3d — Edukasi PKL Teknik Sipil & Arsitektur
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('models')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-600/20 hover:brightness-110"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload Model 3D Baru
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          {/* Global Status Toast */}
          {banner && (
            <div
              className={`mb-4 flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-medium ${
                banner.type === 'ok'
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-200'
                  : 'border-red-500/30 bg-red-500/15 text-red-200'
              }`}
            >
              <div className="flex items-center gap-2">
                {banner.type === 'ok' ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-red-400" />
                )}
                <span>{banner.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="rounded-lg p-1 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* TAB 1: OVERVIEW & STATISTIK */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {loadingData ? (
                <div className="flex items-center justify-center py-20 text-slate-400">
                  <Loader2 className="mr-2 h-5 w-5 animate-spin text-orange-400" />
                  Memuat statistik dashboard...
                </div>
              ) : (
                <>
                  {/* KPI Cards */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-400">
                          Total Model Rumah 3D
                        </span>
                        <FileBox className="h-5 w-5 text-indigo-400" />
                      </div>
                      <p className="mt-3 text-3xl font-bold text-white">
                        {stats?.totalScenes ?? 0}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Format .glb terkompresi Draco
                      </p>
                    </div>

                    <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-emerald-300">
                          Model Aktif di /3d
                        </span>
                        <Sparkles className="h-5 w-5 text-emerald-400" />
                      </div>
                      <p className="mt-3 line-clamp-1 text-lg font-bold text-white">
                        {stats?.activeScene?.title ?? 'Mode Rumah Demo'}
                      </p>
                      <p className="mt-1 text-xs text-emerald-300/75">
                        {stats?.activeScene
                          ? `${stats.activeScene.file_size_mb} MB • Tayang Publik`
                          : 'Belum ada .glb diaktifkan'}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-400">
                          Total Titik Edukasi (Hotspot)
                        </span>
                        <MapPin className="h-5 w-5 text-orange-400" />
                      </div>
                      <p className="mt-3 text-3xl font-bold text-white">
                        {stats?.totalHotspots ?? 0}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Struktur, Arsitektur, MEP & Material
                      </p>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-400">
                          Total Storage Terpakai
                        </span>
                        <HardDrive className="h-5 w-5 text-sky-400" />
                      </div>
                      <p className="mt-3 text-3xl font-bold text-white">
                        {(stats?.totalStorageMb ?? 0).toFixed(2)}{' '}
                        <span className="text-base font-medium text-slate-400">MB</span>
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Supabase Storage (tour3d-assets)
                      </p>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveTab('models')}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:brightness-110"
                    >
                      <CloudUpload className="h-4 w-4" />
                      Upload Model 3D Baru (.glb / .hdr)
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('editor')}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <Compass className="h-4 w-4 text-orange-400" />
                      Buka Visual 3D Hotspot Editor
                    </button>
                    <Link
                      href="/3d"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Buka Live Tour (/3d)
                    </Link>
                  </div>

                  {/* Breakdown per Kategori & Recent Hotspots */}
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 lg:col-span-5">
                      <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                        <Activity className="h-4 w-4 text-orange-400" />
                        Distribusi Hotspot per Bidang Ilmu
                      </h3>
                      <div className="mt-4 space-y-3">
                        {HOTSPOT_CATEGORIES.map((cat) => {
                          const count = stats?.hotspotsByCategory?.[cat] ?? 0
                          const total = Math.max(1, stats?.totalHotspots ?? 1)
                          const pct = Math.round((count / total) * 100)
                          const meta = CATEGORY_META[cat]
                          return (
                            <div key={cat}>
                              <div className="mb-1 flex justify-between text-xs">
                                <span className="font-medium text-slate-300">
                                  {meta.label} ({cat})
                                </span>
                                <span className="font-mono text-slate-400">
                                  {count} titik
                                </span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    width: `${count === 0 ? 0 : Math.max(6, pct)}%`,
                                    backgroundColor: meta.color,
                                  }}
                                />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 lg:col-span-7">
                      <h3 className="text-sm font-bold text-white">
                        Titik Edukasi (Hotspot) Terbaru
                      </h3>
                      {!stats?.recentHotspots?.length ? (
                        <p className="mt-6 text-center text-xs text-slate-500">
                          Belum ada hotspot yang tersimpan. Upload model 3D lalu pasang pin di Tab 3.
                        </p>
                      ) : (
                        <div className="mt-4 divide-y divide-white/5">
                          {stats.recentHotspots.map((h) => {
                            const meta = CATEGORY_META[h.category] || CATEGORY_META.STRUKTUR
                            return (
                              <div
                                key={h.id}
                                className="flex items-center justify-between gap-3 py-2.5 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-white">
                                    {h.title}
                                  </p>
                                  <p className="truncate text-[11px] text-slate-400">
                                    {h.scene_title} • {h.room_name}
                                  </p>
                                </div>
                                <span
                                  className={`shrink-0 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${meta.bg} ${meta.border} text-white`}
                                >
                                  {meta.label}
                                </span>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 2: MANAJEMEN & UPLOAD FILE 3D (.glb & .hdr) */}
          {activeTab === 'models' && (
            <div className="space-y-6">
              {/* Drag & Drop Upload Form */}
              <form
                onSubmit={handleUploadNewScene}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-6"
              >
                <h3 className="flex items-center gap-2 text-base font-bold text-white">
                  <CloudUpload className="h-5 w-5 text-orange-400" />
                  Upload Model Rumah 3D Baru (.glb &amp; .hdr)
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Drag-and-drop file model 3D Anda di bawah ini. Mendukung progres upload real-time hingga 100 MB.
                </p>

                <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* Left: Metadata */}
                  <div className="space-y-3.5 text-xs">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-300">
                        Nama Proyek / Rumah 3D *
                      </label>
                      <input
                        type="text"
                        required
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="Contoh: Rumah Minimalis 2 Lantai - Tipe 120"
                        className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block font-semibold text-slate-300">
                        Deskripsi Proyek
                      </label>
                      <textarea
                        rows={3}
                        value={newDesc}
                        onChange={(e) => setNewDesc(e.target.value)}
                        placeholder="Deskripsi singkat spesifikasi bangunan untuk peserta PKL..."
                        className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
                      />
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={newIsActive}
                        onChange={(e) => setNewIsActive(e.target.checked)}
                        className="h-4 w-4 rounded accent-orange-500"
                      />
                      <span>
                        Langsung aktifkan model ini di halaman publik{' '}
                        <code className="text-orange-300">/3d</code>
                      </span>
                    </label>
                  </div>

                  {/* Right: Drag-and-Drop Zones */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {/* .glb Dropzone */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault()
                        setDragGlb(true)
                      }}
                      onDragLeave={() => setDragGlb(false)}
                      onDrop={(e) => {
                        e.preventDefault()
                        setDragGlb(false)
                        validateAndSetGlb(e.dataTransfer.files?.[0] || null)
                      }}
                      className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center transition ${
                        dragGlb
                          ? 'border-orange-400 bg-orange-500/15'
                          : glbFile
                            ? 'border-emerald-500/50 bg-emerald-500/10'
                            : 'border-white/15 bg-slate-950/60 hover:border-indigo-400/60'
                      }`}
                    >
                      <FileBox className="h-8 w-8 text-orange-400" />
                      <p className="mt-2 text-xs font-bold text-white">
                        File Model 3D (.glb) *
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {glbFile
                          ? `${glbFile.name} (${(glbFile.size / (1024 * 1024)).toFixed(2)} MB)`
                          : 'Drag & drop atau klik pilih (Maks 100 MB)'}
                      </p>
                      <label className="mt-3 cursor-pointer rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20">
                        Pilih .glb
                        <input
                          type="file"
                          accept=".glb"
                          className="hidden"
                          onChange={(e) =>
                            validateAndSetGlb(e.target.files?.[0] || null)
                          }
                        />
                      </label>
                    </div>

                    {/* .hdr Dropzone */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault()
                        setDragHdr(true)
                      }}
                      onDragLeave={() => setDragHdr(false)}
                      onDrop={(e) => {
                        e.preventDefault()
                        setDragHdr(false)
                        validateAndSetHdr(e.dataTransfer.files?.[0] || null)
                      }}
                      className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center transition ${
                        dragHdr
                          ? 'border-sky-400 bg-sky-500/15'
                          : hdrFile
                            ? 'border-emerald-500/50 bg-emerald-500/10'
                            : 'border-white/15 bg-slate-950/60 hover:border-sky-400/60'
                      }`}
                    >
                      <Sparkles className="h-8 w-8 text-sky-400" />
                      <p className="mt-2 text-xs font-bold text-white">
                        HDRI Lighting (.hdr) Opsional
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {hdrFile
                          ? `${hdrFile.name} (${(hdrFile.size / (1024 * 1024)).toFixed(2)} MB)`
                          : 'Drag & drop atau klik pilih (Maks 25 MB)'}
                      </p>
                      <label className="mt-3 cursor-pointer rounded-lg bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20">
                        Pilih .hdr
                        <input
                          type="file"
                          accept=".hdr"
                          className="hidden"
                          onChange={(e) =>
                            validateAndSetHdr(e.target.files?.[0] || null)
                          }
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Upload Progress Bar */}
                {uploading && (
                  <div className="mt-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-indigo-200">
                      <span className="flex items-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {uploadStatusText || 'Mengunggah file 3D...'}
                      </span>
                      <span className="font-mono">{uploadProgress}%</span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-950">
                      <div
                        className="h-full bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] transition-all duration-200"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <p className="text-[11px] text-slate-400">
                    💡 <strong>Tips Optimasi:</strong> Pastikan model dari Blender / 3ds Max / SketchUp sudah diekspor ke format <code>.glb</code> dengan kompresi <strong>Draco</strong> agar muat cepat di browser &amp; mobile.
                  </p>
                  <button
                    type="submit"
                    disabled={uploading || !glbFile}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#3F00FF] to-[#FF8C00] px-5 py-2.5 text-xs font-semibold text-white shadow-lg hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {uploading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    {uploading ? `Mengunggah (${uploadProgress}%)` : 'Upload & Simpan Model'}
                  </button>
                </div>
              </form>

              {/* Tabel Daftar Model 3D */}
              <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
                <div className="border-b border-white/10 px-5 py-4">
                  <h3 className="text-sm font-bold text-white">
                    Daftar Model 3D Tersimpan ({scenes.length})
                  </h3>
                </div>
                {scenes.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-400">
                    Belum ada model <code>.glb</code> yang diunggah. Saat ini halaman{' '}
                    <code>/3d</code> otomatis menampilkan Rumah Demo Edukasi Askara.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-white/10 bg-white/[0.02] text-[11px] uppercase tracking-wider text-slate-400">
                        <tr>
                          <th className="px-5 py-3.5">Nama Proyek</th>
                          <th className="px-4 py-3.5">Ukuran</th>
                          <th className="px-4 py-3.5">Hotspot</th>
                          <th className="px-4 py-3.5">Status</th>
                          <th className="px-4 py-3.5">Diperbarui</th>
                          <th className="px-5 py-3.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {scenes.map((scene) => (
                          <tr key={scene.id} className="hover:bg-white/[0.02]">
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-white">{scene.title}</p>
                              <p className="text-[11px] text-slate-400">
                                /{scene.slug} {scene.hdri_url ? '• +HDRI' : ''}
                              </p>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-slate-300">
                              {Number(scene.file_size_mb || 0).toFixed(2)} MB
                            </td>
                            <td className="px-4 py-3.5 font-mono text-slate-300">
                              {scene.hotspot_count ?? 0} pin
                            </td>
                            <td className="px-4 py-3.5">
                              {scene.is_active ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                  AKTIF
                                </span>
                              ) : (
                                <span className="inline-flex rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[10px] font-semibold text-slate-400">
                                  DRAFT
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-slate-400">
                              {formatDateId(scene.updated_at)}
                            </td>
                            <td className="px-5 py-3.5">
                              <div className="flex items-center justify-end gap-1.5">
                                {!scene.is_active && (
                                  <button
                                    type="button"
                                    onClick={() => void handleSetActive(scene)}
                                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/25"
                                  >
                                    Set Aktif
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedEditorSceneId(scene.id)
                                    setActiveTab('editor')
                                  }}
                                  className="rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/25"
                                >
                                  Buka 3D Editor
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(scene)}
                                  title="Edit / Ganti File"
                                  className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/15"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(scene)}
                                  title="Hapus"
                                  className="rounded-lg border border-red-500/25 bg-red-500/10 p-1.5 text-red-300 hover:bg-red-500/25"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: VISUAL 3D HOTSPOT & LIGHTING EDITOR */}
          {activeTab === 'editor' && (
            <Admin3DEditorViewport
              scenes={scenes}
              selectedSceneId={selectedEditorSceneId}
              onSelectScene={(id) => setSelectedEditorSceneId(id)}
              onSceneUpdated={fetchAllData}
            />
          )}

          {/* TAB 4: PENGATURAN & LOGOUT */}
          {activeTab === 'settings' && (
            <div className="grid max-w-4xl grid-cols-1 gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <h3 className="text-sm font-bold text-white">Informasi Akun Admin</h3>
                <dl className="mt-4 space-y-3 text-xs">
                  <div className="flex justify-between border-b border-white/5 pb-2.5">
                    <dt className="text-slate-400">Nama Tampilan</dt>
                    <dd className="font-semibold text-white">{admin.name}</dd>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-2.5">
                    <dt className="text-slate-400">Username Login</dt>
                    <dd className="font-mono text-orange-300">{admin.username}</dd>
                  </div>
                  <div className="flex justify-between border-b border-white/5 pb-2.5">
                    <dt className="text-slate-400">Login Terakhir</dt>
                    <dd className="text-slate-300">
                      {admin.last_login_at ? formatDateId(admin.last_login_at) : 'Sesi ini'}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/35 bg-red-500/15 py-2.5 text-xs font-semibold text-red-200 transition hover:bg-red-500/25"
                >
                  <LogOut className="h-4 w-4" />
                  Keluar / Logout dari Admin 3D
                </button>
              </div>

              <form
                onSubmit={handleChangePassword}
                className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 space-y-3.5 text-xs"
              >
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <KeyRound className="h-4 w-4 text-orange-400" />
                  Ganti Password Admin
                </h3>

                <div>
                  <label className="mb-1 block text-slate-300">Password Saat Ini</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">
                    Password Baru (Min. 8 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-300">
                    Konfirmasi Password Baru
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingPassword}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {savingPassword ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    'Simpan Password Baru'
                  )}
                </button>
              </form>
            </div>
          )}
        </main>
      </div>

      {/* Modal Edit / Ganti File Model */}
      {editScene && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEditScene}
            className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#0d1224] p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                Edit / Ganti File Model 3D
              </h3>
              <button
                type="button"
                onClick={() => setEditScene(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                Nama Proyek
              </label>
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-1 block font-semibold text-slate-300">
                Deskripsi
              </label>
              <textarea
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3 py-2.5 text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Timpa File .glb (Opsional)
                </label>
                <input
                  type="file"
                  accept=".glb"
                  onChange={(e) => validateAndSetGlb(e.target.files?.[0] || null, true)}
                  className="w-full rounded-xl border border-white/10 bg-slate-950 p-2 text-[11px] text-slate-300"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Timpa File .hdr (Opsional)
                </label>
                <input
                  type="file"
                  accept=".hdr"
                  onChange={(e) => validateAndSetHdr(e.target.files?.[0] || null, true)}
                  className="w-full rounded-xl border border-white/10 bg-slate-950 p-2 text-[11px] text-slate-300"
                />
              </div>
            </div>

            {editScene.hdri_url && !editHdrFile && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={editRemoveHdr}
                  onChange={(e) => setEditRemoveHdr(e.target.checked)}
                  className="accent-red-500"
                />
                <span>Hapus file HDRI saat ini (kembali ke pencahayaan prosedural)</span>
              </label>
            )}

            {savingEdit && editProgress > 0 && (
              <div className="h-2 overflow-hidden rounded-full bg-slate-950">
                <div
                  className="h-full bg-gradient-to-r from-[#3F00FF] to-[#FF8C00]"
                  style={{ width: `${editProgress}%` }}
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditScene(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-slate-300 hover:bg-white/10"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Konfirmasi Hapus */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-red-500/30 bg-[#0d1224] p-6 shadow-2xl">
            <h3 className="text-base font-bold text-white">Hapus Model 3D?</h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              Anda yakin ingin menghapus <strong>{deleteTarget.title}</strong>? File fisik{' '}
              <code>.glb</code>, <code>.hdr</code>, dan seluruh titik hotspot beserta fotonya akan dihapus permanen.
            </p>
            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-white/10 px-4 py-2 text-slate-300 hover:bg-white/10"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Ya, Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
