import { requireAdmin3D } from '@/lib/tour3d/auth'
import {
  check3DOrigin,
  handle3DError,
  json3D,
  Tour3DError,
} from '@/lib/tour3d/http'
import {
  createSignedAssetUpload,
  type UploadKind,
} from '@/lib/tour3d/storage'

export const runtime = 'edge'

export async function POST(request: Request) {
  try {
    check3DOrigin(request)
    await requireAdmin3D()

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null
    if (!body) {
      throw new Tour3DError('Payload upload tidak valid.', 400)
    }

    const kind = String(body.kind ?? '') as UploadKind
    if (!['model', 'hdri', 'media'].includes(kind)) {
      throw new Tour3DError('Jenis asset upload tidak dikenali.', 400)
    }

    const filename = String(body.filename ?? '').trim()
    if (!filename) {
      throw new Tour3DError('Nama file wajib diisi.', 400)
    }

    const sizeBytes =
      typeof body.sizeBytes === 'number' ? body.sizeBytes : undefined

    const signed = await createSignedAssetUpload(kind, filename, sizeBytes)
    return json3D(signed)
  } catch (error) {
    return handle3DError(error)
  }
}
