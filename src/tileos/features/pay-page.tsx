/* Installer pay — pick the week from the dropdown (this week, last week, the weeks before), see every installer in it.
 * Each week is the site manager's daily updates × the rates on the installer's PO; his bill sits next to it. */
import { smp } from '@/tileos/lib/save'
import * as React from 'react'
import { HandCoins, Check, MessageCircleQuestion, Undo2, ChevronRight, ChevronLeft, ChevronDown, CalendarDays } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button, BAR_MAIN } from '@/tileos/components/ui/core'
import { Modal, Pop } from '@/tileos/components/ui/overlay'
import { ListHead, WIN_ROW_GRID } from './winhead'
import { EstTag, type TagCat } from './qbestlist'
import { FootSum, Say, SumBar, SumRow, WorkCard } from './greenwin'
import { PoShell } from './poview'
import { Page, PX, STICKY_HEAD, HEAD_ROW, EVEN, evenVars } from '@/tileos/components/ui/page'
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
          {/* a phone: the amount alone, the button at the end of its line (the same as Billing) */}
          <span className="ml-auto flex items-center gap-3 text-[0.8125rem] text-muted max-md:ml-0 max-md:flex-1">
            <span className="whitespace-nowrap"><span className="max-md:hidden">{n} {n === 1 ? 'installer' : 'installers'} · </span><b className="font-semibold tnum text-ink max-md:text-[0.9375rem]">{fmtMoney(total)}</b>{w.kind === 'now' ? ' so far' : ''}</span>
            {match.length > 0 && <Button variant="primary" icon={<Check />} className={cn(BAR_MAIN, 'max-md:ml-auto')} onClick={() => match.forEach((r) => approvePay(r.crew, w.key))} data-approve-match>{match.length === toApprove.length ? (match.length > 1 ? `Approve all ${match.length}` : 'Approve it') : match.length > 1 ? `Approve the ${match.length} that match` : 'Approve the one that matches'}</Button>}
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
    <Modal level={level} size="lg" footer={match.length ? <Button variant="primary" icon={<Check />} className="ml-auto max-sm:w-full" onClick={() => match.forEach((r) => approvePay(r.crew, week.key))} data-approve-match>{match.length > 1 ? `Approve the ${match.length} that match` : `Approve ${PEOPLE[match[0].crew].short}, ${fmtMoney(match[0].owe)}`}</Button> : undefined} onClose={s.close} title={`Installer pay · week of ${week.label}`} inlineClose header={<ListHead kind={{ icon: <HandCoins />, label: 'Installer pay' }} title={`Week of ${week.label.replace(/ – /, '\u00a0–\u00a0')}`} sub={`From the daily updates and each PO’s rates${smp(' · sample amounts')}`} who={meOf(s.role)} me={meOf(s.role)} when="Today" attrs={{ 'data-payweek-head': '' }} />} bodyClass="px-6 py-5 max-sm:px-4">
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
const pctOf = (n: number, of: number) => (n / (of || 1)) * 100
/** his PO's money on this job: what was paid, this week, what's left. On the green (a computer), on paper (a phone) */
function PoMoney({ p, many }: { p: NonNullable<ReturnType<typeof poBalance>>; many: boolean }) {
  const s = useStore()
  return (
    <div data-pay-po={p.ipo.id}>
      <button type="button" onClick={() => s.open({ t: 'ipo', id: p.ipo.id })} className="flex w-full items-baseline justify-between gap-3 text-left text-[0.9375rem] font-semibold text-ink underline-offset-2 hover:underline"><span className="min-w-0 break-words">{many ? s.jobs[p.ipo.jobId]?.name : 'His PO'}</span><span className="shrink-0 font-normal text-muted">{p.ipo.id}</span></button>
      <SumBar className="mb-3 mt-2.5" parts={[{ pct: pctOf(p.before, p.total), color: '#7fae95' }, { pct: pctOf(p.now, p.total), color: '#d9b45a' }]} />
      <dl className="m-0 flex flex-col gap-1.5">
        <SumRow k="The PO" v={fmtMoney(p.total)} />
        <SumRow k="Paid before" v={fmtMoney(p.before)} dot="#7fae95" />
        <SumRow k="This week" v={fmtMoney(p.now)} dot="#d9b45a" />
        <SumRow k="Left on it" v={fmtMoney(p.left)} bad={p.left < 0} strong />
      </dl>
    </div>
  )
}
/** (Dec 21, Jacob: "it should be more clear… where it's coming from… You should be able to see as you go through it") whose week and
 *  what we owe him on the green, with his PO's money; beside it day by day, room by room, what happened and what it's worth */
