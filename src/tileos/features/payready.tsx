/* (Dec 7) Before pay and bills come out right from the daily updates: what a project being worked on still needs.
 * Installer pay is each wall and floor's square feet × the rate on the installer's PO; a progress bill is how far each
 * wall and floor got × what it sells for (the estimate, or the contract spread by square feet). A project without its
 * square feet, its installer's PO prices or a price to bill from shows its work without a price. (Dec 8) It's said in
 * Set up projects — under Still missing, and in the project's set-up window with the one thing to do about it — not on
 * top of Installer pay and Billing:
 *   no square feet      → Drop its estimate (its set-up window: the papers), or its scope from QuickBooks
 *   no PO prices        → Make his PO (the project's Billing, where his PO is)
 *   no price to bill    → Drop its estimate */
import type { Store } from '@/tileos/store'
import type { Job } from '@/tileos/data/model'
import { worthOf } from './progressbill'

export type Need = { k: 'sf' | 'po' | 'price'; what: string; /** in Still missing */ word: string; fix: string; open: { t: string; [k: string]: unknown } }
/** the projects being worked on (the ones the daily updates come from) */
export const working = (s: Pick<Store, 'jobs'>) => Object.values(s.jobs).filter((j) => j.stage === 'installation' || j.stage === 'punch').sort((a, b) => a.name.localeCompare(b.name))
/** what one project still needs, for pay or for billing */
export function needsOf(s: Store, j: Job, kind: 'pay' | 'bill'): Need[] {
  const out: Need[] = []
  const sf = (s.rooms[j.id] || []).some((r) => r.surfaces.some((x) => (x.sf || 0) > 0))
  if (!sf) out.push({ k: 'sf', what: 'No square feet yet', word: 'square feet', fix: 'Drop its estimate', open: { t: 'catchup', id: j.id } })
  if (kind === 'pay') {
    const priced = s.ipos.some((p) => p.jobId === j.id && p.status !== 'Rejected' && p.lines.some((l) => (l.amount || 0) > 0))
    if (!priced) out.push({ k: 'po', what: 'No installer PO prices', word: 'his PO prices', fix: 'Make his PO', open: { t: 'job', id: j.id, tab: 'billing' } })
  } else if (!(worthOf(s, j.id).contract > 0)) out.push({ k: 'price', what: 'No price to bill from', word: 'a price to bill', fix: 'Drop its estimate', open: { t: 'catchup', id: j.id } })
  return out
}
/** (Dec 8) a project being worked on: what both its pay and its bills still need (nothing for any other project) */
export function payNeedsOf(s: Store, j: Job): Need[] {
  if (j.stage !== 'installation' && j.stage !== 'punch') return []
  const all = [...needsOf(s, j, 'pay'), ...needsOf(s, j, 'bill')]
  return all.filter((n, i) => all.findIndex((x) => x.k === n.k) === i)
}
