/* (Dec 31, 16:57 and 17:12) a job's To do: every line one look, a touch-up and a to-do the same: its words, its photo or video, who, when; the way back to the WhatsApp it came from. And the chat: one card that says what Tile OS did, an answer about what they just said, and that it waits */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const V = (x) => `${x}:visible`
const seed = (p, stage) => p.evaluate(async ({ stage }) => {
  /* a made-up video, one second long, drawn here */
  const film = async (color, words) => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d'), paint = (k) => { g.fillStyle = color; g.fillRect(0, 0, 320, 240); g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.fillText(words, 30, 130); g.fillRect(20 + k, 180, 40, 12) }
    paint(0); const st = c.captureStream(12), r = new MediaRecorder(st, { mimeType: 'video/webm' }), bits = []; r.ondataavailable = (e) => bits.push(e.data); const over = new Promise((res) => { r.onstop = res }); r.start(); for (let i = 0; i < 14; i++) { paint(i * 8); await new Promise((x) => setTimeout(x, 70)) } r.stop(); await over; return URL.createObjectURL(new Blob(bits, { type: 'video/webm' })) }
  const R = window.__REAL; const v1 = await film('#7c6f5a', 'NICHE'), v2 = await film('#4d6b78', 'GAP'); R.files = { ...(R.files || {}), url: async (path) => ({ 'wa/v1': v1, 'wa/v2': v2 })[path] || '', put: async () => 'x', remove: async () => undefined }
  const now = Date.now(), at = (m) => new Date(now - m * 60000).toISOString()
  window.__store.getState().commit((s) => {
    const J = (id, name, st) => { s.jobs[id] = { ...JSON.parse(JSON.stringify(Object.values(s.jobs)[0])), id, name, address: `${name}, Lakewood, NJ`, client: 'Sample Client', stage: st, crew: 'philip', site: 'yakov', issues: [], hold: undefined, qb: undefined } }
    J('elm', '114 Elm Place', stage); s.tasks = s.tasks.filter((t) => t.jobId !== 'elm'); s.punch = s.punch.filter((x) => x.jobId !== 'elm'); s.notices = s.notices.filter((n) => !n.wa)
    const T = (id, title, x = {}) => s.tasks.unshift({ id, jobId: 'elm', title, type: 'Field', owner: 'yakov', for: ['site'], state: 'now', due: 'Tomorrow', log: [{ date: 'Dec 28', time: '5:09 PM', who: 'system', text: 'Created' }], ...x })
    T('tu', 'Touch-ups', { action: { label: 'Open the list', kind: 'tab:touchups' }, due: 'Dec 26' }); T('wp', 'Check and fix the waterproofing', { tone: 'bad', media: ['wa1.0'], detail: '(732) 555-0142 on WhatsApp: “This niche needs to be fixed. Also, the waterproofing is not so good, okay?”' }); T('trim', 'Figure out tile trim', { due: 'Today', owner: 'ys' }); T('old', 'Send the grout color', { state: 'done', doneAt: 'Dec 27', doneOn: '2026-12-27' })
    const P = (id, text, x = {}) => s.punch.push({ id, jobId: 'elm', taskId: 'tu', text, where: '', owner: 'philip', status: 'open', ...x })
    P('p1', 'Install bench, guest bathroom'); P('p2', 'Fix the niche', { media: ['wa1.0'], taskId: undefined, note: '(732) 555-0142 on WhatsApp: “This niche needs to be fixed. Also, the waterproofing is not so good, okay?”' })
    s.files.push({ id: 'wa1.0', jobId: 'elm', name: 'Video.webm', size: 9, type: 'video/webm', kind: 'photo', path: 'wa/v1', at: 'Dec 28', by: '' })
    s.notices.unshift({ id: 'wa1', jobId: 'elm', text: '(732) 555-0142: video', when: 'Just now', kind: 'field', unread: true, wa: { from: '+17325550142', to: '', type: 'video', body: '', heard: 'This niche needs to be fixed. Also, the waterproofing is not so good, okay?', at: at(6), done: true, made: ['p2', 'wp'], filed: true, media: [{ type: 'video/webm' }], files: [{ i: 0, type: 'video/webm', path: 'wa/v1', name: '' }] } })
    s.notices.push({ id: 'wa0', jobId: 'elm', text: 'x', when: "12 days ago", kind: "field", unread: false, wa: { from: '+17325550142', to: '', type: 'text', body: 'There is a leak in the attic', at: at(12 * 24 * 60), done: true, made: ["leak"] } })
    for (let i = 0; i < 9; i++) s.notices.push({ id: 'wb' + i, jobId: 'elm', text: 'x', when: 'x', kind: 'field', unread: false, wa: { from: '+17325550142', to: '', type: 'text', body: `An older message, number ${i}. It has a few words in it so it takes some room on the screen.`, at: at(60 * 24 * 2 + i), done: true } })
    s.tasks.unshift({ id: 'leak', jobId: 'elm', title: 'Check the leak in the attic', type: 'Field', owner: 'yakov', for: ['site'], state: 'now', due: 'Today', log: [] })
  }, undefined, { undo: false })
}, { stage })
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const phone = size === 'phone', T = (x) => `${size}: ${x}`
    for (const stage of ['punch', 'installation']) {
      const p = await open(b, size, { scale: 2 }); await seed(p, stage)
      await p.evaluate(() => window.__store.getState().go({ page: 'job', id: 'elm' })); await p.waitForTimeout(900)
      if (!(await p.locator(V('[data-whats-left]')).count())) { await openWin(p, { t: 'job', id: 'elm' }); await p.waitForTimeout(700) }
      const lines = () => p.evaluate(() => [...document.querySelectorAll('[data-whats-left] [data-left-line]')].filter((e) => e.getBoundingClientRect().width).map((e) => { const v = (q) => [...e.querySelectorAll(q)].find((x) => x.getBoundingClientRect().width), under = v('[data-left-under]'); return [e.dataset.leftLine, e.querySelector('[data-left-what]').innerText, `${v('[data-faces]')?.dataset.faces || ''} ${(under || v('[data-left-when]'))?.innerText || ''}`.replace(/\s+/g, ' ').trim(), !!v('[data-peek]')] }))
      const l = await lines(); console.log(size, stage, JSON.stringify(l))
      is(T(`${stage}: each touch-up and each to-do is a line, the same way`), l.map((x) => x[0]).sort(), ['leak', 'p1', 'p2', 'trim', 'wp'])
      is(T(`${stage}: whose, on every one: a circle, no name`), [l.every((x) => /^(philip|yakov|ys)\b/.test(x[2])), await p.locator('[data-whats-left] [data-who-name]').count()], [true, 0])
      is(T(`${stage}: the video on both that came from it, and no empty box on the rest`), [l.filter((x) => x[3]).map((x) => x[0]).sort(), await p.locator('[data-whats-left] [data-left-touch-add]').count()], [['p2', 'wp'], 0])
      is(T(`${stage}: what's which, once`), await p.evaluate(() => [...document.querySelectorAll('[data-left-band]')].map((e) => e.dataset.leftBand)), stage === 'punch' ? ['Touch-ups', 'To do'] : ['To do', 'Touch-ups'])
      if (stage === 'punch') is(T('the touch-ups’ next step is on their band'), await p.textContent('[data-left-touch-go]'), 'Book the return visit')
      const line = await p.evaluate(() => { const r = [...document.querySelectorAll('[data-whats-left] [data-left-line]')].map((e) => e.querySelector('[data-left-what]').parentElement.getBoundingClientRect().left); return Math.max(...r) - Math.min(...r) }); is(T(`${stage}: the words start at one line`), line < 1, true)
      const seen = await p.evaluate(async () => { const v = document.querySelector('[data-whats-left] video'); if (!v) return 'none'; for (let i = 0; i < 40 && v.readyState < 2; i++) await new Promise((r) => setTimeout(r, 100)); const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 8, 8); const d = g.getImageData(0, 0, 1, 1).data; return d[0] + d[1] + d[2] > 60 }); is(T(`${stage}: it shows its first moment, not a black square`), seen, true)
      is(T(`${stage}: what's done is folded at the end`), await p.locator('[data-whats-left] [data-done-fold]').innerText().then((t) => t.trim()), '1 done')
      await shot(p, `jobtodo-${size}-${stage}`)
      if (stage === 'punch') {
        /* a to-do that came from the WhatsApp: its window has the way back */
        await openWin(p, { t: 'task', id: 'wp' }); await p.waitForTimeout(400)
        is(T('its window: who, by name'), await p.locator(V('[data-win-owner]')).first().innerText(), (t) => /Yakov|Yaakov/.test(t)); is(T('and whose message it came from'), (await p.locator(V('[data-came-from]')).innerText()).replace(/\s+/g, ' '), 'From (732) 555-0142 on WhatsApp. See the message'); await shot(p, `jobtodo-${size}-win`)
        await p.click(V('[data-came-from]')); await p.waitForTimeout(1200)
        is(T('back at that very message'), await p.evaluate(() => { const m = document.querySelector('[data-wa-msg="wa1"]'), b = document.querySelector('[data-wa-messages]'); if (!m || !b) return 'not there'; const r = m.getBoundingClientRect(), q = b.getBoundingClientRect(); return r.bottom > q.top && r.top < q.bottom }), true)
        is(T('one card: what it did, a line each, who has it'), await p.evaluate(() => [...document.querySelectorAll('[data-wa-msg="wa1"] [data-wa-did]')].map((e) => e.innerText.split('\n').map((x) => x.trim()).filter(Boolean))), (x) => x.length === 1 && x[0][0] === 'Tile OS did this' && x[0].includes('Saved in 114 Elm Place') && x[0].includes('Fix the niche') && x[0].includes('Philip') && x[0].includes('Check and fix the waterproofing') && x[0].some((t) => /^(Yakov|Yaakov) · /.test(t)))
        await shot(p, `jobtodo-${size}-chat`)
        /* from the touch-ups' own window too */
        await openWin(p, { t: 'touchups', jobId: 'elm' }); await p.waitForTimeout(300); is(T('a touch-up has it too'), await p.locator('[data-touchup=p2] [data-came-from]').count(), 1); is(T('its window: who fixes them, by name, and who books it'), await p.evaluate(() => [...document.querySelectorAll('[data-modal] [data-win-line], [role=dialog] [data-win-line]')].filter((e) => e.getBoundingClientRect().width).map((e) => e.innerText.replace(/\s+/g, ' ').trim())), (x) => new Set(x).size >= 2 && x.some((t) => /^Who does it P Philip$/.test(t)) && x.some((t) => /^Who books it YS You$/.test(t))); is(T('its quote isn’t written beside the way back to it'), (await p.locator('[data-touchup=p2]').innerText()).includes('niche needs'), false); await shot(p, `jobtodo-${size}-touch`)
        await p.evaluate(() => window.__store.getState().closeAll())
      }
      is(T(`${stage}: no errors`), p.errs, []); await p.context().close()
    }
    /* the answer: about what they said now, written again when something new comes, never over his own words */
    { const p = await open(b, size, { scale: 1 }); await seed(p, 'installation')
      await p.evaluate(() => { window.__asked = []; window.__REAL.ai = async (q) => { window.__asked.push(q); return `Answer ${window.__asked.length}` }; window.__store.getState().go({ page: 'inbox' }) }); await p.waitForTimeout(700); await p.click(V('[data-wa-chat]')); await p.waitForTimeout(900)
      const box = () => p.locator('[data-wa-text]').inputValue(), q = await p.evaluate(() => window.__asked[0])
      is(T('it’s told what they wrote now, not last week’s leak'), [/niche needs to be fixed/.test(q), /leak in the attic/i.test(q), /Check and fix the waterproofing/.test(q)], [true, false, true])
      is(T('it says who wrote it, and that it waits'), [await box(), await p.textContent('[data-wa-wrote]')], ['Answer 1', 'Tile OS wrote this. It goes only when you press send.'])
      const more = (id, body, x = {}) => p.evaluate(({ id, body, x }) => window.__store.getState().commit((s) => { s.notices.unshift({ id, jobId: 'elm', text: 'x', when: 'Just now', kind: 'field', unread: true, wa: { from: '+17325550142', to: '', type: 'text', body, at: new Date().toISOString(), done: true, ...x } }) }, undefined, { undo: false }), { id, body, x })
      await more('wc1', 'Can you come tomorrow?'); await p.waitForTimeout(600); is(T('something new from them: written again'), await box(), 'Answer 2')
      await p.fill('[data-wa-text]', 'My own words'); is(T('his own words: it doesn’t say Tile OS wrote them'), await p.locator('[data-wa-wrote]').count(), 0)
      await more('wc2', 'Hello?'); await p.waitForTimeout(600); is(T('and they stay when something new comes'), [await box(), await p.evaluate(() => window.__asked.length)], ['My own words', 2])
      await p.fill('[data-wa-text]', ''); await more('wc3', '', { type: 'video', done: false, media: [{ type: 'video/mp4' }] }); await p.waitForTimeout(600); is(T('a video whose words aren’t here yet: it waits for them'), await p.evaluate(() => window.__asked.length), 2)
      await p.evaluate(() => window.__store.getState().commit((s) => { const n = s.notices.find((x) => x.id === 'wc3'); n.wa.heard = 'The grout is cracking'; n.wa.done = true }, undefined, { undo: false })); await p.waitForTimeout(700); is(T('they’re here: written'), [await box(), await p.evaluate(() => /grout is cracking/.test(window.__asked.at(-1)))], ['Answer 3', true])
      is(T('chat: no errors'), p.errs, []); await p.context().close() }
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
