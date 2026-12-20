import { requireInternalMember } from '@/lib/internal/authorize'
import { createAdminClient } from '@/lib/internal/supabase/admin'
import { checkOrigin } from '@/lib/anm/commerce-security'
import {
  hashInvestorPassword,
  INVESTOR_SAFE_COLUMNS,
} from '@/lib/investment/auth'
import {
  handleInvestmentError,
  jsonReply,
  parseJsonObject,
} from '@/lib/investment/http'
import {
  computeInvestmentCompensation,
  getJakartaTodayDateString,
} from '@/lib/investment/compensation'
import type {
  InvestmentTxStatus,
  InvestmentTxType,
  InvestorStatus,
  PayoutStatus,
  ProjectStatus,
} from '@/lib/investment/types'
import {
  optionalText,
  parseDailyCompRatePercent,
  parseDateInput,
  parseEnum,
  parseNonNegativeInt,
  parseOptionalEmail,
  parsePassword,
  parseProgressPercent,
  parseRatePercent,
  parseUsername,
  requireText,
  requireUuid,
  ValidationError,
} from '@/lib/investment/validation'

export const runtime = 'edge'

function parseInvestmentMutationPayload(body: Record<string, unknown>) {
  const investorId = requireUuid(body.investor_id, 'Investor')
  const projectId = requireUuid(body.project_id, 'Proyek')
  const investedAmount = parseNonNegativeInt(
    body.invested_amount_idr,
    'Jumlah investasi'
  )
  const expectedReturn = parseNonNegativeInt(
    body.expected_return_idr,
    'Target return'
  )
  const realizedReturn = parseNonNegativeInt(
    body.realized_return_idr,
    'Return terealisasi'
  )
  const compensationIdr = parseNonNegativeInt(
    body.compensation_idr,
    'Kompensasi tetap'
  )
  const dailyCompRate = parseDailyCompRatePercent(
    body.daily_compensation_rate_percent
  )
  const dailyCompEnabled = body.daily_compensation_enabled !== false
  const dailyCompStopDate = parseDateInput(
    body.daily_compensation_stop_date,
    'Tanggal berhenti kompensasi harian'
  )
  const investmentDate =
    parseDateInput(body.investment_date, 'Tanggal investasi') ??
    getJakartaTodayDateString()
  const maturityDate = parseDateInput(body.maturity_date, 'Tanggal jatuh tempo')

  const computedRate =
    body.return_rate_percent !== undefined && body.return_rate_percent !== ''
      ? parseRatePercent(body.return_rate_percent)
      : investedAmount > 0
        ? Math.round((expectedReturn / investedAmount) * 10000) / 100
        : 0

  return {
    investor_id: investorId,
    project_id: projectId,
    invested_amount_idr: investedAmount,
    expected_return_idr: expectedReturn,
    realized_return_idr: realizedReturn,
    return_rate_percent: computedRate,
    compensation_idr: compensationIdr,
    daily_compensation_rate_percent: dailyCompRate,
    daily_compensation_enabled: dailyCompEnabled,
    daily_compensation_stop_date: dailyCompStopDate,
    compensation_note: optionalText(
      body.compensation_note,
      500,
      'Keterangan kompensasi'
    ),
    investment_date: investmentDate,
    maturity_date: maturityDate,
    payout_status: parseEnum(
      body.payout_status || 'active',
      PAYOUT_STATUSES,
      'Status pencairan'
    ),
    agreement_number: optionalText(body.agreement_number, 80, 'Nomor perjanjian'),
    notes: optionalText(body.notes, 1000, 'Catatan'),
  }
}

const INVESTOR_STATUSES: readonly InvestorStatus[] = ['active', 'suspended']
const PROJECT_STATUSES: readonly ProjectStatus[] = [
  'planning',
  'in_progress',
  'completed',
  'on_hold',
  'cancelled',
]
const PAYOUT_STATUSES: readonly PayoutStatus[] = [
  'active',
  'partial_return',
  'settled',
  'compensated',
  'paused',
]
const TX_TYPES: readonly InvestmentTxType[] = [
  'capital_in',
  'return_payout',
  'compensation',
  'principal_return',
  'adjustment',
]
const TX_STATUSES: readonly InvestmentTxStatus[] = [
  'scheduled',
  'processing',
  'completed',
]

