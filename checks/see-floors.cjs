/* David's page and the installer's page, floor by floor, on a phone and on a computer */
const { start, open, seedQb, openWin, shot, APP } = require('./lib.cjs')
;(async () => {
  const b = await start(), p = await open(b, 'desk', {}); await seedQb(p)
  const pages = await p.evaluate(async (APP) => {
    const C = await import(`/@fs${APP}/src/lib/checkpage.ts`), P = await import(`/@fs${APP}/src/lib/popage.ts`)
    const L = (floor, room, item, itemId, n, rate, unit = 'SF') => ({ item, itemId, n, rate, qty: `${n} ${unit}`.trim(), amount: Math.round(n * rate), room, floor })
    const lines = [L('1st floor', 'POWDER ROOM (5x6) half tiled', 'Floor Tile Install', 'q-floor', 30, 6), L('1st floor', 'POWDER ROOM (5x6) half tiled', 'Wall Tile Install', 'q-wall', 80, 8), L('1st floor', 'KITCHEN (20x15)', 'Floor Tile Install', 'q-floor', 300, 6),
      L('2nd floor', 'Hall bathroom, 2nd floor (5x8) Tub to ceiling', 'Floor Tile Install', 'q-floor', 40, 6), L('2nd floor', 'Hall bathroom, 2nd floor (5x8) Tub to ceiling', 'Wall Tile Install', 'q-wall', 100, 8), L('2nd floor', "MASTER BATHROOM (10x12) 8' ceiling", 'Floor Tile Install', 'q-floor', 120, 6),
      L('Basement', 'Hall bathroom, basement (6x7)', 'Floor Tile Install', 'q-floor', 42, 6), L('Basement', 'PLAYROOM (20x30)', 'Floor Tile Install', 'q-floor', 600, 6), { item: 'Heated floor mat', qty: '1', n: 1, rate: 200, amount: 200 }]
    const est = { lines: lines.map((l) => Math.round((l.n || 0) * ((l.rate || 0) * 2.7))) }
    const o = { id: 'PO-1046', job: '20 Garden Way', address: '20 Garden Way, Lakewood, NJ', lines, rooms: [] }
    return { david: C.renderCheck({ ...o, name: 'David', to: 'Philip', from: 'Yanky', sold: est.lines.reduce((a, x) => a + x, 0), est, limit: 50 }), him: P.renderPO({ ...o, name: 'Philip', rev: 1, lines: P.hisLines(lines), total: lines.reduce((a, l) => a + l.amount, 0) }), ask: P.renderAsk({ ...o, name: 'Philip' }) }
  }, APP)
  for (const [k, html] of Object.entries(pages)) for (const [size, w, h] of [['phone', 390, 844], ['desk', 1280, 900]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: size === 'phone' ? 2 : 1, isMobile: size === 'phone', hasTouch: size === 'phone' }), q = await c.newPage()
    await q.setContent(html); await q.waitForTimeout(300)
    if (size === 'phone') await q.evaluate(() => document.querySelectorAll('details.a')[1]?.setAttribute('open', ''))
    await q.screenshot({ path: `${__dirname}/../pics/flp-${k}-${size}.png`, fullPage: size === 'phone' }); await c.close()
  }
  await b.close() })()
