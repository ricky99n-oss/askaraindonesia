import { createAdminClient } from '@/lib/internal/supabase/admin'
import { checkOrigin } from '@/lib/anm/commerce-security'
import {
  createInvestorSessionToken,
  hashAttemptKey,
  sessionCookieOptions,
  verifyInvestorPassword,
} from '@/lib/investment/auth'
import {
  handleInvestmentError,
  jsonReply,
  parseJsonObject,
} from '@/lib/investment/http'
import { parseUsername, ValidationError } from '@/lib/investment/validation'

export const runtime = 'edge'

export async function POST(request: Request) {
  try {
    checkOrigin(request)
    const body = await parseJsonObject(request, 4_000)
    const username = parseUsername(body.username)
    const password = String(body.password ?? '')
    const rememberMe = body.rememberMe === true

    if (!password || password.length > 128) {
      throw new ValidationError('Username dan password wajib diisi.')
    }

    const admin = createAdminClient()
    const attemptKey = await hashAttemptKey(request, username)
    const oneHourAgo = new Date(Date.now() - 3600_000).toISOString()
    const fifteenMinAgo = new Date(Date.now() - 900_000).toISOString()

    await admin
      .from('askara_investor_login_attempts')
      .delete()
      .lt('attempted_at', oneHourAgo)

    const { count, error: countError } = await admin
      .from('askara_investor_login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('attempt_key', attemptKey)
      .gte('attempted_at', fifteenMinAgo)

    if (countError) throw countError
    if ((count ?? 0) >= 10) {
      throw new ValidationError(
        'Terlalu banyak percobaan login gagal. Silakan tunggu 15 menit lalu coba lagi.',
        429
      )
    }

    const { data: investor, error: lookupError } = await admin
      .from('askara_investors')
      .select('id, username, password_hash, status')
      .eq('username', username)
      .maybeSingle()

    if (lookupError) throw lookupError

    const passwordValid = investor
      ? await verifyInvestorPassword(password, investor.password_hash)
      : false

    if (!investor || !passwordValid) {
      await admin
        .from('askara_investor_login_attempts')
        .insert({ attempt_key: attemptKey })
      return jsonReply({ error: 'Username atau password tidak sesuai.' }, 401)
    }

    if (investor.status !== 'active') {
      return jsonReply(
        {
          error:
            'Akun investor Anda sedang dinonaktifkan sementara. Hubungi tim Askara Indonesia.',
        },
        403
      )
    }

    await Promise.all([
      admin
        .from('askara_investor_login_attempts')
        .delete()
        .eq('attempt_key', attemptKey),
      admin
        .from('askara_investors')
        .update({ last_login_at: new Date().toISOString() })
        .eq('id', investor.id),
    ])

    const { token, maxAgeSeconds } = await createInvestorSessionToken(
      investor.id,
      investor.username,
      rememberMe
    )

    const res = jsonReply({ ok: true })
    res.cookies.set({
      ...sessionCookieOptions(request, maxAgeSeconds),
      value: token,
    })
    return res
  } catch (error) {
    return handleInvestmentError(error)
  }
}
