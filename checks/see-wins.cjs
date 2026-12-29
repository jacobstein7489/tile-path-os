/* the windows that open from a list, on Cobblestone's green */
const { start, open, openWin, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 1.5 : 1 })
    await p.evaluate(() => {
      const S = window.__store
      S.getState().commit((s) => {
        const mk = (o) => ({ type: 'Setup', tone: 'info', for: ['site'], owner: 'yakov', state: 'now', due: 'Today', log: [{ date: 'Dec 21', time: '3:40 PM', who: 'ys', text: 'Created' }], ...o })
        const D = { state: 'done', doneAt: 'Just now', doneOn: '2026-12-28' }
        s.tasks.push(mk({ id: 'a1', jobId: '118', title: 'Sweep the lobby' }), mk({ id: 'a2', jobId: '118', title: 'Take in the grout' }), mk({ id: 'a4', jobId: '118', title: 'Unload the tile', ...D }), mk({ id: 'm1', jobId: '530', title: 'Touch-ups' }),
          mk({ id: 'k1', jobId: '530', owner: 'ys', title: 'Ask Donna which grout color goes in the powder room', detail: 'She wanted to see both samples on site first.', log: [{ date: 'Dec 21', time: '3:40 PM', who: 'yakov', text: 'Created' }, { date: 'Dec 22', time: '9:10 AM', who: 'yakov', text: 'She said she’ll be there Wednesday', note: true }] }))
        const U = (id, text, status, where) => s.punch.push({ id, jobId: '530', text, where, status, owner: 'leo', taskId: 'm1' })
        U('u1', 'Regrout the niche', 'open', 'Master bathroom'); U('u2', 'Chip on the saddle', 'open', 'Master bathroom'); U('u3', 'Clean the haze', 'verify', 'Powder room'); U('u4', 'Caulk at the tub', 'verified', 'Master bathroom')
      }, undefined, { undo: false })
    })
    const ids = await p.evaluate(() => { const s = window.__store.getState(); return { late: s.tasks.find((t) => /three weeks/.test(t.title))?.id, ev: s.events.find((e) => /review/i.test(e.title))?.id } })
    const wins = { late: { t: 'task', id: ids.late }, mine: { t: 'task', id: 'k1' }, theirs: { t: 'task', id: 'a1' }, event: { t: 'event', id: ids.ev }, todos: { t: 'todos', jobId: '118', who: 'yakov' }, touch: { t: 'task', id: 'm1' }, touch2: { t: 'touchups', jobId: '530' }, step: { t: 'step', jobId: '530', k: 'installer' }, dailies: { t: 'dailies' }, rounds: { t: 'rounds' }, crew: { t: 'crewreport' }, review: { t: 'review', who: 'yakov' }, trips: { t: 'trips' }, checkin: { t: 'checkin', who: 'yakov' }, asks: { t: 'asks', who: 'yakov', ids: ['a1', 'a2', 'a4'] }, pay: { t: 'payweek' }, visit: { t: 'visit', jobId: '118' } }
    for (const [k, w] of Object.entries(wins)) { if (process.env.WIN && !process.env.WIN.split(',').includes(k)) continue; await openWin(p, w); await shot(p, `win-${size}-${k}`); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200) }
    console.log(size, p.errs.slice(0, 4)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
