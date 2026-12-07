/* (Dec 7) Before pay and bills come out right from the daily updates: what a project being worked on still needs.
 * Installer pay is each wall and floor's square feet × the rate on the installer's PO; a progress bill is how far each
 * wall and floor got × what it sells for (the estimate, or the contract spread by square feet). A project without its
 * square feet, its installer's PO prices or a price to bill from shows its work without a price — so the top of
 * Installer pay and of Billing says which, with the one thing to do about it:
 *   no square feet      → Drop its estimate (its set-up window: the papers)
 *   no PO prices        → Make his PO (the project's Billing, where his PO is)
 *   no price to bill    → Drop its estimate
 * Nothing missing: nothing shown. */
import { TriangleAlert, ChevronRight } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { PX } from '@/tileos/components/ui/page'
import type { Job } from '@/tileos/data/model'
import { worthOf } from './progressbill'

type Need = { k: 'sf' | 'po' | 'price'; what: string; fix: string; open: { t: string; [k: string]: unknown } }
/** the projects being worked on (the ones the daily updates come from) */
const working = (s: Pick<Store, 'jobs'>) => Object.values(s.jobs).filter((j) => j.stage === 'installation' || j.stage === 'punch').sort((a, b) => a.name.localeCompare(b.name))
/** what one project still needs, for pay or for billing */
export function needsOf(s: Store, j: Job, kind: 'pay' | 'bill'): Need[] {
  const out: Need[] = []
  const sf = (s.rooms[j.id] || []).some((r) => r.surfaces.some((x) => (x.sf || 0) > 0))
  if (!sf) out.push({ k: 'sf', what: 'No square feet yet', fix: 'Drop its estimate', open: { t: 'catchup', id: j.id } })
  if (kind === 'pay') {
    const priced = s.ipos.some((p) => p.jobId === j.id && p.status !== 'Rejected' && p.lines.some((l) => (l.amount || 0) > 0))
    if (!priced) out.push({ k: 'po', what: 'No installer PO prices', fix: 'Make his PO', open: { t: 'job', id: j.id, tab: 'billing' } })
  } else if (!(worthOf(s, j.id).contract > 0)) out.push({ k: 'price', what: 'No price to bill from', fix: 'Drop its estimate', open: { t: 'catchup', id: j.id } })
  return out
}

/** the strip on top of Installer pay / Billing: each project that's missing something, and what to do */
export function ReadyStrip({ kind }: { kind: 'pay' | 'bill' }) {
  const s = useStore()
  const list = working(s).map((j) => ({ j, needs: needsOf(s, j, kind) })).filter((x) => x.needs.length)
  if (!list.length) return null
  return (
    <section className={cn('border-b border-line bg-[#fdf8ee] py-3', PX)} data-ready-strip={kind}>
      <div className="flex items-start gap-2.5">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warn-600" />
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] font-semibold text-ink">{kind === 'pay' ? 'To work out what to pay' : 'To work out what to bill'}<span className="font-normal text-muted"> · {list.length} {list.length === 1 ? 'project needs' : 'projects need'} something first</span></div>
          <div className="mt-0.5 text-[0.8125rem] text-muted">Until it’s in, the work on {list.length === 1 ? 'it' : 'them'} shows without a price.</div>
          <div className="mt-2 flex flex-col">
            {list.map(({ j, needs }) => (
              <button key={j.id} type="button" onClick={() => s.open(needs[0].open)} className="group -mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-black/[.03] max-sm:flex-wrap max-sm:gap-y-0.5" data-ready-job={j.id} data-ready-needs={needs.map((n) => n.k).join(',')}>
                <span className="w-[11rem] shrink-0 break-words text-[0.9375rem] font-medium text-ink max-sm:w-full">{j.name}</span>
                <span className="min-w-0 flex-1 break-words text-[0.875rem] text-warn-700">{needs.map((n) => n.what).join(' · ')}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[0.875rem] font-semibold text-brand-700 group-hover:underline">{needs[0].fix}<ChevronRight className="h-4 w-4" /></span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
