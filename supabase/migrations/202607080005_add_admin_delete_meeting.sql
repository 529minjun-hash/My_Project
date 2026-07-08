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

grant execute on function public.delete_meeting_as_admin(text, text, uuid) to anon;
