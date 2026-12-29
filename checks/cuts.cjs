/* words cut with "…" anywhere: every page and every window, on a phone and a computer. SAY=1 lists them */
const { start, open, openWin, is, done } = require('./lib.cjs')
const fs = require('fs')
const src = fs.readFileSync(__dirname + '/gallery.cjs', 'utf8')
const cuts = (p) => p.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => { const c = getComputedStyle(e); if (!e.getClientRects().length || e.closest('[aria-hidden="true"]')) return false; const cl = c.webkitLineClamp && c.webkitLineClamp !== 'none'; return ((c.textOverflow === 'ellipsis' && c.overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1 && c.whiteSpace !== 'normal') || (cl && e.scrollHeight > e.clientHeight + 2)) && e.innerText?.trim() && e.tagName !== 'INPUT' }).map((e) => e.innerText.trim().replace(/\s+/g, ' ').slice(0, 90)))
const wide = (p) => p.evaluate(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('body *')].filter((e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right <= w + 1.5) return false; if (getComputedStyle(e).visibility === 'hidden') return false; for (let q = e.parentElement; q; q = q.parentElement) { const c = getComputedStyle(q); if (/(auto|scroll|hidden|clip)/.test(c.overflowX)) { const b = q.getBoundingClientRect(); if (b.right <= w + 1.5) return false } } return true }).slice(0, 3).map((e) => (e.innerText || e.className || e.tagName).toString().trim().replace(/\s+/g, ' ').slice(0, 60)) })
;(async () => {
  const b = await start(); let all = 0, off = 0
  for (const size of (process.env.ONLY || 'phone,desk').split(',')) {
    let p = await open(b, size, { scale: 1 }); const seen = {}
    const note = async (where) => { const c = [...new Set(await cuts(p))], w = await wide(p); if (c.length || w.length) seen[where] = [c, w]; all += c.length; off += w.length }
    for (const page of ['today', 'inbox', 'jobs', 'projects', 'schedule', 'tile', 'pos', 'leads', 'estimates', 'money', 'pay', 'directory', 'contacts', 'items', 'reports', 'team', 'settings']) { await p.evaluate((g) => window.__store.getState().go({ page: g }), page); await p.waitForTimeout(450); await note('page ' + page) }
    await p.evaluate(() => window.__store.getState().go({ page: 'today' }))
    for (const j of ['530', '118', '2385']) { await p.evaluate((id) => window.__store.getState().open({ t: 'job', id }), j); await p.waitForTimeout(500)
      const n = await p.locator('[role="dialog"] [role="tab"]').count(); for (let i = 0; i < n; i++) { await p.locator('[role="dialog"] [role="tab"]').nth(i).click().catch(() => {}); await p.waitForTimeout(250); await note(`job ${j} ${(await p.locator('[role="dialog"] [role="tab"]').nth(i).innerText().catch(() => i))}`) }
      await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(150) }
    /* the windows of the gallery */
    const x = await p.evaluate(() => { const s = window.__store.getState(); const room = Object.entries(s.rooms).find(([, r]) => r.some((q) => (q.surfaces || []).length)); const r = room?.[1].find((q) => (q.surfaces || []).length); const tiles = Object.entries(s.tiles).flatMap(([j, ts]) => (Array.isArray(ts) ? ts : Object.values(ts)).map((t) => ({ j, tag: t.tag }))); return { tiles, room: room?.[0], rname: r?.name, sname: r?.surfaces?.[0]?.name, mats: s.mats.map((m) => m.id), short: s.shortages[0]?.id, verify: s.tasks.find((t) => /verify/i.test(t.type + t.title))?.id } })
    const j = '118', tag = x.tiles.find((t) => t.j === '530') || x.tiles[0]
    const W = eval('(' + src.slice(src.indexOf('const W = {') + 10, src.indexOf('\n    }\n', src.indexOf('const W = {')) + 6) + ')')
    for (const [k, w] of Object.entries(W)) { try { await openWin(p, w); await note('window ' + k); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(80) } catch { await p.context().close(); p = await open(b, size, { scale: 1 }) } }
    if (process.env.SAY) for (const [k, [c, w]] of Object.entries(seen)) console.log(`${size} · ${k}\n${c.map((y) => '     … ' + y).join('\n')}${w.length ? `\n     → off the edge: ${w.join(' | ')}` : ''}`)
    console.log(size, Object.keys(seen).length, 'places with cut words'); await p.context().close()
  }
  console.log('cut', all, 'off the edge', off); await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
