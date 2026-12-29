/* the side menu always shows whole: every height a laptop has, nothing scrolls, nothing is cut, no scrollbar */
const { start, open, is, done, shot } = require('./lib.cjs')
;(async () => { const b = await start(), p = await open(b, 'desk')
  for (const [w, h] of [[1920, 1080], [1728, 1000], [1576, 856], [1512, 860], [1470, 830], [1440, 789], [1536, 730], [1440, 700], [1366, 650], [1366, 625], [1280, 600], [1280, 585]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(120)
    const r = await p.evaluate(() => { const n = document.querySelector('[data-side-nav]'), f = document.querySelector('[data-side-menu]').getBoundingClientRect(); const cut = [...document.querySelectorAll('[data-menu-item] span')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent); return { over: n.scrollHeight - n.clientHeight, row: document.querySelector('[data-menu-item]').offsetHeight, bar: n.offsetWidth - n.clientWidth, cut, all: Math.round(f.height) } })
    is(`${w}×${h}: the whole menu shows`, [r.over <= 0, r.bar, r.cut], [true, 0, []]); console.log(`${w}×${h}`, 'spare', -r.over, 'line', r.row)
    if (process.env.SEE) await shot(p, `menu-${h}`)
  }
  await b.close(); process.exit(done() ? 1 : 0) })()
