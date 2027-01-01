/* Schedule: what's ahead, on the whole screen (Dec 31, 12:48, Jacob: "why this calendar so small… we can make this even simpler, clean. This
 * should be my forecast kind of schedule of upcoming jobs"; Jan 1, 11:48: "it's still too much… it's too much for the eye"). Two views of the
 * same jobs, both from this week on:
 *   Forecast: a line a job, when in words, and one thin bar (forecast.tsx).
 *   Calendar: five weeks from this one, with only what starts and what ends, each on its day. Tap one: its installer and its dates, the same
 *     small window as the forecast's. Tap a day: who was where that day (crewday.tsx).
 * (The week with a row for each installer, and the "Ready to book" list beside it, went: both are in the forecast.) */
import * as React from 'react'
import { useStore, type Store } from '@/tileos/store'
import { Avatar, Button, Segmented } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { Page, DateStep, STICKY_HEAD } from '@/tileos/components/ui/page'
import { FitLine } from '@/tileos/components/ui/fit'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, CREWS, type PersonKey } from '@/tileos/data/model'
import { rowsOf } from './upcoming'
import { TODAY, MONDAY, addDays, md } from '@/tileos/lib/today'
import { usePhone } from '@/tileos/lib/phone'
import { oneCrew } from './crewlook'
import { AheadList, DatesPop, Forecast, canPlan, mondayOf, usePlans, type Plan } from './forecast'

type View = 'ahead' | 'cal'
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', o)

export function GamePlanPage() {
  const phone = usePhone(), now = mondayOf(TODAY)
  const [view, setViewRaw] = React.useState<View>(() => { try { return localStorage.getItem('sched-view') === 'cal' ? 'cal' : 'ahead' } catch { return 'ahead' } })
  const [from, setFrom] = React.useState(now), [weeks, setWeeks] = React.useState(8)
  const setView = (v: View) => { setViewRaw(v); setFrom(now); try { localStorage.setItem('sched-view', v) } catch { /* private window */ } }
  const cal = view === 'cal', first = cal ? addDays(from, -1) : from, last = cal ? addDays(first, CAL_WEEKS * 7 - 1) : addDays(from, weeks * 7 - 1)
  return (
    <Page title="Schedule" bare wide actions={
      <div className="flex w-full flex-wrap items-center gap-2" data-sched-bar>
        {/* the arrows: four weeks on, or back */}
        {(cal || !phone) && <DateStep label={`${md(first)} – ${md(last)}`} onBack={() => setFrom(addDays(from, -28))} onForward={() => setFrom(addDays(from, 28))} today={from === now ? undefined : () => setFrom(now)} />}
        <span className="contents" data-sched-view>
          <Segmented<View> value={view} onChange={setView} className={phone ? 'h-11 w-full [&>button]:flex-1 [&>button]:justify-center' : 'ml-auto h-9 [&>button]:whitespace-nowrap'} items={[{ key: 'ahead', label: 'Forecast' }, { key: 'cal', label: 'Calendar' }]} />
        </span>
      </div>
    }>
      {cal ? <CalGrid first={first} /> : phone ? <AheadList /> : <Forecast from={from} onWeeks={setWeeks} />}
    </Page>
  )
}

/* ================= the calendar =================
 * (Jan 1, 11:48, Jacob: "too much for the eye") Only the two days that matter of a job: the one it starts and the one it ends, each on its day.
 * What's going on in between is the forecast's. A start is the dark green, an end the light one; not sure yet, only its outline */
const CAL_WEEKS = 5
type Mark = { key: string; id: string; day: string; starts: boolean; sure: boolean; crew?: PersonKey; plan?: Plan; note?: string }
/** the days jobs start and end: what's planned, as the forecast has it, and the days worked and gone by */
function marksOf(s: Store, plans: Plan[]): Mark[] {
  const one = oneCrew(s), out: Mark[] = []
  plans.forEach((p) => {
    if (p.kind === 'hold' || p.kind === 'none') return
    const x = { id: p.id, crew: p.crew, plan: p }, start = p.kind === 'coming' && p.late ? p.late : p.guess ? undefined : p.start
    if (start) out.push({ ...x, key: `${p.id}-s`, day: start, starts: true, sure: !p.pending, note: p.what })
    if (p.end && p.end !== start) out.push({ ...x, key: `${p.id}-e`, day: p.end, starts: false, sure: !p.about && !p.pending, note: p.what })
  })
  const from = new Map(plans.filter((p) => p.start).map((p) => [p.id, p.start!]))
  s.bookings.filter((b) => s.jobs[b.jobId] && b.end < TODAY && b.end < (from.get(b.jobId) || '9999')).forEach((b) => {
    const x = { id: b.jobId, crew: one(b.crew as PersonKey), sure: true, note: b.label === 'Return visit' ? 'Touch-ups' : undefined }
    out.push({ ...x, key: `${b.id}-s`, day: b.start, starts: true }); if (b.end !== b.start) out.push({ ...x, key: `${b.id}-e`, day: b.end, starts: false })
  })
  return out.sort((a, b) => a.day.localeCompare(b.day) || Number(b.starts) - Number(a.starts) || (s.jobs[a.id]?.name || '').localeCompare(s.jobs[b.id]?.name || '', 'en', { numeric: true }))
}
const markLook = (m: Pick<Mark, 'starts' | 'sure'>) => (m.starts ? (m.sure ? 'border-forest-700 bg-forest-700 text-[#f7f4ee]' : 'border-forest-700 bg-pure text-forest-800') : m.sure ? 'border-forest-100 bg-forest-100 text-forest-800' : 'border-forest-300 bg-pure text-forest-700')
const markSays = (m: Mark) => `${m.starts ? (m.note ? m.note : 'Starts') : m.sure ? 'Ends' : 'Ends about then'}${m.starts && !m.sure ? ', not confirmed' : ''}`

