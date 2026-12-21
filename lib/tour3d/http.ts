import { NextResponse } from 'next/server'
import {
  DEFAULT_LIGHTING_CONFIG,
  HOTSPOT_CATEGORIES,
  type HotspotCategory,
  type LightingConfig,
  type SpecItem,
  type TimeOfDay,
  type Vec3,
} from './types'

export class Tour3DError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export function json3D(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export function check3DOrigin(request: Request) {
  const originHeader = request.headers.get('origin')
  if (!originHeader) return // Allow non-browser / same-origin server calls without Origin
  let origin: URL
  try {
    origin = new URL(originHeader)
  } catch {
    throw new Tour3DError('Origin permintaan tidak valid.', 403)
  }
  const host = request.headers.get('host') || new URL(request.url).host
  const isLocal = ['localhost', '127.0.0.1'].includes(origin.hostname)
  if (
    origin.origin !== originHeader ||
    origin.host !== host ||
    (origin.protocol !== 'https:' && !(isLocal && origin.protocol === 'http:'))
  ) {
    throw new Tour3DError('Permintaan lintas origin tidak diizinkan.', 403)
  }
}

export function handle3DError(error: unknown) {
  if (error instanceof Tour3DError) {
    return json3D({ error: error.message }, error.status)
  }
  const msg = error instanceof Error ? error.message : ''
  if (msg === 'UNAUTHORIZED_3D') {
    return json3D({ error: 'Silakan login sebagai admin 3D terlebih dahulu.' }, 401)
  }
  if (msg === 'TOUR3D_CONFIGURATION_MISSING') {
    return json3D({ error: 'Konfigurasi server 3D belum lengkap.' }, 503)
  }
  // PostgreSQL / PostgREST error handling
  const pgCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code || '')
      : ''
  if (pgCode === '23505') {
    return json3D({ error: 'Data dengan slug atau pengenal tersebut sudah ada.' }, 409)
  }
  if (pgCode === '42P01' || pgCode === 'PGRST205') {
    return json3D(
      {
        error:
          'Tabel database 3D belum tersedia. Jalankan migrasi supabase/migrations/202612210001_tour3d_portal.sql di Supabase.',
      },
      503
    )
  }
  console.error('[3D-API-ERROR]', error)
  return json3D(
    { error: 'Terjadi kesalahan pada server 3D. Silakan coba beberapa saat lagi.' },
    500
  )
}

export function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
}

export function slugifyTitle(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80)
  return base || `scene-${Date.now()}`
}

export function parseVec3(raw: unknown, fallback: Vec3): Vec3 {
  let obj = raw
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw)
    } catch {
      return fallback
    }
  }
  if (!obj || typeof obj !== 'object') return fallback
  const r = obj as Record<string, unknown>
  const x = Number(r.x)
  const y = Number(r.y)
  const z = Number(r.z)
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
    return fallback
  }
  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    z: Number(z.toFixed(4)),
  }
}

export function parseLightingConfig(
  raw: unknown,
  fallback: LightingConfig = DEFAULT_LIGHTING_CONFIG
): LightingConfig {
  let obj = raw
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw)
    } catch {
      return fallback
    }
  }
  if (!obj || typeof obj !== 'object') return fallback
  const r = obj as Record<string, unknown>
  const clamp = (val: unknown, min: number, max: number, def: number) => {
    const n = Number(val)
    if (!Number.isFinite(n)) return def
    return Number(Math.min(max, Math.max(min, n)).toFixed(2))
  }
  const allowedTimes: TimeOfDay[] = ['morning', 'day', 'golden', 'night']
  const timeOfDay = allowedTimes.includes(r.timeOfDay as TimeOfDay)
    ? (r.timeOfDay as TimeOfDay)
    : fallback.timeOfDay

  return {
    exposure: clamp(r.exposure, 0.2, 3.0, fallback.exposure),
    sunIntensity: clamp(r.sunIntensity, 0, 8.0, fallback.sunIntensity),
    ambientIntensity: clamp(r.ambientIntensity, 0, 3.0, fallback.ambientIntensity),
    timeOfDay,
  }
}

export function parseCategory(raw: unknown): HotspotCategory {
  const val = String(raw ?? '').trim().toUpperCase() as HotspotCategory
  if (!HOTSPOT_CATEGORIES.includes(val)) {
    throw new Tour3DError(
      `Kategori tidak valid. Pilih salah satu: ${HOTSPOT_CATEGORIES.join(', ')}.`,
      400
    )
  }
  return val
}

export function parseSpecsJson(raw: unknown): SpecItem[] {
  let list = raw
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .map((item) => {
      if (!item || typeof item !== 'object') return null
      const r = item as Record<string, unknown>
      const label = String(r.label ?? '').trim().slice(0, 120)
      const value = String(r.value ?? '').trim().slice(0, 240)
      if (!label && !value) return null
      return { label, value }
    })
    .filter((item): item is SpecItem => item !== null)
    .slice(0, 40)
}

export function parseStringArray(raw: unknown): string[] {
  let list = raw
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .map((item) => String(item ?? '').trim())
    .filter((s) => s.length > 0)
    .slice(0, 20)
}
