import type { InvestmentTransaction, InvestorInvestment } from './types'

export type ReportPeriod = '6' | '12' | 'all'
export type ReportInvestment = Pick<
  InvestorInvestment,
  'investment_date' | 'invested_amount_idr'
>
export type ReportMonth = {
  key: string
  label: string
  invested: number
  investments: number
  cumulativeInvested: number
  transactions: number
  capitalIn: number
  returns: number
  compensation: number
  principal: number
  adjustments: number
  received: number
}

const amount = (value: number) =>
  Number.isFinite(Number(value)) ? Number(value) : 0
const validDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) &&
  new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value

export function buildInvestmentReport(
  investments: ReportInvestment[],
  transactions: InvestmentTransaction[],
  period: ReportPeriod,
  asOf = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(
    new Date()
  )
) {
  const eligibleInvestments = investments.filter(
    (item) => validDate(item.investment_date) && item.investment_date <= asOf
  )
  const eligibleTransactions = transactions.filter(
    (item) => validDate(item.tx_date) && item.tx_date <= asOf
  )
  const endMonth = asOf.slice(0, 7)
  const [year, month] = endMonth.split('-').map(Number)
  const earliest = [
    ...eligibleInvestments.map((item) => item.investment_date.slice(0, 7)),
    ...eligibleTransactions.map((item) => item.tx_date.slice(0, 7)),
    endMonth,
  ].sort()[0]
  const startMonth =
    period === 'all'
      ? earliest
      : new Date(Date.UTC(year, month - Number(period), 1))
          .toISOString()
          .slice(0, 7)
  const months: ReportMonth[] = []
  const cursor = new Date(`${startMonth}-01T00:00:00Z`)
  while (cursor.toISOString().slice(0, 7) <= endMonth) {
    const key = cursor.toISOString().slice(0, 7)
    months.push({
      key,
      label: cursor.toLocaleDateString('id-ID', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }),
      invested: 0,
      investments: 0,
      cumulativeInvested: 0,
      transactions: 0,
      capitalIn: 0,
      returns: 0,
      compensation: 0,
      principal: 0,
      adjustments: 0,
      received: 0,
    })
    cursor.setUTCMonth(cursor.getUTCMonth() + 1)
  }
  const byMonth = new Map(months.map((item) => [item.key, item]))
  let openingCapital = 0
  for (const investment of eligibleInvestments) {
    const bucket = byMonth.get(investment.investment_date.slice(0, 7))
    if (bucket) {
      bucket.invested += amount(investment.invested_amount_idr)
      bucket.investments += 1
    } else if (investment.investment_date.slice(0, 7) < startMonth)
      openingCapital += amount(investment.invested_amount_idr)
  }
  let pendingCount = 0
  let pendingAmount = 0
  for (const transaction of eligibleTransactions) {
    const bucket = byMonth.get(transaction.tx_date.slice(0, 7))
    if (!bucket) continue
    if (transaction.status !== 'completed') {
      pendingCount += 1
      pendingAmount += amount(transaction.amount_idr)
      continue
    }
    bucket.transactions += 1
    const value = amount(transaction.amount_idr)
    if (transaction.tx_type === 'capital_in') bucket.capitalIn += value
    if (transaction.tx_type === 'return_payout') bucket.returns += value
    if (transaction.tx_type === 'compensation') bucket.compensation += value
    if (transaction.tx_type === 'principal_return') bucket.principal += value
    if (transaction.tx_type === 'adjustment') bucket.adjustments += value
    bucket.received = bucket.returns + bucket.compensation + bucket.principal
  }
  let cumulative = openingCapital
  for (const bucket of months) {
    cumulative += bucket.invested
    bucket.cumulativeInvested = cumulative
  }
  const totals = months.reduce(
    (sum, item) => ({
      invested: sum.invested + item.invested,
      investments: sum.investments + item.investments,
      transactions: sum.transactions + item.transactions,
      capitalIn: sum.capitalIn + item.capitalIn,
      returns: sum.returns + item.returns,
      compensation: sum.compensation + item.compensation,
      principal: sum.principal + item.principal,
      adjustments: sum.adjustments + item.adjustments,
      received: sum.received + item.received,
    }),
    {
      invested: 0,
      investments: 0,
      transactions: 0,
      capitalIn: 0,
      returns: 0,
      compensation: 0,
      principal: 0,
      adjustments: 0,
      received: 0,
    }
  )
  return {
    months,
    totals,
    startDate: `${startMonth}-01`,
    endDate: asOf,
    openingCapital,
    cumulativeInvested: cumulative,
    pendingCount,
    pendingAmount,
  }
}

export function downloadInvestmentCsv(filename: string, rows: unknown[][]) {
  const csv =
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map((value) => {
            const text = String(value ?? '')
            return `"${(/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`
          })
          .join(',')
      )
      .join('\r\n')
  const url = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  )
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
