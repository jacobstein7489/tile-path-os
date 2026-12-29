/* he says it, with the update open: the first time it's where it was up to, off the bill and the pay; after that it's today's work. (Filming it: walk.cjs and fill.cjs) */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['phone', 'desk']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: 1 })
    await p.evaluate(() => { window.__REAL.ai = async () => window.__say }); const said = (o) => p.evaluate((o) => { window.__say = JSON.stringify(o) }, o)
    const read = (words) => p.evaluate(async ({ APP, words }) => { const m = await import(`/@fs${APP}/src/tileos/features/job/filmit.tsx`); await m.readSaid('118', '2026-12-28', words) }, { APP, words })
    const nextDay = () => st(p, (s) => s.commit((x) => { x.diary['118'].forEach((e) => { e.date = 'Dec 27'; e.day = 'Sun, Dec 27' }) }, undefined, { undo: false }))
    const money = () => p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/progressbill.ts`), y = await import(`/@fs${APP}/src/tileos/features/pay.ts`), s = window.__store.getState(), w = m.weekOfKey(m.billWeeks(s)[0].key); return [m.weekBill(s, '118', w).due, (y.payRow(s, 'leo', w)?.calc.lines || []).filter((l) => l.jobId === '118').length] }, APP)
    await st(p, (s) => s.commit((x) => { x.diary['118'] = []; delete x.jobs['118'].before; x.money = x.money.filter((m) => m.jobId !== '118'); x.rooms['118'].forEach((r) => r.surfaces.forEach((y) => { y.pct = 0; y.state = 'ready'; delete y.tiledOn; delete y.groutedOn })) }, undefined, { undo: false }))
    const N = await st(p, (s) => { const out = []; s.rooms['118'].forEach((r) => r.surfaces.forEach((x) => out.push([r.name, x.name]))); return out.slice(0, 3) })
    await openWin(p, { t: 'daily', jobId: '118' }); await said({ rooms: [{ room: N[0][0], say: 'The floor and the range wall are done. The sink wall is half.', lines: [1], areas: [{ n: 1, step: 'done' }, { n: 2, step: 'done' }, { n: 3, step: 'half' }] }], note: '', stops: '', short: '', change: '', unsure: [] })
    is(T('its first update opens like every other'), await p.locator('[data-daily-step]').getAttribute('data-daily-step'), 'mark')
    await read('The floor and the range wall are finished here, the sink one is halfway'); await p.waitForTimeout(500)
    is(T('what he said is filled in, and it was done before today'), [await p.locator('[data-daily-step]').getAttribute('data-daily-step'), await p.locator('[data-review-area]').count(), await p.locator('[data-review-old]').getAttribute('data-review-old')], ['review', 3, '1']); await shot(p, `film-${size}-1`)
    await p.click('[data-daily-save]'); await p.waitForTimeout(500); is(T('saved: off the bill and the pay'), await money(), [0, 0]); is(T('in the job'), await st(p, (s) => s.rooms['118'][0].surfaces.slice(0, 3).map((x) => x.pct)), [100, 100, 50]); is(T('one update, with his words'), await st(p, (s) => [s.diary['118'].length, s.diary['118'][0].rooms[0].say]), [1, 'The floor and the range wall are done. The sink wall is half.'])
    /* opened again the same day: the one that's saved, nothing new started */
    await openWin(p, { t: 'daily', jobId: '118' }); is(T('the same day: his own update opens again, with his words'), [await p.locator('[data-daily-step]').getAttribute('data-daily-step'), await p.locator('[data-daily-done]').count(), await p.locator('[data-daily-save]').count(), await p.locator('[data-review-say]').first().inputValue()], ['review', 1, 0, 'The floor and the range wall are done. The sink wall is half.']); await p.click('[data-daily-done]'); await p.waitForTimeout(250); is(T('Done: nothing changed, one update'), [await st(p, (s) => s.diary['118'].length), await money()], [1, [0, 0]])
    /* the next day */
    await nextDay(); await openWin(p, { t: 'daily', jobId: '118' }); is(T('the next time it’s today’s update'), await p.locator('[data-daily-step]').getAttribute('data-daily-step'), 'mark'); await said({ rooms: [{ room: N[0][0], say: 'The sink wall is done.', lines: [1], areas: [{ n: 3, step: 'done' }] }], note: 'Bring more thinset', stops: '', short: 'Thinset', change: '', unsure: [] })
    await read('The sink one is done. We are short on thinset'); await p.waitForTimeout(500); is(T('filled in, to look over, today’s'), [await p.locator('[data-daily-step]').getAttribute('data-daily-step'), await p.locator('[data-review-area]').count(), await p.locator('[data-flag-short][aria-pressed=true]').count(), await p.locator('[data-review-old]').count()], ['review', 1, 1, 0]); await shot(p, `film-${size}-2`)
    await p.click('[data-daily-save]'); await p.waitForTimeout(600); const m = await money(); is(T('this one is billed and paid'), [m[0] > 0, m[1]], [true, 1])
    /* the AI doesn't answer: his plain sentences are still read */
    await p.evaluate(() => { window.__REAL.ai = async () => { throw new Error('The AI is busy right now') } }); await st(p, (s) => s.commit((x) => { x.rooms['118'].push({ ...JSON.parse(JSON.stringify(x.rooms['118'][0])), name: 'Family room', surfaces: [{ name: 'Floor', sf: 90, pct: 0, state: 'ready' }, { name: 'Floor border', sf: 30, pct: 0, state: 'ready' }] }) }, undefined, { undo: false }))
    await nextDay(); await openWin(p, { t: 'daily', jobId: '118' }); await read('Family room. See, the floor was done, but the border wasn’t done.'); await p.waitForTimeout(500)
    is(T('no AI: the floor is done, the border isn’t'), await p.evaluate(() => { const r = document.querySelector('[data-review-room="Family room"]'); return r && [...r.querySelectorAll('[data-review-word]')].map((x) => x.innerText.trim()) }), ['Done', 'Not done']); await shot(p, `film-${size}-3`)
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(2) })
