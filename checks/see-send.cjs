const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 2 }); await seedQb(p)
    await p.evaluate(() => { const s = window.__store.getState(); s.commit((x) => { x.rules.crewRates.philip['q-niche'] = 100; x.rules.crewRates.philip['q-saddle'] = 25; x.rules.poCheck = { name: 'David', phone: '(732) 555-0199', email: 'david@example.com' } }, undefined, { undo: false }) })
    await openWin(p, { t: 'book', jobId: 'harbor', crew: 'philip', ests: ['e1'] }); await shot(p, `send-${size}-1`)
    await p.evaluate(() => { const sc = [...document.querySelectorAll('.scroll-soft')].filter((e) => e.scrollHeight > e.clientHeight + 50).pop(); if (sc) sc.scrollTop = 420 }); await p.waitForTimeout(150); await shot(p, `send-${size}-scrolled`); await p.evaluate(() => { document.querySelectorAll('.scroll-soft').forEach((e) => { e.scrollTop = 0 }) })
    await p.click('[data-book-check]:visible'); await p.waitForTimeout(900); await shot(p, `send-${size}-david`)
    await p.click('[data-tab=wa]:visible'); await p.waitForTimeout(250); await shot(p, `send-${size}-david-wa`)
    await p.click('[data-tab=mail]:visible'); await p.waitForTimeout(600); await shot(p, `send-${size}-david-mail`)
    await p.click('[data-tab=page]:visible'); await p.click('[data-send-to=him]:visible'); await p.waitForTimeout(700); await shot(p, `send-${size}-him`)
    await p.keyboard.press('Escape'); await p.waitForTimeout(300)
    /* a few asked */
    await p.evaluate(() => { const s = window.__store.getState(); s.commit((x) => { ['leo', 'philip'].forEach((k) => { const m = x.team.find((y) => y.key === k); if (m) { m.phone = '(732) 555-01' + (k === 'leo' ? '43' : '42'); m.email = k + '@example.com' } }) }, undefined, { undo: false }); s.closeAll() }); await p.waitForTimeout(250); await openWin(p, { t: 'book', jobId: 'harbor', ests: ['e1'] })
    await p.click('[data-tab=few]:visible'); await p.waitForTimeout(200); await p.click('[data-book-quote=leo]:visible'); await p.waitForTimeout(200); await p.click('[data-book-quote=philip]:visible'); await p.waitForTimeout(250); await shot(p, `send-${size}-few`); await p.click('[data-po-preview]:visible'); await p.waitForTimeout(700); await shot(p, `send-${size}-ask`)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    const id = await st(p, (s) => (s.ipos.find((x) => x.status === 'Accepted') || {}).id); await openWin(p, { t: 'ipo', id }); await shot(p, `send-${size}-out`); await p.click('[data-po-preview]:visible'); await p.waitForTimeout(700); await shot(p, `send-${size}-look`)
    console.log(size, p.errs.slice(0, 4)); await p.context().close()
  }
  await b.close()
})()
