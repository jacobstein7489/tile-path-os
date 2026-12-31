/* Pictures: the PO David answered. His page after (sent back, approved, sent on since), his two buttons once he changed something, and the same PO in the app */
const { start, open, seedQb, openWin, st, shot, APP } = require('./lib.cjs')
;(async () => {
  const b = await start(), dir = __dirname + '/../pics/'
  const p = await open(b, 'desk'); await seedQb(p)
  const got = await p.evaluate(async (APP) => {
    const m = (x) => import(`/@fs${APP}/src/${x}`)
    const pg = await m('lib/checkpage.ts'), P = await m('lib/poline.ts'), est = await m('tileos/features/poest.ts'), pc = await m('tileos/features/pocheck.ts')
    const s = window.__store.getState()
    const L = est.poFromEstimates(s, 'harbor', (id) => ({ ...s.rules.crewRates.philip, 'q-niche': 100 })[id] || 0, undefined, ['e1']).lines
    const N = L.map((l) => (l.itemId === 'q-floor' ? { ...l, rate: 5, amount: Math.round(l.n * 5) } : l.itemId === 'q-wall' ? { ...l, rate: 9, amount: l.n * 9 } : l.itemId === 'q-pan' && /master/i.test(l.room) ? { ...l, rate: 300, amount: 300 } : l))
    const f = pc.checkFacts(s, { jobId: 'harbor', lines: N, ests: ['e1'] })
    const at = { job: '48 Harbor Lane', address: '48 Harbor Lane, Lakewood, NJ 08701', start: 'Jan 18', name: 'David', to: 'Philip', from: 'Yanky', id: 'PO-1053', lines: N, ...f }
    const old = P.changesOf(L, N)
    return { old, L, N, brief: P.briefOf(old, N), before: P.sumBefore(old, N), was: P.sumOf(L), back: pg.renderCheck({ ...at, said: { ok: false, day: 'Dec 30', changed: old } }), note: pg.renderCheck({ ...at, said: { ok: false, day: 'Dec 30', note: 'The walls are too low, see if this works.', changed: old } }), ok: pg.renderCheck({ ...at, said: { ok: true, day: 'Dec 30', changed: P.briefOf(P.diffOf(L, N), L).map((x) => x.words), before: P.sumOf(L) } }), out: pg.renderCheck({ ...at, said: { ok: false, day: 'Dec 30', out: true } }), gone: pg.renderCheck({ ...at, gone: true }), ask: pg.renderCheck({ ...at, lines: L }) }
  }, APP)
  console.log(got.old.length, JSON.stringify(got.brief), got.before, got.was)
  for (const [n, w, h] of [['phone', 390, 844], ['desk', 1280, 800]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: n === 'phone' ? 2 : 1, isMobile: n === 'phone', hasTouch: n === 'phone' }), q = await c.newPage()
    for (const k of ['back', 'note', 'ok', 'out', 'gone']) { await q.setContent(got[k]); await q.waitForTimeout(120); await q.screenshot({ path: `${dir}back-${n}-${k}.png`, fullPage: k === 'back' }) }
    await q.setContent(got.ask); await q.waitForTimeout(120); if (n === 'phone') await q.click('details.a summary'); await q.locator('.e [name=rate]').first().fill('5'); await q.waitForTimeout(100); await q.screenshot({ path: `${dir}back-${n}-mine.png` })
    await q.click('[data-back]'); await q.waitForTimeout(700); await q.screenshot({ path: `${dir}back-${n}-note2.png` }); await c.close()
  }
  for (const size of ['wide', 'phone']) {
    const q = await open(b, size); await seedQb(q)
    await q.evaluate(({ N, old }) => window.__store.getState().commit((s) => { s.ipos.push({ id: 'PO-1053', jobId: 'harbor', crew: 'philip', status: 'Draft', date: 'Dec 29', ests: ['e1'], lines: N, changes: [], log: [{ date: 'Dec 30', who: 'david', text: 'David sent it back' }], check: { who: 'David', from: 'Yanky', at: '2026-12-29T19:00:00Z', ok: false, said: '2026-12-30T19:00:00Z', changed: old, sold: 52020 } }) }, undefined, { undo: false }), { N: got.N, old: got.old })
    await openWin(q, { t: 'ipo', id: 'PO-1053' }); await q.waitForTimeout(400); await shot(q, `back-app-${size}`); await q.context().close()
  }
  await b.close()
})().catch((e) => { console.log(String(e.stack || e).slice(0, 900)); process.exit(1) })
