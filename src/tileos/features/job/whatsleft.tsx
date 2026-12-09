/* Where it stands — what's left on the project, by person: yours first, then whoever has the most urgent thing.
 *   Under each person, one line each — what · when — the most urgent first: a problem (red), what's late (red), then
 *   by the day, then in the order the work goes. What waits on someone outside is quiet.
 *   Each part of getting ready is one line — where it is now, in words (made → sent → accepted is one line that
 *   changes as it goes; its steps are inside its window). The project's tasks are lines the same way.
 *   What can't start yet, and what's done, aren't on it — just what's left.
 * Tap a line: that one thing in its own window — done there, it closes by itself; it never jumps to another step. */
import * as React from 'react'
import { ChevronRight, Plus, TriangleAlert } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar } from '@/tileos/components/ui/core'
import { Filter } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { labelFromIso, isoFromLabel, TODAY } from '@/tileos/lib/today'
import { stepsFor, markStep, type StepView } from '../steps'
import { TITLE, todoOf } from '../stepwin'
import { tracksFor, issuesOf, problemsOf, leadWords, phaseOf, bookingOf, type TrackView } from '../tracks'
import { readyForCrew, startProject } from '../flows'
import { firstName } from './kit'
import { installerOf } from '../upcoming'
import { tagOfTask, TOUCH_WORDS } from '../todokinds'
import { touchNext, touchWindow } from '../touchnext'

export type LeftRow = {
  key: string
  what: string
  /** what kind of thing it is — its tag (To do, Problem, Getting ready, Touch-ups…) */
  kind?: string
  who?: PersonKey
  when?: string
  /** the day, to sort by */
  iso?: string
  late?: boolean
  tone: 'bad' | 'now' | 'wait'
  open: () => void
  /** checked off right on the list — the step or the task it is */
  done: () => void
  /** no check on it — it's done in its window (scheduling the crew, booking the return visit) */
  noCheck?: boolean
  /** the project's next big thing (schedule the crew, start the job…) — first on the list */
  next?: boolean
}
/** the project's next big thing once getting ready is done — the first line of To do, not a box of its own:
 *  schedule the crew, start the job (its check starts it), send the final invoice. (At the touch-ups, the touch-ups'
 *  own line is it: features/touchnext) */
export function nextRow(s: Store, job: Job): LeftRow | null {
  if (['client', 'crew', 'site'].includes(s.role)) return null
  const tracks = tracksFor(s, job)
  const phase = phaseOf(s, job, tracks)
  const b = bookingOf(s, job)
  const booked = job.stage === 'scheduled' || !!b
  const pm = 'ys' as PersonKey
  const noop = () => {}
  if (phase === 'crew' && !booked) return { key: 'next:crew', kind: 'Schedule', what: 'Schedule the crew', who: pm, when: 'Getting ready is done', tone: 'now', next: true, noCheck: true, open: () => { readyForCrew(job.id); s.open({ t: 'assign', jobId: job.id }) }, done: noop }
  if ((phase === 'crew' || phase === 'ready') && booked && b) return { key: 'next:start', kind: 'Schedule', what: 'Start the job', who: pm, iso: b.start, when: `Crew from ${labelFromIso(b.start)}`, tone: 'now', next: true, open: () => s.open({ t: 'assign', jobId: job.id }), done: () => startProject(job.id) }
  /* at the touch-ups: the touch-ups' own line says what's next (add them, pick who, book the return visit…) — not a
     second line */
  const fin = s.money.find((m) => m.jobId === job.id && m.kind === 'final')
  if (job.stage === 'closeout' && fin) return { key: 'next:final', kind: 'Billing', what: 'Send the final invoice', who: pm, tone: 'now', next: true, noCheck: true, open: () => s.open({ t: 'money', id: fin.id }), done: noop }
  return null
}

/** whose it is: their little circle and their name ("You" for yours) — the same as on Estimates */
export function Whose({ who, size = 20, className }: { who?: PersonKey; size?: number; className?: string }) {
  const s = useStore()
  if (!who || !PEOPLE[who]) return <span className={className} />
  const me = meOf(s.role)
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)} data-whose={who}>
      <Avatar who={who} size={size} />
      <span className={cn('min-w-0 break-words text-[0.875rem] leading-tight', who === me ? 'font-medium text-ink' : 'text-ink-2')} data-who-name>{who === me ? 'You' : PEOPLE[who].short || firstName(who)}</span>
    </span>
  )
}

/** a step in words, the same everywhere (Today, Projects, a project's To do): what to do — or, with the installer
 *  already picked, "Send Leo his PO" */
export function stepWords(s: Store, job: Job, v: StepView): string {
  const crew = v.key === 'installer' ? installerOf(s, job) : undefined
  return crew ? `Send ${PEOPLE[crew]?.short || 'him'} his PO` : todoOf(v)
}

