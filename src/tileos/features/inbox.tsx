/* Inbox — (Dec 2) what reaches you from other people, in one list, the newest on top:
 *   · the conversations — one per project (the GC, the crew and our team talk there, with photos)
 *   · what someone did that you'd want to know: a to-do you gave or watch is done, a crew's daily update, tomorrow's
 *     crews, material on the way or dropped off, a change or a bill approved — and what someone gave you or reminded
 *     you of (it's on your Today too; this tells you it came)
 * Never what you did yourself, never what you have to do (that's Today), never the background (a client added, an
 * import done). Every line the same: (Dec 3) a circle — who said it or did it (a person is their circle; what came from
 * no one, a supplier's word or an approval, the mark of what it is) — the project's name and when, and under it who and
 * what, whole (never cut short). By day: Today, Yesterday, Earlier this week, Before. Tap one: it opens beside the list,
 * whole — the update itself
 * (what moved, the photos), the crews, the to-do — with its one button. Done with it: Archive (pointing at a line, or on
 * top of what's open): it goes, Undo brings it back, and a search still finds it. On a phone the list and what's open
 * are two screens; on a computer they sit side by side. */
import * as React from 'react'
import { FitLine } from '@/tileos/components/ui/fit'
import { Activity, Building2, Search, MoreHorizontal, Mail, MailOpen, MessageSquarePlus, CheckCheck, ChevronLeft, ArrowUpRight, Archive, FileText, CalendarDays, TriangleAlert } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuLabel, MenuSep, RightMenu } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { NOW, TODAY, addDays, md, isoFromLabel } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { roomPct } from '@/tileos/data/jobs'
import type { Notice } from '@/tileos/data/work'
import type { DiaryEntry } from '@/tileos/data/field'
import { Thread, msgGist, lastAt, ConvoHead, ProjectFace, noticeTime, noticeDay } from './messages'
import { useWide } from '@/tileos/lib/phone'
import { listDockProps, setDockHost, touchedList } from '@/tileos/lib/dock'
import { dayLongFull } from '@/tileos/lib/today'
import { UpdateCard } from './job/update'
import { ProgBar, PROG_WORD, ROOM_BAND, ROOM_GRAY, ROOM_NAME, BAR_BTN } from './job/kit'
import { waChats, chatProject, WaThread, WaFace, waWords, readChat, unreadChat, archiveChat, type WaChat } from './wachat'
import { Avatar as Face0 } from '@/tileos/components/ui/core'
import markUrl from '@/tileos/assets/mark.svg'

export type Convo = {
  key: string
  jobId?: string
  name: string
  sub?: string
  /** the last thing said or noticed */
  preview: string
  when: string
  unread: number
  /** put away (until something new lands in it) */
  away: boolean
  /** the newest thing's place in time — for the order (today's messages first, then by the notice's own order) */
  rank: number
  /** who said the last thing in it that wasn't you — their circle starts its line */
  who?: PersonKey
}
type St = ReturnType<typeof useStore.getState>
const seenKey = (key: string, me: PersonKey) => `${key}|${me}`

/* ---------------- what an update says, read back into its parts ---------------- */
/** a name written in an update ("Yaakov", "Philip") → the person, when it's one of ours */
function personNamed(name?: string): PersonKey | undefined {
  const n = (name || '').trim().toLowerCase()
  if (!n) return undefined
  /* only when the name is one person's — two people with one name: nobody (never the wrong one) */
  const ks = (Object.keys(PEOPLE) as PersonKey[]).filter((k) => k !== 'system' && (PEOPLE[k]?.short?.toLowerCase() === n || PEOPLE[k]?.name?.toLowerCase() === n))
  return ks.length === 1 ? ks[0] : undefined
}
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export type NoticeRead = {
  kind: 'todo' | 'daily' | 'crews' | 'material' | 'other'
  /** who it came from, as written — and the person, when it's one of ours */
  name: string
  who?: PersonKey
  /** what they did, in a few words: "finished", "sent the daily update", "gave you a to-do" */
  verb: string
  /** the thing itself — the to-do, the material — in its own words */
  what?: string
  /** what came with it: the answer, the note, how much moved */
  extra?: string
  /** tomorrow's crews: each project and how many people */
  crews?: { job: string; n: number }[]
  people?: number
  day?: string
}
/** an update's words ("Done · Needs self level · Yaakov", "Crews tomorrow, from Yaakov: …") read back into who did what,
 *  so every one can be said the same way — whoever wrote it, however long ago */
export function readNotice(n: Notice, job?: string): NoticeRead {
  const t = n.text.trim()
  const cut = (x?: string) => (x && job ? x.replace(new RegExp(`\\s+(?:at|to|·)\\s+${esc(job)}$`, 'i'), '') : x)?.trim()
  const r = (kind: NoticeRead['kind'], name: string, verb: string, what?: string, extra?: string): NoticeRead => ({ kind, name: name.trim(), who: n.by || personNamed(name), verb, what: cut(what), extra })
  let m: RegExpMatchArray | null
  /* (Dec 7) "Yaakov completed a to-do" — not "finished" */
  if ((m = t.match(/^Done · (.+?)(?: · “(.+)”)? · ([^·]+)$/))) return r('todo', m[3], 'completed a to-do', m[1], m[2])
  if ((m = t.match(/^Dropped off · (.+?) · ([^·]+)$/))) return r('material', m[2], 'dropped off', m[1])
  if ((m = t.match(/^On the way · (.+?) · ([^·]+)$/))) return r('material', m[2], 'is on the way with', m[1])
  /* (Dec 7) a missed day's, sent late: "sent Dec 3’s update" — said with its day */
  if ((m = t.match(/^(.+?) sent ([A-Z][a-z]{2} \d{1,2}’s|\S+’s|the daily) update(?: · (.+?))?(?: · (\d+) surfaces moved)?$/))) return { ...r('daily', m[1], 'sent the daily update'), extra: m[4] ? `${m[4]} ${+m[4] === 1 ? 'wall or floor' : 'walls and floors'} moved` : undefined, day: /^[A-Z][a-z]{2} \d/.test(m[2]) ? m[2].replace(/’s$/, '') : undefined }
  if ((m = t.match(/^Crews (.+?), from ([^:]+): (.*?) · (\d+) people$/))) {
    const crews = m[3].split(' · ').map((x) => x.match(/^(.*\S)\s+(\d+)$/)).filter((x): x is RegExpMatchArray => !!x).map((x) => ({ job: x[1], n: +x[2] }))
    return { ...r('crews', m[2], 'sent the crew list'), crews, people: +m[4], day: m[1].toLowerCase() }
  }
  if ((m = t.match(/^(New|Urgent) from ([^:]+): (.+)$/))) return r('todo', m[2], m[1] === 'Urgent' ? 'gave you an urgent to-do' : 'gave you a to-do', m[3])
  if ((m = t.match(/^Note from ([^:]+): (.+?) · (.+)$/))) return r('todo', m[1], 'wrote on a to-do', m[2], m[3])
  if ((m = t.match(/^(.+?) reminded you: (.+)$/))) return r('todo', m[1], 'reminded you', m[2])
  /* (Dec 8) a list of what to do by a day (sendlist): it opens, kept up to date */
  if ((m = t.match(/^(.+?) sent you a list: (.+)$/))) return r('todo', m[1], 'sent you a list', m[2])
  if ((m = t.match(/^Deleted · (.+?) · by (.+)$/))) return r('todo', m[2], 'deleted a to-do', m[1])
  if ((m = t.match(/^(.+?) needs you to pick up (.+)$/))) return r('material', m[1], 'needs you to pick up', m[2])
  if ((m = t.match(/^(.+?) needs (.+?) at (.+?) · by (.+)$/))) return r('material', m[1], 'needs', m[2], `By ${m[4]}`)
  return { kind: 'other', name: '', who: n.by, verb: '', what: t }
}
/** the one short line under an update's name in the list: who, and what */
export function summaryOf(n: Notice, v: NoticeRead): string {
  if (!v.name) return n.text
  if (v.kind === 'daily') return `${v.name} sent the daily update${v.day ? ` for ${v.day}` : ''}${v.extra ? ` · ${v.extra}` : ''}`
  if (v.kind === 'crews') return `${v.name} sent the crew list for ${v.day} · ${v.crews?.length || 0} ${(v.crews?.length || 0) === 1 ? 'project' : 'projects'}, ${v.people} people`
  if (v.verb === 'wrote on a to-do') return `${v.name} on ${v.what}: ${v.extra}`
  return `${v.name} ${v.verb.replace(/ with$/, '')}: ${v.what}`
}
/** (Dec 7) the three lines of every line in the inbox, said plainly: who did what ("Yaakov completed a to-do"), what
 *  it's about (the to-do, the project), and the rest (what he wrote, where, how much moved) */
