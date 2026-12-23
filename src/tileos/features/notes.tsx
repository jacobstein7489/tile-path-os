/* The notes on a task, a step or a meeting — its history, the same in every window (Dec 8):
 *   · one list, top to bottom, oldest first: what happened to it (made, moved, handed on) as plain sentences — "Yaakov
 *     set the time to 4:00 PM", "You told Philip. Check back Dec 2" — and what people wrote, in bubbles (yours on the
 *     right, soft blue; everyone else's on the left with their circle)
 *   · the day on the left, once for each day ("Nov 24", "Yesterday", "Today") — never a chip over every line
 *   · the box to write one right under the last line (the mic to say it, the arrow to add it) — "Write back to Yaakov"
 *     when it's opened from what he wrote. Nothing empty between them
 *   · only the newest few show — the older ones fold into "Show 5 earlier" on top, one tap opens them — so however many
 *     pile up, the window's own top (who, what, its buttons) stays where it is. On a computer the window fits without
 *     scrolling: when what's in it is taller than the window, fewer show (the newest one always)
 * A note is always the writer's own. A day a line said ("back Tomorrow") is the day it meant when it was written */
import * as React from 'react'
import { ArrowUp, MoreHorizontal, PencilLine, Trash2 } from 'lucide-react'
import { Avatar, Button, TextArea, NO_SUGGEST } from '@/tileos/components/ui/core'
import { Menu, MenuItem, WinCtx } from '@/tileos/components/ui/overlay'
import { createPortal } from 'react-dom'
import { Mic, addSaid } from '@/tileos/components/ui/mic'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY, addDays, dow, md, isoFromLabel } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'

export type NoteLine = { date: string; who: string; text: string; time?: string; note?: boolean }

const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
/** a day a line said, as it was meant the day it was written: "Tomorrow" written on Dec 1 is Dec 2, "Thu" the Thursday
 *  after it. A day already said ("Dec 3") stays as it is */
export function dayThen(word: string, written?: string): string {
  const w = (word || '').trim()
  const base = written ? isoFromLabel(written) : undefined
  if (!base) return w
  const l = w.toLowerCase()
  let iso: string | undefined
  if (l === 'today' || l === 'now') iso = base
  else if (l === 'tomorrow') iso = addDays(base, 1)
  else if (l === 'next mon' || l === 'next week') { iso = addDays(base, 1); while (dow(iso) !== 1) iso = addDays(iso, 1) }
  else if (l === 'in 2 weeks') iso = addDays(base, 14)
  else {
    const k = DOWS.findIndex((d) => l.startsWith(d))
    if (k >= 0 && l.length <= 9) { iso = addDays(base, 1); while (dow(iso) !== k) iso = addDays(iso, 1) }
  }
  return iso ? md(iso) : w
}
/** the first letter small, unless it's a word in capitals ("GC", "PO") or a name */
const small = (t: string) => (/^[A-Z][a-z]/.test(t) && !Object.values(PEOPLE).some((p) => p && t.startsWith(p.short + ' ')) ? t.charAt(0).toLowerCase() + t.slice(1) : t)
/* the words a line starts with that say what someone did ("Ordered", "Sent back to Dee") — said after their name */
const DID = /^(?:[A-Z][a-z]+ed|Sent|Told|Went|Got|Paid|Made|Put|Set|Took|Gave|Said|Bought|Brought|Left|Met|Kept|Found|Fixed)\b/

/** what happened, said plainly — "Yaakov gave you this to-do", "You moved it to Dec 3", "You told Philip. Check back
 *  Dec 2" */
