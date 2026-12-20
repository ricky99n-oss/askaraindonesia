import { NextResponse } from 'next/server'
import { ShopError } from '@/lib/anm/commerce-security'
import { isMissingSchemaError, ValidationError } from './validation'

export function jsonReply(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export async function parseJsonObject(request: Request, maxBytes = 24_000) {
  if (!request.headers.get('content-type')?.includes('application/json')) {
    throw new ValidationError('Format permintaan harus JSON.')
  }
  const raw = await request.text()
  if (raw.length > maxBytes) {
    throw new ValidationError('Ukuran data permintaan terlalu besar.', 413)
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new ValidationError('Format JSON tidak valid.')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ValidationError('Payload harus berupa objek JSON.')
  }
  return parsed as Record<string, unknown>
}

export function handleInvestmentError(error: unknown) {
  if (error instanceof ValidationError || error instanceof ShopError) {
    return jsonReply({ error: error.message }, error.status)
  }

  if (isMissingSchemaError(error)) {
    return jsonReply(
      {
        error:
          'Tabel Portal Investor belum tersedia di Supabase. Jalankan migrasi supabase/migrations/202612200001_investor_portal.sql di Supabase SQL Editor.',
        schemaMissing: true,
      },
      503
    )
  }

  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as { code?: unknown }).code ?? '')
    const msg = String((error as { message?: unknown }).message ?? '')
    if (
      code === '42703' ||
      code === 'PGRST204' ||
      msg.includes('daily_compensation_')
    ) {
      return jsonReply(
        {
          error:
            'Kolom kompensasi harian belum tersedia di database. Jalankan migrasi supabase/migrations/202612200002_daily_compensation.sql di Supabase SQL Editor.',
          schemaMissing: true,
        },
        503
      )
    }
    if (code === '23505') {
      return jsonReply(
        { error: 'Data duplikat terdeteksi (username atau kode proyek sudah digunakan).' },
        409
      )
    }
    if (code === '23503') {
      return jsonReply(
        { error: 'Referensi investor atau proyek tidak ditemukan.' },
        400
      )
    }
  }

  const message = error instanceof Error ? error.message : ''
  if (message === 'UNAUTHORIZED') {
    return jsonReply({ error: 'Silakan login terlebih dahulu.' }, 401)
  }
  if (message === 'FORBIDDEN') {
    return jsonReply({ error: 'Akses ditolak untuk akun ini.' }, 403)
  }
  if (
    message === 'SUPABASE_SERVICE_ROLE_KEY is missing' ||
    message === 'INVESTMENT_CONFIGURATION_MISSING'
  ) {
    return jsonReply(
      { error: 'Konfigurasi server Supabase belum lengkap.' },
      503
    )
  }

  console.error('Investment API error:', message || error)
  return jsonReply(
    { error: 'Terjadi gangguan pada server. Silakan coba lagi.' },
    500
  )
}
