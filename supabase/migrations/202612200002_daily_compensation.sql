begin;

alter table public.askara_investor_investments
  add column if not exists daily_compensation_rate_percent numeric(7, 4) not null default 0
    check (daily_compensation_rate_percent >= 0 and daily_compensation_rate_percent <= 100),
  add column if not exists daily_compensation_enabled boolean not null default true,
  add column if not exists daily_compensation_stop_date date;

comment on column public.askara_investor_investments.daily_compensation_rate_percent is
  'Persentase kompensasi harian (%) per hari keterlambatan setelah lewat tanggal jatuh tempo, dikalikan jumlah investasi.';
comment on column public.askara_investor_investments.daily_compensation_enabled is
  'Aktifkan perhitungan kompensasi harian otomatis saat melewati maturity_date.';
comment on column public.askara_investor_investments.daily_compensation_stop_date is
  'Tanggal batas berhenti perhitungan kompensasi harian (opsional; kosong = berjalan s.d. hari ini WIB).';

notify pgrst, 'reload schema';

commit;
