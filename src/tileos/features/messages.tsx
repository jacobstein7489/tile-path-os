/* What every chat is made of (features/chatview draws a job's, features/wachat one with a person): when a message or a notice was, a
 * voice note that plays, what a message says in a few words, a project's face */
import * as React from 'react'
import { Play, Pause } from 'lucide-react'
import { NOW } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import type { Msg } from '@/tileos/data/messages'
import type { Notice } from '@/tileos/data/work'
import { TODAY, isoFromLabel, addDays } from '@/tileos/lib/today'
import { REAL } from '@/tileos/lib/save'

/* ---------------- when ---------------- */
const clockMin = (t?: string) => {
  const m = (t || '').match(/(\d{1,2}):(\d\d)\s*(AM|PM)?/i)
  if (!m) return 12 * 60
  let h = Number(m[1]) % 12
  if (/pm/i.test(m[3] || '')) h += 12
  return h * 60 + Number(m[2])
}
const dayMs = (iso: string) => Date.parse(iso + 'T00:00:00Z')
const nowMs = () => { const d = new Date(); return dayMs(TODAY) + (d.getHours() * 60 + d.getMinutes()) * 60_000 }
const msgTime = (m: Msg) => dayMs((m.date === NOW ? TODAY : isoFromLabel(m.date)) || TODAY) + clockMin(m.time) * 60_000
/** when a message from before Dec 29 was sent (it kept its day and its minute) */
export const oldTime = msgTime
const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
/** when a notice happened, from its id (made with the clock) or its words ("1h ago", "10:05 AM", "Sun", "Oct 12") — the
 *  inbox puts it among the conversations by it */
/** (Dec 2) the day a notice is about, and the minute of the day when its id was made with the clock. Its words say the
 *  day — "Just now" (saved, it becomes the day it was saved: "Nov 24"), "Yesterday", "Sun", "Oct 12" — and a weekday is
 *  the one gone by, never the next. The clock in its id only gives the time of day (a test's "today" isn't the clock's) */
/** (Dec 23) a WhatsApp message: the time it came in (its line kept saying "Just now", so days later it was still
 *  Today) — never later than the app's today */
export function stampOf(at?: string): { iso: string; min: number; sec: number; t: number } | null {
  const ms = at ? Date.parse(at) : NaN
  if (isNaN(ms)) return null
  const d = new Date(ms), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const iso = day > TODAY ? TODAY : day, min = d.getHours() * 60 + d.getMinutes(), sec = d.getSeconds() + d.getMilliseconds() / 1000
  return { iso, min, sec, t: dayMs(iso) + min * 60_000 + sec * 1000 }
}
const waDay = (n: Notice) => stampOf(n.wa?.at || n.mail?.at)
export function noticeDay(n: Notice): { iso: string; min?: number } {
  const wad = waDay(n)
  if (wad) return { iso: wad.iso, min: wad.min }
  const ts = n.id.match(/(\d{13})/)
  const min = ts ? (() => { const d = new Date(Number(ts[1])); return d.getHours() * 60 + d.getMinutes() })() : undefined
  const w = n.when.trim().toLowerCase()
  if (w === 'just now' || w === 'today' || w === 'now') return { iso: TODAY, min }
  const ago = w.match(/^(\d+)\s*(m|min|h|hr)s?\s+ago$/)
  if (ago) return { iso: TODAY, min }
  if (/\d{1,2}:\d\d/.test(w)) return { iso: TODAY, min: clockMin(n.when) }
  if (w === 'yesterday') return { iso: addDays(TODAY, -1), min }
  const wd = WEEK.findIndex((x) => w.startsWith(x))
  if (wd >= 0 && w.length <= 9) { let d = addDays(TODAY, -1); for (let i = 0; i < 7 && new Date(dayMs(d)).getUTCDay() !== wd; i++) d = addDays(d, -1); return { iso: d, min } }
  const iso = isoFromLabel(n.when)
  /* a notice is never from the future: a day just ahead was a weekday read forward ("Sat" → the coming one) — it's the
     one a week before */
  const back = iso && iso > TODAY ? (addDays(iso, -7) <= TODAY ? addDays(iso, -7) : TODAY) : iso
  return { iso: back || TODAY, min }
}
export function noticeTime(n: Notice, k: number): number {
  const wad = waDay(n)
  if (wad) return wad.t
  const w = n.when.trim().toLowerCase()
  const ago = w.match(/^(\d+)\s*(m|min|h|hr)s?\s+ago$/)
  if (ago && !/\d{13}/.test(n.id)) return nowMs() - Number(ago[1]) * (ago[2].startsWith('h') ? 3_600_000 : 60_000)
  if (w === 'just now' && !/\d{13}/.test(n.id)) return nowMs() - k * 60_000
  const d = noticeDay(n)
  /* (Dec 2) its own day, at the time it was made (or midday) — not today at that time: saved notices from other days
     used to land among today's, out of order */
  return dayMs(d.iso) + (d.min ?? 12 * 60) * 60_000 - (d.min === undefined ? k * 60_000 : 0)
}
export const dayOfMs = (t: number) => new Date(t).toISOString().slice(0, 10)
export const dayWord = (iso: string) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, -1) ? 'Yesterday' : new Date(dayMs(iso)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }))

