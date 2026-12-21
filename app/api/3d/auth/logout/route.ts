import { admin3DCookieOptions } from '@/lib/tour3d/auth'
import { check3DOrigin, handle3DError, json3D } from '@/lib/tour3d/http'

export const runtime = 'edge'

export async function POST(request: Request) {
  try {
    check3DOrigin(request)
    const res = json3D({ ok: true, redirectTo: '/3d-admin/login' })
    res.cookies.set({
      ...admin3DCookieOptions(request, 0),
      value: '',
    })
    return res
  } catch (error) {
    return handle3DError(error)
  }
}
