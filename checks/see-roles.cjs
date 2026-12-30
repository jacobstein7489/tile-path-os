/* every line of everyone's Today, opened right in the list: one picture each */
const { start, open, st, shot } = require('./lib.cjs')
;(async () => {
  const b = await start(), who = (process.env.ROLE || 'owner,office,site,materials,accounting,takeoff,estimator').split(',')
  for (const role of who) {
    const p = await open(b, 'phone', { scale: 1 }); await p.evaluate((r) => window.__store.getState().setRole(r), role); await p.waitForTimeout(700)
    for (const tab of ['Today', 'Later']) {
      if (tab === 'Later') { const l = p.locator('button:visible', { hasText: /Later/ }).first(); if (!(await l.count())) continue; await l.click(); await p.waitForTimeout(400) }
      const n = await p.locator('[data-todo]').count(); console.log(role, tab, n)
      for (let i = 0; i < Math.min(n, 14); i++) {
        await p.evaluate(() => { document.querySelector('[data-here-fold]')?.click() }); await p.waitForTimeout(120)
        const r = p.locator('[data-todo]').nth(i), words = (await r.innerText().catch(() => '')).replace(/\n/g, ' ').slice(0, 60); await r.scrollIntoViewIfNeeded(); await r.click({ position: { x: 130, y: 14 } }).catch((e) => console.log('no', words)); await p.waitForTimeout(450)
        const m = await st(p, (s) => s.modals.map((x) => x.t)), here = await p.evaluate(() => { const e = document.querySelector('[data-here]'); return e && { k: e.dataset.here, h: Math.round(e.getBoundingClientRect().height), cut: e.scrollWidth - e.clientWidth } })
        console.log(' ', i, words, '|', m.join() || '-', '|', JSON.stringify(here)); if (here) { const f = `role-${role}-${tab}-${i}`; await p.locator('[data-here]').screenshot({ path: `${__dirname}/../pics/${f}.png` }) } else await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(150)
      }
    }
    if (p.errs.length) console.log('ERRORS', role, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
