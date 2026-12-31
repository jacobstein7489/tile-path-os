/* (Dec 31) only pictures: a touch-up list that's with two installers, one line on its day, one not decided, one fixed, and the words of a WhatsApp for someone who can't open it */
const { start, open, openWin, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size, { scale: 2 })
    await p.evaluate(() => window.__store.getState().commit((s) => {
      s.jobs.elm = { ...JSON.parse(JSON.stringify(Object.values(s.jobs)[0])), id: 'elm', name: '114 Elm Place', address: '114 Elm Place, Lakewood, NJ', stage: 'punch', crew: 'philip', site: 'yakov', issues: [], hold: undefined }
      s.tasks = s.tasks.filter((t) => t.jobId !== 'elm'); s.punch = s.punch.filter((x) => x.jobId !== 'elm')
      const P = (id, text, x = {}) => s.punch.push({ id, jobId: 'elm', text, where: '', owner: 'philip', status: 'open', ...x })
      P('p1', 'Install bench, guest bathroom', { due: 'Jan 4' }); P('p2', 'Fix the niche', { owner: 'leo', where: 'Primary bathroom', note: 'Waiting on the tile' }); P('p3', 'Regrout the corner by the tub, the whole side from the floor up to the window', { owner: undefined }); P('p4', 'Clean the haze', { status: 'verify', owner: 'yakov' })
    }, undefined, { undo: false }))
    await openWin(p, { t: 'touchups', jobId: 'elm' }); await p.waitForTimeout(400); await shot(p, `mixed-${size}`); await p.evaluate(() => window.__store.getState().closeAll())
    await openWin(p, { t: 'job', id: 'elm' }); await p.waitForTimeout(600); await shot(p, `mixed-${size}-job`)
    await p.context().close()
  }
  await b.close()
})()
