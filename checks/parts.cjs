/* (Dec 29, 18:54) "literally have the videos and pictures from each area": he walks the job with one video, and every room has its own part of it and its own pictures */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const LIB = `/@fs${APP}/src/tileos/`
;(async () => {
  const b = await start()
  for (const size of ['phone', 'desk']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1.2 })
    /* the sums: where each room's part starts and ends, and which pictures */
    if (size === 'phone') {
      const r = await p.evaluate(async (LIB) => {
        const W = await import(`${LIB}lib/walk.ts`), L = (at, to, text) => ({ at, to, text }), lines = [L(0.4, 2, 'Okay, kitchen.'), L(2, 5, 'The floor is done.'), L(5, 8, 'Watch out for the ladder.'), L(8, 12, 'The splash is not done.'), L(14, 16, 'Powder room.'), L(16, 20, 'Floor is half done.'), L(24, 26, 'Back in the kitchen, order grout.')]
        const rooms = [{ lines: [1, 2, 4, 7] }, { lines: [5, 6] }, { lines: [] }], B = (n) => ({ size: n }), px = (v) => Array(432).fill(v)
        const stills = [{ at: 1, blob: B(90), px: px(10) }, { at: 3, blob: B(120), px: px(10) }, { at: 4.4, blob: B(100), px: px(12) }, { at: 9, blob: B(80), px: px(90) }, { at: 11, blob: B(70), px: px(91) }, { at: 17, blob: B(110), px: px(200) }, { at: 25, blob: B(60), px: px(11) }]
        return { part: W.stretchOf(rooms, lines), pics: W.picsFor(rooms, lines, stills).map((l) => l.map((x) => x.at)), old: W.picsFor([{ lines: [1, 2, 3, 4] }], lines, stills.map(({ px, ...x }) => x)).map((l) => l.map((x) => x.at)) }
      }, LIB)
      is('from when he gets to a room till he gets to the next one; where he talks about it the longest', r.part, [{ from: 0, to: 14 }, { from: 13, to: 24 }, null].map((x) => x || undefined))
      is('the best picture, and another only when it shows something else', r.pics, [[3, 9], [17], []])
      is('no way to tell them apart: one picture, like before', r.old, [[3]])
    }
    await p.evaluate(async (LIB) => {
      window.__fillWait = 500
      const R = window.__REAL; R.files = { put: async (job, id, body) => { (window.__kept ||= {})[`made-up/${id}`] = URL.createObjectURL(body); return `made-up/${id}` }, url: async (path) => (window.__kept || {})[path] || '' }
      R.ai = async (prompt) => (/walked through a job/.test(prompt) ? JSON.stringify({ rooms: [{ room: 'Kitchen', say: 'Floor is done. The backsplash isn’t started.', lines: [1, 2], areas: [{ n: 1, step: 'done' }, { n: 2, step: 'no' }] }, { room: 'Powder room', say: 'Floor is half done.', lines: [3], areas: [{ n: 3, step: 'half' }] }], note: '', stops: '', short: '', change: '', unsure: [] }) : '{}')
      window.__store.getState().commit((s) => { const j = s.jobs.P1 = { ...JSON.parse(JSON.stringify(s.jobs['118'])), id: 'P1', name: '9 Made Up Lane', address: '9 Made Up Lane, Lakewood NJ', stage: 'installation', start: { day: '2026-12-20', at: {} } }; delete j.onSite; delete j.crewPlan; s.diary.P1 = []; s.hist.P1 = []; const S = (name) => ({ name, sf: 100, pct: 0, state: 'ready' }); s.rooms.P1 = [{ name: 'Kitchen', surfaces: [S('Floor'), S('Backsplash')] }, { name: 'Powder room', surfaces: [S('Floor')] }].map((r) => ({ ...JSON.parse(JSON.stringify(s.rooms['118'][0])), ...r })) }, undefined, { undo: false })
      /* nine seconds: a green kitchen, then a brown powder room */
      const c = document.createElement('canvas'); c.width = 360; c.height = 640; const g = c.getContext('2d'), t0 = performance.now(), sec = () => (performance.now() - t0) / 1000, stills = []
      const draw = () => { const k = sec() < 5; g.fillStyle = k ? (sec() < 2.5 ? '#2c6a4e' : '#e8e2d2') : '#8a5a2b'; g.fillRect(0, 0, 360, 640); g.fillStyle = '#fff'; g.font = '44px sans-serif'; g.strokeStyle = '#000'; for (let y = 0; y < 640; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(360, y + (k ? 0 : 30)); g.stroke() } g.fillText(k ? 'Kitchen' : 'Powder', 40, 300); g.fillText(sec().toFixed(1), 40, 360) }
      draw(); const t = setInterval(draw, 60), r = new MediaRecorder(c.captureStream(16), { mimeType: 'video/mp4', videoBitsPerSecond: 800000 }), bits = []; r.ondataavailable = (e) => bits.push(e.data); r.start(500)
      const snap = setInterval(() => { const at = sec(), tiny = document.createElement('canvas'), q = tiny.getContext('2d'); tiny.width = tiny.height = 12; q.drawImage(c, 0, 0, 12, 12); const px = Array.from(q.getImageData(0, 0, 12, 12).data).filter((_, i) => i % 4 !== 3); c.toBlob((blob) => stills.push({ at, blob, px }), 'image/jpeg', 0.8) }, 700)
      await new Promise((x) => setTimeout(x, 9200)); r.stop(); await new Promise((x) => { r.onstop = x }); clearInterval(t); clearInterval(snap)
      const { wholeVideo } = await import(`${LIB}lib/mp4whole.ts`), f = await wholeVideo(new File(bits, '9-Made-Up-Lane.mp4', { type: 'video/mp4' })), F = await import(`${LIB}features/job/fill.ts`)
      window.__entry = await F.filmed('P1', '2026-12-28', { files: [f], heard: Promise.resolve({ pieces: [{ from: 0.3, to: 4.6, text: 'Kitchen, the floor is done. The backsplash is not started.' }, { from: 5.2, to: 8.6, text: 'Powder room, the floor is half done.' }], missed: false }), stills })
    }, LIB)
    await p.waitForFunction(() => { const x = window.__store.getState().diary.P1[0]; return x && !x.filling && x.rooms.every((r) => r.media.every((m) => m.fileId)) }, null, { timeout: 20000 }); await p.waitForTimeout(300)
    const e = await st(p, (s) => { const x = s.diary.P1[0], v = x.rooms.flatMap((r) => r.media).find((m) => m.kind === 'video'); return { rooms: x.rooms.map((r) => [r.room, r.media.map((m) => m.kind).join(), r.clip && [r.clip.of === v.id, Math.round(r.clip.from), Math.round(r.clip.to)]]) } })
    is(T('one video; each room has its part of it, and its pictures'), e.rooms, [['The job', 'video', undefined], ['Kitchen', 'photo,photo', [true, 0, 5]], ['Powder room', 'photo', [true, 4, 12]]].map((r) => r.map((x) => (x === undefined ? null : x))).map((r) => (r[2] === null ? [r[0], r[1], undefined] : r)))
    is(T('no picture of the next room among this one’s'), await p.evaluate(async (LIB) => { const F = await import(`${LIB}lib/files.ts`), s = window.__store.getState(), out = []; for (const r of s.diary.P1[0].rooms.slice(1)) for (const m of r.media) { const url = await F.fileUrl(s.files.find((f) => f.id === m.fileId)), i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 8; g.drawImage(i, 0, 0, 8, 8); const d = g.getImageData(1, 1, 1, 1).data; out.push([r.room, d[0] > 110 && d[2] < 90 ? 'brown' : 'kitchen']) } return out }, LIB), [['Kitchen', 'kitchen'], ['Kitchen', 'kitchen'], ['Powder room', 'brown']])
    /* the update, opened again: a small play button by each room */
    await openWin(p, { t: 'daily', jobId: 'P1' }); await p.waitForTimeout(500); is(T('by each room’s name: play its part, and how long it is'), await p.locator('[data-review-room] [data-room-clip]').evaluateAll((l) => l.map((x) => [x.dataset.roomClip, /^\d:\d\d$/.test(x.innerText.trim())])), [['Kitchen', true], ['Powder room', true]]); await shot(p, `parts-${size}-1`)
    await p.locator('[data-room-clip="Powder room"]').click(); await p.waitForFunction(() => { const v = document.querySelector('video[data-film]'); return v && v.readyState >= 1 }, null, { timeout: 8000 }); await p.waitForTimeout(900); const at = await p.evaluate(() => { const v = document.querySelector('video[data-film]'); return [v.dataset.film.split('-').map((x) => Math.round(x)), v.currentTime >= 4 && v.currentTime < 7.5] }); is(T('it starts in that room, not at the beginning'), at, [[4, 12], true]); await shot(p, `parts-${size}-2`)
    await st(p, (s) => s.close()); await p.waitForTimeout(200)
    /* its words put right and saved: the part is still there */
    await p.locator('[data-review-say]').first().fill('Floor is done. The backsplash starts Monday.'); await p.click('[data-daily-done]'); await p.waitForTimeout(500); is(T('his words are in'), await st(p, (s) => s.diary.P1[0].rooms.find((r) => r.room === 'Kitchen').say), 'Floor is done. The backsplash starts Monday.'); is(T('saved again: still there'), await st(p, (s) => s.diary.P1[0].rooms.filter((r) => r.clip).map((r) => r.room).sort()), ['Kitchen', 'Powder room'])
    /* the project's photos: the whole video with everything, a room's part with the room */
    await st(p, (s) => s.closeAll()); await openWin(p, { t: 'job', id: 'P1', tab: 'photos' }); await p.waitForTimeout(600); is(T('all the photos: the whole video once, no parts'), [await p.locator('[data-photos-tab] video').count(), await p.locator('[data-photo-part]').count()], [1, 0]); await shot(p, `parts-${size}-3`)
    await p.locator('[data-photos-rooms] >> text=Kitchen').first().click(); await p.waitForTimeout(500); is(T('one room: its part of the video first, then its pictures'), [await p.locator('[data-photo-part]').count(), await p.locator('[data-photos-day] button').count()], [1, 3]); await shot(p, `parts-${size}-4`)
    await p.locator('[data-photos-day] button').first().click(); await p.waitForTimeout(900); is(T('pressed: it plays that part'), await p.evaluate(() => document.querySelector('video[data-film]')?.dataset.film.split('-').map((x) => Math.round(x))), [0, 5])
    is(T('it stops where the room ends'), await p.evaluate(() => new Promise((res) => { const v = document.querySelector('video[data-film]'); v.muted = true; v.currentTime = 4.2; void v.play(); const t0 = Date.now(), t = setInterval(() => { if ((v.paused && v.currentTime > 4.5) || Date.now() - t0 > 5000) { clearInterval(t); res([v.paused, v.currentTime < 6.2]) } }, 60) })), [true, true])
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1500)); process.exit(2) })
