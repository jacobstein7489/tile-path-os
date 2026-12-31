/* (Dec 31) what's for the whole job, on a screen: his PO, the estimate, the estimate being changed */
const { start, open, seedQb, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const V = (x) => `${x}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 2 }), T = (x) => `${size}: ${x}`; await seedQb(p)
    await p.evaluate(async (APP) => {
      const R = window.__REAL, was = R.qb.estimates, H = (t) => ({ item: '-', desc: t, amount: 0, qty: 1 }), L = (item, qty, rate, desc, x = {}) => ({ item, qty, rate, amount: qty * rate, desc: desc || item, ...x })
      const lines = [H('1ST FLOOR'), H('HALL BATHROOM #2 (5x8) 8\' ceiling'), L('Floor Tile Install', 40, 18), L('Wall Tile Install', 90, 22), H('2ND FLOOR'), H('TUB BATHROOM #3 (5x7) half tiled'), L('Floor Tile Install', 27, 18), L('Wall Tile Install', 60, 22), L('Waterproofing', 6, 250, 'Membrane on wet walls', { apart: true })]
      R.qb.estimates = async () => { const r = await was(); return { ...r, estimates: r.estimates.map((e) => (e.id !== 'e2' ? e : { ...e, lines, total: lines.reduce((n, l) => n + l.amount, 0) })) } }
      window.__store.getState().commit((s) => { s.items.push({ id: 'q-wp', name: 'Waterproofing', type: 'labor', unit: 'EA', price: 250, cost: 0, qb: 'Waterproofing', group: 'Floor prep' }); s.rules.crewRates.philip['q-wp'] = 60 }, undefined, { undo: false })
      const m = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`); await m.qbEstimatesAll(true)
    }, APP)
    await openWin(p, { t: 'book', jobId: 'willow', ests: ['e2'] }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(350)
    is(T('its own place on the PO'), await p.evaluate(() => [...document.querySelectorAll('[data-po-floor], [data-po-room-name]')].filter((e) => e.getBoundingClientRect().width).map((e) => (e.dataset.poFloor != null ? `# ${e.dataset.poFloor}` : e.innerText))), ['# 1st floor', 'Hall bathroom #2', '# 2nd floor', 'Tub bathroom #3', '# Whole job']); await p.locator('[data-po-line=q-wp]').scrollIntoViewIfNeeded(); await shot(p, `apart-${size}-1`)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(300)
    await openWin(p, { t: 'qbest', id: 'e2' }); await p.waitForTimeout(400); await p.locator('[data-qb-est-line]').last().scrollIntoViewIfNeeded(); await shot(p, `apart-${size}-2`)
    is(T('the estimate: a sheet of its own'), await p.evaluate(() => [...document.querySelectorAll('[data-qb-est-section]')].map((e) => [e.dataset.qbEstSection, e.querySelectorAll('[data-qb-est-line]').length])).then((l) => l.at(-1)), ['', 1])
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
