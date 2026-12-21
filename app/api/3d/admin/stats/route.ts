import { createAdminClient } from '@/lib/internal/supabase/admin'
import { requireAdmin3D } from '@/lib/tour3d/auth'
import { handle3DError, json3D } from '@/lib/tour3d/http'
import type { DashboardStats3D, HotspotCategory } from '@/lib/tour3d/types'

export const runtime = 'edge'

export async function GET() {
  try {
    await requireAdmin3D()
    const db = createAdminClient()

    const [{ data: scenes, error: scenesError }, { data: hotspots, error: hotspotsError }] =
      await Promise.all([
        db
          .from('scenes_3d')
          .select('id,title,slug,file_size_mb,is_active,updated_at')
          .order('updated_at', { ascending: false }),
        db
          .from('hotspots_3d')
          .select('id,scene_id,title,category,room_name,created_at')
          .order('created_at', { ascending: false }),
      ])

    if (scenesError) throw scenesError
    if (hotspotsError) throw hotspotsError

    const sceneList = scenes ?? []
    const hotspotList = hotspots ?? []
    const sceneTitleMap = new Map(sceneList.map((s) => [s.id, s.title]))

    const active = sceneList.find((s) => s.is_active) ?? null
    const totalStorageMb = Number(
      sceneList
        .reduce((acc, s) => acc + (Number(s.file_size_mb) || 0), 0)
        .toFixed(2)
    )

    const hotspotsByCategory: Record<HotspotCategory, number> = {
      STRUKTUR: 0,
      ARSITEKTUR: 0,
      MEP: 0,
      MATERIAL: 0,
      INTERIOR: 0,
    }

    for (const h of hotspotList) {
      const cat = h.category as HotspotCategory
      if (cat in hotspotsByCategory) {
        hotspotsByCategory[cat] += 1
      }
    }

    const stats: DashboardStats3D = {
      totalScenes: sceneList.length,
      activeScene: active
        ? {
            id: active.id,
            title: active.title,
            slug: active.slug,
            file_size_mb: Number(active.file_size_mb) || 0,
            updated_at: active.updated_at,
          }
        : null,
      totalHotspots: hotspotList.length,
      totalStorageMb,
      hotspotsByCategory,
      recentHotspots: hotspotList.slice(0, 10).map((h) => ({
        id: h.id,
        scene_id: h.scene_id,
        scene_title: sceneTitleMap.get(h.scene_id) || 'Model 3D',
        title: h.title,
        category: h.category as HotspotCategory,
        room_name: h.room_name,
        created_at: h.created_at,
      })),
    }

    return json3D(stats)
  } catch (error) {
    return handle3DError(error)
  }
}
