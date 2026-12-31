/* the crew list with touch-ups, long names, many jobs */
const { start, open, openWin, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size)
    await p.evaluate(() => window.__store.getState().commit((s) => {
      s.role = 'site'
      const like = s.jobs['118'], names = ['401 North Fifth Avenue', '7 Willow Court', '48 Harbor Lane', '1911 Meadow Run', 'Ridgeway Boulevard Clubhouse', '12 Cedar Road']
      const crews = ['jose', 'philip', 'leo', 'alex', 'walter', 'philip']
      names.forEach((n, i) => { s.jobs['z' + i] = { ...JSON.parse(JSON.stringify(like)), id: 'z' + i, name: n, address: n, crew: crews[i], stage: 'installation', onSite: { day: '2026-12-24', crew: crews[i], workers: i % 3 ? 3 : 0 } } })
      s.punch.push({ id: 'c1', jobId: 'z1', text: 'Chip by the door', where: '', status: 'open', owner: 'philip' }, { id: 'c2', jobId: 'z1', text: 'Regrout the niche in the master bathroom', where: '', status: 'open', owner: 'philip' }, { id: 'c3', jobId: 'z0', text: 'Loose tile', where: '', status: 'open', owner: 'jose' })
    }, undefined, { undo: false })); await p.waitForTimeout(300)
    await openWin(p, { t: 'crewreport' }); await p.waitForTimeout(400); await shot(p, `crew-${size}`)
    await p.locator('[data-crew-fix="2"]').click(); await p.waitForTimeout(300); await shot(p, `crew-${size}-fix`)
    await p.locator('[data-crew-add]').scrollIntoViewIfNeeded(); await p.click('[data-crew-add]'); await p.waitForTimeout(300); await shot(p, `crew-${size}-add`)
    console.log(size, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})()
