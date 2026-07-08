alter table public.availability_dates
add column if not exists start_time time not null default '09:00',
add column if not exists end_time time not null default '18:00';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'availability_dates_start_before_end'
  ) then
    alter table public.availability_dates
    add constraint availability_dates_start_before_end
    check (start_time < end_time);
  end if;
end $$;
