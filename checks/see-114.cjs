const { start, open, openWin, st, shot } = require('./lib.cjs'), { seed } = require('./seed114.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 2 }); await seed(p, 'punch'); const tag = process.env.TAG || 'was'
    const go = async (role, r) => { await p.evaluate(({ role, r }) => { const s = window.__store.getState(); s.closeAll(); window.__store.setState({ role }); s.go(r) }, { role, r }); await p.waitForTimeout(800) }
    for (const role of ['owner', 'site']) {
      await go(role, { page: 'today' }); await shot(p, `s114-${tag}-${size}-today-${role}`)
      await go(role, { page: 'projects' }); await openWin(p, { t: 'job', id: 'elm' }); await p.waitForTimeout(900); await shot(p, `s114-${tag}-${size}-job-${role}`)
      await go(role, { page: 'profit', id: 'open' }); await p.evaluate(() => document.querySelector('[data-open-job=elm]')?.scrollIntoView({ block: 'start' })); await p.waitForTimeout(300); await shot(p, `s114-${tag}-${size}-report-${role}`)
    }
    await go('owner', { page: 'today' }); await openWin(p, { t: 'touchups', jobId: 'elm' }); await p.waitForTimeout(600); await shot(p, `s114-${tag}-${size}-touch`)
    console.log(size, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
