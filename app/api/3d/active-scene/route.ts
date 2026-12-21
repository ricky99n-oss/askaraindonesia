import { createAdminClient } from '@/lib/internal/supabase/admin'
import { json3D } from '@/lib/tour3d/http'

export const runtime = 'edge'

export async function GET() {
  try {
    const db = createAdminClient()

    const { data: activeScene, error: sceneError } = await db
      .from('scenes_3d')
      .select(
        'id,title,slug,description,model_url,file_size_mb,hdri_url,is_active,spawn_pos,spawn_target,lighting_config,created_at,updated_at'
      )
      .eq('is_active', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (sceneError) {
      // Gracefully fall back to procedural demo scene if migration hasn't run yet
      return json3D({ scene: null, hotspots: [], fallbackMode: true })
    }

    if (!activeScene) {
      return json3D({ scene: null, hotspots: [], fallbackMode: true })
    }

    const { data: hotspots, error: hotspotError } = await db
      .from('hotspots_3d')
      .select(
        'id,scene_id,title,category,room_name,position,camera_pos,camera_target,summary,content_html,specs_json,media_urls,order_index,created_at'
      )
      .eq('scene_id', activeScene.id)
      .order('order_index', { ascending: true })
      .order('created_at', { ascending: true })

    if (hotspotError) {
      return json3D({ scene: activeScene, hotspots: [], fallbackMode: false })
    }

    return json3D({
      scene: activeScene,
      hotspots: hotspots ?? [],
      fallbackMode: false,
    })
  } catch {
    return json3D({ scene: null, hotspots: [], fallbackMode: true })
  }
}
