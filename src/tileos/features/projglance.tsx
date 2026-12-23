/* (Dec 23, Jacob: "You left everything, the UI, the UX, the same… I'm looking at the projects… even nicer") Projects,
 * new — fewer words, more you see:
 *   · each project, one clean line: its picture (its newest photo from the daily updates, or its initials on a tile),
 *     its name, how far it is as a bar in its group's color (getting ready: its steps; installing: how much is in;
 *     touch-ups: how many are fixed), who's on it, its problems (red), its day
 *   · a tap: its small window (his own rule: "one small window on that item and what happens next, never the whole
 *     project or a busy page") — where it is, top to bottom like a parcel's tracking, what's wrong, what's next, and
 *     Open for the whole project. A computer: beside the list, nothing over it. A phone: a page. */
import * as React from 'react'
import { ArrowUpRight, Check, Navigation, Plus, Camera } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { BC } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { TODAY, isoFromLabel, md } from '@/tileos/lib/today'
import { tracksFor, lineOf, problemsOf, type LineStep } from './tracks'
import { bitsOf } from './job/stageline'
import { newestMedia, Thumb } from './jobstrip'
import { typeOf, TYPE_COLOR, whenOf } from './projectlist'
import { installerOf } from './upcoming'
import { pictureOf } from './progressbill'
import { directionsTo } from './pin'
import { IN_FIELD_STAGES } from './steps'

/** a project's tile: its newest photo — or its initials ("GT", or the house number "114") */
export function initialsOf(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean)
  if (!w.length) return '·'
  if (/^\d/.test(w[0])) return w[0].replace(/[^\d]/g, '').slice(0, 4) || w[0].slice(0, 2)
  return ((w[0][0] || '') + (w[1]?.[0] || '')).toUpperCase()
}
export function ProjectTile({ job, size = 40 }: { job: Job; size?: number }) {
  const m = useStore((s) => newestMedia(s, job.id))
  const txt = initialsOf(job.name)
  return (
    <span className="flex shrink-0 items-center justify-center overflow-hidden rounded-[0.75rem] bg-[#e9ece9] font-display font-bold tracking-[-0.02em] text-[#4a504c] shadow-[inset_0_0_0_1px_rgba(20,30,24,.05)]"
      style={{ width: size, height: size, fontSize: Math.round(size * (txt.length > 2 ? 0.3 : 0.36)) }} data-project-tile={m ? 'photo' : 'initials'} aria-hidden>
      {m ? <Thumb m={m} /> : txt}
    </span>
  )
}

/** how far a project is, for its bar: getting ready — its steps (a bar in parts); installing — how much is in;
 *  touch-ups — how many are fixed; finished — how much is paid. Its group's color. A short number, no words */
export type Prog = { pct: number; parts?: { n: number; done: number }; text: string; color: string }
export function progOf(s: Store, j: Job): Prog {
  const t = typeOf(j)
  const color = BC[TYPE_COLOR[t]].solid
  if (t === 'coming') {
    const tr = tracksFor(s, j)
    const done = tr.filter((x) => x.state === 'done').length
    return { pct: tr.length ? Math.round((done / tr.length) * 100) : 0, parts: tr.length ? { n: tr.length, done } : undefined, text: tr.length ? `${done}/${tr.length}` : '', color }
  }
  if (t === 'progress') { const p = Math.max(0, Math.min(100, Math.round(j.pct ?? 0))); return { pct: p, text: `${p}%`, color } }
  if (t === 'touchups' || t === 'repairs') {
    const all = s.punch.filter((p) => p.jobId === j.id)
    const fixed = all.filter((p) => p.status === 'verify' || p.status === 'verified').length
    return { pct: all.length ? Math.round((fixed / all.length) * 100) : 0, parts: all.length && all.length <= 12 ? { n: all.length, done: fixed } : undefined, text: all.length ? `${fixed}/${all.length}` : '', color }
  }
  if (t === 'hold') return { pct: 0, text: '', color }
  const pic = pictureOf(s, j.id)
  return { pct: pic.paidPct, text: pic.paidPct >= 100 ? 'Paid' : `${pic.paidPct}%`, color }
}
export function ProgBar({ p, className }: { p: Prog; className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2.5', className)} data-prog={p.pct}>
      {p.parts ? (
        <span className="flex h-1.5 min-w-0 flex-1 gap-[3px]" aria-hidden>
          {Array.from({ length: p.parts.n }, (_, i) => <span key={i} className="h-full min-w-0 flex-1 rounded-full" style={{ background: i < p.parts!.done ? p.color : '#e3e6e3' }} />)}
        </span>
      ) : (
        <span className="relative h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#e3e6e3]" aria-hidden>
          <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500" style={{ width: `${p.pct}%`, background: p.color }} />
        </span>
      )}
      <span className="w-[2.375rem] shrink-0 text-right text-[0.8125rem] font-semibold tnum text-ink-2" data-prog-text>{p.text}</span>
    </span>
  )
}

