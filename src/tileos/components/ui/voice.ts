/* Talking to Tile OS — one way to listen, everywhere there's a mic.
 *
 * The microphone first: it's asked for once, and when it's blocked or missing, that's said plainly with what to do.
 * Then the words, as you say them — the browser's own listening (Chrome, Edge on a computer). Where the browser can't
 * (an iPhone, Safari on a Mac — its listening goes through Siri and is often off or silent — or a browser whose listening
 * service is off or out of reach), it records,
 * and the company's AI writes it down — the same speech-to-text ChatGPT uses: every second and a half while you talk
 * (the words show as you go), and once more, carefully, when you stop. While it listens the level of your voice moves,
 * so you can see it hears you — and when it hears nothing for a few seconds, it says so. */
import * as React from 'react'
import { mp4Sound } from '@/tileos/lib/mp4sound'
import { noteHeard } from '@/tileos/lib/robottime'

/** the company's AI writing down a recording (base64 — a WAV unless its type is said) — set by the real app
 *  (lib/cloud); a hint is the names and words likely to come up; live: the quick look while you talk */
export type Hearer = (audioBase64: string, hint: string, signal?: AbortSignal, opts?: { type?: string; live?: boolean; /** (Dec 29) a piece of a walk through a job */ walk?: boolean }) => Promise<string>
let hearer: Hearer | undefined
export const setHearer = (fn: Hearer | undefined) => { hearer = fn }

const SR = (): any => (typeof window !== 'undefined' ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition : undefined)
const recordable = () => typeof window !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof (window as any).MediaRecorder !== 'undefined'
/** an iPhone or iPad — its browser's listening is unreliable (and off in a home-screen app): record there instead */
const apple = () => typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && (navigator as any).maxTouchPoints > 1))
/** Safari on a Mac — its own listening goes through Siri's dictation: often off, or on and silent. It records instead,
 *  like an iPhone */
const macSafari = () => typeof navigator !== 'undefined' && /Macintosh/.test(navigator.userAgent) && /Safari\//.test(navigator.userAgent) && !/Chrome|Chromium|CriOS|FxiOS|Edg\//.test(navigator.userAgent)
/** there's a way to listen at all */
export const canListen = () => { try { return !!SR() || recordable() } catch { return false } }

const onPhone = () => apple() || /Android/.test(typeof navigator !== 'undefined' ? navigator.userAgent : '')
/** what's wrong with the microphone, and what to do — the words for each */
/** inside another page (the Lovable editor's preview): the browser keeps the microphone off there */
export const inFrame = () => { try { return typeof window !== 'undefined' && window.self !== window.top } catch { return true } }
/** said when the mic is pressed inside the Lovable editor's preview — the browser keeps it off there, whatever you allow */
export const IN_FRAME = 'The mic can’t work inside the Lovable editor. Open Tile OS in its own tab and it works there.'
/** the same app, in a tab of its own (out of the editor): there the browser asks for the mic and it works */
export const openOwnTab = () => { try { window.open(window.location.href, '_blank', 'noopener') } catch { /* blocked */ } }
const windows = () => typeof navigator !== 'undefined' && /Windows/.test(navigator.userAgent)
const mac = () => typeof navigator !== 'undefined' && /Macintosh/.test(navigator.userAgent)
function micProblem(e: any): string {
  const n = String(e?.name || '')
  const msg = String(e?.message || '')
  if (inFrame() && (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError' || !n)) return IN_FRAME
  /* the computer itself has the mic off for the browser (not the site): said with where to turn it on */
  if (n === 'NotAllowedError' && /system/i.test(msg))
    return windows()
      ? 'Windows has the microphone off for your browser. Start → Settings → Privacy & security → Microphone → turn on Microphone access and Let desktop apps access your microphone. Then tap the mic again.'
      : mac()
        ? 'The Mac has the microphone off for your browser. Apple menu → System Settings → Privacy & Security → Microphone → turn your browser on. Then tap the mic again.'
        : 'The computer has the microphone off for your browser. Turn it on in the computer’s privacy settings, then tap the mic again.'
  if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError')
    return apple()
      ? 'The microphone is off for Tile OS. On the iPhone: Settings → Apps → Safari → Microphone → Allow. Then tap the mic again.'
      : onPhone()
        ? 'The microphone is off for Tile OS. Tap the icon left of the web address → Permissions → Microphone → Allow. Then tap the mic again.'
        : 'The microphone is off for Tile OS. Click the icon left of the web address → turn Microphone on → reload the page, then tap the mic again.'
  if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return 'No microphone found. Plug one in, or type it.'
  if (n === 'NotReadableError' || n === 'TrackStartError') return 'Another app is using the microphone. Close it there, then tap the mic again.'
  return 'The microphone didn’t start. Type it, or try again.'
}

/** a recording as it was made, in base64 */
async function base64Of(blob: Blob): Promise<string> {
  const url: string = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result || '')); r.onerror = () => rej(r.error); r.readAsDataURL(blob) })
  return url.slice(url.indexOf(',') + 1)
}
/** a sound meter's context — made right in the tap (an iPhone only lets sound start from one) */
function soundContext(): any {
  try {
    const W = window as any
    const AC = W.AudioContext || W.webkitAudioContext
    if (!AC) return null
    const ac = new AC()
    try { void ac.resume?.() } catch { /* fine */ }
    return ac
  } catch { return null }
}

