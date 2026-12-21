import { createAdminClient } from '@/lib/internal/supabase/admin'
import { requireAdmin3D } from '@/lib/tour3d/auth'
import {
  check3DOrigin,
  handle3DError,
  isValidUuid,
  json3D,
  parseLightingConfig,
  parseVec3,
  Tour3DError,
} from '@/lib/tour3d/http'
import {
  deleteStorageAssets,
  uploadFileDirectlyToStorage,
} from '@/lib/tour3d/storage'

export const runtime = 'edge'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin3D()
    const { id } = await context.params
    if (!isValidUuid(id)) {
      throw new Tour3DError('ID scene tidak valid.', 400)
    }

    const db = createAdminClient()
    const { data: scene, error: sceneError } = await db
      .from('scenes_3d')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (sceneError) throw sceneError
    if (!scene) throw new Tour3DError('Model 3D tidak ditemukan.', 404)

    const { data: hotspots, error: hotspotError } = await db
      .from('hotspots_3d')
      .select('*')
      .eq('scene_id', id)
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: true })

    if (hotspotError) throw hotspotError

    return json3D({ scene, hotspots: hotspots ?? [] })
  } catch (error) {
    return handle3DError(error)
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    check3DOrigin(request)
    await requireAdmin3D()
    const { id } = await context.params
    if (!isValidUuid(id)) {
      throw new Tour3DError('ID scene tidak valid.', 400)
    }

    const db = createAdminClient()
    const { data: existing, error: fetchError } = await db
      .from('scenes_3d')
      .select('*')
      .eq('id', id)
      .maybeSingle()

    if (fetchError) throw fetchError
    if (!existing) throw new Tour3DError('Model 3D tidak ditemukan.', 404)

    const contentType = request.headers.get('content-type') || ''
    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    }
    const assetsToDelete: Array<string | null | undefined> = []

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()
      const title = formData.get('title')
      if (typeof title === 'string' && title.trim()) {
        updates.title = title.trim().slice(0, 180)
      }
      const description = formData.get('description')
      if (typeof description === 'string') {
        updates.description = description.trim().slice(0, 4000)
      }
      if (formData.has('is_active')) {
        updates.is_active =
          formData.get('is_active') === 'true' || formData.get('is_active') === '1'
      }
      if (formData.has('spawn_pos')) {
        updates.spawn_pos = parseVec3(formData.get('spawn_pos'), existing.spawn_pos)
      }
      if (formData.has('spawn_target')) {
        updates.spawn_target = parseVec3(
          formData.get('spawn_target'),
          existing.spawn_target
        )
      }
      if (formData.has('lighting_config')) {
        updates.lighting_config = parseLightingConfig(
          formData.get('lighting_config'),
          existing.lighting_config
        )
      }

      const modelFile = formData.get('model')
      if (modelFile instanceof File && modelFile.size > 0) {
        const uploaded = await uploadFileDirectlyToStorage('model', modelFile)
        assetsToDelete.push(existing.model_storage_path)
        updates.model_url = uploaded.publicUrl
        updates.model_storage_path = uploaded.storagePath
        updates.file_size_mb = uploaded.sizeMb
      }

      const hdriFile = formData.get('hdri')
      if (hdriFile instanceof File && hdriFile.size > 0) {
        const uploaded = await uploadFileDirectlyToStorage('hdri', hdriFile)
        assetsToDelete.push(existing.hdri_storage_path)
        updates.hdri_url = uploaded.publicUrl
        updates.hdri_storage_path = uploaded.storagePath
      }
    } else {
      const body = (await request.json().catch(() => null)) as Record<
        string,
        unknown
      > | null
      if (!body) throw new Tour3DError('Format data update tidak valid.', 400)

      if (typeof body.title === 'string' && body.title.trim()) {
        updates.title = body.title.trim().slice(0, 180)
      }
      if (typeof body.description === 'string') {
        updates.description = body.description.trim().slice(0, 4000)
      }
      if (typeof body.is_active === 'boolean') {
        updates.is_active = body.is_active
      }
      if (body.spawn_pos !== undefined) {
        updates.spawn_pos = parseVec3(body.spawn_pos, existing.spawn_pos)
      }
      if (body.spawn_target !== undefined) {
        updates.spawn_target = parseVec3(body.spawn_target, existing.spawn_target)
      }
      if (body.lighting_config !== undefined) {
        updates.lighting_config = parseLightingConfig(
          body.lighting_config,
          existing.lighting_config
        )
      }
      if (typeof body.model_url === 'string' && body.model_url.trim()) {
        if (
          existing.model_storage_path &&
          body.model_storage_path !== existing.model_storage_path
        ) {
          assetsToDelete.push(existing.model_storage_path)
        }
        updates.model_url = body.model_url.trim()
        if (typeof body.model_storage_path === 'string') {
          updates.model_storage_path = body.model_storage_path.trim() || null
        }
        if (typeof body.file_size_mb === 'number' && Number.isFinite(body.file_size_mb)) {
          updates.file_size_mb = Number(Math.max(0, body.file_size_mb).toFixed(2))
        }
      }
      if (body.remove_hdri === true) {
        assetsToDelete.push(existing.hdri_storage_path)
        updates.hdri_url = null
        updates.hdri_storage_path = null
      } else if (typeof body.hdri_url === 'string' && body.hdri_url.trim()) {
        if (
          existing.hdri_storage_path &&
          body.hdri_storage_path !== existing.hdri_storage_path
        ) {
          assetsToDelete.push(existing.hdri_storage_path)
        }
        updates.hdri_url = body.hdri_url.trim()
        if (typeof body.hdri_storage_path === 'string') {
          updates.hdri_storage_path = body.hdri_storage_path.trim() || null
        }
      }
    }

    if (updates.is_active === true) {
      await db
        .from('scenes_3d')
        .update({ is_active: false })
        .neq('id', id)
        .eq('is_active', true)
    }

    const { data: updated, error: updateError } = await db
      .from('scenes_3d')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single()

    if (updateError) throw updateError

    if (assetsToDelete.length > 0) {
      await deleteStorageAssets(assetsToDelete)
    }

    return json3D({ scene: updated })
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
      throw new Tour3DError('ID scene tidak valid.', 400)
    }

    const db = createAdminClient()
    const { data: existing, error: fetchError } = await db
      .from('scenes_3d')
      .select('id, model_storage_path, hdri_storage_path')
      .eq('id', id)
      .maybeSingle()

    if (fetchError) throw fetchError
    if (!existing) throw new Tour3DError('Model 3D tidak ditemukan.', 404)

    // Gather all hotspot media storage paths before cascade delete
    const { data: hotspots } = await db
      .from('hotspots_3d')
      .select('media_storage_paths')
      .eq('scene_id', id)

    const pathsToDelete: Array<string | null | undefined> = [
      existing.model_storage_path,
      existing.hdri_storage_path,
    ]
    for (const h of hotspots ?? []) {
      if (Array.isArray(h.media_storage_paths)) {
        for (const p of h.media_storage_paths) {
          if (typeof p === 'string') pathsToDelete.push(p)
        }
      }
    }

    const { error: deleteError } = await db.from('scenes_3d').delete().eq('id', id)
    if (deleteError) throw deleteError

    await deleteStorageAssets(pathsToDelete)

    return json3D({ ok: true, deletedId: id })
  } catch (error) {
    return handle3DError(error)
  }
}