/** its problems, counted — a red dot and the number (the window lists them) */
export function ProbCount({ n }: { n: number }) {
  if (!n) return null
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full bg-bad-50 px-2 text-[0.8125rem] font-semibold tnum text-bad-700 shadow-[inset_0_0_0_1px_var(--color-bad-100)]" title={`${n} ${n === 1 ? 'problem' : 'problems'}`} data-problems={n}>
      <span className="h-1.5 w-1.5 rounded-full bg-bad-500" aria-hidden />{n}
    </span>
  )
}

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
            {!last && <span className={cn('absolute left-[0.6875rem] top-6 h-[calc(100%-1.25rem)] w-0.5 rounded-full', done ? 'bg-[#3d9a6a]' : 'bg-[#e3e6e3]')} aria-hidden />}
            <span className={cn('relative z-[1] mt-0.5 flex h-6 w-6 items-center justify-center rounded-full',
              done ? 'bg-[#3d9a6a] text-white' : on ? (x.state === 'bad' ? 'bg-white shadow-[inset_0_0_0_2px_var(--color-bad-500)]' : 'bg-white shadow-[inset_0_0_0_2px_var(--color-brand-600)]') : 'bg-white shadow-[inset_0_0_0_1.5px_#d3d7d3]')} aria-hidden>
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

const H = 'mb-2 text-[0.8125rem] font-semibold text-muted'

