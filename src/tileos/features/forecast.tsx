/* (Dec 31, 12:48, Jacob: "why this calendar so small… make this even simpler, clean. This should be my forecast kind of schedule of upcoming
 * jobs") The Schedule's first view: what's ahead, the whole width of the screen, a line a job: what's coming, by the day it starts; what's going
 * on, the soonest to end first; then on hold, and the ones with no date yet, one line each till they're opened.
 * (Jan 1, 11:48: "it's still too much… it's too much for the eye") Each line: the job, his circle, when in words, and one thin bar. No color for
 * each installer, no words in the bars, no boxes, nothing that fades.
 * When nobody said the day a job ends, "About Jan 22" is its pace; no pace to go by: "No end date", and its bar stops today. */
import * as React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useStore, addHist, meOf, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { DateField, Menu, MenuItem, MenuLabel, Pop, Tip } from '@/tileos/components/ui/overlay'
import { Group, HEAD_ROW, STICKY_HEAD } from '@/tileos/components/ui/page'
import { FitLine } from '@/tileos/components/ui/fit'
import { SortHead, sortRows, useSort } from '@/tileos/components/ui/sort'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { CREWS, PEOPLE, PRICING_STAGES, type Job, type PersonKey } from '@/tileos/data/model'
import type { Booking } from '@/tileos/data/work'
import { TODAY, addDays, daysBetween, dow, isoFromLabel, keptLabel, md, workday } from '@/tileos/lib/today'
import { isOff } from './active'
import { addBusinessDays, confirmCrewFor } from './flows'
import { syncInstaller } from './flows2'
import { oneCrew } from './crewlook'
import { installerOf } from './upcoming'

/* ---------------- what's ahead ---------------- */
export type Plan = {
  id: string; job: Job; crew?: PersonKey; kind: 'going' | 'coming' | 'hold' | 'none'
  start?: string; end?: string
  /** nobody said when it ends: this is about when, at the pace it's going */ about?: boolean
  /** it's going, and nobody said since when: drawn from this week on, never written as its day */ guess?: boolean
  /** on the calendar, and he hasn't said yes */ pending?: boolean
  /** the day it was to start, or to end, went by */ late?: string
  /** a visit back for the touch-ups, a repair */ what?: string
}
const NOT_STARTED = ['awarded', 'setup', 'verification', 'ready', 'scheduled']
export const mondayOf = (iso: string) => addDays(iso, -((dow(iso) + 6) % 7))
const workDays = (a: string, b: string) => { let n = 0; for (let d = a; d <= b; d = addDays(d, 1)) if (dow(d) !== 0 && dow(d) !== 6) n++; return n }
const onDay = (label?: string) => (label ? isoFromLabel(label.replace(/^[A-Z][a-z]{2},\s*/, '')) || isoFromLabel(label) : undefined)
/** the day it started, as far as anybody said */
function startedOn(s: Store, j: Job): string | undefined {
  const b = s.bookings.filter((x) => x.jobId === j.id && x.label !== 'Return visit').map((x) => x.start).sort()[0]
  return [b, onDay(j.dates?.start), onDay(j.stageDates?.installation)].filter((x): x is string => !!x && x <= TODAY).sort()[0]
}
/** about when it ends at the pace it's going: the work days it took so far, and how much of it is in. Too early, or too far off, to say: none */
export function paceEnd(s: Store, j: Job): string | undefined {
  const pct = Math.round(j.pct ?? 0), from = startedOn(s, j)
  if (j.stage !== 'installation' || pct < 10 || pct >= 100 || !from) return undefined
  const days = workDays(from, TODAY)
  if (days < 3) return undefined
  const left = Math.ceil((days * (100 - pct)) / pct)
  return left > 65 ? undefined : addBusinessDays(workday(addDays(TODAY, 1)), Math.max(1, left))
}
/** every job that's going, coming, on hold or waiting for a date, once. The estimates and what's finished aren't on it; a job at its
 *  touch-ups, or a repair, only with a day booked */
