/* Today and the crew list as they are now: closed updates, urgent, sorted by job, the window behind "3 things", the crew list */
const { start, open, st, shot, openWin } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) for (const role of ['owner', 'site']) {
    const p = await open(b, size)
    await p.evaluate((role) => window.__store.getState().commit((s) => {
      s.role = role
      const me = role === 'site' ? 'yakov' : 'ys', T = (id, title, jobId, o = {}) => s.tasks.push({ id, title, jobId, type: 'Field', owner: me, for: [role], state: 'now', due: 'Today', tone: 'info', log: [], ...o })
      T('h1', 'Check the height of the floor by the door', '119'); T('h2', 'Check if the saddles came in', '119', { type: 'Materials' }); T('h3', 'Measure the niche', '119', { type: 'Schedule' }); T('h4', 'Call the designer about the grout', '119'); T('h5', 'Ask the GC when the shower doors come', '530'); T('h6', 'Water is coming in by the window', '530', { urgent: true, tone: 'bad' })
      T('h7', 'Send the client the samples', '828', { urgent: true }); T('h8', 'Bring the grout colors', '828', { urgent: true, at: '3:00 PM' })
    }, undefined, { undo: false }), role)
    await p.waitForTimeout(700); await shot(p, `now-${size}-${role}`)
    if (size === 'desk') { await p.locator('[data-sort-head=job]').click(); await p.waitForTimeout(400); await p.screenshot({ path: `${__dirname}/../pics/now-${size}-${role}-byjob.png`, fullPage: true }) }
    else { await p.locator('[data-sort-menu]').click(); await p.waitForTimeout(300); await shot(p, `now-${size}-${role}-sortmenu`); await p.locator('[data-sort-pick="job:up"]').click(); await p.waitForTimeout(400); await p.screenshot({ path: `${__dirname}/../pics/now-${size}-${role}-byjob.png`, fullPage: true }) }
    await p.evaluate((role) => { const s = window.__store.getState(); s.open({ t: 'todos', jobId: '119', who: role === 'site' ? 'yakov' : 'ys', ids: ['h1', 'h2', 'h3'] }) }, role); await p.waitForTimeout(600); await shot(p, `now-${size}-${role}-three`)
    if (role === 'site') { await p.evaluate(() => { window.__store.getState().closeAll(); window.__store.getState().open({ t: 'crewreport' }) }); await p.waitForTimeout(600); await shot(p, `now-${size}-crew`)
      const one = p.locator('[data-crew-status]:visible').first(); await one.click(); await p.waitForTimeout(400); await shot(p, `now-${size}-crew-status`) }
    console.log(size, role, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})()
