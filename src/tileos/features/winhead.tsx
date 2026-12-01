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
import { WinStar, type StarPick } from './star'
import { CalendarDays, Check, ChevronDown, ChevronRight, CircleAlert, CircleCheck, CircleDot, Eye, Hourglass, MapPin, MoreHorizontal, Plus, Repeat, Star, Trash2 } from 'lucide-react'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Pop, MonthCal, TimeList, Menu, MenuItem, MenuSep } from '@/tileos/components/ui/overlay'
import { isoFromLabel, pickedLabel, dayShort } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'
import { TILE_CHIP, TILE_CHIP_TAP } from '@/tileos/components/ui/chip'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'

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

/** what kind of thing it is, in its own soft color — the same colors as + New: the job site warm, the paperwork blue,
 *  getting ready green, a meeting indigo, the money green, a problem red (red only for problems) */
const KIND_TONES: [RegExp, { background: string; color: string }][] = [
  [/problem/i, { background: '#fdecea', color: '#c4311f' }],
  [/waiting|^gc$/i, { background: '#fcf1de', color: '#9c5c0b' }],
  [/bring|on site|touch|site visit|daily update|crew/i, { background: '#fdf0e6', color: '#b0521b' }],
  [/getting ready/i, { background: '#e6f4f1', color: '#12766a' }],
  [/meeting|walkthrough|schedule/i, { background: '#eeeffc', color: '#3f46c2' }],
  [/material|tile|\bpo\b|order|delivery/i, { background: '#e7f4f8', color: '#13768f' }],
  [/change|everyone/i, { background: '#f3effd', color: '#6449cc' }],
  [/billing|pay|invoice|money|check-in|^team$/i, { background: '#e6f4ec', color: '#1b7443' }],
]
export const kindTone = (label: string) => KIND_TONES.find(([re]) => re.test(label))?.[1] || { background: '#ebf1fd', color: '#2c53c0' }
/** what kind of thing a line is — a small tag in its own soft color, the same as its window says on top (To do,
 *  Touch-ups, Materials, Problem, Meeting…): you know right away what it's about */
export function KindTag({ label, className }: { label: string; className?: string }) {
  /* quiet: one gray for every kind, the same width, so the words after it line up — only a problem is red */
  const c = /problem/i.test(label) ? { background: '#fdecea', color: '#c4311f' } : { background: 'var(--color-wash-2)', color: '#4f4b44' }
  return <span className={cn('inline-flex h-[1.25rem] w-[5.5rem] shrink-0 items-center justify-center whitespace-nowrap rounded-[0.3125rem] px-1 text-[0.6875rem] font-semibold leading-none', className)} style={{ background: c.background, color: c.color }} data-kind-tag={label}>{label}</span>
}

/** a value you tap to change it: plain words, a soft wash when pointed at — the same size and place on every line */
/* its arrow only when you point at it (or tab to it): at rest the values line up with nothing trailing after them —
 * arrows after words of different lengths never line up (a phone: no arrows, tap the value) */
/* (Dec 1) what can be changed looks like it: a light rounded box with its small arrow always showing (a phone has no
   pointing to show it) — the same tap-to-change look as the + New forms */
export const CHIP = cn(TILE_CHIP, TILE_CHIP_TAP, 'group/val h-auto min-h-8 py-1 leading-snug max-sm:min-h-9 [&>svg:last-child]:text-faint')
/** (Dec 1) a chip of the row under a window's name: round, one height, its icon and a few words — the same on every
 *  window (who, when, where it stands, where, watching); one you can change opens when tapped */
export const PROP = TILE_CHIP
/** …tapped: it opens (a step darker when pointed at) */
export const PROP_TAP = TILE_CHIP_TAP
const propTone = (tone?: WinTone) => (tone === 'late' ? 'text-bad-600 [&>svg]:!text-bad-500' : tone === 'warn' ? 'text-warn-700 [&>svg]:!text-warn-600' : tone === 'ok' ? 'text-[#2c8a5b] [&>svg]:!text-[#2c8a5b]' : '')
export const toneCls = (tone?: WinTone) => cn(tone === 'late' ? 'font-medium text-bad-600' : tone === 'warn' ? 'font-medium text-warn-700' : tone === 'ok' ? 'font-medium text-[#2c8a5b]' : tone === 'quiet' ? 'text-muted' : 'text-ink')