export function linesOf(n: Notice, v: NoticeRead, job?: string): { a: string; b: string; c: string } {
  if (!v.name) return { a: n.text, b: job || '', c: '' }
  const said = v.extra ? `“${v.extra}”` : ''
  if (v.kind === 'daily') return { a: `${v.name} sent the daily update${v.day ? ` for ${v.day}` : ''}`, b: job || '', c: v.extra || '' }
  if (v.kind === 'crews') return { a: `${v.name} sent the crew list`, b: v.day ? `For ${v.day}` : '', c: `${v.crews?.length || 0} ${(v.crews?.length || 0) === 1 ? 'project' : 'projects'} · ${v.people || 0} people` }
  if (v.kind === 'material') return { a: `${v.name} ${v.verb.replace(/ with$/, '')}`, b: v.what || '', c: [job, v.extra].filter(Boolean).join(' · ') }
  if (v.verb === 'wrote on a to-do') return { a: `${v.name} wrote on a to-do`, b: v.what || '', c: said }
  return { a: `${v.name} ${v.verb}`, b: v.what || '', c: said || job || '' }
}
const clockOf = (min: number) => `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')} ${min >= 720 ? 'PM' : 'AM'}`
/** (Dec 7) when, on every line: its time — today and yesterday just the time (the day is over them), this week the day
 *  and the time ("Fri 4:15 PM"), before that the date and the time */
export function whenAt(iso: string, min?: number): string {
  const hm = min !== undefined ? clockOf(min) : ''
  if (iso === TODAY) return hm || 'Today'
  if (iso === addDays(TODAY, -1)) return hm || 'Yesterday'
  if (iso >= addDays(TODAY, -6)) return `${dayLongFull(iso).slice(0, 3)} ${hm}`.trim()
  return hm ? `${md(iso)}, ${hm}` : md(iso)
}
function whenOf(n: Notice): string {
  const d = noticeDay(n)
  return whenAt(d.iso, d.min)
}
/** when, whole — on top of an open update: "Today, 3:40 PM", "Yesterday, 4:15 PM", "Tue, Nov 24, 9:02 AM" */
function whenFull(n: Notice): string {
  const d = noticeDay(n)
  const hm = d.min !== undefined ? clockOf(d.min) : ''
  const day = d.iso === TODAY ? 'Today' : d.iso === addDays(TODAY, -1) ? 'Yesterday' : `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d.iso + 'T12:00:00Z').getUTCDay()]}, ${md(d.iso)}`
  return hm ? `${day}, ${hm}` : day
}

/* ---------------- what lands in the inbox ---------------- */
/** the background — a client added, an import done: kept in the history, not news */
const BACKGROUND = / added as a client$| imported from /
/** the news this login gets: the books see money; a delivered request goes only to whoever asked; (Dec 2) never what you
 *  did yourself (the crews you sent, the to-do you finished) and never the background */
export const noticesFor = (s: St, me: PersonKey) =>
  (s.role === 'accounting' ? s.notices.filter((n) => n.kind === 'money') : s.notices)
    .filter((n) => !n.for || n.for.includes(me))
    .filter((n) => !BACKGROUND.test(n.text))
    .filter((n) => (n.by || readNotice(n).who) !== me)

/** every conversation for this login: one per project people have written on — only people talking (what the app
 *  noticed is under the bell). Read is per person: what you've opened is read for you, not for everyone. */
export function conversations(s: St, withAway = false): Convo[] {
  const me = meOf(s.role)
  const outside = s.role === 'client'
  const out: Convo[] = []
  Object.keys(s.messages).forEach((jobId) => {
    const job = s.jobs[jobId]
    const msgs = (s.messages[jobId] || []).filter((m) => !outside || !m.internal)
    if (!job || !msgs.length) return
    const last = msgs[msgs.length - 1]
    const seen = s.seen?.[seenKey(jobId, me)]
    const newMsgs = (s.messages[jobId] || []).slice(seen?.n || 0).filter((m) => m.who !== me && (!outside || !m.internal)).length
    const unread = newMsgs + (seen?.unread && !newMsgs ? 1 : 0)
    const away = !!seen?.away && seen.away >= (s.messages[jobId] || []).length
    if (away && !withAway) return
    const preview = `${last.who === me ? 'You' : PEOPLE[last.who]?.short || ''}: ${msgGist(last)}`
    /* (Dec 7) the same as an update's: its time on every line */
    const lastIso = last.date === NOW ? TODAY : isoFromLabel(last.date) || TODAY
    const lastMin = (() => { const m = (last.time || '').match(/(\d{1,2}):(\d\d)\s*(AM|PM)/i); return m ? ((+m[1] % 12) + (/pm/i.test(m[3]) ? 12 : 0)) * 60 + +m[2] : undefined })()
    const when = whenAt(lastIso, lastMin)
    const other = [...msgs].reverse().find((m) => m.who !== me)?.who as PersonKey | undefined
    out.push({ key: jobId, jobId, name: job.name, sub: job.client, preview, when, unread, away, rank: lastAt(last), who: other })
  })
  return out.sort((a, b) => b.rank - a.rank)
}
/** an update archived by this person (the same per-person list as the conversations) */
const updKey = (id: string, me: PersonKey) => `u:${id}|${me}`
const updAway = (s: St, id: string, me: PersonKey) => !!s.seen?.[updKey(id, me)]?.away
export const updatesFor = (s: St) => { const me = meOf(s.role); return noticesFor(s, me).filter((n) => !updAway(s, n.id, me)) }
export const archivedUpdates = (s: St) => { const me = meOf(s.role); return noticesFor(s, me).filter((n) => updAway(s, n.id, me)) }
/** archive an update — or bring it back */
export function archiveUpdate(id: string, on: boolean) {
  const st = useStore.getState()
  const me = meOf(st.role)
  st.commit((x) => {
    x.seen ||= {}
    if (on) x.seen[updKey(id, me)] = { n: 0, away: 1 }
    else delete x.seen[updKey(id, me)]
    const n = x.notices.find((y) => y.id === id)
    if (n && on) n.unread = false
  }, on ? 'Archived' : 'Back in the inbox', { undo: true })
}
/** an update back to unread — bold with the dot until it's opened again */
export function unreadUpdate(id: string) {
  useStore.getState().commit((x) => { const n = x.notices.find((y) => y.id === id); if (n) n.unread = true })
}
/** (Dec 24, Jacob: "the inbox… is it going to be combined of actions throughout the software or only external
 *  messages… every time there's an update, I get 1 million, my inbox fills up like crazy") people talking to you —
 *  what someone wrote you (a note, a reminder, a list, a WhatsApp) — never what the app records (done, delivered, the
 *  crew list sent, the daily update, a change order): those are one line, Updates, and they don't add to the number */
