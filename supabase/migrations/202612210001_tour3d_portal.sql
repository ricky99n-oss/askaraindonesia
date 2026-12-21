begin;

create extension if not exists pgcrypto with schema extensions;

-- 1. Admin accounts specifically for the /3d-admin portal
create table if not exists public.admins_3d (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9._@-]{3,80}$'),
  password_hash text not null,
  name text not null default 'Admin Askara' check (length(trim(name)) between 1 and 120),
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Brute-force login rate-limit tracker for /3d-admin/login
create table if not exists public.admins_3d_login_attempts (
  id bigint generated always as identity primary key,
  attempt_key text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists idx_admins_3d_login_attempts_key
  on public.admins_3d_login_attempts(attempt_key, attempted_at);

-- 2. 3D House / Architectural Scenes
create table if not exists public.scenes_3d (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 180),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,120}$'),
  description text not null default '' check (length(description) <= 4000),
  model_url text not null check (length(trim(model_url)) > 0),
  model_storage_path text,
  file_size_mb double precision not null default 0 check (file_size_mb >= 0),
  hdri_url text,
  hdri_storage_path text,
  is_active boolean not null default false,
  spawn_pos jsonb not null default '{"x": 0, "y": 1.65, "z": 10}'::jsonb,
  spawn_target jsonb not null default '{"x": 0, "y": 1.4, "z": 0}'::jsonb,
  lighting_config jsonb not null default '{"exposure": 1.05, "sunIntensity": 2.5, "ambientIntensity": 0.4, "timeOfDay": "day"}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_scenes_3d_active on public.scenes_3d(is_active, updated_at desc);

-- 3. Interactive Technical Hotspots (PKL Civil Engineering & Architecture Education)
create table if not exists public.hotspots_3d (
  id uuid primary key default gen_random_uuid(),
  scene_id uuid not null references public.scenes_3d(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 180),
  category text not null check (category in ('STRUKTUR', 'ARSITEKTUR', 'MEP', 'MATERIAL', 'INTERIOR')),
  room_name text not null default 'Umum' check (length(trim(room_name)) between 1 and 100),
  position jsonb not null,
  camera_pos jsonb not null,
  camera_target jsonb not null,
  summary text not null default '' check (length(summary) <= 400),
  content_html text not null default '' check (length(content_html) <= 20000),
  specs_json jsonb not null default '[]'::jsonb,
  media_urls jsonb not null default '[]'::jsonb,
  media_storage_paths jsonb not null default '[]'::jsonb,
  order_index integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_hotspots_3d_scene_order
  on public.hotspots_3d(scene_id, order_index asc, created_at asc);

create index if not exists idx_hotspots_3d_category
  on public.hotspots_3d(category);

-- Row Level Security: only accessible through server-side service_role APIs
alter table public.admins_3d enable row level security;
alter table public.admins_3d_login_attempts enable row level security;
alter table public.scenes_3d enable row level security;
alter table public.hotspots_3d enable row level security;

revoke all on
  public.admins_3d,
  public.admins_3d_login_attempts,
  public.scenes_3d,
  public.hotspots_3d
  from public, anon, authenticated;

grant all on
  public.admins_3d,
  public.admins_3d_login_attempts,
  public.scenes_3d,
  public.hotspots_3d
  to service_role;

grant usage, select on sequence public.admins_3d_login_attempts_id_seq to service_role;

-- Public Storage bucket for 3D models (.glb), HDRIs (.hdr), and hotspot detail photos
-- Reads are public for fast CDN streaming in /3d; uploads/deletes require service_role or admin signed URLs
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tour3d-assets', 'tour3d-assets', true, 104857600, null)
on conflict (id) do update
set
  public = true,
  file_size_limit = 104857600,
  allowed_mime_types = null;

do $$
begin
  create policy "Public read tour3d-assets"
    on storage.objects
    for select
    to public
    using (bucket_id = 'tour3d-assets');
exception
  when duplicate_object then null;
end $$;

comment on table public.admins_3d is 'Akun admin khusus portal 3D House Tour Askara Indonesia (/3d-admin).';
comment on table public.scenes_3d is 'Daftar model 3D rumah/bangunan (.glb) beserta konfigurasi HDRI, spawn point, dan pencahayaan.';
comment on table public.hotspots_3d is 'Titik edukasi 3D (PKL Teknik Sipil & Arsitektur) dengan koordinat 3D, spesifikasi teknis, dan galeri detail.';

notify pgrst, 'reload schema';

commit;
