import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { createAdminClient } from '@/lib/internal/supabase/admin'
import type { Admin3D } from './types'

export const ADMIN_3D_SESSION_COOKIE = 'askara_3d_admin_session'
const PBKDF2_ITERATIONS = 100_000
const SALT_BYTES = 16
const HASH_BITS = 256

const ADMIN_3D_SAFE_COLUMNS =
  'id,username,name,last_login_at,created_at,updated_at'

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

function fromHex(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null
  const out = new Uint8Array(hex.length / 2)
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i]
  }
  return diff === 0
}

async function derivePbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    HASH_BITS
  )
  return new Uint8Array(bits)
}

export async function hashAdmin3DPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS)
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(derived)}`
}

export async function verifyAdmin3DPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split('$')
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false
  const iterations = Number(parts[1])
  if (!Number.isSafeInteger(iterations) || iterations < 10_000 || iterations > 500_000) {
    return false
  }
  const salt = fromHex(parts[2])
  const expected = fromHex(parts[3])
  if (!salt || !expected) return false
  const actual = await derivePbkdf2(password, salt, iterations)
  return timingSafeEqual(actual, expected)
}

async function getSessionSigningKey(): Promise<Uint8Array> {
  const rawSecret =
    process.env.TOUR3D_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!rawSecret) {
    throw new Error('TOUR3D_CONFIGURATION_MISSING')
  }
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`askara-3d-admin-portal-v1:${rawSecret}`)
  )
  return new Uint8Array(digest)
}

export async function createAdmin3DSessionToken(
  adminId: string,
  username: string,
  rememberMe = true
): Promise<{ token: string; maxAgeSeconds: number }> {
  const maxAgeSeconds = rememberMe ? 60 * 60 * 24 * 7 : 60 * 60 * 12
  const key = await getSessionSigningKey()
  const token = await new SignJWT({ sub: adminId, username, typ: 'admin_3d' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(key)

  return { token, maxAgeSeconds }
}

export async function verifyAdmin3DSessionToken(token: string): Promise<{
  adminId: string
  username: string
} | null> {
  if (!token) return null
  try {
    const key = await getSessionSigningKey()
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] })
    if (
      payload.typ !== 'admin_3d' ||
      typeof payload.sub !== 'string' ||
      typeof payload.username !== 'string'
    ) {
      return null
    }
    return { adminId: payload.sub, username: payload.username }
  } catch {
    return null
  }
}

export function admin3DCookieOptions(request: Request, maxAgeSeconds: number) {
  const url = new URL(request.url)
  const isHttps =
    url.protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https'
  return {
    name: ADMIN_3D_SESSION_COOKIE,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isHttps,
    path: '/',
    maxAge: maxAgeSeconds,
  }
}

/**
 * Automatically seeds the default first admin account from environment variables
 * (ADMIN_3D_USERNAME & ADMIN_3D_PASSWORD) if the admins_3d table is empty.
 */
export async function ensureDefaultAdmin3DSeeded(): Promise<void> {
  const defaultUsername = process.env.ADMIN_3D_USERNAME?.trim().toLowerCase()
  const defaultPassword = process.env.ADMIN_3D_PASSWORD?.trim()
  if (!defaultUsername || !defaultPassword) return

  const db = createAdminClient()
  const { count, error: countError } = await db
    .from('admins_3d')
    .select('id', { count: 'exact', head: true })

  if (countError) {
    // Table might not exist yet before migration is applied
    throw countError
  }

  if ((count ?? 0) > 0) return

  const passwordHash = await hashAdmin3DPassword(defaultPassword)
  const { error: insertError } = await db
    .from('admins_3d')
    .upsert(
      {
        username: defaultUsername,
        password_hash: passwordHash,
        name: process.env.ADMIN_3D_NAME?.trim() || 'Admin Askara 3D',
      },
      { onConflict: 'username', ignoreDuplicates: true }
    )

  if (insertError) throw insertError
}

export async function getAuthenticatedAdmin3D(): Promise<Admin3D | null> {
  try {
    const cookieStore = await cookies()
    const token = cookieStore.get(ADMIN_3D_SESSION_COOKIE)?.value
    if (!token) return null

    const verified = await verifyAdmin3DSessionToken(token)
    if (!verified) return null

    const db = createAdminClient()
    const { data, error } = await db
      .from('admins_3d')
      .select(ADMIN_3D_SAFE_COLUMNS)
      .eq('id', verified.adminId)
      .maybeSingle()

    if (error || !data) return null
    return data as Admin3D
  } catch {
    return null
  }
}

export async function requireAdmin3D(): Promise<Admin3D> {
  const admin = await getAuthenticatedAdmin3D()
  if (!admin) {
    throw new Error('UNAUTHORIZED_3D')
  }
  return admin
}

export async function hashAdmin3DAttemptKey(
  request: Request,
  username: string
): Promise<string> {
  const ip =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`3d-admin::${username.toLowerCase()}::${ip}`)
  )
  return toHex(new Uint8Array(digest))
}
