/* (Dec 28, Jacob, about the picture of Today: what's next on Cobblestone's green, the day's updates, then the list) The pieces
 * of Today that aren't a to-do line:
 *   NextCard   the one thing to do now, on the green, with its one button — and how the day is going under it
 *   Updates    every job with people on it today: how far it is, who's there, Update. One tap each
 *   SecHead    a part's name on the page, how many, and its one link */
import * as React from 'react'
import { Check, Plus } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { useStore, meOf, type Store } from '@/tileos/store'
import { PEOPLE, type Job } from '@/tileos/data/model'
import { TODAY } from '@/tileos/lib/today'
import { Stone } from '@/tileos/components/ui/stone'
import { FitLine } from '@/tileos/components/ui/fit'
import { SearchSelect } from '@/tileos/components/ui/select'
import { addToRounds, roundJobs, stopDone, updatedToday, usePicks } from './rounds'
import { workingOn } from './mytasks'

const stop = (e: React.SyntheticEvent) => e.stopPropagation()

/** a part of the page: its name, how many, and what can be done with all of it */
export function SecHead({ label, count, children, attrs }: { label: string; count?: React.ReactNode; children?: React.ReactNode; attrs?: Record<string, string> }) {
  return (
    <h2 className="flex min-h-9 items-center gap-2.5 px-1 max-sm:min-h-10" data-section-head {...attrs}>
      <span className="font-display text-[1.125rem] font-bold leading-6 tracking-[-0.01em] text-ink" data-part-name>{label}</span>
      {count != null && <span className="text-[0.9375rem] tnum text-muted" data-band-count>{count}</span>}
      {children && <span className="ml-auto flex shrink-0 items-center">{children}</span>}
    </h2>
  )
}
export const SEC_BOX = 'overflow-clip rounded-[0.875rem] border border-line bg-pure'

/* ---------------- how the day is going ---------------- */
export function DayBar({ done, left, onDone }: { done: number; left: number; /** what's done, on the list */ onDone?: () => void }) {
  const all = done + left
  if (!all) return null
  return (
    <div className="flex items-center gap-3.5 text-[0.875rem] tnum text-muted" data-day-progress={`${done}/${all}`}>
      {done && onDone ? <button type="button" onClick={(e) => { stop(e); onDone() }} className="shrink-0 rounded-sm hover:text-ink hover:underline" data-progress-done>{done} done</button> : <span className="shrink-0" data-progress-done>{done} done</span>}
      <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[.16]" aria-hidden><span className="block h-full rounded-full bg-[#a9dcc0] transition-[width] duration-700 ease-out" style={{ width: `${(done / all) * 100}%` }} data-progress-fill /></span>
      <span className="shrink-0" data-progress-left>{left ? `${left} to go` : 'Nothing left'}</span>
    </div>
  )
}
/** the card's button: cream, the only light thing on the green — a phone's the whole width */
const CREAM = '[&_button]:!inline-flex [&_button]:!h-10 [&_button]:!w-auto [&_button]:!min-w-[7.5rem] [&_button]:!items-center [&_button]:!justify-center [&_button]:!rounded-full [&_button]:!border-0 [&_button]:!bg-[#f7f4ed] [&_button]:!px-5 [&_button]:!text-[0.9375rem] [&_button]:!font-semibold [&_button]:!text-forest-800 [&_button]:!shadow-none [&_button]:!transition-colors [&_button:hover]:!bg-white max-sm:[&_button]:!h-11 max-sm:[&_button]:!w-full max-sm:[&_button]:!rounded-[0.75rem]'
/** what's next: the thing itself, where, and its one button. Tapped anywhere else, it opens */
export function NextCard({ why, problem, title, where, action, onClick, foot, leaving, id, label = 'Next' }: { why?: string; problem?: boolean; title: React.ReactNode; where?: string; action?: React.ReactNode; onClick?: () => void; foot?: React.ReactNode; leaving?: boolean; id?: string; label?: string }) {
  return (
    <div role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} data-todo data-todo-id={id} data-next-card
      onClick={onClick ? (e) => { if ((e.currentTarget as HTMLElement).contains(e.target as Node)) onClick() } : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onClick() } : undefined}
      className={cn('on-green relative overflow-hidden rounded-[1.125rem] bg-forest-700 px-6 pb-4 pt-5 outline-none focus-visible:ring-[0.1875rem] focus-visible:ring-forest-300 max-sm:px-5 max-sm:pt-4', onClick && 'cursor-pointer', leaving && 'row-out')}>
      <Stone className="-bottom-28 -right-6 h-72 w-[17rem] max-sm:-right-24" />
      <div className="relative flex items-center gap-6 max-sm:flex-col max-sm:items-stretch max-sm:gap-4">
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] leading-5 text-muted" data-next-why><span className="font-semibold text-ink">{label}</span>{problem && <> · <span className="font-medium text-bad-600" data-row-problem-tag>Problem</span></>}{why && <> · <span data-today-why>{why}</span></>}</div>
          <div className="mt-1.5 break-words font-display text-[1.375rem] font-bold leading-[1.25] tracking-[-0.015em] text-ink max-sm:text-[1.3125rem]" data-row-title data-next-title>{title}</div>
          {where && <div className="mt-1 break-words text-[0.9375rem] leading-5 text-ink-2" data-row-where-words>{where}</div>}
        </div>
        <div className={cn('shrink-0', CREAM)} onClick={stop} data-todo-next>{action || (onClick && <button type="button" onClick={onClick} data-row-act="open">Open</button>)}</div>
      </div>
      {foot && <div className="relative mt-4">{foot}</div>}
    </div>
  )
}

