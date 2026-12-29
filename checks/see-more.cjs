/* Today's other faces: Later, Done, everyone's, one job, a search, all done, an iPad */
const { start, open, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone,ipad').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 1.5 : 1 })
    await p.evaluate(() => { window.__store.getState().commit((s) => { const mk = (o) => ({ type: 'Setup', tone: 'info', for: ['owner'], owner: 'ys', state: 'now', due: 'Today', log: [{ date: 'Dec 21', time: '3:40 PM', who: 'office', text: 'Created' }], ...o }); s.tasks.push(mk({ id: 'l1', jobId: '118', title: 'Call Philip about Monday', at: '11:45 PM' }), mk({ id: 'd1', jobId: '118', title: 'Pick the grout color', state: 'done', doneAt: 'Just now', doneOn: '2026-12-28', log: [{ date: 'Just now', time: '9:12 AM', who: 'ys', text: 'Marked done' }] }), mk({ id: 'd2', jobId: '828', title: 'Order spacers', state: 'done', doneAt: 'Dec 24', doneOn: '2026-12-24', log: [{ date: 'Dec 24', time: '9:12 AM', who: 'ys', text: 'Marked done' }] })) }, undefined, { undo: false }) })
    const pic = async (n) => { await p.waitForTimeout(450); await shot(p, `more-${size}-${n}`) }
    await p.evaluate(() => window.dispatchEvent(new Event('tileos-open-done'))); await p.waitForTimeout(200); await p.evaluate(() => window.scrollTo(0, 9999)); await pic('end'); await p.evaluate(() => window.scrollTo(0, 0))
    await p.locator('[data-bubble="coming"]').click(); await pic('later'); await p.locator('[data-bubble="done"]').click(); await pic('done'); await p.locator('[data-bubble="today"]').click()
    if (size !== 'ipad') { await p.click('[data-today-who]'); await p.waitForTimeout(200); await pic('pick'); await p.click('[data-who-all]'); await pic('everyone'); await p.click('[data-who-mine]'); await p.waitForTimeout(200) }
    await p.evaluate(() => window.__store.getState().setRole('site')); await p.evaluate(() => window.__store.getState().go({ page: 'today' })); await pic('eyes'); await p.evaluate(() => window.__store.getState().setRole('accounting')); await p.evaluate(() => window.__store.getState().go({ page: 'today' })); await pic('hudy')
    await p.evaluate(() => { window.__store.getState().commit((s) => { s.tasks.forEach((t) => { t.state = 'done'; t.doneOn = '2026-12-28'; t.doneAt = 'Just now' }); s.events = []; s.jobs = Object.fromEntries(Object.entries(s.jobs).slice(0, 0)) }, undefined, { undo: false }) }); await pic('nothing')
    console.log(size, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
