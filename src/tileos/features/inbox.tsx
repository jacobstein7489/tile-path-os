/* Inbox — (Dec 2) one list, everything in it: the conversations, like a messaging app (one per project — the GC, the
 * crew and our team talk there, with photos), and what the app noticed for you (a delivery, an approval, a daily
 * update), newest on top, a blue count or dot for what's new. Tap one and it opens beside the list. No tabs, nothing to
 * file away. On a phone the list and what's open are two screens; on a computer they sit side by side. */
import * as React from 'react'
import { Building2, Search, MoreHorizontal, Mail, MailOpen, MessageSquarePlus, Package, FileText, Receipt, HardHat, Repeat, CheckCheck, BellDot, ChevronLeft, ArrowUpRight } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuLabel, MenuSep, RightMenu } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { NOW } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Notice } from '@/tileos/data/work'
import { Thread, msgGist, lastAt, ConvoHead, ProjectFace, noticeTime } from './messages'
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
}
type St = ReturnType<typeof useStore.getState>
/** the news this login gets: the books see money; a delivered request goes only to whoever asked */
export const noticesFor = (s: St, me: PersonKey) => (s.role === 'accounting' ? s.notices.filter((n) => n.kind === 'money') : s.notices).filter((n) => !n.for || n.for.includes(me))
const seenKey = (key: string, me: PersonKey) => `${key}|${me}`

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
    out.push({ key: jobId, jobId, name: job.name, sub: job.client, preview, when, unread, away, rank: lastAt(last) })
  })
  return out.sort((a, b) => b.rank - a.rank)
}
/** what the app noticed for this login — a delivery, an approval, a request dropped off — newest first */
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
  }, on ? 'Archived' : 'Back in Updates')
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
const UPD_ICON: Record<Notice['kind'], React.ElementType> = { material: Package, pricing: FileText, money: Receipt, field: HardHat, change: Repeat }
/** what kind of update it is, in a word */
const UPD_KIND: Record<Notice['kind'], string> = { material: 'Materials', pricing: 'Estimate', money: 'Billing', field: 'On site', change: 'Change order' }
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

function Face({ c }: { c: Convo }) {
  return <ProjectFace id={c.key} name={c.name} size={48} />
}

const PRICING_STAGES: string[] = ['request', 'estimating', 'proposal', 'followup']

