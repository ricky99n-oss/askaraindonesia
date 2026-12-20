'use client'

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import SecretInput from '@/components/anm/SecretInput'
import ActionMenu from './ActionMenu'
import InvestmentReport from './InvestmentReport'
import Modal from './InvestmentModal'
import {
  computeInvestmentCompensation,
  getJakartaTodayDateString,
} from '@/lib/investment/compensation'
import {
  formatDateID,
  formatIDR,
  PAYOUT_STATUS_META,
  PROJECT_STATUS_META,
  TX_STATUS_META,
  TX_TYPE_META,
  type EnrichedInvestorInvestment,
  type InvestmentProject,
  type InvestmentTransaction,
  type InvestmentTxStatus,
  type InvestmentTxType,
  type InvestorAccount,
  type InvestorStatus,
  type PayoutStatus,
  type ProjectStatus,
  type ProjectUpdateItem,
} from '@/lib/investment/types'

type AdminTab = 'report' | 'investors' | 'projects' | 'investments' | 'transactions'

type AdminPayload = {
  investors: InvestorAccount[]
  projects: InvestmentProject[]
  investments: EnrichedInvestorInvestment[]
  transactions: InvestmentTransaction[]
  projectUpdates: ProjectUpdateItem[]
  summary: {
    total_investors: number
    active_investors: number
    total_projects: number
    active_projects: number
    completed_projects: number
    total_invested_idr: number
    total_expected_return_idr: number
    total_realized_return_idr: number
    total_fixed_compensation_idr?: number
    total_accrued_daily_compensation_idr?: number
    total_compensation_idr: number
    overdue_investments_count?: number
  }
}

type InvestorFormState = {
  id: string
  username: string
  password: string
  full_name: string
  entity_name: string
  email: string
  phone: string
  bank_name: string
  bank_account: string
  bank_owner: string
  status: InvestorStatus
  notes: string
}

type ProjectFormState = {
  id: string
  project_code: string
  name: string
  category: string
  client_or_location: string
  description: string
  status: ProjectStatus
  progress_percent: string
  current_milestone: string
  target_budget_idr: string
  start_date: string
  target_end_date: string
  actual_end_date: string
  show_in_portfolio_showcase: boolean
}

type InvestmentFormState = {
  id: string
  investor_id: string
  project_id: string
  invested_amount_idr: string
  expected_return_idr: string
  realized_return_idr: string
  return_rate_percent: string
  compensation_idr: string
  daily_compensation_rate_percent: string
  daily_compensation_enabled: boolean
  daily_compensation_stop_date: string
  compensation_note: string
  investment_date: string
  maturity_date: string
  payout_status: PayoutStatus
  agreement_number: string
  notes: string
  autoRecordCapitalIn: boolean
}

type TxFormState = {
  id: string
  investment_id: string
  tx_type: InvestmentTxType
  amount_idr: string
  tx_date: string
  reference_code: string
  status: InvestmentTxStatus
  notes: string
  syncToInvestment: boolean
}

type UpdateFormState = {
  project_id: string
  project_name: string
  title: string
  progress_percent: string
  milestone_date: string
  description: string
  syncProjectProgress: boolean
}

const todayStr = getJakartaTodayDateString

const emptyInvestorForm = (): InvestorFormState => ({
  id: '',
  username: '',
  password: '',
  full_name: '',
  entity_name: '',
  email: '',
  phone: '',
  bank_name: '',
  bank_account: '',
  bank_owner: '',
  status: 'active',
  notes: '',
})

const emptyProjectForm = (): ProjectFormState => ({
  id: '',
  project_code: `PRJ-${new Date().getFullYear()}-`,
  name: '',
  category: 'IT & Infrastruktur',
  client_or_location: '',
  description: '',
  status: 'in_progress',
  progress_percent: '0',
  current_milestone: '',
  target_budget_idr: '0',
  start_date: todayStr(),
  target_end_date: '',
  actual_end_date: '',
  show_in_portfolio_showcase: true,
})

const emptyInvestmentForm = (
  investorId = '',
  projectId = ''
): InvestmentFormState => ({
  id: '',
  investor_id: investorId,
  project_id: projectId,
  invested_amount_idr: '',
  expected_return_idr: '0',
  realized_return_idr: '0',
  return_rate_percent: '0',
  compensation_idr: '0',
  daily_compensation_rate_percent: '0',
  daily_compensation_enabled: true,
  daily_compensation_stop_date: '',
  compensation_note: '',
  investment_date: todayStr(),
  maturity_date: '',
  payout_status: 'active',
  agreement_number: '',
  notes: '',
  autoRecordCapitalIn: true,
})

const emptyTxForm = (investmentId = ''): TxFormState => ({
  id: '',
  investment_id: investmentId,
  tx_type: 'return_payout',
  amount_idr: '',
  tx_date: todayStr(),
  reference_code: '',
  status: 'completed',
  notes: '',
  syncToInvestment: true,
})

function generateRandomPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#'
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (b) => chars[b % chars.length]).join('')
}

