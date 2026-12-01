/* The same kind of thing many times, in one window — its row on Today is one line (see collapse in mytasks).
 *   Daily updates: every job a crew is on today, sent or not. Tap one: its update (it opens over this list and comes
 *     back here once it's sent). The row stays on Today until every one is sent.
 *   Things to bring: every pickup for the jobs, by project — On my way / Dropped off right on each line.
 *   The same step on many projects (get the tile paperwork from the store): the projects down the left, the one picked
 *     open on the right, done right there. */
import * as React from 'react'
import { Check, EyeOff, PackageCheck, Truck, ClipboardList, ListChecks } from 'lucide-react'
import { ListHead, WIN_ROW, WIN_ROW_GRID } from './winhead'
import { useStore, meOf, isRequest } from '@/tileos/store'
import { Button, Avatar } from '@/tileos/components/ui/core'
import { Modal, MenuItem } from '@/tileos/components/ui/overlay'
import { BAND, BAND_LABEL } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, crewWords, type Job, type PersonKey } from '@/tileos/data/model'
import { md, TODAY } from '@/tileos/lib/today'
import type { Task } from '@/tileos/data/work'
import { dailyDue, taskIso, shortAction } from './mytasks'
import { isIgnored, ignoreThings, stepIgnore } from './ignore'
import { siteOf, realOwner, stepsFor, type StepView } from './steps'
import { StepIcon, stepWords } from './steps-ui'
import { todoOf, openStep } from './stepwin'
import { TripButtons } from './requests'


export function DailiesModal({ who, jobs: only, level }: { who?: PersonKey; /** the jobs on the line that opened it — the same number */ jobs?: string[]; level: number }) {
  const s = useStore()
  const me = meOf(s.role)
  const person = (who || me) as PersonKey
  const due = () => {
    const st = useStore.getState()
    const all = dailyDue(st, 'site')
    return only?.length ? all.filter((d) => only.includes(d.jobId)) : all.filter((d) => !who || siteOf(st, st.jobs[d.jobId]) === who)
  }
  /* one line a job (yesterday's not sent says so on it) — the list as it was when it opened: sending one doesn't move
     the rest, it says Sent */
  const [list] = React.useState(() => { const all = due(); const ids = only?.length ? only : Array.from(new Set(all.map((d) => d.jobId))); return ids.map((jobId) => ({ jobId, crew: all.find((d) => d.jobId === jobId)?.crew, missed: all.find((d) => d.jobId === jobId && d.missed)?.missed })) })
  const left = due()
  const sent = (d: { jobId: string }) => !left.some((x) => x.jobId === d.jobId)
  const sentN = list.filter(sent).length
  const theirs = person !== me && s.role !== 'site'
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="Daily updates"
      inlineClose
      header={<ListHead kind={{ icon: <ClipboardList />, label: 'Daily updates' }} title="Daily updates" sub={`${sentN} of ${list.length} sent`} who={person} me={me} when="Today" attrs={{ 'data-dailies-head': '' }} />}
      footer={<Button className="ml-auto max-sm:flex-1" variant="primary" onClick={s.close} data-dailies-done>Done</Button>}
      bodyClass="p-0 pt-4"
    >
      <div data-dailies>
        {list.map((d) => {
          const j = s.jobs[d.jobId]
          const ok = sent(d)
          const crew = `${crewWords(d.crew)} · `
          return (
            /* on the window's own lines: the crew's circle under the marks above, the project under their names */
            <div key={d.jobId} className={WIN_ROW} data-daily-row={d.jobId} data-sent={ok ? '1' : '0'}>
              <div className={cn(WIN_ROW_GRID, 'min-h-10')}>
                <span className="justify-self-center">{d.crew ? <Avatar who={d.crew} size={22} /> : <ClipboardList className="h-4 w-4 text-faint" />}</span>
                <span className="min-w-0">
                  <span className="block break-words text-[0.9375rem] font-medium leading-snug text-ink">{j?.name || 'A project'}</span>
                  <span className="block break-words text-[0.8125rem] leading-snug text-muted">{d.missed && !ok && <span className="font-medium text-bad-600">{md(d.missed)} not sent · </span>}{crew}{j?.pct ?? 0}% installed</span>
                </span>
                {ok
                  ? <span className="inline-flex shrink-0 items-center gap-1 text-[0.8125rem] font-semibold text-[#2c8a5b]"><Check className="h-4 w-4" strokeWidth={2.5} />Sent</span>
                  : theirs
                    ? <span className="shrink-0 text-[0.8125rem] text-muted">Not sent yet</span>
                    : <Button size="sm" className="shrink-0" onClick={() => s.open({ t: 'daily', jobId: d.jobId })} data-daily-send={d.jobId}>Send update</Button>}
              </div>
            </div>
          )
        })}
        {!list.length && <div className="px-6 py-10 text-center text-[0.875rem] text-muted">Every daily update is sent.</div>}
      </div>
    </Modal>
  )
}

