/* Pictures: a discount being tried on a PO, with the button that puts it on the estimate */
const { start, open, seedQb, openWin, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start(), V = (x) => `${x}:visible`
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size); await seedQb(p); await p.evaluate(() => { window.__REAL.qb.writeEstimate ||= async () => ({ ok: true }); window.__REAL.qb.openEstimate ||= async () => ({ ok: false }) })
    await st(p, (s) => { s.closeAll(); s.go({ page: 'pos' }) }); await p.waitForTimeout(500)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.waitForTimeout(400)
    await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(400)
    await p.fill('[data-po-missing-rate]', '90').catch(() => 0); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.click('[data-rate-close]').catch(() => 0)
    await p.click(V('[data-cut-open]')); await p.waitForTimeout(150); await p.fill(V('[data-cut-v]'), '10'); await p.waitForTimeout(4500); await shot(p, `cut-${size}`)
    console.log(size, await p.locator(V('[data-cut-put]')).count()); await p.close()
  }
  await b.close()
})().catch((e) => { console.log(String(e).slice(0, 600)); process.exit(1) })
