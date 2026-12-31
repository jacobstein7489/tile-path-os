/* The top of every window that opens from a list — a task, a step, waiting on the GC — the same every time:
 *   what it is (Task, Change order, Waiting on the GC, Getting ready · Installer) and its project (tap: the project)
 *   the thing to do (big)
 *   (Dec 1) one row of small round chips under it, always in this order, each its icon and a few words — the same
 *   height and the same letters, no names on the left, no gaps:
 *     who does it  — their circle
 *     when         — its day (and its time)
 *     where it stands — waiting on someone, being fixed, done (only when there's something to say)
 *     where        — the room, the wall (when it's about one)
 *     watching     — the circles of who else sees it
 *   a problem, in red, when there is one
 * Each chip is what you tap to change it (where you may): who does it gives it to someone else (you, to take it over);
 * when moves it; watching adds or takes off people. The buttons are at the bottom of the window — on every window.
 * A window with lines of its own (a PO's total, a bill's invoice) has them as lines, a name on the left of each. */
import * as React from 'react'
import type { StarPick } from './star'
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, MoreHorizontal, Trash2, X, Plus, BellRing } from 'lucide-react'
import { Avatar, Button, ROUND_BTN } from '@/tileos/components/ui/core'
import { Pop, MonthCal, TimeList, Menu, MenuItem, MenuSep, WinCtx, TheirsCtx } from '@/tileos/components/ui/overlay'
import { Stone } from '@/tileos/components/ui/stone'
import { isoFromLabel, pickedLabel, dayShort } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'
import { TILE_CHIP, TILE_CHIP_TAP } from '@/tileos/components/ui/chip'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { shutDock, dockHost } from '@/tileos/lib/dock'

export type WinTone = 'late' | 'warn' | 'ok' | 'quiet'

/** who it can be given to: you first ("Me"), then the rest */
export type WhoPick = { people: PersonKey[]; me: PersonKey; current?: PersonKey; onPick: (p: PersonKey) => void; /** more than one can do it — whoever gets to it first (a task; a step has one) */ also?: PersonKey[]; onAlso?: (p: PersonKey) => void
  /** nobody yet is a choice too ("Not decided yet" — a touch-up) */ onNone?: () => void; noneLabel?: string }
