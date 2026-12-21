/* A project's progress (Dec 3) — three things, one under the other, nothing that opens another window. (Dec 21, Jacob:
 * "the first thing when you see progress, you should see overall, not Wednesday, December 16th") Where it's up to first:
 *   on top     how far the whole job is: one line, a thin bar, and the Daily update button
 *   the rooms  floor by floor (the soft green bands), every room with its walls and floors open under it, each one's
 *              word: Not started · Prep · Half · Tiled · Done. Tap a room's line to close it. Tap a wall or floor's word:
 *              put it right by hand, one tap, with Undo. The crew's daily update moves them too.
 *   the days   under it, the daily updates one day at a time (‹ ›, the newest first): who was there, the note, what's
 *              flagged, what moved that day and the photos
 * One bar everywhere: thin, one green, how far it is now — the word next to it, in one straight column down the page. */
import * as React from 'react'
import { ChevronLeft, ChevronRight, ChevronDown, ClipboardList, TriangleAlert, Clock3 } from 'lucide-react'
import { useStore, NOW } from '@/tileos/store'
import { Button, Avatar } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuLabel, MenuSep } from '@/tileos/components/ui/overlay'
import { TileImg } from '@/tileos/components/ui/swatch'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job } from '@/tileos/data/model'
import { roomPct, floorsOf, tileOf, countedOf, isPrepLine, type Room, type Surface } from '@/tileos/data/jobs'
import type { DiaryEntry, DiaryItem } from '@/tileos/data/field'
import { TODAY, addDays, md, isoFromLabel } from '@/tileos/lib/today'
import { MediaTile } from '../field'
import { IN_FIELD_STAGES, takesTile } from '../steps'
import { pctWord, lineWord, isGrouted, setLater, setWallProgress, setRoomProgress, stepOf, WALL_STEPS } from '../progress'
import { FloorBand, PAPER, SHEET, ROOM_NAME, ProgBar, PROG_WORD, BAR_HERO, BarGroup } from './kit'
import type { BoardView } from './board'

/** the photos shown for a day before "+N" */
const PICS = 6

/** the Progress tab shows once a project is on site, or has an update */
export const hasProgress = (s: { diary: Record<string, DiaryEntry[] | undefined> }, job: Job) => IN_FIELD_STAGES.includes(job.stage) || !!s.diary[job.id]?.length

