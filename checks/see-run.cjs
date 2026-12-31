/* Pictures: where POs are run. The list, the PO being made (nobody picked, one picked), on his screens; and a pending estimate's PO */
const { start, open, seedQb, openWin, st, shot, APP } = require('./lib.cjs')
;(async () => {
  const b = await start(), V = (x) => `${x}:visible`, tag = process.env.TAG || 'now'
  for (const size of (process.env.ONLY || 'wide,desk,phone').split(',')) {
    const p = await open(b, size); await seedQb(p)
    await st(p, (s) => { s.closeAll(); s.go({ page: 'pos' }) }); await p.waitForTimeout(700); await shot(p, `run-${tag}-${size}-list`)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.waitForTimeout(500); await shot(p, `run-${tag}-${size}-1`)
    await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(500); await shot(p, `run-${tag}-${size}-2`)
    await p.fill('[data-po-missing-rate]', '90').catch(() => 0); await p.keyboard.press('Enter'); await p.waitForTimeout(400); await p.click('[data-rate-close]').catch(() => 0); await p.waitForTimeout(300); await shot(p, `run-${tag}-${size}-3`)
    if (tag !== 'now') {
      /* a discount: typed, on everything; nobody picked */
      await p.click(V('[data-cut-open]')); await p.waitForTimeout(150); await p.fill(V('[data-cut-v]'), '10'); await p.waitForTimeout(300); await shot(p, `run-${tag}-${size}-6`)
      await p.fill(V('[data-cut-v]'), '40'); await p.waitForTimeout(300); await shot(p, `run-${tag}-${size}-7`)
      await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(300); if (size !== 'phone') await shot(p, `run-${tag}-${size}-8`)
    }
    /* the same estimate, still pending */
    await st(p, (s) => s.closeAll())
    await p.evaluate(async (APP) => { const R = window.__REAL, was = R.qb.estimates; R.qb.estimates = async () => { const r = await was(); return { ...r, estimates: r.estimates.map((e) => ({ ...e, status: 'Pending' })) } }; const m = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`); await m.qbEstimatesAll(true); window.dispatchEvent(new Event('tileos:qb-marked')) }, APP)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.waitForTimeout(500); await shot(p, `run-${tag}-${size}-4`)
    await st(p, (s) => s.closeAll()); await openWin(p, { t: 'qbest', id: 'e1' }); await p.waitForTimeout(500); await shot(p, `run-${tag}-${size}-5`)
    await p.close()
  }
  await b.close()
})().catch((e) => { console.log(String(e).slice(0, 600)); process.exit(1) })