export function plansOf(s: Store): Plan[] {
  const one = oneCrew(s), out: Plan[] = []
  Object.values(s.jobs).filter((j) => !j.lostReason && !PRICING_STAGES.includes(j.stage)).forEach((j) => {
    const books = s.bookings.filter((b) => b.jobId === j.id).sort((a, b) => a.start.localeCompare(b.start)), ahead = books.filter((b) => b.end >= TODAY)
    const visit = isVisit(j), going = j.stage === 'installation' && !visit, before = NOT_STARTED.includes(j.stage) && !visit
    const crew0 = (ahead[0]?.crew as PersonKey) || installerOf(s, j) || (j.crew as PersonKey | undefined), crew = crew0 && PEOPLE[crew0] ? one(crew0) : undefined
    const said = onDay(j.dates?.finish), base = { id: j.id, job: j, crew }
    if (visit) { if (ahead.length && !['complete', 'closeout'].includes(j.stage)) out.push({ ...base, kind: j.hold ? 'hold' : 'coming', start: ahead[0].start, end: ahead[0].end, pending: ahead[0].status === 'pending', what: j.kind === 'repair' ? 'Repair' : 'Touch-ups' }); return }
    if (!going && !before) return
    if (going) {
      const on = startedOn(s, j), from = on || mondayOf(TODAY), last = ahead.filter((b) => b.label !== 'Return visit').at(-1)?.end, sure = said && said >= TODAY ? said : last, pace = sure || j.hold ? undefined : paceEnd(s, j)
      out.push({ ...base, kind: j.hold ? 'hold' : 'going', start: from, guess: !on || undefined, end: sure || pace, about: !sure && !!pace, late: !sure && said && said < TODAY ? said : undefined })
      return
    }
    const b = ahead.find((x) => x.label !== 'Return visit'), want = b?.start || s.prep[j.id]?.targetISO
    if (!want) { out.push({ ...base, kind: j.hold ? 'hold' : 'none' }); return }
    const start = want < TODAY ? TODAY : want, days = s.ready.find((r) => r.jobId === j.id)?.days
    const end = said && said >= start ? said : b ? (b.end >= start ? b.end : undefined) : days ? addBusinessDays(workday(start), days) : undefined
    out.push({ ...base, kind: j.hold ? 'hold' : 'coming', start, end, about: !!end && end !== said && !b, pending: b?.status === 'pending', late: want < TODAY ? want : undefined })
  })
  return out
}
/** the same, for a page: worked out again only when something it reads changed */
export function usePlans(): Plan[] {
  const s = useStore()
  return React.useMemo(() => plansOf(s), [s.jobs, s.bookings, s.prep, s.ready, s.inactive, s.team]) // eslint-disable-line react-hooks/exhaustive-deps
}
/** the lines of a part, in the order they come */
const RANK: Record<Plan['kind'], (a: Plan, b: Plan) => number> = {
  going: (a, b) => (a.end || '9999').localeCompare(b.end || '9999') || byName(a, b), coming: (a, b) => (a.start || '').localeCompare(b.start || '') || (a.end || '9999').localeCompare(b.end || '9999') || byName(a, b), hold: (a, b) => byName(a, b), none: (a, b) => byName(a, b),
}
const NUM = new Intl.Collator('en', { numeric: true, sensitivity: 'base' }), byName = (a: Plan, b: Plan) => NUM.compare(a.job.name, b.job.name)

