/* (Dec 28, Jacob, about the picture of Today: what's next on Cobblestone's green, the day's updates, then the list) The pieces
 * of Today that aren't a to-do line:
 *   NextCard   the one thing to do now, with its one button
 *   Updates    every job with people on it today: how far it is, who's there, Update. One tap each. Saved: off the list, and at
 *              its foot the day goes to David, all the jobs together
 *   SecHead    a part's name on the page, how many, and its one link
 * (Dec 30, 13:06, Jacob: "you divided the Today in 2 sections. I don't like this… You see Projects, Estimates. The pages are beautiful.
 * It's all symmetrical. Today, for whatever reason, wasn't") On a computer all of it is one table, the same as theirs: one card as wide,
 * the columns' names on top (Job, What, Who, When), the parts as bands in it, and every line in the same straight columns. A phone keeps
 * its parts one under the other */
import * as React from 'react'
import { Check, ChevronDown, MoreHorizontal, Video } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { Faces } from '@/tileos/components/ui/core'
import { Helper } from './helper'
import { useStore, type Store } from '@/tileos/store'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { TODAY, isoFromLabel, md } from '@/tileos/lib/today'
import { REAL } from '@/tileos/lib/save'
import { Menu, MenuItem, MenuSep } from '@/tileos/components/ui/overlay'
import { SortHead, sortRows, type Sort, type SortCol } from '@/tileos/components/ui/sort'
import { BAND, BAND_LABEL, BandCount, GROUP_STICKY, HEAD_ROW, STICKY_HEAD } from '@/tileos/components/ui/page'
import { FitLine } from '@/tileos/components/ui/fit'
import { daySentWords, dayRows, dayTo, sendsDay } from './dayjobs'
import { notForNow, notToday, offDay, roundJobs, stopDone, updatedToday } from './rounds'
import { openJobDay, useStopGo } from './stopgo'
import { canSetStatus, StatusItems } from './status'
import { workingOn } from './mytasks'

const stop = (e: React.SyntheticEvent) => e.stopPropagation()

/* ---------------- the table, on a computer ---------------- */
/** the lines are in the table (its columns, its bands), not in boxes of their own */
export const Sheet = React.createContext(false)
/* (Dec 31, 12:22, Jacob: "I want to be able to sort the today, let's say by job… like these little arrows") the same arrows as on
   every list, kept on this computer or phone. A phone has no column names: one Sort button beside the search */
export const TodayOrder = React.createContext<{ sort: Sort; toggle: (k: string) => void } | null>(null)
export const TODAY_COLS: SortCol[] = [{ k: 'job', label: 'Job' }, { k: 'what', label: 'What' }, { k: 'who', label: 'Who' }, { k: 'when', label: 'When', kind: 'date' }]
/** Job, What, Who, When: the first as wide as a project's name on Projects, the last as wide as its button. (Jan 1, 11:41, Jacob: "just show
 *  that the icons of each user") Who is their circles, nothing else */
export const SHEET_COLS = 'grid grid-cols-[minmax(0,1.3fr)_minmax(0,2.4fr)_3.375rem_8.25rem] items-center gap-x-5 px-5 max-xl:gap-x-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,3.7fr)_4.5rem_8.25rem]'
export const SHEET_ROW = 'group/row relative min-h-[3rem] border-t border-line-2 py-1 transition-colors focus-visible:outline-none'
export const SHEET_JOB = 'text-[0.9375rem] font-medium leading-tight text-ink'
/* (Dec 31, 12:28, Jacob: "when something is urgent, mark it like more visible") its whole line in a soft red, and a solid red tag before
   its words: the same on a phone, on a computer and under Next */
