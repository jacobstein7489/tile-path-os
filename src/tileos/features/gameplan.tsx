/* Schedule: what's ahead, on the whole screen (Dec 31, 12:48, Jacob: "why this calendar so small… we can make this even simpler, clean. This
 * should be my forecast kind of schedule of upcoming jobs"). Two views of the same jobs, both from this week on:
 *   Forecast: a line a job, its weeks across (forecast.tsx).
 *   Calendar: five weeks from this one (it was the month: on the 31st that's all gone by). A job is one bar, to the day it ends, an
 *     installer's jobs together in his color, in the same order every week. Every job is there, no "+11 more". Tap a bar: its installer and its dates, the same small window as the
 *     forecast's. Tap a day: who was where that day (crewday.tsx).
 * (The week with a row for each installer, and the "Ready to book" list beside it, went: both are in the forecast.) */
import * as React from 'react'
import { ChevronRight, PauseCircle } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Avatar, Button, Segmented } from '@/tileos/components/ui/core'
import { Tip, Modal } from '@/tileos/components/ui/overlay'
import { Page, DateStep, STICKY_HEAD } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, CREWS, type PersonKey } from '@/tileos/data/model'
import { rowsOf } from './upcoming'
import { TODAY, MONDAY, addDays, md } from '@/tileos/lib/today'
import { usePhone } from '@/tileos/lib/phone'
import { peopleOn } from './crewsaid'
import { crewColor, oneCrew } from './crewlook'
import { AheadList, DatesPop, Forecast, barFill, daysWords, mondayOf, planColor, planWords, shownEnd, usePlans, type Plan } from './forecast'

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

