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

grant execute on function public.verify_admin_login(text, text) to anon;
