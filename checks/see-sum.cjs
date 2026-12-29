const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 2 }); await seedQb(p)
    await p.evaluate(() => { const s = window.__store.getState(); s.commit((x) => { x.rules.crewRates.philip['q-niche'] = 100 }, undefined, { undo: false }) })
    await openWin(p, { t: 'book', jobId: 'harbor', crew: 'philip', ests: ['e1'] }); await shot(p, `sum-${size}-0`)
    const scroll = (y) => p.evaluate((y) => { document.querySelectorAll('.scroll-soft').forEach((e) => { if (e.scrollHeight > e.clientHeight + 50) e.scrollTop = y }) }, y).then(() => p.waitForTimeout(150))
    await scroll(420); await shot(p, `sum-${size}-1`)
    const r = p.locator('[data-po-rate]').nth(6); await r.fill('9'); await r.press('Enter'); await r.blur(); await p.waitForTimeout(350); await shot(p, `sum-${size}-2`)
    await p.locator('[data-rate-once]').click().catch(() => 0); await p.waitForTimeout(150)
    await scroll(99999); await shot(p, `sum-${size}-3`)
    await scroll(0); await p.click('[data-po-bulk-open]'); await p.waitForTimeout(150); await p.fill('[data-bulk-value]', '14'); await p.waitForTimeout(350); await shot(p, `sum-${size}-4`)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
    const id = await st(p, (s) => (s.ipos.find((x) => x.status === 'Accepted' && x.changes.length) || {}).id); await openWin(p, { t: 'ipo', id }); await p.click('[data-ipo-more]'); await p.waitForTimeout(150); await p.click('[data-ipo-change]'); await p.waitForTimeout(250); await shot(p, `sum-${size}-5`)
    console.log(size, p.errs.slice(0, 4)); await p.context().close()
  }
  await b.close()
})()
