/* (Dec 23, Jacob: "You left everything, the UI, the UX, the same… I'm looking at the projects… even nicer") Projects,
 * new — fewer words, more you see. (Dec 24, Jacob: "the sidebar is good when you go on projects, but it should be a
 * little better… once you go to the project, the to-do, there's no way of editing from the outside")
 *   · each project, one clean line in words (features/projectlist)
 *   · a click (a computer): beside the list, the project at a glance — its name (a click opens it), its buttons, its
 *     To do (the same lines as the project's own: a click opens that one right here, in this place — Done, Later, who,
 *     a note — and ✕ is back to the project), a line to add a to-do, and where it is, top to bottom like a parcel's
 *     tracking. A phone: straight into the project */
import * as React from 'react'
import { ArrowUpRight, Check, Navigation, Plus, Camera } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { tracksFor, lineOf, problemsOf, type LineStep } from './tracks'
import { bitsOf } from './job/stageline'
import { whenOf } from './projectlist'
import { installerOf } from './upcoming'
import { directionsTo } from './pin'
import { IN_FIELD_STAGES } from './steps'
import { todoRows, LeftLine, AddTodoLine, type LeftRow } from './job/whatsleft'
import { setDockHost, touchedList } from '@/tileos/lib/dock'

export { initialsOf, ProjectTile } from './jobstrip'

/* ---------------- its small window ---------------- */

