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
import { uploadFileDirectlyToStorage } from '@/lib/tour3d/storage'

export const runtime = 'edge'

export async function GET(
  _request: Request,
  context: { params: Promise<{ sceneId: string }> }
) {
  try {
    await requireAdmin3D()
    const { sceneId } = await context.params
    if (!isValidUuid(sceneId)) {
      throw new Tour3DError('ID scene tidak valid.', 400)
    }

    const db = createAdminClient()
    const { data, error } = await db
      .from('hotspots_3d')
      .select('*')
      .eq('scene_id', sceneId)
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: true })

    if (error) throw error
    return json3D({ hotspots: data ?? [] })
  } catch (error) {
    return handle3DError(error)
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ sceneId: string }> }
) {
  try {
    check3DOrigin(request)
    await requireAdmin3D()
    const { sceneId } = await context.params
    if (!isValidUuid(sceneId)) {
      throw new Tour3DError('ID scene tidak valid.', 400)
    }

    const db = createAdminClient()
    const { data: scene, error: sceneError } = await db
      .from('scenes_3d')
      .select('id')
      .eq('id', sceneId)
      .maybeSingle()

    if (sceneError) throw sceneError
    if (!scene) throw new Tour3DError('Model 3D tidak ditemukan.', 404)

    const contentType = request.headers.get('content-type') || ''
    let title = ''
    let category = parseCategory('STRUKTUR')
    let roomName = 'Umum'
    let position = { x: 0, y: 1.5, z: 0 }
    let cameraPos = { x: 2, y: 2, z: 3 }
    let cameraTarget = { x: 0, y: 1.5, z: 0 }
    let summary = ''
    let contentHtml = ''
    let specsJson: Array<{ label: string; value: string }> = []
    let mediaUrls: string[] = []
    let mediaStoragePaths: string[] = []
    let orderIndex = 0

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()
      title = String(formData.get('title') ?? '').trim()
      category = parseCategory(formData.get('category'))
      roomName = String(formData.get('room_name') ?? 'Umum').trim() || 'Umum'
      position = parseVec3(formData.get('position'), position)
      cameraPos = parseVec3(formData.get('camera_pos'), {
        x: position.x + 2,
        y: position.y + 1,
        z: position.z + 2.5,
      })
      cameraTarget = parseVec3(formData.get('camera_target'), position)
      summary = String(formData.get('summary') ?? '').trim().slice(0, 400)
      contentHtml = String(formData.get('content_html') ?? '').trim().slice(0, 20000)
      specsJson = parseSpecsJson(formData.get('specs_json'))
      mediaUrls = parseStringArray(formData.get('media_urls'))
      mediaStoragePaths = parseStringArray(formData.get('media_storage_paths'))
      orderIndex = Number.isFinite(Number(formData.get('order_index')))
        ? Math.max(0, Math.round(Number(formData.get('order_index'))))
        : 0

      const files = formData.getAll('media')
      for (const f of files) {
        if (f instanceof File && f.size > 0) {
          const uploaded = await uploadFileDirectlyToStorage('media', f)
          mediaUrls.push(uploaded.publicUrl)
          mediaStoragePaths.push(uploaded.storagePath)
        }
      }
    } else {
      const body = (await request.json().catch(() => null)) as Record<
        string,
        unknown
      > | null
      if (!body) throw new Tour3DError('Data hotspot tidak valid.', 400)

      title = String(body.title ?? '').trim()
      category = parseCategory(body.category)
      roomName = String(body.room_name ?? 'Umum').trim() || 'Umum'
      position = parseVec3(body.position, position)
      cameraPos = parseVec3(body.camera_pos, {
        x: position.x + 2,
        y: position.y + 1,
        z: position.z + 2.5,
      })
      cameraTarget = parseVec3(body.camera_target, position)
      summary = String(body.summary ?? '').trim().slice(0, 400)
      contentHtml = String(body.content_html ?? '').trim().slice(0, 20000)
      specsJson = parseSpecsJson(body.specs_json)
      mediaUrls = parseStringArray(body.media_urls)
      mediaStoragePaths = parseStringArray(body.media_storage_paths)
      orderIndex = Number.isFinite(Number(body.order_index))
        ? Math.max(0, Math.round(Number(body.order_index)))
        : 0
    }

    if (!title || title.length > 180) {
      throw new Tour3DError('Judul hotspot wajib diisi (maks 180 karakter).', 400)
    }

    // Auto-increment order_index if left as 0 and hotspots exist
    if (orderIndex === 0) {
      const { count } = await db
        .from('hotspots_3d')
        .select('id', { count: 'exact', head: true })
        .eq('scene_id', sceneId)
      orderIndex = (count ?? 0) + 1
    }

    const { data: created, error: insertError } = await db
      .from('hotspots_3d')
      .insert({
        scene_id: sceneId,
        title,
        category,
        room_name: roomName.slice(0, 100),
        position,
        camera_pos: cameraPos,
        camera_target: cameraTarget,
        summary,
        content_html: contentHtml,
        specs_json: specsJson,
        media_urls: mediaUrls,
        media_storage_paths: mediaStoragePaths,
        order_index: orderIndex,
      })
      .select('*')
      .single()

    if (insertError) throw insertError
    return json3D({ hotspot: created }, 201)
  } catch (error) {
    return handle3DError(error)
  }
}
