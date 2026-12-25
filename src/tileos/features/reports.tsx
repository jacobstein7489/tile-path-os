/* Reports (Dec 24, Jacob: "Profit… I think it should be a report section… call it reports, and we'll have some different
 * reports… including team reports should go in there"): one page, one name — its reports as tabs under it: Profit (what
 * each project made, billed and paid, who owes us), Team (on time, who's behind), Commissions, Win rate. Each one is
 * the same page it was, under the one name */
import * as React from 'react'
import { useStore, type Store } from '@/tileos/store'
import { SegmentTabs } from '@/tileos/components/ui/core'
import { ReportsTabs } from '@/tileos/components/ui/page'
import type { PersonKey } from '@/tileos/data/model'
import { ProfitPage } from './profit'
import { CommissionsPage } from './commissions'
import { TeamReportPage, reportOn } from './teamreport'
import { WinRatePage } from './winrate'

export type ReportTab = 'profit' | 'team' | 'commissions' | 'winrate'
export function ReportsPage({ todayOf, after }: { todayOf?: (s: Store, p: PersonKey) => number; after?: React.ReactNode }) {
  const s = useStore()
  const route = s.route
  /* the money reports: whoever has Billing (the admin, the books) */
  const money = s.role === 'owner' || s.role === 'accounting'
  const team = reportOn(s)
  const items = [
    ...(money ? [{ key: 'profit' as ReportTab, label: 'Profit' }] : []),
    ...(team ? [{ key: 'team' as ReportTab, label: 'Team' }] : []),
    ...(money ? [{ key: 'commissions' as ReportTab, label: 'Commissions' }] : []),
    ...(money ? [{ key: 'winrate' as ReportTab, label: 'Win rate' }] : []),
  ]
  const first = (route.page === 'team' ? 'team' : route.page === 'commissions' ? 'commissions' : (route.q?.report as ReportTab)) || items[0]?.key || 'profit'
  const [tab, setTab] = React.useState<ReportTab>(items.some((x) => x.key === first) ? first : items[0]?.key || 'profit')
  /* (Dec 25) the same switch as a project's tabs — one soft track, the one you're on lifted (a phone: all of them in
     view, never a row to slide sideways) */
  const tabs = items.length > 1 ? <SegmentTabs<ReportTab> value={tab} onChange={setTab} items={items} className={items.length < 4 ? (items.length === 2 ? 'max-sm:grid-cols-2' : 'max-sm:grid-cols-3') : undefined} /> : null
  return (
    <ReportsTabs.Provider value={tabs}>
      <div data-reports={tab}>
        {tab === 'team' ? <TeamReportPage todayOf={todayOf} after={after} /> : tab === 'commissions' ? <CommissionsPage /> : tab === 'winrate' ? <WinRatePage /> : <ProfitPage />}
      </div>
    </ReportsTabs.Provider>
  )
}
