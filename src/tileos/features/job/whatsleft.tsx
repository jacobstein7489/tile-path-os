/* Where it stands — what's left on the project, by person: yours first, then whoever has the most urgent thing.
 *   Under each person, one line each — what · when — the most urgent first: a problem (red), what's late (red), then
 *   by the day, then in the order the work goes. What waits on someone outside is quiet.
 *   Each part of getting ready is one line — where it is now, in words (made → sent → accepted is one line that
 *   changes as it goes; its steps are inside its window). The project's tasks are lines the same way.
 *   What can't start yet, and what's done, aren't on it — just what's left.
 * Tap a line: that one thing in its own window — done there, it closes by itself; it never jumps to another step. */
import * as React from 'react'
import { Camera, Play, Plus, UserRound } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar } from '@/tileos/components/ui/core'
import { Filter } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { labelFromIso, isoFromLabel, TODAY } from '@/tileos/lib/today'
import { stepsFor, markStep, type StepView } from '../steps'
import { TITLE, todoOf } from '../stepwin'
import { tracksFor, issuesOf, problemsOf, leadWords, phaseOf, bookingOf } from '../tracks'
import { readyForCrew, startProject } from '../flows'
import { firstName, PaperBar, BarSum } from './kit'
import { installerOf } from '../upcoming'
import { tagOfTask, TOUCH_WORDS } from '../todokinds'
import { touchNext, touchWindow } from '../touchnext'
import { atTouchups } from '../touchfold'
import { addMedia } from '../touchups'
import { useDrop } from '@/tileos/lib/dropfiles'
import { showFile } from '@/tileos/lib/files'
import type { PunchItem } from '@/tileos/data/work'
import type { FileRec } from '@/tileos/data/jobs'
import { lineWords } from '../shortnames'
import { FitLine } from '@/tileos/components/ui/fit'

