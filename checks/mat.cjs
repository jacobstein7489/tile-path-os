/* a materials PO in the PO window: pictures of every stage */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 1.5 : 1 })
    const W = (s) => p.locator('[role="dialog"]').last().locator(s), shut = () => p.evaluate(() => window.__store.getState().closeAll()).then(() => p.waitForTimeout(250))
    for (const id of ['PO-1045', 'PO-1041', 'PO-1042', 'PO-1039', 'PO-1036']) { await openWin(p, { t: 'po', id }); await shot(p, `mat-${size}-${id}`); await shut() }
    await openWin(p, { t: 'po', id: 'PO-1045' }); is(size + ': who it goes to', await W('[data-po-who]').innerText(), 'Infinity'); is(size + ': how much', (await W(size === 'phone' ? '[data-po-top]' : '[data-po-side]').innerText()), (x) => /\$1,374/.test(x) && /114 Park Place/.test(x))
    await W('[data-po-more]').click(); await p.waitForTimeout(200); await p.locator('[data-po-change]').click(); await p.waitForTimeout(250); await shot(p, `mat-${size}-edit`); await shut()
    await openWin(p, { t: 'ipo', id: 'IPO-119' }); await shot(p, `mat-${size}-ipo`); if (size === 'phone') is('phone: whose PO it is', await W('[data-po-sum-of]').innerText(), 'Philip’s pay'); await shut()
    is(size + ': no errors', p.errs.slice(0, 3), []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
