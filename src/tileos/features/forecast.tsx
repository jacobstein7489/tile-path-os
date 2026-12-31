/* (Dec 31, 12:48, Jacob: "why this calendar so small… make this even simpler, clean. This should be my forecast kind of schedule of upcoming
 * jobs") The Schedule's first view: what's ahead, week by week, the whole width of the screen. One line a job, its bar where its days are:
 * the ones going on now, soonest to end first; what's coming, by the day it starts; on hold; and the ones with no date yet, dropped in by
 * tapping the week they start. A bar is dragged to other days, its end to make it longer or shorter; tapped, its installer and its dates.
 * When nobody said the day a job ends, the bar goes as far as its pace says, dashed, "About Jan 22"; no pace to go by: it fades out.
 * A phone: the same jobs as a list, week by week */
import * as React from 'react'
import { ChevronDown, ChevronRight, PauseCircle, Plus, TriangleAlert } from 'lucide-react'
import { useStore, addHist, meOf, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { DateField, Menu, MenuItem, MenuLabel, Pop } from '@/tileos/components/ui/overlay'
import { BAND, BAND_LABEL, BandCount, HEAD_ROW, STICKY_HEAD } from '@/tileos/components/ui/page'
import { FitLine } from '@/tileos/components/ui/fit'
import { SortHead, sortRows, useSort } from '@/tileos/components/ui/sort'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { CREWS, PEOPLE, PRICING_STAGES, type Job, type PersonKey } from '@/tileos/data/model'
import type { Booking } from '@/tileos/data/work'
import { TODAY, addDays, daysBetween, dow, isoFromLabel, keptLabel, md, workday } from '@/tileos/lib/today'
import { isOff } from './active'
import { addBusinessDays } from './flows'
import { syncInstaller } from './flows2'
import { crewColor, oneCrew } from './crewlook'
import { installerOf } from './upcoming'

/* ---------------- what's ahead ---------------- */
export type Plan = {
  id: string; job: Job; crew?: PersonKey; kind: 'going' | 'coming' | 'hold' | 'none'
  start?: string; end?: string
  /** nobody said when it ends: this is about when, at the pace it's going */ about?: boolean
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
    const visit = j.stage === 'punch' || j.kind === 'repair', going = j.stage === 'installation' && !visit, before = NOT_STARTED.includes(j.stage) && !visit
    const crew0 = (ahead[0]?.crew as PersonKey) || installerOf(s, j) || (j.crew as PersonKey | undefined), crew = crew0 && PEOPLE[crew0] ? one(crew0) : undefined
    const said = onDay(j.dates?.finish), base = { id: j.id, job: j, crew }
    if (visit) { if (ahead.length && !['complete', 'closeout'].includes(j.stage)) out.push({ ...base, kind: j.hold ? 'hold' : 'coming', start: ahead[0].start, end: ahead[0].end, pending: ahead[0].status === 'pending', what: j.kind === 'repair' ? 'Repair' : 'Touch-ups' }); return }
    if (!going && !before) return
    if (going) {
      const from = startedOn(s, j) || TODAY, last = ahead.filter((b) => b.label !== 'Return visit').at(-1)?.end, sure = said && said >= TODAY ? said : last, pace = sure || j.hold ? undefined : paceEnd(s, j)
      out.push({ ...base, kind: j.hold ? 'hold' : 'going', start: from, end: sure || pace, about: !sure && !!pace, late: !sure && said && said < TODAY ? said : undefined })
      return
    }
    const b = ahead.find((x) => x.label !== 'Return visit'), want = b?.start || s.prep[j.id]?.targetISO
    if (!want) { out.push({ ...base, kind: j.hold ? 'hold' : 'none' }); return }
    const start = want < TODAY ? TODAY : want, days = s.ready.find((r) => r.jobId === j.id)?.days
    const end = said && said >= start ? said : b ? (b.end >= start ? b.end : undefined) : days ? addBusinessDays(workday(start), days) : undefined
    out.push({ ...base, kind: j.hold ? 'hold' : 'coming', start, end, pending: b?.status === 'pending', late: want < TODAY ? want : undefined })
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
const PARTS: { kind: Plan['kind']; label: string }[] = [{ kind: 'going', label: 'In progress' }, { kind: 'coming', label: 'Coming up' }, { kind: 'hold', label: 'On hold' }, { kind: 'none', label: 'No date yet' }]

/* ---------------- changing it ---------------- */
export const canPlan = (s: Pick<Store, 'role'>) => ['owner', 'pm', 'office', 'site'].includes(s.role)
const low = (x: string) => x.charAt(0).toLowerCase() + x.slice(1)
/** its dates in words: "Jan 4 – 15", "Starts Jan 4", "Ends Jan 15" */
export function daysWords(start?: string, end?: string): string {
  if (start && end) return start === end ? md(start) : `${md(start)} – ${start.slice(0, 7) === end.slice(0, 7) ? Number(end.slice(8)) : md(end)}`
  return start ? `Starts ${md(start)}` : end ? `Ends ${md(end)}` : ''
}
/** its installer and its dates, put where the whole app reads them: the plan, the job, and his days on the calendar */
export function savePlan(jobId: string, p: { crew?: PersonKey; start?: string | null; end?: string | null }) {
  const st = useStore.getState(), j0 = st.jobs[jobId]
  if (!j0) return
  st.commit((s) => {
    const j = s.jobs[jobId], going = !NOT_STARTED.includes(j.stage), b = s.bookings.filter((x) => x.jobId === jobId && x.end >= TODAY && (going && j.stage !== 'punch' ? x.label !== 'Return visit' : true)).sort((a, c) => a.start.localeCompare(c.start))[0] as Booking | undefined
    const prep = (s.prep[jobId] = { ...(s.prep[jobId] || {}) }) as NonNullable<Store['prep'][string]>, said: string[] = []
    if (p.crew && p.crew !== installerOf(s, j)) { prep.installer = p.crew; if (!going) prep.confirmed = 'no'; syncInstaller(s, jobId, p.crew); said.push(PEOPLE[p.crew]?.name || '') }
    const dates = { ...(j.dates || {}) } as Record<string, string>
    if (p.start !== undefined) {
      if (going) { if (p.start) dates.start = keptLabel(p.start); else delete dates.start }
      else if (p.start) { prep.targetISO = p.start; prep.target = keptLabel(p.start); j.keyDate = { label: 'Starts', value: keptLabel(p.start) } }
      else { delete prep.targetISO; prep.target = 'TBD' }
      if (b && p.start) { const len = workDays(b.start, b.end); b.start = p.start; if (!p.end && b.end < p.start) b.end = addBusinessDays(workday(p.start), Math.max(1, len)) }
    }
    if (p.end !== undefined) { if (p.end) { dates.finish = keptLabel(p.end); if (b) b.end = p.end } else delete dates.finish }
    /* no start any more: nothing of it is left on the calendar */
    if (p.start === null && !going) { s.bookings = s.bookings.filter((x) => !(x.jobId === jobId && x.end >= TODAY && x.label !== 'Return visit')); if (j.stage === 'scheduled') j.stage = 'ready' }
    j.dates = dates as unknown as Job['dates']
    const from = p.start !== undefined ? p.start || undefined : undefined, to = p.end !== undefined ? p.end || undefined : undefined
    if (p.start !== undefined || p.end !== undefined) said.unshift(daysWords(from, to) || (p.start === null ? 'No date' : 'No end date'))
    if (said.length) addHist(s, jobId, { who: meOf(s.role), kind: 'schedule', title: `Schedule · ${said.filter(Boolean).join(', ')}` })
  }, p.start === null ? `${j0.name}: no date` : p.crew && p.start === undefined && p.end === undefined ? `${PEOPLE[p.crew]?.short} is on ${j0.name}` : `${j0.name}: ${low(daysWords(p.start || undefined, p.end || undefined) || 'no end date')}`)
}

/** until when each installer is on something: said beside his name when one is picked */
function freeWords(plans: Plan[]): (c: PersonKey, but?: string) => string {
  return (c, but) => {
    const his = plans.filter((p) => p.crew === c && p.id !== but && (p.kind === 'going' || (p.kind === 'coming' && p.start && p.start <= addDays(TODAY, 14))))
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
  const s = useStore(), going = p.kind === 'going' || (p.kind === 'hold' && !NOT_STARTED.includes(p.job.stage)), one = oneCrew(s), free = freeWords(plans)
  const [crew, setCrew] = React.useState<PersonKey | ''>(p.crew || ''), [start, setStart] = React.useState(p.late && !going ? p.late : p.start || ''), [end, setEnd] = React.useState(p.about ? '' : p.end || '')
  const pace = going && !end ? paceEnd(s, p.job) : undefined, was = { start: p.late && !going ? p.late : p.start || '', end: p.about ? '' : p.end || '' }
  const crews = Array.from(new Set(CREWS.filter((c) => PEOPLE[c] && !isOff(s, 'crew', c)).map((c) => one(c)!))), changed = crew !== (p.crew || '') || start !== was.start || end !== was.end, wrong = !!start && !!end && end < start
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
      <Button variant="primary" className="mt-1 h-11 w-full" disabled={!changed || wrong} onClick={save} data-plan-save>Save</Button>
    </div>
  )
}

/* ---------------- the installer, on its line ---------------- */
function CrewCell({ p, plans }: { p: Plan; plans: Plan[] }) {
  const s = useStore(), can = canPlan(s), one = oneCrew(s), free = freeWords(plans)
  const face = p.crew ? <><Avatar who={p.crew} size={22} /><span className="min-w-0 truncate">{PEOPLE[p.crew].short}</span></> : <span className="text-muted">{can ? 'Pick' : '–'}</span>
  if (!can) return <span className="flex min-w-0 items-center gap-2 text-[0.9375rem] text-ink-2">{face}</span>
  const crews = Array.from(new Set(CREWS.filter((c) => PEOPLE[c] && !isOff(s, 'crew', c)).map((c) => one(c)!)))
  return (
    <Menu align="start" width={260} trigger={<button type="button" aria-label={`Installer · ${p.job.name}`} className="group/crew -mx-1.5 inline-flex min-h-8 min-w-0 max-w-full items-center gap-2 rounded-md px-1.5 text-left text-[0.9375rem] text-ink-2 outline-none transition-colors hover:bg-wash hover:text-ink focus-visible:bg-wash" data-plan-crew={p.crew || ''}>{face}<ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint opacity-0 transition-opacity group-hover/crew:opacity-100 group-focus-visible/crew:opacity-100" /></button>}>
      <MenuLabel>Installer</MenuLabel>
      {crews.map((c) => <MenuItem key={c} icon={<Avatar who={c} size={20} />} checked={c === p.crew} hint={free(c, p.id)} onSelect={() => c !== p.crew && savePlan(p.id, { crew: c })} data-plan-crew-pick={c}>{PEOPLE[c].name}</MenuItem>)}
    </Menu>
  )
}

/* ================= a computer: the weeks across, a line a job ================= */
const COLS = 'grid grid-cols-[minmax(11rem,17rem)_8.5rem_minmax(0,1fr)] items-center gap-x-4 pl-5'
export function Forecast({ from, onWeeks }: { from: string; onWeeks: (n: number) => void }) {
  const s = useStore(), box = React.useRef<HTMLDivElement>(null), sorter = useSort('schedule')
  const [w, setW] = React.useState(0)
  React.useLayoutEffect(() => { const el = box.current; if (!el) return; const f = () => setW(el.clientWidth); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect() }, [])
  const rem = typeof window === 'undefined' ? 15 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 15
  /* as many weeks as there's room for: six on a small screen, a quarter ahead on a big one */
  const weeks = Math.max(4, Math.min(13, Math.floor(w / (7.75 * rem)) || 8)), days = weeks * 7, to = addDays(from, days - 1)
  React.useEffect(() => { if (w) onWeeks(weeks) }, [w, weeks, onWeeks])
  const plans = usePlans()
  const cols = Array.from({ length: weeks }, (_, i) => addDays(from, i * 7)), nowAt = TODAY >= from && TODAY <= to ? ((daysBetween(from, TODAY) + 0.5) / days) * 100 : -1
  const on = (p: Plan, a: string) => (p.kind === 'going' || p.kind === 'coming') && !!p.start && p.start <= addDays(a, 6) && shownEnd(p) >= a
  const grid: React.CSSProperties = { backgroundImage: 'linear-gradient(to right, var(--color-line-2) 1px, transparent 1px)', backgroundSize: `${100 / weeks}% 100%` }
  return (
    <section className="min-w-0 overflow-clip rounded-[0.875rem] border border-line bg-pure" style={{ '--sheet-bg': 'var(--color-pure)' } as React.CSSProperties} data-forecast={weeks} data-forecast-from={from}>
      <div className={cn(COLS, HEAD_ROW, STICKY_HEAD, '!h-14')} data-list-head>
        <span><SortHead k="job" sort={sorter.sort} onSort={sorter.toggle}>Job</SortHead></span>
        <span><SortHead k="crew" sort={sorter.sort} onSort={sorter.toggle}>Installer</SortHead></span>
        <div ref={box} className="relative grid h-full" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0,1fr))` }}>
          {cols.map((a, i) => { const now = TODAY >= a && TODAY <= addDays(a, 6), n = plans.filter((p) => on(p, a)).length; return (
            <div key={a} className={cn('flex min-w-0 flex-col justify-center border-l border-line-2 px-2.5 leading-tight', now && 'bg-brand-50/70')} data-week={a} data-week-jobs={n}>
              <span className={cn('truncate text-[0.875rem] font-semibold', now ? 'text-brand-700' : 'text-ink')}>{now ? 'This week' : md(a)}{!now && (i === 0 || a.slice(0, 4) !== cols[i - 1].slice(0, 4)) && a.slice(0, 4) !== TODAY.slice(0, 4) ? <span className="font-normal text-muted"> {a.slice(0, 4)}</span> : null}</span>
              <span className="truncate text-[0.8125rem] font-normal tnum text-muted">{n ? `${n} ${n === 1 ? 'job' : 'jobs'}` : '\u00a0'}</span>
            </div>
          ) })}
        </div>
      </div>
      {PARTS.map(({ kind, label }) => {
        const list = sortRows(plans.filter((p) => p.kind === kind).sort(RANK[kind]), sorter.sort, { job: (p) => p.job.name, crew: (p) => (p.crew ? PEOPLE[p.crew].short : '') })
        if (!list.length) return null
        return (
          <div key={kind} data-plan-part={kind}>
            <div className={cn(BAND, '!bg-[#faf8f4] px-5')} data-band><span className={BAND_LABEL}>{label}</span><BandCount n={list.length} />{kind === 'none' && canPlan(s) && <span className="ml-1 text-[0.8125rem] text-muted">Tap the week it starts</span>}</div>
            {list.map((p) => <PlanRow key={p.id} p={p} plans={plans} from={from} to={to} days={days} weeks={weeks} w={w} grid={grid} nowAt={nowAt} />)}
          </div>
        )
      })}
      {!plans.length && <div className="border-t border-line-2 px-5 py-12 text-center text-[0.9375rem] text-muted" data-sched-empty>No jobs to schedule yet.</div>}
    </section>
  )
}
/** how far a bar goes when nobody said, and there's no pace: two weeks, fading */
export const shownEnd = (p: Plan) => p.end || addDays(p.start && p.start > TODAY ? p.start : TODAY, 13)
/** the day a pointer moved to, never a Saturday or a Sunday */
const toWork = (iso: string, back?: boolean) => { let d = iso; while (dow(d) === 0 || dow(d) === 6) d = addDays(d, back ? -1 : 1); return d }

type RowIn = { p: Plan; plans: Plan[]; from: string; to: string; days: number; weeks: number; w: number; grid: React.CSSProperties; nowAt: number }
function PlanRow({ p, plans, from, to, days, weeks, w, grid, nowAt }: RowIn) {
  const s = useStore(), can = canPlan(s)
  const [open, setOpen] = React.useState(false), [hot, setHot] = React.useState(-1)
  /* being dragged: how many days, and which side of it */
  const [drag, setDrag] = React.useState<{ side: 'all' | 'end'; by: number } | null>(null), moved = React.useRef(false)
  const at = (iso: string) => (daysBetween(from, iso) / days) * 100
  const cell = (inner: React.ReactNode, attrs: React.HTMLAttributes<HTMLDivElement> = {}) => (
    <div className={cn(COLS, 'group/plan min-h-[2.75rem] border-t border-line-2')} data-plan={p.id} data-plan-kind={p.kind}>
      <button type="button" onClick={() => s.open({ t: 'job', id: p.id })} className="min-w-0 text-left outline-none hover:underline focus-visible:underline" data-plan-name><FitLine text={p.job.name} className="block text-[0.9375rem] font-medium leading-tight text-ink" /></button>
      <CrewCell p={p} plans={plans} />
      <div className="relative h-full min-h-[2.75rem] self-stretch" style={grid} {...attrs}>
        {nowAt >= 0 && <span className="pointer-events-none absolute inset-y-0 w-px bg-brand-300" style={{ left: `${nowAt}%` }} aria-hidden />}
        {inner}
      </div>
    </div>
  )
  /* no date yet: the week it starts, tapped right in */
  if (p.kind === 'none' || !p.start) {
    const wk = (e: React.MouseEvent) => { const r = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(weeks - 1, Math.floor(((e.clientX - r.left) / r.width) * weeks))) }
    const day = (i: number) => { const a = addDays(from, i * 7); return a < TODAY ? workday(TODAY) : a }, past = (i: number) => addDays(from, i * 7 + 6) < TODAY
    if (p.kind === 'hold') return cell(<span className="absolute inset-y-0 left-2.5 flex items-center gap-1.5 text-[0.875rem] text-muted"><PauseCircle className="h-4 w-4" />{p.job.hold?.reason || 'On hold'}</span>)
    if (!can) return cell(null)
    return cell(
      <DatesPop p={p} plans={plans} open={open} onOpenChange={setOpen} trigger={
        <button type="button" onClick={(e) => { if (hot >= 0 && !past(hot) && e.detail > 0) { e.preventDefault(); savePlan(p.id, { start: day(hot) }) } }} className="absolute inset-0 w-full cursor-pointer text-left outline-none focus-visible:bg-wash" aria-label={`Pick a date for ${p.job.name}`} data-plan-pick>
          {hot >= 0 && !past(hot)
            ? <span className="pointer-events-none absolute inset-y-1.5 flex items-center gap-1 rounded-[0.5rem] border border-dashed border-brand-400 bg-brand-50 px-2.5 text-[0.8125rem] font-semibold text-brand-700" style={{ left: `calc(${(hot / weeks) * 100}% + 3px)`, width: `calc(${100 / weeks}% - 6px)` }}><Plus className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{day(hot) === workday(TODAY) ? 'Starts now' : `Starts ${md(day(hot))}`}</span></span>
            : <span className="absolute inset-y-0 left-2.5 flex items-center text-[0.875rem] text-faint [@media(hover:hover)]:hidden">Pick a date</span>}
        </button>
      } />,
      { onPointerMove: (e) => { if (e.pointerType === 'mouse') setHot(wk(e)) }, onPointerLeave: () => setHot(-1) })
  }
  /* its bar: where its days are, or where it's being dragged to */
  const by = drag?.by || 0, start = drag?.side === 'all' ? toWork(addDays(p.start, by)) : p.start
  const end0 = shownEnd(p), end = drag ? toWork(drag.side === 'end' ? (addDays(end0, by) < start ? start : addDays(end0, by)) : addDays(start, daysBetween(p.start, end0)), true) : end0
  const a = start < from ? from : start, z = end > to ? to : end, off = z < from || a > to, x = at(a), width = ((daysBetween(a, z) + 1) / days) * 100, px = (width / 100) * w
  const open0 = !p.end && !drag, dashed = (p.about || p.pending) && !drag, c = crewColor(p.crew), hold = p.kind === 'hold'
  const words = drag ? daysWords(p.kind === 'going' ? undefined : start, end) : hold ? p.job.hold?.reason || 'On hold'
    : p.late ? (p.kind === 'going' ? `Was to end ${md(p.late)}` : `Was to start ${md(p.late)}`)
    : p.kind === 'going' ? (p.about ? `About ${md(p.end!)}` : p.end ? `Ends ${md(p.end)}` : 'No end date')
    : `${p.what ? `${p.what}, ${low(daysWords(p.start, p.end))}` : daysWords(p.start, p.end)}${p.pending ? ', not confirmed' : ''}`
  const room = words.length * 7.4 + 22, inside = px >= room
  if (off) return cell(<span className={cn('absolute inset-y-0 flex items-center gap-1 text-[0.8125rem] text-muted', a > to ? 'right-3' : 'left-2.5')}>{words}{a > to && <ChevronRight className="h-3.5 w-3.5" />}</span>)
  const down = (side: 'all' | 'end') => (e: React.PointerEvent) => {
    if (!can || hold || e.pointerType !== 'mouse' || e.button !== 0 || !w) return
    e.stopPropagation(); moved.current = false
    const x0 = e.clientX, day = w / days, how = p.kind === 'going' ? 'end' : side
    const move = (m: PointerEvent) => { const n = Math.round((m.clientX - x0) / day); if (!moved.current && Math.abs(m.clientX - x0) < 5) return; moved.current = true; document.body.style.cursor = how === 'end' ? 'ew-resize' : 'grabbing'; setDrag({ side: how, by: n }) }
    const up = (m: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.style.cursor = ''; setDrag(null)
      const n = Math.round((m.clientX - x0) / day); if (!moved.current || !n) return
      const s1 = how === 'all' ? toWork(addDays(p.start!, n)) : p.start!, e1 = toWork(how === 'end' ? (addDays(end0, n) < s1 ? s1 : addDays(end0, n)) : addDays(s1, daysBetween(p.start!, end0)), true)
      if (how === 'end') savePlan(p.id, { end: e1 < TODAY ? TODAY : e1 }); else savePlan(p.id, { start: s1 < TODAY ? workday(TODAY) : s1, ...(p.end ? { end: e1 < s1 ? s1 : e1 } : {}) })
      setTimeout(() => { moved.current = false }, 0)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up)
  }
  const label = <span className={cn('min-w-0 whitespace-nowrap text-[0.8125rem] font-semibold leading-none', p.late && !drag && 'text-warn-700')}>{words}</span>
  const bar = (
    <button type="button" onPointerDown={down('all')} onClick={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation() } }} aria-label={`${p.job.name}: ${words}`} data-plan-bar={p.id} data-plan-about={p.about || undefined}
      className={cn('absolute inset-y-1.5 flex min-w-0 items-center gap-1.5 text-left outline-none transition-[filter] hover:brightness-[.97] focus-visible:ring-2 focus-visible:ring-brand-300', start < from ? 'rounded-l-none' : 'rounded-l-[0.5rem]', end > to || open0 ? 'rounded-r-none' : 'rounded-r-[0.5rem]', inside && 'px-2.5', can && !hold && (p.kind === 'going' ? 'cursor-pointer' : 'cursor-grab'), drag && 'z-[2] shadow-pop')}
      style={{ left: `calc(${x}% + ${start < from ? 0 : 2}px)`, width: `calc(${width}% - ${start < from ? 2 : 4}px)`, color: hold ? '#5b5f68' : c.text, ...(hold ? { background: open0 ? 'linear-gradient(to right, #e9ebef 40%, transparent)' : '#e9ebef' } : open0 ? { background: `linear-gradient(to right, ${c.bg} 35%, transparent)`, boxShadow: `inset 0.1875rem 0 0 ${c.bar}` } : dashed ? { background: p.about ? `color-mix(in srgb, ${c.bg} 55%, transparent)` : '#fff', border: `1px dashed ${c.bar}` } : { background: c.bg, boxShadow: start < from ? undefined : `inset 0.1875rem 0 0 ${c.bar}` }) }}>
      {hold && <PauseCircle className="h-3.5 w-3.5 shrink-0" />}{inside && <>{p.late && !drag && <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-warn-600" />}{label}</>}
      {/* its end, to pull */}
      {can && !hold && !open0 && end <= to && <span onPointerDown={down('end')} className="absolute inset-y-0 -right-1 w-3 cursor-ew-resize" aria-hidden data-plan-end-pull />}
    </button>
  )
  return cell(<>
    {can ? <DatesPop p={p} plans={plans} open={open} onOpenChange={(o) => { if (!moved.current) setOpen(o) }} trigger={bar} /> : bar}
    {!inside && <span className={cn('pointer-events-none absolute inset-y-0 flex items-center', x + width > 82 && 'justify-end')} style={x + width > 82 ? { right: `calc(${100 - x}% + 6px)`, color: hold ? '#5b5f68' : c.text } : { left: `calc(${x + width}% + 6px)`, color: hold ? '#5b5f68' : c.text }}>{label}</span>}
  </>)
}

/* ================= a phone: the same jobs, week by week ================= */
export function AheadList() {
  const s = useStore(), plans = usePlans()
  const can = canPlan(s), [open, setOpen] = React.useState('')
  const coming = plans.filter((p) => p.kind === 'coming').sort(RANK.coming), weeks = Array.from(new Set(coming.map((p) => mondayOf(p.start!)))), now = mondayOf(TODAY), next = addDays(now, 7)
  const parts: { key: string; label: string; list: Plan[] }[] = [
    { key: 'going', label: 'In progress', list: plans.filter((p) => p.kind === 'going').sort(RANK.going) },
    ...weeks.map((a) => ({ key: a, label: a === now ? 'Starting this week' : a === next ? 'Starting next week' : `Week of ${md(a)}`, list: coming.filter((p) => mondayOf(p.start!) === a) })),
    { key: 'none', label: 'No date yet', list: plans.filter((p) => p.kind === 'none').sort(RANK.none) },
    { key: 'hold', label: 'On hold', list: plans.filter((p) => p.kind === 'hold').sort(RANK.hold) },
  ].filter((x) => x.list.length)
  const words = (p: Plan) => p.kind === 'none' ? (can ? 'Pick a date' : 'No date') : p.kind === 'hold' ? p.job.hold?.reason || 'On hold' : p.late ? `Was to ${p.kind === 'going' ? 'end' : 'start'} ${md(p.late)}` : p.kind === 'going' ? (p.about ? `About ${md(p.end!)}` : p.end ? `Ends ${md(p.end)}` : 'No end date') : daysWords(p.start, p.end)
  return (
    <div className="flex flex-col gap-4" data-ahead>
      {parts.map((g) => (
        <section key={g.key} data-ahead-part={g.key}>
          <h2 className="flex min-h-10 items-center gap-2.5"><span className="font-display text-[1.125rem] font-bold leading-6 tracking-[-0.01em] text-ink">{g.label}</span><span className="text-[0.9375rem] tnum text-muted">{g.list.length}</span></h2>
          <div className="overflow-clip rounded-[0.875rem] border border-line bg-pure">
            {g.list.map((p, i) => {
              const line = (
                <button type="button" onClick={can ? undefined : () => s.open({ t: 'job', id: p.id })} className={cn('row-hover flex min-h-[3.25rem] w-full min-w-0 items-center gap-3 px-3.5 py-2 text-left', i > 0 && 'border-t border-line-2')} data-ahead-row={p.id}>
                  {p.crew ? <Avatar who={p.crew} size={26} /> : <span className="h-[1.625rem] w-[1.625rem] shrink-0 rounded-full border border-dashed border-[#c9c2b7]" aria-hidden />}
                  <span className="min-w-0 flex-1"><FitLine text={p.job.name} className="block text-[1rem] font-medium leading-tight text-ink" /><span className="block text-[0.875rem] leading-snug text-muted">{p.crew ? PEOPLE[p.crew].short : 'No installer yet'}{p.what ? `, ${low(p.what)}` : ''}</span></span>
                  <span className={cn('max-w-[45%] shrink-0 text-right text-[0.9375rem] leading-tight tnum', p.late ? 'font-medium text-warn-700' : p.kind === 'none' && can ? 'font-semibold text-brand-700' : p.about || !p.end ? 'text-muted' : 'text-ink-2')}>{words(p)}</span>
                </button>
              )
              return can ? <DatesPop key={p.id} p={p} plans={plans} open={open === p.id} onOpenChange={(o) => setOpen(o ? p.id : '')} trigger={line} /> : <React.Fragment key={p.id}>{line}</React.Fragment>
            })}
          </div>
        </section>
      ))}
      {!parts.length && <div className="rounded-[0.875rem] border border-line bg-pure px-5 py-12 text-center text-[0.9375rem] text-muted" data-sched-empty>No jobs to schedule yet.</div>}
    </div>
  )
}