import { HereWin, useHere, type Win } from '../here'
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
  /** (Dec 29) the window it opens: a phone draws it right here, in the line's place */
  win?: Win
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
  const opens = (win: Win) => ({ win, open: () => s.open(win as Parameters<Store['open']>[0]) })
  const step = (k: string) => opens({ t: 'step', jobId: job.id, k }), task = (id: string) => opens({ t: 'task', id })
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
    rows.push({ key: p.key, kind: 'Problem', what: cap(p.text), who: (t?.owner || v?.owner) as PersonKey | undefined, iso: due, when: due ? (late ? `Was due ${labelFromIso(due)}` : labelFromIso(due)) : sinceWords(t ? sinceTask(t.log) : v ? sinceStep(v, steps, job) : undefined), late, tone: 'bad', ...(t ? task(t.id) : step(v!.key)), done: t ? doneTask(t.id) : doneStep(v!.key) })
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
      rows.push({ key: 's:' + v.key, kind: 'Getting ready', what, who: v.owner, iso: v.due, when: v.due ? labelFromIso(v.due) : sinceWords(sinceStep(v, steps, job)), tone: 'wait', ...step(v.key), done: doneStep(v.key) })
      return
    }
    const late = !!v.due && v.due < TODAY
    rows.push({ key: 's:' + v.key, kind: 'Getting ready', what: stepWords(s, job, v), who: v.owner, iso: v.due, when: v.due ? (late ? `Was due ${labelFromIso(v.due)}` : labelFromIso(v.due)) : sinceWords(sinceStep(v, steps, job)), late, tone: 'now', ...step(v.key), done: doneStep(v.key) })
  })
  /* the project's own tasks */
  issuesOf(s, job).forEach((t) => {
    if (used.has(t.id)) return
    const waiting = t.state === 'waiting'
    const day = waiting ? t.followUp || t.due : t.due
    const iso = taskIso(day)
    const late = !waiting && (iso ? iso < TODAY : /late/i.test(day || ''))
    rows.push({ key: t.id, kind: tagOfTask(s, t), what: t.short || t.title, who: t.owner as PersonKey, iso: iso || (late ? TODAY : undefined), when: iso ? (late ? `Was due ${labelFromIso(iso)}` : labelFromIso(iso)) : day || sinceWords(sinceTask(t.log)), late, tone: t.tone === 'bad' ? 'bad' : waiting ? 'wait' : 'now', ...task(t.id), done: doneTask(t.id) })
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
/* Where it stands' To do — (Dec 10) one simple list, the most pressing first: what, and its day. No section for each
 * person (it made a long list): whose it is, in its window — or pick a person on top to see only theirs. The same as
 * Today: no tick boxes; tap the line and its window has the exact button (Done, He said yes, Received…). + Add at the
 * bottom puts one more on the project — the same choices as + New, already for this project */
export function WhatsLeft({ job }: { job: Job }) {
  const s = useStore()
  const { rows, lead } = todoRows(s, job)
  const canAdd = !['crew', 'client', 'accounting'].includes(s.role)
  const me = meOf(s.role)
  /* the people with something here — you first, the site manager, then by name — to pick one */
  const site = (k: string) => (s.team.find((m) => m.key === k)?.role === 'site' ? 1 : 0)
  const people = Array.from(new Set(rows.map((r) => r.who).filter(Boolean) as string[]))
    .sort((a, b) => Number(b === me) - Number(a === me) || site(b) - site(a) || (PEOPLE[a as PersonKey]?.short || a).localeCompare(PEOPLE[b as PersonKey]?.short || b))
  const [who, setWho] = React.useState<string>('all')
  const shown = who === 'all' ? rows : rows.filter((r) => (r.who || '') === who)
  /* (Dec 10) a computer: the line whose window is open beside the list, marked — the same as Today */
  const [picked, setPicked] = React.useState('')
  const beside = useStore((x) => x.modals.some((m) => m.inside))
  return (
    <div className="flex min-w-0 flex-col">
    {/* (Dec 25) the same bar as every tab's: how many (the tab already says "To do"), and whose — everyone's, or one
        person's */}
    <PaperBar mark="data-left-head" lead={
      /* (Dec 25) whose, right beside how many — on a phone too (the way a page's filters sit on its left) */
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <BarSum n={shown.length} one="to do" many="to do" none="Nothing to do" countMark="data-left-count" />
        {people.length > 1 && (
          <span data-left-who>
            <Filter<string> label="Whose" value={who} onChange={(v) => setWho(v)} allLabel="Everyone" icon={<UserRound />} options={people.map((k) => ({ key: k, label: k === me ? 'You' : PEOPLE[k as PersonKey]?.name || k }))} />
          </span>
        )}
      </span>
    } />
    <section data-whats-left className="overflow-hidden rounded-[0.875rem] border border-line bg-white [&_[data-left-rows]>*:first-child]:border-t-0">
      <div data-left-rows>
        {shown.map((r) => r.key === 'touchups'
          ? <TouchBlock key={r.key} r={r} job={job} on={beside && picked === r.key} onPick={() => setPicked(r.key)} />
          : <LeftLine key={r.key} r={r} grouped={who !== 'all' || lead.includes(r)} on={beside && picked === r.key} onPick={() => setPicked(r.key)} />)}
        {!shown.length && <div className="border-t border-line-2 px-5 py-6 text-center text-[0.9375rem] text-muted max-sm:px-4" data-left-none>{rows.length ? 'Nothing of theirs here.' : 'Nothing left to do right now.'}</div>}
        {/* (Dec 10) at its touch-ups: one list — what's added is a touch-up (anything else: the other button) */}
        {canAdd && atTouchups(job) ? (
          <div className="flex min-h-[3rem] items-stretch border-t border-line" data-left-add-row>
            <button type="button" onClick={() => s.open({ t: 'punchnew', jobId: job.id })} className="flex min-w-0 flex-1 items-center gap-3.5 px-4 text-left text-[0.9375rem] font-medium text-brand-700 transition hover:bg-brand-50/50 max-sm:px-3.5" data-left-add="touchups">
              <span className="inline-flex h-[1.375rem] w-[1.375rem] items-center justify-center"><Plus className="h-4 w-4" /></span><span className="min-w-0">Add touch-ups</span>
            </button>
            <button type="button" onClick={() => s.open({ t: 'new', jobId: job.id })} className="shrink-0 px-5 text-[0.875rem] font-medium text-muted transition hover:bg-wash hover:text-ink max-sm:px-4" data-left-add-other>Something else</button>
          </div>
        ) : canAdd && <AddTodoLine job={job} />}
      </div>
    </section>
    </div>
  )
}

/** (Dec 24, Jacob: "keep it simple… anytime where you could put in the information, you should have an option to add")
 *  the line under a project's To do: type a to-do and Enter — it's on the project, yours (a click on it: who, when,
 *  urgent). Something else (a meeting, touch-ups, a problem, something for the GC): + New, for this project */
export function AddTodoLine({ job, tight }: { job: Job; tight?: boolean }) {
  const s = useStore()
  const [text, setText] = React.useState('')
  const add = () => {
    const t = text.trim()
    if (!t) return
    s.addTask({ jobId: job.id, title: t.replace(/^./, (c) => c.toUpperCase()), type: 'Setup', for: [s.role], due: 'Today', state: 'now', tone: 'info' })
    setText('')
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); add() }} className={cn('flex min-h-[3.25rem] items-center gap-3 border-t border-line', tight ? 'pl-4 pr-2' : 'pl-5 pr-3 max-sm:pl-4')} data-left-add>
      <Plus className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a to-do" aria-label="Add a to-do" enterKeyHint="done"
        className="h-10 min-w-0 flex-1 bg-transparent text-[0.9375rem] text-ink placeholder:font-medium placeholder:text-brand-700 focus:outline-none focus:placeholder:font-normal focus:placeholder:text-faint" data-left-add-input />
      {text.trim()
        ? <button type="submit" className="h-9 shrink-0 rounded-lg bg-brand-600 px-3.5 text-[0.875rem] font-semibold text-white transition hover:bg-brand-700" data-left-add-save>Add</button>
        : <button type="button" onClick={() => s.open({ t: 'new', jobId: job.id })} className="h-9 shrink-0 rounded-lg px-3 text-[0.875rem] font-medium text-muted transition hover:bg-wash hover:text-ink" data-left-add-other>Something else</button>}
    </form>
  )
}

