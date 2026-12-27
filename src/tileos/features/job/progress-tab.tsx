/* A project's progress. (Dec 21, Jacob: "the way today's update moved from 50 to 85… there's better ways… go for it")
 *   on top            how far the whole job is: the number, a bar, and the Daily update button
 *   where it's up to  floor by floor, every wall and floor: its name, its word (Started · Half tiled · Mostly tiled · Tiled
 *                     · Grouted) and a bar. Tap the bar where it's up to (the short piece at its end is the grout): what
 *                     today added shows in light green, and "N changed today · Send update" comes up. Tap a word: put it
 *                     right by hand
 *   the updates       each day's the card the office got: the words, each area's photo, word and bar
 * A phone: one at a time (Where it's up to · Updates). A computer: side by side. The pieces are in ./update */
import * as React from 'react'
import { ClipboardList } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button, BAR_MAIN } from '@/tileos/components/ui/core'
import { TileImg } from '@/tileos/components/ui/swatch'
import { cn } from '@/tileos/lib/utils'
import type { Job } from '@/tileos/data/model'
import { tileOf, countedOf, surfacePct, jobPct, type Room } from '@/tileos/data/jobs'
import type { DiaryEntry, DiaryItem } from '@/tileos/data/field'
import { TODAY, dayShort, isoFromLabel } from '@/tileos/lib/today'
import { MediaTile } from '../field'
import { IN_FIELD_STAGES } from '../steps'
import { pctWord, TILED_PCT, setJobProgress } from '../progress'
import { ProgBar, PROG_WORD } from './kit'
import { MarkList, UpdateLine, updateDays, useDraft, useDrafts, updateDayOptions, areasOf, movesOf, movedOn } from './update'
import { SearchSelect } from '@/tileos/components/ui/select'
import { FilmIt } from './filmit'
import type { BoardView } from './board'

/** the photos shown for a day before "+N" */
const PICS = 6

