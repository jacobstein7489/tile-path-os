/* (Dec 29, 13:07) "I gotta be able to upload and move on to the next thing… It needs to be 100% perfect": what can go wrong after he pressed stop */
const { chromium } = require('playwright')
const { open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const LIB = `/@fs${APP}/src/tileos/`
;(async () => {
  const b = await chromium.launch({ args: ['--font-render-hinting=none', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  const p = await open(b, 'phone', { scale: 1 })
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
  const filled = (id, t = 25000) => p.waitForFunction((id) => { const x = window.__store.getState().diary[id][0]; return x && !x.filling }, id, { timeout: t }).then(() => p.waitForTimeout(500))
  const DONE = [['The job', '', '', 'video+'], ['Kitchen', 'Floor is done. The backsplash isn’t started.', '', 'photo+'], ['Powder room', 'Floor is half done.', '', 'photo+']]

  /* 13:08: "48 Blue River, it couldn't, because it was still in prep" */
  await set(); await job('J1', 'setup'); await openWin(p, { t: 'job', id: 'J1', tab: 'progress' }); await p.waitForTimeout(400)
  is('a job still in prep: today’s update is right there', await p.locator('[data-progress-update]:visible').count(), 1); await shot(p, 'fill-prep'); await p.evaluate(() => window.__store.getState().closeAll())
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

  /* taken back right away: nothing is left of it */
  await set(); await job('J6', 'installation'); await film('J6'); await p.click('[data-pop-undo]'); await p.waitForTimeout(1800); is('Undo: no update, nothing marked', await st(p, (s) => [(s.diary.J6 || []).length, s.rooms.J6.map((r) => r.surfaces.map((x) => x.pct).join(' '))]), [0, ['0 0', '0']])
  is('no errors', p.errs.filter((x) => !/net::ERR|not filled in/.test(x)), []); await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
