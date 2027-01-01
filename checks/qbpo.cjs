/* (Dec 31, 13:34, Jacob: "I just sent the PO… I don't see it created in QuickBooks") a PO that didn't get into QuickBooks: it goes again by itself, or it's on Today and says what to do */
const { start, open, openWin, st, shot, is, done, seedQb, APP } = require('./lib.cjs')
const Q = `/@fs${APP}/src/tileos/features/qbpo.ts`, Y = `/@fs${APP}/src/tileos/features/qbsync.ts`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const T = (n) => `${size}: ${n}`, p = await open(b, size, { scale: 1 }); await seedQb(p)
    await p.evaluate(async ({ Y }) => {
      const R = window.__REAL, S = window.__store; R.cloud = true; window.__po = []; window.__say = { ok: false, why: 'api', detail: 'You must select an account for this transaction.' }
      R.qb = { ...R.qb, po: async (d) => { window.__po.push(JSON.parse(JSON.stringify(d))); const a = window.__say; if (a === 'cut') throw new TypeError('Load failed'); return typeof a === 'function' ? a(d) : a } }
      const line = (item, amount) => ({ item, qty: '1', amount, itemId: 'q-floor', n: 10, rate: amount / 10 })
      S.getState().commit((s) => {
        s.rules.qbVendors = {}; s.ipos = s.ipos.filter((x) => x.jobId !== 'harbor')
        for (const [id, crew, status, amt, qb] of [['PO-901', 'philip', 'Sent', 700, undefined], ['PO-902', 'philip', 'Accepted', 800, undefined], ['PO-903', 'leo', 'Accepted', 900, undefined], ['PO-904', 'leo', 'Draft', 900, undefined]]) s.ipos.push({ id, jobId: 'harbor', crew, status, date: 'Dec 28', lines: [line('Floor tile', amt)], changes: [], log: [], ests: ['e1'], ...(qb ? { qb } : {}) })
      }, undefined, { undo: false })
      const m = await import(Y); await m.refreshQb()
    }, { Y })
    const push = (id, o) => p.evaluate(async ({ Q, id, o }) => (await import(Q)).pushIPO(id, o), { Q, id, o }), retry = (o) => p.evaluate(async ({ Q, o }) => { await (await import(Q)).retryPOs(o) }, { Q, o })
    const asked = () => p.evaluate(() => window.__po.map((d) => d.docNumber)), clear = () => p.evaluate(() => { window.__po = [] }), say = (f) => p.evaluate(`window.__say = ${f}`), qb = (id) => st(p, (s, id) => { const x = s.ipos.find((y) => y.id === id).qb; return x ? [x.id || '', x.error || ''] : null }, id)
    const todo = (id) => st(p, (s, id) => { const t = s.tasks.find((x) => x.id === 'qbpo-' + id); return t ? [t.title, t.state, t.where] : null }, id)
    /* a no */
    await push('PO-901'); await p.waitForTimeout(250)
    is(T('refused: on Today, with why in QuickBooks’ words'), await todo('PO-901'), ['PO-901 isn’t in QuickBooks · 48 Harbor Lane', 'now', 'You must select an account for this transaction'])
    is(T('it says so right then'), await p.evaluate(() => document.body.innerText.includes('PO-901 isn’t in QuickBooks yet')), true)
    const k1 = await p.evaluate(() => window.__po[0].key)
    await p.evaluate(() => window.__store.getState().go({ page: 'tasks' })); await p.waitForTimeout(500); is(T('the line on Today'), await p.evaluate(() => /PO-901 isn’t in QuickBooks/.test(document.body.innerText)), true); await shot(p, `qbpo-${size}-1`)
    await openWin(p, { t: 'ipo', id: 'PO-901' }); is(T('the PO says it, and one button'), await p.locator('[data-ipo-qb=out]').innerText(), (x) => /^Not in QuickBooks yet\. You must select an account for this transaction\.\s+Try again$/.test(x)); await shot(p, `qbpo-${size}-2`)
    await say(`{ ok: true, id: '77', doc: 'PO-901', vendorId: '12' }`); await p.click('[data-ipo-qb-again]:visible'); await p.waitForTimeout(400)
    is(T('pressed again: in'), await qb('PO-901'), ['77', '']); is(T('and off Today'), (await todo('PO-901'))[1], 'done'); is(T('after a no, a new word for it (QuickBooks gives the old one the old answer)'), await p.evaluate((k) => window.__po.at(-1).key !== k && window.__po.length === 2, k1), true)
    is(T('the PO: In QuickBooks'), await p.locator('[data-ipo-qb=in]:visible').innerText(), 'In QuickBooks'); await shot(p, `qbpo-${size}-3`)
    is(T('his vendor is kept'), await st(p, (s) => s.rules.qbVendors), { 12: 'philip' }); await p.evaluate(() => window.__store.getState().closeAll()); await clear()
    /* the ones from before aren't touched */
    await retry({ now: true }); is(T('one from before they went in by themselves, and a draft: left alone'), await asked(), [])
    /* (Dec 31) one sent that day that never got as far: it isn't one from before */
    is(T('sent on the day QuickBooks wasn’t reached: it goes too; one sent before that doesn’t'), await p.evaluate(async (Q) => { const m = await import(Q), x = (date, o = {}) => m.waitsForQb({ id: 'x', status: 'Sent', log: [{ date, who: 'ys', text: 'Approved and sent to Philip' }], ...o }); return [x('Dec 31'), x('Jan 4'), x('Dec 24'), x('Dec 31', { status: 'Draft' }), x('Dec 31', { qb: { key: 'k', id: '5' } })] }, Q), [true, true, false, false, false])
    /* cut off: again by itself, with the same word */
    await say(`'cut'`); await push('PO-902'); is(T('cut off: nothing on Today, nothing pops up'), [await todo('PO-902'), await p.evaluate(() => /PO-902 isn’t in/.test(document.body.innerText))], [null, false])
    await openWin(p, { t: 'ipo', id: 'PO-902' }); is(T('the PO says it goes by itself'), await p.locator('[data-ipo-qb=out]').innerText(), (x) => /^Not in QuickBooks yet\. It goes in by itself when there’s internet\.\s+Try again$/.test(x)); await p.evaluate(() => window.__store.getState().closeAll())
    await say(`{ ok: true, id: '78', vendorId: '12' }`); await retry({ now: true }); is(T('not again in the same moment'), await asked(), ['PO-902'])
    await p.evaluate(() => { const D = Date.now; Date.now = () => D() + 60_000 }); await retry({}); is(T('a minute later, the app just open: not yet'), await asked(), ['PO-902'])
    await retry({ now: true }); is(T('back in view: in by itself'), [await asked(), await qb('PO-902')], [['PO-902', 'PO-902'], ['78', '']]); is(T('the same word: never made twice'), await p.evaluate(() => window.__po[0].key === window.__po[1].key), true); await clear()
    /* who is he there */
    await say(`(d) => d.newVendor ? { ok: true, id: '80', vendorId: '31' } : d.vendorId ? { ok: true, id: '79', vendorId: d.vendorId } : { ok: false, why: 'novendor', vendors: [{ id: '14', name: 'Leo Sample Tile' }, { id: '9', name: 'Aaron Plumbing' }] }`)
    await push('PO-903'); is(T('nobody is him for sure: on Today'), (await todo('PO-903')).slice(0, 2), ['Pick Leo in QuickBooks, for PO-903 · 48 Harbor Lane', 'now']); await clear()
    await retry({ now: true }); await p.evaluate(() => { const D = Date.now; Date.now = () => D() + 3600_000 }); await retry({}); is(T('it waits for the answer, not asked over and over'), await asked(), [])
    await openWin(p, { t: 'ipo', id: 'PO-903' }); is(T('the PO asks who he is'), await p.locator('[data-ipo-qb=who]').innerText(), (x) => /^Who is Leo in QuickBooks\?/.test(x)); await shot(p, `qbpo-${size}-4`)
    await p.click('[data-ipo-qb=who] button:visible'); await p.waitForTimeout(350); await shot(p, `qbpo-${size}-5`); is(T('the likely one first, and he can be added'), await p.evaluate(() => { const t = document.body.innerText; return t.indexOf('Leo Sample Tile') < t.indexOf('Aaron Plumbing') && /He isn’t there\. Add Leo/.test(t) }), true)
    await p.getByText('Leo Sample Tile').last().click(); await p.waitForTimeout(500); is(T('picked: in, and off Today'), [await qb('PO-903'), (await todo('PO-903'))[1], await st(p, (s) => s.rules.qbVendors['14'])], [['79', ''], 'done', 'leo']); await p.evaluate(() => window.__store.getState().closeAll())
    /* asked who he is before today's version: looked for once more when the app opens, and on Today if it still can't tell */
    await p.evaluate(() => window.__store.getState().commit((s) => { s.rules.qbVendors = {}; s.ipos.push({ ...JSON.parse(JSON.stringify(s.ipos.find((y) => y.id === 'PO-903'))), id: 'PO-905', qb: { key: 'old', error: 'novendor' } }) }, undefined, { undo: false })); await clear()
    await retry({}); is(T('one that was asking from before: tried once, and on Today'), [await asked(), (await todo('PO-905'))[0]], [['PO-905'], 'Pick Leo in QuickBooks, for PO-905 · 48 Harbor Lane']); await p.evaluate(() => { const D = Date.now; Date.now = () => D() + 3600_000 }); await retry({}); is(T('then it waits'), await asked(), ['PO-905']); await p.evaluate(() => window.__store.getState().commit((s) => { s.ipos = s.ipos.filter((y) => y.id !== 'PO-905'); s.tasks = s.tasks.filter((y) => y.id !== 'qbpo-PO-905') }, undefined, { undo: false }))
    /* he isn't there at all */
    await p.evaluate(() => window.__store.getState().commit((s) => { s.rules.qbVendors = {}; const x = s.ipos.find((y) => y.id === 'PO-904'); x.status = 'Sent' }, undefined, { undo: false })); await push('PO-904'); await openWin(p, { t: 'ipo', id: 'PO-904' }); await p.click('[data-ipo-qb=who] button:visible'); await p.waitForTimeout(300)
    await p.getByText('He isn’t there. Add Leo').click(); await p.waitForTimeout(500); is(T('added there: in'), await qb('PO-904'), ['80', '']); is(T('with his phone for next time'), await p.evaluate(() => { const d = window.__po.at(-1); return [d.newVendor, 'vendorPhone' in d || 'vendorEmail' in d] }), (x) => x[0] === true)
    /* deleted: its line goes with it */
    await say(`{ ok: false, why: 'nopos', detail: 'x' }`); await p.evaluate(() => { window.__store.getState().closeAll(); window.__store.getState().commit((s) => { const x = s.ipos.find((y) => y.id === 'PO-904'); x.qb = undefined }, undefined, { undo: false }) }); await push('PO-904'); is(T('purchase orders turned off there: where to turn them on'), (await todo('PO-904'))[2], (x) => /^Purchase orders are turned off in QuickBooks\. Turn on “Use purchase orders” there/.test(x))
    await p.evaluate(async (APP) => { (await import(`/@fs${APP}/src/tileos/features/flows2.ts`)).deleteIPO('PO-904') }, APP); await p.waitForTimeout(200); is(T('deleted here: its line is off Today'), await todo('PO-904'), null)
    /* (Dec 31, 17:04: "he put in just 698 instead of splitting it up") the ones that are in with sums: once, their lines only */
    await p.evaluate(() => window.__store.getState().commit((s) => { delete s.rules.poCents; const L = (o) => ({ item: 'Floor tile', itemId: 'q-floor', qty: `${o.n} SF`, ...o }); for (const [id, lines, qb, status] of [['PO-910', [L({ n: 186, rate: 3.75, amount: 698 }), L({ n: 100, rate: 4, amount: 400 }), L({ n: 27, rate: 3.07, amount: 90 })], { key: 'a', id: '90' }, 'Accepted'], ['PO-911', [L({ n: 100, rate: 4, amount: 400 })], { key: 'b', id: '91' }, 'Sent'], ['PO-912', [L({ n: 15, rate: 3.5, amount: 53 })], { key: 'c', id: '92' }, 'Sent']]) s.ipos.push({ id, jobId: 'harbor', crew: 'philip', status, date: 'Dec 20', lines, changes: [], log: [], qb }) }, undefined, { undo: false }))
    await clear(); await say(`(d) => d.docNumber === 'PO-912' ? { ok: true, id: '92', vendorId: '12', left: true } : { ok: true, id: d.qbId, vendorId: '12' }`); await retry({ now: true })
    is(T('the ones in there go once more, only their lines (the server leaves one that’s right as it is)'), await p.evaluate(() => window.__po.filter((d) => /^PO-91/.test(d.docNumber)).map((d) => [d.docNumber, d.tidy, d.lines.map((l) => [l.n, l.rate, l.amount])])), [['PO-910', true, [[186, 3.75, 697.5], [100, 4, 400], [27, 3.07, 90]]], ['PO-911', true, [[100, 4, 400]]], ['PO-912', true, [[15, 3.5, 52.5]]]])
    is(T('here to the cent too, and its history says so'), await st(p, (s) => { const x = s.ipos.find((y) => y.id === 'PO-910'); return [x.lines.map((l) => l.amount), x.qb.v, x.log.map((l) => l.text)] }), [[697.5, 400, 90], 3, ['To the cent now, the way QuickBooks adds it: $1,187.50', 'Its lines in QuickBooks are how many × his rate now']])
    await clear(); await retry({ now: true }); is(T('once'), await p.evaluate(() => window.__po.filter((d) => /^PO-91/.test(d.docNumber)).length), 0)
    /* who may */
    await p.evaluate(() => window.__store.getState().commit((s) => { const x = s.ipos.find((y) => y.id === 'PO-901'); x.qb = { key: 'z' } }, undefined, { undo: false })); await clear(); await p.evaluate(() => window.__store.getState().setRole('site')); await p.waitForTimeout(200); await retry({ now: true }); is(T('never from the site manager’s'), await asked(), [])
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
