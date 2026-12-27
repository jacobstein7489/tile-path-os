/* (Dec 23, Jacob: "should we have that each message is a separate chat, or if it's one phone number, it should be
 * everything within the same?") WhatsApp in the Inbox: one chat per phone number, like WhatsApp itself — everything
 * they sent and what we answered from the office's WhatsApp, in order; a voice note in words; under a message, the
 * to-dos it made (tap one: it opens). */
import * as React from 'react'
import { Archive, ChevronLeft, Mic, Image as ImageIcon, Video, ListChecks, Send, Copy, ExternalLink } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { TODAY, addDays, md } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Notice } from '@/tileos/data/work'
import { noticeDay, noticeTime } from './messages'
import { whoByPhone } from './wain'
import { REAL } from '@/tileos/lib/save'
import { copyText, openWhatsAppTo } from '@/tileos/lib/share'
import { toast } from '@/tileos/lib/pop'
import { AiSpark } from './winhead'
import { formOf, formWords } from '@/lib/waforms'
import { WaFiles, WaProject, blocksOf, seen } from './wamedia'
import { asksOf } from './wafiles'
import { loadForms, useFormReady } from './waforms-ui'

export type WaChat = { key: string; phone: string; name: string; /** the client they're with */ of?: string; who?: PersonKey; items: Notice[]; last: Notice; unread: number; t: number; away: boolean }

const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)
export const phoneShown = (p?: string) => { const d = ten(p); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : p || '' }
const awayKey = (id: string, me: PersonKey) => `u:${id}|${me}`

/** every WhatsApp chat this login sees: one per phone number, the newest first */
export function waChats(s: Store, withAway = false): WaChat[] {
  const me = meOf(s.role)
  const by = new Map<string, Notice[]>()
  for (const n of s.notices) {
    if (!n.wa || (n.for && !n.for.includes(me))) continue
    const k = ten(n.wa.from) || n.wa.from || 'unknown'
    by.set(k, [...(by.get(k) || []), n])
  }
  const out: WaChat[] = []
  by.forEach((list, key) => {
    const items = [...list].sort((a, b) => noticeTime(a, 0) - noticeTime(b, 0))
    const last = items[items.length - 1]
    const away = items.every((n) => !!s.seen?.[awayKey(n.id, me)]?.away)
    if (away && !withAway) return
    const said = [...items].reverse().find((n) => !n.wa?.echo && n.wa?.name)?.wa?.name
    const who = whoByPhone(s, last.wa!.from, said)
    out.push({ key, phone: phoneShown(last.wa!.from), name: who.name, of: who.of, who: who.key, items, last, unread: items.filter((n) => n.unread && !n.wa?.echo).length, t: noticeTime(last, 0), away })
  })
  return out.sort((a, b) => b.t - a.t)
}

/** what a message says: its words (a voice note: what it said), else what it is */
export function waWords(n: Notice): string {
  const w = n.wa!
  const words = (w.heard || w.body || '').trim()
  if (words) return words
  const kind = w.type || w.media?.[0]?.type || ''
  return /audio|voice/.test(kind) ? 'A voice note' : /video/.test(kind) ? 'A video' : /image|photo/.test(kind) ? 'A photo' : n.text.replace(/^[^:]{1,60}:\s*/, '').replace(/\s·\s\d+ to-dos? made$/, '') || 'A message'
}

