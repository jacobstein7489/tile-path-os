/* how long New PO and the PO window take with a company's worth of estimates */
const { start, open, seedQb, openWin, st, APP } = require('./lib.cjs')
;(async () => {
  const b = await start(), p = await open(b, 'phone', { scale: 1 }); await seedQb(p)
  const cdp = await p.context().newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await p.evaluate(async (APP) => {
    const S = window.__store, R = window.__REAL, had = (await R.qb.estimates()).estimates, L = had[0].lines, streets = ['Oak', 'Maple', 'Cedar', 'Pine', 'Elm', 'Birch', 'Willow', 'Ash', 'Spruce', 'Holly']
    const more = Array.from({ length: 1500 }, (_, i) => ({ id: 'z' + i, doc: String(5000 + i), date: `2026-${String(1 + (i % 12)).padStart(2, '0')}-1${i % 9}`, customer: `Builder ${i % 60}:${100 + i} ${streets[i % 10]} Street`, customerId: 'z' + i, total: 9000, status: ['Accepted', 'Pending', 'Closed', 'Rejected'][i % 4], lines: i % 7 ? L.slice(0, 20) : L }))
    R.qb.estimates = async () => ({ ok: true, estimates: [...had, ...more] })
    S.getState().commit((s) => { const like = JSON.stringify(s.jobs.harbor); for (let i = 0; i < 250; i++) { const k = i * 4; s.jobs['z' + i] = { ...JSON.parse(like), id: 'z' + i, name: `${100 + k} ${streets[k % 10]} Street`, address: `${100 + k} ${streets[k % 10]} Street, Lakewood, NJ`, client: `Builder ${k % 60}`, qb: undefined } } }, undefined, { undo: false })
    await (await import(`/@fs${APP}/src/tileos/features/qbscope.ts`)).qbEstimatesAll(true)
  }, APP)
  await p.waitForTimeout(1500)
  const time = (what, w, sel) => p.evaluate(async ({ w, sel }) => { const t = performance.now(); window.__store.getState().open(w); while (![...document.querySelectorAll(sel)].some((e) => e.getClientRects().length)) await new Promise((r) => setTimeout(r, 5)); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); return Math.round(performance.now() - t) }, { w, sel }).then((ms) => console.log(what, ms, 'ms'))
  await time('New PO', { t: 'pojob' }, '[data-pojob]'); await st(p, (s) => s.closeAll()); await p.waitForTimeout(400)
  await time('New PO again', { t: 'pojob' }, '[data-pojob]'); await st(p, (s) => s.closeAll()); await p.waitForTimeout(400)
  await time('PO', { t: 'book', jobId: 'harbor' }, '[data-po-line]'); await st(p, (s) => s.closeAll()); await p.waitForTimeout(400)
  await time('estimate', { t: 'qbest', id: 'e1' }, '[data-qb-est-line]')
  await st(p, (s) => s.closeAll()); await p.waitForTimeout(400); await openWin(p, { t: 'book', jobId: 'harbor', cut: true }).catch(() => 0); await p.waitForTimeout(400)
  if (await p.locator('[data-cut-v]:visible').count()) { const ms = await p.evaluate(async () => { const el = [...document.querySelectorAll('[data-cut-v]')].find((e) => e.getClientRects().length), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set, out = []; for (const v of ['1', '10', '12', '15']) { const t = performance.now(); set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); out.push(Math.round(performance.now() - t)) } return out }); console.log('each key in the discount box', ms.join(', '), 'ms') }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
