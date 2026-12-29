/* (Dec 29, 10:18, Jacob: "What about add a job? I want to run through everything, check. All these I want to go visit today") Today's
 * jobs, one list of every job that's going: checked, it's on today's updates; not checked, it isn't. The same on his phone and the
 * computer. One Save */
import * as React from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button, SearchField } from '@/tileos/components/ui/core'
import { FitLine } from '@/tileos/components/ui/fit'
import type { Job } from '@/tileos/data/model'
import { TODAY, dayShort } from '@/tileos/lib/today'
import { roundJobs, setDayJobs, updatedToday } from './rounds'

const GROUPS: { label: string; stages: string[] }[] = [
  { label: 'In progress', stages: ['installation'] },
  { label: 'Touch-ups', stages: ['punch'] },
  { label: 'Getting ready', stages: ['awarded', 'setup', 'verification', 'ready', 'scheduled'] },
]
/** a few words at its end: how far it is, its touch-ups, the day it starts */
function far(s: Store, j: Job): string {
  if (updatedToday(s, j)) return 'Saved today'
  if (j.stage === 'installation') return `${Math.round(j.pct ?? 0)}%`
  if (j.stage === 'punch') { const n = s.punch.filter((p) => p.jobId === j.id && p.status !== 'verified').length; return n ? `${n} left` : '' }
  const b = s.bookings.filter((x) => x.jobId === j.id && x.end >= TODAY).sort((a, z) => a.start.localeCompare(z.start))[0]
  return b ? (b.start <= TODAY ? 'Crew booked' : `Starts ${dayShort(b.start)}`) : ''
}
export function PickDayModal({ level }: { level: number }) {
  const s = useStore(), me = meOf(s.role)
  const [q, setQ] = React.useState('')
  const was = React.useRef(roundJobs(s, me).map((j) => j.id)).current
  const [on, setOn] = React.useState<string[]>(was)
  const all = Object.values(s.jobs).filter((j) => !(j as { closed?: boolean }).closed && GROUPS.some((g) => g.stages.includes(j.stage)))
  const find = q.trim().toLowerCase(), hit = (j: Job) => !find || `${j.name} ${j.address || ''}`.toLowerCase().includes(find)
  const groups = GROUPS.map((g) => ({ ...g, jobs: all.filter((j) => g.stages.includes(j.stage) && hit(j)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })) })).filter((g) => g.jobs.length)
  const flip = (id: string) => setOn((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]))
  const n = on.filter((id) => all.some((j) => j.id === id)).length, same = on.length === was.length && on.every((id) => was.includes(id))
  return (
    <Modal level={level} size="md" onClose={s.close} title="Today’s jobs" sub="Check every job you’re going to." bodyClass="px-6 pb-6 pt-3 max-sm:px-4" footerClass="px-6"
      footer={<><Button className="ml-auto max-sm:ml-0" onClick={s.close}>Cancel</Button><Button variant="primary" className="min-w-[8rem]" disabled={same} onClick={() => { setDayJobs(me, on); s.close() }} data-pick-save>{n ? `Save ${n} ${n === 1 ? 'job' : 'jobs'}` : 'Save'}</Button></>}>
      <div className="flex flex-col gap-4" data-pick-day={n}>
        {all.length > 8 && <SearchField value={q} onChange={setQ} placeholder="Find a job" className="h-11 w-full rounded-full" />}
        {groups.map((g) => {
          const left = g.jobs.filter((j) => !on.includes(j.id))
          return (
            <section key={g.label} data-pick-group={g.label}>
              <h3 className="flex min-h-9 items-center gap-2.5 px-1"><span className="text-[1rem] font-semibold text-ink">{g.label}</span><span className="text-[0.9375rem] tnum text-muted">{g.jobs.length}</span>
                {g.jobs.length > 1 && <button type="button" onClick={() => setOn((l) => (left.length ? [...l, ...left.map((j) => j.id)] : l.filter((id) => !g.jobs.some((j) => j.id === id))))} className="-mr-2 ml-auto inline-flex h-9 items-center rounded-lg px-2 text-[0.9375rem] font-semibold text-brand-700 transition-colors hover:bg-black/[.04]" data-pick-all={g.label}>{left.length ? 'Check all' : 'Uncheck all'}</button>}</h3>
              <div className="overflow-clip rounded-[0.875rem] border border-line bg-pure">
                {g.jobs.map((j, i) => {
                  const yes = on.includes(j.id)
                  return (
                    <button key={j.id} type="button" role="checkbox" aria-checked={yes} onClick={() => flip(j.id)} data-pick-job={j.id}
                      className={cn('row-hover flex min-h-[3.125rem] w-full items-center gap-3 px-4 py-2 text-left outline-none focus-visible:bg-wash max-sm:px-3.5', i > 0 && 'border-t border-line-2')}>
                      <span className={cn('inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center rounded-[0.4375rem] transition-colors', yes ? 'bg-forest-700 text-white' : 'border-[1.5px] border-[#b9b2a6]')} aria-hidden>{yes && <Check className="h-3.5 w-3.5" strokeWidth={3.2} />}</span>
                      <FitLine text={j.name} className={cn('min-w-0 flex-1 text-[1rem] leading-tight text-ink', yes && 'font-medium')} />
                      <span className="shrink-0 text-right text-[0.9375rem] tnum text-muted">{far(s, j)}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          )
        })}
        {!groups.length && <p className="py-8 text-center text-[0.9375rem] text-muted">No job by that name.</p>}
      </div>
    </Modal>
  )
}
