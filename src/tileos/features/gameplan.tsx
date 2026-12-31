/* Schedule: what's ahead, on the whole screen (Dec 31, 12:48, Jacob: "why this calendar so small… we can make this even simpler, clean. This
 * should be my forecast kind of schedule of upcoming jobs"). Two views of the same jobs:
 *   Forecast: week by week, a line a job (forecast.tsx).
 *   Month: a calendar, Sunday to Saturday, as wide and as tall as the screen; a job is one bar, in its installer's color, from the day it
 *     started to the day it ends. As many bars a day as the screen has room for. Tap a bar: its installer and its dates, the same small
 *     window as the forecast's. Tap a day: who was where that day (crewday.tsx).
 * (The week with a row for each installer, and the "Ready to book" list beside it, went: both are in the forecast.) */
import * as React from 'react'
import { ChevronRight, PauseCircle } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Avatar, Button, Segmented } from '@/tileos/components/ui/core'
import { Tip, Pop, Modal } from '@/tileos/components/ui/overlay'
import { Page, DateStep } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, CREWS, type PersonKey } from '@/tileos/data/model'
import { rowsOf } from './upcoming'
import { TODAY, MONDAY, addDays, dow, md } from '@/tileos/lib/today'
import { usePhone } from '@/tileos/lib/phone'
import { peopleOn } from './crewsaid'
import { crewColor, oneCrew } from './crewlook'
import { AheadList, DatesPop, Forecast, daysWords, mondayOf, plansOf, shownEnd, usePlans, type Plan } from './forecast'

type View = 'ahead' | 'month'
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', o)
/** the Sunday a week starts on, like Google Calendar */
const sundayOf = (iso: string) => addDays(iso, -dow(iso))
/* the weekend, and the days of the month before or after: barely shaded */
const WEEKEND = 'bg-[rgba(28,27,24,.022)]', OUT_DAY = 'bg-[rgba(28,27,24,.04)]'

/** stack what overlaps into lanes */
function lanesOf<T extends { start: string; end: string }>(items: T[]) {
  const lanes: T[][] = []
  ;[...items].sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end)).forEach((b) => {
    const lane = lanes.find((l) => l[l.length - 1].end < b.start)
    if (lane) lane.push(b)
    else lanes.push([b])
  })
  return lanes
}

export function GamePlanPage() {
  const phone = usePhone()
  const [view, setViewRaw] = React.useState<View>(() => { try { return localStorage.getItem('sched-view') === 'month' ? 'month' : 'ahead' } catch { return 'ahead' } })
  const [anchor, setAnchor] = React.useState(TODAY), [weeks, setWeeks] = React.useState(8)
  const setView = (v: View) => { setViewRaw(v); setAnchor(TODAY); try { localStorage.setItem('sched-view', v) } catch { /* private window */ } }
  const month = view === 'month', from = mondayOf(anchor), now = mondayOf(TODAY)
  /* the arrows: a month, or four weeks of what's ahead */
  const shift = (n: number) => {
    if (!month) return setAnchor(addDays(from, n * 28))
    const y = +anchor.slice(0, 4), m = +anchor.slice(5, 7) - 1 + n, d = new Date(Date.UTC(y, m, 15))
    setAnchor(d.toISOString().slice(0, 10))
  }
  const here = month ? anchor.slice(0, 7) === TODAY.slice(0, 7) : from === now
  return (
    <Page title="Schedule" bare wide actions={
      <div className="flex w-full flex-wrap items-center gap-2" data-sched-bar>
        {(month || !phone) && <DateStep label={month ? fmt(anchor.slice(0, 7) + '-01', { month: 'long', year: 'numeric' }) : `${md(from)} – ${md(addDays(from, weeks * 7 - 1))}`} onBack={() => shift(-1)} onForward={() => shift(1)} today={here ? undefined : () => setAnchor(TODAY)} />}
        <span className="contents" data-sched-view>
          <Segmented<View> value={view} onChange={setView} className={phone ? 'h-11 w-full [&>button]:flex-1 [&>button]:justify-center' : 'ml-auto h-9 [&>button]:whitespace-nowrap'} items={[{ key: 'ahead', label: 'Forecast' }, { key: 'month', label: 'Month' }]} />
        </span>
      </div>
    }>
      {month ? <MonthGrid anchor={anchor} /> : phone ? <AheadList /> : <Forecast from={from} onWeeks={setWeeks} />}
    </Page>
  )
}

