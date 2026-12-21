import { createAdminClient } from '@/lib/internal/supabase/admin'
import { requireAdmin3D } from '@/lib/tour3d/auth'
import {
  check3DOrigin,
  handle3DError,
  isValidUuid,
  json3D,
  parseCategory,
  parseSpecsJson,
  parseStringArray,
  parseVec3,
  Tour3DError,
} from '@/lib/tour3d/http'
import {
  deleteStorageAssets,
  uploadFileDirectlyToStorage,
} from '@/lib/tour3d/storage'

export const runtime = 'edge'

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    check3DOrigin(request)
    await requireAdmin3D()
    const { id } = await context.params
    if (!isValidUuid(id)) {
      throw new Tour3DError('ID hotspot tidak valid.', 400)
    }

    const db = createAdminClient()
    const { data: existing, error: fetchError } = await db
      .from('hotspots_3d')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (fetchError) throw fetchError
    if (!existing) throw new Tour3DError('Hotspot tidak ditemukan.', 404)

    const contentType = request.headers.get('content-type') || ''
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    }

    let nextMediaUrls: string[] | undefined
    let nextMediaPaths: string[] | undefined

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()
      const title = formData.get('title')
      if (typeof title === 'string' && title.trim()) {
        updates.title = title.trim().slice(0, 180)
      }
      if (formData.has('category')) {
        updates.category = parseCategory(formData.get('category'))
      }
      if (formData.has('room_name')) {
        updates.room_name =
          String(formData.get('room_name') ?? 'Umum').trim().slice(0, 100) || 'Umum'
      }
      if (formData.has('position')) {
        updates.position = parseVec3(formData.get('position'), existing.position)
      }
      if (formData.has('camera_pos')) {
        updates.camera_pos = parseVec3(formData.get('camera_pos'), existing.camera_pos)
      }
      if (formData.has('camera_target')) {
        updates.camera_target = parseVec3(
          formData.get('camera_target'),
          existing.camera_target
        )
      }
      if (formData.has('summary')) {
        updates.summary = String(formData.get('summary') ?? '').trim().slice(0, 400)
      }
      if (formData.has('content_html')) {
        updates.content_html = String(formData.get('content_html') ?? '')
          .trim()
          .slice(0, 20000)
      }
      if (formData.has('specs_json')) {
        updates.specs_json = parseSpecsJson(formData.get('specs_json'))
      }
      if (formData.has('order_index')) {
        updates.order_index = Math.max(
          0,
          Math.round(Number(formData.get('order_index')) || 0)
        )
      }

      nextMediaUrls = formData.has('media_urls')
        ? parseStringArray(formData.get('media_urls'))
        : Array.isArray(existing.media_urls)
          ? [...existing.media_urls]
          : []
      nextMediaPaths = formData.has('media_storage_paths')
        ? parseStringArray(formData.get('media_storage_paths'))
        : Array.isArray(existing.media_storage_paths)
          ? [...existing.media_storage_paths]
          : []

      const files = formData.getAll('media')
      for (const f of files) {
        if (f instanceof File && f.size > 0) {
          const uploaded = await uploadFileDirectlyToStorage('media', f)
          nextMediaUrls.push(uploaded.publicUrl)
          nextMediaPaths.push(uploaded.storagePath)
        }
      }
    } else {
      const body = (await request.json().catch(() => null)) as Record<
        string,
        unknown
      > | null
      if (!body) throw new Tour3DError('Data update hotspot tidak valid.', 400)

      if (typeof body.title === 'string' && body.title.trim()) {
        updates.title = body.title.trim().slice(0, 180)
      }
      if (body.category !== undefined) {
        updates.category = parseCategory(body.category)
      }
      if (typeof body.room_name === 'string') {
        updates.room_name = body.room_name.trim().slice(0, 100) || 'Umum'
      }
      if (body.position !== undefined) {
        updates.position = parseVec3(body.position, existing.position)
      }
      if (body.camera_pos !== undefined) {
        updates.camera_pos = parseVec3(body.camera_pos, existing.camera_pos)
      }
      if (body.camera_target !== undefined) {
        updates.camera_target = parseVec3(body.camera_target, existing.camera_target)
      }
      if (typeof body.summary === 'string') {
        updates.summary = body.summary.trim().slice(0, 400)
      }
      if (typeof body.content_html === 'string') {
        updates.content_html = body.content_html.trim().slice(0, 20000)
      }
      if (body.specs_json !== undefined) {
        updates.specs_json = parseSpecsJson(body.specs_json)
      }
      if (body.order_index !== undefined && Number.isFinite(Number(body.order_index))) {
        updates.order_index = Math.max(0, Math.round(Number(body.order_index)))
      }
      if (body.media_urls !== undefined) {
        nextMediaUrls = parseStringArray(body.media_urls)
      }
      if (body.media_storage_paths !== undefined) {
        nextMediaPaths = parseStringArray(body.media_storage_paths)
      }
    }

    if (nextMediaUrls !== undefined) updates.media_urls = nextMediaUrls
    if (nextMediaPaths !== undefined) {
      updates.media_storage_paths = nextMediaPaths
      // Remove orphaned storage paths
      const oldPaths: string[] = Array.isArray(existing.media_storage_paths)
        ? existing.media_storage_paths
        : []
      const removed = oldPaths.filter((p) => !nextMediaPaths!.includes(p))
      if (removed.length > 0) {
        await deleteStorageAssets(removed)
      }
    }

    const { data: updated, error: updateError } = await db
      .from('hotspots_3d')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single()

    if (updateError) throw updateError
    return json3D({ hotspot: updated })
  } catch (error) {
    return handle3DError(error)
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    check3DOrigin(request)
    await requireAdmin3D()
    const { id } = await context.params
    if (!isValidUuid(id)) {
      throw new Tour3DError('ID hotspot tidak valid.', 400)
    }

    const db = createAdminClient()
    const { data: existing, error: fetchError } = await db
      .from('hotspots_3d')
      .select('id, media_storage_paths')
      .eq('id', id)
      .maybeSingle()

    if (fetchError) throw fetchError
    if (!existing) throw new Tour3DError('Hotspot tidak ditemukan.', 404)

    const { error: deleteError } = await db
      .from('hotspots_3d')
      .delete()
      .eq('id', id)
    if (deleteError) throw deleteError

    if (Array.isArray(existing.media_storage_paths) && existing.media_storage_paths.length) {
      await deleteStorageAssets(existing.media_storage_paths)
    }

    return json3D({ ok: true, deletedId: id })
  } catch (error) {
    return handle3DError(error)
  }
}
