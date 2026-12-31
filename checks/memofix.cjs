/* the made-up house, with memos on its estimate the way an estimator writes them: QuickBooks' own words, and his in capitals after them */
const { seedQb, APP } = require('./lib.cjs')
async function seedMemo(p) {
  await seedQb(p)
  await p.evaluate(async (APP) => {
    const R = window.__REAL, was = R.qb.estimates, r = await was()
    const list = JSON.parse(JSON.stringify(r.estimates)), e = list.find((x) => x.id === 'e1'), out = []
    const N = (desc, item) => ({ desc, amount: 0, ...(item ? { item, qty: 1 } : {}) })
    let room = ''
    e.lines.forEach((l) => {
      if (l.item === '-') { room = l.desc.split(' (')[0]; out.push(l); if (/MASTER/.test(room)) out.push(N('MARBLE', '-')); return }
      const is = (rm, it) => room.startsWith(rm) && l.item === it
      if (is('POWDER', 'Floor Tile Install')) l.desc = 'Install Floor Tile FT02 4X4" CEMENT'
      else if (is('POWDER', 'Wall Tile Install')) l.desc = 'Install Wall Tile WT05 3X9" BRICKED'
      else if (is('MASTER', 'Floor Tile Install')) l.desc = 'Install Floor Tile 12X24'
      else if (is('MASTER', 'Wall Tile Install')) { out.push({ ...l, qty: 112, amount: 112 * 22, desc: 'Install Wall Tile 18X48 TUB BACK WALL' }); l.qty = 200; l.amount = 200 * 22; l.desc = 'Install Wall Tile 12X24 REST OF WALLS' }
      else if (is('GIRLS', 'Floor Tile Install')) l.desc = 'Install Floor Tile\nMarble herringbone 2x8'
      else if (is('GIRLS', 'Metal Edge Install')) l.desc = 'Install metal edge (OPTIONAL) @ 95 PER BATHROOM'
      else if (l.item === 'Floor Tile Install') l.desc = 'Install Floor Tile 24X24'
      else if (l.item === 'Wall Tile Install') l.desc = 'Install Wall Tile 12X24'
      out.push(l)
      if (is('BOYS', 'Wall Tile Install')) out.push(N('Client wants epoxy grout here'))
    })
    e.lines = out; e.memo = 'Thank you for your business. The marble comes from the client.'
    R.qb.estimates = async () => ({ ok: true, estimates: list })
    await (await import(`/@fs${APP}/src/tileos/features/qbscope.ts`)).qbEstimatesAll(true)
  }, APP)
  await p.waitForTimeout(200)
}
module.exports = { seedMemo }