/** one line of the box: its name on the left (just the words — no little marks in front), what it says on the right */
export function WinLine({ k, label, top, children }: { k: string; label: string; top?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn('grid min-h-9 grid-cols-[7rem_minmax(0,1fr)] gap-x-3 py-0.5 max-sm:min-h-10 max-sm:grid-cols-[5.75rem_minmax(0,1fr)]', top ? 'items-start' : 'items-center')} data-win-line={k}>
      <span className={cn('flex min-w-0 items-center text-[0.875rem] text-muted', top && 'pt-1.5')} data-win-label={k}><span className="min-w-0 truncate">{label}</span></span>
      <div className="flex min-w-0 items-center">{children}</div>
    </div>
  )
}

/** a list in a window (to-dos, touch-ups): every line on the same lines as the window's top — its tick under their
 *  marks, its words under their names; then who and its day, each in a column of its own (straight down every line),
 *  ··· last. One line each, a thin line between. A phone: who and the day under the words */
export const WIN_LIST_ROW = 'border-t border-line-2 px-6 py-1 max-sm:px-4 max-sm:py-1.5'
export const WIN_LIST_GRID = 'grid min-h-8 grid-cols-[1rem_minmax(0,1fr)_2rem_6.75rem_2rem] items-center gap-x-2.5 max-sm:grid-cols-[1rem_minmax(0,1fr)_2rem]'
/** its tick: round, the size of the marks above it, centered under them */
export const WIN_TICK = 'relative inline-flex h-[1.1875rem] w-[1.1875rem] shrink-0 items-center justify-center justify-self-center rounded-full transition before:absolute before:-inset-2.5'
/** a line with a mark first (a person's circle, a number on the route): the mark under the marks above, the words under
 *  their names, what to do with it at the right edge — the same lines as a to-do's list */
