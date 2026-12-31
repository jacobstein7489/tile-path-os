/* (Dec 30, 20:34, Jacob: "Sometimes in the memo from the estimate says marble. Marble we pay more, so I do need it to show that detail") on a PO: what the
 * memo says that matters, next to the line; the rest a tap away; marble as one of Bulk edit's kinds; the same on David's page. node checks/memo.cjs */
const { start, open, openWin, st, is, done, APP } = require('./lib.cjs'), { seedMemo } = require('./memofix.cjs')
;(async () => {
  const b = await start(), V = (x) => `${x}:visible`
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size), phone = size === 'phone', T = (w) => `${size}: ${w}`; await seedMemo(p)
    const lines = (area) => p.evaluate((a) => [...[...document.querySelectorAll('[data-po-area]')].find((x) => x.getAttribute('data-po-area').startsWith(a)).querySelectorAll('[data-po-line]')].map((l) => l.querySelector('[data-po-memo]')?.textContent || ''), area)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.waitForTimeout(300); await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(400)
    is(T('a design next to the work; a niche says nothing'), await lines('POWDER'), ['4×4" cement', '3×9" bricked', '', ''])
    is(T('“MARBLE” under the room’s name: said of the room, no room of its own'), [await p.locator('[data-po-area] [data-po-room-more]').nth(1).textContent().then((t) => t.replace(/\u00a0/g, ' ')), await p.locator('[data-po-area]').count()], ['10.5x12 · Shower to ceiling · Marble', 14])
    is(T('the same work twice: which wall is which'), (await lines('MASTER')).slice(0, 3), ['', '18×48 tub back wall', '12×24 rest of walls'])
    is(T('marble on the second row of a memo; a comment; never the customer’s price'), await lines('GIRLS'), ['Marble herringbone 2×8', '', '', 'Optional'])
    is(T('a line of words after the work: with it'), (await lines('BOYS'))[1], 'Client wants epoxy grout here')
    is(T('a plain 24×24: nothing'), await lines('LAUNDRY'), [''])
    is(T('marble stands out'), await p.locator('[data-po-line] [data-stone]').allTextContents(), ['Marble'])
    is(T('the estimate’s own memo, only what matters'), await p.locator(V('[data-book-memo]')).textContent(), 'Memo on the estimate: The marble comes from the client')
    if (!phone) { const g = await p.evaluate(() => { const l = [...document.querySelectorAll('[data-po-line]')].find((x) => x.querySelector('[data-po-memo]')), w = l.querySelector('[data-po-work]').getBoundingClientRect(), m = l.querySelector('[data-po-memo]').getBoundingClientRect(); return [Math.abs((w.top + w.bottom) / 2 - (m.top + m.bottom) / 2) < 3, m.left >= w.right, l.getBoundingClientRect().height < 46] }); is(T('on the same line, level'), g, [true, true, true]) }
    await p.click(V('[data-po-more]')); await p.waitForTimeout(200); await p.click(V('[data-po-memo-flip]')); await p.waitForTimeout(250)
    is(T('the whole memo, when it’s asked for'), [await lines('POWDER'), await lines('LAUNDRY')], [['FT02 4×4" cement', 'WT05 3×9" bricked', '', ''], ['24×24']])
    await st(p, (s) => s.closeAll()); await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=leo]')); await p.waitForTimeout(400); is(T('kept that way'), await lines('LAUNDRY'), ['24×24'])
    await p.click(V('[data-po-more]')); await p.waitForTimeout(200); await p.click(V('[data-po-memo-flip]')); await p.waitForTimeout(250); is(T('and back'), await lines('LAUNDRY'), [''])
    /* all the marble at one rate */
    await p.click(V('[data-po-bulk-open]')); await p.waitForTimeout(250); await p.locator(V('[data-po-bulk] [role=combobox], [data-po-bulk] button[aria-haspopup]')).first().click(); await p.waitForTimeout(300)
    const opts = (await p.locator('[role=option]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ')); is(T('marble is right under Everything'), opts.slice(0, 2), ['Everything 39 lines, 2,066 SF', 'Marble 5 lines, 509 SF'])
    await p.locator('[role=option]').nth(1).click(); await p.waitForTimeout(200); await p.fill(V('[data-po-bulk] input[inputmode=decimal]'), '12'); await p.waitForTimeout(250); await p.locator(V('[data-po-bulk] button')).filter({ hasText: /^Change/ }).last().click(); await p.waitForTimeout(500)
    is(T('all of it at $12, and nothing else'), await p.evaluate(() => [...document.querySelectorAll('[data-po-line]')].filter((l) => l.querySelector('[data-po-rate]')?.value === '$12').length), 5)
    /* saved, it's all still on it */
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(500)
    const kept = await st(p, (s) => { const x = s.ipos.find((y) => y.jobId === 'harbor' && y.status === 'Draft'), l = x?.lines || []; return [l.filter((y) => y.about === 'Marble').length, l.find((y) => /herringbone/.test(y.note || ''))?.rate] }); is(T('the draft keeps the words and the prices'), kept, [7, 12])
    const page = await p.evaluate(async (APP) => { const s = window.__store.getState(), x = s.ipos.find((y) => y.jobId === 'harbor' && y.status === 'Draft'), C = await import(`/@fs${APP}/src/lib/checkpage.ts`), P = await import(`/@fs${APP}/src/lib/popage.ts`); return { check: C.renderCheck({ name: 'David', to: 'Leo', from: 'Yanky', id: x.id, job: '48 Harbor Lane', lines: x.lines, rooms: [], sold: 52020, limit: 50 }, {}), his: P.renderPO({ name: 'Leo', id: x.id, rev: 1, job: '48 Harbor Lane', lines: P.hisLines(x.lines), rooms: [], total: 1 }) } }, APP)
    const q = await b.newPage({ viewport: { width: phone ? 390 : 1280, height: 850 } }); await q.setContent(page.check); const text = await q.evaluate(() => document.body.textContent.replace(/\u00a0/g, ' '))
    is(T('David sees the same'), [/Marble · 7 lines/.test(text), /4×4" cement/.test(text), /FT02/.test(text), /24×24/.test(text), /@ ?95|PER BATHROOM/i.test(page.check)], [true, true, false, false, false])
    is(T('and can change all the marble at once'), await q.evaluate(() => { const o = [...document.querySelectorAll('[data-what] option')].find((x) => /^Marble/.test(x.textContent)); return [!!o, [...document.querySelectorAll('.e')].filter((r) => ` ${r.getAttribute('data-g')} `.includes(` ${o?.value} `)).length] }), [true, 5])
    await q.setContent(page.his); const his = await q.evaluate(() => document.body.textContent); is(T('the installer has all of it, never a price of the customer’s'), [/FT02 4×4" cement/.test(his), /24×24/.test(his), /Marble herringbone/.test(his), /Install Floor Tile/.test(his), /@ ?95|PER BATHROOM/i.test(page.his)], [true, true, true, false, false]); await q.close()
    await p.close()
  }
  await b.close(); done()
})().catch((e) => { console.log(String(e).slice(0, 900)); process.exit(1) })
