import { createAdminClient } from '@/lib/internal/supabase/admin'
import {
  admin3DCookieOptions,
  createAdmin3DSessionToken,
  ensureDefaultAdmin3DSeeded,
  hashAdmin3DAttemptKey,
  verifyAdmin3DPassword,
} from '@/lib/tour3d/auth'
import {
  check3DOrigin,
  handle3DError,
  json3D,
  Tour3DError,
} from '@/lib/tour3d/http'

export const runtime = 'edge'

export async function POST(request: Request) {
  try {
    check3DOrigin(request)

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null
    if (!body || typeof body !== 'object') {
      throw new Tour3DError('Format data login tidak valid.', 400)
    }

    const username = String(body.username ?? '').trim().toLowerCase()
    const password = String(body.password ?? '')
    const rememberMe = body.rememberMe !== false

    if (!username || username.length > 80 || !password || password.length > 128) {
      throw new Tour3DError('Username dan password wajib diisi.', 400)
    }

    // Automatically seed default admin from ADMIN_3D_USERNAME & ADMIN_3D_PASSWORD if empty
    await ensureDefaultAdmin3DSeeded()

    const db = createAdminClient()
    const attemptKey = await hashAdmin3DAttemptKey(request, username)
    const oneHourAgo = new Date(Date.now() - 3600_000).toISOString()
    const fifteenMinAgo = new Date(Date.now() - 900_000).toISOString()

    // Cleanup old login attempts & check brute-force rate limit (max 10 failures / 15 min)
    await db
      .from('admins_3d_login_attempts')
      .delete()
      .lt('attempted_at', oneHourAgo)

    const { count, error: countError } = await db
      .from('admins_3d_login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('attempt_key', attemptKey)
      .gte('attempted_at', fifteenMinAgo)

    if (countError) throw countError
    if ((count ?? 0) >= 10) {
      throw new Tour3DError(
        'Terlalu banyak percobaan login gagal. Silakan tunggu 15 menit lalu coba lagi.',
        429
      )
    }

    const { data: adminRow, error: lookupError } = await db
      .from('admins_3d')
      .select('id, username, name, password_hash')
      .eq('username', username)
      .maybeSingle()

    if (lookupError) throw lookupError

    const valid = adminRow
      ? await verifyAdmin3DPassword(password, adminRow.password_hash)
      : false

    if (!adminRow || !valid) {
      await db
        .from('admins_3d_login_attempts')
        .insert({ attempt_key: attemptKey })
      return json3D(
        { error: 'Username atau password salah. Silakan periksa kembali.' },
        401
      )
    }

    await Promise.all([
      db.from('admins_3d_login_attempts').delete().eq('attempt_key', attemptKey),
      db
        .from('admins_3d')
        .update({ last_login_at: new Date().toISOString() })
        .eq('id', adminRow.id),
    ])

    const { token, maxAgeSeconds } = await createAdmin3DSessionToken(
      adminRow.id,
      adminRow.username,
      rememberMe
    )

    const res = json3D({
      ok: true,
      admin: {
        id: adminRow.id,
        username: adminRow.username,
        name: adminRow.name,
      },
    })
    res.cookies.set({
      ...admin3DCookieOptions(request, maxAgeSeconds),
      value: token,
    })
    return res
  } catch (error) {
    return handle3DError(error)
  }
}
