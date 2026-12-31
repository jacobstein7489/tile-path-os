/* (Dec 23, Jacob: "should we have that each message is a separate chat, or if it's one phone number, it should be
 * everything within the same?") WhatsApp in the Inbox: one chat per phone number, like WhatsApp itself — everything
 * they sent and what we answered from the office's WhatsApp, in order; a voice note in words; under a message, the
 * to-dos it made (tap one: it opens). */
import * as React from 'react'
import { Archive, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Mic, Image as ImageIcon, Video, Send, Copy, ExternalLink } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Menu, MenuItem } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { TODAY, addDays, isoFromLabel, labelFromIso, md } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Notice, PunchItem } from '@/tileos/data/work'
import { noticeDay, noticeTime } from './messages'
import { whoByPhone } from './wain'
import { REAL } from '@/tileos/lib/save'
import { copyText, openWhatsAppTo } from '@/tileos/lib/share'
import { toast } from '@/tileos/lib/pop'
import { AiSpark } from './winhead'
import { formOf, formWords } from '@/lib/waforms'
import { DidCard, DidLine, WaFiles, WaProject, blocksOf, seen } from './wamedia'
import { useGoTo } from './camefrom'
import { asksOf, choicesFor, lost, noJob, placeOne, putInJob, savedIn } from './wafiles'
import { headLine } from '@/lib/chatpage'
import { ProjectChip } from './formkit'
import { loadForms, useFormReady } from './waforms-ui'
import { siteOf as siteManagerOf } from './steps'
import { TOPICS, whoGets, type WaTopic } from '@/lib/wasort'
import { splitPage } from '@/lib/walink'
import { byHand, HAND, onceEach } from '@/lib/wahand'
import { goOwn, ownLink } from './ownwa'
import { askStates, follow, LineButton, linePage, lineState } from './waline'

export type WaChat = { key: string; phone: string; name: string; /** the client they're with */ of?: string; who?: PersonKey; items: Notice[]; last: Notice; unread: number; t: number; away: boolean; /** (Dec 27, lib/wasort) who in the office it's for, and what it's about (the last thing they wrote) */ whose?: PersonKey; topic?: WaTopic }

const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)
export const phoneShown = (p?: string) => { const d = ten(p); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || '' }
const awayKey = (id: string, me: PersonKey) => `u:${id}|${me}`

/** (Dec 27) a bill is only for whoever does the books, and the owners; the books see the bills and nothing else */
export const maySee = (s: Pick<Store, 'role'>, n: Notice, me: PersonKey) => (!n.for || n.for.includes(me)) && (s.role !== 'accounting' || n.kind === 'money')
/** new for this person: a message for someone else in the office isn't (they see it, it doesn't count) */
export const newFor = (n: Notice, me: PersonKey) => !!n.unread && (n.wa?.echo ? !!n.wa.failed && n.wa.by === me : !n.wa?.whose || n.wa.whose === me)
/** every WhatsApp chat this login sees: one per phone number, the newest first */
export function waChats(s: Store, withAway = false): WaChat[] {
  const me = meOf(s.role)
  const by = new Map<string, Notice[]>()
  for (const n of s.notices) {
    if (!n.wa || !maySee(s, n, me)) continue
    const k = ten(n.wa.from) || n.wa.from || 'unknown'
    by.set(k, [...(by.get(k) || []), n])
  }
  const out: WaChat[] = []
  by.forEach((list, key) => {
    /* (Dec 31) what he sent from his own phone with a press here comes back from WhatsApp too: once */
    const items = onceEach(list).sort((a, b) => noticeTime(a, 0) - noticeTime(b, 0))
    /* (Dec 30) what's written on a job goes to our own people's WhatsApp by itself: it's in the chat, but it isn't what's new in it */
    const real = items.filter((n) => !n.wa!.team), last = real[real.length - 1]
    if (!last) return
    const away = items.every((n) => !!s.seen?.[awayKey(n.id, me)]?.away)
    if (away && !withAway) return
    const said = [...items].reverse().find((n) => !n.wa?.echo && n.wa?.name)?.wa?.name
    const who = whoByPhone(s, last.wa!.from, said)
    out.push({ key, phone: phoneShown(last.wa!.from), name: who.name, of: who.of, who: who.key, items, last, unread: items.filter((n) => newFor(n, me)).length, t: noticeTime(last, 0), away, ...(() => { const x = [...items].reverse().find((n) => !n.wa?.echo && n.wa?.whose); return x ? { whose: x.wa!.whose, topic: x.wa!.topic } : {} })() })
  })
  return out.sort((a, b) => b.t - a.t)
}

/** what a message says: its words (a voice note: what it said), else what it is */
export function waWords(n: Notice): string {
  const w = n.wa!
  const words = splitPage((w.heard || w.body || '').trim()).words
  if (words) return words
  const kind = w.type || w.media?.[0]?.type || ''
  return /audio|voice/.test(kind) ? 'A voice note' : /video/.test(kind) ? 'A video' : /image|photo/.test(kind) ? 'A photo' : n.text.replace(/^[^:]{1,60}:\s*/, '').replace(/\s·\s\d+ to-dos? made$/, '') || 'A message'
}

export function readChat(c: WaChat) {
  /* (what's for someone else in the office stays new for them) */
  const me = meOf(useStore.getState().role)
  const ids = new Set(c.items.filter((n) => newFor(n, me) || (n.unread && n.wa?.echo)).map((n) => n.id))
  if (!ids.size) return
  useStore.getState().commit((x) => { x.notices.forEach((n) => { if (ids.has(n.id)) n.unread = false }) })
}
export function unreadChat(c: WaChat) {
  const id = [...c.items].reverse().find((n) => !n.wa?.echo)?.id
  if (id) useStore.getState().commit((x) => { const n = x.notices.find((y) => y.id === id); if (n) n.unread = true })
}
export function archiveChat(c: WaChat, on: boolean) {
  const st = useStore.getState()
  const me = meOf(st.role)
  st.commit((x) => {
    x.seen ||= {}
    for (const n of c.items) {
      if (on) x.seen[awayKey(n.id, me)] = { n: 0, away: 1 }
      else delete x.seen[awayKey(n.id, me)]
      const y = x.notices.find((z) => z.id === n.id)
      if (y && on) y.unread = false
    }
  }, on ? 'Archived' : 'Back in the inbox', { undo: true })
}