export async function GET() {
  try {
    await requireInternalMember()
    const admin = createAdminClient()

    const [investorsRes, projectsRes, investmentsRes, txRes, updatesRes] =
      await Promise.all([
        admin
          .from('askara_investors')
          .select(INVESTOR_SAFE_COLUMNS)
          .order('created_at', { ascending: false }),
        admin
          .from('askara_investment_projects')
          .select('*')
          .order('created_at', { ascending: false }),
        admin
          .from('askara_investor_investments')
          .select('*')
          .order('investment_date', { ascending: false })
          .order('created_at', { ascending: false }),
        admin
          .from('askara_investment_transactions')
          .select('*')
          .order('tx_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(300),
        admin
          .from('askara_project_updates')
          .select('*')
          .order('milestone_date', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(200),
      ])

    for (const res of [investorsRes, projectsRes, investmentsRes, txRes, updatesRes]) {
      if (res.error) throw res.error
    }

    const investors = investorsRes.data ?? []
    const projects = (projectsRes.data ?? []).map((p) => ({
      ...p,
      progress_percent: Number(p.progress_percent ?? 0),
      target_budget_idr: Number(p.target_budget_idr ?? 0),
    }))
    const todayJakarta = getJakartaTodayDateString()
    const investments = (investmentsRes.data ?? []).map((inv) => {
      const investedAmount = Number(inv.invested_amount_idr ?? 0)
      const fixedComp = Number(inv.compensation_idr ?? 0)
      const dailyCompRate = Number(inv.daily_compensation_rate_percent ?? 0)
      const dailyCompEnabled = inv.daily_compensation_enabled !== false
      const dailyCompStopDate = inv.daily_compensation_stop_date ?? null
      const compMetrics = computeInvestmentCompensation(
        {
          invested_amount_idr: investedAmount,
          compensation_idr: fixedComp,
          daily_compensation_rate_percent: dailyCompRate,
          daily_compensation_enabled: dailyCompEnabled,
          daily_compensation_stop_date: dailyCompStopDate,
          maturity_date: inv.maturity_date,
          payout_status: inv.payout_status,
        },
        todayJakarta
      )
      return {
        ...inv,
        invested_amount_idr: investedAmount,
        expected_return_idr: Number(inv.expected_return_idr ?? 0),
        realized_return_idr: Number(inv.realized_return_idr ?? 0),
        return_rate_percent: Number(inv.return_rate_percent ?? 0),
        compensation_idr: fixedComp,
        daily_compensation_rate_percent: dailyCompRate,
        daily_compensation_enabled: dailyCompEnabled,
        daily_compensation_stop_date: dailyCompStopDate,
        ...compMetrics,
      }
    })
    const transactions = (txRes.data ?? []).map((tx) => ({
      ...tx,
      amount_idr: Number(tx.amount_idr ?? 0),
    }))
    const projectUpdates = (updatesRes.data ?? []).map((upd) => ({
      ...upd,
      progress_percent: Number(upd.progress_percent ?? 0),
    }))

    const totalFixedComp = investments.reduce(
      (sum, inv) => sum + inv.compensation_idr,
      0
    )
    const totalAccruedDailyComp = investments.reduce(
      (sum, inv) => sum + inv.accrued_daily_compensation_idr,
      0
    )

    const summary = {
      total_investors: investors.length,
      active_investors: investors.filter((i) => i.status === 'active').length,
      total_projects: projects.length,
      active_projects: projects.filter(
        (p) => p.status === 'in_progress' || p.status === 'planning'
      ).length,
      completed_projects: projects.filter((p) => p.status === 'completed').length,
      total_invested_idr: investments.reduce(
        (sum, inv) => sum + inv.invested_amount_idr,
        0
      ),
      total_expected_return_idr: investments.reduce(
        (sum, inv) => sum + inv.expected_return_idr,
        0
      ),
      total_realized_return_idr: investments.reduce(
        (sum, inv) => sum + inv.realized_return_idr,
        0
      ),
      total_fixed_compensation_idr: totalFixedComp,
      total_accrued_daily_compensation_idr: totalAccruedDailyComp,
      total_compensation_idr: totalFixedComp + totalAccruedDailyComp,
      overdue_investments_count: investments.filter(
        (inv) => inv.is_overdue && inv.overdue_days > 0
      ).length,
    }

    return jsonReply({
      investors,
      projects,
      investments,
      transactions,
      projectUpdates,
      summary,
    })
  } catch (error) {
    return handleInvestmentError(error)
  }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireInternalMember()
    checkOrigin(request)
    const body = await parseJsonObject(request)
    const admin = createAdminClient()
    const action = String(body.action ?? '')

    if (action === 'create_investor') {
      const username = parseUsername(body.username)
      const password = parsePassword(body.password, true)!
      const passwordHash = await hashInvestorPassword(password)
      const payload = {
        username,
        password_hash: passwordHash,
        full_name: requireText(body.full_name, 'Nama lengkap investor', 120),
        entity_name: optionalText(body.entity_name, 120, 'Nama perusahaan/entitas'),
        email: parseOptionalEmail(body.email),
        phone: optionalText(body.phone, 30, 'No. telepon'),
        bank_name: optionalText(body.bank_name, 60, 'Nama bank'),
        bank_account: optionalText(body.bank_account, 60, 'Nomor rekening'),
        bank_owner: optionalText(body.bank_owner, 120, 'Nama pemilik rekening'),
        status: parseEnum(body.status || 'active', INVESTOR_STATUSES, 'Status investor'),
        notes: optionalText(body.notes, 1000, 'Catatan'),
        created_by: user.id,
      }
      const { data, error } = await admin
        .from('askara_investors')
        .insert(payload)
        .select(INVESTOR_SAFE_COLUMNS)
        .single()
      if (error) throw error
      return jsonReply({ ok: true, investor: data }, 201)
    }

    if (action === 'create_project') {
      const payload = {
        project_code: requireText(body.project_code, 'Kode proyek', 40).toUpperCase(),
        name: requireText(body.name, 'Nama proyek', 160),
        category: optionalText(body.category, 80, 'Kategori') || 'IT & Infrastruktur',
        client_or_location: optionalText(body.client_or_location, 140, 'Klien / lokasi'),
        description: optionalText(body.description, 2000, 'Deskripsi proyek'),
        status: parseEnum(body.status || 'in_progress', PROJECT_STATUSES, 'Status proyek'),
        progress_percent: parseProgressPercent(body.progress_percent ?? 0),
        current_milestone: optionalText(body.current_milestone, 200, 'Tahap saat ini'),
        target_budget_idr: parseNonNegativeInt(body.target_budget_idr, 'Target nilai proyek'),
        start_date: parseDateInput(body.start_date, 'Tanggal mulai'),
        target_end_date: parseDateInput(body.target_end_date, 'Target selesai'),
        actual_end_date: parseDateInput(body.actual_end_date, 'Tanggal selesai aktual'),
        show_in_portfolio_showcase: body.show_in_portfolio_showcase !== false,
        created_by: user.id,
      }
      const { data, error } = await admin
        .from('askara_investment_projects')
        .insert(payload)
        .select('*')
        .single()
      if (error) throw error
      return jsonReply({ ok: true, project: data }, 201)
    }

    if (action === 'create_project_update') {
      const projectId = requireUuid(body.project_id, 'ID proyek')
      const progressPercent = parseProgressPercent(body.progress_percent)
      const title = requireText(body.title, 'Judul update progress', 160)
      const description = optionalText(body.description, 1500, 'Deskripsi milestone')
      const milestoneDate =
        parseDateInput(body.milestone_date, 'Tanggal milestone') ??
        new Date().toISOString().slice(0, 10)

      const { data: updateRow, error: insertError } = await admin
        .from('askara_project_updates')
        .insert({
          project_id: projectId,
          title,
          description,
          progress_percent: progressPercent,
          milestone_date: milestoneDate,
          created_by: user.id,
        })
        .select('*')
        .single()
      if (insertError) throw insertError

      if (body.syncProjectProgress !== false) {
        const projectPatch: Record<string, unknown> = {
          progress_percent: progressPercent,
          current_milestone: title,
          updated_at: new Date().toISOString(),
        }
        if (progressPercent === 100) {
          projectPatch.status = 'completed'
          projectPatch.actual_end_date = milestoneDate
        }
        const { error: syncError } = await admin
          .from('askara_investment_projects')
          .update(projectPatch)
          .eq('id', projectId)
        if (syncError) throw syncError
      }

      return jsonReply({ ok: true, update: updateRow }, 201)
    }

    if (action === 'create_investment') {
      const parsed = parseInvestmentMutationPayload(body)
      const payload = {
        ...parsed,
        created_by: user.id,
      }

      const { data: investment, error } = await admin
        .from('askara_investor_investments')
        .insert(payload)
        .select('*')
        .single()
      if (error) throw error

      if (body.autoRecordCapitalIn === true && parsed.invested_amount_idr > 0) {
        const { error: txError } = await admin
          .from('askara_investment_transactions')
          .insert({
            investment_id: investment.id,
            investor_id: parsed.investor_id,
            project_id: parsed.project_id,
            tx_type: 'capital_in',
            amount_idr: parsed.invested_amount_idr,
            tx_date: parsed.investment_date,
            reference_code: parsed.agreement_number || 'INITIAL-CAP',
            status: 'completed',
            notes: 'Setoran modal awal tercatat otomatis saat pembuatan alokasi.',
            created_by: user.id,
          })
        if (txError) throw txError
      }

      return jsonReply({ ok: true, investment }, 201)
    }

    if (action === 'create_transaction') {
      const investmentId = requireUuid(body.investment_id, 'Alokasi investasi')
      const { data: inv, error: invError } = await admin
        .from('askara_investor_investments')
        .select('id, investor_id, project_id, realized_return_idr, compensation_idr')
        .eq('id', investmentId)
        .maybeSingle()
      if (invError) throw invError
      if (!inv) {
        throw new ValidationError('Alokasi investasi tidak ditemukan.', 404)
      }

      const txType = parseEnum(body.tx_type, TX_TYPES, 'Jenis transaksi')
      const amountIdr = parseNonNegativeInt(body.amount_idr, 'Nominal transaksi')
      const txStatus = parseEnum(
        body.status || 'completed',
        TX_STATUSES,
        'Status transaksi'
      )
      const txDate =
        parseDateInput(body.tx_date, 'Tanggal transaksi') ??
        new Date().toISOString().slice(0, 10)

      const { data: txRow, error: insertError } = await admin
        .from('askara_investment_transactions')
        .insert({
          investment_id: inv.id,
          investor_id: inv.investor_id,
          project_id: inv.project_id,
          tx_type: txType,
          amount_idr: amountIdr,
          tx_date: txDate,
          reference_code: optionalText(body.reference_code, 80, 'Kode referensi'),
          status: txStatus,
          notes: optionalText(body.notes, 500, 'Catatan transaksi'),
          created_by: user.id,
        })
        .select('*')
        .single()
      if (insertError) throw insertError

      if (body.syncToInvestment === true && txStatus === 'completed' && amountIdr > 0) {
        const patch: Record<string, unknown> = {
          updated_at: new Date().toISOString(),
        }
        if (txType === 'return_payout') {
          patch.realized_return_idr = Number(inv.realized_return_idr ?? 0) + amountIdr
        } else if (txType === 'compensation') {
          patch.compensation_idr = Number(inv.compensation_idr ?? 0) + amountIdr
        }
        if (Object.keys(patch).length > 1) {
          const { error: updateErr } = await admin
            .from('askara_investor_investments')
            .update(patch)
            .eq('id', inv.id)
          if (updateErr) throw updateErr
        }
      }

      return jsonReply({ ok: true, transaction: txRow }, 201)
    }

    throw new ValidationError('Aksi POST tidak dikenali.')
  } catch (error) {
    return handleInvestmentError(error)
  }
}

export async function PATCH(request: Request) {
  try {
    await requireInternalMember()
    checkOrigin(request)
    const body = await parseJsonObject(request)
    const admin = createAdminClient()
    const action = String(body.action ?? '')
    const nowIso = new Date().toISOString()

    if (action === 'update_investor') {
      const id = requireUuid(body.id, 'ID investor')
      const password = parsePassword(body.password, false)
      const update: Record<string, unknown> = {
        username: parseUsername(body.username),
        full_name: requireText(body.full_name, 'Nama lengkap investor', 120),
        entity_name: optionalText(body.entity_name, 120, 'Nama perusahaan/entitas'),
        email: parseOptionalEmail(body.email),
        phone: optionalText(body.phone, 30, 'No. telepon'),
        bank_name: optionalText(body.bank_name, 60, 'Nama bank'),
        bank_account: optionalText(body.bank_account, 60, 'Nomor rekening'),
        bank_owner: optionalText(body.bank_owner, 120, 'Nama pemilik rekening'),
        status: parseEnum(body.status || 'active', INVESTOR_STATUSES, 'Status investor'),
        notes: optionalText(body.notes, 1000, 'Catatan'),
        updated_at: nowIso,
      }
      if (password) {
        update.password_hash = await hashInvestorPassword(password)
      }
      const { data, error } = await admin
        .from('askara_investors')
        .update(update)
        .eq('id', id)
        .select(INVESTOR_SAFE_COLUMNS)
        .maybeSingle()
      if (error) throw error
      if (!data) throw new ValidationError('Investor tidak ditemukan.', 404)
      return jsonReply({ ok: true, investor: data })
    }

    if (action === 'update_project') {
      const id = requireUuid(body.id, 'ID proyek')
      const update = {
        project_code: requireText(body.project_code, 'Kode proyek', 40).toUpperCase(),
        name: requireText(body.name, 'Nama proyek', 160),
        category: optionalText(body.category, 80, 'Kategori') || 'IT & Infrastruktur',
        client_or_location: optionalText(body.client_or_location, 140, 'Klien / lokasi'),
        description: optionalText(body.description, 2000, 'Deskripsi proyek'),
        status: parseEnum(body.status || 'in_progress', PROJECT_STATUSES, 'Status proyek'),
        progress_percent: parseProgressPercent(body.progress_percent ?? 0),
        current_milestone: optionalText(body.current_milestone, 200, 'Tahap saat ini'),
        target_budget_idr: parseNonNegativeInt(body.target_budget_idr, 'Target nilai proyek'),
        start_date: parseDateInput(body.start_date, 'Tanggal mulai'),
        target_end_date: parseDateInput(body.target_end_date, 'Target selesai'),
        actual_end_date: parseDateInput(body.actual_end_date, 'Tanggal selesai aktual'),
        show_in_portfolio_showcase: body.show_in_portfolio_showcase !== false,
        updated_at: nowIso,
      }
      const { data, error } = await admin
        .from('askara_investment_projects')
        .update(update)
        .eq('id', id)
        .select('*')
        .maybeSingle()
      if (error) throw error
      if (!data) throw new ValidationError('Proyek tidak ditemukan.', 404)
      return jsonReply({ ok: true, project: data })
    }

    if (action === 'update_investment') {
      const id = requireUuid(body.id, 'ID alokasi investasi')
      const update = {
        ...parseInvestmentMutationPayload(body),
        updated_at: nowIso,
      }
      const { data, error } = await admin
        .from('askara_investor_investments')
        .update(update)
        .eq('id', id)
        .select('*')
        .maybeSingle()
      if (error) throw error
      if (!data) throw new ValidationError('Alokasi investasi tidak ditemukan.', 404)
      return jsonReply({ ok: true, investment: data })
    }

    if (action === 'update_transaction') {
      const id = requireUuid(body.id, 'ID transaksi')
      const update = {
        tx_type: parseEnum(body.tx_type, TX_TYPES, 'Jenis transaksi'),
        amount_idr: parseNonNegativeInt(body.amount_idr, 'Nominal transaksi'),
        tx_date:
          parseDateInput(body.tx_date, 'Tanggal transaksi') ??
          new Date().toISOString().slice(0, 10),
        reference_code: optionalText(body.reference_code, 80, 'Kode referensi'),
        status: parseEnum(
          body.status || 'completed',
          TX_STATUSES,
          'Status transaksi'
        ),
        notes: optionalText(body.notes, 500, 'Catatan transaksi'),
      }
      const { data, error } = await admin
        .from('askara_investment_transactions')
        .update(update)
        .eq('id', id)
        .select('*')
        .maybeSingle()
      if (error) throw error
      if (!data) throw new ValidationError('Transaksi tidak ditemukan.', 404)
      return jsonReply({ ok: true, transaction: data })
    }

    throw new ValidationError('Aksi PATCH tidak dikenali.')
  } catch (error) {
    return handleInvestmentError(error)
  }
}

export async function DELETE(request: Request) {
  try {
    await requireInternalMember()
    checkOrigin(request)
    const body = await parseJsonObject(request, 4_000)
    const admin = createAdminClient()
    const action = String(body.action ?? '')
    const id = requireUuid(body.id, 'ID data')

    const tableByAction: Record<string, string> = {
      delete_investor: 'askara_investors',
      delete_project: 'askara_investment_projects',
      delete_investment: 'askara_investor_investments',
      delete_transaction: 'askara_investment_transactions',
      delete_project_update: 'askara_project_updates',
    }

    const table = tableByAction[action]
    if (!table) {
      throw new ValidationError('Aksi DELETE tidak dikenali.')
    }

    const { error } = await admin.from(table).delete().eq('id', id)
    if (error) throw error

    return jsonReply({ ok: true })
  } catch (error) {
    return handleInvestmentError(error)
  }
}
