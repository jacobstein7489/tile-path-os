/* (Dec 9) A job's video, recorded right in Tile OS. The camera fills the screen, one big button. (Dec 29, 18:54, Jacob: "It's not
 * clear") Full HD, about 40 MB a minute; 0.5× and 1× like the phone's own camera; and what's kept is an ordinary video, the way
 * Photos and WhatsApp want it. However long: a very long walk-through is saved in parts, one after the other, without stopping
 * (a phone that hands its video over only at the end: a part a minute). Each part is kept with the project under
 * today (its Photos, a day at a time) and waits on the phone until it's up. Then, if you want, it goes on WhatsApp.
 * The screen stays on while it records; leaving the app stops it and keeps what was recorded. No camera here (an older
 * phone, or it was said no to): the phone's own camera, as before.
 * (Dec 27) For today's update (Film it): the same camera; stopped, it's read and the update fills in.
 * (Dec 29, 11:14) What he says is written down while he films (its words show at the foot), and a picture is put aside every
 * second and a half: when he presses stop, nearly all of it is done already */
import * as React from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Check, Flashlight, FlashlightOff, RefreshCcw, Send, X, Video } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { TODAY, dayShort } from '@/tileos/lib/today'
import { toast } from '@/tileos/lib/pop'
import { holdClip, keepClip } from './clips'
import { addToTray } from './jobchat'
import { markVisited } from './rounds'
import { filmed } from './job/fill'
import { endRoll, rollIn, rollOn, startRoll, type Roll } from './rolls'
import { hintOf } from './videoread'
import { startEar, type Ear } from '@/tileos/components/ui/voice'
import { roomIn, type Still } from '@/tileos/lib/walk'
import { recKind } from '@/tileos/lib/reccan'
import { asked, bitsFor, forgetLenses, hasLight, keepLens, lensNow, lensesKnown, lensesOf, setLight, setZoom, type Lens, type Lenses } from '@/tileos/lib/lens'
import { wholeVideo } from '@/tileos/lib/mp4whole'

/** a part this big (about four minutes) is saved and the next one starts: what a phone can hold at once */
export const PART_BYTES = 160 * 1024 * 1024
/** a phone that hands the video over only at the end (it can't be weighed as it goes): a part a minute */
export const PART_SEC = 60
/* (a check can make the parts small, to see them go one after the other) */
const partBytes = () => Number((globalThis as { __recPart?: number }).__recPart) || PART_BYTES
const partSec = () => Number((globalThis as { __recPartSec?: number }).__recPartSec) || PART_SEC
/* the time that passes (not the calendar's) */
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
const extOf = (type: string) => (/mp4/i.test(type) ? 'mp4' : /webm/i.test(type) ? 'webm' : 'mp4')
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
const mb = (n: number) => `${Math.max(1, Math.round(n / 1024 / 1024))} MB`

type Phase = 'starting' | 'ready' | 'rec' | 'saving' | 'saved' | 'nocam'

