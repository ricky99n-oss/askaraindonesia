export type HotspotCategory =
  | 'STRUKTUR'
  | 'ARSITEKTUR'
  | 'MEP'
  | 'MATERIAL'
  | 'INTERIOR'

export type TimeOfDay = 'morning' | 'day' | 'golden' | 'night'

export type QualityPreset = 'low' | 'medium' | 'ultra'

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface LightingConfig {
  exposure: number
  sunIntensity: number
  ambientIntensity: number
  timeOfDay: TimeOfDay
}

export interface SpecItem {
  label: string
  value: string
}

export interface Admin3D {
  id: string
  username: string
  name: string
  last_login_at: string | null
  created_at: string
  updated_at: string
}

export interface Scene3D {
  id: string
  title: string
  slug: string
  description: string
  model_url: string
  model_storage_path: string | null
  file_size_mb: number
  hdri_url: string | null
  hdri_storage_path: string | null
  is_active: boolean
  spawn_pos: Vec3
  spawn_target: Vec3
  lighting_config: LightingConfig
  created_at: string
  updated_at: string
  hotspot_count?: number
  hotspots?: Hotspot3D[]
}

export interface Hotspot3D {
  id: string
  scene_id: string
  title: string
  category: HotspotCategory
  room_name: string
  position: Vec3
  camera_pos: Vec3
  camera_target: Vec3
  summary: string
  content_html: string
  specs_json: SpecItem[]
  media_urls: string[]
  media_storage_paths?: string[]
  order_index: number
  created_at: string
  updated_at?: string
}

export interface DashboardStats3D {
  totalScenes: number
  activeScene: {
    id: string
    title: string
    slug: string
    file_size_mb: number
    updated_at: string
  } | null
  totalHotspots: number
  totalStorageMb: number
  hotspotsByCategory: Record<HotspotCategory, number>
  recentHotspots: Array<{
    id: string
    scene_id: string
    scene_title: string
    title: string
    category: HotspotCategory
    room_name: string
    created_at: string
  }>
}

export const HOTSPOT_CATEGORIES: HotspotCategory[] = [
  'STRUKTUR',
  'ARSITEKTUR',
  'MEP',
  'MATERIAL',
  'INTERIOR',
]

export const CATEGORY_META: Record<
  HotspotCategory,
  { label: string; color: string; bg: string; border: string; ring: string; dot: string }
> = {
  STRUKTUR: {
    label: 'Struktur',
    color: '#f97316',
    bg: 'bg-orange-500/20',
    border: 'border-orange-400/50',
    ring: 'ring-orange-500/40',
    dot: 'bg-orange-500',
  },
  ARSITEKTUR: {
    label: 'Arsitektur',
    color: '#3b82f6',
    bg: 'bg-blue-500/20',
    border: 'border-blue-400/50',
    ring: 'ring-blue-500/40',
    dot: 'bg-blue-500',
  },
  MEP: {
    label: 'MEP',
    color: '#10b981',
    bg: 'bg-emerald-500/20',
    border: 'border-emerald-400/50',
    ring: 'ring-emerald-500/40',
    dot: 'bg-emerald-500',
  },
  MATERIAL: {
    label: 'Material',
    color: '#a855f7',
    bg: 'bg-purple-500/20',
    border: 'border-purple-400/50',
    ring: 'ring-purple-500/40',
    dot: 'bg-purple-500',
  },
  INTERIOR: {
    label: 'Interior',
    color: '#ec4899',
    bg: 'bg-pink-500/20',
    border: 'border-pink-400/50',
    ring: 'ring-pink-500/40',
    dot: 'bg-pink-500',
  },
}

export const DEFAULT_LIGHTING_CONFIG: LightingConfig = {
  exposure: 1.05,
  sunIntensity: 2.5,
  ambientIntensity: 0.4,
  timeOfDay: 'day',
}

export const DEFAULT_SPAWN_POS: Vec3 = { x: 0, y: 1.7, z: 12.5 }
export const DEFAULT_SPAWN_TARGET: Vec3 = { x: 0, y: 2.0, z: 0 }
