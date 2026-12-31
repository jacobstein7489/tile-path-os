const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size); await seedQb(p)
    await openWin(p, { t: 'book', jobId: 'harbor' })
    await p.click('[data-book-quote=philip]:visible'); await p.waitForTimeout(200)
    /* his missing price, typed once */
    await p.fill('[data-po-missing-rate]', '90'); await p.keyboard.press('Enter'); await p.waitForTimeout(300)
    await shot(p, `po-${size}-3-saved`)
    /* many at once */
    await p.click('[data-po-bulk-open]'); await p.waitForTimeout(200); await shot(p, `po-${size}-4-bulk`)
    await p.fill('[data-bulk-value]', '5.5'); await p.waitForTimeout(250); await shot(p, `po-${size}-5-bulk`)
    await p.click('[data-bulk-apply]'); await p.waitForTimeout(300); await shot(p, `po-${size}-6-applied`)
    await p.locator('[data-rate-only]').click({ timeout: 2000 }).catch(() => 0); await p.waitForTimeout(150)
    await p.click('[data-book-send]'); await p.waitForTimeout(500); await shot(p, `po-${size}-7-send`)
    console.log(size, JSON.stringify(await st(p, (s) => s.rules.crewRates.philip)), p.errs.slice(0, 5))
    await p.context().close()
  }
  await b.close()
})()