/* ================= the month ================= */
type Bar = { key: string; id: string; crew?: PersonKey; start: string; end: string; hold?: string; soft?: boolean; fades?: boolean; plan?: Plan }
/** the days worked and gone by, and what's going and coming just as the forecast has it: one bar a job */
function barsOf(s: Store, plans: Plan[]): Bar[] {
  const one = oneCrew(s)
  const now = plans.filter((p) => p.start).map((p): Bar => ({ key: p.id, id: p.id, crew: p.crew, start: p.start!, end: shownEnd(p), hold: p.kind === 'hold' ? p.job.hold?.reason || 'On hold' : undefined, soft: p.about || p.pending, fades: !p.end, plan: p }))
  const from = new Map(now.map((b) => [b.id, b.start]))
  const past = s.bookings.filter((b) => s.jobs[b.jobId] && b.end < TODAY && b.end < (from.get(b.jobId) || '9999')).map((b): Bar => ({ key: b.id, id: b.jobId, crew: one(b.crew as PersonKey), start: b.start, end: b.end }))
  return [...past, ...now]
}
const barLook = (b: Bar): React.CSSProperties => {
  if (b.hold) return { background: '#e9ebef', color: '#5b5f68' }
  const c = crewColor(b.crew)
  return b.soft ? { background: `color-mix(in srgb, ${c.bg} 55%, transparent)`, border: `1px dashed ${c.bar}`, color: c.text } : { background: c.bg, boxShadow: `inset 0.1875rem 0 0 ${c.bar}`, color: c.text }
}
const barSays = (b: Bar) => [b.crew ? PEOPLE[b.crew]?.short : '', b.hold || (b.plan ? (b.plan.about ? `about ${md(b.end)}` : b.plan.end ? daysWords(b.start, b.end) : `from ${md(b.start)}, no end date`) : daysWords(b.start, b.end)), b.plan?.pending ? 'not confirmed' : ''].filter(Boolean).join(', ')

