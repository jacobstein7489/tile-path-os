/* Progress billing — what to bill each client for the week, worked out from the daily updates (the way installer pay is).
 * Billing → "Progress to bill": pick the week, see every project's work that week and what it can be billed;
 * one click makes the progress bill. A project's week opens in a window with every wall and floor that moved. */
import * as React from 'react'
import { Check, Receipt, Undo2, FileText, Info } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Button, BAR_MAIN } from '@/tileos/components/ui/core'
import { PX, STICKY_HEAD, HEAD_ROW, EVEN, evenVars } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney, type Tone } from '@/tileos/data/model'
import { smp } from '@/tileos/lib/save'
import { weekDays, weekRange } from './pay'
import { WeekPicker } from './pay-page'
import { EstTag, type TagCat } from './qbestlist'
import { FootSum, Say, SumBar, SumRow, WorkCard } from './greenwin'
import { PoShell } from './poview'
import { billWhere } from './job/money-tab'
import { openRoom } from './field'
import {
  billWeeks, weekBills, weekBill, weekOfKey, billTotal, cosDefault, makeBill, makeAllBills, undoBill, billStep,
  DEPOSIT_WAY, LAST_WEEK, type WeekBill,
} from './progressbill'

/* ---------------- the weeks, for the dropdown ---------------- */
type WTile = { key: string; label: string; tag?: string; tone: Tone & ('info' | 'warn' | 'bad' | 'ok' | 'neutral'); status: string; amount?: number }
function weekTiles(s: Store): WTile[] {
  return billWeeks(s)
    .map((w): WTile => {
      const rows = weekBills(s, w)
      const toBill = rows.filter((r) => r.state === 'tobill')
      const made = rows.filter((r) => r.state === 'billed')
      return {
        key: w.key,
        label: w.label,
        tag: w.current ? 'This week' : w.key === LAST_WEEK.key ? 'Last week' : undefined,
        tone: w.current ? 'info' : toBill.length ? 'warn' : made.length ? 'ok' : 'neutral',
        status: w.current ? 'So far' : toBill.length ? `${toBill.length} to bill` : made.length ? 'Billed' : rows.length ? 'Nothing to bill' : 'No work logged',
        amount: w.current ? rows.reduce((n, r) => n + r.weekAmount, 0) || undefined : toBill.length ? toBill.reduce((n, r) => n + billTotal(r), 0) : made.length ? made.reduce((n, r) => n + (r.bill?.amount || 0), 0) : undefined,
      }
    })
    .reverse()
}

/** what a row says about where it stands: one word, in the same tag as everywhere */
function rowStatus(r: WeekBill): { label: string; cat: TagCat } {
  if (r.state === 'billed') return r.bill ? { label: billWhere(r.bill).word, cat: billWhere(r.bill).cat } : { label: 'Billed', cat: 'approved' }
  return ({ running: { label: 'This week', cat: 'sent' }, tobill: { label: 'To bill', cat: 'revision' }, deposit: { label: 'Deposit covers it', cat: 'quiet' }, ahead: { label: 'Up to date', cat: 'approved' }, later: { label: 'Billed after', cat: 'approved' }, final: { label: 'On the final bill', cat: 'quiet' }, noprice: { label: 'No price', cat: 'bad' } } as const)[r.state]
}

/* ---------------- Billing → Progress to bill ---------------- */
export function ProgressToolbar({ week, onWeek }: { week: string; onWeek: (k: string) => void }) {
  const s = useStore()
  const tiles = weekTiles(s)
  const w = weekOfKey(week)
  const rows = weekBills(s, w)
  const toBill = rows.filter((r) => r.state === 'tobill')
  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
      <WeekPicker weeks={tiles} value={week} onChange={onWeek} />
      {w.current && <span className="text-[0.875rem] text-muted">Bill it Monday</span>}
      {/* (Dec 10) a phone: the amount alone beside its status ("3 to bill · $39,120") and the button at the end of that
          line — one line, nothing wrapping in two */}
      <span className="ml-auto flex items-center gap-3 text-[0.8125rem] text-muted max-md:ml-0 max-md:flex-1">
        <span className="whitespace-nowrap">
          <span className="max-md:hidden">{rows.length} {rows.length === 1 ? 'project' : 'projects'} ·{' '}</span>
          <b className="font-semibold tnum text-ink max-md:text-[0.9375rem]">{fmtMoney(w.current ? rows.reduce((n, r) => n + r.weekAmount, 0) : toBill.reduce((n, r) => n + billTotal(r), 0))}</b>
          <span className="max-md:hidden">{w.current ? ' installed so far' : ' to bill'}</span>
        </span>
        {toBill.length > 0 && <Button variant="primary" icon={<Check />} onClick={() => (toBill.length > 1 ? makeAllBills(week) : makeBill(toBill[0].jobId, week))} className={cn(BAR_MAIN, 'max-md:ml-auto')} data-make-bills>{toBill.length > 1 ? `Make all ${toBill.length} bills` : 'Make the bill'}</Button>}
      </span>
    </div>
  )
}

