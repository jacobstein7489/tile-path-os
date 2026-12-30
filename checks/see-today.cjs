/* Today on a big screen, a laptop, a tablet: pictures. env: SIZE=big|desk|small|ipad, VIEW=today|coming|done, WHO=all, TAG */
const { start, done, is, SIZES, open } = require('./lib.cjs')
;(async () => {
  const b = await start(); SIZES.big = { width: 2048, height: 1100 }; SIZES.small = { width: 1280, height: 800 }
  for (const size of (process.env.SIZE || 'big').split(',')) {
    const p = await open(b, size)
    if (process.env.DID) await p.evaluate(() => window.__store.getState().commit((s) => { s.tasks.filter((t) => t.owner === 'ys' && t.state === 'now').slice(0, 3).forEach((t, i) => { t.state = 'done'; t.doneAt = ['Just now', 'Yesterday, 4:10 PM', 'Dec 24, 9:00 AM'][i]; t.log.push({ date: 'Just now', who: 'ys', text: 'Done' }) }) }, undefined, { undo: false }))
    if (process.env.WHO === 'all') { await p.click('button[aria-label="Whose list · pick"]'); await p.waitForTimeout(300); await p.click('[data-who-all]'); await p.waitForTimeout(500) }
    for (const v of (process.env.VIEW || 'today').split(',')) {
      if (v !== 'today') { await p.click(`[data-bubble=${v}]`); await p.waitForTimeout(500) }
      if (process.env.FIND) { await p.fill('[data-today-find-input]', process.env.FIND); await p.waitForTimeout(400) }
      if (process.env.HOVER) { await p.hover(process.env.HOVER); await p.waitForTimeout(300) }
      await p.screenshot({ path: `${__dirname}/../pics/today-${size}-${v}${process.env.TAG || ''}.png` })
    }
    is(size + ': no errors', p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
