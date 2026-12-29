/* a bill's window: what it says, what can be done, paying it, changing it; the same on a phone */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 1.5 : 1 })
    const W = (s) => p.locator('[role="dialog"]').last().locator(s)
    const shut = () => p.evaluate(() => window.__store.getState().closeAll()).then(() => p.waitForTimeout(250))
    for (const [k, id] of Object.entries({ out: 'dep530', todo: 'dep115', part: 'depwilk', req: 'req119', gc: 'req118', later: 'fin828', change: 'co118', po: 'custpo114', paid: 'paid119', ret: 'retmill' })) { await openWin(p, { t: 'money', id }); await shot(p, `bill-${size}-${k}`); await shut() }
    await openWin(p, { t: 'money', id: 'dep530' })
    is(size + ': the amount on top', await W('[data-bill-amount]').innerText(), '$10,860')
    is(size + ': the job and that it is a bill', (await W('[data-win-band-row]').innerText()).replace(/\s+/g, ' ').trim(), (x) => /530 Mark/.test(x) && /Bill/.test(x))
    is(size + ': where it stands', await W('[data-bill-where]').innerText(), (x) => /Deposit 20%\. Sent, not paid yet/.test(x))
    is(size + ': who it is for', await W('[data-bill-client]').innerText(), 'Mark Properties')
    is(size + ': its invoice', await W('[data-bill-ref]').innerText(), '#1038')
    is(size + ': two buttons', await W('[data-win-actions] button').allInnerTexts(), ['Send a reminder', 'They paid'])
    /* a part of it */
    await W('[data-bill-pay]').click(); await p.waitForTimeout(250)
    is(size + ': the whole bill unless typed', await p.locator('[data-bill-pay-box] p').innerText(), 'That’s the whole bill.')
    await p.locator('[data-bill-pay-amount]').fill('20000'); is(size + ': more than is open is not taken', await p.locator('[data-bill-paid]').isDisabled(), true)
    await p.locator('[data-bill-pay-amount]').fill('4000'); is(size + ': what stays open', await p.locator('[data-bill-pay-box] p').innerText(), '$6,860 stays open.')
    await shot(p, `bill-${size}-pay`); await p.locator('[data-bill-paid]').click(); await p.waitForTimeout(400)
    is(size + ': the payment is on it', await st(p, (s) => { const m = s.money.find((x) => x.id === 'dep530'); return [m.paid, m.state] }), [4000, 'waiting'])
    await shut(); await openWin(p, { t: 'money', id: 'dep530' }); is(size + ': and it says so', await W('[data-bill-where]').innerText(), (x) => /\$4,000 paid, \$6,860 still open/.test(x))
    /* changed */
    await W('[data-win-more]').click(); await p.waitForTimeout(200); await p.locator('[data-bill-change]').click(); await p.waitForTimeout(250)
    await W('[data-bill-edit-amount]').fill('12000'); await shot(p, `bill-${size}-edit`); await W('[data-bill-edit-save]').click(); await p.waitForTimeout(300)
    is(size + ': the new amount', await W('[data-bill-amount]').innerText(), '$12,000')
    /* a note on it */
    await W('[data-bill-note]').count(); await p.locator('[data-note-box] input').last().fill('He pays on Friday'); await p.locator('[data-note-add]').last().click(); await p.waitForTimeout(250)
    is(size + ': a note stays on it', await st(p, (s) => s.money.find((x) => x.id === 'dep530').log.at(-1).text), 'He pays on Friday')
    await shot(p, `bill-${size}-note`); await shut()
    /* not sent yet */
    await openWin(p, { t: 'money', id: 'dep115' }); is(size + ': not sent: send it, or it is there already', await W('[data-win-actions] button').allInnerTexts(), ['Send the invoice', 'Remind Accounting'])
    await W('[data-win-more]').click(); await p.waitForTimeout(200); is(size + ': already in QuickBooks: under ···', await p.locator('[data-bill-there-open]').count(), 1); await p.keyboard.press('Escape'); await p.waitForTimeout(200)
    await W('[data-bill-out]').click(); await p.waitForTimeout(400); is(size + ': it asks before it goes', await p.locator('[data-bill-ask]').count(), 1); await shut()
    /* paid: nothing to press */
    await openWin(p, { t: 'money', id: 'paid119' }); is(size + ': paid: nothing to press', await W('[data-win-actions] button').count(), 0); await shut()
    /* accounting: a draft goes to the PM */
    is(size + ': no errors', p.errs.slice(0, 3), []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