/** the steps a step keeps for itself ("Enter tile & grout" is part of "Enter the paperwork") */
const lead = (v: StepView, all: StepView[]) => (v.into ? all.find((x) => x.key === v.into) || v : v)
const cap = (t: string) => t.replace(/^./, (c) => c.toUpperCase())
/** a task's day ("Today", "Wed", "Nov 12", "3 days late") as a real day */
const taskIso = (d?: string) => (d ? isoFromLabel(d) : undefined)
/** since when it's been on them: the day the step before it was done (a task: the day it was made) */
const sinceStep = (v: StepView, all: StepView[], job: Job) => (v.after.map((k) => all.find((x) => x.key === k)?.doneOn).map((d) => (d ? isoFromLabel(d) : undefined)).filter(Boolean).sort().pop() as string | undefined) || (v.after.length && job.stageDates?.won ? isoFromLabel(job.stageDates.won) : undefined)
const sinceTask = (log?: { date: string }[]) => (log?.[0]?.date ? isoFromLabel(log[0].date) : undefined)
const sinceWords = (iso?: string) => (iso && iso <= TODAY ? (iso === TODAY ? 'Since today' : `Since ${labelFromIso(iso)}`) : undefined)

/** what's left on a project, one line each — for one person, or everyone */
export function leftRows(s: Store, job: Job, who: PersonKey | 'all' = 'all'): LeftRow[] {
  const steps = stepsFor(s, job)
  const tracks = tracksFor(s, job, steps)
  const rows: LeftRow[] = []
  const used = new Set<string>()
  const openStep = (k: string) => () => s.open({ t: 'step', jobId: job.id, k })
  const openTask = (id: string) => () => s.open({ t: 'task', id })
  const doneStep = (k: string) => () => markStep(job.id, k)
  const doneTask = (id: string) => () => useStore.getState().completeTask(id)
  /* the problems — a stuck step and what was reported about it are one line */
  problemsOf(s, job, steps).forEach((p) => {
    const t = p.task ? s.tasks.find((x) => x.id === p.task) : undefined
    const v = p.step ? steps.find((x) => x.key === p.step) : undefined
    if (t) used.add(t.id)
    if (v) used.add('s:' + v.key)
    const due = t ? taskIso(t.due) : v?.due
    const late = !!due && due < TODAY
    rows.push({ key: p.key, kind: 'Problem', what: cap(p.text), who: (t?.owner || v?.owner) as PersonKey | undefined, iso: due, when: due ? (late ? `Was due ${labelFromIso(due)}` : labelFromIso(due)) : sinceWords(t ? sinceTask(t.log) : v ? sinceStep(v, steps, job) : undefined), late, tone: 'bad', open: t ? openTask(t.id) : openStep(v!.key), done: t ? doneTask(t.id) : doneStep(v!.key) })
  })
  /* each part of getting ready that's going: where it is now. For one person: their step on it, if they have one */
  tracks.forEach((t) => {
    if (t.state === 'done' || t.state === 'na') return
    const going = t.steps.filter((v) => v.state === 'now' || v.state === 'wait' || v.state === 'bad')
    const v0 = who === 'all' ? (t.lead && going.includes(t.lead) ? t.lead : going[0]) : going.find((v) => v.owner === who)
    if (!v0 || used.has('s:' + v0.key) || v0.state === 'bad') return
    const v = lead(v0, steps)
    used.add('s:' + v.key)
    if (v.state === 'wait') {
      const w = leadWords(s, job, { ...t, lead: v0 })
      const what = ['delivered', 'matin', 'design', 'walk'].includes(v.key) ? (v.named ? v.label : TITLE[v.key] || todoOf(v)) : `${todoOf(v)} · ${w.top.replace(/^./, (c) => c.toLowerCase())}`
      rows.push({ key: 's:' + v.key, kind: 'Getting ready', what, who: v.owner, iso: v.due, when: v.due ? labelFromIso(v.due) : sinceWords(sinceStep(v, steps, job)), tone: 'wait', open: openStep(v.key), done: doneStep(v.key) })
      return
    }
    const late = !!v.due && v.due < TODAY
    rows.push({ key: 's:' + v.key, kind: 'Getting ready', what: stepWords(s, job, v), who: v.owner, iso: v.due, when: v.due ? (late ? `Was due ${labelFromIso(v.due)}` : labelFromIso(v.due)) : sinceWords(sinceStep(v, steps, job)), late, tone: 'now', open: openStep(v.key), done: doneStep(v.key) })
  })
  /* the project's own tasks */
  issuesOf(s, job).forEach((t) => {
    if (used.has(t.id)) return
    const waiting = t.state === 'waiting'
    const day = waiting ? t.followUp || t.due : t.due
    const iso = taskIso(day)
    const late = !waiting && (iso ? iso < TODAY : /late/i.test(day || ''))
    rows.push({ key: t.id, kind: tagOfTask(s, t), what: t.title, who: t.owner as PersonKey, iso: iso || (late ? TODAY : undefined), when: iso ? (late ? `Was due ${labelFromIso(iso)}` : labelFromIso(iso)) : day || sinceWords(sinceTask(t.log)), late, tone: t.tone === 'bad' ? 'bad' : waiting ? 'wait' : 'now', open: openTask(t.id), done: doneTask(t.id) })
  })
  const mine = (r: LeftRow) => (who === 'all' ? true : r.who === who)
  /* a problem first; then by the day (what has none after); what waits on someone outside sorts by its day too */
  const order = (r: LeftRow) => (r.tone === 'bad' ? 0 : 1)
  return rows.filter(mine).sort((a, b) => order(a) - order(b) || (a.iso || '9999').localeCompare(b.iso || '9999'))
}