/** the height left for the calendar under the page's head: as many bars a day as fit in it */
function useRoom(ref: React.RefObject<HTMLElement | null>) {
  const [h, setH] = React.useState(0)
  React.useLayoutEffect(() => {
    const f = () => { const el = ref.current; if (el) setH(Math.max(420, window.innerHeight - (el.getBoundingClientRect().top + window.scrollY) - 28)) }
    f(); window.addEventListener('resize', f)
    return () => window.removeEventListener('resize', f)
  }, [ref])
  return h
}
function MonthGrid({ anchor }: { anchor: string }) {
  const s = useStore(), phone = usePhone(), plans = usePlans(), bars = barsOf(s, plans), box = React.useRef<HTMLElement>(null), room = useRoom(box)
  const m = anchor.slice(0, 7), first = m + '-01', last = addDays(addDays(m + '-28', 4).slice(0, 7) + '-01', -1), [open, setOpen] = React.useState('')
  const rem = typeof window === 'undefined' ? 15 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 15, HEAD = Math.round(rem * 2.1), LANE = Math.round(rem * (phone ? 1.35 : 1.6))
  const weeks: { days: string[]; lanes: { b: Bar; start: string; end: string }[][] }[] = []
  for (let sun = sundayOf(first); sun <= last; sun = addDays(sun, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(sun, i)), a = days[0], z = days[6]
    weeks.push({ days, lanes: lanesOf(bars.filter((b) => b.end >= a && b.start <= z).map((b) => ({ b, start: b.start < a ? a : b.start, end: b.end > z ? z : b.end }))) })
  }
  /* the whole month on one screen: the bars that fit, shared out so a quiet week leaves its room to a busy one; the rest "+2 more" */
  const spare = Math.floor((room - rem * 2.4 - weeks.length * (HEAD + 8)) / LANE)
  let max = phone ? 4 : 4
  while (!phone && max < 40 && weeks.reduce((n, w) => n + Math.min(w.lanes.length, max + 1), 0) <= spare) max++
  const inView = Array.from(new Set(weeks.flatMap((w) => w.lanes.flat()).filter((x) => !x.b.hold && x.b.crew).map((x) => x.b.crew!))), held = weeks.some((w) => w.lanes.flat().some((x) => x.b.hold))
  return (
    <section ref={box} className="flex min-w-0 flex-col overflow-clip rounded-[0.875rem] border border-line bg-pure" style={phone ? undefined : { minHeight: room || undefined }} data-month={max}>
      {(inView.length > 0 || held) && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-line-2 px-4 py-2.5 text-[0.875rem] text-ink-2" data-crew-key>
          {inView.map((c) => <span key={c} className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-[0.1875rem]" style={{ background: crewColor(c).bar }} />{PEOPLE[c]?.short || c}</span>)}
          {held && <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-[0.1875rem] bg-[#c3c7cf]" />On hold</span>}
        </div>
      )}
      <div className="grid grid-cols-7 border-b border-line-2">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => <div key={d} className={cn('py-2 text-center text-[0.875rem] font-semibold text-muted', i > 0 && 'border-l border-line-2', (i === 0 || i === 6) && WEEKEND)} data-month-dow={d}>{d}</div>)}
      </div>
      {weeks.map(({ days, lanes }) => {
        const a = days[0], z = days[6], shown = lanes.length > max ? lanes.slice(0, max) : lanes, hidden = lanes.slice(shown.length).flat(), gone = z < TODAY
        return (
          <div key={a} className={cn('relative border-b border-line-2 last:border-0', !gone && 'flex-1')} style={{ minHeight: HEAD + Math.max(1, shown.length) * LANE + (hidden.length ? Math.round(rem * 1.3) : 8) }} data-month-week={a}>
            <div className="absolute inset-0 grid grid-cols-7">
              {days.map((d, i) => {
                const out = d.slice(0, 7) !== m, more = hidden.filter((h) => h.start <= d && h.end >= d), n = out ? null : peopleOn(s, d)
                return (
                  <div key={d} className={cn('relative min-w-0', i > 0 && 'border-l border-line-2', out ? OUT_DAY : (i === 0 || i === 6) && WEEKEND)} data-month-day={d}>
                    {/* tap the day: who was where; how many people worked */}
                    <button type="button" onClick={() => s.open({ t: 'crewday', day: d })} className="mx-1.5 mt-1 inline-flex min-w-0 items-center gap-1.5 rounded-full hover:text-brand-600 max-sm:mx-0.5" data-month-crew={d}>
                      <span className={cn('inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[0.875rem] font-semibold tnum', d === TODAY ? 'bg-brand-600 text-white' : out ? 'text-faint' : 'text-ink-2')}>{Number(d.slice(8)) === 1 ? <><span className="max-sm:hidden">{fmt(d, { month: 'short' })}&nbsp;</span>1</> : Number(d.slice(8))}</span>
                      {n != null && <span className="truncate text-[0.8125rem] text-muted tnum max-lg:hidden" data-month-people={n}>{n} {n === 1 ? 'person' : 'people'}</span>}
                    </button>
                    {more.length > 0 && (
                      <Pop width={300} trigger={<button type="button" data-month-more className="absolute bottom-0.5 left-2 whitespace-nowrap text-[0.8125rem] font-semibold text-muted hover:text-brand-600 max-sm:left-1">+{more.length}<span className="max-sm:hidden"> more</span></button>}>
                        <div className="p-1.5"><div className="text-[0.9375rem] font-semibold text-ink">{fmt(d, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
                          <div className="mt-2 flex flex-col gap-1.5">{lanes.flat().filter((x) => x.start <= d && x.end >= d).map((x) => (
                            <button key={x.b.key} type="button" onClick={() => s.open({ t: 'job', id: x.b.id })} className="flex w-full min-w-0 flex-col rounded-md px-3 py-1.5 text-left hover:brightness-[.97]" style={barLook(x.b)}><span className="text-[0.875rem] font-semibold leading-snug">{s.jobs[x.b.id]?.name}</span><span className="text-[0.8125rem] leading-snug opacity-80">{barSays(x.b)}</span></button>
                          ))}</div>
                        </div>
                      </Pop>
                    )}
                  </div>
                )
              })}
            </div>
            {shown.map((lane, li) => lane.map(({ b, start, end }) => {
              const si = days.indexOf(start), ei = days.indexOf(end), left = b.start < a, right = b.end > z, key = b.key + a, name = s.jobs[b.id]?.name, look = barLook(b)
              const bar = (
                <button type="button" onClick={b.plan ? undefined : () => s.open({ t: 'job', id: b.id })} data-month-bar={b.id} aria-label={`${name}: ${barSays(b)}`}
                  className={cn('absolute flex min-w-0 items-center gap-1.5 overflow-hidden px-2.5 text-left text-[0.8125rem] font-semibold leading-none outline-none transition-[filter] hover:brightness-[.97] focus-visible:ring-2 focus-visible:ring-brand-300 max-sm:px-1 max-sm:text-[0.6875rem]', left ? 'rounded-l-none' : 'rounded-l-md', right || b.fades ? 'rounded-r-none' : 'rounded-r-md')}
                  style={{ ...look, ...(left && !b.soft && !b.hold ? { boxShadow: 'none' } : {}), ...(b.fades && !right ? { background: `linear-gradient(to right, ${b.hold ? '#e9ebef' : crewColor(b.crew).bg} 55%, transparent)` } : {}), left: `calc(${(si / 7) * 100}% + ${left ? 0 : 3}px)`, width: `calc(${((ei - si + 1) / 7) * 100}% - ${(left ? 0 : 3) + (right ? 0 : 3)}px)`, top: HEAD + li * LANE, height: LANE - 3 }}>
                  {b.hold && <PauseCircle className="h-3.5 w-3.5 shrink-0" />}
                  <span className="truncate">{name}</span>
                  {b.crew && ei - si >= 2 && <span className="shrink-0 font-medium opacity-70 max-lg:hidden">{PEOPLE[b.crew].short}</span>}
                  {right && <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 opacity-60" />}
                </button>
              )
              return b.plan ? <DatesPop key={key} p={b.plan} plans={plans} open={open === key} onOpenChange={(o) => setOpen(o ? key : '')} trigger={bar} /> : <Tip key={key} label={`${name}: ${barSays(b)}`}>{bar}</Tip>
            }))}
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
