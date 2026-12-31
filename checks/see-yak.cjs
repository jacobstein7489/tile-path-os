/* the site manager's: the crew list he sends, his daily report, Reports, a project's window */
const { start, open, st, shot, openWin } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size)
    await p.evaluate(() => window.__store.getState().commit((s) => { s.role = 'site' }, undefined, { undo: false })); await p.waitForTimeout(500)
    const jobs = await st(p, (s) => Object.values(s.jobs).map((j) => [j.id, j.name, j.stage, j.hold?.reason || '', j.site || '']))
    if (size === 'desk') console.log(JSON.stringify(jobs))
    await p.evaluate(() => { const b = [...document.querySelectorAll('[data-todo-next] button, [data-todo-next] a')][0]; b?.click() }); await p.waitForTimeout(700); await shot(p, `yak-${size}-crewlist`); console.log(await st(p, (s) => JSON.stringify(s.modals)))
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(300)
    await p.evaluate(() => window.__store.getState().go({ page: 'reports' })); await p.waitForTimeout(800); await shot(p, `yak-${size}-reports`); console.log(await p.evaluate(() => location.hash), await st(p, (s) => JSON.stringify(s.modals)))
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
    console.log(size, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})()