/** the buttons on a chat's own line in the Inbox: the same on every one (a phone: round, their sign alone) */
export const CHAT_BTN = 'h-9 rounded-full px-3.5 max-md:h-10 max-md:rounded-full max-md:text-[0.875rem] max-sm:w-10 max-sm:px-0'
/** their circle: someone on the team, else the first letters of their name (or #) */
export function WaFace({ c, size = 40 }: { c: Pick<WaChat, 'who' | 'name'>; size?: number }) {
  if (c.who && PEOPLE[c.who]) return <Avatar who={c.who} size={size} />
  const letters = /^\(?\d/.test(c.name) ? '#' : c.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '#'
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#e2f3e8] font-semibold text-[#1f7a46]" style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }} aria-hidden data-wa-face>{letters}</span>
  )
}

/* ================= (Dec 23, Jacob: "go for it") step 1 of sending: Tile OS writes, someone taps Send =================
 * From the office's WhatsApp number. WhatsApp's rule: words of our own only within a day of their last message to the
 * office — after that, writing first takes an approved message (step 2); till then: Copy, or open WhatsApp with it. */
const DAY = 24 * 60 * 60 * 1000
/** (Dec 29, 10:48, Jacob: "from what number did he get it from?") the office's own WhatsApp number: the one they write to */
export const officePhone = (s: Pick<Store, 'notices'>): string => s.notices.find((n) => n.wa?.us)?.wa?.us || s.notices.find((n) => n.wa && !n.wa.echo && ten(n.wa.to).length === 10)?.wa?.to || ''
/** their last message to the office came in less than a day ago (a little room kept). (Dec 30) WhatsApp goes by hand (lib/wahand): never,
 *  it's the person who sends it, not the office's number by itself */
export function canWrite(s: Store, phone?: string): boolean {
  const d = ten(phone)
  if (!d || byHand(s.rules)) return false
  const last = s.notices.filter((n) => n.wa && !n.wa.echo && ten(n.wa.from) === d).map((n) => Date.parse(n.wa!.at || '')).filter((t) => !isNaN(t)).sort((a, b) => b - a)[0]
  return !!last && Date.now() - last < DAY - 10 * 60 * 1000
}
/** (Dec 27) an answer about a bill stays with the few who see the bill */
function keepsTo(s: Store, phone: string): { for?: PersonKey[]; kind?: Notice['kind'] } {
  const last = s.notices.filter((n) => n.wa && !n.wa.echo && ten(n.wa.from) === ten(phone)).sort((a, b) => Date.parse(b.wa!.at || '') - Date.parse(a.wa!.at || ''))[0]
  return last?.for && last.kind === 'money' ? { for: last.for, kind: 'money' } : {}
}
/** (Dec 29) WhatsApp's own id for it (its reports come by that), and the number it went from */
const sentBy = (r: { id?: string; from?: string }) => ({ ...(r.id ? { sid: r.id } : {}), ...(r.from ? { us: r.from } : {}) })
/** send it from the office's number; sent: in their chat at once, on the right (WhatsApp shows it on the office phone
 *  too). It says why when it can't */
export async function sendFromOffice(phone: string, text: string, o: { /** (Dec 29) someone typed it: his name goes on it, and the job it's about (one number for all of us) */ typed?: boolean; jobId?: string } = {}): Promise<{ ok: boolean; why?: string; window?: boolean }> {
  const st = useStore.getState()
  if (byHand(st.rules)) return { ok: false, why: HAND }
  if (!REAL.waSend) return { ok: false, why: 'Sending from Tile OS works once it’s published.' }
  if (!canWrite(st, phone)) return { ok: false, window: true, why: 'It’s been more than a day since they wrote to the office.' }
  const me = meOf(st.role), talk = o.typed ? st.notices.filter((n) => n.wa && ten(n.wa.from) === ten(phone)).sort((a, b) => Date.parse(b.wa!.at || '') - Date.parse(a.wa!.at || '')) : []
  const about = o.jobId || (o.typed ? talk.find((n) => n.jobId && Date.now() - Date.parse(n.wa!.at || '') < 3 * 3600_000)?.jobId : undefined), last = talk.find((n) => n.wa!.echo && !n.wa!.waiting)
  const head = o.typed ? headLine({ job: about ? st.jobs[about]?.name : '', from: PEOPLE[me]?.short || '', by: me, jobId: about }, last && { by: last.wa!.by, jobId: last.jobId, at: last.wa!.at }) : ''
  const r = await REAL.waSend(phone, head + text).catch(() => ({ ok: false as const, why: 'Couldn’t reach WhatsApp. Try again.' }))
  if (!r.ok) return { ok: false, why: r.why, window: (r as { window?: boolean }).window }
  const id = `wa.out.${Date.now()}`
  st.commit((x) => {
    x.notices.unshift({ id, ...(about ? { jobId: about } : {}), text: `${PEOPLE[me]?.short || 'The office'}: ${text}`, when: 'Just now', kind: 'field', unread: false, ...keepsTo(x, phone), wa: { from: `+1${ten(phone)}`, to: '', body: text, type: 'text', at: new Date().toISOString(), echo: true, done: true, by: me, ...sentBy(r) } } as Notice)
  }, undefined, { undo: false })
  if (!about) placeOne(id)
  follow(r.id)
  return { ok: true }
}
/** (Dec 24) step 2: more than a day since they wrote — the approved "Write first" message goes now (their first name,
 *  the project), and the answer waits on the server: it goes the moment they reply. In the chat: the approved message,
 *  then the answer, "Goes when they reply" */
