/* Pictures: what the memo says that matters, on a PO: nobody picked, one picked, the whole memo */
const { start, open, openWin, st, shot } = require('./lib.cjs'), { seedMemo } = require('./memofix.cjs')
;(async () => {
  const b = await start(), V = (x) => `${x}:visible`
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size); await seedMemo(p)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.waitForTimeout(500); await shot(p, `memo-${size}-1`)
    await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(600); await shot(p, `memo-${size}-2`)
    if (size === 'phone') { await p.evaluate(() => { const e = [...document.querySelectorAll('[data-po-area]')][1]; e?.scrollIntoView({ block: 'start' }) }); await p.waitForTimeout(300); await shot(p, `memo-${size}-3`) }
    await p.click(V('[data-po-more]')); await p.waitForTimeout(250); await shot(p, `memo-${size}-4`); await p.click(V('[data-po-memo-flip]')); await p.waitForTimeout(300); await shot(p, `memo-${size}-5`)
    await p.close()
  }
  await b.close()
})().catch((e) => { console.log(String(e).slice(0, 600)); process.exit(1) })
