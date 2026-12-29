const { start, open, seedQb, st, shot, APP } = require('./lib.cjs')
;(async () => { const b = await start()
  for (const size of ['desk', 'phone']) { const p = await open(b, size, { scale: 2 }); await p.waitForTimeout(500); await shot(p, `next-${size}`); await p.context().close() }
  await b.close() })()
