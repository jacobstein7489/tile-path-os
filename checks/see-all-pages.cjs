/* pictures: every page of the side menu, on a computer and a phone, with a made-up QuickBooks in it */
const { start, open, seedQb, st, shot } = require('./lib.cjs'), { seedBooks } = require('./see-rep-each.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 1 }); await seedQb(p); await seedBooks(p); if (process.env.ROLE) await p.evaluate((r) => window.__store.getState().setRole(r), process.env.ROLE)
    for (const n of (process.env.P || 'projects,tile,leads,estimates,money,pay,clients,designers,suppliers,items,settings').split(',')) { await p.evaluate((n) => window.__store.getState().go({ page: n }), n); await p.waitForTimeout(800); await shot(p, `all-${size}-${n}`) }
    console.log(size, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(1) })
