-- Fundraising is a server-only ledger. Existing YM geography is authoritative.
-- No campaign, goal, cutover date, or production data is seeded here.
create table public.fundraising_drives (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 160),
  goal_cents bigint not null check (goal_cents > 0 and goal_cents <= 9007199254740991),
  starts_at timestamptz not null,
  nizam_cutover_at timestamptz,
  active boolean not null default false,
  accept_nizam boolean not null default false,
  check (nizam_cutover_at is null or nizam_cutover_at >= starts_at),
  check (not accept_nizam or nizam_cutover_at is not null)
);
create unique index fundraising_one_active_drive on public.fundraising_drives (active) where active;

create table public.fundraising_nizam_campaigns (
  campaign_id text primary key check (campaign_id ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$'),
  drive_id uuid not null references public.fundraising_drives(id),
  neighbor_net_id uuid not null references public.neighbor_nets(id)
);
create table public.fundraising_nizam_lines (
  id uuid primary key default gen_random_uuid(),
  transaction_id text not null,
  line_id text not null,
  campaign_id text not null references public.fundraising_nizam_campaigns(campaign_id),
  drive_id uuid not null references public.fundraising_drives(id),
  neighbor_net_id uuid not null references public.neighbor_nets(id),
  subregion_id uuid not null references public.subregions(id),
  unique(transaction_id, line_id)
);
create index fundraising_lines_drive on public.fundraising_nizam_lines(drive_id);
create table public.fundraising_nizam_operations (
  line_id uuid not null references public.fundraising_nizam_lines(id),
  operation_id text not null,
  event_id text not null,
  kind text not null check (kind in ('transaction.succeeded','transaction.refunded')),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 9007199254740991),
  occurred_at timestamptz not null,
  primary key(line_id, kind, operation_id)
);
create unique index fundraising_one_settlement on public.fundraising_nizam_operations(line_id) where kind = 'transaction.succeeded';

alter table public.fundraising_drives enable row level security;
alter table public.fundraising_nizam_campaigns enable row level security;
alter table public.fundraising_nizam_lines enable row level security;
alter table public.fundraising_nizam_operations enable row level security;
revoke all on public.fundraising_drives, public.fundraising_nizam_campaigns, public.fundraising_nizam_lines, public.fundraising_nizam_operations from public, anon, authenticated, service_role;
grant select on public.fundraising_drives, public.fundraising_nizam_campaigns, public.fundraising_nizam_lines, public.fundraising_nizam_operations to service_role;
grant insert on public.fundraising_nizam_lines, public.fundraising_nizam_operations to service_role;
-- Deliberately no anonymous/member grants, policies, or realtime publication.

