/* (Dec 31) Today: a line that says 3 opens those 3; sorted by a column; the daily updates closed on his and open on the site manager's;
   a job on hold is off the day; urgent can't be missed. And where a job is up to, changed from everywhere it's said */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
const seed = (p, role) => p.evaluate((role) => {
  window.__store.getState().commit((s) => {
    s.role = role
    const me = role === 'site' ? 'yakov' : 'ys', T = (id, title, jobId, o = {}) => s.tasks.push({ id, title, jobId, type: 'Field', owner: me, for: [role], state: 'now', due: 'Today', tone: 'info', log: [], ...o })
    T('h1', 'Check the height of the floor by the door', '119'); T('h2', 'Check if the saddles came in', '119', { type: 'Materials' }); T('h3', 'Measure the niche', '119', { type: 'Schedule' }); T('h4', 'Look at the lobby touch-ups', '119')
    s.punch.push({ id: 'x1', jobId: '119', text: 'Chip by the door', where: '', status: 'open', owner: 'philip', taskId: 'h4' }, { id: 'x2', jobId: '119', text: 'Regrout the niche', where: '', status: 'open', owner: 'philip', taskId: 'h4' })
    T('q1', 'Ask Philip when he’s done', '118'); T('q2', 'Ask Philip about the saw', '828'); T('u1', 'Send the client the samples', '828', { urgent: true })
  }, undefined, { undo: false })
}, role)
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const T = (w) => `${size}: ${w}`, txt = (p, sel) => p.locator(sel).allInnerTexts().then((x) => x.map((y) => y.replace(/\s+/g, ' ').trim()))
    const shut = (p) => p.evaluate(() => window.__store.getState().closeAll()).then(() => p.waitForTimeout(250))
    const jobs = (p) => p.locator('[data-todo-part] [data-row-where-words]').allInnerTexts(), num = async (p) => Number(await p.locator('[data-bubble=today] [data-bubble-count]').innerText())
    const p = await open(b, size, { fresh: true })
    await seed(p, 'owner'); await p.waitForTimeout(600)

    /* ---- 3 things are 3 things ---- */
    const line = p.locator('[data-line^="house:"]:has-text("things to check"), [data-line^="house:"]:has-text("to-dos")').first(), said = await line.innerText(), n = Number(said.match(/(\d+) (things|to-dos)/)[1])
    is(T('the line says how many'), n, 4)
    await line.locator('[data-todo]').click(); await p.waitForTimeout(600)
    is(T('its window has exactly those'), (await p.locator('[data-todos] [data-todos-line]').evaluateAll((l) => l.map((x) => x.dataset.todosLine))).sort(), ['h1', 'h2', 'h3', 'h4']); await shot(p, `tday-${size}-three`)
    is(T('its top says how many too'), (await txt(p, '[data-win-title]:visible, [data-todos-head] h2:visible, h2:visible')).some((x) => /4 left/.test(x)), true)
    is(T('a list of touch-ups says how many are left'), /Look at the lobby touch-ups, 2 to fix/.test(await p.locator('[data-todos-line=h4] [data-todos-words]').innerText()), true)
    await p.locator('[data-todos-line=h4] [data-todos-tick]').click(); await p.waitForTimeout(500)
    is(T('and it’s finished in its own window, not ticked off here'), [await st(p, (s) => s.modals.at(-1).id), await st(p, (s) => s.tasks.find((t) => t.id === 'h4').state)], ['h4', 'now'])
    await p.evaluate(() => window.__store.getState().close()); await p.waitForTimeout(350)
    const t0 = await num(p)
    await p.locator('[data-todos-line=h2] [data-todos-tick]').click(); await p.waitForTimeout(900)
    is(T('one ticked: off the list, and Today says one less'), [await p.locator('[data-todos] [data-todos-line]').count(), t0 - (await num(p)), await st(p, (s) => s.tasks.find((t) => t.id === 'h2').state)], [3, 1, 'done'])
    await p.fill('[data-todos-add]', 'Order the caulk'); await p.press('[data-todos-add]', 'Enter'); await p.waitForTimeout(300)
    is(T('one added there is on the list'), (await txt(p, '[data-todos-words]')).includes('Order the caulk'), true); await shut(p)
    is(T('the line says 3 now'), /3 (things|to-dos)/.test(await line.innerText()), true)

    /* ---- the numbers ---- */
    const parts = async () => ({ top: await num(p), next: await p.locator('[data-next-card]').count(), upd: Number(await p.locator('[data-updates] [data-band-count]').first().innerText().catch(() => '0')), todo: Number(await p.locator('[data-todo-part] [data-band-count]').first().innerText()), later: Number(((await p.locator('[data-later-today]').getAttribute('data-later-today').catch(() => 0)) || 0)) })
    const a = await parts(); is(T('Today’s number is what’s on it'), a.top, a.next + a.upd + a.todo + a.later)

    /* ---- sorted ---- */
    const usual = await jobs(p)
    const by = async (k, dir = 'up') => { if (size === 'phone') { await p.click('[data-sort-menu]'); await p.waitForTimeout(250); await p.click(`[data-sort-pick="${k}${k === 'usual' ? '' : ':' + dir}"]`) } else if (k === 'usual') { while (await p.locator('[data-sort-on]').count()) { await p.locator('[data-sort-on]').first().click(); await p.waitForTimeout(150) } } else { await p.click(`[data-sort-head=${k}]`); if (dir === 'down') await p.click(`[data-sort-head=${k}]`) } await p.waitForTimeout(350) }
    await by('job'); const J = await jobs(p), full = await st(p, (s) => Object.fromEntries(Object.values(s.jobs).map((j) => [j.id, j.name])))
    const together = J.every((x, i) => J.indexOf(x) === i || J[i - 1] === x), order = J.filter((x) => x !== 'General'), num1 = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
    is(T('by job: every job’s lines are together'), together, true); is(T('A to Z, General last'), [order.every((x, i) => !i || num1.compare(order[i - 1], x) <= 0), J.slice(order.length).every((x) => x === 'General')], [true, true])
    is(T('a line that stood for a few is each on its own'), [await p.locator('[data-line=h1]').count(), await p.locator('[data-line=h3]').count(), await p.locator('[data-line=q2]').count(), await p.locator('[data-line^="house:"]').count()], [1, 1, 1, 0])
    const c = await parts(); is(T('the numbers don’t change'), c, a)
    is(T('as many lines as it says'), await p.locator('[data-todo-part] [data-line]').count(), c.todo); await shot(p, `tday-${size}-byjob`); void full
    await by('job', size === 'phone' ? 'down' : 'up'); is(T('again: the other way'), (await jobs(p)).filter((x) => x !== 'General')[0], order.at(-1))
    await p.reload(); await p.waitForFunction(() => !!window.__store && !!document.querySelector('nav, aside, [data-page]')); await p.waitForTimeout(700); await seed(p, 'owner'); await p.waitForTimeout(500)
    is(T('kept for next time'), (await jobs(p)).filter((x) => x !== 'General')[0], order.at(-1))
    await by('usual'); is(T('back to what’s first'), [await p.locator('[data-line^="house:"]').count(), await p.locator('[data-sort-on]').count()], [1, 0]); void usual

    /* ---- the daily updates: one line on his ---- */
    is(T('his: one closed line'), [await p.locator('[data-updates] [data-update-row]').count(), await p.locator('[data-updates-route]').count(), /^Daily updates \d/.test((await txt(p, '[data-updates]'))[0])], [0, 0, true])
    await p.click('[data-updates] [data-fold-toggle]'); await p.waitForTimeout(300)
    is(T('tapped: every job, and its two links'), [await p.locator('[data-updates] [data-update-row]').count() > 1, await p.locator('[data-updates-add]').count(), await p.locator('[data-updates-route]').count()], [true, 1, 1])
    /* ---- not until we're back ---- */
    const id = '119', had = await p.locator(`[data-update-row="${id}"]`).count()
    await p.evaluate(() => window.__store.getState().commit((s) => { s.jobs['119'].stage = 'punch' }, undefined, { undo: false })); await p.waitForTimeout(300)
    is(T('a job with things to check there is on the day'), [had, await p.locator(`[data-update-row="${id}"]`).count()], [1, 1])
    const row = p.locator(`[data-update-row="${id}"]`); if (size === 'desk') await row.hover(); await row.locator('[data-update-more]').click(); await p.waitForTimeout(250); await shot(p, `tday-${size}-dots`)
    await p.click('[data-status-hold="Nobody there now"]'); await p.waitForTimeout(500)
    is(T('not until we’re back: off the day at once'), [await p.locator(`[data-update-row="${id}"]`).count(), await st(p, (s) => s.jobs['119'].hold?.reason)], [0, 'Nobody there now'])
    await p.evaluate(() => window.__store.getState().undo?.()); await p.waitForTimeout(400)

    /* ---- urgent ---- */
    const u = p.locator('[data-line=u1], [data-todo-id=u1]').first(), seen = await u.evaluate((e) => { const t = e.querySelector('[data-urgent-tag]'), r = e.querySelector('[data-row-hot]') || e; const c = t && getComputedStyle(t); return { tag: t?.textContent, white: c?.color, bg: c?.backgroundColor, row: getComputedStyle(r).backgroundColor, whole: t && t.getBoundingClientRect().height > 12 } })
    is(T('urgent: a solid red tag'), [seen.tag, seen.white, seen.bg, seen.whole], ['Urgent', 'rgb(249, 248, 245)', 'rgb(192, 58, 45)', true])
    is(T('nothing is wider than the screen'), await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    is(T('no errors'), p.errs, []); await p.context().close()

    /* ================= the site manager ================= */
    const y = await open(b, size, { fresh: true }); await seed(y, 'site'); await y.waitForTimeout(600)
    is(T('Yaakov: his updates are open'), [await y.locator('[data-updates] [data-update-row]').count() > 0, await y.locator('[data-updates] [data-fold-toggle]').count()], [true, 0])
    /* the crew list: one line a job, and its status */
    await openWin(y, { t: 'crewreport' }); const crew = () => y.locator('[data-crew-job]').evaluateAll((l) => l.map((x) => x.dataset.crewJob)), was = await crew(), first = was[0]
    is(T('the crew list: every job in progress, nothing else'), was.slice().sort(), await st(y, (s) => Object.values(s.jobs).filter((j) => j.stage === 'installation' && !j.hold && j.kind !== 'repair').map((j) => j.id).sort()))
    is(T('the other jobs wait behind Add a job'), [await y.locator('[data-rounds-other]').count(), await y.locator('[data-crew-add]').count()], [0, 1])
    is(T('each is short'), await y.locator('[data-crew-job]').evaluateAll((l) => l.map((x) => Math.round(x.getBoundingClientRect().height))), (l) => l.length > 0 && l.every((h) => h < (size === "phone" ? 160 : 62)))
    const pick = async (id, sel) => { await y.locator(`[data-crew-job="${id}"] [data-crew-status]`).click(); await y.waitForTimeout(250); await y.click(sel); await y.waitForTimeout(500) }
    await pick(first, '[data-status-hold="Waiting on the GC"]')
    is(T('put on hold: off the list, and says why'), [(await crew()).includes(first), await st(y, (s, id) => [s.jobs[id].hold.reason, s.hist[id][0].title, s.hist[id][0].who], first)], [false, ['Waiting on the GC', 'On hold · waiting on the GC', 'yakov']])
    is(T('the owner hears it'), await st(y, (s, id) => { const n = s.notices.find((x) => x.jobId === id && /on hold/.test(x.text)); return [n?.text, n?.for, n?.by] }, first), ['Yakov: on hold, waiting on the GC', ['ys'], 'yakov'])
    await y.locator('[data-pop-undo], button:has-text("Undo")').first().click(); await y.waitForTimeout(500)
    is(T('Undo: in progress and back on the list'), [(await crew()).includes(first), await st(y, (s, id) => [s.jobs[id].hold || null, s.jobs[id].stage], first)], [true, [null, 'installation']])
    await pick(first, '[data-status-pick=touchups]'); is(T('at its touch-ups: off the list'), [(await crew()).includes(first), await st(y, (s, id) => s.jobs[id].stage, first)], [false, 'punch'])
    /* back through Add a job */
    await y.evaluate(() => { const s = window.__store.getState(); s.commit((x) => { x.jobs['530'].stage = 'installation'; x.jobs['530'].hold = { reason: 'Site not ready', since: 'Dec 20', by: 'ys', crew: true } }, undefined, { undo: false }) }); await y.waitForTimeout(300)
    is(T('on hold isn’t on the list'), (await crew()).includes('530'), false)
    await y.click('[data-crew-add]'); await y.waitForTimeout(250); is(T('Add a job has them by where they’re at, on hold too'), (await txt(y, '[data-rounds-other-group] > div:first-child > span')).map((x) => x.replace(/ ·.*/, '')).includes('On hold'), true)
    await y.locator('[data-rounds-other="530"]').click(); await y.waitForTimeout(300)
    const held = y.locator('[data-crew-job="530"]'); is(T('added: it says it’s on hold'), await held.locator('[data-crew-status]').innerText(), 'On hold')
    const n0 = Number(await held.locator('[data-crew-n]').innerText()); await held.locator('[aria-label="One more"]').click(); await held.locator('[aria-label="One more"]').click(); await y.waitForTimeout(200)
    is(T('people there: it’s back on'), [await held.locator('[data-crew-status]').innerText(), await held.locator('[data-crew-n]').innerText()], ['Back on', String(n0 + 2)])
    /* why nobody's there, its touch-ups */
    const none = y.locator('[data-crew-job]:has([data-crew-why])').first()
    if (await none.count()) { await none.locator('[data-crew-why]').click(); await y.waitForTimeout(250); await y.click('[data-crew-why-pick=crew]'); await y.waitForTimeout(250); is(T('why nobody’s there, in his words'), await none.locator('[data-crew-why]').innerText(), 'Crew on another job') }
    await shot(y, `tday-${size}-crew`)
    await y.locator('[data-crew-preview]:visible').first().click(); await y.waitForTimeout(400); is(T('the email first'), await y.locator('[data-crew-mail]').count(), 1); await y.locator('[data-crew-send]:visible').first().click(); await y.waitForTimeout(700)
    is(T('sent: the crew’s back, so it’s in progress'), await st(y, (s) => [s.jobs['530'].hold || null, s.jobs['530'].stage, (s.crewDays['2026-12-28'] || Object.values(s.crewDays)[0]).rows.some((r) => 'was' in r)]), [null, 'installation', false]); await shut(y)
    /* on a daily update's own dots */
    const up = y.locator('[data-update-row]').first(), uid = await up.getAttribute('data-update-row'); if (size === 'desk') await up.hover(); await up.locator('[data-update-more]').click(); await y.waitForTimeout(250); await y.click('[data-status-pick=done]'); await y.waitForTimeout(500)
    is(T('finished, from the daily update: off the day'), [await y.locator(`[data-update-row="${uid}"]`).count(), await st(y, (s, id) => s.jobs[id].stage, uid)], [0, 'complete'])

    /* ---- in the job, and on Projects ---- */
    await openWin(y, { t: 'job', id: '530' }); await y.waitForTimeout(500); await y.locator('[data-stage-status]:visible').click(); await y.waitForTimeout(250); await shot(y, `tday-${size}-job`); await y.click('[data-status-hold="Waiting for material"]'); await y.waitForTimeout(500)
    is(T('in the job: its word is tapped'), [await y.locator('[data-stage-word]:visible').first().innerText(), await st(y, (s) => s.jobs['530'].hold.reason)], ['On hold', 'Waiting for material'])
    await y.locator('[data-project-line]:visible [data-stage-bits], [data-project-line]:visible').first().click({ position: { x: 4, y: size === 'phone' ? 36 : 30 } }); await y.waitForTimeout(350); is(T('the rest of the line still opens its stage'), await y.locator('[data-stage-card]').count(), 1); await y.keyboard.press('Escape'); await shut(y)
    await y.evaluate(() => window.__store.getState().go({ page: 'projects' })); await y.waitForTimeout(700)
    const tag = y.locator('[data-project="530"] [data-project-status-pick]:visible'); await tag.scrollIntoViewIfNeeded(); await tag.click(); await y.waitForTimeout(250); await shot(y, `tday-${size}-projects`); await y.click('[data-status-pick=progress]'); await y.waitForTimeout(500)
    is(T('on Projects: tapped, changed, and the job didn’t open'), [await st(y, (s) => [s.route.page, s.modals.length, s.jobs['530'].hold || null, s.jobs['530'].stage]), await y.locator('[data-project="530"] [data-project-status]:visible').getAttribute('data-project-status')], [['projects', 0, null, 'installation'], 'progress'])
    /* one that hasn't started: its installer goes on the schedule */
    const fresh = await st(y, (s) => { const j = Object.values(s.jobs).find((x) => ['setup', 'verification', 'awarded', 'ready'].includes(x.stage) && !s.bookings.some((b) => b.jobId === x.id)); return j?.id })
    if (fresh) { await y.evaluate((id) => window.__store.getState().commit((s) => { s.prep[id] = { ...(s.prep[id] || {}), installer: 'leo' } }, undefined, { undo: false }), fresh); const t2 = y.locator(`[data-project="${fresh}"] [data-project-status-pick]:visible`); await t2.scrollIntoViewIfNeeded(); await t2.click(); await y.waitForTimeout(250); await y.click('[data-status-pick=progress]'); await y.waitForTimeout(500)
      is(T('one that starts: its installer’s on the schedule from today'), await st(y, (s, id) => [s.jobs[id].stage, s.bookings.filter((b) => b.jobId === id).map((b) => [b.crew, b.start])], fresh), ['installation', [['leo', '2026-12-28']]])
      await y.locator(`[data-project="${fresh}"] [data-project-status-pick]:visible`).click(); await y.waitForTimeout(250); await y.click('[data-status-pick=coming]'); await y.waitForTimeout(400); is(T('not started after all'), await st(y, (s, id) => [s.jobs[id].stage, !!s.prep[id].started], fresh), ['setup', false]) }
    /* whoever can't: just the word */
    await y.evaluate(() => window.__store.getState().commit((s) => { s.role = 'accounting' }, undefined, { undo: false })); await y.waitForTimeout(400)
    is(T('the books see it, and don’t change it'), await y.locator('[data-project-status-pick]').count(), 0)
    is(T('no errors, his'), y.errs, []); await y.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
