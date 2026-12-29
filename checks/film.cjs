/* he films a job (or says it): the first time it's where it was up to, off the bill and the pay; after that it's today's update */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['phone', 'desk']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: 1 })
    await p.evaluate(() => { window.__REAL.ai = async () => window.__say }); const said = (o) => p.evaluate((o) => { window.__say = JSON.stringify(o) }, o)
    const read = (words) => p.evaluate(async ({ APP, words }) => { const m = await import(`/@fs${APP}/src/tileos/features/job/filmit.tsx`); await m.readUpdate('118', '2026-12-28', { said: words }, { here: true }) }, { APP, words })
    const money = () => p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/progressbill.ts`), y = await import(`/@fs${APP}/src/tileos/features/pay.ts`), s = window.__store.getState(), w = m.weekOfKey(m.billWeeks(s)[0].key); return [m.weekBill(s, '118', w).due, (y.payRow(s, 'leo', w)?.calc.lines || []).filter((l) => l.jobId === '118').length] }, APP)
    await st(p, (s) => s.commit((x) => { x.diary['118'] = []; delete x.jobs['118'].before; x.money = x.money.filter((m) => m.jobId !== '118'); x.rooms['118'].forEach((r) => r.surfaces.forEach((y) => { y.pct = 0; y.state = 'ready'; delete y.tiledOn; delete y.groutedOn })) }, undefined, { undo: false }))
    await openWin(p, { t: 'daily', jobId: '118' }); await said({ areas: [{ n: 1, step: 'done' }, { n: 2, step: 'done' }, { n: 3, step: 'half' }], note: '', stops: '', short: '', change: '', unsure: '' })
    await read('The kitchen floor and the range wall are done, the sink wall is half'); await p.waitForTimeout(500)
    is(T('what he said is filled in, still where it was up to'), [await p.locator('[data-daily-step]').getAttribute('data-daily-step'), await p.locator('[data-before-save]').isEnabled()], ['before', true]); await shot(p, `film-${size}-1`)
    await p.click('[data-before-save]'); await p.waitForTimeout(500); is(T('saved: off the bill and the pay'), await money(), [0, 0]); is(T('in the job'), await st(p, (s) => s.rooms['118'][0].surfaces.slice(0, 3).map((x) => x.pct)), [100, 100, 50])
    is(T('then it’s today’s, to look over and send'), await p.locator('[data-daily-step]').getAttribute('data-daily-step'), 'review'); await p.click('[data-daily-send-update]'); await p.waitForTimeout(500); is(T('sent'), await st(p, (s) => s.diary['118'].length), 1)
    /* the next time */
    await openWin(p, { t: 'daily', jobId: '118' }); is(T('the next time it’s today’s update'), await p.locator('[data-daily-step]').getAttribute('data-daily-step'), 'mark'); await said({ areas: [{ n: 3, step: 'done' }], note: 'Bring more thinset', stops: '', short: 'Thinset', change: '', unsure: '' })
    await read('The sink wall is done. We are short on thinset'); await p.waitForTimeout(500); is(T('filled in, to look over'), [await p.locator('[data-daily-step]').getAttribute('data-daily-step'), await p.locator('[data-review-area]').count(), await p.locator('[data-flag-short][aria-pressed=true]').count()], ['review', 1, 1]); await shot(p, `film-${size}-2`)
    await p.click('[data-daily-send-update]'); await p.waitForTimeout(600); const m = await money(); is(T('this one is billed and paid'), [m[0] > 0, m[1]], [true, 1])
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(2) })
