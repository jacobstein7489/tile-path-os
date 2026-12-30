/* the project's window: the same from everywhere, its parts on the green, nothing cut */
const { start, open, openWin, st, shot, is, done, PORT, seedQb } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'wide', 'ipad', 'phone']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: 1 }), phone = size === 'phone', small = phone || size === 'ipad'
    const go = (r) => p.evaluate((r) => { const s = window.__store.getState(); s.closeAll(); s.go(r) }, r).then(() => p.waitForTimeout(450))
    const tab = async (k) => { let x = p.locator(`[data-tab="${k}"]:visible`); if (!(await x.count())) { await p.locator('[data-tab-more]:visible').click(); await p.waitForTimeout(200); x = p.locator(`[data-tab="${k}"]:visible`) } await x.first().click(); await p.waitForTimeout(400) }
    const wins = () => st(p, (s) => s.modals.map((m) => m.t).join())
    await go({ page: 'projects' }); await p.locator(':text-is("118 Park"):visible').first().click(); await p.waitForTimeout(600)
    is(T('from the list: its window, over the list'), [await wins(), await st(p, (s) => s.route.page), await p.locator('[data-win-job]:visible').first().textContent()], ['job', 'projects', '118 Park'])
    is(T('its parts, whole words'), await p.locator('[data-board-tabs]:visible [role=tab]').evaluateAll((l) => l.every((x) => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().right <= innerWidth)), true)
    is(T('one status, one bar'), [await p.locator('[data-project-line]:visible').count(), (await p.textContent('[data-project-line]:visible')).replace(/\s+/g, ' ').trim()], [1, 'Installing1 problem51%'])
    for (const k of ['progress', 'photos', 'scope', 'materials', 'billing', 'people', 'files', 'stands']) {
      await tab(k); is(T(`${k}: opens`), await p.locator('[data-board-tab]:visible').getAttribute('data-board-tab'), k)
      is(T(`${k}: nothing off the side`), await p.evaluate(() => { const t = document.querySelector('[data-board-tab]'); return t.scrollWidth <= t.clientWidth + 1 }), true)
      if (!small) is(T(`${k}: lined up under its name`), await p.evaluate(() => { const h = document.querySelector('[data-part-title]').getBoundingClientRect().left, d = document.querySelector('[data-side="job"]'), c = getComputedStyle(d); return Math.abs(d.getBoundingClientRect().left + parseFloat(c.paddingLeft) - h) < 1 }), true)
    }
    /* a to-do from its list: in the middle, Back to the project */
    await p.locator('[data-board-tab="stands"] [data-todo], [data-board-tab="stands"] [data-left-row], [data-board-tab="stands"] [role=button]').first().click(); await p.waitForTimeout(500); if (await p.evaluate(() => innerWidth < 640)) { is(T('a to-do opens right in the list'), [await p.locator('[data-here]').count(), await wins()], [1, 'job']); await p.locator('[data-here-fold]').click(); await p.waitForTimeout(300); is(T('pressed again: it folds'), [await p.locator('[data-here]').count(), await wins()], [0, 'job']) } else { is(T('a to-do opens over it'), (await wins()).split(',').length, 2); await p.locator('[data-back]:visible').last().click(); await p.waitForTimeout(500); is(T('Back: the project'), await wins(), 'job') }
    await p.locator('[data-project-messages]:visible').click(); await p.waitForTimeout(400); { const big = await p.evaluate(() => innerWidth >= 1024); is(T('its chat: beside the green on a computer, its own screen on a phone'), [await wins(), await p.locator('[data-job-chat]:visible').count()], [big ? 'job' : 'job,chat', 1]); if (big) { await p.locator('[data-project-messages]:visible').click(); await p.waitForTimeout(250); is(T('and back to where he was'), await p.locator('[data-job-chat]:visible').count(), 0) } else await st(p, (s) => s.close()) } await p.waitForTimeout(200)
    await p.locator('[data-project-line]:visible').click(); await p.waitForTimeout(350); is(T('the stage: what’s in it'), await p.locator('[data-stage-card="install"]').count(), 1); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
    /* the phone's back, or the browser's: closes the window, stays on the list */
    if (!(await wins())) await openWin(p, { t: 'job', id: '118' }); await p.waitForTimeout(300); await p.goBack().catch(() => 0); await p.waitForTimeout(500); is(T('back closes it, the list is still there'), [await wins(), await st(p, (s) => s.route.page)], ['', 'projects'])
    /* from the crews, and to a part */
    await go({ page: 'profit', id: 'crews' }); await p.locator('[data-crews-job]').first().click(); await p.waitForTimeout(400); is(T('from Where the crews are'), await wins(), 'job'); await go({ page: 'today' }); await st(p, (s) => s.go({ page: 'job', id: '118', tab: 'progress' })); await p.waitForTimeout(400); is(T('straight to a part'), [await wins(), await p.locator('[data-board-tab]:visible').getAttribute('data-board-tab')], ['job', 'progress'])
    await p.locator('[data-progress-update]').click(); await p.waitForTimeout(400); is(T('today’s update: the same window as from Today'), await wins(), 'job,daily')
    /* who sees what */
    await p.evaluate(() => window.__store.getState().setRole('site')); await openWin(p, { t: 'job', id: '118', tab: 'billing' }); is(T('the site manager: no billing, it opens on To do'), [await p.locator('[data-board-tab]:visible').getAttribute('data-board-tab'), await st(p, (s) => s.role)], ['stands', 'site'])
    if (small) { await p.locator('[data-tab-more]:visible').click(); await p.waitForTimeout(200) } is(T('and no way to it'), await p.locator('[data-tab="billing"]').count(), 0); await p.keyboard.press('Escape')
    await p.evaluate(() => window.__store.getState().setRole('owner')); const pr = await st(p, (s) => Object.values(s.jobs).find((j) => ['request', 'estimating', 'proposal', 'followup'].includes(j.stage))?.id); if (pr) { await openWin(p, { t: 'job', id: pr }); is(T('one still being priced opens too'), [await wins(), await p.locator('[role=dialog]').count()], ['job', 1]); await shot(p, `proj-${size}-pricing`) }
    is(T('no errors'), p.errs, []); await p.context().close()
    /* an old link to a project */
    const c = await b.newContext({ viewport: { width: phone ? 390 : 1536, height: 800 } }), q = await c.newPage(); await q.goto(`http://127.0.0.1:${PORT}/?today=2026-12-28#/job/118/progress`); await q.waitForFunction(() => !!window.__store && !!document.querySelector('[data-board-tab]'), null, { timeout: 60000 }).catch(() => 0); is(T('an old link opens it'), await q.locator('[data-board-tab]').getAttribute('data-board-tab').catch(() => ''), 'progress'); await c.close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e).slice(0, 900)); process.exit(2) })
