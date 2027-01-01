/* An installer's PO, being made and out: picked, priced, changed many at once, sent */
const { start, open, seedQb, openWin, st, is, done, shot, more, paid } = require('./lib.cjs')
const V = (s) => `${s}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const phone = size === 'phone'
    const p = await open(b, size); await seedQb(p)
    const sum = () => p.evaluate(() => document.querySelector('[data-ipo-total]')?.childNodes[0].textContent)
    const cash = (n) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })
    const rates = () => st(p, (s) => s.rules.crewRates.philip)
    const close = async () => { await p.evaluate(() => { document.querySelectorAll('[data-center-pop] button').length && [...document.querySelectorAll('[data-center-pop] button')].pop().click(); window.__store.getState().closeAll() }); await p.waitForTimeout(250) }
    const wide = () => p.evaluate(() => { const m = document.querySelector('[data-po-table]'); let bad = ''; m && m.querySelectorAll('*').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible' && !/^(INPUT|TEXTAREA)$/.test(e.tagName)) bad = e.className }); return document.documentElement.scrollWidth <= innerWidth && !bad })
    /* a box whose number is cut off */
    const cut = () => p.evaluate(() => [...document.querySelectorAll('[data-po-table] input')].filter((i) => i.scrollWidth > i.clientWidth + 1).map((i) => i.value))
    await openWin(p, { t: 'book', jobId: 'harbor' })
    is(`${size}: nobody is picked for you`, await p.locator(V('[data-crew-pick] [aria-checked=true]')).count(), 0)
    is(`${size}: the ones with every price first, the lowest first`, await p.locator(V('[data-book-quote]')).evaluateAll((l) => l.slice(0, 3).map((x) => x.dataset.bookQuote)), ['leo', 'alex', 'walter'])
    await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(200)
    is(`${size}: the picked one is marked, and only he`, await p.locator(V('[data-crew-pick] [aria-checked=true]')).evaluateAll((l) => l.map((x) => [x.dataset.bookQuote, getComputedStyle(x).backgroundColor])), [['philip', 'rgb(247, 244, 237)']])
    is(`${size}: his missing price is asked once`, await p.locator('[data-po-missing-item]').evaluateAll((l) => l.map((x) => x.dataset.poMissingItem)), ['q-niche'])
    is(`${size}: it can’t go with a price missing`, await p.locator('[data-book-send]').isDisabled(), true)
    await p.click('[data-book-find]'); await p.waitForTimeout(400); is(`${size}: Show me goes to it`, await p.evaluate(() => document.activeElement?.hasAttribute('data-po-missing-rate')), true)
    const t0 = 17620
    is(`${size}: the total without it`, await sum(), cash(t0))
    await p.fill('[data-po-missing-rate]', '90'); await p.keyboard.press('Enter'); await p.waitForTimeout(250)
    is(`${size}: typed once, on every line of it`, await sum(), cash(t0 + 7 * 90)); is(`${size}: and it’s his price`, (await rates())['q-niche'], 90)
    is(`${size}: the box is gone`, await p.locator('[data-po-missing]').count(), 0)
    is(`${size}: it says so`, await p.textContent('[data-rate-saved]'), 'Saved. Philip gets $90 for Niche Install from now on.Undo'); await p.click('[data-rate-undo]'); await p.waitForTimeout(200); is(`${size}: undone: no price again`, [(await rates())['q-niche'] ?? null, await sum()], [null, cash(t0)])
    await p.fill('[data-po-missing-rate]', '90'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); await p.click('[data-rate-close]')
    const t1 = t0 + 630
    /* the estimate beside it adds up */
    /* (Jan 1) the estimate is there by area; on every line once it's asked for, and then what isn't on this PO too */
    if (!phone) {
      const side = () => p.evaluate(() => { const n = (t) => Number((t || '0').replace(/[^\d.-]/g, '')); return { areas: [...document.querySelectorAll('[data-po-area-sold]')].reduce((k, x) => k + n(x.textContent), 0), rest: n(document.querySelector('[data-po-rest]')?.lastElementChild?.previousElementSibling?.textContent), lines: [...document.querySelectorAll('[data-po-sold]')].filter((x) => x.textContent).length } })
      const a = await side(); is(`${size}: the estimate is beside each area, not on every line`, [a.areas > 50000, a.lines, a.rest], [true, 0, 0])
      await more(p, '[data-po-beside-flip]'); const c = await side(); is(`${size}: on every line when it’s asked for, and it comes to the estimate`, [Math.abs(c.areas + c.rest - 52020) <= 2, c.lines > 30], [true, true])
      await more(p, '[data-po-beside-flip]'); is(`${size}: and off again`, (await side()).lines, 0)
    }
    /* a rate he has a price for: asked */
    const row1 = p.locator('[data-po-line]').first()
    await row1.locator('[data-po-rate]').fill('7'); await row1.locator('[data-po-rate]').press('Enter'); await row1.locator('[data-po-rate]').blur(); await p.waitForTimeout(250)
    is(`${size}: this line alone`, await sum(), cash(t1 + 27)); is(`${size}: one room paid another way: it asks before it’s his price`, [await p.locator('[data-rate-kept]').getAttribute('data-rate-kept'), (await rates())['q-floor']], ['ask', 6])
    await p.click('[data-rate-once]'); await p.waitForTimeout(150); is(`${size}: only this PO`, [(await rates())['q-floor'], await sum()], [6, cash(t1 + 27)])
    await row1.locator('[data-po-rate]').fill('6'); await row1.locator('[data-po-rate]').blur(); await p.waitForTimeout(200); is(`${size}: back to his price: nothing to ask`, [await p.locator('[data-rate-kept]').count(), await sum()], [0, cash(t1)])
    /* many at once: all floors to $5.50 (not the shower's) */
    await more(p, '[data-po-bulk-open]'); await p.waitForTimeout(150); await p.fill('[data-bulk-value]', '5.5'); await p.waitForTimeout(200)
    const floors = [27, 126, 43, 40, 48, 42, 80, 63, 396, 48, 120, 35], t2 = t1 + floors.reduce((n, f) => n + f * 5.5 - f * 6, 0)
    is(`${size}: seen before it’s kept`, [await p.textContent('[data-bulk-after]'), await sum(), await p.locator('[data-po-hot]').count(), await p.textContent('[data-bulk-apply]')], [cash(t2), cash(t2) + '.00', floors.length, `Change ${floors.length} lines`])
    is(`${size}: a number being tried isn’t kept`, await st(p, (s) => Object.keys(s.jobs.harbor.qb.work || {}).length), 0)
    is(`${size}: it can’t be sent half way`, await p.locator('[data-book-send]').isDisabled(), true)
    await p.click('[data-bulk-apply]'); await p.waitForTimeout(250); is(`${size}: kept, every one with its cents`, await sum(), cash(t2) + '.00'); is(`${size}: all of his floors: it’s his price, and it says so`, [await p.locator('[data-rate-ask]').count(), (await p.textContent('[data-rate-saved]')).replace(/Only.*/, ''), (await rates())['q-floor']], [0, 'Saved. Philip gets $5.50 for Floor Tile Install from now on.', 5.5])
    await p.click('[data-rate-undo]'); await p.waitForTimeout(200); is(`${size}: undone: the lines and his price`, [await sum(), (await rates())['q-floor']], [cash(t1), 6])
    /* a tenth of the walls' square feet off */
    await more(p, '[data-po-bulk-open]'); await p.waitForTimeout(100)
    await p.click('[data-bulk-what] button'); await p.waitForTimeout(150); await p.click('[role=option]:has-text("All wall tile")'); await p.waitForTimeout(100)
    await p.click('[data-bulk-how] button'); await p.waitForTimeout(150); await p.click('[role=option]:has-text("Lower the square feet by")'); await p.waitForTimeout(100)
    await p.fill('[data-bulk-value]', '10'); await p.waitForTimeout(200)
    const says = await p.textContent('[data-bulk-say]'); is(`${size}: how much comes off is said`, says, (t) => /89 SF off/.test(t) && /\$712 less|\$71[0-4] less/.test(t))
    await p.click('[data-bulk-close]'); await p.waitForTimeout(150); is(`${size}: closed: nothing changed`, await sum(), cash(t1))
    /* a line and an area deleted: asked first */
    const n0 = await p.locator('[data-po-line]').count()
    await row1.locator('[data-po-off]').click(); await p.waitForTimeout(150); is(`${size}: a delete asks`, await p.locator('[data-sure]').count(), 1); await p.click('[data-sure-no]'); await p.waitForTimeout(100); is(`${size}: Cancel keeps it`, await p.locator('[data-po-line]').count(), n0)
    await row1.locator('[data-po-off]').click(); await p.waitForTimeout(120); await p.click('[data-sure-yes]'); await p.waitForTimeout(200); is(`${size}: Delete takes it off`, [await p.locator('[data-po-line]').count(), await sum()], [n0 - 1, cash(t1 - 162)])
    is(`${size}: it’s under “Not on this PO”, to put back`, await p.locator('[data-book-back]').count(), 1); await p.click('[data-book-back]'); await p.waitForTimeout(200); is(`${size}: back`, await sum(), cash(t1))
    await p.locator('[data-po-area-more]').nth(1).click(); await p.waitForTimeout(150); await p.click('[data-po-area-delete]'); await p.waitForTimeout(150); await p.click('[data-sure-yes]'); await p.waitForTimeout(200)
    is(`${size}: an area deleted`, await sum(), cash(t1 - (126 * 6 + 312 * 8 + 28 * 15 + 350 + 180 + 96)))
    await p.evaluate(() => 0); await st(p, (s) => { s.commit((x) => { delete x.jobs.harbor.qb.work }, undefined, { undo: false }) }); await close(); await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(200); is(`${size}: all of it again`, await sum(), cash(t1))
    /* added by hand, in its area; his pay typed */
    await p.locator('[data-po-area-more]').first().click(); await p.waitForTimeout(150); await p.click('[data-po-area-add]'); await p.waitForTimeout(200)
    const added = p.locator('[data-po-area]').first().locator('[data-po-line]').last(); await added.locator('[data-po-work]').fill('Heated floor mat'); await added.locator('[data-po-work]').blur(); await p.waitForTimeout(150)
    const again = p.locator('[data-po-line]').filter({ has: p.locator('textarea', { hasText: 'Heated floor mat' }) }); await again.locator('[data-po-pay]').fill('200'); await again.locator('[data-po-pay]').blur(); await p.waitForTimeout(200); is(`${size}: a line of your own`, await sum(), cash(t1 + 200))
    is(`${size}: nothing runs off the side`, await wide(), true); is(`${size}: no number is cut`, await cut(), [])
    /* saved as a draft: the same when it’s opened again */
    if (phone) { await p.click('[data-po-more]'); await p.waitForTimeout(200) } await p.click(V('[data-book-draft]')); await p.waitForTimeout(300); await close()
    const id = await st(p, (s) => s.ipos.find((x) => x.jobId === 'harbor').id)
    await openWin(p, { t: 'ipo', id }); is(`${size}: a draft opens where it was`, [await sum(), await p.locator('[data-book-saved]').count()], [cash(t1 + 200), 1]); if (!phone) { is(`${size}: no list of installers on it`, await p.locator(V('[data-crew-pick]')).count(), 0); await p.click('[data-book-change]'); await p.waitForTimeout(200); is(`${size}: a tap on his name has them`, await p.locator(V('[data-crew-pick] [aria-checked=true]')).evaluateAll((l) => l.map((x) => x.dataset.bookQuote)), ['philip']); await p.click('[data-book-change]'); await p.waitForTimeout(150) }
    /* David first */
    is(`${size}: both ways to send are on the draft`, [await p.textContent('[data-book-check]'), await p.textContent('[data-book-send]'), await p.locator('[data-book-kept]').count()], ['Send to David', 'Send to Philip', 1]); is(`${size}: his pay is in sight, once`, [await paid(p), await p.evaluate(() => [...document.querySelectorAll('[data-ipo-total], [data-ipo-pay]')].filter((e) => e.getClientRects().length).length)], [[cash(t1 + 200), '35%'], 1])
    await p.click('[data-book-check]'); await p.waitForTimeout(350); is(`${size}: asked before it goes`, await p.textContent(V('[data-sendpo-total]')), 'Philip, ' + cash(t1 + 200))
    is(`${size}: no way to reach him: it can’t go`, await p.locator('[data-sendpo-go]').isDisabled(), true)
    await p.fill('[data-sendpo-way=wa]:visible input', '732555019'); is(`${size}: half a number can’t go`, await p.locator('[data-sendpo-go]').isDisabled(), true)
    await p.fill('[data-sendpo-way=wa]:visible input', '7325550199'); await p.waitForTimeout(100); is(`${size}: says who it goes to`, await p.textContent('[data-sendpo-go]'), 'Send to David')
    await p.click('[data-sendpo-way=mail]:visible button[role=switch]'); await p.waitForTimeout(100)
    await p.click('[data-sendpo-go]'); await p.waitForTimeout(400)
    is(`${size}: with David, his number kept, no email`, await st(p, (s) => { const x = s.ipos.find((y) => y.jobId === 'harbor'); return [x.status, x.check?.who, s.rules.poCheck.phone, s.rules.poCheck.noMail, x.lines.length] }), ['Draft', 'David', '(732) 555-0199', true, 39])
    await close(); await openWin(p, { t: 'ipo', id }); is(`${size}: it says where it is`, [await p.textContent(V('[data-ipo-status]')), await p.locator('[data-ipo-nowait]').count()], ['With David', 1])
    is(`${size}: many areas start closed`, await p.locator('[data-po-line]').count(), 0)
    /* the one it waits for is the one looking */
    await st(p, (s) => { s.commit((x) => { const me = 'ys'; const y = x.ipos.find((z) => z.jobId === 'harbor'); y.check.key = me; y.check.who = 'Yanky' }, undefined, { undo: false }) }); await p.waitForTimeout(150)
    is(`${size}: he approves it right there`, await p.textContent('[data-ipo-approve]'), 'Approve and send to Philip'); await p.click('[data-ipo-approve]'); await p.waitForTimeout(400)
    is(`${size}: sent`, await st(p, (s) => { const x = s.ipos.find((y) => y.jobId === 'harbor'); return [x.status, !!x.check, s.prep.harbor.installer] }), ['Sent', false, 'philip'])
    /* out: changed, as the next revision */
    await close(); await openWin(p, { t: 'ipo', id }); await p.click('[data-ipo-more]'); await p.waitForTimeout(150); await p.click('[data-ipo-change]'); await p.waitForTimeout(200)
    await more(p, '[data-po-bulk-open]'); await p.waitForTimeout(100); await p.fill('[data-bulk-value]', '5'); await p.waitForTimeout(150); await p.click('[data-bulk-apply]'); await p.waitForTimeout(200)
    is(`${size}: his price from now on`, (await rates())['q-floor'], 5)
    await p.click('[data-ipo-send-change]'); await p.waitForTimeout(300); is(`${size}: what he gets is shown first`, await p.locator('[data-send-po=him]:visible').count(), 1)
    await p.fill('[data-sendpo-way=wa]:visible input', '7325550142').catch(() => 0); await p.click('[data-sendpo-go]'); await p.waitForTimeout(400)
    is(`${size}: the next revision`, await st(p, (s) => { const x = s.ipos.find((y) => y.jobId === 'harbor'); return [x.status, x.rev, x.lines.filter((l) => l.itemId === 'q-floor').every((l) => l.rate === 5)] }), ['Sent', 2, true])
    is(`${size}: no errors`, p.errs, [])
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
