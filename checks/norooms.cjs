/* (Dec 29, 10:18) a job with no scope of work opens the same update window, and its rooms come from its estimate right there */
const { start, open, seedQb, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1 }); await seedQb(p)
    await p.evaluate(() => { window.__REAL.ai = async () => { await new Promise((r) => setTimeout(r, 1500)); return JSON.stringify({ kind: 'estimate', rooms: [{ room: 'Powder room', surfaces: [{ name: 'Floor', sf: 27 }, { name: 'Walls', sf: 148 }] }, { room: 'Master bathroom', surfaces: [{ name: 'Floor', sf: 126 }, { name: 'Walls', sf: 312 }, { name: 'Shower floor', sf: 28 }] }, { room: 'Kitchen', surfaces: [{ name: 'Floor', sf: 396 }, { name: 'Backsplash', sf: 54 }] }], total: 18320 }) }; window.__store.getState().commit((s) => { s.jobs.harbor.stage = 'installation'; s.jobs.cedar.stage = 'installation' }, undefined, { undo: false }) })
    await openWin(p, { t: 'daily', jobId: 'harbor' }); await p.waitForTimeout(400)
    is(T('it opens the same window, and looks for its rooms by itself'), [await st(p, (s) => s.modals.at(-1).t), await p.locator('[data-daily-rooms]').getAttribute('data-daily-rooms'), await p.locator('[data-daily-rooms]').innerText().then((t) => t.split('\n')[0])], ['daily', 'coming', 'Getting its rooms from the estimate']); await shot(p, `nr-${size}-1`)
    await p.waitForSelector('[data-daily-step=mark]', { timeout: 15000 }); await p.waitForTimeout(500)
    is(T('they’re in: it goes on like every other job'), await p.locator('[data-mark-room]').evaluateAll((l) => l.map((x) => x.dataset.markRoom)), ['Powder room', 'Master bathroom', 'Kitchen']); await shot(p, `nr-${size}-2`)
    await p.evaluate(() => window.__store.getState().closeAll())
    /* its estimate isn't approved yet, or isn't there: one line says it, one button to pick it */
    await openWin(p, { t: 'daily', jobId: 'cedar' }); await p.waitForTimeout(900)
    is(T('one still waiting for a yes says so'), await p.locator('[data-daily-rooms]').innerText().then((t) => t.replace(/\s+/g, ' ')), 'No rooms on this job yet Its estimate is still waiting for a yes in QuickBooks. Pick its estimate'); await shot(p, `nr-${size}-3`)
    await p.click('[data-daily-rooms-get]'); await p.waitForTimeout(600); is(T('its estimates, over it'), await st(p, (s) => s.modals.map((m) => m.t).join()), 'daily,qbscope'); await shot(p, `nr-${size}-4`)
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
