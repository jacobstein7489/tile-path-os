/* what every check needs: the page open on a made-up day, a made-up QuickBooks, pictures, and a count of what's right */
const { chromium } = require('playwright')
const APP = process.env.APP, PORT = process.env.PORT
const SIZES = { desk: { width: 1536, height: 730 }, wide: { width: 1576, height: 856 }, phone: { width: 390, height: 844 }, ipad: { width: 820, height: 1180 } }
let ok = 0, bad = 0
const is = (what, got, want = true) => { const good = typeof want === 'function' ? want(got) : JSON.stringify(got) === JSON.stringify(want); if (good) ok++; else { bad++; console.log('✗', what, '\n   got ', JSON.stringify(got), typeof want === 'function' ? '' : '\n   want ' + JSON.stringify(want)) } }
const done = () => { console.log(`${ok} ok, ${bad} failed`); return bad }
async function start() { return chromium.launch({ args: ['--font-render-hinting=none'] }) }
async function open(b, size = 'desk', o = {}) {
  const phone = size === 'phone'
  /* o.context: the same phone, the app opened again */
  const c = o.context || await b.newContext({ viewport: SIZES[size], deviceScaleFactor: o.scale || (phone ? 2 : 1), isMobile: phone, hasTouch: phone })
  /* (Dec 31) his daily updates are one closed line till it's tapped: open for the checks that work in them (o.fresh: as it comes) */
  if (!o.context && !o.fresh) await c.addInitScript(() => { try { if (localStorage.getItem('tileos-updates-shown') == null) localStorage.setItem('tileos-updates-shown', '1') } catch { /* */ } })
  const p = await c.newPage()
  p.errs = []
  p.on('pageerror', (e) => p.errs.push('uncaught: ' + String(e.stack || e).slice(0, 500)))
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource|validateDOMNesting/.test(m.text())) p.errs.push(m.text().slice(0, 400)) })
  await p.goto(`http://127.0.0.1:${PORT}/?today=${o.today || '2026-12-28'}`)
  await p.waitForFunction(() => !!window.__store && !!document.querySelector('nav, aside, [data-page]'), null, { timeout: 90000 })
  await p.waitForTimeout(500)
  return p
}
/** a made-up QuickBooks: a house with 14 areas, a small job with two estimates, one still pending */
async function seedQb(p, o = {}) {
  await p.evaluate(async ({ APP, o }) => {
    const S = window.__store, R = window.__REAL
    const L = (item, qty, rate, desc = item) => ({ item, qty, rate, amount: Math.round(qty * rate * 100) / 100, desc })
    const room = (name) => ({ item: '-', desc: name, amount: 0, qty: 1 })
    const areas = [
      ['POWDER BATHROOM #1 (4.25x5.75) Fully 8\'', 27, 148, 0, 1], ['MASTER BATHROOM (10.5x12) Shower to ceiling', 126, 312, 28, 2], ['GIRLS BATHROOM (5x8.5) Tub to ceiling', 43, 96, 0, 1], ['BOYS BATHROOM (5x8) Tub to ceiling', 40, 94, 0, 1],
      ['GUEST BATHROOM (6x8) Shower to ceiling', 48, 122, 14, 1], ['BASEMENT BATHROOM (6x7) Shower to ceiling', 42, 118, 12, 1], ['LAUNDRY ROOM (8x10)', 80, 0, 0, 0], ['MUDROOM (7x9)', 63, 0, 0, 0], ['KITCHEN (22x18)', 396, 0, 0, 0],
      ['PANTRY (6x8)', 48, 0, 0, 0], ['FRONT ENTRY (10x12)', 120, 0, 0, 0], ['SIDE ENTRY (5x7)', 35, 0, 0, 0], ['KITCHEN BACKSPLASH', 0, 0, 0, 0, 54], ['LIVING ROOM FIREPLACE', 0, 0, 0, 0, 0, 1]]
    const lines = areas.flatMap(([n, f, w, sf, niche, splash, fire]) => [room(n), ...(f ? [L('Floor Tile Install', f, 18)] : []), ...(w ? [L('Wall Tile Install', w, 22)] : []), ...(sf ? [L('Shower Floor Install', sf, 38), L('Shower Pan Install', 1, 850)] : []), ...(niche ? [L('Niche Install', niche, 250)] : []), ...(w ? [L('Metal Edge Install', 32, 9)] : []), ...(f ? [L('Saddle Install', 1, 75)] : []), ...(splash ? [L('Backsplash Install', splash, 34)] : []), ...(fire ? [L('Fireplace Install', 1, 2400)] : [])])
    const sum = (ls) => Math.round(ls.reduce((n, l) => n + l.amount, 0) * 100) / 100
    const E = (id, doc, date, customer, ls, status) => ({ id, doc, date, customer, customerId: 'c' + id, total: sum(ls), status, lines: ls })
    const two = [room('MAIN FLOOR'), L('Floor Tile Install', 210, 18), L('Saddle Install', 2, 75)], more = [room('FIREPLACE'), L('Fireplace Install', 1, 2600), L('Wall Tile Install', 40, 24)]
    const list = [E('e1', '2048', '2026-12-14', 'Maple Ridge Homes:48 Harbor Lane', lines, 'Accepted'), E('e2', '2051', '2026-12-16', 'Sample Client:7 Willow Court', two, 'Accepted'), E('e3', '2060', '2026-12-20', 'Sample Client:7 Willow Court', more, 'Accepted'), E('e4', '2063', '2026-12-21', 'Oak & Pine:12 Cedar Road', two, 'Pending')]
    const st = { configured: true, connected: true, company: 'Made-up Tile', env: 'production', mail: true }
    R.qb = { status: async () => st, estimates: async () => ({ ok: true, estimates: list }), bills: async () => ({ ok: true, bills: [] }), ...(o.qb || {}) }
    S.getState().commit((s) => {
      const J = (id, name, client, extra = {}) => { s.jobs[id] = { ...JSON.parse(JSON.stringify(Object.values(s.jobs)[0])), id, name, address: name + ', Lakewood, NJ', client, stage: 'gettingready', crew: undefined, contract: 0, qb: { ids: extra.ids, po: extra.po }, stageDates: { won: 'Dec 21' }, ...extra.j } ; s.rooms[id] = []; s.prep[id] = {} }
      const like = Object.values(s.jobs).find((j) => ['gameplan', 'gettingready', 'prep', 'ready'].includes(j.stage)) || Object.values(s.jobs)[0]
      J('harbor', '48 Harbor Lane', 'Maple Ridge Homes', { ids: ['e1'], j: { stage: like.stage } }); J('willow', '7 Willow Court', 'Sample Client', { ids: ['e2', 'e3'], j: { stage: like.stage } }); J('cedar', '12 Cedar Road', 'Oak & Pine', { j: { stage: like.stage } })
      const I = (id, name, unit, price, cost, type = 'labor') => ({ id, name, type, unit, price, cost, qb: name, group: 'Tile install' })
      s.items = [I('q-floor', 'Floor Tile Install', 'SF', 18, 0), I('q-wall', 'Wall Tile Install', 'SF', 22, 0), I('q-sfloor', 'Shower Floor Install', 'SF', 38, 0), I('q-pan', 'Shower Pan Install', 'EA', 850, 0), I('q-niche', 'Niche Install', 'EA', 250, 0), I('q-edge', 'Metal Edge Install', 'LF', 9, 0), I('q-saddle', 'Saddle Install', 'EA', 75, 0), I('q-splash', 'Backsplash Install', 'SF', 34, 0), I('q-fire', 'Fireplace Install', 'LS', 2400, 0), ...s.items]
      s.rules.crewRates = {
        philip: { 'q-floor': 6, 'q-wall': 8, 'q-sfloor': 15, 'q-pan': 350, 'q-edge': 3, 'q-splash': 14, 'q-fire': 900 },
        leo: { 'q-floor': 6.5, 'q-wall': 8.5, 'q-sfloor': 16, 'q-pan': 350, 'q-niche': 100, 'q-edge': 3.5, 'q-splash': 15, 'q-fire': 1000 },
        alex: { 'q-floor': 7, 'q-wall': 9, 'q-sfloor': 16, 'q-pan': 400, 'q-niche': 125, 'q-edge': 4, 'q-splash': 16, 'q-fire': 1200 },
        walter: { 'q-floor': 5.5, 'q-wall': 7.5 }, caesar: {} }
      /* (Dec 31) a company that pays for metal edges: what's usual (no pay for them) is checked in nopay.cjs */
      if (!o.metals) s.rules.noPay = { ...(s.rules.noPay || {}), 'q-edge': false }
      s.team = s.team.map((m) => (m.role === 'crew' ? { ...m, phone: m.key === 'philip' ? '(732) 555-0142' : m.phone, email: m.key === 'philip' ? 'philip@example.com' : m.email } : m))
    }, undefined, { undo: false })
    const m = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`)
    await m.qbEstimatesAll(true)
  }, { APP, o })
  await p.waitForTimeout(150)
}
const openWin = (p, w) => p.evaluate((w) => window.__store.getState().open(w), w).then(() => p.waitForTimeout(450))
/** (Jan 1) what's under a PO's ···: opened, and that one pressed */
const more = async (p, item) => { await p.click('[data-po-more]:visible'); await p.waitForTimeout(200); await p.click(item); await p.waitForTimeout(200) }
/** his pay, and how much of the estimate that is, where it's on the screen: a phone's bar, big on the green, or on his line in the list */
const paid = (p) => p.evaluate(() => { const v = (s) => [...document.querySelectorAll(s)].find((e) => e.getClientRects().length), el = v('[data-ipo-total]') || v('[data-ipo-pay]'), row = el ? '' : v('[data-crew-pick] [aria-checked=true]')?.innerText || ''; return [el ? el.innerText.trim() : (row.match(/\$[\d,.]+/) || [null])[0], ((el ? (v('[data-po-share]') || v('[data-ipo-share]'))?.innerText : row) || '').match(/\d+%/)?.[0] || null] })
const st = (p, f, a) => p.evaluate(`(${f})(window.__store.getState(), ${JSON.stringify(a ?? null)})`)
const shot = (p, name) => p.screenshot({ path: `${__dirname}/../pics/${name}.png` })
module.exports = { more, paid, SIZES, start, open, seedQb, openWin, st, shot, is, done, APP, PORT }
