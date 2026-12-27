/* Installer pay — pick the week from the dropdown (this week, last week, the weeks before), see every installer in it.
 * Each week is the site manager's daily updates × the rates on the installer's PO; his bill sits next to it. */
import { smp } from '@/tileos/lib/save'
import * as React from 'react'
import { HandCoins, ArrowRight, Check, HardHat, MessageCircleQuestion, Undo2, TriangleAlert, ChevronRight, ChevronLeft, ChevronDown, CircleCheckBig, CalendarDays } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button, WIN_TITLE, BAR_MAIN } from '@/tileos/components/ui/core'
import { Modal, Pop } from '@/tileos/components/ui/overlay'
import { ListHead, WIN_ROW_GRID } from './winhead'
import { EstTag, type TagCat } from './qbestlist'
import { Page, Status, Row, Col, Meta, PX, STICKY_HEAD, HEAD_ROW, EVEN, evenVars } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import { PAY_WEEKS, THIS_WEEK, PAY_STATE, payRows, payRow, poBalance, mismatchWhy, approvePay, askAboutPay, undoPay, payOpen, paidWeeks, type PayRow, type PaidRow, type PayLine as PayItem } from './pay'
import { wordOf, areaName } from './job/update'
import { MediaTile } from './field'
import { prepFits, startOfDay } from './progress'
import { isoFromLabel, TODAY } from '@/tileos/lib/today'
import { addDaysIso } from '@/tileos/data/calendar'
import { takesTile, countedOf, surfacePct } from '@/tileos/data/jobs'

const jobsLabel = (s: Store, r: PayRow) => (r.calc.jobs.length === 1 ? s.jobs[r.calc.jobs[0]]?.name : r.calc.jobs.length ? `${r.calc.jobs.length} projects` : '')
type Tone = 'info' | 'warn' | 'bad' | 'ok' | 'neutral'
type WeekTile = { key: string; label: string; tag?: string; tone: Tone; status: string; amount?: number; kind: 'paid' | 'live' | 'now'; rows: PayRow[]; paid: PaidRow[] }
const TONE_TXT: Record<Tone, string> = { info: 'text-brand-700', warn: 'text-warn-700', bad: 'text-bad-700', ok: 'text-ok-700', neutral: 'text-muted' }
const TONE_DOT: Record<Tone, string> = { info: 'bg-brand-500', warn: 'bg-warn-500', bad: 'bg-bad-500', ok: 'bg-ok-500', neutral: 'bg-faint' }
const isDone = (r: PayRow) => r.state === 'approved' || r.state === 'paid'

/** every week, oldest first: the paid weeks before, the weeks from the daily updates, and this week so far */
export function payWeekTiles(s: Store): WeekTile[] {
  const live = [...PAY_WEEKS].reverse().map((w): WeekTile => {
    const rows = payRows(s, w)
    const open = rows.filter((r) => !isDone(r))
    const off = rows.some((r) => r.state === 'check' || r.state === 'asked')
    const allPaid = rows.length > 0 && rows.every((r) => r.state === 'paid')
    return {
      key: w.key, label: w.label, tag: w.key === PAY_WEEKS[0].key ? 'Last week' : undefined, kind: 'live', rows, paid: [],
      tone: !rows.length ? 'neutral' : !open.length ? 'ok' : off ? 'bad' : 'warn',
      status: !rows.length ? 'Nobody worked' : allPaid ? 'Paid' : !open.length ? 'Approved' : off ? 'Bill doesn’t match' : 'To approve',
      amount: rows.length ? (open.length ? open : rows).reduce((n, r) => n + r.owe, 0) : undefined,
    }
  })
  const now = payRows(s, THIS_WEEK)
  return [
    ...paidWeeks(s).map((h): WeekTile => ({ key: h.key, label: h.label, kind: 'paid', tone: h.rows.length ? 'ok' : 'neutral', status: h.rows.length ? 'Paid' : 'Nobody worked', amount: h.rows.length ? h.total : undefined, rows: [], paid: h.rows })),
    ...live,
    { key: THIS_WEEK.key, label: THIS_WEEK.label, tag: 'This week', kind: 'now', tone: 'info', status: 'So far', amount: now.reduce((n, r) => n + r.calc.total, 0), rows: now, paid: [] },
  ]
}

