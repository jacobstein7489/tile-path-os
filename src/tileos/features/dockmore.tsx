/* (Dec 8) Under the to-do open beside Today's list (a computer): the rest of its project — where it stands, and what
 * else is open there, anyone's, the same lines as the project's To do — so what's at the same place gets done
 * together. A to-do of the company's: the company's other to-dos. It goes all the way down, the same as the list next
 * to it. Tap a line: it opens in the window's place. Tap the project: the project */
import * as React from 'react'
import { ChevronRight } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Avatar } from '@/tileos/components/ui/core'
import { listDockProps } from '@/tileos/lib/dock'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY, isoFromLabel, labelFromIso } from '@/tileos/lib/today'
import { todoRows, LeftLine, type LeftRow } from './job/whatsleft'
import { standOf, typeOf, PROJ_TYPES } from './projectlist'

/** how many lines before "N more" */
const SHOW = 8

/** the company's other to-dos (no project), anyone's — late first, then by the day */
function companyRows(s: Store, but: string): LeftRow[] {
  return s.tasks
    .filter((t) => !s.jobs[t.jobId] && t.id !== but && (t.state === 'now' || t.state === 'waiting') && !t.repeat)
    .map((t): LeftRow => {
      const waiting = t.state === 'waiting'
      const day = waiting ? t.followUp || t.due : t.due
      const iso = day ? isoFromLabel(day) : undefined
      const late = !waiting && !!iso && iso < TODAY
      return { key: t.id, kind: 'To do', what: t.title, who: t.owner as PersonKey, iso, when: iso ? (late ? `Was due ${labelFromIso(iso)}` : labelFromIso(iso)) : undefined, late, tone: waiting ? 'wait' : 'now', open: () => useStore.getState().open({ t: 'task', id: t.id }), done: () => useStore.getState().completeTask(t.id) }
    })
    .sort((a, b) => Number(!!b.late) - Number(!!a.late) || (a.iso || '9999').localeCompare(b.iso || '9999'))
}

export function DockMore() {
  const s = useStore()
  const m = s.modals.find((x) => x.dock)
  if (!m) return null
  const task = m.t === 'task' ? s.tasks.find((t) => t.id === m.id) : undefined
  const jobId: string | undefined = task ? task.jobId : m.t === 'step' || m.t === 'touchups' ? m.jobId : undefined
  const job = jobId ? s.jobs[jobId] : undefined
  /* a to-do of the company's (no project): the company's other to-dos */
  if (!job && !task) return null
  let others: LeftRow[]
  let status = ''
  let crew: PersonKey | undefined
  if (job) {
    const { rows, inTouch } = todoRows(s, job)
    /* everything but the one that's open (a to-do about the touch-ups is part of their one line) */
    others = rows.filter((r) => (m.t === 'task' ? r.key !== m.id && !(r.key === 'touchups' && inTouch(m.id)) : m.t === 'step' ? r.key !== 's:' + m.k : r.key !== 'touchups'))
    const stand = standOf(s, job)
    status = [PROJ_TYPES.find((t) => t.key === typeOf(job))?.label, stand.text].filter(Boolean).join(' · ')
    crew = stand.crew
  } else others = companyRows(s, task!.id)
  const more = others.length - SHOW
  const name = job ? job.name : 'the company'
  return (
    /* (the room under the window too small for its name and a line or two: not shown) */
    <section className="mt-[1.125rem] flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.25rem] border border-line bg-white shadow-sheet [@container(max-height:9.5rem)]:hidden" data-dock-more={job ? job.id : 'company'} {...listDockProps}>
      {(() => {
        const head = (
          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-baseline gap-2.5">
              <span className="min-w-0 break-words text-[1.0625rem] font-semibold leading-snug text-ink">More {job ? 'at' : 'for'} {name}</span>
              {others.length > 0 && <span className="shrink-0 text-[0.9375rem] font-medium tnum text-faint" data-dock-more-count>{others.length}</span>}
            </span>
            {status && (
              <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[0.8125rem] text-muted" data-dock-more-status>
                {crew && <span title={PEOPLE[crew]?.name}><Avatar who={crew} size={18} /></span>}
                <span className="min-w-0 break-words">{status}</span>
              </span>
            )}
          </span>
        )
        return job ? (
          <button type="button" onClick={() => s.open({ t: 'job', id: job.id })} className="flex shrink-0 items-center gap-3 px-5 py-3.5 text-left transition hover:bg-wash/50" data-dock-more-project>
            {head}
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[0.8125rem] font-semibold text-brand-700">Open<ChevronRight className="h-4 w-4" /></span>
          </button>
        ) : <div className="flex shrink-0 items-center gap-3 px-5 py-3.5" data-dock-more-project>{head}</div>
      })()}
      <div className="scroll-soft min-h-0 flex-1 overflow-y-auto overscroll-contain" data-dock-more-rows>
        {others.slice(0, SHOW).map((r) => <LeftLine key={r.key} r={r} />)}
        {more > 0 && job && (
          <button type="button" onClick={() => s.open({ t: 'job', id: job.id })} className="flex min-h-[2.75rem] w-full items-center border-t border-line-2 px-5 text-left text-[0.875rem] font-semibold text-brand-700 transition hover:bg-brand-50/50" data-dock-more-rest>
            {more} more on the project
          </button>
        )}
        {more > 0 && !job && <div className="border-t border-line-2 px-5 py-3 text-[0.875rem] text-muted">{more} more</div>}
        {!others.length && <div className="border-t border-line-2 px-5 py-3.5 text-[0.875rem] text-muted" data-dock-more-none>Nothing else open {job ? 'here' : 'for the company'}.</div>}
      </div>
    </section>
  )
}
