/* (Dec 30, 12:09) the PO: what's inside each choice of Bulk edit, what a line was before it was changed (and all of it back), and the
 * preview, the installer's page first */
const { start, open, seedQb, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start(), V = (x) => `${x}:visible`
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size); await seedQb(p)
    /* a second kind of floor tile, and work on the floor that's no tile */
    await p.evaluate(async (APP) => {
      const R = window.__REAL, was = R.qb.estimates
      R.qb.estimates = async () => { const r = await was(); return { ...r, estimates: r.estimates.map((e) => (e.id !== 'e1' ? e : { ...e, lines: [...e.lines, { item: '-', desc: 'BASEMENT', amount: 0, qty: 1 }, { item: 'Large Format Floor Install', qty: 2240, rate: 20, amount: 44800, desc: 'Large Format Floor Install' }, { item: 'Floor Leveling', qty: 300, rate: 5, amount: 1500, desc: 'Floor Leveling' }] })) } }
      window.__store.getState().commit((s) => { s.items.push({ id: 'q-lfloor', name: 'Large Format Floor Install', type: 'labor', unit: 'SF', price: 20, cost: 0, qb: 'Large Format Floor Install', group: 'Tile install' }, { id: 'q-level', name: 'Floor Leveling', type: 'labor', unit: 'SF', price: 5, cost: 0, qb: 'Floor Leveling', group: 'Tile install' }); s.rules.crewRates.philip = { ...s.rules.crewRates.philip, 'q-lfloor': 7, 'q-level': 2 } }, undefined, { undo: false })
      const m = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`); await m.qbEstimatesAll(true)
    }, APP)
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(400)
    const sum = () => p.evaluate(() => [...document.querySelectorAll('[data-ipo-total]')].find((e) => e.getBoundingClientRect().width)?.innerText)
    const was0 = await sum(), notes = () => p.evaluate(() => [...document.querySelectorAll('[data-po-was]')].filter((e) => e.getBoundingClientRect().width).map((e) => e.innerText))
    is(`${size}: nothing changed, nothing said`, [await p.locator('[data-po-moved]').count(), (await notes()).length], [0, 0])
    /* ---- the choices */
    await p.click('[data-po-bulk-open]'); await p.waitForTimeout(200); await p.click('[data-bulk-what] button'); await p.waitForTimeout(250)
    const opts = await p.evaluate(() => [...document.querySelectorAll('[role=option]')].map((o) => ({ name: o.querySelector('span span').innerText, hint: o.querySelectorAll('span span')[1]?.innerText || '', under: o.hasAttribute('data-under') })))
    is(`${size}: what All floor tile is made of is right under it`, opts.slice(1, 4).map((o) => [o.name, o.under]), [['All floor tile', false], ['Floor Tile Install', true], ['Large Format Floor Install', true]])
    is(`${size}: it adds up`, (() => { const n = (h) => Number(/([\d,]+) SF/.exec(h)[1].replace(/,/g, '')); return n(opts[2].hint) + n(opts[3].hint) === n(opts[1].hint) })(), true)
    is(`${size}: one kind only: it says which, once`, [opts[4].name, /^Wall Tile Install, \d+ lines, [\d,]+ SF$/.test(opts[4].hint), opts.filter((o) => o.name === 'Wall Tile Install').length, opts.filter((o) => o.name === 'Floor Tile Install').length], ['All wall tile', true, 0, 1])
    is(`${size}: leveling isn’t floor tile`, [opts.find((o) => o.name === 'Floor Leveling')?.under, opts.filter((o) => o.name === 'Floor Leveling').length], [false, 1])
    await shot(p, `poclear-${size}-1`)
    await p.click('[role=option]:has-text("All floor tile")'); await p.waitForTimeout(150)
    /* ---- while it's tried, and kept */
    await p.fill('[data-bulk-value]', '5.5'); await p.waitForTimeout(250)
    is(`${size}: what each was, while it’s tried`, [...new Set(await notes())].sort(), ['Was $6', 'Was $7'])
    await p.click('[data-bulk-apply]'); await p.waitForTimeout(350)
    const n1 = (await notes()).length; is(`${size}: and kept`, [n1 > 5, await p.getAttribute('[data-po-moved]', 'data-po-moved')], [true, String(n1)])
    is(`${size}: said once, over the lines`, (await p.textContent('[data-po-moved]')).replace(/\s+/g, ' ').trim(), `${n1} lines changed. Only you see this.Put them back`)
    is(`${size}: his prices from now on, and what they were is still said`, [await st(p, (s) => [s.rules.crewRates.philip['q-floor'], s.rules.crewRates.philip['q-lfloor']]), [...new Set(await notes())].sort()], [[5.5, 5.5], ['Was $6', 'Was $7']])
    /* the square feet too: both, on one line */
    await p.click('[data-po-bulk-open]'); await p.waitForTimeout(150); await p.click('[data-bulk-what] button'); await p.waitForTimeout(200); await p.click('[role=option]:has-text("Everything")'); await p.waitForTimeout(100)
    await p.click('[data-bulk-how] button'); await p.waitForTimeout(200); await p.click('[role=option]:has-text("Lower the square feet by")'); await p.waitForTimeout(100); await p.fill('[data-bulk-value]', '5'); await p.waitForTimeout(200); await p.click('[data-bulk-apply]'); await p.waitForTimeout(350)
    const all = await notes()
    is(`${size}: how much and his rate, together`, [all.some((t) => /^Estimate 2,240 SF, 5% less · was \$7$/.test(t)), all.some((t) => /^Estimate 396 SF, 5% less · was \$6$/.test(t)), all.some((t) => /^Estimate \d+ SF, 5% less$/.test(t))], [true, true, true])
    is(`${size}: written the way anyone would: 25.7, not 25.65`, await p.evaluate(() => [...document.querySelectorAll('[data-po-qty]')].filter((i) => i.getBoundingClientRect().width).map((i) => i.value).filter((t) => /\.\d\d|\d{3}\.\d/.test(t))), [])
    is(`${size}: every quantity whole in its box`, await p.evaluate(() => [...document.querySelectorAll('[data-po-qty],[data-po-rate],[data-po-pay]')].filter((i) => i.getBoundingClientRect().width && i.scrollWidth > i.clientWidth + 1).map((i) => i.value)), [])
    await shot(p, `poclear-${size}-2`)
    /* ---- the preview: the installer's page first; only to look */
    await p.click(V('[data-po-preview]')); await p.waitForTimeout(900)
    const see = () => p.evaluate(() => { const v = (e) => e && e.getBoundingClientRect().width > 0, d = document.querySelector('[data-sendpo-page]')?.contentDocument; return { title: [...document.querySelectorAll('[data-po-who]')].filter(v).pop()?.innerText, who: [...document.querySelectorAll('[data-see-who]')].filter(v).map((e) => [e.dataset.seeWho, e.getAttribute('aria-checked')]), hi: d?.querySelector('.hi')?.innerText || '', was: /\bWas\b/.test(d?.body?.innerText || ''), est: /estimate/i.test(d?.body?.innerText || ''), go: document.querySelectorAll('[data-sendpo-go]').length, boxes: d?.querySelectorAll('input:not([type=hidden]):not([type=radio])').length } })
    let v = await see(); is(`${size}: preview: what he sees, first`, [v.title, v.who, /^Hi Philip, here is your PO/.test(v.hi)], ['What Philip sees', [['him', 'true'], ['check', 'false']], true])
    is(`${size}: he can’t change a number, or see what it was, or the estimate`, [v.boxes, v.was, v.est], [0, false, false]); is(`${size}: nothing goes out from a preview`, v.go, 0)
    is(`${size}: what each can do is said`, await p.evaluate(() => [...document.querySelectorAll('[data-see-who]')].filter((e) => e.getBoundingClientRect().width).map((e) => e.innerText.replace(/\s+/g, ' '))), (t) => /only accept it, or say why not/.test(t[0]) && /change it and approve it/.test(t[1]))
    await shot(p, `poclear-${size}-3`)
    await p.click(V('[data-see-who=check]')); await p.waitForTimeout(500); v = await see(); is(`${size}: and what David sees, a tap away`, [v.title, v.boxes > 10, v.was], ['What David sees', true, false]); await shot(p, `poclear-${size}-4`)
    await p.click('[data-see-close]'); await p.waitForTimeout(300)
    /* ---- all of it back */
    await p.click('[data-po-putback]'); await p.waitForTimeout(300); is(`${size}: asked first`, await p.evaluate(() => [...document.querySelectorAll('[role=alertdialog],[role=dialog]')].pop().innerText.replace(/\s+/g, ' ')), (t) => /Put these \d+ lines back\?/.test(t) && /estimate’s quantities and his usual prices/.test(t))
    await shot(p, `poclear-${size}-5`)
    await p.locator('button:has-text("Put them back")').last().click(); await p.waitForTimeout(400)
    is(`${size}: back to what it was, his prices too`, [await sum(), (await notes()).length, await p.locator('[data-po-moved]').count(), await st(p, (s) => s.rules.crewRates.philip['q-floor'])], [was0, 0, 0, 6])
    /* one line typed over: one line said */
    const q = p.locator('[data-po-qty]:visible').first(); const had = await q.inputValue(); await q.fill('20'); await q.press('Tab'); await p.waitForTimeout(300)
    is(`${size}: one line`, [await notes(), /^1 line changed, [\d.]+% less square feet than the estimate\. Only you see this\.Put it back$/.test((await p.textContent('[data-po-moved]')).replace(/\s+/g, ' ').trim()) ? 'ok' : await p.textContent('[data-po-moved]')], [[`Estimate ${had}, ${Math.round(((Number(had.replace(/[^\d.]/g, '')) - 20) / Number(had.replace(/[^\d.]/g, ''))) * 100)}% less`], 'ok'])
    is(`${size}: nothing wider than the screen`, await p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 0), true)
    is(`${size}: no errors`, p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