/** what moved in one room on one day — several updates that day (two crews): all of it, each wall or floor once */
type Moved = { items: DiaryItem[]; notes: string[] }
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** the right side of every line, rooms and walls alike — the bar, then the word (a wall's: a tap to change it) */
const BAR = 'w-24 max-sm:w-12'
const WORD = cn(PROG_WORD, 'w-[6rem] whitespace-nowrap')
/** a wall or floor that's stopped (blocked, on hold, waiting on material) */
const stopped = (x: Surface) => ['blocked', 'waitmat', 'hold'].includes(x.state)

export function ProgressTab({ job }: { job: Job; open?: (v: BoardView) => void }) {
  const s = useStore()
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const diary = s.diary[job.id] || []
  /* (Dec 21) the walls and floors — not the prep lines under them (their Prep says it) */
  const all = rooms.flatMap((r) => countedOf(r.surfaces))
  const done = all.filter((x) => x.state === 'done').length
  const pct = job.pct ?? 0
  const inField = IN_FIELD_STAGES.includes(job.stage)
  const sends = inField && ['owner', 'pm', 'office', 'site', 'crew'].includes(s.role)
  /* who can put a wall right by hand: whoever runs the job on site and in the office */
  const canSet = inField && ['owner', 'pm', 'office', 'site'].includes(s.role)
  /* the days: Today, Yesterday, then "Thu, Nov 26" — newest first, two updates on one day under one day */
  const yest = md(addDays(TODAY, -1))
  const dayOf = (e: DiaryEntry) => (e.date === NOW || e.date === md(TODAY) ? 'Today' : e.date === yest ? 'Yesterday' : e.day || e.date)
  const days: { label: string; entries: DiaryEntry[] }[] = []
  diary.forEach((e) => { const l = dayOf(e); const g = days.find((x) => x.label === l); if (g) g.entries.push(e); else days.push({ label: l, entries: [e] }) })
  /* (Dec 21) a missed day sent late goes in its own place: the newest day first, whenever each was sent */
  const isoOfDay = (g: { entries: DiaryEntry[] }) => isoFromLabel(g.entries[0]?.date) || TODAY
  days.sort((a, b) => (isoOfDay(a) < isoOfDay(b) ? 1 : isoOfDay(a) > isoOfDay(b) ? -1 : 0))
  const [at, setAt] = React.useState(0)
  const i = Math.min(at, Math.max(0, days.length - 1))
  const day = days[i]
  const moved = movedOn(day?.entries || [], rooms)
  const groups = floorsOf(rooms)
  const floors = groups.length > 1 || (!!groups[0] && groups[0].floor !== 'Rooms')
  const media = (day?.entries || []).flatMap((e) => e.rooms.flatMap((r) => (r.media || []).map((m) => ({ ...m, room: r.room, day: e.day, who: e.who }))))
  const issues = (day?.entries || []).flatMap((e) => e.issues || [])
  const next = Array.from(new Set((day?.entries || []).flatMap((e) => e.tomorrow || [])))
  const movedN = [...moved.values()].reduce((n, m) => n + m.items.length, 0)
  /* (Dec 21) every room open: where each wall and floor is up to, at a glance. A tap on a room's line closes it */
  const [shut, setShut] = React.useState<string[]>([])
  const open = rooms.map((r) => r.name).filter((n) => !shut.includes(n))
  const allOpen = rooms.length > 0 && rooms.every((r) => open.includes(r.name))
  const toggle = (n: string) => setShut((o) => (o.includes(n) ? o.filter((x) => x !== n) : [...o, n]))
  const setOpen = (names: string[]) => setShut(rooms.map((r) => r.name).filter((n) => !names.includes(n)))
  return (
    <div className="flex flex-col gap-4" data-progress-tab>
      {/* how far the whole job is — one line, a thin bar; the daily update on the right */}
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2" data-progress-rooms>
        <span className="flex shrink-0 items-baseline gap-1.5">
          <span className="text-[1.375rem] font-semibold leading-none tracking-[-0.01em] tnum text-ink" data-progress-pct>{pct}%</span>
          <span className="text-[0.875rem] text-ink-2">installed</span>
        </span>
        <ProgBar pct={pct} className="w-48 max-sm:w-auto max-sm:min-w-0 max-sm:flex-1" />
        <span className="text-[0.8125rem] text-muted tnum max-sm:basis-full">{all.length ? `${done} of ${all.length} walls and floors done` : 'No rooms on the scope yet'}</span>
        {sends && (
          <BarGroup hero className="ml-auto max-sm:ml-0">
            {/* (Dec 21, Jacob: "We don't need a million options for prep. It's prep") prep is on each floor in the daily
                update, no window of its own */}
            <Button className={BAR_HERO} icon={<ClipboardList />} onClick={() => s.open({ t: 'daily', jobId: job.id })} data-progress-send>Daily update</Button>
          </BarGroup>
        )}
      </div>

      {/* every room, floor by floor: how far each one is — tap one for its walls and floors */}
      {rooms.length > 0 && (
        <div className={PAPER} data-progress-list>
          <div className="flex min-h-10 items-center gap-3 border-b border-line-2 bg-white px-5 text-[0.8125rem] font-semibold text-ink-2 max-sm:px-3" data-progress-head>
            <span>Where it’s up to</span>
            {rooms.length > 1 && <button type="button" onClick={() => setOpen(allOpen ? [] : rooms.map((r) => r.name))} className="rounded-md px-1.5 py-0.5 text-[0.8125rem] font-semibold text-brand-700 hover:bg-brand-50" data-progress-openall={allOpen ? 'open' : 'closed'}>{allOpen ? 'Close all' : 'Open all'}</button>}
            {canSet && <span className="ml-auto text-[0.78125rem] font-normal text-muted max-md:hidden">Tap a wall or floor’s % to put it right</span>}
          </div>
          {groups.map((g) => (
            <section key={g.floor} data-floor={g.floor}>
              {floors && <FloorBand floor={g.floor} rooms={g.rooms.length} />}
              {g.rooms.map((r, k) => <ProgressRoom key={r.name} job={job} r={r} first={k === 0 && !floors} open={open.includes(r.name)} onToggle={() => toggle(r.name)} canSet={canSet} />)}
            </section>
          ))}
        </div>
      )}
      {/* the daily updates, one day at a time — the newest first; ‹ for the day before */}
      {days.length > 0 && <div className="-mb-2 px-1 text-[0.8125rem] font-semibold text-ink-2" data-progress-days-head>Daily updates</div>}
      <section className={SHEET} data-progress-days>
        {day ? (
          <>
            <div className="flex min-w-0 items-center gap-3 px-4 py-2.5 max-sm:px-3" data-progress-day={day.label}>
              <button type="button" onClick={() => setAt(i + 1)} disabled={i >= days.length - 1} aria-label="The day before" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-wash text-ink-2 transition hover:bg-wash-2 disabled:opacity-35" data-progress-older><ChevronLeft className="h-4 w-4" /></button>
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="text-[0.9375rem] font-semibold text-ink" data-progress-day-label>{day.label}</span>
                <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.8125rem] text-muted">
                  {day.entries.map((e, k) => (
                    <span key={e.id} className="inline-flex items-center gap-1.5">
                      {k > 0 && <span aria-hidden>·</span>}
                      <Avatar who={e.who} size={18} />
                      <span className="text-ink-2">{PEOPLE[e.who]?.short || 'The crew'}</span>
                      {e.workers && e.workers > 1 ? <span>· {e.workers} people</span> : null}
                    </span>
                  ))}
                  <span>· {movedN ? `${movedN} ${movedN === 1 ? 'wall or floor' : 'walls and floors'} moved` : 'nothing marked'}</span>
                  {day.entries.some((e) => e.gc) && <span>· sent to the GC</span>}
                </span>
              </div>
              <button type="button" onClick={() => setAt(i - 1)} disabled={i <= 0} aria-label="The day after" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-wash text-ink-2 transition hover:bg-wash-2 disabled:opacity-35" data-progress-newer><ChevronRight className="h-4 w-4" /></button>
            </div>
            {/* that day's own words: the note, what's flagged, what's next */}
            {(day.entries.some((e) => e.note) || issues.length > 0 || next.length > 0) && (
              <div className="flex flex-col gap-1.5 border-t border-line-2 px-5 py-3 max-sm:px-3" data-progress-day-notes>
                {day.entries.filter((e) => e.note).map((e) => <p key={e.id} className="text-[0.9375rem] leading-relaxed text-ink-2">{e.note}</p>)}
                {issues.map((x) => <span key={x} className="inline-flex items-start gap-1.5 text-[0.875rem] font-medium text-bad-600"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{x}</span>)}
                {next.length > 0 && <div className="text-[0.875rem] text-muted">Next: {next.join(', ')}</div>}
              </div>
            )}
            {/* what moved that day: room by room, each wall or floor — how much, and where it got */}
            {movedN > 0 && (
              <div className="border-t border-line-2" data-progress-moved-day>
                {[...moved.entries()].filter(([, m]) => m.items.length).map(([name, m]) => {
                  const r = rooms.find((x) => same(x.name, name))
                  return (
                    <div key={name} data-progress-moved={name}>
                      <div className="flex min-h-8 items-center px-5 pt-2 text-[0.75rem] text-muted max-sm:px-3"><b className={cn(ROOM_NAME, 'text-[0.75rem] text-muted')}>{name}</b></div>
                      {m.items.map((it) => <MovedLine key={it.surface} jobId={job.id} room={r} it={it} className="border-t-0" />)}
                    </div>
                  )
                })}
                <div className="h-2" aria-hidden />
              </div>
            )}
            {media.length > 0 && <div className="border-t border-line-2 px-5 py-3 max-sm:px-3"><DayPhotos media={media} /></div>}
          </>
        ) : (
          <div className="px-5 py-3.5 text-[0.875rem] text-muted max-sm:px-3" data-progress-none>{inField ? 'No daily update yet. Each one shows here: what moved, the note and the photos.' : 'They start the first day on site.'}</div>
        )}
      </section>

    </div>
  )
}