const COLS = cn('grid grid-cols-[minmax(0,1fr)_7.5rem_10.5rem_8.25rem_8.5rem] items-center gap-4 lg:gap-x-6 max-lg:grid-cols-[minmax(0,1fr)_auto]', EVEN)
/** on a wide screen: each column its room, the rest shared evenly */
const WIDE = evenVars([14, 7, 10.5, 8.25, 8.5], { fixedLast: true })
export function ProgressList({ week }: { week: string }) {
  const s = useStore()
  const w = weekOfKey(week)
  const rows = weekBills(s, w)
  return (
    <div style={WIDE}>
      <div className={cn(COLS, HEAD_ROW, 'max-lg:hidden', PX, STICKY_HEAD)}>
        <span>Project</span>
        <span className="text-right">Work this week</span>
        <span>Installed · billed</span>
        <span>Status</span>
        <span className="text-right">To bill</span>
      </div>
      {rows.map((r) => <BillLine key={r.jobId} r={r} />)}
      {!rows.length && <div className={cn('py-8 text-center text-[0.84375rem] text-muted', PX)}>{w.current ? 'No daily updates yet this week. It fills in as the site manager sends them.' : 'No work logged that week.'}</div>}
      <div className={cn('flex items-start gap-2 border-t border-line-2 bg-wash/60 py-3 text-[0.78125rem] leading-snug text-muted', PX)}>
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>
          What got installed (from the daily updates), less {s.rules.retainage}% retainage and what’s already billed. The deposit comes off {DEPOSIT_WAY[s.rules.depositOff || 'first'].label.toLowerCase()}.{smp(' Sample amounts.')}
        </span>
      </div>
    </div>
  )
}

/** one project's week: where it stands is its tag; its bill is made on top, for all of them, or inside */
function BillLine({ r }: { r: WeekBill }) {
  const s = useStore()
  const job = s.jobs[r.jobId]
  if (!job) return null
  const st = rowStatus(r)
  const open = () => s.open({ t: 'progress', jobId: r.jobId, week: r.week.key })
  const cos = cosDefault(r.cos)
  const total = billTotal(r)
  const rooms = new Set(r.lines.map((l) => l.room)).size
  const billedPct = r.contract ? Math.min(100, Math.round((r.before / r.contract) * 100)) : 0
  return (
    <div role="button" aria-label={`${job.name}. Open the week`} tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open() }} className={cn(COLS, 'min-h-[3rem] cursor-pointer border-t border-line-2 bg-white py-1.5 transition-colors first:border-t-0 row-hover', PX)}>
      <span className="min-w-0">
        {/* (Dec 10) a phone: both lines wrap — never cut with "…" */}
        <span className="block truncate text-[0.9375rem] text-ink max-lg:whitespace-normal max-lg:break-words">{job.name}</span>
        {/* the client; how many days and rooms moved go under the week's amount (a phone: here, it has no column) */}
        <span className="block truncate text-[0.8125rem] text-muted max-lg:whitespace-normal">
          {job.client}
          <span className="lg:hidden">{r.days ? ` · ${r.days} ${r.days === 1 ? 'day' : 'days'} · ${rooms} ${rooms === 1 ? 'room' : 'rooms'}` : ' · nothing moved'}</span>
        </span>
      </span>
      <span className="text-right tnum max-lg:hidden" data-week-work>
        {r.weekAmount ? <span className="block text-[0.875rem] text-ink-2">{fmtMoney(r.weekAmount)}</span> : null}
        <span className="block whitespace-nowrap text-[0.75rem] text-muted">{r.days ? `${r.days} ${r.days === 1 ? 'day' : 'days'} · ${rooms} ${rooms === 1 ? 'room' : 'rooms'}` : 'Nothing moved'}</span>
      </span>
      <span className="min-w-0 max-lg:hidden">
        <span className="flex h-1.5 overflow-hidden rounded-full bg-wash-2">
          <span className="h-full bg-brand-500" style={{ width: `${billedPct}%` }} />
          <span className="h-full bg-warn-300" style={{ width: `${Math.max(0, Math.min(100, r.pct) - billedPct)}%` }} />
        </span>
        <span className="mt-1 block truncate text-[0.75rem] text-muted"><b className="font-semibold text-ink-2">{r.pct}%</b> in · {billedPct}% billed</span>
      </span>
      <span className="max-lg:hidden"><EstTag cat={st.cat} word={st.label} /></span>
      <span className="text-right">
        {r.state === 'tobill' ? (
          <>
            <span className="block text-[0.9375rem] font-semibold tnum text-ink">{fmtMoney(total)}</span>
            {cos.length > 0 && <span className="block break-words text-[0.75rem] text-muted">with {cos.map((c) => c.title.split(' · ')[0]).join(', ')}</span>}
          </>
        ) : <span className="block text-[0.9375rem] font-medium tnum text-ink-2">{r.state === 'billed' && r.bill ? fmtMoney(r.bill.amount || 0) : '–'}</span>}
        <span className="mt-1 hidden justify-end max-lg:flex"><EstTag cat={st.cat} word={st.label} /></span>
      </span>
    </div>
  )
}