export function readChat(c: WaChat) {
  const ids = new Set(c.items.filter((n) => n.unread).map((n) => n.id))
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
/** their last message to the office came in less than a day ago (a little room kept) */
export function canWrite(s: Store, phone?: string): boolean {
  const d = ten(phone)
  if (!d) return false
  const last = s.notices.filter((n) => n.wa && !n.wa.echo && ten(n.wa.from) === d).map((n) => Date.parse(n.wa!.at || '')).filter((t) => !isNaN(t)).sort((a, b) => b - a)[0]
  return !!last && Date.now() - last < DAY - 10 * 60 * 1000
}
/** send it from the office's number; sent: in their chat at once, on the right (WhatsApp shows it on the office phone
 *  too). It says why when it can't */
export async function sendFromOffice(phone: string, text: string): Promise<{ ok: boolean; why?: string; window?: boolean }> {
  const st = useStore.getState()
  if (!REAL.waSend) return { ok: false, why: 'Sending from Tile OS works once it’s published.' }
  if (!canWrite(st, phone)) return { ok: false, window: true, why: 'It’s been more than a day since they wrote to the office.' }
  const r = await REAL.waSend(phone, text).catch(() => ({ ok: false as const, why: 'Couldn’t reach WhatsApp. Try again.' }))
  if (!r.ok) return { ok: false, why: r.why, window: (r as { window?: boolean }).window }
  const me = meOf(st.role)
  st.commit((x) => {
    x.notices.unshift({ id: `wa.out.${Date.now()}`, text: `${PEOPLE[me]?.short || 'The office'}: ${text}`, when: 'Just now', kind: 'field', unread: false, for: undefined, wa: { from: `+1${ten(phone)}`, to: '', body: text, type: 'text', at: new Date().toISOString(), echo: true, done: true, by: me } } as Notice)
  }, undefined, { undo: false })
  return { ok: true }
}
/** (Dec 24) step 2: more than a day since they wrote — the approved "Write first" message goes now (their first name,
 *  the project), and the answer waits on the server: it goes the moment they reply. In the chat: the approved message,
 *  then the answer, "Goes when they reply" */
export async function writeFirst(phone: string, name: string, project: string, text: string): Promise<{ ok: boolean; why?: string; id?: string }> {
  const st = useStore.getState()
  const f = formOf('reply')
  if (!REAL.waSendForm || !f) return { ok: false, why: 'Sending from Tile OS works once it’s published.' }
  const first = (name || '').trim().split(/\s+/)[0] || 'there'
  const params = [/^\(?\d/.test(first) ? 'there' : first, project || 'your project']
  const me = meOf(st.role)
  const by = PEOPLE[me]?.short || 'The office'
  const qid = `wa.q.${Date.now().toString(36)}`
  const r = await REAL.waSendForm(phone, 'reply', params, { id: qid, text, name: by, by: me }).catch(() => ({ ok: false as const, why: 'Couldn’t reach WhatsApp. Try again.' }))
  if (!r.ok) return { ok: false, why: r.why }
  const words = formWords(f, params)
  const t0 = Date.now()
  st.commit((x) => {
    x.notices.unshift({ id: qid, text: `${by}: ${text}`, when: 'Just now', kind: 'field', unread: false, wa: { from: `+1${ten(phone)}`, to: '', body: text, type: 'text', at: new Date(t0 + 1).toISOString(), echo: true, done: true, by: me, waiting: true } } as Notice)
    x.notices.unshift({ id: `wa.out.${t0}`, text: `${by}: ${words}`, when: 'Just now', kind: 'field', unread: false, wa: { from: `+1${ten(phone)}`, to: '', body: words, type: 'text', at: new Date(t0).toISOString(), echo: true, done: true, by: me, form: 'reply' } } as Notice)
  }, undefined, { undo: false })
  return { ok: true, id: qid }
}
/** (Dec 26) a page of ours to someone (his PO, a PO to check, can you do this job): our own words with its link when they
 *  wrote in the last day; else the approved message with the page on its button; not approved yet: "please reply", and
 *  ours goes when they do (later) */
export async function sendPage(o: { phone: string; name: string; project: string; text: string; form: 'po' | 'check' | 'ask' | 'update'; link: string }): Promise<{ ok: boolean; why?: string; later?: boolean }> {
  const a = await sendFromOffice(o.phone, o.text)
  if (a.ok || !a.window) return a
  const f = formOf(o.form), page = o.link.split('/').pop() || ''
  if (REAL.waSendForm && f && page) {
    const params = [o.name.split(/\s+/)[0] || 'there', o.project]
    const r = await REAL.waSendForm(o.phone, o.form, params, undefined, page).catch(() => ({ ok: false as const, why: '' }))
    if (r.ok) {
      const st = useStore.getState(), me = meOf(st.role), words = formWords(f, params)
      st.commit((x) => { x.notices.unshift({ id: `wa.out.${Date.now()}`, text: `${PEOPLE[me]?.short || 'The office'}: ${words}`, when: 'Just now', kind: 'field', unread: false, wa: { from: `+1${ten(o.phone)}`, to: '', body: words, type: 'text', at: new Date().toISOString(), echo: true, done: true, by: me, form: o.form } } as Notice) }, undefined, { undo: false })
      return { ok: true }
    }
  }
  const w = await writeFirst(o.phone, o.name, o.project, o.text)
  return w.ok ? { ok: true, later: true } : { ok: false, why: w.why }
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

/** what the office would answer, as the company's AI writes it: short, friendly, plain words — from the chat and what
 *  Tile OS knows about their projects */
export async function draftAnswer(s: Store, c: WaChat): Promise<string> {
  const ai = (REAL as any).ai as undefined | ((p: string, pages: Blob[], signal?: AbortSignal, o?: { fast?: boolean }) => Promise<string>)
  if (!ai) return ''
  const said = c.items.slice(-14).map((n) => `${n.wa!.echo ? 'Office' : c.name}: ${waWords(n).replace(/\s+/g, ' ').slice(0, 400)}`).join('\n')
  const text = said.toLowerCase()
  const jobs = Object.values(s.jobs).filter((j) => j.stage !== 'complete' && (text.includes(j.name.toLowerCase()) || j.name.toLowerCase().split(/\s+/).some((w) => w.length >= 4 && !/^\d+$/.test(w) && text.includes(w)) || (c.who && (j.crew === c.who || j.site === c.who)))).slice(0, 4)
  const made = c.items.flatMap((n) => n.wa?.made || []).map((id) => s.tasks.find((t) => t.id === id)).filter(Boolean).map((t) => `- ${t!.title} (${t!.state === 'done' ? 'done' : 'open'}${t!.due ? `, ${t!.due}` : ''})`)
  const prompt = [
    'You answer WhatsApp messages for Cobblestone, a tile installation company in New Jersey, as the office. GCs and installers never talk to each other directly: the office passes everything between them.',
    `${c.name} wrote to the office${c.who ? ' (one of our people)' : ''}. The chat, oldest first:`,
    said,
    jobs.length ? `\nTheir projects in Tile OS:\n${jobs.map((j) => `- ${j.name}: ${j.stage}${j.pct != null ? `, ${j.pct}%` : ''}${j.dates?.start ? `, starts ${j.dates.start}` : ''}`).join('\n')}` : '',
    made.length ? `\nTo-dos Tile OS made from their messages:\n${made.join('\n')}` : '',
    '',
    'Write the office\'s next message to them: short and friendly, plain everyday words, at most two sentences, no emojis. Never promise a date or a price Tile OS doesn\'t show; when something is unclear, ask one question. Nothing to answer (a thank-you): a short "Thanks!". Answer with the message only.',
  ].filter(Boolean).join('\n')
  const out = await ai(prompt, [], undefined, { fast: true }).catch(() => '')
  return out.trim().replace(/^["“]|["”]$/g, '').slice(0, 600)
}

const dayWord = (iso: string) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, -1) ? 'Yesterday' : md(iso))
const clock = (min?: number) => (min === undefined ? '' : `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')} ${min < 720 ? 'AM' : 'PM'}`)

/** the chat: who on top (Archive; a phone: Back), then every message in order — theirs on the left, ours on the right */
export function WaThread({ c, onBack, onArchive }: { c: WaChat; onBack: () => void; onArchive?: () => void }) {
  const s = useStore()
  const end = React.useRef<HTMLDivElement>(null)
  /* at the newest — and still there once its photos and videos have come up (they make it longer) */
  const stay = React.useRef(true)
  const toEnd = () => end.current?.scrollIntoView({ block: 'end' })
  React.useEffect(() => { stay.current = true; toEnd() }, [c.key, c.items.length])
  const grew = () => { if (stay.current) toEnd() }
  /* (Dec 26) the photos and videos nobody can tell the project of: asked once for the ones sent together */
  const asks = asksOf(s, c.items)
  /* a to-do it made, or a touch-up (that one opens its project's touch-ups) */
  const taskOf = (id: string): { id: string; title: string; jobId?: string; open: () => void } | undefined => {
    const t = s.tasks.find((x) => x.id === id)
    if (t) return { id, title: t.title, jobId: t.jobId, open: () => s.open({ t: 'task', id }) }
    const p = s.punch.find((x) => x.id === id) as { id: string; text?: string; title?: string; jobId?: string } | undefined
    return p ? { id, title: p.text || p.title || 'Touch-up', jobId: p.jobId, open: () => s.open({ t: 'touchups', jobId: p.jobId } as any) } : undefined
  }
  let lastDay = ''
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-wa-thread={c.key}>
      <div className="flex shrink-0 items-center gap-2.5 border-b border-line-2 bg-white px-4 py-2.5 max-sm:px-3" data-panelbar>
        <button onClick={onBack} aria-label="Back to the inbox" className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-lg pl-1 pr-2 text-[0.84375rem] font-semibold text-brand-700 transition hover:bg-brand-50 lg:hidden"><ChevronLeft className="h-5 w-5" />Inbox</button>
        <WaFace c={c} size={40} />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[1rem] font-semibold leading-snug text-ink" data-wa-name>{c.name}</span>
          <span className="block text-[0.78125rem] leading-snug text-muted" data-wa-sub>{c.of && <><span className="max-sm:block">{c.of}</span><span className="max-sm:hidden"> · </span></>}{c.name !== c.phone ? `${c.phone} · ` : ''}WhatsApp</span>
        </span>
        {onArchive && <Button className="h-9 rounded-full px-3.5 max-sm:w-10 max-sm:px-0" icon={<Archive />} onClick={onArchive} aria-label="Archive" data-wa-archive><span className="max-sm:hidden">Archive</span></Button>}
      </div>
      <div className="scroll-soft min-h-0 flex-1 overflow-y-auto bg-[#f3f0ea] px-4 pt-3 max-sm:px-3" data-wa-messages onLoadCapture={grew} onLoadedMetadataCapture={grew}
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
          const made = (n.wa?.made || []).map(taskOf).filter((x): x is NonNullable<ReturnType<typeof taskOf>> => !!x)
          return (
            <React.Fragment key={n.id}>
              {sep && <div className="my-3 flex justify-center"><span className="rounded-full bg-white/90 px-3 py-1 text-[0.75rem] font-semibold text-muted shadow-sm">{dayWord(d.iso)}</span></div>}
              <div className={cn('mt-2 flex', ours ? 'justify-end' : 'justify-start')} data-wa-msg={n.id} data-wa-side={ours ? 'ours' : 'theirs'}>
                <div className={cn('flex min-w-0 max-w-[80%] flex-col', ours ? 'items-end' : 'items-start')}>
                  <div className={cn('rounded-2xl px-3 py-1.5 text-left text-[0.9375rem] leading-snug shadow-[0_0.0625rem_0.0625rem_rgba(28,26,22,.08)]', ours ? (n.wa?.waiting ? 'rounded-br-md border border-dashed border-brand-300 bg-brand-50 text-ink' : 'rounded-br-md bg-brand-600 text-white') : 'rounded-bl-md bg-white text-ink', n.unread && !ours && 'ring-2 ring-brand-200')} data-wa-waiting={n.wa?.waiting ? '1' : undefined}>
                    {shown && <WaFiles list={list} name={c.name} ours={ours} />}
                    {!shown && (voice || pics > 0) && (
                      <div className={cn('mb-0.5 inline-flex items-center gap-1 text-[0.75rem] font-semibold', ours ? 'text-white/80' : 'text-muted')} data-wa-kind={voice ? 'voice' : 'media'}>
                        {voice ? <><Mic className="h-3.5 w-3.5" />Voice note</> : /video/.test(kind) ? <><Video className="h-3.5 w-3.5" />{pics > 1 ? `${pics} videos` : 'A video'}</> : <><ImageIcon className="h-3.5 w-3.5" />{pics > 1 ? `${pics} photos` : 'A photo'}</>}
                      </div>
                    )}
                    {n.wa?.form && <div className="mb-0.5 text-[0.75rem] font-semibold text-white/80" data-wa-form-msg>Approved message</div>}
                    {said && <div className="whitespace-pre-wrap break-words" data-wa-words>{waWords(n)}</div>}
                    <div className={cn('mt-0.5 text-right text-[0.6875rem] tnum', n.wa?.waiting ? 'text-brand-700' : ours ? 'text-white/75' : 'text-faint')} data-wa-time>{n.wa?.waiting ? 'Goes when they reply' : clock(noticeDay(list[list.length - 1]).min)}</div>
                  </div>
                  {shown && <WaProject list={list} ask={asks.get(list[list.length - 1].id)} ours={ours} />}
                  {n.wa?.failed && <div className="mt-1 text-[0.75rem] text-bad-600" data-wa-failed>Didn’t go: {n.wa.failed}</div>}
                  {(n.wa?.tell || []).map((x, i) => <TellCard key={i} n={n} i={i} x={x} />)}
                  {/* what it made: tap one, it opens */}
                  {made.map((t) => (
                    <button key={t.id} type="button" onClick={t.open}
                      className="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1 text-left text-[0.8125rem] font-medium text-ok-700 shadow-[0_0_0_1px_rgba(31,28,22,.07)] transition hover:bg-ok-50" data-wa-made={t.id}>
                      <ListChecks className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0 break-words">{t.title}{t.jobId && s.jobs[t.jobId] ? <span className="font-normal text-muted"> · {s.jobs[t.jobId].name}</span> : ''}</span>
                    </button>
                  ))}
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

/* the buttons of the answer box: one look (round, 44px high) */
const BTN = 'inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-[0.9375rem] font-semibold transition disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4'
const drafts = new Map<string, string>()
/** (Dec 23) the answer, at the bottom of the chat: Tile OS writes it (their last message is theirs), you change what you
 *  want and tap Send — from the office's number. More than a day since they wrote: Copy, or WhatsApp with it */
function WaReply({ c }: { c: WaChat }) {
  const s = useStore()
  const ai = !!(REAL as any).ai
  const [text, setText] = React.useState(drafts.get(c.key) || '')
  const [busy, setBusy] = React.useState<'' | 'draft' | 'send'>('')
  const [why, setWhy] = React.useState('')
  const open = canWrite(s, c.phone)
  const ready = useFormReady('reply')
  React.useEffect(() => { if (!open) void loadForms() }, [open])
  const write = async () => {
    setBusy('draft')
    const d = await draftAnswer(useStore.getState(), c).catch(() => '')
    setBusy('')
    if (d) { setText(d); drafts.set(c.key, d) }
  }
  React.useEffect(() => {
    setText(drafts.get(c.key) || '')
    setWhy('')
    if (ai && !c.last.wa?.echo && !drafts.has(c.key)) void write()
  }, [c.key, c.items.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    const t = text.trim()
    if (!t) return
    setBusy('send')
    const r = await sendFromOffice(c.phone, t)
    setBusy('')
    if (r.ok) { setText(''); drafts.delete(c.key); setWhy(''); toast(`Sent to ${c.name}`) } else setWhy(r.why || 'Couldn’t send. Try again.')
  }
  /* (Dec 24) more than a day: the approved message first, the answer right after they reply */
  const sendFirst = async () => {
    const t = text.trim()
    if (!t) return
    setBusy('send')
    const r = await writeFirst(c.phone, c.name, chatProject(useStore.getState(), c.items, c.who), t)
    setBusy('')
    if (r.ok) { setText(''); drafts.delete(c.key); setWhy(''); toast(`Sent to ${c.name}`, { description: 'Your message goes when they reply.' }) } else setWhy(r.why || 'Couldn’t send. Try again.')
  }
  return (
    <div className="shrink-0 border-t border-line-2 bg-white px-3 pb-[max(0.625rem,env(safe-area-inset-bottom,0px))] pt-2.5" data-wa-reply={open ? 'open' : 'closed'}>
      {!open && <p className="mb-2 px-1 text-[0.8125rem] leading-snug text-muted" data-wa-closed>{ready ? 'More than a day since they wrote. Send: an approved message goes first, then yours the moment they reply.' : 'More than a day since they wrote. Until Meta approves Tile OS’s messages (Settings, Connections, WhatsApp): copy it, or open WhatsApp with it.'}</p>}
      {why && <p className="mb-2 px-1 text-[0.8125rem] leading-snug text-bad-600" data-wa-why>{why}</p>}
      <div className="flex items-end gap-2">
        <textarea value={busy === 'draft' ? '' : text} rows={2} placeholder={busy === 'draft' ? 'Writing an answer' : 'Write an answer'} disabled={busy === 'draft'}
          onChange={(e) => { setText(e.target.value); drafts.set(c.key, e.target.value) }}
          className="max-h-40 min-h-11 flex-1 resize-none rounded-2xl border border-line bg-pure px-3.5 py-2.5 text-[0.9375rem] leading-snug text-ink outline-none transition focus:border-brand-300 focus:ring-[0.1875rem] focus:ring-brand-50" data-wa-text />
        {ai && <button type="button" onClick={write} disabled={!!busy} aria-label="Write it for me" title="Write it for me" className={cn(BTN, 'w-11 bg-wash px-0 text-ink hover:bg-wash-2')} data-wa-draft><AiSpark className="h-5 w-5" label="" /></button>}
        {open
          ? <button type="button" onClick={send} disabled={!text.trim() || !!busy} className={cn(BTN, 'bg-brand-600 text-white hover:bg-brand-700')} data-wa-send><Send />Send</button>
          : ready
          ? <button type="button" onClick={sendFirst} disabled={!text.trim() || !!busy} className={cn(BTN, 'bg-brand-600 text-white hover:bg-brand-700')} data-wa-send-first><Send />Send</button>
          : (
            <>
              <button type="button" onClick={() => copyText(text)} disabled={!text.trim()} className={cn(BTN, 'bg-wash text-ink hover:bg-wash-2 max-sm:w-11 max-sm:px-0')} aria-label="Copy" data-wa-copy><Copy /><span className="max-sm:hidden">Copy</span></button>
              <button type="button" onClick={() => openWhatsAppTo(c.phone, text)} disabled={!text.trim()} className={cn(BTN, 'bg-brand-600 text-white hover:bg-brand-700')} data-wa-open><ExternalLink />WhatsApp</button>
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
  const open = !!x.phone && canWrite(s, x.phone)
  const ready = useFormReady('reply')
  React.useEffect(() => { if (!open) void loadForms() }, [open])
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
    const r = await sendFromOffice(x.phone, x.text)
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
          {open || (ready && x.phone)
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

