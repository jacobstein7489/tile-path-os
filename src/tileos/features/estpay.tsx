/* (Dec 30, 18:47, Jacob: "what if I adjust this? Like sometimes someone asks for a discount and I need to figure out if I adjust this and
 * then I run a PO, is it possible or not?… Right now you have to adjust the estimate and then actually create a PO and see if it's still in
 * range of our 50-50") On an estimate's green side, for the office: what its installer's PO comes to and how much of the estimate that is,
 * his own when it has one, else the lowest of theirs. It follows the lines while the estimate is being changed */
import * as React from 'react'
import { BadgePercent } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { CREWS, PEOPLE, fmtMoney, type Job } from '@/tileos/data/model'
import { cn } from '@/tileos/lib/utils'
import type { QbEst } from './qbscope'
import { blankPO, sameWork, standIn } from './poest'
import { ipoTotal, lowestPO, LABOR_LINE, soldOf } from './poratio'

export type Pay = { label: string; total: number; pct: number; over: boolean }
/** `e`: the estimate, as it is or as it's being written (`draft`). `job`: its project, when it has one */
export function useEstPay(e: QbEst | null | undefined, job: Job | undefined, draft?: boolean): Pay | undefined {
  const s = useStore()
  const sees = ['owner', 'pm', 'office'].includes(s.role)
  return React.useMemo(() => {
    if (!e || !sees) return undefined
    const his = job && !draft ? s.ipos.filter((p) => p.jobId === job.id && p.status !== 'Rejected' && !blankPO(p) && sameWork(p.ests, [e.id])) : []
    if (his.length) {
      const { sold } = soldOf(s, job!.id, his[0].ests), total = his.reduce((n, p) => n + ipoTotal(p), 0), pct = sold ? Math.round((total / sold) * 100) : 0
      return sold && total ? { label: his.length === 1 ? `${PEOPLE[his[0].crew].short}’s PO` : `${his.length} POs`, total, pct, over: pct > (s.rules.laborPct || LABOR_LINE) } : undefined
    }
    const at = standIn({ jobs: s.jobs, items: s.items, rules: s.rules }, e, { name: '', of: '' })
    const low = lowestPO(at.s, at.jobId, [e.id], CREWS, [e])
    return low && { label: 'Lowest PO', total: low.total, pct: low.pct, over: low.over }
  }, [e, sees, job, draft, s.jobs, s.items, s.rules, s.ipos]) // eslint-disable-line react-hooks/exhaustive-deps
}
export const PayLine = ({ pay }: { pay: Pay }) => <div className="text-[0.9375rem] leading-snug text-forest-200" data-est-pay={pay.pct}>{pay.label} <span className="font-medium tnum text-[#f6f3ec]">{fmtMoney(pay.total)}</span>, <span className={cn('font-medium tnum', pay.over ? 'text-[#ffb3a0]' : 'text-[#f6f3ec]')}>{pay.pct}%</span></div>
export const TryButton = ({ onClick }: { onClick: () => void }) => <button type="button" onClick={onClick} className="flex h-10 w-full items-center gap-2.5 rounded-[0.75rem] bg-white/[.08] px-3 text-left text-[0.9375rem] font-medium text-[#f6f3ec] outline-none transition-colors hover:bg-white/[.14] focus-visible:ring-2 focus-visible:ring-white/60" data-est-cut><BadgePercent className="h-[1.125rem] w-[1.125rem] text-forest-200" aria-hidden />Try a discount</button>
