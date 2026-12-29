/* how long the PO window takes with a real company's worth of estimates (1,500) and 14 installers */
const { start, open, seedQb, openWin, st } = require('./lib.cjs')
;(async () => {
  const b = await start(), p = await open(b, 'desk'); await seedQb(p)
  await p.evaluate(async (APP) => {
    const m = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`), R = window.__REAL
    const base = (await R.qb.estimates()).estimates
    const more = Array.from({ length: 1500 }, (_, i) => ({ ...base[1], id: 'x' + i, doc: String(3000 + i), customer: `Builder ${i % 60}:${100 + i} Sample Street ${i}`, customerId: 'cx' + i, status: i % 3 ? 'Accepted' : 'Pending' }))
    R.qb.estimates = async () => ({ ok: true, estimates: [...base, ...more] }); await m.qbEstimatesAll(true)
    window.__store.getState().commit((s) => { const like = s.jobs.harbor; for (let i = 0; i < 150; i++) s.jobs['g' + i] = { ...like, id: 'g' + i, name: `${100 + i} Sample Street ${i}`, address: `${100 + i} Sample Street ${i}, Lakewood`, qb: undefined } }, undefined, { undo: false })
  }, process.env.APP)
  const t = async (what, f) => { const a = Date.now(); await f(); await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); console.log(what, Date.now() - a, 'ms') }
  await t('open', () => p.evaluate(() => window.__store.getState().open({ t: 'book', jobId: 'harbor' })))
  await t('pick', () => p.click('[data-book-quote=philip]:visible'))
  await p.click('[data-po-bulk-open]'); await p.waitForTimeout(200)
  await t('type a number', () => p.keyboard.type('5')); await t('type another', () => p.keyboard.type('.')); await t('and another', () => p.keyboard.type('5'))
  await t('keep it', () => p.click('[data-bulk-apply]'))
  await t('one rate', async () => { const r = p.locator('[data-po-rate]').first(); await r.fill('7'); await r.blur() })
  await b.close()
})()
