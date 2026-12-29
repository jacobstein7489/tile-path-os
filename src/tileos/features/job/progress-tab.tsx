/* A project's progress. (Dec 29, 9:27, Jacob: "make it a little cleaner, a little nicer. It's like too much there") Three
 * things: how far the whole job is, with one button for today's update (the same window as from Today, features/job/update);
 * every room on a line, opened to see its walls and floors; and the updates that went out, a line a day. Nothing is marked
 * here: a word can be put right by hand */
import * as React from 'react'
import { MoreHorizontal } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button, BAR_MAIN } from '@/tileos/components/ui/core'
import { Menu, MenuItem } from '@/tileos/components/ui/overlay'
import type { Job } from '@/tileos/data/model'
import { countedOf, jobPct } from '@/tileos/data/jobs'
import type { DiaryEntry } from '@/tileos/data/field'
import { TODAY, isoFromLabel } from '@/tileos/lib/today'
import { IN_FIELD_STAGES } from '../steps'
import { setJobProgress } from '../progress'
import { ProgBar } from './kit'
import { MarkList, UpdateLine, updateDays, movedOn } from './update'
import type { BoardView } from './board'

/** the Progress tab shows once a project is on site, or has an update */
export const hasProgress = (s: { diary: Record<string, DiaryEntry[] | undefined> }, job: Job) => IN_FIELD_STAGES.includes(job.stage) || !!s.diary[job.id]?.length

export function ProgressTab({ job }: { job: Job; open?: (v: BoardView) => void }) {
  const s = useStore()
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const diary = s.diary[job.id] || []
  const left = rooms.flatMap((r) => countedOf(r.surfaces)).filter((x) => x.state !== 'done').length
  /* (Dec 22) its walls and floors as they are now — never a number saved before they moved */
  const pct = rooms.length ? jobPct(rooms) : job.pct ?? 0
  const inField = IN_FIELD_STAGES.includes(job.stage)
  const sends = inField && ['owner', 'pm', 'office', 'site', 'crew'].includes(s.role)
  /* who can put a wall right by hand: whoever runs the job on site and in the office */
  const canSet = inField && ['owner', 'pm', 'office', 'site'].includes(s.role)
  const days = updateDays(diary)
  const [more, setMore] = React.useState(false)
  const [openDay, setOpenDay] = React.useState('')
  const sent = diary.some((e) => (isoFromLabel(e.date) || '') === TODAY)
  return (
    <div className="flex flex-col gap-5" data-progress-tab>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-[0.875rem] border border-line bg-white px-5 py-3.5 max-sm:px-4" data-progress-rooms>
        <span className="font-display text-[1.75rem] font-bold leading-none tracking-[-0.02em] tnum text-ink" data-progress-pct>{pct}%</span>
        <ProgBar pct={pct} className="h-2 min-w-[6rem] flex-1" />
        {rooms.length > 0 && <span className="text-[0.9375rem] tnum text-muted max-sm:hidden" data-progress-left>{left ? `${left} to go` : 'All done'}</span>}
        {(sends || canSet) && (
          <span className="flex items-center gap-2 max-sm:w-full">
            {sends && <Button variant={sent ? 'secondary' : 'primary'} className={sent ? BAR_MAIN : 'max-sm:h-12 max-sm:flex-1'} onClick={() => s.open({ t: 'daily', jobId: job.id })} data-progress-update>{sent ? 'Add to today’s update' : 'Today’s update'}</Button>}
            {canSet && rooms.length > 0 && (
              <Menu align="end" width={270} trigger={<button type="button" aria-label="More" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-wash-2 text-ink-2 transition-colors hover:bg-wash-3 max-sm:h-12 max-sm:w-12" data-progress-more><MoreHorizontal className="h-[1.125rem] w-[1.125rem]" /></button>}>
                <MenuItem onSelect={() => s.open({ t: 'daily', jobId: job.id, before: true })} data-progress-before>Put in what was done before</MenuItem>
                {left > 0 && <MenuItem onSelect={() => setJobProgress(job.id, 100)} data-progress-all-done>Everything is done</MenuItem>}
              </Menu>
            )}
          </span>
        )}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-6">
        <section data-progress-list><h2 className="px-1 pb-2 text-[0.9375rem] font-semibold text-ink">Rooms</h2><MarkList job={job} day={TODAY} canMark={false} fix={canSet} /></section>
        <section data-progress-days>
          <h2 className="px-1 pb-2 text-[0.9375rem] font-semibold text-ink" data-progress-days-head>Updates</h2>
          {days.length ? (
            <div className="overflow-clip rounded-[0.875rem] border border-line bg-white" data-progress-day-lines>
              {(more ? days : days.slice(0, 8)).map((g) => <UpdateLine key={g.label} job={job} label={g.label} entries={g.entries} open={openDay === g.label} onToggle={() => setOpenDay(openDay === g.label ? '' : g.label)} />)}
            </div>
          ) : <div className="rounded-[0.875rem] border border-line bg-white px-5 py-4 text-[0.9375rem] text-muted" data-progress-none>{inField ? 'None yet. Each day shows here in one line.' : 'They start the first day on site.'}</div>}
          {days.length > 8 && !more && <button type="button" onClick={() => setMore(true)} className="mx-auto mt-2 block rounded-full px-4 py-2 text-[0.9375rem] font-semibold text-ink-2 hover:bg-wash" data-progress-older>Older updates</button>}
        </section>
      </div>
    </div>
  )
}

/** what moved on one day, room by room (it lives with the update now) */
export { movedOn }
