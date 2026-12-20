'use client'

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import SecretInput from '@/components/anm/SecretInput'
import PortfolioCharts from './PortfolioCharts'
import InvestmentReport from './InvestmentReport'
import { downloadInvestmentCsv } from '@/lib/investment/report'
import ProjectDetailModal from './ProjectDetailModal'
import {
  formatDateID,
  formatIDR,
  PAYOUT_STATUS_META,
  PROJECT_STATUS_META,
  TX_STATUS_META,
  TX_TYPE_META,
  type InvestmentTxType,
  type InvestorSessionPayload,
  type PortfolioHolding,
  type ProjectStatus,
} from '@/lib/investment/types'

type PortalTab = 'report' | 'portfolio' | 'projects' | 'history' | 'profile'

export default function InvestorPortalClient() {
  const [checking, setChecking] = useState(true)
  const [session, setSession] = useState<InvestorSessionPayload | null>(null)
  const [schemaMissing, setSchemaMissing] = useState(false)
  const [sessionError, setSessionError] = useState('')

  // Login form state
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [loginBusy, setLoginBusy] = useState(false)
  const [loginError, setLoginError] = useState('')

  // Authenticated UI state
  const [tab, setTab] = useState<PortalTab>('report')
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | ProjectStatus>('all')
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | InvestmentTxType>('all')
  const [selectedHolding, setSelectedHolding] = useState<PortfolioHolding | null>(null)

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordMsg, setPasswordMsg] = useState<{
    type: 'success' | 'error'
    text: string
  } | null>(null)
  const [passwordBusy, setPasswordBusy] = useState(false)

  const loadSession = useCallback(async () => {
    setChecking(true)
    setSessionError('')
    try {
      const response = await fetch('/api/investment/session', { cache: 'no-store' })
      const payload = await response.json()
      if (payload.schemaMissing) {
        setSchemaMissing(true)
        setSession(null)
        return
      }
      if (!response.ok) throw new Error(payload.error || 'Gagal memuat data investor.')
      setSchemaMissing(false)
      if (response.ok && payload.authenticated) {
        setSession(payload as InvestorSessionPayload)
      } else {
        setSession(null)
      }
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : 'Koneksi terputus. Silakan coba perbarui data.')
    } finally {
      setChecking(false)
    }
  }, [])

  useEffect(() => {
    void loadSession()
  }, [loadSession])

  async function handleLogin(e: FormEvent) {
    e.preventDefault()
    if (loginBusy) return
    setLoginBusy(true)
    setLoginError('')
    try {
      const response = await fetch('/api/investment/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password, rememberMe }),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(payload.error || 'Login gagal.')
      }
      setPassword('')
      await loadSession()
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Gagal masuk ke portal.')
    } finally {
      setLoginBusy(false)
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch('/api/investment/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Gagal keluar. Silakan coba lagi.')
      setSession(null)
      setSelectedHolding(null)
      setTab('report')
    } catch {
      setSessionError('Gagal keluar. Periksa koneksi lalu coba kembali.')
    }
  }

  async function handlePasswordChange(e: FormEvent) {
    e.preventDefault()
    if (passwordBusy) return
    if (newPassword !== confirmPassword) {
      setPasswordMsg({
        type: 'error',
        text: 'Konfirmasi password baru tidak cocok.',
      })
      return
    }
    setPasswordBusy(true)
    setPasswordMsg(null)
    try {
      const response = await fetch('/api/investment/session', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(payload.error || 'Gagal mengganti password.')
      }
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPasswordMsg({
        type: 'success',
        text: 'Password akun investor berhasil diperbarui.',
      })
    } catch (error) {
      setPasswordMsg({
        type: 'error',
        text: error instanceof Error ? error.message : 'Gagal mengganti password.',
      })
    } finally {
      setPasswordBusy(false)
    }
  }

  const filteredHoldings = useMemo(() => {
    if (!session) return []
    const q = searchQuery.trim().toLowerCase()
    return session.holdings.filter((item) => {
      const matchStatus = statusFilter === 'all' || item.project.status === statusFilter
      if (!matchStatus) return false
      if (!q) return true
      return [
        item.project.name,
        item.project.project_code,
        item.project.category,
        item.project.client_or_location,
        item.agreement_number,
        item.compensation_note,
      ].some((v) => String(v ?? '').toLowerCase().includes(q))
    })
  }, [searchQuery, session, statusFilter])

  const filteredShowcaseProjects = useMemo(() => {
    if (!session) return []
    const q = searchQuery.trim().toLowerCase()
    return session.showcaseProjects.filter((proj) => {
      const matchStatus = statusFilter === 'all' || proj.status === statusFilter
      if (!matchStatus) return false
      if (!q) return true
      return [proj.name, proj.project_code, proj.category, proj.client_or_location].some(
        (v) => String(v ?? '').toLowerCase().includes(q)
      )
    })
  }, [searchQuery, session, statusFilter])

  const filteredTransactions = useMemo(() => {
    if (!session) return []
    const q = searchQuery.trim().toLowerCase()
    return session.transactions.filter((tx) => {
      const matchType = txTypeFilter === 'all' || tx.tx_type === txTypeFilter
      if (!matchType) return false
      if (!q) return true
      return [
        tx.project_name,
        tx.project_code,
        tx.reference_code,
        tx.notes,
        TX_TYPE_META[tx.tx_type].label,
      ].some((v) => String(v ?? '').toLowerCase().includes(q))
    })
  }, [searchQuery, session, txTypeFilter])

  function exportHistoryCsv() {
    if (!session) return
    const headers = [
      'Tanggal',
      'Kode Proyek',
      'Nama Proyek',
      'Jenis Mutasi',
      'Nominal (IDR)',
      'Status',
      'Kode Referensi',
      'Catatan',
    ]
    const rows = filteredTransactions.map((tx) => [
      tx.tx_date,
      tx.project_code,
      tx.project_name,
      TX_TYPE_META[tx.tx_type].label,
      tx.amount_idr,
      TX_STATUS_META[tx.status].label,
      tx.reference_code,
      tx.notes,
    ])
    downloadInvestmentCsv(`riwayat-investasi-${session.investor.username}-${new Date().toISOString().slice(0, 10)}.csv`, [headers, ...rows])
  }

  if (checking && !session) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B0A10] px-6 text-white">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-purple-400/30 border-t-[#FF8C00]" />
        <p className="mt-4 text-sm font-medium text-slate-300">
          Memverifikasi sesi Portal Investor Askara...
        </p>
      </div>
    )
  }

  if (!session) {
    return (
      <main className="min-h-screen bg-[#0B0A10] text-white lg:grid lg:grid-cols-12">
        <section className="relative flex flex-col justify-between overflow-hidden px-6 py-10 sm:px-10 lg:col-span-6 lg:px-14 lg:py-14">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#4A00E0]/30 blur-[120px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-[#FF8C00]/20 blur-[120px]"
          />

          <div className="relative z-10 flex items-center justify-between">
            <Link href="/" className="inline-flex items-center gap-3">
              <Image
                src="/logo.png"
                alt="Askara Indonesia"
                width={150}
                height={38}
                className="h-9 w-auto brightness-0 invert"
              />
            </Link>
            <Link
              href="/"
              className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
            >
              ← Beranda Askara
            </Link>
          </div>

          <div className="relative z-10 my-10 max-w-xl lg:my-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-400/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-amber-300">
              Askara Investor Relations
            </span>
            <h1 className="mt-6 text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Pantau Investasi & Progress Proyek{' '}
              <span className="bg-gradient-to-r from-[#FF8C00] to-amber-200 bg-clip-text text-transparent">
                Secara Transparan.
              </span>
            </h1>
            <p className="mt-5 text-base leading-relaxed text-slate-300 sm:text-lg">
              Portal eksklusif bagi mitra investor PT Askara Indonesia Perkasa untuk memantau
              portofolio pendanaan, progres proyek berjalan, proyeksi & realisasi return, serta
              kompensasi dan riwayat mutasi secara real-time.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {[
                ['Progress Real-Time', 'Milestone pengerjaan proyek dan persentase selesai terbaru'],
                ['Return & Kompensasi', 'Pantau target imbal hasil, pencairan, dan kompensasi jelas'],
                ['Riwayat Terstruktur', 'Ekspor laporan CSV dan cetak ringkasan portofolio A4'],
              ].map(([title, desc]) => (
                <div
                  key={title}
                  className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm"
                >
                  <h2 className="text-sm font-bold text-white">{title}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{desc}</p>
                </div>
              ))}
            </div>
          </div>

          <p className="relative z-10 text-xs text-slate-500">
            © {new Date().getFullYear()} PT Askara Indonesia Perkasa · Akses privat terenkripsi
          </p>
        </section>

        <section className="flex items-center justify-center bg-[#F8F9FE] px-5 py-12 text-slate-900 sm:px-10 lg:col-span-6">
          <div className="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-7 shadow-xl sm:p-9">
            <div className="mb-7">
              <p className="text-xs font-bold uppercase tracking-widest text-[#4A00E0]">
                Masuk Portal Investor
              </p>
              <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
                Selamat Datang Kembali
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                Gunakan username dan password yang diberikan oleh admin Askara Indonesia.
              </p>
            </div>

            {schemaMissing && (
              <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
                Portal investor sedang dalam tahap aktivasi database oleh tim admin Askara.
              </div>
            )}

            {(loginError || sessionError) && (
              <div
                role="alert"
                className="mb-5 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700"
              >
                {loginError || sessionError}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label
                  htmlFor="investor-username"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Username Investor
                </label>
                <input
                  id="investor-username"
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="Contoh: budi_capital"
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s/g, ''))}
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50/70 px-4 py-3 text-base text-slate-900 outline-none transition focus:border-[#4A00E0] focus:bg-white focus:ring-2 focus:ring-purple-100"
                />
              </div>

              <div>
                <label
                  htmlFor="investor-password"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Password
                </label>
                <div className="mt-1.5">
                  <SecretInput
                    id="investor-password"
                    label="password"
                    required
                    autoComplete="current-password"
                    placeholder="Masukkan password akun"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-4 py-3 text-base text-slate-900 outline-none transition focus:border-[#4A00E0] focus:bg-white focus:ring-2 focus:ring-purple-100"
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#4A00E0]"
                />
                <span>Biarkan saya tetap masuk selama 7 hari</span>
              </label>

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full rounded-xl bg-gradient-to-r from-[#4A00E0] to-[#7C3AED] px-5 py-3.5 text-base font-bold text-white shadow-lg shadow-purple-500/20 transition hover:opacity-95 active:scale-[0.99] disabled:opacity-50"
              >
                {loginBusy ? 'Memverifikasi Akses...' : 'Masuk ke Dashboard Investor'}
              </button>
            </form>

            <div className="mt-7 border-t border-slate-100 pt-5 text-center text-xs text-slate-500">
              Lupa password atau belum memiliki akses akun investor?{' '}
              <a
                href="https://wa.me/6285815999953?text=Halo%20Admin%20Askara%2C%20saya%20membutuhkan%20bantuan%20akses%20Portal%20Investor."
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#4A00E0] hover:underline"
              >
                Hubungi Admin Askara via WhatsApp
              </a>
            </div>
          </div>
        </section>
      </main>
    )
  }

  const { investor, summary, holdings, showcaseProjects, transactions } = session

  return (
    <div className="investment-workspace min-h-screen min-w-0 bg-[#F8F9FE] text-slate-900 print:bg-white">
      {/* HEADER PRINT OFFICIAL */}
      <div className="hidden border-b-2 border-slate-900 pb-4 pt-2 print:mb-6 print:block">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              PT ASKARA INDONESIA PERKASA
            </h1>
            <p className="text-xs text-slate-600">
              Laporan Portofolio & Progress Proyek Investor
            </p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-bold text-slate-900">{investor.full_name}</p>
            {investor.entity_name && <p>{investor.entity_name}</p>}
            <p>Dicetak: {formatDateID(new Date().toISOString())}</p>
          </div>
        </div>
      </div>

      {/* TOP BAR */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <Image
                src="/logo.png"
                alt="Askara Indonesia"
                width={136}
                height={34}
                className="h-8 w-auto object-contain"
              />
            </Link>
            <span className="hidden h-5 w-px bg-slate-200 sm:inline-block" />
            <span className="hidden rounded-full bg-purple-50 px-3 py-1 text-xs font-bold text-[#4A00E0] sm:inline-block">
              Portal Investor
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="hidden text-right md:block">
              <p className="text-sm font-bold text-slate-900">{investor.full_name}</p>
              <p className="text-xs text-slate-500">
                @{investor.username}
                {investor.entity_name ? ` · ${investor.entity_name}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="investment-button bg-slate-900 text-white hover:bg-slate-800"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {sessionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{sessionError}</p>}
        {/* WELCOME BANNER */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B0A10] via-[#1C113A] to-[#4A00E0] p-6 text-white shadow-lg sm:p-8 print:hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[#FF8C00]/25 blur-3xl"
          />
          <div className="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                Ringkasan Eksekutif Portofolio
              </p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Halo, {investor.full_name}
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-slate-300">
                {investor.entity_name
                  ? `${investor.entity_name} · `
                  : ''}
                Memantau {summary.invested_projects_count} proyek pendanaan dengan total nilai
                proyeksi{' '}
                <strong className="text-white">
                  {formatIDR(summary.total_projected_value_idr)}
                </strong>
                .
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void loadSession()}
                disabled={checking}
                className="investment-button border border-white/20 bg-white/10 text-white backdrop-blur hover:bg-white/20"
              >
                {checking ? 'Memperbarui...' : 'Perbarui Data'}
              </button>
              <a
                href={`https://wa.me/6285815999953?text=${encodeURIComponent(
                  `Halo Admin Askara, saya ${investor.full_name} (@${investor.username}) ingin berdiskusi mengenai portofolio investasi saya.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="investment-button bg-[#FF8C00] text-slate-950 hover:bg-amber-400"
              >
                Hubungi Manajer Investasi
              </a>
            </div>
          </div>
        </section>

        {/* TABS + FILTER BAR */}
        <section className="space-y-5">
          <div className="min-w-0 space-y-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-sm sm:p-4 print:hidden">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" aria-label="Navigasi portal investor">
              {(
                [
                  ['report', 'Dashboard Report'],
                  ['portfolio', `Portofolio (${holdings.length})`],
                  ['projects', `Proyek Askara (${showcaseProjects.length})`],
                  ['history', `Transaksi (${transactions.length})`],
                  ['profile', 'Profil & Keamanan'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={tab === key}
                  onClick={() => { setTab(key); setSearchQuery(''); setStatusFilter('all'); setTxTypeFilter('all') }}
                  className={`min-h-11 rounded-xl px-3 py-2.5 text-xs font-bold transition sm:whitespace-nowrap ${
                    tab === key
                      ? 'bg-[#4A00E0] text-white shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab !== 'profile' && tab !== 'report' && (
              <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row">
                <input
                  type="text"
                  aria-label="Cari proyek atau transaksi"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari proyek, kode, atau catatan..."
                  className="min-w-0 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#4A00E0] focus:bg-white sm:flex-1"
                />
                {tab === 'history' ? (
                  <select
                    aria-label="Jenis transaksi"
                    value={txTypeFilter}
                    onChange={(e) =>
                      setTxTypeFilter(e.target.value as 'all' | InvestmentTxType)
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-[#4A00E0]"
                  >
                    <option value="all">Semua Jenis Mutasi</option>
                    {Object.entries(TX_TYPE_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    aria-label="Status proyek"
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as 'all' | ProjectStatus)
                    }
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-[#4A00E0]"
                  >
                    <option value="all">Semua Status Proyek</option>
                    {Object.entries(PROJECT_STATUS_META).map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {tab === 'report' && <div className="space-y-6">
            <InvestmentReport investments={holdings} transactions={transactions} name={investor.full_name} />
            <div className="space-y-4"><h2 className="text-lg font-bold text-slate-900">Ringkasan portofolio keseluruhan</h2><p className="text-xs text-slate-500">Seluruh alokasi, target return, dan kompensasi tercatat, di luar filter periode laporan.</p>
        {/* KPI SUMMARY CARDS */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <KpiCard
            label="Total Modal Investasi"
            value={formatIDR(summary.total_invested_idr)}
            detail={`${summary.invested_projects_count} proyek didanai`}
            tone="purple"
          />
          <KpiCard
            label="Estimasi Total Return"
            value={formatIDR(summary.total_expected_return_idr)}
            detail={`Rata-rata ROI ${summary.weighted_roi_percent}%`}
            tone="emerald"
          />
          <KpiCard
            label="Return Terealisasi"
            value={formatIDR(summary.total_realized_return_idr)}
            detail={`Sisa estimasi ${formatIDR(
              Math.max(0, summary.total_expected_return_idr - summary.total_realized_return_idr)
            )}`}
            tone="blue"
          />
          <KpiCard
            label="Total Kompensasi"
            value={formatIDR(summary.total_compensation_idr)}
            detail={
              summary.total_accrued_daily_compensation_idr > 0
                ? `Termasuk ${formatIDR(summary.total_accrued_daily_compensation_idr)} harian (${summary.overdue_investments_count} proyek lewat JT)`
                : 'Kompensasi & penyesuaian tercatat'
            }
            tone="amber"
          />
          <KpiCard
            label="Progress Proyek Rata-Rata"
            value={`${summary.average_progress_percent}%`}
            detail={`${summary.active_projects_count} berjalan · ${summary.completed_projects_count} selesai`}
            tone="slate"
          />
        </section>

        {summary.total_accrued_daily_compensation_idr > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-950">
            <div>
              <p className="font-bold text-amber-900">
                Kompensasi Harian Keterlambatan Sedang Berjalan
              </p>
              <p className="mt-0.5 text-xs text-amber-800">
                Terdapat {summary.overdue_investments_count} alokasi investasi yang telah melewati
                tanggal jatuh tempo. Akumulasi kompensasi harian otomatis dihitung berdasarkan
                persentase harian × jumlah investasi.
              </p>
            </div>
            <span className="rounded-xl bg-amber-200/80 px-4 py-2 text-sm font-extrabold text-amber-950">
              +{formatIDR(summary.total_accrued_daily_compensation_idr)}
            </span>
          </div>
        )}

            </div>
            <PortfolioCharts summary={summary} holdings={holdings} transactions={transactions} />
          </div>}

          {/* TAB 1: MY PORTFOLIO */}
          {tab === 'portfolio' && (
            <div className="space-y-4">
              {filteredHoldings.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center">
                  <p className="text-base font-bold text-slate-800">
                    {holdings.length === 0
                      ? 'Belum ada alokasi proyek investasi untuk akun ini'
                      : 'Tidak ada proyek yang cocok dengan filter pencarian'}
                  </p>
                  <p className="mt-2 text-sm text-slate-500">
                    {holdings.length === 0
                      ? 'Tim admin Askara akan menautkan proyek yang Anda danai melalui dashboard internal.'
                      : 'Coba ubah kata kunci pencarian atau filter status proyek.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                  {filteredHoldings.map((holding) => {
                    const project = holding.project
                    const statusMeta = PROJECT_STATUS_META[project.status]
                    const payoutMeta = PAYOUT_STATUS_META[holding.payout_status]

                    return (
                      <article
                        key={holding.id}
                        className="group flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm transition hover:border-purple-200 hover:shadow-md"
                      >
                        <div>
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-700">
                                {project.project_code}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                                />
                                {statusMeta.label}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {holding.is_overdue && holding.days_past_maturity > 0 && (
                                <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                                  Lewat JT · {holding.days_past_maturity} hr
                                </span>
                              )}
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${payoutMeta.badgeClass}`}
                              >
                                {payoutMeta.label}
                              </span>
                            </div>
                          </div>

                          <h3 className="mt-3 text-xl font-extrabold text-slate-900">
                            {project.name}
                          </h3>
                          <p className="mt-1 text-xs font-medium text-slate-500">
                            {project.category}
                            {project.client_or_location
                              ? ` · ${project.client_or_location}`
                              : ''}
                            {holding.agreement_number
                              ? ` · PKS ${holding.agreement_number}`
                              : ''}
                          </p>

                          {/* PROGRESS BAR */}
                          <div className="mt-5 rounded-2xl bg-slate-50 p-4">
                            <div className="flex items-center justify-between text-xs font-bold">
                              <span className="text-slate-600">
                                Progress: {project.current_milestone || 'Berjalan'}
                              </span>
                              <span className="text-[#4A00E0]">
                                {project.progress_percent}%
                              </span>
                            </div>
                            <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                style={{ width: `${project.progress_percent}%` }}
                                className="h-full rounded-full bg-gradient-to-r from-[#4A00E0] to-[#FF8C00] transition-all duration-500"
                              />
                            </div>
                          </div>

                          {/* FINANCIAL NUMBERS */}
                          <div className="mt-5 grid grid-cols-2 gap-3">
                            <div className="rounded-xl border border-slate-100 p-3">
                              <p className="text-[11px] font-medium text-slate-500">
                                Jumlah Investasi
                              </p>
                              <p className="mt-1 text-sm font-extrabold text-slate-900">
                                {formatIDR(holding.invested_amount_idr)}
                              </p>
                            </div>
                            <div className="rounded-xl border border-slate-100 p-3">
                              <p className="text-[11px] font-medium text-slate-500">
                                Target Return ({holding.return_rate_percent}%)
                              </p>
                              <p className="mt-1 text-sm font-extrabold text-emerald-700">
                                {formatIDR(holding.expected_return_idr)}
                              </p>
                            </div>
                            <div className="rounded-xl border border-slate-100 p-3">
                              <p className="text-[11px] font-medium text-slate-500">
                                Return Cair
                              </p>
                              <p className="mt-1 text-sm font-extrabold text-[#4A00E0]">
                                {formatIDR(holding.realized_return_idr)}
                              </p>
                            </div>
                            <div className="rounded-xl border border-slate-100 p-3">
                              <p className="text-[11px] font-medium text-slate-500">
                                Kompensasi
                              </p>
                              <p className="mt-1 text-sm font-extrabold text-amber-600">
                                {formatIDR(holding.total_compensation_idr)}
                              </p>
                              {holding.daily_compensation_rate_percent > 0 && (
                                <p className="mt-0.5 text-[10px] font-semibold text-amber-700">
                                  {holding.daily_compensation_status === 'running'
                                    ? `+${formatIDR(holding.daily_compensation_per_day_idr)}/hr (${holding.daily_compensation_rate_percent}% × ${holding.overdue_days} hr)`
                                    : holding.daily_compensation_status === 'not_due'
                                      ? `Tarif ${holding.daily_compensation_rate_percent}%/hr jika lewat JT`
                                      : holding.daily_compensation_status === 'stopped' &&
                                          holding.overdue_days > 0
                                        ? `Stop ${formatDateID(holding.daily_compensation_stop_date)} (${holding.overdue_days} hr)`
                                        : `Tarif ${holding.daily_compensation_rate_percent}%/hr`}
                                </p>
                              )}
                            </div>
                          </div>

                          {holding.compensation_note && (
                            <div className="mt-3 rounded-xl border border-amber-200/70 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                              <strong>Catatan Kompensasi:</strong> {holding.compensation_note}
                            </div>
                          )}
                        </div>

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-500">
                          <div>
                            Investasi: <strong className="text-slate-700">{formatDateID(holding.investment_date)}</strong>
                            {holding.maturity_date ? (
                              <>
                                {' · '}Jatuh Tempo:{' '}
                                <strong className="text-slate-700">
                                  {formatDateID(holding.maturity_date)}
                                </strong>
                              </>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedHolding(holding)}
                            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-[#4A00E0] print:hidden"
                          >
                            Lihat Detail & Timeline →
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ALL ASKARA HANDLED PROJECTS SHOWCASE */}
          {tab === 'projects' && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {filteredShowcaseProjects.length === 0 ? (
                <div className="col-span-full rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                  Belum ada daftar proyek Askara yang ditampilkan.
                </div>
              ) : (
                filteredShowcaseProjects.map((project) => {
                  const statusMeta = PROJECT_STATUS_META[project.status]
                  const matchingHolding = holdings.find((h) => h.project_id === project.id)
                  return (
                    <article
                      key={project.id}
                      className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-bold text-slate-700">
                            {project.project_code}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {project.is_invested_by_me && (
                              <span className="rounded-full bg-purple-100 px-2.5 py-0.5 text-[11px] font-bold text-[#4A00E0]">
                                Proyek Anda
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </div>
                        </div>
                        <h3 className="mt-3 text-lg font-extrabold text-slate-900">
                          {project.name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {project.category}
                          {project.client_or_location
                            ? ` · ${project.client_or_location}`
                            : ''}
                        </p>
                        {project.description && (
                          <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-600">
                            {project.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-600">
                            {project.current_milestone || 'Progres pengerjaan'}
                          </span>
                          <span className="text-[#4A00E0]">{project.progress_percent}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            style={{ width: `${project.progress_percent}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-[#4A00E0] to-[#FF8C00]"
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>Mulai: {formatDateID(project.start_date)}</span>
                          <span>Target: {formatDateID(project.target_end_date)}</span>
                        </div>
                        {matchingHolding && (
                          <button
                            type="button"
                            onClick={() => setSelectedHolding(matchingHolding)}
                            className="w-full rounded-xl border border-purple-200 bg-purple-50 py-2 text-xs font-bold text-[#4A00E0] transition hover:bg-purple-100 print:hidden"
                          >
                            Buka Rincian Investasi Anda →
                          </button>
                        )}
                      </div>
                    </article>
                  )
                })
              )}
            </div>
          )}

          {/* TAB 3: HISTORY LEDGER */}
          {tab === 'history' && (
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Riwayat Investasi & Pencairan
                  </h2>
                  <p className="text-xs text-slate-500">
                    Seluruh mutasi setoran modal, pencairan return, kompensasi, dan pengembalian
                    modal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportHistoryCsv}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-[#4A00E0] print:hidden"
                >
                  Unduh CSV ({filteredTransactions.length})
                </button>
              </div>

              {filteredTransactions.length === 0 ? (
                <p className="p-12 text-center text-sm text-slate-500">
                  Belum ada riwayat transaksi yang sesuai filter.
                </p>
              ) : (
                <>
                  {/* MOBILE CARD LIST */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {filteredTransactions.map((tx) => {
                      const typeMeta = TX_TYPE_META[tx.tx_type]
                      const statusMeta = TX_STATUS_META[tx.status]
                      return (
                        <div key={tx.id} className="space-y-2 p-4">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <span
                                className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${typeMeta.badgeClass}`}
                              >
                                {typeMeta.label}
                              </span>
                              <p className="mt-1.5 text-sm font-bold text-slate-900">
                                {tx.project_name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {formatDateID(tx.tx_date)} · {tx.project_code}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-extrabold text-slate-900">
                                {typeMeta.sign === '+' ? '+ ' : ''}
                                {formatIDR(tx.amount_idr)}
                              </p>
                              <span
                                className={`mt-1 inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                              >
                                {statusMeta.label}
                              </span>
                            </div>
                          </div>
                          {(tx.reference_code || tx.notes) && (
                            <p className="rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600">
                              {tx.reference_code ? `Ref: ${tx.reference_code} · ` : ''}
                              {tx.notes}
                            </p>
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {/* DESKTOP TABLE */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-5 py-4 font-semibold">Tanggal</th>
                          <th className="px-5 py-4 font-semibold">Proyek</th>
                          <th className="px-5 py-4 font-semibold">Jenis Mutasi</th>
                          <th className="px-5 py-4 font-semibold">Referensi & Catatan</th>
                          <th className="px-5 py-4 font-semibold">Status</th>
                          <th className="px-5 py-4 text-right font-semibold">Nominal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredTransactions.map((tx) => {
                          const typeMeta = TX_TYPE_META[tx.tx_type]
                          const statusMeta = TX_STATUS_META[tx.status]
                          return (
                            <tr key={tx.id} className="hover:bg-slate-50/70">
                              <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                                {formatDateID(tx.tx_date)}
                              </td>
                              <td className="px-5 py-4">
                                <p className="font-bold text-slate-900">{tx.project_name}</p>
                                <p className="font-mono text-xs text-slate-500">
                                  {tx.project_code}
                                </p>
                              </td>
                              <td className="px-5 py-4">
                                <span
                                  className={`inline-block rounded-full border px-3 py-1 text-xs font-bold ${typeMeta.badgeClass}`}
                                >
                                  {typeMeta.label}
                                </span>
                              </td>
                              <td className="max-w-xs px-5 py-4 text-xs text-slate-600">
                                {tx.reference_code && (
                                  <p className="font-mono font-semibold text-slate-800">
                                    {tx.reference_code}
                                  </p>
                                )}
                                <p className="mt-0.5">{tx.notes || '—'}</p>
                              </td>
                              <td className="px-5 py-4">
                                <span
                                  className={`inline-block rounded-full border px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                                >
                                  {statusMeta.label}
                                </span>
                              </td>
                              <td className="whitespace-nowrap px-5 py-4 text-right font-extrabold text-slate-900">
                                {typeMeta.sign === '+' ? '+ ' : ''}
                                {formatIDR(tx.amount_idr)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 4: PROFILE & PASSWORD */}
          {tab === 'profile' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Identitas & Rekening Pencairan
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Data investor dan tujuan transfer return / kompensasi yang terdaftar.
                </p>

                <dl className="mt-5 space-y-3 text-sm">
                  {[
                    ['Nama Lengkap', investor.full_name],
                    ['Username Login', `@${investor.username}`],
                    ['Entitas / Perusahaan', investor.entity_name || 'Personal / Individu'],
                    ['Email', investor.email || '—'],
                    ['No. WhatsApp / Telepon', investor.phone || '—'],
                    ['Nama Bank', investor.bank_name || 'Belum diatur'],
                    ['Nomor Rekening', investor.bank_account || 'Belum diatur'],
                    ['Atas Nama Rekening', investor.bank_owner || 'Belum diatur'],
                    [
                      'Login Terakhir',
                      investor.last_login_at
                        ? new Date(investor.last_login_at).toLocaleString('id-ID', {
                            timeZone: 'Asia/Jakarta',
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          }) + ' WIB'
                        : 'Sesi pertama',
                    ],
                  ].map(([k, v]) => (
                    <div
                      key={k}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5"
                    >
                      <dt className="text-slate-500">{k}</dt>
                      <dd className="font-semibold text-slate-900">{v}</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-5 rounded-2xl border border-purple-100 bg-purple-50/70 p-4 text-xs leading-relaxed text-purple-900">
                  Jika ingin memperbarui nomor rekening pencairan atau data entitas, silakan{' '}
                  <a
                    href={`https://wa.me/6285815999953?text=${encodeURIComponent(
                      `Halo Admin Askara, saya ${investor.full_name} (@${investor.username}) ingin memperbarui data profil/rekening investor saya.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline"
                  >
                    hubungi admin Askara via WhatsApp
                  </a>
                  .
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">Ganti Password Akun</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Perbarui password akun investor Anda kapan saja. Password minimal 6 karakter.
                </p>

                {passwordMsg && (
                  <div
                    role="alert"
                    className={`mt-4 rounded-xl border p-3.5 text-sm font-medium ${
                      passwordMsg.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-red-200 bg-red-50 text-red-700'
                    }`}
                  >
                    {passwordMsg.text}
                  </div>
                )}

                <form onSubmit={handlePasswordChange} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700">
                      Password Saat Ini
                    </label>
                    <div className="mt-1.5">
                      <SecretInput
                        label="password saat ini"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="form-input"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700">
                      Password Baru
                    </label>
                    <div className="mt-1.5">
                      <SecretInput
                        label="password baru"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="form-input"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700">
                      Konfirmasi Password Baru
                    </label>
                    <div className="mt-1.5">
                      <SecretInput
                        label="konfirmasi password baru"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="form-input"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={passwordBusy}
                    className="w-full rounded-xl bg-[#4A00E0] px-5 py-3 text-sm font-bold text-white transition hover:bg-purple-800 disabled:opacity-50"
                  >
                    {passwordBusy ? 'Menyimpan Password...' : 'Simpan Password Baru'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      </main>

      <ProjectDetailModal
        holding={selectedHolding}
        transactions={transactions}
        onClose={() => setSelectedHolding(null)}
      />
    </div>
  )
}

function KpiCard({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: string
  detail: string
  tone: 'purple' | 'emerald' | 'blue' | 'amber' | 'slate'
}) {
  const accentMap = {
    purple: 'border-l-[#4A00E0]',
    emerald: 'border-l-emerald-500',
    blue: 'border-l-blue-500',
    amber: 'border-l-[#FF8C00]',
    slate: 'border-l-slate-700',
  }
  return (
    <div
      className={`rounded-2xl border border-slate-200/90 border-l-4 ${accentMap[tone]} bg-white p-5 shadow-sm`}
    >
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-2 break-words text-xl font-black tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-1.5 text-xs text-slate-500">{detail}</p>
    </div>
  )
}
