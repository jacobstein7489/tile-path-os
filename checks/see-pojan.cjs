/* pictures of the purchase orders: the list, and the window of a draft, its preview, one that's out, one he took, one he turned down */
const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
const TAG = process.env.TAG || 'was'
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size, { scale: 2 }); await seedQb(p)
    await p.evaluate(() => {
      const S = window.__store, mk = (id, jobId, crew, status, lines, more = {}) => ({ id, jobId, crew, status, date: 'Dec 28', lines, changes: [], log: [{ date: 'Dec 28', who: 'ys', text: 'Created' }, ...(status === 'Draft' ? [] : [{ date: 'Dec 28', who: 'ys', text: 'Sent to ' + crew }])], ests: ['e1'], ...more })
      const L = (room, item, itemId, n, unit, rate) => ({ room, item, itemId, n, qty: `${n} ${unit}`, rate, amount: Math.round(n * rate * 100) / 100 })
      const lines = [L('Powder Bathroom #1', 'Floor Tile Install', 'q-floor', 27, 'SF', 6), L('Powder Bathroom #1', 'Wall Tile Install', 'q-wall', 148, 'SF', 8), L('Powder Bathroom #1', 'Niche', 'q-niche', 1, 'EA', 100), L('Master Bathroom', 'Floor Tile Install', 'q-floor', 126, 'SF', 6), L('Master Bathroom', 'Wall Tile Install', 'q-wall', 312, 'SF', 8), L('Master Bathroom', 'Shower Floor Install', 'q-sfloor', 28, 'SF', 15), L('Master Bathroom', 'Shower Pan Install', 'q-pan', 1, 'EA', 350), L('Kitchen', 'Floor Tile Install', 'q-floor', 396, 'SF', 6), L('Kitchen', 'Backsplash Install', 'q-splash', 54, 'SF', 14)]
      S.getState().commit((s) => {
        s.ipos = [
          mk('PO-9101', 'harbor', 'philip', 'Draft', lines),
          mk('PO-9102', 'willow', 'leo', 'Sent', lines.slice(0, 3), { ests: ['e2'], seen: { rev: 1, at: '2026-12-28T15:00:00Z' }, by: ['email'] }),
          mk('PO-9103', 'cedar', 'alex', 'Accepted', lines.slice(3, 7), { ests: [], qb: { id: '77', doc: 'PO-9103', key: 'x', v: 3 } }),
          mk('PO-9104', 'willow', 'philip', 'Rejected', lines.slice(0, 5), { ests: ['e2'], reason: 'The price is too low. Call me', log: [{ date: 'Dec 27', who: 'ys', text: 'Created' }, { date: 'Dec 27', who: 'ys', text: 'Sent to Philip' }, { date: 'Dec 28', who: 'philip', text: 'Rejected · The price is too low. Call me' }] }),
          ...s.ipos.slice(0, 4),
        ]
      }, undefined, { undo: false })
    })
    await p.evaluate(() => window.__store.getState().go({ page: 'pos' })); await p.waitForTimeout(500); await shot(p, `poj-${TAG}-${size}-list`)
    await p.evaluate(() => window.__store.getState().go({ page: 'pos', tab: 'installer' })); await p.waitForTimeout(400); await shot(p, `poj-${TAG}-${size}-list2`)
    for (const [id, n] of [['PO-9101', 'draft'], ['PO-9102', 'sent'], ['PO-9103', 'accepted'], ['PO-9104', 'no']]) {
      await openWin(p, { t: 'ipo', id }); await p.waitForTimeout(600); await shot(p, `poj-${TAG}-${size}-${n}`)
      const prev = await p.$('[data-po-preview]:visible'); if (prev && n === 'draft') { await prev.click(); await p.waitForTimeout(500); await shot(p, `poj-${TAG}-${size}-${n}-preview`) }
      await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    }
    console.log(size, p.errs.slice(0, 4))
    await p.context().close()
  }
  await b.close()
})()
