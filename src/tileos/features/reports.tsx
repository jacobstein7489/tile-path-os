/* Reports (Dec 24, Jacob: "Profit… I think it should be a report section… call it reports, and we'll have some different
 * reports"). (Dec 25, Jacob: "you have 3 tabs on top. I don't think this is how professional companies do it… what if
 * you're going to have 10 reports") One list, the way QuickBooks keeps its reports: by what they're about — the money,
 * the sales, the team — each one a line with what it tells you and its number now. Tap one: its own page, ‹ Reports
 * back, its dates on top (QuickBooks' own words, or two days of your own). A login with one report goes straight to it */
import * as React from 'react'
import { BadgePercent, ChevronRight, HandCoins, HardHat, ListChecks, ReceiptText, TrendingUp, Trophy } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Page, PageBack } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { reportsOf } from '@/tileos/data/model'
import { REAL } from '@/tileos/lib/save'
import { ProfitPage } from './profit'
import { CommissionsPage, commOwed } from './commissions'
import { WinRatePage } from './winrate'
import { CrewsReportPage, crewsNow } from './crewsreport'
import { OpenReportPage, openNow } from './openreport'
import { useBooks, loadBooks, jobsMoney, money } from './reportsdata'
import { useSales, loadSales, salesReport, bidsOf, pipeReport } from './reportsales'

export type ReportKey = 'profit' | 'billed' | 'owed' | 'winrate' | 'commissions' | 'crews' | 'open'
type Def = { key: ReportKey; group: 'Money' | 'Sales' | 'Work'; name: string; what: string }
export const REPORTS: Def[] = [
  { key: 'profit', group: 'Money', name: 'Profit by project', what: 'What each project made: invoiced, less its bills and checks' },
  { key: 'billed', group: 'Money', name: 'Invoiced and paid', what: 'Month by month, and by builder' },
  { key: 'owed', group: 'Money', name: 'Who owes us', what: 'Open invoices, by how late' },
  { key: 'winrate', group: 'Sales', name: 'Win rate', what: 'What we quoted and what we won' },
  { key: 'commissions', group: 'Sales', name: 'Commissions', what: 'What each salesperson earned, and is owed' },
  { key: 'open', group: 'Work', name: 'Outstanding by job', what: 'Everything still open, with the comments' },
  { key: 'crews', group: 'Work', name: 'Where the crews are', what: 'Who is on each job, day by day' },
]
/** the reports a login sees: the ones ticked for it in Settings, What each login sees */
export function reportsFor(s: Pick<Store, 'role' | 'rules' | 'team'>): Def[] {
  const own = REAL.me ? s.team.find((m) => m.key === REAL.me)?.pages : undefined
  const on = reportsOf(s.role, s.rules.reportsFor?.[s.role], own)
  return REPORTS.filter((r) => on.includes(`r-${r.key}`))
}

export function ReportsPage() {
  const s = useStore()
  const list = reportsFor(s)
  const route = s.route
  /* old links: Commissions had a page of its own; Profit's tabs */
  const asked = (route.page === 'commissions' ? 'commissions' : route.id || (route.tab === 'billed' || route.tab === 'owed' ? route.tab : undefined)) as ReportKey | undefined
  const one = list.length === 1
  /* (Dec 31, 12:20, Jacob: "I see he has the report open up right away") a login with only the jobs' reports: what's outstanding, right
     away. ‹ Reports is the list */
  const cur = list.find((r) => r.key === asked) || (one || (route.id !== 'all' && list.length > 0 && list.every((r) => r.group === 'Work')) ? list[0] : undefined)
  if (!cur) return <ReportsHome list={list} />
  const body = cur.key === 'commissions' ? <CommissionsPage />
    : cur.key === 'winrate' ? <WinRatePage />
    : cur.key === 'crews' ? <CrewsReportPage />
    : cur.key === 'open' ? <OpenReportPage />
    : <ProfitPage report={cur.key} />
  return (
    <PageBack.Provider value={one ? null : { label: 'Reports', onClick: () => s.go({ page: 'profit', id: 'all' }) }}>
      <div data-reports={cur.key}>{body}</div>
    </PageBack.Provider>
  )
}