/** the height left for it under the page's head: when the weeks don't need all of it, they share it */
function useRoom(ref: React.RefObject<HTMLElement | null>) {
  const [h, setH] = React.useState(0)
  React.useLayoutEffect(() => {
    const f = () => { const el = ref.current; if (el) setH(Math.max(420, window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - 28)) }
    f(); window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [ref])
  return h
}
function CalGrid({ first }: { first: string }) {
  const s = useStore(), phone = usePhone(), plans = usePlans(), can = canPlan(s), box = React.useRef<HTMLElement>(null), room = useRoom(box), [open, setOpen] = React.useState('')
  const last = addDays(first, CAL_WEEKS * 7 - 1), marks = marksOf(s, plans).filter((m) => m.day >= first && m.day <= last), on = (d: string) => marks.filter((m) => m.day === d)
  const weeks = Array.from({ length: CAL_WEEKS }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(first, w * 7 + i)))
  /* a job pressed: its installer and its dates, the forecast's small window; gone by, or not his to plan: the job */
  const press = (m: Mark, el: React.ReactElement<{ onClick?: () => void }>) => (m.plan && can ? <DatesPop key={m.key} p={m.plan} plans={plans} open={open === m.key} onOpenChange={(o) => setOpen(o ? m.key : '')} trigger={el} /> : React.cloneElement(el, { key: m.key, onClick: () => s.open({ t: 'job', id: m.id }) }))
  const Swatch = ({ look, label }: { look: string; label: string }) => <span className="inline-flex items-center gap-2"><span className={cn('h-3 w-3 rounded-[0.25rem] border', look)} />{label}</span>
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <section ref={box} className="flex min-w-0 flex-col overflow-clip rounded-[0.875rem] border border-line bg-pure" style={{ '--sheet-bg': 'var(--color-pure)', ...(phone ? {} : { minHeight: room || undefined }) } as React.CSSProperties} data-cal={first}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-4 py-2.5 text-[0.875rem] text-ink-2" data-cal-key>
          <Swatch look={markLook({ starts: true, sure: true })} label="Starts" /><Swatch look={markLook({ starts: false, sure: true })} label="Ends" />
          {marks.some((m) => !m.sure) && <Swatch look="border-forest-500 bg-pure" label="Not sure yet" />}
        </div>
        <div className={cn('grid grid-cols-7 border-y border-line-2 bg-pure', STICKY_HEAD)}>
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="py-2 text-center text-[0.875rem] font-semibold text-muted" data-cal-dow={d}>{d}</div>)}
        </div>
        {weeks.map((days) => (
          <div key={days[0]} className="grid flex-1 grid-cols-7 border-b border-line-2 last:border-0" style={{ minHeight: phone ? '3.5rem' : '6rem' }} data-cal-week={days[0]}>
            {days.map((d, i) => (
              <div key={d} className={cn('flex min-w-0 flex-col gap-1 pb-1.5', i > 0 && !phone && 'border-l border-line-2', phone && 'items-center')} data-cal-day={d}>
                {/* the day pressed: who was where */}
                <button type="button" onClick={() => s.open({ t: 'crewday', day: d })} title="Who was where" className="mx-1.5 mt-1.5 inline-flex self-start rounded-full hover:bg-wash max-sm:mx-0 max-sm:self-center" data-cal-crew={d}>
                  <span className={cn('inline-flex h-7 min-w-7 items-center justify-center whitespace-nowrap rounded-full px-1.5 text-[0.875rem] font-semibold tnum', d === TODAY ? 'bg-forest-700 text-white' : d < TODAY || i === 0 || i === 6 ? 'text-faint' : 'text-ink-2')}>{!phone && (Number(d.slice(8)) === 1 || d === first) ? `${fmt(d, { month: 'short' })} ${Number(d.slice(8))}` : Number(d.slice(8))}</span>
                </button>
                {phone ? on(d).length > 0 && <span className="flex flex-wrap justify-center gap-[0.1875rem] px-0.5" aria-hidden>{on(d).slice(0, 6).map((m) => <span key={m.key} className={cn('h-[0.4375rem] w-[0.4375rem] rounded-full border', markLook(m))} data-cal-dot={m.id} />)}</span>
                  : on(d).map((m) => press(m, (
                    <button type="button" aria-label={`${s.jobs[m.id]?.name}: ${markSays(m)} ${md(m.day)}`} className={cn('mx-1.5 flex min-w-0 items-center gap-1.5 rounded-[0.5rem] border px-1.5 py-1 text-left text-[0.875rem] font-medium leading-tight outline-none transition-[filter] hover:brightness-[.96] focus-visible:ring-2 focus-visible:ring-brand-300', markLook(m))} data-cal-mark={m.id} data-starts={m.starts || undefined} data-sure={m.sure || undefined}>
                      {m.crew && <Avatar who={m.crew} size={20} className="max-xl:hidden" />}<span className="min-w-0 break-words">{s.jobs[m.id]?.name}{m.note ? `, ${m.note.toLowerCase()}` : ''}</span>
                    </button>
                  )))}
              </div>
            ))}
          </div>
        ))}
      </section>
      {/* a phone: the same, in words, day by day */}
      {phone && marks.length > 0 && (
        <section className="overflow-clip rounded-[0.875rem] border border-line bg-pure" data-cal-list>
          {marks.map((m, i) => press(m, (
            <button type="button" className={cn('row-hover flex min-h-[3.25rem] w-full min-w-0 items-center gap-3 px-4 py-2 text-left', i > 0 && 'border-t border-line-2')} data-cal-mark={m.id} data-starts={m.starts || undefined}>
              <span className="w-[3.25rem] shrink-0 text-[0.9375rem] tnum text-ink-2">{i === 0 || marks[i - 1].day !== m.day ? md(m.day) : ''}</span>
              <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full border', markLook(m))} aria-hidden />
              <span className="min-w-0 flex-1"><FitLine text={s.jobs[m.id]?.name || ''} className="block text-[1rem] font-medium leading-tight text-ink" /><span className="block text-[0.875rem] leading-snug text-muted">{markSays(m)}</span></span>
              {m.crew && <Avatar who={m.crew} size={26} />}
            </button>
          )))}
        </section>
      )}
    </div>
  )
}

