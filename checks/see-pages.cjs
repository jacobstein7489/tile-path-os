/* the pages a PO's link opens, and the emails that bring someone there: pictures, and that they add up */
const { start, open, seedQb, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  const p = await open(b, 'desk'); await seedQb(p)
  const out = await p.evaluate(async (APP) => {
    const m = (x) => import(`/@fs${APP}/src/${x}`)
    const pg = { ...(await m('lib/popage.ts')), ...(await m('lib/checkpage.ts')) }, est = await m('tileos/features/poest.ts'), kit = await m('lib/mailkit.ts'), line = await m('lib/poline.ts')
    const s = window.__store.getState()
    const L = est.poFromEstimates(s, 'harbor', (id) => s.rules.crewRates.leo[id] || 0, undefined, ['e1']).lines
    const at = { job: '48 Harbor Lane', address: '48 Harbor Lane, Lakewood, NJ 08701', start: 'Jan 18', rooms: [] }, total = L.reduce((n, l) => n + l.amount, 0)
    const page = {
      check: pg.renderCheck({ ...at, name: 'David', to: 'Leo', from: 'Yanky', id: 'PO-1053', lines: L, sold: 52020 }),
      checked: pg.renderCheck({ ...at, name: 'David', to: 'Leo', from: 'Yanky', id: 'PO-1053', lines: L, sold: 52020, said: { ok: true, day: 'Dec 28', changed: ['Wall Tile Install, Master bathroom: $8.50 → $8'] } }),
      small: pg.renderCheck({ ...at, name: 'David', to: 'Leo', from: 'Yanky', id: 'PO-1054', lines: L.slice(0, 4), sold: 4280 }),
      po: pg.renderPO({ ...at, name: 'Leo', id: 'PO-1053', rev: 1, lines: pg.hisLines(L), total }),
      ask: pg.renderAsk({ ...at, name: 'Leo', lines: L }),
      none: pg.renderNoPO(),
    }
    const mail = (look) => kit.briefMail({ first: 'David', say: 'Here is Leo’s PO for 48 Harbor Lane. Open it to approve it, change it, or send it back.', job: '48 Harbor Lane, Lakewood, NJ', total: '$19,605', sub: 'Leo’s pay · PO-1053 · 14 areas, 49 lines', link: '#', button: 'Open the PO', from: 'Yanky Stein', look })
    return { page, mails: { green: mail({}), light: mail({ style: 'light' }), plain: mail({ style: 'plain', font: 'classic' }), classic: mail({ font: 'classic' }) }, total, n: L.length, stamp: line.stampOf(L) }
  }, process.env.APP)
  const fs = require('fs'), dir = __dirname + '/../pics/'
  for (const size of ['phone', 'desk']) {
    const c = await b.newContext({ viewport: size === 'phone' ? { width: 390, height: 844 } : { width: 1200, height: 900 }, deviceScaleFactor: size === 'phone' ? 2 : 1, isMobile: size === 'phone' })
    const q = await c.newPage()
    for (const [k, html] of Object.entries(out.page)) { await q.setContent(html); await q.waitForTimeout(80); await q.screenshot({ path: `${dir}page-${size}-${k}.png` }) }
    for (const [k, html] of Object.entries(out.mails)) { await q.goto(`http://127.0.0.1:${process.env.PORT}/robots.txt`); await q.setContent(`<body style="margin:0">${html.split('https://cobblestone.lovable.app/').join('/')}</body>`); await q.waitForTimeout(150); await q.screenshot({ path: `${dir}mail-${size}-${k}.png` }) }
    /* (typing on it, approving it: david.cjs) */
    await c.close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
