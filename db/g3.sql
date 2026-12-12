-- Review migration. Requires db/g2.sql. No changes are made by npm test.
begin;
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

create table public.g3_stage(
 batch text not null,chapter integer not null check(chapter between 0 and 10),
 slug text not null,title text not null,version text not null,source_sha text not null,
 hash text not null,instructions text not null,primary key(batch,chapter),unique(batch,slug)
);
alter table public.g3_stage enable row level security;
revoke all on public.g3_stage from public,anon,authenticated;
-- Authorize a dedicated staging identity separately. Activation requires a human-approved manifest.
create function public.g3_activate(p_batch text,p_approved jsonb) returns void
language plpgsql security invoker set search_path='' as $$
declare count_rows integer;
begin
 lock table public.g3_stage in share mode;
 lock table public.life_skills in share row exclusive mode;
 if p_approved is distinct from (select jsonb_agg(to_jsonb(s)-'batch'-'instructions' order by chapter)
   from public.g3_stage s where batch=p_batch)
   or (select count(*) from public.g3_stage where batch=p_batch and
     encode(sha256(convert_to(instructions,'UTF8')),'hex')=hash)<>11
 then raise exception 'HASH04'; end if;
 update public.life_skills l set instructions=s.instructions
 from public.g3_stage s where s.batch=p_batch and l.chapter=s.chapter and l.slug=s.slug and l.title=s.title;
 get diagnostics count_rows=row_count;
 if count_rows<>11 then raise exception 'HASH04'; end if;
end $$;
revoke all on function public.g3_activate(text,jsonb) from public,anon,authenticated;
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