/** a project's To do, in order: the next big thing first (schedule the crew, start the job, the return visit…), then
 *  everything else — a problem first, then by its day. The touch-ups are one line */
export function todoRows(s: Store, job: Job): { rows: LeftRow[]; lead: LeftRow[]; inTouch: (k: string) => boolean } {
  const nx = nextRow(s, job)
  const punch = s.punch.filter((p) => p.jobId === job.id)
  const left = leftRows(s, job)
  /* the touch-ups: ONE line — it says its next step (add them · pick who fixes them · book the return visit · "3 to
     fix" while the installer has them · check them), whose turn that is, and their day. Tap it: their window, with that
     step as its button. Each step done, the next shows by itself */
  const tn = touchNext(s, job)
  const touchRow: LeftRow | null = tn ? { key: 'touchups', kind: 'Touch-ups', what: tn.what, who: tn.who, iso: tn.iso, when: tn.when, late: tn.late, tone: 'now', next: tn.step !== 'fix', noCheck: true, open: () => s.open(touchWindow(tn, job.id)), done: () => {} } : null
  /* inside that one line: the touch-ups' own to-dos, a to-do about them said in words, and a to-do that books the
     return visit (that's the line's own step) */
  const inTouch = (k: string) => {
    if (!touchRow) return false
    const t = s.tasks.find((x) => x.id === k)
    return punch.some((p) => p.taskId === k) || (!!t && t.state === 'now' && (TOUCH_WORDS.test(t.title) || (job.stage === 'punch' && t.action?.kind === 'assign')))
  }
  const rest = [...(touchRow && job.stage !== 'punch' ? [touchRow] : []), ...left.filter((r) => !inTouch(r.key))]
    .sort((a, b) => Number(b.tone === 'bad') - Number(a.tone === 'bad') || (a.iso || '9999').localeCompare(b.iso || '9999'))
  /* at the touch-ups, they're the next big thing: their line first */
  const rows = [...(nx ? [nx] : []), ...(touchRow && job.stage === 'punch' ? [touchRow] : []), ...rest]
  return { rows, lead: nx ? [nx] : [], inTouch }
}
/* Where it stands' To do: by person (you first), one line each — the same as Today: no tick boxes; tap the line and
 * its window has the exact button (Done, He said yes, Received…) — a tick can't say which. + Add at the bottom puts one more on the project —
 * the same choices as + New (a to do, a meeting, a problem, something for the GC…), already for this project. To take one off: its window, ··· */
