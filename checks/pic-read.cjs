/* the picture he gets of an opened estimate */
const { start, open, seedQb, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk']) {
    const p = await open(b, size, { scale: 2 }), T = (w) => `${size}: ${w}`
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
    const crop = async (name) => { const r = await p.locator('[role="dialog"]').last().boundingBox(); await p.screenshot({ path: `${__dirname}/../pics/${name}.png`, clip: { x: r.x - 14, y: r.y - 14, width: r.width + 28, height: r.height + 28 } }) }
    await p.evaluate(() => { const x = document.querySelector('[data-qb-est-section="LAUNDRY"]'); x.scrollIntoView({ block: 'start' }) }); await p.waitForTimeout(200); await crop('pic-read')
  }
  await b.close(); process.exit(0)
})().catch((e) => { console.error(e); process.exit(2) })
