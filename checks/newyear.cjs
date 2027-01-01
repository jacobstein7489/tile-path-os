/* (Jan 1, 2027) the first days of a year: nothing on any page reads a December day as a year away, or a January one as a year late */
const { start, open, seedQb, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const ODD = [/\bNaN\b/, /\bInvalid\b/, /\bundefined\b/, /\b[3-9]\d\d days\b/, /\b\d{4,} days\b/, /(Nov|Dec) \d{1,2}, 2027/, /\b(Nov|Dec) \d{1,2}, 2028/, /Jan \d{1,2}, 2026/, /Jan \d{1,2}, 2028/, /\bin (1[1-9]|[2-9]\d) (months|weeks)\b/, /\b(1[1-9]|[2-9]\d) months\b/]
;(async () => {
  const b = await start()
  for (const today of (process.env.DAYS || '2027-01-01,2027-01-04').split(',')) for (const size of ['desk', 'phone']) {
    const T = (x) => `${today} ${size}: ${x}`, p = await open(b, size, { scale: 1, today }); await seedQb(p)
    await p.evaluate(() => window.__store.getState().commit((s) => {
      /* kept in December, the way the app keeps them: a day of this month with its year, one of last month with none */
      const J = Object.values(s.jobs).filter((j) => j.stage === 'installation'); if (J[0]) { J[0].dates = { start: 'Dec 14', finish: 'Jan 15, 2027' } } if (J[1]) J[1].dates = { start: 'Dec 21', finish: 'Dec 30' }
      s.tasks.unshift({ id: 'ny1', jobId: J[0]?.id, title: 'Call about the saddle', type: 'Field', owner: 'ys', for: ['owner'], state: 'now', due: 'Dec 30', log: [{ date: 'Dec 29', time: '5:09 PM', who: 'ys', text: 'Created' }] }, { id: 'ny2', jobId: J[0]?.id, title: 'Order the trim', type: 'Field', owner: 'ys', for: ['owner'], state: 'now', due: 'Jan 5, 2027', log: [{ date: 'Dec 29', time: '5:10 PM', who: 'ys', text: 'Created' }] })
    }, undefined, { undo: false })); await p.waitForTimeout(300)
    const odd = async (where) => { const t = await p.evaluate(() => document.body.innerText); return ODD.map((r) => { const m = t.match(new RegExp(`.{0,40}${r.source}.{0,30}`)); return m ? `${where}: ${m[0]}` : '' }).filter(Boolean) }
    const bad = []
    for (const role of ['owner', 'site', 'accounting']) {
      await p.evaluate((r) => window.__store.getState().setRole(r), role); await p.waitForTimeout(250)
      for (const page of ['today', 'inbox', 'projects', 'schedule', 'tile', 'pos', 'leads', 'estimates', 'billing', 'crewpay', 'clients', 'subs', 'items', 'reports']) {
        await p.evaluate((page) => { const s = window.__store.getState(); s.closeAll(); s.go({ page }) }, page); await p.waitForTimeout(260); bad.push(...(await odd(`${role} ${page}`)))
      }
    }
    await p.evaluate(() => window.__store.getState().setRole('owner'))
    const ids = await st(p, (s) => ({ jobs: Object.keys(s.jobs).slice(0, 14), ipos: s.ipos.slice(0, 6).map((x) => x.id), ests: s.estimates.slice(0, 5).map((x) => x.id) }))
    for (const id of ids.jobs) { await openWin(p, { t: 'job', id }); await p.waitForTimeout(260); bad.push(...(await odd(`job ${id}`))); await st(p, (s) => s.closeAll()) }
    for (const id of ids.ipos) { await openWin(p, { t: 'ipo', id }); await p.waitForTimeout(220); bad.push(...(await odd(`po ${id}`))); await st(p, (s) => s.closeAll()) }
    for (const id of ids.ests) { await openWin(p, { t: 'estimate', id }); await p.waitForTimeout(220); bad.push(...(await odd(`estimate ${id}`))); await st(p, (s) => s.closeAll()) }
    is(T('no day a year off, anywhere'), [...new Set(bad)], [])
    const due = await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/lib/today.ts`).catch(() => null); return m ? ['Dec 30', 'Jan 5, 2027', 'Jan 5', 'Dec 1'].map((x) => m.isoFromLabel(x)) : null }, APP).catch(() => null)
    is(T('what a day means'), due, ['2026-12-30', '2027-01-05', '2027-01-05', '2026-12-01'])
    await p.evaluate(() => { const s = window.__store.getState(); s.closeAll(); s.go({ page: 'today' }) }); await p.waitForTimeout(400); await shot(p, `newyear-${today}-${size}`)
    is(T('a to-do for Dec 30 is late, and still here'), await p.evaluate(() => /Call about the saddle/.test(document.body.innerText)), true)
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
