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
import { Building2, Search, MoreHorizontal, Mail, MailOpen, MessageSquarePlus, CheckCheck, ChevronLeft, ArrowUpRight, Archive, FileText, CalendarDays, TriangleAlert, Truck, HardHat, ClipboardList, CircleCheck, BadgeCheck, BellRing, MessageCircle } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuLabel, MenuSep, RightMenu } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { NOW, TODAY, addDays, md } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { roomPct } from '@/tileos/data/jobs'
import type { Notice } from '@/tileos/data/work'
import type { DiaryEntry } from '@/tileos/data/field'
import { Thread, msgGist, lastAt, ConvoHead, ProjectFace, noticeTime, noticeDay } from './messages'
import { movedOn, MovedLine, DayPhotos } from './job/progress-tab'
import { ProgBar, PROG_WORD, ROOM_BAND, ROOM_GRAY, ROOM_NAME, BAR_BTN } from './job/kit'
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
  if ((m = t.match(/^Done · (.+?)(?: · “(.+)”)? · ([^·]+)$/))) return r('todo', m[3], 'finished', m[1], m[2])
  if ((m = t.match(/^Dropped off · (.+?) · ([^·]+)$/))) return r('material', m[2], 'dropped off', m[1])
  if ((m = t.match(/^On the way · (.+?) · ([^·]+)$/))) return r('material', m[2], 'is on the way with', m[1])
  if ((m = t.match(/^(.+?) sent (?:\S+’s|the daily) update(?: · (.+?))?(?: · (\d+) surfaces moved)?$/))) return { ...r('daily', m[1], 'sent the daily update'), extra: m[3] ? `${m[3]} ${+m[3] === 1 ? 'wall or floor' : 'walls and floors'} moved` : undefined }
  if ((m = t.match(/^Crews (.+?), from ([^:]+): (.*?) · (\d+) people$/))) {
    const crews = m[3].split(' · ').map((x) => x.match(/^(.*\S)\s+(\d+)$/)).filter((x): x is RegExpMatchArray => !!x).map((x) => ({ job: x[1], n: +x[2] }))
    return { ...r('crews', m[2], `sent the crews for ${m[1].toLowerCase()}`), crews, people: +m[4], day: m[1].toLowerCase() }
  }
  if ((m = t.match(/^(New|Urgent) from ([^:]+): (.+)$/))) return r('todo', m[2], m[1] === 'Urgent' ? 'gave you an urgent to-do' : 'gave you a to-do', m[3])
  if ((m = t.match(/^Note from ([^:]+): (.+?) · (.+)$/))) return r('todo', m[1], 'wrote a note', m[2], m[3])
  if ((m = t.match(/^(.+?) reminded you: (.+)$/))) return r('todo', m[1], 'reminded you', m[2])
  if ((m = t.match(/^Deleted · (.+?) · by (.+)$/))) return r('todo', m[2], 'deleted a to-do', m[1])
  if ((m = t.match(/^(.+?) needs you to pick up (.+)$/))) return r('material', m[1], 'needs you to pick up', m[2])
  if ((m = t.match(/^(.+?) needs (.+?) at (.+?) · by (.+)$/))) return r('material', m[1], 'needs', m[2], `By ${m[4]}`)
  return { kind: 'other', name: '', who: n.by, verb: '', what: t }
}
/** the one short line under an update's name in the list: who, and what */
function summaryOf(n: Notice, v: NoticeRead): string {
  if (!v.name) return n.text
  if (v.kind === 'daily') return `${v.name} sent the daily update${v.extra ? ` · ${v.extra}` : ''}`
  if (v.kind === 'crews') return `${v.name}: the crews for ${v.day} · ${v.crews?.length || 0} ${(v.crews?.length || 0) === 1 ? 'project' : 'projects'}, ${v.people} people`
  if (v.verb === 'wrote a note') return `${v.name} on ${v.what}: ${v.extra}`
  return `${v.name} ${v.verb.replace(/ with$/, '')}: ${v.what}`
}
/** when, in the list: today its time ("3:40 PM"), yesterday, then the day ("Nov 24") */
function whenOf(n: Notice): string {
  const d = noticeDay(n)
  const hm = d.min !== undefined ? `${((Math.floor(d.min / 60) + 11) % 12) + 1}:${String(d.min % 60).padStart(2, '0')} ${d.min >= 720 ? 'PM' : 'AM'}` : ''
  if (d.iso === TODAY) return hm || (/ago|:\d\d/.test(n.when) ? n.when : 'Today')
  if (d.iso === addDays(TODAY, -1)) return 'Yesterday'
  return md(d.iso)
}
/** when, whole — on top of an open update: "Today, 3:40 PM", "Tue, Nov 24" */
function whenFull(n: Notice): string {
  const d = noticeDay(n)
  const w = whenOf(n)
  if (d.iso === TODAY) return /AM|PM/.test(w) ? `Today, ${w}` : w
  return d.iso === addDays(TODAY, -1) ? 'Yesterday' : `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(d.iso + 'T12:00:00Z').getUTCDay()]}, ${md(d.iso)}`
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
    const when = last.date === NOW ? last.time : last.date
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
  }, on ? 'Archived' : 'Back in the inbox')
}
/** an update back to unread — bold with the dot until it's opened again */
export function unreadUpdate(id: string) {
  useStore.getState().commit((x) => { const n = x.notices.find((y) => y.id === id); if (n) n.unread = true })
}
export const updatesUnread = (s: St) => updatesFor(s).filter((n) => n.unread).length
export const inboxUnread = (s: St) => conversations(s).reduce((n, c) => n + c.unread, 0) + updatesUnread(s)
/** an update seen — or all of them */
export function readUpdate(id?: string) {
  const st = useStore.getState()
  const me = meOf(st.role)
  if (!st.notices.some((n) => n.unread && (!id || n.id === id) && (!n.for || n.for.includes(me)))) return
  st.commit((x) => { x.notices.forEach((n) => { if (n.unread && (!id || n.id === id) && (!n.for || n.for.includes(me))) n.unread = false }) })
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
  st.commit((x) => { x.seen ||= {}; const cur = x.seen[k] || { n }; x.seen[k] = on ? { ...cur, n, away: n, unread: false } : { n: cur.n } }, on ? 'Archived' : 'Back in the inbox', { sub: on ? 'It comes back the moment something new is said in it.' : undefined })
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
  return <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#e7ece8]" style={{ width: size, height: size }} aria-hidden data-face="company"><img src={markUrl} alt="" style={{ width: size * 0.5, height: size * 0.5, objectFit: 'contain' }} /></span>
}
/** the mark of what came from no one of ours: material, the crews, a daily update, a to-do, an approval, a reminder */
function kindIcon(text: string, kind: NoticeRead['kind']): React.ReactNode {
  if (kind === 'material' || /\b(ship|deliver|dropped off|on the way|PO-)/i.test(text)) return <Truck />
  if (kind === 'crews') return <HardHat />
  if (kind === 'daily') return <ClipboardList />
  if (/approved/i.test(text)) return <BadgeCheck />
  if (/remind/i.test(text)) return <BellRing />
  if (/price request|estimate/i.test(text)) return <FileText />
  if (kind === 'todo') return <CircleCheck />
  return null
}
function WhoFace({ who, icon, jobId, name, size = FACE }: { who?: PersonKey; icon?: React.ReactNode; jobId?: string; name?: string; size?: number }) {
  if (who && PEOPLE[who] && who !== 'system') return <span data-face="person" className="inline-flex shrink-0"><Face0 who={who} size={size} /></span>
  if (icon) return <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-wash-2 text-ink-2 [&>svg]:h-[1.125rem] [&>svg]:w-[1.125rem]" style={{ width: size, height: size }} aria-hidden data-face="kind">{icon}</span>
  return <Face jobId={jobId} name={name} size={size} />
}
/** the day a line is from, for its heading: Today, Yesterday, Earlier this week, Before */
const dayGroup = (t: number) => {
  const iso = new Date(t).toISOString().slice(0, 10)
  if (iso >= TODAY) return 'Today'
  if (iso === addDays(TODAY, -1)) return 'Yesterday'
  return iso >= addDays(TODAY, -6) ? 'Earlier this week' : 'Before'
}
/** one line in the inbox — a conversation or an update, the same: its circle, its name (whole, never cut) and when, one
 *  short line under it; bold with a dot (or a count) while it's new. Pointing at it: Archive, where its time was. ··· by
 *  a right-click: read or unread, the project */
