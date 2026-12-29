/* (Dec 29, 10:18) "I want to run through everything, check. All these I want to go visit today": one checklist, the same on the phone and the computer */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1 })
    await p.evaluate(() => window.__store.getState().commit((s) => { const like = s.jobs['118']; ['41 Sample Road', '7 Made Up Court', '90 Example Avenue', '12 Pretend Lane', '230 Placeholder Place, unit 4 west'].forEach((name, i) => { const id = 'zz' + i; s.jobs[id] = { ...JSON.parse(JSON.stringify(like)), id, name, address: name + ', Lakewood NJ', stage: 'installation', pct: 10 * i + 5 }; delete s.jobs[id].onSite; delete s.jobs[id].crewPlan; s.rooms[id] = []; s.prep[id] = {} }) }, undefined, { undo: false })); await p.waitForTimeout(300)
    const rows = () => p.locator('[data-update-row]').evaluateAll((l) => l.map((x) => x.dataset.updateRow)), before = await rows()
    await p.click('[data-updates-add]'); await p.waitForSelector('[data-pick-day]'); await p.waitForTimeout(400)
    const checked = () => p.locator('[data-pick-job][aria-checked=true]').evaluateAll((l) => l.map((x) => x.dataset.pickJob))
    is(T('what’s on today is checked already'), (await checked()).sort(), [...before].sort()); is(T('nothing changed: nothing to save'), await p.locator('[data-pick-save]').isDisabled(), true); await shot(p, `pick-${size}-1`)
    await p.click('[data-pick-job=zz0]'); await p.click('[data-pick-job=zz3]'); await p.click(`[data-pick-job="${before[0]}"]`); await p.waitForTimeout(150)
    is(T('two more, one less'), await p.locator('[data-pick-save]').innerText(), `Save ${before.length + 1} jobs`)
    await p.fill('[data-pick-day] input', 'example'); await p.waitForTimeout(150); is(T('found by a part of its name'), await p.locator('[data-pick-job]').evaluateAll((l) => l.map((x) => x.dataset.pickJob)), ['zz2']); await p.fill('[data-pick-day] input', ''); await p.waitForTimeout(150); await shot(p, `pick-${size}-2`)
    is(T('nothing runs off the side, every row one line'), await p.locator('[data-pick-job]').evaluateAll((l) => l.every((x) => x.scrollWidth <= x.clientWidth + 1 && x.offsetHeight < 60)), true)
    await p.click('[data-pick-save]'); await p.waitForTimeout(400); is(T('Today has them, and only them'), (await rows()).sort(), [...before.slice(1), 'zz0', 'zz3'].sort())
    is(T('kept with the company’s data: his phone has the same list'), await st(p, (s, x) => { const r = s.rules.rounds.ys; return [r.day, r.add, r.skip] }), ['2026-12-28', ['zz0', 'zz3'], [before[0]]]); await shot(p, `pick-${size}-3`)
    is(T('one he took off isn’t off for the site manager'), await st(p, (s, id) => s.jobs[id].off || null, before[0]), null)
    await p.locator('[data-pop-undo]').click(); await p.waitForTimeout(300); is(T('Undo: back as it was'), await rows(), before)
    /* a whole group at once; then none: it still says where to start */
    await p.click('[data-updates-add]'); await p.waitForTimeout(400); await p.locator('[data-pick-all="In progress"]').click(); await p.waitForTimeout(150); is(T('all of a group at once'), await p.locator('[data-pick-group="In progress"] [data-pick-job][aria-checked=false]').count(), 0)
    for (const g of await p.locator('[data-pick-all]').evaluateAll((l) => l.map((x) => x.dataset.pickAll))) { const x = p.locator(`[data-pick-all="${g}"]`); if ((await x.innerText()) === 'Check all') await x.click(); await x.click() } await p.waitForTimeout(150)
    for (const id of await checked()) await p.click(`[data-pick-job="${id}"]`); await p.waitForTimeout(150); await p.click('[data-pick-save]'); await p.waitForTimeout(400)
    is(T('none: the section stays, and says what to do'), [await rows(), await p.locator('[data-updates-none]').innerText()], [[], 'No jobs on today’s list yet. Check the ones you’re going to.']); await shot(p, `pick-${size}-4`)
    await openWin(p, { t: 'rounds' }); is(T('the Route window has the same checklist'), await p.locator('[data-rounds-pick]').count(), 1)
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
