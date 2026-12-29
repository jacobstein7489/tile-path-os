/* the project page, a job in each stage, every tab: ONLY=desk,phone JOBS=530,118 TABS=… */
const { start, open, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 1 })
    for (const id of (process.env.JOBS || '530,114,118,2385').split(',')) {
      await p.evaluate((id) => window.__store.getState().open({ t: 'job', id }), id); await p.waitForTimeout(700)
      const tabs = await p.evaluate(() => [...document.querySelectorAll('[role="tab"], [data-tab]')].map((e) => e.textContent.trim()).slice(0, 14))
      if (process.env.SAY) console.log(id, JSON.stringify(tabs))
      const want = process.env.TABS ? process.env.TABS.split(',') : [tabs[0]]
      for (const t of want) { if (!t) { await shot(p, `job-${size}-${id}`); continue }
        const el = p.locator('[role="tab"], [data-tab]').filter({ hasText: t }).first(); if (await el.count()) { await el.click().catch(() => {}); await p.waitForTimeout(400) }
        await shot(p, `job-${size}-${id}-${t.replace(/[^a-z]/gi, '').toLowerCase()}`)
        if (process.env.LONG) { const h = await p.evaluate(() => { const el = [...document.querySelectorAll('[role="dialog"] *')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; if (!el) return 0; el.scrollTop = 99999; return el.scrollHeight }); if (h) { await p.waitForTimeout(250); await shot(p, `job-${size}-${id}-${t.replace(/[^a-z]/gi, '').toLowerCase()}-end`) } }
      }
      await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(150)
    }
    console.log(size, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
