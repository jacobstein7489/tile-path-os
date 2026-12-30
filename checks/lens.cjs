/* (Dec 29, 18:54) "The video… it's like cut off. It's not clear": full HD on the lens he picks, like the phone's own camera, and what's kept is an ordinary video */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const kind of ['iphone', 'zoom', 'one']) {
    const T = (w) => `${kind}: ${w}`, p = await open(b, 'phone', { scale: 2 })
    await p.evaluate((kind) => {
      window.__asked = []; window.__set = []; window.__stopped = 0
      const cams = { iphone: [['f', 'Front Camera'], ['tr', 'Back Triple Camera'], ['w', 'Back Camera'], ['t', 'Back Telephoto Camera'], ['u', 'Back Ultra Wide Camera'], ['d', 'Desk View Camera']], zoom: [['z', 'camera2 0, facing back'], ['f', 'camera2 1, facing front']], one: [['m', 'Back Camera']] }[kind]
      navigator.mediaDevices.enumerateDevices = async () => cams.map(([deviceId, label]) => ({ kind: 'videoinput', deviceId, label }))
      navigator.mediaDevices.getUserMedia = async (c) => {
        window.__asked.push(c); const id = c.video.deviceId?.exact || (kind === 'iphone' ? 'tr' : cams[0][0]); if (!cams.some((x) => x[0] === id)) throw Object.assign(new Error('no such'), { name: 'OverconstrainedError' })
        const k = document.createElement('canvas'); k.width = 1080; k.height = 1920; const g = k.getContext('2d'); let n = 0; const draw = () => { g.fillStyle = id === 'u' ? '#cfe3d6' : '#e9dcc4'; g.fillRect(0, 0, 1080, 1920); g.fillStyle = '#2c4a3e'; const m = id === 'u' ? 260 : 90; g.fillRect(m, 420, 1080 - 2 * m, 900); g.fillStyle = '#fff'; g.font = '80px sans-serif'; g.fillText(id === 'u' ? 'the whole room' : 'one wall', m + 40, 560); g.fillText(String(n++), m + 40, 680) }; draw(); const t = setInterval(draw, 66)
        const s = k.captureStream(15), v = s.getVideoTracks()[0], ac = new AudioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.connect(d); o.start(); s.addTrack(d.stream.getAudioTracks()[0])
        const caps = kind === 'zoom' ? { zoom: { min: 0.5, max: 8 }, torch: true } : { torch: kind === 'iphone' }; v.getCapabilities = () => caps; const was = v.getSettings.bind(v); v.getSettings = () => ({ ...was(), deviceId: id, width: 1080, height: 1920 }); v.applyConstraints = async (x) => { window.__set.push(x.advanced?.[0]) }; const stop = v.stop.bind(v); v.stop = () => { window.__stopped++; clearInterval(t); stop() }
        return s
      }
      const MR = window.MediaRecorder; window.__rec = []; window.MediaRecorder = class extends MR { constructor(s, o) { super(s, o); if (s.getVideoTracks().length) window.__rec.push({ bits: o?.videoBitsPerSecond, type: o?.mimeType }) } }
      window.__hear = 0
    }, kind)
    const asked = () => p.evaluate(() => window.__asked.map((c) => [c.video.deviceId?.exact || c.video.facingMode?.ideal, c.video.width.ideal, c.video.height.ideal])), lens = p.locator('[data-lens]')
    await openWin(p, { t: 'video', jobId: '118', update: '2026-12-28' }); await p.waitForSelector('[data-recorder=ready]', { timeout: 8000 }); await p.waitForTimeout(300)
    if (kind === 'iphone') {
      is(T('asked for full HD, and on the phone’s own 1× (never a mix of lenses)'), await asked(), [['environment', 1920, 1080], ['w', 1920, 1080]]); is(T('0.5× and 1×, on 1×'), await lens.evaluateAll((l) => l.map((x) => [x.innerText, x.getAttribute('aria-checked')])), [['0.5×', 'false'], ['1×', 'true']]); await shot(p, 'lens-1')
      await p.click('[data-lens=wide]'); await p.waitForTimeout(500); is(T('0.5×: the wide camera, the other one let go of first'), [(await asked()).pop()[0], await p.evaluate(() => window.__stopped)], ['u', 2]); await shot(p, 'lens-2')
      await p.click('[data-recorder-light]'); is(T('the light goes on'), [await p.locator('[data-recorder-light]').getAttribute('data-recorder-light'), await p.evaluate(() => window.__set.pop())], ['on', { torch: true }])
      await p.click('[data-recorder-close]'); await p.waitForTimeout(200); await p.evaluate(() => { window.__asked = [] }); await openWin(p, { t: 'video', jobId: '118', update: '2026-12-28' }); await p.waitForSelector('[data-recorder=ready]'); is(T('the next time it opens on the one he used, at once'), await asked(), [['u', 1920, 1080]])
      await p.click('[data-recorder-close]'); await p.waitForTimeout(200); await p.evaluate(() => { window.__asked = []; localStorage.setItem('tileos-lens-ids', JSON.stringify({ wide: 'gone', main: 'gone2' })) }); await openWin(p, { t: 'video', jobId: '118', update: '2026-12-28' }); await p.waitForSelector('[data-recorder=ready]'); await p.waitForTimeout(200); is(T('the phone gave them new names: found again by itself'), await asked(), [['gone', 1920, 1080], ['environment', 1920, 1080], ['u', 1920, 1080]])
    } else if (kind === 'zoom') { is(T('an Android phone: the same two, by its zoom'), [await lens.count(), (await asked()).length], [2, 1]); await p.click('[data-lens=wide]'); await p.waitForTimeout(150); is(T('0.5× without opening the camera again'), [await p.evaluate(() => window.__set.pop()), (await asked()).length], [{ zoom: 0.5 }, 1]) }
    else is(T('one camera: no buttons, no light'), [await lens.count(), await p.locator('[data-recorder-light]').count()], [0, 0])
    is(T('all of the picture is on the screen, none cut off'), await p.locator('[data-recorder-view]').evaluate((v) => getComputedStyle(v).objectFit), 'contain')
    /* films: the buttons for the lens go away, the light stays */
    await p.click('[data-recorder-button=record]'); await p.waitForTimeout(2600); is(T('it writes enough for full HD'), await p.evaluate(() => window.__rec[0].bits), 5500000); is(T('while it films: no lens buttons'), await lens.count(), 0); await shot(p, `lens-rec-${kind}`)
    if (kind === 'one') { await p.click('[data-recorder-button=stop]'); await p.waitForTimeout(1500); const kept = await st(p, (s) => { const e = s.diary['118'].find((x) => x.date === 'Dec 28'); return e && e.rooms.flatMap((r) => r.media).filter((m) => m.kind === 'video').length }); is(T('stopped: it’s in the update'), kept, 1)
      const own = await p.evaluate(async (APP) => { const s = window.__store.getState(), m = s.diary['118'].find((x) => x.date === 'Dec 28').rooms.flatMap((r) => r.media).find((x) => x.kind === 'video'), F = await import(`/@fs${APP}/src/tileos/lib/files.ts`), rec = s.files.find((f) => f.id === m.fileId), url = m.url || (rec && (await F.fileUrl(rec))); if (!url) return { m, rec: !!rec }; const f = await (await fetch(url)).blob(), t = new TextDecoder('latin1').decode(await f.slice(0, 200000).arrayBuffer()), v = document.createElement('video'); v.src = url; await new Promise((r) => { v.onloadedmetadata = r; v.onerror = r; setTimeout(r, 4000) }); return { as: window.__rec[0].type, type: f.type, size: f.size, pieces: /moof/.test(t), long: Number.isFinite(v.duration) ? Math.round(v.duration) : 'none' } }, APP)
      console.log('  what was kept:', JSON.stringify(own)); if (own && /mp4/.test(own.type || '')) is(T('an ordinary video, with its length'), [own.pieces, own.long >= 2 && own.long <= 4], [false, true]) }
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  /* the rooms it heard, checked off while he films */
  { const p = await open(b, 'phone', { scale: 2 }), r = await p.evaluate(async (APP) => { const w = await import(`/@fs${APP}/src/tileos/lib/walk.ts`), names = ['Kitchen', 'Master Bath', 'Hall Bath', 'Powder Room']; return ['okay we are now in the kitchen', 'the powder is all done', 'master bathroom, the floor is done', 'the plumbing is not done'].map((x) => w.roomIn(x, names)) }, APP); is('his words, the room each is', r, ['Kitchen', 'Powder Room', 'Master Bath', null]); await p.context().close() }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1500)); process.exit(2) })