/* ---------------- a voice note ---------------- */
const fmtDur = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`
/** where a kept recording plays from: the preview keeps it in the message; the real app keeps it in storage */
const LINKS = new Map<string, { url: string; at: number }>()
async function audioSrc(m: Msg): Promise<string> {
  if (m.audio) return m.audio
  if (!m.audioPath || !REAL.files) return ''
  const hit = LINKS.get(m.audioPath)
  if (hit && Date.now() - hit.at < 9 * 60_000) return hit.url
  const url = await REAL.files.url(m.audioPath)
  LINKS.set(m.audioPath, { url, at: Date.now() })
  return url
}
/** the voice note in a bubble: play, the bars fill as it plays, how long it runs */
export function Voice({ m, mine }: { m: Msg; mine: boolean }) {
  const a = React.useRef<HTMLAudioElement>(null)
  const [ready, setReady] = React.useState(false)
  const [playing, setPlaying] = React.useState(false)
  const [pos, setPos] = React.useState(0)
  const [at, setAt] = React.useState(0)
  const bars = m.wave?.length ? m.wave : Array.from({ length: 32 }, (_, i) => 0.25 + 0.6 * Math.abs(Math.sin((i + 1) * 1.7 + m.id.length)))
  const toggle = async () => {
    const el = a.current
    if (!el) return
    if (playing) { el.pause(); return }
    if (!ready) { const u = await audioSrc(m); if (!u) return; el.src = u; setReady(true) }
    try { await el.play() } catch { /* the browser wants another tap */ }
  }
  return (
    <div className="flex min-w-[13rem] items-center gap-2.5 py-0.5">
      <button onClick={() => void toggle()} aria-label={playing ? 'Pause' : 'Play the voice note'} className={cn('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition', mine ? 'bg-white/20 text-white hover:bg-white/30' : 'bg-brand-600 text-white hover:bg-brand-700')}>
        {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
      </button>
      <span className="flex h-7 flex-1 items-center gap-[0.125rem]" aria-hidden>
        {bars.map((b, i) => <span key={i} className={cn('w-[0.1875rem] shrink-0 rounded-full transition-colors', i / bars.length < pos ? (mine ? 'bg-white' : 'bg-brand-600') : mine ? 'bg-white/40' : 'bg-[#c9c3b8]')} style={{ height: `${Math.round(b * 100)}%` }} />)}
      </span>
      <span className={cn('shrink-0 text-[0.75rem] tnum', mine ? 'text-white/85' : 'text-muted')}>{playing || at || m.dur ? fmtDur(playing || at ? at : m.dur || 0) : ''}</span>
      <audio ref={a} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setPos(0); setAt(0) }} onTimeUpdate={(e) => { const el = e.currentTarget; setAt(el.currentTime); setPos(el.duration && isFinite(el.duration) ? el.currentTime / el.duration : m.dur ? el.currentTime / m.dur : 0) }} />
    </div>
  )
}

/** (Dec 13) the words a message of pictures used to get by itself ("Photo", "3 photos"): not shown as its words */
export const AUTO_CAP = /^(Photo|Video|\d+ (?:photos|videos|photos and videos))$/
/** what a message says, in a few words: for the Inbox, and for what an answer answers */
export function msgGist(m: Pick<Msg, 'text' | 'audio' | 'audioPath' | 'media' | 'photos' | 'file' | 'deleted'>): string {
  const n = m.media?.length || m.photos?.length || 0, vids = (m.media || []).filter((x) => x.kind === 'video').length
  return m.deleted ? 'Deleted message' : m.audio || m.audioPath ? 'A voice note' : m.text && !AUTO_CAP.test(m.text) ? m.text : m.file ? m.file.name
    : !n ? '' : vids === n ? (n > 1 ? `${n} videos` : 'A video') : vids ? `${n} photos and videos` : n > 1 ? `${n} photos` : 'A photo'
}

/* ---------------- a project's face ---------------- */
const FACES: [string, string][] = [['bg-[#dde5f9]', 'text-[#1f42ad]'], ['bg-[#fde3d7]', 'text-[#a8431c]'], ['bg-[#d8f0e2]', 'text-[#1d6b43]'], ['bg-[#ece2fb]', 'text-[#6034a8]'], ['bg-[#fdf0c9]', 'text-[#8a5a00]'], ['bg-[#d6eef3]', 'text-[#0d6475]'], ['bg-[#fbdbe7]', 'text-[#9b2459]']]
/** a project's face: the first letters of its words (not the house number — "119 Park Place" is PP), a colour of its own */
export function ProjectFace({ id, name, size = 48 }: { id: string; name: string; size?: number }) {
  const words = name.replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean)
  const ini = ((words[0]?.[0] || '') + (words[1]?.[0] || '')).toUpperCase()
  const [bg, fg] = FACES[[...id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % FACES.length]
  return <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full font-bold', bg, fg)} style={{ width: size, height: size, fontSize: size * 0.32 }}>{ini || '·'}</span>
}
