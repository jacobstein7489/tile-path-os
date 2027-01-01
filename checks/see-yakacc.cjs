/* pictures: what the site manager has since Jan 1: contacts, New, a job's edit, off hold */
const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 1.5 }); await seedQb(p)
    await p.evaluate(() => window.__store.getState().commit((s) => { s.role = 'site'; const j = s.jobs.willow || Object.values(s.jobs).find((x) => x.stage === 'installation'); j.hold = { reason: 'Waiting for material', since: '2026-12-24T15:00:00Z', by: 'ys' } ; window.__held = j.id }, undefined, { undo: false })); await p.waitForTimeout(500)
    const held = await p.evaluate(() => window.__held); console.log(size, held, await st(p, (s) => JSON.stringify(s.access.site)))
    await shot(p, `ya-${size}-today`)
    for (const pg of ['projects', 'clients', 'designers', 'subs', 'suppliers', 'pos']) { await p.evaluate((pg) => window.__store.getState().go({ page: pg }), pg); await p.waitForTimeout(500); await shot(p, `ya-${size}-${pg}`) }
    for (const [n, w] of [['job', { t: 'job', id: held }], ['edit', { t: 'editproject', id: held }], ['new', { t: 'new' }], ['newreq', { t: 'newreq' }], ['newcrew', { t: 'installerform' }], ['client', { t: 'customer', id: await st(p, (s) => Object.keys(s.clients)[0]) }], ['sub', { t: 'sub', id: 'philip' }]]) {
      await openWin(p, w); await p.waitForTimeout(500); await shot(p, `ya-${size}-${n}`); await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    }
    console.log(size, p.errs.slice(0, 4)); await p.context().close()
  }
  await b.close()
})()
