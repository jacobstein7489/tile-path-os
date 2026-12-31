/* Outstanding by job: his and the site manager's, on a computer, a phone and on paper */
const { start, open, openWin, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) for (const role of (process.env.ROLE || 'owner,site').split(',')) {
    const p = await open(b, size)
    await p.evaluate((role) => window.__store.getState().commit((s) => {
      s.role = role
      const L = (who, text, date = 'Dec 24') => ({ who, text, date, time: '3:10 PM', note: true })
      const T = (id, title, jobId, o = {}) => s.tasks.push({ id, title, jobId, type: 'Field', owner: 'yakov', for: ['site'], state: 'now', due: 'Today', tone: 'info', log: [], ...o })
      T('r1', 'Check the height of the floor by the door', '119', { log: [L('yakov', 'It’s 3/8 high by the closet. The framer said he’ll come back for it.'), L('ys', 'Take a picture with the level on it and send it to the GC', 'Dec 28')] })
      T('r2', 'Ask the GC when the shower doors come', '530', { owner: 'ys', due: 'Dec 22', log: [L('ys', 'He said after the holidays')] })
      T('r3', 'Water is coming in by the window', '530', { tone: 'bad', urgent: true, log: [L('yakov', 'Still wet this morning', 'Dec 28')] })
      T('r4', 'Renew the insurance certificate', '', { owner: 'ys', due: 'Dec 30' })
      T('r5', 'Send the samples', '828', { owner: 'ys', urgent: true, also: ['yakov'] })
    }, undefined, { undo: false }), role); await p.waitForTimeout(300)
    await p.evaluate(() => window.__store.getState().go({ page: 'profit' })); await p.waitForTimeout(700); await shot(p, `open-${size}-${role}-reports`)
    await p.evaluate(() => window.__store.getState().go({ page: 'profit', id: 'open' })); await p.waitForTimeout(700); await shot(p, `open-${size}-${role}`)
    await p.screenshot({ path: `${__dirname}/../pics/open-${size}-${role}-full.png`, fullPage: true })
    if (size === 'desk' && role === 'owner') {
      await p.evaluate(() => { window.print = () => {} }); await p.click('[data-open-print]'); await p.waitForTimeout(200)
      await p.pdf({ path: `${__dirname}/../pics/open.pdf`, format: 'Letter' }).catch((e) => console.log('pdf', String(e).slice(0, 200)))
    }
    console.log(size, role, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})()
