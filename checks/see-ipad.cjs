/* the green windows on a tablet, held up: the green is on top there, so the lines have room */
const { start, open, seedQb, openWin, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start(), p = await open(b, 'ipad', { scale: 1 }); await seedQb(p)
  const ids = await st(p, (s) => ({ ipo: s.ipos.find((x) => x.status === 'Accepted')?.id, po: s.pos.find((x) => x.status !== 'draft')?.id, crew: 'leo' }))
  const all = [['ipo', { t: 'ipo', id: ids.ipo }], ['po', { t: 'po', id: ids.po }], ['book', { t: 'book', jobId: 'harbor', crew: 'philip' }], ['est', { t: 'qbest', id: 'e1' }], ['pay', { t: 'pay', crew: 'leo', week: await p.evaluate(() => 0) }], ['route', { t: 'route' }], ['sendday', { t: 'sendday' }]]
  for (const [n, w] of all) { await st(p, (s) => s.closeAll()); await p.waitForTimeout(200); await openWin(p, w).catch(() => 0); await p.waitForTimeout(500); await shot(p, `ipad-${n}`); console.log(n, await st(p, (s) => s.modals.length), await p.locator('[data-po-top]:visible').count()) }
  await b.close()
})().catch((e) => { console.log(String(e).slice(0, 500)); process.exit(1) })
