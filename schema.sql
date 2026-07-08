create extension if not exists pgcrypto;

create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) > 0),
  share_token text not null unique default lower(replace(gen_random_uuid()::text, '-', '')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  role text not null default 'guest' check (role in ('host', 'guest')),
  created_at timestamptz not null default now()
);

create table if not exists public.availability_dates (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  available_date date not null,
  start_time time not null default '09:00',
  end_time time not null default '18:00',
  created_at timestamptz not null default now(),
  check (start_time < end_time),
  unique (participant_id, available_date)
);

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  admin_id text not null unique check (char_length(trim(admin_id)) > 0),
  password_salt text not null,
  password_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists meetings_share_token_idx
  on public.meetings (share_token);

create index if not exists participants_meeting_id_idx
  on public.participants (meeting_id, created_at);

create index if not exists availability_dates_meeting_date_idx
  on public.availability_dates (meeting_id, available_date);

create index if not exists availability_dates_participant_id_idx
  on public.availability_dates (participant_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_meetings_updated_at on public.meetings;

create trigger set_meetings_updated_at
before update on public.meetings
for each row
execute function public.set_updated_at();

drop trigger if exists set_admin_users_updated_at on public.admin_users;

create trigger set_admin_users_updated_at
before update on public.admin_users
for each row
execute function public.set_updated_at();

insert into public.admin_users (admin_id, password_salt, password_hash)
values (
  'Dotole529',
  'dotole529-admin-20260708',
  '4ca0eadadd619ffd41a5faaa7d94849a9d2f67c9935f638b251e69d97e3e0acb'
)
on conflict (admin_id) do update
set
  password_salt = excluded.password_salt,
  password_hash = excluded.password_hash,
  updated_at = now();

create or replace function public.verify_admin_login(
  p_admin_id text,
  p_password text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  stored_salt text;
  stored_hash text;
begin
  select password_salt, password_hash
  into stored_salt, stored_hash
  from public.admin_users
  where admin_id = p_admin_id;

  if stored_hash is null then
    return false;
  end if;

  return encode(digest(stored_salt || p_password, 'sha256'), 'hex') = stored_hash;
end;
$$;

create or replace function public.delete_meeting_as_admin(
  p_admin_id text,
  p_password text,
  p_meeting_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.verify_admin_login(p_admin_id, p_password) then
    return false;
  end if;

  delete from public.meetings
  where id = p_meeting_id;

  return true;
end;
$$;

create or replace view public.meeting_common_dates as
select
  ad.meeting_id,
  ad.available_date,
  count(distinct ad.participant_id) as available_count
from public.availability_dates ad
join public.participants p on p.id = ad.participant_id
group by ad.meeting_id, ad.available_date
having count(distinct ad.participant_id) = (
  select count(*)
  from public.participants p2
  where p2.meeting_id = ad.meeting_id
);

alter table public.meetings enable row level security;
alter table public.participants enable row level security;
alter table public.availability_dates enable row level security;
alter table public.admin_users enable row level security;

drop policy if exists "Allow public meeting reads" on public.meetings;
drop policy if exists "Allow public meeting inserts" on public.meetings;
drop policy if exists "Allow public meeting updates" on public.meetings;
drop policy if exists "Allow public participant reads" on public.participants;
drop policy if exists "Allow public participant inserts" on public.participants;
drop policy if exists "Allow public availability reads" on public.availability_dates;
drop policy if exists "Allow public availability inserts" on public.availability_dates;
drop policy if exists "Allow public availability updates" on public.availability_dates;
drop policy if exists "Allow public availability deletes" on public.availability_dates;
drop policy if exists "Block public admin reads" on public.admin_users;

create policy "Allow public meeting reads"
on public.meetings for select
to anon
using (true);

create policy "Allow public meeting inserts"
on public.meetings for insert
to anon
with check (true);

create policy "Allow public meeting updates"
on public.meetings for update
to anon
using (true)
with check (true);

create policy "Allow public participant reads"
on public.participants for select
to anon
using (true);

create policy "Allow public participant inserts"
on public.participants for insert
to anon
with check (true);

create policy "Allow public availability reads"
on public.availability_dates for select
to anon
using (true);

create policy "Allow public availability inserts"
on public.availability_dates for insert
to anon
with check (true);

create policy "Allow public availability updates"
on public.availability_dates for update
to anon
using (true)
with check (true);

create policy "Allow public availability deletes"
on public.availability_dates for delete
to anon
using (true);

create policy "Block public admin reads"
on public.admin_users for select
to anon
using (false);

grant execute on function public.verify_admin_login(text, text) to anon;
grant execute on function public.delete_meeting_as_admin(text, text, uuid) to anon;
