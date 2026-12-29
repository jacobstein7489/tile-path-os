const { start, open, seedQb, openWin, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size); await seedQb(p)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await shot(p, `po-${size}-1`)
    await p.click('[data-book-quote=philip]:visible'); await p.waitForTimeout(300); await shot(p, `po-${size}-2`)
    console.log(size, p.errs.slice(0, 5))
    await p.context().close()
  }
  await b.close()
})()
