/* (Dec 29, 11:14 and 11:17) the end of the day: every job saved today, with its whole video, sent to David with one button */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
/** three jobs saved today, each with a picture a room and a whole video (made up here: tiles drawn on a canvas) */
async function seedDay(p, o = {}) {
  await p.evaluate(async ({ o }) => {
    const tile = (c, w, h, base, grout, n, t = 0) => { const g = c.getContext('2d'); g.fillStyle = grout; g.fillRect(0, 0, w, h); const sx = w / n, sy = sx * 0.55; for (let y = -1; y * sy < h + sy; y++) for (let x = -1; x * sx < w + sx; x++) { const k = ((x * 7 + y * 13) % 9 + 9) % 9; g.fillStyle = `hsl(${base[0]} ${base[1]}% ${base[2] + k * 1.1 - 4}%)`; g.fillRect(x * sx + (y % 2 ? sx / 2 : 0) + 2 + t, y * sy + 2, sx - 4, sy - 4) } const s = g.createLinearGradient(0, 0, w, h); s.addColorStop(0, 'rgba(255,255,255,.28)'); s.addColorStop(1, 'rgba(0,0,0,.32)'); g.fillStyle = s; g.fillRect(0, 0, w, h) }
    const pic = (base, grout, n) => { const c = document.createElement('canvas'); c.width = 480; c.height = 480; tile(c, 480, 480, base, grout, n); return c.toDataURL('image/jpeg', 0.8) }
    const film = async (base, grout, n) => { const c = document.createElement('canvas'); c.width = 540; c.height = 960; tile(c, 540, 960, base, grout, n); const st = c.captureStream(12), r = new MediaRecorder(st, { mimeType: 'video/webm' }), out = []; r.ondataavailable = (e) => out.push(e.data); const end = new Promise((ok) => { r.onstop = ok }); r.start(); for (let i = 0; i < 12; i++) { tile(c, 540, 960, base, grout, n, i * 6); await new Promise((ok) => setTimeout(ok, 60)) } r.stop(); await end; return URL.createObjectURL(new Blob(out, { type: 'video/webm' })) }
    const S = window.__store
    const looks = { marble: [[38, 16, 84], '#b9b2a4', 4], slate: [[205, 8, 44], '#2d3236', 5], sand: [[32, 34, 70], '#e9e1d2', 6], sage: [[140, 14, 62], '#eef0ea', 8] }
    const pics = Object.fromEntries(Object.entries(looks).map(([k, v]) => [k, pic(...v)]))
    const films = { a: await film(...looks.marble), b: await film(...looks.slate) }
    S.getState().commit((s) => {
      const ids = Object.values(s.jobs).filter((j) => ['installation', 'punch'].includes(j.stage) && !j.closed && !j.hold).map((j) => j.id).slice(0, o.n || 3)
      window.__ids = ids
      const M = (id, kind, url, room) => ({ id, kind, label: room, url })
      const day = 'Dec 28'
      ids.forEach((id, i) => {
        const at = Date.now() - (ids.length - i) * 3600_000
        const rooms = i === 0 ? [
          { room: 'Family room', say: 'Floor is done. The border isn’t done yet.', items: [], media: [M(`p${i}1`, 'photo', pics.marble, 'Family room'), M(`v${i}`, 'video', films.a, 'Family room')] },
          { room: 'Top bathroom', say: 'All done, the walls and the floor. Niche too.', items: [], media: [M(`p${i}2`, 'photo', pics.slate, 'Top bathroom')] },
          { room: 'Kitchen', say: 'Backsplash is half done.', items: [], media: [M(`p${i}3`, 'photo', pics.sand, 'Kitchen')] },
        ] : i === 1 ? [
          { room: 'Master bathroom', say: 'Shower walls are up. Floor starts tomorrow.', items: [], media: [M(`p${i}1`, 'photo', pics.sage, 'Master bathroom'), M(`v${i}`, 'video', films.b, 'Master bathroom')] },
        ] : [{ room: 'Lobby', items: [], media: [M(`p${i}1`, 'photo', pics.sand, 'Lobby'), M(`p${i}2`, 'photo', pics.marble, 'Lobby')], note: 'Lobby floor is prepped.' }]
        s.diary[id] = [{ id: `d${at}`, date: day, who: s.jobs[id].crew || 'leo', workers: 2, rooms, ...(i === 1 ? { shortage: true, note: 'Short on thinset.' } : {}) }, ...(s.diary[id] || []).filter((e) => e.date !== day)]
      })
      s.rules.poCheck = { ...(s.rules.poCheck || {}), phone: '(732) 555-0188', email: 'david@example.com' }
    }, undefined, { undo: false })
  }, { o })
  await p.waitForTimeout(400)
}
module.exports = { seedDay }
if (require.main === module) (async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1 })
    await seedDay(p)
    const ids = await p.evaluate(() => window.__ids), words = () => p.locator('[data-day-words]:visible').first().innerText()
    is(T('Today: saved, not sent yet'), [await words(), await p.locator('[data-day-go]').innerText()], ['3 saved', 'Send to David'])
    await p.evaluate(() => document.querySelector('[data-updates]').scrollIntoView({ block: 'center' })); await shot(p, `sd-${size}-today`)
    await p.click('[data-day-fold]'); await p.waitForTimeout(200); is(T('unfolded: the three'), await p.locator('[data-update-done="1"]').count(), 3); await p.click('[data-day-fold]')
    await p.click('[data-day-go]'); await p.waitForSelector('[data-send-day]:visible'); await p.waitForTimeout(1200)
    is(T('its window: three jobs, all checked'), [await p.locator('[data-day-job]:visible').count(), await p.locator('[data-day-job][aria-checked=true]:visible').count(), await p.locator('[data-day-sub]:visible').first().innerText()], [3, 3, '3 jobs saved, not sent yet'])
    is(T('to David, both ways, nothing to type'), await p.locator('[data-day-to]:visible').innerText().then((t) => t.replace(/\s+/g, ' ')), 'To David WhatsApp and email Change')
    await shot(p, `sd-${size}-1`)
    const page = p.frameLocator('iframe:visible').first()
    is(T('what he gets: every job, the whole videos'), [await page.locator('.j').count(), await page.locator('video').count(), await page.locator('.toc li').count(), await page.locator('.rm b').allInnerTexts()], [3, 2, 3, ['Family room', 'Top bathroom', 'Kitchen', 'Master bathroom']])
    is(T('nothing scrolls sideways on it'), await page.locator('html').evaluate((e) => e.scrollWidth <= e.clientWidth + 1), true)
    if (size === 'phone') { await p.evaluate(() => { const f = document.querySelector('iframe'); f.scrollIntoView({ block: 'start' }) }); await p.waitForTimeout(400); await shot(p, `sd-${size}-1b`) }
    for (const [k, w] of [['wa', 'WhatsApp'], ['mail', 'Email']]) { await p.locator(`button:visible:text-is("${w}")`).last().click(); await p.waitForTimeout(500); await shot(p, `sd-${size}-${k}`) }
    /* one off: it stays for later */
    await p.locator('[data-day-job]:visible').nth(2).click(); await p.waitForTimeout(250)
    is(T('one off: two go'), [await p.locator('[data-day-job][aria-checked=true]:visible').count(), await p.locator('[data-send-day]:visible').getAttribute('data-send-day')], [2, '2'])
    await p.locator('[data-day-send]:visible').click(); await p.waitForTimeout(600)
    is(T('sent: the window is gone, each says so in its history'), [await st(p, (s) => s.modals.length), await st(p, (s, ids) => ids.slice(0, 2).map((i) => [s.hist[i][0].title, s.diary[i][0].shared.to.join()]), ids), await st(p, (s, ids) => !!s.diary[ids[2]][0].shared, ids)], [0, [['Sent to David with the day’s jobs', 'David'], ['Sent to David with the day’s jobs', 'David']], false])
    is(T('what did it: one slip'), await p.locator('[data-pop-title]').innerText(), '2 jobs sent to David')
    is(T('the one left still waits'), await words(), '1 saved, 2 sent'); await shot(p, `sd-${size}-sent1`)
    await p.click('[data-day-go]'); await p.waitForSelector('[data-send-day]:visible'); await p.waitForTimeout(700)
    is(T('open again: only the new one is checked, the others say he has them'), [await p.locator('[data-day-sub]:visible').first().innerText(), await p.locator('[data-day-job][aria-checked=true]:visible').count(), await p.locator('[data-day-job]:visible').allInnerTexts().then((l) => l.map((x) => /He has it/.test(x)))], ['1 more since you sent it', 1, [true, true, false]]); await shot(p, `sd-${size}-2`)
    await p.locator('[data-day-send]:visible').click(); await p.waitForTimeout(500)
    is(T('all sent: when, and a way to see it'), [/^Sent to David at \d+:\d\d (AM|PM)$/.test(await words()), await p.locator('[data-day-go]').count(), await p.locator('[data-day-see]').innerText()], [true, 0, 'See it'])
    await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('[data-updates]').scrollIntoView({ block: 'center' })); await shot(p, `sd-${size}-sent2`)
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(3200)
    /* every update is in, nothing else is left: that's what's next */
    await seedDay(p); await p.evaluate(() => window.__store.getState().commit((s) => { delete s.rules.daySent; const on = window.__ids; s.tasks = []; s.events = []; s.punch = []; s.meetings = []; Object.values(s.jobs).forEach((j) => { if (!on.includes(j.id)) j.hold = { reason: 'x', since: 'Dec 1', by: 'ys' } }) }, undefined, { undo: false })); await p.waitForTimeout(500)
    /* (whatever the hour is here) */
    await p.clock.setSystemTime(new Date('2026-12-28T10:05:00')); await p.evaluate(() => window.__store.getState().commit((s) => { s.rules.seenAt = 2 }, undefined, { undo: false })); await p.waitForTimeout(300)
    const early = await p.locator('[data-next-title]').innerText().catch(() => '')
    await p.clock.setSystemTime(new Date('2026-12-28T16:40:00')); await p.evaluate(() => window.__store.getState().commit((s) => { s.rules.seenAt = 1 }, undefined, { undo: false })); await p.waitForTimeout(300)
    is(T('in the morning, another thing to do comes first'), early, 'Pick the installer')
    await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(200); await shot(p, `sd-${size}-next`)
    is(T('every update in: sending them is next, one button for it'), [await p.locator('[data-next-title]').innerText().catch(() => ''), await p.locator('[data-day-next]').count(), await p.locator('[data-day-go]').count(), await words()], ['Send today’s 3 jobs to David', 1, 0, '3 saved'])
    /* each contractor his own job; a video on its way; his number not known yet */
    await p.evaluate(async (APP) => { const F = await import(`/@fs${APP}/src/tileos/lib/files.ts`); window.__REAL.files = { put: async () => 'x', url: async () => '' }; F.useSending.setState({ list: [{ id: 'v', name: 'Video', size: 9e6, video: true, pct: 40, at: 0 }] }); window.__store.getState().commit((s) => { delete s.rules.poCheck; s.team.forEach((m) => { if (/david/i.test(m.first)) { delete m.phone; delete m.email } }) }, undefined, { undo: false }) }, APP)
    await p.click('[data-day-next]'); await p.waitForSelector('[data-send-day]:visible'); await p.waitForTimeout(700)
    is(T('nobody’s number: the boxes are open, no Send yet'), [await p.locator('[data-day-to] input:visible').count() >= 1, await p.locator('[data-day-send]:visible').isDisabled()], [true, true])
    await p.locator('[data-day-theirs]:visible [role=switch]').click(); await p.waitForTimeout(300); is(T('each contractor: who gets which job'), await p.locator('[data-day-their]:visible').count() > 0, true)
    is(T('videos still going up: it says so'), await p.locator('[data-day-say]:visible').innerText(), '2 videos are still going up, 40%. David sees each one as soon as it’s there. Keep Tile OS open.'); await shot(p, `sd-${size}-3`)
    await p.locator('[data-day-to] input:visible').first().fill('(732) 555-0188'); await p.waitForTimeout(200); is(T('his number in: it can go'), await p.locator('[data-day-send]:visible').isDisabled(), false)
    /* the page itself, as he opens it */
    if (size === 'desk') { const html = await p.locator('iframe').first().getAttribute('srcdoc'); for (const [w, h, k] of [[390, 844, 'phone'], [1366, 768, 'desk']]) { const q = await p.context().newPage(); await q.setViewportSize({ width: w, height: h }); await q.goto('about:blank'); await p.evaluate(() => 0); await q.setContent(html); await q.waitForTimeout(500); await q.screenshot({ path: `${__dirname}/../pics/sd-him-${k}.png` }); is(`his page, ${k}: nothing runs off the side`, await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true); await q.close() } }
    /* (the check's own clock can't run inside the picture of his page: not the app's) */
    is(T('no errors'), p.errs.filter((x) => !/Blocked script execution in 'about:srcdoc'/.test(x)), []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
