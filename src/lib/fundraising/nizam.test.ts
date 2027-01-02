// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createHmac } from 'node:crypto'
import { handleNizamWebhook, nizamConfig } from './nizam'
import type { NizamLine, NizamVerifier } from './nizam'
import { isNizamWebhookRequest } from './config'
import { handleNizamProbe } from './nizam-probe'

const enabled = {enabled:true}
const url='https://ym.example/api/fundraising/nizam/webhook'
const body='{"synthetic":"bytes"}'
const request = (headers:Record<string,string>={}) => new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},body})
const line: NizamLine = {
  eventId:'de_fixture',transactionId:'order-1',campaignId:'campaign-1',type:'transaction.succeeded',
  amountCents:50000,currency:'USD',occurredAt:'2026-12-31T12:00:00.000Z',lineId:'line-1',operationId:'settlement-1',
}
const verify = (event: unknown): NizamVerifier => async () => ({status:'verified',event})

describe('Nizam direct database webhook',()=>{
  it('requires explicit enablement and a real verifier before any reads or writes',async()=>{
    const writer=vi.fn(), verifier=vi.fn()
    expect(nizamConfig({YM_NIZAM_WEBHOOK_ENABLED:'true'}).enabled).toBe(false)
    expect((await handleNizamWebhook(request(),enabled,null,writer)).status).toBe(503)
    expect((await handleNizamWebhook(request(),{enabled:false},verifier,writer)).status).toBe(503)
    expect(writer).not.toHaveBeenCalled()
    expect(verifier).not.toHaveBeenCalled()
  })
  it('only exempts the two exact configured POST paths from app login',()=>{
    const env={YM_NIZAM_WEBHOOK_ENABLED:'true',YM_NIZAM_PROBE_ENABLED:'true'}
    expect(isNizamWebhookRequest('/api/fundraising/nizam/webhook/','POST',env)).toBe(true)
    expect(isNizamWebhookRequest('/api/fundraising/nizam/probe/','POST',env)).toBe(true)
    for(const path of ['/api/fundraising/nizam/webhook/anything','/finance','/api/fundraising/summary']) {
      expect(isNizamWebhookRequest(path,'POST',env)).toBe(false)
    }
    expect(isNizamWebhookRequest('/api/fundraising/nizam/probe','GET',env)).toBe(false)
    expect(isNizamWebhookRequest('/api/fundraising/nizam/webhook','POST',{})).toBe(false)
  })
  it('authenticates original bytes and sends only canonical donation lines to the database',async()=>{
    const writer=vi.fn(async()=>({inserted:2}))
    const verifier:NizamVerifier=async(raw,headers)=>{
      expect(Buffer.from(raw).toString()).toBe(body)
      expect(headers.get('x-test-signature')).toBe('example')
      return {status:'verified',event:[{...line,donor:'never store'}, {...line,lineId:'line-2',campaignId:'campaign-2'}]}
    }
    expect((await handleNizamWebhook(request({'x-test-signature':'example'}),enabled,verifier,writer)).status).toBe(200)
    expect(writer).toHaveBeenCalledWith([line,{...line,lineId:'line-2',campaignId:'campaign-2'}])
  })
  it('test, ignored, unsigned, malformed, mixed batches and oversize requests never write',async()=>{
    const writer=vi.fn()
    expect((await handleNizamWebhook(request(),enabled,verify([{...line,eventId:'de_test_123'}]),writer)).status).toBe(200)
    expect((await handleNizamWebhook(request(),enabled,async()=>({status:'ignored'}),writer)).status).toBe(200)
    expect((await handleNizamWebhook(request(),enabled,async()=>({status:'invalid-signature'}),writer)).status).toBe(401)
    for(const event of [line,[{...line,amountCents:1.01}],[{...line,currency:'EUR'}],[line,{...line,eventId:'different'}],[{...line,lineId:null}]]){
      expect((await handleNizamWebhook(request(),enabled,verify(event),writer)).status).toBe(400)
    }
    expect((await handleNizamWebhook(request({'content-length':'135000'}),enabled,verify([line]),writer)).status).toBe(413)
    expect(writer).not.toHaveBeenCalled()
  })
  it('returns a retryable failure without leaking the database error',async()=>{
    const response=await handleNizamWebhook(request(),enabled,verify([line]),async()=>{throw new Error('sensitive detail')})
    expect(response.status).toBe(502)
    expect(await response.text()).not.toContain('sensitive detail')
  })
})

describe('isolated Nizam signature probe',()=>{
  const secret='whsec_'+Buffer.from('fixture-secret-no-real-credential').toString('base64')
  const token='a-local-test-token-32-characters-long'
  const env={YM_NIZAM_PROBE_ENABLED:'true',YM_NIZAM_PROBE_EXPIRES_AT:new Date(Date.now()+60000).toISOString(),YM_NIZAM_PROBE_TOKEN:token,YM_NIZAM_PROBE_SECRET:secret}
  const raw=JSON.stringify({id:'de_test_demo',type:'transaction.succeeded',donor:'private sample'})
  const probe=(key=token,body=raw,headers:Record<string,string>={})=>new Request('https://ym.example/api/fundraising/nizam/probe?key='+key,{method:'POST',headers:{'content-type':'application/json',...headers},body})
  it('finds a standard-webhooks candidate on exact bytes, without returning secret or donor fields',async()=>{
    const signature=createHmac('sha256',Buffer.from(secret.slice(6),'base64')).update('msg_1.1700000000.'+raw).digest('base64')
    const result=await handleNizamProbe(probe(token,raw,{'webhook-id':'msg_1','webhook-timestamp':'1700000000','webhook-signature':'v1,'+signature}),env)
    expect(result.status).toBe(200)
    const data=await result.json()
    expect(data.matches).toContain('webhook:id.timestamp.body/v1/base64;key=decoded-prefixed-base64')
    expect(JSON.stringify(data)).not.toContain(signature)
    expect(JSON.stringify(data)).not.toContain('private sample')
    expect(data.diagnosticOnly).toBe(true)
  })
  it('expires, requires token, and rejects all non-synthetic events',async()=>{
    expect((await handleNizamProbe(probe('wrong'),env)).status).toBe(404)
    expect((await handleNizamProbe(probe(),{...env,YM_NIZAM_PROBE_EXPIRES_AT:'2020-01-01T00:00:00Z'})).status).toBe(404)
    expect((await handleNizamProbe(probe(token,raw.replace('de_test_demo','de_real_demo')),env)).status).toBe(400)
    expect((await (await handleNizamProbe(probe(),env)).json()).matches).toEqual([])
  })
})
