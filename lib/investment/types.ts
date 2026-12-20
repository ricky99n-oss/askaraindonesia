export type InvestorStatus = 'active' | 'suspended'

export type ProjectStatus = 'planning' | 'in_progress' | 'completed' | 'on_hold' | 'cancelled'

export type PayoutStatus = 'active' | 'partial_return' | 'settled' | 'compensated' | 'paused'

export type InvestmentTxType =
  | 'capital_in'
  | 'return_payout'
  | 'compensation'
  | 'principal_return'
  | 'adjustment'

export type InvestmentTxStatus = 'scheduled' | 'processing' | 'completed'

export type InvestorAccount = {
  id: string
  username: string
  full_name: string
  entity_name: string
  email: string
  phone: string
  bank_name: string
  bank_account: string
  bank_owner: string
  status: InvestorStatus
  notes: string
  last_login_at: string | null
  created_at: string
  updated_at: string
}

export type InvestmentProject = {
  id: string
  project_code: string
  name: string
  category: string
  client_or_location: string
  description: string
  status: ProjectStatus
  progress_percent: number
  current_milestone: string
  target_budget_idr: number
  start_date: string | null
  target_end_date: string | null
  actual_end_date: string | null
  show_in_portfolio_showcase: boolean
  created_at: string
  updated_at: string
}

export type ProjectUpdateItem = {
  id: string
  project_id: string
  title: string
  description: string
  progress_percent: number
  milestone_date: string
  created_at: string
}

export type DailyCompensationStatus =
  | 'inactive'
  | 'not_due'
  | 'running'
  | 'stopped'
  | 'paused'

export type ComputedCompensationMetrics = {
  is_overdue: boolean
  days_past_maturity: number
  overdue_days: number
  daily_compensation_per_day_idr: number
  accrued_daily_compensation_idr: number
  total_compensation_idr: number
  daily_compensation_status: DailyCompensationStatus
}

export type InvestorInvestment = {
  id: string
  investor_id: string
  project_id: string
  invested_amount_idr: number
  expected_return_idr: number
  realized_return_idr: number
  return_rate_percent: number
  compensation_idr: number
  daily_compensation_rate_percent: number
  daily_compensation_enabled: boolean
  daily_compensation_stop_date: string | null
  compensation_note: string
  investment_date: string
  maturity_date: string | null
  payout_status: PayoutStatus
  agreement_number: string
  notes: string
  created_at: string
  updated_at: string
}

export type EnrichedInvestorInvestment = InvestorInvestment & ComputedCompensationMetrics

export type InvestmentTransaction = {
  id: string
  investment_id: string
  investor_id: string
  project_id: string
  tx_type: InvestmentTxType
  amount_idr: number
  tx_date: string
  reference_code: string
  status: InvestmentTxStatus
  notes: string
  created_at: string
}

export type PortfolioHolding = EnrichedInvestorInvestment & {
  project: InvestmentProject
  updates: ProjectUpdateItem[]
}

export type ShowcaseProject = InvestmentProject & {
  updates: ProjectUpdateItem[]
  is_invested_by_me: boolean
}

export type InvestorPortfolioSummary = {
  total_invested_idr: number
  total_expected_return_idr: number
  total_realized_return_idr: number
  total_fixed_compensation_idr: number
  total_accrued_daily_compensation_idr: number
  total_compensation_idr: number
  total_paid_compensation_idr: number
  total_projected_value_idr: number
  weighted_roi_percent: number
  average_progress_percent: number
  invested_projects_count: number
  active_projects_count: number
  completed_projects_count: number
  overdue_investments_count: number
}

export type InvestorSessionPayload = {
  investor: InvestorAccount
  summary: InvestorPortfolioSummary
  holdings: PortfolioHolding[]
  showcaseProjects: ShowcaseProject[]
  transactions: Array<
    InvestmentTransaction & {
      project_name: string
      project_code: string
    }
  >
}

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  planning: {
    label: 'Perencanaan',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  in_progress: {
    label: 'Berjalan',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    dotClass: 'bg-purple-600',
  },
  completed: {
    label: 'Selesai',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  on_hold: {
    label: 'Ditunda',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  cancelled: {
    label: 'Dibatalkan',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
}

export const PAYOUT_STATUS_META: Record<
  PayoutStatus,
  { label: string; badgeClass: string }
> = {
  active: {
    label: 'Investasi Aktif',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  partial_return: {
    label: 'Return Bertahap',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  settled: {
    label: 'Lunas / Selesai',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  compensated: {
    label: 'Terkompensasi',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  paused: {
    label: 'Dijeda',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
}

export const TX_TYPE_META: Record<
  InvestmentTxType,
  { label: string; badgeClass: string; sign: '+' | '-' | '•' }
> = {
  capital_in: {
    label: 'Setoran Modal',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
    sign: '•',
  },
  return_payout: {
    label: 'Pencairan Return',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    sign: '+',
  },
  compensation: {
    label: 'Pembayaran Kompensasi',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    sign: '+',
  },
  principal_return: {
    label: 'Pengembalian Pokok',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    sign: '+',
  },
  adjustment: {
    label: 'Penyesuaian',
    badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    sign: '•',
  },
}

export const TX_STATUS_META: Record<
  InvestmentTxStatus,
  { label: string; badgeClass: string }
> = {
  scheduled: {
    label: 'Terjadwal',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  processing: {
    label: 'Diproses',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  completed: {
    label: 'Selesai',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
}

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0)
}

export function formatDateID(value: string | null | undefined): string {
  if (!value) return '—'
  const normalized = value.length === 10 ? `${value}T00:00:00+07:00` : value
  const parsed = new Date(normalized)
  if (Number.isNaN(parsed.getTime())) return '—'
  return parsed.toLocaleDateString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
