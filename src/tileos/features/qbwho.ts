/* (Dec 28, 17:18, Jacob: "it didn't bill a job, it billed a customer") Which job in QuickBooks an estimate or an invoice
 * goes on. There each job is a customer under its builder ("Trifecta Builders:49 Blue River"). An invoice made here went
 * on the builder himself. Now both go on the job, looked up the same way */
import type { Store } from '@/tileos/store'
import type { WriteCustomer } from '@/lib/qbestimate'
import type { QbSaleCust } from '@/lib/quickbooks'
import { qbEstimatesCached, surelyFor, fitOf } from './qbscope'
import { useSales } from './reportsales'

const bare = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '')
const same = (a?: string, b?: string) => !!a && !!b && !!bare(a) && bare(a) === bare(b)
const leaf = (t: string) => t.split(':').pop()!.trim()

/** the job in QuickBooks: the one this project is tied to (brought in from there, or picked), else the one its estimate is on, else the one named like it
 *  under the builder. None there: it's made under the builder */
export function customerOf(s: Pick<Store, 'jobs' | 'clients'>, jobId: string): WriteCustomer {
  const j = s.jobs[jobId]
  const all = useSales.getState().sales
  /* one made inactive there isn't used */
  const sales = all && { customers: all.customers.filter((x) => !x.off) }
  const c = s.clients[j.clientId]
  const of = (c?.name || j.client || '').trim()
  /* its estimates there: one approved here, the builder's before a homeowner's upgrades, the one named like the job, an
     accepted one */
  const score = (e: { id: string; customer: string; status?: string }) => (j.qb?.ids?.includes(e.id) ? 8 : 0) + (same(e.customer.split(':')[0], of) ? 4 : 0) + (same(leaf(e.customer), j.name) ? 2 : 0) + (/^(accepted|closed|converted)$/i.test(e.status || '') ? 1 : 0)
  const mine = (qbEstimatesCached() || []).filter((e) => surelyFor(j, e, s.jobs) && fitOf(j, e) >= 2).sort((a, b) => score(b) - score(a) || b.date.localeCompare(a.date))[0]
  const top = sales?.customers.find((x) => !x.parentId && same(x.name, of))
  const known = j.qb?.contract
  const own = (known && (!sales || sales.customers.some((x) => x.id === known)) ? known : undefined) || mine?.customerId || sales?.customers.find((x) => same(x.name, j.name) && (!x.parentId ? !of || same(x.name, of) : x.parentId === top?.id))?.id
  return { ...(own ? { id: own } : {}), name: j.name, ...(of && !same(of, j.name) ? { under: { ...(top || c?.qbId ? { id: top?.id || c?.qbId } : {}), name: of } } : {}), ...(j.address && !/confirm/i.test(j.address) ? { address: j.address } : {}) }
}

/** how QuickBooks says it, for a person to read: "Trifecta Builders › 49 Blue River" */
export function custPath(id: string, all: QbSaleCust[]): string {
  const out: string[] = []
  let x = all.find((c) => c.id === id)
  for (let i = 0; x && i < 5; i++) { out.unshift(leaf(x.name)); const up: string | undefined = x.parentId; x = up ? all.find((c) => c.id === up) : undefined }
  return out.join(' › ')
}
/** where it goes there, and whether that has to be made first */
export function qbPlace(s: Pick<Store, 'jobs' | 'clients'>, jobId: string): { id?: string; path: string; fresh?: 'job' | 'both' } {
  const c = customerOf(s, jobId)
  const sales = useSales.getState().sales
  const est = c.id ? (qbEstimatesCached() || []).find((e) => e.customerId === c.id)?.customer : undefined
  const there = c.id ? custPath(c.id, sales?.customers || []) || (est ? est.split(':').map((x) => x.trim()).join(' › ') : '') : ''
  const builder = c.under ? (c.under.id && custPath(c.under.id, sales?.customers || [])) || c.under.name : ''
  return { ...(c.id ? { id: c.id } : {}), path: there || [builder, c.name].filter(Boolean).join(' › '), ...(c.id || !sales ? {} : { fresh: c.under && !c.under.id ? ('both' as const) : ('job' as const) }) }
}