export function PayModal({ crew, week: wk, level }: { crew: PersonKey; week?: string; level: number }) {
  const s = useStore()
  const week = [THIS_WEEK, ...PAY_WEEKS].find((w) => w.key === wk) || PAY_WEEKS[0]
  const row = payRow(s, crew, week)
  if (!row) return null
  const name = PEOPLE[crew].short, why = mismatchWhy(row), tag = PAY_TAG[row.state]
  const pos = row.calc.jobs.map((j) => poBalance(s, crew, j, week)).filter((x): x is NonNullable<typeof x> => !!x)
  const off = row.state === 'check' || row.state === 'asked', gone = row.state === 'approved' || row.state === 'paid', on = row.state === 'running'
  const much = `${row.calc.days} ${row.calc.days === 1 ? 'day' : 'days'}, ${row.calc.sf} SF`, owe = fmtMoney(on ? row.calc.total : row.owe)
  const word = row.state === 'paid' ? `Paid to ${name}` : on ? 'So far' : `We owe ${name}`
  const says = on ? 'The week isn’t over. It’s ready to approve Monday.'
    : gone ? `${PAY_STATE[row.state].label} ${row.rec?.date || ''}${row.state === 'approved' ? ', a bill in QuickBooks' : ''}`
      : row.state === 'check' ? (row.owe < row.calc.total ? 'Approving pays what he billed.' : 'Approving pays what the daily updates show.') : row.state === 'asked' ? `Asked ${name} ${row.rec?.date}. Waiting for his answer.` : row.state === 'ready' ? '' : `No bill from ${name} yet. He gets this as his statement.`
  return (
    <PoShell level={level} size="est" onClose={s.close} name={PEOPLE[crew].name} sub={`Week of ${week.label}`} title="His week" tag={<EstTag cat={tag.cat} word={tag.word} />} line={row.calc.jobs.map((j) => s.jobs[j]?.name).filter(Boolean).join(', ')}
      side={<div className="flex flex-col gap-6 px-3 pt-2" data-pay-pos>{pos.map((p) => <PoMoney key={p.ipo.id} p={p} many={pos.length > 1} />)}</div>}
      sideFoot={<><div className="text-[0.9375rem] text-muted">{word}</div><div className="mt-1 font-display text-[2.25rem] font-bold leading-none tracking-[-0.02em] tnum text-ink" data-pay-owe>{owe}</div><div className="mt-2.5 text-[0.9375rem] text-muted">{much}</div></>}
      sum={owe} sumOf={word} note={much}
      pin={row.bill ? <FootSum mark="pay" label="From the daily updates" value={fmtMoney(row.calc.total)} beside={{ label: 'His bill', value: fmtMoney(row.bill.amount), off }} /> : undefined}
      footer={
        <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
          <span className={cn('mr-auto min-w-0 text-[0.9375rem] leading-snug max-sm:w-full empty:hidden', gone ? 'font-medium text-ok-700' : 'text-muted')} data-pay-says>{says}</span>
          {row.state === 'approved' && <Button icon={<Undo2 />} onClick={() => undoPay(crew, week.key)} className="max-sm:flex-1">Undo</Button>}
          {row.state === 'check' && <Button icon={<MessageCircleQuestion />} onClick={() => askAboutPay(crew, week.key)} className="max-sm:flex-1">Ask {name}</Button>}
          {!gone && !on && <Button variant="primary" icon={<Check />} onClick={() => approvePay(crew, week.key)} className="max-sm:flex-1" data-pay-approve>Approve {fmtMoney(row.owe)}</Button>}
        </div>
      }>
      <div data-pay-body>
        {why && <Say tone="bad" mark="why"><b className="font-semibold">{why.text}</b>{why.rooms.map((r) => <span key={r.room} className="block">{r.room}: he billed {fmtMoney(r.bill)}, the updates show {fmtMoney(r.calc)} ({r.where}).</span>)}</Say>}
        <PayDays row={row} />
        {pos.length > 0 && <div className="mt-3 flex flex-col gap-5 rounded-[0.875rem] border border-line bg-white px-4 py-4 md:hidden">{pos.map((p) => <PoMoney key={p.ipo.id} p={p} many={pos.length > 1} />)}</div>}
      </div>
    </PoShell>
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
          <WorkCard key={d.date + d.jobId} name={e?.day || d.date} more={[many ? s.jobs[d.jobId]?.name : '', e?.workers ? `${e.workers} on site` : ''].filter(Boolean).join(', ')} sum={fmtMoney(sum)} data-pay-day={d.date}>
            {rooms.map((room, at) => {
              const ls = d.lines.filter((l) => l.room === room)
              const amount = ls.reduce((n, l) => n + (l.amount || 0), 0)
              const priced = ls.some((l) => l.amount != null)
              const pics = media.filter((m) => same(m.room, room))
              const from = roomAt(d.jobId, room, iso)
              const to = roomAt(d.jobId, room, addDaysIso(iso, 1))
              return (
                <div key={room} className={cn('flex items-start gap-3.5 px-4 py-3', at > 0 && 'border-t border-line-2')} data-pay-room={room}>
                  {pics.length > 0 && <MediaTile m={pics[0]} className="h-12 w-12 !aspect-square shrink-0 rounded-[0.625rem]" onClick={() => s.open({ t: 'media', items: media, index: media.indexOf(pics[0]) })} />}
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-[0.9375rem] font-medium leading-snug text-ink">{room}{from != null && to != null && <>{' '}<span className="whitespace-nowrap font-normal text-muted tnum" data-pay-room-pct={`${from}→${to}`}>{from}% to {to}%</span></>}</div>
                    {ls.map((l) => {
                      const x = s.rooms[l.jobId]?.find((r) => same(r.name, l.room))?.surfaces.find((y) => same(y.name, l.surface))
                      const takes = takesTile(l.surface)
                      const prep = prepFits(l.room, l.surface)
                      const fromW = wordOf(l.from, takes, prep) || `${l.from}%`
                      const toW = wordOf(l.to, takes, prep) || `${l.to}%`
                      const moved = !l.from ? low(toW) : fromW === toW ? `${low(toW)}, ${l.from}% to ${l.to}%` : `${low(fromW)} to ${low(toW)}`
                      const how = l.sf != null && l.rate != null ? `${l.sf}\u00a0SF at\u00a0$${l.rate}` : l.how
                      return (
                        <div key={l.surface} className="mt-0.5 break-words text-[0.875rem] leading-snug text-muted" data-pay-line={areaName(l.room, l.surface)}>
                          <span className="text-ink-2" data-pay-area>{x?.name || l.surface}</span>: <span data-pay-moved>{moved}</span>, <span className={cn('tnum', l.amount == null && 'font-medium text-warn-700')} data-pay-how>{how}</span>
                        </div>
                      )
                    })}
                  </div>
                  <span className="shrink-0 text-right text-[0.9375rem] font-medium tnum text-ink" data-pay-amount>{priced ? fmtMoney(amount) : ''}</span>
                </div>
              )
            })}
            {notes.length > 0 && <p className="m-0 border-t border-line-2 px-4 py-2.5 text-[0.875rem] leading-snug text-ink-2" data-pay-note>{notes.join(' ')}</p>}
          </WorkCard>
        )
      })}
    </div>
  )
}
export const payDue = (s: Store) => (['owner', 'accounting'].includes(s.role) && !(s.rules.autoOff || []).includes('pay-review') ? (payOpen(s).length ? 1 : 0) : 0)
