#!/usr/bin/env bun
/**
 * Generate a checked, transaction-scoped mapping SQL script from real campaign
 * IDs. Does not connect to Supabase, write any file, or activate ingestion.
 * By default the generated script ROLLBACKs. Run --apply only after the dry
 * run passes, the mapping has been reviewed and the DB owner approves.
 */
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CAMPAIGN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/

export function planMapping(value: unknown, apply = false): string {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected a mapping manifest.')
  const manifest = value as Record<string, unknown>
  if (typeof manifest.driveId !== 'string' || !UUID.test(manifest.driveId) ||
      !Array.isArray(manifest.mappings) || !manifest.mappings.length || manifest.mappings.length > 5000) {
    throw new Error('Expected a drive UUID and nonempty campaign mappings.')
  }
  const drive = manifest.driveId.toLowerCase()
  const nnIds = new Set()
  const campaignIds = new Set()
  const values = manifest.mappings.map(row => {
    if (!row || typeof row.nnId !== 'string' || !UUID.test(row.nnId) ||
        typeof row.campaignId !== 'string' || !CAMPAIGN.test(row.campaignId) ||
        /(?:^|_)test(?:_|\d|$)/i.test(row.campaignId)) throw new Error('Invalid NN UUID or real campaign ID.')
    const nn = row.nnId.toLowerCase()
    if (nnIds.has(nn) || campaignIds.has(row.campaignId)) throw new Error('Duplicate NN UUID or campaign ID.')
    nnIds.add(nn)
    campaignIds.add(row.campaignId)
    return `  ('${nn}'::uuid, '${row.campaignId}')`
  }).join(',\n')
  // All interpolated values above have passed restrictive non-SQL character validation.
  return `-- Fundraising campaign mapping; reviewed real IDs only. Does not activate ingestion.
begin;
-- Hold geography/config stable through the preflight and insertion.
set local lock_timeout = '5s';
set local statement_timeout = '30s';
lock table public.neighbor_nets in share mode;
lock table public.fundraising_drives in share row exclusive mode;
lock table public.fundraising_nizam_campaigns in share row exclusive mode;
create temporary table ym_campaign_mapping_input(nn_id uuid primary key, campaign_id text unique not null) on commit drop;
insert into ym_campaign_mapping_input values
${values};
do $mapping$
begin
  if not exists (select 1 from public.fundraising_drives where id = '${drive}' and not accept_nizam) then
    raise exception 'Fundraising drive missing or already accepting Nizam; no mapping changed';
  end if;
  if exists (select 1 from ym_campaign_mapping_input m left join public.neighbor_nets n on n.id = m.nn_id where n.id is null or not n.is_active) then
    raise exception 'Manifest contains unknown or inactive NNs; no mapping changed';
  end if;
  if exists (select 1 from public.neighbor_nets n left join ym_campaign_mapping_input m on m.nn_id = n.id where n.is_active and m.nn_id is null) then
    raise exception 'Manifest does not cover every active NN; no mapping changed';
  end if;
  if exists (
    select 1 from ym_campaign_mapping_input m join public.fundraising_nizam_campaigns c on c.campaign_id = m.campaign_id
    where c.drive_id <> '${drive}' or c.neighbor_net_id <> m.nn_id
  ) then raise exception 'Campaign is already attributed elsewhere; no mapping changed'; end if;
  if exists (
    select 1 from public.fundraising_nizam_campaigns c left join ym_campaign_mapping_input m
    on m.nn_id = c.neighbor_net_id and m.campaign_id = c.campaign_id
    where c.drive_id = '${drive}' and m.nn_id is null
  ) then raise exception 'Existing mappings conflict with manifest; no mapping changed'; end if;
end
$mapping$;
insert into public.fundraising_nizam_campaigns (campaign_id, drive_id, neighbor_net_id)
select campaign_id, '${drive}', nn_id from ym_campaign_mapping_input
on conflict (campaign_id) do nothing;
-- Review provider IDs against the actual database roster, including same-name NNs.
select m.campaign_id, n.id as nn_id, n.name as neighbor_net,
       s.id as subregion_id, s.name as subregion
from ym_campaign_mapping_input m
join public.neighbor_nets n on n.id = m.nn_id
join public.subregions s on s.id = n.subregion_id
order by s.name, n.name, n.id;
select count(*) as mapped_active_nns from public.fundraising_nizam_campaigns
where drive_id = '${drive}';
${apply ? 'commit;' : 'rollback; -- dry run only: no persistent changes'}
`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2)
  if (!args.length || args.length > 2 || (args.length === 2 && args[1] !== '--apply')) {
    console.error('Usage: bun scripts/platform/fundraising-campaign-mapping.ts manifest.json [--apply]')
    process.exitCode = 1
  } else {
    try {
      process.stdout.write(planMapping(JSON.parse(readFileSync(args[0], 'utf8')),args[1] === '--apply'))
    } catch (error) {
      console.error(error instanceof Error ? error.message : 'Invalid mapping manifest.')
      process.exitCode = 1
    }
  }
}