export function eventWords(l: NoteLine, me: PersonKey, owner?: string): string {
  const name = l.who === me ? 'You' : l.who === 'system' ? '' : PEOPLE[l.who as PersonKey]?.short || l.who
  const N = name || 'Tile OS'
  const t = (l.text || '').trim()
  const mine = PEOPLE[me]
  /* someone named in it who is you: "you" */
  const you = (x: string) => { const y = x.trim(); return mine && (y === mine.name || y === mine.short) ? 'you' : y }
  const back = (d: string) => `Check back ${dayThen(d, l.date)}`
  let m: RegExpMatchArray | null
  if (/^Created\b/.test(t)) return !name ? 'Made by Tile OS' : owner && owner === me && l.who !== me ? `${name} gave you this to-do` : `${name} made this to-do`
  if ((m = t.match(/^Moved to ([^.]+?)\.?(?: It was late)?$/))) return `${N} moved it to ${/^later\b/i.test(m[1]) ? m[1].toLowerCase() : dayThen(m[1], l.date)}`
  if ((m = t.match(/^Due (.+)$/))) return `${N} set it for ${dayThen(m[1], l.date)}`
  if ((m = t.match(/^Time: (.+)$/))) return `${N} set the time to ${m[1]}`
  if (/^No set time$/.test(t)) return `${N} took the time off it`
  if ((m = t.match(/^Handed to (.+)$/))) { const to = you(m[1]); return to === 'you' ? (l.who === me ? 'You took it over' : `${N} gave it to you`) : `${N} gave it to ${PEOPLE[Object.keys(PEOPLE).find((k) => PEOPLE[k as PersonKey]?.name === to) as PersonKey]?.short || to}` }
  if ((m = t.match(/^Handed from (.+?) to (.+)$/))) return `${N} moved it from ${you(m[1])} to ${you(m[2])}`
  if (/^(Taken over|Took it over)\b/.test(t)) return `${N} took it over`
  if ((m = t.match(/^Reminded (.+)$/))) return `${N} reminded ${you(m[1])}`
  if ((m = t.match(/^Checked in with (.+)$/))) return `${N} checked in with ${you(m[1])}`
  if ((m = t.match(/^Waiting on (.+)$/))) return `${N} marked it waiting on ${you(m[1])}`
  if (/^Urgent$/.test(t)) return `${N} made it urgent`
  if (/^Not urgent any more$/.test(t)) return `${N} made it not urgent`
  if (/^(Marked done|Done)$/.test(t)) return `${N} marked it done`
  if ((m = t.match(/^Done · (.+)$/))) return `${N} marked it done: ${m[1]}`
  if (/^(Back to needs action|Reopened)\b/.test(t)) return `${N} opened it again`
  if ((m = t.match(/^(Pinned to|Unpinned from) (.+)$/))) return `${N} ${m[1].toLowerCase().replace('pinned to', 'pinned it to').replace('unpinned from', 'took it off')} ${m[2]}`
  if ((m = t.match(/^Merged in the same to-do: (.+)$/))) return `Tile OS put in the same to-do: ${m[1]}`
  /* what was done, and the day it comes back: "Told Philip · back Tomorrow" */
  if ((m = t.match(/^(.+?) · back (.+)$/))) {
    const what = m[1]
    let w: RegExpMatchArray | null
    if ((w = what.match(/^Told (.+)$/))) return `${N} told ${you(w[1])}. ${back(m[2])}`
    if (/^Told$/.test(what)) return `${N} told them. ${back(m[2])}`
    if (/^Not yet$/.test(what)) return `${N} said it’s not done yet. ${back(m[2])}`
    if (/^Still waiting$/.test(what)) return `${N}: still waiting. ${back(m[2])}`
    if (/^Not here yet$/.test(what)) return `${N}: not here yet. ${back(m[2])}`
    if (/^Being fixed$/.test(what)) return `${N}: being fixed. ${back(m[2])}`
    if (/^(Set aside|Moved to later)$/.test(what)) return `${N} set it aside. Back ${dayThen(m[2], l.date)}`
    return `${DID.test(what) ? `${N} ${small(what)}` : `${N}: ${small(what)}`}. ${back(m[2])}`.replace(/ · /g, ', ')
  }
  /* a line that's a whole sentence of its own ("Philip is watching it now"): as it is */
  if (/(follows it( now)?|stopped following|is watching it( now)?|stopped watching| can do it too| taken off it)$/.test(t)) return t
  const said = t.replace(/ · /g, ', ')
  return DID.test(t) ? `${N} ${small(said)}` : name ? `${N}: ${small(said)}` : said
}