/** the Progress tab shows once a project is on site, or has an update */
export const hasProgress = (s: { diary: Record<string, DiaryEntry[] | undefined> }, job: Job) => IN_FIELD_STAGES.includes(job.stage) || !!s.diary[job.id]?.length

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** the right side of every line, rooms and walls alike — the bar, then the word (a wall's: a tap to change it) */
const BAR = 'w-24 max-sm:w-12'
const WORD = cn(PROG_WORD, 'w-[6rem] whitespace-nowrap')

const areas0 = (rooms: Room[], diary: DiaryEntry[], day: string) => areasOf(rooms, diary, day).flatMap((g) => g.areas)

export function ProgressTab({ job }: { job: Job; open?: (v: BoardView) => void }) {
  const s = useStore()
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const diary = s.diary[job.id] || []
  /* (Dec 21) the walls and floors — not the prep lines under them (their Prep says it) */
  const all = rooms.flatMap((r) => countedOf(r.surfaces))
  const done = all.filter((x) => x.state === 'done').length
  /* (Dec 22) tiled, grout still to do: said as tiled — "0 of 21 done" beside floors all tiled read as nothing done */
  const tiled = all.filter((x) => surfacePct(x) >= TILED_PCT).length
  /* (Dec 22) its walls and floors as they are now — never a number saved before they moved */
  const pct = rooms.length ? jobPct(rooms) : job.pct ?? 0
  const inField = IN_FIELD_STAGES.includes(job.stage)
  const sends = inField && ['owner', 'pm', 'office', 'site', 'crew'].includes(s.role)
  /* who can put a wall right by hand: whoever runs the job on site and in the office */
  const canSet = inField && ['owner', 'pm', 'office', 'site'].includes(s.role)
  const days = updateDays(diary)
  const [more, setMore] = React.useState(false)
  const [openDay, setOpenDay] = React.useState('')
  /* (Dec 21, Jacob: "it's all process, next… a little complicated") the update is done right here: tap where it's up
     to, then Send update. The day it's for: today, or one of the week before (it starts where it was that morning) */
  const day = useDrafts((all) => all[job.id]?.day) || TODAY
  const pickDay = (v: string) => useDrafts.setState((all) => ({ ...all, [job.id]: { day: v, marks: {}, photos: {} } }))
  const d = useDraft(job.id, day)
  const n = movesOf(areas0(rooms, diary, day), d.marks).length
  /* (Dec 22, Jacob: "I want to start going to the jobs… snapping videos") at a job where nothing moved: Send update
     still there (a phone), for the photos and videos alone — until today's update is in */
  /* (Dec 23) any day not sent yet, on a phone or a computer: photos, a note or "short on material" alone go too */
  const sentThatDay = diary.some((e) => (isoFromLabel(e.date) || '') === day)
  const bare = !n && !sentThatDay && rooms.length > 0
  /* a phone: one at a time — where it's up to, or the updates. A computer: side by side */
  const [view, setView] = React.useState<'list' | 'updates'>('list')
  const tab = (k: 'list' | 'updates', label: string) => (
    <button type="button" role="tab" aria-selected={view === k} onClick={() => setView(k)} className={cn('h-9 min-w-0 rounded-[0.5625rem] px-2 text-[0.875rem] font-semibold transition-[background-color,color,box-shadow] duration-150', view === k ? 'bg-pure text-ink shadow-[0_0.0625rem_0.1875rem_rgba(35,34,30,.12),0_0_0_0.0625rem_rgba(35,34,30,.04)]' : 'text-muted hover:bg-white/60 hover:text-ink')} data-progress-view={k}>{label}</button>
  )
  return (
    <div className="flex flex-col gap-4" data-progress-tab>
      {/* (Dec 27) the fast way, on top: film it (or say it), and today's update is filled in */}
      {sends && <FilmIt job={job} rooms={rooms} day={day} />}
      {/* how far the whole job is — the number, a bar */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[0.875rem] border border-line bg-white px-5 py-3.5 max-sm:px-4" data-progress-rooms>
        <span className="flex shrink-0 items-baseline gap-1.5">
          <span className="font-display text-[1.5rem] font-semibold leading-none tracking-[-0.02em] tnum text-ink" data-progress-pct>{pct}%</span>
          <span className="text-[0.9375rem] text-ink-2">installed</span>
        </span>
        <ProgBar pct={pct} className="h-2 min-w-[6rem] flex-1" />
        {/* (Dec 24, Jacob: "6 out of 8, no one knows what… means") what's left, in words — and everything done, one tap */}
        <span className="text-[0.875rem] text-muted tnum max-sm:hidden" data-progress-left>{!all.length ? 'No rooms on the scope yet' : done >= all.length ? 'All done' : `${all.length - done} ${all.length - done === 1 ? 'wall or floor' : 'walls and floors'} to go`}</span>
        {canSet && all.length > 0 && done < all.length && <Button className={BAR_MAIN} onClick={() => setJobProgress(job.id, 100)} data-progress-all-done>All done</Button>}
      </div>
      <div role="tablist" aria-label="Progress" className="grid grid-cols-2 gap-1 rounded-[0.8125rem] bg-wash-2 p-1 lg:hidden" data-progress-views>
        {tab('list', 'Where it’s up to')}
        {tab('updates', days.length ? `Updates · ${days.length}` : 'Updates')}
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-6">
        <div className={cn('flex flex-col gap-2.5', view !== 'list' && 'max-lg:hidden')} data-progress-list>
          {sends && rooms.length > 0 && (
            /* the day it's for, then how: a phone, one under the other; a computer, side by side */
            <div className="flex flex-col gap-2 px-1 sm:flex-row sm:items-center sm:gap-4" data-progress-how>
              <span className="flex shrink-0 items-center gap-2 sm:order-2" data-daily-day={day}><span className="text-[0.875rem] text-muted">For</span><span className="w-[13.75rem]"><SearchSelect label="Day" value={day} onChange={pickDay} options={updateDayOptions()} search={false} width={240} /></span></span>
              <span className="min-w-0 flex-1 text-[0.875rem] leading-snug text-muted sm:order-1">Tap where it’s up to. The last piece is the grout.</span>
            </div>
          )}
          <MarkList job={job} day={day} canMark={sends} fix={canSet} />
        </div>
        <div className={cn('flex flex-col gap-2.5', view !== 'updates' && 'max-lg:hidden')} data-progress-days>
          <h2 className="px-1 text-[0.9375rem] font-semibold text-ink max-lg:hidden" data-progress-days-head>Daily updates</h2>
          {days.length ? (
            <div className="overflow-clip rounded-[0.875rem] border border-line bg-white" data-progress-day-lines>
              {(more ? days : days.slice(0, 10)).map((g) => <UpdateLine key={g.label} job={job} label={g.label} entries={g.entries} open={openDay === g.label} onToggle={() => setOpenDay(openDay === g.label ? '' : g.label)} />)}
            </div>
          ) : <div className="rounded-[0.875rem] border border-line bg-white px-5 py-4 text-[0.9375rem] text-muted" data-progress-none>{inField ? 'No daily update yet. Each day shows here in one line.' : 'They start the first day on site.'}</div>}
          {days.length > 10 && !more && <button type="button" onClick={() => setMore(true)} className="self-center rounded-full px-4 py-2 text-[0.9375rem] font-semibold text-ink-2 hover:bg-wash" data-progress-older>Older updates</button>}
        </div>
      </div>
      {sends && (n > 0 || bare) && (
        <div className={cn('sticky bottom-3 z-10 flex items-center gap-3 rounded-[1.125rem] bg-pure/95 py-2.5 pl-5 pr-2.5 shadow-[0_1px_2px_rgba(31,30,27,.08),0_10px_28px_rgba(31,30,27,.16)] backdrop-blur')} data-progress-sendbar {...(n ? {} : { 'data-progress-sendbar-bare': '' })}>
          <span className="min-w-0 flex-1 text-[0.9375rem] text-muted">{n ? <><b className="text-ink">{n}</b> changed {day === TODAY ? 'today' : `for ${dayShort(day)}`}</> : 'Nothing marked. Send photos or a note'}</span>
          <button type="button" onClick={() => s.open({ t: 'daily', jobId: job.id, review: true, day })} className="h-12 shrink-0 rounded-[0.875rem] bg-brand-600 px-5 text-[1rem] font-semibold text-white transition hover:bg-brand-700" data-progress-sendbar-go>Send update</button>
        </div>
      )}
    </div>
  )
}

/** what moved on one day, room by room (it lives with the update now) */
export { movedOn }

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
