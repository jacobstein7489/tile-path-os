/* the page's name is said once at its top, on every screen: a phone, a tablet standing and lying, a computer */
const { start, open, shot, is, done, SIZES } = require('./lib.cjs')
;(async () => {
  SIZES.land = { width: 1180, height: 820 }
  const b = await start()
  for (const size of (process.env.ONLY || 'phone,ipad,land,desk').split(',')) {
    const p = await open(b, size, { scale: 1 })
    for (const page of ['today', 'inbox', 'projects', 'upcoming', 'tile', 'pos', 'estimates', 'leads', 'money', 'pay', 'items', 'clients', 'reports', 'settings']) {
      await p.evaluate((page) => window.__store.getState().go({ page }), page); await p.waitForTimeout(350)
      const x = await p.evaluate(() => { const seen = (e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < 260 && c.visibility !== 'hidden' && +c.opacity > 0.05 && !e.closest('nav, aside') && !e.closest('[aria-hidden=true]') && !e.closest('[role=tablist], [data-stat], [data-bubbles], [data-page-top]') }, own = (e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.trim()).join(' ').trim(); const h = [...document.querySelectorAll('h1,[data-phone-title]')].reverse().find(seen), t = h?.innerText.trim(); return { t, n: !t ? 0 : [...document.querySelectorAll('body *')].filter((e) => own(e) === t && seen(e)).map((e) => { const r = e.getBoundingClientRect(); return `${e.tagName} ${Math.round(r.left)},${Math.round(r.top)}` }) } })
      is(`${size} ${page}: "${x.t}" once`, (x.n || []).length <= 1 || x.n, true); if ((x.n || []).length > 1) await shot(p, `twice-${size}-${page}`)
    }
    is(`${size}: no errors`, p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
