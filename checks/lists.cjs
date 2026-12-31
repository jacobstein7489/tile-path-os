/* what's done leaves every list: a to-do's list, touch-ups, what to ask, what to bring, the day's updates. "2 done" at the
   end has them, and nothing done is crossed out */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: 1.5 })
    await p.evaluate(() => {
      const S = window.__store; S.getState().setRole('site')
      S.getState().commit((s) => {
        const mk = (o) => ({ type: 'Setup', tone: 'info', for: ['site'], owner: 'yakov', state: 'now', due: 'Today', log: [{ date: 'Just now', who: 'ys', text: 'Created' }], ...o })
        const D = { state: 'done', doneAt: 'Just now', doneOn: '2026-12-28' }
        s.tasks.push(mk({ id: 'a1', jobId: '118', title: 'Sweep the lobby' }), mk({ id: 'a2', jobId: '118', title: 'Take in the grout' }), mk({ id: 'a3', jobId: '118', title: 'Protect the tub in the master' }), mk({ id: 'a4', jobId: '118', title: 'Unload the tile', ...D }), mk({ id: 'a5', jobId: '118', title: 'Hang the plans', ...D }),
          mk({ id: 'm1', jobId: '530', title: 'Touch-ups' }), mk({ id: 'b1', type: 'Materials', jobId: '118', title: 'Bring 3 bags of thinset', by: 'leo', req: { what: '3 bags of thinset' } }), mk({ id: 'b3', type: 'Materials', jobId: '530', title: 'Bring a saddle', by: 'leo', req: { what: 'A saddle' } }))
        const U = (id, text, status, where) => s.punch.push({ id, jobId: '530', text, where, status, owner: 'leo', taskId: 'm1' })
        U('u1', 'Regrout the niche', 'open', 'Master bathroom'); U('u2', 'Chip on the saddle', 'open', 'Master bathroom'); U('u3', 'Clean the haze', 'verify', 'Powder room'); U('u4', 'Caulk at the tub', 'verified', 'Master bathroom'); U('u5', 'Loose tile by the door', 'verified', 'Hall bathroom')
      }, undefined, { undo: false })
    })
    await p.waitForTimeout(300)
    const txt = (sel) => p.locator(sel).allInnerTexts().then((x) => x.map((y) => y.replace(/\s+/g, ' ').trim()))
    const struck = () => p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && e.textContent.trim() && e.getClientRects().length && (function up(x) { return x && x !== document.body && (getComputedStyle(x).textDecorationLine.includes('line-through') || up(x.parentElement)) })(e)).map((e) => e.textContent.trim()))
    const shut = async () => { await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250) }
    /* his to-dos at a job */
    await openWin(p, { t: 'todos', jobId: '118', who: 'yakov' })
    is(T('to-dos: only what’s left'), await txt('[data-todos-words]'), ['Sweep the lobby', 'Take in the grout', 'Protect the tub in the master'])
    is(T('2 done at the end, closed'), [await txt('[data-done-fold]'), await p.getAttribute('[data-done-fold]', 'data-done-fold')], [['2 done'], 'shut']); await shot(p, `lists-${size}-todos`)
    is(T('one short line each: whose and today are on top'), await p.locator('[data-todos-line="a1"]').evaluate((x) => x.getBoundingClientRect().height < 56 && !x.querySelector('[data-todos-who]')), true)
    await p.locator('[data-todos-line="a1"] [data-todos-more]').click(); await p.click('[data-todos-own]'); await p.waitForTimeout(250); is(T('Who and when: on just that one'), [await p.locator('[data-todos-who]').count(), await p.locator('[data-todos-when]').count()], [1, 1])
    await p.locator('[data-todos-line="a1"] [data-todos-tick]').click(); await p.waitForTimeout(120)
    is(T('ticked: its check shows first'), await p.locator('[data-todos-line="a1"] [data-todos-tick] svg').count(), 1); await p.waitForTimeout(650)
    is(T('then it’s gone from the list'), [await txt('[data-todos-words]'), await txt('[data-done-fold]'), await st(p, (s) => s.tasks.find((t) => t.id === 'a1').state)], [['Take in the grout', 'Protect the tub in the master'], ['3 done'], 'done'])
    await p.click('[data-done-fold]'); await p.waitForTimeout(150); is(T('opened: they’re there, not crossed out'), [(await txt('[data-todos-words]')).length, await struck()], [5, []]); await shot(p, `lists-${size}-todos-open`)
    await p.locator('[data-todos-line="a1"] [data-todos-tick]').click(); await p.waitForTimeout(250); is(T('ticked by mistake: back on the list'), await st(p, (s) => s.tasks.find((t) => t.id === 'a1').state), 'now')
    /* the window closed right after a tick: it's done all the same */
    await p.locator('[data-todos-line="a2"] [data-todos-tick]').click(); await shut(); is(T('closed right after: still done'), await st(p, (s) => s.tasks.find((t) => t.id === 'a2').state), 'done')
    /* the touch-ups to-do, and their own window */
    for (const w of [{ t: 'task', id: 'm1' }, { t: 'touchups', jobId: '530' }]) {
      await openWin(p, w); const n = await st(p, (s) => s.punch.filter((x) => x.jobId === '530' && x.status === 'verified').length)
      is(T(`${w.t}: what’s checked isn’t on it`), [(await txt('[data-touchup-text]')).filter((x) => /Caulk|Loose/.test(x)), await txt('[data-done-fold]'), await struck()], [[], [`${n} checked`], []]); await shot(p, `lists-${size}-${w.t}`)
      if (w.t === 'task') { is(T('Leo fixes them, said once'), [await txt('[data-touchups-who-all]'), await p.locator('[data-touchup-who-pick]:visible').count()], [['Who does it L Leo'], 0]); await p.locator('[data-touchup="u1"] [data-touchup-tick]').click(); await p.waitForTimeout(750); is(T('checked: gone, one more in the fold'), [await p.locator('[data-touchup="u1"]').count(), await txt('[data-done-fold]')], [0, ['3 checked']]) }
      await p.click('[data-done-fold]'); await p.waitForTimeout(150); is(T(`${w.t}: opened, plain`), [(await txt('[data-touchup-text]')).includes('Caulk at the tub'), await struck()], [true, []]); await shot(p, `lists-${size}-${w.t}-open`); await shut()
    }
    /* what to ask, what to bring */
    await openWin(p, { t: 'asks', who: 'yakov', ids: ['a1', 'a3', 'a4'] }); is(T('what to ask: only what’s open'), [await txt('[data-todos-words]'), await txt('[data-done-fold]')], [['Sweep the lobby', 'Protect the tub in the master'], ['1 done']]); await shut()
    await openWin(p, { t: 'trips', who: 'yakov' }); await p.evaluate(() => window.__store.getState().completeTask('b1')); await p.waitForTimeout(300)
    is(T('dropped off: off the list, its job too'), [await p.locator('[data-trip]').count(), (await txt('[data-trips] [data-band]')).length, await txt('[data-done-fold]')], [1, 1, ['1 dropped off']])
    await shot(p, `lists-${size}-trips`); await shut()
    /* Today and Done: nothing crossed out */
    await p.evaluate(() => window.__store.getState().go({ page: 'today' })); await p.waitForTimeout(500); await p.evaluate(() => window.dispatchEvent(new Event('tileos-open-done'))); await p.waitForTimeout(300)
    is(T('Today, with what’s done open: nothing crossed out'), await struck(), []); await shot(p, `lists-${size}-today`)
    is(T('no errors'), p.errs, [])
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
