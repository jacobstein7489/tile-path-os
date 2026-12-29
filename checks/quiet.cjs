/* nothing opens by itself when Tile OS opens; what comes in while you work is one small slip; what you did says so in one too */
const { start, open, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1 })
    /* a login with a lot late, a sign-in just now, and everything the old windows looked at */
    await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tileos-pop-test', '2500'); localStorage.setItem('tileos-late-test', '1'); localStorage.setItem('tileos-crew-test', '1'); sessionStorage.setItem('tileos-signed-in', '1') })
    await p.reload(); await p.waitForFunction(() => !!window.__store && !!document.querySelector('nav, aside, [data-page]'), null, { timeout: 60000 })
    await p.evaluate(() => window.__store.getState().commit((s) => { for (let i = 0; i < 50; i++) s.tasks.push({ ...JSON.parse(JSON.stringify(s.tasks[0])), id: 'L' + i, title: 'Late thing ' + i, owner: 'ys', state: 'now', due: 'Dec 10', urgent: i < 5, log: [{ date: 'Dec 10', who: 'yakov', text: 'Created' }] }) }, undefined, { undo: false }))
    let seen = []
    for (let i = 0; i < 12; i++) { await p.waitForTimeout(500); seen.push(await p.evaluate(() => [window.__store.getState().modals.filter((m) => !m.dock).map((m) => m.t).join(), !!document.querySelector('[data-center-pop]')].join('|'))) }
    is(T('opened with 50 late, 5 urgent: nothing comes up'), [...new Set(seen)], ['|false'])
    /* someone gives you something while you work */
    const give = (n, o = {}) => p.evaluate(({ n, o }) => window.__store.getState().commit((s) => { for (let i = 0; i < n; i++) s.tasks.push({ ...JSON.parse(JSON.stringify(s.tasks[0])), id: 'N' + Date.now() + i, jobId: '118', title: 'Call the plumber about the drain', short: undefined, owner: 'ys', also: undefined, state: 'now', due: 'Today', urgent: false, nudge: undefined, log: [{ date: 'Just now', who: 'yakov', text: 'Created' }], ...o }) }, undefined, { undo: false }), { n, o })
    await give(1); await p.waitForTimeout(350)
    const slip = () => p.evaluate(() => { const x = document.querySelector('[data-center-pop]'); if (!x) return null; const r = x.getBoundingClientRect(); return { t: x.querySelector('[data-pop-title]').textContent, s: x.querySelector('[data-pop-sub]')?.textContent.replace(/\u00a0/g, ' '), top: r.top < 40, small: r.height < 90 } })
    is(T('one small slip at the top'), await slip(), { t: 'Yakov gave you a to-do', s: 'Call the plumber about the drain · 118 Park', top: true, small: true }); await shot(p, `slip-${size}-1`)
    is(T('no window opened'), await st(p, (s) => s.modals.filter((m) => !m.dock).length), 0)
    await p.click('[data-pop-open]'); await p.waitForTimeout(300); is(T('tapped: it opens, the slip is gone'), [await st(p, (s) => s.modals.at(-1)?.t), await slip()], ['task', null])
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    await give(4); await p.waitForTimeout(300); is(T('four at once: one slip'), (await slip())?.t, 'Yakov gave you 4 to-dos'); await p.click('[data-pop-close]'); await p.waitForTimeout(100); is(T('✕ puts it away, nothing behind it'), await slip(), null)
    await give(1, { also: undefined, followers: ['ys'], owner: 'office' }); await p.waitForTimeout(300); is(T('one you only watch: no slip'), await slip(), null)
    /* what you did */
    await p.evaluate(() => window.__store.getState().commit((s) => { s.tasks.pop() }, 'PO sent to Leo', { sub: 'His answer shows on the PO' })); await p.waitForTimeout(300)
    is(T('what you did: the same slip, with Undo'), [await slip(), await p.locator('[data-pop-undo]').count()], [{ t: 'PO sent to Leo', s: 'His answer shows on the PO', top: true, small: true }, 1]); await shot(p, `slip-${size}-2`)
    const n = await st(p, (s) => s.tasks.length); await p.click('[data-pop-undo]'); await p.waitForTimeout(250); is(T('Undo undoes'), await st(p, (s) => s.tasks.length), n + 1)
    await p.mouse.move(5, 500); await p.waitForTimeout(3700); is(T('it goes by itself'), await slip(), null)
    /* what's late: only when asked for */
    const said = await p.locator('[data-today-late]').first().innerText(); await p.locator('[data-today-late]').first().click(); await p.waitForTimeout(350); is(T('“late” opens the same ones it counts'), `${await p.locator('[data-late-key]').count()} late`, said); await shot(p, `slip-${size}-3`)
    is(T('no errors'), p.errs, [])
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
