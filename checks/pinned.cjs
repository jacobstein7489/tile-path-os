/* nothing shows over a pinned line while the rest scrolls under it (Dec 29, Jacob: "it's like scrolling behind it").
   Every page and the big windows, a computer and a phone: scrolled a few times; over each pinned line there's nothing but
   another pinned one */
const { start, open, seedQb, openWin, is, done, shot } = require('./lib.cjs')
const look = () => {
  const out = []
  const scrollers = [...document.querySelectorAll('*')].filter((e) => { const c = getComputedStyle(e); return /auto|scroll/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 24 && e.clientHeight > 120 && e.getClientRects().length })
  const root = document.scrollingElement
  const all = [...scrollers, ...(root.scrollHeight > root.clientHeight + 24 ? [root] : [])]
  for (const sc of all) {
    const box = sc === root ? { top: 0, left: 0, right: innerWidth, bottom: innerHeight } : sc.getBoundingClientRect()
    const pins = [...(sc === root ? document : sc).querySelectorAll('*')].filter((e) => getComputedStyle(e).position === 'sticky' && getComputedStyle(e).top !== 'auto' && e.getClientRects().length)
    const mine = pins.filter((e) => { let x = e.parentElement; while (x && x !== document.documentElement) { if (/auto|scroll|hidden/.test(getComputedStyle(x).overflowY) && x !== document.body) return x === sc; x = x.parentElement } return sc === root })
    for (const to of [40, 140, 300, 520]) {
      sc.scrollTop = to
      for (const e of mine) {
        const r = e.getBoundingClientRect(); if (r.bottom < box.top || r.top > box.bottom || !r.width) continue
        const at0 = r.top, was = sc.scrollTop; sc.scrollTop = to + 6; const went = sc.scrollTop - was, at1 = e.getBoundingClientRect().top; sc.scrollTop = to
        if (went < 2) continue /* the end of a short page: nothing moves, so nothing can be told from it */
        if (Math.abs(at0 - at1) > 1) continue /* not pinned right now */
        for (let y = box.top + 1.5; y < r.top - 1; y += 3) for (const f of [0.03, 0.12, 0.3, 0.6, 0.9]) {
          const el = document.elementFromPoint(r.left + r.width * f, y)
          if (!el || el === sc || !sc.contains(el) || el.contains(e)) continue
          let x = el, pinned = false; while (x && x !== sc) { if (/sticky|fixed/.test(getComputedStyle(x).position)) pinned = true; x = x.parentElement }
          if (pinned) continue
          const t = (el.innerText || '').trim().slice(0, 40), bg = getComputedStyle(el).backgroundColor
          out.push({ pin: (e.getAttribute('data-list-head') !== null ? 'list-head ' : '') + (e.className || '').toString().slice(0, 60), words: (e.innerText || '').trim().slice(0, 30), over: t || bg, gap: Math.round(r.top - box.top), to })
          y = 1e9; break
        }
      }
    }
    sc.scrollTop = 0
  }
  const seen = new Set(); return out.filter((o) => { const k = o.pin + o.words; if (seen.has(k)) return false; seen.add(k); return true })
}
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const p = await open(b, size); await seedQb(p)
    const PAGES = ['today', 'inbox', 'projects', 'estimates', 'pos', 'crews', 'schedule', 'contacts', 'items', 'money', 'reports', 'settings', 'materials', 'leads', 'upcoming', 'field', 'subs', 'clients']
    for (const pg of PAGES) {
      await p.evaluate((pg) => { const s = window.__store.getState(); s.closeAll(); s.go({ page: pg }) }, pg); await p.waitForTimeout(350)
      const bad = await p.evaluate(look); is(`${size} ${pg}`, bad, []); if (bad.length) await shot(p, `pin-${size}-${pg}`)
    }
    const draft = await p.evaluate(() => { const s = window.__store.getState(); s.go({ page: 'pos' }); return null })
    const WINS = [['po made', { t: 'book', jobId: 'harbor', crew: 'alex', ests: ['e1'] }], ['po out', null], ['estimate', { t: 'qbest', id: 'e1' }], ['project scope', { t: 'job', id: '119', tab: 'scope' }], ['project progress', { t: 'job', id: '119', tab: 'progress' }], ['project people', { t: 'job', id: '119', tab: 'people' }], ['project tiles', { t: 'job', id: '119', tab: 'materials' }], ['project billing', { t: 'job', id: '119', tab: 'billing' }], ['project files', { t: 'job', id: '119', tab: 'files' }], ['project photos', { t: 'job', id: '119', tab: 'photos' }], ['update', { t: 'daily', jobId: '119' }], ['route', { t: 'rounds' }]]
    for (const [name, w] of WINS) {
      await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(150)
      let win = w
      if (!win) { const id = await p.evaluate(() => { const s = window.__store.getState(); return (s.ipos.find((x) => x.lines.length > 5 && x.status !== 'Draft') || s.ipos.find((x) => x.status !== 'Draft')).id }); win = { t: 'ipo', id } }
      await openWin(p, win); await p.waitForTimeout(250)
      if (name === 'po out') { const o = await p.$('[data-po-fold=open]'); if (o) { await o.click(); await p.waitForTimeout(150) } }
      const bad = await p.evaluate(look); is(`${size} ${name}`, bad, []); if (bad.length) await shot(p, `pin-${size}-${name.replace(/ /g, '-')}`)
    }
    if (p.errs.length) console.log(p.errs.slice(0, 5))
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
