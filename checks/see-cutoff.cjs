/* (Dec 31) Yaakov's Today on his phone: the touch-up lines stay on one line, whole */
const { start, open, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['phone', 'desk']) {
    const p = await open(b, size, { scale: 2 })
    await p.evaluate(() => window.__store.getState().commit((s) => {
      const J = (id, name, stage) => { s.jobs[id] = { ...JSON.parse(JSON.stringify(Object.values(s.jobs)[0])), id, name, address: `${name}, Lakewood, NJ`, client: 'Sample Client', stage, crew: 'philip', site: 'yakov', issues: [], hold: undefined } }
      J('elm1', '114 Elm', 'punch'); J('elm2', '20', 'punch'); J('elm3', '828 Cedar', 'installation')
      const T = (id, jobId, title, extra = {}) => s.tasks.unshift({ id, jobId, title, type: 'Field', owner: 'yakov', for: ['site'], state: 'now', due: 'Today', log: [{ date: 'Dec 28', who: 'ys', text: 'Created' }], ...extra })
      T('tu1', 'elm1', 'Touch-ups', { action: { label: 'Open the list', kind: 'tab:touchups' } }); T('tu2', 'elm2', 'Touch-ups', { action: { label: 'Open the list', kind: 'tab:touchups' } }); T('tu3', 'elm3', 'Touch-ups', { action: { label: 'Open the list', kind: 'tab:touchups' } })
      T('o1', 'elm1', 'Figure out tile trim'); T('o2', 'elm3', 'Count main bathroom'); T('o3', 'elm3', 'Discuss main bathroom tiles for the attic stack')
      const P = (id, jobId, taskId, text, status = 'open') => s.punch.push({ id, jobId, taskId, text, where: 'Master bath', owner: 'philip', status })
      P('p1', 'elm1', 'tu1', 'Grout the niche'); P('p2', 'elm1', 'tu1', 'Loose tile by the door'); P('p3', 'elm2', 'tu2', 'Caulk'); P('p4', 'elm2', 'tu2', 'Saddle')
      ;['Fix the corner', 'Clean the grout', 'Reset the drain', 'Caulk the tub', 'Edge on the step'].forEach((x, i) => P('q' + i, 'elm3', 'tu3', x)); P('q9', 'elm3', 'tu3', 'Done one', 'verified')
      s.role = 'site'
    }, undefined, { undo: false })); await p.waitForTimeout(700)
    const rows = await p.evaluate(() => [...document.querySelectorAll('[data-one-row]')].filter((r) => /^(tu|o)\d/.test(r.dataset.todoId || '')).map((r) => { const l = r.querySelector('[data-row-title]'), box = r.querySelector('[data-row-line]').getBoundingClientRect(), t = l.getBoundingClientRect(); return [r.dataset.todoId, [...l.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(''), Math.round(t.height) <= Math.ceil(box.height) + 1, l.scrollWidth <= l.clientWidth + 1] }))
    console.log(size, JSON.stringify(rows))
    is(`${size}: every line of words is one line, whole`, rows.every((r) => r[2] && r[3]), true)
    is(`${size}: a touch-up list says it is one`, rows.find((r) => r[0] === 'tu3')?.[1], '5 touch-ups left')
    is(`${size}: the visit to book`, rows.find((r) => r[0] === 'tu1')?.[1], size === 'phone' ? 'Book the return visit' : 'Book the return visit · 2 touch-ups')
    await shot(p, `cutoff-${size}`); is(`${size}: no errors`, p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