/** the box to write a note: a soft rounded line — the mic to say it, the arrow to add it */
function NoteBox({ kind, focus, placeholder, onAdd }: { kind: string; focus?: boolean; placeholder?: string; onAdd: (text: string) => void }) {
  const [text, setText] = React.useState('')
  const add = () => { const v = text.trim(); if (!v) return; onAdd(v); setText('') }
  const ready = !!text.trim()
  return (
    <div className="mt-3 sm:mt-2.5" data-note-box data-note-open>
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
  )
}

export function Notes({ notes, events, isNote, onAdd, me, kind, className, focus, placeholder, owner, toNewest, onEdit, onDelete }: {
  notes: NoteLine[]
  /** (Dec 7) everything that happened to it, notes too, in order — the history is built from it (a task) */
  events?: NoteLine[]
  /** which of the events are notes (what people wrote) — the rest are plain sentences */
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
  /** (Dec 8) your own note changed, or taken off */
  onEdit?: (l: NoteLine, text: string) => void
  onDelete?: (l: NoteLine) => void
}) {
  const [editing, setEditing] = React.useState<{ i: number; text: string } | null>(null)
  const win = React.useContext(WinCtx)
  const yesterday = md(addDays(TODAY, -1))
  const today = md(TODAY)
  const chat = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!toNewest) return
    /* after the window has opened (it slides in): the last note in view — only as far as it takes, the top stays */
    const t = setTimeout(() => chat.current?.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 350)
    return () => clearTimeout(t)
  }, [toNewest])
  /* everything in order (a task), or just the notes */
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
  if (!lines.length && !onAdd) return null
  let lastDay = ''
  /* the day's column: wide enough for "Yesterday" */
  const ROW = 'grid grid-cols-[4.25rem_minmax(0,1fr)] gap-x-3 max-sm:grid-cols-[4rem_minmax(0,1fr)]'
  return (
    <div className={className} {...{ [`data-${kind}-notes`]: '' }}>
      {lines.length > 0 && (
        <div ref={chat} className="flex flex-col" {...{ [`data-${kind}-log`]: '' }} data-chat>
          {folded > 0 && (
            <div className={cn(ROW, 'mb-1.5')}>
              <span />
              <button type="button" onClick={() => setEvery(true)} className="justify-self-start rounded-md py-1 text-[0.875rem] font-semibold text-brand-700 transition hover:underline" data-chat-earlier={folded}>Show {folded} earlier</button>
            </div>
          )}
          {lines.map((l, i) => {
            const day = l.date && l.date !== lastDay ? dayOf(l.date) : ''
            if (l.date) lastDay = l.date
            const mine = l.who === me
            const known = !!PEOPLE[l.who as PersonKey]
            /* a new day: a little room over it */
            const gap = day && i > 0 ? 'mt-2.5 sm:mt-2' : ''
            const dayCell = <span className={cn('text-[0.8125rem] font-medium leading-5 text-faint tnum', !l.sys && 'pt-2.5 sm:pt-2')} {...(day ? { 'data-chat-day': '' } : {})}>{day}</span>
            if (l.sys) return (
              <div key={i} className={cn(ROW, 'items-baseline py-[0.1875rem]', gap)} title={l.time || undefined} data-chat-event>
                {dayCell}
                <span className="min-w-0 break-words text-[0.875rem] leading-[1.45] text-ink-2 sm:text-[0.84375rem]" data-chat-event-words>{eventWords(l, me, owner)}</span>
              </div>
            )
            return (
              <div key={i} className={cn(ROW, 'py-1', gap)} data-chat-note={mine ? 'mine' : l.who}>
                {dayCell}
                <div className={cn('flex min-w-0 items-start gap-2.5 sm:[&_[data-avatar]]:!h-[1.625rem] sm:[&_[data-avatar]]:!w-[1.625rem] [&>[data-avatar]]:mt-1', mine && 'justify-end')}>
                  {!mine && (known ? <Avatar who={l.who as PersonKey} size={30} /> : <span className="inline-flex h-[1.875rem] w-[1.875rem] shrink-0 items-center justify-center rounded-full bg-wash-2 text-[0.6875rem] font-semibold text-muted">OS</span>)}
                  {/* (Dec 8) your own: ··· to change it or take it off */}
                  {mine && (onEdit || onDelete) && editing?.i !== i && (
                    <Menu align="end" width={180} trigger={<button type="button" aria-label="This note" className="mt-1.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-faint transition hover:bg-black/[.05] hover:text-ink" data-note-more><MoreHorizontal className="h-4 w-4" /></button>}>
                      {onEdit && <MenuItem icon={<PencilLine className="h-4 w-4" />} onSelect={() => setEditing({ i, text: l.text })} data-note-edit>Edit</MenuItem>}
                      {onDelete && <MenuItem icon={<Trash2 className="h-4 w-4" />} danger onSelect={() => onDelete(l)} data-note-delete>Delete</MenuItem>}
                    </Menu>
                  )}
                  {editing?.i === i ? (
                    <div className="flex w-full max-w-[88%] flex-col gap-2" data-note-editing>
                      <TextArea value={editing.text} onChange={(e) => setEditing({ i, text: e.target.value })} autoFocus rows={2} aria-label="Change the note" className="min-h-[4.5rem] text-[0.9375rem]" />
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button size="sm" variant="primary" disabled={!editing.text.trim()} onClick={() => { onEdit?.(l, editing.text); setEditing(null) }} data-note-save>Save</Button>
                      </div>
                    </div>
                  ) : (
                  <div className={cn('flex min-w-0 max-w-[88%] flex-col', mine && 'items-end')}>
                    <div className={cn('max-w-full whitespace-pre-wrap break-words px-3.5 py-2.5 text-[0.96875rem] leading-[1.45] sm:px-3 sm:py-2 sm:text-[0.9375rem] sm:leading-[1.4]', mine ? 'rounded-[1.125rem_1.125rem_0.375rem_1.125rem] bg-brand-50 text-[#13265e]' : 'rounded-[1.125rem_1.125rem_1.125rem_0.375rem] bg-wash text-ink')} data-note-words>{l.text}</div>
                    {/* who wrote it (not you) and its time — its day is on the left, never said again here */}
                    {(() => {
                      const said = [mine ? '' : PEOPLE[l.who as PersonKey]?.short || (l.who === 'system' ? 'Tile OS' : l.who), l.time || '', (l as NoteLine & { edited?: boolean }).edited ? 'edited' : ''].filter(Boolean).join(' · ')
                      return said ? <div className={cn('mt-1 px-1 text-[0.78125rem] text-faint tnum sm:mt-0.5', mine && 'text-right')} data-note-by>{said}</div> : null
                    })()}
                  </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {/* the box: right under the last line — nothing empty between them. (Dec 8, 18:30) beside Today's list the window is
          the whole height: the box at its bottom, like any chat */}
      {onAdd && (win?.docked && win.bottom
        ? createPortal(<div className="px-[1.375rem] pb-4 pt-1" data-note-box-bottom><NoteBox kind={kind} focus={focus} placeholder={placeholder} onAdd={onAdd} /></div>, win.bottom)
        : <NoteBox kind={kind} focus={focus} placeholder={placeholder} onAdd={onAdd} />)}
    </div>
  )
}
