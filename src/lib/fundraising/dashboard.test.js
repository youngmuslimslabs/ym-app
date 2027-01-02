// @vitest-environment node
import { readFileSync } from 'node:fs'
import { renderFundraisingHtml } from './markup'
import { YM_WORDMARK_PATHS } from '../../components/brand/ym-wordmark'
import { JSDOM, VirtualConsole } from 'jsdom'
import { afterEach, describe, expect, it, vi } from 'vitest'

const html = readFileSync('src/lib/fundraising/views/dashboard.html', 'utf8')
const documents = []
afterEach(() => documents.splice(0).forEach(dom => dom.window.close()))

async function openDashboard({ live = false, setup = () => {}, fetch } = {}) {
  const errors = []
  const console = new VirtualConsole()
  console.on('jsdomError', error => errors.push(error.message))
  const dom = new JSDOM(renderFundraisingHtml(html, live), {
    runScripts: 'dangerously',
    url: 'http://localhost:3000/fundraising/',
    pretendToBeVisual: true,
    virtualConsole: console,
    beforeParse(window) {
      setup(window)
      window.matchMedia = () => ({ matches: true })
      window.fetch = fetch ?? (() => { throw new Error('Demo must never contact a live API') })
      // jsdom does not implement native dialog methods in all versions.
      const proto = window.HTMLDialogElement.prototype
      if (!proto.showModal) proto.showModal = function () { this.setAttribute('open', '') }
      if (!proto.close) proto.close = function () {
        this.removeAttribute('open')
        this.dispatchEvent(new window.Event('close'))
      }
    },
  })
  documents.push(dom)
  await Promise.resolve()
  await new Promise(resolve => setImmediate(resolve))
  return { window: dom.window, $: id => dom.window.document.getElementById(id), errors }
}

const openDemo = (setup = () => {}) => openDashboard({ setup })

