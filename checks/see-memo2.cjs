/* Pictures: further down the PO, Bulk edit's list with the marble in it, and the pages David and the installer get */
const { start, open, openWin, st, shot, APP } = require('./lib.cjs'), { seedMemo } = require('./memofix.cjs')
;(async () => {
  const b = await start(), V = (x) => `${x}:visible`, p = await open(b, 'desk'); await seedMemo(p)
  await openWin(p, { t: 'book', jobId: 'harbor' }); await p.waitForTimeout(400); await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(500)
  await p.evaluate(() => { [...document.querySelectorAll('[data-po-area]')][2].scrollIntoView({ block: 'start' }) }); await p.waitForTimeout(300); await shot(p, 'memo-desk-6')
  await p.click(V('[data-po-bulk-open]')); await p.waitForTimeout(300); await p.locator(V('[data-bulk-what], [data-po-bulk] [role=combobox], [data-po-bulk] button[aria-haspopup]')).first().click().catch(() => 0); await p.waitForTimeout(400); await shot(p, 'memo-desk-7')
  const pages = await p.evaluate(async (APP) => {
    const s = window.__store.getState(), E = await import(`/@fs${APP}/src/tileos/features/poest.ts`), C = await import(`/@fs${APP}/src/lib/checkpage.ts`), P = await import(`/@fs${APP}/src/lib/popage.ts`), r = s.rules.crewRates.leo
    const e = E.poFromEstimates(s, 'harbor', (id) => r[id] || 0), ls = e.lines, total = ls.reduce((n, l) => n + l.amount, 0)
    return { check: C.renderCheck({ name: 'David', to: 'Leo', from: 'Yanky', id: 'PO-9', job: '48 Harbor Lane', address: '48 Harbor Lane, Lakewood, NJ', lines: ls, rooms: [], sold: 52020, est: { lines: e.sold }, limit: 50 }, {}), his: P.renderPO({ name: 'Leo', id: 'PO-9', rev: 1, job: '48 Harbor Lane', lines: P.hisLines(ls), rooms: [], total }) }
  }, APP)
  for (const [w, k, h] of [['desk', 1280, 800], ['phone', 390, 844]]) for (const n of ['check', 'his']) { const q = await b.newPage({ viewport: { width: k, height: h }, deviceScaleFactor: w === 'phone' ? 2 : 1 }); await q.setContent(pages[n]); await q.evaluate(() => { document.querySelectorAll('details.a').forEach((d, i) => { d.open = i < 3 }) }); await q.waitForTimeout(200); await q.screenshot({ path: `${__dirname}/../pics/memo-${n}-${w}.png`, fullPage: false }); if (w === 'phone') { await q.evaluate(() => window.scrollTo(0, 520)); await q.waitForTimeout(150); await q.screenshot({ path: `${__dirname}/../pics/memo-${n}-${w}2.png` }) } await q.close() }
  await b.close()
})().catch((e) => { console.log(String(e).slice(0, 900)); process.exit(1) })
