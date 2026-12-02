/* A project's progress (Dec 2) — laid out the same way as its Scope of work: floor by floor (the green bands), room by
 * room (the gray bands), every room with how far it is. On top: how far the whole job is, and the daily updates one day
 * at a time (‹ ›, the newest first) — who was there, the note, what was flagged, the photos. Under each room, what moved
 * that day, one wall or floor a line with its tile's picture and the same small bar as everywhere: what was there before
 * lighter, what that day added in the full green — and the word it ended at (Done, Tiled, 75%). Every bar and every
 * word stands in one straight column down the page, rooms and lines alike. Tap a room for its own daily log and photos. */
import * as React from 'react'
import { ChevronLeft, ChevronRight, ClipboardList, TriangleAlert } from 'lucide-react'
import { useStore, NOW } from '@/tileos/store'
import { Button, Avatar } from '@/tileos/components/ui/core'
import { TileImg } from '@/tileos/components/ui/swatch'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job } from '@/tileos/data/model'
import { roomPct, floorsOf, tileOf, type Room } from '@/tileos/data/jobs'
import type { DiaryEntry, DiaryItem } from '@/tileos/data/field'
import { TODAY, addDays, md } from '@/tileos/lib/today'
import { MediaTile } from '../field'
import { IN_FIELD_STAGES } from '../steps'
import { pctWord } from '../progress'
import { FloorBand, PAPER, ROOM_BAND, ROOM_GRAY, ROOM_NAME, ProgBar, PROG_WORD, BAR_BTN } from './kit'
import type { BoardView } from './board'

/** the photos shown for a day before "+N" */
const PICS = 6

/** the Progress tab shows once a project is on site, or has an update */
export const hasProgress = (s: { diary: Record<string, DiaryEntry[] | undefined> }, job: Job) => IN_FIELD_STAGES.includes(job.stage) || !!s.diary[job.id]?.length

/** what moved in one room on one day — several updates that day (two crews): all of it, each wall or floor once */
type Moved = { items: DiaryItem[]; notes: string[] }
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** the right side of every line, rooms and walls alike — that day's gain · the bar · the word · (a room) its arrow */
const GAIN = 'w-[3rem] shrink-0 text-right text-[0.8125rem] tnum text-muted max-sm:hidden'
const BAR = 'w-24 max-sm:w-14'
const WORD = cn(PROG_WORD, 'w-[3rem]')

