-- DJ Impex Books: cloud sync tables for Supabase.
-- Paste this whole file into Supabase > SQL Editor > New query, then press Run.
-- It is safe to run more than once.

-- Every record of the books (company settings, ledgers, stock items, vouchers) is one row.
create table if not exists public.records (
  company    text        not null default 'main',
  col        text        not null check (col in ('company','ledgers','items','vouchers')),
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  deleted    boolean     not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid        default auth.uid(),
  primary key (company, col, id)
);

create or replace function public.records_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records
for each row execute function public.records_touch();

-- People allowed to use the books. Only logins listed here can read or write.
create table if not exists public.app_users (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  role       text not null default 'staff',
  created_at timestamptz not null default now()
);

alter table public.records   enable row level security;
alter table public.app_users enable row level security;

create or replace function public.is_app_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_users where user_id = auth.uid());
$$;

drop policy if exists "users see own membership" on public.app_users;
create policy "users see own membership" on public.app_users
  for select to authenticated using (user_id = auth.uid());

drop policy if exists "members read books"   on public.records;
drop policy if exists "members add records"  on public.records;
drop policy if exists "members edit records" on public.records;
create policy "members read books"   on public.records for select to authenticated using (public.is_app_user());
create policy "members add records"  on public.records for insert to authenticated with check (public.is_app_user());
create policy "members edit records" on public.records for update to authenticated using (public.is_app_user()) with check (public.is_app_user());
-- No delete policy: deletions are kept as deleted = true so every device learns about them.

-- Table access for signed-in users. Newer Supabase projects do not grant this
-- automatically; without it every sync fails with "permission denied for table".
-- Row-level security above still decides which rows each login can touch.
grant usage on schema public to authenticated;
grant select, insert, update on public.records to authenticated;
grant select on public.app_users to authenticated;
grant execute on function public.is_app_user() to authenticated;

-- Live updates between devices.
do $$ begin
  alter publication supabase_realtime add table public.records;
exception when duplicate_object then null; end $$;

-- After creating each login in Authentication > Users, give it access by running
-- (replace the email):
-- insert into public.app_users (user_id, role)
-- select id, 'owner' from auth.users where email = 'owner@example.com'
-- on conflict (user_id) do nothing;

-- AI bill scan: scanned bills (PDF/photos, base64), readable only by app users.
create table if not exists public.bill_files (
  company    text not null default 'main',
  path       text not null,
  name       text,
  mime       text not null default 'application/pdf',
  data       text not null,
  created_at timestamptz not null default now(),
  primary key (company, path)
);
alter table public.bill_files enable row level security;
drop policy if exists "members read bill files" on public.bill_files;
drop policy if exists "members add bill files"  on public.bill_files;
drop policy if exists "members edit bill files" on public.bill_files;
create policy "members read bill files" on public.bill_files for select to authenticated using (public.is_app_user());
create policy "members add bill files"  on public.bill_files for insert to authenticated with check (public.is_app_user());
create policy "members edit bill files" on public.bill_files for update to authenticated using (public.is_app_user()) with check (public.is_app_user());

-- Bills are read on the device itself (free, offline), so no Edge Function or API key is needed.

-- Scans and mail bills: access for signed-in users (row-level security above still decides who gets in).
grant select, insert, update on public.bill_files to authenticated;
