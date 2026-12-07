/* The notes on a task, a step or a meeting — (Dec 7) a chat, the same in every window:
 *   · what people wrote, in bubbles — yours on the right (soft blue), everyone else's on the left with their circle
 *   · what happened to it (made, moved, handed on), as small gray lines between them, in order — its story in one place
 *   · a day's chip over each day ("Dec 1", "Today")
 *   · the box to write one is always at the bottom of the window, outside what scrolls (the mic to say it, the arrow to
 *     add it) — "Write back to Yaakov" when it's opened from what he wrote
 *   · (Dec 7) only the newest few show — the older ones fold into "N earlier" on top, one tap opens them — so however
 *     many pile up, the window's own top (who, what, its buttons) stays where it is. On a computer the window fits
 *     without scrolling: when what's in it is taller than the window, fewer show (the newest one always)
 * A note is always the writer's own. */
import * as React from 'react'
import { createPortal } from 'react-dom'
import { ArrowUp } from 'lucide-react'
import { Avatar, NO_SUGGEST } from '@/tileos/components/ui/core'
import { WinCtx } from '@/tileos/components/ui/overlay'
import { Mic, addSaid } from '@/tileos/components/ui/mic'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY, addDays, md } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'

export type NoteLine = { date: string; who: string; text: string; time?: string; note?: boolean }

/** what happened, said plainly — "Yaakov gave you this to-do", "You moved it to Dec 3" */
export function eventWords(l: NoteLine, me: PersonKey, owner?: string): string {
  const name = l.who === me ? 'You' : l.who === 'system' ? '' : PEOPLE[l.who as PersonKey]?.short || l.who
  const t = (l.text || '').trim()
  let m: RegExpMatchArray | null
  if (/^Created\b/.test(t)) return !name ? 'Made by Tile OS' : owner && owner === me && l.who !== me ? `${name} gave you this to-do` : `${name} made this to-do`
  if ((m = t.match(/^Moved to ([^.]+)\.?(?: It was late)?$/))) return `${name || 'Tile OS'} moved it to ${m[1]}`
  if ((m = t.match(/^Due (.+)$/))) return `${name || 'Tile OS'} set it for ${m[1]}`
  return name ? `${name} · ${t.charAt(0).toLowerCase() === t.charAt(0) ? t : t.charAt(0).toLowerCase() + t.slice(1)}` : t
}