/** what moved on one day, room by room — the update's rooms matched to the scope's (any case); two updates the same day:
 *  each wall or floor once, from the lowest it was to the highest it got */
export function movedOn(entries: DiaryEntry[], rooms: Room[]): Map<string, Moved> {
  const moved = new Map<string, Moved>()
  entries.forEach((e) => e.rooms.forEach((r) => {
    const rm = rooms.find((x) => same(x.name, r.room))
    const key = rm?.name || r.room
    const m = moved.get(key) || { items: [], notes: [] }
    /* (Dec 21) a prep line its floor's Prep finished isn't a line of its own: the floor says Prep */
    r.items.forEach((it) => {
      if (rm && isPrepLine(it.surface) && rm.surfaces.some((x) => !isPrepLine(x.name))) return
      const k = m.items.findIndex((x) => same(x.surface, it.surface))
      if (k >= 0) m.items[k] = { surface: it.surface, from: Math.min(m.items[k].from, it.from), to: Math.max(m.items[k].to, it.to) }
      else m.items.push({ ...it })
    })
    if (r.note) m.notes.push(r.note)
    if (m.items.length || m.notes.length) moved.set(key, m)
  }))
  return moved
}

/** a day's photos and videos, small, in a row (+N on the last when there are more) — tap one to see them big */
export function DayPhotos({ media }: { media: (React.ComponentProps<typeof MediaTile>['m'] & { room?: string; day?: string })[] }) {
  const s = useStore()
  return (
    <div className="grid grid-cols-[repeat(6,minmax(0,5.5rem))] gap-2 max-sm:grid-cols-4" data-progress-photos>
      {media.slice(0, PICS).map((m, k) => (
        <span key={m.id} className="relative block">
          <MediaTile m={m} onClick={() => s.open({ t: 'media', items: media, index: k })} />
          {k === PICS - 1 && media.length > PICS && <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-[rgba(13,22,40,.55)] text-[0.9375rem] font-semibold text-white">+{media.length - PICS}</span>}
        </span>
      ))}
    </div>
  )
}

/** one wall or floor that moved that day: its tile's picture, its name — how much that day added, and where it got (one
 *  thin bar, one green, and the word) */
export function MovedLine({ jobId, room, it, className }: { jobId: string; room?: Room; it: DiaryItem; className?: string }) {
  const x = room?.surfaces.find((y) => same(y.name, it.surface))
  const tile = x ? tileOf(jobId, x.tile) : undefined
  const gain = Math.max(0, it.to - it.from)
  return (
    <div className={cn('flex min-h-[2.5rem] items-center gap-3 border-t border-line-2 px-5 py-1 max-sm:px-3', className)} data-progress-line={it.surface} data-progress-to={it.to}>
      {tile ? <TileImg tile={tile} size={24} radius={4} /> : <span className="h-6 w-6 shrink-0 rounded-[4px] bg-wash-2" aria-hidden />}
      <span className="min-w-0 flex-1 break-words text-[0.9375rem] text-ink">{it.surface}</span>
      <span className="shrink-0 text-right text-[0.8125rem] font-medium tnum text-forest-600" title={`${it.from}% → ${pctWord(it.to)}`}>+{gain}%</span>
      <ProgBar pct={it.to} className={cn(BAR, 'max-sm:hidden')} />
      <span className={cn(WORD, 'max-sm:w-[4.5rem]')}>{pctWord(it.to)}</span>
    </div>
  )
}

/** one room: its line (its name, how far it is — the bar and the word); tap it to open its walls and floors under it.
 *  Each wall or floor the same columns, its word a tap to put it right */
function ProgressRoom({ job, r, first, open, onToggle, canSet }: { job: Job; r: Room; first: boolean; open: boolean; onToggle: () => void; canSet: boolean }) {
  const p = roomPct(r)
  const stops = r.surfaces.filter(stopped)
  return (
    <div className={cn(!first && 'border-t border-line-2')} data-progress-room={r.name} data-room-open={open ? '' : undefined}>
      {/* (Dec 7) its line: tap it to open its walls and floors — and its word, like a wall's, sets the whole room at once
          (bringing a project up to date) */}
      <div className={cn('flex min-h-11 w-full min-w-0 items-center gap-3 pr-5 transition hover:bg-wash max-sm:pr-3', open && 'bg-wash')}>
        <button type="button" onClick={onToggle} aria-expanded={open} className="group flex min-w-0 flex-1 items-center gap-3 self-stretch py-1.5 pl-5 text-left max-sm:pl-3" data-progress-room-head>
          <ChevronRight className={cn('h-4 w-4 shrink-0 text-faint transition-transform group-hover:text-ink-2', open && 'rotate-90')} aria-hidden />
          <b className={cn(ROOM_NAME, 'min-w-0 flex-1 break-words text-[0.8125rem] text-ink')}>{r.name}</b>
          {stops.length > 0 && <span className="shrink-0 text-[0.8125rem] font-medium text-bad-600 max-sm:hidden" title={stops.map((x) => `${x.name}${x.reason ? `: ${x.reason}` : ''}`).join('\n')} data-progress-room-stopped>{stops.length} stopped</span>}
        </button>
        <ProgBar pct={p} className={BAR} />
        {canSet && r.surfaces.length > 0 ? (
          <Menu align="end" width={230} trigger={
            <button type="button" aria-label={`${r.name}: the whole room. Change it`} className={cn(WORD, p === 0 && 'font-normal text-muted', 'inline-flex h-8 items-center justify-end gap-1 rounded-lg pr-1 transition hover:bg-wash-2 hover:text-ink data-[state=open]:bg-wash-2')} data-progress-room-set={r.name}>
              <span data-progress-room-pct>{p >= 100 ? 'Done' : p === 0 ? 'Not started' : `${p}%`}</span><ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" />
            </button>
          }>
            <MenuLabel>{r.name} · the whole room</MenuLabel>
            {WALL_STEPS.map((st) => <MenuItem key={st.to} hint={st.hint} onSelect={() => setRoomProgress(job.id, r.name, st.to)} data-progress-room-step={st.label}>{st.label}</MenuItem>)}
          </Menu>
        ) : <span className={cn(WORD, p === 0 && 'font-normal text-muted')} data-progress-room-pct>{p >= 100 ? 'Done' : p === 0 ? 'Not started' : `${p}%`}</span>}
      </div>
      {open && (
        <div className="bg-white" data-progress-walls={r.name}>
          {countedOf(r.surfaces).map((x) => <WallLine key={x.name} job={job} r={r} x={x} canSet={canSet} />)}
        </div>
      )}
    </div>
  )
}

/** a wall or floor, under its room: its tile's picture and its name — the bar, and its word: a tap to put it right */
function WallLine({ job, r, x, canSet }: { job: Job; r: Room; x: Surface; canSet: boolean }) {
  const tile = tileOf(job.id, x.tile)
  const takes = takesTile(x.name)
  const stop = stopped(x)
  const word = stop ? 'Stopped' : lineWord(x, takes) || 'Not started'
  const p = x.state === 'done' ? 100 : Math.max(0, Math.min(100, x.pct || 0))
  const cur = stepOf(x)
  const wordCls = cn(WORD, stop ? 'font-medium text-bad-600' : word === 'Not started' || word === 'Later' ? 'font-normal text-muted' : '')
  return (
    /* (Dec 21) on a phone: no bar on a wall or floor (its word says it), so its name has the room for it */
    <div className="flex min-h-[2.75rem] min-w-0 items-center gap-3 border-t border-line-2 py-1 pl-12 pr-5 max-sm:pl-10 max-sm:pr-3" data-progress-wall={x.name} data-progress-word={word}>
      {tile ? <TileImg tile={tile} size={24} radius={4} /> : <span className="h-6 w-6 shrink-0 rounded-[4px] bg-wash-2" aria-hidden />}
      <span className="min-w-0 flex-1 break-words text-[0.9375rem] text-ink" title={stop && x.reason ? x.reason : undefined}>{x.name}</span>
      {word === 'Later' ? <span className={cn(BAR, 'inline-flex shrink-0 items-center justify-end text-faint max-sm:hidden')} aria-hidden><Clock3 className="h-3.5 w-3.5" /></span> : <ProgBar pct={p} className={cn(BAR, 'max-sm:hidden')} />}
      {canSet ? (
        <Menu align="end" width={230} trigger={
          <button type="button" aria-label={`${x.name}: where it is, ${word}. Change it`} className={cn(wordCls, 'inline-flex h-8 items-center justify-end gap-1 rounded-lg pr-1 transition hover:bg-wash-2 hover:text-ink data-[state=open]:bg-wash-2')} data-progress-set={x.name}>
            <span>{word}</span><ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" />
          </button>
        }>
          <MenuLabel>{x.name} · where it is</MenuLabel>
          {WALL_STEPS.map((st) => <MenuItem key={st.to} checked={cur === st.to && !x.later} hint={st.hint} onSelect={() => setWallProgress(job.id, r.name, x.name, st.to)} data-progress-step={st.label}>{st.label}</MenuItem>)}
          {takes && !isGrouted(x) && <>
            <MenuSep />
            <MenuItem icon={<Clock3 className="h-4 w-4" />} onSelect={() => setLater(job.id, r.name, x.name, !x.later)} hint={x.later ? undefined : 'It doesn’t hold the room up'} data-progress-later>{x.later ? 'Not for later any more' : 'Leave it for later'}</MenuItem>
          </>}
        </Menu>
      ) : <span className={wordCls}>{word}</span>}
    </div>
  )
}
