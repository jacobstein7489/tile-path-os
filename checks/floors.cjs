/* (Dec 29, 17:18) a PO floor by floor, the way the estimate is; square feet off by a percent; and a text message, when WhatsApp won't open */
const { start, open, seedQb, openWin, shot, st, is, done, APP, more } = require('./lib.cjs')
const NAME = { desk: 'computer', phone: 'phone' }
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const phone = size === 'phone', w = NAME[size]
    const p = await open(b, size, { scale: phone ? 2 : 1 }); await seedQb(p)
    /* a two-story house with a basement, written the way the estimator does */
    await p.evaluate(async (APP) => {
      const S = window.__store, R = window.__REAL
      const L = (item, qty, rate) => ({ item, qty, rate, amount: Math.round(qty * rate * 100) / 100, desc: item }), H = (name) => ({ item: '-', desc: name, amount: 0, qty: 1 })
      const lines = [H('1ST FLOOR'), H("POWDER ROOM (5x6) half tiled"), L('Floor Tile Install', 30, 18), L('Wall Tile Install', 80, 22), H('KITCHEN (20x15)'), L('Floor Tile Install', 300, 18),
        H('2ND FLOOR'), H("HALL BATHROOM (5x8) Tub to ceiling"), L('Floor Tile Install', 40, 18), L('Wall Tile Install', 100, 22), L('Niche Install', 1, 250), H("MASTER BATHROOM (10x12) 8' ceiling"), L('Floor Tile Install', 120, 18), L('Wall Tile Install', 300, 22), L('Shower Floor Install', 24, 38),
        H('BASEMENT'), H("HALL BATHROOM (6x7)"), L('Floor Tile Install', 42, 18), L('Wall Tile Install', 110, 22), H('PLAYROOM (20x30)'), L('Floor Tile Install', 600, 18)]
      const had = (await R.qb.estimates()).estimates, e = { id: 'e9', doc: '2099', date: '2026-12-21', customer: 'Maple Ridge Homes:20 Garden Way', customerId: 'c9', total: lines.reduce((n, l) => n + l.amount, 0), status: 'Accepted', lines }
      R.qb.estimates = async () => ({ ok: true, estimates: [...had, e] })
      S.getState().commit((s) => {
        s.jobs.garden = { ...JSON.parse(JSON.stringify(s.jobs.harbor)), id: 'garden', name: '20 Garden Way', address: '20 Garden Way, Lakewood, NJ', client: 'Maple Ridge Homes', qb: { ids: ['e9'] } }
        s.rules.crewRates.philip['q-niche'] = 100
        s.rules.poCheck = { name: 'David', phone: '(732) 555-0199', picked: true, noMail: true }
      }, undefined, { undo: false })
      const m = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`); await m.qbEstimatesAll(true)
    }, APP)
    await openWin(p, { t: 'book', jobId: 'garden', crew: 'philip', ests: ['e9'] }); await p.waitForTimeout(500)
    const heads = () => p.evaluate(() => [...document.querySelectorAll('[data-po-floor]')].map((h) => [h.dataset.poFloor, h.querySelector('[data-po-floor-sum]')?.innerText || '']))
    const under = () => p.evaluate(() => { const out = {}; let f = ''; document.querySelectorAll('[data-po-floor],[data-po-area]').forEach((e) => { if (e.dataset.poFloor) { f = e.dataset.poFloor; out[f] = [] } else out[f].push(e.querySelector('[data-po-room-name]')?.innerText) }); return out })
    is(`${w}: its floors, in the estimate’s order, with what each comes to`, await heads(), [['1st floor', '$2,620'], ['2nd floor', '$4,620'], ['Basement', '$4,732']])
    is(`${w}: each area under its floor, its name said once`, await under(), { '1st floor': ['Powder room', 'Kitchen'], '2nd floor': ['Hall bathroom', 'Master bathroom'], Basement: ['Hall bathroom', 'Playroom'] })
    await shot(p, `fl-${size}-1`)
    /* many at once: what there is to pick, and the square feet by a percent */
    await more(p, '[data-po-bulk-open]'); await p.click('[data-bulk-how] button'); await p.waitForTimeout(200)
    is(`${w}: the same way for all of them`, await p.evaluate(() => [...document.querySelectorAll('[role=option]')].map((o) => o.innerText.trim())), ['Set the rate to', 'Lower the pay by', 'Raise the pay by', 'Lower the square feet by'])
    await shot(p, `fl-${size}-2-how`)
    await p.click('[role=option]:has-text("Lower the square feet by")'); await p.waitForTimeout(120); await p.fill('[data-bulk-value]', '10'); await p.waitForTimeout(250)
    is(`${w}: 10% of the floor tile, not 10 feet`, await p.textContent('[data-bulk-say]'), (t) => /113\.2 SF off/.test(t))
    is(`${w}: it says %`, await p.evaluate(() => document.querySelector('[data-bulk-value]').parentElement.innerText.trim()), '%')
    await shot(p, `fl-${size}-3-pct`)
    await p.click('[data-bulk-apply]'); await p.waitForTimeout(300)
    is(`${w}: kept, line by line`, await p.evaluate(() => [...document.querySelectorAll('[data-po-line=q-floor] [data-po-qty]')].map((i) => i.value)), ['27 SF', '270 SF', '36 SF', '108 SF', '37.8 SF', '540 SF'])
    /* a line added in an area stays on its floor */
    await p.locator('[data-po-area-more]').nth(2).click(); await p.waitForTimeout(150); await p.click('[data-po-area-add]'); await p.waitForTimeout(250)
    is(`${w}: a line added stays on its floor`, await under(), { '1st floor': ['Powder room', 'Kitchen'], '2nd floor': ['Hall bathroom', 'Master bathroom'], Basement: ['Hall bathroom', 'Playroom'] })
    await p.evaluate(() => { const l = [...document.querySelectorAll('[data-po-line]')].filter((x) => !x.querySelector('[data-po-work]')?.value); l[0]?.querySelector('[data-po-off]')?.click() }); await p.waitForTimeout(200)
    /* what David sees */
    await p.click('[data-book-check]:visible'); await p.waitForTimeout(1200)
    const page = () => p.evaluate(() => { const d = document.querySelector('[data-sendpo-page]')?.contentDocument; return d ? { floors: [...d.querySelectorAll('.fl, .pw .f')].map((h) => [h.children[0].innerText, h.children[1].innerText]), how: [...d.querySelectorAll('[data-how] option')].map((o) => o.innerText), wide: d.documentElement.scrollWidth <= d.documentElement.clientWidth + 1 } : null })
    const his = await page()
    is(`${w}: David’s page, floor by floor`, his?.floors.map((x) => x[0]), ['1st floor', '2nd floor', 'Basement'])
    is(`${w}: by a percent there too`, his?.how, ['Set the rate to $', 'Lower the pay by %', 'Raise the pay by %', 'Lower the square feet by %']); is(`${w}: it fits`, his?.wide)
    await shot(p, `fl-${size}-4-david`)
    await p.locator('[role=dialog] button:visible:text-is("Cancel")').last().click(); await p.waitForTimeout(350); await p.click('[data-po-preview]:visible'); await p.waitForTimeout(1100)
    is(`${w}: Philip’s page too`, (await page())?.floors.map((x) => x[0]), ['1st floor', '2nd floor', 'Basement']); await shot(p, `fl-${size}-5-him`)
    await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
    /* one saved before: its lines have no floor. It shows them, and keeps them when it goes */
    const id = await p.evaluate(async (APP) => {
      const S = window.__store, F = await import(`/@fs${APP}/src/tileos/features/flows2.ts`), E = await import(`/@fs${APP}/src/tileos/features/poest.ts`), rates = S.getState().rules.crewRates.philip
      const lines = E.poFromEstimates(S.getState(), 'garden', (id) => rates[id] || 0, undefined, ['e9']).lines.map(({ floor, ...l }) => l)
      return F.bookInstaller('garden', 'philip', { send: false, quiet: true, lines, ests: ['e9'] })
    }, APP)
    is(`${w}: (saved with no floors)`, await st(p, (s, id) => s.ipos.find((x) => x.id === id).lines.some((l) => l.floor), id), false)
    await openWin(p, { t: 'ipo', id }); await p.waitForTimeout(400)
    is(`${w}: an older one shows them`, (await heads()).map((x) => x[0]), ['1st floor', '2nd floor', 'Basement'])
    await p.evaluate(async ([APP, id]) => { const C = await import(`/@fs${APP}/src/tileos/features/pocheck.ts`); C.sendToCheck(id) }, [APP, id]); await p.waitForTimeout(300)
    is(`${w}: and has them when it goes`, await st(p, (s, id) => Array.from(new Set(s.ipos.find((x) => x.id === id).lines.map((l) => l.floor))), id), ['1st floor', '2nd floor', 'Basement'])
    await p.evaluate(() => window.__store.getState().closeAll()); await openWin(p, { t: 'ipo', id }); await p.waitForTimeout(400)
    is(`${w}: open, with David`, (await heads()).map((x) => x[0]), ['1st floor', '2nd floor', 'Basement']); await shot(p, `fl-${size}-6-out`)
    /* WhatsApp locked: a text */
    await p.evaluate(async ([APP, id]) => { const C = await import(`/@fs${APP}/src/tileos/features/pocheck.ts`); await C.checkFromMine(id) }, [APP, id]); await p.waitForTimeout(400)
    is(`${w}: ways to send it myself`, await p.evaluate(() => ['copy', 'text', 'open'].map((k) => !!document.querySelector(`[data-own-${k}]`))), [true, phone, true])
    await shot(p, `fl-${size}-7-own`)
    if (phone) {
      is('phone: the text is written, to David', await p.getAttribute('[data-own-text]', 'href'), (h) => /^sms:\+17325550199[?&]body=/.test(h) && /garden/i.test(decodeURIComponent(h)))
      await p.evaluate(() => { const a = document.querySelector('[data-own-text]'); a.addEventListener('click', (e) => e.preventDefault()); a.click() }); await p.waitForTimeout(250)
      is('phone: the PO says so', await p.evaluate((id) => { const c = window.__store.getState().ipos.find((x) => x.id === id); return [c.check.by, !!c.check.mine, /^Texted to David/.test(c.log[c.log.length - 1].text)] }, id), [['text'], true, true])
    }
    is(`${w}: no errors`, p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