export function InboxPage() {
  const s = useStore()
  /* (Dec 2) one inbox — everything goes in: the conversations (one per project) and what the app noticed for you (a
     delivery, an approval, a daily update), newest on top, what's new in bold. No tabs, nothing to file away */
  const all = conversations(s)
  const updates = updatesFor(s)
  const [q, setQ] = React.useState('')
  const me = meOf(s.role)
  /* a search finds a project by its name, or by anything said in it — the line it found shows under the name; an
     update by its words or its project */
  const words = q.trim().toLowerCase()
  const hit = (c: Convo) => {
    if (!words) return { ok: true }
    if (`${c.name} ${c.sub || ''}`.toLowerCase().includes(words)) return { ok: true }
    const m = c.jobId ? [...(s.messages[c.jobId] || [])].reverse().find((x) => !x.deleted && x.text.toLowerCase().includes(words)) : undefined
    return m ? { ok: true, said: `${m.who === me ? 'You' : PEOPLE[m.who]?.short || ''}: ${m.text}` } : { ok: false }
  }
  const updHit = (n: Notice) => !words || `${n.text} ${n.jobId ? s.jobs[n.jobId]?.name || '' : ''}`.toLowerCase().includes(words)
  type Row = { k: 'c'; c: Convo; t: number } | { k: 'u'; n: Notice; t: number }
  const rows: Row[] = [
    ...all.map((c) => ({ c, h: hit(c) })).filter((x) => x.h.ok).map((x): Row => ({ k: 'c', c: x.h.said ? { ...x.c, preview: x.h.said } : x.c, t: x.c.rank })),
    ...updates.map((n, k): Row => ({ k: 'u', n, t: noticeTime(n, k) })).filter((r) => r.k === 'u' && updHit(r.n)),
  ].sort((a, b) => b.t - a.t)
  const [picked, setPicked] = React.useState<string | null>(null)
  /* an update tapped: it shows on the right, the same as a conversation — nothing pops up over the page */
  const [pickedUpd, setPickedUpd] = React.useState<string | null>(null)
  /* a project nobody has written on yet opens empty, ready for the first message */
  const fresh = (id: string): Convo | null => (s.jobs[id] ? { key: id, jobId: id, name: s.jobs[id].name, sub: s.jobs[id].client, preview: '', when: '', unread: 0, away: false, rank: 0 } : null)
  /* nothing opens by itself — opening a conversation reads it, so you pick it (like WhatsApp on a computer) */
  const cur = all.find((c) => c.key === picked) || (picked ? fresh(picked) : null) || null
  const upd = pickedUpd ? s.notices.find((n) => n.id === pickedUpd) : undefined
  const side = !!upd || !!cur
  const startable = Object.values(s.jobs).filter((j) => (j.stage as string) !== 'lost').sort((a, b) => a.name.localeCompare(b.name))
  /* where you left off, taken before it's marked read — the "New" line goes there */
  const [from, setFrom] = React.useState<Record<string, { n: number }>>({})
  const snap = (c: Convo) => ({ n: c.jobId ? s.seen?.[`${c.jobId}|${me}`]?.n ?? 0 : 0 })
  const openConvo = (c: Convo) => { setPickedUpd(null); setFrom((f) => ({ ...f, [c.key]: f[c.key] && picked === c.key ? f[c.key] : snap(c) })); setPicked(c.key) }
  const unreadN = all.reduce((n, c) => n + c.unread, 0) + updates.filter((n) => n.unread).length
  const readAll = () => { readUpdate(); all.filter((c) => c.unread).forEach((c) => markRead(c.key, c.jobId)) }
  return (
    <div className="mx-auto flex w-full max-w-[72rem] min-h-0 flex-col px-7 pb-4 pt-5 max-xl:px-6 max-lg:px-0 max-lg:pb-0 max-lg:pt-0" style={{ height: 'calc(100dvh - var(--app-top, 0px) - var(--inbox-bottom, 0px))' }} data-inbox-frame>
      <div className={cn('grid min-h-0 flex-1 overflow-hidden rounded-[1rem] border border-[#ebe6dd] bg-white shadow-card max-lg:rounded-none max-lg:border-0 max-lg:shadow-none', 'grid-cols-[minmax(0,1fr)] lg:grid-cols-[22rem_minmax(0,1fr)]')}>
        {/* the inbox: everything, one list */}
        <div className={cn('flex min-h-0 min-w-0 flex-col border-r border-line-2 max-lg:border-r-0', side && 'max-lg:hidden')}>
          <div className="flex items-center gap-2 border-b border-line-2 px-4 py-3">
            <h1 className="font-display text-[1.25rem] font-semibold text-ink max-lg:hidden">Inbox</h1>
            <label className="relative ml-auto flex min-w-0 flex-1 items-center lg:max-w-[11rem]">
              <Search className="pointer-events-none absolute left-2.5 h-4 w-4 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the inbox" className="h-9 w-full rounded-full border border-line bg-wash pl-8 pr-3 text-[0.875rem] text-ink outline-none placeholder:text-faint focus:border-brand-300 focus:bg-white" />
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
            {rows.map((r) => r.k === 'u'
              ? <UpdateRow key={'u' + r.n.id} n={r.n} on={pickedUpd === r.n.id} onPick={() => { setPicked(null); setPickedUpd(r.n.id) }} />
              : <ConvoRow key={'c' + r.c.key} c={r.c} on={!pickedUpd && cur?.key === r.c.key} onOpen={() => openConvo(r.c)} />)}
            {!rows.length && <div className="px-4 py-12 text-center text-[0.875rem] text-muted">{words ? 'Nothing matches.' : 'Nothing here yet. Conversations and updates land here. Tap the blue button to write on a project.'}</div>}
          </div>
        </div>
        {/* the conversation — or the update picked */}
        <div className={cn('flex min-h-0 min-w-0 flex-col', !side && 'max-lg:hidden')}>
          {upd ? (
            <UpdateView n={upd} onBack={() => setPickedUpd(null)} />
          ) : cur ? (
            <>
              {cur.jobId && <ConvoHead jobId={cur.jobId} onBack={() => setPicked(null)} backLabel="Back to the inbox" backClass="lg:hidden" right={<button onClick={() => s.open({ t: 'job', id: cur.jobId })} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-[0.8125rem] font-semibold text-ink-2 hover:bg-wash"><Building2 className="h-4 w-4 text-faint" /><span className="max-sm:hidden">Open the project</span></button>} />}
              <div className="flex min-h-0 flex-1 flex-col">
                {cur.jobId && <div className="min-h-0 flex-1"><Thread key={cur.key} jobId={cur.jobId} newFrom={from[cur.key]} outside={s.role === 'client'} /></div>}
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
              <span className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-brand-50 text-brand-600"><MessageSquarePlus className="h-7 w-7" /></span>
              <div className="text-[1.0625rem] font-semibold text-ink">Pick one</div>
              <div className="max-w-xs text-[0.875rem] text-muted">Every conversation and every update is in one list, the newest on top.</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

/** one conversation in the inbox: the project, the last thing said, when — bold with its count while it's new. ···
 *  (or a right-click) to mark it read or unread, or open the project */
function ConvoRow({ c, on, onOpen }: { c: Convo; on: boolean; onOpen: () => void }) {
  const s = useStore()
  const items = [
    c.unread ? { icon: <MailOpen className="h-4 w-4" />, label: 'Mark as read', onSelect: () => markRead(c.key, c.jobId) } : { icon: <Mail className="h-4 w-4" />, label: 'Mark as unread', onSelect: () => markUnread(c.key, c.jobId) },
    c.jobId ? { icon: <Building2 className="h-4 w-4" />, label: 'Open the project', onSelect: () => s.open({ t: 'job', id: c.jobId! }) } : null,
  ]
  return (
    <RightMenu items={items}>
      <div className={cn('group relative border-b border-line-2 transition row-hover', on && 'bg-[#eef2fd] hover:bg-[#eef2fd]')}>
        <button onClick={onOpen} data-convo={c.key} className="flex w-full items-center gap-3 px-4 py-3 pr-11 text-left">
          <Face c={c} />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className={cn('min-w-0 flex-1 truncate text-[0.9375rem]', c.unread ? 'font-bold text-ink' : 'font-semibold text-ink')}>{c.name}</span>
              <span className={cn('shrink-0 text-[0.75rem] tnum', c.unread ? 'font-semibold text-brand-700' : 'text-muted')}>{c.when}</span>
            </span>
            <span className="flex items-center gap-2">
              <span className={cn('min-w-0 flex-1 truncate text-[0.8125rem]', c.unread ? 'font-medium text-ink-2' : 'text-muted')}>{c.preview}</span>
              {c.unread > 0 && <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[0.71875rem] font-bold tnum text-white">{c.unread}</span>}
            </span>
          </span>
        </button>
        {/* its ··· — read or unread, the project */}
        <span className="absolute right-2 top-1/2 -translate-y-1/2" data-convo-more>
          <Menu align="end" width={230} trigger={<button aria-label={`More for ${c.name}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint hover:bg-white hover:text-ink lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"><MoreHorizontal className="h-4 w-4" /></button>}>
            {items.filter(Boolean).map((it) => <MenuItem key={it!.label} icon={it!.icon} onSelect={it!.onSelect}>{it!.label}</MenuItem>)}
          </Menu>
        </span>
      </div>
    </RightMenu>
  )
}

/** one update: tap it to see it on the right (and the button there opens what it's about); archive it at the side or
 *  with a right-click. Calm: new ones in bold with a blue dot, no colored background */
function UpdateRow({ n, on, onPick }: { n: Notice; on?: boolean; onPick: () => void }) {
  const s = useStore()
  const Ic = UPD_ICON[n.kind] || BellDot
  const job = n.jobId ? s.jobs[n.jobId] : undefined
  const items = [
    n.unread ? { icon: <MailOpen className="h-4 w-4" />, label: 'Mark as read', onSelect: () => readUpdate(n.id) } : { icon: <Mail className="h-4 w-4" />, label: 'Mark as unread', onSelect: () => unreadUpdate(n.id) },
    job ? { icon: <Building2 className="h-4 w-4" />, label: 'Open the project', onSelect: () => s.open({ t: 'job', id: job.id }) } : null,
  ]
  return (
    <RightMenu items={items}>
      <div className={cn('group relative border-b border-line-2 row-hover', on && 'bg-[#eef2fd]')} data-update-row={n.id} data-update-on={on || undefined}>
        {/* (Dec 2) the same line as a conversation: its project's circle and name, when — under it what happened */}
        <button data-update={n.id} onClick={() => { readUpdate(n.id); onPick() }} className="flex w-full items-center gap-3 px-4 py-3 pr-11 text-left">
          {job ? <ProjectFace id={job.id} name={job.name} size={48} /> : <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-wash-2 text-muted"><Ic className="h-5 w-5" /></span>}
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2">
              <span className={cn('min-w-0 flex-1 truncate text-[0.9375rem]', n.unread ? 'font-bold text-ink' : 'font-semibold text-ink')}>{job?.name || 'Tile OS'}</span>
              <span className={cn('shrink-0 text-[0.75rem] tnum', n.unread ? 'font-semibold text-brand-700' : 'text-muted')}>{n.when}</span>
            </span>
            <span className="flex items-start gap-2">
              <span className={cn('min-w-0 flex-1 break-words text-[0.8125rem] leading-snug', n.unread ? 'font-medium text-ink-2' : 'text-muted')}>{n.text}</span>
              {n.unread && <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-brand-600" aria-label="New" />}
            </span>
          </span>
        </button>
        {/* its ··· — read or unread, the project */}
        <span className="absolute right-2 top-1/2 -translate-y-1/2" data-update-more>
          <Menu align="end" width={230} trigger={<button aria-label="More for this update" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint hover:bg-white hover:text-ink lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100"><MoreHorizontal className="h-4 w-4" /></button>}>
            {items.filter(Boolean).map((it) => <MenuItem key={it!.label} icon={it!.icon} onSelect={it!.onSelect}>{it!.label}</MenuItem>)}
          </Menu>
        </span>
      </div>
    </RightMenu>
  )
}

/** an update, on the right (a phone: its own screen, Back on top): its project on top, what it is and when, what
 *  happened in big words — and one button that opens what it's about in its own window */
function UpdateView({ n, onBack }: { n: Notice; onBack: () => void }) {
  const s = useStore()
  const job = n.jobId ? s.jobs[n.jobId] : undefined
  const Ic = UPD_ICON[n.kind] || BellDot
  const word = openWord(n)
  const open = () => { if (n.open) s.open(n.open as any); else if (job) s.open({ t: 'job', id: job.id }) }
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-update-view={n.id}>
      <div className="flex shrink-0 items-center gap-2.5 border-b border-line-2 bg-white px-4 py-2.5 max-sm:px-3" data-panelbar>
        <button onClick={onBack} aria-label="Back to the inbox" className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-lg pl-1 pr-2 text-[0.84375rem] font-semibold text-brand-700 transition hover:bg-brand-50 lg:hidden"><ChevronLeft className="h-5 w-5" />Inbox</button>
        {job ? <ProjectFace id={job.id} name={job.name} size={40} /> : <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-wash text-muted"><Ic className="h-5 w-5" /></span>}
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[1rem] font-semibold leading-snug text-ink">{job?.name || 'The company'}</span>
          {job?.client && <span className="block break-words text-[0.78125rem] leading-snug text-muted">{job.client}</span>}
        </span>
        {job && <button onClick={() => s.open({ t: 'job', id: job.id })} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-line px-3 text-[0.8125rem] font-semibold text-ink-2 hover:bg-wash"><Building2 className="h-4 w-4 text-faint" /><span className="max-sm:hidden">Open the project</span></button>}
      </div>
      <div className="scroll-soft min-h-0 flex-1 overflow-y-auto px-8 py-8 max-sm:px-4 max-sm:py-5">
        <div className="mx-auto w-full max-w-[34rem]">
          <div className="flex items-center gap-2 text-[0.8125rem] text-muted">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-wash text-muted"><Ic className="h-3.5 w-3.5" /></span>
            <span className="font-semibold text-ink-2">{UPD_KIND[n.kind] || 'Update'}</span>
            <span aria-hidden>·</span>
            <span>{n.when}</span>
          </div>
          <p className="mt-3 text-[1.25rem] font-semibold leading-snug tracking-[-0.01em] text-ink" data-update-text>{n.text}</p>
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {word && <Button variant="primary" icon={<ArrowUpRight />} onClick={open} data-update-open>{word}</Button>}
          </div>
        </div>
      </div>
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
