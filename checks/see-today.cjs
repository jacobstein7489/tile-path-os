const { start, open, shot } = require('./lib.cjs')
;(async () => { const b = await start()
  for (const size of (process.env.ONLY || 'desk,wide,phone').split(',')) { const p = await open(b, size, { scale: size === 'phone' ? 2 : 1 }); await p.waitForTimeout(900); await shot(p, `today-${size}`)
    if (process.env.FULL) await p.screenshot({ path: `${__dirname}/../pics/today-${size}-full.png`, fullPage: true })
    console.log(size, p.errs.slice(0, 3)); await p.context().close() }
  await b.close() })()
