/* (Dec 30, 19:23, Jacob: "why didn't I get a notification if he sent it back to me?") An answer on a PO, in the app: it comes up on top, it
 * counts, a tap opens the PO. It's for whoever runs the jobs, nobody else */
const { start, open, seedQb, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size)
    await p.evaluate(() => { localStorage.setItem('tileos-pop-test', '1500') }); await p.reload(); await p.waitForFunction(() => !!window.__store && !!document.querySelector('nav, aside, [data-page]'), null, { timeout: 60000 }); await seedQb(p)
    await p.waitForTimeout(2200); await p.evaluate(() => window.__pop?.getState().hide())
    const count = () => p.evaluate(() => { const el = [...document.querySelectorAll('nav a, aside a, nav button, aside button, [data-nav]')].find((x) => /^\d*\s*Inbox/.test(x.textContent.trim()) && x.getClientRects().length); return Number((el?.textContent.match(/\d+/) || ['0'])[0]) })
    const slip = () => p.evaluate(() => { const x = document.querySelector('[data-center-pop]'); return x ? [x.querySelector('[data-pop-title]').textContent, x.querySelector('[data-pop-sub]')?.textContent.replace(/\u00a0/g, ' ')] : null })
    const n0 = await count()
    /* David sent it back: the way the server puts it there */
    const come = (n) => p.evaluate((n) => { window.__store.setState((s) => { const id = n.id.replace('*', Date.now()); return { notices: [{ jobId: 'harbor', when: 'Just now', kind: 'money', unread: true, open: { t: 'ipo', id: 'PO-77' }, ...n, id }, ...s.notices] } }) }, n)
    await p.evaluate(() => window.__store.getState().commit((s) => { s.ipos.push({ id: 'PO-77', jobId: 'harbor', crew: 'philip', status: 'Draft', date: 'Dec 28', ests: ['e1'], lines: [{ item: 'Floor Tile Install', itemId: 'q-floor', n: 27, qty: '27 SF', rate: 6, amount: 162, room: 'Powder bathroom #1' }], changes: [], log: [], check: { who: 'David', at: '2026-12-28T15:00:00Z', ok: false, said: '2026-12-28T16:00:00Z', note: 'The walls are too high' } }) }, undefined, { undo: false }))
    await come({ id: 'poc-PO-77-*', text: 'David sent back Philip’s PO · 48 Harbor Lane. “The walls are too high”', answer: { head: 'David sent back Philip’s PO', more: '“The walls are too high”' } }); await p.waitForTimeout(500)
    is(T('it comes up on top: what, and which job'), await slip(), ['David sent back Philip’s PO', '48 Harbor Lane']); await shot(p, `told-${size}-1`)
    is(T('it counts'), await count(), n0 + 1)
    await p.click('[data-pop-open]'); await p.waitForTimeout(500); is(T('tapped: the PO, with his note'), [await st(p, (s) => [s.modals.at(-1)?.t, s.modals.at(-1)?.id]), /The walls are too high/.test(await p.textContent('[data-check-back]'))], [['ipo', 'PO-77'], true])
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(300); is(T('seen: the number goes back'), await count(), n0)
    /* in the Inbox: a line of its own, one tap to the PO */
    await come({ id: 'poc-PO-77-*', text: 'David sent Philip his PO · 48 Harbor Lane. No changes', answer: { head: 'David sent Philip his PO', more: 'No changes' } }); await come({ id: 'poc-PO-76-1767000000000', text: 'David sent back Leo’s PO · 48 Harbor Lane. Too high' }); await p.waitForTimeout(300)
    await st(p, (s) => s.go({ page: 'inbox' })); await p.waitForTimeout(700); await p.evaluate(() => window.__pop?.getState().hide())
    const lines = await p.locator('[data-update^=poc]').evaluateAll((l) => l.map((x) => [x.querySelector('[data-inbox-title]').textContent, x.querySelector('[data-inbox-text]')?.textContent, x.querySelector('[data-inbox-more]')?.textContent || '']))
    is(T('each on a line of its own: who did what, the job, his words'), lines.sort(), [['David sent Philip his PO', '· 48 Harbor Lane', 'No changes'], ['David sent back Leo’s PO', '· 48 Harbor Lane', 'Too high'], ['David sent back Philip’s PO', '· 48 Harbor Lane', 'The walls are too high']].sort()); await shot(p, `told-${size}-2`)
    await p.locator('[data-update^=poc] [data-inbox-line]').first().click(); await p.waitForTimeout(500); is(T('a tap opens the PO'), await st(p, (s) => s.modals.at(-1)?.t), 'ipo'); await st(p, (s) => s.closeAll())
    /* the installer's own answer: the server's line and the app's are one */
    await p.evaluate(() => window.__store.getState().commit((s) => { s.ipos.push({ id: 'PO-78', jobId: 'willow', crew: 'leo', status: 'Sent', date: 'Dec 28', rev: 1, lines: [{ item: 'Floor', qty: '1', amount: 100 }], changes: [], log: [] }) }, undefined, { undo: false }))
    const at = '2026-12-28T17:00:00.000Z', id = `ipo-PO-78-1-yes-${Date.parse(at)}`
    await come({ id, jobId: 'willow', by: 'leo', text: 'Leo accepted his PO · 7 Willow Court', answer: { head: 'Leo accepted his PO' }, open: { t: 'ipo', id: 'PO-78' } })
    await p.evaluate(async ({ at, APP }) => { window.__store.getState().commit((s) => { s.ipos.find((x) => x.id === 'PO-78').answer = { ok: true, at, rev: 1 } }, undefined, { undo: false }); const m = await import(`/@fs${APP}/src/tileos/features/posend.ts`); m.takePoAnswers() }, { at, APP: process.env.APP }); await p.waitForTimeout(400)
    is(T('he accepted: on the PO, and said once'), await st(p, (s) => [s.ipos.find((x) => x.id === 'PO-78').status, s.notices.filter((n) => /PO-78/.test(n.id)).length]), ['Accepted', 1])
    /* taken in here before the server's line: the same line */
    await p.evaluate(async ({ APP }) => { window.__store.getState().commit((s) => { s.ipos.push({ id: 'PO-79', jobId: 'willow', crew: 'leo', status: 'Sent', date: 'Dec 28', rev: 1, lines: [{ item: 'Floor', qty: '1', amount: 100 }], changes: [], log: [], answer: { ok: false, reason: 'Too far', at: '2026-12-28T18:00:00.000Z', rev: 1 } }) }, undefined, { undo: false }); const m = await import(`/@fs${APP}/src/tileos/features/posend.ts`); m.takePoAnswers() }, { APP: process.env.APP })
    is(T('he can’t: as an answer, with why'), await st(p, (s) => s.notices.filter((n) => /PO-79/.test(n.id)).map((n) => [n.id, n.answer, n.by, n.open])), [[`ipo-PO-79-1-no-${Date.parse('2026-12-28T18:00:00.000Z')}`, { head: 'Leo can’t take the job', more: 'Too far' }, 'leo', { t: 'ipo', id: 'PO-79' }]])
    /* what you recorded yourself isn't news to you */
    await p.evaluate(async ({ APP }) => { window.__store.getState().commit((s) => { s.ipos.push({ id: 'PO-80', jobId: 'willow', crew: 'leo', status: 'Sent', date: 'Dec 28', lines: [{ item: 'Floor', qty: '1', amount: 100 }], changes: [], log: [] }) }, undefined, { undo: false }); const m = await import(`/@fs${APP}/src/tileos/features/flows2.ts`); m.answerIPO('PO-80', true) }, { APP: process.env.APP }); is(T('recorded by you: the others hear it, you don’t'), await st(p, (s) => s.notices.filter((n) => /PO-80/.test(n.id)).map((n) => [!!n.answer, (n.for || []).includes('ys'), (n.for || []).includes('yakov')])), [[true, false, true]])
    /* (Jan 1, 11:48: "All the people in the team should get") an installer's answer is everyone's; what David sends back is whoever asked him */
    for (const role of ['site', 'accounting', 'estimator']) { await st(p, (s, r) => s.setRole(r), role); await p.waitForTimeout(350); await st(p, (s) => s.go({ page: 'inbox' })); await p.waitForTimeout(400); is(T(`${role}: the installer’s answer is in his Inbox too, David’s isn’t`), [await p.locator('[data-update^="ipo-PO-79"]').count(), await p.locator('[data-update^=poc]').count()], [1, 0]) }
    is(T('no errors'), p.errs, [])
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
