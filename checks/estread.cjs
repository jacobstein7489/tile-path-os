/* an estimate reads the way it's written in QuickBooks: a floor said short ("U/S"), rooms with their measurements after the
   name and small letters in them, each its own section — and the PO made from it has the same areas */
const { start, open, seedQb, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 2 : 1 }), T = (w) => `${size}: ${w}`
    await seedQb(p, {})
    await p.evaluate(async (APP) => {
      const R = window.__REAL, had = (await R.qb.estimates()).estimates, W = (desc, item) => ({ desc, amount: 0, ...(item ? { item } : {}) }), L = (item, qty, rate, desc = item) => ({ item, desc, qty, rate, amount: Math.round(qty * rate * 100) / 100 })
      const lines = [W('1ST FLOOR'), W('POWDER ROOM (w3.25LF) 4\' - wall tile only', '-'), L('Wall Tile Install', 52, 5.95, 'Install Wall Tile'), W('U/S'), W('LAUNDRY'), L('Floor Tile Install', 81, 6.95, 'Install Floor Tile'),
        W('TUB BATHROOM #1(8.25x10 -26 -2doors) 8\' ceiling - half tiled'), L('Floor Tile Install', 47, 6.95, 'Install Floor Tile'), L('Wall Tile Install', 181, 5.95, 'Install Wall Tile'), L('Niche Install', 1, 189, 'Install tiles at niche'),
        W('TUB BATHROOM #2 (7x7.5 -f5sqft) 8\' ceiling - half tiled'), L('Floor Tile Install', 38, 6.95, 'Install Floor Tile'), L('Wall Tile Install', 147, 5.95, 'Install Wall Tile'), L('Niche Install', 1, 189, 'Install tiles at niche'),
        W('MASTER TUB BATHROOM (10x8 sf3x3.75) 8\' ceiling - half tiled'), L('Floor Tile Install', 59, 6.95, 'Install Floor Tile'), L('Shower Floor Install', 1, 250, 'Install shower floor with 254 (11sf)'), L('Wall Tile Install', 192, 5.95, 'Install Wall Tile'), L('Niche Install', 2, 189, 'Install tiles at niche'), W('Tile supplied by others')]
      const total = Math.round(lines.reduce((n, l) => n + l.amount, 0) * 100) / 100
      R.qb.estimates = async () => ({ ok: true, estimates: [...had, { id: 'e9', doc: '2070', date: '2026-12-24', customer: 'Oak & Pine:12 Cedar Road', customerId: 'c9', total, status: 'Accepted', lines }] })
      window.__store.getState().commit((s) => { s.jobs.cedar.qb = { ids: ['e9'] }; s.items.push({ id: 'q-none', name: 'x', type: 'labor', unit: 'EA', price: 0, cost: 0 }) }, undefined, { undo: false })
      await (await import(`/@fs${APP}/src/tileos/features/qbscope.ts`)).qbEstimatesAll(true)
    }, APP)
    await p.waitForTimeout(200)
    await openWin(p, { t: 'qbest', id: 'e9' }); await p.waitForTimeout(250)
    const t = (sel) => p.locator(sel).allInnerTexts().then((x) => x.map((y) => y.replace(/\s+/g, ' ').trim()))
    is(T('the floors, as they’re written'), await t('[data-qb-est-floor] > span:first-child'), ['1ST FLOOR', 'U/S']); is(T('…with what each comes to'), await t('[data-qb-est-floor-sum]'), ['$309', '$5,664'])
    is(T('each room its own section, as it’s written'), (await t('[data-qb-est-room] > span:first-child')), ["POWDER ROOM (w3.25LF) 4' - wall tile only", 'LAUNDRY', "TUB BATHROOM #1 (8.25x10 -26 -2doors) 8' ceiling - half tiled", "TUB BATHROOM #2 (7x7.5 -f5sqft) 8' ceiling - half tiled", "MASTER TUB BATHROOM (10x8 sf3x3.75) 8' ceiling - half tiled"])
    const per = await p.locator('[data-qb-est-section]').evaluateAll((x) => x.map((e) => [e.getAttribute('data-qb-est-section'), e.querySelectorAll('[data-qb-est-line]').length]))
    is(T('laundry has only its own line'), per, [['POWDER ROOM', 1], ['LAUNDRY', 1], ['TUB BATHROOM #1', 3], ['TUB BATHROOM #2', 3], ['MASTER TUB BATHROOM', 5]])
    is(T('a note stays a note, in its place'), (await t('[data-qb-est-line]')).at(-1), 'Tile supplied by others')
    is(T('no errors'), p.errs, [])
    await shot(p, `read-${size}-1`); if (size === 'desk') { await p.evaluate(() => { const x = document.querySelector('[data-qb-est-section="LAUNDRY"]'); x.scrollIntoView({ block: 'start' }) }); await p.waitForTimeout(150); await shot(p, `read-${size}-2`) }
    /* the PO */
    const po = await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/poest.ts`), f = await import(`/@fs${APP}/src/tileos/features/flows2.ts`), s = window.__store.getState(); const x = m.poFromEstimates(s, 'cedar', (id) => (s.rules.crewRates.philip[id] || 0)); return { rooms: [...new Set(x.lines.map((l) => l.room))], n: x.lines.length, old: f.lineKey({ item: 'Wall Tile Install', itemId: 'q-wall', qty: '', amount: 0, room: 'Powder room' }) === f.lineKey(x.lines[0]) } }, APP)
    is(T('the PO’s areas are the estimate’s rooms'), po, { rooms: ["POWDER ROOM (w3.25LF) 4' - wall tile only", 'LAUNDRY', "TUB BATHROOM #1(8.25x10 -26 -2doors) 8' ceiling - half tiled", "TUB BATHROOM #2 (7x7.5 -f5sqft) 8' ceiling - half tiled", "MASTER TUB BATHROOM (10x8 sf3x3.75) 8' ceiling - half tiled"], n: 12, old: true })
    is(T('in the list, its rooms in a few words'), await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/qbestlist.tsx`), q = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`); return m.qbWhat(q.qbEstimatesCached().find((x) => x.id === 'e9')) }, APP), 'Powder room, Laundry, Tub bathroom #1 and 2 more')
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    await openWin(p, { t: 'assign', jobId: 'cedar' }); await p.waitForTimeout(400); await shot(p, `read-${size}-po`)
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
