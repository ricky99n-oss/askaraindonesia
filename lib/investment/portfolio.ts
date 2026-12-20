import type { SupabaseClient } from '@supabase/supabase-js'
import {
  computeInvestmentCompensation,
  getJakartaTodayDateString,
} from './compensation'
import type {
  InvestmentProject,
  InvestmentTransaction,
  InvestorAccount,
  InvestorInvestment,
  InvestorPortfolioSummary,
  InvestorSessionPayload,
  PortfolioHolding,
  ProjectUpdateItem,
  ShowcaseProject,
} from './types'

export async function buildInvestorPortfolio(
  admin: SupabaseClient,
  investor: InvestorAccount
): Promise<InvestorSessionPayload> {
  const [investmentsRes, transactionsRes, showcaseRes] = await Promise.all([
    admin
      .from('askara_investor_investments')
      .select('*')
      .eq('investor_id', investor.id)
      .order('investment_date', { ascending: false }),
    admin
      .from('askara_investment_transactions')
      .select('*')
      .eq('investor_id', investor.id)
      .order('tx_date', { ascending: false })
      .order('created_at', { ascending: false }),
    admin
      .from('askara_investment_projects')
      .select('*')
      .eq('show_in_portfolio_showcase', true)
      .order('created_at', { ascending: false }),
  ])

  if (investmentsRes.error) throw investmentsRes.error
  if (transactionsRes.error) throw transactionsRes.error
  if (showcaseRes.error) throw showcaseRes.error

  const investments = (investmentsRes.data ?? []) as InvestorInvestment[]
  const showcaseRows = (showcaseRes.data ?? []) as InvestmentProject[]
  const transactions = (transactionsRes.data ?? []) as InvestmentTransaction[]

  const investedProjectIds = Array.from(
    new Set([
      ...investments.map((item) => item.project_id),
      ...transactions.map((item) => item.project_id),
    ])
  )

  const missingProjectIds = investedProjectIds.filter(
    (id) => !showcaseRows.some((proj) => proj.id === id)
  )

  let extraProjects: InvestmentProject[] = []
  if (missingProjectIds.length > 0) {
    const { data, error } = await admin
      .from('askara_investment_projects')
      .select('*')
      .in('id', missingProjectIds)
    if (error) throw error
    extraProjects = (data ?? []) as InvestmentProject[]
  }

  const allProjectsById = new Map<string, InvestmentProject>()
  for (const proj of [...showcaseRows, ...extraProjects]) {
    allProjectsById.set(proj.id, proj)
  }

  const relevantProjectIds = Array.from(allProjectsById.keys())
  let updates: ProjectUpdateItem[] = []
  if (relevantProjectIds.length > 0) {
    const { data, error } = await admin
      .from('askara_project_updates')
      .select('*')
      .in('project_id', relevantProjectIds)
      .order('milestone_date', { ascending: false })
      .order('created_at', { ascending: false })
    if (error) throw error
    updates = (data ?? []) as ProjectUpdateItem[]
  }

  const updatesByProject = new Map<string, ProjectUpdateItem[]>()
  for (const item of updates) {
    const list = updatesByProject.get(item.project_id) ?? []
    list.push(item)
    updatesByProject.set(item.project_id, list)
  }

  const todayJakarta = getJakartaTodayDateString()
  const holdings: PortfolioHolding[] = []
  for (const inv of investments) {
    const project = allProjectsById.get(inv.project_id)
    if (!project) continue
    const investedAmount = Number(inv.invested_amount_idr ?? 0)
    const expectedReturn = Number(inv.expected_return_idr ?? 0)
    const realizedReturn = Number(inv.realized_return_idr ?? 0)
    const returnRate = Number(inv.return_rate_percent ?? 0)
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

    holdings.push({
      ...inv,
      invested_amount_idr: investedAmount,
      expected_return_idr: expectedReturn,
      realized_return_idr: realizedReturn,
      return_rate_percent: returnRate,
      compensation_idr: fixedComp,
      daily_compensation_rate_percent: dailyCompRate,
      daily_compensation_enabled: dailyCompEnabled,
      daily_compensation_stop_date: dailyCompStopDate,
      ...compMetrics,
      project: {
        ...project,
        progress_percent: Number(project.progress_percent ?? 0),
        target_budget_idr: Number(project.target_budget_idr ?? 0),
      },
      updates: updatesByProject.get(inv.project_id) ?? [],
    })
  }

  const investedSet = new Set(investments.map((inv) => inv.project_id))
  const showcaseProjects: ShowcaseProject[] = showcaseRows.map((proj) => ({
    ...proj,
    progress_percent: Number(proj.progress_percent ?? 0),
    target_budget_idr: Number(proj.target_budget_idr ?? 0),
    updates: updatesByProject.get(proj.id) ?? [],
    is_invested_by_me: investedSet.has(proj.id),
  }))

  const uniqueProjects = Array.from(
    new Map(holdings.map((h) => [h.project_id, h.project])).values()
  )

  const totalInvested = holdings.reduce((sum, h) => sum + h.invested_amount_idr, 0)
  const totalExpectedReturn = holdings.reduce(
    (sum, h) => sum + h.expected_return_idr,
    0
  )
  const totalRealizedReturn = holdings.reduce(
    (sum, h) => sum + h.realized_return_idr,
    0
  )
  const totalFixedComp = holdings.reduce((sum, h) => sum + h.compensation_idr, 0)
  const totalAccruedDailyComp = holdings.reduce(
    (sum, h) => sum + h.accrued_daily_compensation_idr,
    0
  )
  const totalCompensation = totalFixedComp + totalAccruedDailyComp
  const totalPaidComp = transactions
    .filter((tx) => tx.tx_type === 'compensation' && tx.status === 'completed')
    .reduce((sum, tx) => sum + Number(tx.amount_idr ?? 0), 0)

  const averageProgress =
    uniqueProjects.length > 0
      ? Math.round(
          uniqueProjects.reduce((sum, p) => sum + p.progress_percent, 0) /
            uniqueProjects.length
        )
      : 0

  const weightedRoi =
    totalInvested > 0
      ? Math.round(
          ((totalExpectedReturn + totalCompensation) / totalInvested) * 10000
        ) / 100
      : 0

  const summary: InvestorPortfolioSummary = {
    total_invested_idr: totalInvested,
    total_expected_return_idr: totalExpectedReturn,
    total_realized_return_idr: totalRealizedReturn,
    total_fixed_compensation_idr: totalFixedComp,
    total_accrued_daily_compensation_idr: totalAccruedDailyComp,
    total_compensation_idr: totalCompensation,
    total_paid_compensation_idr: totalPaidComp,
    total_projected_value_idr: totalInvested + totalExpectedReturn + totalCompensation,
    weighted_roi_percent: weightedRoi,
    average_progress_percent: averageProgress,
    invested_projects_count: uniqueProjects.length,
    active_projects_count: uniqueProjects.filter(
      (p) => p.status === 'in_progress' || p.status === 'planning'
    ).length,
    completed_projects_count: uniqueProjects.filter((p) => p.status === 'completed')
      .length,
    overdue_investments_count: holdings.filter(
      (h) => h.is_overdue && h.overdue_days > 0
    ).length,
  }

  const enrichedTransactions = transactions.map((tx) => {
    const project = allProjectsById.get(tx.project_id)
    return {
      ...tx,
      amount_idr: Number(tx.amount_idr ?? 0),
      project_name: project?.name ?? 'Proyek Askara',
      project_code: project?.project_code ?? '—',
    }
  })

  return {
    investor,
    summary,
    holdings,
    showcaseProjects,
    transactions: enrichedTransactions,
  }
}