/** where it is, top to bottom, like a parcel's tracking: done (a check), the one going on (its words), what's after */
function Journey({ job }: { job: Job }) {
  const s = useStore()
  const tracks = tracksFor(s, job)
  const line = lineOf(s, job, tracks)
  const probs = problemsOf(s, job).length
  return (
    <ol className="flex flex-col" aria-label="Where the project is" data-glance-journey>
      {line.map((x: LineStep, i) => {
        const on = x.state === 'now' || x.state === 'bad'
        const done = x.state === 'done'
        const bits = bitsOf(s, job, x, tracks, on ? probs : 0)
        const last = i === line.length - 1
        return (
          <li key={x.key} className="relative grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-3" data-glance-stage={x.key} data-state={x.state}>
            {/* the line down to the next one: green as far as it's done */}
            {!last && <span className={cn('absolute left-[0.6875rem] top-6 h-[calc(100%-1.25rem)] w-0.5 rounded-full', done ? 'bg-[#34c759]' : 'bg-[#e5e5e9]')} aria-hidden />}
            <span className={cn('relative z-[1] mt-0.5 flex h-6 w-6 items-center justify-center rounded-full',
              done ? 'bg-[#34c759] text-white' : on ? (x.state === 'bad' ? 'bg-white shadow-[inset_0_0_0_2px_var(--color-bad-500)]' : 'bg-white shadow-[inset_0_0_0_2px_var(--color-brand-600)]') : 'bg-white shadow-[inset_0_0_0_1.5px_#d5d5d9]')} aria-hidden>
              {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : on ? <span className={cn('h-2.5 w-2.5 rounded-full', x.state === 'bad' ? 'bg-bad-500' : 'bg-brand-600')} /> : null}
            </span>
            <div className={cn('min-w-0 pb-4', last && 'pb-0')}>
              <div className={cn('text-[0.9375rem] leading-6', on ? 'font-semibold text-ink' : done ? 'font-medium text-ink-2' : 'text-faint')} data-glance-stage-word>{x.label}</div>
              {bits.length > 0 && (on || done) && (
                <div className={cn('text-[0.8125rem] leading-5', on ? 'text-ink-2' : 'text-muted')}>
                  {bits.map((b, k) => <React.Fragment key={k}>{k > 0 && ' · '}<span className={cn(b.tone === 'bad' ? 'font-medium text-bad-600' : b.tone === 'warn' ? 'font-medium text-warn-700' : '')}>{b.t}</span></React.Fragment>)}
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

const H = 'mb-2.5 text-[0.8125rem] font-semibold text-muted'

/** the project's To do, here: the same lines as on the project (a problem first, then by its day) — a click opens that
 *  one in this place (a computer) — and a line to add one */
function GlanceTodo({ job, docks }: { job: Job; docks?: boolean }) {
  const s = useStore()
  const { rows } = todoRows(s, job)
  const canAdd = !['crew', 'client', 'accounting'].includes(s.role)
  /* opened from here: in this place, beside the list (Done there, it closes back to the project) */
  const here = (r: LeftRow): LeftRow => ({ ...r, open: () => { if (docks) touchedList(); r.open() } })
  return (
    <section className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-glance-todo>
      <header className="flex min-h-[3rem] items-center gap-3 px-4 py-2">
        <h3 className="text-[1rem] font-semibold text-ink">To do</h3>
        <span className="text-[0.9375rem] font-medium tnum text-faint" data-glance-todo-count>{rows.length}</span>
      </header>
      <div data-left-rows>
        {rows.map((r) => <LeftLine key={r.key} r={here(r)} tight />)}
        {!rows.length && <div className="border-t border-line-2 px-4 py-5 text-[0.9375rem] text-muted" data-left-none>Nothing left to do right now.</div>}
      </div>
      {canAdd && <AddTodoLine job={job} tight />}
    </section>
  )
}

/** the project at a glance: its name (a click opens it), its buttons, its To do, where it is, who's on it */
export function ProjectGlance({ id, head, onClose, docks }: { id: string; /** its own name on top (beside the list; a window has it in its head) */ head?: boolean; onClose?: () => void; /** what's opened from it goes in its place */ docks?: boolean }) {
  const s = useStore()
  const job = s.jobs[id]
  if (!job) return null
  const crew = installerOf(s, job) as PersonKey | undefined
  const people = Array.from(new Set([crew, job.site, job.pm].filter((p): p is PersonKey => !!p && !!PEOPLE[p as PersonKey])))
  const open = () => { onClose?.(); setTimeout(() => s.go({ page: 'job', id }), 0) }
  const inField = IN_FIELD_STAGES.includes(job.stage) && job.stage !== 'complete' && job.stage !== 'closeout'
  const href = directionsTo(job)
  const w = whenOf(s, job)
  return (
    <div className="flex min-w-0 flex-col gap-5" data-glance={id}>
      {head && (
        <div className="min-w-0">
          <button type="button" onClick={open} className="text-left font-display text-[1.375rem] font-bold leading-tight tracking-[-0.02em] text-ink decoration-[#c9c9cd] decoration-2 underline-offset-4 hover:underline" data-glance-name>{job.name}</button>
          <div className="mt-0.5 text-[0.875rem] leading-5 text-muted">
            {job.client}
            {w.text && <><span aria-hidden> · </span><span className={cn('tnum', w.late && 'font-medium text-warn-700')} data-glance-when>{w.text}</span></>}
          </div>
        </div>
      )}
      {/* its buttons, one row: the whole project, and what's done most from here */}
      <div className="flex min-w-0 gap-2 [&>button]:h-10" data-glance-buttons>
        <Button variant="primary" icon={<ArrowUpRight />} onClick={open} className="min-w-0 flex-1 justify-center" data-glance-open>Open project</Button>
        {inField && <Button icon={<Camera />} onClick={() => s.open({ t: 'daily', jobId: job.id })} data-glance-update>Update</Button>}
        {href && <Button icon={<Navigation />} onClick={() => window.open(href, '_blank', 'noopener')} aria-label="Directions" title="Directions" className="w-10 justify-center px-0" data-glance-go />}
      </div>
      <GlanceTodo job={job} docks={docks} />
      <section data-glance-where>
        <div className={H}>Where it is</div>
        <Journey job={job} />
      </section>
      {people.length > 0 && (
        <section data-glance-people>
          <div className={H}>On it</div>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {people.map((p) => <span key={p} className="inline-flex items-center gap-2 text-[0.875rem] text-ink-2"><Avatar who={p} size={24} />{PEOPLE[p].short}</span>)}
          </div>
        </section>
      )}
    </div>
  )
}

/** a computer: beside the list, the picked project at a glance — it stays in sight while the list scrolls. A to-do
 *  opened from it opens here, in its place: its ✕ is back to the project. Another project picked, or the page left:
 *  it goes */
export function GlanceSide({ id }: { id?: string }) {
  const docked = useStore((x) => x.modals.some((m) => m.dock))
  const host = React.useCallback((el: HTMLDivElement | null) => {
    if (!el) { setDockHost(null); return }
    if (window.matchMedia('(min-width: 80rem)').matches) setDockHost({ el, ctx: 'projects' })
  }, [])
  const drop = () => { const st = useStore.getState(); if (st.modals.some((m) => m.dock)) useStore.setState({ modals: st.modals.filter((m) => !m.dock) } as any) }
  React.useEffect(() => drop, [])
  React.useEffect(() => { drop() }, [id])
  if (!id) return null
  return (
    <aside className={cn('sticky top-[calc(var(--app-top,0px)+var(--head,0px)+0.75rem)] hidden w-[26rem] shrink-0 flex-col xl:flex', docked ? 'h-[calc(100dvh-var(--head,0px)-2rem)]' : 'max-h-[calc(100dvh-var(--head,0px)-2rem)]')} data-glance-side={id}>
      <div ref={host} className={cn('min-h-0 flex-1 flex-col', docked ? 'flex' : 'hidden')} data-dock="projects" />
      {!docked && (
        <div className="scroll-soft min-h-0 overflow-y-auto rounded-[1.125rem] border border-line bg-white p-5">
          <ProjectGlance id={id} head docks />
        </div>
      )}
    </aside>
  )
}

/** a phone (and a computer too narrow for it beside the list): the same, as its window — a page */
export function GlanceModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const job = s.jobs[id]
  if (!job) return null
  return (
    <Modal level={level} size="md" side onClose={s.close} title={job.name} sub={job.client}>
      <ProjectGlance id={id} onClose={s.close} />
    </Modal>
  )
}
