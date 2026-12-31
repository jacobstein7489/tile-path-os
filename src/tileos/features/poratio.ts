/* The installer's PO against what we sold the work for. What we pay the installer should stay under a share of the
 * estimate (half, unless Settings says otherwise) — the line on the meter. Each line of the PO shows its own share
 * too, so the one that's off stands out. */
import type { Store } from '@/tileos/store'
import type { IPO } from '@/tileos/data/field'
import { curRev, revTotal, type EstRev } from '@/tileos/data/estimates'
import { worthOf, worthKey } from './progressbill'
import { surfaceItem, draftIPOLines, crewRate } from './flows2'
import { jobEsts, freeEsts, namedEsts, poFromEstimates } from './poest'
import type { QbEst } from './qbscope'
import type { PersonKey } from '@/tileos/data/model'
import { noPriceYet } from '@/lib/unpaid'

export const ipoTotal = (p: IPO) => p.lines.reduce((n, l) => n + l.amount, 0) + p.changes.filter((c) => c.status !== 'pending').reduce((n, c) => n + c.amount, 0)
export const LABOR_LINE = 50

/** the estimate the client said yes to (or the latest one, before that) */
export function soldRev(s: Pick<Store, 'estimates'>, jobId: string): EstRev | undefined {
  const est = s.estimates.find((e) => e.jobId === jobId && e.status === 'approved') || s.estimates.find((e) => e.jobId === jobId)
  return est ? [...est.revs].reverse().find((r) => r.status === 'approved') || curRev(est) : undefined
}

const sameRoom = (a: string, b: string) => { const n = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ''); return n(a) === n(b) || n(a).endsWith(n(b.split(',')[0])) }
export type Ratio = { total: number; sold: number; pct: number; line: number; over: boolean; lines: { sold: number; pct?: number }[]; /** the estimate alone, and the approved change orders on top of it */ estimate: number; changes: number }
/** the PO's share of the estimate, overall and line by line. A line is worth what the estimate gets for the walls and
 *  floors it pays for — the estimate spread over the surfaces, the same way progress billing spreads it. */
/** what the customer pays for the work: the estimate they said yes to (or the contract) and the change orders they said
 *  yes to (his PO grows with the same changes). `only`: for these estimates of the job, not all of it */
export function soldOf(s: Store, jobId: string, only?: string[]): { estimate: number; changes: number; sold: number } {
  const rev = soldRev(s, jobId)
  const job = s.jobs[jobId]
  /* what's approved in QuickBooks, all of it (a second estimate they said yes to later is in it too); else the estimate here */
  const all = jobEsts(s, jobId)
  const mine = only ? all.filter((e) => only.includes(e.id)) : all
  /* one that isn't approved (yet), asked for by name: what it comes to */
  const open = only ? namedEsts(only).filter((e) => !all.includes(e)) : []
  if (open.length) { const n = Math.round([...mine, ...open].reduce((t, e) => t + e.total, 0)); return { estimate: n, changes: 0, sold: n } }
  /* one of several: what that one comes to, and nothing of the rest */
  if (only && (mine.length < all.length || (!all.length && only.length < (job?.qb?.ids?.length || 0)))) { const n = Math.round(mine.reduce((t, e) => t + e.total, 0)); return { estimate: n, changes: 0, sold: n } }
  const estimate = Math.round(mine.reduce((n, e) => n + e.total, 0)) || revTotal(rev) || job?.contract || 0
  const changes = (s.money || []).filter((m) => m.jobId === jobId && m.kind === 'change' && m.step >= 0).reduce((n, m) => n + (m.amount || m.meta?.estimate || 0), 0)
  return { estimate, changes, sold: estimate ? estimate + changes : 0 }
}
export function poRatio(s: Store, p: Pick<IPO, 'jobId' | 'lines' | 'changes' | 'ests'>): Ratio {
  const { estimate, changes, sold } = soldOf(s, p.jobId, p.ests)
  const total = ipoTotal(p as IPO)
  const line = s.rules?.laborPct || LABOR_LINE
  const pct = sold ? Math.round((total / sold) * 100) : 0
  const worth = worthOf(s, p.jobId)
  const flat = (s.rooms[p.jobId] || []).flatMap((r) => r.surfaces.map((x) => ({ room: r.name, x })))
  const itemOf = (x: { itemId?: string; name: string }) => (x.itemId && s.items.some((i) => i.id === x.itemId) ? x.itemId : surfaceItem(x.name))
  const lines = p.lines.map((l) => {
    const est = l.itemId ? flat.filter((f) => itemOf(f.x) === l.itemId && (!l.room || sameRoom(f.room, l.room))).reduce((n, f) => n + (worth.byKey[worthKey(f.room, f.x.name)] || 0), 0) : 0
    return { sold: Math.round(est), pct: est ? Math.round((l.amount / est) * 100) : undefined }
  })
  return { total, sold, pct, line, over: !!sold && pct > line, lines, estimate, changes }
}