export default function AdminInvestmentClient() {
  const [data, setData] = useState<AdminPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [schemaMissing, setSchemaMissing] = useState(false)
  const [tab, setTab] = useState<AdminTab>('report')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [issuedCredential, setIssuedCredential] = useState<{
    fullName: string
    username: string
    password: string
  } | null>(null)

  // Modal states
  const [investorForm, setInvestorForm] = useState<InvestorFormState | null>(null)
  const [projectForm, setProjectForm] = useState<ProjectFormState | null>(null)
  const [investmentForm, setInvestmentForm] = useState<InvestmentFormState | null>(null)
  const [txForm, setTxForm] = useState<TxFormState | null>(null)
  const [updateForm, setUpdateForm] = useState<UpdateFormState | null>(null)

  const load = useCallback(async (clearNotice = false) => {
    setLoading(true)
    if (clearNotice) setNotice('')
    try {
      const response = await fetch('/api/internal/investment', { cache: 'no-store' })
      const payload = await response.json()
      if (payload.schemaMissing) {
        setSchemaMissing(true)
        setError(payload.error || 'Tabel database belum dibuat.')
        return
      }
      if (!response.ok) throw new Error(payload.error || 'Gagal memuat data investor.')
      setSchemaMissing(false)
      setError('')
      setData(payload as AdminPayload)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function mutate(
    method: 'POST' | 'PATCH' | 'DELETE',
    body: Record<string, unknown>,
    successMsg: string
  ) {
    if (busy) return null
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/internal/investment', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload.error || 'Operasi gagal.')
      await load()
      setNotice(successMsg)
      return payload
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operasi gagal.')
      return null
    } finally {
      setBusy(false)
    }
  }

  const investorMap = useMemo(
    () => new Map((data?.investors ?? []).map((inv) => [inv.id, inv])),
    [data]
  )
  const projectMap = useMemo(
    () => new Map((data?.projects ?? []).map((proj) => [proj.id, proj])),
    [data]
  )
  const investmentMap = useMemo(
    () => new Map((data?.investments ?? []).map((alloc) => [alloc.id, alloc])),
    [data]
  )

  const filteredInvestors = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = data?.investors ?? []
    if (!q) return list
    return list.filter((item) =>
      [item.username, item.full_name, item.entity_name, item.email, item.phone].some(
        (v) => String(v ?? '').toLowerCase().includes(q)
      )
    )
  }, [data, search])

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = data?.projects ?? []
    if (!q) return list
    return list.filter((item) =>
      [
        item.project_code,
        item.name,
        item.category,
        item.client_or_location,
        item.current_milestone,
      ].some((v) => String(v ?? '').toLowerCase().includes(q))
    )
  }, [data, search])

  const filteredInvestments = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = data?.investments ?? []
    if (!q) return list
    return list.filter((item) => {
      const inv = investorMap.get(item.investor_id)
      const proj = projectMap.get(item.project_id)
      return [
        inv?.full_name,
        inv?.username,
        proj?.name,
        proj?.project_code,
        item.agreement_number,
        item.compensation_note,
      ].some((v) => String(v ?? '').toLowerCase().includes(q))
    })
  }, [data, investorMap, projectMap, search])

  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = data?.transactions ?? []
    if (!q) return list
    return list.filter((item) => {
      const inv = investorMap.get(item.investor_id)
      const proj = projectMap.get(item.project_id)
      return [
        inv?.full_name,
        inv?.username,
        proj?.name,
        proj?.project_code,
        item.reference_code,
        item.notes,
        TX_TYPE_META[item.tx_type].label,
      ].some((v) => String(v ?? '').toLowerCase().includes(q))
    })
  }, [data, investorMap, projectMap, search])

  // Submit Handlers
  async function submitInvestor(e: FormEvent) {
    e.preventDefault()
    if (!investorForm) return
    const creating = !investorForm.id
    const res = await mutate(
      creating ? 'POST' : 'PATCH',
      {
        action: creating ? 'create_investor' : 'update_investor',
        ...investorForm,
      },
      creating
        ? 'Akun investor baru berhasil dibuat.'
        : 'Data akun investor berhasil diperbarui.'
    )
    if (res) {
      if (investorForm.password) {
        setIssuedCredential({
          fullName: investorForm.full_name,
          username: investorForm.username,
          password: investorForm.password,
        })
      }
      setInvestorForm(null)
    }
  }

  async function submitProject(e: FormEvent) {
    e.preventDefault()
    if (!projectForm) return
    const creating = !projectForm.id
    const res = await mutate(
      creating ? 'POST' : 'PATCH',
      {
        action: creating ? 'create_project' : 'update_project',
        ...projectForm,
        progress_percent: Number(projectForm.progress_percent),
        target_budget_idr: Number(projectForm.target_budget_idr || 0),
      },
      creating ? 'Proyek baru berhasil ditambahkan.' : 'Data proyek berhasil diperbarui.'
    )
    if (res) setProjectForm(null)
  }

  async function submitProjectUpdate(e: FormEvent) {
    e.preventDefault()
    if (!updateForm) return
    const res = await mutate(
      'POST',
      {
        action: 'create_project_update',
        ...updateForm,
        progress_percent: Number(updateForm.progress_percent),
      },
      'Timeline progress proyek berhasil ditambahkan.'
    )
    if (res) setUpdateForm(null)
  }

  async function submitInvestment(e: FormEvent) {
    e.preventDefault()
    if (!investmentForm) return
    const creating = !investmentForm.id
    const res = await mutate(
      creating ? 'POST' : 'PATCH',
      {
        action: creating ? 'create_investment' : 'update_investment',
        ...investmentForm,
        invested_amount_idr: Number(investmentForm.invested_amount_idr || 0),
        expected_return_idr: Number(investmentForm.expected_return_idr || 0),
        realized_return_idr: Number(investmentForm.realized_return_idr || 0),
        return_rate_percent: Number(investmentForm.return_rate_percent || 0),
        compensation_idr: Number(investmentForm.compensation_idr || 0),
        daily_compensation_rate_percent: Number(
          investmentForm.daily_compensation_rate_percent || 0
        ),
        daily_compensation_enabled: investmentForm.daily_compensation_enabled,
        daily_compensation_stop_date:
          investmentForm.daily_compensation_stop_date || '',
      },
      creating
        ? 'Alokasi investasi baru berhasil disimpan.'
        : 'Alokasi investasi, return & kompensasi berhasil diperbarui.'
    )
    if (res) setInvestmentForm(null)
  }

  async function submitTransaction(e: FormEvent) {
    e.preventDefault()
    if (!txForm) return
    const creating = !txForm.id
    const res = await mutate(
      creating ? 'POST' : 'PATCH',
      {
        action: creating ? 'create_transaction' : 'update_transaction',
        ...txForm,
        amount_idr: Number(txForm.amount_idr || 0),
      },
      creating
        ? 'Transaksi mutasi investasi berhasil dicatat.'
        : 'Transaksi mutasi berhasil diperbarui.'
    )
    if (res) setTxForm(null)
  }

  async function deleteRecord(action: string, id: string, label: string) {
    if (
      !window.confirm(
        `Hapus permanen ${label}? Data terkait di bawahnya juga dapat ikut terhapus.`
      )
    ) {
      return
    }
    await mutate('DELETE', { action, id }, `${label} berhasil dihapus.`)
  }

  return (
    <div className="investment-workspace mx-auto min-w-0 max-w-7xl space-y-6 text-slate-900">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start print:hidden">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-[#4A00E0]">
            Askara · Investor Relations
          </p>
          <h1 className="mt-1.5 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Portal Investor & Manajemen Proyek
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Kelola akun login investor, proyek yang ditangani, progress pengerjaan, jumlah
            investasi, return, kompensasi, dan riwayat mutasi.
          </p>
        </div>

        <div className="shrink-0">
          <Link
            href="/investment"
            target="_blank"
            className="investment-button border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            Buka Portal Investor ↗
          </Link>
        </div>
      </div>

      {/* SCHEMA SETUP ALERT */}
      {schemaMissing && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
          <p className="font-bold">Aktivasi Database Portal Investor Diperlukan</p>
          <p className="mt-1">
            Jalankan file migrasi{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              supabase/migrations/202612200001_investor_portal.sql
            </code>{' '}
            di Supabase SQL Editor pada proyek database utama Askara, lalu klik Muat Ulang.
          </p>
        </div>
      )}

      {/* CREDENTIAL COPY BANNER */}
      {issuedCredential && (
        <div className="rounded-2xl border border-purple-300 bg-purple-50 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-bold text-purple-950">
                Kredensial Login Investor Disimpan — {issuedCredential.fullName}
              </h2>
              <p className="mt-1 text-xs text-purple-800">
                Salin detail akses di bawah untuk dikirim ke investor (password tersimpan
                terenkripsi/hash di database).
              </p>
              <pre className="mt-3 overflow-x-auto rounded-xl bg-white p-3 font-mono text-xs text-slate-800 border border-purple-100">
{`Portal Investor : https://askaraindonesia.com/investment
Username        : ${issuedCredential.username}
Password        : ${issuedCredential.password}`}
              </pre>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(
                    `Portal Investor Askara Indonesia\nLink: https://askaraindonesia.com/investment\nUsername: ${issuedCredential.username}\nPassword: ${issuedCredential.password}`
                  )
                  setNotice('Kredensial berhasil disalin ke clipboard.')
                }}
                className="rounded-xl bg-[#4A00E0] px-4 py-2 text-xs font-bold text-white"
              >
                Salin Kredensial
              </button>
              <button
                type="button"
                onClick={() => setIssuedCredential(null)}
                className="rounded-xl border border-purple-200 bg-white px-3 py-2 text-xs font-semibold text-purple-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* TABS + SEARCH */}
      <div className="min-w-0 space-y-3 rounded-2xl border border-slate-200 bg-white p-3 print:hidden">
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" aria-label="Navigasi manajemen investasi">
          {(
            [
              ['report', 'Dashboard Report'],
              ['investors', `Investor (${data?.investors.length ?? 0})`],
              ['projects', `Proyek (${data?.projects.length ?? 0})`],
              ['investments', `Alokasi (${data?.investments.length ?? 0})`],
              ['transactions', `Transaksi (${data?.transactions.length ?? 0})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => { setTab(key); setSearch(''); setError('') }}
              className={`min-h-11 rounded-xl px-3 py-2 text-xs font-bold transition sm:whitespace-nowrap ${
                tab === key
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 gap-2">
          {tab !== 'report' && <>
          <label htmlFor="admin-investment-search" className="sr-only">Cari pada tab aktif</label>
          <input
            id="admin-investment-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari data..."
            className="min-w-0 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm outline-none focus:border-[#4A00E0] focus:bg-white sm:max-w-sm"
          />
          </>}
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            className="investment-button border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            {loading ? '...' : 'Refresh'}
          </button>
          </div>
          {tab !== 'report' && <button type="button"
            disabled={loading || busy || schemaMissing || !data || (tab === 'investments' && (!data.investors.length || !data.projects.length)) || (tab === 'transactions' && !data.investments.length)}
            onClick={() => {
              setError('')
              if (tab === 'investors') setInvestorForm(emptyInvestorForm())
              if (tab === 'projects') setProjectForm(emptyProjectForm())
              if (tab === 'investments') setInvestmentForm(emptyInvestmentForm(data?.investors[0]?.id, data?.projects[0]?.id))
              if (tab === 'transactions') setTxForm(emptyTxForm(data?.investments[0]?.id))
            }} className="investment-button w-full bg-[#4A00E0] text-white hover:bg-purple-800 sm:w-auto">
            + {tab === 'investors' ? 'Investor' : tab === 'projects' ? 'Proyek' : tab === 'investments' ? 'Alokasi Investasi' : 'Catat Transaksi'}
          </button>}
        </div>
        {tab === 'investments' && data && (!data.investors.length || !data.projects.length) && <p className="text-xs text-amber-800">Tambahkan investor dan proyek terlebih dahulu untuk membuat alokasi.</p>}
        {tab === 'transactions' && data && !data.investments.length && <p className="text-xs text-amber-800">Buat alokasi investasi terlebih dahulu untuk mencatat transaksi.</p>}
      </div>

      {tab === 'report' && (data ? <InvestmentReport investments={data.investments} transactions={data.transactions} name="Seluruh investor Askara" /> : <p role="status" className="p-6 text-center text-sm text-slate-500">{loading ? 'Memuat laporan investasi...' : 'Laporan belum tersedia. Muat ulang data untuk mencoba kembali.'}</p>)}

      {tab === 'report' && <div className="space-y-4"><h2 className="text-lg font-bold text-slate-900">Ringkasan keseluruhan</h2><p className="text-xs text-slate-500">Seluruh data investor dan alokasi, di luar filter periode laporan.</p>
      {/* SUMMARY STATS */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        <StatCard
          label="Total Investor"
          value={data?.summary.total_investors ?? '—'}
          sub={`${data?.summary.active_investors ?? 0} akun aktif`}
        />
        <StatCard
          label="Proyek Ditangani"
          value={data?.summary.total_projects ?? '—'}
          sub={`${data?.summary.active_projects ?? 0} berjalan · ${data?.summary.completed_projects ?? 0} selesai`}
        />
        <StatCard
          label="Total Modal Kelola"
          value={data ? formatIDR(data.summary.total_invested_idr) : '—'}
          sub="Akumulasi modal masuk"
        />
        <StatCard
          label="Target / Cair Return"
          value={data ? formatIDR(data.summary.total_expected_return_idr) : '—'}
          sub={
            data
              ? `Sudah cair: ${formatIDR(data.summary.total_realized_return_idr)}`
              : '—'
          }
        />
        <StatCard
          label="Total Kompensasi"
          value={data ? formatIDR(data.summary.total_compensation_idr) : '—'}
          sub={
            data && (data.summary.total_accrued_daily_compensation_idr ?? 0) > 0
              ? `Tetap: ${formatIDR(data.summary.total_fixed_compensation_idr ?? 0)} · Harian: ${formatIDR(data.summary.total_accrued_daily_compensation_idr ?? 0)}`
              : 'Kompensasi tetap & harian berjalan'
          }
        />
      </div>

      </div>}

      {/* TAB 1: INVESTORS CRUD */}
      {tab === 'investors' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="investment-crud-table w-full min-w-[900px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Investor & Entitas</th>
                  <th className="px-5 py-4 font-semibold">Username Login</th>
                  <th className="px-5 py-4 font-semibold">Kontak & Bank</th>
                  <th className="px-5 py-4 font-semibold">Portofolio</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && !data ? (
                  <EmptyRow cols={6} text="Memuat data investor..." />
                ) : filteredInvestors.length === 0 ? (
                  <EmptyRow
                    cols={6}
                    text="Belum ada user investor. Klik '+ Investor' untuk membuat akun."
                  />
                ) : (
                  filteredInvestors.map((inv) => {
                    const invAllocations = (data?.investments ?? []).filter(
                      (a) => a.investor_id === inv.id
                    )
                    const totalModal = invAllocations.reduce(
                      (s, a) => s + a.invested_amount_idr,
                      0
                    )
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <p className="font-bold text-slate-900">{inv.full_name}</p>
                          <p className="text-xs text-slate-500">
                            {inv.entity_name || 'Personal'}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <code className="rounded-lg bg-purple-50 px-2.5 py-1 font-mono text-xs font-bold text-[#4A00E0]">
                            @{inv.username}
                          </code>
                          <p className="mt-1 text-[11px] text-slate-400">
                            Login terakhir:{' '}
                            {inv.last_login_at
                              ? formatDateID(inv.last_login_at)
                              : 'Belum pernah'}
                          </p>
                        </td>
                        <td className="px-5 py-4 text-xs text-slate-600">
                          <p>{inv.phone || inv.email || '—'}</p>
                          <p className="mt-1 text-slate-400">
                            {inv.bank_name
                              ? `${inv.bank_name} · ${inv.bank_account}`
                              : 'Rekening belum diisi'}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-bold text-slate-900">
                            {formatIDR(totalModal)}
                          </p>
                          <p className="text-xs text-slate-500">
                            {invAllocations.length} proyek
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold ${
                              inv.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {inv.status === 'active' ? 'Aktif' : 'Ditangguhkan'}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <ActionMenu label="Kelola investor" disabled={busy}>
                            <button
                              type="button"
                              onClick={() =>
                                setInvestmentForm(
                                  emptyInvestmentForm(
                                    inv.id,
                                    data?.projects[0]?.id ?? ''
                                  )
                                )
                              }
                              disabled={!data?.projects.length}
                              className="rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-40"
                            >
                              + Investasi
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setInvestorForm({
                                  id: inv.id,
                                  username: inv.username,
                                  password: '',
                                  full_name: inv.full_name,
                                  entity_name: inv.entity_name,
                                  email: inv.email,
                                  phone: inv.phone,
                                  bank_name: inv.bank_name,
                                  bank_account: inv.bank_account,
                                  bank_owner: inv.bank_owner,
                                  status: inv.status,
                                  notes: inv.notes,
                                })
                              }
                              className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100"
                            >
                              Edit / Reset PW
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void deleteRecord(
                                  'delete_investor',
                                  inv.id,
                                  `investor ${inv.full_name}`
                                )
                              }
                              className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                            >
                              Hapus
                            </button>
                          </ActionMenu>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PROJECTS CRUD */}
      {tab === 'projects' && (
        <div className="space-y-4">
          {filteredProjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              Belum ada proyek. Klik <strong>+ Proyek</strong> untuk menambahkan proyek yang
              ditangani Askara.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredProjects.map((proj) => {
                const statusMeta = PROJECT_STATUS_META[proj.status]
                const updates = (data?.projectUpdates ?? []).filter(
                  (u) => u.project_id === proj.id
                )
                const investorCount = new Set(
                  (data?.investments ?? [])
                    .filter((i) => i.project_id === proj.id)
                    .map((i) => i.investor_id)
                ).size
                return (
                  <div
                    key={proj.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-700">
                            {proj.project_code}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-slate-500">
                          {investorCount} investor terhubung
                        </span>
                      </div>

                      <h3 className="mt-2.5 text-lg font-extrabold text-slate-900">
                        {proj.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {proj.category}
                        {proj.client_or_location ? ` · ${proj.client_or_location}` : ''}
                      </p>

                      <div className="mt-4 rounded-xl bg-slate-50 p-3.5">
                        <div className="flex justify-between text-xs font-bold">
                          <span className="text-slate-700">
                            {proj.current_milestone || 'Tahap berjalan'}
                          </span>
                          <span className="text-[#4A00E0]">{proj.progress_percent}%</span>
                        </div>
                        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            style={{ width: `${proj.progress_percent}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-[#4A00E0] to-[#FF8C00]"
                          />
                        </div>
                      </div>

                      {updates.length > 0 && (
                        <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Update Progress Terbaru
                          </p>
                          {updates.slice(0, 3).map((upd) => (
                            <div
                              key={upd.id}
                              className="flex items-center justify-between gap-2 text-xs text-slate-600"
                            >
                              <span className="truncate">
                                • {formatDateID(upd.milestone_date)} — <strong>{upd.title}</strong>{' '}
                                ({upd.progress_percent}%)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void deleteRecord(
                                    'delete_project_update',
                                    upd.id,
                                    `update milestone "${upd.title}"`
                                  )
                                }
                                className="shrink-0 text-[11px] font-semibold text-red-500 hover:underline"
                              >
                                Hapus
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={() =>
                          setUpdateForm({
                            project_id: proj.id,
                            project_name: proj.name,
                            title: '',
                            progress_percent: String(proj.progress_percent),
                            milestone_date: todayStr(),
                            description: '',
                            syncProjectProgress: true,
                          })
                        }
                        className="rounded-lg bg-purple-50 px-3 py-1.5 text-xs font-bold text-[#4A00E0] hover:bg-purple-100"
                      >
                        + Update Progress & Timeline
                      </button>
                      <ActionMenu label="Kelola proyek" disabled={busy}>
                        <button
                          type="button"
                          onClick={() =>
                            setProjectForm({
                              id: proj.id,
                              project_code: proj.project_code,
                              name: proj.name,
                              category: proj.category,
                              client_or_location: proj.client_or_location,
                              description: proj.description,
                              status: proj.status,
                              progress_percent: String(proj.progress_percent),
                              current_milestone: proj.current_milestone,
                              target_budget_idr: String(proj.target_budget_idr),
                              start_date: proj.start_date || '',
                              target_end_date: proj.target_end_date || '',
                              actual_end_date: proj.actual_end_date || '',
                              show_in_portfolio_showcase: proj.show_in_portfolio_showcase,
                            })
                          }
                          className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100"
                        >
                          Edit Proyek
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteRecord(
                              'delete_project',
                              proj.id,
                              `proyek ${proj.name}`
                            )
                          }
                          className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                        >
                          Hapus
                        </button>
                      </ActionMenu>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ALLOCATIONS / INVESTMENTS CRUD */}
      {tab === 'investments' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="investment-crud-table w-full min-w-[1050px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4 font-semibold">Investor</th>
                  <th className="px-5 py-4 font-semibold">Proyek & Progress</th>
                  <th className="px-5 py-4 font-semibold">Jumlah Investasi</th>
                  <th className="px-5 py-4 font-semibold">Return (Target / Cair)</th>
                  <th className="px-5 py-4 font-semibold">Kompensasi</th>
                  <th className="px-5 py-4 font-semibold">Status</th>
                  <th className="px-5 py-4 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvestments.length === 0 ? (
                  <EmptyRow
                    cols={7}
                    text="Belum ada alokasi investasi. Klik '+ Alokasi Investasi' untuk menghubungkan investor ke proyek."
                  />
                ) : (
                  filteredInvestments.map((alloc) => {
                    const inv = investorMap.get(alloc.investor_id)
                    const proj = projectMap.get(alloc.project_id)
                    const payoutMeta = PAYOUT_STATUS_META[alloc.payout_status]
                    return (
                      <tr key={alloc.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-4">
                          <p className="font-bold text-slate-900">
                            {inv?.full_name || '—'}
                          </p>
                          <p className="text-xs text-slate-500">
                            @{inv?.username || '—'}
                            {alloc.agreement_number ? ` · ${alloc.agreement_number}` : ''}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-bold text-slate-900">{proj?.name || '—'}</p>
                          <p className="text-xs text-slate-500">
                            {proj?.project_code} · Progress {proj?.progress_percent ?? 0}%
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-extrabold text-slate-900">
                            {formatIDR(alloc.invested_amount_idr)}
                          </p>
                          <p className="text-xs text-slate-400">
                            Tgl: {formatDateID(alloc.investment_date)}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-bold text-emerald-700">
                            {formatIDR(alloc.expected_return_idr)} ({alloc.return_rate_percent}%)
                          </p>
                          <p className="text-xs text-[#4A00E0]">
                            Cair: {formatIDR(alloc.realized_return_idr)}
                          </p>
                        </td>
                        <td className="px-5 py-4">
                          <p className="font-bold text-amber-700">
                            {formatIDR(alloc.total_compensation_idr)}
                          </p>
                          {alloc.daily_compensation_rate_percent > 0 && (
                            <p className="mt-0.5 text-[11px] font-semibold text-amber-800">
                              {alloc.daily_compensation_rate_percent}%/hr (
                              {formatIDR(alloc.daily_compensation_per_day_idr)}/hr)
                              {alloc.daily_compensation_status === 'running'
                                ? ` · Berjalan ${alloc.overdue_days} hr`
                                : alloc.daily_compensation_status === 'stopped' &&
                                    alloc.overdue_days > 0
                                  ? ` · Stop ${alloc.overdue_days} hr`
                                  : alloc.daily_compensation_status === 'not_due'
                                    ? ' · Menunggu JT'
                                    : ''}
                            </p>
                          )}
                          {alloc.compensation_note && (
                            <p className="max-w-[200px] truncate text-xs text-slate-500">
                              {alloc.compensation_note}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${payoutMeta.badgeClass}`}
                          >
                            {payoutMeta.label}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-right">
                          <ActionMenu label="Kelola alokasi" disabled={busy}>
                            <button
                              type="button"
                              onClick={() => setTxForm(emptyTxForm(alloc.id))}
                              className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                            >
                              + Mutasi
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setInvestmentForm({
                                  id: alloc.id,
                                  investor_id: alloc.investor_id,
                                  project_id: alloc.project_id,
                                  invested_amount_idr: String(alloc.invested_amount_idr),
                                  expected_return_idr: String(alloc.expected_return_idr),
                                  realized_return_idr: String(alloc.realized_return_idr),
                                  return_rate_percent: String(alloc.return_rate_percent),
                                  compensation_idr: String(alloc.compensation_idr),
                                  daily_compensation_rate_percent: String(
                                    alloc.daily_compensation_rate_percent ?? 0
                                  ),
                                  daily_compensation_enabled:
                                    alloc.daily_compensation_enabled !== false,
                                  daily_compensation_stop_date:
                                    alloc.daily_compensation_stop_date || '',
                                  compensation_note: alloc.compensation_note,
                                  investment_date: alloc.investment_date,
                                  maturity_date: alloc.maturity_date || '',
                                  payout_status: alloc.payout_status,
                                  agreement_number: alloc.agreement_number,
                                  notes: alloc.notes,
                                  autoRecordCapitalIn: false,
                                })
                              }
                              className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void deleteRecord(
                                  'delete_investment',
                                  alloc.id,
                                  `alokasi ${inv?.full_name ?? ''} di ${proj?.name ?? ''}`
                                )
                              }
                              className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                            >
                              Hapus
                            </button>
                          </ActionMenu>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: TRANSACTIONS CRUD */}
      {tab === 'transactions' && (
        <div className="space-y-4">


          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="investment-crud-table w-full min-w-[950px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-semibold">Tanggal</th>
                    <th className="px-5 py-4 font-semibold">Investor & Proyek</th>
                    <th className="px-5 py-4 font-semibold">Jenis</th>
                    <th className="px-5 py-4 font-semibold">Nominal</th>
                    <th className="px-5 py-4 font-semibold">Ref & Catatan</th>
                    <th className="px-5 py-4 font-semibold">Status</th>
                    <th className="px-5 py-4 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.length === 0 ? (
                    <EmptyRow
                      cols={7}
                      text="Belum ada transaksi tercatat."
                    />
                  ) : (
                    filteredTransactions.map((tx) => {
                      const inv = investorMap.get(tx.investor_id)
                      const proj = projectMap.get(tx.project_id)
                      const typeMeta = TX_TYPE_META[tx.tx_type]
                      const statusMeta = TX_STATUS_META[tx.status]
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50/70">
                          <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                            {formatDateID(tx.tx_date)}
                          </td>
                          <td className="px-5 py-4">
                            <p className="font-bold text-slate-900">
                              {inv?.full_name || '—'}
                            </p>
                            <p className="text-xs text-slate-500">
                              {proj?.project_code} · {proj?.name || '—'}
                            </p>
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full border px-2.5 py-1 text-xs font-bold ${typeMeta.badgeClass}`}
                            >
                              {typeMeta.label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-4 font-extrabold text-slate-900">
                            {formatIDR(tx.amount_idr)}
                          </td>
                          <td className="max-w-xs px-5 py-4 text-xs text-slate-600">
                            {tx.reference_code && (
                              <p className="font-mono font-semibold text-slate-800">
                                {tx.reference_code}
                              </p>
                            )}
                            <p>{tx.notes || '—'}</p>
                          </td>
                          <td className="px-5 py-4">
                            <span
                              className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${statusMeta.badgeClass}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-right">
                            <ActionMenu label="Kelola transaksi" disabled={busy}>
                              <button
                                type="button"
                                onClick={() =>
                                  setTxForm({
                                    id: tx.id,
                                    investment_id: tx.investment_id,
                                    tx_type: tx.tx_type,
                                    amount_idr: String(tx.amount_idr),
                                    tx_date: tx.tx_date,
                                    reference_code: tx.reference_code,
                                    status: tx.status,
                                    notes: tx.notes,
                                    syncToInvestment: false,
                                  })
                                }
                                className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void deleteRecord(
                                    'delete_transaction',
                                    tx.id,
                                    `transaksi ${tx.reference_code || formatIDR(tx.amount_idr)}`
                                  )
                                }
                                className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600"
                              >
                                Hapus
                              </button>
                            </ActionMenu>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: INVESTOR FORM */}
      {investorForm && (
        <Modal
          error={error}
          title={investorForm.id ? 'Edit Akun Investor' : 'Tambah User Investor Baru'}
          onClose={() => !busy && setInvestorForm(null)}
        >
          <form onSubmit={submitInvestor} className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama Lengkap / PIC *">
              <input
                required
                value={investorForm.full_name}
                onChange={(e) =>
                  setInvestorForm({ ...investorForm, full_name: e.target.value })
                }
                className="form-input"
              />
            </Field>
            <Field label="Perusahaan / Entitas">
              <input
                value={investorForm.entity_name}
                onChange={(e) =>
                  setInvestorForm({ ...investorForm, entity_name: e.target.value })
                }
                placeholder="Misal: PT Nusantara Capital"
                className="form-input"
              />
            </Field>
            <Field label="Username Login *" hint="Tanpa spasi, huruf kecil">
              <input
                required
                pattern="^[a-z0-9._-]{3,50}$"
                value={investorForm.username}
                onChange={(e) =>
                  setInvestorForm({
                    ...investorForm,
                    username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''),
                  })
                }
                placeholder="contoh: budi_investor"
                className="form-input"
              />
            </Field>
            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-700">
                  {investorForm.id ? 'Password Baru (opsional)' : 'Password Login *'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setInvestorForm({
                      ...investorForm,
                      password: generateRandomPassword(),
                    })
                  }
                  className="text-xs font-bold text-[#4A00E0] hover:underline"
                >
                  Generate Acak
                </button>
              </div>
              <div className="mt-1.5">
                <SecretInput
                  label="password investor"
                  required={!investorForm.id}
                  minLength={6}
                  value={investorForm.password}
                  onChange={(e) =>
                    setInvestorForm({ ...investorForm, password: e.target.value })
                  }
                  placeholder={
                    investorForm.id
                      ? 'Kosongkan jika tidak mengubah'
                      : 'Minimal 6 karakter'
                  }
                  className="form-input"
                />
              </div>
            </div>
            <Field label="Email">
              <input
                type="email"
                value={investorForm.email}
                onChange={(e) =>
                  setInvestorForm({ ...investorForm, email: e.target.value })
                }
                className="form-input"
              />
            </Field>
            <Field label="No. WhatsApp / Telepon">
              <input
                value={investorForm.phone}
                onChange={(e) =>
                  setInvestorForm({ ...investorForm, phone: e.target.value })
                }
                className="form-input"
              />
            </Field>
            <Field label="Bank Pencairan">
              <input
                value={investorForm.bank_name}
                onChange={(e) =>
                  setInvestorForm({ ...investorForm, bank_name: e.target.value })
                }
                placeholder="BCA / Mandiri / BRI"
                className="form-input"
              />
            </Field>
            <Field label="No. Rekening">
              <input
                value={investorForm.bank_account}
                onChange={(e) =>
                  setInvestorForm({ ...investorForm, bank_account: e.target.value })
                }
                className="form-input"
              />
            </Field>
            <Field label="Atas Nama Rekening">
              <input
                value={investorForm.bank_owner}
                onChange={(e) =>
                  setInvestorForm({ ...investorForm, bank_owner: e.target.value })
                }
                className="form-input"
              />
            </Field>
            <Field label="Status Akun">
              <select
                value={investorForm.status}
                onChange={(e) =>
                  setInvestorForm({
                    ...investorForm,
                    status: e.target.value as InvestorStatus,
                  })
                }
                className="form-input"
              >
                <option value="active">Aktif (Bisa Login)</option>
                <option value="suspended">Ditangguhkan</option>
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Catatan Internal Admin">
                <textarea
                  rows={2}
                  value={investorForm.notes}
                  onChange={(e) =>
                    setInvestorForm({ ...investorForm, notes: e.target.value })
                  }
                  className="form-input resize-y"
                />
              </Field>
            </div>
            <ModalFooter
              busy={busy}
              onCancel={() => setInvestorForm(null)}
              submitLabel={investorForm.id ? 'Simpan Perubahan' : 'Buat Akun Investor'}
            />
          </form>
        </Modal>
      )}

      {/* MODAL: PROJECT FORM */}
      {projectForm && (
        <Modal
          error={error}
          title={projectForm.id ? 'Edit Proyek' : 'Tambah Proyek Baru'}
          onClose={() => !busy && setProjectForm(null)}
        >
          <form onSubmit={submitProject} className="grid gap-4 sm:grid-cols-2">
            <Field label="Kode Proyek *">
              <input
                required
                value={projectForm.project_code}
                onChange={(e) =>
                  setProjectForm({
                    ...projectForm,
                    project_code: e.target.value.toUpperCase(),
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="Kategori">
              <input
                value={projectForm.category}
                onChange={(e) =>
                  setProjectForm({ ...projectForm, category: e.target.value })
                }
                className="form-input"
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Nama Proyek *">
                <input
                  required
                  value={projectForm.name}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, name: e.target.value })
                  }
                  placeholder="Contoh: Infrastruktur CCTV & Fiber Optic Ubud"
                  className="form-input"
                />
              </Field>
            </div>
            <Field label="Klien / Lokasi">
              <input
                value={projectForm.client_or_location}
                onChange={(e) =>
                  setProjectForm({
                    ...projectForm,
                    client_or_location: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="Status Proyek">
              <select
                value={projectForm.status}
                onChange={(e) =>
                  setProjectForm({
                    ...projectForm,
                    status: e.target.value as ProjectStatus,
                  })
                }
                className="form-input"
              >
                {Object.entries(PROJECT_STATUS_META).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label={`Progress Pengerjaan (${projectForm.progress_percent}%)`}>
                <div className="flex items-center gap-4">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={projectForm.progress_percent}
                    onChange={(e) =>
                      setProjectForm({
                        ...projectForm,
                        progress_percent: e.target.value,
                      })
                    }
                    className="flex-1 accent-[#4A00E0]"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    required
                    value={projectForm.progress_percent}
                    onChange={(e) =>
                      setProjectForm({
                        ...projectForm,
                        progress_percent: e.target.value,
                      })
                    }
                    className="form-input w-24"
                  />
                </div>
              </Field>
            </div>
            <Field label="Tahap / Milestone Saat Ini">
              <input
                value={projectForm.current_milestone}
                onChange={(e) =>
                  setProjectForm({
                    ...projectForm,
                    current_milestone: e.target.value,
                  })
                }
                placeholder="Misal: Penarikan Kabel & Terminasi"
                className="form-input"
              />
            </Field>
            <Field label="Estimasi Total Nilai Proyek (Rp)">
              <input
                type="number"
                min={0}
                value={projectForm.target_budget_idr}
                onChange={(e) =>
                  setProjectForm({
                    ...projectForm,
                    target_budget_idr: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="Tanggal Mulai">
              <input
                type="date"
                value={projectForm.start_date}
                onChange={(e) =>
                  setProjectForm({ ...projectForm, start_date: e.target.value })
                }
                className="form-input"
              />
            </Field>
            <Field label="Target Selesai">
              <input
                type="date"
                value={projectForm.target_end_date}
                onChange={(e) =>
                  setProjectForm({
                    ...projectForm,
                    target_end_date: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Deskripsi Proyek">
                <textarea
                  rows={3}
                  value={projectForm.description}
                  onChange={(e) =>
                    setProjectForm({ ...projectForm, description: e.target.value })
                  }
                  className="form-input resize-y"
                />
              </Field>
            </div>
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={projectForm.show_in_portfolio_showcase}
                onChange={(e) =>
                  setProjectForm({
                    ...projectForm,
                    show_in_portfolio_showcase: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#4A00E0]"
              />
              <span>Tampilkan di tab &ldquo;Proyek Askara&rdquo; pada Portal Investor</span>
            </label>
            <ModalFooter
              busy={busy}
              onCancel={() => setProjectForm(null)}
              submitLabel={projectForm.id ? 'Simpan Perubahan Proyek' : 'Buat Proyek'}
            />
          </form>
        </Modal>
      )}

      {/* MODAL: PROJECT PROGRESS UPDATE */}
      {updateForm && (
        <Modal
          error={error}
          title={`Update Progress — ${updateForm.project_name}`}
          onClose={() => !busy && setUpdateForm(null)}
        >
          <form onSubmit={submitProjectUpdate} className="space-y-4">
            <Field label="Judul Tahap / Milestone *">
              <input
                required
                value={updateForm.title}
                onChange={(e) =>
                  setUpdateForm({ ...updateForm, title: e.target.value })
                }
                placeholder="Contoh: Pemasangan 16 Titik Kamera Selesai"
                className="form-input"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`Progress Baru (${updateForm.progress_percent}%)`}>
                <input
                  type="number"
                  min={0}
                  max={100}
                  required
                  value={updateForm.progress_percent}
                  onChange={(e) =>
                    setUpdateForm({
                      ...updateForm,
                      progress_percent: e.target.value,
                    })
                  }
                  className="form-input"
                />
              </Field>
              <Field label="Tanggal Update *">
                <input
                  type="date"
                  required
                  value={updateForm.milestone_date}
                  onChange={(e) =>
                    setUpdateForm({
                      ...updateForm,
                      milestone_date: e.target.value,
                    })
                  }
                  className="form-input"
                />
              </Field>
            </div>
            <Field label="Detail Catatan Lapangan">
              <textarea
                rows={3}
                value={updateForm.description}
                onChange={(e) =>
                  setUpdateForm({ ...updateForm, description: e.target.value })
                }
                className="form-input resize-y"
              />
            </Field>
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={updateForm.syncProjectProgress}
                onChange={(e) =>
                  setUpdateForm({
                    ...updateForm,
                    syncProjectProgress: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#4A00E0]"
              />
              <span>
                Perbarui otomatis persentase & milestone proyek utama (100% menandai
                proyek Selesai)
              </span>
            </label>
            <ModalFooter
              busy={busy}
              onCancel={() => setUpdateForm(null)}
              submitLabel="Simpan Update Progress"
            />
          </form>
        </Modal>
      )}

      {/* MODAL: INVESTMENT ALLOCATION CRUD */}
      {investmentForm && (
        <Modal
          error={error}
          title={
            investmentForm.id
              ? 'Edit Investasi, Return & Kompensasi'
              : 'Tambah Alokasi Investasi Investor'
          }
          onClose={() => !busy && setInvestmentForm(null)}
        >
          <form onSubmit={submitInvestment} className="grid gap-4 sm:grid-cols-2">
            <Field label="Investor *">
              <select
                required
                value={investmentForm.investor_id}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    investor_id: e.target.value,
                  })
                }
                className="form-input"
              >
                <option value="" disabled>
                  Pilih Investor
                </option>
                {(data?.investors ?? []).map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.full_name} (@{inv.username})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Proyek *">
              <select
                required
                value={investmentForm.project_id}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    project_id: e.target.value,
                  })
                }
                className="form-input"
              >
                <option value="" disabled>
                  Pilih Proyek
                </option>
                {(data?.projects ?? []).map((proj) => (
                  <option key={proj.id} value={proj.id}>
                    {proj.project_code} · {proj.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Jumlah Investasi (Rp) *">
              <input
                type="number"
                min={0}
                required
                value={investmentForm.invested_amount_idr}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    invested_amount_idr: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="ROI / Persentase Return (%)">
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  value={investmentForm.return_rate_percent}
                  onChange={(e) =>
                    setInvestmentForm({
                      ...investmentForm,
                      return_rate_percent: e.target.value,
                    })
                  }
                  className="form-input"
                />
                <button
                  type="button"
                  onClick={() => {
                    const modal = Number(investmentForm.invested_amount_idr || 0)
                    const rate = Number(investmentForm.return_rate_percent || 0)
                    if (modal > 0) {
                      setInvestmentForm({
                        ...investmentForm,
                        expected_return_idr: String(Math.round((modal * rate) / 100)),
                      })
                    }
                  }}
                  className="shrink-0 rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-[#4A00E0] hover:bg-purple-50"
                >
                  Hitung Rp
                </button>
              </div>
            </Field>
            <Field label="Target Return (Rp)">
              <input
                type="number"
                min={0}
                required
                value={investmentForm.expected_return_idr}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    expected_return_idr: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="Return Terealisasi / Cair (Rp)">
              <input
                type="number"
                min={0}
                required
                value={investmentForm.realized_return_idr}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    realized_return_idr: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="Kompensasi Tetap / Tambahan (Rp)">
              <input
                type="number"
                min={0}
                required
                value={investmentForm.compensation_idr}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    compensation_idr: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="Status Pencairan">
              <select
                value={investmentForm.payout_status}
                onChange={(e) => {
                  const nextStatus = e.target.value as PayoutStatus
                  const shouldAutoStop =
                    nextStatus === 'settled' &&
                    !investmentForm.daily_compensation_stop_date &&
                    Number(investmentForm.daily_compensation_rate_percent || 0) > 0 &&
                    Boolean(investmentForm.maturity_date)
                  setInvestmentForm({
                    ...investmentForm,
                    payout_status: nextStatus,
                    daily_compensation_stop_date: shouldAutoStop
                      ? getJakartaTodayDateString()
                      : investmentForm.daily_compensation_stop_date,
                  })
                }}
                className="form-input"
              >
                {Object.entries(PAYOUT_STATUS_META).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="Kompensasi Harian Lewat JT (%)"
              hint="Per hari × Investasi"
            >
              <input
                type="number"
                min={0}
                max={100}
                step="0.0001"
                value={investmentForm.daily_compensation_rate_percent}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    daily_compensation_rate_percent: e.target.value,
                  })
                }
                placeholder="Contoh: 0.1 atau 0.5"
                className="form-input"
              />
            </Field>
            <Field label="Batas Stop Kompensasi Harian" hint="Opsional">
              <div className="flex gap-2">
                <input
                  type="date"
                  value={investmentForm.daily_compensation_stop_date}
                  onChange={(e) =>
                    setInvestmentForm({
                      ...investmentForm,
                      daily_compensation_stop_date: e.target.value,
                    })
                  }
                  className="form-input"
                />
                {investmentForm.daily_compensation_stop_date ? (
                  <button
                    type="button"
                    onClick={() =>
                      setInvestmentForm({
                        ...investmentForm,
                        daily_compensation_stop_date: '',
                      })
                    }
                    className="shrink-0 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Reset
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setInvestmentForm({
                        ...investmentForm,
                        daily_compensation_stop_date: getJakartaTodayDateString(),
                      })
                    }
                    className="shrink-0 rounded-lg border border-slate-200 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Hari Ini
                  </button>
                )}
              </div>
            </Field>
            <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={investmentForm.daily_compensation_enabled}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    daily_compensation_enabled: e.target.checked,
                  })
                }
                className="h-4 w-4 accent-[#4A00E0]"
              />
              <span>
                Aktifkan kompensasi harian otomatis berjalan saat melewati tanggal jatuh
                tempo
              </span>
            </label>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950 sm:col-span-2">
              {(() => {
                const preview = computeInvestmentCompensation({
                  invested_amount_idr: Number(investmentForm.invested_amount_idr || 0),
                  compensation_idr: Number(investmentForm.compensation_idr || 0),
                  daily_compensation_rate_percent: Number(
                    investmentForm.daily_compensation_rate_percent || 0
                  ),
                  daily_compensation_enabled: investmentForm.daily_compensation_enabled,
                  daily_compensation_stop_date:
                    investmentForm.daily_compensation_stop_date || null,
                  maturity_date: investmentForm.maturity_date || null,
                  payout_status: investmentForm.payout_status,
                })
                return (
                  <div className="space-y-1">
                    <p className="font-bold text-amber-900">
                      Simulasi Kompensasi Harian Otomatis (Hari ini WIB)
                    </p>
                    <p>
                      Tarif per hari:{' '}
                      <strong>{formatIDR(preview.daily_compensation_per_day_idr)}</strong> (
                      {Number(investmentForm.daily_compensation_rate_percent || 0)}% ×{' '}
                      {formatIDR(Number(investmentForm.invested_amount_idr || 0))})
                    </p>
                    {!investmentForm.maturity_date &&
                    Number(investmentForm.daily_compensation_rate_percent || 0) > 0 ? (
                      <p className="font-semibold text-rose-700">
                        Isi Tanggal Jatuh Tempo di bawah agar kompensasi harian dapat
                        berjalan otomatis.
                      </p>
                    ) : (
                      <p>
                        Hari terlambat terhitung: <strong>{preview.overdue_days} hari</strong> ·
                        Berjalan: <strong>{formatIDR(preview.accrued_daily_compensation_idr)}</strong>{' '}
                        · Total Efektif: <strong>{formatIDR(preview.total_compensation_idr)}</strong>
                      </p>
                    )}
                  </div>
                )
              })()}
            </div>
            <div className="sm:col-span-2">
              <Field label="Keterangan Kompensasi">
                <input
                  value={investmentForm.compensation_note}
                  onChange={(e) =>
                    setInvestmentForm({
                      ...investmentForm,
                      compensation_note: e.target.value,
                    })
                  }
                  placeholder="Misal: Kompensasi perpanjangan durasi proyek 30 hari / bonus SLA"
                  className="form-input"
                />
              </Field>
            </div>
            <Field label="Tanggal Investasi *">
              <input
                type="date"
                required
                value={investmentForm.investment_date}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    investment_date: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="Tanggal Jatuh Tempo">
              <input
                type="date"
                value={investmentForm.maturity_date}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    maturity_date: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="No. PKS / Perjanjian">
              <input
                value={investmentForm.agreement_number}
                onChange={(e) =>
                  setInvestmentForm({
                    ...investmentForm,
                    agreement_number: e.target.value,
                  })
                }
                className="form-input"
              />
            </Field>
            <Field label="Catatan Tambahan">
              <input
                value={investmentForm.notes}
                onChange={(e) =>
                  setInvestmentForm({ ...investmentForm, notes: e.target.value })
                }
                className="form-input"
              />
            </Field>
            {!investmentForm.id && (
              <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={investmentForm.autoRecordCapitalIn}
                  onChange={(e) =>
                    setInvestmentForm({
                      ...investmentForm,
                      autoRecordCapitalIn: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-[#4A00E0]"
                />
                <span>
                  Catat otomatis setoran modal ini di Riwayat Transaksi Investor
                </span>
              </label>
            )}
            <ModalFooter
              busy={busy}
              onCancel={() => setInvestmentForm(null)}
              submitLabel={
                investmentForm.id ? 'Simpan Perubahan' : 'Simpan Alokasi Investasi'
              }
            />
          </form>
        </Modal>
      )}

      {/* MODAL: TRANSACTION CRUD */}
      {txForm && (
        <Modal
          error={error}
          title={txForm.id ? 'Edit Transaksi Mutasi' : 'Catat Transaksi / Pencairan'}
          onClose={() => !busy && setTxForm(null)}
        >
          <form onSubmit={submitTransaction} className="grid gap-4 sm:grid-cols-2">
            {!txForm.id ? (
              <div className="sm:col-span-2">
                <Field label="Alokasi Investasi *">
                  <select
                    required
                    value={txForm.investment_id}
                    onChange={(e) =>
                      setTxForm({ ...txForm, investment_id: e.target.value })
                    }
                    className="form-input"
                  >
                    {(data?.investments ?? []).map((alloc) => {
                      const inv = investorMap.get(alloc.investor_id)
                      const proj = projectMap.get(alloc.project_id)
                      return (
                        <option key={alloc.id} value={alloc.id}>
                          {inv?.full_name} — {proj?.name} ({formatIDR(alloc.invested_amount_idr)})
                        </option>
                      )
                    })}
                  </select>
                </Field>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 sm:col-span-2">
                Alokasi:{' '}
                <strong>
                  {investorMap.get(investmentMap.get(txForm.investment_id)?.investor_id ?? '')
                    ?.full_name ?? 'Investor'}
                </strong>{' '}
                —{' '}
                {projectMap.get(investmentMap.get(txForm.investment_id)?.project_id ?? '')
                  ?.name ?? 'Proyek'}
              </div>
            )}

            <Field label="Jenis Mutasi *">
              <select
                value={txForm.tx_type}
                onChange={(e) =>
                  setTxForm({
                    ...txForm,
                    tx_type: e.target.value as InvestmentTxType,
                  })
                }
                className="form-input"
              >
                {Object.entries(TX_TYPE_META).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nominal (Rp) *">
              <input
                type="number"
                min={0}
                required
                value={txForm.amount_idr}
                onChange={(e) =>
                  setTxForm({ ...txForm, amount_idr: e.target.value })
                }
                className="form-input"
              />
            </Field>
            <Field label="Tanggal Transaksi *">
              <input
                type="date"
                required
                value={txForm.tx_date}
                onChange={(e) =>
                  setTxForm({ ...txForm, tx_date: e.target.value })
                }
                className="form-input"
              />
            </Field>
            <Field label="Status *">
              <select
                value={txForm.status}
                onChange={(e) =>
                  setTxForm({
                    ...txForm,
                    status: e.target.value as InvestmentTxStatus,
                  })
                }
                className="form-input"
              >
                {Object.entries(TX_STATUS_META).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m.label}
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Kode Referensi / No. Bukti Transfer">
                <input
                  value={txForm.reference_code}
                  onChange={(e) =>
                    setTxForm({ ...txForm, reference_code: e.target.value })
                  }
                  className="form-input"
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Catatan">
                <textarea
                  rows={2}
                  value={txForm.notes}
                  onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })}
                  className="form-input resize-y"
                />
              </Field>
            </div>
            {!txForm.id &&
              (txForm.tx_type === 'return_payout' ||
                txForm.tx_type === 'compensation') && (
                <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-700 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={txForm.syncToInvestment}
                    onChange={(e) =>
                      setTxForm({
                        ...txForm,
                        syncToInvestment: e.target.checked,
                      })
                    }
                    className="h-4 w-4 accent-[#4A00E0]"
                  />
                  <span>
                    Otomatis tambahkan nominal ini ke Return Terealisasi / Kompensasi pada
                    alokasi terkait (jika status Selesai)
                  </span>
                </label>
              )}
            <ModalFooter
              busy={busy}
              onCancel={() => setTxForm(null)}
              submitLabel={txForm.id ? 'Simpan Transaksi' : 'Catat Transaksi'}
            />
          </form>
        </Modal>
      )}
    </div>
  )
}

function StatCard({
  label,
  value,
  sub,
}: {
  label: string
  value: string | number
  sub: string
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1.5 break-words text-xl font-extrabold tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{sub}</p>
    </div>
  )
}

function EmptyRow({ cols, text }: { cols: number; text: string }) {
  return (
    <tr>
      <td colSpan={cols} className="p-10 text-center text-sm text-slate-500">
        {text}
      </td>
    </tr>
  )
}

function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <label className="block text-sm font-semibold text-gray-700">
      <span>{label}</span>
      {hint && <span className="ml-2 text-xs font-normal text-gray-400">{hint}</span>}
      <div className="mt-1.5">{children}</div>
    </label>
  )
}

function ModalFooter({
  busy,
  onCancel,
  submitLabel,
}: {
  busy: boolean
  onCancel: () => void
  submitLabel: string
}) {
  return (
    <div className="sticky bottom-0 -mx-5 mt-2 flex flex-wrap justify-end gap-3 border-t border-slate-100 bg-white px-5 py-4 sm:col-span-2 sm:-mx-6 sm:px-6">
      <button
        type="button"
        disabled={busy}
        onClick={onCancel}
        className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
      >
        Batal
      </button>
      <button
        type="submit"
        disabled={busy}
        className="rounded-xl bg-[#4A00E0] px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-800 disabled:opacity-50"
      >
        {busy ? 'Menyimpan...' : submitLabel}
      </button>
    </div>
  )
}