export function VideoModal({ jobId, level, from = 'Site visit', update, chat }: { /** (Dec 29) for the job's chat: stopped, it's in the box, ready to send */ chat?: boolean; jobId: string; level: number; /** what it came with (Site visit, Added) */ from?: string; /** (Dec 27) it's for that day's update */ update?: string }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const view = React.useRef<HTMLVideoElement>(null)
  const stream = React.useRef<MediaStream | null>(null)
  const rec = React.useRef<MediaRecorder | null>(null)
  const chunks = React.useRef<Blob[]>([])
  const bytes = React.useRef(0)
  const parts = React.useRef<File[]>([])
  const started = React.useRef(0)
  const stopping = React.useRef(false)
  const lock = React.useRef<any>(null)
  /* what he says (for the update), and the pictures put aside as he walks */
  const ear = React.useRef<Ear | null>(null)
  const stills = React.useRef<Still[]>([])
  const [heard, setHeard] = React.useState(''), [rooms, setRooms] = React.useState<string[]>([])
  const names = React.useMemo(() => (update ? (s.rooms[jobId] || []).filter((r) => r.surfaces.length).map((r) => r.name) : []), [update, s.rooms[jobId]])
  const onWords = (words: string) => { setHeard(words); const said = words.split(/[.!?;]+/).map((x) => roomIn(x, names)).filter((x): x is string => !!x); if (said.length) setRooms((l) => [...l.filter((x) => !said.includes(x)), ...Array.from(new Set(said))]) }
  /* this part: when it started, and whether the phone hands the video over as it goes */
  const partAt = React.useRef(0)
  const flowing = React.useRef(false)
  /* it's on the phone as it's filmed, second by second */
  const roll = React.useRef<Roll | null>(null)
  const part = React.useRef(0)
  const [phase, setPhase] = React.useState<Phase>('starting')
  const [why, setWhy] = React.useState('')
  const [face, setFace] = React.useState<'environment' | 'user'>('environment')
  const [sec, setSec] = React.useState(0)
  const [partN, setPartN] = React.useState(1)
  const [saved, setSaved] = React.useState<File[]>([])
  const kind = React.useMemo(() => recKind(), [])
  const base = `${(job?.name || 'Job').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '')}-${TODAY}`
  const stopStream = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null }
  /* the back camera, on the lens he used last (0.5× or 1×) */
  const [lens, setLens] = React.useState<Lens>(lensNow), [has, setHas] = React.useState<Lenses | undefined>(), [light, setLit] = React.useState<boolean | null>(null)
  const open = React.useCallback(async (f: 'environment' | 'user', want: Lens = lensNow()) => {
    stopStream()
    setPhase('starting')
    const sound = { echoCancellation: true, noiseSuppression: true }, ask = (id?: string) => navigator.mediaDevices.getUserMedia({ video: asked(f, id), audio: sound })
    const show = (st: MediaStream) => { stream.current = st; if (view.current) { view.current.srcObject = st; void view.current.play().catch(() => undefined) } }
    try {
      const known = f === 'environment' ? lensesKnown() : undefined
      let st = await (known?.by === 'camera' ? ask(known.ids[want]).catch(() => { forgetLenses(); return ask() }) : ask())
      show(st)
      const l = f === 'environment' ? await lensesOf(st) : undefined
      if (l?.by === 'camera' && st.getVideoTracks()[0]?.getSettings?.().deviceId !== l.ids[want]) {
        /* (an iPhone has one camera open at a time) */
        stopStream()
        st = await ask(l.ids[want]).catch(() => ask())
        show(st)
      } else if (l?.by === 'zoom') await setZoom(st, l.zoom[want])
      setHas(l); setLit(hasLight(st) ? false : null)
      setPhase('ready')
    } catch (e: any) {
      setWhy(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'denied' : 'none')
      setPhase('nocam')
    }
  }, [])
  const pickLens = (l: Lens) => { if (l === lens || !has) return; setLens(l); keepLens(l); if (has.by === 'zoom') void setZoom(stream.current, has.zoom[l]); else void open('environment', l) }
  const flipLight = () => { if (light === null) return; void setLight(stream.current, !light); setLit(!light) }
  React.useEffect(() => {
    if (kind === null) { setPhase('nocam'); setWhy('none'); return }
    void open('environment')
    return () => { try { rec.current?.state === 'recording' && rec.current.stop() } catch { /* gone */ } stopStream(); try { lock.current?.release?.() } catch { /* gone */ } }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  /* the time, while it records */
  React.useEffect(() => {
    if (phase !== 'rec') return
    const t = setInterval(() => {
      setSec((now() - started.current) / 1000)
      /* a phone that doesn't say how big it's getting: a new part every minute */
      if (!flowing.current && now() - partAt.current >= partSec() * 1000) nextPart()
    }, 250)
    return () => clearInterval(t)
  }, [phase])
  /* the phone locked or another app opened: what was recorded is kept */
  React.useEffect(() => {
    const away = () => { if (document.visibilityState === 'hidden' && rec.current?.state === 'recording') stop() }
    document.addEventListener('visibilitychange', away)
    return () => document.removeEventListener('visibilitychange', away)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  /* a picture of what the camera sees, a second and a half apart: his room's picture comes from here, with nothing to open again.
     A long walk: every other one is let go of */
  React.useEffect(() => {
    if (phase !== 'rec' || !update) return
    const snap = () => {
      const v = view.current, w = v?.videoWidth || 0, h = v?.videoHeight || 0
      if (!v || !w || !h) return
      const k = Math.min(1, 1600 / Math.max(w, h)), c = document.createElement('canvas'), at = (now() - started.current) / 1000
      c.width = Math.round(w * k); c.height = Math.round(h * k)
      try {
        c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
        /* a tiny copy with it: two of the same thing are told apart later */
        const t = document.createElement('canvas'), g = t.getContext('2d'); t.width = t.height = 12; g?.drawImage(c, 0, 0, 12, 12)
        const px = g ? Array.from(g.getImageData(0, 0, 12, 12).data).filter((_, i) => i % 4 !== 3) : undefined
        c.toBlob((b) => { if (b) stills.current.push({ at, blob: b, px }); if (stills.current.length > 160) stills.current = stills.current.filter((_, i) => i % 2 === 0) }, 'image/jpeg', 0.82) } catch { /* the next one */ }
    }
    const t = setInterval(snap, 1500)
    return () => clearInterval(t)
  }, [phase, update])
  /* one part: its own recorder on the same camera. A big one is put away and the next one starts */
  const startPart = () => {
    const st = stream.current
    if (!st) return
    chunks.current = []
    bytes.current = 0
    partAt.current = now()
    const mine = ++part.current
    let n = 0
    const r = new MediaRecorder(st, { ...(kind ? { mimeType: kind } : {}), videoBitsPerSecond: bitsFor(st), audioBitsPerSecond: 96_000, /* handed over every two seconds, not every five: what's on the phone is nearly all of it */ videoKeyFrameIntervalDuration: 2000 } as MediaRecorderOptions)
    r.ondataavailable = (e) => {
      if (!e.data || !e.data.size) return
      chunks.current.push(e.data)
      if (roll.current) rollOn(roll.current, mine, n++, e.data)
      bytes.current += e.data.size
      if (r.state === 'recording') flowing.current = true
      if (bytes.current >= partBytes() && r.state === 'recording' && !stopping.current) nextPart()
    }
    r.onstop = () => { keepPart(r.mimeType || kind || 'video/mp4'); void finish() }
    rec.current = r
    r.start(1000)
  }
  /* this part is full: put it away, the next one goes on at once */
  const nextPart = () => {
    const r = rec.current
    if (!r || r.state !== 'recording' || stopping.current) return
    r.onstop = () => { keepPart(r.mimeType || kind || 'video/mp4'); startPart(); setPartN((n) => n + 1) }
    r.stop()
  }
  const keepPart = (type: string) => {
    if (!chunks.current.length) return
    const t = type.split(';')[0] || 'video/mp4'
    const n = parts.current.length + 1
    parts.current.push(new File(chunks.current, `${base}-${n}.${extOf(t)}`, { type: t }))
    chunks.current = []
    bytes.current = 0
  }
  const record = async () => {
    if (!stream.current) return
    stopping.current = false
    parts.current = []
    flowing.current = false
    started.current = now()
    setSec(0)
    setPartN(1)
    try { lock.current = await (navigator as any).wakeLock?.request?.('screen') } catch { /* the screen may sleep */ }
    stills.current = []; setHeard(''); setRooms([])
    part.current = 0
    roll.current = startRoll({ jobId, from, update, name: base, type: (kind || 'video/mp4').split(';')[0] })
    try { startPart(); setPhase('rec'); if (update) ear.current = startEar(stream.current, hintOf(job, s.rooms[jobId] || []), onWords) } catch { toast('Couldn’t start recording · try again'); setPhase('ready') }
  }
  const stop = () => {
    if (!rec.current || rec.current.state !== 'recording') return
    stopping.current = true
    setPhase('saving')
    rec.current.stop()
  }
  /* every part kept with the project (today, its Photos) — waiting on the phone until it's up — and the visit ticked */
  const finish = async () => {
    /* (the last of his words are still being written down: the camera closes, it goes on) */
    const words = ear.current?.stop()
    ear.current = null
    try { lock.current?.release?.() } catch { /* gone */ }
    lock.current = null
    const named = parts.current.map((f, i, all) => (all.length === 1 ? new File([f], `${base}.${extOf(f.type)}`, { type: f.type }) : new File([f], `${base}-part-${i + 1}.${extOf(f.type)}`, { type: f.type })))
    stopStream()
    /* an ordinary video, not one in pieces (a blink: only its tables are made over) */
    const files = await Promise.all(named.map((f) => Promise.race([wholeVideo(f), new Promise<File>((r) => setTimeout(() => r(f), 5000))])))
    const r = roll.current
    roll.current = null
    if (!files.length) { if (r) void endRoll(r); setPhase('ready'); void open(face); return }
    if (update) {
      /* (Dec 29, 13:07) on the phone first: when the camera closes it's saved, whatever happens to the app after */
      await Promise.race([Promise.all(files.map((f) => holdClip(jobId, f, { roll: r?.id }))), new Promise((r) => setTimeout(r, 8000))])
      s.close(); void filmed(jobId, update, { files, heard: words, stills: stills.current }).then((entry) => { if (r) void rollIn(r, entry) }); return
    }
    if (chat) { s.close(); void addToTray(jobId, files).then(() => r && endRoll(r)); return }
    void Promise.all(files.map((f) => keepClip(jobId, f, from))).then(() => r && endRoll(r))
    if (from === 'Site visit') markVisited(jobId, true)
    setSaved(files)
    setPhase('saved')
  }
  const share = async () => {
    try {
      if (navigator.canShare?.({ files: saved })) { await navigator.share({ files: saved, title: job?.name, text: `${job?.name || ''} · ${dayShort(TODAY)}` }); return }
    } catch (e: any) { if (e?.name === 'AbortError') return }
    toast('This phone can’t share videos from here. They’re kept with the project')
  }
  const flip = () => { const f = face === 'environment' ? 'user' : 'environment'; setFace(f); void open(f) }
  const z = 60 + level * 4
  const total = saved.reduce((n, f) => n + f.size, 0)
  /* over everything, the whole screen — a window like the others (the one it came from waits under it); while it
     records, nothing closes it by mistake */
  const busy = phase === 'rec' || phase === 'saving'
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o && !busy) s.close() }}>
    <Dialog.Portal>
    <Dialog.Content aria-describedby={undefined} onPointerDownOutside={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => { if (busy) e.preventDefault() }}
      className="fixed inset-0 flex flex-col bg-black text-white outline-none" style={{ zIndex: z + 2 }} data-recorder={phase}>
      <Dialog.Title className="sr-only">Video · {job?.name || ''}</Dialog.Title>
      {/* on top: the job, the time while it records, close */}
      <div className="flex items-center gap-3 px-4 pb-2 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <div className="min-w-0 flex-1">
          <div className="break-words text-[1rem] font-semibold leading-tight" data-recorder-job>{job?.name || 'The job'}</div>
          <div className="text-[0.8125rem] text-white/65">{dayShort(TODAY)}</div>
        </div>
        {phase === 'rec' && (
          <span className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3 py-1.5 text-[0.9375rem] font-semibold tnum" data-recorder-time>
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#ff3b30]" aria-hidden />{clock(sec)}{partN > 1 && <span className="font-normal text-white/70"> · part {partN}</span>}
          </span>
        )}
        {phase !== 'rec' && phase !== 'saving' && <button type="button" onClick={() => s.close()} aria-label="Close" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 transition hover:bg-white/20" data-recorder-close><X className="h-5 w-5" /></button>}
      </div>
      {/* the camera */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={view} muted playsInline autoPlay className={cn('h-full w-full object-contain', face === 'user' && '-scale-x-100', (phase === 'saved' || phase === 'nocam') && 'hidden')} data-recorder-view />
        {phase === 'starting' && <div className="absolute inset-0 flex items-center justify-center text-[0.9375rem] text-white/70">Opening the camera…</div>}
        {phase === 'nocam' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-8 text-center" data-recorder-nocam={why}>
            <Video className="h-10 w-10 text-white/60" />
            <div className="text-[1.0625rem] font-semibold">{why === 'denied' ? 'Tile OS can’t use the camera' : 'This phone can’t record here'}</div>
            {why === 'denied' && <div className="text-[0.875rem] leading-relaxed text-white/70">On an iPhone: Settings → Apps → Safari → Camera and Microphone → Allow. Then open this again.</div>}
            <label className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-[0.9375rem] font-semibold text-black" data-recorder-phone>
              <Video className="h-5 w-5" />Use the phone’s camera
              <input type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; if (update) { s.close(); void filmed(jobId, update, { files: [f] }); return } if (chat) { s.close(); void addToTray(jobId, [f]); return } void keepClip(jobId, f, from); if (from === 'Site visit') markVisited(jobId, true); setSaved([f]); setPhase('saved') }} />
            </label>
          </div>
        )}
        {update && phase === 'ready' && (
          <div className="absolute inset-x-0 bottom-5 flex justify-center px-6"><span className="rounded-full bg-black/60 px-4 py-2 text-center text-[1rem] font-medium leading-snug" data-recorder-say>Say the room, then what’s done</span></div>
        )}
        {/* (Dec 29) what it heard: seen while he talks, so he can say it again. Each room it caught has its check */}
        {update && phase === 'rec' && (heard || rooms.length > 0) && (
          <div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(to_top,rgba(0,0,0,.72),transparent)] px-6 pb-5 pt-12 text-center" data-recorder-heard>
            {rooms.length > 0 && <div className="mb-2.5 flex flex-wrap justify-center gap-2" data-recorder-rooms={rooms.length}>{rooms.slice(-3).map((r) => <span key={r} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[0.875rem] font-semibold text-black"><Check className="h-3.5 w-3.5 text-[#2c8a5b]" strokeWidth={3.2} />{r}</span>)}</div>}
            {heard && <FitWords text={heard} />}
          </div>
        )}
        {/* the same two as the phone's own camera */}
        {has && face === 'environment' && phase === 'ready' && (
          <div className="absolute inset-x-0 bottom-20 flex justify-center" data-recorder-lens={lens}>
            <div role="radiogroup" aria-label="How wide" className="flex gap-1 rounded-full bg-black/45 p-1">
              {(['wide', 'main'] as const).map((l) => <button key={l} type="button" role="radio" aria-checked={lens === l} onClick={() => pickLens(l)} className={cn('inline-flex h-10 min-w-10 items-center justify-center rounded-full px-2.5 text-[0.875rem] font-semibold tnum transition-colors', lens === l ? 'bg-white text-black' : 'text-white')} data-lens={l}>{l === 'wide' ? '0.5×' : '1×'}</button>)}
            </div>
          </div>
        )}
        {phase === 'saved' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-8 text-center" data-recorder-saved={saved.length}>
            <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[#2c8a5b]"><Check className="h-7 w-7" strokeWidth={3} /></span>
            <div className="text-[1.125rem] font-semibold">Saved with {job?.name || 'the job'}</div>
            <div className="text-[0.875rem] text-white/70">{[sec ? clock(sec) : '', saved.length > 1 ? `${saved.length} parts` : '', mb(total)].filter(Boolean).join(' · ')}</div>
          </div>
        )}
      </div>
      {/* the button */}
      <div className="flex items-center justify-center gap-8 px-6 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-5">
        {phase === 'saved' ? (
          <>
            <button type="button" onClick={() => void share()} className="inline-flex h-12 items-center gap-2 rounded-full bg-white/12 px-5 text-[0.9375rem] font-semibold transition hover:bg-white/20" data-recorder-share><Send className="h-5 w-5" />WhatsApp</button>
            <button type="button" onClick={() => s.close()} className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[0.9375rem] font-semibold text-black" data-recorder-done><Check className="h-5 w-5" />Done</button>
          </>
        ) : phase === 'nocam' ? null : (
          <>
            {light !== null && face === 'environment' ? <button type="button" onClick={flipLight} disabled={phase === 'starting' || phase === 'saving'} aria-pressed={light} aria-label="Light" className={cn('inline-flex h-11 w-11 items-center justify-center rounded-full transition', light ? 'bg-white text-black' : 'bg-white/12 hover:bg-white/20')} data-recorder-light={light ? 'on' : 'off'}>{light ? <Flashlight className="h-5 w-5" /> : <FlashlightOff className="h-5 w-5" />}</button> : <span className="h-11 w-11" />}
            <button type="button" disabled={phase === 'starting' || phase === 'saving'} onClick={() => (phase === 'rec' ? stop() : void record())} aria-label={phase === 'rec' ? 'Stop' : 'Record'}
              className="relative inline-flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full border-4 border-white transition disabled:opacity-50" data-recorder-button={phase === 'rec' ? 'stop' : 'record'}>
              <span className={cn('bg-[#ff3b30] transition-all', phase === 'rec' ? 'h-7 w-7 rounded-md' : 'h-14 w-14 rounded-full')} />
            </button>
            <button type="button" onClick={flip} disabled={phase !== 'ready'} aria-label="Turn the camera around" className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/12 transition hover:bg-white/20 disabled:opacity-0" data-recorder-flip><RefreshCcw className="h-5 w-5" /></button>
          </>
        )}
      </div>
    </Dialog.Content>
    </Dialog.Portal>
    </Dialog.Root>
  )
}
/** the last of what he said, whole words, two lines at most */
function FitWords({ text }: { text: string }) {
  const w = text.split(/\s+/)
  let out = ''
  for (let i = w.length - 1; i >= 0 && out.length + w[i].length < 84; i--) out = `${w[i]} ${out}`
  return <span className="text-[1rem] font-medium leading-snug">{out.trim()}</span>
}