/** each report's number now, from what was read last (nothing read yet: none) */
function useNumbers(list: Def[]): Partial<Record<ReportKey, { v: string; bad?: boolean }>> {
  const s = useStore()
  const { books } = useBooks()
  const { sales } = useSales()
  const has = (k: ReportKey) => list.some((r) => r.key === k)
  React.useEffect(() => { if (has('profit')) void loadBooks(); if (has('billed') || has('owed') || has('winrate')) void loadSales() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return React.useMemo(() => {
    const out: Partial<Record<ReportKey, { v: string; bad?: boolean }>> = {}
    if (has('profit') && books) {
      const linked = jobsMoney(s, books).rows.filter((x) => x.linked)
      out.profit = { v: money(linked.reduce((n, x) => n + (x.invoiced ?? x.billedHere) - x.cost.total, 0)) }
    }
    if (sales && (has('billed') || has('owed'))) {
      const r = salesReport(sales)
      out.billed = { v: money(r.billed) }
      out.owed = { v: money(r.owed), bad: r.late60 >= 1 }
    }
    if (sales && has('winrate')) { const p = pipeReport(bidsOf(s, sales)); if (p.rate != null) out.winrate = { v: `${p.rate}%` } }
    if (has('commissions')) { const o = commOwed(s); if (o >= 1) out.commissions = { v: money(o) } }
    if (has('crews')) { const c = crewsNow(s); if (c) out.crews = { v: c } }
    if (has('open')) out.open = { v: openNow(s) }
    return out
  }, [s.jobs, s.tasks, s.punch, s.bookings, s.crewDays, s.rules, s.stepRecs, s.events, books, sales]) // eslint-disable-line react-hooks/exhaustive-deps
}

/* (Jan 1, 11:40, Jacob: "reports, if you can make it a little nicer there. I see the headers and stuff") one list, the same as every list here: each part
   is a band in it, and each report a line: its mark, its name, what it tells you, and its number now at the end */
const MARK: Record<ReportKey, React.ElementType> = { open: ListChecks, crews: HardHat, profit: TrendingUp, billed: ReceiptText, owed: HandCoins, winrate: Trophy, commissions: BadgePercent }
function ReportsHome({ list }: { list: Def[] }) {
  const s = useStore()
  const nums = useNumbers(list)
  const groups = (['Work', 'Money', 'Sales'] as const).map((g) => ({ g, items: list.filter((r) => r.group === g) })).filter((x) => x.items.length)
  return (
    <Page title="Reports" bare>
      <div className="mt-1 overflow-hidden rounded-[0.875rem] border border-line bg-pure" data-reports-home>
        {groups.map(({ g, items }) => (
          <section key={g} className="[&+section]:border-t [&+section]:border-line" data-reports-group={g}>
            {groups.length > 1 && <h2 className="flex min-h-10 items-center bg-[#e6efe9] px-5 text-[0.9375rem] font-semibold text-forest-800 max-sm:px-4">{g}</h2>}
            {items.map((r) => {
              const n = nums[r.key], Mark = MARK[r.key]
              return (
                <button key={r.key} type="button" onClick={() => s.go({ page: 'profit', id: r.key })} className={cn('row-hover grid min-h-[4.25rem] w-full grid-cols-[2.5rem_minmax(0,1fr)_auto_1rem] items-center gap-x-4 border-t border-line-2 px-5 py-3 text-left outline-none focus-visible:bg-wash max-sm:gap-x-3 max-sm:px-4', groups.length < 2 && 'first:border-t-0')} data-report-link={r.key}>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-[0.75rem] bg-wash-2 text-forest-700" aria-hidden><Mark className="h-5 w-5" strokeWidth={1.9} /></span>
                  <span className="grid min-w-0 items-baseline gap-x-6 gap-y-0.5 lg:grid-cols-[15rem_minmax(0,1fr)]">
                    <span className="min-w-0 break-words text-[1rem] font-semibold leading-snug text-ink">{r.name}</span>
                    <span className="min-w-0 break-words text-[0.9375rem] leading-snug text-muted max-sm:text-[0.875rem]">{r.what}</span>
                  </span>
                  {n ? <span className={cn('text-right text-[1rem] font-semibold tnum', n.bad ? 'text-bad-600' : 'text-ink')} data-report-num={r.key}>{n.v}</span> : <span aria-hidden />}
                  <ChevronRight className="h-4 w-4 text-faint" aria-hidden />
                </button>
              )
            })}
          </section>
        ))}
      </div>
    </Page>
  )
}
