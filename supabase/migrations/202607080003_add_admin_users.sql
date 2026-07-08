create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  admin_id text not null unique check (char_length(trim(admin_id)) > 0),
  password_salt text not null,
  password_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
set search_path = public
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

alter table public.admin_users enable row level security;

drop policy if exists "Block public admin reads" on public.admin_users;

create policy "Block public admin reads"
on public.admin_users for select
to anon
using (false);

grant execute on function public.verify_admin_login(text, text) to anon;
