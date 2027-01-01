/* (Dec 25, Jacob: "Yakov wants to see a report, by the daily list before he sends it out… all the jobs, all the
 * outstanding") Where the crews are: one day at a time, one list — each job, its crew and how many.
 * (Dec 28, Jacob: "it's not accurate… some weird filter") Only what was said: the crew list as it was sent for that day.
 * Not sent yet: it says so, and what was last heard from each job, with its day — never last week's number as today's, and
 * never "nobody" where nobody said. The four boxes that filtered it are gone; the day is changed with its arrows. */
import * as React from 'react'
import { Send } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Page, Group, DateStep } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { TODAY, addDays, dayShort, isWeekend } from '@/tileos/lib/today'
import { crewDay, crewsOn, nextWorkDay } from './mytasks'
import { crewListOf, crewName, people, sentWords, type Row } from './crewsaid'

const held = (j?: Job) => !!j?.hold && !['complete', 'closeout'].includes(j.stage)
const byName = (s: Store) => (a: { crew: string; jobId: string }, b: { crew: string; jobId: string }) => (PEOPLE[a.crew as PersonKey]?.name || '~').localeCompare(PEOPLE[b.crew as PersonKey]?.name || '~') || (s.jobs[a.jobId]?.name || '').localeCompare(s.jobs[b.jobId]?.name || '', undefined, { numeric: true })
/** the last a job was heard of before that day: "3 people on Dec 24" */
function lastHeard(j: Job | undefined, day: string) {
  const x = [j?.onSite, j?.crewPlan].filter((c): c is NonNullable<typeof c> => !!c && c.day < day).sort((a, b) => b.day.localeCompare(a.day))[0]
  return x ? `${x.workers ? people(x.workers) : 'Nobody'} on ${dayShort(x.day).split(', ')[1]}` : '–'
}
/** a day: who was where by its list, or (none sent) every job in progress and the last heard of it. A day that isn't
 *  over: the touch-ups still open and what's on hold, too */
export function crewsView(s: Store, day: string) {
  const list = crewListOf(s, day), now = day >= TODAY
  const rows: Row[] = [...(list?.rows || [])].sort(byName(s))
  const on = rows.filter((r) => r.workers > 0)
  const off = rows.filter((r) => !(r.workers > 0) && !(now && held(s.jobs[r.jobId])))
  const going = now ? crewsOn(s, day).filter((c) => !held(s.jobs[c.jobId]) && !rows.some((r) => r.jobId === c.jobId)).sort(byName(s)) : []
  const here = new Set([...rows.map((r) => r.jobId), ...going.map((g) => g.jobId)])
  const open = (id: string) => s.punch.filter((p) => p.jobId === id && p.status !== 'verified')
  const jobs = now ? Object.values(s.jobs).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) : []
  return { list, on, off, going, n: on.reduce((k, r) => k + r.workers, 0), fix: jobs.filter((j) => j.stage === 'punch' && !j.hold && !here.has(j.id) && open(j.id).length).map((j) => ({ j, open: open(j.id) })), hold: jobs.filter(held) }
}
/** on Reports: how many are out today, or that nobody said yet */
export const crewsNow = (s: Store) => { const v = crewsView(s, TODAY); return v.list ? (v.on.length ? `${people(v.n)}, ${v.on.length} ${v.on.length === 1 ? 'job' : 'jobs'}` : 'Nobody today') : v.going.length ? 'Not sent yet' : undefined }

