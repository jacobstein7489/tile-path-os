/* pictures: each report with a made-up QuickBooks in it, on a computer and a phone */
const { start, open, seedQb, st, shot } = require('./lib.cjs')
const seedBooks = (p) => p.evaluate(() => {
  const S = window.__store, R = window.__REAL, T = '2026-12-28', add = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
  let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return Math.round(a + (seed / 2147483647) * (b - a)) }
  const B = ['Maple Ridge Homes', 'Sample Client', 'Oak & Pine', 'Harborview Builders', 'Stone Gate Development', 'Cedar Hill Group', 'Lakeshore Homes', 'Blue Door Construction', 'Northfield Custom Homes'], customers = [], invoices = [], payments = [], estimates = [], bills = [], billed = []
  B.forEach((name, i) => customers.push({ id: 'b' + i, name }))
  const jobs = Object.values(S.getState().jobs).filter((j) => j.stage !== 'estimating').slice(0, 14)
  jobs.forEach((j, i) => { const b = i % B.length, id = 'j' + i; customers.push({ id, name: j.name, parentId: 'b' + b }); const full = `${B[b]}:${j.name}`, worth = rnd(18, 140) * 1000
    for (let k = 0; k < rnd(1, 5); k++) { const date = add(T, -rnd(5, 420)), total = Math.round(worth / rnd(3, 6)), open = rnd(0, 9) > 6 ? total : 0; invoices.push({ id: `i${i}${k}`, doc: String(4000 + i * 10 + k), customerId: id, customer: full, date, due: add(date, 30), total, balance: open }); billed.push({ customerId: id, customer: full, date, total, balance: open }); if (!open) payments.push({ id: `p${i}${k}`, customerId: id, customer: full, date: add(date, rnd(10, 60)), total }) }
    for (let k = 0; k < rnd(1, 4); k++) { const total = Math.round(worth * rnd(8, 18) / 100); bills.push({ id: `b${i}${k}`, kind: 'Bill', vendorId: k % 2 ? 'v2' : 'v1', vendor: k % 2 ? 'Daltile' : 'Philip', date: add(T, -rnd(5, 400)), total, lines: [{ desc: 'Work', amount: total, customer: full, customerId: id }] }) } })
  for (let i = 0; i < 60; i++) { const b = i % B.length; estimates.push({ id: 'e' + (100 + i), doc: String(2100 + i), customerId: 'b' + b, customer: `${B[b]}:${10 + i} Sample Street`, date: add(T, -rnd(2, 400)), total: rnd(6, 90) * 1000, status: ['Accepted', 'Accepted', 'Pending', 'Rejected', 'Closed'][i % 5] }) }
  Object.assign(R.qb, { sales: async () => ({ ok: true, since: '2024-12-28', invoices, payments, estimates, customers }), bills: async () => ({ ok: true, since: '2023-12-28', vendors: [{ id: 'v1', name: 'Philip' }, { id: 'v2', name: 'Daltile' }], bills, invoices: billed }) })
  S.getState().commit((s) => { jobs.forEach((j, i) => { s.jobs[j.id].qb = { ...(s.jobs[j.id].qb || {}), contract: 'j' + i } }); s.rules.qbVendors = { v1: 'philip' } }, undefined, { undo: false })
})
module.exports = { seedBooks }
if (require.main === module) (async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 1 }); await seedQb(p); await seedBooks(p)
    for (const n of (process.env.R || 'profit,billed,owed,winrate,commissions,crews').split(',')) { await p.evaluate((n) => window.__store.getState().go({ page: 'profit', id: n }), n); await p.waitForTimeout(1100); await shot(p, `repeach-${size}-${n}`) }
    console.log(size, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(1) })
