/* (Dec 29, 10:34, Jacob: "he should see the same thing that I do, right? … edit it with a click of a button, and beautiful … see the
   ratio as you adjust things") David's page: the estimate beside every price, every number a box, many at once, the total and
   the percent in sight the whole time; and what he sends comes out as he left it */
const { start, open, seedQb, is, done } = require('./lib.cjs')
const V = (s) => `${s}:visible`
;(async () => {
  const b = await start()
  const p = await open(b, 'desk'); await seedQb(p)
  const got = await p.evaluate(async (APP) => {
    const m = (x) => import(`/@fs${APP}/src/${x}`)
    const pg = await m('lib/checkpage.ts'), est = await m('tileos/features/poest.ts'), pc = await m('tileos/features/pocheck.ts')
    const s = window.__store.getState()
    const L = est.poFromEstimates(s, 'harbor', (id) => ({ ...s.rules.crewRates.philip, 'q-niche': 100 })[id] || 0, undefined, ['e1']).lines
    const f = pc.checkFacts(s, { jobId: 'harbor', lines: L, ests: ['e1'] })
    const at = { job: '48 Harbor Lane', address: '48 Harbor Lane, Lakewood, NJ 08701', start: 'Jan 18', name: 'David', to: 'Philip', from: 'Yanky', id: 'PO-1053', lines: L }
    return { L, f, html: pg.renderCheck({ ...at, ...f }), bare: pg.renderCheck({ ...at, lines: L.map((l, i) => (i === 5 ? { ...l, amount: 0, rate: undefined } : l)), ...f }), small: pg.renderCheck({ ...at, lines: L.slice(0, 4), sold: 4280, limit: 50, est: { lines: f.est.lines.slice(0, 4) } }), none: pg.renderCheck({ ...at }), said: pg.renderCheck({ ...at, ...f, said: { ok: true, day: 'Dec 29', changed: ['Wall Tile Install, Master bathroom: $8 → $7.50'] } }), also: pg.renderCheck({ ...at, ...f, also: { sum: 10000, who: 'Leo' } }) }
  }, process.env.APP)
  const total = got.L.reduce((n, l) => n + l.amount, 0), cash = (n) => '$' + n.toLocaleString('en-US'), dir = __dirname + '/../pics/'
  is('the estimate comes with it, line by line', [got.f.sold, got.f.limit, got.f.est.lines.length === got.L.length, got.f.est.lines.reduce((n, x) => n + x, 0) > 50000], [52020, 50, true, true])
  /* what the page sends, back as the PO's lines (what the server does with it) */
  const sent = async (q) => { const f = await q.evaluate(() => { const d = new FormData(document.getElementById('f')), o = {}; for (const k of ['k', 'item', 'qty', 'rate', 'pay']) o[k] = d.getAll(k); return o }); return p.evaluate(async ({ APP, L, f }) => { const m = await import(`/@fs${APP}/src/lib/poline.ts`); const n = m.linesFrom(L, f); return { total: m.sumOf(n), n: n.length, changed: m.changesOf(L, n) } }, { APP: process.env.APP, L: got.L, f }) }
  for (const size of ['phone', 'desk', 'ipad']) {
    const phone = size !== 'desk'
    const c = await b.newContext({ viewport: size === 'phone' ? { width: 390, height: 844 } : size === 'ipad' ? { width: 820, height: 1180 } : { width: 1536, height: 730 }, deviceScaleFactor: 2, isMobile: size === 'phone', hasTouch: size === 'phone' })
    const q = await c.newPage(); const errs = []; q.on('pageerror', (e) => errs.push(String(e)))
    const shot = (n) => q.screenshot({ path: `${dir}david-${size}-${n}.png` })
    const sum = () => q.evaluate(() => ({ top: document.querySelector('.hd [data-total]').textContent, foot: document.querySelector('.tb [data-total]').textContent, pct: [...document.querySelectorAll('[data-pct]')].map((e) => e.textContent).join(), over: document.querySelectorAll('.tb .ov').length }))
    await q.setContent(got.html); await q.waitForTimeout(150); await shot('0')
    is(`${size}: the total and the percent are in sight before anything`, await sum(), { top: cash(total), foot: cash(total), pct: `${Math.round(total / 520.2)}%,${Math.round(total / 520.2)}%`, over: 0 })
    is(`${size}: the areas are ${phone ? 'closed, to tap' : 'open'}`, await q.evaluate(() => document.querySelectorAll('details.a[open]').length), phone ? 0 : 14)
    if (phone) { await q.click('details.a summary'); await q.waitForTimeout(100) }
    await shot('1')
    const row = q.locator('.e').first()
    is(`${size}: what the customer pays is beside it`, (await row.locator(phone ? '.es' : '.ec').textContent()).replace(/^Estimate /, ''), cash(got.f.est.lines[0]))
    /* one number changed: his pay, the area, the total and the percent follow, wherever he is on the page */
    await row.locator('[name=rate]').fill('10'); await q.waitForTimeout(50)
    const t1 = total + 27 * 4; is(`${size}: a rate changed: everything follows`, [await row.locator('[name=pay]').inputValue(), (await sum()).foot, (await sum()).top], ['270', cash(t1), cash(t1)])
    is(`${size}: it’s sent the way he left it`, await sent(q), { total: t1, n: got.L.length, changed: [`Floor Tile Install, ${got.L[0].room}: $6 → $10`] })
    /* many at once, and back */
    await q.click('[data-bulk]'); await q.waitForTimeout(60); is(`${size}: many at once starts on the floors`, await q.inputValue('[data-what]'), 'floors')
    await q.fill('[data-val]', '14'); await q.waitForTimeout(50); is(`${size}: it says how many`, await q.textContent('[data-go]'), 'Change 12 lines'); await shot('2')
    await q.click('[data-go]'); await q.waitForTimeout(80)
    const floors = [27, 126, 43, 40, 48, 42, 80, 63, 396, 48, 120, 35], t2 = total + floors.reduce((n, f) => n + f * 14 - f * 6, 0)
    is(`${size}: the floors at $14: the total, and over the line in red`, [await sum().then((x) => [x.foot, x.over > 0]), await q.textContent('.did span')], [[cash(t2), true], '12 lines changed.']); await shot('3')
    is(`${size}: and that’s what goes`, (await sent(q)).total, t2)
    await q.click('.did button'); await q.waitForTimeout(60); is(`${size}: undone`, (await sum()).foot, cash(t1))
    /* the walls down a tenth, a tenth of their square feet off */
    await q.click('[data-bulk]'); await q.selectOption('[data-what]', 'walls'); await q.selectOption('[data-how]', 'down'); await q.fill('[data-val]', '10'); await q.click('[data-go]'); await q.waitForTimeout(60)
    const walls = [148, 312, 96, 94, 122, 118], w1 = walls.reduce((n, x) => n + Math.round(x * 7.2) - x * 8, 0); is(`${size}: the walls down 10%`, (await sum()).foot, cash(t1 + w1)); await q.click('.did button')
    await q.click('[data-bulk]'); await q.selectOption('[data-what]', 'walls'); await q.selectOption('[data-how]', 'less'); await q.fill('[data-val]', '10'); await q.click('[data-go]'); await q.waitForTimeout(60)
    const off = await q.evaluate((T) => T - Number(document.querySelector('.tb [data-total]').textContent.replace(/\D/g, '')), t1); is(`${size}: 10% of the walls’ square feet off`, Math.abs(off - 712) <= 4, true); await q.click('.did button')
    /* one line deleted (asked on the button), one added */
    const n0 = await q.locator('.e').count(); await row.locator('.x').click(); is(`${size}: one tap only asks`, await q.locator('.e').count(), n0); await row.locator('.x').click(); await q.waitForTimeout(60); is(`${size}: the second deletes it`, await q.locator('.e').count(), n0 - 1)
    await q.click('[data-add]'); await q.waitForTimeout(80); const mine = q.locator('.e').last(); await mine.locator('[name=item]').fill('Heated floor mat'); await mine.locator('[name=pay]').fill('200'); await q.waitForTimeout(60); await shot('4')
    is(`${size}: off and on, in words`, await sent(q), { total: total - 162 + 200, n: got.L.length, changed: ['Added Heated floor mat, $200', `Took off Floor Tile Install, ${got.L[0].room}`] })
    is(`${size}: his two buttons say who gets it, with what he changed`, await q.evaluate(() => [...document.querySelectorAll('.bt .btn')].map((b) => b.innerText.replace(/\s+/g, ' ').trim())), ['Back to Yanky', 'Approve and send to Philip, with your changes'])
    /* back, with a note */
    await q.click('[data-back]'); await q.waitForTimeout(700); is(`${size}: sending it back opens the note`, await q.evaluate(() => [document.getElementById('back').open, document.activeElement?.name]), [true, 'note']); await shot('5')
    is(`${size}: nothing runs off the side`, await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    is(`${size}: no number is cut`, await q.evaluate(() => [...document.querySelectorAll('.e input')].filter((i) => i.type !== 'hidden' && i.offsetParent && i.scrollWidth > i.clientWidth + 1).map((i) => i.value)), [])
    /* one with no pay: its area is open, and it can't go */
    await q.setContent(got.bare); await q.waitForTimeout(120); is(`${size}: an area with no pay is open`, await q.evaluate(() => [...document.querySelectorAll('details.a')].findIndex((d) => d.open)), phone ? 1 : 0)
    is(`${size}: it can’t go without it`, await q.evaluate(() => document.getElementById('f').checkValidity()), false)
    await q.setContent(got.small); await q.waitForTimeout(120); await shot('small'); await q.setContent(got.said); await q.waitForTimeout(100); await shot('said')
    await q.setContent(got.none); await q.waitForTimeout(100); is(`${size}: no estimate known: no percent, still the total`, [await q.locator('[data-pct]').count(), await q.textContent('.tb [data-total]')], [0, cash(total)]); await shot('none')
    await q.setContent(got.also); await q.waitForTimeout(100); is(`${size}: with another PO on the job`, await q.textContent('.tb [data-pct]'), `${Math.round((total + 10000) / 520.2)}%`)
    is(`${size}: no errors`, errs, [])
    await c.close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
