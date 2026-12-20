'use client'

import { useEffect, useRef } from 'react'
import {
  formatDateID,
  formatIDR,
  PAYOUT_STATUS_META,
  PROJECT_STATUS_META,
  TX_STATUS_META,
  TX_TYPE_META,
  type InvestmentTransaction,
  type PortfolioHolding,
} from '@/lib/investment/types'

export default function ProjectDetailModal({
  holding,
  transactions,
  onClose,
}: {
  holding: PortfolioHolding | null
  transactions: Array<InvestmentTransaction & { project_name: string; project_code: string }>
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!holding) return
    const element = dialog.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element?.showModal()
    return () => { element?.close(); document.body.style.overflow = previousOverflow }
  }, [holding])

  if (!holding) return null

  const project = holding.project
  const statusMeta = PROJECT_STATUS_META[project.status]
  const payoutMeta = PAYOUT_STATUS_META[holding.payout_status]
  const remainingReturn = Math.max(
    0,
    holding.expected_return_idr - holding.realized_return_idr
  )
  const projectTransactions = transactions.filter(
    (tx) => tx.investment_id === holding.id
  )

  return (
    <dialog
      ref={dialog}
      className="investment-dialog m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-4xl overflow-y-auto rounded-3xl border-0 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/70"
      aria-labelledby="project-detail-title"
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) onClose()
      }}
    >
      <div className="w-full">
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white/95 px-6 py-5 backdrop-blur">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-700">
                {project.project_code}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </span>
              <span
                className={`rounded-full border px-3 py-0.5 text-xs font-semibold ${payoutMeta.badgeClass}`}
              >
                {payoutMeta.label}
              </span>
            </div>
            <h2
              id="project-detail-title"
              className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl"
            >
              {project.name}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {project.category}
              {project.client_or_location ? ` · ${project.client_or_location}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail proyek"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
          >
            ×
          </button>
        </div>

        <div className="space-y-6 p-6">
          <div className="rounded-2xl border border-purple-100 bg-gradient-to-br from-purple-50/80 via-white to-amber-50/50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#4A00E0]">
                  Progress Pengerjaan Proyek
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {project.current_milestone || 'Tahap pengerjaan berjalan sesuai jadwal'}
                </p>
              </div>
              <div className="text-3xl font-black text-[#4A00E0]">
                {project.progress_percent}%
              </div>
            </div>
            <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-200/80">
              <div
                style={{ width: `${project.progress_percent}%` }}
                className="h-full rounded-full bg-gradient-to-r from-[#4A00E0] via-purple-500 to-[#FF8C00] transition-all duration-500"
              />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-xs text-slate-600 sm:grid-cols-4">
              <div>
                <span className="block text-slate-400">Mulai Proyek</span>
                <strong className="text-slate-800">{formatDateID(project.start_date)}</strong>
              </div>
              <div>
                <span className="block text-slate-400">Target Selesai</span>
                <strong className="text-slate-800">{formatDateID(project.target_end_date)}</strong>
              </div>
              <div>
                <span className="block text-slate-400">Tgl Investasi</span>
                <strong className="text-slate-800">{formatDateID(holding.investment_date)}</strong>
              </div>
              <div>
                <span className="block text-slate-400">Jatuh Tempo</span>
                <strong className="text-slate-800">{formatDateID(holding.maturity_date)}</strong>
              </div>
            </div>
          </div>

          {project.description && (
            <div>
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                Ringkasan Ruang Lingkup Proyek
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {project.description}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricBox
              label="Jumlah Investasi"
              value={formatIDR(holding.invested_amount_idr)}
              sub={
                holding.agreement_number
                  ? `No. PKS: ${holding.agreement_number}`
                  : 'Modal Disetorkan'
              }
            />
            <MetricBox
              label="Target Return"
              value={formatIDR(holding.expected_return_idr)}
              sub={`Estimasi ROI ${holding.return_rate_percent}%`}
              accent="text-emerald-700"
            />
            <MetricBox
              label="Return Terealisasi"
              value={formatIDR(holding.realized_return_idr)}
              sub={`Sisa estimasi: ${formatIDR(remainingReturn)}`}
              accent="text-[#4A00E0]"
            />
            <MetricBox
              label="Kompensasi Total"
              value={formatIDR(holding.total_compensation_idr)}
              sub={
                holding.accrued_daily_compensation_idr > 0
                  ? `Tetap ${formatIDR(holding.compensation_idr)} + Harian ${formatIDR(
                      holding.accrued_daily_compensation_idr
                    )}`
                  : holding.compensation_note || 'Tidak ada catatan khusus'
              }
              accent="text-[#d97706]"
            />
          </div>

          {(holding.daily_compensation_rate_percent > 0 ||
            holding.accrued_daily_compensation_idr > 0 ||
            holding.compensation_idr > 0) && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold uppercase tracking-wider text-amber-800">
                  Rincian Kompensasi &amp; Keterlambatan Harian
                </p>
                {holding.daily_compensation_status === 'running' && (
                  <span className="rounded-full bg-amber-200/80 px-2.5 py-0.5 font-bold text-amber-950">
                    Berjalan · Lewat {holding.overdue_days} hari
                  </span>
                )}
                {holding.daily_compensation_status === 'not_due' && (
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                    Belum Jatuh Tempo
                  </span>
                )}
                {holding.daily_compensation_status === 'stopped' && (
                  <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-bold text-slate-800">
                    Dihentikan s.d. {formatDateID(holding.daily_compensation_stop_date)}
                  </span>
                )}
                {holding.daily_compensation_status === 'paused' && (
                  <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-bold text-slate-800">
                    Dijeda
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-white/80 p-3">
                  <span className="block text-slate-500">Kompensasi Tetap / Manual</span>
                  <strong className="mt-0.5 block text-sm text-slate-900">
                    {formatIDR(holding.compensation_idr)}
                  </strong>
                </div>
                <div className="rounded-xl bg-white/80 p-3">
                  <span className="block text-slate-500">
                    Tarif Harian ({holding.daily_compensation_rate_percent}% × Investasi)
                  </span>
                  <strong className="mt-0.5 block text-sm text-amber-700">
                    {formatIDR(holding.daily_compensation_per_day_idr)} / hari
                  </strong>
                </div>
                <div className="rounded-xl bg-white/80 p-3">
                  <span className="block text-slate-500">
                    Akumulasi Harian ({holding.overdue_days} hari terlambat)
                  </span>
                  <strong className="mt-0.5 block text-sm text-amber-800">
                    {formatIDR(holding.accrued_daily_compensation_idr)}
                  </strong>
                </div>
              </div>

              {holding.compensation_note && (
                <p className="mt-2.5 text-amber-900">
                  <strong>Keterangan:</strong> {holding.compensation_note}
                </p>
              )}
            </div>
          )}

          {holding.notes && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <span className="font-bold text-slate-900">Catatan Alokasi: </span>
              {holding.notes}
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 p-5">
              <h3 className="text-base font-bold text-slate-900">
                Timeline Update Progress Proyek
              </h3>
              {holding.updates.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  Belum ada catatan milestone tambahan untuk proyek ini.
                </p>
              ) : (
                <ol className="mt-4 space-y-4 border-l-2 border-purple-200 pl-4">
                  {holding.updates.map((upd) => (
                    <li key={upd.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#4A00E0]" />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-500">
                          {formatDateID(upd.milestone_date)}
                        </span>
                        <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-xs font-bold text-[#4A00E0]">
                          {upd.progress_percent}%
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-slate-900">{upd.title}</p>
                      {upd.description && (
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                          {upd.description}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 p-5">
              <h3 className="text-base font-bold text-slate-900">
                Riwayat Mutasi Investasi Proyek Ini
              </h3>
              {projectTransactions.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  Belum ada mutasi pencairan atau transaksi tercatat untuk alokasi ini.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {projectTransactions.map((tx) => {
                    const typeMeta = TX_TYPE_META[tx.tx_type]
                    const txStatusMeta = TX_STATUS_META[tx.status]
                    return (
                      <div
                        key={tx.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.label}
                            </span>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${txStatusMeta.badgeClass}`}
                            >
                              {txStatusMeta.label}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs text-slate-500">
                            {formatDateID(tx.tx_date)}
                            {tx.reference_code ? ` · Ref: ${tx.reference_code}` : ''}
                          </p>
                          {tx.notes && (
                            <p className="mt-1 text-xs text-slate-600">{tx.notes}</p>
                          )}
                        </div>
                        <div className="shrink-0 text-right text-sm font-extrabold text-slate-900">
                          {typeMeta.sign === '+' ? '+ ' : ''}
                          {formatIDR(tx.amount_idr)}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}

function MetricBox({
  label,
  value,
  sub,
  accent = 'text-slate-900',
}: {
  label: string
  value: string
  sub: string
  accent?: string
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1.5 text-lg font-extrabold ${accent}`}>{value}</p>
      <p className="mt-1 text-xs leading-snug text-slate-500">{sub}</p>
    </div>
  )
}
