/* (Dec 29, 13:07) "I gotta be able to upload and move on to the next thing… It needs to be 100% perfect": what can go wrong after he pressed stop */
const { chromium } = require('playwright')
const { open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const LIB = `/@fs${APP}/src/tileos/`
;(async () => {
  const b = await chromium.launch({ args: ['--font-render-hinting=none', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  let page = await open(b, 'phone', { scale: 1 })
  const p = new Proxy({}, { get: (_, k) => { const v = page[k]; return typeof v === 'function' ? v.bind(page) : v } })
  /* how it hears, how the AI answers, and the storage: each can be down */
  const set = async (o = {}) => p.evaluate(async ({ LIB, o }) => {
    window.__fillWait = 700
    const R = window.__REAL, V = await import(`${LIB}components/ui/voice.ts`)
    window.__asks = window.__asks || 0
    V.setHearer(async () => { if (o.deaf) throw new Error('no signal'); return 'Kitchen. The floor is done, the backsplash is not started. Powder room, the floor is half done.' })
    R.ai = async (prompt) => { if (!/walked through a job/.test(prompt)) return '{}'; window.__asks++; if (o.noai) throw new Error('The AI didn’t answer'); return JSON.stringify({ rooms: [{ room: 'Kitchen', say: 'Floor is done. The backsplash isn’t started.', lines: [1, 2], areas: [{ n: 1, step: 'done' }, { n: 2, step: 'no' }] }, { room: 'Powder room', say: 'Floor is half done.', lines: [3], areas: [{ n: 3, step: 'half' }] }], note: '', stops: '', short: '', change: '', unsure: [] }) }
    R.files = { put: async (job, id, body, name, pct) => { if (o.noup) return new Promise(() => {}); (window.__kept ||= {})[`made-up/${id}`] = URL.createObjectURL(body); return `made-up/${id}` }, url: async (path) => (window.__kept || {})[path] || '' }
  }, { LIB, o })
  /* the same made-up job in any of its stages, with nothing on it yet */
  const job = (id, stage) => p.evaluate(({ id, stage }) => window.__store.getState().commit((s) => { const j = s.jobs[id] = { ...JSON.parse(JSON.stringify(s.jobs['118'])), id, name: `${id} Made Up Road`, address: `${id} Made Up Road, Lakewood NJ`, stage }; delete j.start; delete j.onSite; delete j.crewPlan; s.bookings = s.bookings.filter((x) => x.jobId !== id); s.diary[id] = []; s.hist[id] = []; const S = (name) => ({ name, sf: 100, pct: 0, state: 'ready' }); s.rooms[id] = [{ name: 'Kitchen', surfaces: [S('Floor'), S('Backsplash')] }, { name: 'Powder room', surfaces: [S('Floor')] }].map((r) => ({ ...JSON.parse(JSON.stringify(s.rooms['118'][0])), ...r })) }, undefined, { undo: false }), { id, stage })
  const film = async (id, ms = 3500) => { await openWin(p, { t: 'video', jobId: id, update: '2026-12-28' }); await p.waitForSelector('[data-recorder=ready]', { timeout: 20000 }); await p.click('[data-recorder-button=record]'); await p.waitForTimeout(ms); await p.click('[data-recorder-button=stop]'); await p.waitForFunction(() => !document.querySelector('[data-recorder]'), null, { timeout: 20000 }) }
  const e = (id) => st(p, (s, id) => { const l = s.diary[id], x = l[0]; return x && { n: l.length, filling: x.filling || null, rooms: x.rooms.map((r) => [r.room, r.say || '', r.items.map((i) => `${i.surface} ${i.from}-${i.to}`).join(), r.media.map((m) => `${m.kind}${m.fileId ? '+' : ''}`).join()]), before: (x.before || []).length, pct: s.rooms[id].map((r) => r.surfaces.map((y) => y.pct).join(' ')), stage: s.jobs[id].stage } }, id)
  const filled = (id, t = 25000) => p.waitForFunction((id) => { const x = window.__store.getState().diary[id][0]; return x && !x.filling }, id, { timeout: t }).then(() => p.waitForTimeout(500)).then(() => p.waitForFunction((id) => window.__store.getState().diary[id][0].rooms.every((r) => r.media.every((m) => m.fileId)), id, { timeout: 8000 }).catch(() => {}))
  const DONE = [['The job', '', '', 'video+'], ['Kitchen', 'Floor is done. The backsplash isn’t started.', '', 'photo+'], ['Powder room', 'Floor is half done.', '', 'photo+']]

  /* 13:08: "48 Blue River, it couldn't, because it was still in prep" */
  await set(); await job('J1', 'setup'); await openWin(p, { t: 'job', id: 'J1', tab: 'progress' }); await p.waitForTimeout(400)
  is('a job still in prep: today’s update is right there', await p.locator('[data-progress-update]:visible').count(), 1); await shot(p, 'fill-prep'); await p.evaluate(() => window.__store.getState().closeAll())
  await openWin(p, { t: 'record', type: 'daily' }); await p.click('[data-project-open]'); await p.waitForTimeout(400); const box = p.locator('input:visible').last(); if (await box.count()) await box.fill('J1 Made'); await p.waitForTimeout(300)
  is('+ New, Daily update: a job in prep is on the list', await p.locator('[data-project-pick="J1"]:visible').count(), 1); await shot(p, 'fill-pick'); await p.locator('[data-project-pick="J1"]:visible').click(); await p.waitForTimeout(500); is('picked: its update opens', await st(p, (s) => s.modals.map((m) => [m.t, m.jobId]).pop()), ['daily', 'J1']); await shot(p, 'fill-picked'); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
  await film('J1'); await filled('J1'); is('filmed: it’s in, and the job is in progress by itself', await e('J1'), { n: 1, filling: null, rooms: DONE, before: 2, pct: ['100 0', '50'], stage: 'installation' })

  /* no signal in the basement, and the phone lets go of the app: it goes on from there */
  await set({ deaf: true, noup: true }); await job('J2', 'installation'); await film('J2'); await p.waitForTimeout(1200)
  is('no signal: saved all the same, waiting', (await e('J2')).filling, {}); is('Today says it’s filling in', await p.locator('[data-day-fold]').count(), 1); await p.click('[data-day-fold]'); await p.waitForTimeout(200); await shot(p, 'fill-wait')
  const kept = await st(p, (s) => JSON.parse(JSON.stringify({ d: s.diary.J2, j: s.jobs.J2, r: s.rooms.J2 })))
  await p.reload(); await p.waitForFunction(() => !!window.__store && !!document.querySelector('nav, aside, [data-page]'), null, { timeout: 90000 }); await p.waitForTimeout(400)
  /* (the made-up company starts over: that job is put back the way the real one is) */
  await p.evaluate((k) => window.__store.getState().commit((s) => { s.jobs.J2 = k.j; s.rooms.J2 = k.r; s.diary.J2 = k.d; s.hist.J2 = [] }, undefined, { undo: false }), kept)
  await set(); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await filled('J2')
  is('back in the app, the signal is back: filled in from the video on the phone, and the video is up', await e('J2'), { n: 1, filling: null, rooms: DONE.map((r) => (r[0] === 'The job' ? r : r)), before: 2, pct: ['100 0', '50'], stage: 'installation' })

  /* the AI doesn't answer: his plain sentences are read without it */
  await set({ noai: true }); await job('J3', 'installation'); await film('J3'); await filled('J3', 40000); const e3 = await e('J3')
  is('no AI: “floor is done” still goes in', [e3.pct, e3.n], [['100 0', '50'], 1])

  /* he can't be heard at all: it says so, with one button, and the video is in it */
  await set({ deaf: true }); await job('J4', 'installation'); await p.evaluate(() => { window.__fillWait = 150 }); await film('J4'); await p.waitForFunction(() => !!window.__store.getState().diary.J4[0]?.filling?.no, null, { timeout: 60000 })
  const e4 = await e('J4'); is('couldn’t be written down: it says why, and the video is in it', [typeof e4.filling.no, e4.rooms.map((r) => r[3])], ['string', ['video+']])
  await openWin(p, { t: 'daily', jobId: 'J4' }); await p.waitForTimeout(400); is('one button: try again', await p.locator('[data-daily-fill-again]').count(), 1); await shot(p, 'fill-no')
  await set(); await p.click('[data-daily-fill-again]'); await p.waitForTimeout(150); await filled('J4'); await p.waitForTimeout(500); is('it’s filled in right in front of him', await p.locator('[data-review-room]').evaluateAll((l) => l.map((x) => x.dataset.reviewRoom)), ['Kitchen', 'Powder room']); await shot(p, 'fill-in'); await p.evaluate(() => window.__store.getState().closeAll()); await p.evaluate(async (LIB) => (await import(`${LIB}features/job/update.tsx`)).clearDraft('J4'), LIB)

  /* marked a room by hand first, then filmed; then a second video of the same job */
  await job('J5', 'installation'); await p.evaluate(() => window.__store.getState().commit((s) => { s.jobs.J5.start = { day: '2026-12-20', at: {} } }, undefined, { undo: false })); await openWin(p, { t: 'daily', jobId: 'J5' }); await p.waitForTimeout(300)
  await p.locator('[data-mark-room="Powder room"] [data-mark-room-done-all]').first().click(); await p.waitForTimeout(200)
  await p.click('[data-film-go]'); await p.waitForSelector('[data-recorder=ready]'); await p.click('[data-recorder-button=record]'); await p.waitForTimeout(3000); await p.click('[data-recorder-button=stop]'); await p.waitForFunction(() => !document.querySelector('[data-recorder]')); await filled('J5')
  const e5 = await e('J5'); is('what he marked before the video is in it too; nothing goes down', [e5.n, e5.pct, e5.before, await st(p, (s) => s.modals.length)], [1, ['100 0', '100'], 0, 0])
  await film('J5', 2500); await filled('J5'); const e5b = await e('J5'); is('a second video: the same update, both videos', [e5b.n, e5b.rooms.find((r) => r[0] === 'The job')[3]], [1, 'video+,video+'])

  /* (18:54) "110 Park Place, we manually marked it, but I want to take a video": what he marked stays, what the video finds besides was done before, too */
  await set(); await job('J11', 'installation'); await p.evaluate(async (LIB) => { const m = await import(`${LIB}features/progress.ts`); m.setWallProgress('J11', 'Kitchen', 'Floor', 100) }, LIB); await film('J11'); await filled('J11')
  is('marked by hand, then filmed: nothing goes back, and nothing is on a bill or a pay', await st(p, (s) => { const e = s.diary.J11[0]; return [s.rooms.J11.map((r) => r.surfaces.map((x) => x.pct).join(' ')), e.rooms.flatMap((r) => r.items).length, (e.before || []).map((b) => `${b.room} ${b.surface} ${b.to}`), Object.values(s.jobs.J11.start.at)] }), (x) => JSON.stringify(x) === JSON.stringify([['100 0', '50'], 0, ['Powder room Floor 50'], [100, 50]]))
  /* taken back right away: nothing is left of it */
  await set(); await job('J6', 'installation'); await film('J6'); await p.click('[data-pop-undo]'); await p.waitForTimeout(1800); is('Undo: no update, nothing marked', await st(p, (s) => [(s.diary.J6 || []).length, s.rooms.J6.map((r) => r.surfaces.map((x) => x.pct).join(' '))]), [0, ['0 0', '0']])

  /* the app closes while he's still filming (a call, a dead battery): what he filmed till then is saved the next time it opens */
  /* (the first job here is gone since the made-up company started over: its own waits for it) */
  const keys = (start) => p.evaluate(async ({ LIB, start }) => { const L = await import(`${LIB}lib/localdb.ts`), gone = []; for (const k of await L.keysLocal('roll:')) if ((await L.getLocal(k)).jobId === 'J1') gone.push(k.split(':')[1]); return (await L.keysLocal(start)).filter((k) => !gone.includes(k.split(':')[1])).length }, { LIB, start })
  await p.waitForTimeout(8500); is('filmed the usual way: nothing extra is left on the phone', [await keys('roll:'), await keys('roll-bit:')], [0, 0])
  /* the phone lets go of the app, there and then: closed, and opened again */
  const again = async (id, keep = true) => { const k = await st(p, (s, id) => JSON.parse(JSON.stringify({ d: s.diary[id], j: s.jobs[id], r: s.rooms[id] })), id); { const errs = page.errs, c = page.context(); await page.close(); page = await open(b, 'phone', { context: c }); page.errs.unshift(...errs) } await set(); await p.evaluate(({ k, id, keep }) => window.__store.getState().commit((s) => { s.jobs[id] = k.j; s.rooms[id] = k.r; s.diary[id] = keep ? k.d : []; s.hist[id] = [] }, undefined, { undo: false }), { k, id, keep }); await p.evaluate(() => window.dispatchEvent(new Event('online'))) }
  await set(); await job('J7', 'installation'); await openWin(p, { t: 'video', jobId: 'J7', update: '2026-12-28' }); await p.waitForSelector('[data-recorder=ready]', { timeout: 20000 }); await p.click('[data-recorder-button=record]'); await p.waitForTimeout(8500)
  is('while he films it’s on the phone, second by second', [await keys('roll:'), (await keys('roll-bit:')) >= 2], [1, true]); await again('J7')
  await p.waitForFunction(() => (window.__store.getState().diary.J7 || []).length > 0, null, { timeout: 40000 }); await filled('J7', 40000); /* (the made-up camera shows nearly the same thing all along: the second room has a picture only when it's a different one) */
  is('closed in the middle: saved by itself, with the video, and filled in', await e('J7'), (x) => JSON.stringify({ ...x, rooms: x.rooms.map((r) => r.slice(0, r[0] === 'Powder room' ? 3 : 4)) }) === JSON.stringify({ n: 1, filling: null, rooms: DONE.map((r) => r.slice(0, r[0] === 'Powder room' ? 3 : 4)), before: 2, pct: ['100 0', '50'], stage: 'installation' }))
  const film7 = await p.evaluate(async () => { const s = window.__store.getState(), m = s.diary.J7[0].rooms[0].media[0], f = s.files.find((x) => x.id === m.fileId), v = document.createElement('video'); v.src = window.__kept[f.path || `made-up/${f.id}`] || Object.values(window.__kept)[0]; v.muted = true; await new Promise((r, no) => { v.onloadeddata = r; v.onerror = () => no(new Error('it does not play')); setTimeout(() => no(new Error('nothing')), 8000) }); return [v.videoWidth > 0, f.name] }); is('and it plays', film7[0], true); console.log(film7)
  await p.waitForTimeout(900); is('nothing extra is left', [await keys('roll:'), await keys('roll-bit:')], [0, 0])
  /* he pressed stop and the app closed: that second, before its update had it; and a moment later, before the update itself was kept */
  for (const [id, ms, kept] of [['J8', 15, true], ['J9', 700, false], ['J10', 700, true]]) {
    await set(); await job(id, 'installation'); await openWin(p, { t: 'video', jobId: id, update: '2026-12-28' }); await p.waitForSelector('[data-recorder=ready]', { timeout: 20000 }); await p.click('[data-recorder-button=record]'); await p.waitForTimeout(6500)
    await p.evaluate(() => { document.querySelector('[data-recorder-button=stop]').click() }); await p.waitForTimeout(ms); await again(id, kept); await p.waitForFunction((id) => (window.__store.getState().diary[id] || []).length > 0, id, { timeout: 40000 }).catch(() => {}); await filled(id, 40000).catch(() => {}); await p.waitForTimeout(1500); for (let i = 0; i < 5; i++) { await p.evaluate(async (LIB) => { await (await import(`${LIB}features/clips.ts`)).sendClips() }, LIB); await p.waitForTimeout(300) }
    is(`closed ${ms} ms after stop${kept ? '' : ', the update lost'}: one update, one video, once in the project`, [(await e(id))?.n, (await e(id))?.rooms[0][3], await st(p, (s, id) => s.files.filter((f) => f.jobId === id && /^video/.test(f.type || '')).length, id)], (x) => x[0] === 1 && x[1] === 'video+' && x[2] <= 1)
  }
  is('no errors', p.errs.filter((x) => !/net::ERR|not filled in/.test(x)), []); await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
