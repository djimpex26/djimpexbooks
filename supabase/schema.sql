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

-- Live updates between devices.
do $$ begin
  alter publication supabase_realtime add table public.records;
exception when duplicate_object then null; end $$;

-- After creating each login in Authentication > Users, give it access by running
-- (replace the email):
-- insert into public.app_users (user_id, role)
-- select id, 'owner' from auth.users where email = 'owner@example.com'
-- on conflict (user_id) do nothing;

-- AI bill scan: private storage for scanned bills (PDF/photos), readable only by app users.
insert into storage.buckets (id, name, public, file_size_limit)
values ('bills', 'bills', false, 20971520)
on conflict (id) do nothing;

drop policy if exists "members read bills"   on storage.objects;
drop policy if exists "members add bills"    on storage.objects;
drop policy if exists "members update bills" on storage.objects;
create policy "members read bills"   on storage.objects for select to authenticated using (bucket_id = 'bills' and public.is_app_user());
create policy "members add bills"    on storage.objects for insert to authenticated with check (bucket_id = 'bills' and public.is_app_user());
create policy "members update bills" on storage.objects for update to authenticated using (bucket_id = 'bills' and public.is_app_user());

-- The AI reading runs in the Edge Function supabase/functions/scan-bill. Deploy it and add the
-- ANTHROPIC_API_KEY secret (Supabase > Edge Functions > Secrets) to switch AI scan on.
