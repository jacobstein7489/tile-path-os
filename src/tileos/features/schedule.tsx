import * as React from 'react'
import { askDelete } from '@/tileos/components/ui/sure'
import { Check, CalendarDays, AlertTriangle, Clock3, ArrowRight, Trash2, CalendarPlus, CheckCircle2, Info } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button, Pill, Avatar, Chip, Stepper as NumStepper, WIN_TITLE } from '@/tileos/components/ui/core'
import { Modal, Pop, MonthCal } from '@/tileos/components/ui/overlay'
import { Bar } from '@/tileos/components/ui/progress'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, CREWS, CREW_BLOCK, type PersonKey } from '@/tileos/data/model'
import { assignCrew, confirmCrewFor, addBusinessDays, isoLabel } from './flows'
import { TODAY, addDays as addDaysT, workday } from '@/tileos/lib/today'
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
} /* late in the week "in 3 days" is next Monday — once */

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
