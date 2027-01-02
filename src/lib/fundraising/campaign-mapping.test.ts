// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { planMapping } from '../../../scripts/platform/fundraising-campaign-mapping'

const driveId='00000000-0000-4000-8000-00000000f301'
const nnId='00000000-0000-4000-8000-00000000f201'
const otherId='00000000-0000-4000-8000-00000000f202'
const manifest={driveId,mappings:[{nnId,campaignId:'fc_fixture_one'},{nnId:otherId,campaignId:'fc_fixture_two'}]}
describe('owner-operated campaign mapping generator',()=>{
  it('defaults to an atomic dry run with complete active-roster and no-remap checks',()=>{
    const sql=planMapping(manifest)
    expect(sql).toMatch(/begin;/)
    expect(sql).toMatch(/Manifest does not cover every active NN/)
    expect(sql).toMatch(/already attributed elsewhere/)
    expect(sql).toContain('n.id as nn_id, n.name as neighbor_net')
    expect(sql).toContain('s.id as subregion_id, s.name as subregion')
    expect(sql).toMatch(/rollback; -- dry run only/)
    expect(sql).not.toMatch(/\bcommit;/)
    expect(planMapping(manifest,true)).toMatch(/\ncommit;\n$/)
  })
  it('rejects duplicate, synthetic, invalid and unsafe IDs before generating SQL',()=>{
    for(const invalid of [
      {...manifest,mappings:[manifest.mappings[0],{nnId,campaignId:'fc_other'}]},
      {...manifest,mappings:[manifest.mappings[0],{nnId:otherId,campaignId:'fc_fixture_one'}]},
      {...manifest,mappings:[{nnId,campaignId:'fc_test0001'}]},
      {...manifest,mappings:[{nnId,campaignId:"fc_x';drop table x"}]},
      {...manifest,driveId:'invalid'},
      {...manifest,mappings:[]},
      null,
    ])expect(()=>planMapping(invalid)).toThrow()
  })
})