/* ---------------- changing it ---------------- */
export const canPlan = (s: Pick<Store, 'role'>) => ['owner', 'pm', 'office', 'site'].includes(s.role)
/** "Starts Jan 4" in the middle of a sentence; a month keeps its capital */
const low = (x: string) => x.replace(/^(Starts|Ends|Touch-ups|Repair|Not)\b/, (w) => w.toLowerCase())
/** its dates in words: "Jan 4 – 15", "Starts Jan 4", "Ends Jan 15" */
export function daysWords(start?: string, end?: string): string {
  if (start && end) return start === end ? md(start) : `${md(start)} – ${start.slice(0, 7) === end.slice(0, 7) ? Number(end.slice(8)) : md(end)}`
  return start ? `Starts ${md(start)}` : end ? `Ends ${md(end)}` : ''
}
/** a visit back for the touch-ups, a repair: only that day on the calendar is its plan, never the job's own dates or its installer */
const isVisit = (j: Job) => j.stage === 'punch' || j.kind === 'repair'
/** its installer and its dates, put where the whole app reads them: the plan, the job, and his days on the calendar */
export function savePlan(jobId: string, p: { crew?: PersonKey; start?: string | null; end?: string | null }) {
  const st = useStore.getState(), j0 = st.jobs[jobId]
  if (!j0) return
  st.commit((s) => {
    const j = s.jobs[jobId], visit = isVisit(j), going = !visit && !NOT_STARTED.includes(j.stage), said: string[] = []
    const b = s.bookings.filter((x) => x.jobId === jobId && x.end >= TODAY && (visit || x.label !== 'Return visit')).sort((a, c) => a.start.localeCompare(c.start))[0] as Booking | undefined
    /* his days there: moved, as long as they were; or to the day picked */
    if (b && p.start) { const len = workDays(b.start, b.end); b.start = p.start; if (!p.end) b.end = b.end < p.start || visit ? addBusinessDays(workday(p.start), Math.max(1, len)) : b.end }
    if (b && p.end) b.end = p.end
    if (visit) {
      if (b && p.crew) b.crew = p.crew
      if (b && p.start === null) s.bookings = s.bookings.filter((x) => x !== b && x.id !== b.id)
    } else {
      const prep = (s.prep[jobId] = { ...(s.prep[jobId] || {}) }) as NonNullable<Store['prep'][string]>, dates = { ...(j.dates || {}) } as Record<string, string>
      if (p.crew && p.crew !== installerOf(s, j)) { prep.installer = p.crew; if (!going) prep.confirmed = 'no'; syncInstaller(s, jobId, p.crew) }
      if (p.start !== undefined && going) { if (p.start) dates.start = keptLabel(p.start); else delete dates.start }
      if (p.start && !going) { prep.targetISO = p.start; prep.target = keptLabel(p.start); j.keyDate = { label: 'Starts', value: keptLabel(p.start) } }
      /* no start any more: nothing of it is left on the calendar */
      if (p.start === null && !going) { delete prep.targetISO; prep.target = 'TBD'; s.bookings = s.bookings.filter((x) => !(x.jobId === jobId && x.end >= TODAY && x.label !== 'Return visit')); if (j.stage === 'scheduled') j.stage = 'ready' }
      if (p.end) dates.finish = keptLabel(p.end); else if (p.end === null) delete dates.finish
      j.dates = dates as unknown as Job['dates']
    }
    if (p.start !== undefined || p.end !== undefined) said.push(daysWords(p.start || undefined, p.end || undefined) || (p.start === null ? 'No date' : 'No end date'))
    if (p.crew) said.push(PEOPLE[p.crew]?.name || '')
    if (said.length) addHist(s, jobId, { who: meOf(s.role), kind: 'schedule', title: `${visit ? 'Visit' : 'Schedule'} · ${said.filter(Boolean).join(', ')}` })
  }, p.start === null ? `${j0.name}: no date` : p.crew && p.start === undefined && p.end === undefined ? `${PEOPLE[p.crew]?.short} is on ${j0.name}` : `${j0.name}: ${low(daysWords(p.start || undefined, p.end || undefined) || 'no end date')}`)
}

/** what an installer is on now, or in the next two weeks */
const hisNow = (plans: Plan[], c: PersonKey, but?: string) => plans.filter((p) => p.crew === c && p.id !== but && (p.kind === 'going' || (p.kind === 'coming' && p.start && p.start <= addDays(TODAY, 14))))
/** who can be picked, each once: the free ones first, then who's on the fewest */
function crewsToPick(s: Store, plans: Plan[], but?: string): PersonKey[] {
  const one = oneCrew(s), n = (c: PersonKey) => hisNow(plans, c, but).length
  return Array.from(new Set(CREWS.filter((c) => PEOPLE[c] && !isOff(s, 'crew', c)).map((c) => one(c)!))).sort((a, b) => n(a) - n(b) || PEOPLE[a].short.localeCompare(PEOPLE[b].short))
}
/** until when each installer is on something: said beside his name when one is picked */
function freeWords(plans: Plan[]): (c: PersonKey, but?: string) => string {
  return (c, but) => {
    const his = hisNow(plans, c, but)
    if (!his.length) return 'Free'
    const ends = his.map((p) => p.end), last = ends.every(Boolean) ? (ends as string[]).sort().at(-1)! : ''
    return `On ${his.length === 1 ? his[0].job.name : `${his.length} jobs`}${last ? ` until ${md(last)}` : ''}`
  }
}