export async function writeFirst(phone: string, name: string, project: string, text: string): Promise<{ ok: boolean; why?: string; id?: string }> {
  const st = useStore.getState()
  if (byHand(st.rules)) return { ok: false, why: HAND }
  const f = formOf('reply')
  if (!REAL.waSendForm || !f) return { ok: false, why: 'Sending from Tile OS works once it’s published.' }
  const first = (name || '').trim().split(/\s+/)[0] || 'there'
  const params = [/^\(?\d/.test(first) ? 'there' : first, project || 'your project']
  const me = meOf(st.role)
  const by = PEOPLE[me]?.short || 'The office'
  const qid = `wa.q.${Date.now().toString(36)}`
  const r = await REAL.waSendForm(phone, 'reply', params, { id: qid, text: headLine({ job: project, from: by }) + text, name: by, by: me }).catch(() => ({ ok: false as const, why: 'Couldn’t reach WhatsApp. Try again.' }))
  if (!r.ok) return { ok: false, why: r.why }
  const words = formWords(f, params)
  const t0 = Date.now()
  st.commit((x) => {
    x.notices.unshift({ id: qid, text: `${by}: ${text}`, when: 'Just now', kind: 'field', unread: false, wa: { from: `+1${ten(phone)}`, to: '', body: text, type: 'text', at: new Date(t0 + 1).toISOString(), echo: true, done: true, by: me, waiting: true } } as Notice)
    x.notices.unshift({ id: `wa.out.${t0}`, text: `${by}: ${words}`, when: 'Just now', kind: 'field', unread: false, wa: { from: `+1${ten(phone)}`, to: '', body: words, type: 'text', at: new Date(t0).toISOString(), echo: true, done: true, by: me, form: 'reply', ...sentBy(r) } } as Notice)
  }, undefined, { undo: false })
  follow(r.id)
  return { ok: true, id: qid }
}
/** (Dec 26) a page of ours to someone (his PO, a PO to check, can you do this job): our own words with its link when they
 *  wrote in the last day; else the approved message with the page on its button. (Dec 29, 13:07) Neither works: it has to go
 *  from Jacob's own WhatsApp (ownwa). "Please reply to this message" was going in its place, and nobody got the page */
export async function sendPage(o: { phone: string; name: string; project: string; text: string; form: 'po' | 'check' | 'ask' | 'update'; link: string; /** (Dec 29) the job it's about: it's in its chat too */ jobId?: string }): Promise<{ ok: boolean; why?: string; /** it has to go from his own WhatsApp */ own?: boolean }> {
  if (byHand(useStore.getState().rules)) return { ok: false, own: true }
  const a = await sendFromOffice(o.phone, o.text, { jobId: o.jobId })
  if (a.ok) return a
  if (!a.window) return { ...a, own: true }
  const f = formOf(o.form), page = o.link.split('/').pop() || ''
  if (REAL.waSendForm && f && page) {
    const params = [o.name.split(/\s+/)[0] || 'there', o.project]
    const r = await REAL.waSendForm(o.phone, o.form, params, undefined, page).catch(() => ({ ok: false as const, why: '' }))
    if (r.ok) {
      const st = useStore.getState(), me = meOf(st.role), words = formWords(f, params)
      st.commit((x) => { x.notices.unshift({ id: `wa.out.${Date.now()}`, ...(o.jobId ? { jobId: o.jobId } : {}), text: `${PEOPLE[me]?.short || 'The office'}: ${words}`, when: 'Just now', kind: 'field', unread: false, wa: { from: `+1${ten(o.phone)}`, to: '', body: words, type: 'text', at: new Date().toISOString(), echo: true, done: true, by: me, form: o.form, page: o.link, ...sentBy(r) } } as Notice) }, undefined, { undo: false })
      follow(r.id)
      return { ok: true }
    }
  }
  return { ok: false, own: true, why: 'WhatsApp doesn’t let the office’s number write first' }
}
/** the project a chat is about: the newest message read as being about one, what it made, or their job now */
export function chatProject(s: Store, items: Notice[], who?: PersonKey): string {
  const n = [...items].reverse().find((x) => x.jobId && s.jobs[x.jobId])
  if (n) return s.jobs[n.jobId!].name
  const t = [...items].reverse().flatMap((x) => x.wa?.made || []).map((id) => s.tasks.find((y) => y.id === id)).find((y) => !!y?.jobId && !!s.jobs[y.jobId])
  if (t) return s.jobs[t.jobId!].name
  if (who) { const j = Object.values(s.jobs).find((y) => (y.crew === who || (y as { site?: string }).site === who) && ['installation', 'touchups'].includes(y.stage)); if (j) return j.name }
  return ''
}

/** the project a chat is about, itself */
export function chatJob(s: Store, items: Notice[], who?: PersonKey) {
  const name = chatProject(s, items, who)
  return name ? Object.values(s.jobs).find((j) => j.name === name) : undefined
}
/** (Dec 27) who gets each kind of message, as it's set (Settings, WhatsApp) or the usual one */
export function whoseTopic(s: Store, topic: WaTopic, o: { site?: string; from?: string; fromRole?: string } = {}) {
  return whoGets(topic, { team: s.team as { key: string; role?: string; status?: string }[], rules: s.rules.waWho, pay: s.rules.autoWho?.['pay-review'], ...o }) as { to: PersonKey; for?: PersonKey[] } | null
}
/** put in someone else's hands: what they wrote since our last answer (at least their last message) */
export function giveChat(c: WaChat, topic: WaTopic) {
  const st = useStore.getState()
  const job = chatJob(st, c.items, c.who)
  const g = whoseTopic(st, topic, { site: job ? siteManagerOf(st, job) : undefined, from: c.who, fromRole: st.team.find((m) => m.key === c.who)?.role })
  if (!g) return
  const back = [...c.items].reverse()
  const cut = back.findIndex((n) => n.wa?.echo)
  const ids = new Set((cut > 0 ? back.slice(0, cut) : back.filter((n) => !n.wa?.echo).slice(0, 1)).map((n) => n.id))
  st.commit((x) => {
    x.notices.forEach((n) => {
      if (!ids.has(n.id) || !n.wa) return
      n.wa.topic = topic
      n.wa.whose = g.to
      if (g.for) { n.for = g.for; n.kind = 'money' } else if (n.kind === 'money') { delete n.for; n.kind = 'field' }
      if (g.to !== meOf(x.role)) n.unread = true
    })
  }, `${PEOPLE[g.to]?.short || 'They'} ${g.to === meOf(st.role) ? 'have' : 'has'} it now`.replace(/^.* have it now$/, 'It’s yours now'), { undo: true })
}

/** what the office would answer, as the company's AI writes it: short, friendly, plain words — from the chat and what
 *  Tile OS knows about their projects */
export async function draftAnswer(s: Store, c: WaChat): Promise<string> {
  const ai = (REAL as any).ai as undefined | ((p: string, pages: Blob[], signal?: AbortSignal, o?: { fast?: boolean }) => Promise<string>)
  if (!ai) return ''
  /* (Dec 31: "Hi", and the answer told him an installer was on his way to a leak from last week) when each one was said */
  const when = (n: Notice) => { const d = new Date(n.wa!.at || ''); return isNaN(+d) ? '' : `${d.toDateString() === new Date().toDateString() ? 'today' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` }
  /* (Dec 31, 16:57, Jacob: a video about a niche, and the answer was about a leak in an attic nobody mentioned: it was from last week) what was
     said the last days, and only the to-dos made of what they wrote since we answered last, today */
  const t0 = noticeTime(c.last, 0), near = c.items.slice(-14).filter((n, i, l) => t0 - noticeTime(n, 0) < 4 * DAY || i >= l.length - 2)
  const ours = near.map((n) => !!n.wa!.echo).lastIndexOf(true), fresh = near.slice(ours + 1).filter((n) => t0 - noticeTime(n, 0) < DAY / 2)
  const said = near.map((n) => `[${when(n)}] ${n.wa!.echo ? 'Office' : c.name}: ${waWords(n).replace(/\s+/g, ' ').slice(0, 400)}`).join('\n')
  const text = said.toLowerCase()
  const jobs = Object.values(s.jobs).filter((j) => j.stage !== 'complete' && (text.includes(j.name.toLowerCase()) || j.name.toLowerCase().split(/\s+/).some((w) => w.length >= 4 && !/^\d+$/.test(w) && text.includes(w)) || (c.who && (j.crew === c.who || j.site === c.who)))).slice(0, 4)
  const made = fresh.flatMap((n) => n.wa?.made || []).map((id) => s.tasks.find((t) => t.id === id)).filter(Boolean).map((t) => `- ${t!.title} (${t!.state === 'done' ? 'done' : 'open'}${t!.due ? `, ${t!.due}` : ''})`)
  const prompt = [
    'You answer WhatsApp messages for Cobblestone, a tile installation company in New Jersey, as the office. GCs and installers never talk to each other directly: the office passes everything between them.',
    `${c.name} wrote to the office${c.who ? ' (one of our people)' : ''}. The chat, oldest first:`,
    said,
    jobs.length ? `\nTheir projects in Tile OS:\n${jobs.map((j) => `- ${j.name}: ${j.stage}${j.pct != null ? `, ${j.pct}%` : ''}${j.dates?.start ? `, starts ${j.dates.start}` : ''}`).join('\n')}` : '',
    made.length ? `\nWhat they wrote last is on our list already:\n${made.join('\n')}` : '',
    '',
    'Write the office\'s next message to them: short and friendly, plain everyday words, at most two sentences, no emojis. Answer only what they wrote last. What was said on another day is only there so you understand it: don\'t bring it up unless they do. Just a hello: say hello and ask how we can help. Never promise a date or a price Tile OS doesn\'t show, and never say something was done, is being done or someone is on the way unless it says so above: an open to-do isn\'t done, so say we\'re on it and will get back to them. A video or something wrong at a job: thank them, and say in a few words what we got from it and that it’s on our list. When something is unclear, ask one question. Nothing to answer (a thank-you): a short "Thanks!". Answer with the message only.',
  ].filter(Boolean).join('\n')
  const out = await ai(prompt, [], undefined, { fast: true }).catch(() => '')
  return out.trim().replace(/^["“]|["”]$/g, '').slice(0, 600)
}

const dayWord = (iso: string) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, -1) ? 'Yesterday' : md(iso))
const clock = (min?: number) => (min === undefined ? '' : `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')} ${min < 720 ? 'AM' : 'PM'}`)