export const isTalk = (n: Notice) => !!n.wa || /^Note from |^\S+ (reminded you|sent you a list|needs you to pick up)\b|^[A-Z][\w'’]*: /.test(n.text)
/* (Dec 27) a WhatsApp for someone else in the office isn't new for you */
const forOther = (n: Notice, me: PersonKey) => !!n.wa?.whose && n.wa.whose !== me
export const updatesUnread = (s: St) => { const me = meOf(s.role); return updatesFor(s).filter((n) => n.unread && isTalk(n) && !forOther(n, me)).length }
export const inboxUnread = (s: St) => conversations(s).reduce((n, c) => n + c.unread, 0) + updatesUnread(s)
/** an update seen — or all of them */
export function readUpdate(id?: string) {
  const st = useStore.getState()
  const me = meOf(st.role)
  const mine = (n: Notice) => !!n.unread && (!id || n.id === id) && (!n.for || n.for.includes(me)) && (!!id || !forOther(n, me))
  if (!st.notices.some(mine)) return
  st.commit((x) => { x.notices.forEach((n) => { if (mine(n)) n.unread = false }) })
}
/** the one button for what an update is about — it opens that thing in its own window, only when you ask */
function openWord(n: Notice): string {
  const o = n.open
  if (!o?.t) return n.jobId ? 'Open the project' : ''
  if (o.t === 'po' || o.t === 'ipo') return `Open ${o.id || 'the PO'}`
  if (o.t === 'estimate') return o.id ? `Open estimate ${o.id}` : 'Open the estimate'
  if (o.t === 'money') return 'Open the bill'
  if (o.t === 'task') return 'Open the to-do'
  if (o.t === 'daily' || o.t === 'dailies') return 'Open the daily update'
  if (o.t === 'event') return 'Open the meeting'
  if (o.t === 'late') return 'See what’s late'
  if (o.t === 'crewreport') return 'Open the crew list'
  if (o.t === 'job') return o.tab === 'money' || o.tab === 'billing' ? 'Open its billing' : o.tab === 'install' || o.tab === 'progress' ? 'Open its progress' : 'Open the project'
  return 'Open it'
}

/** opening a conversation: everything in it is read, for you */
export function markRead(key: string, jobId?: string) {
  const st = useStore.getState()
  const me = meOf(st.role)
  const k = seenKey(key, me)
  const n = jobId ? (st.messages[jobId] || []).length : 0
  const cur = st.seen?.[k]
  if (cur && cur.n === n && !cur.unread) return
  st.commit((x) => {
    x.seen ||= {}
    x.seen[k] = { n }
  })
}
/** put a conversation away (it comes back when something new lands), or bring it back */
export function putAway(key: string, jobId: string | undefined, on: boolean) {
  const st = useStore.getState()
  const me = meOf(st.role)
  const k = seenKey(key, me)
  const n = jobId ? (st.messages[jobId] || []).length : 0
  st.commit((x) => { x.seen ||= {}; const cur = x.seen[k] || { n }; x.seen[k] = on ? { ...cur, n, away: n, unread: false } : { n: cur.n } }, on ? 'Archived' : 'Back in the inbox', { sub: on ? 'It comes back the moment something new is said in it.' : undefined, undo: true })
}
/** mark it unread — it stays bold with a 1 until you open it again */
export function markUnread(key: string, jobId?: string) {
  const st = useStore.getState()
  const me = meOf(st.role)
  const k = seenKey(key, me)
  const n = jobId ? (st.messages[jobId] || []).length : 0
  st.commit((x) => { x.seen ||= {}; x.seen[k] = { ...(x.seen[k] || { n }), unread: true, away: undefined } })
}

/* ---------------- one look for every line ---------------- */
/** the circle at the start of every line, one size: (Dec 3) who said it or did it — a person is their circle. What came
 *  from no one of ours (a supplier's word, an approval, a reminder the app sent) has the mark of what it is; a project's
 *  own circle only on top of what's open */
const FACE = 40
function Face({ jobId, name, size = FACE }: { jobId?: string; name?: string; size?: number }) {
  if (jobId && name) return <ProjectFace id={jobId} name={name} size={size} />
  return <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#edeae5]" style={{ width: size, height: size }} aria-hidden data-face="company"><img src={markUrl} alt="" style={{ width: size * 0.5, height: size * 0.5, objectFit: 'contain' }} /></span>
}
/** who it's from: one of ours — their circle; from no one of ours (a delivery, the crews, a reminder): the project's
 *  face, or the company's mark — never a little picture of a truck or a bell (Dec 3) */
function WhoFace({ who, jobId, name, size = FACE }: { who?: PersonKey; jobId?: string; name?: string; size?: number }) {
  if (who && PEOPLE[who] && who !== 'system') return <span data-face="person" className="inline-flex shrink-0"><Face0 who={who} size={size} /></span>
  return <Face jobId={jobId} name={name} size={size} />
}
/** the day a line is from, for its heading: Today, Yesterday, Earlier — (Dec 7) "Earlier this week" said last week's
 *  things were this week's on a Monday */
const dayGroup = (t: number) => {
  const iso = new Date(t).toISOString().slice(0, 10)
  if (iso >= TODAY) return 'Today'
  if (iso === addDays(TODAY, -1)) return 'Yesterday'
  return 'Earlier'
}
/** (Dec 7) a phone: pull a line to the left or to the right — Archive, like any mail app (Undo in the pop-up). A pull
 *  that's mostly up or down is the list scrolling, never a pull */
function Swipe({ onArchive, children }: { onArchive?: () => void; children: React.ReactNode }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const st = React.useRef<{ x0: number; y0: number; dx: number; on: boolean | null } | null>(null)
  const pulled = React.useRef(false)
  const [dx, setDx] = React.useState(0)
  const [drag, setDrag] = React.useState(false)
  if (!onArchive) return <>{children}</>
  const start = (e: React.TouchEvent) => { const t = e.touches[0]; st.current = { x0: t.clientX, y0: t.clientY, dx: 0, on: null }; pulled.current = false }
  const move = (e: React.TouchEvent) => {
    const x = st.current
    if (!x) return
    const t = e.touches[0]
    const ddx = t.clientX - x.x0
    const ddy = t.clientY - x.y0
    if (x.on === null) {
      if (Math.abs(ddx) > 10 && Math.abs(ddx) > Math.abs(ddy) * 1.5) { x.on = true; setDrag(true) }
      else if (Math.abs(ddy) > 10) x.on = false
    }
    if (x.on) { x.dx = ddx; setDx(ddx) }
  }
  const end = () => {
    const x = st.current
    st.current = null
    setDrag(false)
    if (!x?.on) { setDx(0); return }
    pulled.current = true
    const w = ref.current?.offsetWidth || 360
    if (Math.abs(x.dx) > Math.min(130, w * 0.33)) { setDx(Math.sign(x.dx) * w); setTimeout(() => { onArchive(); setDx(0) }, 170) }
    else setDx(0)
  }
  return (
    <div ref={ref} className="relative overflow-hidden" data-swipe>
      {/* what's under the line as it's pulled: Archive, in green */}
      <div className={cn('absolute inset-0 flex items-center bg-ok-600 px-7 text-white', dx < 0 ? 'justify-end' : 'justify-start')} style={{ opacity: dx ? 1 : 0 }} aria-hidden data-swipe-under>
        <span className="flex flex-col items-center gap-1 text-[0.8125rem] font-semibold"><Archive className="h-5 w-5" />Archive</span>
      </div>
      <div onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}
        /* a pull isn't a tap: the line doesn't open */
        onClickCapture={(e) => { if (pulled.current) { e.preventDefault(); e.stopPropagation(); pulled.current = false } }}
        className="relative bg-white" style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: drag ? 'none' : 'transform 170ms ease-out' }}>
        {children}
      </div>
    </div>
  )
}
/** one line in the inbox — a conversation or an update, the same: (Dec 7) three short lines, said plainly — who did
 *  what ("Yaakov completed a to-do"), what it's about, and the rest (what he wrote, where) — its time on the right of
 *  the first; bold with a dot (or a count) while it's new. A computer: Archive where its time was, when pointed at; a
 *  phone: pull it to archive. ··· by a right-click: read or unread, the project */
