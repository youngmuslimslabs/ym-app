// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parseNizamPayloadCandidate } from './nizam-payload'

const amounts = (amount: number, covered_fee: number) => ({amount, covered_fee, grand_total: amount+covered_fee, currency:'USD'})
function fixture(refunded = false) {
  const first = amounts(5000,300), second = amounts(2000,100), total = amounts(7000,400)
  return {
    id:'de_test_example', object:'event', api_version:'2026-07-01', created:'2026-12-31T07:27:19.245Z',
    type:refunded?'transaction.refunded':'transaction.succeeded', organization:{id:'org_test'},
    data:{
      object:{ id:'ord_test',object:'transaction',status:'SUCCEEDED',completed_at:'2026-01-01T12:00:05.000Z',
        amounts:total,settled:total,contact:{email:'donor@example.test'},payment_method:{card:{last_4:'4242'}},
        lines:[
          {id:'ordl_one',campaign:{id:'fc_one',name:'Test one'},amounts:first,settled:first},
          {id:'ordl_two',campaign:{id:'fc_two',name:'Test two'},amounts:second,settled:second},
        ],
      },
      refund:refunded?{
        id:'re_test',refund_grand_total:2350,lines:[
          {id:'rfl_one',order_line_id:'ordl_one',campaign_id:'fc_one',refund_line_grand_total:1050,refund_line_covered_fee:50},
          {id:'rfl_two',order_line_id:'ordl_two',campaign_id:'fc_two',refund_line_grand_total:1300,refund_line_covered_fee:100},
        ],
      }:undefined,
    },
  }
}
describe('observed Nizam synthetic wire schema (not production authentication)',()=>{
  it('attributes each original line independently and excludes covered fees and donor data',()=>{
    const result=parseNizamPayloadCandidate(fixture(),'org_test')
    expect(result.status).toBe('candidate')
    if(result.status!=='candidate')throw new Error('fixture should parse')
    expect(result.lines.map(l=>[l.lineId,l.campaignId,l.amountCents,l.occurredAt])).toEqual([
      ['ordl_one','fc_one',5000,'2026-01-01T12:00:05.000Z'],['ordl_two','fc_two',2000,'2026-01-01T12:00:05.000Z'],
    ])
    expect(JSON.stringify(result)).not.toContain('donor@example.test')
    expect(JSON.stringify(result)).not.toContain('4242')
  })
  it('links partial refund lines to original NN campaigns and separate stable operation IDs',()=>{
    const result=parseNizamPayloadCandidate(fixture(true),'org_test')
    expect(result.status).toBe('candidate')
    if(result.status!=='candidate')throw new Error('fixture should parse')
    expect(result.lines.map(l=>[l.lineId,l.operationId,l.campaignId,l.amountCents,l.occurredAt])).toEqual([
      ['ordl_one','rfl_one','fc_one',1000,'2026-12-31T07:27:19.245Z'],
      ['ordl_two','rfl_two','fc_two',1200,'2026-12-31T07:27:19.245Z'],
    ])
  })
  it('handles a complete refund without counting covered fees',()=>{
    const value=fixture(true)
    value.data.refund!.lines=[{id:'rfl_full',order_line_id:'ordl_one',campaign_id:'fc_one',refund_line_grand_total:5300,refund_line_covered_fee:300}]
    value.data.refund!.refund_grand_total=5300
    const result=parseNizamPayloadCandidate(value)
    expect(result).toMatchObject({status:'candidate',lines:[{lineId:'ordl_one',operationId:'rfl_full',amountCents:5000}]})
  })
  it('rejects inconsistent totals, mismatched campaign/line, foreign currency/version/org and excess refunds',()=>{
    const wrongTotal=fixture();wrongTotal.data.object.amounts.grand_total++
    const wrongCampaign=fixture(true);wrongCampaign.data.refund!.lines[0].campaign_id='fc_other'
    const wrongLine=fixture(true);wrongLine.data.refund!.lines[0].order_line_id='ordl_missing'
    const wrongCurrency=fixture();wrongCurrency.data.object.lines[0].settled.currency='EUR'
    const wrongVersion=fixture();wrongVersion.api_version='wrong'
    const tooMuch=fixture(true);tooMuch.data.refund!.lines[0].refund_line_grand_total=999999
    for(const event of [wrongTotal,wrongCampaign,wrongLine,wrongCurrency,wrongVersion,tooMuch]){
      expect(parseNizamPayloadCandidate(event,'org_test')).toEqual({status:'invalid'})
    }
    expect(parseNizamPayloadCandidate(fixture(),'org_other')).toEqual({status:'invalid'})
  })
})
