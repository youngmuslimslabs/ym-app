-- Run only after migration replay in an EMPTY disposable database.
begin;
insert into public.subregions(id,name,code) values
 ('00000000-0000-4000-8000-00000000f101','Fundraising Test SR East','fund-test-east'),
 ('00000000-0000-4000-8000-00000000f102','Fundraising Test SR West','fund-test-west');
insert into public.neighbor_nets(id,subregion_id,name) values
 ('00000000-0000-4000-8000-00000000f201','00000000-0000-4000-8000-00000000f101','Shared Test NN'),
 ('00000000-0000-4000-8000-00000000f202','00000000-0000-4000-8000-00000000f102','Shared Test NN');
insert into public.fundraising_drives(id,title,goal_cents,starts_at,nizam_cutover_at,active,accept_nizam)
 values ('00000000-0000-4000-8000-00000000f301','Fundraising synthetic drive',500000,now()-interval '3 days',now()-interval '3 days',true,true);
insert into public.fundraising_nizam_campaigns(campaign_id,drive_id,neighbor_net_id) values
 ('fixture-east','00000000-0000-4000-8000-00000000f301','00000000-0000-4000-8000-00000000f201'),
 ('fixture-west','00000000-0000-4000-8000-00000000f301','00000000-0000-4000-8000-00000000f202');
do $$
declare t text; r text;
begin
  if has_table_privilege('service_role','public.fundraising_drives','INSERT,UPDATE,DELETE') or has_table_privilege('service_role','public.fundraising_nizam_campaigns','INSERT,UPDATE,DELETE') then raise exception 'Service role may change campaign configuration'; end if;
  foreach r in array array['anon','authenticated'] loop
    foreach t in array array['fundraising_drives','fundraising_nizam_campaigns','fundraising_nizam_lines','fundraising_nizam_operations'] loop
      if has_table_privilege(r,'public.'||t,'SELECT,INSERT,UPDATE,DELETE') then raise exception 'Member ledger access: % %',r,t; end if;
    end loop;
    if has_function_privilege(r,'public.ingest_fundraising_nizam_lines(jsonb)','EXECUTE')
      or has_function_privilege(r,'public.fundraising_dashboard(text)','EXECUTE') then raise exception 'Public RPC access'; end if;
  end loop;
end $$;