/* ================= one project's week ================= */
const PAID = '#7fae95', NOW = '#d9b45a', HELD = '#b9b2a4'
const pctOf = (n: number, of: number) => (of ? Math.max(0, Math.min(100, (n / of) * 100)) : 0)
const canBillCOs = (r: WeekBill) => ['tobill', 'deposit', 'ahead'].includes(r.state)
/** how the bill adds up, from the contract down to this bill: on the green beside the work (a computer), on paper under it (a phone) */
function AddsUp({ r, own, coIds, onCo }: { r: WeekBill; own?: WeekBill['bill']; coIds: string[]; onCo: (id: string) => void }) {
  const s = useStore(), b = own?.bill, job = s.jobs[r.jobId], less = (n: number) => (n ? `−${fmtMoney(n)}` : fmtMoney(0))
  const est = s.estimates.find((e) => e.jobId === r.jobId && e.status === 'approved')
  /* no price: nothing to work out yet, only what's missing */
  if (!b && r.state === 'noprice') return <dl className="m-0 flex flex-col gap-2" data-bill-adds><SumRow k="Contract" v="Not set" bad />{r.before > 0 && <SumRow k="Billed before" v={fmtMoney(r.before)} />}</dl>
  return (
    <div data-bill-adds>
      <SumBar className="mb-4" parts={[{ pct: pctOf(b ? b.before : r.before, r.contract), color: PAID }, { pct: pctOf(b ? b.progress : r.due, r.contract), color: NOW }, { pct: pctOf(b ? b.held : r.held, r.contract), color: HELD }]} />
      <dl className="m-0 flex flex-col gap-2">
        <SumRow k="Contract" v={fmtMoney(r.contract)} onClick={est ? () => s.open({ t: 'estimate', id: est.id }) : undefined} />
        <SumRow k={`Installed by ${b ? b.through : r.through}, ${b ? b.pct : r.pct}%`} v={fmtMoney(b ? b.installed : r.installed)} strong />
        <SumRow k={`Held till the end, ${b ? b.retainagePct : r.retainagePct}%`} v={less(b ? b.held : r.held)} dot={HELD} />
        {(b ? b.credit : r.credit) > 0 && <SumRow k="The deposit’s share" v={less(b ? b.credit : r.credit)} />}
        <SumRow k="Billed before" v={less(b ? b.before : r.before)} dot={PAID} />
        {!b && r.bills.map((x) => <SumRow key={x.label} sub k={x.label.replace(/ · /g, ' ')} v={fmtMoney(x.amount)} onClick={x.id ? () => s.open({ t: 'money', id: x.id }) : () => s.open({ t: 'billedbefore', jobId: r.jobId })} />)}
        {!b && !job?.before?.billed && <button type="button" onClick={() => s.open({ t: 'billedbefore', jobId: r.jobId })} className="self-start pl-[1.125rem] text-left text-[0.875rem] text-muted underline decoration-1 underline-offset-[3px] hover:text-ink" data-bill-before>Billed some before Tile OS?</button>}
        <SumRow k={b ? 'For the work' : 'Due now'} v={fmtMoney(b ? b.progress : r.due)} dot={NOW} strong top />
        {b ? b.cos.map((c) => <SumRow key={c.id} k={c.title.replace(/ · /g, ', ')} v={`+${fmtMoney(c.amount)}`} />)
          : r.cos.map((c) => {
            const on = coIds.includes(c.id)
            return (
              <button key={c.id} type="button" role="checkbox" aria-checked={on} disabled={!canBillCOs(r)} onClick={() => onCo(c.id)} className="flex w-full items-start gap-2.5 rounded-md text-left text-[0.9375rem] leading-snug text-ink-2 disabled:opacity-60" data-bill-co={c.id}>
                <span className={cn('mt-px inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[0.375rem]', on ? 'bg-[#f7f4ed] text-forest-800 shadow-[0_0_0_1.5px_#2c4a3e]' : 'shadow-[inset_0_0_0_1.5px_currentColor] opacity-60')} aria-hidden>{on && <Check className="h-3.5 w-3.5" strokeWidth={3.2} />}</span>
                <span className="min-w-0 flex-1 break-words">{c.title.replace(/ · /g, ', ')}{/final/i.test(`${c.action} ${c.note}`) ? <span className="block text-[0.8125rem] text-muted">It was set for the final bill</span> : null}</span>
                <span className="shrink-0 tnum text-ink">+{fmtMoney(c.amount || 0)}</span>
              </button>
            )
          })}
      </dl>
    </div>
  )
}
/** whose bill and how much on the green, with how it adds up; beside it the work it's for, room by room */
export function ProgressModal({ jobId, week: wk, level }: { jobId: string; week?: string; level: number }) {
  const s = useStore()
  const week = weekOfKey(wk || LAST_WEEK.key)
  const r = weekBill(s, jobId, week)
  const job = s.jobs[jobId]
  const [coIds, setCoIds] = React.useState<string[]>(() => cosDefault(r.cos).map((c) => c.id))
  if (!job) return null
  const days = weekDays(week)
  const rooms: { room: string; amount: number; lines: WeekBill['lines'] }[] = []
  r.lines.forEach((l) => {
    let g = rooms.find((x) => x.room === l.room)
    if (!g) rooms.push((g = { room: l.room, amount: 0, lines: [] }))
    g.amount += l.amount
    g.lines.push(l)
  })
  const own = r.state === 'billed' && r.bill?.bill?.week === week.key ? r.bill : undefined
  const total = r.due + r.cos.filter((c) => coIds.includes(c.id)).reduce((n, c) => n + (c.amount || 0), 0)
  const canBill = ['tobill', 'deposit', 'ahead'].includes(r.state) && total > 0
  const priced = r.state !== 'noprice', st = rowStatus(r), sum = fmtMoney(own ? own.amount || 0 : canBill || r.state === 'tobill' || week.current ? total : 0), word = own ? 'Billed' : week.current ? 'So far' : 'This bill', much = `${r.pct}% of the job is in`
  const flip = (id: string) => setCoIds((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]))
  const adds = <AddsUp r={r} own={own} coIds={coIds} onCo={flip} />
  const says = own ? `${own.title.split(' · ')[0]}, ${billStep(own).label.toLowerCase()}` : week.current ? 'The week isn’t over. It’s ready to bill Monday.'
    : r.state === 'later' && r.bill ? `Billed with the week of ${weekRange(r.bill.week || week.key)}.` : canBill ? `It goes to the project manager to check, then to ${job.client || 'the client'}.` : r.state === 'noprice' ? '' : 'Nothing to bill for this week.'
  /* the days it moved, in words: "Fri and Sat" */
  const when = (x: WeekBill['lines'][number]) => { const l = days.filter((d) => x.byDay[d.date]).map((d) => d.head); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || '' }
  const GRID = 'grid grid-cols-[minmax(0,1fr)_6rem_6.5rem] items-baseline gap-x-4 px-4 max-sm:grid-cols-[minmax(0,1fr)_auto]'
  return (
    <PoShell level={level} size="xl" onClose={s.close} name={job.name} sub={<>{job.client && <span className="block">{job.client}</span>}<span className="block whitespace-nowrap">Week of {week.label}</span></>} title="Work done this week" tag={<span data-bill-status><EstTag cat={st.cat} word={st.label} /></span>} line={r.days ? `${r.days} ${r.days === 1 ? 'daily update' : 'daily updates'}` : 'No daily update that week'}
      side={<div className="px-3 pt-2">{adds}</div>}
      sideFoot={priced ? <><div className="text-[0.9375rem] text-muted">{word}</div><div className="mt-1 font-display text-[2.25rem] font-bold leading-none tracking-[-0.02em] tnum text-ink" data-bill-sum>{sum}</div><div className="mt-2.5 text-[0.9375rem] text-muted">{much}</div></> : undefined}
      sum={priced ? sum : undefined} sumOf={word} note={much}
      pin={rooms.length && priced ? <FootSum mark="bill" label="The week’s work" value={fmtMoney(r.weekAmount)} /> : undefined}
      footer={
        <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
          <span className={cn('mr-auto min-w-0 text-[0.9375rem] leading-snug max-sm:w-full empty:hidden', own ? 'font-medium text-ok-700' : 'text-muted')} data-bill-says>{says}</span>
          {own && own.step <= 0 && own.state !== 'paid' && <Button icon={<Undo2 />} onClick={() => undoBill(own.id)} className="max-sm:flex-1">Take it back</Button>}
          {own ? <Button variant="primary" icon={<FileText />} onClick={() => s.open({ t: 'money', id: own.id })} className="max-sm:flex-1">Open the bill</Button>
            : week.current ? null
              : r.state === 'later' && r.bill ? <Button icon={<FileText />} onClick={() => s.open({ t: 'money', id: r.bill!.id })} className="max-sm:flex-1">Open that bill</Button>
                : canBill ? <Button variant="primary" icon={<Receipt />} onClick={() => makeBill(jobId, week.key, coIds)} className="max-sm:w-full" data-bill-make>{r.due ? 'Make the progress bill' : 'Bill the change orders'} · {fmtMoney(total)}</Button>
                  : r.state === 'noprice' ? <Button onClick={() => s.open({ t: 'job', id: jobId, tab: 'money' })} className="max-sm:flex-1">Open project</Button> : null}
        </div>
      }>
      <div data-bill-body>
        {!own && !week.current && r.state === 'deposit' && <Say mark="deposit"><b className="font-semibold">Nothing to bill yet. The deposit covers it.</b> Bills start once the work passes it.</Say>}
        {!own && !week.current && r.state === 'ahead' && <Say mark="ahead"><b className="font-semibold">Nothing to bill. The bills are caught up.</b></Say>}
        {!own && r.state === 'final' && <Say mark="final"><b className="font-semibold">The rest goes on the final bill.</b> It’s made already.</Say>}
        {!own && r.state === 'noprice' && <Say tone="bad" mark="noprice"><b className="font-semibold">No approved estimate or contract amount.</b> Approve the estimate, or put in the contract amount, and it fills in.</Say>}
        {rooms.length > 0 && <div className={cn(GRID, 'mb-1.5 text-[0.8125rem] font-medium text-muted')}><span>{rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}</span>{priced && <><span className="text-right max-sm:hidden">All of it</span><span className="text-right">This week</span></>}</div>}
        <div className="flex flex-col gap-3" data-bill-rooms>
          {rooms.map((g) => (
            <WorkCard key={g.room} name={g.room} sum={priced ? fmtMoney(g.amount) : undefined} onClick={() => openRoom(jobId, g.room, 'log')} data-bill-room={g.room}>
              {g.lines.map((x, at) => (
                <div key={x.surface} className={cn(GRID, 'py-2.5 text-[0.9375rem] leading-snug', at > 0 && 'border-t border-line-2')} data-bill-line={x.surface}>
                  <span className="min-w-0 break-words text-ink">{x.surface}<span className="block text-[0.8125rem] text-muted tnum">{x.from}% to {x.to}%{when(x) ? `, ${when(x)}` : ''}</span></span>
                  <span className="text-right tnum text-muted max-sm:hidden">{x.worth ? fmtMoney(x.worth) : ''}</span>
                  <span className="text-right font-medium tnum text-ink">{x.worth ? fmtMoney(x.amount) : ''}</span>
                </div>
              ))}
            </WorkCard>
          ))}
          {!rooms.length && <div className="rounded-[0.875rem] border border-line bg-white px-4 py-5 text-[0.9375rem] text-muted">Nothing moved on this project that week.</div>}
        </div>
        <div className="mt-3 rounded-[0.875rem] border border-line bg-white px-4 py-4 md:hidden">{adds}</div>
      </div>
    </PoShell>
  )
}