/** what's to be brought to the jobs, by project: each thing, who asked, by when — and On my way / Dropped off on it */
export function TripsModal({ who, day, level }: { who?: PersonKey; day?: string; level: number }) {
  const s = useStore()
  const me = meOf(s.role)
  const person = (who || me) as PersonKey
  /* today's and late together; a day ahead on its own — the list as it was when it opened */
  const inDay = (t: Task) => { const iso = taskIso(t); return day && day !== 'now' ? true : !iso || iso <= TODAY }
  const [ids] = React.useState(() => useStore.getState().tasks.filter((t) => isRequest(t) && t.state === 'now' && !t.urgent && realOwner(useStore.getState(), t.owner) === person && inDay(t)).map((t) => t.id))
  const list = ids.map((id) => s.tasks.find((t) => t.id === id)).filter((t): t is Task => !!t)
  const jobs = Array.from(new Set(list.map((t) => t.jobId)))
  const left = list.filter((t) => t.state !== 'done').length
  const mine = person === me || s.role === 'site'
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="Things to bring"
      inlineClose
      header={<ListHead kind={{ icon: <Truck />, label: 'Bring to the job' }} title="Things to bring" sub={left ? `${left} still to drop off` : 'All dropped off'} who={person} me={me} when="Today" attrs={{ 'data-trips-head': '' }} />}
      footer={<Button className="ml-auto max-sm:flex-1" variant="primary" onClick={s.close} data-trips-done>Done</Button>}
      bodyClass="p-0 pt-4"
    >
      <div data-trips>
        {jobs.map((jobId) => (
          <section key={jobId} aria-label={s.jobs[jobId]?.name || 'A project'}>
            <div className={cn(BAND, 'px-6 max-sm:px-4')} data-band><span className={BAND_LABEL}>{s.jobs[jobId]?.name || 'A project'}</span></div>
            {list.filter((t) => t.jobId === jobId).map((t) => {
              const done = t.state === 'done'
              const due = taskIso(t)
              const late = !done && !!due && due < TODAY
              return (
                /* on the window's own lines: who asked (their circle) under the marks above, the thing under their names */
                <div key={t.id} className={WIN_ROW} data-trip={t.id} data-done={done ? '1' : '0'}>
                  <div className={cn(WIN_ROW_GRID, 'min-h-10 max-sm:grid-cols-[1rem_minmax(0,1fr)]')}>
                    <span className="justify-self-center">{t.by && PEOPLE[t.by] ? <Avatar who={t.by} size={22} /> : <Truck className="h-4 w-4 text-faint" />}</span>
                    <span className="min-w-0">
                      <span className={cn('block break-words text-[0.9375rem] leading-snug', done ? 'text-muted line-through decoration-faint' : 'font-medium text-ink')}>{t.req?.what || t.title}</span>
                      <span className={cn('block break-words text-[0.8125rem] leading-snug', late ? 'font-medium text-bad-600' : 'text-muted')}>{[t.by && PEOPLE[t.by] ? `${t.by === me ? 'You' : PEOPLE[t.by].short} asked` : '', due ? (late ? `was due ${md(due)}` : due === TODAY ? 'today' : `by ${md(due)}`) : ''].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="shrink-0 max-sm:col-start-2 max-sm:mt-1.5">
                      {done
                        ? <span className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-[#2c8a5b]"><PackageCheck className="h-4 w-4" />Dropped off</span>
                        : mine
                          ? <TripButtons t={t} />
                          : <span className="inline-flex items-center gap-1 text-[0.8125rem] text-muted">{t.req?.trip === 'onway' ? <><Truck className="h-4 w-4" />On the way</> : 'Not yet'}</span>}
                    </span>
                  </div>
                </div>
              )
            })}
          </section>
        ))}
        {!list.length && <div className="px-6 py-10 text-center text-[0.875rem] text-muted">Nothing to bring.</div>}
      </div>
    </Modal>
  )
}

/** the same step on many projects — (Dec 1) one list, like every list: each project, where it's at, and its button;
 *  tap one: that project's step opens on top (Back comes back here). ··· → Ignore: off your Today, still on each project */
export function StepBatchModal({ k, jobs, level }: { k: string; jobs: string[]; level: number }) {
  const s = useStore()
  const me = meOf(s.role)
  const items = jobs.map((id) => { const job = s.jobs[id]; const v = job ? stepsFor(s, job).find((x) => x.key === k) : undefined; return job && v ? { job, v } : null }).filter((x): x is { job: Job; v: StepView } => !!x)
  if (!items.length) return null
  const fin = (x: { v: StepView }) => x.v.state === 'done' || x.v.state === 'na'
  const doneN = items.filter(fin).length
  const open = items.filter((x) => !fin(x) && !isIgnored(s, me, stepIgnore(x.job.id, k)))
  const title = todoOf(items[0].v)
  const more = open.length ? [<MenuItem key="ignore" icon={<EyeOff className="h-4 w-4" />} hint="Off your Today. Still on each project" onSelect={() => { ignoreThings(open.map((x) => stepIgnore(x.job.id, k))); s.close() }} data-batch-ignore>{open.length === 1 ? 'Ignore' : `Ignore all ${open.length}`}</MenuItem>] : []
  return (
    <Modal level={level} size="md" side onClose={s.close} title={title} inlineClose
      header={<ListHead kind={{ icon: <ListChecks />, label: 'Getting ready' }} title={title} sub={doneN ? `${items.length} projects · ${doneN} done` : `${items.length} projects`} who={me} me={me} when="Today" more={more} attrs={{ 'data-batch-head': '' }} />}
      footer={<Button className="ml-auto max-sm:flex-1" variant="primary" onClick={s.close} data-batch-done>Done</Button>}
      bodyClass="p-0 pt-4">
      <div data-step-batch={k} data-batch-list>
        {items.map((x) => {
          const done = fin(x)
          const off = !done && isIgnored(s, me, stepIgnore(x.job.id, k))
          const w = stepWords(s, x.job, x.v, me)
          const note = done ? '' : x.v.state === 'now' && x.v.note ? x.v.note.split(/ — | · |\. (?=[A-Z])/)[0] : w.text
          const go = () => openStep(x.job.id, k)
          return (
            <div key={x.job.id} role="button" tabIndex={0} onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } }}
              className={cn(WIN_ROW, 'cursor-pointer outline-none transition-colors hover:bg-wash/70 focus-visible:bg-wash')} data-batch-job={x.job.id} data-state={x.v.state}>
              <div className={cn(WIN_ROW_GRID, 'min-h-11')}>
                <span className="justify-self-center"><StepIcon state={x.v.state} size={16} /></span>
                <span className="min-w-0">
                  <span className={cn('block break-words text-[0.9375rem] font-medium leading-snug', done ? 'text-muted' : 'text-ink')} data-batch-name>{x.job.name}</span>
                  {(off || note) && <span className="block break-words text-[0.8125rem] leading-snug text-muted">{off ? 'Ignored · off your Today' : note}</span>}
                </span>
                {done
                  ? <span className="inline-flex shrink-0 items-center gap-1 text-[0.8125rem] font-semibold text-[#2c8a5b]"><Check className="h-4 w-4" strokeWidth={2.5} />Done</span>
                  : <Button size="sm" className="shrink-0" onClick={(e) => { e.stopPropagation(); go() }} data-batch-open={x.job.id}>{x.v.action?.label ? shortAction(x.v.action.label) : 'Open'}</Button>}
              </div>
            </div>
          )
        })}
      </div>
    </Modal>
  )
}
