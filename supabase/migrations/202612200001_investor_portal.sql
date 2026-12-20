begin;

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.askara_investors (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9._-]{3,50}$'),
  password_hash text not null,
  full_name text not null check (length(trim(full_name)) between 1 and 120),
  entity_name text not null default '' check (length(entity_name) <= 120),
  email text not null default '' check (length(email) <= 254),
  phone text not null default '' check (length(phone) <= 30),
  bank_name text not null default '' check (length(bank_name) <= 60),
  bank_account text not null default '' check (length(bank_account) <= 60),
  bank_owner text not null default '' check (length(bank_owner) <= 120),
  status text not null default 'active' check (status in ('active', 'suspended')),
  notes text not null default '' check (length(notes) <= 1000),
  last_login_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_askara_investors_status on public.askara_investors(status);

create table if not exists public.askara_investment_projects (
  id uuid primary key default gen_random_uuid(),
  project_code text not null unique check (length(trim(project_code)) between 2 and 40),
  name text not null check (length(trim(name)) between 2 and 160),
  category text not null default 'IT & Infrastruktur' check (length(category) <= 80),
  client_or_location text not null default '' check (length(client_or_location) <= 140),
  description text not null default '' check (length(description) <= 2000),
  status text not null default 'in_progress' check (status in ('planning', 'in_progress', 'completed', 'on_hold', 'cancelled')),
  progress_percent integer not null default 0 check (progress_percent between 0 and 100),
  current_milestone text not null default '' check (length(current_milestone) <= 200),
  target_budget_idr bigint not null default 0 check (target_budget_idr >= 0),
  start_date date,
  target_end_date date,
  actual_end_date date,
  show_in_portfolio_showcase boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_askara_inv_projects_status on public.askara_investment_projects(status, created_at desc);

create table if not exists public.askara_investor_investments (
  id uuid primary key default gen_random_uuid(),
  investor_id uuid not null references public.askara_investors(id) on delete cascade,
  project_id uuid not null references public.askara_investment_projects(id) on delete cascade,
  invested_amount_idr bigint not null check (invested_amount_idr >= 0),
  expected_return_idr bigint not null default 0 check (expected_return_idr >= 0),
  realized_return_idr bigint not null default 0 check (realized_return_idr >= 0),
  return_rate_percent numeric(7, 2) not null default 0,
  compensation_idr bigint not null default 0 check (compensation_idr >= 0),
  daily_compensation_rate_percent numeric(7, 4) not null default 0 check (daily_compensation_rate_percent >= 0 and daily_compensation_rate_percent <= 100),
  daily_compensation_enabled boolean not null default true,
  daily_compensation_stop_date date,
  compensation_note text not null default '' check (length(compensation_note) <= 500),
  investment_date date not null default current_date,
  maturity_date date,
  payout_status text not null default 'active' check (payout_status in ('active', 'partial_return', 'settled', 'compensated', 'paused')),
  agreement_number text not null default '' check (length(agreement_number) <= 80),
  notes text not null default '' check (length(notes) <= 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_askara_investor_investments_investor on public.askara_investor_investments(investor_id, investment_date desc);
create index if not exists idx_askara_investor_investments_project on public.askara_investor_investments(project_id);

create table if not exists public.askara_investment_transactions (
  id uuid primary key default gen_random_uuid(),
  investment_id uuid not null references public.askara_investor_investments(id) on delete cascade,
  investor_id uuid not null references public.askara_investors(id) on delete cascade,
  project_id uuid not null references public.askara_investment_projects(id) on delete cascade,
  tx_type text not null check (tx_type in ('capital_in', 'return_payout', 'compensation', 'principal_return', 'adjustment')),
  amount_idr bigint not null check (amount_idr >= 0),
  tx_date date not null default current_date,
  reference_code text not null default '' check (length(reference_code) <= 80),
  status text not null default 'completed' check (status in ('scheduled', 'processing', 'completed')),
  notes text not null default '' check (length(notes) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_askara_inv_tx_investor on public.askara_investment_transactions(investor_id, tx_date desc, created_at desc);
create index if not exists idx_askara_inv_tx_investment on public.askara_investment_transactions(investment_id, tx_date desc);

create table if not exists public.askara_project_updates (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.askara_investment_projects(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  description text not null default '' check (length(description) <= 1500),
  progress_percent integer not null check (progress_percent between 0 and 100),
  milestone_date date not null default current_date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_askara_project_updates_project on public.askara_project_updates(project_id, milestone_date desc, created_at desc);

create table if not exists public.askara_investor_login_attempts (
  id bigint generated always as identity primary key,
  attempt_key text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists idx_askara_investor_login_attempts_key on public.askara_investor_login_attempts(attempt_key, attempted_at);

alter table public.askara_investors enable row level security;
alter table public.askara_investment_projects enable row level security;
alter table public.askara_investor_investments enable row level security;
alter table public.askara_investment_transactions enable row level security;
alter table public.askara_project_updates enable row level security;
alter table public.askara_investor_login_attempts enable row level security;

revoke all on public.askara_investors,
  public.askara_investment_projects,
  public.askara_investor_investments,
  public.askara_investment_transactions,
  public.askara_project_updates,
  public.askara_investor_login_attempts
  from public, anon, authenticated;

grant all on public.askara_investors,
  public.askara_investment_projects,
  public.askara_investor_investments,
  public.askara_investment_transactions,
  public.askara_project_updates,
  public.askara_investor_login_attempts
  to service_role;

grant usage, select on sequence public.askara_investor_login_attempts_id_seq to service_role;

comment on table public.askara_investors is 'Akun investor Askara Indonesia (username + PBKDF2 password hash). Hanya diakses via API server/admin.';
comment on table public.askara_investment_projects is 'Daftar proyek yang ditangani Askara Indonesia beserta progress pengerjaan.';
comment on table public.askara_investor_investments is 'Alokasi investasi, estimasi/realisasi return, dan kompensasi per investor per proyek.';
comment on table public.askara_investment_transactions is 'Riwayat mutasi investasi, pencairan return, kompensasi, dan pengembalian modal.';
comment on table public.askara_project_updates is 'Timeline update milestone dan progress proyek untuk investor.';

notify pgrst, 'reload schema';

commit;