const COLS = 'grid w-full grid-cols-[13rem_minmax(0,16rem)_minmax(0,1fr)_9rem] items-center gap-4 px-5 max-md:grid-cols-[1.75rem_minmax(0,1fr)_auto] max-md:gap-3 max-md:px-4'
export function CrewsReportPage() {
  const s = useStore()
  const next = nextWorkDay(TODAY)
  /* it opens on today; whoever sends the list, once it's the evening: the day it's for */
  const [day, setDay] = React.useState(() => (s.role === 'site' ? crewDay() : TODAY))
  const v = crewsView(s, day)
  /* a weekend day with no list is stepped over */
  const back = () => { let d = addDays(day, -1); while (isWeekend(d) && !crewListOf(s, d)) d = addDays(d, -1); setDay(d) }
  const on = () => { let d = addDays(day, 1); while (d < TODAY && isWeekend(d) && !crewListOf(s, d)) d = addDays(d, 1); setDay(d > TODAY ? next : d) }
  const word = day === TODAY ? 'today' : day === addDays(TODAY, 1) ? 'tomorrow' : dayShort(day)
  const sub = v.list
    ? [v.on.length ? `${people(v.n)} on ${v.on.length} ${v.on.length === 1 ? 'job' : 'jobs'}` : 'Nobody on a job', sentWords(v.list, meOf(s.role))].filter(Boolean).join(' · ')
    : day < TODAY ? 'No crew list was sent for this day' : v.going.length ? `The list for ${word} isn’t sent yet. This is the last we heard` : 'No crews on a job'
  const line = (k: string, o: { who?: string; name?: string; job?: Job; note?: string; right: string; quiet?: boolean; go: () => void }) => (
    <button key={k} type="button" onClick={o.go} data-crews-job={o.job?.id} className={cn(COLS, 'row-hover min-h-[2.8125rem] border-t border-line-2 py-2 text-left first:border-t-0 max-md:min-h-[3.75rem] max-md:py-2.5')}>
      <span className="flex min-w-0 items-center gap-3">
        {o.who && PEOPLE[o.who as PersonKey] ? <Avatar who={o.who as PersonKey} size={26} /> : <span className="h-[1.625rem] w-[1.625rem] shrink-0" aria-hidden />}
        <span className="min-w-0 break-words text-[0.9375rem] text-ink-2 max-md:hidden">{o.name}</span>
      </span>
      <span className="min-w-0">
        <span className="block break-words text-[0.9375rem] font-medium leading-snug text-ink">{o.job?.name || 'A project'}</span>
        <span className="block break-words text-[0.875rem] leading-snug text-muted empty:hidden md:hidden">{[o.name, o.note].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="min-w-0 break-words text-[0.875rem] leading-snug text-muted max-md:hidden">{o.note}</span>
      <span className={cn('tnum text-[0.875rem] max-md:text-right', o.quiet ? 'text-muted' : 'text-ink')} data-crews-right>{/* nothing heard: a dash keeps the column on a computer, and a phone has no column */}{o.right === '–' ? <span className="max-md:hidden">–</span> : o.right}</span>
    </button>
  )
  const job = (id: string) => () => s.go({ page: 'job', id })
  const full = (k: string) => PEOPLE[k as PersonKey]?.name
  const canSend = s.role === 'site' || s.role === 'owner'
  const h = (j: Job) => (j.hold && typeof j.hold === 'object' ? j.hold : undefined)
  const empty = !v.on.length && !v.off.length && !v.going.length && !v.fix.length && !v.hold.length
  return (
    <Page
      title="Where the crews are"
      sub={sub}
      phoneTitle
      actions={canSend && (day >= TODAY || !!v.list || day >= addDays(TODAY, -14)) && (
        <Button variant={day >= TODAY && !v.list ? 'primary' : 'secondary'} icon={day >= TODAY && !v.list ? <Send /> : undefined} onClick={() => s.open(day >= TODAY ? { t: 'crewreport', day } : { t: 'crewday', day })} data-crews-send>{v.list ? 'Change it' : day >= TODAY ? 'Send the crew list' : 'Add it'}</Button>
      )}
      toolbar={<DateStep label={day === TODAY ? `Today, ${dayShort(day)}` : dayShort(day)} onBack={back} onForward={day < next ? on : undefined} today={day !== TODAY ? () => setDay(TODAY) : undefined} />}
    >
      <div data-crews-report={day} data-crews-sent={v.list ? '1' : '0'}>
        {!empty && <div className={cn(COLS, 'h-10 border-b border-line-2 text-[0.875rem] font-semibold text-[#363b45] max-md:hidden')}><span>Installer</span><span>Project</span><span /><span>{v.list || day < TODAY ? 'People' : 'Last heard'}</span></div>}
        {v.on.map((r) => line(r.jobId, { who: r.crew, name: full(r.crew) || crewName(r), job: v.list!.jobs[r.jobId], note: r.note, right: people(r.workers), go: job(r.jobId) }))}
        {!!v.off.length && <Group label="Nobody there" count={v.off.length} />}
        {v.off.map((r) => line(r.jobId, { who: r.crew, name: full(r.crew) || crewName(r), job: v.list!.jobs[r.jobId], note: r.note, right: 'Nobody', quiet: true, go: job(r.jobId) }))}
        {!!v.list && !!v.going.length && <Group label="Not on the list" count={v.going.length} />}
        {v.going.map((g) => line(g.jobId, { who: g.crew, name: full(g.crew) || 'No installer yet', job: s.jobs[g.jobId], right: lastHeard(s.jobs[g.jobId], day), quiet: true, go: job(g.jobId) }))}
        {!!v.fix.length && <Group label="Touch-ups" count={v.fix.length} />}
        {v.fix.map(({ j, open }) => { const who = open.find((p) => p.owner)?.owner; return line(j.id, { who, name: who && full(who), job: j, note: open.map((p) => p.text).join(' · '), right: `${open.length} to fix`, quiet: true, go: () => s.open({ t: 'touchups', jobId: j.id }) }) })}
        {!!v.hold.length && <Group label="On hold" count={v.hold.length} />}
        {v.hold.map((j) => line(j.id, { who: j.crew, name: j.crew && full(j.crew), job: j, note: h(j)?.shortage ? 'Waiting for the tile' : h(j)?.reason || 'On hold', right: h(j)?.since ? `Since ${h(j)!.since}` : '–', quiet: true, go: job(j.id) }))}
        {empty && <div className="px-5 py-10 text-center text-[0.9375rem] text-muted" data-crews-empty>{day < TODAY ? 'Nothing was sent for this day.' : `Nobody is on a job ${word}.`}</div>}
      </div>
    </Page>
  )
}
