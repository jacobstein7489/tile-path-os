/* (Dec 31, 16:57) an installer's page for his bills: check off a line, all of an area, part of one; the sum as he goes; what he checked stays till it's sent; where it stands after. Phone and computer, with pictures */
const { start, is, done } = require('./lib.cjs')
const dir = __dirname + '/../pics/'
const L = (item, n, unit, rate, x = {}) => ({ item, qty: n ? `${n} ${unit}`.trim() : '', ...(n ? { n } : {}), ...(rate ? { rate } : {}), amount: x.amount ?? Math.round(n * rate * 100) / 100, ...x })
const p1 = { id: 'PO-1055', jobId: 'j1', crew: 'philip', status: 'Accepted', lines: [L('Floor tile install', 186, 'SF', 3.75, { room: 'KITCHEN (18x12)' }), L('Backsplash', 36, 'SF', 6.5, { room: 'KITCHEN (18x12)', note: 'Herringbone, up to the hood' }), L('Floor tile install', 100, 'SF', 3.75, { room: 'POWDER ROOM #1 (4.25x5.75) half tiled' }), L('Wall tile install', 142, 'SF', 3.25, { room: 'POWDER ROOM #1 (4.25x5.75) half tiled' }), L('Niche', 1, '', 50, { room: 'POWDER ROOM #1 (4.25x5.75) half tiled' }), L('Demo and carting', 0, '', 0, { amount: 850, room: 'Whole job', floor: 'Whole job' })], changes: [] }
const p2 = { id: 'PO-1061', jobId: 'j2', crew: 'philip', status: 'Accepted', lines: [L('Floor tile install', 640, 'SF', 3.5), L('Base', 120, 'LF', 2)], changes: [] }
;(async () => {
  const { load } = await import('./loadts.mjs'), C = await load('lib/crewbill.ts'), P = await load('lib/billpage.ts')
  const line = (bills, item, room, much) => { const l = [...C.leftOf(p1, bills), ...C.leftOf(p2, bills)].find((x) => x.item === item && (!room || (x.room || '').includes(room))); return C.lineFor(l, much ?? (l.of ? l.n : l.pct)) }
  const old = { id: 'philip.2026-12-21', crew: 'philip', week: '2026-12-21', at: '2026-12-24T15:00:00Z', state: 'paid', lines: [line([], 'Floor tile install', 'KITCHEN', 86), { ...line([], 'Wall tile install', 'POWDER'), no: true, say: 'Not grouted yet' }, line([], 'Niche', 'POWDER')] }
  const v = (bills, open) => ({ name: 'Philip', week: 'Dec 28 to Jan 2', checker: 'Yakov', nameOf: { j1: '12 Sample Lane', j2: '1250 Sample Drive' }, open, past: bills.filter((b) => b !== open).map((b) => ({ ...b, said: C.weekSaid(b.week) })), wait: [], jobs: [p1, p2].map((p) => ({ po: p.id, jobId: p.jobId, name: { j1: '12 Sample Lane', j2: '1250 Sample Drive' }[p.jobId], link: '/p/x', total: 1, left: C.leftOf(p, bills, open?.id) })) })
  const sent = { id: 'philip.2026-12-28', crew: 'philip', week: '2026-12-28', at: '2026-12-31T20:00:00Z', state: 'sent', note: 'The rest on Monday', lines: [line([old], 'Floor tile install', 'KITCHEN'), line([old], 'Floor tile install', 'POWDER', 60), line([old], 'Base'), { id: 'x1', jobId: 'j1', item: 'Fixed the subfloor', amount: 80, extra: true }] }
  const checked = { ...sent, state: 'checked', lines: sent.lines.map((l, i) => (i === 1 ? { ...l, now: 150, nowN: 40, say: 'The corner isn’t done' } : i === 3 ? { ...l, no: true, say: 'We didn’t ask for it' } : l)) }
  const back = { ...sent, state: 'back', back: { by: 'yakov', at: '', say: 'The base isn’t finished on the second floor' } }
  const b = await start()
  for (const size of ['phone', 'desk']) {
    const c = await b.newContext({ viewport: size === 'phone' ? { width: 390, height: 844 } : { width: 1200, height: 860 }, deviceScaleFactor: 2, isMobile: size === 'phone' }), p = await c.newPage(), T = (x) => `${size}: ${x}`, errs = []; p.on('pageerror', (e) => errs.push(String(e)))
    await p.route('**/his-bill*', (r) => r.fulfill({ contentType: 'text/html', body: html })); let html = P.renderBills(v([old]))
    const at = 'http://127.0.0.1:' + process.env.PORT + '/his-bill'; await p.goto(at); await p.waitForTimeout(150)
    const sum = () => p.locator('[data-total]').last().innerText(), box = (i) => p.locator('.b').nth(i)
    is(T('each job’s lines that are left, nothing wider than the screen'), await p.evaluate(() => [document.querySelectorAll('[data-job]').length, document.querySelectorAll('.b').length, document.documentElement.scrollWidth - innerWidth]), [2, 7, 0])
    is(T('nothing checked: nothing to send'), [await sum(), await p.locator('[data-send]').isDisabled()], ['$0', true]); await p.screenshot({ path: `${dir}hisbill-${size}-1.png`, fullPage: true })
    is(T('what’s left of a line he billed part of'), (await box(0).locator('label .i').innerText()).replace(/\s+/g, ' '), 'Floor tile install 100 left of 186 SF × $3.75')
    await box(0).locator('label').first().click(); is(T('checked: all that’s left, and it asks how much'), [await sum(), await box(0).locator('.hw').isVisible(), await box(0).locator('.hw input').inputValue()], ['$375', true, '100'])
    await box(0).locator('.hw input').fill('40'); is(T('only part of it'), [await sum(), await box(0).locator('[data-p]').innerText()], ['$150', '$150'])
    await box(0).locator('.hw input').fill('4000'); is(T('never more than what’s left'), await sum(), '$375'); await box(0).locator('.hw input').fill('40')
    await p.locator('[data-all]').nth(1).click(); is(T('all of an area at once'), [await sum(), (await p.locator('[data-all]').nth(1).innerText())], ['$986.50', 'Clear'])
    const demo = p.locator('.b', { hasText: 'Demo' }); await demo.locator('label').first().click(); await demo.locator('select').selectOption('50'); is(T('a line with no quantity: half of it'), [await sum(), await demo.locator('[data-p]').innerText()], ['$1,411.50', '$425'])
    await p.screenshot({ path: `${dir}hisbill-${size}-2.png`, fullPage: true })
    await p.reload(); await p.waitForTimeout(150); is(T('he comes back later: what he checked is still there'), [await sum(), await box(0).locator('.hw input').inputValue()], ['$1,411.50', '40'])
    await p.locator('.xt > summary').click(); await p.fill('[name=xw]', 'Fixed the subfloor'); await p.fill('[name=xa]', '80'); is(T('work that isn’t on his PO'), await sum(), '$1,491.50'); await p.locator('[data-more]').click(); is(T('and another'), await p.locator('.xr').count(), 2)
    await p.evaluate(() => localStorage.clear())
    for (const [k, h] of Object.entries({ sent: P.renderBills(v([old, sent], sent)), edit: P.renderBills(v([old, sent], sent), { edit: true }), back: P.renderBills(v([old, back], back)), checked: P.renderBills(v([checked, old])), empty: P.renderBills({ ...v([]), jobs: [] }) })) {
      html = h; await p.goto(at + '?' + k); await p.waitForTimeout(120); if (k === 'checked') await p.locator('.old > summary').first().click(); await p.screenshot({ path: `${dir}hisbill-${size}-${k}.png`, fullPage: true })
      if (k === 'sent') is(T('sent: where it stands, and he can change it'), [await p.locator('h1').innerText(), await p.locator('.stp .on').innerText(), await p.locator('.edit').innerText(), await p.locator('.bar').count()], ['Your bill is in', 'Sent', 'Change my bill', 0])
      if (k === 'edit') is(T('changing it: checked the way he sent it'), [await sum(), await p.locator('.b input:checked').count(), await p.locator('[name=xw]').first().inputValue()], ['$920', 3, 'Fixed the subfloor'])
      if (k === 'back') is(T('sent back: why'), await p.locator('.said.new').innerText(), (t) => /The base isn’t finished/.test(t))
      if (k === 'checked') is(T('looked over: what wasn’t approved, what’s for less, and why'), await p.locator('.old').first().locator('.why').allInnerTexts(), ['The corner isn’t done', 'Not approved: We didn’t ask for it'])
    }
    is(T('no errors'), errs, []); await c.close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
