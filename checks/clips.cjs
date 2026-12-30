/* (Dec 29) the phone lets go of the app between two jobs: an update not saved yet is all there when he's back; a saved one's video goes up to its place in it, however much later */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const { seedDay } = require('./sendday.cjs')
;(async () => {
  const b = await start(), p = await open(b, 'phone', { scale: 2 })
  const U = `/@fs${APP}/src/tileos/features/job/update.tsx`, C = `/@fs${APP}/src/tileos/features/clips.ts`, D = `/@fs${APP}/src/tileos/lib/localdb.ts`
  /* a made-up storage: goes, hangs, or fails */
  const storage = (how) => p.evaluate((how) => { window.__up = window.__up || []; window.__REAL.files = { put: async (job, id, body, name, pct) => { if (how === 'hang') { pct?.(35); return new Promise(() => {}) } if (how === 'fail') throw new Error('the signal dropped'); window.__up.push({ job, name, size: body.size, type: body.type }); return `made-up/${id}` }, url: async (path) => `https://files.example/${path}`, remove: async () => {} } }, how)
  const back = async () => { await p.reload(); await p.waitForFunction(() => !!window.__store && !!document.querySelector('nav, aside, [data-page]'), null, { timeout: 90000 }); await p.waitForTimeout(700) }
  const db = (k) => p.evaluate(async ({ D, k }) => { const m = await import(D); const v = await m.getLocal(k); return v === undefined ? null : JSON.parse(JSON.stringify(v)) }, { D, k })
  /* a busy machine takes longer: the thing itself is waited for, not a number of seconds */
  const until = async (f, want) => { let v; for (let i = 0; i < 60; i++) { v = await f(); if (JSON.stringify(v) === JSON.stringify(want)) break; await p.waitForTimeout(250) } return v }
  const kept = async () => (await db('tileos-clips'))?.length
  await storage('go')
  const id = await p.evaluate(() => Object.values(window.__store.getState().jobs).find((j) => j.stage === 'installation').id)
  /* three pictures at once and a video, two marks; nothing saved */
  await p.evaluate(async ({ U, id }) => {
    const m = await import(U), f = (n, t, kb) => new File([new Uint8Array(kb * 1024).fill(7)], n, { type: t }), s = window.__store.getState(), a = m.areasOf(s.rooms[id].filter((r) => r.surfaces.length), s.diary[id], '2026-12-28').flatMap((g) => g.areas).filter((x) => x.base < 80)
    m.addPhotos(id, '2026-12-28', '*', [f('walk.mp4', 'video/mp4', 300)]); m.addPhotos(id, '2026-12-28', m.roomKey(a[0].room), [f('a.jpg', 'image/jpeg', 20)], { still: true }); m.addPhotos(id, '2026-12-28', m.roomKey(a[0].room), [f('b.jpg', 'image/jpeg', 21)]); m.addPhotos(id, '2026-12-28', '*', [f('c.jpg', 'image/jpeg', 22)])
    m.setMark(id, '2026-12-28', a[0].key, 100); m.setMark(id, '2026-12-28', a[1].key, 50); window.__keys = [a[0].key, a[1].key]
  }, { U, id })
  await p.waitForTimeout(1200)
  is('all four are on the phone, none written over', await until(kept, 4), 4)
  is('nothing goes up before it’s saved', await p.evaluate(() => window.__up.length), 0)
  const keys = await p.evaluate(() => window.__keys)
  await back(); await storage('go'); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(900)
  const d = await p.evaluate(async ({ U, id }) => { const m = await import(U), x = m.useDrafts.getState()[id]; return x && { marks: x.marks, n: Object.values(x.photos).flat().map((y) => [y.kind, /^blob:/.test(y.url || ''), !!m.fileOf[y.id]]) } }, { U, id })
  is('the app was let go of: back in it, the marks, the video and the pictures are there', d, { marks: { [keys[0]]: 100, [keys[1]]: 50 }, n: [['video', true, true], ['photo', true, true], ['photo', true, true], ['photo', true, true]] })
  is('and still nothing went up without him', await p.evaluate(() => window.__up.length), 0)
  const row = p.locator(`[data-update-row="${id}"] [data-update-go]`); is('Today says it’s started', await row.count() ? await row.innerText() : 'Finish', 'Finish'); await shot(p, 'clips-today')
  /* saved with no signal */
  await storage('hang'); await openWin(p, { t: 'daily', jobId: id }); if (await p.locator('[data-daily-next]').count()) await p.click('[data-daily-next]'); await p.waitForTimeout(400); await shot(p, 'clips-review'); await p.click('[data-daily-save]'); await p.waitForTimeout(900)
  const entry = await st(p, (s, id) => s.diary[id][0], id); is('saved: the update has all four, none up yet', [entry.rooms.flatMap((r) => r.media).length, entry.rooms.flatMap((r) => r.media).filter((m) => m.fileId).length], [4, 0])
  is('nothing left to finish', await until(() => db('tileos-drafts'), null), null)
  /* what David would see now */
  await openWin(p, { t: 'sendday' }); await p.waitForTimeout(700); is('the day’s window says a video is on its way, how far', await p.locator('[data-day-say]:visible').innerText(), (x) => /^A video is still going up(, 35%)?\. David sees it as soon as it’s there\. Keep Tile OS open\.$/.test(x)); await shot(p, 'clips-sendday'); is('one place says it, not two', await p.locator('[data-sending]').count(), 0)
  /* let go of again, in the middle of it. (The made-up company starts over: its update is put back the way the real one is) */
  await back(); await p.evaluate(({ id, entry }) => window.__store.getState().commit((s) => { s.diary[id] = [entry, ...(s.diary[id] || [])] }, undefined, { undo: false }), { id, entry })
  await storage('fail'); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(900)
  is('no signal: nothing is lost', (await db('tileos-clips'))?.length, 4)
  await storage('go'); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(1500)
  await until(async () => [await kept(), await p.evaluate(() => window.__up.length)], [0, 4])
  const now = await st(p, (s, id) => s.diary[id][0].rooms.flatMap((r) => r.media.map((m) => [m.kind, !!m.fileId, m.url || ''])), id)
  is('the signal is back: each is in its place in the update', now.map((x) => x.slice(0, 2)), now.map((x) => [x[0], true])); is('all four up, the pictures first', await p.evaluate(() => [window.__up.length, window.__up.at(-1).type]), [4, 'video/mp4'])
  is('the phone lets go of them', await until(kept, 0), 0)
  is('in the project’s own photos too, with their room', await st(p, (s, id) => s.files.filter((f) => f.jobId === id && f.from === 'Daily update').length, id), 4)
  /* taken out before it's saved: gone from the phone */
  await p.evaluate(async ({ U, id }) => { const m = await import(U); m.addPhotos(id, '2026-12-28', '*', [new File([new Uint8Array(999)], 'x.mp4', { type: 'video/mp4' })]) }, { U, id }); 
  const one = await until(kept, 1); await p.evaluate(async ({ U, id }) => { const m = await import(U), d = m.useDrafts.getState()[id]; m.dropPhoto(id, '2026-12-28', '*', d.photos['*'][0].id) }, { U, id }); is('one he took out is let go of', [one, await until(kept, 0)], [1, 0])
  is('no errors', p.errs.filter((x) => !/net::ERR|files\.example/.test(x)), []); await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
