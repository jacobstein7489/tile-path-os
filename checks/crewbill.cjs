/* (Dec 31, 16:57, Jacob: "Yaakov is going to see it, review it. He can put in comments, reject, approve. And then it moves to Hodi to approve, like such a flow") an
 * installer's bill in the office: on Yakov's Today, line by line, on to Hudy, approved, paid. Sent back. Asked for on its day. Put in by the office, and what was billed before */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
const V = (x) => `${x}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const phone = size === 'phone', T = (x) => `${size}: ${x}`, p = await open(b, size, { scale: 2 })
    await p.evaluate(() => { window.__REAL.billLink = async (crew) => `https://cobblestone.lovable.app/p/b.${crew}.aaaaaaaaaaaaaaaaaaaaaaaa`; window.__went = []; document.addEventListener('click', (e) => { const a = e.target.closest?.('a[data-send-wa]'); if (a) { window.__went.push(decodeURIComponent(a.href)); e.preventDefault() } }, true); window.__store.getState().commit((s) => { const m = (k, first, role) => { const x = s.team.find((y) => y.key === k); if (x) Object.assign(x, { phone: '(732) 555-0142', email: `${k}@example.com` }); else s.team.push({ key: k, first, role, status: 'active', phone: '(732) 555-0142', email: `${k}@example.com` }) }; m('philip', 'Philip', 'crew'); m('leo', 'Leo', 'crew'); m('yakov', 'Yakov', 'site'); m('accounting', 'Hudy', 'accounting') }, undefined, { undo: false }) })
    const as = async (role, page) => { await p.evaluate(({ role, page }) => { const s = window.__store.getState(); s.closeAll(); window.__store.setState({ role }); s.go({ page }) }, { role, page }); await p.waitForTimeout(700) }
    const id = await st(p, (s) => s.bills.find((x) => x.crew === 'philip' && x.state === 'sent').id), bill = () => p.evaluate((id) => { const x = window.__store.getState().bills.find((y) => y.id === id); return x && JSON.parse(JSON.stringify(x)) }, id)
    /* Yakov */
    await as('site', 'today'); is(T('on Yakov’s Today'), await p.locator(`[data-todo-id="cb:${id}"]`).count(), 1); await shot(p, `crewbill-${size}-today`)
    await openWin(p, { t: 'crewbill', id }); await p.waitForTimeout(400); await shot(p, `crewbill-${size}-1`)
    const line = (i) => p.locator(V('[data-bill-line]')).nth(i), says = (i, q) => line(i).locator(q).innerText().then((t) => t.replace(/\s+/g, ' ').trim())
    is(T('each line: what, how much of it, his price, for how much'), [await p.locator(V('[data-bill-line]')).count(), await says(0, '[data-bill-facts]'), await says(0, '[data-bill-amount]')], [3, '120 of 330 SF × $15', '$1,800'])
    is(T('his note is on top'), await p.locator(V('[data-win-say=note]')).innerText(), '“The rest of the walls next week”')
    is(T('who approves it after him is said'), await p.locator(V(phone ? '[data-bill-pass]' : '[data-po-line-facts]')).innerText(), (t) => phone || /Then (?:Hudy|Accounting) approves it/.test(t))
    await line(1).locator('[data-bill-tick]').click(); await p.waitForTimeout(200); await p.fill(V('[data-bill-why]'), 'The back wall isn’t grouted'); await p.keyboard.press('Enter'); await p.waitForTimeout(200)
    is(T('not done: off, and why'), [await says(1, '[data-bill-say]'), await says(1, '[data-bill-amount]')], ['Not approved: The back wall isn’t grouted', '$3,600'])
    await line(0).locator('[data-bill-open]').click(); await p.waitForTimeout(150); await p.fill(V('[data-bill-much]'), '100'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); await shot(p, `crewbill-${size}-2`); await line(0).locator('[data-bill-open]').click(); await p.waitForTimeout(150)
    is(T('less of it: the pay follows'), [await says(0, '[data-bill-facts]'), await says(0, '[data-bill-amount]')], ['100 of 330 SF × $15', '$1,800 $1,500'])
    is(T('the button says for how much'), (await p.locator(V('[data-bill-pass]')).innerText()).trim(), 'Approve $1,950'); await shot(p, `crewbill-${size}-3`)
    await p.click(V('[data-bill-pass]')); await p.waitForTimeout(500); let x = await bill()
    is(T('on to Hudy'), [x.state, x.checked.by, await st(p, (s) => s.notices.find((n) => n.open?.t === 'crewbill' && n.for?.includes('accounting'))?.text), await st(p, (s) => s.modals.length)], ['checked', 'yakov', 'New from Yakov: Philip’s bill to approve, $1,950', 0])
    is(T('and off his Today'), await p.locator(`[data-todo-id="cb:${id}"]`).count(), 0)
    /* Hudy */
    await as('accounting', 'today'); is(T('on Hudy’s Today: this one, and Leo’s from last week'), await p.locator('[data-todo-id^="cb:"]').count(), 2)
    await openWin(p, { t: 'crewbill', id }); await p.waitForTimeout(300); is(T('she sees what Yakov took off, and why'), await says(1, '[data-bill-say]'), 'Not approved: The back wall isn’t grouted'); await shot(p, `crewbill-${size}-hudy`)
    await p.click(V('[data-bill-ok]')); await p.waitForTimeout(500); x = await bill(); is(T('approved, and in each job’s history'), [x.state, x.approved.by, await st(p, (s) => (s.hist['119'] || []).some((h) => /Philip’s bill approved, \$1,950/.test(h.title)))], ['approved', 'accounting', true])
    await openWin(p, { t: 'crewbill', id }); await p.waitForTimeout(300); await p.click(V('[data-bill-paid]')); await p.waitForTimeout(400); is(T('paid'), (await bill()).state, 'paid')
    /* beside it: what the daily updates of that week show */
    await openWin(p, { t: 'crewbill', id: await st(p, (s) => s.bills.find((y) => y.crew === 'leo').id) }); await p.waitForTimeout(300); const ups = p.locator(V('[data-bill-days] > button')); if (await ups.count()) { is(T('the daily updates that week, beside it'), await ups.innerText(), (t) => /The daily updates that week show \$[\d,]+ of his work/.test(t)); await ups.click(); await p.waitForTimeout(250); await ups.scrollIntoViewIfNeeded(); await shot(p, `crewbill-${size}-days`) } else is(T('the daily updates that week, beside it'), 'not there')
    /* the pay page, the owner's */
    await as('owner', 'pay'); await shot(p, `crewbill-${size}-page`); const rows = () => p.evaluate(() => [...document.querySelectorAll('[data-pay-row]')].map((e) => [e.dataset.payRow, e.dataset.payState]))
    is(T('it opens on the week with a bill waiting'), (await rows()).map((y) => y.join(' ')).sort(), ['alex approved', 'leo checked'])
    await p.click('[aria-label="Week after"]'); await p.waitForTimeout(300); const now = await rows(); is(T('this week: his, and whoever is working and didn’t send one'), [now.some((y) => y.join() === 'philip,paid'), now.some((y) => y[1] === 'none')], [true, true]); await shot(p, `crewbill-${size}-page2`)
    const ask = p.locator(V('[data-pay-row][data-pay-state=none] [data-ask-bill]')).first(), who = await ask.getAttribute('data-ask-bill'); if (who === 'leo') { await ask.click(); await p.waitForTimeout(300); is(T('asked: his WhatsApp opens, with his page in it'), [await p.evaluate(() => /what did you finish this week/.test(window.__went.at(-1)) && /\/p\/b\.leo\./.test(window.__went.at(-1))), await p.locator(V('[data-asked]')).first().innerText()], [true, (t) => 1]) } else is(T('someone without a number: it asks for one'), await ask.innerText(), (t) => /Ask him|Add number/.test(t))
    /* what he sees, and the day they come in */
    await openWin(p, { t: 'billpage', crew: 'leo' }); await p.waitForTimeout(900); is(T('his page, shown before anything goes'), await p.frameLocator('iframe').locator('.b').count(), (n) => n > 2); await shot(p, `crewbill-${size}-sees`); await p.locator('[data-tab=wa]:visible').click(); await p.waitForTimeout(250); is(T('and the message with it'), await p.locator(V('[data-wa-bubble]')).innerText(), (t) => /what did you finish this week/.test(t))
    await p.evaluate(() => window.__store.getState().commit((s) => { s.rules.billDay = 1; s.rules.billAsked = {} }, undefined, { undo: false })); await as('accounting', 'today'); is(T('on its day: ask for them, on Hudy’s Today'), await p.locator('[data-todo-id=billask]').count(), 1); await openWin(p, { t: 'payweek' }); await p.waitForTimeout(400); await shot(p, `crewbill-${size}-ask`)
    await p.locator(V('[data-bills-ask-row=leo] [data-ask-bill]')).click(); await p.waitForTimeout(300); is(T('one tap for each: his WhatsApp opens with his page in it, and it says he was asked'), [await p.evaluate(() => /what did you finish this week/.test(window.__went.at(-1)) && /b\.leo\./.test(window.__went.at(-1))), /Asked/.test(await p.locator('[data-bills-ask-row=leo]').innerText())], [true, true]); await as('owner', 'pay')
    /* sent back */
    await p.evaluate((id) => window.__store.getState().commit((s) => { const y = s.bills.find((z) => z.id === id); y.state = 'sent'; delete y.checked; delete y.approved; delete y.paid }, undefined, { undo: false }), id); await openWin(p, { t: 'crewbill', id }); await p.waitForTimeout(400)
    await p.click(V('[data-bill-return]')); await p.waitForTimeout(150); await p.fill(V('[data-bill-back] input'), 'The edges aren’t in yet'); await p.waitForTimeout(150); await shot(p, `crewbill-${size}-back`); await p.click(V('[data-bill-back-go]')); await p.waitForTimeout(500); x = await bill()
    is(T('sent back to him, with why, and his WhatsApp opens with it'), [x.state, x.back.say, await p.evaluate(() => /needs a fix: The edges aren’t in yet/.test(window.__went.at(-1)))], ['back', 'The edges aren’t in yet', true])
    /* the office puts one in */
    await openWin(p, { t: 'crewbillnew', crew: 'leo' }); await p.waitForTimeout(400); await p.locator(V('[data-billnew-line] [role=checkbox]')).first().click(); await p.waitForTimeout(150); await p.locator(V('[data-billnew-much]')).first().fill('50'); await p.waitForTimeout(150); await shot(p, `crewbill-${size}-new`)
    is(T('put in for him: so much of a line'), (await p.locator(V('[data-billnew-go]')).innerText()).trim(), 'Put in $750'); await p.click(V('[data-billnew-go]')); await p.waitForTimeout(500)
    is(T('it’s his bill of this week, to check'), await st(p, (s) => { const y = s.bills.filter((z) => z.crew === 'leo').at(-1); return [y.state, y.by, y.lines.length] }), ['sent', 'ys', 1])
    await openWin(p, { t: 'ipo', id: 'IPO-2385' }); await p.waitForTimeout(400); const sec = p.locator(V('[data-ipo-bills]')); await sec.scrollIntoViewIfNeeded(); await p.waitForTimeout(150); await shot(p, `crewbill-${size}-po`); is(T('on his PO: what’s billed so far'), (await sec.innerText()).replace(/\s+/g, ' '), (t) => /Billed so far \$[\d,]+ of \$29,300/.test(t)); await p.click(V('[data-ipo-bill-new]')); await p.waitForTimeout(400)
    await p.locator('[role=tab]:visible', { hasText: 'Billed before' }).click(); await p.waitForTimeout(150); await p.locator(V('[data-billnew-line] [role=checkbox]')).first().click(); await p.waitForTimeout(150); await p.click(V('[data-billnew-go]')); await p.waitForTimeout(400)
    is(T('billed before: counted on his PO, in no week'), await st(p, (s) => { const y = s.bills.at(-1); return [y.before, y.state, y.crew] }), [true, 'paid', 'alex'])
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
