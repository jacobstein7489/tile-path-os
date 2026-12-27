/* (Dec 15) The win rate — on Estimates, one tap (it was the Pipeline tab of Reports). From QuickBooks, the last 12
 * months: what we quoted and what we won, month by month (by the month the estimate went out); by builder; and what's
 * out waiting for a yes, the biggest first. One job's estimates are one (its revisions); won = approved in QuickBooks,
 * or the job was invoiced after it; turned down = rejected there (or lost in Tile OS). */
import * as React from 'react'
import { CircleCheckBig, Hourglass, Percent, Receipt } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { SegmentTabs } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { Page, Bubbles } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { TODAY, daysBetween } from '@/tileos/lib/today'
import { useSales, loadSales, bidsOf, pipeReport, type Bid } from './reportsales'
import { money } from './reportsdata'
import { MonthBars } from './monthbars'
import { useSalesRead, dayWord, clock, WHY } from './profit'
import { useRange, RangePick, MONEY_RANGES, type Range } from './reportrange'

/** the win rate on the button: from what was read last on this device (nothing read: none) */
export function useWinRate(): number | null {
  const estimates = useStore((x) => x.estimates)
  const jobs = useStore((x) => x.jobs)
  const { sales } = useSales()
  React.useEffect(() => { void loadSales() }, [])
  return React.useMemo(() => (sales ? pipeReport(bidsOf(useStore.getState(), sales)).rate : null), [sales, estimates, jobs]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** (Dec 24) the win rate in Reports: the same as its window, on the page. (Dec 25) Its dates on top, and the boxes every
 *  page has: quoted, won, the rate, waiting for a yes */
export function WinRatePage() {
  const s = useStore()
  const { sales } = useSales()
  const [range, setRange] = useRange('winrate', 'last12', MONEY_RANGES)
  const r = React.useMemo(() => pipeReport(bidsOf(s, sales), TODAY, range), [s.estimates, s.jobs, sales, range.from, range.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const waitingSum = r.waiting.reduce((n, b) => n + b.amount, 0)
  return (
    <Page
      title="Win rate"
      sub={sales ? `From QuickBooks · read ${clock(sales.at)}` : 'From QuickBooks'}
      actions={<RangePick value={range} onChange={setRange} keys={MONEY_RANGES} />}
      top={
        <Bubbles
          items={[
            { key: 'quoted', label: 'Quoted', count: sales ? money(r.quoted) : '—', icon: <Receipt />, color: 'blue' },
            { key: 'won', label: `Won · ${r.wonN} of ${r.n}`, count: sales ? money(r.won) : '—', icon: <CircleCheckBig />, color: 'green' },
            { key: 'rate', label: 'Win rate', count: sales && r.rate != null ? `${r.rate}%` : '—', icon: <Percent />, color: 'indigo' },
            { key: 'waiting', label: 'Waiting for a yes', count: money(waitingSum), icon: <Hourglass />, color: 'amber' },
          ]}
        />
      }
      bare
    >
      <WinRateBody range={range} stats={false} />
    </Page>
  )
}
export function WinRateModal({ level }: { level: number }) {
  const s = useStore()
  const { sales } = useSales()
  return (
    <Modal level={level} size="lg" onClose={s.close} title="Win rate" sub={sales ? `The last 12 months, from QuickBooks · read ${clock(sales.at)}` : 'The last 12 months, from QuickBooks'}>
      <WinRateBody />
    </Modal>
  )
}
function WinRateBody({ range, stats = true }: { range?: Range; /** its own four boxes (the page has them on top) */ stats?: boolean } = {}) {
  const s = useStore()
  const { sales, reading, why } = useSales()
  const live = !!REAL.qb?.sales
  useSalesRead(live)
  const [tab, setTab] = React.useState<'builders' | 'waiting'>('builders')
  const r = React.useMemo(() => pipeReport(bidsOf(s, sales), TODAY, range), [s.estimates, s.jobs, sales, range?.from, range?.to]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = [...r.rows].filter((x) => x.n > 0).sort((a, b) => b.quoted - a.quoted)
  const waitingSum = r.waiting.reduce((n, b) => n + b.amount, 0)
  const openBid = (b: Bid) => (b.tileos ? s.open({ t: 'estimate', id: b.tileos }) : s.open({ t: 'builderreport', builder: b.builder }))
  const stat = (label: string, value: string, attr: string) => (
    <div className="rounded-xl border border-line bg-white px-4 py-3" data-win-stat={attr}>
      <div className="tnum text-[1.25rem] font-semibold leading-tight text-ink">{value}</div>
      <div className="mt-0.5 text-[0.8125rem] text-muted">{label}</div>
    </div>
  )
  return (
      <div className="flex flex-col gap-4" data-win-window>
        {!sales && <div className="rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-ink-2">{reading ? 'Reading QuickBooks…' : WHY[why || 'notconnected'] || 'QuickBooks isn’t read yet.'}</div>}
        {stats && <div className="grid grid-cols-4 gap-2.5 max-md:grid-cols-2">
          {stat('Quoted', sales ? money(r.quoted) : '—', 'quoted')}
          {stat(`Won · ${r.wonN} of ${r.n}`, sales ? money(r.won) : '—', 'won')}
          {stat('Win rate', sales && r.rate != null ? `${r.rate}%` : '—', 'rate')}
          {stat('Waiting for a yes', money(waitingSum), 'waiting')}
        </div>}
        {sales && (
          <div className="overflow-hidden rounded-xl border border-line bg-pure">
            <MonthBars label="Quoted and won, by the month each estimate went out" points={r.months.map((m) => ({ ...m, a: m.quoted, b: m.won, c: m.open }))} aName="Quoted" bName="Won" cName="No answer yet" />
          </div>
        )}
        <SegmentTabs<'builders' | 'waiting'> value={tab} onChange={setTab} items={[{ key: 'builders', label: 'By builder' }, { key: 'waiting', label: `Waiting for a yes · ${r.waiting.length}` }]} className="self-start max-sm:w-full max-sm:grid-cols-2" />
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          {tab === 'builders' ? (
            <>
              {rows.map((x) => (
                <button key={x.builder} type="button" onClick={() => s.open({ t: 'builderreport', builder: x.builder })} className="flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left first:border-t-0 hover:bg-wash/60" data-win-row={x.builder}>
                  <span className="min-w-0 flex-1"><span className="block break-words text-[0.9375rem] text-ink">{x.builder}</span><span className="block text-[0.75rem] text-muted">{x.wonN} of {x.n} won · quoted {money(x.quoted)}</span></span>
                  <span className="shrink-0 text-right"><span className="tnum block text-[0.9375rem] font-semibold text-ink" data-win-rate={Math.round((x.wonN / x.n) * 100)}>{Math.round((x.wonN / x.n) * 100)}%</span><span className="tnum block text-[0.75rem] text-muted">{x.won >= 1 ? `${money(x.won)} won` : 'none won'}</span></span>
                </button>
              ))}
              {!rows.length && <div className="px-4 py-5 text-[0.875rem] text-muted">{sales ? (range ? 'No estimate in these dates.' : 'No estimate in 12 months.') : 'Once QuickBooks is read, each builder shows here.'}</div>}
            </>
          ) : (
            <>
              {r.waiting.map((b) => {
                const out = Math.max(0, daysBetween(b.last, TODAY))
                return (
                  <button key={b.key} type="button" onClick={() => openBid(b)} className="flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left first:border-t-0 hover:bg-wash/60" data-waiting-row={b.key}>
                    <span className="min-w-0 flex-1"><span className="block break-words text-[0.9375rem] text-ink">{b.job}</span><span className="block text-[0.75rem] text-muted">{[b.builder, `sent ${dayWord(b.last)}`, `${out} ${out === 1 ? 'day' : 'days'} ago`, b.tileos ? 'In Tile OS' : ''].filter(Boolean).join(' · ')}</span></span>
                    <span className={cn('tnum shrink-0 text-[0.9375rem] font-semibold text-ink')}>{money(b.amount)}</span>
                  </button>
                )
              })}
              {!r.waiting.length && <div className="px-4 py-5 text-[0.875rem] text-muted">Nothing waiting for a yes. Estimates sent in the last six months with no answer yet show here.</div>}
            </>
          )}
        </div>
      </div>
  )
}