export function Notes({ notes, events, isNote, onAdd, me, kind, className, focus, placeholder, owner, toNewest }: {
  notes: NoteLine[]
  /** (Dec 7) everything that happened to it, notes too, in order — the chat is built from it (a task) */
  events?: NoteLine[]
  /** which of the events are notes (what people wrote) — the rest are small gray lines */
  isNote?: (l: NoteLine) => boolean
  /** no box to add one when it's done */
  onAdd?: (text: string) => void
  /** opened to write one (a meeting's Add notes): the box ready to type in */
  focus?: boolean
  me: PersonKey
  /** the marks the checks look for: data-task-notes / data-step-notes … */
  kind: 'task' | 'step' | 'event'
  className?: string
  /** what the box says before anything's typed — "Write back to Yaakov" */
  placeholder?: string
  /** whose it is (who "gave you this to-do") */
  owner?: string
  /** (Dec 7) opened to write back (from what someone wrote, in the Inbox): the newest note in view, like any chat */
  toNewest?: boolean
}) {
  const win = React.useContext(WinCtx)
  const [text, setText] = React.useState('')
  const add = () => { const v = text.trim(); if (!v || !onAdd) return; onAdd(v); setText('') }
  const today = md(TODAY)
  const yesterday = md(addDays(TODAY, -1))
  const ready = !!text.trim()
  const chat = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!toNewest) return
    /* after the window has opened (it slides in): the last note in view — only as far as it takes, the top stays */
    const t = setTimeout(() => chat.current?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 350)
    return () => clearTimeout(t)
  }, [toNewest])
  /* the chat: everything in order (a task), or just the notes */
  const lines0: (NoteLine & { sys?: boolean })[] = events ? events.map((l) => ({ ...l, sys: !(isNote ? isNote(l) : !!l.note) })) : notes
  /* (Dec 7) the newest few; the older ones folded on top */
  const [every, setEvery] = React.useState(false)
  const [KEEP, setKeep] = React.useState(4)
  /* a computer: taller than the window, one fewer at a time until it fits (the newest always shows); a new size of the
     screen starts over */
  React.useLayoutEffect(() => {
    if (every || KEEP <= 1 || lines0.length <= 1) return
    const el = chat.current
    if (!el || !window.matchMedia('(min-width: 640px)').matches) return
    const sc = el.closest<HTMLElement>('[data-win-scroll]')
    if (sc && sc.scrollHeight > sc.clientHeight + 1) setKeep((k) => Math.max(1, k - 1))
  })
  React.useEffect(() => {
    const again = () => setKeep(4)
    window.addEventListener('resize', again)
    return () => window.removeEventListener('resize', again)
  }, [])
  const folded = !every && lines0.length > KEEP + 1 ? lines0.length - KEEP : 0
  const lines = folded ? lines0.slice(folded) : lines0
  const dayOf = (d: string) => (d === today ? 'Today' : d === yesterday ? 'Yesterday' : d)
  const stamp = (l: NoteLine) => l.time || ''
  const box = onAdd ? (
    /* the box to write a note: a soft rounded line — the mic to say it, the arrow to add it */
    <div className="border-t border-line-2 bg-white px-[1.375rem] pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] pt-3 max-sm:px-4 sm:pb-2.5 sm:pt-2" data-note-box data-note-open>
      <div className="flex h-[3.25rem] items-center gap-1.5 rounded-full border border-[#e6e0d6] bg-[#f3f0ea] pl-[1.125rem] pr-1.5 transition-colors focus-within:border-brand-300 focus-within:bg-pure sm:h-10 sm:pl-4">
        <input
          {...NO_SUGGEST}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') add() }}
          autoFocus={!!focus}
          placeholder={placeholder || 'Write a note'}
          aria-label={placeholder || 'Write a note'}
          className="h-full min-w-0 flex-1 bg-transparent text-[1rem] text-ink outline-none placeholder:text-[#a6a299] sm:text-[0.96875rem]"
          {...{ [`data-${kind}-note`]: '' }}
        />
        <Mic size="sm" bare onText={(t) => setText((v) => addSaid(v, t))} />
        <button type="button" onClick={add} disabled={!ready} aria-label="Add the note" title="Add the note" className={cn('inline-flex h-[2.375rem] w-[2.375rem] shrink-0 items-center justify-center rounded-full transition-colors sm:h-8 sm:w-8', ready ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-[#ddd6cb] text-white')} data-note-add>
          <ArrowUp className="h-[1.0625rem] w-[1.0625rem]" strokeWidth={2.6} />
        </button>
      </div>
    </div>
  ) : null
  if (!lines.length && !box) return null
  let lastDay = ''
  return (
    <div className={className} {...{ [`data-${kind}-notes`]: '' }}>
      {lines.length > 0 && (
        <div ref={chat} className="flex flex-col" {...{ [`data-${kind}-log`]: '' }} data-chat>
          {folded > 0 && (
            <div className="mb-3 flex justify-center sm:mb-1.5">
              <button type="button" onClick={() => setEvery(true)} className="rounded-full border border-line bg-pure px-3.5 py-1.5 text-[0.8125rem] font-semibold text-ink-2 transition hover:bg-wash sm:py-1" data-chat-earlier={folded}>{folded} earlier</button>
            </div>
          )}
          {lines.map((l, i) => {
            const day = l.date && l.date !== lastDay ? dayOf(l.date) : ''
            if (l.date) lastDay = l.date
            const mine = l.who === me
            const known = !!PEOPLE[l.who as PersonKey]
            return (
              <React.Fragment key={i}>
                {day && <div className="mb-3 mt-1.5 flex justify-center sm:mb-1.5 sm:mt-0.5" data-chat-day><span className="rounded-full bg-wash px-3 py-1 text-[0.78125rem] font-semibold text-muted sm:py-0.5">{day}</span></div>}
                {l.sys ? (
                  <div className="mb-3 px-2 text-center text-[0.8125rem] leading-snug text-faint sm:mb-2" data-chat-event>{eventWords(l, me, owner)}{stamp(l) && <span className="tnum"> · {stamp(l)}</span>}</div>
                ) : (
                  <div className={cn('mb-3 flex items-end gap-2.5 sm:mb-2.5 sm:[&_[data-avatar]]:!h-[1.625rem] sm:[&_[data-avatar]]:!w-[1.625rem]', mine && 'justify-end')} data-chat-note={mine ? 'mine' : l.who}>
                    {!mine && (known ? <Avatar who={l.who as PersonKey} size={30} /> : <span className="inline-flex h-[1.875rem] w-[1.875rem] shrink-0 items-center justify-center rounded-full bg-wash-2 text-[0.6875rem] font-semibold text-muted">OS</span>)}
                    <div className={cn('flex min-w-0 max-w-[85%] flex-col', mine && 'items-end')}>
                      <div className={cn('max-w-full whitespace-pre-wrap break-words px-3.5 py-2.5 text-[0.96875rem] leading-[1.45] sm:px-3 sm:py-2 sm:text-[0.9375rem] sm:leading-[1.4]', mine ? 'rounded-[1.125rem_1.125rem_0.375rem_1.125rem] bg-brand-50 text-[#13265e]' : 'rounded-[1.125rem_1.125rem_1.125rem_0.375rem] bg-wash text-ink')} data-note-words>{l.text}</div>
                      {/* who wrote it (not you) and its time — its day is the chip over the day, never said again here */}
                      {(() => {
                        const said = [mine ? '' : PEOPLE[l.who as PersonKey]?.short || (l.who === 'system' ? 'Tile OS' : l.who), stamp(l)].filter(Boolean).join(' · ')
                        return said ? <div className={cn('mt-1 px-1 text-[0.78125rem] text-faint tnum sm:mt-0.5', mine && 'text-right')} data-note-by>{said}</div> : null
                      })()}
                    </div>
                  </div>
                )}
              </React.Fragment>
            )
          })}
        </div>
      )}
      {/* the box: at the bottom of the window (outside what scrolls) — or here, where there's no window bottom */}
      {box && (win?.bottom ? createPortal(box, win.bottom) : <div className="-mx-[1.375rem] mt-2 max-sm:-mx-4">{box}</div>)}
    </div>
  )
}
