/* Today, his and the site manager's, on a computer and a phone, with a few things at one house */
const { start, open, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) for (const role of (process.env.ROLE || 'owner,site').split(',')) {
    const p = await open(b, size)
    await p.evaluate((role) => window.__store.getState().commit((s) => {
      s.role = role
      const ids = Object.keys(s.jobs), me = role === 'site' ? 'yakov' : 'ys', T = (id, title, jobId, o = {}) => s.tasks.push({ id, title, jobId, type: 'Field', owner: me, for: [role], state: 'now', due: 'Today', tone: 'info', log: [], ...o })
      T('h1', 'Check the height of the floor by the door', '119'); T('h2', 'Check if the saddles came in', '119', { type: 'Materials' }); T('h3', 'Measure the niche', '119', { type: 'Schedule' }); T('h4', 'Call the designer about the grout', '119'); T('h5', 'Ask the GC when the shower doors come', '530'); T('h6', 'Water is coming in by the window', '530', { urgent: true, tone: 'bad' })
      void ids
    }, undefined, { undo: false }), role)
    await p.waitForTimeout(700); await shot(p, `tday-${size}-${role}${process.env.TAG || ''}`)
    if (process.env.FULL) await p.screenshot({ path: `${__dirname}/../pics/tday-${size}-${role}-full.png`, fullPage: true })
    console.log(size, role, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})()
