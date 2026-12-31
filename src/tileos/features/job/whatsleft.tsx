/* Where it stands — what's left on the project, by person: yours first, then whoever has the most urgent thing.
 *   Under each person, one line each — what · when — the most urgent first: a problem (red), what's late (red), then
 *   by the day, then in the order the work goes. What waits on someone outside is quiet.
 *   Each part of getting ready is one line — where it is now, in words (made → sent → accepted is one line that
 *   changes as it goes; its steps are inside its window). The project's tasks are lines the same way.
 *   What can't start yet, and what's done, aren't on it — just what's left.
 * Tap a line: that one thing in its own window — done there, it closes by itself; it never jumps to another step. */
import * as React from 'react'
import { Plus, UserRound } from 'lucide-react'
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
import { addMedia, punchDue } from '../touchups'
import { useDrop } from '@/tileos/lib/dropfiles'
import type { PunchItem, Task } from '@/tileos/data/work'
import type { FileRec } from '@/tileos/data/jobs'
import { cleanTitle } from '../mytasks'
import { DoneFold } from '@/tileos/components/ui/donefold'
import { Peek } from '@/tileos/components/ui/peek'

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
/* (Dec 31, 17:12, Jacob, on 114 Park Place: "Book the return visit, you have these two… Then you have check tile and gap, which came from a
 * WhatsApp. Why wouldn't you have it nicely same way with the video right here?… Why is this separate than this? How should we do this?")
 * Where it stands' To do: every line has one look, a touch-up and a to-do the same: its words, its photo or video, who does it, when. A tap
 * opens it. The touch-ups are together under their own band, because the installer does them in one visit: the band has that next step (pick
 * who, book the visit, check them). The rest is under To do. Only one of the two: no band says so twice. What's done folds away at the end */