function Line({ face, title, tag, when, text, unread, count, on, onOpen, onArchive, items, mark }: {
  face: React.ReactNode; title: string; tag?: string; when: string; text: string; unread: boolean; count?: number; on: boolean
  onOpen: () => void; onArchive?: () => void; items: ({ icon: React.ReactNode; label: string; onSelect: () => void } | null)[]; mark: Record<string, string>
}) {
  return (
    <RightMenu items={items}>
      <div className={cn('group relative border-b border-line-2 transition-colors row-hover', on && 'bg-[#eef2fd] hover:bg-[#eef2fd]')} {...mark}>
        <button type="button" onClick={onOpen} className="flex min-h-[4.25rem] w-full items-start gap-3 px-4 py-3 text-left" data-inbox-line>
          {face}
          <span className="min-w-0 flex-1 pt-0.5">
            <span className="flex items-baseline gap-2">
              <span className={cn('min-w-0 flex-1 break-words text-[0.9375rem] leading-snug text-ink', unread ? 'font-bold' : 'font-semibold')}>{title}{tag && <span className="ml-1.5 text-[0.75rem] font-medium text-muted">{tag}</span>}</span>
              <span className={cn('shrink-0 text-[0.75rem] tnum transition-opacity', onArchive && 'lg:group-hover:opacity-0', unread ? 'font-semibold text-brand-700' : 'text-muted')}>{when}</span>
            </span>
            <span className="mt-0.5 flex items-start gap-2">
              <span className={cn('min-w-0 flex-1 break-words text-[0.8125rem] leading-snug', unread ? 'font-medium text-ink-2' : 'text-muted')} data-inbox-text>{text}</span>
              {count ? <span className="mt-px inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[0.71875rem] font-bold tnum text-white">{count}</span>
                : unread ? <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600" aria-label="New" /> : null}
            </span>
          </span>
        </button>
        {onArchive && (
          <button type="button" onClick={onArchive} aria-label={`Archive · ${title}`} title="Archive" className="absolute right-3 top-2 hidden h-8 w-8 items-center justify-center rounded-full bg-pure text-ink-2 shadow-[0_0_0_1px_var(--color-line)] transition hover:text-ink lg:inline-flex lg:opacity-0 lg:focus-visible:opacity-100 lg:group-hover:opacity-100" data-inbox-archive>
            <Archive className="h-4 w-4" />
          </button>
        )}
      </div>
    </RightMenu>
  )
}

const PRICING_STAGES: string[] = ['request', 'estimating', 'proposal', 'followup']

export function InboxPage() {
  const s = useStore()
  const [q, setQ] = React.useState('')
  const me = meOf(s.role)
  /* a search finds a project by its name, or by anything said in it — the line it found shows under the name; an
     update by its words or its project. It looks in what's archived too */
  const words = q.trim().toLowerCase()
  const all = conversations(s, !!words)
  const updates = words ? noticesFor(s, me) : updatesFor(s)
  const hit = (c: Convo) => {
    if (!words) return { ok: true }
    if (`${c.name} ${c.sub || ''}`.toLowerCase().includes(words)) return { ok: true }
    const m = c.jobId ? [...(s.messages[c.jobId] || [])].reverse().find((x) => !x.deleted && x.text.toLowerCase().includes(words)) : undefined
    return m ? { ok: true, said: `${m.who === me ? 'You' : PEOPLE[m.who]?.short || ''}: ${m.text}` } : { ok: false }
  }
  const updHit = (n: Notice) => !words || `${n.text} ${n.jobId ? s.jobs[n.jobId]?.name || '' : ''}`.toLowerCase().includes(words)
  type Row = { k: 'c'; key: string; c: Convo; t: number } | { k: 'u'; key: string; n: Notice; t: number }
  const rows: Row[] = [
    ...all.map((c) => ({ c, h: hit(c) })).filter((x) => x.h.ok).map((x): Row => ({ k: 'c', key: 'c' + x.c.key, c: x.h.said ? { ...x.c, preview: x.h.said } : x.c, t: x.c.rank })),
    ...updates.map((n, k): Row => ({ k: 'u', key: 'u' + n.id, n, t: noticeTime(n, k) })).filter((r) => r.k === 'u' && updHit(r.n)),
  ].sort((a, b) => b.t - a.t)
  /* what's open beside the list: a conversation or an update — nothing opens by itself (opening one reads it) */
  const [open, setOpen] = React.useState<string | null>(null)
  /* a project nobody has written on yet opens empty, ready for the first message */
  const fresh = (id: string): Convo | null => (s.jobs[id] ? { key: id, jobId: id, name: s.jobs[id].name, sub: s.jobs[id].client, preview: '', when: '', unread: 0, away: false, rank: 0 } : null)
  const picked = open?.startsWith('c') ? open.slice(1) : null
  const pickedUpd = open?.startsWith('u') ? open.slice(1) : null
  const cur = picked ? conversations(s, true).find((c) => c.key === picked) || fresh(picked) : null
  const upd = pickedUpd ? s.notices.find((n) => n.id === pickedUpd) : undefined
  const side = !!upd || !!cur
  const startable = Object.values(s.jobs).filter((j) => (j.stage as string) !== 'lost').sort((a, b) => a.name.localeCompare(b.name))
  /* where you left off, taken before it's marked read — the "New" line goes there */
  const [from, setFrom] = React.useState<Record<string, { n: number }>>({})
  const snap = (c: Convo) => ({ n: c.jobId ? s.seen?.[`${c.jobId}|${me}`]?.n ?? 0 : 0 })
  const openConvo = (c: Convo) => { setFrom((f) => ({ ...f, [c.key]: f[c.key] && picked === c.key ? f[c.key] : snap(c) })); setOpen('c' + c.key) }
  const openUpd = (n: Notice) => { readUpdate(n.id); setOpen('u' + n.id) }
  const unreadN = all.filter((c) => !c.away).reduce((n, c) => n + c.unread, 0) + updatesFor(s).filter((n) => n.unread).length
  const readAll = () => { readUpdate(); all.filter((c) => c.unread).forEach((c) => markRead(c.key, c.jobId)) }
  /* archived: it goes — on a computer the next one opens (going through the inbox one by one); a phone goes back to
     the list */
  const archive = (r: Row) => {
    const i = rows.findIndex((x) => x.key === r.key)
    const next = rows[i + 1] || rows[i - 1]
    if (r.k === 'c') putAway(r.c.key, r.c.jobId, true)
    else archiveUpdate(r.n.id, true)
    if (open === r.key) {
      const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches
      if (wide && next && next.key !== r.key) { if (next.k === 'c') openConvo(next.c); else openUpd(next.n) } else setOpen(null)
    }
  }
  const archivedTag = (r: Row) => (r.k === 'c' ? r.c.away : updAway(s, r.n.id, me)) ? 'Archived' : undefined
  const openRow = rows.find((r) => r.key === open)
  /* one line — a conversation or an update, the same: who (their circle), the project and when, who and what */
  const lineOf = (r: Row) => {
    if (r.k === 'c') {
      const c = r.c
      return (
        <Line face={<WhoFace who={c.who} icon={<MessageCircle />} />} title={c.name} tag={archivedTag(r)} when={c.when} text={c.preview} unread={c.unread > 0} count={c.unread} on={open === r.key}
          onOpen={() => openConvo(c)} onArchive={c.away ? undefined : () => archive(r)} mark={{ 'data-convo': c.key }}
          items={[
            c.unread ? { icon: <MailOpen className="h-4 w-4" />, label: 'Mark as read', onSelect: () => markRead(c.key, c.jobId) } : { icon: <Mail className="h-4 w-4" />, label: 'Mark as unread', onSelect: () => markUnread(c.key, c.jobId) },
            c.away ? null : { icon: <Archive className="h-4 w-4" />, label: 'Archive', onSelect: () => archive(r) },
            c.jobId ? { icon: <Building2 className="h-4 w-4" />, label: 'Open the project', onSelect: () => s.open({ t: 'job', id: c.jobId! }) } : null,
          ]} />
      )
    }
    const n = r.n
    const job = n.jobId ? s.jobs[n.jobId] : undefined
    const v = readNotice(n, job?.name)
    const away = !!archivedTag(r)
    return (
      <Line face={<WhoFace who={v.who} icon={kindIcon(n.text, v.kind)} jobId={job?.id} name={job?.name} />} title={job?.name || 'Cobblestone'} tag={archivedTag(r)} when={whenOf(n)} text={summaryOf(n, v)} unread={n.unread} on={open === r.key}
        onOpen={() => openUpd(n)} onArchive={away ? undefined : () => archive(r)} mark={{ 'data-update': n.id, 'data-update-kind': v.kind }}
        items={[
          n.unread ? { icon: <MailOpen className="h-4 w-4" />, label: 'Mark as read', onSelect: () => readUpdate(n.id) } : { icon: <Mail className="h-4 w-4" />, label: 'Mark as unread', onSelect: () => unreadUpdate(n.id) },
          away ? null : { icon: <Archive className="h-4 w-4" />, label: 'Archive', onSelect: () => archive(r) },
          job ? { icon: <Building2 className="h-4 w-4" />, label: 'Open the project', onSelect: () => s.open({ t: 'job', id: job.id }) } : null,
        ]} />
    )
  }
  return (
    <div className="mx-auto flex w-full max-w-[72rem] min-h-0 flex-col px-7 pb-4 pt-5 max-xl:px-6 max-lg:px-0 max-lg:pb-0 max-lg:pt-0" style={{ height: 'calc(100dvh - var(--app-top, 0px) - var(--inbox-bottom, 0px))' }} data-inbox-frame>
      <div className={cn('grid min-h-0 flex-1 overflow-hidden rounded-[1rem] border border-[#ebe6dd] bg-white shadow-card max-lg:rounded-none max-lg:border-0 max-lg:shadow-none', 'grid-cols-[minmax(0,1fr)] lg:grid-cols-[23rem_minmax(0,1fr)] 2xl:grid-cols-[27rem_minmax(0,1fr)]')}>
        {/* the inbox: everything, one list */}
        <div className={cn('flex min-h-0 min-w-0 flex-col border-r border-line-2 max-lg:border-r-0', side && 'max-lg:hidden')}>
          <div className="flex items-center gap-2 border-b border-line-2 px-4 py-3">
            <h1 className="font-display text-[1.25rem] font-semibold text-ink max-lg:hidden">Inbox</h1>
            <label className="relative ml-auto flex min-w-0 flex-1 items-center lg:max-w-[11.5rem]">
              <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the inbox" title="Finds archived ones too" className="h-9 w-full rounded-full border border-line bg-wash pl-8 pr-3 text-[0.875rem] text-ink outline-none placeholder:text-faint focus:border-brand-300 focus:bg-white" data-inbox-search />
            </label>
            <Menu align="end" width={300} trigger={<button aria-label="New conversation" title="New conversation" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white shadow-btn transition hover:bg-brand-700"><MessageSquarePlus className="h-[1.125rem] w-[1.125rem]" /></button>}>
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
          <div className="scroll-soft min-h-0 flex-1 overflow-y-auto" data-inbox-list>
            {rows.map((r, ri) => {
              /* a day's heading over its first line */
              const g = dayGroup(r.t)
              const head = ri === 0 || dayGroup(rows[ri - 1].t) !== g ? <div key={'h' + g} className="sticky top-0 z-[2] border-b border-line-2 bg-white/95 px-4 pb-1.5 pt-2.5 text-[0.75rem] font-semibold text-muted backdrop-blur" data-inbox-day={g}>{g}</div> : null
              return <React.Fragment key={r.key}>{head}{lineOf(r)}</React.Fragment>
            })}
            {!rows.length && (
              <div className="px-6 py-14 text-center" data-inbox-empty>
                <div className="text-[0.9375rem] font-semibold text-ink">{words ? 'Nothing matches' : 'All caught up'}</div>
                <div className="mx-auto mt-1 max-w-[17rem] text-[0.8125rem] leading-snug text-muted">{words ? 'Not here, and not in what’s archived.' : 'Messages and what your team does land here. What you have to do is on Today.'}</div>
              </div>
            )}
          </div>
        </div>
        {/* the conversation — or the update picked */}
        <div className={cn('flex min-h-0 min-w-0 flex-col', !side && 'max-lg:hidden')}>
          {upd ? (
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
              <div className="max-w-[19rem] text-[0.875rem] leading-snug text-muted">Your conversations, and what your team did that you’d want to know. What you have to do is on Today.</div>
            </div>
          )}
        </div>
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
  const rooms = s.rooms[jobId] || []
  const moved = movedOn([e], rooms)
  const media = e.rooms.flatMap((r) => (r.media || []).map((m) => ({ ...m, room: r.room, day: e.day })))
  const job = s.jobs[jobId]
  return (
    <div data-update-daily={e.id}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3.5">
        <span className="min-w-0 flex-1 text-[0.9375rem] text-ink-2 max-sm:basis-full">{e.workers && e.workers > 1 ? `${e.workers} people on site` : 'On site'}{e.gc ? ' · sent to the GC' : ''}</span>
        <span className="flex shrink-0 items-center gap-2.5 max-sm:w-full"><ProgBar pct={job?.pct ?? 0} className="w-20 max-sm:min-w-0 max-sm:flex-1" /><span className={cn(PROG_WORD, 'text-ink')}>{job?.pct ?? 0}% installed</span></span>
      </div>
      {[...moved.entries()].map(([name, m]) => {
        const r = rooms.find((x) => x.name === name)
        const p = r ? roomPct(r) : 0
        return (
          <div key={name} className="border-t border-line" data-update-room={name}>
            <div className={cn(ROOM_BAND, 'min-h-9 gap-3 px-5 py-1')} style={{ background: ROOM_GRAY }}>
              <b className={cn(ROOM_NAME, 'min-w-0 flex-1 break-words')}>{name}</b>
              {/* the same columns as the walls and floors under it */}
              {r && <><ProgBar pct={p} className="w-24 max-sm:w-14" /><span className={cn(PROG_WORD, 'w-[6rem] whitespace-nowrap')}>{p >= 100 ? 'Done' : `${p}%`}</span></>}
            </div>
            {m.items.map((it) => <MovedLine key={it.surface} jobId={jobId} room={r} it={it} />)}
            {m.notes.map((x, k) => <div key={k} className="border-t border-line-2 px-5 py-2 text-[0.875rem] text-muted">{x}</div>)}
          </div>
        )
      })}
      {(e.note || (e.issues || []).length > 0 || media.length > 0) && (
        <div className="flex flex-col gap-2 border-t border-line px-5 py-3.5">
          {e.note && <p className="text-[0.9375rem] leading-relaxed text-ink-2">{e.note}</p>}
          {(e.issues || []).map((x) => <span key={x} className="inline-flex items-start gap-1.5 text-[0.875rem] font-medium text-bad-600"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{x}</span>)}
          {media.length > 0 && <DayPhotos media={media} />}
        </div>
      )}
      {!moved.size && !e.note && !media.length && <div className="border-t border-line-2 px-5 py-3 text-[0.875rem] text-muted">Nothing marked. The crew was there.</div>}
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
