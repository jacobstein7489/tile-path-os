/* (Dec 30) a computer's Today: no hole in the middle of a line. The updates and the to-dos next to each other, a list that's alone in two
 * columns, the days of Later and Done the same; a tablet and a phone one under the other. Every circle straight under the one above */
const { start, st, is, done, SIZES, shot, open } = require('./lib.cjs')
const names = ['1567 Beaver Hollow Dr', '2304 Donna Lane Ct.', '402 Twin Pines', '2052 West Road', '14 Sample St', '15 Sample St']
const words = ['Measure to see why we have extra SF', 'Check if all done and if paid', 'Return the extra backsplash', 'Follow up on lead', 'Provide the quantity', 'Set up the designer meeting for the master bath layout', 'Upload the videos from last week', 'Order more grout']
;(async () => {
  const b = await start()
  SIZES.big = { width: 2048, height: 1100 }; SIZES.small = { width: 1280, height: 800 }
  const many = (p) => p.evaluate(({ names, words }) => window.__store.getState().commit((s) => {
    const like = { type: 'Task', for: ['ys'], tone: 'info' }, j0 = Object.values(s.jobs)[0]
    names.forEach((n, i) => { s.jobs['zz' + i] = { ...JSON.parse(JSON.stringify(j0)), id: 'zz' + i, name: n, address: n + ', Lakewood, NJ', stage: 'gettingready' } })
    for (let i = 0; i < 16; i++) s.tasks.push({ ...JSON.parse(JSON.stringify(like)), id: 'zt' + i, title: words[i % words.length], jobId: 'zz' + (i % names.length), owner: 'ys', state: 'now', due: 'Today', done: false, step: undefined, kind: undefined, at: undefined, log: [], ...(i % 5 === 0 ? { also: ['yakov'] } : {}) })
  }, undefined, { undo: false }), { names, words })
  /* the biggest gap between a line's words and what's after them, and how the columns stand */
  const look = (p) => p.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
    const rows = [...document.querySelectorAll('[data-todo-part] [data-one-row], [data-today-days] [data-one-row], [data-one-list] [data-one-row]')].filter(vis)
    const uniq = [...new Set(rows)]
    const xs = (sel) => [...new Set(uniq.map((r) => r.querySelector(sel)).filter((e) => e && vis(e)).map((e) => Math.round(e.getBoundingClientRect().left)))]
    const gaps = uniq.map((r) => { const t = r.querySelector('[data-row-title]').getBoundingClientRect(), R = document.createRange(); R.selectNodeContents(r.querySelector('[data-row-title]')); return Math.round(r.getBoundingClientRect().right - R.getBoundingClientRect().right) })
    const wide = Math.max(...uniq.map((r) => r.getBoundingClientRect().width))
    return { n: uniq.length, wide: Math.round(wide), gap: Math.max(...gaps), title: xs('[data-row-line]').length, face: xs('[data-row-who]').length, over: document.documentElement.scrollWidth - innerWidth, tall: Math.max(...uniq.map((r) => Math.round(r.getBoundingClientRect().height))) }
  })
  const at = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width) } }, sel)
  for (const size of ['big', 'desk', 'small', 'ipad', 'phone']) {
    const p = await open(b, size); await many(p); await p.waitForTimeout(500)
    if (p.errs.length) console.log(p.errs.slice(0, 2))
    const u = await at(p, '[data-updates]'), t = await at(p, '[data-todo-part]'), l = await look(p), two = size === 'big' || size === 'desk'
    is(`${size}: the updates and the to-dos ${two ? 'next to each other' : 'one under the other'}`, two ? u.y === t.y && t.x > u.x + u.w : t.y > u.y && t.x === u.x, true)
    is(`${size}: one line each, straight, nothing wider than the page`, [l.tall <= 62, l.title, l.over <= 0], [true, 1, true])
    if (two) is(`${size}: a line is half the page, its words fill it`, [l.wide < 740, l.gap < 520], [true, true])
    if (l.face) is(`${size}: every circle under the one above`, l.face, 1)
    if (two) is(`${size}: the whole name of a project, all its words`, await p.evaluate(() => [...document.querySelectorAll('[data-todo-part] [data-row-where-words]')].some((e) => /^1567 Beaver Hollow Dr$/.test(e.innerText.trim()))), true)
    await shot(p, `two-${size}`)
    /* a button when it's pointed at, over the circle and the time, inside the line */
    if (two) { const r = p.locator('[data-todo-part] [data-one-row]:has([data-todo-next])').first(); if (await r.count()) { await r.hover(); await p.waitForTimeout(250); const o = await r.evaluate((e) => { const b = e.querySelector('[data-todo-next] button').getBoundingClientRect(), w = e.getBoundingClientRect(); return [b.right <= w.right + 1, b.width > 60, getComputedStyle(e.querySelector('[data-todo-next]')).opacity] }); is(`${size}: its button, inside the line`, o, [true, true, '1']) } }
    /* searching: one list, in two columns */
    if (two) {
      await p.fill('[data-today-find-input]', 'follow up'); await p.waitForTimeout(400)
      const f = await look(p); is(`${size}: what matches, in two columns`, [f.n > 1, f.title, f.wide < 740], [true, 2, true]); await p.fill('[data-today-find-input]', ''); await p.waitForTimeout(200)
    }
    /* Later: the days, two across */
    await p.click('[data-bubble=coming]'); await p.waitForTimeout(400); const c = await p.evaluate(() => { const s = [...document.querySelectorAll('[data-today-days] > section')].map((e) => Math.round(e.getBoundingClientRect().left)); return { n: s.length, cols: new Set(s).size } })
    if (c.n > 1) is(`${size}: Later, its days ${two ? 'in two' : 'in one'}`, c.cols, two ? 2 : 1)
    is(`${size}: Later: nothing wider than the page`, await p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 0), true)
    await shot(p, `two-${size}-later`)
    is(`${size}: no errors`, p.errs, []); await p.context().close()
  }
  /* someone with to-dos and no updates: his one list goes on in a second column */
  { const p = await open(b, 'desk'); await p.evaluate(({ words }) => window.__store.getState().commit((s) => { s.role = 'accounting'; const like = { type: 'Task', for: ['accounting'], tone: 'info' }, me = (s.team.find((m) => m.role === 'accounting') || {}).key; for (let i = 0; i < 9; i++) s.tasks.push({ ...JSON.parse(JSON.stringify(like)), id: 'za' + i, title: words[i % words.length], jobId: Object.keys(s.jobs)[i % 4], owner: me, state: 'now', due: 'Today', done: false, step: undefined, kind: undefined, at: undefined, log: [] }) }, undefined, { undo: false }), { words }); await p.waitForTimeout(600)
    const l = await look(p); is('alone: in two columns, no hole', [await p.locator('[data-updates]').count(), l.title, l.wide < 740], [0, 2, true]); await shot(p, 'two-alone'); is('alone: no errors', p.errs, []); await p.context().close() }
  await b.close(); process.exit(done() ? 1 : 0)
})()