/** (Dec 10, Jacob: "don't just write Book the return visit · 2 touch-ups — show the picture so I can right away see: we
 *  have this, we have this") the touch-ups on a project's To do: their next step on top (bold) and its day, then each
 *  one still open under it — its picture first (tap: big; none yet: tap the square to add one, or drop one on it), its
 *  words. Tap anywhere else: their window (beside the list on a computer) */
function TouchBlock({ r, job, on, onPick }: { r: LeftRow; job: Job; on?: boolean; onPick?: () => void }) {
  const s = useStore()
  const tn = touchNext(s, job)
  const items = s.punch.filter((p) => p.jobId === job.id && p.status !== 'verified').sort((a, b) => Number(a.status === 'verify') - Number(b.status === 'verify'))
  /* the step alone — the touch-ups are right under it, so no "· 2 touch-ups" */
  const head = !tn ? r.what : tn.step === 'fix' ? `Touch-ups · ${tn.what}` : tn.step === 'check' ? tn.what : tn.button
  const when = r.when && !/^since\b/i.test(r.when) ? r.when.replace(/^Was due /, '') : ''
  const go = () => { onPick?.(); r.open() }
  return (
    <div role="button" tabIndex={0} onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) go() }}
      className={cn('relative w-full min-w-0 cursor-pointer border-t border-line-2 text-left transition row-hover focus-visible:outline-none', on && '!bg-brand-50 before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-[3px] before:rounded-[3px] before:bg-brand-600')}
      data-left-row={r.key} data-left-on={on ? '' : undefined} data-tone={r.tone} data-who={r.who} data-kind={r.kind} data-left-touch>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-5 pb-2 pt-3 max-sm:px-4">
        <span className={cn('max-h-[1.3125rem] min-w-0 overflow-hidden break-words text-[0.9375rem] leading-[1.3125rem] text-ink', r.next && 'font-semibold')} title={r.what} data-left-what {...(r.next ? { 'data-left-next': r.key } : {})}>{head}</span>
        {when && <span className={cn('whitespace-nowrap text-[0.875rem] tnum max-sm:text-[0.8125rem]', r.late ? 'font-medium text-bad-600' : 'text-muted')} data-left-when-phone>{when}</span>}
      </div>
      {items.length > 0 && <div className="flex flex-col gap-1.5 px-5 pb-3 max-sm:px-4" data-left-touchups={items.length}>{items.map((p) => <TouchMini key={p.id} p={p} />)}</div>}
    </div>
  )
}
/** one touch-up under its line: its picture (more than one: how many, in its corner) — or a square to add one — and its
 *  words; fixed ones say so. A picture dropped on it: on it */