describe('standalone fundraising region panel', () => {
  it('shows every local NN and highlights the member, then updates alongside the national scoreboard', async () => {
    const { $, errors } = await openDemo()
    expect($('dailyRecapDialog').open).toBe(true)
    expect($('recapRaised').textContent).toBe('+$2,350')
    $('recapContinue').click()
    expect($('regionTitle').textContent).toBe('New York East')
    expect($('regionRows').children).toHaveLength(8)
    expect($('regionRows').querySelector('.own .region-name').textContent).toBe('Shelter Rock')
    expect($('regionRows').lastElementChild.querySelector('.region-amount').textContent).toBe('$0')
    expect($('regionTotal').textContent).toBe('$10,200')
    $('demoBoost').click()
    expect($('total').textContent).toBe('$33,000.00')
    expect($('regionTotal').textContent).toBe('$10,700')
    expect($('regionRows').querySelector('.own .region-amount').textContent).toBe('$8,100')
    expect($('nnPodium').textContent).toContain('$8,100')
    expect($('nnPodium').firstElementChild.querySelector('.rank-name').textContent).toBe('Shelter Rock')
    expect($('srPodium').textContent).toContain('$10,700')
    expect($('donationGroups').textContent).toContain('Shelter Rock')
    expect($('donationGroups').textContent).toContain('New York East')
    expect(errors).toEqual([])
  })
  it('links back to YM, uses the exact SVG, and groups demo controls under Debug', async () => {
    const { window, $, errors } = await openDemo()
    $('recapContinue').click()
    expect($('backToYM').getAttribute('href')).toBe('/home')
    expect([...window.document.querySelectorAll('.ym-brand path')].map(p=>p.getAttribute('d'))).toEqual([...YM_WORDMARK_PATHS])
    expect(window.document.querySelectorAll('#hero [role="progressbar"]')).toHaveLength(1)
    expect($('overallRing').getAttribute('aria-valuenow')).toBe('65')
    expect($('debugMenu').hidden).toBe(false)
    expect($('debugMenu').open).toBe(false)
    $('debugMenu').open=true
    $('demoBoost').click()
    expect($('debugMenu').open).toBe(false)
    expect(errors).toEqual([])
  })
  it('uses UUIDs rather than identical labels for row identity, order and highlight', async () => {
    const { window, $, errors } = await openDemo()
    const rows=[{id:'nn-a',rank:1,name:'Same NN',amount:500},{id:'nn-b',rank:2,name:'Same NN',amount:400}]
    const region={state:'ready',name:'Same SR',srId:'sr-a',memberNNId:'nn-b',total:900,rankings:rows}
    window.renderPersonalRegion(region)
    expect($('regionRows').children).toHaveLength(2)
    expect($('regionRows').querySelector('.own').dataset.nnId).toBe('nn-b')
    const b=$('regionRows').lastElementChild
    window.renderPersonalRegion({...region,rankings:[{...rows[1],rank:1,amount:600},{...rows[0],rank:2}]})
    expect($('regionRows').firstElementChild).toBe(b)
    window.renderPersonalRegion({...region,memberNNId:'nn-a'})
    expect($('regionRows').querySelector('.own').dataset.nnId).toBe('nn-a')
    window.renderPersonalRegion({...region,memberNNId:null})
    expect($('regionRows').querySelectorAll('.own')).toHaveLength(0)
    window.renderPersonalRegion({...region,srId:'sr-b',memberNNId:null,rankings:[{id:'nn-c',rank:1,name:'Same NN',amount:100}]})
    expect($('regionRows').children).toHaveLength(1)
    expect($('regionRows').firstElementChild.dataset.nnId).toBe('nn-c')
    expect(errors).toEqual([])
  })
  it('reorders rows, supports a member below fifth, and clears old rows for guest and unavailable states', async () => {
    const { window, $, errors } = await openDemo()
    $('recapContinue').click()
    const rows = Array.from({ length: 7 }, (_, i) => ({ id: 'houston-nn-'+(i+1), rank: i + 1, name: 'Houston NN ' + (i + 1), amount: 1000 - i * 100 }))
    const region = { state: 'ready', name: 'Houston', srId: 'houston', memberNNId: 'houston-nn-7', total: 4900, rankings: rows }
    window.renderPersonalRegion(region)
    expect($('regionTitle').textContent).toBe('Houston')
    expect($('regionRows').textContent).not.toContain('Shelter Rock')
    expect($('regionRows').querySelector('.own').dataset.rank).toBe('7')
    const next = [{ ...rows[6], rank: 1, amount: 2000 }, ...rows.slice(0, 6).map((item, i) => ({ ...item, rank: i + 2 }))]
    window.renderPersonalRegion({ ...region, total: 6500, rankings: next })
    expect($('regionRows').firstElementChild.classList.contains('own')).toBe(true)
    expect($('regionRows').firstElementChild.querySelector('.region-amount').textContent).toBe('$2,000')
    window.renderPersonalRegion({ state: 'guest' })
    expect($('regionRows').children).toHaveLength(0)
    expect($('regionResults').hidden).toBe(true)
    expect($('regionSignIn').hidden).toBe(false)
    window.renderPersonalRegion({ state: 'unavailable', name: 'Houston' })
    expect($('regionTitle').textContent).toBe('Houston')
    expect($('regionState').classList.contains('error')).toBe(true)
    expect($('regionSignIn').hidden).toBe(true)
    expect(errors).toEqual([])
  })
})

