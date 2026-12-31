/* the Schedule's pictures, with jobs like his: many going, some coming, many with no date */
const { start, open, st, shot } = require('./lib.cjs')
const seedSched = (p) => p.evaluate(() => {
  const S = window.__store
  S.getState().commit((s) => {
    const like = JSON.parse(JSON.stringify(Object.values(s.jobs).find((j) => j.stage === 'installation')))
    Object.keys(s.jobs).forEach((k) => { if (['installation', 'awarded', 'setup', 'verification', 'ready', 'scheduled', 'punch'].includes(s.jobs[k].stage)) delete s.jobs[k] }); s.bookings = []; s.ready = []
    const add = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }, T = '2026-12-28', md = (i) => ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+i.slice(5, 7) - 1] + ' ' + +i.slice(8)
    const J = (id, name, stage, crew, o = {}) => { s.jobs[id] = { ...like, id, name, address: name + ', Lakewood, NJ', client: 'Sample Homes', stage, crew, pct: o.pct ?? 0, hold: o.hold ? { reason: o.hold, since: 'Dec 21' } : undefined, dates: { ...(o.start ? { start: md(add(T, o.start)) } : {}), ...(o.end != null ? { finish: md(add(T, o.end)) } : {}) }, stageDates: {}, kind: undefined, issues: [], keyDate: undefined }; s.prep[id] = { ...(crew ? { installer: crew } : {}), ...(o.at != null ? { targetISO: add(T, o.at), target: md(add(T, o.at)) } : {}) }; if (o.book) s.bookings.push({ id: 'b' + id, jobId: id, crew, start: add(T, o.book[0]), end: add(T, o.book[1]), status: o.pending ? 'pending' : 'on', workers: 2, label: 'Install' }) }
    J('g1', '48 Harbor Lane', 'installation', 'philip', { pct: 60, start: -24, end: 9 }); J('g2', '7 Willow Court', 'installation', 'leo', { pct: 35, start: -14 }); J('g3', '15 Rose Park Crescent', 'installation', 'philip', { pct: 80, start: -40 }); J('g4', '12 Cedar Road', 'installation', 'alex', { pct: 5, start: -3 })
    J('g5', '301 Prospect Street', 'installation', 'walter', { pct: 45, start: -20, end: -4 }); J('g6', '9 Birch Hollow', 'installation', 'leo', {}); J('g7', '66 Oak Street, units 1 to 4', 'installation', 'philip', { pct: 20, start: -10 }); J('g8', '23 Lantern Way', 'installation', undefined, {})
    J('g9', '88 Beacon Avenue', 'installation', 'caesar', { pct: 50, start: -30, end: 30 }); J('g10', '4 Mill Pond', 'installation', 'philip', { pct: 90, start: -50 })
    J('c1', '19 Garden Terrace', 'scheduled', 'leo', { book: [7, 18] }); J('c2', '402 Maple Ridge', 'ready', 'philip', { at: 14 }); J('c3', '77 Sunset Drive', 'setup', undefined, { at: 21, end: 40 }); J('c4', '5 Hilltop Court', 'scheduled', 'alex', { book: [21, 25], pending: true }); J('c5', '130 River Avenue', 'setup', 'walter', { at: 45, end: 80 }); J('c6', '61 Pine Circle', 'ready', 'leo', { at: -6 })
    J('h1', '29 Beaver Hollow', 'installation', 'leo', { pct: 40, start: -30, hold: 'Waiting for material' }); J('h2', '8 Twin Oaks', 'installation', 'philip', { pct: 70, start: -20, hold: 'Until we’re back' })
    ;['3 Aspen Place', '14 Bluebird Lane', '21 Chestnut Street', '36 Dogwood Drive', '40 Elm Court', '52 Forest Avenue', '64 Grove Street', '71 Hickory Lane', '83 Ivy Road', '90 Juniper Way', '102 Kettle Creek', '111 Linden Street'].forEach((n, i) => J('n' + i, n, i % 3 ? 'setup' : 'awarded', [undefined, 'leo', 'philip'][i % 3], {}))
  }, undefined, { undo: false })
})
module.exports = { seedSched }
if (require.main === module) (async () => {
  const b = await start()
  for (const [name, w, h] of (process.env.SIZES || 'big:2576:1388,desk:1536:730,pad:1024:1366,phone').split(',').map((x) => x.split(':'))) {
    const p = await open(b, name === 'phone' ? 'phone' : 'desk', { scale: 1 }); if (w) await p.setViewportSize({ width: +w, height: +h })
    await seedSched(p); await p.evaluate(() => window.__store.getState().go({ page: 'schedule' })); await p.waitForTimeout(700); await shot(p, `sched-${name}-1`)
    if (name !== 'phone') { const x = p.locator('[data-plan-bar=g2]'); if (await x.count()) { await x.click(); await p.waitForTimeout(400); await shot(p, `sched-${name}-2`); await p.keyboard.press('Escape') } } else { await p.click('[data-ahead-row=g2]'); await p.waitForTimeout(500); await shot(p, `sched-${name}-2`); await p.keyboard.press('Escape') }
    await p.waitForTimeout(300); await p.locator('[data-sched-view] button', { hasText: 'Calendar' }).click(); await p.waitForTimeout(500); await shot(p, `sched-${name}-3`)
    console.log(name, p.errs.slice(0, 4)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
