/* the pictures he gets: Today, a to-do's window, Yakov's Today, a bill */
const { start, open, openWin } = require('./lib.cjs')
;(async () => {
  const b = await start(), dir = '/home/claude/send/'
  const p = await open(b, 'wide', { scale: 1.5 }); await p.waitForTimeout(600)
  await p.screenshot({ path: dir + 'Today on the computer.png' })
  await p.evaluate(() => { window.__store.getState().commit((s) => { s.tasks.push({ id: 'k1', jobId: '530', owner: 'yakov', for: ['site'], type: 'Setup', tone: 'info', state: 'now', due: 'Today', title: 'Ask Donna which grout color goes in the powder room', detail: 'She wanted to see both samples on site first.', log: [{ date: 'Dec 21', time: '3:40 PM', who: 'ys', text: 'Created' }, { date: 'Dec 22', time: '9:10 AM', who: 'yakov', text: 'She said she’ll be there Wednesday', note: true }] }) }, undefined, { undo: false }) })
  await p.click('[data-today-who]'); await p.waitForTimeout(250); const y = p.locator('[data-who-option="yakov"], [data-who-person="yakov"], [data-who-yakov]').first(); if (await y.count()) await y.click(); else await p.getByText('Yakov', { exact: true }).last().click(); await p.waitForTimeout(500)
  await p.mouse.move(5, 5); await p.screenshot({ path: dir + 'Yakov’s Today.png'.replace('’', '') })
  await openWin(p, { t: 'task', id: 'k1' }); await p.screenshot({ path: dir + 'His to-do with Remind.png' }); await p.context().close()
  const q = await open(b, 'phone', { scale: 2 }); await q.waitForTimeout(500); await q.screenshot({ path: '/home/claude/checks/pics/n1.png' })
  await openWin(q, { t: 'money', id: 'dep530' }); await q.screenshot({ path: '/home/claude/checks/pics/n3.png' }); await q.evaluate(() => window.__store.getState().closeAll())
  await q.evaluate(() => { window.__store.getState().commit((s) => { const U = (id, text, status, where) => s.punch.push({ id, jobId: '530', text, where, status, owner: 'leo' }); U('u1', 'Regrout the niche', 'open', 'Master bathroom'); U('u2', 'Chip on the saddle', 'open', 'Master bathroom'); U('u3', 'Clean the haze', 'verify', 'Powder room'); U('u4', 'Caulk at the tub', 'verified', 'Master bathroom'); U('u5', 'Reset the threshold', 'verified', 'Powder room') }, undefined, { undo: false }) })
  await openWin(q, { t: 'touchups', jobId: '530' }); await q.screenshot({ path: '/home/claude/checks/pics/n2.png' })
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