/** the day it's on: tap it, pick another */
export type WhenPick = {
  value?: string
  onPick: (label: string) => void
  presets?: string[]
  /** over the days: "Move it to" unless it says */
  title?: string
  /** its time of day ("9:00 AM"), and how to change it — none: any time */
  time?: string
  onTime?: (t?: string) => void
  /** the day and the time together, in one change (a meeting) — instead of onPick and onTime */
  onSet?: (label: string, time?: string) => void
  /** the times to pick from (every half hour unless it says) */
  times?: string[]
  /** a time is a must (a meeting): no "Any time" */
  needTime?: boolean
  /** its day and time taken off altogether ("No day") — a to-do; a meeting always has its day */
  onClear?: () => void
}
/** "9:00 AM" — minutes from midnight in the words a time is picked in */
export const clock = (m: number) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`
/** the times a thing can be at — every half hour, 6 in the morning to 8 at night */
export const TIMES = Array.from({ length: 29 }, (_, i) => 6 * 60 + i * 30).map(clock)
/** who's watching it: their circles; + to add someone or take them off (you only yourself, unless it's yours to say) */
export type WatchPick = { people: PersonKey[]; me: PersonKey; current: PersonKey[]; onToggle: (p: PersonKey) => void; /** anyone can be added (its person, the admin) — else only you */ anyone: boolean; /** whoever does it — not on the list: they do it, they don't watch it */ doers?: PersonKey[] }
/** what kind of thing it is — its icon and its name */
export type WinKind = { icon?: React.ReactNode; label: string }

/** a value you tap to change it: plain words, a soft wash when pointed at — the same size and place on every line */
/* its arrow only when you point at it (or tab to it): at rest the values line up with nothing trailing after them —
 * arrows after words of different lengths never line up (a phone: no arrows, tap the value) */
/* (Dec 1) what can be changed looks like it: a light rounded box with its small arrow always showing (a phone has no
   pointing to show it) — the same tap-to-change look as the + New forms */
export const CHIP = cn(TILE_CHIP, TILE_CHIP_TAP, 'group/val h-auto min-h-8 py-1 leading-snug max-sm:min-h-9 [&>svg:last-child]:text-faint')

/** a list in a window (to-dos, touch-ups): every line on the same lines as the window's top — its tick under their
 *  marks, its words under their names; then who and its day, each in a column of its own (straight down every line),
 *  ··· last. One line each, a thin line between. A phone: who and the day under the words */
export const WIN_LIST_ROW = 'border-t border-line-2 px-6 py-0 max-sm:px-4 max-sm:py-1.5'
export const WIN_LIST_GRID = 'grid min-h-8 grid-cols-[1rem_minmax(0,1fr)_2rem_6rem_2rem] items-center gap-x-2.5 max-sm:grid-cols-[1rem_minmax(0,1fr)_2rem] sm:min-h-[2.125rem] sm:gap-x-2'
/** its tick: round, the size of the marks above it, centered under them */
export const WIN_TICK = 'relative inline-flex h-[1.1875rem] w-[1.1875rem] shrink-0 items-center justify-center justify-self-center rounded-full transition before:absolute before:-inset-2.5'
/** a line with a mark first (a person's circle, a number on the route): the mark under the marks above, the words under
 *  their names, what to do with it at the right edge — the same lines as a to-do's list */
export const WIN_ROW = 'border-t border-line-2 px-6 py-1.5 max-sm:px-4 max-sm:py-2'
export const WIN_ROW_GRID = 'grid grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-x-2.5'
/** (Dec 31) the same line with who and when under its words, by name, at every size (a touch-up) */
export const WIN_TWO = 'grid min-h-8 grid-cols-[1rem_minmax(0,1fr)_2rem] items-center gap-x-2.5 sm:min-h-[2.125rem]'
/** who and the day: two columns of the line — a phone: one row under the words (the line's ··· stays on top) */
export const WIN_CELLS = 'contents max-sm:col-start-2 max-sm:row-start-2 max-sm:-mt-1.5 max-sm:flex max-sm:min-w-0 max-sm:items-center max-sm:gap-1'
export const WIN_MORE = 'max-sm:col-start-3 max-sm:row-start-1'
/** under the words (where it is, what it waits on, its photos): in line with the words */
export const WIN_UNDER = 'pl-[1.625rem]'

/** one person in a list of people — the same row in Who does it and in Who's watching: the mark (round: one; square:
 *  any), their circle, their name */
function PersonOption({ p, me, on, round, lock, onClick, attrs }: { p: PersonKey; me: PersonKey; on: boolean; round?: boolean; lock?: boolean; onClick: () => void; attrs: Record<string, string> }) {
  return (
    <button type="button" role={round ? 'radio' : 'checkbox'} aria-checked={on} aria-disabled={lock || undefined} title={lock ? 'It’s theirs. To give it to someone else, turn off “More than one”' : undefined} onClick={lock ? undefined : onClick} className={cn('flex min-h-9 w-full items-center gap-3 rounded-lg px-2 py-1 text-left text-[0.9375rem] text-ink transition', lock ? 'cursor-default' : 'hover:bg-wash', on && round && 'bg-brand-50/60 hover:bg-brand-50')} {...attrs}>
      {round
        ? <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full border', on ? 'border-brand-600 bg-brand-600' : 'border-[#c9ced6] bg-white')}>{on && <span className="h-[0.4375rem] w-[0.4375rem] rounded-full bg-white" />}</span>
        : <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-[0.3125rem] border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9ced6] bg-white')}>{on && <Check className="h-3 w-3" strokeWidth={3.2} />}</span>}
      <Avatar who={p} size={22} /><span className={cn('min-w-0 flex-1 break-words', on && round && 'font-medium')}>{p === me ? 'Me' : PEOPLE[p]?.name || p}</span>
    </button>
  )
}
/** the top of a list of people: what it is, and one quiet line on what it means */
const PeopleHead = ({ title, sub }: { title: string; sub: string }) => (
  <>
    <div className="text-[0.875rem] font-semibold text-ink">{title}</div>
    <div className="mb-2 mt-0.5 text-[0.8125rem] text-muted">{sub}</div>
  </>
)

/** who does it: you first ("Me"), then the rest — one person; the same in a window and on a list, and the same look as
 *  Who's watching */
export function WhoMenu({ pick, trigger }: { pick: WhoPick; trigger: React.ReactElement }) {
  const [open, setOpen] = React.useState(false)
  const also = (pick.also || []).filter((p) => p !== pick.current)
  /* one person (tap: they do it), or more than one — tick each: it's on each one's Today, whoever gets to it first */
  const [many, setMany] = React.useState(also.length > 0)
  React.useEffect(() => { if (open) setMany(also.length > 0) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (p: PersonKey) => {
    if (!many) { setOpen(false); if (p !== pick.current) pick.onPick(p); return }
    if (p !== pick.current) pick.onAlso?.(p)
  }
  const flip = () => {
    /* back to one: the others come off it */
    if (many) also.forEach((p) => pick.onAlso?.(p))
    setMany(!many)
  }
  return (
    /* the top and the switch always show; when the screen is short, just the names scroll between them */
    <Pop open={open} onOpenChange={setOpen} align="start" width={300} trigger={trigger} className="flex flex-col overflow-hidden">
      <div className="shrink-0"><PeopleHead title="Who does it" sub={many ? 'Each one ticked has it. Whoever gets to it first.' : 'One person. It’s on their Today.'} /></div>
      <div className="scroll-soft -mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain" role={many ? 'group' : 'radiogroup'} data-who-options>
        {/* nobody yet — when that's a choice */}
        {pick.onNone && !many && (
          <button type="button" role="radio" aria-checked={!pick.current} onClick={() => { setOpen(false); if (pick.current) pick.onNone!() }} className={cn('flex min-h-9 w-full items-center gap-3 rounded-lg px-2 py-1 text-left text-[0.9375rem] text-ink transition hover:bg-wash', !pick.current && 'bg-brand-50/60 hover:bg-brand-50')} data-who-option="none">
            <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full border', !pick.current ? 'border-brand-600 bg-brand-600' : 'border-[#c9ced6] bg-white')}>{!pick.current && <span className="h-[0.4375rem] w-[0.4375rem] rounded-full bg-white" />}</span>
            <span className="inline-flex h-[1.375rem] w-[1.375rem] shrink-0 rounded-full border border-dashed border-[#bdb6aa]" aria-hidden />
            <span className={cn('min-w-0 flex-1 truncate', !pick.current && 'font-medium')}>{pick.noneLabel || 'Nobody yet'}</span>
          </button>
        )}
        {[pick.me, ...pick.people.filter((p) => p !== pick.me)].map((p) => (
          <PersonOption key={p} p={p} me={pick.me} on={p === pick.current || (many && also.includes(p))} round={!many} lock={many && p === pick.current} onClick={() => tap(p)} attrs={{ 'data-who-option': p }} />
        ))}
      </div>
      {pick.onAlso && (
        <button type="button" role="switch" aria-checked={many} onClick={flip} className="-mx-1 mt-1.5 flex min-h-10 w-[calc(100%+0.5rem)] shrink-0 items-center gap-3 rounded-lg border-t border-line-2 px-2 pt-1.5 text-left text-[0.875rem] text-ink-2 transition hover:bg-wash" data-who-many>
          <span className={cn('relative inline-flex h-[1.125rem] w-8 shrink-0 rounded-full transition-colors', many ? 'bg-brand-600' : 'bg-[#d5d0c7]')}><span className={cn('absolute top-0.5 h-[0.875rem] w-[0.875rem] rounded-full bg-white shadow-sm transition-all', many ? 'left-[0.9375rem]' : 'left-0.5')} /></span>
          <span className="min-w-0 flex-1">More than one can do it</span>
        </button>
      )}
    </Pop>
  )
}
/** the top of a window that's a list of things (Visit the jobs, Installer pay, a check-in, the daily updates, things to
 *  bring, one step on many projects): the same top as a to-do's — what it is and where, the thing to do, who and when */
export function ListHead({ kind, title, sub, who, me, when, whenTone, status, statusTone, place = 'Company', onPlace, attrs, more, actions, whoPick, whenPick, first, whoLabel }: {
  kind: WinKind; title: React.ReactNode; sub?: React.ReactNode; who?: PersonKey; me?: PersonKey; when?: React.ReactNode; whenTone?: WinTone
  /** (Dec 8) Who and When tapped to change them — for every one on the list */ whoPick?: WhoPick; whenPick?: WhenPick
  status?: React.ReactNode; statusTone?: WinTone; place?: React.ReactNode; onPlace?: () => void; attrs?: Record<string, string | undefined>
  /** (Dec 1) its ··· (Ignore) */ more?: React.ReactNode[]
  /** (Dec 1) its tiles (WinTile) */ actions?: React.ReactNode
  /** (Dec 31) a line over them (who fixes the touch-ups), and what who is called then ("Who checks it") */ first?: React.ReactNode; whoLabel?: string
}) {
  /* (Dec 28) yours, today: not said. Someone else's, late, or to change: said */
  const w = who && (who !== me || whoPick) ? who : undefined, d = when && (whenPick || whenTone === 'late' || !/^today\b/i.test(String(when))) ? when : undefined
  return <WinHead kind={kind} place={place} onPlace={onPlace} title={title} sub={sub} who={w} whoText={w ? (w === me ? 'You' : PEOPLE[w]?.short || w) : undefined} state={d} tone={whenTone} status={status} statusTone={statusTone} attrs={attrs} moreItems={more?.length ? more : undefined} actions={actions} whoPick={whoPick} whenPick={whenPick} firstRows={first} whoLabel={whoLabel} />
}

/** its day (and its time): tap, pick — like any calendar. The usual days as one tap each on top, the month under them,
 *  the times beside it. Without times a day is one tap and it's set; with them, the day and then the time (the time
 *  sets both), or Done — tapping away keeps what's picked, Esc leaves it as it was. The same in a window and on a list */
export function WhenPop({ pick, trigger }: { pick: WhenPick; trigger: React.ReactElement }) {
  const [open, setOpen] = React.useState(false)
  const timed = !!(pick.onTime || pick.onSet)
  const day0 = isoFromLabel(pick.value)
  const [day, setDay] = React.useState(day0)
  const [time, setTime] = React.useState(pick.time)
  const esc = React.useRef(false)
  /* what's picked goes in: only what changed; a meeting's day and time in one go */
  const finish = (d = day, t = time) => {
    const dayMoved = !!d && d !== day0
    const timeMoved = timed && (t || '') !== (pick.time || '')
    if (!dayMoved && !timeMoved) return
    const label = d ? pickedLabel(d) : pick.value || 'Today'
    if (pick.onSet) { pick.onSet(label, t); return }
    if (dayMoved) pick.onPick(label)
    if (timeMoved) pick.onTime?.(t)
  }
  const change = (o: boolean) => {
    if (o) { setDay(isoFromLabel(pick.value)); setTime(pick.time); esc.current = false }
    else if (!esc.current) finish()
    setOpen(o)
  }
  const close = () => setOpen(false)
  const pickDay = (iso: string) => { if (timed) setDay(iso); else { close(); finish(iso) } }
  const presets = pick.presets || ['Today', 'Tomorrow', 'Next Mon', 'In 2 weeks']
  const said = [day ? dayShort(day) : '', time || (timed && !pick.needTime ? 'Any time' : '')].filter(Boolean).join(' · ')
  return (
    <Pop open={open} onOpenChange={change} onEscape={() => { esc.current = true }} align="start" width={timed ? 492 : 332} trigger={trigger} className="p-0" sheet>
      <div className="px-4 pb-1 pt-3.5 text-[0.875rem] font-semibold text-ink">{pick.title || (timed ? 'When' : 'Move it to')}</div>
      <div className="flex flex-wrap gap-1.5 px-4 pb-3 pt-1.5 no-scrollbar max-sm:flex-nowrap max-sm:overflow-x-auto" data-when-presets>
        {presets.map((p) => {
          const iso = isoFromLabel(p)
          const on = !!iso && iso === day
          return <button key={p} type="button" onClick={() => iso && pickDay(iso)} className={cn('inline-flex h-8 items-center rounded-lg px-3 text-[0.8125rem] font-medium transition-colors max-sm:px-2.5', on ? 'bg-brand-600 text-white' : 'bg-wash text-ink-2 hover:bg-wash-2')} data-when-preset={p}>{p}</button>
        })}
      </div>
      <div className={cn('flex border-t border-line-2', timed ? 'max-sm:flex-col' : '')}>
        <MonthCal value={day} onPick={pickDay} className={cn('px-3 pb-3 pt-2.5', timed && 'sm:w-[18.75rem] sm:shrink-0')} />
        {timed && (
          <div className="min-w-0 flex-1 border-line-2 px-2 py-2.5 sm:border-l max-sm:border-t max-sm:px-3" data-when-times>
            <TimeList value={time} times={pick.times || TIMES} anyTime={!pick.needTime} onPick={(t) => { setTime(t); close(); finish(day, t) }} />
          </div>
        )}
      </div>
      {(timed || pick.onClear) && (
        <div className="flex items-center gap-3 border-t border-line-2 px-4 py-2.5">
          {/* no day at all (and no time): it waits under No day set */}
          {pick.onClear && <button type="button" onClick={() => { esc.current = true; close(); pick.onClear?.() }} className="shrink-0 rounded-full px-2 py-1 text-[0.8125rem] font-semibold text-muted transition hover:bg-wash hover:text-bad-600" data-when-clear>No day</button>}
          <span className="min-w-0 flex-1 truncate text-[0.875rem] font-medium text-ink" data-when-said>{said}</span>
          {timed && <Button size="sm" variant="primary" onClick={() => { close(); finish() }} data-when-done>Done</Button>}
        </div>
      )}
    </Pop>
  )
}
/** who's watching: tick people on or off (you only yourself, unless it's yours to say) — the same in a window and on a
 *  list */
export function WatchPop({ pick, trigger, align = 'start', title = 'Who’s watching', sub = 'They don’t do it. They hear when it moves.' }: { pick: WatchPick; trigger: React.ReactElement; align?: 'start' | 'end' | 'center'; title?: string; sub?: string }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Pop open={open} onOpenChange={setOpen} align={align} width={300} trigger={trigger}>
      <PeopleHead title={title} sub={sub} />
      <div className="-mx-1 flex flex-col" data-watch-list>
        {[pick.me, ...pick.people.filter((p) => p !== pick.me)].filter((p) => (pick.anyone || p === pick.me) && !pick.doers?.includes(p)).map((p) => (
          <PersonOption key={p} p={p} me={pick.me} on={pick.current.includes(p)} onClick={() => pick.onToggle(p)} attrs={{ 'data-watch-person': p }} />
        ))}
      </div>
    </Pop>
  )
}

/** words you can change right where they are: tap them, type, Enter (or tap away) keeps it — Esc puts it back. The
 *  same letters as when it's not being changed: nothing jumps */
function EditText({ value, shown, onSave, area, placeholder, label, attrs, start, onDone, center }: { value: string; /** (Dec 23) what shows until it's tapped (the AI's few words) — tapped: the words as they are, to change */ shown?: React.ReactNode; onSave: (v: string) => void; area?: boolean; placeholder?: string; label: string; attrs?: Record<string, string>; /** open, to type in right away */ start?: boolean; /** typing's over */ onDone?: () => void; /** in the middle (a window's name) */ center?: boolean }) {
  const [on, setOn0] = React.useState(!!start)
  const setOn = (x: boolean) => { setOn0(x); if (!x) onDone?.() }
  const [v, setV] = React.useState(value)
  React.useEffect(() => { if (!on) setV(value) }, [value, on])
  const keep = () => { setOn(false); if (v.trim() !== value.trim() && (area || v.trim())) onSave(v) }
  const back = () => { setV(value); setOn(false) }
  const keys = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); back() } else if (e.key === 'Enter' && !(area && e.shiftKey)) { e.preventDefault(); keep() } }
  const box = cn('-mx-2 -my-1 block w-[calc(100%+1rem)] on-paper resize-none overflow-hidden rounded-lg border border-brand-300 bg-white px-2 py-1 text-ink outline-none ring-[0.1875rem] ring-brand-50 [font:inherit] [letter-spacing:inherit]', center && 'text-center')
  /* the whole sentence, always in sight: the box grows with what's in it (Enter saves; the details take a new line
     with Shift+Enter) */
  const ref = React.useRef<HTMLTextAreaElement>(null)
  React.useLayoutEffect(() => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px` }, [v, on])
  if (on) return <textarea ref={ref} autoFocus value={v} rows={1} onChange={(e) => setV(area ? e.target.value : e.target.value.replace(/\n/g, ' '))} onBlur={keep} onKeyDown={keys} onFocus={(e) => { const n = e.target.value.length; e.target.setSelectionRange(n, n) }} placeholder={placeholder} aria-label={label} className={box} data-editing data-keep-size={area ? undefined : ''} />
  return (
    <button type="button" onClick={() => setOn(true)} title="Tap to change it" aria-label={`${label} · change it`} className={cn('-mx-2 -my-1 block w-[calc(100%+1rem)] cursor-text rounded-lg border border-transparent px-2 py-1 transition hover:bg-black/[.035] focus-visible:bg-black/[.035] focus-visible:outline-none', center ? 'text-center' : 'text-left')} {...attrs}>
      {shown || value || <span className="text-faint">{placeholder}</span>}
    </button>
  )
}

