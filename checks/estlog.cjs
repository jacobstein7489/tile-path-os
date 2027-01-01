/* (Dec 25, 16:56, Jacob: "if anything gets touched or updated, everybody knows and sees it") an estimate was changed: the update opens what changed, the project's history and
   the estimate's own window too. No money for someone who doesn't see prices */
const { start, open, openWin, st, shot, is, done, seedQb, APP } = require('./lib.cjs')
const V = (x) => `${x}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const T = (x) => `${size}: ${x}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1 }); await seedQb(p)
    await p.evaluate(async (APP) => {
      const Q = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`), N = await import(`/@fs${APP}/src/tileos/features/qbnews.ts`), was = Q.qbEstimatesCached().find((e) => e.id === 'e1'), now = JSON.parse(JSON.stringify(was)), at = (re, room) => { let r = ''; return now.lines.find((l) => { if (l.item === '-') { r = l.desc; return false } return re.test(l.item) && r.startsWith(room) }) }
      const f = at(/Floor Tile/, 'MASTER'); f.qty = 132; f.amount = 132 * f.rate; const i = now.lines.indexOf(at(/Niche/, 'GUEST')); now.lines.splice(i, 1); const w = at(/Wall Tile/, 'BOYS'); w.rate = 20.5; w.amount = w.qty * w.rate; now.lines.push({ item: 'Floor Border', desc: 'Floor Border', qty: 40, rate: 4, amount: 160 }); now.total = Math.round(now.lines.reduce((n, l) => n + l.amount, 0) * 100) / 100
      N.estChanged(was, now); const two = JSON.parse(JSON.stringify(now)); two.lines.push({ item: 'Discount', desc: 'Discount', qty: 1, rate: -250, amount: -250 }); two.total -= 250; N.qbNews([now], [two])
    }, APP)
    const log = await st(p, (s) => s.estLog.e1); is(T('kept with it, each time, who and what'), [log.length, log[0].who, log[1].who, log[1].moves.map((m) => m.kind).sort()], [2, 'system', 'ys', ['changed', 'changed', 'gone', 'new']])
    is(T('the update says so once each, and opens what changed'), await st(p, (s) => s.notices.filter((n) => /^qbn-e1/.test(n.id)).map((n) => [n.text, n.open.t])), [['48 Harbor Lane · estimate #2048 was changed in QuickBooks', 'estlog'], ['48 Harbor Lane · estimate #2048 was changed', 'estlog']])
    await openWin(p, { t: 'estlog', id: 'e1' }); await p.waitForTimeout(400); await shot(p, `estlog-${size}-1`); is(T('two changes, the newest first, in QuickBooks itself and by him'), (await p.locator(V('[data-est-change] b')).allInnerTexts()).filter((t) => !/\$/.test(t)), (v) => v[0] === 'In QuickBooks' && v.length === 2)
    is(T('each line: before, and now'), (await p.locator(V('[data-est-move]')).allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim()), (v) => v.some((t) => /^Discount New, −\$250 −\$250$/.test(t)) && v.some((t) => /^Floor Tile Install, Master bathroom 126 SF × \$18 → 132 SF × \$18 \+\$108$/.test(t)) && v.some((t) => /Niche Install, Guest bathroom Taken off/.test(t)) && v.some((t) => /Floor Border.*New, 40 × \$4 \+\$160|Floor Border.*New, 40 LF × \$4 \+\$160/.test(t)))
    await p.click(V('[data-est-changes-open]')); await p.waitForTimeout(500); is(T('on to the estimate'), await st(p, (s) => s.modals.map((m) => m.t)), ['qbest']); await p.click(V('[data-qb-est-more]')); await p.waitForTimeout(250); await p.click(V('[data-qb-est-changes]')); await p.waitForTimeout(400); is(T('and from the estimate, back to it with Close'), [await st(p, (s) => s.modals.map((m) => m.t)), await p.locator('[data-est-changes-open]:visible').count()], [['qbest', 'estlog'], 0])
    await p.evaluate(() => { const s = window.__store.getState(); s.closeAll(); window.__store.setState({ role: 'site' }) }); await openWin(p, { t: 'estlog', id: 'e1' }); await p.waitForTimeout(400); await shot(p, `estlog-${size}-site`); is(T('Yakov: what and how much of it, no money'), await p.locator(V('[data-est-changes]')).innerText(), (t) => !/\$/.test(t) && /126 SF → 132 SF/.test(t)); is(T('and no way to the prices'), await p.locator('[data-est-changes-open]:visible').count(), 0)
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
