export class ValidationError extends Error {
  status: number
  constructor(message: string, status = 400) {
    super(message)
    this.status = status
  }
}

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function requireUuid(value: unknown, label = 'ID'): string {
  const clean = String(value ?? '').trim()
  if (!UUID_PATTERN.test(clean)) {
    throw new ValidationError(`${label} tidak valid.`)
  }
  return clean
}

export function parseUsername(value: unknown): string {
  const clean = String(value ?? '').trim().toLowerCase()
  if (!/^[a-z0-9._-]{3,50}$/.test(clean)) {
    throw new ValidationError(
      'Username harus 3-50 karakter dan hanya boleh huruf kecil, angka, titik, underscore, atau tanda hubung.'
    )
  }
  return clean
}

export function parsePassword(value: unknown, required: boolean): string | null {
  const raw = String(value ?? '')
  if (!raw && !required) return null
  if (raw.length < 6 || raw.length > 128) {
    throw new ValidationError('Password harus antara 6 hingga 128 karakter.')
  }
  return raw
}

export function requireText(value: unknown, label: string, max = 160): string {
  const clean = String(value ?? '').trim()
  if (!clean) {
    throw new ValidationError(`${label} wajib diisi.`)
  }
  if (clean.length > max) {
    throw new ValidationError(`${label} maksimal ${max} karakter.`)
  }
  return clean
}

export function optionalText(value: unknown, max = 500, label = 'Kolom'): string {
  const clean = String(value ?? '').trim()
  if (clean.length > max) {
    throw new ValidationError(`${label} maksimal ${max} karakter.`)
  }
  return clean
}

export function parseOptionalEmail(value: unknown): string {
  const clean = String(value ?? '').trim().toLowerCase()
  if (!clean) return ''
  if (clean.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    throw new ValidationError('Format email tidak valid.')
  }
  return clean
}

export function parseNonNegativeInt(
  value: unknown,
  label: string,
  max = 100_000_000_000_000
): number {
  const num = Number(value === '' || value == null ? 0 : value)
  if (!Number.isSafeInteger(num) || num < 0 || num > max) {
    throw new ValidationError(`${label} harus berupa bilangan bulat nol atau lebih.`)
  }
  return num
}

export function parseProgressPercent(value: unknown): number {
  const num = Number(value)
  if (!Number.isSafeInteger(num) || num < 0 || num > 100) {
    throw new ValidationError('Progress proyek harus antara 0 hingga 100%.')
  }
  return num
}

export function parseRatePercent(value: unknown): number {
  if (value === '' || value == null) return 0
  const num = Number(value)
  if (!Number.isFinite(num) || num < -100 || num > 10000) {
    throw new ValidationError('Persentase return tidak valid.')
  }
  return Math.round(num * 100) / 100
}

export function parseDailyCompRatePercent(value: unknown): number {
  if (value === '' || value == null) return 0
  const num = Number(value)
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    throw new ValidationError(
      'Persentase kompensasi harian harus antara 0 hingga 100%.'
    )
  }
  return Math.round(num * 10000) / 10000
}

export function parseDateInput(
  value: unknown,
  label: string,
  required = false
): string | null {
  const clean = String(value ?? '').trim()
  if (!clean) {
    if (required) throw new ValidationError(`${label} wajib diisi.`)
    return null
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new ValidationError(`Format tanggal ${label} tidak valid (YYYY-MM-DD).`)
  }
  const parsed = new Date(`${clean}T00:00:00Z`)
  if (Number.isNaN(parsed.getTime())) {
    throw new ValidationError(`Tanggal ${label} tidak valid.`)
  }
  return clean
}

export function parseEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  label: string
): T {
  const clean = String(value ?? '').trim() as T
  if (!allowed.includes(clean)) {
    throw new ValidationError(`${label} tidak valid.`)
  }
  return clean
}

export function isMissingSchemaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const record = error as { code?: unknown; message?: unknown }
  const code = String(record.code ?? '')
  const message = String(record.message ?? '')
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    message.includes('Could not find the table') ||
    message.includes('does not exist')
  )
}
