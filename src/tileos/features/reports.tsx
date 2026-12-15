/* (Dec 14, Jacob: "reports — financial, sales, pipeline, profit margins… conversions… a full suite") Reports, four
 * of them, one switch on top:
 *   Profit — what each project made: what it comes to, what was invoiced (QuickBooks), what it cost (every bill and
 *            check in QuickBooks that says it's for that job: the installers', the materials', the rest), the margin
 *            and the installers' share (the company's rule: about half). Where QuickBooks and Tile OS don't agree, the
 *            line says so. Tap a project: its costs, bill by bill.
 *   Sales — invoiced and paid, month by month; who owes us and how late (QuickBooks' own buckets).
 *   Pipeline — what we quoted and what we won, month by month and by builder; what's out waiting for a yes.
 *   Map — (Dec 14, evening: "make a map… which region did we touch… routes to drive through and find houses people are
 *            building… leads") every job and estimate where it is, the towns we work in, the new houses being built
 *            there (the state's permit list), and a drive through any part of it.
 * Tap a builder: everything with them. Whoever sees Billing sees it. Read only: nothing in QuickBooks changes. */
import * as React from 'react'
import { Building2, CircleDollarSign, Clock, FileText, HardHat, Home, Hourglass, MapPin, Navigation, Percent, Receipt, RefreshCw, TriangleAlert, Trophy, Wallet, X, XCircle } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button, SegmentTabs } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { Page, Table, Th, Tr, Td, EmptyRow, Bubbles, GroupRow } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { TODAY, daysBetween, md } from '@/tileos/lib/today'
import { useBooks, readBooks, jobsMoney, money, COST_WORD, type JobMoney, type CostKind } from './reportsdata'
import { useSales, readSales, salesReport, bidsOf, pipeReport, STANDING_WORD, type AgeKey, type Bid, type Month } from './reportsales'
import { ourSpots, ptOf, middleOf, useNewHouses, readNewHouses, houseSpots, townsOf, KIND_COLOR, KIND_WORD, type Spot, type SpotKind } from './reportmap'
import { SlippyMap, type MapHandle } from '@/tileos/components/ui/map'
import { findPlacesMany, inOrder, mapsRoute, miles, type Pt as GeoPt } from '@/tileos/lib/route'
import { houseAddress } from '@/lib/njhouses'

const WHY: Record<string, string> = {
  notconnected: 'QuickBooks isn’t connected. Settings → QuickBooks → Connect QuickBooks.',
  reconnect: 'QuickBooks needs connecting again. Settings → QuickBooks.',
  nokeys: 'QuickBooks isn’t connected. Settings → QuickBooks → Connect QuickBooks.',
  offline: 'Couldn’t reach QuickBooks just now. Try again in a minute.',
}
const clock = (at: number) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const pctWord = (n: number | null) => (n == null ? '' : `${n}%`)
/** "Nov 3" (another year: "Nov 3, 2025") */
const dayWord = (iso: string) => (iso ? `${md(iso)}${iso.slice(0, 4) !== TODAY.slice(0, 4) ? `, ${iso.slice(0, 4)}` : ''}` : '')
/** the installers' share over the rule (about half, give or take a little): red */
const OVER = 55
/** an hour old: read again when the page opens */
const STALE = 60 * 60_000

type RTab = 'profit' | 'sales' | 'pipeline' | 'map'
const TABS: { key: RTab; label: string }[] = [{ key: 'profit', label: 'Profit' }, { key: 'sales', label: 'Sales' }, { key: 'pipeline', label: 'Pipeline' }, { key: 'map', label: 'Map' }]
const isTab = (t?: string): t is RTab => t === 'profit' || t === 'sales' || t === 'pipeline' || t === 'map'

export function ReportsPage() {
  const s = useStore()
  const [tab, setTab] = React.useState<RTab>(() => (isTab(s.route.tab) ? s.route.tab : 'profit'))
  React.useEffect(() => { if (isTab(s.route.tab)) setTab(s.route.tab) }, [s.route.tab])
  return tab === 'sales' ? <SalesReport tab={tab} onTab={setTab} /> : tab === 'pipeline' ? <PipelineReport tab={tab} onTab={setTab} /> : tab === 'map' ? <MapReport tab={tab} onTab={setTab} /> : <ProfitReport tab={tab} onTab={setTab} />
}

/** on top, the same on all three: which report, and read QuickBooks again (a phone: its mark only) */
function Head({ tab, onTab, live, reading, onRead }: { tab: RTab; onTab: (t: RTab) => void; live: boolean; reading: boolean; onRead: () => void }) {
  return (
    <div className="flex items-center gap-2.5 max-md:w-full" data-reports-head>
      <SegmentTabs<RTab> value={tab} onChange={onTab} items={TABS} className="max-md:flex-1 max-md:[&>button]:flex-1" />
      {live && (
        <Button icon={<RefreshCw className={cn(reading && 'animate-spin')} />} onClick={onRead} disabled={reading} aria-label="Read QuickBooks again" title="Read QuickBooks again" className="max-md:h-11 max-md:w-11 max-md:px-0" data-books-read>
          <span className="max-md:hidden">{reading ? 'Reading QuickBooks…' : 'Read QuickBooks again'}</span>
        </Button>
      )}
    </div>
  )
}
/** QuickBooks isn't there, or said no: in words, and how to fix it */
function WhyNote({ why, have, own }: { why?: string; have: boolean; own?: string }) {
  return <div className="mb-3 rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-ink-2 max-md:m-3" data-books-why={why || 'notconnected'}>{WHY[why || 'notconnected'] || 'QuickBooks said no. Try again in a minute.'}{!have && own ? ` ${own}` : ''}</div>
}