export function ProgressTab({ job }: { job: Job; open?: (v: BoardView) => void }) {
  const s = useStore()
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const diary = s.diary[job.id] || []
  const all = rooms.flatMap((r) => r.surfaces)
  const done = all.filter((x) => x.state === 'done').length
  const pct = job.pct ?? 0
  const inField = IN_FIELD_STAGES.includes(job.stage)
  const sends = inField && ['owner', 'pm', 'office', 'site', 'crew'].includes(s.role)
  /* the days: Today, Yesterday, then "Thu, Nov 26" — newest first, two updates on one day under one day */
  const yest = md(addDays(TODAY, -1))
  const dayOf = (e: DiaryEntry) => (e.date === NOW || e.date === md(TODAY) ? 'Today' : e.date === yest ? 'Yesterday' : e.day || e.date)
  const days: { label: string; entries: DiaryEntry[] }[] = []
  diary.forEach((e) => { const l = dayOf(e); const g = days.find((x) => x.label === l); if (g) g.entries.push(e); else days.push({ label: l, entries: [e] }) })
  const [at, setAt] = React.useState(0)
  const i = Math.min(at, Math.max(0, days.length - 1))
  const day = days[i]
  const moved = movedOn(day?.entries || [], rooms)
  const groups = floorsOf(rooms)
  const floors = groups.length > 1 || (!!groups[0] && groups[0].floor !== 'Rooms')
  /* rooms the update names that aren't on the scope (renamed, or never added): said at the end, not lost */
  const strays = [...moved.keys()].filter((n) => !rooms.some((r) => r.name === n))
  const media = (day?.entries || []).flatMap((e) => e.rooms.flatMap((r) => (r.media || []).map((m) => ({ ...m, room: r.room, day: e.day, who: e.who }))))
  const issues = (day?.entries || []).flatMap((e) => e.issues || [])
  const next = Array.from(new Set((day?.entries || []).flatMap((e) => e.tomorrow || [])))
  const movedN = [...moved.values()].reduce((n, m) => n + m.items.length, 0)
  return (
    <div className="flex flex-col gap-4" data-progress-tab>
      {/* how far the whole job is — one line, its bar under it; the daily update button on the right */}
      <section className="rounded-[0.875rem] border border-line bg-white px-5 py-4 max-sm:px-4" data-progress-rooms>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-1 items-baseline gap-2.5">
            <span className="font-display text-[1.75rem] font-semibold leading-none tracking-[-0.02em] tnum text-ink" data-progress-pct>{pct}%</span>
            <span className="text-[0.9375rem] text-ink-2">installed</span>
            <span className="text-[0.8125rem] text-muted tnum max-sm:hidden">· {all.length ? `${done} of ${all.length} walls and floors done` : 'no rooms on the scope yet'}</span>
          </div>
          {sends && <Button className={BAR_BTN} icon={<ClipboardList />} onClick={() => s.open({ t: 'daily', jobId: job.id })} data-progress-send>Daily update</Button>}
        </div>
        <ProgBar pct={pct} className="mt-3 h-2" />
        <div className="mt-2 text-[0.8125rem] text-muted tnum sm:hidden">{all.length ? `${done} of ${all.length} walls and floors done` : 'No rooms on the scope yet'}</div>
      </section>

      {/* the daily updates, one day at a time — the newest first; ‹ for the day before */}
      <section className="rounded-[0.875rem] border border-line bg-white px-5 py-3.5 max-sm:px-4" data-progress-days>
        {day ? (
          <>
            <div className="flex min-w-0 items-center gap-3" data-progress-day={day.label}>
              <button type="button" onClick={() => setAt(i + 1)} disabled={i >= days.length - 1} aria-label="The day before" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-wash-2 text-ink-2 transition hover:bg-wash-3 disabled:opacity-35" data-progress-older><ChevronLeft className="h-[1.0625rem] w-[1.0625rem]" /></button>
              <div className="min-w-0 flex-1 text-center">
                <div className="text-[1rem] font-semibold text-ink" data-progress-day-label>{day.label}</div>
                <div className="mt-0.5 flex min-w-0 flex-wrap items-center justify-center gap-x-1.5 text-[0.8125rem] text-muted">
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
                </div>
              </div>
              <button type="button" onClick={() => setAt(i - 1)} disabled={i <= 0} aria-label="The day after" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-wash-2 text-ink-2 transition hover:bg-wash-3 disabled:opacity-35" data-progress-newer><ChevronRight className="h-[1.0625rem] w-[1.0625rem]" /></button>
            </div>
            {/* that day's own words: the note, what's flagged, what's next — and the photos */}
            {(day.entries.some((e) => e.note) || issues.length > 0 || next.length > 0 || media.length > 0) && (
              <div className="mt-3 flex flex-col gap-2 border-t border-line-2 pt-3" data-progress-day-notes>
                {day.entries.filter((e) => e.note).map((e) => <p key={e.id} className="text-[0.9375rem] leading-relaxed text-ink-2">{e.note}</p>)}
                {issues.map((x) => <span key={x} className="inline-flex items-start gap-1.5 text-[0.875rem] font-medium text-bad-600"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{x}</span>)}
                {next.length > 0 && <div className="text-[0.875rem] text-muted">Next: {next.join(', ')}</div>}
                {media.length > 0 && <DayPhotos media={media} />}
              </div>
            )}
          </>
        ) : (
          <div className="text-[0.875rem] text-muted" data-progress-none>{inField ? 'No daily update yet. Each one shows here, room by room: what moved, the note and the photos.' : 'They start the first day on site.'}</div>
        )}
      </section>

      {/* every room, floor by floor — the same as the Scope of work: how far each one is, and what moved that day under it */}
      {rooms.length > 0 && (
        <div className={PAPER} data-progress-list>
          {groups.map((g) => (
            <section key={g.floor} data-floor={g.floor} className="[&+&]:border-t [&+&]:border-line">
              {floors && <FloorBand floor={g.floor} rooms={g.rooms.length} />}
              {g.rooms.map((r, k) => <ProgressRoom key={r.name} job={job} r={r} m={moved.get(r.name)} day={day?.label} first={k === 0 && !floors} />)}
            </section>
          ))}
          {strays.length > 0 && (
            <section className="border-t border-line" data-floor="">
              {strays.map((n, k) => <ProgressRoom key={n} job={job} name={n} m={moved.get(n)} day={day?.label} first={k === 0} />)}
            </section>
          )}
        </div>
      )}
    </div>
  )
}

