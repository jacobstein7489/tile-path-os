/* pictures: the windows with the green side, on a phone and a computer */
const { start, open, seedQb, openWin, shot, st, more } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size, { scale: 1.5 }); await seedQb(p)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.waitForTimeout(400); await shot(p, `sh-${size}-book`)
    await more(p, '[data-cut-open]'); await p.waitForTimeout(300); await shot(p, `sh-${size}-book-cut`)
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click('[data-book-quote=philip]:visible'); await p.waitForTimeout(400); await shot(p, `sh-${size}-book-picked`); await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click('[data-book-quote=leo]:visible'); await p.waitForTimeout(400); await shot(p, `sh-${size}-book-leo`)
    await p.click('[data-book-send]:visible'); await p.waitForTimeout(900); await shot(p, `sh-${size}-send`)
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click('[data-tab=few]:visible').catch(() => {}); await p.waitForTimeout(400); await shot(p, `sh-${size}-few`)
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    const cos = await st(p, (s) => s.cos?.[0]?.id || s.changeOrders?.[0]?.id), mats = await st(p, (s) => s.pos?.[0]?.id)
    console.log(size, cos, mats)
    if (cos) { await openWin(p, { t: 'co', id: cos }); await p.waitForTimeout(400); await shot(p, `sh-${size}-co`); await st(p, (s) => s.closeAll()); await p.waitForTimeout(300) }
    if (mats) { await openWin(p, { t: 'po', id: mats }); await p.waitForTimeout(400); await shot(p, `sh-${size}-mat`); await st(p, (s) => s.closeAll()); await p.waitForTimeout(300) }
    console.log(size, p.errs.slice(0, 4))
    await p.context().close()
  }
  await b.close()
})()
