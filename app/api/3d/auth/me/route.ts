import { getAuthenticatedAdmin3D } from '@/lib/tour3d/auth'
import { handle3DError, json3D } from '@/lib/tour3d/http'

export const runtime = 'edge'

export async function GET() {
  try {
    const admin = await getAuthenticatedAdmin3D()
    if (!admin) {
      return json3D({ authenticated: false, admin: null }, 200)
    }
    return json3D({ authenticated: true, admin }, 200)
  } catch (error) {
    return handle3DError(error)
  }
}
