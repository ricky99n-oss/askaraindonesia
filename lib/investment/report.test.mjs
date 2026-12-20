import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

// Run the actual TypeScript calculation without adding a test runtime dependency.
const source = await readFile(new URL('./report.ts', import.meta.url), 'utf8')
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext },
})
const { buildInvestmentReport } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`
)
const tx = (
  tx_type,
  amount_idr,
  tx_date = '2026-12-10',
  status = 'completed'
) => ({ tx_type, amount_idr, tx_date, status })

test('separates paid income, returned principal, deposits, and adjustments', () => {
  const report = buildInvestmentReport(
    [{ investment_date: '2026-12-01', invested_amount_idr: 1000000 }],
    [
      tx('capital_in', 1000000),
      tx('return_payout', 100000),
      tx('compensation', 25000),
      tx('principal_return', 500000),
      tx('adjustment', 7000),
    ],
    '12',
    '2026-12-20'
  )
  assert.equal(report.totals.invested, 1000000)
  assert.equal(report.totals.investments, 1)
  assert.equal(report.totals.transactions, 5)
  assert.equal(report.totals.returns + report.totals.compensation, 125000)
  assert.equal(report.totals.received, 625000)
  assert.equal(report.totals.capitalIn, 1000000)
  assert.equal(report.totals.adjustments, 7000)
})

test('excludes pending and future transactions from realized totals', () => {
  const report = buildInvestmentReport(
    [],
    [
      tx('return_payout', 100),
      tx('return_payout', 200, '2026-12-12', 'processing'),
      tx('return_payout', 300, '2026-12-15', 'scheduled'),
      tx('return_payout', 400, '2026-12-21'),
      tx('return_payout', 500, 'invalid'),
    ],
    '6',
    '2026-12-20'
  )
  assert.equal(report.totals.received, 100)
  assert.equal(report.totals.transactions, 1)
  assert.equal(report.pendingCount, 2)
  assert.equal(report.pendingAmount, 500)
})

test('keeps opening capital while filtering a period across year boundaries', () => {
  const report = buildInvestmentReport(
    [
      { investment_date: '2025-01-01', invested_amount_idr: 1000 },
      { investment_date: '2025-12-15', invested_amount_idr: 2000 },
      { investment_date: '2026-02-01', invested_amount_idr: 3000 },
    ],
    [tx('return_payout', 100, '2025-07-01')],
    '6',
    '2026-01-20'
  )
  assert.equal(report.startDate, '2025-08-01')
  assert.equal(report.months.length, 6)
  assert.equal(report.openingCapital, 1000)
  assert.equal(report.totals.invested, 2000)
  assert.equal(report.cumulativeInvested, 3000)
  assert.equal(report.months.at(-1).cumulativeInvested, 3000)
  assert.equal(report.totals.received, 0)
})

test('all-time includes older records and fills inactive months', () => {
  const report = buildInvestmentReport(
    [{ investment_date: '2024-11-01', invested_amount_idr: 100 }],
    [],
    'all',
    '2026-01-20'
  )
  assert.equal(report.months.length, 15)
  assert.equal(report.months[1].invested, 0)
  assert.equal(report.totals.invested, 100)
})

test('empty and invalid records produce finite zero totals', () => {
  const empty = buildInvestmentReport([], [], '12', '2026-12-20')
  assert.equal(empty.months.length, 12)
  assert.equal(empty.totals.received, 0)
  const invalid = buildInvestmentReport(
    [
      { investment_date: '2026-02-30', invested_amount_idr: 200 },
      { investment_date: '2026-12-01', invested_amount_idr: Number.NaN },
    ],
    [tx('compensation', Number.NaN)],
    'all',
    '2026-12-20'
  )
  assert.equal(invalid.totals.invested, 0)
  assert.equal(invalid.totals.received, 0)
})
