/* (Dec 29, 18:54) "on the phone, on your to-do… you have to open up each task and go back": it opens right in the list */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  const mk = (p) => p.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null }; window.__store.getState().commit((s) => {
    const base = JSON.parse(JSON.stringify(s.tasks.find((t) => t.id === 't-designer-wilk')))
    s.tasks = s.tasks.filter((t) => t.owner !== 'ys' && !(t.also || []).includes('ys')); s.events = s.events.filter((e) => e.id === 'ev-530')
    const add = (id, jobId, title, x) => s.tasks.push({ ...base, id, jobId, type: 'Task', title, short: undefined, where: undefined, blocks: undefined, detail: '', action: undefined, owner: 'ys', due: 'Today', state: 'now', log: [], ...x })
    add('h1', '118', 'Call the plumber about the shower drain in the master bathroom', { detail: 'He said Tuesday. Ask if the drain moves to the left side.', log: [{ date: 'Dec 27', time: '4:10 PM', who: 'yakov', text: 'Created' }, { date: 'Dec 28', time: '9:12 AM', who: 'yakov', text: 'He is not answering', note: true }] })
    for (let i = 2; i < 10; i++) add(`h${i}`, i % 2 ? '119' : '118', `Made up thing number ${i}`, {})
  }, undefined, { undo: false }) })
  const p = await open(b, 'phone', { scale: 2 }); await mk(p); await p.waitForTimeout(500)
  const line = (id) => p.locator(`[data-todo-id="${id}"]`).first(), openIds = () => p.evaluate(() => [...document.querySelectorAll('[data-here]')].map((e) => e.dataset.here)), mods = () => st(p, (s) => s.modals.map((m) => m.t))
  const press = async (id) => { const l = line(id); await l.scrollIntoViewIfNeeded(); await p.waitForTimeout(120); await l.click({ position: { x: 150, y: 16 } }); await p.waitForTimeout(500) }
  const text = () => p.evaluate(() => document.querySelector('[data-here]')?.innerText.replace(/\s*\n\s*/g, ' | ') || '')
  /* pressed: it opens there */
  await press('h1'); is('pressed: open right there, no page over the list', [await openIds(), await mods()], [['task:h1'], []])
  is('its whole words, what it’s about, its last note', await text(), (t) => /Call the plumber about the shower drain in the master bathroom/.test(t) && /Ask if the drain moves/.test(t) && /He is not answering/.test(t)); await shot(p, 'here-open')
  is('its buttons: finger size, the main one blue', await p.evaluate(() => { const l = [...document.querySelectorAll('[data-here] [data-win-tile]')], m = l.find((e) => e.dataset.winTile === 'main'); return [l.length >= 2, l.every((e) => e.getBoundingClientRect().height >= 44), getComputedStyle(m).backgroundColor === getComputedStyle(document.querySelector('[data-here]').ownerDocument.documentElement).getPropertyValue('--color-brand-600') || /rgb\(3\d, 7\d|rgb\(3\d, 8\d/.test(getComputedStyle(m).backgroundColor)] }), [true, true, true])
  is('all of it in sight', await p.evaluate(() => { const r = document.querySelector('[data-here]').getBoundingClientRect(), bar = [...document.querySelectorAll('nav')].map((n) => n.getBoundingClientRect()).find((x) => x.bottom >= innerHeight - 2 && x.height > 30); return [r.bottom <= (bar ? bar.top : innerHeight) + 1, r.top >= 100, document.documentElement.scrollWidth <= innerWidth] }), [true, true, true])
  /* a note, right there */
  await p.locator('[data-here] [data-task-note]').fill('Left him a message'); await p.locator('[data-here] [data-task-note]').press('Enter'); await p.waitForTimeout(300)
  is('a note written: on it, and it stays open', [await st(p, (s) => s.tasks.find((t) => t.id === 'h1').log.at(-1).text), await openIds()], ['Left him a message', ['task:h1']])
  /* another one: the first folds, the one he pressed stays under his finger */
  const l5 = line('h5'); await l5.scrollIntoViewIfNeeded(); await p.waitForTimeout(150)
  const moved = await p.evaluate(() => new Promise((res) => { const e = document.querySelector('[data-todo-id="h5"]'), y = e.getBoundingClientRect().top; e.click(); requestAnimationFrame(() => res(Math.round(document.querySelector('[data-here="task:h5"]').getBoundingClientRect().top - y))) })); await p.waitForTimeout(500)
  is('another one pressed: it takes its place, one at a time', await openIds(), ['task:h5']); is('it stays where he pressed it', moved, (x) => Math.abs(x) <= 2)
  /* folds */
  await p.locator('[data-here-fold]').click(); await p.waitForTimeout(250); is('pressed again: it folds', await openIds(), [])
  /* Done */
  await press('h2'); await p.locator('[data-here] [data-task-done]').click(); await p.waitForTimeout(500)
  is('Done: off the list, nothing to go back from', [await st(p, (s) => s.tasks.find((t) => t.id === 'h2').state), await p.locator('[data-todo-id="h2"]').count(), await openIds(), await mods()], ['done', 0, [], []]); await shot(p, 'here-done')
  /* Later: a day in one press, or the month right there */
  await press('h3'); await p.locator('[data-here] [data-task-later]').click(); await p.waitForTimeout(300); await shot(p, 'here-later'); await p.locator('[data-back-pick], [role=menuitem]').filter({ hasText: /^Tomorrow/ }).first().click(); await p.waitForTimeout(500)
  is('Later, Tomorrow: moved', [await st(p, (s) => s.tasks.find((t) => t.id === 'h3').due), await openIds()], (x) => /Tomorrow|Dec 29|Tue/.test(x[0]) && !x[1].length)
  await press('h4'); await p.locator('[data-here] [data-task-later]').click(); await p.waitForTimeout(300); await p.locator('[role=menuitem]').filter({ hasText: /Another day|Pick/ }).first().click(); await p.waitForTimeout(400); await shot(p, 'here-month')
  is('Another day: the month, right there', [await p.locator('[data-here] [data-month-cal]').count(), await p.locator('[data-here] [data-task-back]').count(), await mods()], [1, 1, []])
  await p.locator('[data-here] [data-task-back]').click(); await p.waitForTimeout(250); is('Back: its buttons again', await p.locator('[data-here] [data-task-done]').count(), 1)
  /* More: the whole window; back to the list as it was */
  await p.locator('[data-here-more]').click(); await p.waitForTimeout(500); is('More: the whole window', await mods(), ['task']); await shot(p, 'here-more'); await p.locator('[data-close]:visible, [data-page-back]:visible').first().click(); await p.waitForTimeout(500); is('back: the list, still open there', [await mods(), await openIds()], [[], ['task:h4']])
  /* a meeting; a window opened from it */
  /* (close to its hour it's the Next card on top, not a line: late tonight, whatever the clock says) */
  { const d = new Date(); d.setHours(10, 0, 0, 0); await p.clock.setFixedTime(d) } /* run late at night, 11 PM is close: it's 10 in the morning */
  await p.evaluate(() => window.__store.getState().commit((s) => { const e = s.events.find((x) => x.id === 'ev-530'); if (e) e.start = 23 * 60 }, undefined, { undo: false })); await p.waitForTimeout(400)
  const ev = p.locator('[data-one-row]').filter({ hasText: 'Job review' }).first(); await ev.scrollIntoViewIfNeeded(); await ev.click({ position: { x: 150, y: 16 } }); await p.waitForTimeout(500); is('a meeting: the same', [await openIds(), await p.locator('[data-here] [data-event-done]').count()], [['event:ev-530'], 1]); await shot(p, 'here-meeting')
  /* what's a form or a list opens its own page */
  await p.evaluate(() => window.__store.getState().commit((s) => { s.tasks.find((t) => t.id === 'h6').step = '115:heights' }, undefined, { undo: false })); await p.waitForTimeout(300)
  if (await line('h6').count()) { await press('h6'); is('a site check: its own page', [await openIds().then((l) => l.includes('task:h6')), (await mods()).length], [false, 1]); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(400) }
  /* a project's own To do: Done there leaves the project open */
  await openWin(p, { t: 'job', id: '119' }); await p.waitForTimeout(600); const lr = p.locator('[data-left-row="h7"]'); await lr.scrollIntoViewIfNeeded(); await lr.click(); await p.waitForTimeout(500); await shot(p, 'here-job')
  is('a project’s To do: open there too, its name not said again', [await openIds(), await mods(), await p.locator('[data-here-place]').count()], [['job:task:h7'], ['job'], 0])
  await p.locator('[data-here] [data-task-done]').click(); await p.waitForTimeout(500); is('Done there: the project stays open', [await st(p, (s) => s.tasks.find((t) => t.id === 'h7').state), await mods()], ['done', ['job']])
  await p.locator('[data-page-back]:visible, [data-back]:visible, [data-close]:visible').first().click(); await p.waitForTimeout(600); is('its back arrow closes the project', await mods(), [])
  is('no errors', p.errs, []); await p.context().close()
  /* a computer: its window, as before */
  const d = await open(b, 'desk'); await mk(d); await d.waitForTimeout(500); await d.locator('[data-todo-id="h5"]').first().click({ position: { x: 300, y: 16 } }); await d.waitForTimeout(500)
  is('a computer: the window, as before', [await d.locator('[data-here]').count(), await st(d, (s) => s.modals.map((m) => m.t))], [0, ['task']]); is('no errors there', d.errs, [])
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