export const SHEET_HOT = 'bg-[#fdeeeb] hover:!bg-[#fbe4df] focus-visible:!bg-[#fbe4df]'
export const UrgentTag = () => <span className="inline-flex h-5 shrink-0 items-center self-center rounded-full bg-bad-600 px-2 text-[0.75rem] font-semibold leading-none text-white" data-urgent-tag>Urgent</span>
export const SHEET_WHO = 'min-w-0'
/** one card, the columns' names pinned on top of it */
export function TodaySheet({ children, attrs }: { children: React.ReactNode; attrs?: Record<string, string> }) {
  const o = React.useContext(TodayOrder)
  const th = (k: string, words: string, right?: boolean) => (o ? <SortHead k={k} sort={o.sort} onSort={o.toggle} right={right} kind={k === 'when' ? 'date' : 'text'}>{words}</SortHead> : words)
  return (
    <div className={cn(SEC_BOX, '[&_[data-band]]:bg-[#faf8f4]')} style={{ '--sheet-bg': 'var(--color-pure)' } as React.CSSProperties} data-today-sheet {...attrs}>
      <div className={cn(HEAD_ROW, SHEET_COLS, STICKY_HEAD)} data-list-head><span>{th('job', 'Job')}</span><span>{th('what', 'What')}</span><span className={SHEET_WHO}>{th('who', 'Who')}</span><span className="text-right">{th('when', 'When', true)}</span></div>
      <Sheet.Provider value={true}>{children}</Sheet.Provider>
    </div>
  )
}
/** a part's name in it: the same quiet band as a status on Estimates, with its links at its end */
export function SheetBand({ label, count, children, attrs, onFlip, open }: { label: React.ReactNode; count?: React.ReactNode; children?: React.ReactNode; attrs?: Record<string, string>; /** folded till it's tapped */ onFlip?: () => void; open?: boolean }) {
  const words = <><span className={BAND_LABEL} data-part-name>{label}</span>{count != null && (typeof count === 'number' ? <BandCount n={count} /> : <span className="shrink-0 text-[0.75rem] font-semibold leading-none tnum text-muted" data-band-count>{count}</span>)}</>
  if (onFlip) return <button type="button" onClick={onFlip} aria-expanded={open} className={cn(BAND, 'w-full px-5 text-left transition-colors hover:bg-wash-2')} data-band data-section-head data-fold-toggle {...attrs}>{words}<ChevronDown className={cn('h-4 w-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} /></button>
  return <div className={cn(BAND, 'px-5', GROUP_STICKY)} data-band data-section-head {...attrs}>{words}{children && <span className="ml-auto flex shrink-0 items-center">{children}</span>}</div>
}

/** a part of the page: its name, how many, and what can be done with all of it */
export function SecHead({ label, count, children, attrs }: { label: string; count?: React.ReactNode; children?: React.ReactNode; attrs?: Record<string, string> }) {
  if (React.useContext(Sheet)) return <SheetBand label={label} count={count} attrs={attrs}>{children}</SheetBand>
  return (
    <h2 className="flex min-h-9 items-center gap-2.5 max-sm:min-h-10" data-section-head {...attrs}>
      <span className="font-display text-[1.125rem] font-bold leading-6 tracking-[-0.01em] text-ink" data-part-name>{label}</span>
      {count != null && <span className="text-[0.9375rem] tnum text-muted" data-band-count>{count}</span>}
      {children && <span className="ml-auto flex shrink-0 items-center">{children}</span>}
    </h2>
  )
}
export const SEC_BOX = 'overflow-clip rounded-[0.875rem] border border-line bg-pure'
/** a part that's folded to its name until it's tapped (Later today, Done today): open or not is kept on this device */
export function SecFold({ label, count, open, onFlip, children, attrs }: { label: string; count?: React.ReactNode; open: boolean; onFlip: () => void; children: React.ReactNode; attrs?: Record<string, string> }) {
  if (React.useContext(Sheet)) return <section {...attrs}><SheetBand label={label} count={count} onFlip={onFlip} open={open} />{open && children}</section>
  return (
    <section {...attrs}>
      <button type="button" onClick={onFlip} aria-expanded={open} className="-mx-2 flex min-h-9 items-center gap-2.5 rounded-lg px-2 transition-colors hover:bg-black/[.04] max-sm:min-h-10" data-section-head data-fold-toggle>
        <span className="font-display text-[1.125rem] font-bold leading-6 tracking-[-0.01em] text-ink" data-part-name>{label}</span>
        {count != null && <span className="text-[0.9375rem] tnum text-muted" data-band-count>{count}</span>}
        <ChevronDown className={cn('h-[1.125rem] w-[1.125rem] shrink-0 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && <div className={cn(SEC_BOX, 'mt-1')}>{children}</div>}
    </section>
  )
}

/** a part that opens and closes, with its own links once it's open */
function FoldHead({ label, n, open, onFlip, children }: { label: string; n: number; open: boolean; onFlip: () => void; children?: React.ReactNode }) {
  const sheet = React.useContext(Sheet)
  const chev = <ChevronDown className={cn('shrink-0 text-muted transition-transform', sheet ? 'h-4 w-4' : 'h-[1.125rem] w-[1.125rem]', open && 'rotate-180')} />
  if (sheet) return (
    <div className={cn(BAND, 'px-5 transition-colors hover:bg-wash-2', open && GROUP_STICKY)} data-band data-section-head>
      <button type="button" onClick={onFlip} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-[inherit] self-stretch text-left outline-none" data-fold-toggle><span className={BAND_LABEL} data-part-name>{label}</span><BandCount n={n} />{chev}</button>
      {children && <span className="ml-auto flex shrink-0 items-center">{children}</span>}
    </div>
  )
  return (
    <h2 className="flex min-h-9 items-center max-sm:min-h-10" data-section-head>
      <button type="button" onClick={onFlip} aria-expanded={open} className="-mx-2 flex min-h-[inherit] min-w-0 items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-black/[.04]" data-fold-toggle>
        <span className="font-display text-[1.125rem] font-bold leading-6 tracking-[-0.01em] text-ink" data-part-name>{label}</span><span className="text-[0.9375rem] tnum text-muted" data-band-count>{n}</span>{chev}
      </button>
      {children && <span className="ml-auto flex shrink-0 items-center">{children}</span>}
    </h2>
  )
}

/* ---------------- what's next ---------------- */
/* (Dec 29, 9:27, Jacob: "it's going to be too much green, no? You have the sidebar green, and then a whole huge green") and
   (10:18, Jacob: "you want to go a little more AI look?") one slim card, not green: the helper says what's next, on a soft light with a
   thin line of its own colors around it. Its button is the blue of every main button */
const LOOK: React.CSSProperties = { background: 'linear-gradient(100deg, #eff3ff 0%, #f6f3ff 42%, #fcfbf8 100%) padding-box, linear-gradient(100deg, #7fa3f7 0%, #b3a0f2 45%, #a5d6c4 100%) border-box' }
const MAIN = '[&_:is(a,button)]:!inline-flex [&_:is(a,button)]:!h-10 [&_:is(a,button)]:!w-auto [&_:is(a,button)]:!max-w-none [&_:is(a,button)]:!min-w-[7.5rem] [&_:is(a,button)]:!items-center [&_:is(a,button)]:!justify-center [&_:is(a,button)]:!rounded-full [&_:is(a,button)]:!border-0 [&_:is(a,button)]:!bg-brand-600 [&_:is(a,button)]:!px-5 [&_:is(a,button)]:!text-[0.9375rem] [&_:is(a,button)]:!font-semibold [&_:is(a,button)]:!text-white [&_:is(a,button)]:!shadow-none [&_:is(a,button)]:!transition-colors [&_:is(a,button):hover]:!bg-brand-700 max-sm:[&_:is(a,button)]:!h-12 max-sm:[&_:is(a,button)]:!w-full'
/** what's next: the thing itself, where, and its one button. Tapped anywhere else, it opens */
export function NextCard({ why, problem, urgent, title, where, action, onClick, leaving, id, label = 'Next', done, here, ref }: { /** (Dec 29) a phone: open right here, under Next */ here?: React.ReactNode; ref?: React.Ref<HTMLDivElement>; /** nothing left */ done?: boolean; why?: string; problem?: boolean; urgent?: boolean; title: React.ReactNode; where?: string; action?: React.ReactNode; onClick?: () => void; leaving?: boolean; id?: string; label?: string }) {
  const said = <div className="text-[0.875rem] leading-5 text-ink-2" data-next-why><span className="font-semibold text-brand-700">{label}</span>{urgent && <span className="ml-2 inline-flex align-middle"><UrgentTag /></span>}{problem && <> · <span className="font-medium text-bad-600" data-row-problem-tag>Problem</span></>}{why && <>{urgent && !problem ? <span className="ml-2" /> : ' · '}<span data-today-why>{why}</span></>}</div>
  if (here) return <div data-todo data-todo-id={id} data-next-card data-todo-open className="rounded-[1rem] border border-transparent pt-3 shadow-[0_0.5rem_1.5rem_-1rem_rgba(74,102,200,.45)]" style={LOOK}><div className="px-3">{said}</div>{here}</div>
  return (
    <div ref={ref} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} data-todo data-todo-id={id} data-next-card
      onClick={onClick ? (e) => { if ((e.currentTarget as HTMLElement).contains(e.target as Node)) onClick() } : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onClick() } : undefined}
      className={cn('flex items-center gap-x-4 gap-y-3 rounded-[1rem] border border-transparent px-4 py-3 md:px-[1.1875rem] shadow-[0_0.5rem_1.5rem_-1rem_rgba(74,102,200,.45)] outline-none transition-shadow focus-visible:ring-[0.1875rem] focus-visible:ring-brand-200 max-sm:flex-wrap max-sm:gap-x-3 max-sm:px-3.5 max-sm:py-3.5', onClick && 'cursor-pointer hover:shadow-[0_0.625rem_1.75rem_-0.875rem_rgba(74,102,200,.6)]', leaving && 'row-out')} style={LOOK}>
      <Helper size={36} mood={done ? 'happy' : 'idle'} still className="max-sm:self-start" />
      <div className="min-w-0 flex-1">
        {said}
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="min-w-0 break-words text-[1.0625rem] font-semibold leading-snug text-ink max-sm:text-[1.125rem]" data-row-title data-next-title>{title}</span>
          {where && <span className="min-w-0 break-words text-[0.9375rem] leading-snug text-ink-2" data-row-where-words>{where}</span>}
        </div>
      </div>
      <div className={cn('shrink-0 max-sm:w-full', MAIN)} onClick={stop} data-todo-next>{action || (onClick && <button type="button" onClick={onClick} data-row-act="open">Open</button>)}</div>
    </div>
  )
}

/* ---------------- the day's updates ---------------- */
export type Stop = { job: Job; done: boolean; touch: number; /** a day before that was never sent */ missed?: string }
/** the jobs with an update to give today: the admin's visits, or the site manager's own jobs — and a day before that
 *  wasn't sent, first. What's in already is done: it's off the list, "1 sent" at its end */
export function stopsToday(s: Store, me: string, o: { rounds: boolean; daily: { jobId: string; missed?: string }[]; job?: string }): Stop[] {
  const jobs = new Map<string, Job>(), sent = new Set(o.daily.filter((d) => !d.missed).map((d) => d.jobId))
  if (o.rounds) roundJobs(s, me).forEach((j) => jobs.set(j.id, j))
  sent.forEach((id) => { if (s.jobs[id]) jobs.set(id, s.jobs[id]) })
  /* the site manager's that went out already today: counted at the end */
  if (o.daily.length) workingOn(s, TODAY).forEach((b) => { const j = s.jobs[b.jobId]; if (j && updatedToday(s, j)) jobs.set(j.id, j) })
  const here = (id: string) => !o.job || o.job === 'all' || o.job === id
  const out: Stop[] = [...jobs.values()].filter((j) => here(j.id)).map((job) => ({ job, done: sent.has(job.id) ? false : stopDone(s, job), touch: job.stage === 'punch' ? s.punch.filter((p) => p.jobId === job.id && p.status !== 'verified').length : 0 }))
  const late: Stop[] = o.daily.filter((d) => !!d.missed && !!s.jobs[d.jobId] && here(d.jobId)).map((d) => ({ job: s.jobs[d.jobId], done: false, touch: 0, missed: d.missed }))
  return [...late.sort((a, b) => a.missed!.localeCompare(b.missed!)), ...out.filter((x) => !x.done), ...out.filter((x) => x.done)]
}
/** (Dec 29, 9:27, Jacob: "one opens up the whole project by progress, and the other only opens up today's updates") its window,
 *  the same for every job: the day's update, sent or not. In touch-ups: its touch-ups */
export const openStop = (x: Stop) => openJobDay(x.job, x.missed)
/** (Dec 29) today's update of it, filmed and saved: what he said is still going in by itself, or couldn't */
const fillingOf = (s: Store, j: Job) => (s.diary[j.id] || []).find((e) => e.filling && (isoFromLabel(e.date) || TODAY) === TODAY)?.filling
/** its video isn't up yet: it goes by itself while Tile OS is open */
const goingUp = (s: Store, j: Job) => !!REAL.files && (s.diary[j.id] || []).some((e) => (isoFromLabel(e.date) || TODAY) === TODAY && e.rooms.some((r) => (r.media || []).some((m) => m.kind === 'video' && !m.fileId)))
const Spin = () => <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-forest-500 border-t-transparent" aria-hidden />
const whoThere = (s: Store, j: Job): PersonKey | undefined => {
  const c = j.onSite?.day === TODAY ? j.onSite : j.crewPlan?.day === TODAY ? j.crewPlan : undefined
  const b = s.bookings.find((x) => x.jobId === j.id && x.start <= TODAY && x.end >= TODAY)
  /* the list says nobody's there: nobody */
  const who = c ? (c.workers ? c.crew : '') : b?.crew || j.crew
  return who && PEOPLE[who] ? (who as PersonKey) : undefined
}
const HEAD_LINK = 'inline-flex h-9 items-center rounded-lg px-2 text-[0.9375rem] font-semibold text-brand-700 transition-colors hover:bg-black/[.04]'
const PILL = 'inline-flex h-9 w-[7rem] shrink-0 items-center justify-center rounded-full bg-wash-2 text-[0.875rem] font-semibold text-ink transition-colors hover:bg-wash-3 max-sm:h-10 max-sm:w-[6.25rem]'
/** the end of an update's line: its one button; or, once it's in, how that went */
function GoPill({ g }: { g: ReturnType<ReturnType<typeof useStopGo>> }) {
  return <button type="button" onClick={(e) => { stop(e); g.go() }} className={cn(PILL, g.kind === 'film' && 'gap-1.5')} data-update-go={g.kind}>{g.kind === 'film' && <Video className="h-4 w-4" />}{g.word}</button>
}
function DoneEnd({ job }: { job: Job }) {
  const s = useStore(), f = fillingOf(s, job)
  if (f) return <span className={cn('flex shrink-0 items-center gap-2 text-[0.875rem]', f.no ? 'font-medium text-warn-700' : 'text-muted')} data-update-filling={f.no ? 'no' : 'wait'}>{f.no ? 'Not filled in' : <><Spin />Filling in</>}</span>
  return goingUp(s, job) ? <span className="flex shrink-0 items-center gap-2 text-[0.875rem] tnum text-muted" data-update-up><Spin />Video going up</span> : <Check className="h-4 w-4 shrink-0 text-ok-600" strokeWidth={2.6} aria-label="Saved" />
}
/** (Dec 29, 9:24, Jacob: "5:30 Mark is under today for daily updates, but we're not doing anything. I need to be able to remove it") off
 *  for today, or until the crew is back. (Dec 31, 12:23) And where the job is up to: at its touch-ups, finished or on hold, it doesn't
 *  come up again. In the table: next to the button, when the line is pointed at (a tablet: always) */
function TakeOff({ job, missed, sheet }: { job: Job; missed?: string; sheet: boolean }) {
  const role = useStore((s) => s.role)
  return (
    <span className={sheet ? 'absolute right-[7.25rem] top-1/2 -translate-y-1/2 opacity-0 transition-opacity focus-within:opacity-100 group-hover/row:opacity-100 has-[[data-state=open]]:opacity-100 [@media(hover:none)]:opacity-100' : '-ml-2 -mr-2 shrink-0 max-sm:-ml-1.5'} onClick={stop}>
      <Menu align="end" width={260} trigger={<button type="button" aria-label={`Take ${job.name} off`} title="Take it off" className="inline-flex h-9 w-9 items-center justify-center rounded-full text-faint transition-colors hover:bg-black/[.05] hover:text-ink max-sm:h-10 max-sm:w-10" data-update-more><MoreHorizontal className="h-[1.125rem] w-[1.125rem]" /></button>}>
        <MenuItem onSelect={() => notToday(job.id, missed)} data-update-off>{missed ? 'Nobody was there' : 'Nobody there today'}</MenuItem>
        {canSetStatus(role, job) ? <><MenuSep /><StatusItems job={job} after={(to) => { if (to === 'hold' || to === 'done') offDay(job.id) }} /></> : <MenuItem onSelect={() => notForNow(job.id)} data-update-hold>Not until we’re back</MenuItem>}
      </Menu>
    </span>
  )
}
/** there's something to show: an update to give, one that's in, or a day to put together */
export const hasUpdates = (s: Store, stops: Stop[], o: { pick: boolean; own: boolean }) => o.pick || stops.some((x) => !x.done) || (o.own && sendsDay(s) && dayRows(s).length > 0)
const SHOWN = 'tileos-updates-shown'
export function Updates({ stops, pick, remind, asked, folds }: { stops: Stop[]; /** the one who walks the jobs: he checks which, and the way there */ pick: boolean; /** someone else's Today */ remind?: { name: string; go: () => void }; /** what's next is sending them already: no second button for it */ asked?: boolean; /** (Dec 31, 12:28, Jacob: "should we collapse that list or should we keep it open?") his: one line till it's tapped, and how he left it is kept here. Whoever sends them: always open */ folds?: boolean }) {
  const s = useStore(), sheet = React.useContext(Sheet), order = React.useContext(TodayOrder)
  const goOf = useStopGo()
  const [open, setOpen] = React.useState(false)
  const [shown, setShown] = React.useState(() => { try { return localStorage.getItem(SHOWN) === '1' } catch { return false } })
  const flip = () => { setShown(!shown); try { localStorage.setItem(SHOWN, shown ? '0' : '1') } catch { /* this visit only */ } }
  const mine = !remind && sendsDay(s), days = mine ? dayRows(s) : [], wait = days.filter((r) => !r.sent).length
  const left = sortRows(stops.filter((x) => !x.done), order?.sort || null, { job: (x) => x.job.name, what: (x) => (x.touch || x.job.stage === 'punch' ? 1000 + x.touch : Math.round(x.job.pct ?? 0)), who: (x) => { const k = whoThere(s, x.job); return k ? PEOPLE[k].short : '' }, when: (x) => x.missed || TODAY }), in1 = stops.filter((x) => x.done)
  /* saved from its own project, not on today's route: here too */
  const sent = [...in1, ...days.filter((r) => !stops.some((x) => x.job.id === r.job.id && !x.missed)).map((r): Stop => ({ job: r.job, done: true, touch: 0 }))]
  if (!hasUpdates(s, stops, { pick, own: !remind })) return null
  const link = cn(HEAD_LINK, sheet && 'h-8 text-[0.875rem]'), folding = !!folds && left.length > 0, shut = folding && !shown
  const links = <>{pick && <button type="button" onClick={() => s.open({ t: 'pickday' })} className={cn(link, !left.length && '-mr-2')} data-updates-add>Add jobs</button>}{pick && left.length > 0 && <button type="button" onClick={() => s.open({ t: 'rounds' })} className={cn(link, '-mr-2')} data-updates-route>Route</button>}{remind && <button type="button" onClick={remind.go} className={cn(link, '-mr-2')} data-updates-remind>Remind {remind.name}</button>}</>
  const row = (x: Stop, i: number) => {
    const { job, done, touch, missed } = x
    const pct = Math.max(0, Math.min(100, Math.round(job.pct ?? 0))), who = missed ? undefined : whoThere(s, job)
    const far = missed ? <span className="text-[0.875rem] font-medium text-bad-600" data-update-missed={missed}>{md(missed)}, not sent</span>
      : touch || job.stage === 'punch' ? <span className="text-[0.875rem] text-muted">{touch ? `${touch} ${touch === 1 ? 'touch-up' : 'touch-ups'}` : 'Touch-ups'}</span> : (
        <span className="flex items-center gap-3 text-[0.875rem] tnum text-muted max-sm:gap-2"><span className="h-[0.3125rem] w-[6.5rem] shrink-0 overflow-hidden rounded-full bg-wash-3 max-sm:w-[3.25rem]" aria-hidden><span className="block h-full rounded-full bg-forest-500" style={{ width: `${pct}%` }} /></span><span className="w-9 shrink-0 max-sm:w-auto">{pct}%</span></span>
      )
    const end = done ? <DoneEnd job={job} /> : <GoPill g={goOf(job, missed)} />, dots = !done && !remind && <TakeOff job={job} missed={missed} sheet={sheet} />
    if (sheet) return (
      <div key={`${job.id}:${missed || ''}`} role="button" tabIndex={0} onClick={() => openStop(x)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) openStop(x) }} data-update-row={job.id} data-update-done={done ? '1' : '0'}
        className={cn(SHEET_COLS, SHEET_ROW, 'row-hover cursor-pointer focus-visible:bg-wash')}>
        <FitLine text={job.name} className={SHEET_JOB} />
        <span className="flex min-w-0 items-center gap-4" data-update-far>{far}</span>
        <span className={cn(SHEET_WHO, 'flex items-center')} data-update-who>{who && <Faces who={[who]} />}</span>
        <span className="relative flex min-w-0 items-center justify-end">{dots}{end}</span>
      </div>
    )
    return (
      <div key={`${job.id}:${missed || ''}`} role="button" tabIndex={0} onClick={() => openStop(x)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) openStop(x) }} data-update-row={job.id} data-update-done={done ? '1' : '0'}
        className="@container/line row-hover relative flex min-h-[3.25rem] cursor-pointer items-center gap-4 px-4 py-2 outline-none focus-visible:bg-wash max-sm:gap-3 max-sm:py-3">
        {i > 0 && <span className="pointer-events-none absolute left-4 right-0 top-0 h-px bg-line-2" aria-hidden />}
        {/* a computer: the name, how far, who, in the same straight columns as the list under it. A phone: how far and
            who under the name */}
        <div className="grid min-w-0 flex-1 items-center gap-x-4 gap-y-1.5 sm:grid-cols-[10.5rem_12rem_minmax(0,1fr)] sm:@max-[52rem]/line:grid-cols-[10rem_9.5rem_minmax(0,1fr)] sm:@max-[52rem]/line:gap-x-3">
          <FitLine text={job.name} className="text-[0.9375rem] leading-tight text-ink max-sm:font-medium" />
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 sm:contents">{far}{who && <span className="inline-flex items-center" data-update-who><Faces who={[who]} size={22} /></span>}</div>
        </div>
        {end}
        {dots}
      </div>
    )
  }
  return (
    <section data-updates={`${sent.length}/${stops.length}`} data-updates-shut={shut ? '1' : undefined}>
      {folding ? <FoldHead label="Daily updates" n={left.length} open={shown} onFlip={flip}>{shown && links}</FoldHead> : <SecHead label="Daily updates" count={left.length || undefined}>{links}</SecHead>}
      {!shut && <div className={sheet ? undefined : cn(SEC_BOX, 'mt-1')}>
        {left.map(row)}
        {/* (Dec 29, 11:14, Jacob: "I want to send at the end of the day all the jobs I visited") what's in, on one line: saved, or
            sent and how far it got; and the one button that sends them all */}
        {sent.length > 0 && (
          <div className={cn('flex items-center gap-4', sheet ? 'min-h-[3rem] pr-5' : 'min-h-[3.25rem] pr-4', (left.length > 0 || sheet) && 'border-t border-line-2')} data-day-line={wait ? 'waits' : 'sent'}>
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={cn('flex min-w-0 flex-1 items-center gap-2.5 text-left text-[0.9375rem] text-ink-2 outline-none focus-visible:bg-wash', sheet ? 'min-h-[3rem] py-1 pl-5' : 'min-h-[3.25rem] py-2 pl-4')} data-day-fold>
              {sent.some((x) => { const f = fillingOf(s, x.job); return (!!f && !f.no) || goingUp(s, x.job) }) ? <Spin /> : <Check className="h-4 w-4 shrink-0 text-ok-600" strokeWidth={2.6} />}
              <span className="min-w-0 tnum leading-snug" data-day-words>{!wait ? (mine && daySentWords(s)) || `${sent.length} saved` : days.length > wait ? `${wait} saved, ${days.length - wait} sent` : `${wait} saved`}</span>
              <ChevronDown className={cn('h-4 w-4 shrink-0 text-faint transition-transform', open && 'rotate-180')} />
            </button>
            {wait > 0 && !asked ? <button type="button" onClick={() => s.open({ t: 'sendday' })} className={cn(PILL, 'max-sm:w-auto max-sm:px-3.5', left.length > 0 && !sheet && 'sm:mr-9')} data-day-go>Send to {dayTo(s).name}</button>
              : mine && !wait && days.length > 0 && <button type="button" onClick={() => s.open({ t: 'sendday' })} className={cn(HEAD_LINK, '-mr-2 shrink-0')} data-day-see>See it</button>}
          </div>
        )}
        {open && sent.map((x) => row(x, 1))}
        {!left.length && !sent.length && <button type="button" onClick={() => s.open({ t: 'pickday' })} className={cn('row-hover flex w-full items-center text-left text-[0.9375rem] text-muted', sheet ? 'min-h-[3rem] border-t border-line-2 px-5 py-1' : 'min-h-[3.25rem] px-4 py-2')} data-updates-none>No jobs on today’s list yet. Check the ones you’re going to.</button>}
      </div>}
    </section>
  )
}
