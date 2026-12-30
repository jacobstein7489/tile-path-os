/* anyone's Today, as they see it: the admin picks Yakov, and it's the same page he has — the same lines, the same buttons,
   the same windows with every option — and Remind him */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
const seed = (p) => p.evaluate(() => {
  window.__store.getState().commit((s) => {
    const mk = (o) => ({ type: 'Setup', tone: 'info', for: ['site'], owner: 'yakov', state: 'now', due: 'Today', log: [{ date: 'Dec 21', time: '3:40 PM', who: 'office', text: 'Created' }], ...o })
    s.tasks.push(mk({ id: 'a1', jobId: '118', title: 'Sweep the lobby' }), mk({ id: 'a2', jobId: '828', title: 'Take in the grout' }), mk({ id: 'a4', jobId: '118', title: 'Unload the tile', state: 'done', doneAt: 'Just now', doneOn: '2026-12-28', log: [{ date: 'Just now', time: '9:12 AM', who: 'yakov', text: 'Marked done' }] }))
  }, undefined, { undo: false }) })
const page = (p) => p.evaluate(() => { const L = document.querySelector('[data-today-list]'); const t = (e) => e.innerText.replace(/\s+/g, ' ').trim(); return { next: t(L.querySelector('[data-next-card]')), heads: [...L.querySelectorAll('[data-section-head]')].map((h) => [...h.querySelectorAll('[data-part-name],[data-band-count]')].map(t).join(' ')), updates: [...L.querySelectorAll('[data-update-row]')].map(t), rows: [...L.querySelectorAll('[data-one-row]')].map(t), tabs: [...document.querySelectorAll('[data-today-switch] [data-bubble]')].map(t) } })
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const T = (w) => `${size}: ${w}`, shut = async (p) => { await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(220) }
    const his = await open(b, size, { scale: 1.5 }); await seed(his); await his.evaluate(() => { window.__store.getState().setRole('site'); window.__store.getState().go({ page: 'today' }) }); await his.waitForTimeout(700)
    const a = await page(his); await shot(his, `theirs-${size}-his`)
    const p = await open(b, size, { scale: 1.5 }); await seed(p); await p.evaluate(() => window.__store.getState().go({ page: 'today' })); await p.waitForTimeout(500)
    await p.click('[data-today-who]'); await p.waitForTimeout(250); await p.click('[data-who-person="yakov"]'); await p.waitForTimeout(600)
    const c = await page(p); await shot(p, `theirs-${size}-seen`)
    is(T('the page says whose'), await p.locator('[data-page-title]').innerText(), 'Yakov’s Today')
    is(T('the same first thing'), c.next, a.next); is(T('the same parts and counts'), c.heads, a.heads); is(T('the same updates, with their buttons'), c.updates, a.updates); is(T('the same lines'), c.rows, a.rows); is(T('the same numbers on top'), c.tabs, a.tabs)
    /* a line opens the same window he gets, and all his buttons are there */
    const win = async (q, sel) => { await q.locator(sel).first().click(); await q.waitForTimeout(450); const r = await q.evaluate(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1) || document.querySelector('[data-here]'); if (!d) return null; const t = (e) => e.innerText.replace(/\s+/g, ' ').trim(); return { title: d.querySelector('[data-win-title]') && t(d.querySelector('[data-win-title]')), acts: [...d.querySelectorAll('[data-win-actions] button, [data-win-actions] a')].map(t).filter(Boolean) } }); return r }
    const line = '[data-line]:has([data-row-title]:text-is("Sweep the lobby")) [data-todo]'
    const w1 = await win(his, line), w2 = await win(p, line); await shot(p, `theirs-${size}-task`)
    is(T('a to-do: every button he has, and Remind him'), [w2.title, w2.acts], [w1.title, [...w1.acts, size === 'desk' ? 'Remind Yakov' : 'Remind']])
    await p.click('[data-win-remind]'); await p.waitForTimeout(300); is(T('reminded: he gets it, it’s on the to-do'), await st(p, (s) => [s.tasks.find((t) => t.id === 'a1').nudge?.by, s.modals.length]), ['ys', 0])
    await win(p, line); await p.locator('[data-win-actions] button:has-text("Done")').click(); await p.waitForTimeout(350); is(T('Done from here: done, and it says who did it'), await st(p, (s) => { const t = s.tasks.find((x) => x.id === 'a1'); return [t.state, t.log.at(-1).who] }), ['done', 'ys'])
    await shut(his)
    /* the crew list, his every-day line */
    const crew = size === 'desk' ? '[data-next-card]' : '[data-next-card]'
    const k1 = await win(his, crew), k2 = await win(p, crew); await shot(p, `theirs-${size}-crew`)
    if (k1?.title) is(T('his every-day line: the same window, and Remind him'), [k2.title, k2.acts.at(-1), k2.acts.length], [k1.title, 'Remind Yakov', k1.acts.length + 1])
    await shut(p); await shut(his)
    /* a step of his */
    const step = await p.evaluate(() => { const s = window.__store.getState(); for (const e of document.querySelectorAll('[data-line]')) { const k = e.getAttribute('data-line'); if (/^s/.test(k)) return k } return null })
    if (step) { const sel = `[data-line="${step}"] [data-todo]`; const s1 = await win(his, sel), s2 = await win(p, sel); await shot(p, `theirs-${size}-step`); is(T('a step of his: the same buttons, and Remind him'), [s2.title, s2.acts.filter((x) => !/^Remind( Yakov)?$/.test(x)), s2.acts.some((x) => /^Remind( Yakov)?$/.test(x))], [s1.title, s1.acts, true]); await shut(p); await shut(his) } else console.log('no step line')
    /* his Later and Done too, and back to mine */
    for (const v of ['coming', 'done']) { for (const q of [his, p]) { await q.locator(`[data-bubble="${v}"]`).click(); await q.waitForTimeout(300) } const g = (q) => q.evaluate(() => [...document.querySelectorAll('[data-today-list] [data-one-row]')].map((e) => e.innerText.replace(/\s+/g, ' ').trim())); const [x, y] = [await g(his), await g(p)]; is(T(`his ${v}: the same lines`), y.filter((t) => !/Sweep the lobby/.test(t)), x.filter((t) => !/Sweep the lobby/.test(t))) }
    await p.locator('[data-bubble="today"]').click(); await p.click('[data-who-mine]'); await p.waitForTimeout(400); is(T('✕: back to yours'), [await p.locator('[data-today-who-picked]').getAttribute('data-today-who-picked'), await p.locator('[data-who-mine]').count()], ['me', 0])
    is(T('no errors'), [...his.errs, ...p.errs], [])
    await his.context().close(); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
