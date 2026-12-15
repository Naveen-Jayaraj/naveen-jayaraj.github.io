-- Run once in the project's Supabase SQL Editor.
-- Stores LaTeX (.tex) resumes organized into Company specific and Role specific folders.
begin;
create table if not exists public.portfolio_resumes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  folder text not null check (folder in ('company', 'role')),
  file_name text not null default 'resume.tex' check (length(trim(file_name)) > 0),
  tex_source text not null default '',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.portfolio_resumes enable row level security;
grant select, insert, update, delete on public.portfolio_resumes to authenticated;
drop policy if exists "Admin manages resumes" on public.portfolio_resumes;
create policy "Admin manages resumes" on public.portfolio_resumes
  for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'admin@portfolio.local')
  with check ((select auth.jwt() ->> 'email') = 'admin@portfolio.local');
create index if not exists portfolio_resumes_order_idx on public.portfolio_resumes (folder, sort_order, id);
commit;