function Line({ face, a, b, c, tag, when, unread, count, on, onOpen, onArchive, items, mark, whose }: {
  /** (Dec 27) someone else in the office it's for: their circle, small, by the time */ whose?: PersonKey; face: React.ReactNode; a: string; b?: string; c?: string; tag?: string; when: string; unread: boolean; count?: number; on: boolean
  onOpen: () => void; onArchive?: () => void; items: ({ icon: React.ReactNode; label: string; onSelect: () => void } | null)[]; mark: Record<string, string>
}) {
  return (
    <RightMenu items={items}>
      {/* (Dec 21, 22:33) open: the same mark as Today's open line (row-on) — one look in every list */}
      <div className="group relative border-b border-line-2" {...mark}>
        <Swipe onArchive={onArchive}>
          {/* (Dec 24, Jacob: "nothing should be in two lines") two lines, each one line: who and the project, then what
              they said — whole words, never wrapping */}
          <button type="button" onClick={onOpen} className={cn('flex w-full items-center gap-3.5 px-5 py-3 text-left transition-colors max-sm:gap-3 max-sm:px-4', on ? 'row-on' : 'row-hover')} data-inbox-line>
            {face}
            <span className="min-w-0 flex-1">
              <span className="flex min-w-0 items-baseline gap-1.5">
                <FitLine text={a} className={cn('shrink text-[0.9375rem] leading-6 text-ink', unread ? 'font-bold' : 'font-semibold')} data-inbox-title />
                {tag && <span className="shrink-0 text-[0.75rem] font-medium text-muted">{tag}</span>}
                {b && <FitLine text={`· ${b}`} className={cn('shrink text-[0.875rem] leading-6', unread ? 'text-ink-2' : 'text-muted')} data-inbox-text />}
                {whose && <span className="ml-auto shrink-0 self-center pl-2" title={`For ${PEOPLE[whose]?.short}`} data-inbox-whose={whose}><Avatar who={whose} size={18} /></span>}
                <span className={cn(!whose && 'ml-auto', 'shrink-0 whitespace-nowrap pl-2 text-[0.8125rem] tnum transition-opacity', onArchive && 'lg:group-hover:opacity-0', unread ? 'font-semibold text-brand-700' : 'text-muted')} data-inbox-when>{when}</span>
              </span>
              {(c || count || unread) && (
                <span className="mt-0.5 flex min-w-0 items-center gap-2">
                  {/* what they said, plain like a phone's messages list: no quote marks (cut short, one would be left open) */}
                  {c ? <FitLine text={c.replace(/^“([\s\S]*)”$/, '$1')} className="flex-1 text-[0.875rem] leading-5 text-muted" data-inbox-more /> : <span className="flex-1" />}
                  {count ? <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[0.71875rem] font-bold tnum text-white">{count}</span>
                    : unread ? <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600" aria-label="New" /> : null}
                </span>
              )}
            </span>
          </button>
        </Swipe>
        {onArchive && (
          <button type="button" onClick={onArchive} aria-label={`Archive · ${a}`} title="Archive" className="absolute right-3 top-2.5 hidden h-8 w-8 items-center justify-center rounded-full bg-pure text-ink-2 shadow-[0_0_0_1px_var(--color-line)] transition hover:text-ink lg:inline-flex lg:opacity-0 lg:focus-visible:opacity-100 lg:group-hover:opacity-100" data-inbox-archive>
            <Archive className="h-4 w-4" />
          </button>
        )}
      </div>
    </RightMenu>
  )
}

const PRICING_STAGES: string[] = ['request', 'estimating', 'proposal', 'followup']

/** (Dec 7) the to-do an update is about (made, done, written on, given) — it opens itself, to write back right there */
const taskOfUpd = (n: Notice): string | undefined => (n.open?.t === 'task' && n.open.id && useStore.getState().tasks.some((t) => t.id === n.open!.id) ? String(n.open.id) : undefined)

export function InboxPage() {
  const s = useStore()
  /* (Dec 7) a computer: what's about a to-do opens that to-do on the right (lib/dock) — its buttons, its notes and the
     box to write back; a phone: the same window, up from the bottom */
  const wide = useWide()
  const dockRef = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    const el = dockRef.current
    if (!wide || !el) return
    setDockHost({ el, ctx: 'inbox' })
    return () => setDockHost(null)
  }, [wide])
  const dockedM = useStore((x) => x.modals.find((m) => m.dock))
  const openTask = wide && dockedM?.t === 'task' ? String(dockedM.id) : ''
  /* the page goes: what's beside its list goes with it */
  React.useEffect(() => () => { const st = useStore.getState(); if (st.modals.some((m) => m.dock)) useStore.setState({ modals: st.modals.filter((m) => !m.dock) } as any) }, [])
  const [q, setQ] = React.useState('')
  const me = meOf(s.role)
  /* a search finds a project by its name, or by anything said in it — the line it found shows under the name; an
     update by its words or its project. It looks in what's archived too */
  const words = q.trim().toLowerCase()
  const all = conversations(s, !!words)
  /* (Dec 23) WhatsApp: one chat per phone number (not a line for each message) */
  /* people talking to you are lines of their own; what the app records is one line, Updates (a search finds both) */
  const updates = (words ? noticesFor(s, me) : updatesFor(s)).filter((n) => !n.wa && (words ? true : isTalk(n)))
  const records = updatesFor(s).filter((n) => !n.wa && !isTalk(n))
  const chats = waChats(s, !!words).filter((c) => !words || `${c.name} ${c.phone} ${c.items.map(waWords).join(' ')}`.toLowerCase().includes(words))
  const hit = (c: Convo) => {
    if (!words) return { ok: true }
    if (`${c.name} ${c.sub || ''}`.toLowerCase().includes(words)) return { ok: true }
    const m = c.jobId ? [...(s.messages[c.jobId] || [])].reverse().find((x) => !x.deleted && x.text.toLowerCase().includes(words)) : undefined
    return m ? { ok: true, said: `${m.who === me ? 'You' : PEOPLE[m.who]?.short || ''}: ${m.text}` } : { ok: false }
  }
  const updHit = (n: Notice) => !words || `${n.text} ${n.jobId ? s.jobs[n.jobId]?.name || '' : ''}`.toLowerCase().includes(words)
  type Row = { k: 'c'; key: string; c: Convo; t: number } | { k: 'u'; key: string; n: Notice; t: number } | { k: 'w'; key: string; w: WaChat; t: number }
  const rows: Row[] = [
    ...all.map((c) => ({ c, h: hit(c) })).filter((x) => x.h.ok).map((x): Row => ({ k: 'c', key: 'c' + x.c.key, c: x.h.said ? { ...x.c, preview: x.h.said } : x.c, t: x.c.rank })),
    ...updates.map((n, k): Row => ({ k: 'u', key: 'u' + n.id, n, t: noticeTime(n, k) })).filter((r) => r.k === 'u' && updHit(r.n)),
    ...chats.map((c): Row => ({ k: 'w', key: 'w' + c.key, w: c, t: c.t })),
  ].sort((a, b) => b.t - a.t)
  const rowsRef = React.useRef(rows)
  rowsRef.current = rows
  /* what's open beside the list: a conversation or an update — nothing opens by itself (opening one reads it) */
  const [open, setOpen] = React.useState<string | null>(null)
  /* a project nobody has written on yet opens empty, ready for the first message */
  const fresh = (id: string): Convo | null => (s.jobs[id] ? { key: id, jobId: id, name: s.jobs[id].name, sub: s.jobs[id].client, preview: '', when: '', unread: 0, away: false, rank: 0 } : null)
  const picked = open?.startsWith('c') ? open.slice(1) : null
  const pickedUpd = open?.startsWith('u') ? open.slice(1) : null
  const cur = picked ? conversations(s, true).find((c) => c.key === picked) || fresh(picked) : null
  const upd = pickedUpd ? s.notices.find((n) => n.id === pickedUpd) : undefined
  const pickedWa = open?.startsWith('w') ? open.slice(1) : null
  const wa = pickedWa ? waChats(s, true).find((c) => c.key === pickedWa) : undefined
  /* a new message in the chat that's open: read */
  React.useEffect(() => { if (wa && wa.unread) readChat(wa) }, [wa?.key, wa?.unread]) // eslint-disable-line react-hooks/exhaustive-deps
  const side = !!upd || !!cur || !!wa || open === 'digest'
  const startable = Object.values(s.jobs).filter((j) => (j.stage as string) !== 'lost').sort((a, b) => a.name.localeCompare(b.name))
  /* where you left off, taken before it's marked read — the "New" line goes there */
  const [from, setFrom] = React.useState<Record<string, { n: number }>>({})
  const snap = (c: Convo) => ({ n: c.jobId ? s.seen?.[`${c.jobId}|${me}`]?.n ?? 0 : 0 })
  const openConvo = (c: Convo) => {
    if (useStore.getState().modals.some((m) => m.dock)) useStore.setState({ modals: useStore.getState().modals.filter((m) => !m.dock) } as any)
    setFrom((f) => ({ ...f, [c.key]: f[c.key] && picked === c.key ? f[c.key] : snap(c) })); setOpen('c' + c.key)
  }
  const openUpd = (n: Notice) => {
    readUpdate(n.id)
    const tid = taskOfUpd(n)
    if (tid) {
      /* the to-do itself: on the right (a computer), or up from the bottom (a phone) — "Write back to …" */
      const v = readNotice(n)
      if (wide) setOpen('u' + n.id)
      s.open({ t: 'task', id: tid, reply: v.who, inbox: n.id })
      return
    }
    /* anything else: its own view — what's docked goes */
    if (useStore.getState().modals.some((m) => m.dock)) useStore.setState({ modals: useStore.getState().modals.filter((m) => !m.dock) } as any)
    setOpen('u' + n.id)
  }
  const openWa = (c: WaChat) => {
    if (useStore.getState().modals.some((m) => m.dock)) useStore.setState({ modals: useStore.getState().modals.filter((m) => !m.dock) } as any)
    setOpen('w' + c.key)
    readChat(c)
  }
  const unreadN = all.filter((c) => !c.away).reduce((n, c) => n + c.unread, 0) + updatesFor(s).filter((n) => n.unread && !n.wa && isTalk(n)).length + waChats(s).reduce((n, c) => n + c.unread, 0)
  const readAll = () => { readUpdate(); all.filter((c) => c.unread).forEach((c) => markRead(c.key, c.jobId)) }
  const openUpdates = () => {
    if (useStore.getState().modals.some((m) => m.dock)) useStore.setState({ modals: useStore.getState().modals.filter((m) => !m.dock) } as any)
    setOpen('digest')
  }
  /* archived: it goes — on a computer the next one opens (going through the inbox one by one); a phone goes back to
     the list */
  const archive = (r: Row) => {
    const i = rows.findIndex((x) => x.key === r.key)
    const next = rows[i + 1] || rows[i - 1]
    if (r.k === 'c') putAway(r.c.key, r.c.jobId, true)
    else if (r.k === 'w') archiveChat(r.w, true)
    else archiveUpdate(r.n.id, true)
    if (open === r.key) {
      const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
      if (wide && next && next.key !== r.key) { touchedList(); if (next.k === 'c') openConvo(next.c); else if (next.k === 'w') openWa(next.w); else openUpd(next.n) } else { setOpen(null); if (useStore.getState().modals.some((m) => m.dock)) useStore.setState({ modals: useStore.getState().modals.filter((m) => !m.dock) } as any) }
    }
  }
  const archivedTag = (r: Row) => (r.k === 'c' ? r.c.away : r.k === 'w' ? r.w.away : updAway(s, r.n.id, me)) ? 'Archived' : undefined
  /* (Dec 7) Archive pressed on the to-do opened beside the list: it goes, the next one opens */
  const archiveRef = React.useRef(archive)
  archiveRef.current = archive
  React.useEffect(() => {
    const f = (e: Event) => { const id = (e as CustomEvent).detail; const r = rowsRef.current.find((x) => x.k === 'u' && x.n.id === id); if (r) archiveRef.current(r); else archiveUpdate(id, true) }
    window.addEventListener('tileos-inbox-archive', f)
    return () => window.removeEventListener('tileos-inbox-archive', f)
  }, [])
  const openRow = rows.find((r) => r.key === open)
  /* one line — a conversation or an update, the same: who (their circle), the project and when, who and what */
  const lineOf = (r: Row) => {
    if (r.k === 'c') {
      const c = r.c
      /* (Dec 7) who wrote, the project, what they said */
      const cut = c.preview.indexOf(': ')
      const writer = cut > 0 ? c.preview.slice(0, cut) : ''
      const gist = cut > 0 ? c.preview.slice(cut + 2) : c.preview
      /* (Dec 24) who wrote — the number of new ones is its count */
      const a = writer && writer !== 'You' ? writer : writer === 'You' ? 'You' : c.name
      return (
        <Line face={<WhoFace who={c.who} jobId={c.jobId} name={c.name} />} a={a} b={a === c.name ? gist : c.name} c={a === c.name || !gist ? '' : `“${gist}”`} tag={archivedTag(r)} when={c.when} unread={c.unread > 0} count={c.unread} on={open === r.key}
          onOpen={() => openConvo(c)} onArchive={c.away ? undefined : () => archive(r)} mark={{ 'data-convo': c.key }}
          items={[
            c.unread ? { icon: <MailOpen className="h-4 w-4" />, label: 'Mark as read', onSelect: () => markRead(c.key, c.jobId) } : { icon: <Mail className="h-4 w-4" />, label: 'Mark as unread', onSelect: () => markUnread(c.key, c.jobId) },
            c.away ? null : { icon: <Archive className="h-4 w-4" />, label: 'Archive', onSelect: () => archive(r) },
            c.jobId ? { icon: <Building2 className="h-4 w-4" />, label: 'Open the project', onSelect: () => s.open({ t: 'job', id: c.jobId! }) } : null,
          ]} />
      )
    }
    if (r.k === 'w') {
      /* (Dec 23) a WhatsApp chat: who, and the last thing said (ours: You:) */
      const c = r.w
      const by = c.last.wa?.by as PersonKey | undefined
      const lastWords = `${c.last.wa?.echo ? `${by && by !== me ? PEOPLE[by]?.short || 'Office' : by ? 'You' : 'Office'}: ` : ''}${waWords(c.last)}`
      return (
        <Line face={<WaFace c={c} size={FACE} />} a={c.name} b={chatProject(s, c.items, c.who) || c.of} c={lastWords} tag={archivedTag(r)} when={whenOf(c.last)} unread={c.unread > 0} count={c.unread} on={open === r.key}
          onOpen={() => openWa(c)} onArchive={c.away ? undefined : () => archive(r)} mark={{ 'data-wa-chat': c.key }} whose={c.whose && c.whose !== me && s.role !== 'accounting' ? c.whose : undefined}
          items={[
            c.unread ? { icon: <MailOpen className="h-4 w-4" />, label: 'Mark as read', onSelect: () => readChat(c) } : { icon: <Mail className="h-4 w-4" />, label: 'Mark as unread', onSelect: () => unreadChat(c) },
            c.away ? null : { icon: <Archive className="h-4 w-4" />, label: 'Archive', onSelect: () => archive(r) },
          ]} />
      )
    }
    const n = r.n
    const job = n.jobId ? s.jobs[n.jobId] : undefined
    const v = readNotice(n, job?.name)
    const away = !!archivedTag(r)
    return (
      <Line face={<WhoFace who={v.who} jobId={job?.id} name={job?.name} />} {...linesOf(n, v, job?.name)} tag={archivedTag(r)} when={whenOf(n)} unread={n.unread} on={open === r.key || (!!openTask && openTask === taskOfUpd(n))}
        onOpen={() => openUpd(n)} onArchive={away ? undefined : () => archive(r)} mark={{ 'data-update': n.id, 'data-update-kind': v.kind }}
        items={[
          n.unread ? { icon: <MailOpen className="h-4 w-4" />, label: 'Mark as read', onSelect: () => readUpdate(n.id) } : { icon: <Mail className="h-4 w-4" />, label: 'Mark as unread', onSelect: () => unreadUpdate(n.id) },
          away ? null : { icon: <Archive className="h-4 w-4" />, label: 'Archive', onSelect: () => archive(r) },
          job ? { icon: <Building2 className="h-4 w-4" />, label: 'Open the project', onSelect: () => s.open({ t: 'job', id: job.id }) } : null,
        ]} />
    )
  }
  return (
    /* (Dec 7) the whole width of the screen: the list on the left, what's opened from it on the right */
    <div className="flex w-full min-h-0 flex-col px-7 pb-3 pt-6 max-xl:px-6 max-lg:px-0 max-lg:pb-0 max-lg:pt-0" style={{ height: 'calc(100dvh - var(--app-top, 0px) - var(--inbox-bottom, 0px))' }} data-inbox-frame>
      {/* (Dec 24, Jacob: "keep everything consistent… the whole screen") its name where every page has it */}
      <header className="flex shrink-0 items-start gap-6 pb-4 max-lg:hidden" data-inbox-head>
        <h1 className="font-display text-[2rem] font-bold leading-10 tracking-[-0.025em] text-ink" data-page-title>Inbox</h1>
      </header>
      <div className={cn('grid min-h-0 flex-1 overflow-hidden rounded-[1.25rem] border border-line bg-white shadow-card max-lg:rounded-none max-lg:border-0 max-lg:shadow-none', 'grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(22rem,0.85fr)_minmax(0,1.15fr)]')}>
        {/* the inbox: everything, one list */}
        <div className={cn('flex min-h-0 min-w-0 flex-col border-r border-line-2 max-lg:border-r-0', side && 'max-lg:hidden')}>
          <div className="flex items-center gap-2 border-b border-line-2 px-4 py-3">
            <label className="relative flex min-w-0 flex-1 items-center">
              <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the inbox" title="Finds archived ones too" className="h-9 w-full rounded-full border border-line bg-wash pl-8 pr-3 text-[0.875rem] text-ink outline-none placeholder:text-faint focus:border-brand-300 focus:bg-white" data-inbox-search />
            </label>
            <Menu align="end" width={300} trigger={<button aria-label="New message" title="New message" className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-brand-600 px-3.5 text-[0.875rem] font-semibold text-white shadow-btn transition hover:bg-brand-700 max-sm:w-9 max-sm:justify-center max-sm:px-0" data-inbox-new-msg><MessageSquarePlus className="h-[1.0625rem] w-[1.0625rem]" /><span className="max-sm:hidden">New message</span></button>}>
              <div className="max-h-[20rem] overflow-y-auto">
                {/* the projects, then the estimates still being priced — each said for what it is (an estimate and its
                    project can share a name) */}
                {([['Projects', startable.filter((j) => !PRICING_STAGES.includes(j.stage))], ['Estimates', startable.filter((j) => PRICING_STAGES.includes(j.stage))]] as const).filter(([, l]) => l.length).map(([label, l], gi) => (
                  <React.Fragment key={label}>
                    {gi > 0 && <MenuSep />}
                    <MenuLabel>{label}</MenuLabel>
                    {l.map((j) => {
                      const est = label === 'Estimates' ? s.estimates.find((e) => e.jobId === j.id) : undefined
                      return <MenuItem key={j.id} icon={label === 'Estimates' ? <FileText className="h-4 w-4" /> : <Building2 className="h-4 w-4" />} hint={[est?.id, j.client].filter(Boolean).join(' · ')} onSelect={() => { const c = all.find((x) => x.key === j.id) || fresh(j.id); if (c) openConvo(c) }}>{j.name}</MenuItem>
                    })}
                  </React.Fragment>
                ))}
              </div>
            </Menu>
          </div>
          {/* what's new, read in one tap — only when there is something new */}
          {unreadN > 0 && !words && (
            <div className="flex items-center justify-between border-b border-line-2 px-4 py-1.5 text-[0.8125rem]" data-inbox-new>
              <span className="font-semibold text-ink-2">{unreadN} new</span>
              <button onClick={readAll} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[0.78125rem] font-semibold text-brand-700 hover:bg-brand-50" data-inbox-read-all><CheckCheck className="h-3.5 w-3.5" />Mark all as read</button>
            </div>
          )}
          <div className="scroll-soft min-h-0 flex-1 overflow-y-auto" {...listDockProps} data-inbox-list>
            {/* what the app recorded (done, delivered, the crew list, the daily updates): one line, on top */}
            {!words && records.length > 0 && (
              <button type="button" onClick={openUpdates} aria-pressed={open === 'digest'} className={cn('flex min-h-[3.25rem] w-full items-center gap-3 border-b border-line-2 px-4 py-2 text-left transition-colors', open === 'digest' ? 'bg-brand-50' : 'hover:bg-wash')} data-inbox-updates={records.length}>
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wash-2 text-ink-2"><Activity className="h-[1.125rem] w-[1.125rem]" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.9375rem] font-semibold text-ink">Updates</span>
                  <span className="block truncate text-[0.8125rem] text-muted [text-overflow:clip]">What happened on your projects</span>
                </span>
                <span className="shrink-0 text-[0.8125rem] tnum text-muted">{records.length}</span>
              </button>
            )}
            {rows.map((r, ri) => {
              /* a day's heading over its first line */
              const g = dayGroup(r.t)
              const head = ri === 0 || dayGroup(rows[ri - 1].t) !== g ? <div key={'h' + g} className="sticky top-0 z-[2] border-b border-line-2 bg-white/95 px-4 pb-1.5 pt-2.5 text-[0.75rem] font-semibold text-muted backdrop-blur" data-inbox-day={g}>{g}</div> : null
              return <React.Fragment key={r.key}>{head}{lineOf(r)}</React.Fragment>
            })}
            {!rows.length && (
              <div className="px-6 py-14 text-center" data-inbox-empty>
                <div className="text-[0.9375rem] font-semibold text-ink">{words ? 'Nothing matches' : 'All caught up'}</div>
                <div className="mx-auto mt-1 max-w-[17rem] text-[0.8125rem] leading-snug text-muted">{words ? 'Not here, and not in what’s archived.' : 'Messages to you land here. What you have to do is on Today.'}</div>
              </div>
            )}
          </div>
        </div>
        {/* the conversation — or the update picked; (Dec 7) a to-do it's about: the to-do itself, docked here */}
        <div className={cn('relative flex min-h-0 min-w-0 flex-col', !side && 'max-lg:hidden')}>
          <div ref={dockRef} className={cn('absolute inset-0 z-[2] flex min-h-0 flex-col bg-white', !openTask && 'hidden')} data-dock="inbox" />
          {openTask ? null : open === 'digest' ? (
            <UpdatesView list={records} onBack={() => setOpen(null)} onPick={openUpd} />
          ) : wa ? (
            <WaThread c={wa} onBack={() => setOpen(null)} onArchive={openRow && !archivedTag(openRow) ? () => archive(openRow) : undefined} />
          ) : upd ? (
            <UpdateView n={upd} onBack={() => setOpen(null)} onArchive={openRow && !archivedTag(openRow) ? () => archive(openRow) : undefined} />
          ) : cur ? (
            <>
              {cur.jobId && <ConvoHead jobId={cur.jobId} onBack={() => setOpen(null)} backLabel="Back to the inbox" backClass="lg:hidden" right={
                <span className="flex shrink-0 items-center gap-2">
                  {openRow && !archivedTag(openRow) && <Button className={cn(BAR_BTN, 'max-sm:w-10 max-sm:px-0')} icon={<Archive />} onClick={() => archive(openRow)} aria-label="Archive" data-inbox-view-archive><span className="max-sm:hidden">Archive</span></Button>}
                  <Button className={cn(BAR_BTN, 'max-sm:w-10 max-sm:px-0')} icon={<Building2 />} onClick={() => s.open({ t: 'job', id: cur.jobId })} aria-label="Open the project"><span className="max-sm:hidden">Open the project</span></Button>
                </span>
              } />}
              <div className="flex min-h-0 flex-1 flex-col">
                {cur.jobId && <div className="min-h-0 flex-1"><Thread key={cur.key} jobId={cur.jobId} newFrom={from[cur.key]} outside={s.role === 'client'} /></div>}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center" data-inbox-pick>
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand-600"><MessageSquarePlus className="h-7 w-7" /></span>
              <div className="text-[1.0625rem] font-semibold text-ink">Pick one</div>
              <div className="max-w-[19rem] text-[0.875rem] leading-snug text-muted">Messages to you. What happened on your projects is under Updates. What you have to do is on Today.</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** (Dec 24) what the app recorded, on the right: newest first, by day, each line its project and what happened — a tap
 *  opens it. Nothing to answer here */
function UpdatesView({ list, onBack, onPick }: { list: Notice[]; onBack: () => void; onPick: (n: Notice) => void }) {
  const s = useStore()
  const rows = list.map((n, k) => ({ n, t: noticeTime(n, k) })).sort((a, b) => b.t - a.t)
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-updates-view>
      <div className="flex min-h-[3.75rem] shrink-0 items-center gap-2.5 border-b border-line-2 bg-white px-4 py-2.5 max-sm:px-3" data-panelbar>
        <button onClick={onBack} aria-label="Back to the inbox" className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-lg pl-1 pr-2 text-[0.84375rem] font-semibold text-brand-700 transition hover:bg-brand-50 lg:hidden"><ChevronLeft className="h-4 w-4" />Inbox</button>
        <span className="min-w-0 flex-1">
          <span className="block text-[1rem] font-semibold leading-snug text-ink">Updates</span>
          <span className="block text-[0.8125rem] leading-snug text-muted">What happened on your projects. Nothing to answer</span>
        </span>
      </div>
      <div className="scroll-soft min-h-0 flex-1 overflow-y-auto">
        {rows.map(({ n, t }, i) => {
          const g = dayGroup(t)
          const job = n.jobId ? s.jobs[n.jobId] : undefined
          const v = readNotice(n, job?.name)
          const head = i === 0 || dayGroup(rows[i - 1].t) !== g ? <div className="sticky top-0 z-[1] border-b border-line-2 bg-white/95 px-5 pb-1.5 pt-2.5 text-[0.75rem] font-semibold text-muted backdrop-blur max-sm:px-4" data-updates-day={g}>{g}</div> : null
          return (
            <React.Fragment key={n.id}>
              {head}
              <button type="button" onClick={() => onPick(n)} className="grid min-h-[3.25rem] w-full grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-line-2 px-5 py-2 text-left transition-colors hover:bg-wash max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:px-4" data-updates-line={n.id}>
                <span className="min-w-0 truncate text-[0.875rem] text-ink-2 [text-overflow:clip] max-sm:hidden">{job?.name || 'Cobblestone'}</span>
                <span className="min-w-0 truncate text-[0.9375rem] text-ink [text-overflow:clip]">{summaryOf(n, v)}</span>
                <span className="shrink-0 text-[0.8125rem] tnum text-muted">{whenOf(n)}</span>
              </button>
            </React.Fragment>
          )
        })}
      </div>
    </div>
  )
}

/** an update, on the right (a phone: its own screen, Back on top): on top its project (or the company), Archive and ···;
 *  then who did it and when, and what it is — whole, in a white card: the to-do, the daily update itself (what moved,
 *  room by room, the note, the photos), the crews for tomorrow — with its one button */
function UpdateView({ n, onBack, onArchive }: { n: Notice; onBack: () => void; onArchive?: () => void }) {
  const s = useStore()
  const job = n.jobId ? s.jobs[n.jobId] : undefined
  const v = readNotice(n, job?.name)
  const word = openWord(n)
  const openIt = () => { if (n.open) s.open(n.open as any); else if (job) s.open({ t: 'job', id: job.id }) }
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-update-view={n.id}>
      <div className="flex shrink-0 items-center gap-2.5 border-b border-line-2 bg-white px-4 py-2.5 max-sm:px-3" data-panelbar>
        <button onClick={onBack} aria-label="Back to the inbox" className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-lg pl-1 pr-2 text-[0.84375rem] font-semibold text-brand-700 transition hover:bg-brand-50 lg:hidden"><ChevronLeft className="h-5 w-5" />Inbox</button>
        <Face jobId={job?.id} name={job?.name} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[1rem] font-semibold leading-snug text-ink">{job?.name || 'Cobblestone'}</span>
          <span className="block break-words text-[0.78125rem] leading-snug text-muted">{job?.client || 'The whole company'}</span>
        </span>
        {onArchive && <Button className={cn(BAR_BTN, 'max-sm:w-10 max-sm:px-0')} icon={<Archive />} onClick={onArchive} aria-label="Archive" data-update-archive><span className="max-sm:hidden">Archive</span></Button>}
        <Menu align="end" width={230} trigger={<button aria-label="More for this update" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-wash-2"><MoreHorizontal className="h-[1.125rem] w-[1.125rem]" /></button>}>
          <MenuItem icon={<Mail className="h-4 w-4" />} onSelect={() => { unreadUpdate(n.id); onBack() }}>Mark as unread</MenuItem>
          {job && <MenuItem icon={<Building2 className="h-4 w-4" />} onSelect={() => s.open({ t: 'job', id: job.id })}>Open the project</MenuItem>}
        </Menu>
      </div>
      <div className="scroll-soft min-h-0 flex-1 overflow-y-auto bg-sheet px-8 py-7 max-sm:px-4 max-sm:py-5">
        <div className="mx-auto w-full max-w-[38rem]">
          {/* who did it, and when (what came from no one — a supplier's word, an approval — just when) */}
          {v.name ? (
            <div className="flex items-center gap-3" data-update-who={v.who || v.name}>
              {v.who ? <Avatar who={v.who} size={36} /> : <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-wash-3 text-[0.8125rem] font-semibold text-ink-2">{v.name.slice(0, 1).toUpperCase()}</span>}
              <div className="min-w-0">
                <div className="break-words text-[0.9375rem] leading-snug text-ink"><b className="font-semibold">{v.name}</b>{v.verb && <span className="text-ink-2"> {v.verb}</span>}</div>
                <div className="text-[0.8125rem] text-muted">{whenFull(n)}</div>
              </div>
            </div>
          ) : <div className="text-[0.8125rem] text-muted" data-update-who="">{whenFull(n)}</div>}
          {/* what it is, whole */}
          <div className="mt-4 overflow-hidden rounded-[1.125rem] bg-pure shadow-[0_1px_2px_rgba(0,0,0,.05)]" data-update-card={v.kind}>
            {v.kind === 'daily' && job ? <DailyBody n={n} v={v} jobId={job.id} />
              : v.kind === 'crews' ? <CrewsBody v={v} />
              : v.kind === 'todo' || v.kind === 'material' ? <TodoBody n={n} v={v} />
              : <div className="px-5 py-4 text-[1.0625rem] font-semibold leading-snug text-ink" data-update-text>{n.text}</div>}
            {(word || v.kind === 'crews') && (
              <div className="flex justify-end border-t border-line-2 px-5 py-3">
                {v.kind === 'crews'
                  ? <Button variant="primary" icon={<CalendarDays />} onClick={() => s.go({ page: 'schedule' })} data-update-open>Open the schedule</Button>
                  : <Button variant="primary" icon={<ArrowUpRight />} onClick={openIt} data-update-open>{word}</Button>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/** a to-do (or what was brought): its words, big — where it stands now, and the answer or note that came with it */
function TodoBody({ n, v }: { n: Notice; v: NoticeRead }) {
  const s = useStore()
  const t = n.open?.t === 'task' ? s.tasks.find((x) => x.id === n.open!.id) : undefined
  const job = n.jobId ? s.jobs[n.jobId] : undefined
  const state = t ? (t.state === 'done' ? `Done${t.doneAt ? ` ${t.doneAt === 'Just now' ? 'today' : t.doneAt}` : ''}` : t.state === 'waiting' ? 'Waiting' : t.due ? `Due ${t.due}` : 'Open') : v.extra && v.kind === 'material' ? v.extra : ''
  return (
    <div className="px-5 py-4" data-update-todo={t?.id || ''}>
      <div className="break-words text-[1.125rem] font-semibold leading-snug text-ink" data-update-text>{t?.title || v.what || n.text}</div>
      <div className="mt-1 text-[0.875rem] text-muted">{[job?.name, state].filter(Boolean).join(' · ')}</div>
      {v.extra && v.kind === 'todo' && <p className="mt-3 rounded-xl bg-wash px-3.5 py-2.5 text-[0.9375rem] leading-relaxed text-ink-2">“{v.extra}”</p>}
    </div>
  )
}

/** tomorrow's crews: each project and how many people — tap one for the project */
function CrewsBody({ v }: { v: NoticeRead }) {
  const s = useStore()
  const byName = (name: string) => Object.values(s.jobs).find((j) => j.name.trim().toLowerCase() === name.trim().toLowerCase())
  if (!v.crews?.length) return <div className="px-5 py-4 text-[0.9375rem] text-muted">Nobody on site.</div>
  return (
    <div data-update-crews={v.crews.length}>
      {v.crews.map((c, i) => {
        const j = byName(c.job)
        return (
          <button key={c.job + i} type="button" disabled={!j} onClick={() => j && s.open({ t: 'job', id: j.id })} className={cn('flex w-full items-center gap-3 px-5 py-2.5 text-left transition enabled:hover:bg-wash', i > 0 && 'border-t border-line-2')}>
            <Face jobId={j?.id} name={j?.name || c.job} size={28} />
            <span className="min-w-0 flex-1 break-words text-[0.9375rem] text-ink">{c.job}</span>
            <span className="shrink-0 text-[0.875rem] tnum text-ink-2">{c.n} {c.n === 1 ? 'person' : 'people'}</span>
          </button>
        )
      })}
      <div className="flex items-center justify-between border-t border-line-2 bg-wash px-5 py-2 text-[0.8125rem] text-muted"><span>{v.crews.length} {v.crews.length === 1 ? 'project' : 'projects'}</span><span className="font-semibold tnum text-ink-2">{v.people} people</span></div>
    </div>
  )
}

/** a daily update, the way the Progress tab shows a day: room by room what moved (the small bars), the note, what's
 *  flagged, the photos */
function DailyBody({ n, v, jobId }: { n: Notice; v: NoticeRead; jobId: string }) {
  const s = useStore()
  const diary = s.diary[jobId] || []
  const day = noticeDay(n).iso
  const on = (e: DiaryEntry) => e.date === md(day) || (day === TODAY && e.date === NOW)
  const e = (n.entry && diary.find((x) => x.id === n.entry)) || diary.find((x) => on(x) && (!v.who || x.who === v.who)) || diary.find(on)
  if (!e) return <div className="px-5 py-4 text-[1.0625rem] font-semibold leading-snug text-ink" data-update-text>{v.extra ? `${v.extra}.` : 'The crew sent the daily update.'}</div>
  const job = s.jobs[jobId]
  /* (Dec 21) the same card the crew saw when they sent it: the words, each area's photo, word and bar */
  return (
    <div data-update-daily={e.id}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5">
        <span className="min-w-0 flex-1 text-[0.9375rem] text-ink-2 max-sm:basis-full">{e.workers && e.workers > 1 ? `${e.workers} people on site` : 'On site'}</span>
        <span className="flex shrink-0 items-center gap-2.5 max-sm:w-full"><ProgBar pct={job?.pct ?? 0} className="w-20 max-sm:min-w-0 max-sm:flex-1" /><span className={cn(PROG_WORD, 'text-ink')}>{job?.pct ?? 0}% installed</span></span>
      </div>
      {job && <UpdateCard job={job} label={e.day || e.date} entries={[e]} flat />}
    </div>
  )
}

/** on Today: one line when there's something new, tap it to open the inbox */
export function InboxStrip() {
  const s = useStore()
  const n = inboxUnread(s)
  if (!n) return null
  return (
    <button onClick={() => s.go({ page: 'inbox' })} className="mb-3 flex w-full items-center gap-3 rounded-[0.875rem] border border-brand-100 bg-brand-50 px-4 py-2.5 text-left transition hover:bg-[#e8eefb]">
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-[0.8125rem] font-bold tnum text-white">{n}</span>
      <span className="min-w-0 flex-1 text-[0.875rem] font-semibold text-brand-800">{n === 1 ? '1 new message' : `${n} new messages`}</span>
      <span className="text-[0.8125rem] font-semibold text-brand-700">Open</span>
    </button>
  )
}
