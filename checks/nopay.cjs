/* (Dec 31, 12:40) a draft saved before metals had no pay: "Metals", 3 lines with no price, every other line changed by hand. It opens with nothing
   to fill in, it goes to him, and what he and QuickBooks get */
const { start, open, seedQb, openWin, st, is, done, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size), T = (x) => `${size}: ${x}`
    await seedQb(p, { metals: true })
    /* the item is called just "Metals", counted by the piece; the draft has its old lines */
    await p.evaluate(async () => {
      const S = window.__store
      S.getState().commit((s) => { const it = s.items.find((i) => i.id === 'q-edge'); it.name = 'Metals'; it.qb = 'Metal Edge Install'; it.unit = 'EA'; s.rules.crewRates.philip['q-niche'] = 100; delete s.rules.crewRates.philip['q-edge'] }, undefined, { undo: false })
    })
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click('[data-book-quote=philip]:visible'); await p.waitForTimeout(300)
    const lines = await p.evaluate(() => 0); void lines
    await p.evaluate(async (APP) => {
      const F = await import(`/@fs${APP}/src/tileos/features/flows2.ts`), S = window.__store.getState()
      const ls = F.leftLines(S, 'harbor', 'philip', ['e1']).map(({ free, ...l }) => (l.itemId === 'q-floor' ? { ...l, rate: 3.75, amount: Math.round(l.n * 3.75) } : l))
      S.commit((s) => { s.ipos.push({ id: 'PO-1055', jobId: 'harbor', ests: ['e1'], crew: 'philip', status: 'Draft', date: 'Dec 31', lines: ls, changes: [], log: [{ date: 'Dec 31', who: 'ys', text: 'Saved for Philip, not sent yet' }] }) }, undefined, { undo: false }); S.closeAll()
    }, process.env.APP); await p.waitForTimeout(400)
    is(T('the draft has them with no price, the old way'), await st(p, (s) => s.ipos.find((x) => x.id === 'PO-1055').lines.filter((l) => l.itemId === 'q-edge').map((l) => [l.item, l.amount, l.free ?? null])[0]), ['Metals', 0, null])
    await openWin(p, { t: 'ipo', id: 'PO-1055' })
    is(T('nothing is asked'), [await p.locator('[data-po-missing]').count(), await p.locator('[data-book-say]').innerText().catch(() => '')], (x) => x[0] === 0 && !/no price/.test(x[1]))
    is(T('they say No pay'), await p.locator('[data-po-line=q-edge] [data-po-pay]').evaluateAll((l) => [l.length, ...new Set(l.map((x) => x.placeholder + x.value))]), [6, 'No pay'])
    is(T('what he changed is still changed'), await p.locator('[data-po-line=q-floor] [data-po-rate]').first().inputValue(), '$3.75')
    is(T('Send to Philip works'), await p.locator('[data-book-send]').isDisabled(), false)
    await shot(p, `nopay-${size}-1`)
    await p.click('[data-book-send]'); await p.waitForTimeout(700); await shot(p, `nopay-${size}-2`)
    const f = p.frameLocator('iframe'); is(T('his page: Included'), await f.locator('.l b.inc').count().catch(() => -1), (n) => n === 6)
    await p.fill('[data-sendpo-way=wa]:visible input', '7325550142'); await p.waitForTimeout(150); await p.click('[data-sendpo-go]:visible'); await p.waitForTimeout(500)
    const po = await st(p, (s) => { const x = s.ipos.find((y) => y.id === 'PO-1055'); return [x.status, x.lines.filter((l) => l.itemId === 'q-edge').every((l) => l.free === true && l.amount === 0), x.lines.some((l) => !l.amount && !l.free)] })
    is(T('it’s his, the metals with it, with no pay'), po, ['Sent', true, false])
    const qb = await p.evaluate(async (APP) => { const Q = await import(`/@fs${APP}/src/tileos/features/qbpo.ts`), s = window.__store.getState(), d = Q.poOf(s, s.ipos.find((x) => x.id === 'PO-1055'), []); return [d.lines.length, d.lines.some((l) => /Metals/.test(l.description)), d.vendorName] }, process.env.APP)
    is(T('QuickBooks gets what he’s paid for'), qb, (x) => x[0] > 20 && x[1] === false && /^Philip/.test(x[2]))
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
