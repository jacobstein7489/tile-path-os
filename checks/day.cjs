/* Dec 29: a job off today's updates; old work off the bills and the pay; one update window; a meeting with no new time; nothing pops up when answers come in */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: 1 })
    const rows = () => p.locator('[data-update-row]').evaluateAll((l) => l.map((x) => x.dataset.updateRow))
    const before = await rows(); await p.locator('[data-update-more]').first().click(); await p.click('[data-update-off]'); await p.waitForTimeout(350)
    is(T('nobody there today: off the list'), await rows(), before.slice(1)); is(T('for everyone, and in its history'), await st(p, (s, id) => [!!s.jobs[id].off, s.hist[id][0].title], before[0]), [true, 'Nobody there today'])
    is(T('off the site manager’s too'), await p.evaluate(async ({ APP, id }) => (await import(`/@fs${APP}/src/tileos/features/mytasks.tsx`)).dailyDue(window.__store.getState(), 'site').some((d) => d.jobId === id), { APP, id: before[0] }), false)
    await p.locator('[data-update-more]').first().click(); await p.click('[data-status-hold="Nobody there now"]'); await p.waitForTimeout(350); is(T('not until we’re back: on hold'), await st(p, (s, id) => s.jobs[id].hold?.reason, before[1]), 'Nobody there now'); is(T('and off the list'), await rows(), before.slice(2))
    await st(p, (s) => s.undo()); await st(p, (s) => s.undo()); await p.waitForTimeout(200)
    /* the same window for every job. On a phone: the camera, right away */
    for (const id of before) { await p.locator(`[data-update-row="${id}"] [data-update-go]`).click(); await p.waitForTimeout(400); is(T(`${id}: one window, over Today`), [await st(p, (s) => s.modals.map((m) => m.t).join()), await st(p, (s) => s.route.page)], [(await st(p, (s, id) => s.jobs[id].stage, id)) === 'punch' ? 'touchups' : size === 'phone' ? 'video' : 'daily', await st(p, (s) => s.route.page)]); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(150) }
    /* a job that was going for months, with nothing in Tile OS yet */
    const bill = () => p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/progressbill.ts`), y = await import(`/@fs${APP}/src/tileos/features/pay.ts`), s = window.__store.getState(); return { now: m.weekBill(s, '118', m.weekOfKey(m.billWeeks(s)[0].key)).due, last: m.weekBill(s, '118', m.LAST_WEEK).due, pay: (y.payRow(s, 'leo', m.weekOfKey(m.billWeeks(s)[0].key))?.calc.lines || []).filter((l) => l.jobId === '118').length } }, APP)
    await st(p, (s) => s.commit((x) => { x.diary['118'] = []; delete x.jobs['118'].start; delete x.jobs['118'].before; x.money = x.money.filter((m) => m.jobId !== '118'); x.rooms['118'].forEach((r) => r.surfaces.forEach((y) => { y.pct = 0; y.state = 'ready'; delete y.tiledOn; delete y.groutedOn })) }, undefined, { undo: false }))
    const nextDay = () => st(p, (s) => s.commit((x) => { x.diary['118'].forEach((e) => { e.date = 'Dec 27'; e.day = 'Sun, Dec 27' }) }, undefined, { undo: false }))
    await openWin(p, { t: 'daily', jobId: '118' }); is(T('its first time: the same window'), await p.locator('[data-daily-step]').getAttribute('data-daily-step'), 'mark')
    const all = p.locator('[data-mark-room-done-all]'); for (let i = 0; i < 3; i++) await all.nth(i).click(); await p.waitForTimeout(150); await p.click('[data-daily-next]'); await p.waitForTimeout(250); await shot(p, `day-${size}-before`); is(T('done before today, one switch'), await p.locator('[data-review-old]').getAttribute('data-review-old'), '1'); await p.click('[data-daily-save]'); await p.waitForTimeout(400); await nextDay(); await openWin(p, { t: 'daily', jobId: '118' })
    is(T('it’s in'), await st(p, (s) => s.rooms['118'].filter((r) => r.surfaces.every((x) => x.state === 'done')).length), 3); is(T('not on a bill, not on his pay'), await bill(), { now: 0, last: 0, pay: 0 })
    is(T('then today’s work'), await p.locator('[data-daily-step]').getAttribute('data-daily-step'), 'mark')
    /* today's work does go on the bill and the pay */
    await p.locator('[data-mark-room]:not([data-mark-room-done]) [data-mark-room-band]').first().click(); await p.waitForTimeout(200); await p.locator('[data-mark-room-done-all]').first().click(); await p.waitForTimeout(150); await p.click('[data-daily-next]'); await p.waitForTimeout(250); await p.click('[data-daily-save]'); await p.waitForTimeout(500)
    const b2 = await bill(); is(T('today’s work is billed and paid'), [b2.now > 0, b2.pay > 0], [true, true]); is(T('only today’s'), await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/progressbill.ts`), s = window.__store.getState(), w = m.weekBill(s, '118', m.weekOfKey(m.billWeeks(s)[0].key)); return Math.abs(w.due - Math.round(w.weekAmount * (1 - w.retainagePct / 100))) <= 2 }, APP), true)
    await p.evaluate(() => window.__store.getState().closeAll())
    /* the meeting nobody came to */
    const ev = await st(p, (s) => s.events.find((e) => !e.done && e.jobId)?.id); await openWin(p, { t: 'event', id: ev }); await p.click('[data-event-off]'); await p.waitForTimeout(200); await p.click('[data-event-notime]'); await p.waitForTimeout(350)
    is(T('no new time yet: off the calendar, a to-do comes back'), await st(p, (s, id) => { const e = s.events.find((x) => x.id === id), t = s.tasks.find((x) => x.action?.kind === 'evtime:' + id); return [!!e.off, !!e.done, t?.action.label, t?.state, /^Set a new time/.test(t?.title || '')] }, ev), [true, true, 'Set the time', 'now', true])
    await openWin(p, { t: 'event', id: ev }); is(T('its window says so'), await p.textContent('[data-event-off-on]'), 'It didn’t happen. No new time yet'); is(T('and sets one'), await p.locator('[data-event-settime]').count(), 1)
    await p.evaluate(async ({ APP, ev }) => { const m = await import(`/@fs${APP}/src/tileos/features/calendar.ts`); m.moveEvent(ev, { date: '2027-01-05', start: 600 }) }, { APP, ev }); await p.waitForTimeout(200)
    is(T('a new time: it’s on again, the to-do done'), await st(p, (s, id) => { const e = s.events.find((x) => x.id === id); return [e.off, e.done, s.tasks.some((x) => x.action?.kind === 'evtime:' + id && x.state !== 'done')] }, ev), [null, null, false]); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(4200)
    /* an installer's answer that comes in by itself */
    await openWin(p, { t: 'task', id: await st(p, (s) => s.tasks.find((t) => t.state === 'now').id) })
    await p.evaluate(async (APP) => { const s = window.__store.getState(); s.commit((x) => { const i = x.ipos[0]; i.status = 'Sent'; i.answer = { ok: true, rev: i.rev || 1 }; x.punch.slice(0, 2).forEach((y) => { y.status = 'verify'; y.byLink = true; delete y.byLinkSeen }) }, undefined, { undo: false }); (await import(`/@fs${APP}/src/tileos/features/posend.ts`)).takePoAnswers(); (await import(`/@fs${APP}/src/tileos/features/flows.ts`)).linkTicked() }, APP); await p.waitForTimeout(400)
    is(T('his answer: on the PO and in the Inbox, nothing pops up or closes'), [await st(p, (s) => s.ipos[0].status), await p.locator('[data-center-pop]').count(), await st(p, (s) => s.modals.length), await st(p, (s) => s.notices.filter((n) => /accepted his PO|touch-ups? done/.test(n.text)).length >= 2)], ['Accepted', 0, 1, true])
    await p.evaluate(() => window.__store.getState().closeAll())
    if (size === 'phone') { await p.evaluate(() => window.scrollTo(0, 260)); await p.waitForTimeout(300); await shot(p, 'day-phone-scroll'); is(T('the bar is solid to the edge'), await p.evaluate(() => { const n = document.querySelector('[data-phone-tabs]').getBoundingClientRect(), c = getComputedStyle(document.querySelector('[data-phone-tabs]')); return [n.left, Math.round(n.right), Math.round(n.bottom), /rgba\(.*, 0(\.\d+)?\)/.test(c.backgroundColor)] }), [0, 390, 844, false]) }
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