describe('live fundraising document', () => {
  it('loads the real API mode without simulation controls and preserves refund-aware daily recaps', async () => {
    const summary = {
      total: 500, goal: 1000, progress: .5, count: 1,
      nn: [{ rank: 1, name: 'Current NN', amount: 500 }],
      subregions: [{ rank: 1, name: 'Current SR', amount: 500 }],
      personalRegion: {
        state: 'ready', name: 'Current SR', srId: 'current-sr', memberNNId: 'current-nn', total: 500,
        rankings: [{ id: 'current-nn', rank: 1, name: 'Current NN', amount: 500 }],
      },
      unassignedNN: 0, unassignedSR: 0, recentDonations: [],
      updatedAt: '2027-01-02T05:00:00Z',
    }
    const recap = {
      start: '2027-01-01T05:00:00Z', end: '2027-01-02T05:00:00Z',
      raised: -100, count: 0, goal: 1000, currentTotal: 500, previousTotal: 600,
      undatedCount: 0, unassignedNN: 0, unassignedSR: 0,
      nn: [{ rank: null, name: 'Refunded NN', total: 0, previousRank: 2, raised: -100 }],
      subregions: [], nnOmitted: 0, srOmitted: 0,
    }
    const fetch = vi.fn(async path => {
      const data = path === '/api/fundraising/summary/' ? summary
        : path === '/api/fundraising/recap/' ? recap : null
      if (!data) throw new Error('Unexpected API request: ' + path)
      return { ok: true, json: async () => ({ ok: true, data }) }
    })
    const { $, errors } = await openDashboard({ live: true, fetch })
    expect(fetch.mock.calls.map(([path]) => path)).toEqual([
      '/api/fundraising/summary/', '/api/fundraising/recap/',
    ])
    expect($('statusText').textContent).toBe('LIVE')
    expect($('total').textContent).toBe('$500.00')
    expect($('regionTitle').textContent).toBe('Current SR')
    expect($('nnPodium').textContent).toContain('Current NN')
    for (const id of ['debugMenu','demoBoost', 'demoBatch', 'demoBreak']) expect($(id).hidden).toBe(true)
    expect($('dailyRecapDialog').open).toBe(true)
    expect($('recapRaised').textContent).toBe('-$100')
    expect($('recapEmpty').hidden).toBe(true)
    expect($('recapGoalChange').textContent).toBe('-10 percentage points')
    expect($('recapNnRows').textContent).toContain('#2 → Unranked')
    expect(errors).toEqual([])
  })

  it('shows an honest not-live state when setup is incomplete', async () => {
    const fetch=vi.fn(async()=>({ok:false,json:async()=>({ok:false,code:'not_ready'})}))
    const { $, errors }=await openDashboard({live:true,fetch})
    expect($('statusText').textContent).toBe('NOT LIVE')
    expect($('total').textContent).toBe('—')
    expect($('snapshotOpen').disabled).toBe(true)
    expect($('debugMenu').hidden).toBe(true)
    expect(fetch).toHaveBeenCalledOnce()
    expect(errors).toEqual([])
  })
  it('keeps real totals available if measuring the display font fails', async () => {
    const { $, errors } = await openDemo(w => {
      Object.defineProperty(w.HTMLElement.prototype, 'clientWidth', { get: () => 240 })
      w.HTMLCanvasElement.prototype.getContext = () => { throw new Error('Canvas unavailable') }
    })
    $('recapContinue').click()
    $('demoBoost').click()
    expect($('total').textContent).toBe('$33,000.00')
    expect($('statusText').textContent).toBe('DEMO PREVIEW')
    expect(errors).toEqual([])
  })
})

function mockSnapshot(window, options = {}) {
  const labels = [], downloads = [], paths = []
  window.Path2D = class { constructor(d) { this.d = d } }
  const ctx = {
    fillRect() {}, save() {}, restore() {}, translate() {}, scale() {}, fill(path) { paths.push(path.d) },
    measureText: value => ({ width: String(value).length * 16 }),
    fillText: value => labels.push(value),
  }
  window.HTMLCanvasElement.prototype.getContext = () => ctx
  window.HTMLCanvasElement.prototype.toBlob = function (callback, type) {
    callback(options.fail ? null : new window.Blob(['PNG'], { type }))
  }
  window.URL.createObjectURL = vi.fn(() => 'blob:mock-snapshot')
  window.URL.revokeObjectURL = vi.fn()
  window.HTMLAnchorElement.prototype.click = function () { downloads.push(this.download) }
  return { labels, downloads, paths }
}

