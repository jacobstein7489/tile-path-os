/* what each login sees: every report its own tick; the menu, the pages and the reports follow it */
const { start, open, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 1.5 : 1 })
    const role = async (r) => { await p.evaluate((r) => window.__store.getState().setRole(r), r); await p.waitForTimeout(250) }, go = async (page, o = {}) => { await p.evaluate(([g, o]) => window.__store.getState().go({ page: g, ...o }), [page, o]); await p.waitForTimeout(450) }
    const menu = () => p.evaluate(() => [...document.querySelectorAll('aside nav button, nav[aria-label="Main"] button')].map((e) => e.innerText.trim().split('\n')[0]).filter(Boolean))
    const reports = () => p.evaluate(() => [...document.querySelectorAll('[data-report-line], [data-reports-home] button')].map((e) => e.innerText.trim().split('\n')[0]))
    /* the start: the books see the money, the site manager the crews */
    await role('accounting'); await go('profit'); is(size + ': accounting starts with the money and commissions', await reports(), ['Profit by project', 'Invoiced and paid', 'Who owes us', 'Win rate', 'Commissions']); await shot(p, `logins-${size}-acc`)
    await role('site'); await go('profit'); is(size + ': the site manager: right on what’s outstanding', await p.locator('[data-reports="open"]').count(), 1)
    await role('owner'); await go('profit'); is(size + ': the admin has them all, no On time', await reports(), ['Outstanding by job', 'Where the crews are', 'Profit by project', 'Invoiced and paid', 'Who owes us', 'Win rate', 'Commissions']); await shot(p, `logins-${size}-owner`)
    /* ticked by hand */
    await go('settings', { tab: 'access' }); await shot(p, `logins-${size}-ticks`)
    const pick = async (r) => { if (size === 'phone') { await p.locator('[data-access-phone] button').first().click(); await p.waitForTimeout(200); await p.getByRole('option', { name: r }).first().click().catch(async () => { await p.getByText(r, { exact: true }).last().click() }); await p.waitForTimeout(200) } }
    const tick = async (k) => { await p.locator(`[data-access="${k}"]`).locator('visible=true').first().click(); await p.waitForTimeout(150) }
    await pick('Accounting'); await tick('accounting:r-profit'); await tick('accounting:r-winrate')
    await pick('Sales manager'); await tick('sales:r-commissions'); await tick('sales:r-winrate')
    is(size + ': kept', await st(p, (s) => [[...s.rules.reportsFor.accounting].sort(), [...s.rules.reportsFor.sales].sort(), [...s.access.accounting, ...s.access.sales].filter((k) => /^r-/.test(k))]), [['r-billed', 'r-commissions', 'r-owed'], ['r-commissions', 'r-winrate'], []])
    await role('accounting'); await go('profit'); is(size + ': accounting: what is left', await reports(), ['Invoiced and paid', 'Who owes us', 'Commissions'])
    await go('profit', { id: 'profit' }); is(size + ': a link to one that was taken away: the list, not it', await p.locator('[data-reports="profit"]').count(), 0)
    await role('sales'); if (size === 'desk') is('desk: the sales manager has Reports in the menu', (await menu()).includes('Reports'), true); await go('profit'); is(size + ': the sales manager sees the two', await reports(), ['Win rate', 'Commissions'])
    await go('profit', { id: 'commissions' }); is(size + ': and opens Commissions', await p.locator('[data-reports="commissions"]').count(), 1); await shot(p, `logins-${size}-comm`)
    await role('estimator'); if (size === 'desk') is('desk: an estimator has none: no Reports in the menu', (await menu()).includes('Reports'), false)
    await go('profit'); is(size + ': and its page is his Today', await p.locator('[data-reports], [data-reports-home]').count(), 0)
    /* all off, then back to the usual */
    await role('owner'); await go('settings', { tab: 'access' }); await pick('Site manager'); await tick('site:r-crews'); await tick('site:r-open'); is(size + ': none ticked stays none', await st(p, (s) => s.rules.reportsFor.site.filter((k) => !k.startsWith('-'))), [])
    await role('site'); await go('profit'); is(size + ': the site manager: no reports then', await p.locator('[data-reports], [data-reports-home]').count(), 0)
    is(size + ': no errors', p.errs.slice(0, 3), []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