export function PayPage() {
  const s = useStore()
  const tiles = payWeekTiles(s)
  const lastOpen = payRows(s, PAY_WEEKS[0]).some((r) => !isDone(r))
  const [sel, setSel] = React.useState(lastOpen ? PAY_WEEKS[0].key : THIS_WEEK.key)
  const w = tiles.find((t) => t.key === sel) || tiles[tiles.length - 1]
  const n = w.kind === 'paid' ? w.paid.length : w.rows.length
  const total = w.kind === 'paid' ? w.paid.reduce((x, r) => x + r.total, 0) : w.kind === 'now' ? w.rows.reduce((x, r) => x + r.calc.total, 0) : w.rows.reduce((x, r) => x + r.owe, 0)
  const toApprove = w.kind === 'live' ? w.rows.filter((r) => !isDone(r)) : []
  /* his bill says the same as the updates: approved together, on top. The others: opened one by one */
  const match = toApprove.filter((r) => r.state === 'ready')
  return (
    <Page
      title="Installer pay"
      toolbar={
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
          <WeekPicker weeks={tiles} value={w.key} onChange={setSel} />
          {w.kind === 'now' && <span className="text-[0.875rem] text-muted">Approve it Monday</span>}
          <span className="ml-auto flex items-center gap-3 text-[0.8125rem] text-muted">
            <span>{n} {n === 1 ? 'installer' : 'installers'} · <b className="font-semibold tnum text-ink">{fmtMoney(total)}</b>{w.kind === 'now' ? ' so far' : ''}</span>
            {match.length > 0 && <Button variant="primary" icon={<Check />} className={BAR_MAIN} onClick={() => match.forEach((r) => approvePay(r.crew, w.key))} data-approve-match>{match.length === toApprove.length ? (match.length > 1 ? `Approve all ${match.length}` : 'Approve it') : match.length > 1 ? `Approve the ${match.length} that match` : 'Approve the one that matches'}</Button>}
          </span>
        </div>
      }
    >
      {w.kind === 'paid' ? (
        <div style={PAID_WIDE}>
          <div className={cn(HEAD_ROW, 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_6rem_8.125rem_8.25rem] gap-x-6 max-lg:hidden', EVEN, PX, STICKY_HEAD)}>
            <span>Installer</span><span>Project</span><span>Date</span><span className="text-right">Paid</span><span>Status</span>
          </div>
          {w.paid.map((r) => <PaidLine key={r.crew} r={r} />)}
          {!w.paid.length && <div className={cn('py-8 text-center text-[0.84375rem] text-muted', PX)}>Nobody worked that week.</div>}
        </div>
      ) : (
        <div style={PAY_WIDE}>
          <div className={cn(HEAD_ROW, 'grid grid-cols-[minmax(0,1fr)_4.5rem_5.75rem_8.125rem_8.125rem_8.25rem] gap-x-6 max-lg:hidden', EVEN, PX, STICKY_HEAD)}>
            <span>Installer</span><span className="text-right">Days</span><span className="text-right">Work done</span><span className="text-right">From the updates</span><span className="text-right">His bill</span><span>Status</span>
          </div>
          {w.rows.map((r) => <PayLine key={r.crew} r={r} weekKey={w.key} />)}
          {!w.rows.length && <div className={cn('py-8 text-center text-[0.84375rem] text-muted', PX)}>{w.kind === 'now' ? 'No daily updates yet this week. It fills in as the site manager sends them.' : 'Nobody worked that week.'}</div>}
        </div>
      )}
    </Page>
  )
}

/** the week, from a dropdown: newest first, this week on top — arrows step one week */
export function WeekPicker({ weeks, value, onChange }: { weeks: Pick<WeekTile, 'key' | 'label' | 'tag' | 'tone' | 'status' | 'amount'>[]; value: string; onChange: (k: string) => void }) {
  const [open, setOpen] = React.useState(false)
  const i = weeks.findIndex((x) => x.key === value)
  const cur = weeks[i]
  const list = [...weeks].reverse()
  const listRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }), 20)
    return () => window.clearTimeout(t)
  }, [open])
  const step = (d: number) => { const j = i + d; if (j >= 0 && j < weeks.length) onChange(weeks[j].key) }
  return (
    /* (Dec 10) a phone: the whole line, as tall as the filters */
    <div className="flex items-center gap-1 max-md:w-full">
      <button aria-label="Week before" disabled={i <= 0} onClick={() => step(-1)} className="inline-flex h-9 w-8 items-center justify-center rounded-lg text-ink-2 hover:bg-wash disabled:opacity-30 max-md:h-10"><ChevronLeft className="h-4 w-4" /></button>
      <Pop
        open={open}
        onOpenChange={setOpen}
        width={340}
        trigger={
          <button aria-label="Pick a week" className="inline-flex h-9 min-w-[14.375rem] items-center gap-2 rounded-[0.625rem] border border-line bg-white pl-3 pr-2.5 text-left text-[0.875rem] shadow-xs transition hover:border-[#cdc7bc] max-md:h-auto max-md:min-h-10 max-md:min-w-0 max-md:flex-1 max-md:border-[#d9d3c9] max-md:py-1.5">
            {/* (a phone: no mark — the week's whole name has the room, on one line) */}
            <CalendarDays className="h-4 w-4 shrink-0 text-faint max-sm:hidden" />
            {/* a narrow phone: it wraps, never cut with "…" */}
            <span className="min-w-0 flex-1 truncate font-semibold text-ink max-md:whitespace-normal max-md:leading-snug">{cur.label}{cur.tag ? <span className="font-normal text-muted"> · {cur.tag}</span> : null}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-faint" />
          </button>
        }
      >
        <div ref={listRef} role="listbox" aria-label="Weeks" className="scroll-soft -m-4 max-h-[min(22.5rem,60vh)] overflow-y-auto p-1.5">
          {list.map((x) => {
            const on = x.key === value
            return (
              <button key={x.key} role="option" aria-selected={on} onClick={() => { onChange(x.key); setOpen(false) }} className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors', on ? 'bg-brand-50' : 'hover:bg-wash')}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.875rem] font-semibold text-ink">{x.label}{x.tag && <span className="font-normal text-muted"> · {x.tag}</span>}</span>
                  <span className={cn('mt-0.5 flex items-center gap-1.5 text-[0.78125rem] font-medium', TONE_TXT[x.tone])}><span className={cn('h-1.5 w-1.5 rounded-full', TONE_DOT[x.tone])} />{x.status}</span>
                </span>
                {x.amount != null && <span className="shrink-0 text-[0.875rem] font-semibold tnum text-ink">{fmtMoney(x.amount)}</span>}
                {on ? <Check className="h-4 w-4 shrink-0 text-brand-600" strokeWidth={2.5} /> : <span className="w-4 shrink-0" />}
              </button>
            )
          })}
        </div>
      </Pop>
      <button aria-label="Week after" disabled={i >= weeks.length - 1} onClick={() => step(1)} className="inline-flex h-9 w-8 items-center justify-center rounded-lg text-ink-2 hover:bg-wash disabled:opacity-30 max-md:h-10"><ChevronRight className="h-4 w-4" /></button>
    </div>
  )
}

