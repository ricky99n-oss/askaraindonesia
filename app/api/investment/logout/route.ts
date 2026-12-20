import { checkOrigin } from '@/lib/anm/commerce-security'
import { sessionCookieOptions } from '@/lib/investment/auth'
import { handleInvestmentError, jsonReply } from '@/lib/investment/http'

export const runtime = 'edge'

export async function POST(request: Request) {
  try {
    checkOrigin(request)
    const res = jsonReply({ ok: true })
    res.cookies.set({
      ...sessionCookieOptions(request, 0),
      value: '',
    })
    return res
  } catch (error) {
    return handleInvestmentError(error)
  }
}
