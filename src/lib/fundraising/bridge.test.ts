// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { handleFundraisingApi } from './bridge'
import type { FundraisingViewer } from './region'

const cfg = { enabled: true, demo: false }
const get = (path = 'summary') => new Request('https://ym.example/api/fundraising/'+path)
const sample = {
  total: 150, goal: 1000, nn: [{rank:1,name:'Sample NN',amount:150,donor:'Private name'}],
  subregions: [{rank:1,name:'Sample SR',amount:150}],
  recentDonations: [{id:'anon-id',nn:'Sample NN',sr:'Sample SR',amount:150,email:'private@example.test'}],
  transactions: [{donor:'Private name'}],
  regionalStandings: [
    {nnId:'a',srId:'one',nn:'Same NN',sr:'Same SR',amount:100},
    {nnId:'b',srId:'two',nn:'Same NN',sr:'Same SR',amount:50},
  ],
}
const viewer = (srId: string, memberNNId: string): FundraisingViewer => ({
  state:'region',name:'Same SR',srId,memberNN:'Same NN',memberNNId,
  roster:[{id:memberNNId,name:'Same NN'},{id:'zero-'+srId,name:'Zero NN'}],
})
describe('fundraising database API boundary', () => {
  it('rejects disabled, demo, writes and cross-site origins before database access', async () => {
    const loader = vi.fn()
    expect((await handleFundraisingApi(get(),{...cfg,demo:true},loader)).status).toBe(503)
    expect((await handleFundraisingApi(get(),{...cfg,enabled:false},loader)).status).toBe(503)
    expect((await handleFundraisingApi(new Request(get(),{method:'POST'}),cfg,loader)).status).toBe(405)
    expect((await handleFundraisingApi(new Request(get(),{headers:{origin:'https://other.example'}}),cfg,loader)).status).toBe(403)
    expect(loader).not.toHaveBeenCalled()
  })
  it('coalesces reads but isolates regions by UUID even when their labels collide', async () => {
    const loader = vi.fn(async () => sample)
    const [a,b,g] = await Promise.all([
      handleFundraisingApi(get(),cfg,loader,'fundraising',viewer('one','a')),
      handleFundraisingApi(get(),cfg,loader,'fundraising',viewer('two','b')),
      handleFundraisingApi(get(),cfg,loader),
    ])
    expect(loader).toHaveBeenCalledOnce()
    const x = await a.json(), y = await b.json(), z = await g.json()
    expect(x.data.personalRegion).toEqual({state:'ready',name:'Same SR',srId:'one',memberNNId:'a',total:100,rankings:[
      {id:'a',rank:1,name:'Same NN',amount:100},{id:'zero-one',rank:2,name:'Zero NN',amount:0},
    ]})
    expect(y.data.personalRegion.total).toBe(50)
    expect(z.data.personalRegion).toEqual({state:'guest'})
    expect(a.headers.get('cache-control')).toBe('no-store')
    expect(x.data).not.toHaveProperty('regionalStandings')
    for (const body of [x,y,z]) {
      expect(JSON.stringify(body)).not.toContain('Private name')
      expect(JSON.stringify(body)).not.toContain('private@example.test')
      expect(body.data).not.toHaveProperty('transactions')
      expect(body.data.recentDonations[0]).toEqual({id:'anon-id',nn:'Sample NN',sr:'Sample SR',amount:150})
    }
  })
  it('keeps two identical NN names separate, including an SR-only member', async () => {
    const standings = [...sample.regionalStandings, {nnId:'c',srId:'one',nn:'Same NN',sr:'Same SR',amount:125}]
    const region = {state:'region' as const,name:'Same SR',srId:'one',memberNN:null,memberNNId:null,roster:[{id:'a',name:'Same NN'},{id:'c',name:'Same NN'}]}
    const loader = vi.fn(async () => ({...sample,regionalStandings:standings}))
    for(const memberNNId of [null,'a','c']) {
      const response=await handleFundraisingApi(get(),cfg,loader,'fundraising',{...region,memberNNId,memberNN:memberNNId?'Same NN':null})
      const {data}=await response.json()
      expect(data.personalRegion).toEqual({state:'ready',name:'Same SR',srId:'one',memberNNId,total:225,rankings:[
        {id:'c',rank:1,name:'Same NN',amount:125},{id:'a',rank:2,name:'Same NN',amount:100},
      ]})
    }
    expect(loader).toHaveBeenCalledOnce()
  })
  it('never shows zero when there is no drive or the source fails', async () => {
    const notReady=await handleFundraisingApi(get(),cfg,async()=>null)
    expect(notReady.status).toBe(503)
    expect((await notReady.json()).code).toBe('not_ready')
    const failure=await handleFundraisingApi(get(),cfg,async()=>{throw new Error('secret database detail')})
    expect(failure.status).toBe(502)
    expect(await failure.text()).not.toContain('secret database detail')
  })
  it('keeps national data visible when regional data is malformed',async()=>{
    const result=await handleFundraisingApi(get(),cfg,async()=>({...sample,regionalStandings:[{nn:'x',sr:'Same SR',amount:150}]}),'fundraising',viewer('one','a'))
    expect((await result.json()).data.personalRegion.state).toBe('unavailable')
  })
  it('keeps signed net changes from refunds and previous standings in the separate recap',async()=>{
    const recap={start:'2026-03-08T06:00:00.000Z',end:'2026-03-09T06:00:00.000Z',raised:-30,goal:1000,currentTotal:120,previousTotal:150,
      count:0,undatedCount:0,unassignedNN:0,unassignedSR:0,nnOmitted:0,srOmitted:0,
      nn:[{name:'Sample NN',rank:2,previousRank:1,raised:-30,total:120,private:'hide'}],subregions:[]}
    const loader=vi.fn(async (action)=>action==='dailyRecap'?recap:sample)
    await handleFundraisingApi(get(),cfg,loader)
    const response=await handleFundraisingApi(get('recap'),cfg,loader,'dailyRecap')
    expect(response.status).toBe(200)
    const result=await response.json()
    expect(result.data.raised).toBe(-30)
    expect(result.data.nn[0]).toEqual({name:'Sample NN',rank:2,previousRank:1,raised:-30,total:120})
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