/* ---------------- its installer and its dates, over its bar (a phone: from the bottom) ---------------- */
export function DatesPop({ p, plans, trigger, open, onOpenChange }: { p: Plan; plans: Plan[]; trigger: React.ReactElement; open: boolean; onOpenChange: (o: boolean) => void }) {
  return <Pop open={open} onOpenChange={onOpenChange} sheet width={372} align="start" trigger={trigger}>{open && <DatesForm p={p} plans={plans} close={() => onOpenChange(false)} />}</Pop>
}
function DatesForm({ p, plans, close }: { p: Plan; plans: Plan[]; close: () => void }) {
  const s = useStore(), going = p.kind === 'going' || (p.kind === 'hold' && !NOT_STARTED.includes(p.job.stage)), free = freeWords(plans)
  /* only what somebody said is in the boxes: never a day that was worked out */
  const was = { start: p.guess ? '' : p.late && !going ? p.late : p.start || '', end: p.about ? '' : p.end || '' }
  const [crew, setCrew] = React.useState<PersonKey | ''>(p.crew || ''), [start, setStart] = React.useState(was.start), [end, setEnd] = React.useState(was.end)
  const pace = going && !end ? paceEnd(s, p.job) : undefined
  const crews = crewsToPick(s, plans, p.id), changed = crew !== (p.crew || '') || start !== was.start || end !== was.end, wrong = !!start && !!end && end < start
  const save = () => { savePlan(p.id, { ...(crew && crew !== p.crew ? { crew } : {}), ...(start !== was.start ? { start: start || null } : {}), ...(end !== was.end ? { end: end || null } : {}) }); close() }
  const row = (name: string, el: React.ReactNode) => <div className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-3"><span className="text-[0.875rem] text-muted">{name}</span><span className="min-w-0">{el}</span></div>
  return (
    <div className="flex flex-col gap-3 p-1.5 max-sm:px-5 max-sm:pb-6 max-sm:pt-4" data-plan-form={p.id}>
      <button type="button" onClick={() => { close(); s.open({ t: 'job', id: p.id }) }} className="group flex min-w-0 items-center gap-1 self-start text-left text-[1.0625rem] font-semibold leading-snug text-ink hover:underline" data-plan-job><span className="min-w-0 break-words">{p.job.name}</span><ChevronRight className="h-4 w-4 shrink-0 text-faint" /></button>
      {row('Installer', <SearchSelect label="Installer" value={crew} onChange={(k) => setCrew(k as PersonKey)} placeholder="Pick one" width={320} search={crews.length > 8} options={crews.map((c) => ({ key: c, label: PEOPLE[c].name, hint: free(c, p.id), lead: <Avatar who={c} size={22} /> }))} />)}
      {row(going ? 'Started' : 'Starts', <DateField label={going ? 'The day it started' : 'The day it starts'} value={start || undefined} onChange={(d) => { setStart(d); if (end && end < d) setEnd('') }} onClear={() => { setStart(''); if (!going) setEnd('') }} data-plan-start="" />)}
      {row('Ends', <DateField label="The day it ends" value={end || undefined} onChange={setEnd} onClear={() => setEnd('')} placeholder="No end date" data-plan-end="" />)}
      {pace && <button type="button" onClick={() => setEnd(pace)} className="ml-[5.75rem] self-start text-left text-[0.875rem] font-semibold text-brand-700 hover:underline" data-plan-pace>About {md(pace)}, at this pace. Use it</button>}
      {wrong && <div className="ml-[5.75rem] text-[0.875rem] font-medium text-bad-600">It ends before it starts</div>}
      {p.pending && !changed && <div className="ml-[5.75rem] text-[0.875rem] text-muted" data-plan-pending>{p.crew ? PEOPLE[p.crew].short : 'He'} hasn’t confirmed. <button type="button" onClick={() => { confirmCrewFor(p.id); close() }} className="font-semibold text-brand-700 hover:underline" data-plan-confirm>He did</button></div>}
      <Button variant="primary" className="mt-1 h-11 w-full" disabled={!changed || wrong} onClick={save} data-plan-save>Save</Button>
    </div>
  )
}

/* ---------------- the installer, on its line: his circle ---------------- */
function CrewCell({ p, plans }: { p: Plan; plans: Plan[] }) {
  const s = useStore(), can = canPlan(s), free = freeWords(plans)
  const face = p.crew ? <Avatar who={p.crew} size={26} /> : <NoFace />
  if (!can) return <Tip label={p.crew ? PEOPLE[p.crew].name : 'No installer yet'}><span className="flex">{face}</span></Tip>
  const crews = crewsToPick(s, plans, p.id)
  return (
    <Menu align="start" width={260} trigger={<button type="button" title={p.crew ? PEOPLE[p.crew].name : 'Pick the installer'} aria-label={`Installer · ${p.job.name}`} className="-m-1 flex rounded-full p-1 outline-none transition-colors hover:bg-[rgba(28,27,24,.07)] focus-visible:ring-2 focus-visible:ring-brand-300" data-plan-crew={p.crew || ''}>{face}</button>}>
      <MenuLabel>Installer</MenuLabel>
      {crews.map((c) => <MenuItem key={c} icon={<Avatar who={c} size={20} />} checked={c === p.crew} hint={free(c, p.id)} onSelect={() => c !== p.crew && savePlan(p.id, { crew: c })} data-plan-crew-pick={c}>{PEOPLE[c].name}</MenuItem>)}
    </Menu>
  )
}
/** nobody on it yet: an empty circle */
const NoFace = () => <span className="shrink-0 rounded-full border border-dashed border-[#b9b2a6]" style={{ width: 26, height: 26 }} aria-hidden />

