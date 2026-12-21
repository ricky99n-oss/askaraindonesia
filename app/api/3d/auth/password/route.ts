import { createAdminClient } from '@/lib/internal/supabase/admin'
import {
  hashAdmin3DPassword,
  requireAdmin3D,
  verifyAdmin3DPassword,
} from '@/lib/tour3d/auth'
import {
  check3DOrigin,
  handle3DError,
  json3D,
  Tour3DError,
} from '@/lib/tour3d/http'

export const runtime = 'edge'

export async function PATCH(request: Request) {
  try {
    check3DOrigin(request)
    const admin = await requireAdmin3D()

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null
    if (!body) {
      throw new Tour3DError('Format data tidak valid.', 400)
    }

    const currentPassword = String(body.currentPassword ?? '')
    const newPassword = String(body.newPassword ?? '')
    const newName =
      typeof body.name === 'string' ? body.name.trim().slice(0, 120) : undefined

    const db = createAdminClient()

    if (newPassword) {
      if (!currentPassword) {
        throw new Tour3DError('Password saat ini wajib diisi.', 400)
      }
      if (newPassword.length < 8 || newPassword.length > 128) {
        throw new Tour3DError('Password baru harus antara 8 hingga 128 karakter.', 400)
      }
      if (currentPassword === newPassword) {
        throw new Tour3DError('Password baru harus berbeda dari password saat ini.', 400)
      }

      const { data: row, error: fetchError } = await db
        .from('admins_3d')
        .select('password_hash')
        .eq('id', admin.id)
        .single()

      if (fetchError || !row) throw fetchError || new Tour3DError('Akun tidak ditemukan.', 404)

      const valid = await verifyAdmin3DPassword(currentPassword, row.password_hash)
      if (!valid) {
        throw new Tour3DError('Password saat ini tidak sesuai.', 400)
      }

      const newHash = await hashAdmin3DPassword(newPassword)
      const updates: Record<string, unknown> = {
        password_hash: newHash,
        updated_at: new Date().toISOString(),
      }
      if (newName) updates.name = newName

      const { error: updateError } = await db
        .from('admins_3d')
        .update(updates)
        .eq('id', admin.id)
      if (updateError) throw updateError
    } else if (newName) {
      const { error: updateError } = await db
        .from('admins_3d')
        .update({ name: newName, updated_at: new Date().toISOString() })
        .eq('id', admin.id)
      if (updateError) throw updateError
    } else {
      throw new Tour3DError('Tidak ada perubahan yang dikirim.', 400)
    }

    return json3D({ ok: true })
  } catch (error) {
    return handle3DError(error)
  }
}