/* ---------------- the day's updates ---------------- */
export type Stop = { job: Job; done: boolean; touch: number }
/** the jobs with an update to give today: the admin's visits, or the site manager's own jobs. What's in already is last */
export function stopsToday(s: Store, me: string, o: { rounds: boolean; daily: string[] }): Stop[] {
  const jobs = new Map<string, Job>()
  if (o.rounds) roundJobs(s, me).forEach((j) => jobs.set(j.id, j))
  o.daily.forEach((id) => { if (s.jobs[id]) jobs.set(id, s.jobs[id]) })
  /* the site manager's that went out already today: ticked, so the count says how many of how many */
  if (o.daily.length) workingOn(s, TODAY).forEach((b) => { const j = s.jobs[b.jobId]; if (j && updatedToday(s, j)) jobs.set(j.id, j) })
  const out = [...jobs.values()].map((job) => ({ job, done: o.daily.includes(job.id) ? false : stopDone(s, job), touch: job.stage === 'punch' ? s.punch.filter((p) => p.jobId === job.id && p.status !== 'verified').length : 0 }))
  return [...out.filter((x) => !x.done), ...out.filter((x) => x.done)]
}
const whoThere = (s: Store, j: Job) => {
  const c = j.onSite?.day === TODAY ? j.onSite : j.crewPlan?.day === TODAY ? j.crewPlan : undefined
  const b = s.bookings.find((x) => x.jobId === j.id && x.start <= TODAY && x.end >= TODAY)
  const who = c?.workers ? c.crew : b?.crew || j.crew
  return who && PEOPLE[who] ? PEOPLE[who].short : ''
}
const ADD_GROUPS: [string, string[]][] = [['In progress', ['installation']], ['Touch-ups', ['punch']], ['Getting ready', ['awarded', 'setup', 'verification', 'ready', 'scheduled']]]
function AddStop({ on, me }: { on: string[]; me: string }) {
  const s = useStore()
  const all = ADD_GROUPS.flatMap(([label, stages]) => Object.values(s.jobs).filter((j) => stages.includes(j.stage) && !on.includes(j.id) && !(j as { closed?: boolean }).closed).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map((j) => ({ key: j.id, label: j.name, hint: label })))
  if (!all.length) return null
  return <SearchSelect label="Add a job to today" value="" search searchPlaceholder="Which job" width={320} options={all} onChange={(id) => addToRounds(me, id)}
    trigger={<button type="button" className="row-hover relative flex min-h-11 w-full items-center gap-1.5 border-t border-line-2 px-4 text-left text-[0.9375rem] font-medium text-brand-700 outline-none focus-visible:bg-wash" data-updates-add><Plus className="h-4 w-4" />Add a job</button>} />
}
const PILL = 'inline-flex h-9 w-[7rem] shrink-0 items-center justify-center rounded-full bg-wash-2 text-[0.875rem] font-semibold text-ink transition-colors hover:bg-wash-3 max-sm:h-10 max-sm:w-[6.25rem]'
export function Updates({ stops, rounds }: { stops: Stop[]; /** the admin's: any other job can join, and the way there */ rounds: boolean }) {
  const s = useStore()
  usePicks((x) => x.n)
  const me = meOf(s.role)
  const n = stops.filter((x) => x.done).length
  if (!stops.length) return null
  return (
    <section data-updates={`${n}/${stops.length}`}>
      <SecHead label="Daily updates" count={`${n} of ${stops.length}`}><button type="button" onClick={() => s.open({ t: 'rounds' })} className="rounded-md px-1 text-[0.9375rem] font-semibold text-brand-700 hover:underline" data-updates-route>Route</button></SecHead>
      <div className={cn(SEC_BOX, 'mt-1')}>
        {stops.map(({ job, done, touch }, i) => {
          const pct = Math.max(0, Math.min(100, Math.round(job.pct ?? 0))), who = whoThere(s, job)
          const go = () => (done ? s.open({ t: 'job', id: job.id, tab: 'progress' }) : job.stage === 'punch' ? s.open({ t: 'touchups', jobId: job.id }) : s.open({ t: 'daily', jobId: job.id }))
          const far = touch || job.stage === 'punch' ? <span className="text-[0.875rem] text-muted">{touch ? `${touch} ${touch === 1 ? 'touch-up' : 'touch-ups'}` : 'Touch-ups'}</span> : (
            <span className="flex items-center gap-3 text-[0.875rem] tnum text-muted"><span className="h-[0.3125rem] w-[6.5rem] shrink-0 overflow-hidden rounded-full bg-wash-3 max-sm:w-[4.5rem]" aria-hidden><span className="block h-full rounded-full bg-forest-500" style={{ width: `${pct}%` }} /></span><span className="w-9 shrink-0">{pct}%</span></span>
          )
          return (
            <div key={job.id} role="button" tabIndex={0} onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) go() }} data-update-row={job.id} data-update-done={done ? '1' : '0'}
              className="row-hover relative flex min-h-[3.25rem] cursor-pointer items-center gap-4 px-4 py-2 outline-none focus-visible:bg-wash max-sm:gap-3 max-sm:py-3">
              {i > 0 && <span className="pointer-events-none absolute left-4 right-0 top-0 h-px bg-line-2" aria-hidden />}
              {/* a computer: the name, how far, who, in straight columns. A phone: how far and who under the name */}
              <div className="grid min-w-0 flex-1 items-center gap-x-4 gap-y-1.5 sm:grid-cols-[10.5rem_12rem_minmax(0,1fr)]">
                <FitLine text={job.name} className={cn('text-[0.9375rem] leading-tight max-sm:font-medium', done ? 'text-muted' : 'text-ink')} />
                <div className="flex min-w-0 items-center gap-2 sm:contents">{far}{who && <span className="min-w-0 truncate text-[0.875rem] text-muted" data-update-who>{who}</span>}</div>
              </div>
              {done ? <span className="inline-flex w-[7rem] shrink-0 items-center justify-center gap-1.5 text-[0.875rem] font-medium text-ok-700 max-sm:w-[6.25rem]" data-update-in><Check className="h-4 w-4" strokeWidth={2.6} />{updatedToday(s, job) ? 'Sent' : 'Visited'}</span>
                : <button type="button" onClick={(e) => { stop(e); go() }} className={PILL} data-update-go={job.stage === 'punch' ? 'touchups' : 'daily'}>{job.stage === 'punch' ? 'Touch-ups' : 'Update'}</button>}
            </div>
          )
        })}
        {rounds && <AddStop on={stops.map((x) => x.job.id)} me={me} />}
      </div>
    </section>
  )
}
