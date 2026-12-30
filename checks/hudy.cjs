/* accounting's Today: every billing to-do says which job and how much; a typed one ("Bill customer 20%") makes and sends it */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 1.5 : 1 })
    const W = (s) => p.locator('[data-here], [role="dialog"]').last().locator(s)
    const shut = () => p.evaluate(() => window.__store.getState().closeAll()).then(() => p.waitForTimeout(250))
    await p.evaluate(() => { window.__store.getState().commit((s) => {
      const mk = (o) => ({ type: 'Money', tone: 'info', for: ['accounting'], owner: 'accounting', state: 'now', due: 'Today', log: [{ date: 'Dec 28', time: '3:40 PM', who: 'ys', text: 'Created' }], ...o })
      s.jobs.fire.contract = 38750; s.money = s.money.filter((m) => m.jobId !== 'fire')
      s.tasks.push(mk({ id: 'h1', jobId: 'fire', title: 'Bill customer 20%' }), mk({ id: 'h2', jobId: '828', title: 'Call Bill about the grout' }), mk({ id: 'h3', jobId: 'mill', title: 'Send the final invoice' }), mk({ id: 'h4', jobId: '115', title: 'Send out the bill for the deposit' }))
    }, undefined, { undo: false }) })
    await p.evaluate(() => window.__store.getState().setRole('accounting')); await p.evaluate(() => window.__store.getState().go({ page: 'today' })); await p.waitForTimeout(500)
    await shot(p, `hudy-${size}-today`)
    const line = (id) => p.locator(`[data-todo-id="${id}"]`)
    is(size + ': the 20% says how much', await line('h1').innerText(), (x) => /Fire Circle/.test(x) && /Bill customer 20%/.test(x) && /\$7,750/.test(x))
    is(size + ': Bill, the person, is no bill', await line('h2').innerText(), (x) => !/\$/.test(x))
    is(size + ': the final one says how much', await line('h3').innerText(), (x) => /Millennium/.test(x) && /\$6,420/.test(x))
    is(size + ': the first card: no job said twice', await p.locator('[data-next-card]').innerText(), (x) => (x.match(/Park/g) || []).length <= 1)
    await line('h1').click(); await p.waitForTimeout(450); await shot(p, `hudy-${size}-typed`)
    is(size + ': its window: the bill', await W('[data-task-bill]').innerText(), (x) => /\$7,750/.test(x) && /20% of \$38,750/.test(x))
    is(size + ': its window: the client', await W('[data-task-bill-to]').innerText(), (x) => x.length > 2)
    is(size + ': its window: send it', (await W('[data-win-actions] button').allInnerTexts()).slice(0, 2), ['Send the invoice', 'Done'])
    await W('[data-task-bill-go]').click(); await p.waitForTimeout(450); await shot(p, `hudy-${size}-send`)
    is(size + ': it asks before it goes', await p.locator('[data-bill-ask]').innerText(), (x) => /\$7,750/.test(x) && /Fire Circle/.test(x) && /Deposit 20%/.test(x))
    await p.locator('[data-bill-send]').click(); await p.waitForTimeout(700)
    is(size + ': sent: the to-do is done, the bill is out', await st(p, (s) => [s.tasks.find((t) => t.id === 'h1').state, s.money.find((m) => m.jobId === 'fire').step]), ['done', 1])
    await shut()
    /* cancelled: still there, not twice */
    await p.evaluate(() => window.__store.getState().commit((s) => { s.jobs['24c'].contract = 58900; s.money = s.money.filter((m) => m.jobId !== '24c'); s.tasks.push({ id: 'h5', jobId: '24c', title: 'Bill client 30%', type: 'Money', tone: 'info', for: ['accounting'], owner: 'accounting', state: 'now', due: 'Today', log: [] }) }, undefined, { undo: false })); await p.waitForTimeout(200)
    for (let i = 0; i < 2; i++) { await openWin(p, { t: 'task', id: 'h5' }); await W('[data-task-bill-go]').click(); await p.waitForTimeout(400); await p.locator('[data-bill-no-send]').click(); await p.waitForTimeout(250); await shut() }
    is(size + ': cancelled twice: one bill, not sent', await st(p, (s) => s.money.filter((m) => m.jobId === '24c').map((m) => [m.title, m.amount, m.step])), [['Deposit 30%', 17670, 0]])
    /* the deposit step is the bill's own window */
    await openWin(p, { t: 'step', jobId: '114', k: 'deposit' }); is(size + ': the deposit step opens the bill', await W('[data-bill-amount]').count(), 1); await shut()
    /* the owner looks at her list: the same, and Remind */
    await p.evaluate(() => window.__store.getState().setRole('owner')); await openWin(p, { t: 'step', jobId: '114', k: 'deposit' })
    is(size + ': the owner: her buttons and Remind', await W('[data-win-actions] button').allInnerTexts(), (x) => x[0] === 'Send the invoice' && /^Remind/.test(x[x.length - 1])); await shot(p, `hudy-${size}-boss`)
    is(size + ': no errors', p.errs.slice(0, 3), []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
