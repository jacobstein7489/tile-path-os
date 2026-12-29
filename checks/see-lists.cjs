/* the lists with something done on them, as the site manager sees them */
const { start, open, openWin, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start(), sizes = (process.env.ONLY || 'phone,desk').split(',')
  for (const size of sizes) {
    const p = await open(b, size, { scale: 1.5 })
    const ids = await p.evaluate(() => {
      const S = window.__store; S.getState().setRole('site')
      S.getState().commit((s) => {
        const base = { ...JSON.parse(JSON.stringify(s.tasks[0])), short: undefined, also: undefined, followers: undefined, nudge: undefined, urgent: false, act: undefined, action: undefined, step: undefined, tone: 'info', type: 'Setup', detail: undefined, waitingOn: undefined, followUp: undefined, repeat: undefined, ai: undefined, req: undefined, by: undefined }
        const T = (id, title, o = {}) => s.tasks.push({ ...base, id, title, jobId: '118', owner: 'yakov', state: 'now', due: 'Today', log: [{ date: 'Just now', who: 'ys', text: 'Created' }], ...o })
        const D = { state: 'done', doneAt: 'Just now', doneOn: '2026-12-28' }
        T('a1', 'Sweep the lobby'); T('a2', 'Take in the grout'); T('a3', 'Protect the tub in the master'); T('a4', 'Unload the tile', D); T('a5', 'Hang the plans', D)
        T('m1', 'Touch-ups', { jobId: '530' })
        const U = (id, text, status, where = 'Master bathroom') => s.punch.push({ id, jobId: '530', text, where, status, owner: 'leo', taskId: 'm1' })
        U('u1', 'Regrout the niche', 'open'); U('u2', 'Chip on the saddle', 'open'); U('u3', 'Clean the haze', 'verify', 'Powder room'); U('u4', 'Caulk at the tub', 'verified'); U('u5', 'Loose tile by the door', 'verified', 'Hall bathroom')
        const Q = { type: 'Materials' }
        T('b1', 'Bring 3 bags of thinset', { ...Q, jobId: '118', by: 'leo', req: { what: '3 bags of thinset' } }); T('b2', 'Bring spacers', { ...Q, ...D, jobId: '118', by: 'leo', req: { what: 'Spacers' } })
      }, undefined, { undo: false })
      return true
    })
    await p.waitForTimeout(500); await p.evaluate(() => window.__store.getState().go({ page: 'today' })); await p.waitForTimeout(700); await shot(p, `lists-${size}-today`)
    await openWin(p, { t: 'todos', jobId: '118', who: 'yakov' }); await shot(p, `lists-${size}-todos`); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    await openWin(p, { t: 'task', id: 'm1' }); await shot(p, `lists-${size}-touch`); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    await openWin(p, { t: 'touchups', jobId: '530' }); await shot(p, `lists-${size}-touch2`); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    await openWin(p, { t: 'asks', who: 'yakov', ids: ['a1', 'a2', 'a4'] }); await shot(p, `lists-${size}-asks`); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    await p.evaluate(() => window.__store.getState().go({ page: 'job', id: '530' })); await p.waitForTimeout(700); await shot(p, `lists-${size}-job`)
    console.log(size, p.errs)
    await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