/* ================= Profit ================= */
function ProfitReport({ tab, onTab }: { tab: RTab; onTab: (t: RTab) => void }) {
  const s = useStore()
  const { books, reading, why } = useBooks()
  const [view, setView] = React.useState<'all' | 'low' | 'installer' | 'diff'>('all')
  const [q, setQ] = React.useState('')
  const live = !!REAL.qb?.bills
  /* read when the page opens (QuickBooks connected), unless it was read in the last hour */
  React.useEffect(() => { if (live && (!books || Date.now() - books.at > STALE)) void readBooks() }, [live]) // eslint-disable-line react-hooks/exhaustive-deps
  const { rows, loose } = jobsMoney(s, books)
  const name = (r: JobMoney) => s.jobs[r.jobId]?.name || ''
  /* what it made is known for the ones linked to QuickBooks; the rest: what Tile OS billed, under them */
  const linked = rows.filter((r) => r.linked)
  const unlinked = rows.filter((r) => !r.linked)
  const low = linked.filter((r) => (r.margin ?? 0) < 0)
  const over = linked.filter((r) => (r.installerPct || 0) > OVER)
  const diffs = linked.filter((r) => r.diff)
  const found = (r: JobMoney) => !q.trim() || `${name(r)} ${s.jobs[r.jobId]?.client || ''}`.toLowerCase().includes(q.trim().toLowerCase())
  const shown = (view === 'low' ? low : view === 'installer' ? over : view === 'diff' ? diffs : linked).filter(found).sort((a, b) => (a.marginPct ?? 999) - (b.marginPct ?? 999))
  const rest = view === 'all' ? unlinked.filter(found).sort((a, b) => b.billedHere - a.billedHere) : []
  const base = linked.reduce((n, r) => n + (r.invoiced ?? r.billedHere), 0)
  const cost = linked.reduce((n, r) => n + r.cost.total, 0)
  const made = base - cost
  const pick = (k: typeof view) => () => setView(view === k ? 'all' : k)
  return (
    <Page
      title="Reports"
      sub={books ? `Profit by project · from QuickBooks, read ${clock(books.at)}` : 'Profit by project'}
      find={{ value: q, onChange: setQ, placeholder: 'Search projects' }}
      actions={<Head tab={tab} onTab={onTab} live={live} reading={reading} onRead={() => void readBooks()} />}
      top={
        <Bubbles
          items={[
            { key: 'all', label: 'Made so far', count: books ? `${money(made)}${base > 0 ? ` · ${Math.round((made / base) * 100)}%` : ''}` : '—', icon: <CircleDollarSign />, color: 'green', on: view === 'all', onClick: () => setView('all') },
            { key: 'low', label: 'Losing money', count: low.length, icon: <TriangleAlert />, color: 'red', on: view === 'low', onClick: pick('low'), gapBefore: true },
            { key: 'installer', label: `Installers over ${OVER}%`, count: over.length, icon: <HardHat />, color: 'amber', on: view === 'installer', onClick: pick('installer') },
            { key: 'diff', label: 'QuickBooks differs', count: diffs.length, icon: <Building2 />, color: 'slate', on: view === 'diff', onClick: pick('diff') },
          ]}
        />
      }
    >
      {(why || (!live && !books)) && <WhyNote why={why} have={!!books} own="Till then, Tile OS’s own numbers." />}
      <Table minWidth={980}>
        <thead>
          <tr>
            {/* a phone: the project and what it made — the rest in its window */}
            <Th className="xl:w-[18rem]">Project</Th>
            <Th w="8.5rem" right className="max-md:hidden">Comes to</Th>
            <Th w="8.5rem" right className="max-md:hidden">Invoiced</Th>
            <Th w="8.5rem" right className="max-lg:hidden">Installers</Th>
            <Th w="8.5rem" right className="max-lg:hidden">Materials</Th>
            <Th w="8rem" right className="max-md:hidden">Cost</Th>
            <Th right className="w-[9rem] max-md:w-[7rem]">Made</Th>
          </tr>
        </thead>
        <tbody>
          {reading && !books && <GroupRow label="Reading QuickBooks…" colSpan={7} phoneSpan={2} />}
          {[...shown, ...rest].map((r, i) => (
            <React.Fragment key={r.jobId}>
            {i === shown.length && <GroupRow label={books ? 'Not linked to QuickBooks · what Tile OS billed' : 'What Tile OS billed'} count={rest.length} colSpan={7} phoneSpan={2} />}
            <Tr onClick={() => s.open({ t: 'jobprofit', jobId: r.jobId })}>
              <Td>
                <div className="break-words text-[0.9375rem] text-ink" data-profit-row={r.jobId}>{name(r)}</div>
                <div className={cn('break-words text-[0.8125rem]', r.diff ? 'text-bad-600' : 'text-muted')} data-profit-sub>{r.diff || s.jobs[r.jobId]?.client}</div>
              </Td>
              <Td right className="tnum max-md:hidden">{r.worth ? money(r.worth) : ''}</Td>
              <Td right className="tnum max-md:hidden">{money(r.invoiced ?? r.billedHere)}{r.invoiced == null && <span className="block text-[0.6875rem] leading-none text-faint">in Tile OS</span>}</Td>
              <Td right className={cn('tnum max-lg:hidden', (r.installerPct || 0) > OVER && 'font-semibold text-bad-600')}>{r.cost.installer ? money(r.cost.installer) : ''}{r.installerPct != null && <span className="block text-[0.6875rem] leading-none text-faint" data-profit-installer-pct>{r.installerPct}%</span>}</Td>
              <Td right className="tnum max-lg:hidden">{r.cost.materials ? money(r.cost.materials) : ''}</Td>
              <Td right className="tnum max-md:hidden">{r.cost.total ? money(r.cost.total) : ''}</Td>
              <Td right className={cn('tnum font-semibold', (r.margin ?? 0) < 0 ? 'text-bad-600' : 'text-ink')}>
                {r.margin != null ? (
                  <span data-profit-made={r.margin}>{money(r.margin)}<span className="block text-[0.6875rem] font-normal leading-none text-faint">{pctWord(r.marginPct)}</span></span>
                ) : (
                  /* not linked: a computer has what Tile OS billed beside it; a phone shows it here, under the band that says so */
                  <><span className="font-normal text-faint max-md:hidden">—</span><span className="font-normal text-muted md:hidden" data-profit-billed-here>{money(r.billedHere)}<span className="block text-[0.6875rem] leading-none text-faint">billed</span></span></>
                )}
              </Td>
            </Tr>
            </React.Fragment>
          ))}
          {!shown.length && !rest.length && !reading && (
            <EmptyRow colSpan={7} phoneSpan={2} title={rows.length ? 'Nothing here' : 'No project with money on it yet'} sub={rows.length ? 'Try another one on top.' : live ? 'Once projects are billed, or QuickBooks has bills for them, they show here.' : 'Connect QuickBooks to see what each project cost.'} />
          )}
          {books && loose.total > 0 && view === 'all' && !q.trim() && (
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
    </Page>
  )
}

/* ================= a month by month chart: two bars a month ================= */
/* (the dataviz way: one blue, two steps — the whole in the light one, what came of it in the strong one — checked as an
   ordered pair on this white; thin bars from one baseline, a hairline grid, the numbers on hover and in "Numbers") */
const LIGHT = '#95abe9'
const STRONG = '#2650cf'
const short = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`)
function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))))
  return ([1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw) || 10 * p)
}
type Pt = Month & { a: number; b: number; c?: number }
function MonthBars({ points, aName, bName, cName, label }: { points: Pt[]; aName: string; bName: string; /** a third line on hover only (what's still waiting) */ cName?: string; label: string }) {
  const [at, setAt] = React.useState<number | null>(null)
  const [table, setTable] = React.useState(false)
  const max = Math.max(...points.map((p) => Math.max(p.a, p.b)), 0)
  const step = niceStep(max / 3 || 1)
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
  const h = (v: number) => `${Math.max(0, Math.min(100, (v / top) * 100))}%`
  const full = (p: Pt) => `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+p.key.slice(5, 7) - 1]} ${p.year}`
  const tip = at != null ? points[at] : null
  return (
    <section className="border-b border-line-2 px-5 pb-3 pt-4 max-md:px-3.5" data-month-chart aria-label={label}>
      <div className="mb-3 flex items-center gap-4 text-[0.8125rem] text-ink-2">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[0.1875rem]" style={{ background: LIGHT }} />{aName}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[0.1875rem]" style={{ background: STRONG }} />{bName}</span>
        <button type="button" onClick={() => setTable(!table)} className="ml-auto text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-chart-numbers>{table ? 'Chart' : 'Numbers'}</button>
      </div>
      {table ? (
        <table className="w-full text-[0.8125rem]" data-chart-table>
          <thead><tr className="text-muted"><th className="py-1 text-left font-semibold">Month</th><th className="py-1 text-right font-semibold">{aName}</th><th className="py-1 text-right font-semibold">{bName}</th>{cName && <th className="py-1 text-right font-semibold max-sm:hidden">{cName}</th>}</tr></thead>
          <tbody>{[...points].reverse().map((p) => <tr key={p.key} className="border-t border-line-2"><td className="py-1.5 text-ink-2">{full(p)}</td><td className="tnum py-1.5 text-right text-ink">{money(p.a)}</td><td className="tnum py-1.5 text-right font-semibold text-ink">{money(p.b)}</td>{cName && <td className="tnum py-1.5 text-right text-muted max-sm:hidden">{money(p.c || 0)}</td>}</tr>)}</tbody>
        </table>
      ) : (
        <div className="flex gap-2">
          {/* the amounts up the side, round ones */}
          <div className="relative h-[8.25rem] w-10 shrink-0 max-sm:h-[7.25rem] max-sm:w-9" aria-hidden>
            {ticks.map((t) => <span key={t} className="tnum absolute right-0 translate-y-1/2 text-[0.6875rem] leading-none text-muted" style={{ bottom: h(t) }}>{short(t)}</span>)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-[8.25rem] max-sm:h-[7.25rem]" onMouseLeave={() => setAt(null)}>
              {ticks.map((t) => <span key={t} className={cn('absolute inset-x-0 h-px', t === 0 ? 'bg-line' : 'bg-line-2')} style={{ bottom: h(t) }} aria-hidden />)}
              <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
                {points.map((p, i) => (
                  <div
                    key={p.key}
                    tabIndex={0}
                    role="img"
                    aria-label={`${full(p)}: ${aName.toLowerCase()} ${money(p.a)}, ${bName.toLowerCase()} ${money(p.b)}${cName ? `, ${cName.toLowerCase()} ${money(p.c || 0)}` : ''}`}
                    onMouseEnter={() => setAt(i)}
                    onFocus={() => setAt(i)}
                    onBlur={() => setAt(null)}
                    onPointerDown={(e) => { if (e.pointerType !== 'mouse') setAt(at === i ? null : i) }}
                    className={cn('flex h-full items-end justify-center gap-[2px] rounded-md px-[18%] outline-none transition-colors focus-visible:bg-brand-50', at === i && 'bg-wash/70')}
                    data-chart-month={p.key}
                  >
                    <span className="w-full max-w-[1.5rem] rounded-t-[0.25rem]" style={{ height: h(p.a), background: LIGHT, minHeight: p.a > 0 ? 2 : 0 }} />
                    <span className="w-full max-w-[1.5rem] rounded-t-[0.25rem]" style={{ height: h(p.b), background: STRONG, minHeight: p.b > 0 ? 2 : 0 }} />
                  </div>
                ))}
              </div>
              {/* on hover (a tap on a phone): the month, its numbers first — beside it, inside the chart (never cut off by
                  the box around it) */}
              {tip && (
                <div
                  className="pointer-events-none absolute top-1 z-[6] min-w-[9.5rem] rounded-lg border border-line bg-white px-3 py-2 shadow-[0_8px_24px_-12px_rgba(35,34,30,.35)]"
                  style={at! < points.length / 2 ? { left: `calc(${((at! + 1) / points.length) * 100}% + 0.25rem)` } : { right: `calc(${((points.length - at!) / points.length) * 100}% + 0.25rem)` }}
                  data-chart-tip
                >
                  <div className="text-[0.75rem] text-muted">{full(tip)}</div>
                  {[{ n: tip.a, w: aName, c: LIGHT }, { n: tip.b, w: bName, c: STRONG }, ...(cName ? [{ n: tip.c || 0, w: cName, c: '' }] : [])].map((x) => (
                    <div key={x.w} className="mt-0.5 flex items-center gap-2 text-[0.8125rem]">
                      <span className="h-0.5 w-3 rounded-full" style={{ background: x.c || 'var(--color-faint)' }} />
                      <span className="tnum font-semibold text-ink">{money(x.n)}</span>
                      <span className="text-muted">{x.w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-1.5 grid" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }} aria-hidden>
              {/* a phone: the month's first letter (J F M A…), so they never touch */}
              {points.map((p) => <span key={p.key} className="text-center text-[0.6875rem] text-muted"><span className="sm:hidden">{p.label[0]}</span><span className="max-sm:hidden">{p.label}</span></span>)}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

/* ================= Sales ================= */
const AGES: { k: AgeKey; label: string }[] = [{ k: 'current', label: 'Not due yet' }, { k: 'd30', label: '1–30 late' }, { k: 'd60', label: '31–60 late' }, { k: 'd90', label: '61–90 late' }, { k: 'over90', label: '90+ late' }]
function useRead(live: boolean, at: number | undefined, read: () => Promise<void>) {
  /* read when the page opens (QuickBooks connected), unless it was read in the last hour */
  React.useEffect(() => { if (live && (!at || Date.now() - at > STALE)) void read() }, [live]) // eslint-disable-line react-hooks/exhaustive-deps
}
function SalesReport({ tab, onTab }: { tab: RTab; onTab: (t: RTab) => void }) {
  const s = useStore()
  const { sales, reading, why } = useSales()
  const live = !!REAL.qb?.sales
  useRead(live, sales?.at, readSales)
  const [view, setView] = React.useState<'billed' | 'paid' | 'owed' | 'late'>('billed')
  const [q, setQ] = React.useState('')
  const r = React.useMemo(() => (sales ? salesReport(sales) : undefined), [sales])
  const found = (b: string) => !q.trim() || b.toLowerCase().includes(q.trim().toLowerCase())
  const late60 = (x: { age: Record<AgeKey, number> }) => x.age.d90 + x.age.over90
  const rows = (r?.rows || [])
    .filter((x) => found(x.builder) && (view === 'billed' ? x.billed >= 1 || x.owed >= 1 : view === 'paid' ? x.paid >= 1 : view === 'owed' ? x.owed >= 1 : late60(x) >= 1))
    .sort((a, b) => (view === 'billed' ? b.billed - a.billed : view === 'paid' ? b.paid - a.paid : view === 'owed' ? b.owed - a.owed : late60(b) - late60(a)))
  const aging = view === 'owed' || view === 'late'
  const cols = aging ? 7 : 5
  return (
    <Page
      title="Reports"
      sub={sales ? `Invoiced, paid and owed · from QuickBooks, read ${clock(sales.at)}` : 'Invoiced, paid and owed'}
      find={{ value: q, onChange: setQ, placeholder: 'Search builders' }}
      actions={<Head tab={tab} onTab={onTab} live={live} reading={reading} onRead={() => void readSales()} />}
      top={
        <Bubbles
          items={[
            { key: 'billed', label: 'Billed · 12 months', count: r ? money(r.billed) : '—', icon: <Receipt />, color: 'blue', on: view === 'billed', onClick: () => setView('billed') },
            { key: 'paid', label: 'Paid · 12 months', count: r ? money(r.paid) : '—', icon: <Wallet />, color: 'green', on: view === 'paid', onClick: () => setView('paid') },
            { key: 'owed', label: 'Owed to us', count: r ? money(r.owed) : '—', icon: <Hourglass />, color: 'amber', on: view === 'owed', onClick: () => setView('owed'), gapBefore: true },
            { key: 'late', label: 'Over 60 days late', count: r ? money(r.late60) : '—', icon: <TriangleAlert />, color: 'red', on: view === 'late', onClick: () => setView('late') },
          ]}
        />
      }
    >
      {(why || (!live && !sales)) && <WhyNote why={why} have={!!sales} />}
      {r && !aging && <MonthBars label="Billed and paid, month by month" points={r.months.map((m) => ({ ...m, a: m.billed, b: m.paid }))} aName="Billed" bName="Paid" />}
      <Table minWidth={aging ? 980 : 760}>
        <thead>
          {aging ? (
            <tr>
              <Th className="xl:w-[16rem]">Builder</Th>
              <Th w="9rem" right>Owed</Th>
              {AGES.map((a) => <Th key={a.k} w="8rem" right className={a.k === 'd90' || a.k === 'over90' ? 'max-md:hidden' : 'max-lg:hidden'}>{a.label}</Th>)}
            </tr>
          ) : (
            <tr>
              <Th className="xl:w-[18rem]">Builder</Th>
              <Th w="9rem" right className={view === 'paid' ? 'max-md:hidden' : ''}>Billed</Th>
              <Th w="9rem" right className={view === 'billed' ? 'max-md:hidden' : ''}>Paid</Th>
              <Th w="9rem" right className="max-md:hidden">Owed now</Th>
              <Th w="7rem" right className="max-lg:hidden">Share</Th>
            </tr>
          )}
        </thead>
        <tbody>
          {reading && !sales && <GroupRow label="Reading QuickBooks…" colSpan={cols} phoneSpan={2} />}
          {rows.map((x) => (
            <Tr key={x.builder} onClick={() => s.open({ t: 'builderreport', builder: x.builder })}>
              <Td>
                <div className="break-words text-[0.9375rem] text-ink" data-sales-row={x.builder}>{x.builder}</div>
                <div className="break-words text-[0.8125rem] text-muted">{x.open.length ? `${x.open.length} open ${x.open.length === 1 ? 'invoice' : 'invoices'}` : 'Nothing open'}</div>
              </Td>
              {aging ? (
                <>
                  <Td right className="tnum font-semibold text-ink">
                    <span data-sales-owed={x.owed}>{money(x.owed)}</span>
                    {/* a phone: the late part under it (a computer has its own columns) */}
                    {late60(x) >= 1 && <span className="block text-[0.6875rem] font-normal leading-tight text-bad-600 md:hidden">{money(late60(x))} over 60 days late</span>}
                  </Td>
                  {AGES.map((a) => <Td key={a.k} right className={cn('tnum', a.k === 'd90' || a.k === 'over90' ? 'max-md:hidden' : 'max-lg:hidden', (a.k === 'd90' || a.k === 'over90') && x.age[a.k] >= 1 && 'font-semibold text-bad-600')} >{x.age[a.k] >= 1 ? money(x.age[a.k]) : ''}</Td>)}
                </>
              ) : (
                <>
                  <Td right className={cn('tnum font-semibold text-ink', view === 'paid' && 'max-md:hidden')}><span data-sales-billed={x.billed}>{money(x.billed)}</span></Td>
                  <Td right className={cn('tnum text-ink', view === 'billed' && 'max-md:hidden', view === 'paid' && 'font-semibold')}>{money(x.paid)}</Td>
                  <Td right className={cn('tnum max-md:hidden', late60(x) >= 1 ? 'text-bad-600' : 'text-ink-2')}>{x.owed >= 1 ? money(x.owed) : ''}</Td>
                  <Td right className="tnum text-muted max-lg:hidden">{r!.billed > 0 && x.billed > 0 ? ((x.billed / r!.billed) * 100 < 0.5 ? '<1%' : `${Math.round((x.billed / r!.billed) * 100)}%`) : ''}</Td>
                </>
              )}
            </Tr>
          ))}
          {!rows.length && !(reading && !sales) && (
            <EmptyRow colSpan={cols} phoneSpan={2} title={!sales ? 'QuickBooks isn’t read yet' : q.trim() ? 'No builder by that name' : view === 'late' ? 'Nobody over 60 days late' : view === 'owed' ? 'Nobody owes us' : 'Nothing billed in 12 months'} sub={!sales ? (live ? 'Tap Read QuickBooks again.' : 'Connect QuickBooks to see sales.') : undefined} />
          )}
        </tbody>
      </Table>
    </Page>
  )
}

/* ================= Pipeline ================= */
function PipelineReport({ tab, onTab }: { tab: RTab; onTab: (t: RTab) => void }) {
  const s = useStore()
  const { sales, reading, why } = useSales()
  const live = !!REAL.qb?.sales
  useRead(live, sales?.at, readSales)
  const [view, setView] = React.useState<'quoted' | 'won' | 'rate' | 'waiting'>('quoted')
  const [q, setQ] = React.useState('')
  const bids = React.useMemo(() => bidsOf(s, sales), [s.estimates, s.jobs, sales]) // eslint-disable-line react-hooks/exhaustive-deps
  const r = React.useMemo(() => pipeReport(bids), [bids])
  const found = (t: string) => !q.trim() || t.toLowerCase().includes(q.trim().toLowerCase())
  const rows = r.rows
    .filter((x) => found(x.builder) && (view === 'won' ? x.wonN > 0 : x.n > 0))
    .sort((a, b) => (view === 'won' ? b.won - a.won : view === 'rate' ? b.wonN / b.n - a.wonN / a.n || b.n - a.n : b.quoted - a.quoted))
  const waiting = r.waiting.filter((b) => found(`${b.job} ${b.builder}`))
  const openBid = (b: Bid) => (b.tileos ? s.open({ t: 'estimate', id: b.tileos }) : s.open({ t: 'builderreport', builder: b.builder }))
  return (
    <Page
      title="Reports"
      sub={sales ? `What we quoted and won · from QuickBooks, read ${clock(sales.at)}` : 'What we quoted and won'}
      find={{ value: q, onChange: setQ, placeholder: view === 'waiting' ? 'Search jobs and builders' : 'Search builders' }}
      actions={<Head tab={tab} onTab={onTab} live={live} reading={reading} onRead={() => void readSales()} />}
      top={
        <Bubbles
          items={[
            { key: 'quoted', label: 'Quoted · 12 months', count: sales ? money(r.quoted) : '—', icon: <FileText />, color: 'blue', on: view === 'quoted', onClick: () => setView('quoted') },
            { key: 'won', label: 'Won · 12 months', count: sales ? money(r.won) : '—', icon: <Trophy />, color: 'green', on: view === 'won', onClick: () => setView('won') },
            { key: 'rate', label: 'Win rate', count: sales && r.rate != null ? `${r.rate}%` : '—', icon: <Percent />, color: 'violet', on: view === 'rate', onClick: () => setView('rate') },
            { key: 'waiting', label: 'Waiting for a yes', count: money(r.waiting.reduce((n, b) => n + b.amount, 0)), icon: <Clock />, color: 'amber', on: view === 'waiting', onClick: () => setView('waiting'), gapBefore: true },
          ]}
        />
      }
    >
      {(why || (!live && !sales)) && <WhyNote why={why} have={!!sales} own="Till then, what’s out from Tile OS." />}
      {sales && view !== 'waiting' && <MonthBars label="Quoted and won, by the month each estimate went out" points={r.months.map((m) => ({ ...m, a: m.quoted, b: m.won, c: m.open }))} aName="Quoted" bName="Won" cName="No answer yet" />}
      {view === 'waiting' ? (
        <Table minWidth={760}>
          <thead>
            <tr>
              <Th className="xl:w-[20rem]">Job</Th>
              <Th w="14rem" className="max-lg:hidden">Builder</Th>
              <Th w="9rem" className="max-md:hidden">Sent</Th>
              <Th w="9rem" right>Amount</Th>
            </tr>
          </thead>
          <tbody>
            {reading && !sales && <GroupRow label="Reading QuickBooks…" colSpan={4} phoneSpan={2} />}
            {waiting.map((b) => {
              const out = Math.max(0, daysBetween(b.last, TODAY))
              return (
                <Tr key={b.key} onClick={() => openBid(b)}>
                  <Td>
                    <div className="break-words text-[0.9375rem] text-ink" data-waiting-row={b.key}>{b.job}</div>
                    <div className="break-words text-[0.8125rem] text-muted"><span className="lg:hidden">{b.builder}</span><span className="md:hidden"> · {out} {out === 1 ? 'day' : 'days'}</span>{b.tileos && <span className="max-lg:hidden">In Tile OS</span>}</div>
                  </Td>
                  <Td className="break-words text-ink-2 max-lg:hidden">{b.builder}</Td>
                  <Td className="max-md:hidden"><span className="text-ink-2">{dayWord(b.last)}</span><span className="block text-[0.75rem] text-muted">{out} {out === 1 ? 'day' : 'days'} ago</span></Td>
                  <Td right className="tnum font-semibold text-ink">{money(b.amount)}</Td>
                </Tr>
              )
            })}
            {!waiting.length && !(reading && !sales) && <EmptyRow colSpan={4} phoneSpan={2} title={q.trim() ? 'Nothing by that name' : 'Nothing waiting for a yes'} sub="Estimates sent in the last six months with no answer yet show here." />}
          </tbody>
        </Table>
      ) : (
        <Table minWidth={860}>
          <thead>
            <tr>
              <Th className="xl:w-[16rem]">Builder</Th>
              <Th w="9rem" right className={view === 'quoted' ? '' : 'max-md:hidden'}>Quoted</Th>
              <Th w="7rem" right className="max-lg:hidden">Estimates</Th>
              <Th w="9rem" right className={view === 'won' ? '' : 'max-md:hidden'}>Won</Th>
              <Th w="7rem" right className={view === 'rate' ? '' : 'max-md:hidden'}>Win rate</Th>
              <Th w="9rem" right className="max-md:hidden">Waiting now</Th>
            </tr>
          </thead>
          <tbody>
            {reading && !sales && <GroupRow label="Reading QuickBooks…" colSpan={6} phoneSpan={2} />}
            {rows.map((x) => (
              <Tr key={x.builder} onClick={() => s.open({ t: 'builderreport', builder: x.builder })}>
                <Td>
                  <div className="break-words text-[0.9375rem] text-ink" data-pipe-row={x.builder}>{x.builder}</div>
                  <div className="break-words text-[0.8125rem] text-muted">{x.wonN} of {x.n} won</div>
                </Td>
                <Td right className={cn('tnum text-ink', view === 'quoted' ? 'font-semibold' : 'max-md:hidden')}>{money(x.quoted)}</Td>
                <Td right className="tnum text-ink-2 max-lg:hidden">{x.n}</Td>
                <Td right className={cn('tnum text-ink', view === 'won' ? 'font-semibold' : 'max-md:hidden')}><span data-pipe-won={x.won}>{x.won >= 1 ? money(x.won) : ''}</span></Td>
                <Td right className={cn('tnum text-ink', view === 'rate' ? 'font-semibold' : 'max-md:hidden')}><span data-pipe-rate={Math.round((x.wonN / x.n) * 100)}>{Math.round((x.wonN / x.n) * 100)}%</span></Td>
                <Td right className="tnum text-ink-2 max-md:hidden">{x.waiting >= 1 ? money(x.waiting) : ''}</Td>
              </Tr>
            ))}
            {!rows.length && !(reading && !sales) && (
              <EmptyRow colSpan={6} phoneSpan={2} title={!sales ? 'QuickBooks isn’t read yet' : q.trim() ? 'No builder by that name' : 'No estimate in 12 months'} sub={!sales ? (live ? 'Tap Read QuickBooks again.' : 'Connect QuickBooks to see what we quoted and won.') : undefined} />
            )}
          </tbody>
        </Table>
      )}
    </Page>
  )
}

/* ================= Map ================= */
/** ten at a time, the way Google Maps takes them: the ones nearest the middle of what's on the screen */
const DRIVE_MAX = 10
function MapReport({ tab, onTab }: { tab: RTab; onTab: (t: RTab) => void }) {
  const s = useStore()
  const { sales, reading, why } = useSales()
  const live = !!REAL.qb?.sales
  useRead(live, sales?.at, readSales)
  const nh = useNewHouses()
  const map = React.useRef<MapHandle>(null)
  const box = React.useRef<HTMLDivElement>(null)
  /* what's on it: ours and what's waiting, to start; new houses once asked for */
  const [on, setOn] = React.useState<Set<SpotKind>>(() => new Set<SpotKind>(['won', 'open']))
  const [picked, setPicked] = React.useState<string | null>(null)
  const [, bump] = React.useState(0)
  const spots = React.useMemo(() => ourSpots(s, sales), [s.jobs, s.estimates, sales]) // eslint-disable-line react-hooks/exhaustive-deps
  /* each place found once (kept on this device), near where we work */
  const known = spots.map((x) => ptOf(x)).filter((p): p is GeoPt => !!p)
  const center = middleOf(known)
  const todo = spots.filter((x) => ptOf(x) === undefined).map((x) => x.address)
  const todoKey = todo.join('|')
  React.useEffect(() => {
    if (!todo.length) return
    const ac = new AbortController()
    void findPlacesMany(todo, () => bump((n) => n + 1), ac.signal, center).then(() => { if (!ac.signal.aborted) bump((n) => n + 1) })
    return () => ac.abort()
  }, [todoKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const placed = new Map<string, GeoPt>()
  spots.forEach((x) => { const p = ptOf(x); if (p) placed.set(x.key, p) })
  const houses = houseSpots(nh.houses, center)
  houses.forEach((x) => placed.set(x.key, x.pin!))
  const all = [...spots, ...houses]
  const towns = townsOf(all, placed)
  /* new houses: the state's list for the towns we work in (the ten with the most of ours) */
  const ourTowns = towns.filter((t) => t.won + t.open + t.lost > 0).slice(0, 10).map((t) => t.town)
  const askHouses = () => { if (ourTowns.length) void readNewHouses(ourTowns) }
  const flip = (k: SpotKind) => {
    const next = new Set(on)
    if (next.has(k)) { if (next.size > 1) next.delete(k) } else next.add(k)
    setOn(next)
    if (k === 'new' && next.has('new')) askHouses()
    setPicked(null)
  }
  const shown = all.filter((x) => on.has(x.kind) && placed.has(x.key))
  const dots = shown.map((x) => ({ id: x.key, ...placed.get(x.key)!, color: KIND_COLOR[x.kind], title: `${x.name} · ${KIND_WORD[x.kind]}` }))
  const pick = picked ? all.find((x) => x.key === picked) : undefined
  /* the drive: what's on the screen now (the nearest ten to its middle), in the shortest order */
  const [inView, setInView] = React.useState<Spot[]>([])
  const onView = () => {
    const b = map.current?.bounds()
    if (!b) return
    const mid = { lat: (b.n + b.s) / 2, lng: (b.e + b.w) / 2 }
    const list = shown.filter((x) => { const p = placed.get(x.key)!; return p.lat <= b.n && p.lat >= b.s && p.lng >= b.w && p.lng <= b.e })
    setInView(list.sort((a, c) => miles(mid, placed.get(a.key)!) - miles(mid, placed.get(c.key)!)).slice(0, DRIVE_MAX))
  }
  const shownKey = shown.map((x) => x.key).join()
  React.useEffect(() => { onView() }, [shownKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const drive = () => {
    const stops = inOrder(inView.map((x) => ({ id: x.key, x, pt: placed.get(x.key)! })))
    const where = (x: Spot) => (x.kind === 'new' && (!x.house?.street || x.house.near)) || !x.address.includes(',') ? `${placed.get(x.key)!.lat.toFixed(6)},${placed.get(x.key)!.lng.toFixed(6)}` : x.address
    window.open(mapsRoute(stops.map((st) => where(st.x))), '_blank', 'noopener')
  }
  const directions = (x: Spot) => window.open(mapsRoute([x.kind === 'new' && (!x.house?.street || x.house.near) ? `${placed.get(x.key)!.lat},${placed.get(x.key)!.lng}` : x.address]), '_blank', 'noopener')
  const openIt = (x: Spot) => {
    if (x.kind === 'new') { s.open({ t: 'newreq', est: true, address: x.address }); return }
    if (x.estimateId) s.open({ t: 'estimate', id: x.estimateId })
    else if (x.jobId) s.open({ t: 'job', id: x.jobId })
    else s.open({ t: 'builderreport', builder: x.builder })
  }
  const count = (k: SpotKind) => all.filter((x) => x.kind === k).length
  const finding = todo.length > 0
  const housesWord = nh.reading ? 'Reading the state’s permit list…'
    : nh.why === 'notlive' ? 'New houses come from the state’s permit list in the real app.'
    : nh.why ? 'The state’s permit list didn’t answer just now. Try again later.'
    /* the state has them, the parcel map couldn't place them: said, not a quiet zero */
    : nh.at && (nh.found || 0) > 0 && !houses.length ? `The state lists ${nh.found} new ${nh.found === 1 ? 'house' : 'houses'} in these towns, but they couldn’t be put on the map.`
    : nh.missed ? 'Some lots couldn’t be found on the state’s map.' : ''
  return (
    <Page
      title="Reports"
      sub={sales ? `Where we work · from QuickBooks, read ${clock(sales.at)}` : 'Where we work'}
      actions={<Head tab={tab} onTab={onTab} live={live} reading={reading} onRead={() => void readSales()} />}
      top={
        <Bubbles
          items={[
            { key: 'won', label: 'Ours', count: count('won'), icon: <MapPin />, color: 'blue', on: on.has('won'), onClick: () => flip('won') },
            { key: 'open', label: 'Waiting for a yes', count: count('open'), icon: <Clock />, color: 'amber', on: on.has('open'), onClick: () => flip('open') },
            { key: 'lost', label: 'Didn’t get', count: count('lost'), icon: <XCircle />, color: 'slate', on: on.has('lost'), onClick: () => flip('lost') },
            { key: 'new', label: 'Being built', count: nh.at || houses.length ? houses.length : '—', icon: <Home />, color: 'teal', on: on.has('new'), onClick: () => flip('new'), gapBefore: true },
          ]}
        />
      }
    >
      {(why || (!live && !sales)) && <WhyNote why={why} have={!!sales} own="Till then, Tile OS’s own projects." />}
      <div ref={box} className="relative border-b border-line-2" data-map-box>
        <SlippyMap ref={map} dots={dots} picked={picked} onPick={setPicked} fitKey={`${on.has('new') ? 'n' : ''}${spots.length > 0 ? 1 : 0}${placed.size > 0 ? 1 : 0}`} onView={onView} className="h-[min(64vh,40rem)] max-md:h-[56vh]">
          <div className="flex flex-col items-start gap-2">
            {!!inView.length && (
              <button type="button" onClick={drive} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-[0.8125rem] font-semibold text-ink shadow-[0_2px_8px_-4px_rgba(35,34,30,.3)] hover:bg-wash" data-map-drive={inView.length}>
                <Navigation className="h-3.5 w-3.5 text-brand-600" />Drive by {inView.length === 1 ? 'this one' : `these ${inView.length}`}
              </button>
            )}
            {(finding || (on.has('new') && housesWord)) && (
              <span className="rounded-lg bg-white/90 px-2.5 py-1 text-[0.75rem] text-muted shadow-[0_1px_4px_-2px_rgba(35,34,30,.3)]" data-map-status title={nh.detail || ''}>
                {on.has('new') && housesWord ? housesWord : `Finding ${todo.length} ${todo.length === 1 ? 'address' : 'addresses'}…`}
              </span>
            )}
          </div>
        </SlippyMap>
        {pick && (
          <div className="absolute inset-x-3 bottom-3 z-[6] rounded-2xl border border-line bg-white p-4 shadow-[0_12px_32px_-16px_rgba(35,34,30,.45)] md:right-auto md:w-[24rem]" data-map-card={pick.kind}>
            <button type="button" aria-label="Close" onClick={() => setPicked(null)} className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-wash"><X className="h-4 w-4" /></button>
            <div className="pr-8">
              <div className="break-words text-[1rem] font-semibold leading-snug text-ink">{pick.name}</div>
              <div className="mt-0.5 break-words text-[0.8125rem] text-muted">
                {pick.house
                  ? [pick.town, `Block ${pick.house.block} Lot ${pick.house.lot}${pick.house.near ? ' · around here' : ''}`].join(' · ')
                  : [pick.builder, pick.town].filter(Boolean).join(' · ')}
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-line-2 pt-3 text-[0.875rem]">
              <span className="inline-flex items-center gap-1.5 text-ink-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[pick.kind] }} />{KIND_WORD[pick.kind]}{pick.date ? <span className="text-muted"> · {pick.kind === 'new' ? 'permit' : pick.kind === 'won' && !pick.estimateId && pick.key.startsWith('i') ? 'billed' : 'sent'} {dayWord(pick.date)}</span> : null}</span>
              {!!pick.amount && <span className="tnum font-semibold text-ink">{money(pick.amount)}</span>}
            </div>
            {pick.house?.sqft || pick.house?.units ? <div className="mt-1 text-[0.8125rem] text-muted">{[pick.house.sqft ? `${pick.house.sqft.toLocaleString('en-US')} sq ft` : '', pick.house.units && pick.house.units > 1 ? `${pick.house.units} homes` : ''].filter(Boolean).join(' · ')}{pick.amount ? ' · the cost the builder gave the town' : ''}</div> : null}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="outline" icon={<Navigation />} onClick={() => directions(pick)} data-map-directions>Directions</Button>
              <Button icon={pick.kind === 'new' ? <FileText /> : undefined} onClick={() => openIt(pick)} data-map-open>{pick.kind === 'new' ? 'Start an estimate' : 'Open'}</Button>
            </div>
          </div>
        )}
      </div>
      <Table minWidth={760}>
        <thead>
          <tr>
            <Th className="xl:w-[16rem]">Town</Th>
            <Th w="7rem" right>Ours</Th>
            <Th w="9rem" right className="max-md:hidden">Won</Th>
            <Th w="9rem" right className="max-md:hidden">Waiting for a yes</Th>
            <Th w="8rem" right className="max-lg:hidden">Being built</Th>
          </tr>
        </thead>
        <tbody>
          {reading && !sales && <GroupRow label="Reading QuickBooks…" colSpan={5} phoneSpan={2} />}
          {towns.map((t) => (
            <Tr key={t.key} onClick={() => { if (t.pts.length) { map.current?.fit(t.pts); setPicked(null); box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) } }}>
              <Td>
                <div className="break-words text-[0.9375rem] text-ink" data-town-row={t.town}>{t.town}</div>
                <div className="break-words text-[0.8125rem] text-muted">{[t.open ? `${t.open} waiting` : '', t.houses ? `${t.houses} being built` : '', !t.pts.length ? 'Not on the map yet' : ''].filter(Boolean).join(' · ') || (t.lost ? `${t.lost} we didn’t get` : '')}</div>
              </Td>
              <Td right className="tnum font-semibold text-ink"><span data-town-ours={t.won}>{t.won || ''}</span></Td>
              <Td right className="tnum text-ink max-md:hidden">{t.wonAmt >= 1 ? money(t.wonAmt) : ''}</Td>
              <Td right className="tnum text-ink-2 max-md:hidden">{t.open ? `${t.open} · ${money(t.openAmt)}` : ''}</Td>
              <Td right className="tnum text-ink-2 max-lg:hidden">{t.houses || ''}</Td>
            </Tr>
          ))}
          {!towns.length && !(reading && !sales) && <EmptyRow colSpan={5} phoneSpan={2} title="No town yet" sub={live ? 'Once the jobs’ addresses are found, the towns show here.' : 'Connect QuickBooks to see every job and estimate on the map.'} />}
        </tbody>
      </Table>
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
          {line('Billed', money(x?.billed || 0))}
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
  const lines = jobId ? r?.lines || [] : looseLines.sort((a, b) => b.amount - a.amount).slice(0, 200)
  const kinds: CostKind[] = ['installer', 'materials', 'other']
  const line = (label: string, value: string, tone?: string, attr?: string) => (
    <div className="flex items-baseline justify-between gap-4 border-t border-line-2 py-2.5 first:border-t-0" {...(attr ? { [attr]: '' } : {})}>
      <span className="text-[0.9375rem] text-ink-2">{label}</span>
      <span className={cn('tnum text-[0.9375rem] font-semibold', tone || 'text-ink')}>{value}</span>
    </div>
  )
  return (
    <Modal level={level} size="md" onClose={s.close} title={job ? job.name : 'Not on a project'} sub={job ? job.client : 'Bills and checks in QuickBooks that don’t say which job. Put the job on them in QuickBooks and they come to it.'}>
      <div className="flex flex-col gap-4" data-profit-window={jobId || 'loose'}>
        {r && (
          <div className="rounded-xl border border-line bg-white px-4 py-1">
            {r.worth > 0 && line('Comes to', money(r.worth))}
            {line(r.invoiced == null ? 'Billed (Tile OS)' : 'Invoiced in QuickBooks', money(r.invoiced ?? r.billedHere))}
            {r.open != null && r.open >= 1 && line('Still to be paid', money(r.open), 'text-warn-700')}
            {line('Cost so far', money(r.cost.total))}
            {r.margin != null ? line('Made so far', `${money(r.margin)}${r.marginPct != null ? ` · ${r.marginPct}%` : ''}`, r.margin < 0 ? 'text-bad-600' : 'text-[#2c8a5b]', 'data-profit-window-made') : line('Made so far', 'Link it to QuickBooks to see', 'text-muted')}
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