-- Atomic, canonical batch, invoked only after the server verifies the vendor's raw bytes.
-- Repeated provider operation IDs are idempotent, conflicting IDs reject the whole batch.
-- A refund arriving before its original success is recorded but cannot create negative credit.
create function public.ingest_fundraising_nizam_lines(p_lines jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  e jsonb;
  mapping record;
  existing public.fundraising_nizam_lines%rowtype;
  op public.fundraising_nizam_operations%rowtype;
  v_at timestamptz;
  v_cents bigint;
  v_kind text;
  v_key text;
  v_total numeric;
  v_refunds numeric;
  inserted integer := 0;
  duplicates integer := 0;
  ignored integer := 0;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then raise exception 'Invalid donation batch'; end if;
  if jsonb_array_length(p_lines) not between 1 and 50 then raise exception 'Invalid donation batch size'; end if;
  -- Serialize writes (including refund-before-success) across receivers.
  perform pg_advisory_xact_lock(109293341, 34);
  for e in select value from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(e) <> 'object' then raise exception 'Invalid line'; end if;
    foreach v_key in array array['eventId','transactionId','campaignId','lineId','operationId'] loop
      if jsonb_typeof(e->v_key) is distinct from 'string'
        or coalesce(e->>v_key,'') !~ '^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$' then
        raise exception 'Invalid line identity';
      end if;
    end loop;
    if left(e->>'eventId',8) = 'de_test_' then raise exception 'Synthetic events cannot enter the ledger'; end if;
    if e->>'eventId' is distinct from p_lines->0->>'eventId' or e->>'type' is distinct from p_lines->0->>'type' then
      raise exception 'Mixed event batch';
    end if;
    v_kind := e->>'type';
    if v_kind is null or v_kind not in ('transaction.succeeded','transaction.refunded')
      or e->>'currency' is distinct from 'USD'
      or jsonb_typeof(e->'amountCents') is distinct from 'number'
      or coalesce(e->>'amountCents','') !~ '^[1-9][0-9]{0,15}$'
      or coalesce(e->>'occurredAt','') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$' then
      raise exception 'Invalid canonical financial event';
    end if;
    v_at := (e->>'occurredAt')::timestamptz;
    v_cents := (e->>'amountCents')::bigint;
    if v_cents > 9007199254740991 or v_at > now() + interval '5 minutes' then raise exception 'Invalid amount or timestamp'; end if;
    select c.drive_id, c.neighbor_net_id, n.subregion_id, d.accept_nizam, d.nizam_cutover_at
      into mapping
      from public.fundraising_nizam_campaigns c
      join public.fundraising_drives d on d.id=c.drive_id
      join public.neighbor_nets n on n.id=c.neighbor_net_id
      where c.campaign_id=e->>'campaignId';
    if not found then ignored := ignored+1; continue; end if;
    if not mapping.accept_nizam or mapping.nizam_cutover_at is null or v_at < mapping.nizam_cutover_at then
      raise exception 'Campaign ingestion disabled or event before cutover';
    end if;
    select * into existing from public.fundraising_nizam_lines
      where transaction_id=e->>'transactionId' and line_id=e->>'lineId';
    if not found then
      insert into public.fundraising_nizam_lines(transaction_id,line_id,campaign_id,drive_id,neighbor_net_id,subregion_id)
        values(e->>'transactionId',e->>'lineId',e->>'campaignId',mapping.drive_id,mapping.neighbor_net_id,mapping.subregion_id)
        returning * into existing;
    elsif existing.campaign_id <> e->>'campaignId' or existing.drive_id <> mapping.drive_id then
      raise exception 'Conflicting campaign attribution';
    end if;
    select * into op from public.fundraising_nizam_operations
      where line_id=existing.id and kind=v_kind and operation_id=e->>'operationId';
    if found then
      if op.amount_cents <> v_cents or op.occurred_at <> v_at then raise exception 'Conflicting operation retry'; end if;
      duplicates := duplicates+1;
      continue;
    end if;
    insert into public.fundraising_nizam_operations(line_id,operation_id,event_id,kind,amount_cents,occurred_at)
      values(existing.id,e->>'operationId',e->>'eventId',v_kind,v_cents,v_at);
    select sum(amount_cents) filter(where kind='transaction.succeeded'),
      coalesce(sum(amount_cents) filter(where kind='transaction.refunded'),0)
      into v_total,v_refunds from public.fundraising_nizam_operations where line_id=existing.id;
    if v_total is not null and v_refunds > v_total then raise exception 'Refund exceeds original settled principal'; end if;
    inserted := inserted+1;
  end loop;
  return jsonb_build_object('inserted',inserted,'duplicates',duplicates,'ignored',ignored);
end;
$$;
revoke all on function public.ingest_fundraising_nizam_lines(jsonb) from public, anon, authenticated;
grant execute on function public.ingest_fundraising_nizam_lines(jsonb) to service_role;

-- A single consistent read snapshot, net of verified refunds. Historical standings
-- are reconstructed from the immutable operations rather than yesterday's cached UI.
create function public.fundraising_dashboard(p_action text)
returns jsonb language sql stable security invoker set search_path = '' as $$
with drive as (
  select * from public.fundraising_drives where active
), clock as (
  select now() as finish, now()-interval '24 hours' as start
), balances as (
  select l.id,l.neighbor_net_id,l.subregion_id,n.name as nn,s.name as sr,
    coalesce(sum(o.amount_cents) filter (where o.kind='transaction.succeeded' and o.occurred_at<=c.finish),0) as gross,
    greatest(0, coalesce(sum(case when o.kind='transaction.succeeded' then o.amount_cents else -o.amount_cents end)
      filter(where o.occurred_at<=c.finish),0)) as current_cents,
    greatest(0, coalesce(sum(case when o.kind='transaction.succeeded' then o.amount_cents else -o.amount_cents end)
      filter(where o.occurred_at<=c.start),0)) as prior_cents,
    max(o.occurred_at) filter(where o.kind='transaction.succeeded' and o.occurred_at<=c.finish) as settled_at
  from drive d join public.fundraising_nizam_lines l on l.drive_id=d.id
  join public.neighbor_nets n on n.id=l.neighbor_net_id
  join public.subregions s on s.id=l.subregion_id
  cross join clock c
  join public.fundraising_nizam_operations o on o.line_id=l.id
  group by l.id,l.neighbor_net_id,l.subregion_id,n.name,s.name
), group_totals as (
  select 'nn' as kind, neighbor_net_id as id, nn as name, sum(current_cents) as amount, sum(prior_cents) as prior
  from balances group by neighbor_net_id,nn
  union all
  select 'sr',subregion_id,sr,sum(current_cents),sum(prior_cents) from balances group by subregion_id,sr
), labels as (
  select g.*,
    case when kind='nn' and (select count(*) from public.neighbor_nets n where n.name=g.name)>1
      then g.name || ' · ' || (select s.name from public.neighbor_nets n join public.subregions s on n.subregion_id=s.id where n.id=g.id)
      when kind='sr' and (select count(*) from public.subregions s where s.name=g.name)>1
      then g.name || ' · ' || (select s.code from public.subregions s where s.id=g.id)
      else g.name end as label
  from group_totals g where amount>0 or prior>0
), prior_ranks as (
  select id,kind,row_number() over(partition by kind order by prior desc,label,id) as rank
  from labels where prior>0
), ranks as (
  select l.*,case when l.amount>0 then row_number() over(partition by l.kind order by l.amount desc,l.label,l.id) end as rank,p.rank as previous_rank
  from labels l left join prior_ranks p on p.kind=l.kind and p.id=l.id
), regional as (
  select neighbor_net_id,subregion_id,nn,sr,sum(current_cents) as amount
  from balances group by neighbor_net_id,subregion_id,nn,sr having sum(current_cents)>0
), totals as (
  select coalesce(sum(current_cents),0) as amount,coalesce(sum(prior_cents),0) as prior,
     count(*) filter(where settled_at is not null) as count,
     count(*) filter(where settled_at>(select start from clock)) as day_count
  from balances
), recap_rows as (
  select *,row_number() over(partition by kind order by rank nulls last,label,id) as display_order
  from ranks where amount<>prior or rank is distinct from previous_rank
)
select case p_action
  when 'fundraising' then jsonb_build_object(
    'title',d.title,'total',t.amount/100.0,'goal',d.goal_cents/100.0,'progress',t.amount/d.goal_cents,
    'mode','Overall goal','count',t.count,'unassignedNN',0,'unassignedSR',0,'updatedAt',c.finish,
    'nn',coalesce((select jsonb_agg(jsonb_build_object('rank',rank,'name',label,'amount',amount/100.0) order by rank)
       from ranks where kind='nn' and amount>0 and rank<=5),'[]'::jsonb),
    'subregions',coalesce((select jsonb_agg(jsonb_build_object('rank',rank,'name',label,'amount',amount/100.0) order by rank)
       from ranks where kind='sr' and amount>0 and rank<=5),'[]'::jsonb),
    'regionalStandings',coalesce((select jsonb_agg(jsonb_build_object('nnId',neighbor_net_id,'srId',subregion_id,'nn',nn,'sr',sr,'amount',amount/100.0)) from regional),'[]'::jsonb),
    'recentDonations',coalesce((select jsonb_agg(jsonb_build_object('id',id,'amount',gross/100.0,'nn',nn,'sr',sr) order by settled_at,id)
       from (select * from balances where settled_at is not null and current_cents>0 order by settled_at desc,id desc limit 60) recent),'[]'::jsonb))
  when 'dailyRecap' then jsonb_build_object(
    'start',c.start,'end',c.finish,'raised',(t.amount-t.prior)/100.0,'goal',d.goal_cents/100.0,'currentTotal',t.amount/100.0,
    'previousTotal',t.prior/100.0,'count',t.day_count,'undatedCount',0,'unassignedNN',0,'unassignedSR',0,
    'nnOmitted',(select count(*) from recap_rows where kind='nn' and display_order>500),
    'srOmitted',(select count(*) from recap_rows where kind='sr' and display_order>500),
    'nn',coalesce((select jsonb_agg(jsonb_build_object('rank',rank,'previousRank',previous_rank,'name',label,'raised',(amount-prior)/100.0,'total',amount/100.0) order by rank nulls last,label,id)
        from recap_rows where kind='nn' and display_order<=500),'[]'::jsonb),
    'subregions',coalesce((select jsonb_agg(jsonb_build_object('rank',rank,'previousRank',previous_rank,'name',label,'raised',(amount-prior)/100.0,'total',amount/100.0) order by rank nulls last,label,id)
        from recap_rows where kind='sr' and display_order<=500),'[]'::jsonb))
  else null end
from drive d cross join totals t cross join clock c;
$$;
revoke all on function public.fundraising_dashboard(text) from public, anon, authenticated;
grant execute on function public.fundraising_dashboard(text) to service_role;
