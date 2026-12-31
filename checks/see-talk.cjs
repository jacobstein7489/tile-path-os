/* the PO window as it is: a computer and a phone */
const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
const V = (s) => `${s}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size); await seedQb(p)
    await openWin(p, { t: 'book', jobId: 'harbor' })
    await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(400)
    await shot(p, `talk-${size}-0`)
    console.log(size, p.errs.slice(0, 4))
    await p.context().close()
  }
  await b.close()
})()
