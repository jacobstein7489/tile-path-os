/* (Dec 8) Under the to-do open beside Today's list (a computer): the rest of its project — where it stands, and what
 * else is open there, anyone's, the same lines as the project's To do — so what's at the same place gets done
 * together, and the room under the window isn't left empty. Tap a line: it opens in the window's place. Tap the
 * project: the project. Nothing about a project (a company to-do): nothing here */
import * as React from 'react'
import { ChevronRight } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Avatar } from '@/tileos/components/ui/core'
import { listDockProps } from '@/tileos/lib/dock'
import { PEOPLE } from '@/tileos/data/model'
import { todoRows, LeftLine } from './job/whatsleft'
import { standOf, typeOf, PROJ_TYPES } from './projectlist'

/** how many lines before "N more" */
const SHOW = 6

export function DockMore() {
  const s = useStore()
  const m = s.modals.find((x) => x.dock)
  if (!m) return null
  const task = m.t === 'task' ? s.tasks.find((t) => t.id === m.id) : undefined
  const jobId: string | undefined = task ? task.jobId : m.t === 'step' || m.t === 'touchups' ? m.jobId : undefined
  const job = jobId ? s.jobs[jobId] : undefined
  if (!job) return null
  const { rows, inTouch } = todoRows(s, job)
  /* everything but the one that's open (a to-do about the touch-ups is part of their one line) */
  const others = rows.filter((r) => (m.t === 'task' ? r.key !== m.id && !(r.key === 'touchups' && inTouch(m.id)) : m.t === 'step' ? r.key !== 's:' + m.k : r.key !== 'touchups'))
  const stand = standOf(s, job)
  const kind = PROJ_TYPES.find((t) => t.key === typeOf(job))?.label
  const status = [kind, stand.text].filter(Boolean).join(' · ')
  const more = others.length - SHOW
  return (
    /* (the room under the window too small for its name and a line or two: not shown) */
    <section className="mt-[1.125rem] flex min-h-0 flex-col overflow-hidden rounded-[1.25rem] border border-line bg-white shadow-sheet [@container(max-height:9.5rem)]:hidden" data-dock-more={job.id} {...listDockProps}>
      <button type="button" onClick={() => s.open({ t: 'job', id: job.id })} className="flex shrink-0 items-center gap-3 px-5 py-3.5 text-left transition hover:bg-wash/50" data-dock-more-project>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-2.5">
            <span className="min-w-0 break-words text-[1.0625rem] font-semibold leading-snug text-ink">More at {job.name}</span>
            {others.length > 0 && <span className="shrink-0 text-[0.9375rem] font-medium tnum text-faint" data-dock-more-count>{others.length}</span>}
          </span>
          {status && (
            <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[0.8125rem] text-muted" data-dock-more-status>
              {stand.crew && <span title={PEOPLE[stand.crew]?.name}><Avatar who={stand.crew} size={18} /></span>}
              <span className="min-w-0 break-words">{status}</span>
            </span>
          )}
        </span>
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[0.8125rem] font-semibold text-brand-700">Open<ChevronRight className="h-4 w-4" /></span>
      </button>
      <div className="scroll-soft min-h-0 overflow-y-auto overscroll-contain" data-dock-more-rows>
        {others.slice(0, SHOW).map((r) => <LeftLine key={r.key} r={r} />)}
        {more > 0 && (
          <button type="button" onClick={() => s.open({ t: 'job', id: job.id })} className="flex min-h-[2.75rem] w-full items-center border-t border-line-2 px-5 text-left text-[0.875rem] font-semibold text-brand-700 transition hover:bg-brand-50/50" data-dock-more-rest>
            {more} more on the project
          </button>
        )}
        {!others.length && <div className="border-t border-line-2 px-5 py-3.5 text-[0.875rem] text-muted" data-dock-more-none>Nothing else open here.</div>}
      </div>
    </section>
  )
}
