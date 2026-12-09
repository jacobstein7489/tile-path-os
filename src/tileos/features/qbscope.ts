/* (Dec 7) The scope of work from QuickBooks. Our estimates there say what we tile — each room, each wall and floor, how
 * many square feet — not the tiles themselves. Once QuickBooks is connected, a project's scope comes from its estimate
 * in one tap (on its Scope of work), or every project's at once (Set up projects): the estimate's lines are read the
 * same way an estimate's pages are, into rooms, walls, floors and square feet. The tiles still come from the tile
 * paperwork. Nothing in QuickBooks changes */
import { useStore } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { startReading, stepReading, endReading, failReading } from '@/tileos/lib/reading'
import type { Job } from '@/tileos/data/model'
import type { QbEst } from '@/lib/quickbooks'
import { askAI, jsonIn, ReadError } from './reader'
import { ESTIMATE_PROMPT, cleanEstimate, roomsInto } from './bringin'
import { sameJob, streetOf } from './asanalist'

export type { QbEst }
/* every estimate, kept for a few minutes (one call for a whole list of projects) */
let cache: { at: number; list: QbEst[] } | null = null
export const qbScopeReady = () => !!REAL.qb?.estimates
export async function qbEstimatesAll(force = false): Promise<{ ok: true; list: QbEst[] } | { ok: false; why: string; detail?: string }> {
  if (!REAL.qb?.estimates) return { ok: false, why: 'notconnected' }
  if (!force && cache && Date.now() - cache.at < 10 * 60e3) return { ok: true, list: cache.list }
  try {
    const r = await REAL.qb.estimates()
    if (!r.ok) return r
    cache = { at: Date.now(), list: r.estimates }
    return { ok: true, list: r.estimates }
  } catch {
    return { ok: false, why: 'offline' }
  }
}

