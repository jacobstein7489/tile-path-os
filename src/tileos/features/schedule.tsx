import * as React from 'react'
import { askDelete } from '@/tileos/components/ui/sure'
import { ChevronLeft, ChevronRight, ChevronDown, Check, CalendarDays, Plus, AlertTriangle, Ban, Users, Clock3, ArrowRight, Trash2, CalendarPlus, CheckCircle2, Info } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { PageHeader, Card, CardHeader, Button, Pill, Avatar, Segmented, Chip, Field, Stepper as NumStepper, Count, IconCircle, WIN_TITLE } from '@/tileos/components/ui/core'
import { Modal, Tip, Pop, MonthCal } from '@/tileos/components/ui/overlay'
import { Page } from '@/tileos/components/ui/page'
import { Swatch } from '@/tileos/components/ui/swatch'
import { Bar } from '@/tileos/components/ui/progress'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, CREWS, CREW_BLOCK, type PersonKey } from '@/tileos/data/model'
import { assignCrew, confirmCrewFor, addBusinessDays, isoLabel } from './flows'
import { TODAY, TOMORROW, MONDAY, addDays as addDaysT, dayShort, workday } from '@/tileos/lib/today'
import { SearchSelect } from '@/tileos/components/ui/select'

export function mondayOf(iso: string) {
  const d = new Date(iso + 'T12:00:00')
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow)
  return d.toISOString().slice(0, 10)
}
export function addDays(iso: string, n: number) {
  const d = new Date(iso + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return d.toISOString().slice(0, 10)
}
function businessDays(startMon: string, weeks: number) {
  const out: string[] = []
  for (let w = 0; w < weeks; w++) for (let i = 0; i < 5; i++) out.push(addDays(startMon, w * 7 + i))
  return out
}
const dayHead = (iso: string) => {
  const d = new Date(iso + 'T12:00:00')
  return { dow: d.toLocaleDateString('en-US', { weekday: 'short' }), num: d.getDate(), mon: d.toLocaleDateString('en-US', { month: 'short' }) }
}

export function SchedulePage() {
  const s = useStore()
  const [mon, setMon] = React.useState(mondayOf(TODAY))
  const [weeks, setWeeks] = React.useState<'1' | '2'>('1')
  const days = businessDays(mon, Number(weeks))
  const first = days[0]
  const last = days[days.length - 1]
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', o)
  const range = `${fmt(first, { month: 'short', day: 'numeric' })} – ${fmt(last, { month: first.slice(5, 7) === last.slice(5, 7) ? undefined : 'short', day: 'numeric' })}, ${fmt(last, { year: 'numeric' })}`
  const cols = days.length
  const step = Number(weeks) * 7

  return (
    <Page
      title="Schedule"
      actions={
          <>
            <div className="flex items-center rounded-lg border border-line bg-white">
              <button aria-label="Back" onClick={() => setMon(addDays(mon, -step))} className="inline-flex h-9 w-9 items-center justify-center rounded-l-lg text-ink-2 hover:bg-wash"><ChevronLeft className="h-4 w-4" /></button>
              <DatePicker value={mon} weeks={Number(weeks)} onPick={(iso) => setMon(mondayOf(iso))}>
                <button className="inline-flex h-9 items-center gap-2 border-x border-line px-3 text-[0.875rem] font-medium text-ink hover:bg-wash">
                  <CalendarDays className="h-4 w-4 text-muted" />
                  {range}
                </button>
              </DatePicker>
              <button aria-label="Forward" onClick={() => setMon(addDays(mon, step))} className="inline-flex h-9 w-9 items-center justify-center rounded-r-lg text-ink-2 hover:bg-wash"><ChevronRight className="h-4 w-4" /></button>
            </div>
            <Button onClick={() => setMon(mondayOf(TODAY))}>Today</Button>
            <Segmented value={weeks} onChange={setWeeks} items={[{ key: '1', label: 'Week' }, { key: '2', label: '2 weeks' }]} />
            <ReadyPop />
          </>
      }
    >
      <div className="border-t border-line">
        {/* the days scroll sideways when the screen is narrow; crew names stay pinned */}
        <div className="scroll-soft overflow-x-auto [--crew:14.5rem] max-xl:[--crew:13.5rem] max-sm:[--crew:7.25rem]">
          <div style={{ minWidth: `calc(var(--crew) + ${cols * (cols > 5 ? 86 : 112)}px)` }}>
            <div className="grid border-b border-line" style={{ gridTemplateColumns: `var(--crew) repeat(${cols}, minmax(0,1fr))` }}>
              <div className="sticky left-0 z-[3] flex items-end bg-white pb-3 pl-10 pr-3 pt-3 text-[0.78125rem] font-medium text-muted max-xl:pl-8 max-lg:pl-6 max-sm:pl-4">Crew</div>
              {days.map((d, i) => {
                const today = d === TODAY
                const weekStart = i > 0 && i % 5 === 0
                return (
                  <div key={d} className={cn('min-w-0 border-l px-2.5 py-2.5', weekStart ? 'border-l-line' : 'border-l-line-2')}>
                    <div className="truncate text-[0.75rem] font-medium text-muted">{fmt(d, { weekday: 'short' })}{i % 5 === 0 ? ` · ${fmt(d, { month: 'short' })}` : ''}</div>
                    <div className={cn('mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-[1rem] font-semibold tnum', today ? 'bg-brand-600 text-white' : 'text-ink')}>{fmt(d, { day: 'numeric' })}</div>
                  </div>
                )
              })}
            </div>
            {CREWS.map((crew) => {
              const bks = s.bookings.filter((b) => b.crew === crew && b.end >= first && b.start <= last)
              const busyDays = new Set<string>()
              bks.forEach((b) => days.forEach((d) => d >= b.start && d <= b.end && busyDays.add(d)))
              const free = days.filter((d) => !busyDays.has(d))
              return (
                <div key={crew} className="grid border-b border-line-2 last:border-0" style={{ gridTemplateColumns: `var(--crew) repeat(${cols}, minmax(0,1fr))` }}>
                  <div className="sticky left-0 z-[3] flex items-center gap-3 bg-white py-3 pl-10 pr-3 max-xl:pl-8 max-lg:pl-6 max-sm:gap-2 max-sm:pl-4 max-sm:shadow-[0.0625rem_0_0_var(--color-line-2)]">
                    <Avatar who={crew} size={28} className="max-sm:hidden" />
                    <div className="min-w-0">
                      <div className="truncate text-[0.875rem] font-medium text-ink" title={PEOPLE[crew].name}>{PEOPLE[crew].name}</div>
                      <div className={cn('text-[0.78125rem]', free.length === days.length ? 'font-semibold text-ok-700' : 'text-muted')}>{free.length === days.length ? 'Free' : `${bks[0]?.workers || 2} workers`}</div>
                    </div>
                  </div>
                  <div className="relative min-w-0" style={{ gridColumn: `2 / span ${cols}` }}>
                    <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))` }}>
                      {days.map((d, i) => (
                        <div key={d} className={cn('group relative border-l', i > 0 && i % 5 === 0 ? 'border-l-line' : 'border-l-line-2', d === TODAY && 'bg-brand-50/40')}>
                          {!busyDays.has(d) && (
                            <button onClick={() => s.open({ t: 'assign', crew, start: d })} className="absolute inset-1.5 flex items-center justify-center gap-1 rounded-lg border border-dashed border-transparent text-[0.78125rem] font-semibold text-faint opacity-0 transition group-hover:border-[#CDD4DE] group-hover:opacity-100 hover:bg-wash hover:text-brand-600">
                              <Plus className="h-3.5 w-3.5" /> Assign
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="pointer-events-none relative h-[4.5rem]">
                      {bks.map((b) => {
                        const si = days.findIndex((d) => d >= b.start)
                        let ei = -1
                        days.forEach((d, i) => d <= b.end && (ei = i))
                        if (si < 0 || ei < si) return null
                        const job = s.jobs[b.jobId]
                        const blocked = (s.rooms[b.jobId] || []).some((r) => r.surfaces.some((x) => x.state === 'blocked'))
                        const cont = b.end > last
                        const span = ei - si + 1
                        return (
                          <button
                            key={b.id}
                            onClick={() => s.open({ t: 'booking', id: b.id })}
                            title={`${job?.name} · ${b.label}`}
                            className={cn('pointer-events-auto absolute bottom-2 top-2 flex min-w-0 flex-col justify-center overflow-hidden rounded-lg border bg-wash px-3 text-left transition hover:border-[#C9D3E0] hover:bg-wash', b.status === 'pending' ? 'border-dashed border-[#AEB9C9]' : 'border-[#E1E7EF]')}
                            style={{ left: `calc(${(si / cols) * 100}% + 5px)`, width: `calc(${(span / cols) * 100}% - 10px)` }}
                          >
                            <div className="flex min-w-0 items-center gap-1.5 leading-tight">
                              {blocked && <span className="h-2 w-2 shrink-0 rounded-full bg-bad-500" title="One surface blocked. The crew works elsewhere" />}
                              <span className="truncate text-[0.84375rem] font-semibold text-ink">{job?.name}</span>
                              {cont && <ChevronRight className="ml-auto h-4 w-4 shrink-0 text-faint" />}
                            </div>
                            <div className="mt-0.5 truncate text-[0.75rem] leading-tight text-muted">{b.status === 'pending' ? `Waiting for ${PEOPLE[crew].name} to confirm` : b.label}</div>
                            {job?.pct !== undefined && span >= 2 && (
                              <div className="mt-2 flex items-center gap-2">
                                <div className="h-[0.25rem] flex-1 overflow-hidden rounded-full bg-wash-2"><div className="h-full rounded-full bg-brand-500" style={{ width: `${job.pct}%` }} /></div>
                                <span className="text-[0.71875rem] font-semibold leading-none tnum text-ink-2">{job.pct}%</span>
                              </div>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </Page>
  )
}

/* a month calendar to jump to any week */
export function DatePicker({ value, weeks, onPick, children }: { value: string; weeks: number; onPick: (iso: string) => void; children: React.ReactElement }) {
  const [open, setOpen] = React.useState(false)
  const [month, setMonth] = React.useState(value.slice(0, 7))
  React.useEffect(() => {
    if (open) setMonth(value.slice(0, 7))
  }, [open])
  const firstOfMonth = month + '-01'
  const gridStart = mondayOf(firstOfMonth)
  const cells = Array.from({ length: 42 }).map((_, i) => addDays(gridStart, i))
  const selEnd = addDays(value, weeks * 7 - 3)
  const label = new Date(firstOfMonth + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const shift = (n: number) => {
    const d = new Date(firstOfMonth + 'T12:00:00')
    d.setMonth(d.getMonth() + n)
    setMonth(d.toISOString().slice(0, 7))
  }
  return (
    <Pop open={open} onOpenChange={setOpen} align="center" width={320} trigger={children}>
      <div className="flex items-center justify-between">
        <button aria-label="Previous month" onClick={() => shift(-1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-2 hover:bg-wash"><ChevronLeft className="h-4 w-4" /></button>
        <div className="text-[0.9375rem] font-semibold text-ink">{label}</div>
        <button aria-label="Next month" onClick={() => shift(1)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-ink-2 hover:bg-wash"><ChevronRight className="h-4 w-4" /></button>
      </div>
      <div className="mt-2 grid grid-cols-7 text-center text-[0.75rem] font-medium text-muted">
        {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <div key={d} className="py-1.5">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1">
        {cells.map((d) => {
          const inMonth = d.slice(0, 7) === month
          const inSel = d >= value && d <= selEnd
          const today = d === TODAY
          return (
            <button
              key={d}
              onClick={() => {
                onPick(d)
                setOpen(false)
              }}
              className={cn('mx-auto inline-flex h-9 w-9 items-center justify-center rounded-full text-[0.84375rem] tnum transition', inSel ? 'bg-brand-50 font-semibold text-brand-700' : inMonth ? 'text-ink hover:bg-wash' : 'text-faint hover:bg-wash', today && 'ring-2 ring-brand-500')}
            >
              {Number(d.slice(8, 10))}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex justify-between border-t border-line-2 pt-3">
        <button onClick={() => { onPick(TODAY); setOpen(false) }} className="text-[0.84375rem] font-semibold text-brand-600 hover:text-brand-700">Go to today</button>
        <span className="text-[0.78125rem] text-muted">Pick any day to jump to its week</span>
      </div>
    </Pop>
  )
}

function ReadyPop() {
  const s = useStore()
  const [open, setOpen] = React.useState(false)
  const STATUS = { ready: 'Ready', partial: 'Can start in part', return: 'Return visit', hold: 'On hold' } as const
  const act = (fn: () => void) => {
    setOpen(false)
    fn()
  }
  return (
    <Pop
      open={open}
      onOpenChange={setOpen}
      align="end"
      width={560}
      trigger={
        <Button variant="secondary" aria-label={`Ready for a crew ${s.ready.length}`}>
          Ready for a crew <Count tone={s.ready.length ? 'info' : 'neutral'}>{s.ready.length}</Count>
        </Button>
      }
    >
      <div className="-mx-4 -mt-4">
        <div className="flex items-center justify-between gap-3 border-b border-line-2 px-5 py-3.5">
          <div>
            <div className="text-[0.96875rem] font-semibold text-ink">Ready for a crew</div>
            <div className="text-[0.78125rem] text-muted">Can start, or needs a return visit. The best fit first.</div>
          </div>
          <button onClick={() => act(() => s.go({ page: 'upcoming' }))} className="shrink-0 text-[0.8125rem] font-semibold text-brand-600 hover:text-brand-700">Coming up</button>
        </div>
        <div className="scroll-soft max-h-[min(28.75rem,60vh)] overflow-y-auto">
          {s.ready.map((r) => {
            const j = s.jobs[r.jobId]
            if (!j) return null
            return (
              <div key={r.jobId} className="flex min-w-0 items-center gap-3 border-b border-line-2 px-5 py-2.5 last:border-0">
                <button onClick={() => act(() => s.open({ t: 'job', id: j.id }))} className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-[0.875rem] font-semibold text-ink hover:text-brand-700">{j.name}</span>
                  <span className={cn('block truncate text-[0.78125rem]', r.kind === 'hold' ? 'font-semibold text-bad-700' : r.warn ? 'text-warn-700' : 'text-ok-700')}>
                    {STATUS[r.kind]}{r.warn ? ` · ${r.warn}` : ''}
                  </span>
                </button>
                <span className="w-[7.875rem] shrink-0 whitespace-nowrap text-right text-[0.78125rem] text-muted max-sm:hidden">{r.days} {r.days === 1 ? 'day' : 'days'} · {r.workers} {r.workers === 1 ? 'worker' : 'workers'}</span>
                {r.kind === 'hold' ? (
                  <span className="w-[4.5rem] shrink-0 text-right text-[0.8125rem] text-muted">Waiting</span>
                ) : (
                  <Button size="xs" variant="secondary" className="w-[4.5rem] shrink-0" onClick={() => act(() => s.open({ t: 'assign', jobId: j.id }))}>{r.kind === 'return' ? 'Book' : 'Assign'}</Button>
                )}
              </div>
            )
          })}
          {!s.ready.length && <div className="px-5 py-6 text-center text-[0.84375rem] text-muted">Nothing is waiting for a crew.</div>}
        </div>
      </div>
    </Pop>
  )
}

const START_OPTS = [
  { iso: workday(TOMORROW), label: workday(TOMORROW) === TOMORROW ? 'Tomorrow' : dayShort(workday(TOMORROW)).replace(',', '') },
  { iso: workday(addDaysT(TODAY, 3)), label: dayShort(workday(addDaysT(TODAY, 3))).replace(',', '') },
  { iso: addDaysT(MONDAY, 7), label: dayShort(addDaysT(MONDAY, 7)).replace(',', '') },
  { iso: addDaysT(MONDAY, 14), label: dayShort(addDaysT(MONDAY, 14)).replace(',', '') },
].filter((o, i, all) => all.findIndex((x) => x.iso === o.iso) === i) /* late in the week "in 3 days" is next Monday — once */

/** "Another day": a big calendar (a phone: from the bottom), any day, one gone by too */
function OtherDay({ value, on, onPick, field }: { value: string; on: boolean; onPick: (iso: string) => void; /** as one box, like any other field — the day in it */ field?: boolean }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Pop open={open} onOpenChange={setOpen} sheet width={392} trigger={
      <button type="button" className={cn(field ? 'flex h-10 w-full items-center gap-2 rounded-[0.625rem] border border-line bg-white px-3 text-left text-[0.875rem] text-ink transition hover:border-[#cdc7bc] [&>svg]:text-faint' : 'inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-[0.84375rem] font-semibold transition', !field && (!on ? 'border-line bg-white text-ink-2 hover:bg-wash' : 'border-brand-500 bg-brand-50 text-brand-700'))} data-start-other aria-label="The day it starts. Any day, one that passed too">
        <CalendarDays className="h-4 w-4" />
        {!on ? 'Another day' : `${value < TODAY ? 'Started ' : ''}${isoLabel(value)}`}
      </button>
    }>
      <div className="p-1 max-sm:px-5 max-sm:pb-6 max-sm:pt-3" data-date-cal>
        <div className="mb-2 text-[0.9375rem] font-semibold text-muted">The day it starts</div>
        <MonthCal big value={value} min="1900-01-01" onPick={(iso) => { onPick(iso); setOpen(false) }} />
      </div>
    </Pop>
  )
}

export function AssignModal({ jobId: initialJob, crew: initialCrew, start: initialStart, level }: { jobId?: string; crew?: PersonKey; start?: string; level: number }) {
  const s = useStore()
  const close = s.close
  const [jobId, setJobId] = React.useState(initialJob || '')
  const r = s.ready.find((x) => x.jobId === jobId)
  const job = s.jobs[jobId]
  /* the project's installer, unless another was picked */
  const [crew, setCrew] = React.useState<PersonKey | ''>(initialCrew || ((initialJob && (s.jobs[initialJob]?.crew || (s.prep[initialJob]?.installer !== 'tbd' ? s.prep[initialJob]?.installer : undefined))) as PersonKey) || '')
  /* a return visit (for the touch-ups): one person for a day, the next work day — unless it says otherwise */
  const back = ['punch', 'closeout'].includes(job?.stage || '')
  const [start, setStart] = React.useState(initialStart || workday(addDaysT(TODAY, back ? 1 : 3)))
  const [days, setDays] = React.useState(r?.days || (back ? 1 : 3))
  const [workers, setWorkers] = React.useState(r?.workers || (back ? 1 : 2))
  const [areas, setAreas] = React.useState<string[]>(r?.areas || [])
  const [confirm, setConfirm] = React.useState(false)
  React.useEffect(() => {
    const rr = s.ready.find((x) => x.jobId === jobId)
    if (rr) {
      setDays(rr.days)
      setWorkers(rr.workers)
      setAreas(rr.areas)
    }
  }, [jobId])
  const end = addBusinessDays(start, days)
  /* the project's installer first, then the rest */
  const onJob = (job ? (job.crew || s.prep[jobId]?.installer) : undefined) as PersonKey | undefined
  const crewList = [...CREWS.filter((c) => c === onJob), ...CREWS.filter((c) => c !== onJob)].filter((c) => PEOPLE[c])
  const busyUntil = (c: PersonKey) => {
    const b = s.bookings.filter((x) => x.crew === c && x.end >= start).sort((a, b2) => (a.end > b2.end ? -1 : 1))[0]
    return b
  }
  const dep = job ? s.money.find((m) => m.jobId === jobId && m.kind === 'deposit' && m.state !== 'paid') : undefined
  const toOrder = job ? s.mats.filter((m) => m.jobId === jobId && m.status === 'to-order') : []
  const warns = [
    ...(r?.warn ? [r.warn] : []),
    ...(dep ? [`Deposit ${dep.step === 0 ? 'not invoiced' : 'invoiced ' + (dep.ref || '') + ', not paid'} · company rule: warning only`] : []),
    ...(toOrder.length ? [`${toOrder.map((m) => m.name).join(' and ')} not ordered yet`] : []),
    ...(crew && busyUntil(crew as PersonKey) && busyUntil(crew as PersonKey)!.start <= end ? [`${PEOPLE[crew as PersonKey].name} is booked on ${s.jobs[busyUntil(crew as PersonKey)!.jobId]?.name} until ${isoLabel(busyUntil(crew as PersonKey)!.end)}`] : []),
  ]

  if (!jobId) {
    return (
      <Modal level={level} size="md" onClose={close} title={initialCrew ? `Give ${PEOPLE[initialCrew].name} work` : 'Assign a crew'} sub="Pick a project that the rules say can start.">
        <div className="flex flex-col gap-2.5">
          {s.ready.filter((x) => x.kind !== 'hold').map((x) => {
            const j = s.jobs[x.jobId]
            return (
              <button key={x.jobId} onClick={() => setJobId(x.jobId)} className="flex items-center gap-3.5 rounded-2xl border border-line p-4 text-left hover:bg-wash">
                <div className="min-w-0 flex-1">
                  <div className="text-[0.9375rem] font-semibold text-ink">{j.name}</div>
                  <div className="text-[0.8125rem] text-muted">{x.label} · {x.days} {x.days === 1 ? 'day' : 'days'} · {x.workers} {x.workers === 1 ? 'worker' : 'workers'}</div>
                </div>
                <ArrowRight className="h-4 w-4 text-faint" />
              </button>
            )
          })}
        </div>
      </Modal>
    )
  }
  return (
    <Modal
      level={level}
      size="md"
      onClose={close}
      header={
        <div className="flex items-center gap-4 border-b border-line-2 px-7 pb-5 pt-6 pr-20 max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-2 max-sm:px-4 max-sm:pb-4 max-sm:pr-14 max-sm:pt-4">
          <div>
            <div className="text-[0.84375rem] font-medium text-muted">{['punch', 'closeout'].includes(job.stage) ? 'Book a return visit' : 'Assign a crew'}</div>
            <h2 className={WIN_TITLE}>{job.name}</h2>
          </div>
          {r && <Pill tone={r.kind === 'ready' ? 'ok' : r.kind === 'partial' ? 'warn' : 'info'} className="ml-2 max-sm:ml-0">{r.label}</Pill>}
        </div>
      }
      title="Assign crew"
      footer={
        <>
          <span className="text-[0.84375rem] text-muted">{crew ? `${PEOPLE[crew as PersonKey].name} · ${isoLabel(start)} – ${isoLabel(end)}` : 'Pick a crew'}</span>
          <div className="ml-auto" aria-hidden />
          <Button variant="primary" disabled={!crew} icon={<CalendarPlus className="h-[1.125rem] w-[1.125rem]" />} onClick={() => assignCrew(jobId, { crew: crew as PersonKey, start, days, workers, areas, confirm })}>
            Book {crew ? PEOPLE[crew as PersonKey].name : 'crew'}
          </Button>
        </>
      }
    >
      {/* short and simple: who, when, how long, how many — one line each */}
      <div className="flex flex-col gap-4" data-assign-form>
        <BookRow label="Crew">
          <SearchSelect label="Crew" value={crew} onChange={(k) => setCrew(k as PersonKey)} placeholder="Pick the crew" width={320} search={crewList.length > 8}
            options={crewList.map((c) => { const b = busyUntil(c); const busy = !!b && b.start <= end; return { key: c, label: PEOPLE[c].name, hint: c === onJob ? 'On this project' : busy ? `Busy until ${isoLabel(b!.end)}` : 'Free', lead: <Avatar who={c} size={22} /> } })} />
        </BookRow>
        <BookRow label="Start" hint={start < TODAY ? 'Already going. It goes on as started that day' : undefined}>
          <OtherDay field value={start} on onPick={setStart} />
        </BookRow>
        <BookRow label="How long">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="flex items-center gap-2 text-[0.875rem] text-ink-2"><NumStepper value={days} onChange={setDays} min={1} max={40} />{days === 1 ? 'day' : 'days'}</span>
            <span className="flex items-center gap-2 text-[0.875rem] text-ink-2"><NumStepper value={workers} onChange={setWorkers} min={1} max={8} />{workers === 1 ? 'worker' : 'workers'}</span>
          </div>
        </BookRow>
        {r && r.areas.length > 1 && !['punch', 'closeout'].includes(job.stage) && (
          <BookRow label="Areas">
            <div className="flex flex-wrap gap-1.5">
              {r.areas.map((a) => (
                <Chip key={a} on={areas.includes(a)} onClick={() => setAreas((p) => (p.includes(a) ? p.filter((x) => x !== a) : [...p, a]))} className="h-9 px-3 text-[0.84375rem]">{a}</Chip>
              ))}
            </div>
          </BookRow>
        )}
        <BookRow label="">
          <button type="button" role="checkbox" aria-checked={confirm} onClick={() => setConfirm((v) => !v)} className="flex items-center gap-2.5 text-left text-[0.875rem] text-ink-2" data-assign-confirm>
            <span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[0.375rem] border-2', confirm ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9c2b7]')}>{confirm && <Check className="h-3 w-3" strokeWidth={3} />}</span>
            Wait for {crew ? PEOPLE[crew as PersonKey].short : 'the crew'}’s OK first
          </button>
        </BookRow>
        {warns.length > 0 && (
          <div className="rounded-xl bg-warn-50/70 px-4 py-3 text-[0.84375rem] text-ink-2" data-assign-warns>
            {warns.map((w) => <div key={w} className="flex gap-2"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn-600" />{w}</div>)}
          </div>
        )}
      </div>
    </Modal>
  )
}
/** one line of the booking: its name on the left, the one thing to pick on the right */
function BookRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-x-4 max-sm:grid-cols-1 max-sm:gap-y-1.5">
      <span className="flex min-h-10 items-center text-[0.84375rem] font-semibold text-ink-2">{label}</span>
      <span className="min-w-0">{children}{hint && <span className="mt-1 block text-[0.78125rem] text-muted">{hint}</span>}</span>
    </div>
  )
}

export function BookingModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const b = s.bookings.find((x) => x.id === id)
  if (!b) return null
  const job = s.jobs[b.jobId]
  const col = CREW_BLOCK[b.crew]
  return (
    <Modal
      level={level}
      size="sm"
      onClose={s.close}
      header={
        <div className="flex items-center gap-4 border-b border-line-2 px-7 pb-5 pt-6 pr-20 max-sm:px-4 max-sm:pb-4 max-sm:pr-14 max-sm:pt-4">
          <Avatar who={b.crew as PersonKey} size={46} />
          <div>
            <div className="text-[0.84375rem] font-medium text-muted">{PEOPLE[b.crew as PersonKey].name} · {b.workers} workers</div>
            <h2 className={WIN_TITLE}>{job?.name}</h2>
          </div>
        </div>
      }
      title="Booking"
      footer={
        <>
          <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => askDelete('Delete this booking?', () => { s.commit((st) => { st.bookings = st.bookings.filter((x) => x.id !== id) }, 'Booking deleted'); s.close() }, [PEOPLE[b.crew as PersonKey]?.name, job?.name].filter(Boolean).join(', '))}>Delete</Button>
          <Button className="ml-auto" icon={<CalendarPlus className="h-4 w-4" />} onClick={() => s.commit((st) => { const x = st.bookings.find((y) => y.id === id); if (x) x.end = addBusinessDays(x.end, 2) }, 'Extended one day')}>Extend a day</Button>
          <Button variant="primary" iconRight={<ArrowRight className="h-4 w-4" />} onClick={() => { s.close(); s.open({ t: 'job', id: b.jobId }) }}>Open project</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-2xl p-4" style={{ background: col.bg, boxShadow: `inset 4px 0 0 ${col.bar}` }}>
          <div className="text-[0.9375rem] font-semibold" style={{ color: col.text }}>{b.label}</div>
          <div className="text-[0.84375rem]" style={{ color: col.text }}>{isoLabel(b.start)} – {isoLabel(b.end)}</div>
        </div>
        {b.status === 'pending' && (
          <div className="flex items-center gap-2.5 rounded-xl bg-warn-50 py-2 pl-3.5 pr-2 text-[0.875rem] text-ink-2" data-booking-wait>
            <Clock3 className="h-4 w-4 shrink-0 text-warn-600" />
            <span className="min-w-0 flex-1">Waiting for {PEOPLE[b.crew as PersonKey].name} to confirm.</span>
            <Button size="sm" icon={<CheckCircle2 />} onClick={() => confirmCrewFor(b.jobId)} data-booking-confirm>He confirmed</Button>
          </div>
        )}
        {job?.pct !== undefined && (
          <div>
            <div className="flex justify-between text-[0.84375rem]"><span className="text-muted">Project progress</span><span className="font-semibold tnum text-ink">{job.pct}%</span></div>
            <Bar pct={job.pct} className="mt-1.5" h={7} />
          </div>
        )}
        <div className="flex items-start gap-2 text-[0.8125rem] text-muted"><Info className="mt-0.5 h-4 w-4 shrink-0" />If another trade needs the site, record it on the project. The booking moves without losing its history.</div>
      </div>
    </Modal>
  )
}