/** on a wide screen: each column its room, the rest shared evenly (the button stays at the right) */
const PAY_WIDE = evenVars([12, 4.5, 5.75, 8, 8, 8.25], { fixedLast: true })
const PAID_WIDE = evenVars([12, 14, 6, 8, 8.25], { fixedLast: true })

/** where his week stands: one word, in the same tag as everywhere */
export const PAY_TAG: Record<PayRow['state'], { word: string; cat: TagCat }> = {
  running: { word: 'This week', cat: 'sent' }, check: { word: 'Doesn’t match', cat: 'bad' }, ready: { word: 'Matches his bill', cat: 'estimating' }, nobill: { word: 'No bill yet', cat: 'quiet' }, asked: { word: 'Asked him', cat: 'revision' }, approved: { word: 'Approved', cat: 'approved' }, paid: { word: 'Paid', cat: 'approved' },
}
function PayLine({ r, weekKey }: { r: PayRow; weekKey: string }) {
  const s = useStore()
  const st = PAY_TAG[r.state]
  const open = () => s.open({ t: 'pay', crew: r.crew, week: weekKey })
  return (
    <div role="button" aria-label={`${PEOPLE[r.crew].name}. Open his week`} tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open() }} className={cn('grid min-h-[3rem] cursor-pointer grid-cols-[minmax(0,1fr)_4.5rem_5.75rem_8.125rem_8.125rem_8.25rem] xl:grid-cols-[var(--cols-xl)] items-center gap-3 lg:gap-x-6 border-t border-line-2 bg-white py-2 transition-colors first:border-t-0 row-hover max-lg:grid-cols-[minmax(0,1fr)_auto]', PX)}>
      <span className="flex min-w-0 items-center gap-2.5">
        <Avatar who={r.crew} size={28} />
        <span className="min-w-0">
          <span className="block truncate text-[0.9375rem] text-ink">{PEOPLE[r.crew].name}</span>
          {/* (Dec 10) a phone: the line wraps, never cut with "…" */}
          <span className="block truncate text-[0.78125rem] text-muted max-lg:whitespace-normal">{jobsLabel(s, r)}</span>
        </span>
      </span>
      <span className="text-right text-[0.875rem] tnum text-ink-2 max-lg:hidden">{r.calc.days} {r.calc.days === 1 ? 'day' : 'days'}</span>
      <span className="text-right text-[0.875rem] tnum text-ink-2 max-lg:hidden">{r.calc.sf ? `${r.calc.sf} SF` : ''}</span>
      <span className="text-right text-[0.9375rem] font-medium tnum text-ink">{fmtMoney(r.calc.total)}<span className="mt-1 hidden justify-end max-lg:flex"><EstTag cat={st.cat} word={st.word} /></span></span>
      <span className="text-right text-[0.9375rem] tnum max-lg:hidden">
        {r.bill ? <>
          <span className={cn('block font-medium', r.state === 'check' || r.state === 'asked' ? 'text-bad-600' : 'text-ink')}>{fmtMoney(r.bill.amount)}</span>
          {Math.abs(r.diff) > 25 && <span className="block text-[0.8125rem] text-bad-600">{`${r.diff > 0 ? '+' : '−'}${fmtMoney(Math.abs(r.diff))}`}</span>}
        </> : <span className="text-muted">–</span>}
      </span>
      <span className="max-lg:hidden"><EstTag cat={st.cat} word={st.word} /></span>
    </div>
  )
}

