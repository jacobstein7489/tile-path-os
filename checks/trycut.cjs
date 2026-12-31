/* (Dec 30, 18:47, Jacob: "sometimes you want to see an estimate… right now it's not pulling the items… someone asks for a discount and I need
 * to figure out if I adjust this and then I run a PO, is it possible or not?") A pending estimate as a PO, a discount to try on it, put on
 * the estimate, and what's changed kept by itself */
const { start, open, seedQb, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const V = (s) => `${s}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const phone = size === 'phone', T = (w) => `${size}: ${w}`, p = await open(b, size); await seedQb(p)
    await p.evaluate(async (APP) => {
      const R = window.__REAL, get = async () => (await import(`/@fs${APP}/src/tileos/features/qbscope.ts`)); window.__wrote = []; window.__marked = []
      R.qb.openEstimate = async (id) => { const e = (await get()).qbEstimatesCached().find((x) => x.id === id); return { ok: true, est: { id: e.id, sync: '1', doc: e.doc, date: e.date, status: e.status, customerId: e.customerId, customer: e.customer, total: e.total, lines: e.lines.map((l, i) => ({ id: String(i + 1), kind: !l.amount && l.item === '-' ? 'head' : 'work', text: l.desc, item: l.item, qty: l.qty, rate: l.rate, amount: l.amount })) } } }
      R.qb.writeEstimate = async (d) => { window.__wrote.push(JSON.parse(JSON.stringify(d))); const old = (await get()).qbEstimatesCached().find((x) => x.id === d.id), lines = d.lines.map((l) => ({ item: l.item || '', desc: l.text, qty: l.qty || 0, rate: l.rate || 0, amount: l.amount })); return { ok: true, sync: '2', est: { ...old, lines, total: Math.round(lines.reduce((n, l) => n + l.amount, 0) * 100) / 100 } } }
      R.qb.markEstimate = async (id, no, yes) => { window.__marked.push([id, yes ? 'yes' : no ? 'no' : 'open']); return { ok: true, status: yes ? 'Accepted' : no ? 'Rejected' : 'Pending' } }
      /* one more, pending, for a job that isn't here */
      const had = (await R.qb.estimates()).estimates, L = (item, qty, rate) => ({ item, qty, rate, amount: qty * rate, desc: item })
      const lines = [{ item: '-', desc: 'FOYER (10x12)', amount: 0, qty: 1 }, L('Floor Tile Install', 120, 18), { item: '-', desc: 'HALL BATHROOM', amount: 0, qty: 1 }, L('Floor Tile Install', 40, 18), L('Wall Tile Install', 100, 22), L('Saddle Install', 1, 75)]
      R.qb.estimates = async () => ({ ok: true, estimates: [...had, { id: 'e7', doc: '2071', date: '2026-12-22', customer: 'Sample Client:19 Orchard Way', customerId: 'ce7', total: lines.reduce((n, l) => n + l.amount, 0), status: 'Pending', lines }].map((e) => (window.__marked.some((m) => m[0] === e.id && m[1] === 'yes') ? { ...e, status: 'Accepted' } : e)) })
      await (await get()).qbEstimatesAll(true)
    }, APP)
    const text = (s) => p.evaluate((s) => [...document.querySelectorAll(s)].find((e) => e.getClientRects().length)?.innerText.replace(/\s+/g, ' ').trim() ?? null, s)
    const shut = async () => { await st(p, (s) => s.closeAll()); await p.waitForTimeout(250); await p.evaluate(() => window.__pop?.getState().hide()) }
    const pcts = () => p.evaluate(() => [...document.querySelectorAll('[data-book-quote]')].filter((e) => e.getClientRects().length).map((e) => [e.dataset.bookQuote, (e.innerText.match(/(\d+)%/) || [])[1] || '']).filter((x) => x[1]).map((x) => x.join(' ')))

    /* ---- its project is there, its estimate is still pending */
    await openWin(p, { t: 'book', jobId: 'cedar' })
    is(T('a pending estimate’s items are on it'), await p.locator(V('[data-po-line]')).count(), 1)
    is(T('it says so, and how it can go out'), [/still pending/.test(await text('[data-po-est-line]')), await text('[data-book-pending] span'), await text('[data-book-got]'), await p.locator('[data-book-send]').count(), await p.locator('[role=dialog] [role=tab]').count()], [true, 'Its estimate is still pending. The PO can go out once it’s approved.', 'Mark approved', 0, 0])
    is(T('every installer’s price, and how much of it that is'), await pcts(), ['walter 29', 'philip 32', 'leo 35', 'alex 37'])
    await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(250); is(T('one picked: his total'), [await text('[data-ipo-total]'), await text('[data-po-share] b')], ['$1,365', '35%']); await shot(p, `cut-${size}-1`)
    await p.click('[data-book-got]'); await p.waitForTimeout(700)
    is(T('approved right there, in QuickBooks too: now it can go out'), [await p.evaluate(() => window.__marked), await p.locator('[data-book-pending]').count(), await text('[data-book-send]')], [[['e4', 'yes']], 0, 'Send to Leo · $1,365'])
    is(T('nothing made by itself'), await st(p, (s) => s.ipos.filter((x) => x.jobId === 'cedar').length), 0); await shut()

    /* ---- no project yet: from New PO */
    await openWin(p, { t: 'pojob' }); await p.fill('[data-pojob-find]', 'orchard'); await p.waitForTimeout(250); is(T('New PO has it, as pending'), [await p.locator('[data-pojob]').count(), await text('[data-pojob] [data-est-tag]')], [1, 'Pending'])
    const jobs = await st(p, (s) => Object.keys(s.jobs).length)
    await p.click('[data-pojob]'); await p.waitForTimeout(500); is(T('it opens straight: its two rooms, without the saddle'), [await p.locator(V('[data-po-room-name]')).allInnerTexts(), await p.locator(V('[data-po-line]')).count(), await st(p, (s) => s.modals.length)], [['Foyer', 'Hall bathroom'], 3, 1])
    is(T('only looked at: no project was made'), await st(p, (s) => Object.keys(s.jobs).length), jobs)
    await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(250); const row = p.locator(V('[data-po-line]')).first(); await row.locator('[data-po-qty]').fill('100'); await row.locator('[data-po-qty]').blur(); await p.waitForTimeout(250)
    is(T('it can be worked on'), await text('[data-ipo-total]'), '$1,760')
    await p.click('[data-book-got]'); await p.waitForTimeout(700); if (await p.locator('[data-qb-won-go]').count()) { await p.click('[data-qb-won-go]'); await p.waitForTimeout(700) }
    is(T('approved: it’s a project, and the same window goes on, as it was'), [await st(p, (s) => Object.keys(s.jobs).length), await st(p, (s) => s.modals.map((m) => m.t)), await text('[data-ipo-total]'), await text('[data-book-send]')], [jobs + 1, ['book'], '$1,760', 'Send to Leo · $1,760'])
    is(T('what was changed is kept on the project'), await st(p, (s) => { const j = Object.values(s.jobs).find((x) => x.qb?.ids?.includes('e7')); return [j.name, Object.values(j.qb.work?.e7?.set || {}).map((x) => x.n)] }), ['19 Orchard Way', [100]]); await shut()

    /* made out to the builder alone: which job it is is asked, and it goes on from there */
    await p.evaluate(async (APP) => { const R = window.__REAL, was = R.qb.estimates; R.qb.estimates = async () => { const r = await was(); return { ...r, estimates: [...r.estimates, { id: 'e8', doc: '2072', date: '2026-12-23', customer: 'Sample Client', customerId: 'ce8', total: 1800, status: window.__marked.some((m) => m[0] === 'e8') ? 'Accepted' : 'Pending', lines: [{ item: 'Floor Tile Install', qty: 100, rate: 18, amount: 1800, desc: 'Floor Tile Install' }] }] } }; await (await import(`/@fs${APP}/src/tileos/features/qbscope.ts`)).qbEstimatesAll(true) }, APP)
    await openWin(p, { t: 'book', jobId: 'try:e8', ests: ['e8'] }); await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(200); await p.click('[data-book-got]'); await p.waitForTimeout(500)
    is(T('no job on it: asked which one'), await st(p, (s) => s.modals.map((m) => m.t)), ['book', 'qbwon']); await p.fill('[data-qb-won-name]', '8 Fern Hill'); await p.click('[data-qb-won-go]'); await p.waitForTimeout(800)
    is(T('…and the same PO goes on under it'), [await st(p, (s) => s.modals.map((m) => m.t)), await text('[data-po-job]') ?? await text('[data-po-top] .font-display'), await text('[data-book-send]')], [['book'], '8 Fern Hill', 'Send to Leo · $650']); await shut()

    /* ---- a discount */
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-cut-open]')); await p.waitForTimeout(200)
    is(T('how far down it can go, before anything’s typed'), await text('[data-cut-least]'), 'You can go down to $39,206 with Leo.')
    if (!phone) is(T('the box is ready to type in'), await p.evaluate(() => document.activeElement?.hasAttribute('data-cut-v')))
    await p.fill(V('[data-cut-v]'), '10'); await p.waitForTimeout(200)
    is(T('10% off: what it comes to, and who it works with'), [await text('[data-cut-now]'), await text('[data-cut-say]')], ['$46,818', 'Works with Leo and Alex.']); is(T('every percent follows'), await pcts(), ['leo 42', 'alex 45'])
    await p.fill(V('[data-cut-v]'), '22'); await p.waitForTimeout(150); is(T('22%: only one of them'), await text('[data-cut-say]'), 'Works with Leo.')
    await p.fill(V('[data-cut-v]'), '40'); await p.waitForTimeout(150); is(T('40%: no'), [await text('[data-cut-say]'), await p.locator(V('[data-cut-say=no]')).count()], ['Too low for Leo and Alex.', 1])
    await p.click(V('[data-cut-how=off]')); await p.fill(V('[data-cut-v]'), '5000'); await p.waitForTimeout(150); is(T('dollars off'), await text('[data-cut-now]'), '$47,020')
    await p.click(V('[data-cut-how=set]')); await p.fill(V('[data-cut-v]'), '48,000'); await p.waitForTimeout(150); is(T('a new price'), await text('[data-cut-now]'), '$48,000')
    /* on the floors alone, at $16 */
    await p.click(V('[data-cut-on]')); await p.waitForTimeout(200); is(T('what it can be on, with its price now'), (await p.locator('[role=option]').allInnerTexts()).slice(0, 2).map((t) => t.replace(/\s+/g, ' ')), ['Everything $52,020', 'All floor tile 1,068 SF at $18']); await p.click('[role=option]:has-text("All floor tile")'); await p.waitForTimeout(150)
    await p.fill(V('[data-cut-v]'), '16'); await p.waitForTimeout(150); is(T('the floors at $16'), [await text('[data-cut-now]'), await text('[data-cut-each]')], ['$49,884', '$18 → $16 a SF'])
    await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(250)
    is(T('with one picked: him'), [await text('[data-cut-say]'), await text('[data-po-share] b')], ['Works. Leo is at 39%.', '39%'])
    if (!phone) is(T('the estimate beside it has the new prices, and adds up'), await p.evaluate(() => { const n = (t) => Number((t || '0').replace(/[^\d.]/g, '')), sum = [...document.querySelectorAll('[data-po-area-sold]')].reduce((k, x) => k + n(x.textContent), 0), rest = n(document.querySelector('[data-po-rest]')?.innerText.match(/\$[\d,]+/)?.[0]); return [document.querySelector('[data-po-sold]').textContent, sum + rest, n(document.querySelector('[data-po-sold-total]').textContent)] }), ['$432', 49884, 49884])
    is(T('nothing was changed: not the estimate, not the PO'), [await p.evaluate(() => window.__wrote.length), await st(p, (s) => s.ipos.filter((x) => x.jobId === 'harbor').length), await text('[data-ipo-total]')], [0, 0, '$19,603.00']); await shot(p, `cut-${size}-2`)
    /* …put on the estimate: every floor line at $16, to look over first */
    await p.click(V('[data-cut-put]')); await p.waitForTimeout(700)
    is(T('on the estimate: its new total, nothing saved yet'), [await text('[data-w-total]'), await text('[data-w-cut]'), await p.evaluate(() => window.__wrote.length)], ['$49,884', 'The new price is on it. Nothing changes in QuickBooks until you save.', 0]); await shot(p, `cut-${size}-3`)
    await p.click(V('[data-w-save]')); await p.waitForTimeout(700)
    is(T('saved: each floor line at $16, the rest as it was'), await p.evaluate(() => { const l = window.__wrote[0].lines.filter((x) => x.kind === 'work'); return [[...new Set(l.filter((x) => x.item === 'Floor Tile Install').map((x) => x.rate))], [...new Set(l.filter((x) => x.item === 'Wall Tile Install').map((x) => x.rate))]] }), [[16], [22]])
    await st(p, (s) => s.close()); await p.waitForTimeout(400); is(T('back on the PO: of the new price, nothing being tried'), [await st(p, (s) => s.modals.map((m) => m.t)), await text('[data-po-est-line]'), await p.locator(V('[data-cut-open]')).count(), await text('[data-po-share] b')], [['book'], 'Estimate #2048, $49,884', 1, '39%'])
    /* on everything: a line of its own */
    await p.click(V('[data-cut-open]')); await p.waitForTimeout(150); await p.fill(V('[data-cut-v]'), '5'); await p.waitForTimeout(150); await p.click(V('[data-cut-put]')); await p.waitForTimeout(700); await p.click(V('[data-w-save]')); await p.waitForTimeout(700)
    is(T('on everything: a Discount line'), await p.evaluate(() => { const l = window.__wrote[1].lines.at(-1); return [l.kind, l.text, l.qty, l.rate, l.amount] }), ['work', 'Discount 5%', 1, -2494.2, -2494.2])
    await shut()

    /* ---- from the estimate itself */
    await openWin(p, { t: 'qbest', id: 'e2' }); await p.waitForTimeout(300); is(T('the estimate says what its PO comes to'), await text('[data-est-pay]'), 'Lowest PO $1,155, 29%')
    await p.click(V('[data-est-cut]')); await p.waitForTimeout(500); is(T('Try a discount opens it, with the box open'), [await st(p, (s) => s.modals.map((m) => m.t)), await p.locator(V('[data-cut-v]')).count(), await text('[data-po-job]') ?? await text('[data-po-top] .font-display')], [['qbest', 'book'], 1, '7 Willow Court']); await shut()
    await p.evaluate(async (APP) => { const F = await import(`/@fs${APP}/src/tileos/features/flows2.ts`); F.bookInstaller('willow', 'philip', { send: true, quiet: true, ests: ['e2'], lines: [{ item: 'Floor Tile Install', itemId: 'q-floor', n: 210, qty: '210 SF', rate: 6, amount: 1260 }] }) }, APP); await shut()
    await openWin(p, { t: 'qbest', id: 'e2' }); await p.waitForTimeout(300); is(T('it has a PO: his'), await text('[data-est-pay]'), 'Philip’s PO $1,260, 32%')
    await p.click(V('[data-est-cut]')); await p.waitForTimeout(500); await p.fill(V('[data-cut-v]'), '50'); await p.waitForTimeout(200); is(T('…and a discount tried on the PO that’s out'), [await st(p, (s) => s.modals.at(-1).t), await text('[data-cut-now]'), await text('[data-cut-say]')], ['ipo', '$1,965', 'Too low. Philip is at 64%.']); await shot(p, `cut-${size}-4`); await shut()
    /* …and while it's being changed */
    await openWin(p, { t: 'estwrite', qb: 'e3' }); await p.waitForTimeout(600); const was = await text('[data-est-pay]'); const w = p.locator('[data-w-line]').filter({ has: p.locator('textarea', { hasText: 'Fireplace' }) }); await w.locator('[data-w-cell=rate]').fill('1300'); await p.waitForTimeout(400); is(T('changing the estimate: the share follows'), [was, await text('[data-est-pay]')], ['Lowest PO $1,220, 34%', 'Lowest PO $1,220, 54%']); await shut(); await st(p, (s) => s.commit((x) => { x.estDrafts = {} }, undefined, { undo: false }))

    /* ---- kept by itself */
    await st(p, (s) => s.commit((x) => { delete x.jobs.harbor.qb.work }, undefined, { undo: false }))
    const his = () => st(p, (s) => s.ipos.filter((x) => x.jobId === 'harbor').map((x) => [x.crew, x.status, x.lines[0].rate]))
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(250); await shut(); is(T('only looked at: no draft'), await his(), [])
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(250); const r1 = p.locator(V('[data-po-line]')).first(); await r1.locator('[data-po-rate]').fill('7'); await r1.locator('[data-po-rate]').blur(); await p.waitForTimeout(250)
    await p.keyboard.press('Escape'); await p.waitForTimeout(500); is(T('changed for Leo, then closed: his draft, and it says so'), [await his(), await p.evaluate(() => document.querySelector('[data-pop-title]')?.textContent)], [[['leo', 'Draft', 7]], 'Saved as a draft for Leo'])
    await p.click('[data-pop-open]'); await p.waitForTimeout(500); is(T('it opens as it was left'), [await p.locator(V('[data-po-rate]')).first().inputValue(), await p.locator('[data-book-saved]').count()], ['$7', 1])
    await p.click(V('[data-po-more]')); await p.waitForTimeout(200); await p.click(V('[data-book-delete]')); await p.waitForTimeout(200); await p.click('[data-sure-yes]'); await p.waitForTimeout(400); is(T('deleted from ···'), await his(), []); await shut()
    /* the phone put down in the middle */
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(250); const r2 = p.locator(V('[data-po-line]')).first(); await r2.locator('[data-po-rate]').fill('8'); await r2.locator('[data-po-rate]').blur(); await p.waitForTimeout(250)
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }); await p.waitForTimeout(300); is(T('put down in the middle: saved'), await his(), [['leo', 'Draft', 8]])
    await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')) }); await p.waitForTimeout(200)
    const r3 = p.locator(V('[data-po-line]')).first(); await r3.locator('[data-po-rate]').fill('9'); await r3.locator('[data-po-rate]').blur(); await p.waitForTimeout(300); is(T('…and gone on with: the same draft'), await his(), [['leo', 'Draft', 9]]); await shut(); is(T('closed: still one'), await his(), [['leo', 'Draft', 9]])
    is(T('no errors'), p.errs, [])
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
