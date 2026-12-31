/* the small windows around Leads, to look at: whose project, the goals, + New, the search on top, an iPad. Made-up people */
const { start, open, openWin, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone,ipad').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 2 : 1 })
    await p.evaluate(() => { window.__store.getState().commit((s) => { const day = (n) => new Date(Date.UTC(2026, 11, 28 + n)).toISOString().slice(0, 10); s.leads = ['Sam Ortiz|Ortiz Builders|reach', 'Dana Wells|Wells Construction|reached', 'Max Romano|Romano and Sons|talking', 'Oak & Pine|Oak & Pine|price'].map((x, i) => { const [name, company, step] = x.split('|'); return { id: 'l' + i, name, company, phone: `732555011${i}`, kind: 'new', step, owner: 'ys', next: i ? day(i - 1) : undefined, made: day(-4), log: [{ date: day(-4), who: 'ys', what: 'Added' }, ...(i ? [{ date: day(-1), who: 'ys', what: 'Called. Interested', kind: 'call', first: true }] : [])], projects: i === 2 ? [{ id: 'p', address: '88 Ocean Ave, Long Branch, NJ', name: 'The hotel lobby', step: 'new', made: day(-2) }, { id: 'q', address: '14 Sample Ave, Lakewood, NJ', step: 'new', made: day(-2) }] : [] } }) }, undefined, { undo: false }); window.__store.getState().go({ page: 'leads' }) })
    await p.waitForTimeout(700); await shot(p, `leadsb-${size}-1`)
    await openWin(p, { t: 'leadpick', address: '412 Sample Avenue, Lakewood, NJ' }); await shot(p, `leadsb-${size}-2`); await st(p, (s) => s.closeAll()); await p.waitForTimeout(250)
    await openWin(p, { t: 'leadgoal' }); await shot(p, `leadsb-${size}-3`); await st(p, (s) => s.closeAll()); await p.waitForTimeout(250)
    await openWin(p, { t: 'lead', id: 'l2' }); await shot(p, `leadsb-${size}-4`); await st(p, (s) => s.closeAll()); await p.waitForTimeout(250)
    await openWin(p, { t: 'new' }); await p.click('[data-new-more]'); await p.waitForTimeout(300); await shot(p, `leadsb-${size}-5`); await st(p, (s) => s.closeAll()); await p.waitForTimeout(250)
    await p.evaluate(() => window.__store.getState().setPalette(true)); await p.waitForTimeout(300); await p.keyboard.type('roma'); await p.waitForTimeout(300); await shot(p, `leadsb-${size}-6`)
    console.log(size, p.errs); await p.context().close()
  }
  await b.close(); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