/** the chat: who on top (Archive; a phone: Back), then every message in order — theirs on the left, ours on the right */
export function WaThread({ c, onBack, onArchive }: { c: WaChat; onBack: () => void; onArchive?: () => void }) {
  const s = useStore()
  const end = React.useRef<HTMLDivElement>(null), box = React.useRef<HTMLDivElement>(null)
  /* at the newest — and still there once its photos and videos have come up (they make it longer) */
  const stay = React.useRef(true)
  const toEnd = () => end.current?.scrollIntoView({ block: 'end' })
  React.useEffect(() => { if (at.current) return; stay.current = true; toEnd() }, [c.key, c.items.length]) // eslint-disable-line react-hooks/exhaustive-deps
  /* (Dec 31) opened from a to-do it made: at that message, marked for a moment */
  const want = useGoTo(), at = React.useRef(''), [mark, setMark] = React.useState('')
  React.useLayoutEffect(() => {
    if (!want.msg || !c.items.some((n) => n.id === want.msg)) return
    const id = want.msg
    at.current = id; stay.current = false; setMark(id); useGoTo.setState({ msg: undefined })
    const show = () => box.current?.querySelector(`[data-wa-msg="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' })
    show(); const a = setTimeout(show, 350), b = setTimeout(() => { setMark(''); at.current = '' }, 4000)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [want.n, c.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const grew = () => { if (stay.current) toEnd() }
  /* (Dec 26) the photos and videos nobody can tell the project of: asked once for the ones sent together */
  const asks = asksOf(s, c.items)
  /* (Dec 29) ours of the last days that WhatsApp hasn't said are read: asked when the chat is opened */
  React.useEffect(() => { void askStates(c.items.filter((n) => n.wa?.sid && Date.now() - Date.parse(n.wa.at || '') < 5 * DAY).slice(-12).map((n) => n.wa!.sid!)) }, [c.key]) // eslint-disable-line react-hooks/exhaustive-deps
  /* a to-do it made, or a touch-up (that one opens its project's touch-ups) */
  const me = meOf(s.role)
  type MadeOne = { id: string; title: string; jobId?: string; open: () => void; /** who does it, and when */ who?: string; when?: string; over?: boolean }
  const nameOf = (k?: string) => (k && PEOPLE[k as PersonKey] ? (k === me ? 'You' : PEOPLE[k as PersonKey].short) : '')
  const taskOf = (id: string): MadeOne | undefined => {
    const t = s.tasks.find((x) => x.id === id)
    if (t) { const iso = isoFromLabel(t.state === 'waiting' ? t.followUp : t.due); return { id, title: t.title, jobId: t.jobId, open: () => s.open({ t: 'task', id }), who: nameOf(t.owner), when: iso ? labelFromIso(iso) : t.due, over: t.state === 'done' } }
    const p = s.punch.find((x) => x.id === id) as { id: string; text?: string; title?: string; jobId?: string } | undefined
    const u = p as PunchItem | undefined
    return p ? { id, title: p.text || p.title || 'Touch-up', jobId: p.jobId, open: () => s.open({ t: 'touchups', jobId: p.jobId } as any), who: nameOf(u?.owner), over: u?.status === 'verified' } : undefined
  }
  /* (Dec 29) words nobody can tell the job of: asked under the last of them */
  const stray = c.items.filter((n) => lost(s, n)), strayAt = stray[stray.length - 1]?.id
  let lastDay = '', lastJob = ''
  /* what it made, a line each: who has it, and when. Finished: it says so */
  const madeLines = (made: MadeOne[], job?: string) => made.map((t) => <DidLine key={t.id} onClick={t.open} over={t.over} right={t.over ? 'Done' : [t.jobId && t.jobId !== job ? s.jobs[t.jobId]?.name : '', t.who, t.when].filter(Boolean).join(' · ')} data-wa-made={t.id}>{t.title}</DidLine>)
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-wa-thread={c.key}>
      <div className="flex shrink-0 items-center gap-2.5 border-b border-line-2 bg-white px-4 py-2.5 max-sm:px-3" data-panelbar>
        <button onClick={onBack} aria-label="Back to the inbox" className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-lg pl-1 pr-2 text-[0.84375rem] font-semibold text-brand-700 transition hover:bg-brand-50 max-sm:-ml-1.5 max-sm:pr-1 lg:hidden"><ChevronLeft className="h-5 w-5 max-sm:h-6 max-sm:w-6" /><span className="max-sm:hidden">Inbox</span></button>
        <WaFace c={c} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[1rem] font-semibold leading-snug text-ink" data-wa-name>{c.name}</span>
          <span className="block text-[0.78125rem] leading-snug text-muted" data-wa-sub>{c.of && <><span className="max-sm:block">{c.of}</span><span className="max-sm:hidden"> · </span></>}{c.name !== c.phone && <span className="whitespace-nowrap">{c.phone}</span>}<span className={cn(c.name !== c.phone && 'max-sm:hidden')}>{c.name !== c.phone ? ' · ' : ''}WhatsApp</span></span>
        </span>
        <WhoFor c={c} />
        {onArchive && <Button className={CHAT_BTN} icon={<Archive />} onClick={onArchive} aria-label="Archive" data-wa-archive><span className="max-sm:hidden">Archive</span></Button>}
      </div>
      <WhoAsk c={c} />
      <div className="scroll-soft min-h-0 flex-1 overflow-y-auto bg-[#f3f0ea] px-4 pt-3 max-sm:px-3" ref={box} data-wa-messages onLoadCapture={grew} onLoadedMetadataCapture={grew}
        onScroll={(e) => { const el = e.currentTarget; stay.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120 }}>
        {blocksOf(s, c.items).map((list) => {
          const n = list[0], d = noticeDay(n)
          const sep = d.iso !== lastDay
          lastDay = d.iso
          const ours = !!n.wa?.echo
          const kind = n.wa?.type || n.wa?.media?.[0]?.type || ''
          const voice = /audio|voice/.test(kind)
          const pics = (n.wa?.media || []).filter((m) => /image|video/.test(m.type || '')).length
          /* what came is shown as it is (a photo, a video, a voice note to play): its name isn't said too */
          const shown = seen(n)
          const said = !shown || !!(n.wa?.heard || n.wa?.body || '').trim()
          /* (Dec 29) a page of ours: a button, the way it is on their phone. And how far the message got */
          const { words: clean, page } = ours ? linePage(n) : { words: '', page: null }, got = lineState(n)
          const job = n.jobId && s.jobs[n.jobId] ? n.jobId : '', other = !!job && job !== lastJob
          if (job) lastJob = job
          const made = (n.wa?.made || []).map(taskOf).filter((x): x is NonNullable<ReturnType<typeof taskOf>> => !!x)
          return (
            <React.Fragment key={n.id}>
              {sep && <div className="my-3 flex justify-center"><span className="rounded-full bg-white/90 px-3 py-1 text-[0.75rem] font-semibold text-muted shadow-sm">{dayWord(d.iso)}</span></div>}
              {/* which job it's about, where it changes: a tap opens that job's chat */}
              {other && <div className="mt-3 flex justify-center"><button type="button" onClick={() => s.open({ t: 'chat', jobId: job })} className="inline-flex min-h-8 items-center gap-0.5 px-2 text-[0.8125rem] font-semibold text-forest-700 hover:underline" data-wa-about={job}>{s.jobs[job].name}<ChevronRight className="h-3.5 w-3.5" /></button></div>}
              <div className={cn('mt-2 flex', ours ? 'justify-end' : 'justify-start')} data-wa-msg={n.id} data-wa-side={ours ? 'ours' : 'theirs'}>
                <div className={cn('flex min-w-0 max-w-[80%] flex-col', ours ? 'items-end' : 'items-start')}>
                  <div className={cn('rounded-2xl px-3 py-1.5 text-left text-[0.9375rem] leading-snug shadow-[0_0.0625rem_0.0625rem_rgba(28,26,22,.08)]', ours ? (n.wa?.waiting ? 'rounded-br-md border border-dashed border-brand-300 bg-brand-50 text-ink' : 'rounded-br-md bg-brand-600 text-white') : 'rounded-bl-md bg-white text-ink', n.unread && !ours && 'ring-2 ring-brand-200', mark === n.id && 'ring-2 ring-brand-400')} data-wa-waiting={n.wa?.waiting ? '1' : undefined}>
                    {ours && n.wa?.by && n.wa.by !== me && PEOPLE[n.wa.by as PersonKey] && <div className={cn('mb-0.5 text-[0.75rem] font-semibold', n.wa?.waiting ? 'text-brand-700' : 'text-white/80')} data-wa-by>{PEOPLE[n.wa.by as PersonKey].short}</div>}
                    {shown && <WaFiles list={list} name={c.name} ours={ours} />}
                    {!shown && (voice || pics > 0) && (
                      <div className={cn('mb-0.5 inline-flex items-center gap-1 text-[0.75rem] font-semibold', ours ? 'text-white/80' : 'text-muted')} data-wa-kind={voice ? 'voice' : 'media'}>
                        {voice ? <><Mic className="h-3.5 w-3.5" />Voice note</> : /video/.test(kind) ? <><Video className="h-3.5 w-3.5" />{pics > 1 ? `${pics} videos` : 'A video'}</> : <><ImageIcon className="h-3.5 w-3.5" />{pics > 1 ? `${pics} photos` : 'A photo'}</>}
                      </div>
                    )}
                    {n.wa?.form && <div className="mb-0.5 text-[0.75rem] font-semibold text-white/80" data-wa-form-msg>Approved message</div>}
                    {said && <div className="whitespace-pre-wrap break-words" data-wa-words>{page ? clean : waWords(n)}</div>}
                    <div className={cn('mt-0.5 text-right text-[0.75rem] tnum', n.wa?.waiting ? 'text-brand-700' : ours ? 'text-white/80' : 'text-faint')} data-wa-time data-wa-state={n.wa?.state}>{n.wa?.waiting ? got : [clock(noticeDay(list[list.length - 1]).min), got].filter(Boolean).join(' · ')}</div>
                    {page && <LineButton n={n} page={page} ours={ours} />}
                  </div>
                  {shown ? <WaProject list={list} ask={asks.get(list[list.length - 1].id)} ours={ours} more={madeLines(made, savedIn(s, n) || job)} /> : made.length > 0 && <DidCard>{madeLines(made, job)}</DidCard>}
                  {n.id === strayAt && <WhichJob list={stray} />}
                  {n.wa?.failed && <Failed n={n} />}
                  {(n.wa?.tell || []).map((x, i) => <TellCard key={i} n={n} i={i} x={x} />)}
                </div>
              </div>
            </React.Fragment>
          )
        })}
        <div ref={end} className="h-3" />
      </div>
      <WaReply c={c} />
    </div>
  )
}

/** (Dec 30) sent by hand from here (lib/wahand): it's in his chat too, so what was said to him is all in one place */
function keepMine(phone: string, text: string, jobId?: string) {
  const s0 = useStore.getState(), me = meOf(s0.role)
  s0.commit((x) => { x.notices.unshift({ id: `wa.out.${Date.now()}`, ...(jobId ? { jobId } : {}), text: `${PEOPLE[me]?.short || 'The office'}: ${text}`, when: 'Just now', kind: 'field', unread: false, ...keepsTo(x, phone), wa: { from: `+1${ten(phone)}`, to: '', body: text, type: 'text', at: new Date().toISOString(), echo: true, done: true, by: me } } as Notice) }, undefined, { undo: false })
}
/** it didn't go: why, and once more. One about a PO is sent again from the PO */
function Failed({ n }: { n: Notice }) {
  const s = useStore()
  const [busy, setBusy] = React.useState(false)
  const hand = byHand(s.rules), w = n.wa!, page = linePage(n).page, po = page && (page.kind === 'po' || page.kind === 'check') ? s.ipos.find((p) => p.id === page.id) : undefined
  const again = async () => { if (po) { s.open({ t: 'ipo', id: po.id }); return } setBusy(true); const r = await sendFromOffice(w.from, w.body || ''); setBusy(false); if (!r.ok) toast(r.why || 'Couldn’t send. Try again.') }
  return (
    <div className="mt-1 px-1 text-right text-[0.8125rem] leading-snug text-bad-600" data-wa-failed>
      It didn’t go. {w.failed}{(po || (!w.form && canWrite(s, w.from))) && <button type="button" onClick={again} disabled={busy} className="ml-2 min-h-8 font-semibold text-brand-700 hover:underline disabled:opacity-50" data-wa-again>{po ? `Open ${po.id}` : 'Send it again'}</button>}
      {hand && !po && !w.form && !!w.body && <a href={ownLink({ phone: w.from, text: w.body })} target="_blank" rel="noopener" className="ml-2 inline-flex min-h-8 items-center font-semibold text-brand-700 hover:underline" data-wa-again>Send it again</a>}
    </div>
  )
}

/** (Dec 27) who in the office it's for: on top of the chat. Tap: give it to someone else */
function WhoFor({ c }: { c: WaChat }) {
  const s = useStore()
  const me = meOf(s.role)
  if (!c.whose || !PEOPLE[c.whose] || s.role === 'accounting') return null
  const job = chatJob(s, c.items, c.who)
  const to = (t: WaTopic) => whoseTopic(s, t, { site: job ? siteManagerOf(s, job) : undefined, from: c.who, fromRole: s.team.find((m) => m.key === c.who)?.role })?.to
  return (
    <Menu align="end" width={270} trigger={
      <button type="button" aria-label={`For ${PEOPLE[c.whose].short}. Change`} title={c.whose === me ? 'For you' : `For ${PEOPLE[c.whose].short}`} className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-wash px-2 transition hover:bg-wash-2" data-wa-whose={c.whose} data-wa-topic={c.topic}>
        <Avatar who={c.whose} size={22} /><ChevronDown className="h-4 w-4 text-faint" />
      </button>
    }>
      {TOPICS.map((t) => { const k = to(t.key); return k && PEOPLE[k] ? <MenuItem key={t.key} icon={<Avatar who={k} size={22} />} checked={c.topic === t.key} hint={k === me ? 'You' : PEOPLE[k].short} onSelect={() => giveChat(c, t.key)} data-wa-give={t.key}>{t.label}</MenuItem> : null })}
    </Menu>
  )
}

/** nobody could tell what it's about: asked once, one tap */
function WhoAsk({ c }: { c: WaChat }) {
  const s = useStore()
  if (c.topic !== 'unsure' || s.role === 'accounting') return null
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-2 bg-white px-4 py-2.5" data-wa-ask>
      <span className="text-[0.9375rem] font-semibold text-ink">What is it about?</span>
      <span className="flex gap-1.5">{([['job', 'The job'], ['money', 'A bill'], ['price', 'A price']] as const).map(([k, l]) => <button key={k} type="button" onClick={() => giveChat(c, k)} className="inline-flex h-9 items-center rounded-full bg-wash px-3.5 text-[0.875rem] font-semibold text-ink transition hover:bg-wash-2" data-wa-ask-pick={k}>{l}</button>)}</span>
    </div>
  )
}

/** (Dec 29) which job these words are about: the ones he's on, one tap, and they're in its chat */
function WhichJob({ list }: { list: Notice[] }) {
  const s = useStore(), among = choicesFor(s, list[list.length - 1]).slice(0, 4), LINE = 'flex min-h-11 w-full items-center border-t border-line-2 px-3.5 py-2 text-left text-[0.9375rem] transition hover:bg-wash'
  return (
    <div className="mt-1.5 w-[18rem] max-w-full overflow-hidden rounded-2xl bg-pure text-left shadow-[0_0_0_1px_rgba(31,28,22,.08)]" data-wa-lost={list.length}>
      <div className="px-3.5 pb-2.5 pt-3 text-[0.9375rem] font-semibold text-ink">Which job is it about?</div>
      {among.map((id) => <button key={id} type="button" onClick={() => putInJob(list, id)} className={cn(LINE, 'font-medium text-brand-700')} data-wa-lost-job={id}>{s.jobs[id].name}</button>)}
      <ProjectChip value="" onChange={(id) => id && putInJob(list, id)} placeholder="Another job" row={cn(LINE, 'text-ink-2')} />
      <button type="button" onClick={() => noJob(list)} className={cn(LINE, 'text-muted')} data-wa-lost-none>Not about a job</button>
    </div>
  )
}

/* the buttons of the answer box: one look (round, 44px high) */
const BTN = 'inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[0.9375rem] font-semibold transition disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4'
/** what's in the box, by chat. `mine`: he typed in it, so it's his. `of`: what it answers; something new from them, and one nobody touched is
 *  written again */
type Draft = { text: string; mine?: boolean; of?: string }
const drafts = new Map<string, Draft>()
const whatOf = (c: WaChat) => { const w = c.last.wa; return [c.last.id, (w?.heard || '').length, w?.made?.length || 0, w?.done ? 1 : 0].join('|') }
/** a video or a voice note whose words aren't here yet: nothing to answer for a moment */
const notYet = (c: WaChat) => { const w = c.last.wa; return !!w && !w.done && !w.heard && /audio|voice|video/.test(w.type || w.media?.[0]?.type || '') && Date.now() - Date.parse(w.at || '') < 4 * 60_000 }
/** (Dec 23) the answer, at the bottom of the chat: Tile OS writes it (their last message is theirs), you change what you want and send
 *  it, from the office's number. More than a day since they wrote: WhatsApp with it, or Copy
 *  (Dec 29, 16:57, Jacob: "the second it becomes a multi-step process, it defeats the purpose") one box, to him and nobody else. It
 *  used to ask who else on the job should get it too */
function WaReply({ c }: { c: WaChat }) {
  const s = useStore()
  const ai = !!(REAL as any).ai
  const [text, setText] = React.useState(drafts.get(c.key)?.text || ''), [his, setHis] = React.useState(!!drafts.get(c.key)?.mine), what = whatOf(c)
  const [busy, setBusy] = React.useState<'' | 'draft' | 'send'>('')
  const [why, setWhy] = React.useState('')
  const area = React.useRef<HTMLTextAreaElement>(null)
  /* (Dec 30) WhatsApp goes by hand (lib/wahand): the arrow opens his chat with it written */
  const hand = byHand(s.rules), open = canWrite(s, c.phone), ready = useFormReady('reply') && !hand, us = hand ? '' : officePhone(s), touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  React.useEffect(() => { if (!open && !hand) void loadForms() }, [open, hand])
  React.useLayoutEffect(() => { const el = area.current; if (!el) return; el.style.height = '0px'; el.style.height = `${Math.min(168, el.scrollHeight)}px` }, [text, busy])
  const put = (v: string, mine = true) => { setText(v); setHis(mine); drafts.set(c.key, { text: v, mine, of: what }) }
  const write = async () => {
    setBusy('draft')
    const key = c.key, d = await draftAnswer(useStore.getState(), c).catch(() => '')
    if (live.current !== key) { if (d && !drafts.get(key)?.mine) drafts.set(key, { text: d, of: what }); return }
    setBusy('')
    if (d) put(d, false)
  }
  const live = React.useRef(c.key)
  live.current = c.key
  React.useEffect(() => {
    let d = drafts.get(c.key)
    /* answered since (from his phone, or by somebody else): one nobody touched is over */
    if (d && !d.mine && c.last.wa?.echo) { drafts.delete(c.key); d = undefined }
    setText(d?.text || ''); setHis(!!d?.mine)
    setWhy('')
    if (ai && !c.last.wa?.echo && !notYet(c) && (!d || (d.of !== what && !(d.mine && d.text.trim())))) void write()
  }, [c.key, what]) // eslint-disable-line react-hooks/exhaustive-deps
  /* (more than a day, and Meta approved our message to write first: that one goes, and his answer brings this one) */
  const send = async () => {
    const t = text.trim()
    if (!t || (!open && !ready)) return
    setBusy('send')
    const r = open ? await sendFromOffice(c.phone, t, { typed: true }) : await writeFirst(c.phone, c.name, chatProject(useStore.getState(), c.items, c.who), t)
    setBusy('')
    if (r.ok) { setText(''); drafts.delete(c.key); setWhy('') } else setWhy(r.why || 'Couldn’t send. Try again.')
  }
  const ROUND = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition disabled:opacity-40 max-sm:h-11 max-sm:w-11'
  const went = () => { const t = text.trim(); setTimeout(() => { keepMine(c.phone, t, chatJob(useStore.getState(), c.items, c.who)?.id); setText(''); drafts.delete(c.key); setWhy('') }, 0) }
  return (
    <div className="shrink-0 border-t border-line-2 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] pt-3 max-sm:px-2.5 max-sm:pt-2" data-wa-reply={hand ? 'hand' : open ? 'open' : 'closed'}>
      {!open && !hand && <p className="mb-2 px-1 text-[0.8125rem] leading-snug text-muted" data-wa-closed>{ready ? 'More than a day since they wrote. Ours to write first goes now, and this one the moment they answer.' : 'More than a day since they wrote, so WhatsApp only lets this go from your own phone.'}</p>}
      {why && <p className="mb-2 px-1 text-[0.8125rem] leading-snug text-bad-600" data-wa-why>{why}</p>}
      {/* (Dec 31, 16:57, Jacob: "Is it going to respond automatically or not? I see this pops up automatically") */}
      {ai && !his && !!text.trim() && !busy && <p className="mb-2 px-1 text-[0.8125rem] leading-snug text-muted" data-wa-wrote>Tile OS wrote this. It goes only when you press send.</p>}
      <div className="flex items-end gap-1 rounded-[1.5rem] border border-line bg-pure p-1 transition-colors focus-within:border-brand-300">
        {ai && <button type="button" onClick={write} disabled={!!busy} aria-label="Write it for me" title="Write it for me" className={cn(ROUND, 'text-ink hover:bg-wash-2')} data-wa-draft><AiSpark className="h-5 w-5" label="" /></button>}
        <textarea ref={area} value={busy === 'draft' ? '' : text} rows={1} placeholder={busy === 'draft' ? 'Writing an answer' : us ? `From ${phoneShown(us)}` : 'Write an answer'} disabled={busy === 'draft'} aria-label={`Answer ${c.name}`}
          onChange={(e) => put(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !touch && !e.nativeEvent.isComposing && (open || ready || hand)) { e.preventDefault(); if (!hand) void send(); else if (text.trim()) { goOwn({ name: c.name, phone: c.phone, text: text.trim() }); went() } } }}
          className={cn('scroll-soft min-h-10 min-w-0 flex-1 resize-none bg-transparent px-2 py-[0.5625rem] text-[0.9375rem] leading-snug text-ink outline-none placeholder:text-muted max-sm:min-h-11 max-sm:py-2.5 max-sm:text-[1rem]', !ai && 'pl-3')} data-wa-text />
        {hand
          ? (text.trim() && busy !== 'draft'
            ? <a href={ownLink({ phone: c.phone, text: text.trim() })} target="_blank" rel="noopener" onClick={went} aria-label={`Send to ${c.name} on WhatsApp`} title="His WhatsApp opens with this written" className={cn(ROUND, 'bg-brand-600 text-white hover:bg-brand-700')} data-wa-hand><ArrowUp className="h-5 w-5" strokeWidth={2.5} /></a>
            : <button type="button" disabled aria-label="Send" className={cn(ROUND, 'bg-brand-600 text-white')} data-wa-hand><ArrowUp className="h-5 w-5" strokeWidth={2.5} /></button>)
          : open || ready
          ? <button type="button" onClick={() => void send()} disabled={!text.trim() || !!busy} aria-label="Send" className={cn(ROUND, 'bg-brand-600 text-white hover:bg-brand-700')} {...(open ? { 'data-wa-send': '' } : { 'data-wa-send-first': '' })}><ArrowUp className="h-5 w-5" strokeWidth={2.5} /></button>
          : (
            <>
              <button type="button" onClick={() => copyText(text)} disabled={!text.trim()} className={cn(ROUND, 'text-ink hover:bg-wash-2')} aria-label="Copy" title="Copy" data-wa-copy><Copy className="h-[1.125rem] w-[1.125rem]" /></button>
              <button type="button" onClick={() => openWhatsAppTo(c.phone, text)} disabled={!text.trim()} className={cn(BTN, 'h-10 bg-brand-600 text-white hover:bg-brand-700 max-sm:h-11')} data-wa-open>Open WhatsApp</button>
            </>
          )}
      </div>
    </div>
  )
}

/** (Dec 23) under a message: what someone else should hear about it (the installer, the GC) — the office passes it on,
 *  they never talk directly. Tap Send: from the office's number (in their chat too). More than a day since they wrote:
 *  Copy, or WhatsApp with it */
function TellCard({ n, i, x }: { n: Notice; i: number; x: NonNullable<NonNullable<Notice['wa']>['tell']>[number] }) {
  const s = useStore()
  const [busy, setBusy] = React.useState(false)
  const [why, setWhy] = React.useState('')
  const hand = byHand(s.rules), open = !!x.phone && canWrite(s, x.phone)
  const ready = useFormReady('reply') && !hand
  React.useEffect(() => { if (!open && !hand) void loadForms() }, [open, hand])
  const went = () => setTimeout(() => { useStore.getState().commit((st) => { const y = st.notices.find((z) => z.id === n.id)?.wa?.tell?.[i]; if (y) y.sent = new Date().toISOString() }, undefined, { undo: false }); keepMine(x.phone!, x.text, n.jobId) }, 0)
  /* (Dec 24) sent after an approved message: it goes once they reply */
  const waiting = !!x.q && !!s.notices.find((m) => m.id === x.q)?.wa?.waiting
  const sendFirst = async () => {
    if (!x.phone) return
    setBusy(true)
    const r = await writeFirst(x.phone, x.name, n.jobId && s.jobs[n.jobId] ? s.jobs[n.jobId].name : '', x.text)
    setBusy(false)
    if (r.ok) {
      useStore.getState().commit((st) => { const y = st.notices.find((z) => z.id === n.id)?.wa?.tell?.[i]; if (y) { y.sent = new Date().toISOString(); y.q = r.id } }, undefined, { undo: false })
      toast(`Sent to ${x.name}`, { description: 'Your message goes when they reply.' })
    } else setWhy(r.why || 'Couldn’t send. Try again.')
  }
  const send = async () => {
    if (!x.phone) return
    setBusy(true)
    const r = await sendFromOffice(x.phone, x.text, { typed: true, jobId: n.jobId })
    setBusy(false)
    if (r.ok) {
      useStore.getState().commit((st) => { const y = st.notices.find((z) => z.id === n.id)?.wa?.tell?.[i]; if (y) y.sent = new Date().toISOString() }, undefined, { undo: false })
      toast(`Sent to ${x.name}`)
    } else setWhy(r.why || 'Couldn’t send. Try again.')
  }
  return (
    <div className="mt-1.5 w-full max-w-[22rem] rounded-2xl bg-white px-3 py-2.5 text-left shadow-[0_0_0_1px_rgba(31,28,22,.07),0_1px_2px_rgba(31,28,22,.06)]" data-wa-tell={x.to} data-wa-tell-sent={x.sent ? '1' : '0'}>
      <div className="text-[0.75rem] font-semibold text-muted">{waiting ? `Goes to ${x.name} when they reply` : x.sent ? `Sent to ${x.name}` : `For ${x.name}`}</div>
      <div className="mt-0.5 whitespace-pre-wrap break-words text-[0.9375rem] leading-snug text-ink" data-wa-tell-text>{x.text}</div>
      {why && <div className="mt-1 text-[0.8125rem] text-bad-600">{why}</div>}
      {!x.sent && (
        <div className="mt-2 flex gap-2">
          {hand && x.phone
            ? <a href={ownLink({ phone: x.phone, text: x.text })} target="_blank" rel="noopener" onClick={went} className={cn(BTN, 'h-9 bg-brand-600 px-3.5 text-[0.875rem] text-white hover:bg-brand-700')} data-wa-tell-hand><Send />Send to {x.name.split(' ')[0]}</a>
            : open || (ready && x.phone)
            ? <button type="button" onClick={open ? send : sendFirst} disabled={busy} className={cn(BTN, 'h-9 bg-brand-600 px-3.5 text-[0.875rem] text-white hover:bg-brand-700')} data-wa-tell-send><Send />Send to {x.name.split(' ')[0]}</button>
            : (
              <>
                <button type="button" onClick={() => copyText(x.text)} className={cn(BTN, 'h-9 bg-wash px-3.5 text-[0.875rem] text-ink hover:bg-wash-2')} data-wa-tell-copy><Copy />Copy</button>
                {x.phone && <button type="button" onClick={() => openWhatsAppTo(x.phone, x.text)} className={cn(BTN, 'h-9 bg-brand-600 px-3.5 text-[0.875rem] text-white hover:bg-brand-700')} data-wa-tell-open><ExternalLink />WhatsApp</button>}
              </>
            )}
        </div>
      )}
    </div>
  )
}

