import { createAdminClient } from '@/lib/internal/supabase/admin'
import { requireAdmin3D } from '@/lib/tour3d/auth'
import {
  check3DOrigin,
  handle3DError,
  json3D,
  parseLightingConfig,
  parseVec3,
  slugifyTitle,
  Tour3DError,
} from '@/lib/tour3d/http'
import { uploadFileDirectlyToStorage } from '@/lib/tour3d/storage'
import {
  DEFAULT_LIGHTING_CONFIG,
  DEFAULT_SPAWN_POS,
  DEFAULT_SPAWN_TARGET,
} from '@/lib/tour3d/types'

export const runtime = 'edge'

export async function GET() {
  try {
    await requireAdmin3D()
    const db = createAdminClient()

    const [{ data: scenes, error: scenesError }, { data: hotspots, error: hotspotsError }] =
      await Promise.all([
        db
          .from('scenes_3d')
          .select('*')
          .order('is_active', { ascending: false })
          .order('updated_at', { ascending: false }),
        db.from('hotspots_3d').select('id, scene_id'),
      ])

    if (scenesError) throw scenesError
    if (hotspotsError) throw hotspotsError

    const countByScene = new Map<string, number>()
    for (const h of hotspots ?? []) {
      countByScene.set(h.scene_id, (countByScene.get(h.scene_id) || 0) + 1)
    }

    const enriched = (scenes ?? []).map((scene) => ({
      ...scene,
      hotspot_count: countByScene.get(scene.id) || 0,
    }))

    return json3D({ scenes: enriched })
  } catch (error) {
    return handle3DError(error)
  }
}

export async function POST(request: Request) {
  try {
    check3DOrigin(request)
    await requireAdmin3D()

    const contentType = request.headers.get('content-type') || ''
    let title = ''
    let description = ''
    let slugInput = ''
    let modelUrl = ''
    let modelStoragePath: string | null = null
    let fileSizeMb = 0
    let hdriUrl: string | null = null
    let hdriStoragePath: string | null = null
    let isActive = false
    let spawnPos = DEFAULT_SPAWN_POS
    let spawnTarget = DEFAULT_SPAWN_TARGET
    let lightingConfig = DEFAULT_LIGHTING_CONFIG

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()
      title = String(formData.get('title') ?? '').trim()
      description = String(formData.get('description') ?? '').trim()
      slugInput = String(formData.get('slug') ?? '').trim()
      isActive =
        formData.get('is_active') === 'true' || formData.get('is_active') === '1'
      spawnPos = parseVec3(formData.get('spawn_pos'), DEFAULT_SPAWN_POS)
      spawnTarget = parseVec3(formData.get('spawn_target'), DEFAULT_SPAWN_TARGET)
      lightingConfig = parseLightingConfig(
        formData.get('lighting_config'),
        DEFAULT_LIGHTING_CONFIG
      )

      const modelFile = formData.get('model')
      if (!(modelFile instanceof File) || modelFile.size === 0) {
        throw new Tour3DError('File model .glb wajib diunggah.', 400)
      }
      const uploadedModel = await uploadFileDirectlyToStorage('model', modelFile)
      modelUrl = uploadedModel.publicUrl
      modelStoragePath = uploadedModel.storagePath
      fileSizeMb = uploadedModel.sizeMb

      const hdriFile = formData.get('hdri')
      if (hdriFile instanceof File && hdriFile.size > 0) {
        const uploadedHdri = await uploadFileDirectlyToStorage('hdri', hdriFile)
        hdriUrl = uploadedHdri.publicUrl
        hdriStoragePath = uploadedHdri.storagePath
      }
    } else {
      const body = (await request.json().catch(() => null)) as Record<
        string,
        unknown
      > | null
      if (!body) {
        throw new Tour3DError('Format data scene tidak valid.', 400)
      }

      title = String(body.title ?? '').trim()
      description = String(body.description ?? '').trim()
      slugInput = String(body.slug ?? '').trim()
      modelUrl = String(body.model_url ?? '').trim()
      modelStoragePath =
        typeof body.model_storage_path === 'string' && body.model_storage_path.trim()
          ? body.model_storage_path.trim()
          : null
      fileSizeMb = Math.max(0, Number(body.file_size_mb) || 0)
      hdriUrl =
        typeof body.hdri_url === 'string' && body.hdri_url.trim()
          ? body.hdri_url.trim()
          : null
      hdriStoragePath =
        typeof body.hdri_storage_path === 'string' && body.hdri_storage_path.trim()
          ? body.hdri_storage_path.trim()
          : null
      isActive = body.is_active === true
      spawnPos = parseVec3(body.spawn_pos, DEFAULT_SPAWN_POS)
      spawnTarget = parseVec3(body.spawn_target, DEFAULT_SPAWN_TARGET)
      lightingConfig = parseLightingConfig(
        body.lighting_config,
        DEFAULT_LIGHTING_CONFIG
      )
    }

    if (!title || title.length > 180) {
      throw new Tour3DError('Judul proyek 3D wajib diisi (maks 180 karakter).', 400)
    }
    if (!modelUrl) {
      throw new Tour3DError('URL atau file model .glb wajib tersedia.', 400)
    }

    const db = createAdminClient()

    // Ensure unique slug
    let slug = slugifyTitle(slugInput || title)
    const { data: existingSlug } = await db
      .from('scenes_3d')
      .select('id')
      .eq('slug', slug)
      .maybeSingle()

    if (existingSlug) {
      slug = `${slug.slice(0, 70)}-${crypto.randomUUID().slice(0, 6)}`
    }

    // If this is the very first scene, automatically make it active
    const { count: existingCount } = await db
      .from('scenes_3d')
      .select('id', { count: 'exact', head: true })
    if ((existingCount ?? 0) === 0) {
      isActive = true
    }

    if (isActive) {
      await db.from('scenes_3d').update({ is_active: false }).eq('is_active', true)
    }

    const { data: created, error: insertError } = await db
      .from('scenes_3d')
      .insert({
        title,
        slug,
        description,
        model_url: modelUrl,
        model_storage_path: modelStoragePath,
        file_size_mb: Number(fileSizeMb.toFixed(2)),
        hdri_url: hdriUrl,
        hdri_storage_path: hdriStoragePath,
        is_active: isActive,
        spawn_pos: spawnPos,
        spawn_target: spawnTarget,
        lighting_config: lightingConfig,
      })
      .select('*')
      .single()

    if (insertError) throw insertError

    return json3D({ scene: { ...created, hotspot_count: 0 } }, 201)
  } catch (error) {
    return handle3DError(error)
  }
}
