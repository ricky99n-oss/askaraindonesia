'use client'

import { formatIDR, type InvestmentTransaction, type InvestorPortfolioSummary, type PortfolioHolding } from '@/lib/investment/types'
import { buildInvestmentReport } from '@/lib/investment/report'

export default function PortfolioCharts({
  summary,
  holdings,
  transactions,
}: {
  summary: InvestorPortfolioSummary
  holdings: PortfolioHolding[]
  transactions: InvestmentTransaction[]
}) {
  const totalReturnAndComp = summary.total_expected_return_idr + summary.total_compensation_idr
  const paid = buildInvestmentReport(holdings, transactions, 'all').totals
  const totalReceived = paid.returns + paid.compensation
  const realizationRatio =
    totalReturnAndComp > 0 ? Math.min(100, Math.round((totalReceived / totalReturnAndComp) * 100)) : 0

  const topHoldings = [...holdings]
    .sort((a, b) => b.invested_amount_idr - a.invested_amount_idr)
    .slice(0, 5)
  const maxAllocation = Math.max(
    1,
    ...topHoldings.map(
      (h) => h.invested_amount_idr + h.expected_return_idr + h.total_compensation_idr
    )
  )

  const radius = 44
  const circumference = 2 * Math.PI * radius
  const progressOffset =
    circumference - (Math.min(100, Math.max(0, summary.average_progress_percent)) / 100) * circumference

  return (
    <div className="grid min-w-0 grid-cols-1 gap-6 xl:grid-cols-12">
      <div className="min-w-0 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-6 xl:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#4A00E0]">
              Alokasi & Proyeksi Hasil
            </p>
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              Komposisi per Alokasi Investasi
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#4A00E0]" />
              Modal
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Target Return
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF8C00]" />
              Kompensasi
            </span>
          </div>
        </div>

        {topHoldings.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
            Belum ada proyek investasi yang dialokasikan ke akun Anda.
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {topHoldings.map((item) => {
              const totalItem =
                item.invested_amount_idr + item.expected_return_idr + item.total_compensation_idr
              const capWidth = (item.invested_amount_idr / maxAllocation) * 100
              const retWidth = (item.expected_return_idr / maxAllocation) * 100
              const compWidth = (item.total_compensation_idr / maxAllocation) * 100

              return (
                <div key={item.id} className="space-y-1.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 line-clamp-1">
                        {item.project.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        {item.project.project_code} · Progress {item.project.progress_percent}%
                      </span>
                    </div>
                    <span className="shrink-0 font-bold text-slate-900">
                      {formatIDR(totalItem)}
                    </span>
                  </div>
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      style={{ width: `${capWidth}%` }}
                      className="bg-[#4A00E0] transition-all duration-500"
                      title={`Modal: ${formatIDR(item.invested_amount_idr)}`}
                    />
                    <div
                      style={{ width: `${retWidth}%` }}
                      className="bg-emerald-500 transition-all duration-500"
                      title={`Target Return: ${formatIDR(item.expected_return_idr)}`}
                    />
                    <div
                      style={{ width: `${compWidth}%` }}
                      className="bg-[#FF8C00] transition-all duration-500"
                      title={`Kompensasi: ${formatIDR(item.total_compensation_idr)}`}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2 xl:col-span-5 xl:grid-cols-1">
        <div className="flex items-center justify-between gap-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm">
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-widest text-[#FF8C00]">
              Progres Eksekusi
            </p>
            <h3 className="text-lg font-bold text-slate-900">
              Rata-Rata Penyelesaian Proyek
            </h3>
            <p className="text-xs leading-relaxed text-slate-500">
              {summary.active_projects_count} proyek berjalan · {summary.completed_projects_count}{' '}
              proyek selesai dari {summary.invested_projects_count} total proyek Anda.
            </p>
          </div>
          <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
            <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112">
              <circle
                cx="56"
                cy="56"
                r={radius}
                stroke="#e2e8f0"
                strokeWidth="10"
                fill="none"
              />
              <circle
                cx="56"
                cy="56"
                r={radius}
                stroke="url(#askaraProgressGrad)"
                strokeWidth="10"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={progressOffset}
              />
              <defs>
                <linearGradient id="askaraProgressGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#4A00E0" />
                  <stop offset="100%" stopColor="#FF8C00" />
                </linearGradient>
              </defs>
            </svg>
            <span className="absolute text-xl font-extrabold text-slate-900">
              {summary.average_progress_percent}%
            </span>
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200/80 bg-gradient-to-br from-[#0B0A10] via-[#191233] to-[#28115B] p-6 text-white shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                Realisasi Imbal Hasil
              </p>
              <h3 className="mt-1 text-lg font-bold">Return & Kompensasi Cair</h3>
            </div>
            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-amber-200">
              {realizationRatio}%
            </span>
          </div>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              style={{ width: `${realizationRatio}%` }}
              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-500"
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span>Sudah Cair: <strong className="text-white">{formatIDR(totalReceived)}</strong></span>
            <span>Total Proyeksi: <strong className="text-white">{formatIDR(totalReturnAndComp)}</strong></span>
          </div>
          {summary.total_accrued_daily_compensation_idr > 0 && (
            <p className="mt-2 border-t border-white/10 pt-2 text-[11px] text-amber-200">
              Proyeksi mencakup kompensasi harian yang belum tentu dibayar:{' '}
              <strong>{formatIDR(summary.total_accrued_daily_compensation_idr)}</strong>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
