const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size); await seedQb(p)
    /* two estimates */
    await openWin(p, { t: 'book', jobId: 'willow' }); await p.click('[data-book-quote=alex]:visible'); await p.waitForTimeout(250); await shot(p, `po-${size}-a-two`)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
    /* ask a few */
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click('[data-tab=few]:visible'); await p.click('[data-book-quote=leo]:visible'); await p.click('[data-book-quote=alex]:visible'); await p.waitForTimeout(300); await shot(p, `po-${size}-b-few`)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
    /* saved, then opened again; sent to David; the PO that's out */
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click('[data-book-quote=leo]:visible'); await p.click('[data-po-more]:visible'); await p.waitForTimeout(150); await p.locator('[data-book-draft]:visible').last().click(); await p.waitForTimeout(400)
    const id = await st(p, (s) => s.ipos.find((x) => x.jobId === 'harbor').id)
    await openWin(p, { t: 'ipo', id }); await shot(p, `po-${size}-c-draft`)
    await p.click('[data-book-send]'); await p.waitForTimeout(300)
    await p.click('[data-check-first] button[role=switch]'); await p.waitForTimeout(200)
    await p.fill('[data-sendpo-way=wa] input', '7325550199'); await p.waitForTimeout(150); await shot(p, `po-${size}-d-send`)
    await p.click('[data-sendpo-see]'); await p.waitForTimeout(700); await p.evaluate(() => document.querySelector('[data-sendpo-page]')?.scrollIntoView({ block: 'end' })); await p.waitForTimeout(200); await shot(p, `po-${size}-e-page`)
    await p.click('[data-sendpo-go]'); await p.waitForTimeout(500); await shot(p, `po-${size}-f-after`)
    await p.evaluate(() => [...document.querySelectorAll('[data-center-pop] button')].pop()?.click())
    await openWin(p, { t: 'ipo', id }); await shot(p, `po-${size}-g-with`)
    console.log(size, id, JSON.stringify(await st(p, (s) => [s.rules.poCheck, s.ipos.find((x) => x.jobId === 'harbor').check])), p.errs.slice(0, 5))
    await p.context().close()
  }
  await b.close()
})()
