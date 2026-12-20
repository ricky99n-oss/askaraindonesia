import type {
  ComputedCompensationMetrics,
  DailyCompensationStatus,
  PayoutStatus,
} from './types'

const MS_PER_DAY = 86_400_000

export function getJakartaTodayDateString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function parseUtcDayMs(dateStr: string | null | undefined): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null
  const [y, m, d] = dateStr.split('-').map(Number)
  const ms = Date.UTC(y, m - 1, d)
  return Number.isFinite(ms) ? ms : null
}

export function diffDaysUtc(startDateStr: string, endDateStr: string): number {
  const startMs = parseUtcDayMs(startDateStr)
  const endMs = parseUtcDayMs(endDateStr)
  if (startMs === null || endMs === null || endMs <= startMs) return 0
  return Math.floor((endMs - startMs) / MS_PER_DAY)
}

export type CompensationCalculationInput = {
  invested_amount_idr: number
  compensation_idr: number
  daily_compensation_rate_percent?: number | null
  daily_compensation_enabled?: boolean | null
  daily_compensation_stop_date?: string | null
  maturity_date?: string | null
  payout_status: PayoutStatus
}

export function computeInvestmentCompensation(
  input: CompensationCalculationInput,
  todayDateStr: string = getJakartaTodayDateString()
): ComputedCompensationMetrics {
  const investedAmount = Math.max(0, Number(input.invested_amount_idr || 0))
  const fixedComp = Math.max(0, Number(input.compensation_idr || 0))
  const dailyRate = Math.max(0, Number(input.daily_compensation_rate_percent || 0))
  const enabled = input.daily_compensation_enabled !== false
  const maturityDate = input.maturity_date || null
  const stopDate = input.daily_compensation_stop_date || null

  const dailyPerDay =
    dailyRate > 0 && investedAmount > 0
      ? Math.round((investedAmount * dailyRate) / 100)
      : 0

  const daysPastMaturity = maturityDate ? diffDaysUtc(maturityDate, todayDateStr) : 0
  const isOverdue = daysPastMaturity > 0 && input.payout_status !== 'settled'

  if (!enabled || dailyRate <= 0 || !maturityDate) {
    return {
      is_overdue: isOverdue,
      days_past_maturity: daysPastMaturity,
      overdue_days: 0,
      daily_compensation_per_day_idr: dailyPerDay,
      accrued_daily_compensation_idr: 0,
      total_compensation_idr: fixedComp,
      daily_compensation_status: 'inactive',
    }
  }

  let status: DailyCompensationStatus
  let countedDays = 0

  const todayMs = parseUtcDayMs(todayDateStr) ?? 0
  const stopMs = parseUtcDayMs(stopDate)
  const effectiveEndDate =
    stopDate && stopMs !== null && stopMs < todayMs ? stopDate : todayDateStr

  if (input.payout_status === 'paused') {
    status = 'paused'
    countedDays = stopDate ? diffDaysUtc(maturityDate, effectiveEndDate) : 0
  } else if (input.payout_status === 'settled') {
    status = 'stopped'
    countedDays = stopDate ? diffDaysUtc(maturityDate, effectiveEndDate) : 0
  } else if (daysPastMaturity <= 0) {
    status = 'not_due'
    countedDays = 0
  } else if (stopDate && stopMs !== null && stopMs <= todayMs) {
    status = 'stopped'
    countedDays = diffDaysUtc(maturityDate, stopDate)
  } else {
    status = 'running'
    countedDays = daysPastMaturity
  }

  const accruedDaily = countedDays * dailyPerDay

  return {
    is_overdue: isOverdue,
    days_past_maturity: daysPastMaturity,
    overdue_days: countedDays,
    daily_compensation_per_day_idr: dailyPerDay,
    accrued_daily_compensation_idr: accruedDaily,
    total_compensation_idr: fixedComp + accruedDaily,
    daily_compensation_status: status,
  }
}