function TouchMini({ p }: { p: PunchItem }) {
  const s = useStore()
  const pick = React.useRef<HTMLInputElement>(null)
  const media = (p.media || []).map((id) => s.files.find((f) => f.id === id)).filter(Boolean) as FileRec[]
  const first = media[0]
  const canAdd = !['client', 'accounting', 'crew'].includes(s.role)
  const drop = useDrop((f) => void addMedia(p, f), { off: !canAdd })
  const where = p.where && p.where !== 'To place' ? p.where : ''
  const video = (f: FileRec) => /^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name)
  return (
    <div className={cn('flex min-w-0 items-center gap-3 rounded-lg', drop.over && 'bg-brand-50 ring-2 ring-brand-400')} {...drop.props} data-left-touchup={p.id}>
      {first ? (
        <button type="button" onClick={(e) => { e.stopPropagation(); void showFile(first, media, { cap: p.text, room: where || undefined }) }} aria-label={`See the picture of ${p.text}`} className="relative h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-line-2 bg-wash-2" data-left-touch-pic={first.id}>
          {first.thumb ? <img src={first.thumb} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center bg-ink text-white">{video(first) ? <Play className="h-4 w-4" /> : <Camera className="h-4 w-4" />}</span>}
          {video(first) && first.thumb && <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white"><Play className="h-4 w-4" /></span>}
          {media.length > 1 && <span className="absolute bottom-0.5 right-0.5 rounded bg-black/60 px-1 text-[0.6875rem] font-semibold leading-4 text-white tnum" data-left-touch-more>{media.length}</span>}
        </button>
      ) : canAdd ? (
        <>
          <input ref={pick} type="file" accept="image/*,video/*" multiple className="hidden" aria-label={`Pictures of ${p.text}`} onClick={(e) => e.stopPropagation()} onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; if (l.length) void addMedia(p, l) }} />
          <button type="button" onClick={(e) => { e.stopPropagation(); pick.current?.click() }} aria-label={`Add a picture of ${p.text}`} title="Add a picture" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#cfc8bc] text-faint transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700" data-left-touch-add><Camera className="h-4 w-4" /></button>
        </>
      ) : <span className="h-11 w-11 shrink-0 rounded-lg bg-wash-2" aria-hidden />}
      <span className="min-w-0 flex-1 break-words text-[0.875rem] leading-snug text-ink-2" data-left-touch-words>{p.text}{where && <span className="text-muted"> · {where}</span>}</span>
      {p.status === 'verify' && <span className="shrink-0 text-[0.8125rem] font-medium text-brand-700">Fixed · to check</span>}
    </div>
  )
}

/** one line of a project's To do — (Dec 9, 23:21) the same as Today's: what it is, and its day at the right (red when
 *  it's late; a problem's small red dot before it). Whose it is: the name over the lines. How long it's been: in its
 *  window. No arrow, no circle — tap the line, it opens */
const LINE = 'relative grid min-h-[3.25rem] w-full min-w-0 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line-2 px-5 py-2.5 text-left transition row-hover focus-visible:outline-none max-sm:px-4'
export function LeftLine({ r, on, onPick, tight }: { r: LeftRow; /** (Dec 8) under its person's name (the line never says who now) */ grouped?: boolean; /** its window is open beside the list */ on?: boolean; onPick?: () => void; /** in a narrow panel (Projects, beside the list) */ tight?: boolean }) {
  const problem = /problem/i.test(r.kind || '')
  /* the day only — "Since Nov 30" is in its window; late says its day in red */
  const when = r.when && !/^since\b/i.test(r.when) ? r.when.replace(/^Was due /, '') : ''
  /* (Dec 29) a phone: it opens right here, no page over the list */
  const box = React.useRef<HTMLDivElement>(null), here = useHere(r.win, true), go = () => { if (here.press) { here.press(box.current); return } onPick?.(); r.open() }
  if (here.open) return <div className="border-t border-line-2 px-1" data-left-row={r.key} data-left-open><HereWin w={r.win!} inJob /></div>
  return (
    <div ref={box} role="button" tabIndex={0} onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) go() }}
      className={cn(LINE, tight && '!px-4', on && '!bg-brand-50 before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-[3px] before:rounded-[3px] before:bg-brand-600')} data-left-row={r.key} data-left-on={on ? '' : undefined} data-tone={r.tone} data-who={r.who} data-kind={r.kind}>
      {/* (Dec 18) one line, the same as Today's: a long one, its first sentence — what doesn't fit is left off at a
          whole word (its window has all of it) */}
      <FitLine text={lineWords(r.what)} className={cn('text-[0.9375rem] leading-[1.3125rem]', r.tone === 'wait' ? 'text-muted' : 'text-ink', r.next && 'font-semibold')} data-left-what {...(r.next ? { 'data-left-next': r.key } : {})} />
      <span className="flex shrink-0 items-center justify-end gap-1.5" data-left-when-cell>
        {/* (Dec 24, Jacob: "all these dots… no one knows what… means") a problem says so, in a word */}
        {problem && !r.late && <span className="whitespace-nowrap text-[0.8125rem] font-medium text-bad-700" data-left-problem>Problem</span>}
        {when && <span className={cn('whitespace-nowrap text-[0.875rem] tnum max-sm:text-[0.8125rem]', r.late ? 'font-medium text-bad-600' : 'text-muted')} data-left-when-phone>{when}</span>}
      </span>
    </div>
  )
}