/** a week paid before the daily updates were in the app — what went out, and on which PO */
function PaidLine({ r }: { r: PaidRow }) {
  const s = useStore()
  const open = () => s.open({ t: 'ipo', id: r.jobs[0].ipo })
  return (
    <div role="button" aria-label={`${PEOPLE[r.crew].name} · paid ${r.paidOn}`} tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open() }} className={cn('grid min-h-[3rem] cursor-pointer grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_6rem_8.125rem_8.25rem] xl:grid-cols-[var(--cols-xl)] items-center gap-3 lg:gap-x-6 border-t border-line-2 bg-white py-2 transition-colors first:border-t-0 row-hover max-lg:grid-cols-[minmax(0,1fr)_auto]', PX)}>
      <span className="flex min-w-0 items-center gap-2.5">
        <Avatar who={r.crew} size={28} />
        <span className="min-w-0">
          <span className="block truncate text-[0.9375rem] text-ink">{PEOPLE[r.crew].name}</span>
          <span className="block truncate text-[0.78125rem] text-muted lg:hidden max-lg:whitespace-normal">{r.jobs.map((j) => s.jobs[j.jobId]?.name || j.jobId).join(' · ')} · Paid {r.paidOn}</span>
        </span>
      </span>
      <span className="truncate text-[0.875rem] text-ink-2 max-lg:hidden">{r.jobs.map((j) => s.jobs[j.jobId]?.name || j.jobId).join(' · ')}<span className="ml-2 text-[0.78125rem] text-faint">{r.jobs.map((j) => j.ipo).join(' · ')}</span></span>
      <span className="text-[0.875rem] text-muted max-lg:hidden">{r.paidOn}</span>
      <span className="text-right text-[0.9375rem] font-medium tnum text-ink">{fmtMoney(r.total)}<span className="mt-1 hidden justify-end max-lg:flex"><EstTag cat="approved" word="Paid" /></span></span>
      <span className="max-lg:hidden"><EstTag cat="approved" word="Paid" /></span>
    </div>
  )
}

