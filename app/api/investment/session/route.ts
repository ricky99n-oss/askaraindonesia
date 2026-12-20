import { createAdminClient } from '@/lib/internal/supabase/admin'
import { checkOrigin } from '@/lib/anm/commerce-security'
import {
  getAuthenticatedInvestor,
  hashInvestorPassword,
  verifyInvestorPassword,
} from '@/lib/investment/auth'
import {
  handleInvestmentError,
  jsonReply,
  parseJsonObject,
} from '@/lib/investment/http'
import { buildInvestorPortfolio } from '@/lib/investment/portfolio'
import { parsePassword, ValidationError } from '@/lib/investment/validation'

export const runtime = 'edge'

export async function GET() {
  try {
    const investor = await getAuthenticatedInvestor()
    if (!investor) {
      return jsonReply({ authenticated: false })
    }
    const admin = createAdminClient()
    const payload = await buildInvestorPortfolio(admin, investor)
    return jsonReply({ authenticated: true, ...payload })
  } catch (error) {
    return handleInvestmentError(error)
  }
}

export async function PATCH(request: Request) {
  try {
    checkOrigin(request)
    const investor = await getAuthenticatedInvestor()
    if (!investor) {
      return jsonReply({ error: 'Sesi telah berakhir. Silakan login kembali.' }, 401)
    }

    const body = await parseJsonObject(request, 4_000)
    const currentPassword = String(body.currentPassword ?? '')
    const newPassword = parsePassword(body.newPassword, true)!

    if (!currentPassword) {
      throw new ValidationError('Password saat ini wajib diisi.')
    }
    if (currentPassword === newPassword) {
      throw new ValidationError('Password baru harus berbeda dari password saat ini.')
    }

    const admin = createAdminClient()
    const { data: row, error: fetchError } = await admin
      .from('askara_investors')
      .select('password_hash')
      .eq('id', investor.id)
      .single()

    if (fetchError) throw fetchError

    const verified = await verifyInvestorPassword(currentPassword, row.password_hash)
    if (!verified) {
      throw new ValidationError('Password saat ini tidak sesuai.', 400)
    }

    const newHash = await hashInvestorPassword(newPassword)
    const { error: updateError } = await admin
      .from('askara_investors')
      .update({
        password_hash: newHash,
        updated_at: new Date().toISOString(),
      })
      .eq('id', investor.id)

    if (updateError) throw updateError

    return jsonReply({ ok: true })
  } catch (error) {
    return handleInvestmentError(error)
  }
}