/** one installer's price for a project: his PO drafted at his own prices from the project's square feet, and its share
 *  of what the customer pays. `own`: how many of his own prices he has (none: the standard prices — Items) */
export type CrewQuote = { crew: PersonKey; total: number; pct?: number; over: boolean; near: boolean; own: number; /** no prices of his own: his usual share of a job (QuickBooks) instead */ usual?: number }
/** every installer's price for a project, the lowest first — over the budget (Settings → Rules) marked */
export function crewQuotes(s: Store, jobId: string, crews: PersonKey[]): CrewQuote[] {
  /* the same work his PO opens on: the estimate that has no PO yet */
  const next = freeEsts(s, jobId)[0], only = next ? [next.id] : undefined
  const { sold } = soldOf(s, jobId, only)
  const line = s.rules?.laborPct || LABOR_LINE
  return crews.map((crew): CrewQuote => {
    const own = Object.keys(s.rules?.crewRates?.[crew] || {}).length
    /* no prices of his own, but QuickBooks knows his usual share of a job: that share of this one */
    const usual = !own && sold ? s.rules?.crewPct?.[crew] : undefined
    const total = usual ? Math.round((sold * usual) / 100) : Math.round(draftIPOLines(s, jobId, crew, only).reduce((n, l) => n + (l.amount || 0), 0))
    const pct = sold && total ? Math.round((total / sold) * 100) : undefined
    return { crew, total, pct, over: pct != null && pct > line, near: pct != null && pct > line - 5 && pct <= line, own, ...(usual ? { usual } : {}) }
  }).sort((a, b) => (a.total || Number.MAX_SAFE_INTEGER) - (b.total || Number.MAX_SAFE_INTEGER))
}
/** (Dec 30, 18:47) the lowest an installer's PO would be for these estimates, whether there's a yes to them yet or not, and how much of them
 *  that is: of the installers with a price for all of the work (nobody has one: nothing to say). `list`: estimates as they're being written */
export function lowestPO(s: Pick<Store, 'jobs' | 'items' | 'rules'>, jobId: string, ests: string[], crews: PersonKey[], list?: QbEst[]): { crew: PersonKey; total: number; pct: number; over: boolean } | undefined {
  const sold = Math.round(namedEsts(ests, list).reduce((n, e) => n + e.total, 0))
  if (sold <= 0) return undefined
  const best = crews.flatMap((crew) => {
    const ls = poFromEstimates(s, jobId, (id) => crewRate(s, crew, id), list, ests)?.lines || []
    return ls.some((l) => l.amount > 0) && !ls.some(noPriceYet) ? [{ crew, total: ls.reduce((n, l) => n + l.amount, 0) }] : []
  }).sort((a, b) => a.total - b.total)[0]
  const pct = best ? Math.round((best.total / sold) * 100) : 0
  return best && { ...best, pct, over: pct > (s.rules?.laborPct || LABOR_LINE) }
}
/** the one to suggest: the lowest price within the budget — only when it's his alone (two at the same price: no
 *  "Lowest", nobody picked for you) */
export const bestQuote = (qs: CrewQuote[]) => {
  const b = qs.find((q) => q.total > 0 && !q.over)
  return b && !qs.some((q) => q !== b && q.total === b.total) ? b : undefined
}
