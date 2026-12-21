import { createAdminClient } from '@/lib/internal/supabase/admin'
import {
  handle3DError,
  isValidUuid,
  json3D,
  Tour3DError,
} from '@/lib/tour3d/http'

export const runtime = 'edge'

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params
    const db = createAdminClient()

    const query = db
      .from('scenes_3d')
      .select(
        'id,title,slug,description,model_url,file_size_mb,hdri_url,is_active,spawn_pos,spawn_target,lighting_config,created_at,updated_at'
      )

    const { data: scene, error: sceneError } = isValidUuid(id)
      ? await query.eq('id', id).maybeSingle()
      : await query.eq('slug', id).maybeSingle()

    if (sceneError) throw sceneError
    if (!scene) {
      throw new Tour3DError('Model 3D tidak ditemukan.', 404)
    }

    const { data: hotspots, error: hotspotError } = await db
      .from('hotspots_3d')
      .select(
        'id,scene_id,title,category,room_name,position,camera_pos,camera_target,summary,content_html,specs_json,media_urls,order_index,created_at'
      )
      .eq('scene_id', scene.id)
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: true })

    if (hotspotError) throw hotspotError

    return json3D({ scene, hotspots: hotspots ?? [] })
  } catch (error) {
    return handle3DError(error)
  }
}
