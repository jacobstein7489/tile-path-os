/* (Dec 15, Jacob: "what are these things over there, profit, sales, pipeline, map… the modules were splitting things up
 * not properly") Profit — the company's money in one page, under Money, no tabs: the boxes on top say it.
 *   Made so far — what each project made: invoiced (QuickBooks) less what it cost (every bill and check in QuickBooks
 *     that says it's for that job: the installers', the materials', the rest), and the installers' share (the company's
 *     rule: about half). Losing money; where QuickBooks and Tile OS don't agree. Tap a project: its costs, bill by bill.
 *   Invoiced and paid — month by month, and by builder (its dates on top: the last 12 months unless picked).
 *   Owed to us — who owes us and how late (QuickBooks' own buckets: days past the due date).
 * Tap a builder: everything with them. The win rate (quoted and won) is on Estimates; the map is Leads.
 * Kept on this device: it opens with what was read last, and reads QuickBooks again in the background when that's
 * more than half a day old. Read only: nothing in QuickBooks changes. */
import * as React from 'react'
import { Building2, CircleCheckBig, CircleDollarSign, Hourglass, Receipt, RefreshCw, TriangleAlert, Wallet } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { PageMore } from '@/tileos/components/ui/pagemore'
import { Page, Table, Th, Tr, Td, EmptyRow, Bubbles, GroupRow } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { TODAY, md } from '@/tileos/lib/today'
import { useBooks, loadBooks, readBooks, jobsMoney, money, COST_WORD, type JobMoney, type CostKind } from './reportsdata'
import { useSales, loadSales, readSales, salesReport, bidsOf, pipeReport, STANDING_WORD, type AgeKey } from './reportsales'
import { MonthBars } from './monthbars'
import { useRange, RangePick, MONEY_RANGES } from './reportrange'

export const WHY: Record<string, string> = {
  notconnected: 'QuickBooks isn’t connected. Settings → QuickBooks → Connect QuickBooks.',
  reconnect: 'QuickBooks needs connecting again. Settings → QuickBooks.',
  nokeys: 'QuickBooks isn’t connected. Settings → QuickBooks → Connect QuickBooks.',
  offline: 'Couldn’t reach QuickBooks just now. Try again in a minute.',
}
export const clock = (at: number) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const pctWord = (n: number | null) => (n == null ? '' : `${n}%`)
/** "Nov 3" (another year: "Nov 3, 2025") */
export const dayWord = (iso: string) => (iso ? `${md(iso)}${iso.slice(0, 4) !== TODAY.slice(0, 4) ? `, ${iso.slice(0, 4)}` : ''}` : '')
/** the installers' share over the rule (about half, give or take a little): red */
const OVER = 55
/** half a day old: read again (in the background) when the page opens */
export const STALE = 12 * 3600_000
/** what was read last, from this device; QuickBooks again in the background when it's old */
export function useBooksRead(live: boolean) {
  React.useEffect(() => {
    void loadBooks().then(() => { const b = useBooks.getState().books; if (live && (!b || Date.now() - b.at > STALE)) void readBooks() })
  }, [live])
}
export function useSalesRead(live: boolean) {
  React.useEffect(() => {
    void loadSales().then(() => { const x = useSales.getState().sales; if (live && (!x || Date.now() - x.at > STALE)) void readSales() })
  }, [live])
}
/** QuickBooks isn't there, or said no: in words, and how to fix it */
export function WhyNote({ why, have, own }: { why?: string; have: boolean; own?: string }) {
  return <div className="mb-3 rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-ink-2 max-md:m-3" data-books-why={why || 'notconnected'}>{WHY[why || 'notconnected'] || 'QuickBooks said no. Try again in a minute.'}{!have && own ? ` ${own}` : ''}</div>
}
const AGES: { k: AgeKey; label: string }[] = [{ k: 'current', label: 'Not due yet' }, { k: 'd30', label: '1–30 late' }, { k: 'd60', label: '31–60 late' }, { k: 'd90', label: '61–90 late' }, { k: 'over90', label: '90+ late' }]
type View = 'made' | 'losing' | 'differs' | 'billed' | 'owed' | 'late'
export type MoneyReport = 'profit' | 'billed' | 'owed'
const TITLE: Record<MoneyReport, string> = { profit: 'Profit by project', billed: 'Invoiced and paid', owed: 'Who owes us' }