/* ================= the window (Dec 1, the new look; Dec 2, calmer) =================
 * Every window that opens from a list is one card on a light gray sheet, the same every time:
 *   on top, round and white: Back on the left (when there's somewhere to go back to); the star, ··· and ✕ on the
 *   right — the same ✕, the same size and place, as every other window
 *   its name big in the middle, and under it its project and who it's from ("828 Clyde · From Yakov, Nov 30") —
 *   (Dec 2) no colored icon over it: the words say what it is
 *   what can be done next: big tiles right under it, the main one blue (two or three — never a row of small buttons
 *   at the bottom)
 *   one white list: Who does it (their circle), When, Status, Where, Watching, Project — its name on the left, what
 *   it is on the right in gray; tap a line to change it. (Dec 2) No colored squares, no amber: red only when it's late
 *   or something's wrong
 *   the notes only when someone wrote one (else just "Add a note") */
/** (Dec 9, 13:54) the AI's pick, said a little: a small spark in the app's blue — on its line on Today, and before
 *  "Start with this" in its window */
export function AiSpark({ className, label = 'Suggested by the AI', ...rest }: { className?: string; label?: string } & Omit<React.SVGProps<SVGSVGElement>, 'ref'>) {
  const id = 'spark' + React.useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg viewBox="0 0 16 16" {...rest} className={cn('h-3.5 w-3.5 shrink-0', className)} role="img" aria-label={label} data-ai-spark>
      <title>{label}</title>
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7a45e6" /><stop offset="1" stopColor="#4c7dff" /></linearGradient></defs>
      <path d="M8 0.5C8.55 4.75 11.25 7.45 15.5 8 11.25 8.55 8.55 11.25 8 15.5 7.45 11.25 4.75 8.55 0.5 8 4.75 7.45 7.45 4.75 8 0.5Z" fill={`url(#${id})`} />
    </svg>
  )
}
/* (Dec 28, Jacob: "it doesn't look sexy… we need to strip this… beautiful, clean, easy") a window is one sheet of paper under
   Cobblestone's green: its lists are plain lines on it with a hairline between two, never a white box on a gray sheet */
export const WIN_SEP = "[&>*+*]:relative [&>*+*]:before:content-[''] [&>*+*]:before:pointer-events-none [&>*+*]:before:absolute [&>*+*]:before:left-0 [&>*+*]:before:right-0 [&>*+*]:before:top-0 [&>*+*]:before:h-px [&>*+*]:before:bg-line-2"
export const WIN_CARD = WIN_SEP
/** a window's own list of things (projects, things to bring): its lines (WIN_ROW) without their own top line, as wide as
 *  the window's words */
export const WIN_LIST_CARD = cn(WIN_CARD, '[&>*]:border-t-0 [&>*]:px-0 max-sm:[&>*]:px-0')
/** the name over one of a window's lists (a project's things to bring) */
export const WIN_CAP = 'pb-0.5 text-[0.875rem] font-semibold text-ink'
/** (was: each line's own colored square — Dec 2, gone: too many colors. Kept so the lines that still pass one work) */
export const ROW_COLOR = { who: '', when: '', status: '', where: '', watch: '', project: '', repeat: '', more: '' } as const
/** (Dec 2) one gray for what a line says — red only when it's late or wrong */
const rowTone = (tone?: WinTone) => (tone === 'late' ? 'font-medium text-bad-600' : 'text-muted')
type RowProps = { k: string; /** (Dec 2: not shown — the name says it) */ icon?: React.ReactNode; color?: string; label: React.ReactNode; value?: React.ReactNode; tone?: WinTone; /** it opens something (its arrow shows) */ tap?: boolean } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'value'>
/** (Dec 3) a window's facts — who, when, where it stands, watching — as one line of small chips under its name, not a
 *  list of lines. A WinRow inside it draws itself as a chip */