/* ================= a computer: a line a job, and its days on one line of time =================
 * (Jan 1, 11:48, Jacob: "the schedule I see you made, but it's still too much. You look at it, it's too much for the eye") One green and nothing
 * else: what's coming is the dark one, what's going on the light one. The words are in their own column, never in the bars; the bars are thin,
 * with only the months marked and today. What's coming is on top; on hold, and the ones with no date, are one line each till they're opened */
const COLS = 'grid grid-cols-[clamp(10.5rem,20%,21rem)_1.75rem_10.25rem_minmax(0,1fr)] items-center gap-x-4 pl-5'
type Scale = { from: string; to: string; days: number; w: number; nowAt: number; months: { iso: string; at: number; wide: number }[] }
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export function Forecast({ from, onWeeks }: { from: string; onWeeks: (n: number) => void }) {
  const s = useStore(), box = React.useRef<HTMLDivElement>(null), sorter = useSort('schedule'), can = canPlan(s)
  const [w, setW] = React.useState(0), [shown, setShown] = React.useState<Record<string, boolean>>({})
  React.useLayoutEffect(() => { const el = box.current; if (!el) return; const f = () => setW(el.clientWidth); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect() }, [])
  const rem = typeof window === 'undefined' ? 15 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 15
  /* as many weeks as there's room for: a month on a small screen, a quarter ahead on a big one */
  const weeks = Math.max(4, Math.min(13, Math.floor(w / (5.5 * rem)) || 8)), days = weeks * 7, to = addDays(from, days - 1)
  React.useEffect(() => { if (w) onWeeks(weeks) }, [w, weeks, onWeeks])
  const plans = usePlans(), cols = Array.from({ length: weeks }, (_, i) => addDays(from, i * 7))
  const firsts = [from, ...Array.from({ length: days - 1 }, (_, i) => addDays(from, i + 1)).filter((d) => d.endsWith('-01'))]
  const months = firsts.map((iso, i) => { const at = (daysBetween(from, iso) / days) * 100, next = firsts[i + 1] ? (daysBetween(from, firsts[i + 1]) / days) * 100 : 100; return { iso, at, wide: ((next - at) / 100) * w } })
  const scale: Scale = { from, to, days, w, nowAt: TODAY >= from && TODAY <= to ? ((daysBetween(from, TODAY) + 0.5) / days) * 100 : -1, months }
  const listOf = (kind: Plan['kind']) => sortRows(plans.filter((p) => p.kind === kind).sort(RANK[kind]), sorter.sort, { job: (p) => p.job.name, crew: (p) => (p.crew ? PEOPLE[p.crew].short : '') })
  return (
    <section className="min-w-0 overflow-clip rounded-[0.875rem] border border-line bg-pure" style={{ '--sheet-bg': 'var(--color-pure)' } as React.CSSProperties} data-forecast={weeks} data-forecast-from={from}>
      <div className={cn(COLS, HEAD_ROW, STICKY_HEAD, '!h-14')} data-list-head>
        <span><SortHead k="job" sort={sorter.sort} onSort={sorter.toggle}>Job</SortHead></span>
        <span className="-mr-3"><SortHead k="crew" sort={sorter.sort} onSort={sorter.toggle}>Who</SortHead></span>
        <span>When</span>
        {/* the months, and under them each week's Monday */}
        <div ref={box} className="relative h-full leading-none">
          {months.map((m) => m.wide > 2.2 * rem && <span key={m.iso} className="absolute top-[0.875rem] whitespace-nowrap text-[0.875rem] font-semibold text-ink" style={{ left: `${m.at}%` }} data-month={m.iso}>{m.wide > 6 * rem ? MONTH[Number(m.iso.slice(5, 7)) - 1] : MONTH[Number(m.iso.slice(5, 7)) - 1].slice(0, 3)}</span>)}
          {cols.map((a) => { const now = TODAY >= a && TODAY <= addDays(a, 6); return <span key={a} className={cn('absolute bottom-[0.75rem] text-[0.8125rem] tnum', now ? 'font-semibold text-forest-700' : 'font-normal text-muted')} style={{ left: `${(daysBetween(from, a) / days) * 100}%` }} data-week={a} data-now={now || undefined}>{Number(a.slice(8))}</span> })}
        </div>
      </div>
      {(['coming', 'going'] as const).map((kind) => { const list = listOf(kind); return list.length > 0 && (
        <div key={kind} data-plan-part={kind}>
          <Group label={PART[kind]} count={list.length} />
          {list.map((p) => <PlanRow key={p.id} p={p} plans={plans} scale={scale} />)}
        </div>
      ) })}
      {(['hold', 'none'] as const).map((kind) => { const list = listOf(kind), open = !!shown[kind]; return list.length > 0 && (
        <div key={kind} data-plan-part={kind} data-open={open || undefined}>
          <Group label={PART[kind]} count={list.length} open={open} onToggle={() => setShown((x) => ({ ...x, [kind]: !x[kind] }))} />
          {open && list.map((p) => <QuietRow key={p.id} p={p} plans={plans} can={can} />)}
        </div>
      ) })}
      {!plans.length && <div className="border-t border-line-2 px-5 py-12 text-center text-[0.9375rem] text-muted" data-sched-empty>No jobs to schedule yet.</div>}
    </section>
  )
}
const PART: Record<Plan['kind'], string> = { coming: 'Coming up', going: 'In progress', hold: 'On hold', none: 'No date yet' }
/** how far a job goes when nobody said: one going on, until today; one coming, only the day it starts */
export const shownEnd = (p: Plan) => p.end || (p.kind === 'coming' ? p.start || TODAY : TODAY)
/** the day a pointer moved to, never a Saturday or a Sunday */
const toWork = (iso: string, back?: boolean) => { let d = iso; while (dow(d) === 0 || dow(d) === 6) d = addDays(d, back ? -1 : 1); return d }
const ROW = 'row-hover min-h-[2.75rem] border-t border-line-2'
const JobName = ({ p }: { p: Plan }) => { const open = useStore((s) => s.open); return <button type="button" onClick={() => open({ t: 'job', id: p.id })} className="min-w-0 text-left outline-none hover:underline focus-visible:underline" data-plan-name><span className="block break-words py-1.5 text-[0.9375rem] font-medium leading-tight text-ink">{p.job.name}</span></button> }

