/* (Dec 29, 11:14) he walks a job with the camera and says what's done: heard while he films, a room at a time, one picture each, the whole video, saved once */
const { chromium } = require('playwright')
const { open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await chromium.launch({ args: ['--font-render-hinting=none', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  for (const size of ['phone']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: 2 })
    /* a job with a family room, going for months, nothing in Tile OS yet */
    await p.evaluate(async (APP) => {
      const R = window.__REAL, V = await import(`/@fs${APP}/src/tileos/components/ui/voice.ts`), s = window.__store.getState()
      const say = ['Okay, we’re here. Family room. See, the floor was done, but the border wasn’t done.', 'Top bathroom is all done. And in the den the floor is half done. We need more thinset.']
      window.__hear = []; window.__asks = []
      V.setHearer(async (audio, hint, _s, o) => { window.__hear.push({ n: audio.length, hint, o }); await new Promise((r) => setTimeout(r, 200)); return say[window.__hear.length - 1] || '' })
      R.ai = async (prompt, pages, _s, o) => { window.__asks.push({ prompt, pages: pages.length, o }); await new Promise((r) => setTimeout(r, 300)); return JSON.stringify(window.__answer) }
      s.commit((x) => {
        const j = x.jobs['118']; j.stage = 'installation'; delete j.start; x.diary['118'] = []
        const S = (name) => ({ name, sf: 100, pct: 0, state: 'ready' })
        x.rooms['118'] = [{ name: 'Family room', surfaces: [S('Floor'), S('Floor border')] }, { name: 'Top bathroom', surfaces: ['Floor', 'Walls', 'Shower floor', 'Shower walls', 'Niche', 'Saddle'].map(S) }, { name: 'Kitchen', surfaces: [S('Floor')] }].map((r) => ({ ...JSON.parse(JSON.stringify(x.rooms['118'][0])), ...r }))
      }, undefined, { undo: false })
      /* the AI missed the floor, and got the border backwards */
      window.__answer = { rooms: [{ room: 'Family room', say: 'Floor is done. The border isn’t done yet.', lines: [2, 3], areas: [{ n: 2, step: 'done' }] }, { room: 'Top bathroom', say: 'All done.', lines: [4], areas: [3, 4, 5, 6, 7, 8].map((n) => ({ n, step: 'done' })) }, { room: 'Den', say: 'Floor is half done.', lines: [5], areas: [] }], note: '', stops: '', short: 'Thinset', change: '', unsure: [5] }
    }, APP)
    await openWin(p, { t: 'daily', jobId: '118' })
    is(T('its first update opens like every other'), await p.locator('[data-daily-step]').getAttribute('data-daily-step'), 'mark')
    await shot(p, `walk-${size}-1`)
    await p.click('[data-film-go]'); await p.waitForSelector('[data-recorder=ready]', { timeout: 20000 }); await shot(p, `walk-${size}-2`)
    await p.click('[data-recorder-button=record]'); await p.waitForTimeout(9500)
    await shot(p, `walk-${size}-3`)
    const t0 = Date.now(); await p.click('[data-recorder-button=stop]')
    await p.waitForSelector('[data-daily-step=review]', { timeout: 30000 }); const took = Date.now() - t0
    is(T('from stop to filled in, seconds'), took < 5000, true); console.log(size, 'from stop to filled in', took, 'ms;', await p.evaluate(() => window.__hear.map((h) => [h.n, h.o && h.o.type, h.o && h.o.walk])))
    await p.waitForTimeout(900)
    const card = await p.evaluate(() => [...document.querySelectorAll('[data-review-room]')].map((r) => [r.dataset.reviewRoom, r.querySelector('[data-review-say]')?.value, [...r.querySelectorAll('[data-review-word]')].map((w) => w.innerText.trim()).join(', '), !!r.querySelector('[data-review-photo]')]))
    is(T('a room at a time, what he said, each word, one picture'), card, [['Family room', 'Floor is done. The border isn’t done yet.', 'Done, Not done', true], ['Top bathroom', 'All done.', 'Done', true], ['Den', 'Floor is half done.', '', true]])
    const pics = await p.evaluate(() => [...document.querySelectorAll('[data-review-photo] img')].map((i) => i.src)); is(T('three pictures, three different ones'), [pics.length, new Set(pics).size], [3, 3])
    is(T('the whole video is there'), await p.locator('[data-review-video] video').count(), 1)
    is(T('no pictures went to the AI, only his words'), await p.evaluate(() => [window.__asks.length, window.__asks[0].pages, window.__asks[0].o?.walk]), [1, 0, true])
    is(T('short on material is on'), await p.locator('[data-flag-short][aria-pressed=true]').count(), 1)
    await shot(p, `walk-${size}-4`); await p.evaluate(() => document.querySelector('[data-daily-save]').scrollIntoView()); await p.waitForTimeout(200); await shot(p, `walk-${size}-5`)
    /* the den is the kitchen */
    await p.click('[data-review-which-pick]'); await p.waitForTimeout(250); await p.locator('[role=option]:has-text("Kitchen")').first().click(); await p.waitForTimeout(350)
    is(T('a name that isn’t on the job: picked once, its floor follows'), await p.evaluate(() => { const r = document.querySelector('[data-review-room="Kitchen"]'); return [r?.querySelector('[data-review-say]')?.value, r?.querySelector('[data-review-word]')?.innerText.trim()] }), ['Floor is half done.', 'Half'])
    is(T('done before today, till he says it isn’t'), await p.locator('[data-review-old]').getAttribute('data-review-old'), '1')
    await p.click('[data-daily-save]'); await p.waitForTimeout(700)
    const saved = await st(p, (s) => { const e = s.diary['118'][0]; return [s.diary['118'].length, e.rooms.map((r) => [r.room, r.say, r.items.length, r.media.map((m) => m.kind).join('+')]), s.rooms['118'].map((r) => r.surfaces.map((x) => x.pct).join(' ')), !!s.jobs['118'].start] })
    is(T('saved once: his words, a picture a room, the video, where it’s up to'), saved, [1, [['Family room', 'Floor is done. The border isn’t done yet.', 0, 'photo+video'], ['Top bathroom', 'All done.', 0, 'photo'], ['Kitchen', 'Floor is half done.', 0, 'photo']], ['100 0', '100 100 100 100 100 100', '50'], true])
    is(T('off the bill and the pay'), await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/progressbill.ts`), s = window.__store.getState(); return m.weekBill(s, '118', m.weekOfKey(m.billWeeks(s)[0].key)).due }, APP), 0)
    await shot(p, `walk-${size}-6`)
    await openWin(p, { t: 'job', id: '118', tab: 'progress' }).catch(() => 0); await p.waitForTimeout(500); await p.evaluate(() => { const l = document.querySelector('[data-update-line-head]'); if (l) { l.scrollIntoView({ block: 'center' }); l.click() } }); await p.waitForTimeout(500); await shot(p, `walk-${size}-7`)
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1500)); process.exit(2) })