const AsChip = React.createContext<false | true | 'prop'>(false)
/** (Dec 7) a fact's line in the window's one list: its name on the left (all names in one column), what it is beside
 *  it — red only when it's late, green when it's done */
const factTone = (tone?: WinTone) => (tone === 'late' ? 'text-bad-600' : tone === 'ok' ? 'text-[#2c8a5b]' : 'text-ink')
/** the facts' name column: the same width on every line, a phone a little narrower */
const PROP_NAME = 'w-[8.5rem] shrink-0 text-[0.9375rem] font-normal text-muted max-sm:w-[7.25rem]'
const PROP_LINE = 'relative flex min-h-13 w-full items-center gap-3 py-1.5 text-left leading-snug sm:min-h-[2.875rem] sm:py-1'
const chipTone = (tone?: WinTone) => (tone === 'late' ? 'font-medium text-bad-600' : tone === 'warn' ? 'text-warn-700' : 'text-ink-2')
/** one line of the white list: its name, what it is on the right in gray — tapped, it opens (its arrow) */
export const WinRow = React.forwardRef<HTMLButtonElement, RowProps>(function WinRow({ k, icon: _icon, color: _color, label, value, tone, tap, className, ...rest }, ref) {
  const chip = React.useContext(AsChip)
  /* (Dec 24, Jacob: "make sure everything is perfectly symmetrical… consistent") a window's own lines (a meeting's who,
     with, when, where; a PO's) look the same as a to-do's: its name on the left, what it is beside it */
  if (chip === 'prop' || !chip) {
    const pbody = (
      <>
        <span className={PROP_NAME} data-win-label={k}>{label}</span>
        <span className={cn('flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-left text-[1rem] font-medium sm:text-[0.9375rem]', factTone(tone))} data-win-value={k}>{value}</span>
        {tap && <ChevronRight className="-mr-0.5 ml-auto h-4 w-4 shrink-0 text-[#c5bfb4]" aria-hidden />}
      </>
    )
    if (tap) return <button ref={ref} type="button" className={cn(PROP_LINE, 'transition-colors hover:bg-black/[.035] focus-visible:bg-black/[.045] focus-visible:outline-none active:bg-black/[.05]', className)} data-win-line={k} {...rest}>{pbody}</button>
    const { title: ptitle, ...pattrs } = rest as Record<string, unknown>
    return <div className={cn(PROP_LINE, className)} data-win-line={k} title={ptitle as string | undefined} {...Object.fromEntries(Object.entries(pattrs).filter(([a]) => a.startsWith('data-') || a.startsWith('aria-')))}>{pbody}</div>
  }
  if (chip) {
    /* a chip: what it is says itself (who, watching, where it stands, repeats, a plain When) — else its name first */
    const quiet = ['who', 'watch', 'status', 'extra'].includes(k) || (k === 'when' && label === 'When')
    const cbody = (
      <>
        {!quiet && <><span className="text-muted" data-win-label={k}>{label}</span><span className="text-faint" aria-hidden>·</span></>}
        <span className={cn('flex min-w-0 flex-wrap items-center gap-1.5', chipTone(tone))} data-win-value={k}>{value}</span>
        {tap && <ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" aria-hidden />}
      </>
    )
    const ccls = cn('inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full bg-pure px-3 py-1 text-left text-[0.875rem] leading-snug shadow-[0_1px_2px_rgba(0,0,0,.06)]', className)
    if (tap) return <button ref={ref} type="button" className={cn(ccls, 'transition-colors hover:bg-[#f7f6f3] focus-visible:bg-wash focus-visible:outline-none active:bg-wash')} data-win-line={k} data-win-chip={k} {...rest}>{cbody}</button>
    const { title: ctitle, ...cattrs } = rest as Record<string, unknown>
    return <div className={ccls} data-win-line={k} data-win-chip={k} title={ctitle as string | undefined} {...Object.fromEntries(Object.entries(cattrs).filter(([a]) => a.startsWith('data-') || a.startsWith('aria-')))}>{cbody}</div>
  }
  const body = (
    <>
      <span className="shrink-0 text-ink" data-win-label={k}>{label}</span>
      <span className={cn('flex min-w-0 flex-1 flex-wrap items-center justify-end gap-x-2 gap-y-1 text-right', rowTone(tone))} data-win-value={k}>{value}</span>
      {tap && <ChevronRight className="-mr-1 h-[1.0625rem] w-[1.0625rem] shrink-0 text-[#c5c0b6]" aria-hidden />}
    </>
  )
  const cls = cn('flex min-h-[3.25rem] w-full items-center gap-3 px-4 py-2 text-left text-[1rem] leading-snug sm:min-h-11 sm:py-1.5', className)
  if (tap) return <button ref={ref} type="button" className={cn(cls, 'transition-colors hover:bg-[#faf9f7] focus-visible:bg-wash focus-visible:outline-none active:bg-wash')} data-win-line={k} {...rest}>{body}</button>
  const { title, ...attrs } = rest as Record<string, unknown>
  return <div className={cls} data-win-line={k} title={title as string | undefined} {...Object.fromEntries(Object.entries(attrs).filter(([a]) => a.startsWith('data-') || a.startsWith('aria-')))}>{body}</div>
})
type TileProps = { icon?: React.ReactNode; /** the main thing to do: blue */ main?: boolean; /** it opens a short list (its small arrow) */ menu?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>
/** a big tile under the window's name — what can be done next: its icon over its word; the main one blue */
/** a tile's look (a link can wear it too: Start in Google Maps). (Dec 28) On the green: the main one cream, the only light
 *  thing there; the others see-through */
export const tileCls = (main?: boolean) => cn('inline-flex min-h-12 min-w-0 flex-row items-center justify-center gap-2 rounded-[0.875rem] px-3 py-1.5 text-center text-[0.9375rem] font-semibold leading-tight transition-colors disabled:pointer-events-none disabled:opacity-50 [&>svg]:h-[1.0625rem] [&>svg]:w-[1.0625rem] [&>svg]:shrink-0 [&>svg]:[stroke-width:2.2]',
  'sm:min-h-10 sm:rounded-full sm:px-5',
  main ? 'bg-[#f7f4ed] text-forest-800 hover:bg-white active:bg-white' : 'bg-white/[.13] text-[#fbfaf7] hover:bg-white/20 active:bg-white/25')
export const WinTile = React.forwardRef<HTMLButtonElement, TileProps>(function WinTile({ icon, main, menu, children, className, ...rest }, ref) {
  return (
    <button ref={ref} type="button" data-win-tile={main ? 'main' : ''} {...rest} className={cn(tileCls(main), className)}>
      {icon}
      {/* its word, and the small arrow right after the last word (a long one goes on to a second line, arrow and all) */}
      <span className="min-w-0 break-words">{children}{menu && <ChevronDown className="ml-0.5 inline h-3.5 w-3.5 align-[-0.125rem] opacity-70" strokeWidth={2.6} />}</span>
    </button>
  )
})
/** the tiles, side by side, each as wide as the next — one alone is a wide button (its icon beside its word) */
export function WinTiles({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = React.useRef<HTMLDivElement | null>(null)
  const any = React.Children.toArray(children).length > 0
  /* (Dec 24, Jacob: "nothing in two lines") a word that doesn't fit: first a touch smaller; only past that (three long
     words on a small phone) it may go on to a second line, the way it used to */
  const fit = React.useCallback(() => {
    const el = ref.current
    if (!el) return
    el.removeAttribute('data-tight')
    for (const t of ['1', '2']) {
      if (el.scrollWidth <= el.clientWidth + 1) break
      el.setAttribute('data-tight', t)
    }
  }, [])
  React.useLayoutEffect(() => { fit() })
  React.useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => fit())
    ro.observe(el)
    ;(document as Document & { fonts?: FontFaceSet }).fonts?.ready?.then(fit).catch(() => {})
    return () => ro.disconnect()
  }, [any, fit])
  if (!any) return null
  /* (Dec 21, 22:33, Jacob: "look at the buttons. One is like 3 buttons across, one is like 1, 2, and then underneath
     it") one row on every window, each button as wide as the next — one, two or three, the main one first */
  /* (Dec 24) each as wide as the next while its words fit on one line; a longer one takes what it needs, the
     others share the rest. A computer: as wide as the widest of them, side by side on the left */
  return (
    <div ref={ref} className={cn('grid auto-cols-[minmax(max-content,1fr)] grid-flow-col gap-2 empty:hidden [&>*]:whitespace-nowrap sm:w-fit sm:max-w-full sm:auto-cols-max sm:[&>*]:min-w-[7.5rem]',
      'data-[tight]:[&>*]:gap-1 data-[tight]:[&>*]:px-1.5 data-[tight]:[&>*]:text-[0.875rem]',
      'data-[tight=2]:auto-cols-fr data-[tight=2]:[&>*]:whitespace-normal',
      className)} data-win-actions>{children}</div>
  )
}
/** (Dec 1) buttons made the old way (a step's work, a window's bottom bar) drawn as the tiles: the main one (cream) first,
 *  the others see-through; a few words that go with them on a line of their own, under them */
