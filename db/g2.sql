-- Review only. Server role only. Never run from a browser.
begin;
create table public.g2_holds (
  plan text not null, day_key date not null, account uuid not null,
  rounds integer not null check(rounds between 1 and 10),
  primary key(plan,day_key,account)
);
alter table public.g2_holds enable row level security;
revoke all on public.g2_holds from public,anon,authenticated;
create function public.g2_reserve(p_plan text,p_user uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare
  d date;
  daily integer;
  monthly integer;
  own integer;
  prod boolean := p_plan='production';
begin
  if p_plan is null or p_plan not in ('production','test') or p_user is null then return false; end if;
  perform pg_advisory_xact_lock(721513,case when prod then 1 else 0 end);
  d:=(clock_timestamp() at time zone 'Asia/Taipei')::date;
  select coalesce(sum(rounds) filter(where day_key=d),0),coalesce(sum(rounds),0),
    coalesce(sum(rounds) filter(where day_key=d and account=p_user),0)
    into daily,monthly,own from public.g2_holds
    where plan=p_plan and day_key between date_trunc('month',d::timestamp)::date and d;
  if own>=10 or daily>= (case when prod then 62 else 10 end)
    or monthly>= (case when prod then 3000 else 300 end)
    or (daily+1)*8000 > (case when prod then 500000 else 200000 end)
    or (monthly+1)*8000 > (case when prod then 15000000 else 6000000 end)
  then return false; end if;
  insert into public.g2_holds as h values(p_plan,d,p_user,1)
    on conflict(plan,day_key,account) do update set rounds=h.rounds+1;
  return true;
end $$;
revoke all on function public.g2_reserve(text,uuid) from public,anon,authenticated;
grant execute on function public.g2_reserve(text,uuid) to service_role;
commit;