/* ================= the whole week in a window (from Today — no jumping to another page) ================= */
export function PayWeekModal({ level }: { level: number }) {
  const s = useStore()
  const week = PAY_WEEKS[0]
  const rows = payRows(s, week)
  const total = rows.reduce((n, r) => n + r.owe, 0)
  const match = rows.filter((r) => r.state === 'ready')
  return (
    <Modal level={level} size="lg" footer={match.length ? <Button variant="primary" icon={<Check />} className="ml-auto max-sm:w-full" onClick={() => match.forEach((r) => approvePay(r.crew, week.key))} data-approve-match>{match.length > 1 ? `Approve the ${match.length} that match` : `Approve ${PEOPLE[match[0].crew].short}, ${fmtMoney(match[0].owe)}`}</Button> : undefined} onClose={s.close} title={`Installer pay · week of ${week.label}`} inlineClose header={<ListHead kind={{ icon: <HandCoins />, label: 'Installer pay' }} title={`Installer pay · week of ${week.label}`} sub={`From the site manager’s daily updates × the rates on each PO${smp(' · sample amounts')}`} who={meOf(s.role)} me={meOf(s.role)} when="Today" attrs={{ 'data-payweek-head': '' }} />} bodyClass="px-6 py-5 max-sm:px-4">
      {/* on the window's own lines, the same as every list in a window: each one's circle under the marks above, the
          name under their names; how much and Approve straight down at the right */}
      <div className="-mx-6 -my-5 max-sm:-mx-4" data-payweek-list>
        {rows.map((r) => {
          const st = PAY_TAG[r.state]
          return (
            <div key={r.crew} role="button" tabIndex={0} onClick={() => s.open({ t: 'pay', crew: r.crew, week: week.key })} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) s.open({ t: 'pay', crew: r.crew, week: week.key }) }}
              className={cn(WIN_ROW_GRID, 'cursor-pointer grid-cols-[1rem_minmax(0,1fr)_auto_8.25rem] border-t border-line-2 px-6 py-2.5 text-left row-hover max-sm:grid-cols-[1rem_minmax(0,1fr)_auto] max-sm:px-4')} data-payweek-row={r.crew}>
              <span className="justify-self-center"><Avatar who={r.crew} size={22} /></span>
              <span className="min-w-0">
                <span className="block break-words text-[0.90625rem] font-medium leading-snug text-ink">{PEOPLE[r.crew].name}</span>
                <span className="block break-words text-[0.78125rem] leading-snug text-muted">{jobsLabel(s, r)} · {r.calc.days} {r.calc.days === 1 ? 'day' : 'days'}{r.bill ? ` · his bill ${fmtMoney(r.bill.amount)}` : ''}</span>
              </span>
              <span className="text-right text-[0.9375rem] font-bold tnum text-ink">{fmtMoney(r.calc.total)}</span>
              <span className="flex justify-end max-sm:col-span-2 max-sm:col-start-2 max-sm:justify-start"><EstTag cat={st.cat} word={st.word} /></span>
            </div>
          )
        })}
        <div className="flex items-center justify-between border-t border-line-2 px-6 py-3 text-[0.875rem] max-sm:px-4"><span className="text-muted">{rows.length} installers</span><b className="tnum text-ink">{fmtMoney(total)}</b></div>
      </div>
    </Modal>
  )
}