const norm = (t?: string) => (t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** (Dec 9) an estimate's standing in QuickBooks: approved (Accepted, or Closed — turned into an invoice), open
 *  (Pending, or nothing said), or turned down (Rejected: never read, never offered) */
export function estStanding(e: Pick<QbEst, 'status'>): 'approved' | 'open' | 'rejected' {
  const st = (e.status || '').trim().toLowerCase()
  return st === 'rejected' ? 'rejected' : /^(accepted|closed|converted)$/.test(st) ? 'approved' : 'open'
}
const lastOf = (customer: string) => norm(customer.split(':').map((x) => x.trim()).filter(Boolean).pop() || '')
/** (Dec 9) the homeowner's upgrades: billed to a customer named like the contract's with a person's name before it
 *  ("Baron Builders:Park Place Project:Gordon 110 Park Place Lot 1.04" beside "Baron Builders:110 Park Place Lot
 *  1.04"), or "upgrade" said in its customer or its note. The ids of those estimates */
export function upgradesIn(list: QbEst[]): Set<string> {
  const names = Array.from(new Set(list.map((e) => lastOf(e.customer)))).filter(Boolean)
  return new Set(list.filter((e) => {
    if (/upgrade/i.test(`${e.customer} ${e.memo || ''}`)) return true
    const me = lastOf(e.customer)
    return names.some((n) => n !== me && me.endsWith(' ' + n))
  }).map((e) => e.id))
}
/** how sure it is that an estimate is this project's: its customer (or a job under a customer, "Hudson Row:118 Park")
 *  names the project or its address (10), its street is the project's (6), its customer is the project's client (3) */
export function matchScore(job: Pick<Job, 'name' | 'address' | 'client'>, e: QbEst): number {
  const parts = e.customer.split(':').map((x) => x.trim()).filter(Boolean)
  let score = 0
  /* (Dec 9) a person's name before it is still this project ("Gordon 110 Park Place Lot 1.04": the homeowner's) */
  if ([job.name, job.address].some((x) => !!x && parts.some((p) => sameJob(p, x) || sameJob(x, p) || (norm(x).length >= 6 && norm(p).endsWith(' ' + norm(x)))))) score += 10
  const st = streetOf(job.address) || streetOf(job.name)
  if (st && [e.customer, e.memo || '', ...e.lines.slice(0, 6).map((l) => l.desc)].some((t) => streetOf(t) === st)) score += 6
  if (job.client && parts.some((p) => norm(p) === norm(job.client))) score += 3
  return score
}
/** this project's estimates in QuickBooks: the surest first; of those the contract's before the homeowner's upgrades, an
 *  approved one before one still open, the newest first. (Dec 9) A rejected one never */
export function estimatesFor(job: Pick<Job, 'name' | 'address' | 'client'>, list: QbEst[]): { e: QbEst; score: number; upgrades: boolean; open: boolean }[] {
  const mine = list.filter((e) => estStanding(e) !== 'rejected').map((e) => ({ e, score: matchScore(job, e) })).filter((x) => x.score >= 6)
  const up = upgradesIn(mine.map((x) => x.e))
  const out = mine.map((x) => ({ ...x, upgrades: up.has(x.e.id), open: estStanding(x.e) === 'open' }))
  const tier = (x: (typeof out)[number]) => (x.score >= 10 ? 0 : 4) + (x.upgrades ? 2 : 0) + (x.open ? 1 : 0)
  return out.sort((a, b) => tier(a) - tier(b) || b.score - a.score || b.e.date.localeCompare(a.e.date))
}

const money = (n?: number) => (n == null ? '' : `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`)
/** the estimate as words, a line each, for the reader: its sections (a line of words only), then each line — what it
 *  is, how many, at what price */
export function estimateText(e: QbEst): string {
  const out = [`Estimate ${e.doc ? `#${e.doc} ` : ''}for ${e.customer}, ${e.date}. Total ${money(e.total)}.`]
  if (e.memo) out.push(`Its note: ${e.memo}`)
  out.push('', 'Its lines:')
  let group = ''
  for (const l of e.lines) {
    if (l.group && l.group !== group) { group = l.group; out.push(`[${group}]`) }
    if (!l.amount && !l.item) { out.push(`== ${l.desc} ==`); continue }
    out.push(`- ${[l.item, l.desc].filter(Boolean).join(': ')}${l.qty ? ` · qty ${l.qty}` : ''}${l.rate ? ` · ${money(l.rate)} each` : ''}${l.amount ? ` · ${money(l.amount)}` : ''}`)
  }
  return out.join('\n')
}
export const QB_PROMPT = [
  ESTIMATE_PROMPT,
  '',
  'Here there are no pictures: the estimate comes from QuickBooks, as its lines in words, below. A line of words between == marks is a heading (often the room or the floor the lines under it are for). A line’s quantity is usually its square feet (SF) — or linear feet for a border, a base or a trim, and a count for a niche or a bench. A line can name its room and its surface in its words ("Master Bath - shower walls"). Read the rooms and the surfaces we tile from them.',
].join('\n')

/** read a project's estimate from QuickBooks into its scope: its rooms, walls, floors and square feet (when it has
 *  none yet). The bar on top shows it; the pop-up says what went in */
export async function scopeFromQb(jobId: string, e: QbEst, o: { /** (Dec 9) by itself, in the background: no bar, no pop-up */ quiet?: boolean } = {}): Promise<boolean> {
  const file = `QuickBooks estimate${e.doc ? ` #${e.doc}` : ''}`
  if (!o.quiet) startReading('estimate', jobId, file)
  try {
    if (!o.quiet) stepReading('estimate', jobId, { phase: 'reading', done: 0, total: 1, pages: 1, per: 1 })
    const text = await askAI(`${QB_PROMPT}\n\n${estimateText(e)}`, [])
    const r = cleanEstimate(jsonIn(text))
    if (!o.quiet) endReading('estimate', jobId)
    if (!r.rooms.length) { if (!o.quiet) failReading('estimate', jobId, 'No rooms or surfaces on that estimate.'); return false }
    /* our estimate, from QuickBooks: never the tile paperwork */
    return roomsInto(jobId, { ...r, kind: 'estimate', number: r.number || e.doc, total: r.total || e.total }, { quiet: o.quiet })
  } catch (err: any) {
    if (!o.quiet) failReading('estimate', jobId, err instanceof ReadError ? err.message : 'Couldn’t read that estimate just now · try again.')
    return false
  }
}

/** a project won (not still being priced, not lost or closed) with no scope yet */
export const needsScope = (s: Pick<ReturnType<typeof useStore.getState>, 'rooms'>) => (j: Job) => !(s.rooms[j.id] || []).length && !['request', 'estimating', 'proposal', 'followup', 'lost', 'complete'].includes(j.stage)
/** every project with no scope yet whose estimate is surely in QuickBooks: read one after the other. How many went in */
export async function scopesFromQb(onEach?: (done: number, total: number, name: string) => void): Promise<{ done: number; tried: number; missing: string[] } | { ok: false; why: string }> {
  const r = await qbEstimatesAll()
  if (!r.ok) return { ok: false, why: r.why }
  const s = useStore.getState()
  const jobs = Object.values(s.jobs).filter(needsScope(s))
  const plan = jobs.map((j) => ({ j, best: estimatesFor(j, r.list)[0] }))
  const todo = plan.filter((x) => x.best && x.best.score >= 10)
  /* (Dec 9) estimatesFor puts the contract's first, approved before open — and never a rejected one */
  let done = 0
  for (let i = 0; i < todo.length; i++) {
    onEach?.(i, todo.length, todo[i].j.name)
    if (await scopeFromQb(todo[i].j.id, todo[i].best!.e)) done++
  }
  return { done, tried: todo.length, missing: plan.filter((x) => !x.best || x.best.score < 10).map((x) => x.j.name) }
}
