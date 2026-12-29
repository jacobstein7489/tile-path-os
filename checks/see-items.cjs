const { start, open, seedQb, shot } = require('./lib.cjs')
;(async () => { const b = await start()
  for (const size of ['desk', 'phone']) { const p = await open(b, size, { scale: size === 'desk' ? 1 : 2 }); await seedQb(p, {}); await p.evaluate(async () => { window.__REAL.qb.items = async () => ({ ok: true, items: [['Floor Tile Install', 19], ['Wall Tile Install', 23]].map(([name, price], i) => ({ id: String(i), name, type: 'Service', price })) }); window.__store.getState().go({ page: 'items' }) }); await p.waitForTimeout(800); await shot(p, `items-${size}`)
    console.log(size, p.errs.slice(0, 3), await p.locator('[title="Set in QuickBooks"]').count()); await p.context().close() }
  await b.close() })()
