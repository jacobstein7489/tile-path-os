const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size); await seedQb(p)
    const ids = await st(p, (s) => s.ipos.map((x) => [x.id, x.status, x.changes.length, x.lines.length]))
    if (size === 'desk') console.log(JSON.stringify(ids))
    const pick = ids.find((x) => x[1] === 'Accepted' && x[2])[0]
    await openWin(p, { t: 'ipo', id: pick }); await shot(p, `ipo-${size}-out`)
    await p.click('[data-ipo-more]'); await p.waitForTimeout(150); await p.click('[data-ipo-change]'); await p.waitForTimeout(250); await shot(p, `ipo-${size}-change`)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
    /* a few asked, two answered */
    await p.evaluate(() => { const s = window.__store.getState(), L = (r) => [{ item: 'Floor Tile Install', itemId: 'q-floor', n: 210, qty: '210 SF', rate: r, amount: 210 * r, room: 'Main floor' }]; s.commit((x) => { x.asks = [{ id: 'ask-1', ests: ['e2'], jobId: 'willow', date: 'Dec 28', at: new Date().toISOString(), by: 'ys', list: [{ crew: 'leo', lines: L(6.5), answer: { say: 'yes', at: new Date().toISOString() } }, { crew: 'alex', lines: L(7), answer: { say: 'price', at: new Date().toISOString(), lines: L(8), note: 'It needs leveling' } }, { crew: 'philip', lines: L(6), answer: { say: 'no', at: new Date().toISOString(), reason: 'Too far' } }, { crew: 'walter', lines: L(5.5) }] }] }, undefined, { undo: false }) })
    await openWin(p, { t: 'book', jobId: 'willow', ests: ['e2'] }); await shot(p, `ipo-${size}-answers`)
    await p.click('[data-book-quote=alex]:visible'); await p.waitForTimeout(250); await shot(p, `ipo-${size}-answer`)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
    /* the emails in Settings */
    await openWin(p, { t: 'mailwords', k: 'every' }); await p.waitForTimeout(500); await shot(p, `mail-${size}-every`)
    await p.click('[data-mail-style-pick=light]'); await p.click('[data-mail-font-pick=classic]'); await p.waitForTimeout(500); await shot(p, `mail-${size}-every2`)
    await p.click('[data-mail-save]'); await p.waitForTimeout(300)
    await openWin(p, { t: 'mailwords', k: 'ipo' }); await p.waitForTimeout(500); await shot(p, `mail-${size}-ipo`)
    console.log(size, JSON.stringify(await st(p, (s) => s.rules.mailLook)), p.errs.slice(0, 4))
    await p.context().close()
  }
  await b.close()
})()
