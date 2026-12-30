const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start(), p = await open(b, 'phone', { scale: 2 })
  await p.evaluate(() => window.__store.getState().commit((s) => {
    const base = JSON.parse(JSON.stringify(s.tasks.find((t) => t.id === 't-designer-wilk')))
    const mk = (id, jobId, title, x) => s.tasks.unshift({ ...base, id, jobId, type: 'Task', title, short: undefined, where: undefined, blocks: undefined, detail: '', action: undefined, owner: 'ys', due: 'Today', state: 'now', log: [], ...x })
    mk('h1', '118', 'Call the plumber about the shower drain in the master bathroom', { detail: 'He said he would be there Tuesday. Ask him if the drain moves to the left side.', log: [{ date: 'Dec 27', time: '4:10 PM', who: 'yakov', text: 'Created' }, { date: 'Dec 28', time: '9:12 AM', who: 'yakov', text: 'He is not answering', note: true }] })
    mk('h2', '119', 'Check if the saddles came in', {})
    mk('h3', '', 'Order business cards', {})
  }))
  await p.waitForTimeout(500)
  const rows = await p.evaluate(() => [...document.querySelectorAll('[data-todo-id]')].map((e) => [e.dataset.todoId, e.innerText.replace(/\n/g, ' | ').slice(0, 80)])); console.log(rows.map((x) => x.join('  ')).join('\n'))
  let n = 0
  const tap = async (sel) => { const r = p.locator(sel).first(); await r.scrollIntoViewIfNeeded(); await p.waitForTimeout(150); const y0 = (await r.boundingBox()).y; await r.click({ position: { x: 150, y: 15 } }); await p.waitForTimeout(700); await shot(p, `here-${++n}`); return y0 }
  await tap('[data-next-card]')
  for (const id of ['h1', 'h2']) if (await p.locator(`[data-todo-id="${id}"]`).count()) await tap(`[data-todo-id="${id}"]`)
  const evs = await p.evaluate(() => [...document.querySelectorAll('[data-one-row]')].map((e) => [e.innerText.replace(/\n/g, ' | ')])); console.log(evs.join('\n'))
  await tap('[data-one-row]:has-text("Job review")'); await tap('[data-one-row]:has-text("Final review")')
  console.log(JSON.stringify(p.errs))
  await b.close()
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
