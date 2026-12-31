/* (Dec 31, 16:57 and 17:04) "I made a PO for Philip for 3.75 floor, 3.25 walls. I go now make another PO, pops up different pricing… why didn't the prices save?" and
   "I should know that I adjusted 3% from it… obviously not the installer". His story, on the screen */
const { start, open, seedQb, openWin, st, shot, is, done } = require('./lib.cjs')
const V = (x) => `${x}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 2 }), T = (x) => `${size}: ${x}`; await seedQb(p)
    /* his prices as they were: from QuickBooks, a niche nobody was ever paid; a large floor at the standard price */
    await st(p, (s) => s.commit((x) => { x.rules.crewRates.philip = { 'q-floor': 3.5, 'q-wall': 3.5, 'q-niche': 57.5, 'q-sfloor': 15, 'q-pan': 350, 'q-edge': 3, 'q-splash': 14, 'q-fire': 900 }; x.items.push({ id: 'q-lg', name: 'Lg Floor Tile Install', type: 'labor', unit: 'SF', price: 8, cost: 3.5, qb: 'Lg Floor Tile Install', group: 'Tile install' }) }, undefined, { undo: false }))
    const rates = () => st(p, (s) => { const r = s.rules.crewRates.philip; return [r['q-floor'], r['q-wall'], r['q-niche']] }), txt = (q) => p.locator(V(q)).first().innerText().then((t) => t.replace(/\s+/g, ' ').trim(), () => '')
    const lines = (id) => st(p, (s, id) => { const x = s.ipos.find((y) => y.id === id); return x && x.lines.map((l) => [l.itemId, l.n, l.rate, l.amount]) }, id)
    const bulk = async (what, how, v) => { if (!(await p.locator('[data-bulk-what]').count())) { await p.click(V('[data-po-bulk-open]')); await p.waitForTimeout(150) } await p.click('[data-bulk-what] button'); await p.waitForTimeout(150); await p.click(`[role=option]:has-text("${what}")`); await p.waitForTimeout(100); await p.click('[data-bulk-how] button'); await p.waitForTimeout(150); await p.click(`[role=option]:has-text("${how}")`); await p.waitForTimeout(100); await p.fill('[data-bulk-value]', String(v)); await p.waitForTimeout(150); await p.click('[data-bulk-apply]'); await p.waitForTimeout(250) }
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(250)
    is(T('where they’re from, before'), await txt(size === 'desk' ? '[data-po-line-facts]' : '[data-book-saved], .text-muted'), (t) => size !== 'desk' || t === 'New PO, not sent yet · Philip’s own prices')
    const hows = await (async () => { await p.click(V('[data-po-bulk-open]')); await p.waitForTimeout(150); await p.click('[data-bulk-how] button'); await p.waitForTimeout(150); const l = await p.locator('[role=option]').allInnerTexts(); await p.keyboard.press('Escape'); await p.waitForTimeout(150); if (await p.locator('[data-bulk-close]').count()) await p.click('[data-bulk-close]'); await p.waitForTimeout(100); return l })()
    const RATE = hows[0].split('\n')[0], LESS = hows.find((t) => /square feet/i.test(t)).split('\n')[0]
    await bulk('All floor tile', RATE, 3.75); is(T('all his floors at 3.75: his price from now on'), [await rates(), await p.locator('[data-rate-saved]').count()], [[3.75, 3.5, 57.5], 1])
    await bulk('All wall tile', RATE, 3.25); is(T('and his walls'), [await rates(), (await txt('[data-rate-saved]')).replace(/ ?Only.*/, '')], [[3.75, 3.25, 57.5], 'Saved. Philip gets $3.25 for Wall Tile Install from now on.']); await shot(p, `price-${size}-1`)
    await bulk('All floor tile', LESS, 3)
    is(T('what was taken off is seen while it’s made'), await txt('[data-po-moved]'), (t) => /^\d+ lines changed, \d(\.\d)?% less square feet than the estimate\. Only you see this\./.test(t))
    is(T('and on each line, with how much'), await p.evaluate(() => [...document.querySelectorAll('[data-po-was]')].filter((e) => e.getBoundingClientRect().width).map((e) => e.innerText)).then((l) => [l.length > 8, l.every((t) => /^(Estimate [\d,.]+ SF, \d(\.\d)?% less( · was \$3\.50)?|Was \$3\.50)$/.test(t))]), [true, true]); await shot(p, `price-${size}-2`)
    const f = await st(p, (s) => { const x = s.ipos.find((y) => y.jobId === 'harbor' && y.status === 'Draft'); return x?.id }); if (!f) { await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(400) }
    const id = await st(p, (s) => s.ipos.find((y) => y.jobId === 'harbor')?.id)
    is(T('each line’s pay is how many × his rate, to the cent'), (await lines(id)).filter((l) => l[2]).every(([, n, r, a]) => Math.abs(Math.round(n * r * 100) / 100 - a) < 0.011), true)
    await st(p, (s, id) => s.commit((x) => { const y = x.ipos.find((z) => z.id === id); y.status = 'Sent'; y.date = 'Dec 28'; y.log.push({ date: 'Dec 28', who: 'ys', text: 'Sent to Philip' }) }, undefined, { undo: false }), id)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(300)
    /* the PO, once it's out */
    await openWin(p, { t: 'ipo', id }); await p.waitForTimeout(300)
    is(T('on the PO itself, for the office: how much less than the estimate'), await txt('[data-po-vs]'), (t) => /^Against the estimate: \d(\.\d)?% less square feet\. Only the office sees this\.$/.test(t))
    await p.evaluate(() => document.querySelector('[data-po-fold]')?.click()); await p.waitForTimeout(250); is(T('and line by line'), await p.locator(V('[data-po-was]')).count(), (n) => n > 8); await shot(p, `price-${size}-3`)
    await st(p, (s) => { s.commit((x) => { x.role = 'site' }, undefined, { undo: false }) }); await p.waitForTimeout(250); is(T('Yaakov doesn’t see it'), await p.locator('[data-po-vs], [data-po-was]').count(), 0); await st(p, (s) => { s.commit((x) => { x.role = 'owner' }, undefined, { undo: false }) })
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(300)
    /* the next PO, for another job */
    await openWin(p, { t: 'book', jobId: 'willow', ests: ['e2'] }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(350)
    is(T('the next PO comes with the prices of the last one'), await p.evaluate(() => [...document.querySelectorAll('[data-po-line=q-floor] [data-po-rate]')].map((x) => x.value)).then((l) => [...new Set(l)]), ['$3.75'])
    if (size === 'desk') is(T('and says where they’re from'), await txt('[data-po-line-facts]'), (t) => new RegExp(`Prices from ${id}`).test(t)); else is(T('and says where they’re from'), await p.evaluate((id) => document.querySelector('[role=dialog]').innerText.includes(`Prices from ${id}`), id), true)
    await shot(p, `price-${size}-4`)
    /* his page: each price, and where it's from */
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
    /* only this PO: the price stays on it, his is what it was */
    await openWin(p, { t: 'book', jobId: 'willow', ests: ['e2'] }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(350)
    const r1 = p.locator('[data-po-line=q-floor] [data-po-rate]').first(); await r1.fill('5'); await r1.press('Enter'); await p.waitForTimeout(250)
    is(T('typed on the only floor there is: his price now'), [(await rates())[0], (await txt('[data-rate-saved]')).replace(/ ?Only.*/, '')], [5, 'Saved. Philip gets $5 for Floor Tile Install from now on.'])
    await p.click('[data-rate-only]'); await p.waitForTimeout(250); is(T('Only this PO: his price is what it was, and this PO keeps its own'), [(await rates())[0], await p.locator('[data-po-line=q-floor] [data-po-rate]').first().inputValue(), await p.locator('[data-rate-kept]').count()], [3.75, '$5', 0])
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(400)
    const w = await st(p, (s) => s.ipos.find((y) => y.jobId === 'willow')?.id); await st(p, (s, w) => s.commit((x) => { const y = x.ipos.find((z) => z.id === w); y.status = 'Sent'; y.date = 'Dec 28'; y.log.push({ date: 'Dec 28', who: 'ys', text: 'Sent to Philip' }) }, undefined, { undo: false }), w)
    await openWin(p, { t: 'book', jobId: 'cedar' }); await p.waitForTimeout(300); is(T('sent like that: still only that one'), (await rates())[0], 3.75)
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
