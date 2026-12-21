export interface UploadedAssetResult {
  publicUrl: string
  storagePath: string
  sizeMb: number
}

/**
 * Uploads a large 3D asset (.glb up to 100MB, .hdr up to 25MB, or detail photo up to 10MB)
 * directly to Supabase Storage via a server-authenticated signed upload URL,
 * streaming real-time progress (0-100%) using XMLHttpRequest.
 */
export async function upload3DAssetWithProgress(
  kind: 'model' | 'hdri' | 'media',
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedAssetResult> {
  onProgress?.(2)

  // Step 1: Request signed upload URL from protected admin API
  const initRes = await fetch('/api/3d/admin/upload-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind,
      filename: file.name,
      sizeBytes: file.size,
    }),
  })

  const initData = (await initRes.json().catch(() => ({}))) as {
    signedUrl?: string
    storagePath?: string
    publicUrl?: string
    error?: string
  }

  if (!initRes.ok || !initData.signedUrl || !initData.storagePath || !initData.publicUrl) {
    throw new Error(initData.error || 'Gagal mendapatkan izin upload file 3D.')
  }

  onProgress?.(8)

  // Step 2: Stream file directly to Supabase Storage with XHR real-time progress
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', initData.signedUrl!, true)

    const contentType =
      kind === 'model'
        ? 'model/gltf-binary'
        : kind === 'hdri'
          ? 'application/octet-stream'
          : file.type || 'image/jpeg'

    xhr.setRequestHeader('Content-Type', contentType)
    xhr.setRequestHeader('x-upsert', 'false')

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(99, 8 + Math.round((event.loaded / event.total) * 91))
        onProgress?.(pct)
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve()
      } else {
        let message = `Upload gagal (HTTP ${xhr.status}).`
        if (xhr.status === 413) {
          message =
            'Ukuran file melebihi batas maksimal storage Supabase. Kompres file .glb dengan Draco atau naikkan File Size Limit di Supabase Storage.'
        } else {
          try {
            const parsed = JSON.parse(xhr.responseText)
            if (parsed?.message || parsed?.error) {
              message = `Upload gagal: ${parsed.message || parsed.error}`
            }
          } catch {
            // keep default message
          }
        }
        reject(new Error(message))
      }
    }

    xhr.onerror = () => {
      reject(new Error('Koneksi terputus saat mengunggah file ke storage.'))
    }

    xhr.send(file)
  })

  return {
    publicUrl: initData.publicUrl,
    storagePath: initData.storagePath,
    sizeMb: Number((file.size / (1024 * 1024)).toFixed(2)),
  }
}
