-- Run once in the project's Supabase SQL Editor.
-- Existing projects, certifications, configuration and assets are unchanged.
begin;
create table if not exists public.portfolio_posts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) > 0),
  excerpt text not null default '',
  body text not null default '',
  is_visible boolean not null default false,
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.portfolio_posts enable row level security;
grant select on public.portfolio_posts to anon, authenticated;
grant insert, update, delete on public.portfolio_posts to authenticated;
drop policy if exists "Read published posts" on public.portfolio_posts;
create policy "Read published posts" on public.portfolio_posts
  for select to anon, authenticated using (is_visible = true);
drop policy if exists "Admin manages posts" on public.portfolio_posts;
create policy "Admin manages posts" on public.portfolio_posts
  for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'admin@portfolio.local')
  with check ((select auth.jwt() ->> 'email') = 'admin@portfolio.local');
create index if not exists portfolio_posts_order_idx on public.portfolio_posts (sort_order, id);
commit;