export const TILE_KIDS = cn(
  'flex flex-wrap gap-2 [&:not(:has(button))]:hidden [&>div:empty]:hidden',
  /* a few small choices that go with them (a PO's days): a row of their own under the tiles */
  '[&>div:not([data-step-foot])]:order-last [&>div:not([data-step-foot])]:flex [&>div:not([data-step-foot])]:basis-full [&>div:not([data-step-foot])]:flex-wrap [&>div:not([data-step-foot])]:gap-2',
  '[&>span]:order-last [&>span]:basis-full [&>span]:text-[0.875rem] [&>span]:font-normal [&>span]:text-muted',
  '[&>button]:m-0 [&>button]:inline-flex [&>button]:h-auto [&>button]:min-h-12 [&>button]:min-w-max [&>button]:max-w-none [&>button]:flex-1 [&>button]:flex-row [&>button]:items-center [&>button]:justify-center [&>button]:gap-2 [&>button]:whitespace-nowrap [&>button]:rounded-[0.875rem] [&>button]:border-0 [&>button]:!bg-white/[.13] [&>button]:bg-none [&>button]:px-3 [&>button]:py-1.5 [&>button]:text-center [&>button]:text-[0.9375rem] [&>button]:font-semibold [&>button]:leading-tight [&>button]:!text-[#fbfaf7] [&>button]:shadow-none [&>button:hover]:!bg-white/20',
  /* a phone: up to three in one row, each as wide as the next; four and more: the main one on a row of its own */
  'max-sm:[&:not(:has(>button:nth-of-type(4)))>button]:basis-0',
  'max-sm:[&:has(>button:nth-of-type(4))>button[data-variant=primary]]:basis-full',
  '[&>button>svg:first-child]:h-[1.0625rem] [&>button>svg:first-child]:w-[1.0625rem] [&>button>svg:first-child]:shrink-0 [&>button>svg:not(:first-child)]:hidden',
  '[&>button[data-variant=primary]]:order-first [&>button[data-variant=primary]]:!bg-[#f7f4ed] [&>button[data-variant=primary]]:!text-forest-800 [&>button[data-variant=primary]:hover]:!bg-white [&>button:disabled]:opacity-45',
  'sm:[&>button]:min-h-10 sm:[&>button]:min-w-[7.5rem] sm:[&>button]:flex-none sm:[&>button]:rounded-full sm:[&>button]:px-5',
)
/** the same buttons on a list's own paper (a phone, a to-do open in its list): the main one blue, the rest like Film it */
const HERE_TILES = cn(
  '[&_[data-win-tile]]:!min-h-11 [&_[data-win-tile]]:!rounded-full [&_[data-win-tile=main]]:!bg-brand-600 [&_[data-win-tile=main]]:!text-white [&_[data-win-tile=main]:active]:!bg-brand-700',
  "[&_[data-win-tile='']]:!bg-wash-2 [&_[data-win-tile='']]:!text-ink [&_[data-win-tile='']:active]:!bg-wash-3",
  '[&_[data-win-band-act]]:!min-h-11 [&_[data-win-band-act]]:!rounded-full [&_[data-win-band-act]]:!bg-wash-2 [&_[data-win-band-act]]:!text-ink',
  '[&_[data-modal-footer]_button]:!min-h-11 [&_[data-modal-footer]_button]:!rounded-full [&_[data-modal-footer]_button[data-variant=primary]]:!bg-brand-600 [&_[data-modal-footer]_button[data-variant=primary]]:!text-white',
  '[&_[data-modal-footer]_button:not([data-variant=primary])]:!bg-wash-2 [&_[data-modal-footer]_button:not([data-variant=primary])]:!text-ink',
)
/** the round white buttons on top: Back, the star, ···, ✕ — the same size as every window's ✕ (a window's own ···
 *  wears it too) */
/* (Dec 24, Jacob: "the detail sidebar… not modern, not clean") icon buttons, not filled circles: the icon alone, a soft
   square under it when pointed at */
export const WIN_ROUND = cn(ROUND_BTN, 'rounded-[0.625rem] text-ink-2 hover:bg-wash hover:text-ink active:bg-wash-2 max-sm:h-11 max-sm:w-11 max-sm:[&>svg]:h-5 max-sm:[&>svg]:w-5')
const ROUND = WIN_ROUND

/** (Dec 7) on top of a window: who or where it's about — a Talk to: the person (their circle, Call); a Go to: the place
 *  (Directions); anything else: what kind it is and its project — in its part's soft color, the same as on Today */
export type WinBand = {
  tone: 'talk' | 'go' | 'problem' | 'plain'
  /** the small word over the name — "Talk to", "Go to", "To do", "Problem" (tap it to put it in another: cat) */
  label: string
  /** who or where: "Jose (Jersey)", "15 Cedar" */
  name?: React.ReactNode
  /** its circle (a person's) — else its icon in a circle */
  face?: React.ReactNode
  icon?: React.ReactNode
  /** the band says its project: the line under its name doesn't say it again */
  hasPlace?: boolean
  /** the one thing to do right there: Call, Directions */
  action?: { label: string; href: string; icon: React.ReactNode; attr?: string }
}