/** (Dec 25) three reports in Reports, each its own page: Profit by project, Invoiced and paid, Who owes us — each with
 *  its dates on top (who owes us: as of today) */
export function ProfitPage({ report = 'profit' }: { report?: MoneyReport }) {
  const s = useStore()
  const { books, reading: readingB, why: whyB } = useBooks()
  const { sales, reading: readingS, why: whyS } = useSales()
  const liveB = !!REAL.qb?.bills
  const liveS = !!REAL.qb?.sales
  useBooksRead(liveB)
  useSalesRead(liveS)
  const [view, setView] = React.useState<View>(report === 'profit' ? 'made' : report)
  const [q, setQ] = React.useState('')
  const byJob = report === 'profit'
  /* each report's own dates: what each project made, all of it unless asked; invoiced and paid, the last 12 months */
  const [range, setRange] = useRange(report, report === 'profit' ? 'all' : 'last12', MONEY_RANGES)
  const dated = report !== 'owed' && !!range.from
  /* worked out once for what was read (and when the projects change), not at every key typed */
  const { rows, loose } = React.useMemo(() => jobsMoney(s, books, byJob && dated ? range : undefined), [s, books, byJob, dated, range.from, range.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const r = React.useMemo(() => (sales ? salesReport(sales, TODAY, report === 'billed' ? range : undefined) : undefined), [sales, report, range.from, range.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const name = (x: JobMoney) => s.jobs[x.jobId]?.name || ''
  /* what it made is known for the ones linked to QuickBooks; the rest: what Tile OS billed, under them */
  const linked = rows.filter((x) => x.linked)
  const unlinked = rows.filter((x) => !x.linked)
  const low = linked.filter((x) => (x.margin ?? 0) < 0)
  const diffs = linked.filter((x) => x.diff)
  const needle = q.trim().toLowerCase()
  const foundJob = (x: JobMoney) => !needle || `${name(x)} ${s.jobs[x.jobId]?.client || ''}`.toLowerCase().includes(needle)
  const shown = (view === 'losing' ? low : view === 'differs' ? diffs : linked).filter(foundJob).sort((a, b) => (a.marginPct ?? 999) - (b.marginPct ?? 999))
  /* not linked to QuickBooks: what Tile OS billed (all of it — it has no dates to go by) */
  const rest = view === 'made' && !dated ? unlinked.filter(foundJob).sort((a, b) => b.billedHere - a.billedHere) : []
  const base = linked.reduce((n, x) => n + (x.invoiced ?? x.billedHere), 0)
  const made = base - linked.reduce((n, x) => n + x.cost.total, 0)
  /* the builders: billed, paid, owed — and how late */
  const late60 = (x: { age: Record<AgeKey, number> }) => x.age.d90 + x.age.over90
  const owedish = report === 'owed'
  const builders = (r?.rows || [])
    .filter((x) => (!needle || x.builder.toLowerCase().includes(needle)) && (owedish ? x.owed >= 1 && (view !== 'late' || late60(x) >= 1) : x.billed >= 1 || x.paid >= 1))
    .sort((a, b) => (owedish ? b.owed - a.owed : b.billed - a.billed))
  const reading = byJob ? readingB : readingS
  const at = byJob ? books?.at : sales?.at
  const why = byJob ? whyB : whyS
  const live = byJob ? liveB : liveS
  const pick = (k: View, all: View) => () => setView(view === k ? all : k)
  const cols = owedish ? 7 : 5
  const lateSum = (r?.rows || []).reduce((n, x) => n + late60(x), 0)
  /* its boxes: what it comes to (a tap on the rest: only those) */
  const boxes = report === 'profit' ? [
    { key: 'made', /* (Jan 1) the share is in its words: on a phone the sum stays on one line */ label: `${dated ? 'Profit' : 'Profit so far'}${books && base > 0 ? `, ${Math.round((made / base) * 100)}%` : ''}`, count: books ? money(made) : '—', icon: <CircleDollarSign />, color: 'green' as const, on: view === 'made', onClick: () => setView('made') },
    { key: 'losing', label: 'Losing money', count: books ? low.length : '—', icon: <TriangleAlert />, color: 'red' as const, on: view === 'losing', onClick: pick('losing', 'made') },
    /* QuickBooks and Tile OS agree or not: over all of it (Tile OS's bills have no dates to go by) */
    ...(dated ? [] : [{ key: 'differs', label: 'QuickBooks differs', count: books ? diffs.length : '—', icon: <Building2 />, color: 'slate' as const, on: view === 'differs', onClick: pick('differs', 'made') }]),
  ] : report === 'billed' ? [
    { key: 'billed', label: 'Invoiced', count: r ? money(r.billed) : '—', icon: <Receipt />, color: 'blue' as const },
    { key: 'paid', label: 'Paid', count: r ? money(r.paid) : '—', icon: <CircleCheckBig />, color: 'green' as const },
  ] : [
    { key: 'owed', label: 'Owed to us', count: r ? money(r.owed) : '—', icon: <Hourglass />, color: 'amber' as const, on: view === 'owed', onClick: () => setView('owed') },
    { key: 'late', label: 'Over 60 days late', count: r ? money(lateSum) : '—', icon: <TriangleAlert />, color: 'red' as const, on: view === 'late', onClick: pick('late', 'owed') },
  ]
  return (
    <Page
      title={TITLE[report]}
      sub={at ? `From QuickBooks · read ${clock(at)}` : 'From QuickBooks'}
      find={{ value: q, onChange: setQ, placeholder: byJob ? 'Search projects' : 'Search builders', phone: !byJob }}
      actions={
        <>
          {!owedish && <RangePick value={range} onChange={setRange} keys={MONEY_RANGES} />}
          {/* a phone: who owes us has no dates to pick, so no ··· on a line of its own either (Invoiced and paid reads the same numbers again) */}
          <span className={owedish ? 'contents max-sm:hidden' : 'contents'}><PageMore label="More for this report" items={[(liveB || liveS) && { label: readingB || readingS ? 'Reading QuickBooks…' : 'Read QuickBooks again', icon: <RefreshCw className={cn('h-4 w-4', (readingB || readingS) && 'animate-spin')} />, onSelect: () => { if (!readingB && !readingS) { void readBooks(); void readSales() } }, mark: 'data-books-read' }]} /></span>
        </>
      }
      top={<Bubbles items={boxes} />}
    >
      {(why || (!live && !(byJob ? books : sales))) && <WhyNote why={why} have={!!(byJob ? books : sales)} own={byJob ? 'Till then, Tile OS’s own numbers.' : undefined} />}
      {report === 'billed' && r && <MonthBars label="Invoiced and paid, month by month" points={r.months.map((m) => ({ ...m, a: m.billed, b: m.paid }))} aName="Invoiced" bName="Paid" />}
      {byJob ? (
        <Table minWidth={980}>
          <thead>
            <tr>
              {/* a phone: the project and what it made — the rest in its window */}
              <Th className="xl:w-[18rem]">Project</Th>
              <Th w="8.5rem" right className="max-md:hidden">Contract</Th>
              <Th w="8.5rem" right className="max-md:hidden">Invoiced</Th>
              <Th w="8.5rem" right className="max-lg:hidden">Installers</Th>
              <Th w="8.5rem" right className="max-lg:hidden">Materials</Th>
              <Th w="8rem" right className="max-md:hidden">Cost</Th>
              <Th right className="w-[9rem] max-md:w-[7rem]">Profit</Th>
            </tr>
          </thead>
          <tbody>
            {reading && !books && <GroupRow label="Reading QuickBooks…" colSpan={7} phoneSpan={2} />}
            {[...shown, ...rest].map((x, i) => (
              <React.Fragment key={x.jobId}>
              {i === shown.length && <GroupRow label={books ? 'Not linked to QuickBooks' : 'What Tile OS billed'} count={rest.length} colSpan={7} phoneSpan={2} />}
              <Tr onClick={() => s.open({ t: 'jobprofit', jobId: x.jobId })}>
                <Td>
                  <div className="break-words text-[0.9375rem] text-ink" data-profit-row={x.jobId}>{name(x)}</div>
                  {/* what QuickBooks and Tile OS each billed: under "QuickBooks differs" (the rest: the builder — not a page of red) */}
                  <div className={cn('break-words text-[0.8125rem]', view === 'differs' && x.diff ? 'text-bad-600' : 'text-muted')} data-profit-sub>{(view === 'differs' && x.diff) || s.jobs[x.jobId]?.client}</div>
                </Td>
                <Td right className="tnum max-md:hidden">{x.worth ? money(x.worth) : ''}</Td>
                <Td right className="tnum max-md:hidden">{money(x.invoiced ?? x.billedHere)}{x.invoiced == null && <span className="block text-[0.6875rem] leading-none text-faint">in Tile OS</span>}</Td>
                <Td right className={cn('tnum max-lg:hidden', (x.installerPct || 0) > OVER && 'font-semibold text-bad-600')}>{x.cost.installer ? money(x.cost.installer) : ''}{x.installerPct != null && <span className="block text-[0.6875rem] leading-none text-faint" data-profit-installer-pct>{x.installerPct}%</span>}</Td>
                <Td right className="tnum max-lg:hidden">{x.cost.materials ? money(x.cost.materials) : ''}</Td>
                <Td right className="tnum max-md:hidden">{x.cost.total ? money(x.cost.total) : ''}</Td>
                <Td right className={cn('tnum font-semibold', (x.margin ?? 0) < 0 ? 'text-bad-600' : 'text-ink')}>
                  {x.margin != null ? (
                    <span data-profit-made={x.margin}>{money(x.margin)}<span className="block text-[0.6875rem] font-normal leading-none text-faint">{pctWord(x.marginPct)}</span></span>
                  ) : (
                    /* not linked: a computer has what Tile OS billed beside it; a phone shows it here, under the band that says so */
                    <><span className="font-normal text-faint max-md:hidden">—</span><span className="font-normal text-muted md:hidden" data-profit-billed-here>{money(x.billedHere)}<span className="block text-[0.6875rem] leading-none text-faint">billed</span></span></>
                  )}
                </Td>
              </Tr>
              </React.Fragment>
            ))}
            {!shown.length && !rest.length && !reading && (
              <EmptyRow colSpan={7} phoneSpan={2} title={rows.length ? 'Nothing here' : 'No project with money on it yet'} sub={rows.length ? 'Try another one on top.' : liveB ? 'Once projects are billed, or QuickBooks has bills for them, they show here.' : 'Connect QuickBooks to see what each project cost.'} />
            )}
            {books && loose.total > 0 && view === 'made' && !needle && (
              <Tr onClick={() => s.open({ t: 'jobprofit', jobId: '' })}>
                <Td><div className="text-[0.9375rem] text-ink-2" data-profit-loose>Not on a project</div><div className="text-[0.8125rem] text-muted">Bills and checks that don’t say which job</div></Td>
                <Td right className="max-md:hidden" />
                <Td right className="max-md:hidden" />
                <Td right className="tnum max-lg:hidden">{loose.installer ? money(loose.installer) : ''}</Td>
                <Td right className="tnum max-lg:hidden">{loose.materials ? money(loose.materials) : ''}</Td>
                <Td right className="tnum max-md:hidden">{money(loose.total)}</Td>
                <Td right className="tnum text-muted">{money(-loose.total)}</Td>
              </Tr>
            )}
          </tbody>
        </Table>
      ) : (
        <Table minWidth={owedish ? 980 : 760}>
          <thead>
            {owedish ? (
              <tr>
                <Th className="xl:w-[16rem]">Builder</Th>
                <Th w="9rem" right>Owed</Th>
                {AGES.map((a) => <Th key={a.k} w="8rem" right className={a.k === 'd90' || a.k === 'over90' ? 'max-md:hidden' : 'max-lg:hidden'}>{a.label}</Th>)}
              </tr>
            ) : (
              <tr>
                <Th className="xl:w-[18rem]">Builder</Th>
                <Th w="9rem" right>Invoiced</Th>
                <Th w="9rem" right className="max-md:hidden">Paid</Th>
                <Th w="9rem" right className="max-md:hidden">Owed now</Th>
                <Th w="7rem" right className="max-lg:hidden">Share</Th>
              </tr>
            )}
          </thead>
          <tbody>
            {reading && !sales && <GroupRow label="Reading QuickBooks…" colSpan={cols} phoneSpan={2} />}
            {builders.map((x) => (
              <Tr key={x.builder} onClick={() => s.open({ t: 'builderreport', builder: x.builder })}>
                <Td>
                  <div className="break-words text-[0.9375rem] text-ink" data-sales-row={x.builder}>{x.builder}</div>
                  <div className="break-words text-[0.8125rem] text-muted">{x.open.length ? `${x.open.length} open ${x.open.length === 1 ? 'invoice' : 'invoices'}` : 'Nothing open'}</div>
                </Td>
                {owedish ? (
                  <>
                    <Td right className="tnum font-semibold text-ink">
                      <span data-sales-owed={x.owed}>{money(x.owed)}</span>
                      {/* a phone: the late part under it (a computer has its own columns) */}
                      {late60(x) >= 1 && <span className="block text-[0.75rem] font-normal leading-tight text-bad-600 [text-wrap:balance] md:hidden">{/* all of it: the same sum isn't said twice */}{x.owed - late60(x) < 1 ? 'Over 60 days late' : `${money(late60(x))} over 60 days late`}</span>}
                    </Td>
                    {AGES.map((a) => <Td key={a.k} right className={cn('tnum', a.k === 'd90' || a.k === 'over90' ? 'max-md:hidden' : 'max-lg:hidden', (a.k === 'd90' || a.k === 'over90') && x.age[a.k] >= 1 && 'font-semibold text-bad-600')}>{x.age[a.k] >= 1 ? money(x.age[a.k]) : ''}</Td>)}
                  </>
                ) : (
                  <>
                    <Td right className="tnum font-semibold text-ink"><span data-sales-billed={x.billed}>{money(x.billed)}</span></Td>
                    <Td right className="tnum text-ink max-md:hidden">{money(x.paid)}</Td>
                    <Td right className={cn('tnum max-md:hidden', late60(x) >= 1 ? 'text-bad-600' : 'text-ink-2')}>{x.owed >= 1 ? money(x.owed) : ''}</Td>
                    <Td right className="tnum text-muted max-lg:hidden">{r!.billed > 0 && x.billed > 0 ? ((x.billed / r!.billed) * 100 < 0.5 ? '<1%' : `${Math.round((x.billed / r!.billed) * 100)}%`) : ''}</Td>
                  </>
                )}
              </Tr>
            ))}
            {!builders.length && !(reading && !sales) && (
              <EmptyRow colSpan={cols} phoneSpan={2} title={!sales ? 'QuickBooks isn’t read yet' : needle ? 'No builder by that name' : owedish ? (view === 'late' ? 'Nobody over 60 days late' : 'Nobody owes us') : 'Nothing invoiced in these dates'} sub={!sales ? (liveS ? 'Read QuickBooks again, from ··· on top.' : 'Connect QuickBooks to see what was invoiced.') : undefined} />
            )}
          </tbody>
        </Table>
      )}
    </Page>
  )
}

/* ================= one builder: everything with them ================= */
export function BuilderReportModal({ builder, level }: { builder: string; level: number }) {
  const s = useStore()
  const { sales } = useSales()
  const sr = React.useMemo(() => (sales ? salesReport(sales) : undefined), [sales])
  const x = sr?.rows.find((r) => r.builder === builder)
  const pr = React.useMemo(() => pipeReport(bidsOf(s, sales).filter((b) => b.builder === builder)), [s.estimates, s.jobs, sales, builder]) // eslint-disable-line react-hooks/exhaustive-deps
  /* the last 12 months', and what's still waiting for a yes */
  const bids = [...(pr.rows[0]?.bids || [])].sort((a, b) => b.last.localeCompare(a.last))
  const line = (label: string, value: string, tone?: string, attr?: string) => (
    <div className="flex items-baseline justify-between gap-4 border-t border-line-2 py-2.5 first:border-t-0" {...(attr ? { [attr]: '' } : {})}>
      <span className="text-[0.9375rem] text-ink-2">{label}</span>
      <span className={cn('tnum text-[0.9375rem] font-semibold', tone || 'text-ink')}>{value}</span>
    </div>
  )
  const late60 = x ? x.age.d90 + x.age.over90 : 0
  return (
    <Modal level={level} size="md" onClose={s.close} title={builder} sub="The last 12 months, from QuickBooks">
      <div className="flex flex-col gap-4" data-builder-window={builder}>
        <div className="rounded-xl border border-line bg-white px-4 py-1">
          {line('Invoiced', money(x?.billed || 0))}
          {line('Paid', money(x?.paid || 0))}
          {line('Owed now', money(x?.owed || 0), late60 >= 1 ? 'text-bad-600' : undefined, 'data-builder-owed')}
          {pr.n > 0 && line('Quoted', money(pr.quoted))}
          {pr.n > 0 && line('Won', `${money(pr.won)} · ${pr.wonN} of ${pr.n}`, undefined, 'data-builder-won')}
        </div>
        {!!x?.open.length && (
          <section data-builder-open>
            <div className="flex items-baseline justify-between px-1 pb-1.5 text-[0.8125rem] font-semibold text-muted"><span>Still to be paid</span><span className="tnum">{money(x.owed)}</span></div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              {x.open.map((i) => (
                <div key={i.id} className="flex items-baseline gap-3 border-t border-line-2 px-4 py-2 first:border-t-0" data-builder-invoice>
                  <span className="min-w-0 flex-1"><span className="block break-words text-[0.875rem] text-ink">{i.job}</span><span className="block text-[0.75rem] text-muted">{[i.doc ? `Invoice ${i.doc}` : 'Invoice', dayWord(i.date)].join(' · ')}</span></span>
                  <span className="shrink-0 text-right"><span className="tnum block text-[0.875rem] text-ink">{money(i.balance)}</span><span className={cn('block text-[0.75rem]', i.late > 60 ? 'font-semibold text-bad-600' : 'text-muted')}>{i.late > 0 ? `${i.late} ${i.late === 1 ? 'day' : 'days'} late` : i.due ? `Due ${dayWord(i.due)}` : 'Not due yet'}</span></span>
                </div>
              ))}
            </div>
          </section>
        )}
        {!!bids.length && (
          <section data-builder-bids>
            <div className="flex items-baseline justify-between px-1 pb-1.5 text-[0.8125rem] font-semibold text-muted"><span>Estimates</span><span className="tnum">{bids.length}</span></div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              {bids.slice(0, 60).map((b) => (
                <button key={b.key} type="button" disabled={!b.tileos} onClick={() => b.tileos && s.open({ t: 'estimate', id: b.tileos })} className="flex w-full items-baseline gap-3 border-t border-line-2 px-4 py-2 text-left first:border-t-0 enabled:hover:bg-wash/60" data-builder-bid={b.standing}>
                  <span className="min-w-0 flex-1"><span className="block break-words text-[0.875rem] text-ink">{b.job}</span><span className="block text-[0.75rem] text-muted">{[dayWord(b.date), b.docs.length > 1 ? `${b.docs.length} versions` : '', b.tileos ? 'In Tile OS' : ''].filter(Boolean).join(' · ')}</span></span>
                  <span className="shrink-0 text-right"><span className="tnum block text-[0.875rem] text-ink">{money(b.amount)}</span><span className={cn('block text-[0.75rem]', b.standing === 'won' ? 'font-semibold text-[#2c8a5b]' : 'text-muted')}>{STANDING_WORD[b.standing]}</span></span>
                </button>
              ))}
            </div>
          </section>
        )}
        {!x && !bids.length && <div className="rounded-xl bg-wash px-4 py-3 text-[0.875rem] text-muted">{sales ? 'Nothing with them in QuickBooks in 12 months.' : 'QuickBooks isn’t read yet.'}</div>}
      </div>
    </Modal>
  )
}

/** one project's money: what it comes to, invoiced, paid; each cost, bill by bill — the installers', the materials',
 *  the rest. No project (''): the bills and checks that don't say which job */
export function JobProfitModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const { books } = useBooks()
  const { rows, looseLines, loose } = jobsMoney(s, books)
  const r = rows.find((x) => x.jobId === jobId)
  const job = jobId ? s.jobs[jobId] : undefined
  const lines = jobId ? r?.lines || [] : [...looseLines].sort((a, b) => b.amount - a.amount).slice(0, 200)
  const kinds: CostKind[] = ['installer', 'materials', 'other']
  const line = (label: string, value: string, tone?: string, attr?: string) => (
    <div className="flex items-baseline justify-between gap-4 border-t border-line-2 py-2.5 first:border-t-0" {...(attr ? { [attr]: '' } : {})}>
      <span className="text-[0.9375rem] text-ink-2">{label}</span>
      <span className={cn('tnum text-[0.9375rem] font-semibold', tone || 'text-ink')}>{value}</span>
    </div>
  )
  return (
    <Modal level={level} size="md" onClose={s.close} title={job ? job.name : 'Not on a project'} sub={job ? job.client : 'Bills and checks in QuickBooks with no job on them. Add the job in QuickBooks and they show up there.'}>
      <div className="flex flex-col gap-4" data-profit-window={jobId || 'loose'}>
        {r && (
          <div className="rounded-xl border border-line bg-white px-4 py-1">
            {r.worth > 0 && line('Contract', money(r.worth))}
            {line(r.invoiced == null ? 'Billed (Tile OS)' : 'Invoiced in QuickBooks', money(r.invoiced ?? r.billedHere))}
            {r.open != null && r.open >= 1 && line('Balance due', money(r.open), 'text-warn-700')}
            {line('Cost so far', money(r.cost.total))}
            {r.margin != null ? line('Profit so far', `${money(r.margin)}${r.marginPct != null ? ` · ${r.marginPct}%` : ''}`, r.margin < 0 ? 'text-bad-600' : 'text-[#2c8a5b]', 'data-profit-window-made') : line('Profit so far', 'Link it to QuickBooks to see', 'text-muted')}
            {r.installerPct != null && line('Installers’ share', `${r.installerPct}%`, r.installerPct > OVER ? 'text-bad-600' : undefined)}
            {r.pos > 0 && line('Installer POs in QuickBooks', money(r.pos))}
          </div>
        )}
        {r?.diff && <div className="rounded-xl bg-bad-50 px-4 py-3 text-[0.875rem] text-bad-700" data-profit-diff>{r.diff} billed. One of them is missing an invoice, or one went to another customer.</div>}
        {!jobId && line('All of them', money(loose.total))}
        {kinds.map((k) => {
          const ls = lines.filter((l) => l.kind === k)
          if (!ls.length) return null
          return (
            <section key={k} data-profit-kind={k}>
              <div className="flex items-baseline justify-between px-1 pb-1.5 text-[0.8125rem] font-semibold text-muted"><span>{COST_WORD[k]}</span><span className="tnum">{money(ls.reduce((n, l) => n + l.amount, 0))}</span></div>
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                {ls.map((l) => (
                  <div key={l.id} className="flex items-baseline gap-3 border-t border-line-2 px-4 py-2 first:border-t-0" data-profit-line>
                    <span className="min-w-0 flex-1"><span className="block text-[0.875rem] text-ink">{l.vendor}</span><span className="block break-words text-[0.75rem] text-muted">{[l.doc, l.date, l.desc].filter(Boolean).join(' · ')}</span></span>
                    <span className="tnum shrink-0 text-[0.875rem] text-ink">{money(l.amount)}</span>
                  </div>
                ))}
              </div>
            </section>
          )
        })}
        {!lines.length && <div className="rounded-xl bg-wash px-4 py-3 text-[0.875rem] text-muted"><Wallet className="mr-1.5 inline h-4 w-4 align-[-0.15em]" />{books ? 'No bill or check in QuickBooks says it’s for this job.' : 'QuickBooks isn’t read yet.'}</div>}
      </div>
    </Modal>
  )
}