/** the project at a glance: where it is, what's wrong, what's next, who's on it — and Open for all of it */
export function ProjectGlance({ id, head, onClose }: { id: string; /** its own name on top (beside the list; a window has it in its head) */ head?: boolean; onClose?: () => void }) {
  const s = useStore()
  const job = s.jobs[id]
  if (!job) return null
  const me = meOf(s.role)
  const probs = problemsOf(s, job)
  const crew = installerOf(s, job) as PersonKey | undefined
  const people = Array.from(new Set([crew, job.site, job.pm].filter((p): p is PersonKey => !!p && !!PEOPLE[p as PersonKey])))
  const todos = s.tasks
    .filter((t) => t.jobId === id && t.state !== 'done' && !t.repeat && !t.paused && t.tone !== 'bad')
    .map((t) => ({ t, iso: isoFromLabel(t.due || t.followUp || '') || '9999' }))
    .sort((a, b) => a.iso.localeCompare(b.iso))
    .slice(0, 4)
  const open = () => { onClose?.(); setTimeout(() => s.go({ page: 'job', id }), 0) }
  const inField = IN_FIELD_STAGES.includes(job.stage) && job.stage !== 'complete' && job.stage !== 'closeout'
  const href = directionsTo(job)
  const w = whenOf(s, job)
  return (
    <div className="flex min-w-0 flex-col gap-5" data-glance={id}>
      {head && (
        <div className="flex min-w-0 items-center gap-3.5">
          <ProjectTile job={job} size={52} />
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[1.375rem] font-bold leading-tight tracking-[-0.02em] text-ink" data-glance-name>{job.name}</h2>
            <div className="truncate text-[0.875rem] text-muted [text-overflow:clip]">{job.client}</div>
          </div>
        </div>
      )}
      {/* its buttons: the whole project, and what's done most from here */}
      {/* the same size, in straight rows: the whole project on top, then what's done most from here */}
      <div className="grid grid-cols-2 gap-2 [&>button]:h-11 [&>button]:w-full [&>button]:justify-center" data-glance-buttons>
        <Button variant="primary" icon={<ArrowUpRight />} onClick={open} className="col-span-2" data-glance-open>Open project</Button>
        {inField && <Button icon={<Camera />} onClick={() => s.open({ t: 'daily', jobId: job.id })} className={cn(!href && 'col-span-2')} data-glance-update>Update</Button>}
        {href && <Button icon={<Navigation />} onClick={() => window.open(href, '_blank', 'noopener')} className={cn(!inField && 'col-span-2')} data-glance-go>Directions</Button>}
      </div>
      <Journey job={job} />
      {probs.length > 0 && (
        <section data-glance-problems>
          <div className={cn(H, 'text-bad-700')}>{probs.length === 1 ? 'A problem' : `${probs.length} problems`}</div>
          <div className="overflow-hidden rounded-[0.875rem] border border-bad-100 bg-bad-50/60">
            {probs.slice(0, 4).map((p, i) => (
              <button key={i} type="button" onClick={() => p.task ? s.open({ t: 'task', id: p.task }) : undefined} className={cn('flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[0.875rem] text-ink transition hover:bg-bad-50', i > 0 && 'border-t border-bad-100')}>
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-bad-500" aria-hidden />
                <span className="min-w-0 flex-1 break-words leading-5">{p.text}</span>
              </button>
            ))}
          </div>
        </section>
      )}
      <section data-glance-next>
        <div className={H}>Next</div>
        {todos.length ? (
          <div className="overflow-hidden rounded-[0.875rem] border border-line">
            {todos.map(({ t, iso }, i) => (
              <button key={t.id} type="button" onClick={() => s.open({ t: 'task', id: t.id })} className={cn('grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2.5 px-3.5 py-2.5 text-left transition hover:bg-wash', i > 0 && 'border-t border-line-2')} data-glance-todo={t.id}>
                <span className="min-w-0 break-words text-[0.875rem] leading-5 text-ink">{t.title.replace(/\.$/, '')}</span>
                {t.owner && t.owner !== me && PEOPLE[t.owner as PersonKey] ? <Avatar who={t.owner as PersonKey} size={22} /> : <span />}
                <span className={cn('w-12 text-right text-[0.8125rem] tnum', iso < TODAY ? 'font-medium text-bad-600' : 'text-muted')}>{iso === '9999' ? '' : iso === TODAY ? 'Today' : md(iso)}</span>
              </button>
            ))}
          </div>
        ) : <div className="text-[0.875rem] text-muted">Nothing open.</div>}
        <button type="button" onClick={() => s.open({ t: 'new', jobId: id })} className="mt-2 inline-flex items-center gap-1.5 text-[0.875rem] font-semibold text-brand-700 hover:text-brand-800" data-glance-add><Plus className="h-4 w-4" />Add</button>
      </section>
      {(people.length > 0 || w.text) && (
        <section className="flex items-center gap-3" data-glance-people>
          <div className="flex -space-x-1.5">{people.map((p) => <span key={p} className="rounded-full ring-2 ring-white" title={PEOPLE[p].name}><Avatar who={p} size={28} /></span>)}</div>
          {w.text && <span className={cn('ml-auto text-[0.875rem] tnum', w.late ? 'font-medium text-warn-700' : 'text-muted')}>{w.text}</span>}
        </section>
      )}
    </div>
  )
}

/** a computer: beside the list, the picked project at a glance — it stays in sight while the list scrolls */
export function GlanceSide({ id }: { id?: string }) {
  if (!id) return null
  return (
    <aside className="sticky top-[calc(var(--app-top,0px)+var(--head,0px)+0.75rem)] hidden max-h-[calc(100dvh-var(--head,0px)-2rem)] w-[24rem] shrink-0 overflow-y-auto rounded-[1.125rem] border border-line bg-white p-5 scroll-soft xl:block" data-glance-side>
      <ProjectGlance id={id} head />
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
