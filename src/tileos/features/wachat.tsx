/* (Dec 23, Jacob: "should we have that each message is a separate chat, or if it's one phone number, it should be
 * everything within the same?") WhatsApp in the Inbox: one chat per phone number, like WhatsApp itself — everything
 * they sent and what we answered from the office's WhatsApp, in order; a voice note in words; under a message, the
 * to-dos it made (tap one: it opens). */
import * as React from 'react'
import { Archive, ChevronLeft, Mic, Image as ImageIcon, Video, ListChecks } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { TODAY, addDays, md } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Notice } from '@/tileos/data/work'
import { noticeDay, noticeTime } from './messages'
import { whoByPhone } from './wain'

export type WaChat = { key: string; phone: string; name: string; who?: PersonKey; items: Notice[]; last: Notice; unread: number; t: number; away: boolean }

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
    out.push({ key, phone: phoneShown(last.wa!.from), name: who.name, who: who.key, items, last, unread: items.filter((n) => n.unread && !n.wa?.echo).length, t: noticeTime(last, 0), away })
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

const dayWord = (iso: string) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, -1) ? 'Yesterday' : md(iso))
const clock = (min?: number) => (min === undefined ? '' : `${((Math.floor(min / 60) + 11) % 12) + 1}:${String(min % 60).padStart(2, '0')} ${min < 720 ? 'AM' : 'PM'}`)

/** the chat: who on top (Archive; a phone: Back), then every message in order — theirs on the left, ours on the right */
export function WaThread({ c, onBack, onArchive }: { c: WaChat; onBack: () => void; onArchive?: () => void }) {
  const s = useStore()
  const end = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [c.key, c.items.length])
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
          <span className="block text-[0.78125rem] text-muted">{c.name !== c.phone ? `${c.phone} · ` : ''}WhatsApp</span>
        </span>
        {onArchive && <Button className="h-9 rounded-full px-3.5 max-sm:w-10 max-sm:px-0" icon={<Archive />} onClick={onArchive} aria-label="Archive" data-wa-archive><span className="max-sm:hidden">Archive</span></Button>}
      </div>
      <div className="scroll-soft min-h-0 flex-1 overflow-y-auto bg-[#f3f0ea] px-4 py-3 max-sm:px-3" data-wa-messages>
        {c.items.map((n) => {
          const d = noticeDay(n)
          const sep = d.iso !== lastDay
          lastDay = d.iso
          const ours = !!n.wa?.echo
          const kind = n.wa?.type || n.wa?.media?.[0]?.type || ''
          const voice = /audio|voice/.test(kind)
          const pics = (n.wa?.media || []).filter((m) => /image|video/.test(m.type || '')).length
          const made = (n.wa?.made || []).map(taskOf).filter((x): x is NonNullable<ReturnType<typeof taskOf>> => !!x)
          return (
            <React.Fragment key={n.id}>
              {sep && <div className="my-3 flex justify-center"><span className="rounded-full bg-white/90 px-3 py-1 text-[0.75rem] font-semibold text-muted shadow-sm">{dayWord(d.iso)}</span></div>}
              <div className={cn('mt-2 flex', ours ? 'justify-end' : 'justify-start')} data-wa-msg={n.id} data-wa-side={ours ? 'ours' : 'theirs'}>
                <div className={cn('flex min-w-0 max-w-[80%] flex-col', ours ? 'items-end' : 'items-start')}>
                  <div className={cn('rounded-2xl px-3 py-1.5 text-left text-[0.9375rem] leading-snug shadow-[0_0.0625rem_0.0625rem_rgba(28,26,22,.08)]', ours ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-white text-ink', n.unread && !ours && 'ring-2 ring-brand-200')}>
                    {(voice || pics > 0) && (
                      <div className={cn('mb-0.5 inline-flex items-center gap-1 text-[0.75rem] font-semibold', ours ? 'text-white/80' : 'text-muted')} data-wa-kind={voice ? 'voice' : 'media'}>
                        {voice ? <><Mic className="h-3.5 w-3.5" />Voice note</> : /video/.test(kind) ? <><Video className="h-3.5 w-3.5" />{pics > 1 ? `${pics} videos` : 'A video'}</> : <><ImageIcon className="h-3.5 w-3.5" />{pics > 1 ? `${pics} photos` : 'A photo'}</>}
                      </div>
                    )}
                    <div className="whitespace-pre-wrap break-words" data-wa-words>{waWords(n)}</div>
                    <div className={cn('mt-0.5 text-right text-[0.6875rem] tnum', ours ? 'text-white/75' : 'text-faint')}>{clock(d.min)}</div>
                  </div>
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
        <div ref={end} />
      </div>
      <div className="shrink-0 border-t border-line-2 bg-white px-4 py-2.5 text-center text-[0.8125rem] text-muted max-sm:px-3" data-wa-answer>Answer them on the office’s WhatsApp. It shows here too.</div>
    </div>
  )
}