export function WhatsLeft({ job }: { job: Job }) {
  const s = useStore()
  const { rows, lead } = todoRows(s, job)
  const canAdd = !['crew', 'client', 'accounting'].includes(s.role)
  /* (Dec 8) one person's together — yours first, then the site manager's, then everyone else's by name; what isn't
     anyone's yet last. The next big thing stays first, above them. Each person's circle and name once, over their lines */
  const me = meOf(s.role)
  const byWho = new Map<string, LeftRow[]>()
  rows.filter((r) => !lead.includes(r)).forEach((r) => { const k = r.who || ''; byWho.set(k, [...(byWho.get(k) || []), r]) })
  const site = (k: string) => (s.team.find((m) => m.key === k)?.role === 'site' ? 1 : 0)
  const groups = [...byWho.entries()].sort((a, b) => Number(b[0] === me) - Number(a[0] === me) || Number(!!b[0]) - Number(!!a[0]) || site(b[0]) - site(a[0]) || (PEOPLE[a[0] as PersonKey]?.short || a[0]).localeCompare(PEOPLE[b[0] as PersonKey]?.short || b[0]))
  /* just one person (or nobody): no names over the lines — the lines say who */
  const split = groups.length > 1
  return (
    <section data-whats-left className="overflow-hidden rounded-[0.875rem] border border-line bg-white">
      {/* its name and how many. (Dec 4) No columns over it: each line says who and when right under its words, the same on
          a computer as on a phone — never far off at the other end of a wide screen */}
      <header className="flex min-h-[3.25rem] min-w-0 items-center gap-3 px-5 py-2 max-sm:px-4" data-left-head>
        <span className="flex min-w-0 items-baseline gap-3">
          <h3 className="text-[1.0625rem] font-semibold text-ink">To do</h3>
          <span className="text-[0.9375rem] font-medium tnum text-faint" data-left-count>{rows.length}</span>
        </span>
      </header>
      <div data-left-rows>
        {!split ? rows.map((r) => <LeftLine key={r.key} r={r} />) : (
          <>
            {lead.map((r) => <LeftLine key={r.key} r={r} />)}
            {groups.map(([k, rs]) => (
              <div key={k || 'nobody'} data-left-person={k || 'nobody'}>
                <div className="flex min-h-[2.5rem] items-center gap-2.5 border-t border-line bg-[#faf8f4] px-5 py-1.5 max-sm:px-4" data-left-person-head>
                  {k && PEOPLE[k as PersonKey] ? <Avatar who={k as PersonKey} size={24} /> : null}
                  <span className="min-w-0 flex-1 break-words text-[0.9375rem] font-semibold text-ink">{!k ? 'Nobody’s yet' : k === me ? 'You' : PEOPLE[k as PersonKey]?.name || k}</span>
                  <span className="shrink-0 text-[0.8125rem] font-medium tnum text-muted">{rs.length}</span>
                </div>
                {rs.map((r) => <LeftLine key={r.key} r={r} grouped />)}
              </div>
            ))}
          </>
        )}
        {!rows.length && <div className="border-t border-line-2 px-5 py-6 text-center text-[0.9375rem] text-muted max-sm:px-4" data-left-none>Nothing left to do right now.</div>}
        {canAdd && (
          <button type="button" onClick={() => s.open({ t: 'new', jobId: job.id })} className="flex min-h-[3rem] w-full items-center gap-3.5 border-t border-line px-4 text-left text-[0.9375rem] font-medium text-brand-700 transition hover:bg-brand-50/50 max-sm:px-3.5" data-left-add>
            <span className="inline-flex h-[1.375rem] w-[1.375rem] items-center justify-center"><Plus className="h-4 w-4" /></span><span className="min-w-0">Add<span className="font-normal text-muted max-sm:hidden"> · a to do, touch-ups, a meeting, a problem, something for the GC</span></span>
          </button>
        )}
      </div>
    </section>
  )
}

/** one line of a project's To do: what it is on top (whole), who has it (their circle and name) and when under it —
 *  (Dec 4) the same on a computer as on a phone: what, who and when together, read in one look */
const LINE = 'relative flex w-full min-w-0 cursor-pointer items-center gap-3 border-t border-line-2 py-2.5 pl-5 pr-4 text-left transition row-hover focus-visible:outline-none max-sm:pl-4 max-sm:pr-3'
export function LeftLine({ r, grouped }: { r: LeftRow; /** (Dec 8) under its person's name: the line doesn't say who again */ grouped?: boolean }) {
  const whenCls = r.late ? 'font-medium text-bad-600' : 'text-muted'
  return (
    <div role="button" tabIndex={0} onClick={r.open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) r.open() }} className={LINE} data-left-row={r.key} data-tone={r.tone} data-who={r.who} data-kind={r.kind}>
      {/* (Dec 9) a problem: the line's left edge in red, the same as on Today — no word before it */}
      {/problem/i.test(r.kind || '') && <span className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-bad-500" role="img" aria-label="Problem" title="Problem" data-left-problem />}
      <div className="min-w-0 flex-1">
        <span className="flex min-w-0 items-start gap-2">
          {/* (Dec 2) no icons — the same line as Today's */}
          <span className={cn('min-w-0 break-words text-[0.9375rem] leading-snug', r.tone === 'wait' ? 'text-muted' : 'text-ink', r.next && 'font-semibold')} title={r.what} data-left-what {...(r.next ? { 'data-left-next': r.key } : {})}>{r.what}</span>
        </span>
        {/* who has it, and when — under it */}
        {((r.who && !grouped) || r.when) && (
          <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[0.8125rem]" data-left-sub>
            {r.who && !grouped && <Whose who={r.who} size={18} />}
            {r.who && !grouped && r.when && <span className="text-faint" aria-hidden>·</span>}
            {r.when && <span className={cn('min-w-0 tnum', whenCls)} data-left-when-phone>{r.when}</span>}
          </span>
        )}
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden />
    </div>
  )
}