/* ================= ready to book — from Today, in a window ================= */
export function ReadyToBookModal({ level }: { level: number }) {
  const s = useStore()
  /* won and not on the calendar: the ones with a day to start by and no installer, the soonest on top; then the ones with no day yet */
  const won = rowsOf(s).filter((r) => !s.bookings.some((b) => b.jobId === r.j.id)), noDate = won.filter((r) => !r.p.targetISO)
  const items = won.filter((r) => r.p.targetISO && (!r.p.installer || r.p.installer === 'tbd')).map((r) => ({ jobId: r.j.id, start: r.p.targetISO! < TODAY ? TODAY : r.p.targetISO! })).sort((a, b) => a.start.localeCompare(b.start))
  /* each installer once ("LEO" is Leo) */
  const one = oneCrew(s)
  const busyThisWeek = new Set(s.bookings.filter((b) => b.start <= addDays(MONDAY, 4) && b.end >= TODAY).map((b) => one(b.crew as PersonKey)))
  const free = Array.from(new Set(CREWS.map((c) => one(c)!))).filter((c) => !busyThisWeek.has(c))
  return (
    <Modal level={level} size="lg" onClose={s.close} title="Ready to book" sub="Won and ready, no installer yet. Pick one and it lands on the calendar.">
      {free.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl bg-ok-50/70 px-3.5 py-2.5 text-[0.84375rem] text-ink-2">
          <span className="font-semibold text-ok-700">Free this week:</span>
          {free.map((c) => <span key={c} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 font-semibold ring-1 ring-ok-100"><Avatar who={c} size={18} />{PEOPLE[c].short}</span>)}
        </div>
      )}
      <div className="flex flex-col divide-y divide-line-2 overflow-hidden rounded-2xl border border-line">
        {[...items.map((i) => ({ id: i.jobId, when: i.start })), ...noDate.map((r) => ({ id: r.j.id, when: '' }))].map((x) => {
          const j = s.jobs[x.id]
          return (
            <div key={x.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex w-[3.375rem] shrink-0 flex-col items-center rounded-lg bg-wash py-1 leading-tight">
                <span className="text-[0.71875rem] font-semibold text-muted">{x.when ? fmt(x.when, { month: 'short' }) : 'Date'}</span>
                <span className="text-[0.9375rem] font-bold tnum text-ink">{x.when ? Number(x.when.slice(8)) : 'TBD'}</span>
              </span>
              <button onClick={() => s.open({ t: 'job', id: x.id })} className="min-w-0 flex-1 text-left">
                <span className="block truncate text-[0.90625rem] font-semibold text-ink hover:text-brand-700">{j?.name}</span>
                <span className="block truncate text-[0.78125rem] text-muted">{j?.client}{x.when ? ` · can start ${fmt(x.when, { weekday: 'short', month: 'short', day: 'numeric' })}` : ' · start date to set'}</span>
              </button>
              <Button size="sm" variant="primary" onClick={() => s.open({ t: 'book', jobId: x.id })}>Pick installer</Button>
            </div>
          )
        })}
        {!items.length && !noDate.length && <div className="px-4 py-8 text-center text-[0.875rem] text-muted">Every ready project has an installer.</div>}
      </div>
    </Modal>
  )
}
