const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
;(async () => {
  const b = await start()
  const P = (process.env.PARTS || 'stands,progress,photos,scope,materials,billing,people,files').split(',')
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 2 : 1.5 }); if (process.env.QB) await seedQb(p)
    const id = process.env.JOB || '119'
    for (const t of P) { await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(150); await openWin(p, { t: 'job', id, tab: t === 'stands' ? undefined : t }); await p.waitForTimeout(350); await shot(p, `part-${size}-${t}`) }
    console.log(size, p.errs.slice(0, 4)); await p.context().close()
  }
  await b.close()
})()