/* ================= the calendar ================= */
const CAL_WEEKS = 5
type Bar = { key: string; id: string; crew?: PersonKey; start: string; end: string; plan?: Plan }
/** the days worked and gone by, and what's going and coming just as the forecast has it: one bar a job */
function barsOf(s: Store, plans: Plan[]): Bar[] {
  const one = oneCrew(s), now = plans.filter((p) => p.start).map((p): Bar => ({ key: p.id, id: p.id, crew: p.crew, start: p.guess ? addDays(p.start!, -1) : p.start!, end: shownEnd(p), plan: p })), from = new Map(now.map((b) => [b.id, b.start]))
  const past = s.bookings.filter((b) => s.jobs[b.jobId] && b.end < TODAY && b.end < (from.get(b.jobId) || '9999')).map((b): Bar => ({ key: b.id, id: b.jobId, crew: one(b.crew as PersonKey), start: b.start, end: b.end }))
  return [...past, ...now]
}
/** an installer's jobs together, the soonest to end first; then the ones nobody's on; then what's on hold */
const inOrder = (a: Bar, b: Bar) => Number(a.plan?.kind === 'hold') - Number(b.plan?.kind === 'hold') || Number(!a.crew) - Number(!b.crew) || (a.crew && b.crew ? PEOPLE[a.crew].short.localeCompare(PEOPLE[b.crew].short) : 0) || a.end.localeCompare(b.end) || a.key.localeCompare(b.key)
const barSays = (b: Bar) => [b.crew ? PEOPLE[b.crew]?.short : '', b.plan ? planWords(b.plan) : daysWords(b.start, b.end)].filter(Boolean).join(', ')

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
  const s = useStore(), phone = usePhone(), plans = usePlans(), bars = barsOf(s, plans).sort(inOrder), box = React.useRef<HTMLElement>(null), room = useRoom(box), [open, setOpen] = React.useState('')
  const rem = typeof window === 'undefined' ? 15 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 15, HEAD = Math.round(rem * 2.1), LANE = Math.round(rem * (phone ? 1.45 : 1.75))
  const weeks = Array.from({ length: CAL_WEEKS }, (_, w) => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(first, w * 7 + i)), a = days[0], z = days[6]
    return { days, lanes: bars.filter((b) => b.end >= a && b.start <= z).map((b) => ({ b, start: b.start < a ? a : b.start, end: b.end > z ? z : b.end })) }
  })
  const seen = weeks.flatMap((w) => w.lanes), inView = Array.from(new Set(seen.filter((x) => x.b.crew && x.b.plan?.kind !== 'hold').map((x) => x.b.crew!))), held = seen.some((x) => x.b.plan?.kind === 'hold')
  return (
    <section ref={box} className="flex min-w-0 flex-col overflow-clip rounded-[0.875rem] border border-line bg-pure" style={{ '--sheet-bg': 'var(--color-pure)', ...(phone ? {} : { minHeight: room || undefined }) } as React.CSSProperties} data-cal={first}>
      {(inView.length > 0 || held) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-line-2 px-4 py-2.5 text-[0.875rem] text-ink-2" data-crew-key>
          {inView.map((c) => <span key={c} className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-[0.1875rem]" style={{ background: crewColor(c).bar }} />{PEOPLE[c]?.short || c}</span>)}
          {held && <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-[0.1875rem] bg-[#c3c7cf]" />On hold</span>}
        </div>
      )}
      <div className={cn('grid grid-cols-7 border-b border-line-2 bg-pure', STICKY_HEAD)}>
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => <div key={d} className={cn('py-2 text-center text-[0.875rem] font-semibold text-muted', i > 0 && 'border-l border-line-2')} data-cal-dow={d}>{d}</div>)}
      </div>
      {weeks.map(({ days, lanes }) => {
        const a = days[0], z = days[6]
        return (
          <div key={a} className="relative flex-1 border-b border-line-2 last:border-0" style={{ minHeight: HEAD + Math.max(1, lanes.length) * LANE + 8 }} data-cal-week={a}>
            <div className="absolute inset-0 grid grid-cols-7">
              {days.map((d, i) => {
                const n = peopleOn(s, d)
                return (
                  <div key={d} className={cn('relative min-w-0', i > 0 && 'border-l border-line-2', (i === 0 || i === 6) && 'bg-[rgba(28,27,24,.022)]')} data-cal-day={d}>
                    {/* tap the day: who was where; how many people worked */}
                    <button type="button" onClick={() => s.open({ t: 'crewday', day: d })} className="mx-1.5 mt-1 inline-flex min-w-0 items-center gap-1.5 rounded-full hover:text-brand-600 max-sm:mx-0.5" data-cal-crew={d}>
                      <span className={cn('inline-flex h-6 min-w-6 items-center justify-center whitespace-nowrap rounded-full px-1 text-[0.875rem] font-semibold tnum', d === TODAY ? 'bg-brand-600 text-white' : d < TODAY ? 'text-faint' : 'text-ink-2')}>{Number(d.slice(8)) === 1 || d === first ? <><span className="max-sm:hidden">{fmt(d, { month: 'short' })}&nbsp;</span>{Number(d.slice(8))}</> : Number(d.slice(8))}</span>
                      {n != null && <span className="truncate text-[0.8125rem] text-muted tnum max-lg:hidden" data-cal-people={n}>{n} {n === 1 ? 'person' : 'people'}</span>}
                    </button>
                  </div>
                )
              })}
            </div>
            {lanes.map(({ b, start, end }, li) => {
              const si = days.indexOf(start), ei = days.indexOf(end), left = b.start < a || (!!b.plan?.guess && b.start <= a), right = b.end > z, key = b.key + a, name = s.jobs[b.id]?.name, p = b.plan, c = planColor(p || { kind: 'going', crew: b.crew }), hold = p?.kind === 'hold', fades = !!p && !right && (!p.end || p.about)
              const bar = (
                <button type="button" onClick={p ? undefined : () => s.open({ t: 'job', id: b.id })} data-cal-bar={b.id} aria-label={`${name}: ${barSays(b)}`}
                  className={cn('absolute flex min-w-0 items-center gap-1.5 overflow-hidden px-2.5 text-left text-[0.875rem] font-semibold leading-none outline-none transition-[filter] hover:brightness-[.97] focus-visible:ring-2 focus-visible:ring-brand-300 max-sm:px-1 max-sm:text-[0.75rem]', left ? 'rounded-l-none' : 'rounded-l-md', right || fades ? 'rounded-r-none' : 'rounded-r-md')}
                  style={{ color: c.text, ...barFill(c, { dashed: p?.pending, fades: fades ? 55 : 0, edge: !left }), left: `calc(${(si / 7) * 100}% + ${left ? 0 : 3}px)`, width: `calc(${((ei - si + 1) / 7) * 100}% - ${(left ? 0 : 3) + (right ? 0 : 3)}px)`, top: HEAD + li * LANE, height: LANE - 3 }}>
                  {hold && <PauseCircle className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{name}</span>
                  {b.crew && ei - si >= 2 && <span className="shrink-0 font-medium opacity-70 max-lg:hidden">{PEOPLE[b.crew].short}</span>}
                  {right && <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60" />}
                </button>
              )
              return p ? <DatesPop key={key} p={p} plans={plans} open={open === key} onOpenChange={(o) => setOpen(o ? key : '')} trigger={bar} /> : <Tip key={key} label={`${name}: ${barSays(b)}`}>{bar}</Tip>
            })}
          </div>
        )
      })}
    </section>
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
