import { createAdminClient } from '@/lib/internal/supabase/admin'
import { Tour3DError } from './http'

export const TOUR3D_BUCKET = 'tour3d-assets'

export const MAX_GLB_BYTES = 100 * 1024 * 1024 // 100 MB
export const MAX_HDR_BYTES = 25 * 1024 * 1024 // 25 MB
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024 // 10 MB

export type UploadKind = 'model' | 'hdri' | 'media'

const ALLOWED_EXTENSIONS: Record<UploadKind, string[]> = {
  model: ['glb'],
  hdri: ['hdr'],
  media: ['jpg', 'jpeg', 'png', 'webp'],
}

const MAX_BYTES: Record<UploadKind, number> = {
  model: MAX_GLB_BYTES,
  hdri: MAX_HDR_BYTES,
  media: MAX_MEDIA_BYTES,
}

const FOLDER_BY_KIND: Record<UploadKind, string> = {
  model: 'models',
  hdri: 'hdri',
  media: 'media',
}

export function sanitizeBaseName(filename: string): string {
  const stripped = filename.replace(/\.[^/.]+$/, '')
  const cleaned = stripped
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
  return cleaned || 'asset'
}

export function getExtension(filename: string): string {
  const parts = filename.toLowerCase().trim().split('.')
  if (parts.length < 2) return ''
  return parts[parts.length - 1]
}

export function validateUploadMeta(
  kind: UploadKind,
  filename: string,
  sizeBytes?: number
): { ext: string; storagePath: string } {
  const ext = getExtension(filename)
  const allowed = ALLOWED_EXTENSIONS[kind]
  if (!allowed || !allowed.includes(ext)) {
    const expected = allowed.map((e) => `.${e}`).join(', ')
    throw new Tour3DError(
      `Format file tidak valid untuk ${kind}. Hanya diperbolehkan: ${expected}.`,
      400
    )
  }

  const max = MAX_BYTES[kind]
  if (typeof sizeBytes === 'number' && Number.isFinite(sizeBytes)) {
    if (sizeBytes <= 0) {
      throw new Tour3DError('File kosong tidak dapat diunggah.', 400)
    }
    if (sizeBytes > max) {
      const mb = Math.round(max / (1024 * 1024))
      throw new Tour3DError(
        `Ukuran file melebihi batas maksimal ${mb} MB untuk ${kind}.`,
        413
      )
    }
  }

  const safeBase = sanitizeBaseName(filename)
  const uniqueId = crypto.randomUUID().slice(0, 8)
  const timestamp = Date.now()
  const storagePath = `${FOLDER_BY_KIND[kind]}/${timestamp}-${uniqueId}-${safeBase}.${ext}`
  return { ext, storagePath }
}

export function getPublicAssetUrl(storagePath: string): string {
  const db = createAdminClient()
  const { data } = db.storage.from(TOUR3D_BUCKET).getPublicUrl(storagePath)
  return data.publicUrl
}

export async function createSignedAssetUpload(
  kind: UploadKind,
  filename: string,
  sizeBytes?: number
) {
  const { storagePath } = validateUploadMeta(kind, filename, sizeBytes)
  const db = createAdminClient()
  const { data, error } = await db.storage
    .from(TOUR3D_BUCKET)
    .createSignedUploadUrl(storagePath)

  if (error || !data) {
    throw new Tour3DError(
      `Gagal menyiapkan upload ke storage (${error?.message || 'bucket belum siap'}). Pastikan migrasi Supabase 3D sudah dijalankan.`,
      503
    )
  }

  return {
    signedUrl: data.signedUrl,
    token: data.token,
    storagePath: data.path || storagePath,
    publicUrl: getPublicAssetUrl(data.path || storagePath),
  }
}

export async function uploadFileDirectlyToStorage(
  kind: UploadKind,
  file: File
): Promise<{ storagePath: string; publicUrl: string; sizeMb: number }> {
  const { ext, storagePath } = validateUploadMeta(kind, file.name, file.size)
  const bytes = new Uint8Array(await file.arrayBuffer())

  // Basic magic-bytes sanity check for .glb ("glTF" = 0x67 0x6C 0x54 0x46)
  if (kind === 'model') {
    if (
      bytes.length < 12 ||
      bytes[0] !== 0x67 ||
      bytes[1] !== 0x6c ||
      bytes[2] !== 0x54 ||
      bytes[3] !== 0x46
    ) {
      throw new Tour3DError(
        'File .glb tidak valid (header binary glTF tidak dikenali).',
        400
      )
    }
  }

  const contentType =
    kind === 'model'
      ? 'model/gltf-binary'
      : kind === 'hdri'
        ? 'application/octet-stream'
        : ext === 'png'
          ? 'image/png'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/jpeg'

  const db = createAdminClient()
  const { error } = await db.storage
    .from(TOUR3D_BUCKET)
    .upload(storagePath, bytes, {
      contentType,
      upsert: false,
      cacheControl: '31536000',
    })

  if (error) {
    throw new Tour3DError(`Gagal mengunggah file ke storage: ${error.message}`, 502)
  }

  return {
    storagePath,
    publicUrl: getPublicAssetUrl(storagePath),
    sizeMb: Number((file.size / (1024 * 1024)).toFixed(2)),
  }
}

export async function deleteStorageAssets(
  paths: Array<string | null | undefined>
): Promise<void> {
  const clean = paths.filter(
    (p): p is string => typeof p === 'string' && p.trim().length > 0
  )
  if (!clean.length) return
  try {
    const db = createAdminClient()
    await db.storage.from(TOUR3D_BUCKET).remove(clean)
  } catch {
    // Best-effort physical cleanup; do not block DB delete if file already removed
  }
}
