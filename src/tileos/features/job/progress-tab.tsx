/* A project's progress. (Dec 29, 9:27 and 10:16, Jacob: "make it a little cleaner, a little nicer. It's like too much there… I like
 * everything is 1 row, nice, clean") One button for today's update (the same window as from Today, features/job/update); the updates,
 * a row a day; every room, a row each, opened to see its walls and floors. How far the whole job is stands on the green. Nothing is
 * marked here: a word can be put right by hand */
import * as React from 'react'
import { useStore } from '@/tileos/store'
import { Button, BAR_MAIN } from '@/tileos/components/ui/core'
import { PageMore } from '@/tileos/components/ui/pagemore'
import type { Job } from '@/tileos/data/model'
import { countedOf, jobPct } from '@/tileos/data/jobs'
import type { DiaryEntry } from '@/tileos/data/field'
import { TODAY, isoFromLabel } from '@/tileos/lib/today'
import { UPDATE_STAGES } from '../steps'
import { setJobProgress } from '../progress'
import { BAR_SUM, PAPER, PaperBar } from './kit'
import { MarkList, UpdateLine, updateDays, movedOn } from './update'
import type { BoardView } from './board'

/** every job that's ours has a Progress tab (one still getting ready too: its first update goes in there) */
export const hasProgress = (s: { diary: Record<string, DiaryEntry[] | undefined> }, job: Job) => UPDATE_STAGES.includes(job.stage) || !!s.diary[job.id]?.length

export function ProgressTab({ job }: { job: Job; open?: (v: BoardView) => void }) {
  const s = useStore()
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const diary = s.diary[job.id] || []
  const left = rooms.flatMap((r) => countedOf(r.surfaces)).filter((x) => x.state !== 'done').length
  /* (Dec 22) its walls and floors as they are now — never a number saved before they moved */
  const pct = rooms.length ? jobPct(rooms) : job.pct ?? 0
  const ours = UPDATE_STAGES.includes(job.stage)
  const sends = ours && ['owner', 'pm', 'office', 'site', 'crew'].includes(s.role)
  /* who can put a wall right by hand: whoever runs the job on site and in the office */
  const canSet = ours && ['owner', 'pm', 'office', 'site'].includes(s.role)
  const days = updateDays(diary)
  const [more, setMore] = React.useState(false)
  const [openDay, setOpenDay] = React.useState('')
  const sent = diary.some((e) => (isoFromLabel(e.date) || '') === TODAY)
  /* installing: how far the whole job is stands on the green already */
  const said = [job.stage !== 'installation' && pct > 0 ? `${pct}%` : '', rooms.length ? (left ? `${left} to go` : 'All done') : ''].filter(Boolean).join(' · ')
  return (
    <div className="flex flex-col gap-6" data-progress-tab data-progress-pct={pct}>
      <PaperBar className="mb-0" mark="data-progress-rooms" lead={said ? <span className={BAR_SUM} data-progress-left>{said}</span> : undefined}>
        {sends && <Button variant={sent ? 'secondary' : 'primary'} className={BAR_MAIN} onClick={() => s.open({ t: 'daily', jobId: job.id })} data-progress-update>{sent ? 'Change today’s update' : 'Today’s update'}</Button>}
        {canSet && rooms.length > 0 && <PageMore label="More for the progress" items={[
          { label: 'Put in what was done before', onSelect: () => s.open({ t: 'daily', jobId: job.id, before: true }), mark: 'data-progress-before' },
          left > 0 && { label: 'Everything is done', onSelect: () => setJobProgress(job.id, 100), mark: 'data-progress-all-done' },
        ]} />}
      </PaperBar>
      {days.length > 0 && (
        <section data-progress-days>
          <div className="flex items-center justify-between gap-3 px-1 pb-2">
            <h2 className="text-[0.9375rem] font-semibold leading-6 text-ink" data-progress-days-head>Updates</h2>
            {days.length > 3 && <button type="button" onClick={() => setMore(!more)} className="text-[0.9375rem] font-semibold leading-6 text-brand-700 hover:underline" data-progress-older>{more ? 'Show less' : `All ${days.length}`}</button>}
          </div>
          <div className={PAPER} data-progress-day-lines>
            {(more ? days : days.slice(0, 3)).map((g) => <UpdateLine key={g.label} job={job} label={g.label} entries={g.entries} open={openDay === g.label} onToggle={() => setOpenDay(openDay === g.label ? '' : g.label)} />)}
          </div>
        </section>
      )}
      <section data-progress-list>
        {days.length > 0 && <h2 className="px-1 pb-2 text-[0.9375rem] font-semibold leading-6 text-ink">Rooms</h2>}
        <MarkList job={job} day={TODAY} canMark={false} fix={canSet} />
      </section>
    </div>
  )
}

/** what moved on one day, room by room (it lives with the update now) */
export { movedOn }
