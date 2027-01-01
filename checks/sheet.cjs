/* (Dec 30, 13:06) a computer's Today is the same table as Projects and Estimates: one card, as wide, starting at the same place, the
 * columns' names on top, "Daily updates" and "To do" as bands in it, every line in the same straight columns and as tall as the next.
 * Later, Done, a search and everyone's too. A phone keeps its parts one under the other. Every name in here is made up */
const { start, is, done, SIZES, shot, open } = require('./lib.cjs')
const names = ['8140 Quarry Bridge Rd', '3905 Fennel Row Ct.', '617 Lark Ridge', '7018 Kiln Lane', '14 Sample St', '15 Sample St']
const words = ['Measure to see why we have extra SF', 'Check if all done and if paid', 'Return the extra backsplash', 'Follow up on lead', 'Provide the quantity', 'Set up the designer meeting for the master bath layout', 'Upload the videos from last week', 'Order more grout']
;(async () => {
  const b = await start()
  SIZES.big = { width: 2048, height: 1100 }; SIZES.small = { width: 1280, height: 800 }
  const many = (p) => p.evaluate(({ names, words }) => window.__store.getState().commit((s) => {
    const like = { type: 'Task', for: ['ys'], tone: 'info' }, j0 = Object.values(s.jobs)[0]
    names.forEach((n, i) => { s.jobs['zz' + i] = { ...JSON.parse(JSON.stringify(j0)), id: 'zz' + i, name: n, client: ['Oakline Builders', 'Elm Homes'][i % 2], address: n + ', Lakewood, NJ', stage: 'gettingready' } })
    for (let i = 0; i < 16; i++) s.tasks.push({ ...JSON.parse(JSON.stringify(like)), id: 'zt' + i, title: words[i % words.length], jobId: 'zz' + (i % names.length), owner: 'ys', state: 'now', due: 'Today', done: false, step: undefined, kind: undefined, at: i === 4 ? '2:30 PM' : undefined, log: [], ...(i % 5 === 0 ? { also: ['yakov'] } : {}) })
  }, undefined, { undo: false }), { names, words })
  const box = (p, sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width) } }, sel)
  /* where each column's words start (Who, What) or end (When), the names on top and every line */
  const cols = (p) => p.evaluate(() => {
    const card = document.querySelector('[data-today-sheet]'), vis = (e) => { const r = e?.getBoundingClientRect(); return !!r && r.width > 0 && r.height > 0 }
    const ink = (e, side) => { const R = document.createRange(); R.selectNodeContents(e); const r = R.getBoundingClientRect(); return Math.round(side === 'r' ? r.right : r.left) }
    const uniq = (l) => [...new Set(l)].sort((a, b) => a - b), near = (l) => l.length === 0 || l[l.length - 1] - l[0] <= 2
    const head = [...card.querySelector('[data-list-head]').children], rows = [...card.querySelectorAll('[data-one-row], [data-update-row]')].filter(vis)
    const at = (sel) => rows.map((r) => r.querySelector(sel)).filter(vis)
    const job = uniq([ink(head[0]), ...at('[data-row-where-words]').map((e) => ink(e)), ...[...card.querySelectorAll('[data-update-row] > :first-child')].map((e) => ink(e))])
    const what = uniq([Math.round(head[1].getBoundingClientRect().left), ...at('[data-row-words]').map((e) => Math.round(e.getBoundingClientRect().left)), ...at('[data-update-far]').map((e) => Math.round(e.getBoundingClientRect().left))])
    const who = uniq([Math.round(head[2].getBoundingClientRect().left), ...at('[data-row-who-cell]').map((e) => Math.round(e.getBoundingClientRect().left)), ...at('[data-update-who]').map((e) => Math.round(e.getBoundingClientRect().left))])
    const end = uniq([ink(head[3], 'r'), ...at('[data-todo-when]').filter((e) => e.textContent.trim()).map((e) => Math.round(e.getBoundingClientRect().right)), ...at('[data-update-go]').map((e) => Math.round(e.getBoundingClientRect().right))])
    return { n: rows.length, straight: [near(job), near(what), near(who), near(end)], tall: uniq(rows.map((r) => Math.round(r.getBoundingClientRect().height))), over: document.documentElement.scrollWidth - innerWidth, inside: rows.every((r) => { const a = r.getBoundingClientRect(), c = card.getBoundingClientRect(); return a.left >= c.left && a.right <= c.right + 1 }), cards: document.querySelectorAll('[data-today-sheet]').length }
  })
  const bands = (p) => p.evaluate(() => [...document.querySelectorAll('[data-today-sheet] [data-band]')].map((e) => e.innerText.replace(/\s+/g, ' ').trim()))
  for (const size of ['big', 'desk', 'small', 'ipad']) {
    const p = await open(b, size); await many(p); await p.waitForTimeout(500)
    /* the same margins as Projects */
    const card = await box(p, '[data-today-sheet]'), strip = await box(p, '[data-page-top]'), l = await cols(p), bs = await bands(p)
    is(`${size}: one card: the updates, then the to-dos`, [l.cards, /^Daily updates \d/.test(bs[0]), /^To do \d/.test(bs[1]), l.n > 15], [1, true, true, true])
    is(`${size}: every column straight, from its name down`, l.straight, [true, true, true, true])
    is(`${size}: every line as tall as the next, nothing wider than the page`, [l.tall.length <= 2 && l.tall[l.tall.length - 1] - l.tall[0] <= 1, l.over <= 0, l.inside], [true, true, true])
    is(`${size}: a project’s whole name, all its words`, await p.evaluate(() => { const t = [...document.querySelectorAll('[data-todo-part] [data-one-row]')].map((e) => e.innerText.replace(/\s+/g, ' ')); return [t.some((x) => /8140 Quarry Bridge Rd/.test(x)), t.some((x) => /Set up the designer meeting for the master bath( layout)?/.test(x))] }), [true, true])
    is(`${size}: whose it is, on every line: circles, yours too, and no names`, await p.evaluate(() => { const c = [...document.querySelectorAll('[data-today-sheet] [data-todo-part] [data-row-who-cell], [data-today-sheet] [data-update-row] [data-update-who]')].filter((e) => e.getClientRects().length); return [c.length > 15, c.filter((e) => e.matches('[data-row-who-cell]') && !(e.querySelector('[data-avatar], [data-faces]') || e.querySelector('[title]'))).map((e) => e.parentElement.innerText.replace(/\s+/g, ' ').slice(0, 90)), c.every((e) => e.innerText.replace(/\s/g, '').length <= 6), c.some((e) => /yakov/.test(e.querySelector('[data-faces]')?.dataset.faces || '')), c.some((e) => e.querySelector('[data-faces]')?.dataset.faces === 'ys')] }), [true, [], true, true, true])
    await shot(p, `sheet-${size}`)
    /* a line's button comes up over the time, right under the others' */
    if (size === 'desk') {
      const r = p.locator('[data-todo-part] [data-one-row]:has([data-todo-next] button)').first(); await r.scrollIntoViewIfNeeded(); await r.hover(); await p.waitForTimeout(250)
      is('a line’s button: at its end, under Update', await p.evaluate(() => { const go = document.querySelector('[data-update-go]').getBoundingClientRect(), b = [...document.querySelectorAll('[data-todo-part] [data-todo-next] button')].map((e) => e.getBoundingClientRect())[0]; return Math.abs(go.right - b.right) <= 2 && Math.abs(go.left - b.left) <= 4 }), true)
      const u = p.locator('[data-update-row]').first(); await u.scrollIntoViewIfNeeded(); await u.hover(); await p.waitForTimeout(250); await u.locator('[data-update-more]').click(); await p.waitForTimeout(250)
      is('an update’s dots: there when it’s pointed at, and they open', [await p.locator('[data-update-off]').count(), await p.locator('[data-status-hold="Nobody there now"]').count()], [1, 1]); await p.keyboard.press('Escape'); await p.waitForTimeout(200)
      /* the names on top stay while it scrolls */
      await p.evaluate(() => window.scrollTo(0, 400)); await p.waitForTimeout(250)
      is('its columns’ names stay on top while it scrolls', await p.evaluate(() => { const h = document.querySelector('[data-today-sheet] [data-list-head]').getBoundingClientRect(), bar = document.querySelector('[data-page-bar]').getBoundingClientRect(); return scrollY > 100 && Math.abs(h.top - bar.bottom) <= 2 }), true); await p.evaluate(() => window.scrollTo(0, 0))
      /* a search: what matches, in the same card */
      await p.fill('[data-today-find-input]', 'follow up'); await p.waitForTimeout(400); const f = await cols(p); is('a search: in the same card', [f.cards, f.n > 1, f.straight.every(Boolean)], [1, true, true]); await p.fill('[data-today-find-input]', ''); await p.waitForTimeout(250)
    }
    await p.click('[data-bubble=coming]'); await p.waitForTimeout(450); const c = await cols(p), cb = await bands(p)
    is(`${size}: Later: a band a day, in one card`, [c.cards, cb.length > 1, c.straight.every(Boolean), c.over <= 0], [1, true, true, true]); await shot(p, `sheet-${size}-later`)
    await p.click('[data-bubble=today]')
    const P = await (async () => { await p.evaluate(() => window.__store.getState().go({ page: 'projects' })); await p.waitForTimeout(600); return { card: await box(p, '[data-page-box]'), strip: await box(p, '[data-page-top]') } })()
    is(`${size}: the same margins as Projects, and what’s on top at the same height`, [card.x, card.w, strip.x, strip.w, size === 'ipad' ? 0 : strip.y], [P.card.x, P.card.w, P.strip.x, P.strip.w, size === 'ipad' ? 0 : P.strip.y])
    is(`${size}: no errors`, p.errs, []); await p.context().close()
  }
  /* everyone's: a band for each of them. Done: what got done today is folded at the end, and has its own days */
  { const p = await open(b, 'desk'); await p.click('button[aria-label="Whose list · pick"]'); await p.waitForTimeout(300); await p.click('[data-who-all]'); await p.waitForTimeout(500)
    const e = await cols(p); is('everyone’s: one card, a band for each', [e.cards, await p.locator('[data-today-sheet] [data-person-list]').count() > 2, e.straight.every(Boolean)], [1, true, true])
    await p.locator('[data-person-open]').nth(1).click(); await p.waitForTimeout(500); is('…a tap on his name: his whole Today, the same table', [await p.locator('[data-today-sheet]').count(), await p.locator('[data-person-list]').count()], [1, 0])
    is('everyone’s: no errors', p.errs, []); await p.context().close() }
  { const p = await open(b, 'desk'); await p.evaluate(() => window.__store.getState().commit((s) => { s.tasks.filter((t) => t.owner === 'ys' && t.state === 'now').slice(0, 2).forEach((t) => { t.state = 'done'; t.doneAt = 'Just now' }) }, undefined, { undo: false })); await p.waitForTimeout(400)
    const f = p.locator('[data-today-sheet] [data-done-today] [data-fold-toggle]'); is('what got done today: folded at the end of the same card', await f.count(), 1); await f.click(); await p.waitForTimeout(300)
    const d = await cols(p); is('…open: straight too', [d.straight.every(Boolean), await p.locator('[data-today-sheet] [data-row-done]').count() > 0], [true, true]); await shot(p, 'sheet-done'); is('done: no errors', p.errs, []); await p.context().close() }
  /* someone with to-dos and no updates: the same card, no band when there's only one part */
  { const p = await open(b, 'desk'); await p.evaluate(({ words }) => window.__store.getState().commit((s) => { s.role = 'accounting'; const like = { type: 'Task', for: ['accounting'], tone: 'info' }, me = (s.team.find((m) => m.role === 'accounting') || {}).key; for (let i = 0; i < 9; i++) s.tasks.push({ ...JSON.parse(JSON.stringify(like)), id: 'zq' + i, title: words[i % words.length], owner: me, state: 'now', due: 'Today', done: false, log: [] }) }, undefined, { undo: false }), { words }); await p.waitForTimeout(600)
    const a = await cols(p); is('alone: the same card, straight', [await p.locator('[data-updates]').count(), a.cards, a.straight.every(Boolean)], [0, 1, true]); await shot(p, 'sheet-alone'); is('alone: no errors', p.errs, []); await p.context().close() }
  /* a phone: as it was, its parts one under the other */
  { const p = await open(b, 'phone'); await many(p); await p.waitForTimeout(500); const u = await box(p, '[data-updates]'), t = await box(p, '[data-todo-part]')
    is('a phone: one part under the other, no table', [await p.locator('[data-today-sheet]').count(), t.y > u.y && t.x === u.x, await p.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 0)], [0, true, true]); await shot(p, 'sheet-phone'); is('a phone: no errors', p.errs, []); await p.context().close() }
  await b.close(); process.exit(done() ? 1 : 0)
})()
