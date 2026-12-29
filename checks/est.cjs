/* writing an estimate: the floors asked first, a room and a floor, Duplicate, every delete asks (and Undo), the price QuickBooks
   has (not the last one charged), what goes to QuickBooks, and one that's there already */
const { start, open, seedQb, openWin, st, is, done, APP } = require('./lib.cjs')
const PRICES = [['Floor Tile Install', 19], ['Wall Tile Install', 23], ['Niche Install', 260], ['Shower Floor Install', 38], ['Shower Pan Install', 875], ['Saddle Install', 80]]
async function ready(p) {
  await seedQb(p, {})
  await p.evaluate(async ({ APP, PRICES }) => {
    const R = window.__REAL, S = window.__store
    R.qb.items = async () => ({ ok: true, items: PRICES.map(([name, price], i) => ({ id: String(i), name, type: 'Service', price })) })
    window.__wrote = []
    R.qb.openEstimate = async (id) => { const m = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`); const e = m.qbEstimatesCached().find((x) => x.id === id); return { ok: true, est: { id: e.id, sync: '1', doc: e.doc, date: e.date, status: e.status, customerId: e.customerId, customer: e.customer, total: e.total, email: 'client@example.com', lines: e.lines.map((l, i) => ({ id: String(i + 1), kind: !l.amount && l.item === '-' ? 'head' : 'work', text: l.desc, item: l.item, qty: l.qty, rate: l.rate, amount: l.amount })) } } }
    R.qb.writeEstimate = async (d) => { window.__wrote.push(JSON.parse(JSON.stringify(d))); const m = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`), old = m.qbEstimatesCached().find((x) => x.id === d.id); const lines = d.lines.map((l) => ({ item: l.item || '', desc: l.text, qty: l.qty || 0, rate: l.rate || 0, amount: l.amount })); return { ok: true, sync: '2', est: { ...(old || { id: 'new1', doc: '2070', date: '2026-12-28', customer: 'Oak & Pine:12 Cedar Road', customerId: 'c9', status: 'Pending' }), lines, total: lines.reduce((n, l) => n + l.amount, 0) } } }
    const base = JSON.parse(JSON.stringify(S.getState().estimates[0]))
    S.getState().commit((s) => { const r = { ...base.revs[0], n: 1, status: 'draft', lines: [], areas: [] }; s.estimates.push({ ...base, id: 'EST-9', jobId: 'cedar', status: 'estimating', step: 'estimating', revs: [r], notes: [], log: [], qb: undefined }); s.jobs.cedar.stage = 'estimating' }, undefined, { undo: false })
    await (await import(`/@fs${APP}/src/tileos/features/qbprices.ts`)).loadQbPrices(true)
  }, { APP, PRICES })
  await p.waitForTimeout(250)
}
const text = (p, sel) => p.locator(sel).allInnerTexts().then((x) => x.map((t) => t.replace(/\s+/g, ' ').trim()))
const vals = (p, sel) => p.locator(sel).evaluateAll((x) => x.map((e) => e.value))
const floors = (p) => p.locator('[data-w-floor-block]').evaluateAll((x) => x.map((e) => e.getAttribute('data-w-floor-block')))
const rooms = (p) => p.locator('section[data-w-part]').evaluateAll((x) => x.map((e) => e.getAttribute('data-w-part')))
const menu = async (p, at, item) => { await at.click(); await p.waitForTimeout(160); await p.locator(item).last().click(); await p.waitForTimeout(260) }
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size), T = (w) => `${size}: ${w}`
    await ready(p)
    await openWin(p, { t: 'estwrite', est: 'EST-9' })
    /* the floors */
    is(T('it asks which floors'), await p.locator('[data-w-empty]').innerText(), (t) => /Which floors is the work on\?/.test(t))
    is(T('nothing picked: it can’t go on'), await p.locator('[data-w-floors-go]').isDisabled())
    await p.click('[data-w-floor-pick="2nd floor"]'); await p.click('[data-w-floor-pick="Basement"]')
    is(T('picked, and seen'), await p.locator('[data-w-floor-pick][aria-checked="true"]').evaluateAll((x) => x.map((e) => e.getAttribute('data-w-floor-pick'))), ['Basement', '2nd floor'])
    await p.click('[data-w-floors-go]'); await p.waitForTimeout(250)
    is(T('a place for each floor, bottom up'), await floors(p), ['Basement', '2nd floor'])
    /* a room, its usual work, QuickBooks' prices */
    await p.locator('[data-w-floor-block="2nd floor"] [data-w-room]').click(); await p.waitForTimeout(250)
    const names = await p.locator('[role="option"], [data-pick-option]').allInnerTexts()
    is(T('rooms to pick have no other job’s size'), names.filter((n) => /\d+(\.\d+)?\s*[x×]\s*\d/i.test(n)), [])
    await p.keyboard.type('master'); await p.waitForTimeout(150); await p.keyboard.press('Enter'); await p.waitForTimeout(450)
    is(T('it’s on the 2nd floor'), await p.locator('[data-w-floor-block="2nd floor"] section[data-w-part]').evaluateAll((x) => x.map((e) => e.getAttribute('data-w-part'))), ['Master bathroom'])
    const rates = await vals(p, '[data-w-floor-block="2nd floor"] [data-w-cell="rate"]'), what = await vals(p, '[data-w-floor-block="2nd floor"] [data-w-cell="text"]')
    is(T('prices are QuickBooks’'), Object.fromEntries(what.map((w, i) => [w, rates[i]])), (x) => x['Floor Tile Install'] === '$19' && x['Wall Tile Install'] === '$23' && x['Shower Pan Install'] === '$875' && x['Metal Edge Install'] === '$9')
    is(T('the cursor is where the size goes'), await p.evaluate(() => document.activeElement?.getAttribute('data-w-cell')), 'qty')
    await p.keyboard.type('12x10'); await p.waitForTimeout(120)
    is(T('a size counts as it’s typed'), (await text(p, '[data-w-floor-block="2nd floor"] [data-w-amount]'))[0], '$2,280')
    is(T('can’t go out with a line half done'), [await p.locator('[data-w-send]').isDisabled(), /lines have no quantity yet/.test((await text(p, '[data-w-open]'))[0] || '')], [true, true])
    /* delete a line: it asks */
    const n0 = await p.locator('[data-w-line]').count()
    await p.evaluate(() => document.activeElement.blur())
    await p.locator('[data-w-line] [data-w-off]').nth(1).click({ force: true }); await p.waitForTimeout(220)
    is(T('a line asks first'), (await text(p, '[data-sure]'))[0], (t) => /^Delete this line\? Wall Tile Install/.test(t || ''))
    await p.click('[data-sure-no]'); await p.waitForTimeout(150); is(T('Cancel leaves it'), await p.locator('[data-w-line]').count(), n0)
    await p.locator('[data-w-line] [data-w-off]').nth(1).click({ force: true }); await p.waitForTimeout(200); await p.click('[data-sure-yes]'); await p.waitForTimeout(200)
    is(T('Delete takes it off'), await p.locator('[data-w-line]').count(), n0 - 1)
    is(T('and says so, with Undo'), (await text(p, '[data-w-gone]'))[0], 'Deleted Wall Tile Install. Undo')
    await p.click('[data-w-undo]'); await p.waitForTimeout(150); is(T('Undo brings it back in its place'), [(await vals(p, '[data-w-cell="text"]'))[1], await p.locator('[data-w-line]').count()], ['Wall Tile Install', n0])
    /* fill in, or drop, what's asked */
    await p.click('[data-w-open-off]').catch(() => p.locator('[data-w-open] button').click()); await p.waitForTimeout(200)
    is(T('lines with no quantity: it asks'), (await text(p, '[data-sure]'))[0], (t) => /^Delete the \d+ lines with no quantity\?/.test(t || ''))
    await p.click('[data-sure-yes]'); await p.waitForTimeout(200)
    const sum = (await text(p, '[data-w-floor-sum]')).filter(Boolean)[0]
    /* duplicate a room, a floor */
    await menu(p, p.locator('section[data-w-part="Master bathroom"] [data-w-room-more]'), '[data-w-twin]')
    is(T('Duplicate makes a second one'), await rooms(p), ['Master bathroom', 'Master bathroom #2'])
    await menu(p, p.locator('[data-w-floor-block="2nd floor"] [data-w-room-more]').first(), '[data-w-floor-twin]')
    is(T('Duplicate a floor: the next one up'), await floors(p), ['Basement', '2nd floor', '3rd floor'])
    is(T('with its rooms'), await p.locator('[data-w-floor-block="3rd floor"] section[data-w-part]').count(), 2)
    /* delete a room, a floor */
    await menu(p, p.locator('[data-w-floor-block="3rd floor"] section[data-w-part] [data-w-room-more]').first(), '[data-w-room-off]')
    is(T('a room asks first'), (await text(p, '[data-sure]'))[0], (t) => /^Delete Master bathroom\? \d+ lines?, \$/.test(t || '')); await p.click('[data-sure-yes]'); await p.waitForTimeout(200)
    await menu(p, p.locator('[data-w-floor-block="3rd floor"] [data-w-room-more]').first(), '[data-w-floor-off]')
    is(T('a floor asks first'), (await text(p, '[data-sure]'))[0], (t) => /^Delete 3rd floor\? 1 room, \$/.test(t || '')); await p.click('[data-sure-yes]'); await p.waitForTimeout(200)
    is(T('gone'), await floors(p), ['Basement', '2nd floor'])
    is(T('the total is the two rooms'), [(await text(p, '[data-w-total]'))[0], sum], (x) => Number(x[0].replace(/\D/g, '')) === 2 * Number(x[1].replace(/\D/g, '')))
    /* what QuickBooks gets */
    await p.waitForTimeout(800)
    const w = await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/estwrite.tsx`), l = await import(`/@fs${APP}/src/tileos/features/estlist.ts`), s = window.__store.getState(); return m.ready(l.fromOwn(s, s.estimates.find((e) => e.id === 'EST-9')), [], '-').map((x) => [x.kind, x.text, x.qty ?? null, x.rate ?? null, x.amount]) }, APP)
    is(T('a floor with nothing on it isn’t written'), w.filter((x) => x[0] === 'head').map((x) => x[1].toLowerCase()), ['2nd floor', 'master bathroom', 'master bathroom #2'])
    is(T('its lines, how many, for how much'), w.find((x) => x[0] === 'work'), ['work', 'Floor Tile Install', 120, 19, 2280])
    is(T('closed and opened: the same'), await (async () => { await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(300); await openWin(p, { t: 'estwrite', est: 'EST-9' }); return rooms(p) })(), ['Master bathroom', 'Master bathroom #2'])
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    /* no floors */
    await p.evaluate(() => window.__store.getState().commit((s) => { const e = s.estimates.find((x) => x.id === 'EST-9'); e.revs[0].lines = []; e.revs[0].areas = [] }, undefined, { undo: false }))
    await openWin(p, { t: 'estwrite', est: 'EST-9' }); await p.click('[data-w-nofloors]'); await p.waitForTimeout(150)
    is(T('no floors: a room or a line, or back to floors'), await text(p, '[data-w-empty] button'), ['Add a room', 'Add a line', 'Pick floors'])
    await p.click('[data-w-withfloors]'); is(T('back to floors'), await p.locator('[data-w-floor-pick]').count(), 6)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    /* one in QuickBooks */
    await openWin(p, { t: 'estwrite', qb: 'e1' }); await p.waitForTimeout(300)
    is(T('one in QuickBooks opens with its rooms'), await p.locator('section[data-w-part]').count(), 14)
    const q0 = await p.locator('[data-w-line]').count()
    await p.locator('[data-w-line] [data-w-off]').first().click({ force: true }); await p.waitForTimeout(200)
    is(T('it asks here too'), await p.locator('[data-sure]').count(), 1); await p.click('[data-sure-yes]'); await p.waitForTimeout(200)
    is(T('one line fewer'), await p.locator('[data-w-line]').count(), q0 - 1)
    is(T('Save is ready'), await p.locator('[data-w-save]').isEnabled())
    await p.locator('[data-w-save]').click(); await p.waitForTimeout(500)
    const sent = await p.evaluate(() => window.__wrote)
    is(T('saved to that estimate, one line fewer, the rest as they were'), [sent.length, sent[0]?.id, sent[0]?.sync, sent[0]?.lines.filter((l) => l.kind === 'work').length, sent[0]?.lines.filter((l) => l.kind === 'head').length], [1, 'e1', '1', q0 - 1, 14])
    is(T('no errors'), p.errs, [])
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