export function WinHead({ kind, place, onPlace, title, sub, byline, edit, remove, removeLabel = 'Delete', moreLabel = 'More', lines, chips, rows, who, whoText, state, tone, status, statusTone, statusPick, statusIcon, where, problem, first, more, moreItems, extra, attrs, whoPick, whenPick, whoLabel = 'Who does it', stateLabel = 'When', watch, star: _star, actions, onBack, afterWhen, urgent, cat, band, topActions, notice, created, strip, remind, firstRows }: {
  /** (Dec 28) lines that come before who and when (a billing to-do: the bill, the client) */
  firstRows?: React.ReactNode
  /** (Dec 28, Jacob: "I should be able to see everybody's tasks as if they see it… all the options") someone else's: every
   *  button they have, and one more, last: Remind them */
  remind?: { who: PersonKey; onRemind: () => void }
  /** (Dec 22) its job on the first line (jobstrip) — the place isn't said again under it */
  strip?: React.ReactNode
  /** (Dec 21, Jacob: "it gotta show somewhere when it was created, the time and the day… keep it super simple") one
   *  small gray line under its facts: "Created Mon, Dec 21 at 3:40 PM by Yakov" */
  created?: React.ReactNode
  /** (Dec 7) who or where it's about, on top — else its kind and its project */
  band?: WinBand
  /** (Dec 7) a button of the place it's opened in, beside ··· (the Inbox: Archive) */
  topActions?: React.ReactNode
  /** what it is: Task, Change order, Waiting on the GC, Getting ready · Installer — its icon, in its own soft color */
  kind?: WinKind
  /** its project */
  place: React.ReactNode
  /** tap the project: open it */
  onPlace?: () => void
  title: React.ReactNode
  /** what it's about, in a line or two — right under its name */
  sub?: React.ReactNode
  /** (Dec 1) who it's from, quietly, after its project: "From Yakov, Nov 30" (not when it's your own) */
  byline?: React.ReactNode
  /** its words can be changed right here: tap the thing to do, or what it's about (nothing yet: "Add details") */
  edit?: { title: string; sub?: string; /** (Dec 23) what shows until tapped: the title and the one line the AI wrote */ shownTitle?: string; shownSub?: React.ReactNode; onTitle: (v: string) => void; onSub: (v: string) => void; /** none yet: its box only when asked for (··· → Add details) — no empty "Add details" line */ subOpen?: boolean; onSubDone?: () => void }
  /** take it off altogether — last in ···, in red (Undo in the pop-up) */
  remove?: () => void
  /** what taking it off is called ("Cancel the meeting") — Delete unless it says */
  removeLabel?: string
  /** lines of its own, each with its name on the left (a PO: its status, its total) — a white list of their own */
  lines?: React.ReactNode
  /** (was: chips of its own) lines of its own, first in the white list (a meeting: who's in it, when, where) — WinRow */
  chips?: React.ReactNode
  rows?: React.ReactNode
  /** whose it is: their circle */
  who?: PersonKey
  /** "You", "Yakov", "You or Yaakov — whoever gets to it first" */
  whoText?: React.ReactNode
  /** when: "Today", "Was due Nov 5", "Follow up Nov 18", "Needed by Nov 20" */
  state?: React.ReactNode
  tone?: WinTone
  /** where it stands: "Waiting on the plumber", "Done Nov 3", "Not yet — after the site check" */
  status?: React.ReactNode
  statusTone?: WinTone
  /** where it stands, as a line you tap to change it (a to-do: To do · On hold · Done) — in place of status */
  statusPick?: React.ReactNode
  /** the status line's icon — else one for its tone */
  statusIcon?: React.ReactNode
  /** the room, the wall */
  where?: React.ReactNode
  /** what's wrong, in a few words */
  problem?: React.ReactNode
  /** (Dec 9) one of the three to start with on Today: its number (1, 2, 3) and why */
  first?: { n: number; why?: string; next?: boolean }
  /** (Dec 21) where it stands, said once, with the one thing to do about it (Next on Today: Do it today) */
  notice?: { text: string; action?: { label: string; onClick: () => void; attr?: string } }
  /** a ··· menu of its own (a PO's) — or, the usual: */
  more?: React.ReactNode
  /** what's in ··· — with Star it and Delete, last */
  moreItems?: React.ReactNode[]
  /** what ··· is called, for a screen reader ("More for this step") */
  moreLabel?: string
  /** it repeats ("Every Monday") */
  extra?: React.ReactNode
  /** marks the checks look for */
  attrs?: Record<string, string | undefined>
  /** whose it is can be changed here */
  whoPick?: WhoPick
  /** its day can be changed here */
  whenPick?: WhenPick
  /** "Who does it" — "Who did it" once it's done */
  whoLabel?: string
  /** the When line's name ("Needed by", "When") */
  stateLabel?: string
  /** (Dec 2) a line of its own right under When (waiting on the GC: Needed by) — a WinRow */
  afterWhen?: React.ReactNode
  /** who's watching */
  watch?: WatchPick
  /** (was: its star — Dec 3: gone; Urgent is the one way to put something on top) */
  star?: StarPick
  /** (Dec 3) urgent: on top of its person's Today, in bold — the pill on top, on the left (tap to turn it on or off) */
  urgent?: { on: boolean; toggle: () => void }
  /** (Dec 3) what kind of thing it is — the small line over its name; tap it to put it in another */
  cat?: { label: string; options?: { key: string; label: string; hint?: string }[]; current?: string; onPick?: (k: string) => void }
  /** (Dec 1) what can be done next: WinTile, the main one first */
  actions?: React.ReactNode
  /** (Dec 1) something opened in its place (a month to pick from, its history): the round button on top goes back */
  onBack?: () => void
}) {
  const win = React.useContext(WinCtx)
  /* a line of someone else's Today (the crew list, the day's updates): the window doesn't know whose it is, the page does */
  const theirs = React.useContext(TheirsCtx)
  const nudge = remind || (theirs ? { who: theirs.who as PersonKey, onRemind: theirs.remind } : undefined)
  const hot = urgent || theirs?.urgent
  /* who does it: their circle (the name only for a screen reader and when pointed at); anything more than the name
     ("Nobody yet") is written */
  const whoNamed = !!whoText && !(who && typeof whoText === 'string' && (whoText === 'You' || whoText === PEOPLE[who]?.short || whoText === PEOPLE[who]?.name))
  const whoBody = (
    <>
      {who && <Avatar who={who} size={28} />}
      {/* the name: written only when it says more than the circle; else only for a screen reader */}
      {whoText && (typeof whoText === 'string'
        ? <span className={cn('min-w-0', whoNamed ? 'text-muted' : 'sr-only')} data-win-owner>{whoText}</span>
        : <span className="contents" data-win-owner>{whoText}</span>)}
    </>
  )
  const whoName = who ? (PEOPLE[who]?.name || who) : typeof whoText === 'string' ? whoText : ''
  /* ··· holds everything rare: its own few, and Delete last, in red. (Dec 2) The star is its own round button on top —
     a phone stars it right there */
  const items = [...(moreItems || []).filter(Boolean)]
  const menu = items.length || remove ? (
    <Menu align="end" width={260} trigger={<button type="button" aria-label={moreLabel} title="More" data-task-more data-win-more className={ROUND}><MoreHorizontal /></button>}>
      {items}
      {remove && items.length > 0 && <MenuSep />}
      {remove && <MenuItem icon={<Trash2 className="h-4 w-4" />} danger onSelect={remove} data-win-remove>{removeLabel}</MenuItem>}
    </Menu>
  ) : more
  const hasPlace = !!place && place !== 'Company'
  const details = edit ? ((edit.sub || edit.subOpen || edit.shownSub) && (
    <div className="mt-1.5 text-[0.9375rem] leading-normal text-ink-2" data-win-sub>
      <EditText value={edit.sub || ''} shown={edit.shownSub} onSave={edit.onSub} area label="Details" placeholder="Details" start={!edit.sub && edit.subOpen} onDone={edit.onSubDone} attrs={{ 'data-win-sub-edit': '', ...(edit.sub ? { 'data-task-detail': '' } : {}) }} />
    </div>
  )) : sub && <p className="mt-1.5 text-[0.9375rem] leading-normal text-ink-2" data-win-sub>{sub}</p>
  /* (Dec 3) who does it: their circle. (Dec 31, 16:57, Jacob: "It doesn't show who is it going to by the way, who, what, when") and their name */
  const whoChip = (
    <>
      {who && <Avatar who={who} size={30} />}
      {who ? <span className="min-w-0" data-win-owner>{whoPick?.me === who ? 'You' : PEOPLE[who]?.short || PEOPLE[who]?.name || who}</span>
        : whoText && (typeof whoText === 'string' ? <span data-win-owner>{whoText}</span> : <span className="contents" data-win-owner>{whoText}</span>)}
    </>
  )
  /* (Dec 7) the facts: one soft list right under the buttons, the same order on every window — who does it, when (and
     Needed by), where it stands, repeats, who's watching, urgent — each name on the left, tap a line to change it */
  const facts = [
    firstRows ? <React.Fragment key="first">{firstRows}</React.Fragment> : null,
    (whoText || whoPick) ? (whoPick
      ? <WhoMenu key="who" pick={whoPick} trigger={<WinRow k="who" label={whoLabel} value={whoChip} tap aria-label={`${whoLabel}${whoName ? `: ${whoName}` : ''} · change it`} title={whoName ? `${whoLabel}: ${whoName}` : whoLabel} data-who-pick />} />
      : <WinRow key="who" k="who" label={whoLabel} value={whoChip} title={whoName ? `${whoLabel}: ${whoName}` : whoLabel} />) : null,
    state ? (whenPick
      ? <WhenPop key="when" pick={whenPick} trigger={
          <WinRow k="when" label={stateLabel} tone={tone} tap aria-label={`${stateLabel} · change it`} title={stateLabel} data-when-pick
            value={<span><span data-win-state>{state}</span>{(whenPick.onTime || whenPick.onSet) && whenPick.time && <span className="tnum" data-when-time> · {whenPick.time}</span>}</span>} />
        } />
      : <WinRow key="when" k="when" label={stateLabel} tone={tone} value={<span data-win-state>{state}</span>} />) : null,
    afterWhen ? <React.Fragment key="afterWhen">{afterWhen}</React.Fragment> : null,
    statusPick ? <React.Fragment key="statusPick">{statusPick}</React.Fragment> : (status ? (
      <WinRow key="status" k="status" label="Status" tone={statusTone === 'quiet' ? undefined : statusTone} title="Where it stands" value={<span className="min-w-0" data-win-status>{status}</span>} />
    ) : null),
    extra ? <WinRow key="extra" k="extra" label="Repeats" value={<span data-win-extra>{extra}</span>} /> : null,
    watch ? (
      <WatchPop key="watch" pick={watch} align="start" trigger={
        <WinRow k="watch" label="Watching" tap aria-label="Who’s watching. Add or take off" title="Who’s watching" data-watch-add data-win-watch={watch.current.join(',')}
          value={<span className="flex items-center gap-1.5">{watch.current.map((p) => <span key={p} className="inline-flex rounded-full" data-win-watcher={p}><Avatar who={p} size={30} /><span className="sr-only">{p === watch.me ? 'You' : PEOPLE[p]?.short || p}</span></span>)}
            <span className="inline-flex h-[1.875rem] w-[1.875rem] items-center justify-center rounded-full border-[1.5px] border-dashed border-[#c9c1b4] text-muted sm:h-6 sm:w-6" aria-hidden><Plus className="h-3.5 w-3.5" strokeWidth={2.4} /></span>
            {!watch.current.length && <span className="sr-only">Add someone</span>}</span>} />
      } />
    ) : null,
    /* (Dec 7) urgent: a switch on the list — on: on top of its person's Today, in red (Dec 22) */
    hot ? (
      <button key="urgent" type="button" role="switch" aria-checked={hot.on} onClick={hot.toggle} title={hot.on ? 'Urgent. Tap to turn it off' : 'Make it urgent: on top of Today, in red'} className={cn(PROP_LINE, 'transition-colors ')} data-win-line="urgent" data-win-urgent={hot.on ? '1' : '0'}>
        <span className={PROP_NAME}>Urgent</span>
        <span className={cn('min-w-0 flex-1 text-[1rem] font-semibold', hot.on ? 'text-bad-600' : 'text-faint')}>{hot.on ? 'On top of Today' : ''}</span>
        <span className={cn('relative inline-flex h-7 w-[2.875rem] shrink-0 rounded-full transition-colors', hot.on ? 'bg-bad-600' : 'bg-[#dcd5c9]')} aria-hidden><span className={cn('absolute top-[0.1875rem] h-[1.375rem] w-[1.375rem] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.2)] transition-all', hot.on ? 'left-[1.3125rem]' : 'left-[0.1875rem]')} /></span>
      </button>
    ) : null,
  ].filter(Boolean)
  /* the window's own lines (a meeting's, a PO's) */
  const list = [
    chips || rows ? <React.Fragment key="rows">{chips || rows}</React.Fragment> : null,
  ].filter(Boolean)
  /* (Dec 7) who or where it's about, on top: the band — a to-do says it itself (the person, Call; the place,
     Directions); anything else: its kind and its project */
  const docked = !!win?.docked
  const catLabel = cat?.label || kind?.label
  const b0: WinBand | undefined = band || (catLabel ? { tone: /problem/i.test(catLabel) ? 'problem' : 'plain', label: catLabel, name: hasPlace ? place : undefined, icon: kind?.icon, hasPlace } : undefined)
  /* a band that would only say its name again (no one, no place, nothing to pick): none — never the same words twice */
  const same = (x: string, y: React.ReactNode) => typeof y === 'string' && x.trim().toLowerCase() === y.trim().toLowerCase()
  const b = b0 && !b0.name && !b0.face && !b0.action && !(cat?.onPick && cat.options?.length) && same(b0.label, title) ? undefined : b0
  const showPlace = hasPlace && !b?.hasPlace && !strip
  /* (Dec 21, 19:42) its kind, quiet, beside its project: "Kiln Lane · To do" — tapped, it goes in another kind */
  /* (Dec 24) its kind: a small tag — soft red for a problem, soft gray for the rest */
  const kindCls = cn('inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full bg-wash px-2.5 text-[0.8125rem] font-semibold leading-none', b?.tone === 'problem' ? 'text-bad-600' : 'text-ink')
  const labelEl = b ? (cat?.onPick && cat.options?.length ? (
    <Menu align="start" width={290} trigger={<button type="button" className={cn('gap-0.5 pr-2 transition hover:brightness-[.97]', kindCls)} aria-label={`${b.label}. Put it in another kind`} data-win-cat={cat.current || cat.label}>{b.label}<ChevronDown className="h-3.5 w-3.5 opacity-70" strokeWidth={2.4} /></button>}>
      {cat.options.map((o) => <MenuItem key={o.key} checked={o.key === cat.current} hint={o.hint} onSelect={() => cat.onPick!(o.key)} data-win-cat-pick={o.key}>{o.label}</MenuItem>)}
    </Menu>
  ) : <span className={cn('inline-block', kindCls)} data-win-cat={cat?.current || b.label}>{b.label}</span>) : null
  /* (Dec 28) the green's first line: where it is (tap it: the project) and its kind, then its own ··· and ✕. Someone to talk
     to: their circle and their name in its place, Call with the other buttons */
  const nameEl = strip || (b?.name ? (b.hasPlace && onPlace
    ? <button type="button" onClick={onPlace} className="min-w-0 truncate rounded-sm text-left text-[0.9375rem] font-semibold text-ink underline-offset-[0.1875rem] hover:underline" aria-label={`${typeof b.name === 'string' ? b.name : 'The project'}. Open the project`} data-win-band-name data-win-band-place>{b.name}</button>
    : <span className="min-w-0 truncate text-[0.9375rem] font-semibold text-ink" data-win-band-name>{b.name}</span>) : null)
  const ident = (
    <div className="flex min-w-0 flex-1 items-center gap-2.5" data-win-band={b?.tone || 'plain'}>
      {!strip && b?.face && <span className="contents [&>span]:!h-7 [&>span]:!w-7 [&>span]:!text-[0.6875rem]">{b.face}</span>}
      {nameEl}
      {labelEl}
    </div>
  )
  /* the person it's about, when its project has the first line: under it */
  const named = typeof b?.name === 'string' && typeof title === 'string' && new RegExp(`\\b${b.name.split(' ')[0].replace(/[^\w]/g, '')}\\b`, 'i').test(title)
  const about = strip && b && (b.face || b.name) && !named ? <div className="flex min-w-0 items-center gap-2 pb-1.5 text-[0.9375rem] font-medium text-ink-2" data-win-about>{b.face && <span className="contents [&>span]:!h-6 [&>span]:!w-6 [&>span]:!text-[0.625rem]">{b.face}</span>}{b.name}</div> : null
  const actTile = b?.action ? <a href={b.action.href} target={/^https?:/.test(b.action.href) ? '_blank' : undefined} rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className={tileCls()} {...(b.action.attr ? { [b.action.attr]: '' } : {})} data-win-band-act>{b.action.icon}{b.action.label}</a> : null
  const nudgeTile = nudge ? <WinTile icon={<BellRing />} onClick={nudge.onRemind} data-win-remind={nudge.who}>Remind{win?.here ? '' : ` ${PEOPLE[nudge.who]?.short || 'them'}`}</WinTile> : null
  const backBtn = (onBack || win?.back) ? <button type="button" onClick={onBack || (() => (window.matchMedia('(max-width: 639.98px)').matches && win?.slide ? win.slide() : win?.close()))} aria-label="Back" title="Back" data-back data-task-back={onBack ? '' : undefined} className={ROUND}><ChevronLeft className="!h-5 !w-5" /></button> : null
  /* (Dec 21, Jacob: "remove the little thingy on top… make an arrow to the left instead") a computer: its ✕, on the
     right. A phone: the window is a page — the same button is its back arrow, on the left, and slides it away */
  const closeBtn = win && !win.back && !docked ? (
    <button type="button" onClick={() => (window.matchMedia('(max-width: 639.98px)').matches && win.slide ? win.slide() : win.close())} aria-label="Close" title="Close (Esc)" data-close className={cn(ROUND, onBack ? 'max-sm:hidden' : 'max-sm:order-first')}>
      <X strokeWidth={2.1} className="max-sm:hidden" /><ChevronLeft className="!h-5 !w-5 sm:hidden" />
    </button>
  ) : null
  /* (Dec 7) beside its list: its ✕ closes it — the list takes the whole width until you open one from it */
  const shutBtn = win && docked ? <button type="button" onClick={() => { if (dockHost()?.ctx !== 'projects') shutDock(); win.close() }} aria-label="Close" title="Close. The list takes the whole width" data-close data-side-close className={ROUND}><X strokeWidth={2.1} /></button> : null
  /* (Dec 29, 18:54) a phone: right in its list. Its whole words (pressed: it folds), what it's about, its buttons, its own lines. Who, when,
     watching and the rest are in the whole window: More */
  if (win?.here) {
    const own = [firstRows, afterWhen, lines, chips || rows].filter(Boolean), by = who && who !== whoPick?.me ? who : undefined
    const top = [
      !win.here.inJob && <span className="min-w-0 truncate" data-here-place>{hasPlace ? place : typeof b?.name === 'string' ? b.name : 'General'}</span>,
      tone === 'late' && state && <span className="shrink-0 text-muted" data-win-state>{state}</span>,
      hot?.on ? <span className="shrink-0 font-semibold text-bad-700" data-here-urgent>Urgent</span> : b?.tone === 'problem' && <span className="shrink-0 font-medium text-bad-700">Problem</span>,
    ].filter(Boolean)
    return (
      <div className="contents" data-win-head data-win-here {...attrs}>
        <div className={cn('relative px-3 pt-2.5', onBack && 'pl-11')}>
          {onBack && <button type="button" onClick={onBack} aria-label="Back" data-back data-task-back className={cn(ROUND, 'absolute left-0 top-0')}><ChevronLeft className="!h-5 !w-5" /></button>}
          <button type="button" onClick={win.close} aria-expanded className="block w-full min-w-0 text-left" data-here-fold>
            <span className="flex min-w-0 items-center gap-1.5 pr-14 text-[0.9375rem] leading-snug text-ink-2 empty:hidden">
              {by && <Avatar who={by} size={18} />}
              {top.map((x, i) => <React.Fragment key={i}>{i > 0 && <span className="text-muted" aria-hidden>·</span>}{x}</React.Fragment>)}
            </span>
            <span className={cn('mt-0.5 block break-words text-[1.0625rem] font-semibold leading-snug text-ink', !top.length && !by && 'pr-14')} data-win-title>{edit?.shownTitle || title}</span>
          </button>
          <button type="button" onClick={win.here.more} className="absolute right-0 top-0 inline-flex h-11 items-center rounded-lg px-3 text-[0.9375rem] font-medium text-muted active:text-ink" data-here-more>More</button>
        </div>
        <div className="px-3">
          <HereWords short={edit ? edit.shownSub || edit.sub : sub} whole={edit?.shownSub ? edit.sub : undefined} />
          {problem && <p className="mt-1 text-[0.9375rem] leading-snug text-ink-2" data-win-problem>{problem}</p>}
          {status && <p className="mt-1 text-[0.9375rem] leading-snug text-ink-2" data-win-status>{status}</p>}
          {notice && <p className="mt-1 text-[0.9375rem] leading-snug text-ink-2" data-win-notice>{notice.text}{notice.action && <> <button type="button" onClick={notice.action.onClick} className="font-semibold text-brand-700" {...(notice.action.attr ? { [notice.action.attr]: '' } : {})}>{notice.action.label}</button></>}</p>}
          <div className={HERE_TILES}>
            {actions || actTile || (nudgeTile && !win.foot) ? <WinTiles className="mt-3">{actions}{actTile}{nudgeTile}</WinTiles> : null}
            {win.foot && <div className={cn(TILE_KIDS, 'mt-3')} data-win-actions data-modal-footer>{win.foot}{!actions && !actTile && nudgeTile}</div>}
          </div>
          {own.length > 0 && <AsChip.Provider value="prop"><div className={cn('mt-2 flex flex-col', WIN_SEP, '[&_[data-avatar]]:!h-6 [&_[data-avatar]]:!w-6 [&_[data-win-line]]:!min-h-11')} data-win-own-lines>{own.map((x, i) => <React.Fragment key={i}>{x}</React.Fragment>)}</div></AsChip.Provider>}
        </div>
      </div>
    )
  }
  const PAD = 'px-6 max-sm:px-4'
  const LINES = cn('flex flex-col', WIN_SEP, '[&_[data-avatar]]:!h-7 [&_[data-avatar]]:!w-7 sm:[&_[data-avatar]]:!h-6 sm:[&_[data-avatar]]:!w-6')
  return (
    <div className="contents" data-win-head {...attrs}>
      {/* the green's first line stays on top while the window scrolls: Back (a phone), where it is, ···, ✕ */}
      <div className="on-green sticky top-0 z-20 flex shrink-0 items-center gap-0.5 bg-forest-700 pb-0.5 pl-6 pr-3 pt-3 max-sm:pl-1.5 max-sm:pr-1.5 max-sm:pt-[max(0.375rem,env(safe-area-inset-top,0px))]" data-win-bar data-win-band-row>
        {backBtn}
        {ident}
        {topActions}
        {menu}
        {docked ? shutBtn : closeBtn}
      </div>
      {/* the thing to do, big, and what can be done about it */}
      <div className="on-green relative -mt-px shrink-0 overflow-hidden bg-forest-700" data-win-card>
        <Stone className="-bottom-[26%] -right-5 aspect-[.94] h-[118%] max-h-56" />
        <div className={cn('relative pb-5 pt-1.5 text-left', PAD)} data-win-hero>
          {kind && <span className="sr-only" data-win-kind>{kind.label}</span>}
          {about}
          <h2 className="font-display text-[1.375rem] font-bold leading-[1.25] tracking-[-0.015em] text-ink max-sm:text-[1.4375rem]" data-win-title>
            {edit ? <EditText value={edit.title} shown={edit.shownTitle} onSave={edit.onTitle} label="What to do" attrs={{ 'data-win-title-edit': '' }} /> : title}
          </h2>
          {(showPlace || where) && (
            /* one line of words that wraps like a sentence — a dot never left alone at the end of a line */
            <p className="mt-1 text-[0.9375rem] leading-snug text-ink-2" data-win-subline>
              {showPlace && (onPlace
                ? <button type="button" onClick={onPlace} className="inline rounded-sm text-left underline-offset-[0.1875rem] hover:underline" data-win-place data-win-project aria-label="Open project">{place}</button>
                : <span data-win-place data-win-project>{place}</span>)}
              {where && <>{showPlace && <span className="text-faint" aria-hidden>{'\u00a0· '}</span>}<span data-win-where>{where}</span></>}
            </p>
          )}
          {details}
          {/* what's wrong: one quiet line under its name */}
          {problem && !first?.next && (
            <p className="mt-2 flex items-start gap-1.5 text-[0.9375rem] leading-snug text-ink-2" data-win-problem>
              <CircleAlert className="mt-[0.1875rem] h-4 w-4 shrink-0 text-bad-600" />
              <span className="min-w-0">{problem}</span>
            </p>
          )}
          {notice && (
            <p className="mt-2 text-[0.9375rem] leading-snug text-ink-2" data-win-notice>{notice.text}{notice.action && <> <button type="button" onClick={notice.action.onClick} className="font-semibold text-ink underline underline-offset-[0.1875rem]" {...(notice.action.attr ? { [notice.action.attr]: '' } : {})}>{notice.action.label}</button></>}</p>
          )}
          {/* what can be done next: right under its name, the main one cream. Someone else's: the same, and Remind them */}
          {actions || actTile || (nudgeTile && !win?.foot) ? <WinTiles className="mt-4">{actions}{actTile}{nudgeTile}</WinTiles> : null}
          {/* the window's buttons made the old way (its bottom bar): the same buttons, in the same place */}
          {win?.foot && <div className={cn(TILE_KIDS, actions || actTile ? 'mt-2' : 'mt-4')} data-win-actions data-modal-footer>{win.foot}{!actions && !actTile && nudgeTile}</div>}
        </div>
      </div>
      {/* who, when, where it stands, watching, urgent: plain lines, the names on the left, a hairline between two */}
      {(facts.length > 0 || lines || list.length > 0) && <AsChip.Provider value="prop">
        <div className={cn('shrink-0 pt-1.5', PAD)} data-win-props>
          {facts.length > 0 && <div className={LINES} data-win-facts data-win-who>{facts}</div>}
          {/* lines of its own (a PO, a bill, a meeting): the same */}
          {lines && <div className={cn(LINES, facts.length > 0 && 'border-t border-line-2')} data-win-lines>{lines}</div>}
          {list.length > 0 && <div className={cn(LINES, (facts.length > 0 || !!lines) && 'border-t border-line-2')} data-win-own-lines>{list}</div>}
        </div>
      </AsChip.Provider>}
      {created && <p className={cn('shrink-0 border-line-2 pt-1 text-[0.8125rem] leading-snug text-muted', PAD)} data-win-created>{created}</p>}
    </div>
  )
}
/** what it's about, on a phone's list: the one line; pressed, all of it as it was written */
function HereWords({ short, whole }: { short?: React.ReactNode; whole?: string }) {
  const [all, setAll] = React.useState(false), cls = 'mt-1 block w-full whitespace-pre-wrap break-words text-left text-[0.9375rem] leading-snug text-ink-2'
  if (!short && !whole) return null
  return whole && whole !== short ? <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className={cls} data-win-sub>{all ? whole : short}</button> : <p className={cls} data-win-sub>{short}</p>
}
/** a window whose top is WinHead is the new look (overlay's Modal draws it on the light gray sheet) */
;(WinHead as unknown as { cardLook: boolean }).cardLook = true
;(ListHead as unknown as { cardLook: boolean }).cardLook = true