type Line = {
  key: string; what: string; cap: string; room?: string; media: FileRec[]
  who?: PersonKey; /** nobody does it yet */ noOne?: boolean; when?: string; late?: boolean; /** fixed, to be checked */ check?: boolean; /** it waits on something */ hold?: boolean
  problem?: boolean; quiet?: boolean; bold?: boolean; done?: boolean; win?: Win; open: () => void; /** a picture dropped on it goes on it */ punch?: PunchItem
  marks?: Record<string, string>
}
const mediaOf = (s: Store, ids?: string[]) => (ids || []).map((id) => s.files.find((f) => f.id === id)).filter(Boolean) as FileRec[]
/** the same words as its window's, without the job's name; a long one, its short line */
const wordsOf = (t: Task, job: Job) => { const w = cleanTitle(t.title, job); return w.length <= 64 || !t.short ? w : cleanTitle(t.short, job) }
const dayOnly = (when?: string) => (when && !/^since\b/i.test(when) ? when : '')
export function WhatsLeft({ job }: { job: Job }) {
  const s = useStore()
  const { rows } = todoRows(s, job)
  const canAdd = !['crew', 'client', 'accounting'].includes(s.role)
  const me = meOf(s.role), touching = atTouchups(job)
  const tn = touchNext(s, job), touchRow = rows.find((r) => r.key === 'touchups')
  const touch: Line[] = !touchRow ? [] : s.punch.filter((p) => p.jobId === job.id && p.status !== 'verified').sort((a, b) => Number(a.status === 'verify') - Number(b.status === 'verify')).map((p) => {
    const due = punchDue(p), where = p.where && p.where !== 'To place' ? p.where : ''
    return { key: p.id, what: where ? `${p.text}, ${where}` : p.text, cap: p.text, room: where || undefined, media: mediaOf(s, p.media), who: p.owner as PersonKey | undefined, noOne: !p.owner, when: due?.text || (tn?.step === 'fix' ? tn.when : ''), late: due?.late, check: p.status === 'verify', hold: /^waiting/i.test(p.note || ''), quiet: /^waiting/i.test(p.note || ''), open: touchRow.open, punch: p, marks: { 'data-left-touchup': p.id } }
  })
  const todo: Line[] = rows.filter((r) => r !== touchRow).map((r) => {
    const t = s.tasks.find((x) => x.id === r.key)
    return { key: r.key, what: t ? wordsOf(t, job) : r.what, cap: t?.title || r.what, media: mediaOf(s, t?.media), who: r.who, when: dayOnly(r.when), late: r.late, problem: /problem/i.test(r.kind || ''), quiet: r.tone === 'wait', bold: r.next, win: r.win, open: r.open, marks: { 'data-left-row': r.key, 'data-tone': r.tone } }
  })
  /* the people with something here — you first, the site manager, then by name — to pick one */
  const site = (k: string) => (s.team.find((m) => m.key === k)?.role === 'site' ? 1 : 0)
  const people = Array.from(new Set([...todo.map((r) => r.who), ...touch.map((r) => r.who), touchRow?.who].filter(Boolean) as string[]))
    .sort((a, b) => Number(b === me) - Number(a === me) || site(b) - site(a) || (PEOPLE[a as PersonKey]?.short || a).localeCompare(PEOPLE[b as PersonKey]?.short || b))
  const [who, setWho] = React.useState<string>('all')
  const mine = (r: Line) => who === 'all' || r.who === who
  const A = touch.filter((r) => mine(r) || touchRow?.who === who), B = todo.filter(mine)
  /* (Dec 10) a computer: the line whose window is open beside the list, marked — the same as Today */
  const [picked, setPicked] = React.useState('')
  const beside = useStore((x) => x.modals.some((m) => m.inside))
  const done: Line[] = [
    ...s.tasks.filter((t) => t.jobId === job.id && t.state === 'done' && !t.step && !t.repeat).map((t) => ({ on: isoFromLabel(t.doneOn) || isoFromLabel(t.doneAt) || '', l: { key: t.id, what: wordsOf(t, job), cap: t.title, media: mediaOf(s, t.media), who: t.owner as PersonKey, win: { t: 'task', id: t.id } as Win, open: () => s.open({ t: 'task', id: t.id }) } })),
    ...s.punch.filter((p) => p.jobId === job.id && p.status === 'verified').map((p) => ({ on: '', l: { key: p.id, what: p.text, cap: p.text, media: mediaOf(s, p.media), who: p.owner as PersonKey | undefined, open: () => s.open({ t: 'touchups', jobId: job.id }) } })),
  ].sort((a, b) => b.on.localeCompare(a.on)).slice(0, 40).map(({ on, l }) => ({ ...l, done: true, when: on ? labelFromIso(on) : '' })).filter(mine)
  const n = A.length + B.length, pics = [...A, ...B].some((r) => r.media.length > 0), bands = !!touchRow && (B.length > 0 || touch.length > 0)
  const line = (r: Line) => <JobLine key={r.key} r={r} pics={pics} on={beside && picked === r.key} onPick={() => setPicked(r.key)} />
  const addTouch = canAdd && (
    <button type="button" onClick={() => s.open({ t: 'punchnew', jobId: job.id, into: tn?.task?.id })} className="flex min-h-[3rem] w-full min-w-0 items-center gap-3 border-t border-line-2 px-5 text-left text-[0.9375rem] font-medium text-brand-700 transition hover:bg-brand-50/50 max-sm:px-4" data-left-add="touchups"><Plus className="h-4 w-4 shrink-0" />Add touch-ups</button>
  )
  const touches = (touchRow || touching) && (
    <React.Fragment key="touch">
      {bands && touchRow && <Band title="Touch-ups" n={A.length} right={<TouchStep job={job} r={touchRow} />} />}
      {A.map(line)}
      {addTouch}
    </React.Fragment>
  )
  const todos = (B.length > 0 || !touching) && (
    <React.Fragment key="todo">
      {bands && B.length > 0 && <Band title="To do" n={B.length} />}
      {B.map(line)}
      {canAdd && (B.length > 0 || !touchRow) && <AddTodoLine job={job} />}
    </React.Fragment>
  )
  return (
    <div className="flex min-w-0 flex-col">
    {/* (Dec 25) the same bar as every tab's: how many (the tab already says "To do"), and whose — everyone's, or one
        person's */}
    <PaperBar mark="data-left-head" lead={
      /* (Dec 25) whose, right beside how many — on a phone too (the way a page's filters sit on its left) */
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <BarSum n={n} one="to do" many="to do" none="Nothing to do" countMark="data-left-count" />
        {people.length > 1 && (
          <span data-left-who>
            <Filter<string> label="Whose" value={who} onChange={(v) => setWho(v)} allLabel="Everyone" icon={<UserRound />} options={people.map((k) => ({ key: k, label: k === me ? 'You' : PEOPLE[k as PersonKey]?.name || k }))} />
          </span>
        )}
      </span>
    } />
    <section data-whats-left className="overflow-hidden rounded-[0.875rem] border border-line bg-white [&_[data-left-rows]>*:first-child]:border-t-0">
      <div data-left-rows>
        {touching ? [touches, todos] : [todos, touches]}
        {!n && !canAdd && <div className="border-t border-line-2 px-5 py-6 text-center text-[0.9375rem] text-muted max-sm:px-4" data-left-none>{rows.length ? 'Nothing of theirs here.' : 'Nothing left to do right now.'}</div>}
        <DoneFold n={done.length} className="border-t border-line px-5 max-sm:px-4"><div className="[&>*]:bg-[#fcfbf9]">{done.map((r) => <JobLine key={r.key} r={r} pics={done.some((x) => x.media.length > 0)} />)}</div></DoneFold>
      </div>
    </section>
    </div>
  )
}
/** what the lines under it are, on the same light band as a room's name on a PO */
function Band({ title, n, right }: { title: string; n: number; right?: React.ReactNode }) {
  return (
    <div className="flex min-h-[2.75rem] items-center justify-between gap-3 border-t border-line bg-[#ebf2ed] px-5 py-1.5 max-sm:px-4" data-left-band={title}>
      <span className="shrink-0 text-[0.9375rem] font-semibold text-forest-800">{title}<span className="ml-2 font-normal tnum text-forest-500">{n}</span></span>
      {right}
    </div>
  )
}
/** the touch-ups' next step, on their band: whose turn it is, and the press that does it */
function TouchStep({ job, r }: { job: Job; r: LeftRow }) {
  const s = useStore(), tn = touchNext(s, job)
  if (!tn) return null
  const may = !['crew', 'client', 'accounting'].includes(s.role), late = r.late && r.when ? r.when : ''
  const word = tn.step === 'who' ? 'Pick who does them' : tn.step === 'book' ? 'Book the return visit' : tn.step === 'check' ? 'Check them' : ''
  const go = () => (tn.step === 'book' ? s.open({ t: 'assign', jobId: job.id, crew: tn.crew, start: tn.iso }) : r.open())
  return (
    <span className="flex min-w-0 items-center justify-end gap-2.5 text-right text-[0.875rem] leading-tight" data-left-touch-step={tn.step}>
      {late && <span className="font-medium text-bad-600 max-sm:hidden">{late}</span>}
      {word && may && <>
        {tn.who && tn.who !== meOf(s.role) && <span className="shrink-0" title={`${PEOPLE[tn.who]?.short}’s turn`}><Avatar who={tn.who} size={20} /></span>}
        <button type="button" onClick={go} className="min-h-9 min-w-0 rounded-md font-semibold text-brand-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-300" data-left-touch-go>{word}</button>
      </>}
    </span>
  )
}
/** one line, whatever it is: its words, its photo or video, who, when. A phone: who and when under its words */
function JobLine({ r, pics, on, onPick }: { r: Line; /** one of the lines has a picture: their place is kept, so what's after it lines up */ pics: boolean; on?: boolean; onPick?: () => void }) {
  const s = useStore()
  /* (Dec 29) a phone: it opens right here, no page over the list */
  const box = React.useRef<HTMLDivElement>(null), here = useHere(r.win, true), go = () => { if (here.press) { here.press(box.current); return } onPick?.(); r.open() }
  const drop = useDrop((f) => { if (r.punch) void addMedia(r.punch, f) }, { off: !r.punch || ['client', 'accounting', 'crew'].includes(s.role) })
  if (here.open) return <div className="border-t border-line-2 px-1" {...r.marks} data-left-open><HereWin w={r.win!} inJob /></div>
  const when = r.check ? 'To check' : r.hold ? 'On hold' : (r.when || '').replace(/^Was due /, ''), late = r.late && !r.done
  const whenCls = r.check ? 'font-medium text-brand-700' : r.hold ? 'font-medium text-warn-700' : late ? 'font-medium text-bad-600' : 'text-muted'
  const name = r.who && PEOPLE[r.who] ? (r.who === meOf(s.role) ? 'You' : PEOPLE[r.who].short) : ''
  return (
    <div ref={box} role="button" tabIndex={0} onClick={go} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) go() }} {...(r.punch ? drop.props : {})}
      className={cn('relative grid min-h-[3.5rem] w-full min-w-0 cursor-pointer items-center gap-x-4 border-t border-line-2 px-5 py-2 text-left transition row-hover focus-visible:outline-none max-sm:px-4',
        pics ? 'grid-cols-[minmax(0,1fr)_2.5rem_8.5rem_6rem] max-sm:grid-cols-[minmax(0,1fr)_2.75rem] max-sm:gap-x-3' : 'grid-cols-[minmax(0,1fr)_8.5rem_6rem] max-sm:grid-cols-[minmax(0,1fr)]',
        drop.over && 'bg-brand-50 ring-2 ring-inset ring-brand-400', on && '!bg-brand-50 before:absolute before:bottom-1.5 before:left-0 before:top-1.5 before:w-[3px] before:rounded-[3px] before:bg-brand-600')}
      {...r.marks} data-left-line={r.key} data-left-on={on ? '' : undefined} data-who={r.who}>
      <span className="min-w-0">
        <span className="flex min-w-0 items-baseline gap-2">
          {r.problem && !r.done && <span className="shrink-0 text-[0.8125rem] font-semibold text-bad-700" data-left-problem>Problem</span>}
          <span className={cn('min-w-0 break-words text-[0.9375rem] leading-[1.375rem]', r.quiet || r.done ? 'text-ink-2' : 'text-ink', r.bold && 'font-semibold')} data-left-what>{r.what}</span>
        </span>
        {(name || r.noOne || when) && (
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[0.8125rem] leading-[1.125rem] text-muted sm:hidden" data-left-under>
            {name && <><Avatar who={r.who!} size={16} /><span>{name}</span></>}{r.noOne && <span className="font-medium text-brand-700">Pick who</span>}
            {(name || r.noOne) && when && <span aria-hidden>·</span>}{when && <span className={cn('tnum', whenCls)}>{when}</span>}
          </span>
        )}
      </span>
      {pics && (r.media.length ? <Peek media={r.media} cap={r.cap} room={r.room} className="max-sm:h-11 max-sm:w-11" /> : <span aria-hidden />)}
      <span className="min-w-0 max-sm:hidden">{r.who ? <Whose who={r.who} /> : r.noOne ? <span className="text-[0.875rem] font-medium text-brand-700">Pick who</span> : null}</span>
      <span className={cn('whitespace-nowrap text-right text-[0.875rem] tnum max-sm:hidden', whenCls)} data-left-when>{when}</span>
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
