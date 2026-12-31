/* Reports (Dec 24, Jacob: "Profit… I think it should be a report section… call it reports, and we'll have some different
 * reports"). (Dec 25, Jacob: "you have 3 tabs on top. I don't think this is how professional companies do it… what if
 * you're going to have 10 reports") One list, the way QuickBooks keeps its reports: by what they're about — the money,
 * the sales, the team — each one a line with what it tells you and its number now. Tap one: its own page, ‹ Reports
 * back, its dates on top (QuickBooks' own words, or two days of your own). A login with one report goes straight to it */
import * as React from 'react'
import { ChevronRight } from 'lucide-react'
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

/** the list: each part with its small gray name, its reports in one white box — a line each */
function ReportsHome({ list }: { list: Def[] }) {
  const s = useStore()
  const nums = useNumbers(list)
  const groups = (['Work', 'Money', 'Sales'] as const).map((g) => ({ g, items: list.filter((r) => r.group === g) })).filter((x) => x.items.length)
  return (
    <Page title="Reports" bare>
      <div className={cn('grid items-start gap-x-6 gap-y-6 pt-1', groups.length >= 3 ? 'lg:grid-cols-2 2xl:grid-cols-3' : groups.length === 2 ? 'lg:grid-cols-2' : 'max-w-[40rem]')} data-reports-home>
        {groups.map(({ g, items }) => (
          <section key={g} data-reports-group={g}>
            <h2 className="px-1 pb-2 text-[0.8125rem] font-semibold text-muted">{g}</h2>
            <div className="overflow-hidden rounded-[0.875rem] border border-line bg-pure">
              {items.map((r) => {
                const n = nums[r.key]
                return (
                  <button key={r.key} type="button" onClick={() => s.go({ page: 'profit', id: r.key })} className="flex min-h-[4rem] w-full items-center gap-3 border-t border-line-2 px-4 py-3 text-left transition-colors first:border-t-0 hover:bg-[#f7f5f1]" data-report-link={r.key}>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[0.9375rem] font-semibold leading-snug text-ink">{r.name}</span>
                      <span className="block text-[0.8125rem] leading-snug text-muted">{r.what}</span>
                    </span>
                    {n && <span className={cn('tnum shrink-0 text-[0.9375rem]', n.bad ? 'font-semibold text-bad-600' : 'text-ink-2')} data-report-num={r.key}>{n.v}</span>}
                    <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </Page>
  )
}