set local role service_role;
do $$
declare
  earlier text := to_char((now()-interval '48 hours') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  today text := to_char((now()-interval '1 hour') at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  east jsonb;
  west jsonb;
  refund jsonb;
  result jsonb;
  summary jsonb;
  recap jsonb;
  old_id text;
begin
  east := jsonb_build_object('eventId','success-a','transactionId','tx-a','lineId','line-east','operationId','settle-a',
    'campaignId','fixture-east','type','transaction.succeeded','currency','USD','amountCents',50000,'occurredAt',earlier);
  west := east || jsonb_build_object('lineId','line-west','campaignId','fixture-west','amountCents',30000);
  result := public.ingest_fundraising_nizam_lines(jsonb_build_array(east,west));
  if (result->>'inserted')::int<>2 then raise exception 'Multi-line ingest failed'; end if;
  result := public.ingest_fundraising_nizam_lines(jsonb_build_array(east,west));
  if (result->>'duplicates')::int<>2 then raise exception 'Retry not idempotent'; end if;
  summary:=public.fundraising_dashboard('fundraising');
  if (summary->>'total')::numeric<>800 or jsonb_array_length(summary->'nn')<>2
    or (summary->'nn'->0->>'name')=(summary->'nn'->1->>'name')
    or jsonb_array_length(summary->'regionalStandings')<>2 then
    raise exception 'Initial totals / UUID grouping failed: %',summary;
  end if;

  if not (summary->'regionalStandings' @> '[{"nnId":"00000000-0000-4000-8000-00000000f201","srId":"00000000-0000-4000-8000-00000000f101","amount":500},{"nnId":"00000000-0000-4000-8000-00000000f202","srId":"00000000-0000-4000-8000-00000000f102","amount":300}]'::jsonb)
    or not (summary->'nn' @> '[{"name":"Shared Test NN · Fundraising Test SR East","amount":500},{"name":"Shared Test NN · Fundraising Test SR West","amount":300}]'::jsonb)
    or not (summary->'subregions' @> '[{"name":"Fundraising Test SR East","amount":500},{"name":"Fundraising Test SR West","amount":300}]'::jsonb)
    then raise exception 'Incorrect NN/SR attribution or totals: %',summary; end if;
  old_id:=summary->'recentDonations'->0->>'id';
  -- Partial refund changes the net leaderboard and reconstructs yesterday's rank.
  refund:=east || jsonb_build_object('eventId','refund-a','operationId','ref-1','type','transaction.refunded','amountCents',35000,'occurredAt',today);
  perform public.ingest_fundraising_nizam_lines(jsonb_build_array(refund));
  perform public.ingest_fundraising_nizam_lines(jsonb_build_array(refund));
  summary:=public.fundraising_dashboard('fundraising');
  recap:=public.fundraising_dashboard('dailyRecap');
  if (summary->>'total')::numeric<>450 or (summary->'nn'->0->>'amount')::numeric<>300
    or (recap->>'previousTotal')::numeric<>800 or (recap->>'raised')::numeric<>-350
    or (recap->'nn'->0->>'previousRank')::int<>2 or (recap->>'count')::int<>0
    or summary->'recentDonations'->0->>'id'<>old_id then
    raise exception 'Refund or historic rank failed: %, %',summary,recap;
  end if;

  if not (summary->'regionalStandings' @> '[{"nnId":"00000000-0000-4000-8000-00000000f201","srId":"00000000-0000-4000-8000-00000000f101","amount":150},{"nnId":"00000000-0000-4000-8000-00000000f202","srId":"00000000-0000-4000-8000-00000000f102","amount":300}]'::jsonb)
    or not (summary->'nn' @> '[{"name":"Shared Test NN · Fundraising Test SR East","amount":150},{"name":"Shared Test NN · Fundraising Test SR West","amount":300}]'::jsonb)
    or not (summary->'subregions' @> '[{"name":"Fundraising Test SR East","amount":150},{"name":"Fundraising Test SR West","amount":300}]'::jsonb)
    then raise exception 'Incorrect NN/SR attribution or totals: %',summary; end if;
  -- Refund before success (arrival order, not occurrence time) must not add credit.
  perform public.ingest_fundraising_nizam_lines(jsonb_build_array(refund || jsonb_build_object(
    'eventId','refund-b','transactionId','tx-b','lineId','line-b','operationId','ref-b','amountCents',10000)));
  if (public.fundraising_dashboard('fundraising')->>'total')::numeric<>450 then raise exception 'Refund-first credited'; end if;
  perform public.ingest_fundraising_nizam_lines(jsonb_build_array(east || jsonb_build_object(
    'eventId','success-b','transactionId','tx-b','lineId','line-b','operationId','settle-b','amountCents',20000)));
  if (public.fundraising_dashboard('fundraising')->>'total')::numeric<>550 then raise exception 'Refund-first reconciliation failed'; end if;
  -- Unmapped programs are not imported.
  result:=public.ingest_fundraising_nizam_lines(jsonb_build_array(east || jsonb_build_object('campaignId','unrelated','transactionId','other')));
  if (result->>'ignored')::int<>1 then raise exception 'Unmapped campaign was imported'; end if;
  -- Whole batch must roll back on conflicting financial identity.
  begin
    perform public.ingest_fundraising_nizam_lines(jsonb_build_array(
      east || jsonb_build_object('transactionId','must-rollback','lineId','rollback-line'),
      east || jsonb_build_object('amountCents',999)));
    raise exception 'Conflict accepted';
  exception when others then
    if sqlerrm='Conflict accepted' then raise; end if;
  end;
  if exists(select 1 from public.fundraising_nizam_lines where transaction_id='must-rollback') then raise exception 'Partial batch committed'; end if;
  begin
    perform public.ingest_fundraising_nizam_lines(jsonb_build_array(refund || jsonb_build_object('operationId','overrefund','amountCents',999999)));
    raise exception 'Overrefund accepted';
  exception when others then
    if sqlerrm='Overrefund accepted' then raise; end if;
  end;
  begin
    perform public.ingest_fundraising_nizam_lines(jsonb_build_array(east || jsonb_build_object('eventId','de_test_neverwrite')));
    raise exception 'Synthetic accepted';
  exception when others then
    if sqlerrm='Synthetic accepted' then raise; end if;
  end;
  perform public.ingest_fundraising_nizam_lines(jsonb_build_array(refund || jsonb_build_object('operationId','ref-final','amountCents',15000)));
  summary:=public.fundraising_dashboard('fundraising');
  if (summary->>'total')::numeric<>400 or (summary->'nn'->0->>'amount')::numeric<>300 then raise exception 'Full refund failed'; end if;

  if not (summary->'regionalStandings' @> '[{"nnId":"00000000-0000-4000-8000-00000000f201","srId":"00000000-0000-4000-8000-00000000f101","amount":100},{"nnId":"00000000-0000-4000-8000-00000000f202","srId":"00000000-0000-4000-8000-00000000f102","amount":300}]'::jsonb)
    or not (summary->'nn' @> '[{"name":"Shared Test NN · Fundraising Test SR East","amount":100},{"name":"Shared Test NN · Fundraising Test SR West","amount":300}]'::jsonb)
    or not (summary->'subregions' @> '[{"name":"Fundraising Test SR East","amount":100},{"name":"Fundraising Test SR West","amount":300}]'::jsonb)
    then raise exception 'Incorrect NN/SR attribution or totals: %',summary; end if;
  perform public.ingest_fundraising_nizam_lines(jsonb_build_array(west || jsonb_build_object(
    'eventId','refund-west','type','transaction.refunded','operationId','refund-west','occurredAt',today)));
  recap:=public.fundraising_dashboard('dailyRecap');
  if (recap->>'currentTotal')::numeric<>100 or not exists(
    select 1 from jsonb_array_elements(recap->'nn') r where r->'rank'='null'::jsonb and (r->>'total')::numeric=0
  ) then raise exception 'Fully refunded group should be unranked: %',recap; end if;
end $$;
reset role;
rollback;