describe('shareable fundraising snapshot', () => {
  it('exports a frozen, timestamped demo with totals, both national rankings and the local region', async () => {
    let mock
    const { $, errors } = await openDemo(window => { mock = mockSnapshot(window) })
    $('recapContinue').click()
    $('snapshotOpen').click()
    expect($('snapshotDialog').open).toBe(true)
    expect($('snapshotCanvas').hidden).toBe(false)
    expect($('snapshotCanvas').width).toBe(1080)
    expect(mock.paths).toEqual([...YM_WORDMARK_PATHS])
    expect(mock.labels).toEqual(expect.arrayContaining([
      '$32,500.00', 'Goal $50,000', '65% of goal', 'National NN rankings',
      'National SR rankings', 'New York East · NN rankings', '$10,200', 'NN West',
    ]))
    expect(mock.labels.some(label => label.startsWith('DEMO · Sample data'))).toBe(true)
    expect(mock.labels.join(' ')).not.toMatch(/Your NN|Zelle|demo-0/)
    expect($('snapshotShare').hidden).toBe(true)
    $('demoBoost').click()
    expect($('total').textContent).toBe('$33,000.00')
    expect(mock.labels).not.toContain('$33,000.00')
    $('snapshotDownload').click()
    expect(mock.downloads[0]).toMatch(/^YM-Fundraising-\d{4}-\d{2}-\d{2}-DEMO\.png$/)
    $('snapshotClose').click()
    mock.labels.length = 0
    $('snapshotOpen').click()
    expect(mock.labels).toEqual(expect.arrayContaining(['$33,000.00', '$10,700', '$8,100']))
    expect(errors).toEqual([])
  })

  it('shares the prepared PNG through the native file share API and leaves download available after cancellation', async () => {
    const nativeShare = vi.fn().mockRejectedValue(Object.assign(new Error('Canceled'), { name: 'AbortError' }))
    let mock
    const { $, errors } = await openDemo(window => {
      mock = mockSnapshot(window)
      Object.defineProperties(window.navigator, {
        share: { value: nativeShare },
        canShare: { value: ({ files }) => files.length === 1 && files[0].type === 'image/png' },
      })
    })
    $('recapContinue').click()
    $('snapshotOpen').click()
    expect($('snapshotShare').hidden).toBe(false)
    $('snapshotShare').click()
    await Promise.resolve()
    expect(nativeShare).toHaveBeenCalledOnce()
    expect(nativeShare.mock.calls[0][0].files[0].name).toMatch(/-DEMO\.png$/)
    expect(mock.downloads).toEqual([])
    expect($('snapshotDownload').disabled).toBe(false)
    expect(errors).toEqual([])
  })

  it('keeps the dashboard usable when image creation fails and permits retry', async () => {
    const options = { fail: true }
    const { $, errors } = await openDemo(window => mockSnapshot(window, options))
    $('recapContinue').click()
    $('snapshotOpen').click()
    expect($('snapshotRetry').hidden).toBe(false)
    expect($('snapshotDownload').disabled).toBe(true)
    options.fail = false
    $('snapshotRetry').click()
    expect($('snapshotCanvas').hidden).toBe(false)
    expect($('snapshotDownload').disabled).toBe(false)
    expect($('snapshotRetry').hidden).toBe(true)
    $('snapshotClose').click()
    expect($('snapshotDialog').open).toBe(false)
    expect(errors).toEqual([])
  })
})

describe('New York fundraising dates', () => {
  it('uses Eastern midnight and daylight saving rather than the viewer timezone', async () => {
    const { window, errors } = await openDemo()
    expect(window.ymEasternDayKey(new window.Date('2027-01-01T04:59:59Z'))).toBe('2026-12-31')
    expect(window.ymEasternDayKey(new window.Date('2027-01-01T05:00:00Z'))).toBe('2027-01-01')
    expect(window.ymEasternDayKey(new window.Date('2027-07-01T03:59:59Z'))).toBe('2027-06-30')
    expect(window.ymEasternDayKey(new window.Date('2027-07-01T04:00:00Z'))).toBe('2027-07-01')
    expect(errors).toEqual([])
  })
})
