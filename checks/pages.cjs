/* every page, on a phone and a computer: ONLY= PAGES= ROLE= */
const { start, open, shot, seedQb } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 1 }); if (process.env.QB) await seedQb(p)
    if (process.env.ROLE) await p.evaluate((r) => window.__store.getState().setRole(r), process.env.ROLE)
    for (const g of (process.env.PAGES || 'tasks,inbox,projects,schedule,tile,pos,leads,estimates,money,pay,suppliers,items,team,settings').split(',')) {
      await p.evaluate((g) => window.__store.getState().go({ page: g }), g); await p.waitForTimeout(650); await shot(p, `page-${size}${process.env.ROLE ? '-' + process.env.ROLE : ''}-${g}`)
    }
    console.log(size, p.errs.slice(0, 4)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
