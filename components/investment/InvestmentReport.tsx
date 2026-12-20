'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  buildInvestmentReport,
  downloadInvestmentCsv,
  type ReportInvestment,
  type ReportMonth,
  type ReportPeriod,
} from '@/lib/investment/report'
import {
  formatDateID,
  formatIDR,
  type InvestmentTransaction,
} from '@/lib/investment/types'

const compact = (value: number) =>
  new Intl.NumberFormat('id-ID', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
const colors = {
  purple: '#7c3aed',
  emerald: '#059669',
  amber: '#f59e0b',
  blue: '#3b82f6',
}
const card =
  'min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 print:break-inside-avoid print:shadow-none'

export default function InvestmentReport({
  investments,
  transactions,
  name = 'Investor',
}: {
  investments: ReportInvestment[]
  transactions: InvestmentTransaction[]
  name?: string
}) {
  const [period, setPeriod] = useState<ReportPeriod>('12')
  const report = useMemo(
    () => buildInvestmentReport(investments, transactions, period),
    [investments, transactions, period]
  )
  const { months, totals } = report
  const [showTable, setShowTable] = useState(false)

  function exportReport() {
    downloadInvestmentCsv(
      `laporan-investasi-${report.startDate}-${report.endDate}.csv`,
      [
        ['Laporan investasi', name],
        ['Periode', report.startDate, report.endDate],
        ['Modal sebelum periode (IDR)', report.openingCapital],
        [
          'Bulan',
          'Alokasi baru',
          'Modal dialokasikan (IDR)',
          'Akumulasi modal (IDR)',
          'Transaksi selesai',
          'Setoran modal (IDR)',
          'Return diterima (IDR)',
          'Kompensasi diterima (IDR)',
          'Pokok kembali (IDR)',
          'Total diterima (IDR)',
          'Penyesuaian (IDR)',
        ],
        ...months.map((m) => [
          m.key,
          m.investments,
          m.invested,
          m.cumulativeInvested,
          m.transactions,
          m.capitalIn,
          m.returns,
          m.compensation,
          m.principal,
          m.received,
          m.adjustments,
        ]),
        [
          'Total periode',
          totals.investments,
          totals.invested,
          report.cumulativeInvested,
          totals.transactions,
          totals.capitalIn,
          totals.returns,
          totals.compensation,
          totals.principal,
          totals.received,
          totals.adjustments,
        ],
      ]
    )
  }

  return (
    <section className="min-w-0 space-y-5" aria-label="Laporan investasi">
      <div className="flex flex-col justify-between gap-4 xl:flex-row xl:items-center">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-purple-700">
            Dashboard report
          </p>
          <h2 className="mt-1 text-xl font-extrabold text-slate-900">
            Kinerja & arus dana investasi
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {name} · {formatDateID(report.startDate)} –{' '}
            {formatDateID(report.endDate)} · WIB
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <div
            className="inline-flex rounded-xl bg-slate-100 p-1"
            aria-label="Periode laporan"
          >
            {(
              [
                ['6', '6 bulan'],
                ['12', '12 bulan'],
                ['all', 'Semua'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => setPeriod(value)}
                className={`min-h-10 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition ${period === value ? 'bg-white text-purple-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportReport}
            className="investment-button border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            Unduh laporan CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="investment-button bg-slate-900 text-white hover:bg-slate-800"
          >
            Cetak / PDF
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Modal dialokasikan"
          value={formatIDR(totals.invested)}
          detail={`${totals.investments} alokasi baru dalam periode`}
          color="text-purple-700"
        />
        <Metric
          label="Transaksi selesai"
          value={String(totals.transactions)}
          detail={`Setoran tercatat ${formatIDR(totals.capitalIn)}`}
          color="text-slate-900"
        />
        <Metric
          label="Penghasilan diterima"
          value={formatIDR(totals.returns + totals.compensation)}
          detail="Pencairan return + kompensasi selesai"
          color="text-emerald-700"
        />
        <Metric
          label="Total dana diterima"
          value={formatIDR(totals.received)}
          detail={`Termasuk pokok kembali ${formatIDR(totals.principal)}`}
          color="text-blue-700"
        />
      </div>

      <div className="rounded-xl border border-purple-100 bg-purple-50/60 px-4 py-3 text-xs leading-relaxed text-slate-600">
        Modal dihitung dari alokasi investasi; dana diterima dihitung dari
        transaksi berstatus <strong>Selesai</strong> sampai hari ini.{' '}
        Pengembalian pokok dipisahkan dari penghasilan. Proyeksi dan kompensasi
        yang belum dibayar tidak masuk dana diterima.
        {report.pendingCount > 0 && (
          <span className="mt-1 block font-medium text-amber-800">
            {report.pendingCount} transaksi belum selesai (
            {formatIDR(report.pendingAmount)}) dalam periode ini.
          </span>
        )}
      </div>

      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <div className={card}>
          <ChartHeading
            title="Jumlah investasi per bulan"
            detail="Modal alokasi baru dan jumlah alokasi pada setiap bulan."
          />
          <MonthlyBars
            months={months}
            series={[
              {
                key: 'invested',
                label: 'Modal dialokasikan',
                color: colors.purple,
              },
            ]}
            countKey="investments"
            countLabel="alokasi"
          />
          <p className="mt-3 text-xs text-slate-500">
            Akumulasi modal hingga {formatDateID(report.endDate)}:{' '}
            <strong className="text-purple-700">
              {formatIDR(report.cumulativeInvested)}
            </strong>
          </p>
        </div>
        <div className={card}>
          <ChartHeading
            title="Aktivitas transaksi"
            detail="Jumlah transaksi selesai setiap bulan, mencakup seluruh jenis mutasi."
          />
          <MonthlyBars
            months={months}
            series={[
              {
                key: 'transactions',
                label: 'Transaksi selesai',
                color: colors.blue,
              },
            ]}
            isCount
          />
        </div>
        <div className={`${card} xl:col-span-2`}>
          <ChartHeading
            title="Dana yang diterima per bulan"
            detail="Pencairan return, pembayaran kompensasi, dan pengembalian pokok."
          />
          <MonthlyBars
            months={months}
            series={[
              { key: 'returns', label: 'Return', color: colors.emerald },
              { key: 'compensation', label: 'Kompensasi', color: colors.amber },
              { key: 'principal', label: 'Pokok kembali', color: colors.blue },
            ]}
          />
        </div>
      </div>

      <div className={`${card} print:border-0 print:p-0`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900">
              Rincian laporan bulanan
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Nilai yang sama dengan grafik dan unduhan CSV.
            </p>
          </div>
          <button
            type="button"
            aria-expanded={showTable}
            aria-controls="investment-monthly-table"
            onClick={() => setShowTable(!showTable)}
            className="investment-button border border-slate-200 text-slate-700 print:hidden"
          >
            {showTable ? 'Sembunyikan rincian' : 'Lihat rincian'}
          </button>
        </div>
        <div
          id="investment-monthly-table"
          className={`${showTable ? '' : 'hidden print:block'} mt-4 overflow-x-auto`}
        >
          <table className="w-full min-w-[780px] text-right text-xs print:min-w-0">
            <caption className="sr-only">Laporan bulanan {name}</caption>
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                {[
                  'Bulan',
                  'Alokasi',
                  'Modal baru',
                  'Transaksi',
                  'Return',
                  'Kompensasi',
                  'Pokok kembali',
                  'Total diterima',
                ].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="whitespace-nowrap p-3 first:text-left"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {months.map((m) => (
                <tr key={m.key} className="hover:bg-slate-50">
                  <th
                    scope="row"
                    className="whitespace-nowrap p-3 text-left font-medium"
                  >
                    {m.label}
                  </th>
                  {[
                    m.investments,
                    formatIDR(m.invested),
                    m.transactions,
                    formatIDR(m.returns),
                    formatIDR(m.compensation),
                    formatIDR(m.principal),
                    formatIDR(m.received),
                  ].map((value, i) => (
                    <td key={i} className="whitespace-nowrap p-3 tabular-nums">
                      {value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-slate-200 bg-slate-50 font-bold">
              <tr>
                <th scope="row" className="p-3 text-left">
                  Total periode
                </th>
                {[
                  totals.investments,
                  formatIDR(totals.invested),
                  totals.transactions,
                  formatIDR(totals.returns),
                  formatIDR(totals.compensation),
                  formatIDR(totals.principal),
                  formatIDR(totals.received),
                ].map((value, i) => (
                  <td key={i} className="whitespace-nowrap p-3">
                    {value}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </section>
  )
}

function Metric({
  label,
  value,
  detail,
  color,
}: {
  label: string
  value: string
  detail: string
  color: string
}) {
  return (
    <div className={card}>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p
        className={`mt-2 break-words text-2xl font-extrabold tracking-tight tabular-nums ${color}`}
      >
        {value}
      </p>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">{detail}</p>
    </div>
  )
}

function ChartHeading({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="mb-4">
      <h3 className="font-bold text-slate-900">{title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">{detail}</p>
    </div>
  )
}

type ChartKey =
  'invested' | 'transactions' | 'returns' | 'compensation' | 'principal'
function MonthlyBars({
  months,
  series,
  isCount = false,
  countKey,
  countLabel,
}: {
  months: ReportMonth[]
  series: { key: ChartKey; label: string; color: string }[]
  isCount?: boolean
  countKey?: 'investments'
  countLabel?: string
}) {
  const max = Math.max(
    1,
    ...months.map((m) => series.reduce((sum, s) => sum + m[s.key], 0))
  )
  const hasData = months.some((m) => series.some((s) => m[s.key] > 0))
  const [selected, setSelected] = useState<string | null>(null)
  const chart = useRef<HTMLDivElement>(null)
  useEffect(() => {
    chart.current?.scrollTo({ left: chart.current.scrollWidth })
  }, [months])
  const active =
    months.find((m) => m.key === selected) ?? months[months.length - 1]
  const chartWidth = months.length > 12 ? months.length * 40 : undefined
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ background: s.color }}
            />
            {s.label}
          </span>
        ))}
      </div>
      {!hasData ? (
        <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
          Belum ada data pada periode ini.
        </div>
      ) : (
        <>
          <div className="mb-2 flex justify-between text-[10px] text-slate-400">
            <span>{isCount ? 'Jumlah transaksi' : 'Rupiah (IDR)'}</span>
            <span>Maks. {isCount ? max : compact(max)}</span>
          </div>
          <div
            ref={chart}
            className="overflow-x-auto pb-2 print:overflow-visible"
          >
            <div
              className="flex h-52 items-end gap-1 border-b border-slate-200 bg-[linear-gradient(to_top,#f1f5f9_1px,transparent_1px)] bg-[length:100%_25%] px-1 print:!min-w-0"
              style={{ minWidth: chartWidth }}
            >
              {months.map((m) => {
                const total = series.reduce((sum, s) => sum + m[s.key], 0)
                const description = `${m.label}: ${series.map((s) => `${s.label} ${isCount ? m[s.key] : formatIDR(m[s.key])}`).join(', ')}${countKey ? `, ${m[countKey]} ${countLabel}` : ''}`
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setSelected(m.key)}
                    onFocus={() => setSelected(m.key)}
                    onMouseEnter={() => setSelected(m.key)}
                    title={description}
                    aria-label={description}
                    aria-pressed={active?.key === m.key}
                    className="group flex h-full min-w-4 flex-1 flex-col justify-end rounded-t-md px-0.5 outline-offset-2 hover:bg-purple-50 focus-visible:outline-2 focus-visible:outline-purple-600"
                  >
                    <span className="mb-1 block text-center text-[10px] font-semibold text-slate-500">
                      {isCount
                        ? total
                        : countKey && m[countKey] > 0
                          ? `${m[countKey]}×`
                          : ''}
                    </span>
                    <span
                      className={`flex w-full flex-col-reverse overflow-hidden rounded-t-md ${active?.key === m.key ? 'ring-2 ring-purple-200 ring-offset-2' : ''}`}
                      style={{
                        height: `${(total / max) * 78}%`,
                        minHeight: total > 0 ? 3 : 0,
                      }}
                    >
                      {series.map((s) => (
                        <span
                          key={s.key}
                          className="block w-full"
                          style={{
                            background: s.color,
                            height: total ? `${(m[s.key] / total) * 100}%` : 0,
                          }}
                        />
                      ))}
                    </span>
                  </button>
                )
              })}
            </div>
            <div
              className="mt-2 flex gap-1 px-1 print:!min-w-0"
              style={{ minWidth: chartWidth }}
            >
              {months.map((m) => (
                <span
                  key={m.key}
                  className="min-w-4 flex-1 text-center text-[9px] text-slate-500"
                >
                  <span className="block">{m.label.split(' ')[0]}</span>
                  <span className="hidden sm:block">{m.key.slice(0, 4)}</span>
                </span>
              ))}
            </div>
          </div>
          {active && (
            <div
              aria-live="polite"
              className="mt-3 flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-xs"
            >
              <strong className="text-slate-700">{active.label}</strong>
              {series.map((s) => (
                <span key={s.key} className="text-slate-600">
                  {s.label}:{' '}
                  <strong>
                    {isCount ? active[s.key] : formatIDR(active[s.key])}
                  </strong>
                </span>
              ))}
              {countKey && (
                <span className="text-slate-500">
                  {active[countKey]} {countLabel}
                </span>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