/** on hold, or no date yet: its name, who's on it, and why, or a date to pick */
function QuietRow({ p, plans, can }: { p: Plan; plans: Plan[]; can: boolean }) {
  const [open, setOpen] = React.useState(false), hold = p.kind === 'hold'
  return (
    <div className={cn(COLS, ROW)} data-plan={p.id} data-plan-kind={p.kind}>
      <JobName p={p} />
      <CrewCell p={p} plans={plans} />
      <div className="col-span-2 min-w-0">
        {hold ? <span className="block break-words pr-5 text-[0.9375rem] leading-snug text-muted" data-plan-when>{planWords(p)}</span>
          : can ? <DatesPop p={p} plans={plans} open={open} onOpenChange={setOpen} trigger={<button type="button" className="text-left text-[0.9375rem] font-medium text-brand-700 outline-none hover:underline focus-visible:underline" data-plan-when>Pick a date</button>} />
          : <span className="text-[0.9375rem] text-muted" data-plan-when>No date</span>}
      </div>
    </div>
  )
}

/** what's coming, and what's going on: when, in words; and its days. The words, or its line, pressed: its installer and its dates. Its bar is
 *  dragged to other days; its end, pulled, makes it longer or shorter */
function PlanRow({ p, plans, scale }: { p: Plan; plans: Plan[]; scale: Scale }) {
  const can = useStore(canPlan), { from, to, days, w, nowAt, months } = scale
  const [open, setOpen] = React.useState(false), was = React.useRef(false), moved = React.useRef(false)
  /* being dragged: how many days, and which side of it */
  const [drag, setDrag] = React.useState<{ side: 'all' | 'end'; by: number } | null>(null)
  const going = p.kind === 'going', dark = !going, by = drag?.by || 0, start0 = p.start || TODAY, end0 = shownEnd(p)
  const start = drag?.side === 'all' ? toWork(addDays(start0, by)) : start0
  const end = drag ? toWork(drag.side === 'end' ? (addDays(end0, by) < start ? start : addDays(end0, by)) : addDays(start, daysBetween(start0, end0)), true) : end0
  const words = drag ? (p.end || drag.side === 'end' ? daysWords(going ? undefined : start, end) : `Starts ${md(start)}`) : planWords(p), late = p.late && !drag
  /* where it is on the line; before the first week, or after the last one: only an arrow to it */
  const a = start < from ? from : start, z = end > to ? to : end, off = z < from ? 'left' : a > to ? 'right' : '', dot = dark && !p.end && drag?.side !== 'end'
  const x = (daysBetween(from, a) / days) * 100, wide = ((daysBetween(a, z) + 1) / days) * 100, left = start < from || (going && start <= from), right = end > to, note = drag ? '' : noteOf(p)
  const press = () => { if (can && !moved.current && !was.current) setOpen(true) }
  const down = (side: 'all' | 'end') => (e: React.PointerEvent) => {
    if (!can || e.pointerType !== 'mouse' || e.button !== 0 || !w) return
    e.stopPropagation(); moved.current = false; was.current = open
    const x0 = e.clientX, day = w / days, how = going ? 'end' : side
    const move = (m: PointerEvent) => { if (!moved.current && Math.abs(m.clientX - x0) < 5) return; moved.current = true; document.body.style.cursor = how === 'end' ? 'ew-resize' : 'grabbing'; setDrag({ side: how, by: Math.round((m.clientX - x0) / day) }) }
    const up = (m: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.style.cursor = ''; setDrag(null)
      const n = Math.round((m.clientX - x0) / day)
      /* the click that comes with letting go isn't a press on it */
      setTimeout(() => { moved.current = false }, 0)
      if (!moved.current || !n) return
      const s1 = how === 'all' ? toWork(addDays(start0, n)) : start0, e1 = toWork(how === 'end' ? (addDays(end0, n) < s1 ? s1 : addDays(end0, n)) : addDays(s1, daysBetween(start0, end0)), true)
      if (how === 'end') savePlan(p.id, { end: e1 < TODAY ? TODAY : e1 }); else savePlan(p.id, { start: s1 < TODAY ? workday(TODAY) : s1, ...(p.end ? { end: e1 < s1 ? s1 : e1 } : {}) })
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const when = cn('block whitespace-nowrap text-left text-[0.9375rem] leading-tight tnum', late ? 'font-medium text-warn-700' : going && !p.end ? 'text-muted' : 'text-ink-2')
  return (
    <div className={cn(COLS, ROW)} data-plan={p.id} data-plan-kind={p.kind}>
      <JobName p={p} />
      <CrewCell p={p} plans={plans} />
      {can ? <DatesPop p={p} plans={plans} open={open} onOpenChange={setOpen} trigger={<button type="button" className={cn(when, 'outline-none hover:underline focus-visible:underline')} data-plan-when>{words}</button>} /> : <span className={when} data-plan-when>{words}</span>}
      <div tabIndex={can ? -1 : undefined} className={cn('relative h-full min-h-[2.75rem] self-stretch outline-none', can && 'cursor-pointer')} onPointerDown={() => { was.current = open }} onClick={press} data-plan-line>
        {months.map((m) => m.at > 0 && <span key={m.iso} className="pointer-events-none absolute inset-y-0 w-px bg-line-2" style={{ left: `${m.at}%` }} aria-hidden />)}
        {nowAt >= 0 && <span className="pointer-events-none absolute inset-y-0 w-px bg-forest-400/50" style={{ left: `${nowAt}%` }} aria-hidden data-plan-now />}
        {off ? <span className={cn('absolute inset-y-0 flex items-center text-faint', off === 'right' ? 'right-3' : 'left-0')}>{off === 'right' ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}</span> : <>
          <span onPointerDown={down('all')} className={cn('absolute inset-y-0 flex items-center', can && (going ? 'cursor-pointer' : 'cursor-grab'), drag && 'z-[2]')} style={{ left: `${x}%`, width: dot ? '1rem' : `${wide}%` }} data-plan-bar={p.id} data-plan-about={p.about || undefined} data-drag={drag ? '' : undefined}>
            <span className={cn('block h-[0.6875rem] w-full', dot && 'w-[0.6875rem] rounded-full', left ? 'rounded-l-none' : 'rounded-l-full', right ? 'rounded-r-none' : 'rounded-r-full', p.pending && !drag ? 'border-[1.5px] border-forest-700 bg-pure' : dark ? 'bg-forest-700' : 'bg-forest-200', drag && 'shadow-pop')} />
            {/* its end, to pull */}
            {can && !right && p.end && <span onPointerDown={down('end')} className="absolute inset-y-0 -right-1.5 w-4 cursor-ew-resize" aria-hidden data-plan-end-pull />}
          </span>
          {note && <span className="pointer-events-none absolute inset-y-0 flex items-center whitespace-nowrap text-[0.875rem] text-muted" style={x + wide > 78 ? { right: `calc(${100 - x}% + 0.625rem)` } : { left: `calc(${x}% + ${dot ? '1.375rem' : `${(wide / 100) * w}px + 0.625rem`})` }} data-plan-note>{note}</span>}
        </>}
      </div>
    </div>
  )
}
/** what its words can't say on their own: a visit back, a repair; he hasn't said yes */
const noteOf = (p: Plan) => { const x = [p.what, p.pending ? 'not confirmed' : ''].filter(Boolean).join(', '); return x && x[0].toUpperCase() + x.slice(1) }
/** when, in words: "Ends Jan 15", "About Jan 22", "Jan 4 – 15", "No end date"; why it's on hold. Whether it's a visit back, or he hasn't said
 *  yes, only where there's no room beside it (said: true) */
export function planWords(p: Plan, said?: boolean): string {
  if (p.kind === 'none') return 'No date'
  if (p.kind === 'hold') return p.job.hold?.reason || 'On hold'
  if (p.late) return `Was to ${p.kind === 'going' ? 'end' : 'start'} ${md(p.late)}`
  if (p.kind === 'going') return p.about ? `About ${md(p.end!)}` : p.end ? `Ends ${md(p.end)}` : 'No end date'
  const days = p.about ? `${md(p.start!)} – about ${md(p.end!)}` : daysWords(p.start, p.end)
  return said ? `${p.what ? `${p.what}, ${low(days)}` : days}${p.pending ? ', not confirmed' : ''}` : days
}

/* ================= a phone: the same jobs, in the same order, as a list ================= */
export function AheadList() {
  const s = useStore(), plans = usePlans(), can = canPlan(s), [open, setOpen] = React.useState(''), [shown, setShown] = React.useState<Record<string, boolean>>({})
  const parts = (['coming', 'going', 'hold', 'none'] as const).map((kind) => ({ kind, list: plans.filter((p) => p.kind === kind).sort(RANK[kind]), folds: kind === 'hold' || kind === 'none' })).filter((x) => x.list.length)
  return (
    <div className="overflow-clip rounded-[0.875rem] border border-line bg-pure [&>section:first-child>[data-band]]:border-t-0" data-ahead>
      {parts.map(({ kind, list, folds }) => { const on = !folds || !!shown[kind]; return (
        <section key={kind} data-ahead-part={kind} data-open={on || undefined}>
          <Group label={PART[kind]} count={list.length} open={on} onToggle={folds ? () => setShown((x) => ({ ...x, [kind]: !x[kind] })) : undefined} />
          {on && list.map((p) => {
            const under = [p.crew ? PEOPLE[p.crew].short : 'No installer yet', low(noteOf(p))].filter(Boolean).join(', ')
            const line = (
              <button type="button" onClick={can ? undefined : () => s.open({ t: 'job', id: p.id })} className="row-hover flex min-h-[3.25rem] w-full min-w-0 items-center gap-3 border-t border-line-2 px-4 py-2 text-left" data-ahead-row={p.id}>
                {p.crew ? <Avatar who={p.crew} size={26} /> : <NoFace />}
                <span className="min-w-0 flex-1"><FitLine text={p.job.name} className="block text-[1rem] font-medium leading-tight text-ink" /><span className="block text-[0.875rem] leading-snug text-muted">{under}</span></span>
                <span className={cn('max-w-[46%] shrink-0 text-right text-[0.9375rem] leading-tight tnum', p.late ? 'font-medium text-warn-700' : p.kind === 'none' && can ? 'font-medium text-brand-700' : p.kind === 'hold' || (p.kind === 'going' && !p.end) ? 'text-muted' : 'text-ink-2')}>{p.kind === 'none' && can ? 'Pick a date' : planWords(p)}</span>
              </button>
            )
            return can ? <DatesPop key={p.id} p={p} plans={plans} open={open === p.id} onOpenChange={(o) => setOpen(o ? p.id : '')} trigger={line} /> : <React.Fragment key={p.id}>{line}</React.Fragment>
          })}
        </section>
      ) })}
      {!parts.length && <div className="px-5 py-12 text-center text-[0.9375rem] text-muted" data-sched-empty>No jobs to schedule yet.</div>}
    </div>
  )
}