/* ================= one installer's week ================= */
export function PayModal({ crew, week: wk, level }: { crew: PersonKey; week?: string; level: number }) {
  const s = useStore()
  const week = [THIS_WEEK, ...PAY_WEEKS].find((w) => w.key === wk) || PAY_WEEKS[0]
  const row = payRow(s, crew, week)
  if (!row) return null
  const name = PEOPLE[crew].short
  const why = mismatchWhy(row)
  const pos = row.calc.jobs.map((j) => poBalance(s, crew, j, week)).filter((x): x is NonNullable<typeof x> => !!x)
  const st = PAY_STATE[row.state]
  const off = row.state === 'check' || row.state === 'asked'
  const header = (
    <div className="border-b border-line px-7 pb-4 pt-5 pr-16 max-sm:px-4">
      <div className="flex items-start gap-4 max-md:flex-col">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Avatar who={crew} size={52} />
          <div className="min-w-0">
            <div className="text-[0.8125rem] font-medium text-muted">Installer pay · week of {week.label}</div>
            <h2 className={cn(WIN_TITLE, 'break-words')}>{PEOPLE[crew].name}</h2>
            <div className="mt-0.5 truncate text-[0.84375rem] text-muted">{row.calc.jobs.map((j) => s.jobs[j]?.name).join(' · ')} · {row.calc.days} {row.calc.days === 1 ? 'day' : 'days'} · {row.calc.sf} SF</div>
          </div>
        </div>
        <div className="flex shrink-0 items-stretch gap-3 max-md:w-full">
          <Figure label="From the daily updates" value={fmtMoney(row.calc.total)} sub={`${row.calc.days} daily ${row.calc.days === 1 ? 'update' : 'updates'}`} />
          <Figure label="His bill" value={row.bill ? fmtMoney(row.bill.amount) : ''} sub={row.bill ? row.bill.came : 'Not in yet'} bad={off} />
        </div>
      </div>
      {why && (
        <div className="mt-3.5 flex items-start gap-3 rounded-xl border border-bad-100 bg-bad-50 px-4 py-2.5">
          <TriangleAlert className="mt-0.5 h-[1.125rem] w-[1.125rem] shrink-0 text-bad-600" />
          <div className="min-w-0 text-[0.875rem] leading-snug text-ink-2">
            <span className="font-semibold text-bad-700">{why.text}</span>
            {why.rooms.map((r) => (
              <span key={r.room} className="block">
                <b className="font-semibold text-ink">{r.room}</b> · he billed {fmtMoney(r.bill)}; the updates show {fmtMoney(r.calc)} ({r.where}).
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
  const footer =
    row.state === 'running' ? (
      <span className="text-[0.84375rem] text-muted">The week isn’t over. It grows with every daily update and is ready to approve Monday.</span>
    ) : row.state === 'approved' || row.state === 'paid' ? (
      <>
        <span className="inline-flex items-center gap-2 text-[0.84375rem] font-medium text-ok-700"><CircleCheckBig className="h-4 w-4" />{st.label} {row.rec?.date} · {fmtMoney(row.owe)}{row.state === 'approved' ? ' · a bill in QuickBooks' : ''}</span>
        {row.state === 'approved' && <Button className="ml-auto" variant="ghost" icon={<Undo2 />} onClick={() => undoPay(crew, week.key)}>Undo</Button>}
      </>
    ) : (
      <>
        <span className="text-[0.84375rem] text-muted">
          {row.state === 'check' ? 'Approving pays what the daily updates show.' : row.state === 'asked' ? `Asked ${name} ${row.rec?.date}. Waiting for his answer.` : row.state === 'ready' ? 'His bill matches the daily updates.' : `No bill from ${name} yet. He gets this as his statement.`}
        </span>
        {row.state === 'check' && <Button className="ml-auto max-sm:ml-0 max-sm:flex-1" icon={<MessageCircleQuestion />} onClick={() => askAboutPay(crew, week.key)}>Ask {name}</Button>}
        <Button className={cn('max-sm:flex-1', row.state !== 'check' && 'ml-auto')} variant="primary" icon={<Check />} onClick={() => approvePay(crew, week.key)}>Approve {fmtMoney(row.owe)}</Button>
      </>
    )
  return (
    <Modal level={level} size="lg" onClose={s.close} header={header} footer={footer} title={`${PEOPLE[crew].name} · ${week.label}`} bodyClass="px-7 py-4 max-sm:px-4">
      {/* (Dec 21, Jacob: "it should be more clear… where it's coming from, like a huge list at the side. You should be
          able to see as you go through it") one column: his PO's money on top; then day by day, each wall and floor in
          words (what happened, how much of it, × his rate) with that day's photo; what we owe at the bottom */}
      <div className="flex flex-col gap-4" data-pay-body>
        {pos.map((p) => {
          const pct = (n: number) => `${Math.max(0, Math.min(100, (n / (p.total || 1)) * 100))}%`
          return (
            <button key={p.ipo.id} type="button" onClick={() => s.open({ t: 'ipo', id: p.ipo.id })} className="rounded-[0.875rem] border border-line bg-white px-4 py-3.5 text-left transition hover:border-[#d6cfc3]" data-pay-po={p.ipo.id}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-[0.9375rem] font-semibold text-ink">His PO · {p.ipo.id}</span>
                <span className="min-w-0 truncate text-[0.875rem] text-muted">{s.jobs[p.ipo.jobId]?.name}</span>
              </div>
              <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-[#ebe6dd]" aria-hidden>
                <span className="bg-forest-700" style={{ width: pct(p.before) }} />
                <span className="bg-[#8dbb9c]" style={{ width: pct(p.now) }} />
              </div>
              <dl className="mt-3 grid grid-cols-4 gap-x-4 gap-y-2.5 max-sm:grid-cols-2">
                <PoFig k="PO" v={fmtMoney(p.total)} />
                <PoFig k={`Paid before${p.weeks && !p.earlier ? ` · ${p.weeks} ${p.weeks === 1 ? 'week' : 'weeks'}` : ''}`} v={fmtMoney(p.before)} dot="bg-forest-700" />
                <PoFig k="This week" v={fmtMoney(p.now)} dot="bg-[#8dbb9c]" />
                <PoFig k="Left on the PO" v={fmtMoney(p.left)} bad={p.left < 0} />
              </dl>
            </button>
          )
        })}
        <p className="px-1 text-[0.875rem] leading-snug text-muted" data-pay-rule>A room is 100% when everything in it is done: prep, tile and grout, on the floor and every wall. He’s paid for the square feet done, at the rates on his PO.</p>
        <PayDays row={row} />
        <div className="flex items-center justify-between gap-3 rounded-[0.875rem] bg-[#f4f1eb] px-4 py-3 text-[1rem] font-semibold text-ink" data-pay-total>
          <span>What we owe {name} for the week</span>
          <span className="tnum">{fmtMoney(row.calc.total)}</span>
        </div>
      </div>
    </Modal>
  )
}
/** (Dec 21) day by day, the way the daily updates came in. (19:42, Jacob: "we look at the whole job as 100%… prep,
 *  install, and everything, the whole bathroom… floor, walls, whatever it is") each room that moved: how far the whole
 *  room got (floor and walls together), what was done in it, what that's worth on his PO, that day's photo */
function PayDays({ row }: { row: PayRow }) {
  const s = useStore()
  const same = (a?: string, b?: string) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase()
  const days: { date: string; jobId: string; lines: PayItem[] }[] = []
  row.calc.lines.forEach((l) => {
    let d = days.find((x) => x.date === l.date && x.jobId === l.jobId)
    if (!d) { d = { date: l.date, jobId: l.jobId, lines: [] }; days.push(d) }
    d.lines.push(l)
  })
  const many = row.calc.jobs.length > 1
  if (!days.length) return <div className="rounded-[0.875rem] border border-line bg-white px-4 py-3.5 text-[0.9375rem] text-muted" data-pay-none>No daily update with his work this week yet.</div>
  /* how far the whole room was on a morning: every floor and wall in it, by its square feet */
  const roomAt = (jobId: string, room: string, iso: string): number | null => {
    const r = s.rooms[jobId]?.find((x) => same(x.name, room))
    if (!r) return null
    const xs = countedOf(r.surfaces)
    const w = xs.reduce((n, x) => n + (x.sf || 10), 0)
    if (!w) return null
    return Math.round(xs.reduce((n, x) => n + ((x.sf || 10) * startOfDay(s.diary[jobId], r.name, x.name, surfacePct(x), iso)) / 100, 0) / w * 100)
  }
  const low = (w: string) => w.charAt(0).toLowerCase() + w.slice(1)
  return (
    <div className="flex flex-col gap-3" data-pay-days>
      {days.map((d) => {
        /* that day's update (two sent the same day: both) */
        const es = (s.diary[d.jobId] || []).filter((x) => x.date === d.date && x.who === row.crew)
        const e = es[0]
        const media = es.flatMap((x) => x.rooms.flatMap((r) => (r.media || []).map((m) => ({ ...m, room: r.room, day: x.day, who: x.who }))))
        const notes = es.map((x) => x.note).filter(Boolean)
        const sum = d.lines.reduce((n, l) => n + (l.amount || 0), 0)
        const iso = isoFromLabel(d.date) || TODAY
        const rooms = Array.from(new Set(d.lines.map((l) => l.room)))
        return (
          <section key={d.date + d.jobId} className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-pay-day={d.date}>
            <div className="flex items-baseline gap-3 bg-[#f4f1eb] px-4 py-2.5">
              <span className="shrink-0 text-[0.9375rem] font-semibold text-ink">{e?.day || d.date}</span>
              <span className="min-w-0 flex-1 truncate text-[0.875rem] text-muted">{many ? s.jobs[d.jobId]?.name : 'Daily update'}{e?.workers ? ` · ${e.workers} on site` : ''}</span>
              <span className="shrink-0 text-[0.9375rem] font-semibold tnum text-ink">{fmtMoney(sum)}</span>
            </div>
            {rooms.map((room) => {
              const ls = d.lines.filter((l) => l.room === room)
              const amount = ls.reduce((n, l) => n + (l.amount || 0), 0)
              const priced = ls.some((l) => l.amount != null)
              const pics = media.filter((m) => same(m.room, room))
              const from = roomAt(d.jobId, room, iso)
              const to = roomAt(d.jobId, room, addDaysIso(iso, 1))
              return (
                <div key={room} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-start gap-3 border-t border-line-2 px-4 py-3" data-pay-room={room}>
                  {pics.length
                    ? <MediaTile m={pics[0]} className="h-12 w-12 !aspect-square rounded-[0.625rem]" onClick={() => s.open({ t: 'media', items: media, index: media.indexOf(pics[0]) })} />
                    : <span className="flex h-12 w-12 items-center justify-center rounded-[0.625rem] border-[1.5px] border-dashed border-line text-center text-[0.625rem] leading-tight text-muted" data-pay-nophoto>No photo</span>}
                  <div className="min-w-0">
                    <div className="text-[0.9375rem] font-semibold leading-snug text-ink">{room}</div>
                    {from != null && to != null && <div className="text-[0.875rem] leading-snug text-ink-2 tnum" data-pay-room-pct={`${from}→${to}`}>{from}% → {to}% of the room</div>}
                    {ls.map((l) => {
                      const x = s.rooms[l.jobId]?.find((r) => same(r.name, l.room))?.surfaces.find((y) => same(y.name, l.surface))
                      const takes = takesTile(l.surface)
                      const prep = prepFits(l.room, l.surface)
                      const fromW = wordOf(l.from, takes, prep) || 'Not started'
                      const toW = wordOf(l.to, takes, prep) || `${l.to}%`
                      const moved = fromW === toW ? `${low(toW)}, ${l.from}% → ${l.to}%` : `${low(fromW)} → ${low(toW)}`
                      const how = l.sf != null && l.rate != null ? `${l.sf} SF × $${l.rate}` : l.how
                      return (
                        <div key={l.surface} className="mt-1 text-[0.8125rem] leading-snug text-muted" data-pay-line={areaName(l.room, l.surface)}>
                          <span className="text-ink-2" data-pay-area>{x?.name || l.surface}</span>: <span data-pay-moved>{moved}</span><span className="text-faint" aria-hidden>{'\u00a0· '}</span><span className={cn('tnum', l.amount == null && 'font-medium text-warn-700')} data-pay-how>{how}</span>
                        </div>
                      )
                    })}
                  </div>
                  <span className="text-right text-[0.9375rem] font-semibold tnum text-ink" data-pay-amount>{priced ? fmtMoney(amount) : ''}</span>
                </div>
              )
            })}
            {notes.length > 0 && <p className="border-t border-line-2 px-4 py-2.5 text-[0.875rem] leading-snug text-ink-2" data-pay-note>{notes.join(' ')}</p>}
          </section>
        )
      })}
    </div>
  )
}
function PoFig({ k, v, dot, bad }: { k: string; v: string; dot?: string; bad?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 truncate text-[0.8125rem] text-muted">{dot && <span className={cn('h-2 w-2 shrink-0 rounded-full', dot)} />}{k}</dt>
      <dd className={cn('text-[1rem] font-semibold tnum', bad ? 'text-bad-600' : 'text-ink')}>{v}</dd>
    </div>
  )
}
function Figure({ label, value, sub, bad }: { label: string; value: string; sub?: string; bad?: boolean }) {
  return (
    <div className={cn('min-w-[9.375rem] rounded-xl border px-4 py-2.5 max-md:flex-1', bad ? 'border-bad-100 bg-bad-50' : 'border-line bg-wash')}>
      <div className="text-[0.75rem] font-semibold text-muted">{label}</div>
      <div className={cn('text-[1.5rem] font-bold leading-tight tnum', bad ? 'text-bad-600' : 'text-ink')}>{value}</div>
      {sub && <div className="truncate text-[0.75rem] text-muted">{sub}</div>}
    </div>
  )
}

/* ================= on Today: the week's pay, ready for a yes ================= */
export function PayTaskRow() {
  const s = useStore()
  const open = payOpen(s)
  if (!open.length) return null
  const off = open.filter((r) => r.state === 'check')
  const total = open.reduce((n, r) => n + r.owe, 0)
  const go = () => s.open({ t: 'payweek' })
  return (
    <Row
      onClick={go}
      lead={<span className="inline-flex h-[1.375rem] w-[1.375rem] items-center justify-center rounded-full bg-brand-50 text-brand-600"><ArrowRight className="h-3 w-3" strokeWidth={3} /></span>}
      title={<>Installer pay · week of {PAY_WEEKS[0].label}</>}
      meta={
        <>
          <span className="shrink-0"><Status tone={off.length ? 'bad' : 'warn'}>{off.length ? `${off.length} bill doesn’t match` : 'Today'}</Status></span>
          <Meta icon={<HardHat />}>{open.length} installers · {fmtMoney(total)}</Meta>
          <Meta className="max-lg:hidden">From the daily updates</Meta>
        </>
      }
    >
      <Col w={170} right className="max-md:hidden"><Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); go() }}>Review the week</Button></Col>
    </Row>
  )
}
export const payDue = (s: Store) => (['owner', 'accounting'].includes(s.role) && !(s.rules.autoOff || []).includes('pay-review') ? (payOpen(s).length ? 1 : 0) : 0)