export const WIN_ROW = 'border-t border-line-2 px-6 py-2 max-sm:px-4'
export const WIN_ROW_GRID = 'grid grid-cols-[1rem_minmax(0,1fr)_auto] items-center gap-x-2.5'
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
export function ListHead({ kind, title, sub, who, me, when, whenTone, status, statusTone, place = 'Company', onPlace, attrs, more }: {
  kind: WinKind; title: React.ReactNode; sub?: React.ReactNode; who?: PersonKey; me?: PersonKey; when?: React.ReactNode; whenTone?: WinTone
  status?: React.ReactNode; statusTone?: WinTone; place?: React.ReactNode; onPlace?: () => void; attrs?: Record<string, string | undefined>
  /** (Dec 1) its ··· (Ignore) */ more?: React.ReactNode[]
}) {
  return <WinHead kind={kind} place={place} onPlace={onPlace} title={title} sub={sub} who={who} whoText={who ? (who === me ? 'You' : PEOPLE[who]?.short || who) : undefined} state={when} tone={whenTone} status={status} statusTone={statusTone} attrs={attrs} moreItems={more?.length ? more : undefined} />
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
          return <button key={p} type="button" onClick={() => iso && pickDay(iso)} className={cn('inline-flex h-8 items-center rounded-lg px-3 text-[0.8125rem] font-medium transition-colors max-sm:px-2.5', on ? 'bg-ink text-white' : 'bg-wash text-ink-2 hover:bg-wash-2')} data-when-preset={p}>{p}</button>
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
function EditText({ value, onSave, area, placeholder, label, attrs, start, onDone }: { value: string; onSave: (v: string) => void; area?: boolean; placeholder?: string; label: string; attrs?: Record<string, string>; /** open, to type in right away */ start?: boolean; /** typing's over */ onDone?: () => void }) {
  const [on, setOn0] = React.useState(!!start)
  const setOn = (x: boolean) => { setOn0(x); if (!x) onDone?.() }
  const [v, setV] = React.useState(value)
  React.useEffect(() => { if (!on) setV(value) }, [value, on])
  const keep = () => { setOn(false); if (v.trim() !== value.trim() && (area || v.trim())) onSave(v) }
  const back = () => { setV(value); setOn(false) }
  const keys = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); back() } else if (e.key === 'Enter' && !(area && e.shiftKey)) { e.preventDefault(); keep() } }
  const box = '-mx-2 -my-1 block w-[calc(100%+1rem)] resize-none overflow-hidden rounded-lg border border-brand-300 bg-white px-2 py-1 text-ink outline-none ring-[0.1875rem] ring-brand-50 [font:inherit] [letter-spacing:inherit]'
  /* the whole sentence, always in sight: the box grows with what's in it (Enter saves; the details take a new line
     with Shift+Enter) */
  const ref = React.useRef<HTMLTextAreaElement>(null)
  React.useLayoutEffect(() => { const el = ref.current; if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px` }, [v, on])
  if (on) return <textarea ref={ref} autoFocus value={v} rows={1} onChange={(e) => setV(area ? e.target.value : e.target.value.replace(/\n/g, ' '))} onBlur={keep} onKeyDown={keys} onFocus={(e) => { const n = e.target.value.length; e.target.setSelectionRange(n, n) }} placeholder={placeholder} aria-label={label} className={box} data-editing data-keep-size={area ? undefined : ''} />
  return (
    <button type="button" onClick={() => setOn(true)} title="Tap to change it" aria-label={`${label} · change it`} className="-mx-2 -my-1 block w-[calc(100%+1rem)] cursor-text rounded-lg border border-transparent px-2 py-1 text-left transition hover:bg-wash focus-visible:bg-wash focus-visible:outline-none" {...attrs}>
      {value || <span className="text-faint">{placeholder}</span>}
    </button>
  )
}

export function WinHead({ kind, place, onPlace, title, sub, byline, edit, remove, removeLabel = 'Delete', moreLabel = 'More', lines, chips, who, whoText, state, tone, status, statusTone, statusPick, statusIcon, where, problem, more, moreItems, extra, attrs, whoPick, whenPick, whoLabel = 'Who does it', watch, star }: {
  /** what it is: Task, Change order, Waiting on the GC, Getting ready · Installer */
  kind?: WinKind
  /** its project */
  place: React.ReactNode
  /** tap the project: open it */
  onPlace?: () => void
  title: React.ReactNode
  /** what it's about, in a line or two — right under the thing to do */
  sub?: React.ReactNode
  /** (Dec 1) who it's from, quietly, under its name: "From Yakov · Nov 30" (not when it's your own) */
  byline?: React.ReactNode
  /** its words can be changed right here: tap the thing to do, or what it's about (nothing yet: "Add details") */
  edit?: { title: string; sub?: string; onTitle: (v: string) => void; onSub: (v: string) => void; /** none yet: its box only when asked for (··· → Add details) — no empty "Add details" line */ subOpen?: boolean; onSubDone?: () => void }
  /** take it off altogether — last in ···, in red (Undo in the pop-up) */
  remove?: () => void
  /** what taking it off is called ("Cancel the meeting") — Delete unless it says */
  removeLabel?: string
  /** lines of its own, each with its name on the left (a PO: its status, its total) */
  lines?: React.ReactNode
  /** (Dec 1) chips of its own, first in the row (a meeting: who's in it, when, where) — made with PROP */
  chips?: React.ReactNode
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
  /** where it stands, as a chip you tap to change it (a to-do: To do · On hold · Done) — in place of status */
  statusPick?: React.ReactNode
  /** the status chip's icon — else one for its tone */
  statusIcon?: React.ReactNode
  /** the room, the wall */
  where?: React.ReactNode
  /** what's wrong, in a few words */
  problem?: React.ReactNode
  /** a ··· menu of its own (a PO's) — or, the usual: */
  more?: React.ReactNode
  /** what's in ··· — with Star it and Delete, last */
  moreItems?: React.ReactNode[]
  /** what ··· is called, for a screen reader ("More for this step") */
  moreLabel?: string
  /** one more short thing on the When line (it repeats every week) */
  extra?: React.ReactNode
  /** marks the checks look for */
  attrs?: Record<string, string | undefined>
  /** whose it is can be changed here */
  whoPick?: WhoPick
  /** its day can be changed here */
  whenPick?: WhenPick
  /** "Who does it" — "Who did it" once it's done */
  whoLabel?: string
  /** a step that was never anyone's: none of the When names apply — still "When" */
  stateLabel?: string
  /** who's watching */
  watch?: WatchPick
  /** its star — on top of your list */
  star?: StarPick
}) {
  /* who does it: their circle (the name only for a screen reader and when pointed at); anything more than the name
     ("Nobody yet") is written */
  const whoNamed = !!whoText && !(who && typeof whoText === 'string' && (whoText === 'You' || whoText === PEOPLE[who]?.short || whoText === PEOPLE[who]?.name))
  const whoLead = !!who || (!!whoText && typeof whoText !== 'string')
  const whoBody = (
    <>
      {who && <Avatar who={who} size={24} />}
      {/* the name: written only when it says more than the circle; else only for a screen reader (no empty gap) */}
      {whoText && (typeof whoText === 'string'
        ? <span className={cn('min-w-0 text-ink', !whoNamed && 'sr-only')} data-win-owner>{whoText}</span>
        : <span className="contents" data-win-owner>{whoText}</span>)}
    </>
  )
  const whoName = who ? (PEOPLE[who]?.name || who) : typeof whoText === 'string' ? whoText : ''
  const stateCls = toneCls(tone)
  /* ··· holds everything rare: its own few, Star it (once starred, the gold star shows on top), and Delete last, in red */
  const items = [...(moreItems || []).filter(Boolean), star && !star.on ? <MenuItem key="win-star" icon={<Star className="h-4 w-4" />} onSelect={star.toggle} data-win-star="0">Star it · on top of your list</MenuItem> : null].filter(Boolean)
  const menu = items.length || remove ? (
    <Menu align="end" width={260} trigger={<button type="button" aria-label={moreLabel} title="More" data-task-more data-win-more className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-wash-2 hover:text-ink"><MoreHorizontal className="h-[1.125rem] w-[1.125rem]" /></button>}>
      {items}
      {remove && items.length > 0 && <MenuSep />}
      {remove && <MenuItem icon={<Trash2 className="h-4 w-4" />} danger onSelect={remove} data-win-remove>{removeLabel}</MenuItem>}
    </Menu>
  ) : more
  return (
    <div className="relative isolate px-6 pb-0 pt-5 max-sm:px-4 max-sm:pt-3.5 [[data-stacked]_&]:pt-1.5" data-win-head {...attrs}>
      {/* the top line, quiet: what kind of thing it is and its project, in small gray words (a problem in red) — then ···
          (and the gold star, once it's starred). Clear of the window's ✕ (a phone too: the ✕ is on this line) */}
      <div className="relative flex min-h-7 min-w-0 items-start gap-2 pr-10 max-sm:min-h-10 max-sm:pr-12 [[data-stacked]_&]:pr-0">
        {/* the project goes on to the next line when there isn't room — never cut short */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          {kind && <span className={cn('inline-flex min-h-7 shrink-0 items-center gap-1.5 text-[0.8125rem] font-medium [&_svg]:h-3.5 [&_svg]:w-3.5', /problem/i.test(kind.label) ? 'text-bad-600' : 'text-muted')} data-win-kind>{kind.icon}{kind.label}</span>}
          {kind && <span aria-hidden className="text-[0.8125rem] text-faint">·</span>}
          {onPlace ? (
            <button type="button" onClick={onPlace} className="inline-flex min-h-7 min-w-0 max-w-full items-center gap-0.5 text-left text-[0.875rem] font-medium text-muted transition hover:text-brand-700" data-win-place aria-label="Open the project"><span className="min-w-0">{place}</span><ChevronRight className="h-3.5 w-3.5 shrink-0" /></button>
          ) : <span className="inline-flex min-h-7 min-w-0 items-center text-[0.875rem] font-medium text-muted" data-win-place>{place}</span>}
        </div>
        {(star?.on || menu) && (
          <span className="-my-0.5 flex shrink-0 items-center gap-0.5 pl-1">
            {star?.on && <WinStar star={star} />}
            {menu}
          </span>
        )}
      </div>
      <h2 className="font-display relative mt-2 text-[1.375rem] font-semibold leading-[1.3] tracking-[-0.016em] text-ink max-sm:text-[1.25rem]" data-win-title>
        {edit ? <EditText value={edit.title} onSave={edit.onTitle} label="What to do" attrs={{ 'data-win-title-edit': '' }} /> : title}
      </h2>
      {edit ? ((edit.sub || edit.subOpen) && (
        <div className="mt-1 text-[0.9375rem] leading-relaxed text-ink-2" data-win-sub>
          <EditText value={edit.sub || ''} onSave={edit.onSub} area label="Details" placeholder="Details" start={!edit.sub && edit.subOpen} onDone={edit.onSubDone} attrs={{ 'data-win-sub-edit': '', ...(edit.sub ? { 'data-task-detail': '' } : {}) }} />
        </div>
      )) : sub && <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink-2" data-win-sub>{sub}</p>}
      {byline && <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[0.8125rem] text-muted" data-win-byline>{byline}</div>}
      {/* lines of its own (a PO, a bill): each with its name on the left */}
      {lines && <div className="mt-4 flex flex-col" data-win-lines>{lines}</div>}
      {/* (Dec 1) one row of chips: who, when, where it stands, where, watching — each its icon and a few words, the
          same height and the same letters (nothing to say: no chip) */}
      {(chips || whoText || whoPick || state || status || statusPick || where || watch || extra) && <div className="mt-4 flex min-w-0 flex-wrap items-center gap-2" data-win-who data-win-props>
        {chips}
        {(whoText || whoPick) && (whoPick ? (
          <WhoMenu pick={whoPick} trigger={<button type="button" className={cn(PROP, PROP_TAP, whoLead && 'pl-1', !whoNamed && 'gap-0.5 pr-1.5')} aria-label={`${whoLabel}${whoName ? `: ${whoName}` : ''} · change it`} title={whoName ? `${whoLabel}: ${whoName}` : whoLabel} data-who-pick data-win-line="who">{whoBody}<ChevronDown className="!h-3.5 !w-3.5 !text-faint" /></button>} />
        ) : <span className={cn(PROP, whoLead && 'pl-1', !whoNamed && 'pr-1')} title={whoName ? `${whoLabel}: ${whoName}` : whoLabel} data-win-line="who">{whoBody}</span>)}
        {state && (whenPick ? (
          /* the day and its time in one: tap it — the calendar, and the times beside it */
          <WhenPop pick={whenPick} trigger={
            <button type="button" className={cn(PROP, PROP_TAP, propTone(tone))} aria-label="When · change it" title="When" data-when-pick data-win-line="when">
              <CalendarDays />
              <span className="whitespace-nowrap" data-win-state>{state}</span>
              {(whenPick.onTime || whenPick.onSet) && whenPick.time && <span className="whitespace-nowrap tnum" data-when-time>· {whenPick.time}</span>}
            </button>
          } />
        ) : <span className={cn(PROP, propTone(tone))} title="When" data-win-line="when"><CalendarDays /><span className="whitespace-nowrap" data-win-state>{state}</span></span>)}
        {extra && <span className={PROP} data-win-extra><Repeat /><span className="whitespace-nowrap">{extra}</span></span>}
        {statusPick || (status && (
          <span className={cn(PROP, 'h-auto min-h-9 py-1.5 leading-snug max-sm:min-h-10', propTone(statusTone === 'quiet' ? undefined : statusTone))} title="Where it stands" data-win-line="status">
            {statusIcon || (statusTone === 'warn' ? <Hourglass /> : statusTone === 'ok' ? <CircleCheck /> : statusTone === 'late' ? <CircleAlert /> : <CircleDot />)}
            <span className="min-w-0" data-win-status>{status}</span>
          </span>
        ))}
        {where && <span className={cn(PROP, 'h-auto min-h-9 py-1.5 leading-snug max-sm:min-h-10')} title="Where" data-win-line="where"><MapPin /><span className="min-w-0" data-win-where>{where}</span></span>}
        {watch && (
          /* who's watching: their circles — tap to add someone or take them off; nobody yet: Add someone */
          <WatchPop pick={watch} trigger={
            <button type="button" className={cn(PROP, PROP_TAP, watch.current.length > 0 && 'pr-1')} aria-label="Who’s watching. Add or take off" title="Who’s watching" data-watch-add data-win-line="watch" data-win-watch={watch.current.join(',')}>
              <Eye />
              {watch.current.length > 0
                ? <span className="flex items-center -space-x-1.5">{watch.current.map((p) => <span key={p} className="inline-flex rounded-full ring-2 ring-white" data-win-watcher={p}><Avatar who={p} size={24} /><span className="sr-only">{p === watch.me ? 'You' : PEOPLE[p]?.short || p}</span></span>)}</span>
                : <span className="text-muted">Add someone</span>}
            </button>
          } />
        )}
      </div>}
      {problem && (
        <div className="mt-4 flex min-w-0 items-start gap-2 rounded-xl bg-bad-50 px-4 py-2.5 text-[0.9375rem] font-medium leading-snug text-bad-700" data-win-problem>
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0">{problem}</span>
        </div>
      )}
    </div>
  )
}