/** what moved on one day, room by room — the update's rooms matched to the scope's (any case); two updates the same day:
 *  each wall or floor once, from the lowest it was to the highest it got */
export function movedOn(entries: DiaryEntry[], rooms: Room[]): Map<string, Moved> {
  const moved = new Map<string, Moved>()
  entries.forEach((e) => e.rooms.forEach((r) => {
    const key = rooms.find((x) => same(x.name, r.room))?.name || r.room
    const m = moved.get(key) || { items: [], notes: [] }
    r.items.forEach((it) => {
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

/** one wall or floor that moved: its tile's picture, its name — then what that day added, the bar (before lighter, that
 *  day in the full green) and where it ended. The same columns as its room's line above it */
export function MovedLine({ jobId, room, it, className }: { jobId: string; room?: Room; it: DiaryItem; className?: string }) {
  const x = room?.surfaces.find((y) => same(y.name, it.surface))
  const tile = x ? tileOf(jobId, x.tile) : undefined
  const gain = Math.max(0, it.to - it.from)
  return (
    <div className={cn('flex min-h-[2.75rem] items-center gap-3 border-t border-line-2 px-5 py-1.5 max-sm:px-3', className)} data-progress-line={it.surface} data-progress-to={it.to}>
      {tile ? <TileImg tile={tile} size={24} radius={4} /> : <span className="h-6 w-6 shrink-0 rounded-[4px] bg-wash-2" aria-hidden />}
      <span className="min-w-0 flex-1 break-words text-[0.9375rem] text-ink">{it.surface}</span>
      <span className={GAIN} title={`${it.from}% → ${pctWord(it.to)}`}>+{gain}%</span>
      <ProgBar pct={it.to} from={it.from} className={BAR} />
      <span className={WORD}>{pctWord(it.to)}</span>
      <span className="w-4 shrink-0" aria-hidden />
    </div>
  )
}

/** one room: its gray band (its name, how far it is — the bar and the word) — tap it for the room's daily log and photos;
 *  under it, what moved that day, one wall or floor a line, in the same columns */
function ProgressRoom({ job, r, name, m, day, first }: { job: Job; r?: Room; name?: string; m?: Moved; day?: string; first: boolean }) {
  const s = useStore()
  const room = r?.name || name || ''
  const p = r ? roomPct(r) : 0
  return (
    <div className={cn(!first && 'border-t border-line')} data-progress-room={room} data-moved={m ? '' : undefined}>
      <button type="button" onClick={() => s.open({ t: 'room', jobId: job.id, room })} disabled={!r} className={cn(ROOM_BAND, 'group min-h-10 w-full gap-3 px-5 py-1.5 text-left max-sm:px-3')} style={{ background: ROOM_GRAY }} aria-label={`${room}: its daily log and photos`}>
        <b className={cn(ROOM_NAME, 'min-w-0 flex-1 break-words group-hover:text-brand-700')}>{room}</b>
        {r && (
          <>
            <span className={GAIN} aria-hidden />
            <ProgBar pct={p} className={BAR} />
            <span className={cn(WORD, p === 0 && 'font-normal text-muted')} data-progress-room-pct>{p >= 100 ? 'Done' : `${p}%`}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden />
          </>
        )}
      </button>
      {/* what moved here that day: each wall or floor on its own line — its bar from where it was to where it got */}
      {m && (
        <div data-progress-moved={room}>
          {m.items.map((it) => <MovedLine key={it.surface} jobId={job.id} room={r} it={it} />)}
          {m.notes.map((n, k) => <div key={k} className="border-t border-line-2 px-5 py-2 text-[0.875rem] text-muted max-sm:px-3">{n}</div>)}
          <span className="sr-only">Moved {day}</span>
        </div>
      )}
    </div>
  )
}
