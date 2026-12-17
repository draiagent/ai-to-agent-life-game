-- ============================================================
-- H-MVP 安裝腳本｜ai-to-agent-life-game｜來源 g-dev 7dfa0d1
-- 執行位置：Supabase Dashboard → SQL Editor（專案 qrhwhucyfnwicghswrzx）
-- 內容：db/g2.sql 全文（預算）＋ db/g3.sql 中 MVP 需要的部分（去重、同時使用租約）
-- 不含：g3_stage／g3_activate（技能批次切換，MVP 不用，H 之後另案）
-- 影響：只新增 3 張表、3 個函式；不改 life_skills，不影響現行正式站
-- 全程單一交易：任何一步失敗即全部還原
-- ============================================================

-- 【步驟 0｜安裝前檢查】先單獨執行這一段，結果必須是 0 列
select table_name from information_schema.tables
 where table_schema='public' and table_name in ('g2_holds','g3_requests','g3_slots');

-- 【步驟 1｜安裝】確認步驟 0 為 0 列後，執行以下全部（到 commit 為止）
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

create table public.g3_requests(
 account uuid not null, id uuid not null, digest text not null,
 expires timestamptz not null, primary key(account,id)
);
create index on public.g3_requests(expires);
alter table public.g3_requests enable row level security;
revoke all on public.g3_requests from public,anon,authenticated;
create function public.g3_claim(p_user uuid,p_id uuid,p_digest text) returns text
language plpgsql security definer set search_path='' as $$
declare prior text;
begin
 if p_digest !~ '^[a-f0-9]{64}$' then raise exception 'bad digest'; end if;
 delete from public.g3_requests where expires<=statement_timestamp();
 insert into public.g3_requests values(p_user,p_id,p_digest,clock_timestamp()+interval '24 hours')
 on conflict do nothing;
 if found then return 'new'; end if;
 select digest into prior from public.g3_requests where account=p_user and id=p_id;
 return case when prior=p_digest then 'duplicate' else 'conflict' end;
end $$;
revoke all on function public.g3_claim(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.g3_claim(uuid,uuid,text) to service_role;

create table public.g3_slots(account uuid primary key,id uuid not null,expires timestamptz not null);
alter table public.g3_slots enable row level security;
revoke all on public.g3_slots from public,anon,authenticated;
create function public.g3_slot(p_user uuid,p_id uuid,p_acquire boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 perform pg_advisory_xact_lock(721513,3);
 delete from public.g3_slots where expires<=clock_timestamp();
 if not p_acquire then
   delete from public.g3_slots where account=p_user and id=p_id;
   return true;
 end if;
 if (select count(*) from public.g3_slots)>=5 then return false; end if;
 insert into public.g3_slots values(p_user,p_id,clock_timestamp()+interval '55 seconds')
   on conflict do nothing;
 return found;
end $$;
revoke all on function public.g3_slot(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.g3_slot(uuid,uuid,boolean) to service_role;
commit;

-- 【步驟 2｜安裝後驗證】預期：3 張表 RLS 皆為 true；3 個函式皆為 security definer；
-- anon、authenticated 對表與函式皆無權限（最後一段查詢回傳 0 列）
select relname, relrowsecurity from pg_class
 where relnamespace='public'::regnamespace and relname in ('g2_holds','g3_requests','g3_slots');
select proname, prosecdef from pg_proc
 where pronamespace='public'::regnamespace and proname in ('g2_reserve','g3_claim','g3_slot');
select grantee, table_name as object from information_schema.role_table_grants
 where table_schema='public' and table_name in ('g2_holds','g3_requests','g3_slots')
   and grantee in ('anon','authenticated')
union all
select grantee, routine_name from information_schema.role_routine_grants
 where routine_schema='public' and routine_name in ('g2_reserve','g3_claim','g3_slot')
   and grantee in ('anon','authenticated','PUBLIC');

-- 【還原（僅在需要撤除時執行）】
-- begin;
-- drop function if exists public.g3_slot(uuid,uuid,boolean);
-- drop function if exists public.g3_claim(uuid,uuid,text);
-- drop function if exists public.g2_reserve(text,uuid);
-- drop table if exists public.g3_slots, public.g3_requests, public.g2_holds;
-- commit;