/** a recording's (or a video's) sound: 16 kHz, one channel */
async function sound16k(blob: Blob): Promise<Float32Array> {
  const W = window as any
  const AC = W.AudioContext || W.webkitAudioContext
  const ac = new AC()
  const data = await blob.arrayBuffer()
  const audio: AudioBuffer = await new Promise((res, rej) => { const p = ac.decodeAudioData(data, res, rej); if (p?.then) p.then(res, rej) })
  try { await ac.close?.() } catch { /* closed */ }
  const rate = 16000
  const OAC = W.OfflineAudioContext || W.webkitOfflineAudioContext
  const off = new OAC(1, Math.max(1, Math.ceil(audio.duration * rate)), rate)
  const src = off.createBufferSource()
  src.buffer = audio
  src.connect(off.destination)
  src.start(0)
  const out: AudioBuffer = await off.startRendering()
  return out.getChannelData(0)
}
/** that sound as a WAV, in base64 */
function wavOf(pcm: Float32Array): string {
  const rate = 16000
  const buf = new ArrayBuffer(44 + pcm.length * 2)
  const v = new DataView(buf)
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  w(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, pcm.length * 2, true)
  for (let i = 0; i < pcm.length; i++) { const x = Math.max(-1, Math.min(1, pcm[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true) }
  const u = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}
/** the recording, as the AI takes it: 16 kHz, one channel, WAV — in base64 */
export const toWav16k = async (blob: Blob): Promise<string> => wavOf(await sound16k(blob))
/** (Dec 27) what's said in a video: its sound, written down (a long one in parts, three minutes each). Nothing when
 *  nobody talks in it. It throws when the sound can't be taken out here, or can't be written down */
export async function wordsIn(blob: Blob, hint = ''): Promise<string> {
  if (!hearer) return ''
  const pcm = await soundOf(blob)
  if (!pcm) return ''
  const PART = 16000 * 180
  const said: string[] = []
  for (let i = 0; i < pcm.length && said.length < 5; i += PART) said.push((await hearer(wavOf(pcm.subarray(i, i + PART)), hint)).trim())
  return said.filter(Boolean).join(' ')
}
/** a video's sound, or a recording's. Nobody makes a sound in it: null */
async function soundOf(blob: Blob): Promise<Float32Array | null> {
  /* a phone's video: its sound alone (a whole one can be 200 MB a minute, and an iPhone may not open it for its sound) */
  const own = blob.type.startsWith('audio/') ? null : await mp4Sound(blob).catch(() => null)
  let pcm: Float32Array | null = own ? await sound16k(own).catch(() => null) : null
  if (!pcm) { if (blob.size > 300_000_000) throw new Error('The video is too big to listen to'); pcm = await sound16k(blob) }
  let top = 0
  for (let i = 0; i < pcm.length; i += 40) { const x = Math.abs(pcm[i]); if (x > top) top = x }
  return top < 0.01 ? null : pcm
}

/* ---------------- (Dec 29) a walk through a job: what was said, and when ----------------
 * 11:14, Jacob: "It didn't catch as accurate… and also a little quicker. I see it's taking time to process it." The sound is cut
 * where he's quiet and each stretch is written down on its own: side by side, and with the moment it was said. While he films, a
 * stretch goes the moment he stops for breath: when he presses stop, most of it is written down already */
export type Piece = { from: number; to: number; text: string }
const RATE = 16000
/** where to cut: every 12 to 22 seconds, at the quietest spot there */
function cutsOf(pcm: Float32Array): [number, number][] {
  const out: [number, number][] = [], W = RATE * 0.3, STEP = RATE * 0.05
  let at = 0
  while (pcm.length - at > RATE * 24 && out.length < 60) {
    let best = at + RATE * 18, low = Infinity
    for (let i = at + RATE * 12; i < at + RATE * 22; i += STEP) { let sum = 0; for (let k = 0; k < W; k += 8) { const x = pcm[i + k] || 0; sum += x * x } if (sum < low) { low = sum; best = i + W / 2 } }
    out.push([at, Math.round(best)])
    at = Math.round(best)
  }
  out.push([at, Math.min(pcm.length, at + RATE * 180)])
  return out
}
/** a stretch with nobody talking can come back as the names it was given to spell: that isn't something he said */
const plainOf = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const echoed = (text: string, hint: string) => { const t = plainOf(text); return t.split(' ').length >= 4 && plainOf(hint).includes(t) }
/** what's said in a video or a recording, stretch by stretch, four at once. It throws when none of it could be written down */
export async function piecesIn(blob: Blob, hint = '', off = 0): Promise<Piece[]> {
  const hear = hearer
  if (!hear) return []
  const pcm = await soundOf(blob)
  if (!pcm) return []
  const cuts = cutsOf(pcm), out: Piece[] = []
  let next = 0, bad: unknown
  const work = async () => {
    while (next < cuts.length) {
      const [a, b] = cuts[next++]
      const one = () => hear(wavOf(pcm.subarray(a, b)), hint, undefined, { walk: true })
      try { const text = (await one().catch(one)).trim(); if (text && !echoed(text, hint)) out.push({ from: off + a / RATE, to: off + b / RATE, text }) } catch (e) { bad = e }
    }
  }
  await Promise.all([work(), work(), work(), work()])
  if (!out.length && bad) throw bad
  return out.sort((x, y) => x.from - y.from)
}
/** a recorded stretch, written down: as it was made, a WAV when that fails */
async function hearBlob(blob: Blob, hint: string): Promise<string> {
  if (!hearer) return ''
  try { return (await hearer(await base64Of(blob), hint, undefined, { type: blob.type || 'audio/webm', walk: true })).trim() } catch { return (await hearer(await toWav16k(blob), hint, undefined, { walk: true })).trim() }
}
export type Ear = { /** the rest of it, once he's done: everything he said. missed: some of it couldn't be written down */ stop: () => Promise<{ pieces: Piece[]; missed: boolean }> }
/** listen while he films: each stretch goes to be written down as soon as he stops for breath. onWords: what's heard so far */
export function startEar(st: MediaStream, hint: string, onWords: (last: string) => void): Ear | null {
  const MR = typeof window !== 'undefined' ? (window as any).MediaRecorder : undefined
  if (!MR || !hearer || !st.getAudioTracks().length) return null
  const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg'].find((t) => MR.isTypeSupported?.(t)), sound = new MediaStream(st.getAudioTracks())
  const t0 = performance.now(), sec = () => (performance.now() - t0) / 1000
  const pieces: Piece[] = [], jobs: Promise<void>[] = []
  let missed = false, rec: any = null, from = 0, over = false
  /* one stretch: its own recorder, so its sound opens by itself */
  const begin = () => {
    const bits: Blob[] = [], start = sec(), r = new MR(sound, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 48_000 })
    let end: () => void = () => undefined
    const whole = new Promise<void>((res) => { end = res })
    r.ondataavailable = (e: any) => { if (e.data?.size) bits.push(e.data) }
    r.onerror = () => { missed = true; end() }
    r.onstop = () => {
      const blob = new Blob(bits, { type: (r.mimeType || type || 'audio/mp4').split(';')[0] }), to = sec()
      end()
      if (blob.size < 900 || to - start < 0.6) return
      jobs.push((to - start > 40 ? piecesIn(blob, hint, start) : hearBlob(blob, hint).catch(() => hearBlob(blob, hint)).then((text) => (text && !echoed(text, hint) ? [{ from: start, to, text }] : []))).then((l) => { pieces.push(...l); const last = l[l.length - 1]?.text; if (last && !over) onWords(last) }, () => { missed = true }))
    }
    r.start()
    from = start
    return { r, whole }
  }
  try { rec = begin() } catch { return null }
  /* how loud he is, twenty times a second: a pause is where it's near the quietest of the last ten seconds */
  const ac = soundContext(), an = ac?.createAnalyser?.()
  let hist: number[] = [], quiet = 0, timer: any = null
  if (an) {
    try {
      an.fftSize = 1024
      ac.createMediaStreamSource(sound).connect(an)
      try { const mute = ac.createGain(); mute.gain.value = 0; an.connect(mute); mute.connect(ac.destination) } catch { /* fine */ }
      const buf = new Uint8Array(an.fftSize)
      timer = setInterval(() => {
        an.getByteTimeDomainData(buf)
        let sum = 0
        for (let i = 0; i < buf.length; i++) { const x = (buf[i] - 128) / 128; sum += x * x }
        hist = [...hist.slice(-200), Math.sqrt(sum / buf.length)]
        const by = [...hist].sort((a, b) => a - b), low = by[Math.floor(by.length * 0.12)], high = by[Math.floor(by.length * 0.9)], now = hist[hist.length - 1]
        /* (nothing at all heard by the meter: it doesn't work here, and nothing is cut) */
        if (!(high > 0.004)) return
        quiet = now <= low + (high - low) * 0.22 ? quiet + 1 : 0
        const long = sec() - from
        if (over || long < 7 || !(quiet >= (long > 14 ? 4 : 8) || long > 26)) return
        quiet = 0
        /* the next one starts before this one stops: no word falls between them */
        const was = rec
        try { rec = begin(); was.r.stop() } catch { try { was.r.stop(); rec = begin() } catch { missed = true } }
      }, 50)
    } catch { /* no meter: one long stretch */ }
  }
  return {
    stop: async () => {
      clearInterval(timer)
      const was = rec
      try { if (was?.r.state !== 'inactive') was.r.stop() } catch { /* stopped */ }
      await Promise.race([was?.whole, new Promise((res) => setTimeout(res, 3000))])
      over = true
      try { ac?.close?.() } catch { /* closed */ }
      await Promise.race([Promise.all(jobs), new Promise((res) => setTimeout(() => { missed = true; res(null) }, 45_000))])
      return { pieces: [...pieces].sort((a, b) => a.from - b.from), missed }
    },
  }
}

export type Voice = {
  /** listening now */
  on: boolean
  /** the words so far that aren't final yet — shown as they come */
  hearing: string
  /** how loud, 0–1: the bars move with it */
  level: number
  /** the level is real — the mic's meter is running (otherwise the bars move on their own) */
  metering: boolean
  /** listening, and nothing heard for a few seconds */
  quiet: boolean
  /** the AI is writing the recording down */
  busy: boolean
  /** what went wrong, and what to do */
  err: string
  start: () => void
  stop: () => void
  /** stop and throw it away — nothing is written down */
  cancel: () => void
  /** there's a way to listen here */
  can: boolean
}

/** listen: each final piece of what's said goes to onText. hint: names and words likely to come up. onDone: you
 *  stopped talking — it stops by itself (only where the mic's meter really hears), then this. keep: the mic stays open
 *  between one time and the next while this is on screen — an iPhone asks to use the microphone again each time it was
 *  closed for a minute; a conversation (the robot) asks once */
export function useVoice(onText: (t: string) => void, hint = '', opts?: { onDone?: () => void; keep?: boolean; /** how long he's quiet before it stops by itself (ms) */ pause?: number }): Voice {
  const pauseRef = React.useRef(1400)
  pauseRef.current = opts?.pause || 1400
  const [on, setOn] = React.useState(false)
  const [hearing, setHearing] = React.useState('')
  const [level, setLevel] = React.useState(0)
  const [quiet, setQuiet] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [err, setErr] = React.useState('')
  const [metering, setMetering] = React.useState(false)
  const said = React.useRef(onText)
  said.current = onText
  const hintRef = React.useRef(hint)
  hintRef.current = hint
  const rec = React.useRef<any>(null)
  const want = React.useRef(false)
  const srDown = React.useRef(false)
  const gotWords = React.useRef(false)
  const loud = React.useRef(false)
  /* the meter ran: then "loud" can be trusted */
  const metered = React.useRef(false)
  const lastLoud = React.useRef(0)
  const stream = React.useRef<MediaStream | null>(null)
  const ctx = React.useRef<any>(null)
  const raf = React.useRef(0)
  const mr = React.useRef<any>(null)
  const chunks = React.useRef<Blob[]>([])
  const cap = React.useRef<any>(null)
  const alive = React.useRef(true)
  const starting = React.useRef(false)
  const doneRef = React.useRef(opts?.onDone)
  doneRef.current = opts?.onDone
  /* how long the voice has been heard, this time (ms) — talking, not a cough */
  const voiced = React.useRef(0)
  /* this time is thrown away (✕): nothing written down */
  const discard = React.useRef(false)
  /* the browser's listening, watched: no word while you talk — the recording takes over */
  const watch = React.useRef<any>(null)

  const meterOff = () => {
    cancelAnimationFrame(raf.current)
    raf.current = 0
    try { ctx.current?.close?.() } catch { /* closed */ }
    ctx.current = null
    if (alive.current) { setLevel(0); setQuiet(false); setMetering(false) }
  }
  const streamOff = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null }
  const keep = !!opts?.keep
  /* done with this time: the mic closes — or stays open for the next time, while it's kept (never in the background) */
  const release = () => { if (!keep || document.visibilityState === 'hidden') streamOff() }
  React.useEffect(() => {
    if (!keep) return
    const away = () => { if (document.visibilityState === 'hidden' && !want.current) streamOff() }
    document.addEventListener('visibilitychange', away)
    return () => document.removeEventListener('visibilitychange', away)
  }, [keep])
  React.useEffect(() => () => {
    alive.current = false
    want.current = false
    try { rec.current?.abort?.() } catch { /* gone */ }
    try { if (mr.current && mr.current.state !== 'inactive') { mr.current.onstop = null; mr.current.stop() } } catch { /* gone */ }
    clearTimeout(cap.current)
    clearInterval(liveTimer.current)
    clearInterval(watch.current)
    liveAbort.current?.abort()
    meterOff()
    streamOff()
  }, [])

  /* the level of the voice — from the mic itself, so it moves only when it hears something. On an iPhone the sound only
     flows when it goes somewhere: on to the speaker, at nothing (silent). A meter that hears nothing at all — not even
     the room — isn't hearing: once more with a new one, then the bars just move and nothing is decided by it */
  const meter = (s: MediaStream, made: any, again = false) => {
    try {
      const ac = made || soundContext()
      if (!ac) return
      try { void ac.resume?.() } catch { /* fine */ }
      const an = ac.createAnalyser()
      an.fftSize = 1024
      ac.createMediaStreamSource(s).connect(an)
      try { const mute = ac.createGain(); mute.gain.value = 0; an.connect(mute); mute.connect(ac.destination) } catch { /* fine */ }
      ctx.current = ac
      const flt: Float32Array | null = typeof an.getFloatTimeDomainData === 'function' ? new Float32Array(an.fftSize) : null
      const buf = new Uint8Array(an.fftSize)
      const t0 = Date.now()
      let last = 0
      let prev = t0
      let any = false
      lastLoud.current = t0
      voiced.current = 0
      const tick = (t: number) => {
        let sum = 0
        if (flt) {
          an.getFloatTimeDomainData(flt)
          for (let i = 0; i < flt.length; i++) { const x = flt[i]; if (x !== 0) any = true; sum += x * x }
          sum /= flt.length
        } else {
          an.getByteTimeDomainData(buf)
          for (let i = 0; i < buf.length; i++) { if (buf[i] !== 128) any = true; const x = (buf[i] - 128) / 128; sum += x * x }
          sum /= buf.length
        }
        const lv = Math.min(1, Math.sqrt(sum) * 5)
        const now = Date.now()
        if (lv > 0.05) { lastLoud.current = now; loud.current = true }
        if (lv > 0.08) voiced.current += Math.min(100, now - prev)
        prev = now
        /* nothing at all, a second and a half in: this meter doesn't hear */
        if (!any && now - t0 > 1500) {
          try { ac.close?.() } catch { /* closed */ }
          if (ctx.current === ac) ctx.current = null
          if (!again && want.current && alive.current) { meter(s, null, true); return }
          raf.current = 0
          if (alive.current) { setLevel(0); setMetering(false) }
          return
        }
        if (t - last > 80 && alive.current) {
          last = t
          if (ac.state === 'running' && any && !metered.current) { metered.current = true; setMetering(true) }
          setLevel(lv)
          setQuiet(metered.current && now - lastLoud.current > 5000)
        }
        /* you stopped talking: it goes by itself */
        if (doneRef.current && metered.current && want.current && voiced.current >= 350 && now - lastLoud.current >= pauseRef.current) {
          const done = doneRef.current
          stop()
          done()
          return
        }
        raf.current = requestAnimationFrame(tick)
      }
      raf.current = requestAnimationFrame(tick)
    } catch { /* no meter: the bars just move */ }
  }

  /* while you talk (recording): every second and a half, what's been said so far is written down — the words show */
  const liveTimer = React.useRef<any>(null)
  const liveBusy = React.useRef(false)
  const liveSent = React.useRef(0)
  const liveAbort = React.useRef<AbortController | null>(null)
  const liveOff = () => { clearInterval(liveTimer.current); liveTimer.current = null; liveAbort.current?.abort(); liveAbort.current = null }
  const liveLook = async (type: string) => {
    if (!hearer || liveBusy.current || !want.current) return
    const n = chunks.current.length
    if (!n || n === liveSent.current || (metered.current && !loud.current)) return
    liveBusy.current = true
    liveSent.current = n
    const ac = new AbortController()
    liveAbort.current = ac
    try {
      const text = (await hearer(await base64Of(new Blob(chunks.current.slice(0, n), { type })), hintRef.current, ac.signal, { type, live: true })).trim()
      if (alive.current && want.current && !ac.signal.aborted && text) setHearing(text)
    } catch { /* the careful one at the end still comes */ } finally { liveBusy.current = false }
  }
  /* write the recording down when you stop: carefully, the whole of it — as it was made, a WAV if that fails */
  const writeDown = async (blob: Blob) => {
    if (!hearer) { setErr('This browser can’t listen here. Type it instead.'); return }
    setBusy(true)
    const t0 = performance.now()
    try {
      let text = ''
      try { text = (await hearer(await base64Of(blob), hintRef.current, undefined, { type: blob.type || 'audio/webm' })).trim() } catch { text = (await hearer(await toWav16k(blob), hintRef.current)).trim() }
      if (!alive.current) return
      noteHeard(performance.now() - t0)
      if (text) said.current(text)
      else setErr('I didn’t catch any words. Try again, a little closer to the phone.')
    } catch (e: any) {
      if (alive.current) setErr(`Couldn’t write it down${e?.message ? ` · ${String(e.message).replace(/\.$/, '')}` : ''}. Type it instead.`)
    } finally {
      if (alive.current) { setBusy(false); setHearing('') }
    }
  }

  const stop = () => {
    want.current = false
    clearTimeout(cap.current)
    clearInterval(watch.current)
    liveOff()
    try { rec.current?.stop?.() } catch { /* stopped */ }
    rec.current = null
    setOn(false)
    meterOff()
    const m = mr.current
    mr.current = null
    /* the recording is the words when the browser gave none (it recorded instead, or its listening failed) — what was
       written down while talking stays on screen until the careful one comes */
    const need = !discard.current && !!m && m.state !== 'inactive' && (srDown.current || !gotWords.current)
    if (!need) setHearing('')
    if (m && m.state !== 'inactive') {
      m.onstop = () => {
        release()
        const blob = new Blob(chunks.current, { type: m.mimeType || 'audio/webm' })
        chunks.current = []
        if (need && blob.size > 0) void writeDown(blob)
      }
      try { m.stop() } catch { release() }
    } else release()
  }

  const start = async () => {
    if (on || busy || starting.current) return
    const R = SR()
    if (!R && !recordable()) { setErr('This browser can’t listen. Type it instead.'); return }
    /* the meter's sound, started right here in the tap — an iPhone won't start it later */
    const made = soundContext()
    starting.current = true
    discard.current = false
    setErr('')
    setQuiet(false)
    gotWords.current = false
    srDown.current = false
    loud.current = false
    metered.current = false
    chunks.current = []
    /* 1 · the microphone — asked for once; blocked or missing is said plainly */
    let s: MediaStream | null = null
    /* still open from last time (kept): no asking again */
    const open = stream.current?.getAudioTracks().some((t) => t.readyState === 'live') ? stream.current : null
    if (open) s = open
    else if (navigator.mediaDevices?.getUserMedia) {
      const slow = setTimeout(() => { if (starting.current && alive.current) setErr(inFrame() ? IN_FRAME : 'Allow the microphone. Your browser is asking at the top of the window.') }, 3500)
      try { s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } as any }); clearTimeout(slow); if (alive.current) setErr('') } catch (e) { clearTimeout(slow); starting.current = false; try { made?.close?.() } catch { /* closed */ } if (alive.current) setErr(micProblem(e)); return }
    }
    starting.current = false
    if (!alive.current) { s?.getTracks().forEach((t) => t.stop()); try { made?.close?.() } catch { /* closed */ } return }
    stream.current = s
    if (s) meter(s, made)
    else try { made?.close?.() } catch { /* closed */ }
    liveSent.current = 0
    /* 2 · the words as you say them, where the browser can — an iPhone and Safari on a Mac record (when there's the AI
       to write it down) */
    const live = !!R && (!(apple() || macSafari()) || !hearer)
    /* 3 · a recording too, when the AI can write it down: the words if the browser's listening gives none */
    if (s && recordable() && hearer) {
      try {
        const MR = (window as any).MediaRecorder
        const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac', 'audio/ogg'].find((t) => MR.isTypeSupported?.(t))
        const m = new MR(s, type ? { mimeType: type } : undefined)
        m.ondataavailable = (e: any) => { if (e.data?.size) chunks.current.push(e.data) }
        m.start(1000)
        mr.current = m
        /* recording is how it hears (an iPhone, or the browser's listening is off): the words show as you go */
        liveTimer.current = setInterval(() => {
          if (!srDown.current || !want.current || !mr.current) return
          try { if (mr.current.state === 'recording') mr.current.requestData() } catch { /* fine */ }
          setTimeout(() => void liveLook(m.mimeType || type || 'audio/webm'), 120)
        }, 1500)
      } catch { mr.current = null }
    }
    if (!live && !mr.current) { liveOff(); meterOff(); streamOff(); setErr('This browser can’t listen here. Type it instead.'); return }
    want.current = true
    setOn(true)
    /* three minutes at a time */
    cap.current = setTimeout(() => { if (want.current) stop() }, 3 * 60 * 1000)
    if (!live) { srDown.current = true; return }
    const r = new R()
    r.lang = 'en-US'
    r.interimResults = true
    r.continuous = true
    r.onresult = (e: any) => {
      let now = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = String(e.results[i][0]?.transcript || '')
        if (t.trim()) gotWords.current = true
        if (e.results[i].isFinal) { if (t.trim()) said.current(t.trim()) } else now += t
      }
      if (alive.current) setHearing(now.trim())
    }
    r.onerror = (e: any) => {
      const code = String(e?.error || '')
      if (code === 'no-speech' || code === 'aborted') return
      if (code === 'audio-capture') { setErr('No microphone found. Plug one in, or type it.'); stop(); return }
      /* the browser's listening is off or out of reach: keep recording — the AI writes it down when you stop */
      srDown.current = true
      if (!mr.current) { setErr(code === 'network' ? 'The browser can’t reach its listening service. Type it instead.' : 'This browser won’t listen here. Type it instead.'); stop() }
    }
    /* a browser stops listening after a pause — keep going until you tap stop */
    r.onend = () => {
      if (alive.current) setHearing('')
      if (want.current && !srDown.current) { try { r.start() } catch { srDown.current = true } }
    }
    try { r.start(); rec.current = r } catch { srDown.current = true; if (!mr.current) { setErr('This browser won’t listen here. Type it instead.'); stop() } }
    /* a computer's own listening can go quiet without a word of why (its speech service off, or out of reach): you've
       been talking a few seconds and nothing came — the recording takes over, and the AI writes it as you go */
    clearInterval(watch.current)
    const t1 = Date.now()
    watch.current = setInterval(() => {
      if (!want.current || gotWords.current || srDown.current) { clearInterval(watch.current); return }
      if (!mr.current || Date.now() - t1 < 2500) return
      /* a second of voice heard — or, where the meter can't tell, a few seconds; seven seconds with no word, whatever */
      const talked = (metered.current ? voiced.current >= 800 : Date.now() - t1 > 4500) || Date.now() - t1 > 7000
      if (!talked) return
      clearInterval(watch.current)
      srDown.current = true
      const r0 = rec.current
      rec.current = null
      try { r0?.abort?.() } catch { /* gone */ }
    }, 500)
  }

  /* stop and leave it: nothing is written down */
  const cancel = () => { discard.current = true; stop() }
  return { on, hearing, level, metering, quiet, busy, err, start: () => void start(), stop, cancel, can: canListen() }
}
