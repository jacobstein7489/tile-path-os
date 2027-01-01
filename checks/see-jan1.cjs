/* pictures of what he spoke about on Jan 1: Yakov's Projects and a job, the reports, Today's to-dos */
const { start, open, openWin, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 2 : 1 }), go = async (role, r) => { await p.evaluate(({ role, r }) => { const s = window.__store.getState(); s.closeAll(); window.__store.setState({ role }); s.go(r) }, { role, r }); await p.waitForTimeout(700) }
    await p.evaluate(() => window.__store.getState().commit((s) => { const j = Object.values(s.jobs).filter((x) => x.stage === 'installation')[1]; j.hold = { reason: 'Waiting on the GC', since: 'Dec 22', by: 'ys', crew: true }; window.__held = j.id }, undefined, { undo: false })); const held = await p.evaluate(() => window.__held)
    await go('site', { page: 'projects' }); await shot(p, `jan1-${size}-projects-site`)
    await go('site', { page: 'job', jobId: held }); await shot(p, `jan1-${size}-job-site`)
    await go('owner', { page: 'profit' }); await shot(p, `jan1-${size}-reports`)
    await go('owner', { page: 'profit', id: 'open' }); await shot(p, `jan1-${size}-open`)
    await go('site', { page: 'today' }); await shot(p, `jan1-${size}-today-site`)
    await go('owner', { page: 'today' }); await shot(p, `jan1-${size}-today`)
    console.log(size, held, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
