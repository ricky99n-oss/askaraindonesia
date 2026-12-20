import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { createAdminClient } from '@/lib/internal/supabase/admin'
import type { InvestorAccount } from './types'

export const INVESTOR_SESSION_COOKIE = 'askara_investor_session'
const PBKDF2_ITERATIONS = 100_000
const SALT_BYTES = 16
const HASH_BITS = 256

export const INVESTOR_SAFE_COLUMNS =
  'id,username,full_name,entity_name,email,phone,bank_name,bank_account,bank_owner,status,notes,last_login_at,created_at,updated_at'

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

export async function hashInvestorPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const derived = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS)
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(derived)}`
}

export async function verifyInvestorPassword(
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
    process.env.INVESTMENT_SESSION_SECRET?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!rawSecret) {
    throw new Error('INVESTMENT_CONFIGURATION_MISSING')
  }
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`askara-investor-portal-v1:${rawSecret}`)
  )
  return new Uint8Array(digest)
}

export async function createInvestorSessionToken(
  investorId: string,
  username: string,
  rememberMe: boolean
): Promise<{ token: string; maxAgeSeconds: number }> {
  const maxAgeSeconds = rememberMe ? 60 * 60 * 24 * 7 : 60 * 60 * 12
  const key = await getSessionSigningKey()
  const token = await new SignJWT({ sub: investorId, username, typ: 'investor' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(key)

  return { token, maxAgeSeconds }
}

export async function verifyInvestorSessionToken(token: string): Promise<{
  investorId: string
  username: string
} | null> {
  if (!token) return null
  try {
    const key = await getSessionSigningKey()
    const { payload } = await jwtVerify(token, key, { algorithms: ['HS256'] })
    if (
      payload.typ !== 'investor' ||
      typeof payload.sub !== 'string' ||
      typeof payload.username !== 'string'
    ) {
      return null
    }
    return { investorId: payload.sub, username: payload.username }
  } catch {
    return null
  }
}

export function sessionCookieOptions(request: Request, maxAgeSeconds: number) {
  const url = new URL(request.url)
  const isHttps =
    url.protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https'
  return {
    name: INVESTOR_SESSION_COOKIE,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isHttps,
    path: '/',
    maxAge: maxAgeSeconds,
  }
}

export async function getAuthenticatedInvestor(): Promise<InvestorAccount | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(INVESTOR_SESSION_COOKIE)?.value
  if (!token) return null

  const verified = await verifyInvestorSessionToken(token)
  if (!verified) return null

  const admin = createAdminClient()
  const { data, error } = await admin
    .from('askara_investors')
    .select(INVESTOR_SAFE_COLUMNS)
    .eq('id', verified.investorId)
    .maybeSingle()

  if (error) throw error
  if (!data || data.status !== 'active') return null
  return data as InvestorAccount
}

export async function hashAttemptKey(request: Request, username: string): Promise<string> {
  const ip =
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${username.toLowerCase()}::${ip}`)
  )
  return toHex(new Uint8Array(digest))
}
