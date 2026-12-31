/* (Dec 7) The scope of work from QuickBooks. Our estimates there say what we tile — each room, each wall and floor, how
 * many square feet — not the tiles themselves. Once QuickBooks is connected, a project's scope comes from its estimate
 * in one tap (on its Scope of work), or every project's at once (Set up projects): the estimate's lines are read the
 * same way an estimate's pages are, into rooms, walls, floors and square feet. The tiles still come from the tile
 * paperwork. Nothing in QuickBooks changes */
import { useStore, addHist, meOf, recalc, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { startReading, stepReading, endReading, failReading } from '@/tileos/lib/reading'
import { fmtMoney, type Job } from '@/tileos/data/model'
import type { QbEst } from '@/lib/quickbooks'
import { askAI, jsonIn, ReadError } from './reader'
import { ESTIMATE_PROMPT, cleanEstimate, mergeEstimates, roomsFrom, type EstRead } from './bringin'
import { sameJob, streetOf } from './asanalist'
import { mergeRooms, mergedWords } from './roommerge'
import { getLocal, putLocal, delLocal } from '@/tileos/lib/localdb'
import { isHeading, WHOLE } from '@/lib/estheads'

export type { QbEst }
/* every estimate, kept for a few minutes (one call for a whole list of projects) */
let cache: { at: number; list: QbEst[] } | null = null
export const qbScopeReady = () => !!REAL.qb?.estimates
export async function qbEstimatesAll(force = false): Promise<{ ok: true; list: QbEst[] } | { ok: false; why: string; detail?: string }> {
  if (!REAL.qb?.estimates) return { ok: false, why: 'notconnected' }
  if (!force && cache && Date.now() - cache.at < 10 * 60e3) return { ok: true, list: cache.list }
  try {
    const r = await REAL.qb.estimates()
    if (!r.ok) {
      /* QuickBooks was disconnected: what was kept goes too */
      if (r.why === 'notconnected') { cache = null; void delLocal(EST_KEY).catch(() => undefined) }
      return r
    }
    /* (Dec 25) what changed there since it was read last: told to everyone */
    const before = (await qbEstimatesKept()) || []
    cache = { at: Date.now(), list: r.estimates }
    if (before.length) void import('./qbnews').then((m) => m.qbNews(before, r.estimates)).catch(() => undefined)
    void putLocal(EST_KEY, r.estimates).catch(() => { /* not kept: read again next time */ })
    return { ok: true, list: r.estimates }
  } catch {
    return { ok: false, why: 'offline' }
  }
}

/** the list as last read (a page opens straight on it, and reads QuickBooks behind it) */
export const qbEstimatesCached = (): QbEst[] | null => cache?.list || null
/* (Dec 25, 15:09, Jacob: "it takes pretty long to open up") kept on this device, like the sales: the first time it's
   opened it shows what was read last, right away, while QuickBooks is read again */
const EST_KEY = 'tileos-qb-estimates'
export async function qbEstimatesKept(): Promise<QbEst[] | null> {
  if (cache) return cache.list
  try {
    const v = await getLocal<QbEst[]>(EST_KEY)
    if (cache) return (cache as { list: QbEst[] }).list
    if (!Array.isArray(v) || !v.length) return null
    cache = { at: 0, list: v }
    return v
  } catch { return null }
}
/** an estimate's status, as QuickBooks just took it: on the list (and in its window) at once */
export const QB_EST_MARKED = 'tileos:qb-marked'
export function qbEstimateMarked(id: string, status: string) {
  if (cache) { cache = { ...cache, list: cache.list.map((e) => (e.id === id ? { ...e, status } : e)) }; void putLocal(EST_KEY, cache.list).catch(() => undefined) }
  try { window.dispatchEvent(new Event(QB_EST_MARKED)) } catch { /* no window */ }
}
/** (Dec 27) one just made or changed from here, as QuickBooks has it now: on the list at once */
export function qbEstimatePut(e: QbEst) {
  const list = cache?.list || []
  cache = { at: cache?.at || 0, list: list.some((x) => x.id === e.id) ? list.map((x) => (x.id === e.id ? e : x)) : [e, ...list] }
  void putLocal(EST_KEY, cache.list).catch(() => undefined)
  try { window.dispatchEvent(new Event(QB_EST_MARKED)) } catch { /* no window */ }
}
/** (Dec 25) an estimate just went into QuickBooks: the list is read again (Estimates shows QuickBooks' copy) */
export const QB_EST_CHANGED = 'tileos:qb-estimates'
export function qbEstimatesChanged() {
  if (cache) cache.at = 0
  try { window.dispatchEvent(new Event(QB_EST_CHANGED)) } catch { /* no window */ }
}

const normed = new Map<string, string>()
const norm = (t?: string) => { if (!t) return ''; let v = normed.get(t); if (v === undefined) { if (normed.size > 30000) normed.clear(); v = t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); normed.set(t, v) } return v }
/** (Dec 9) an estimate's standing in QuickBooks: approved (Accepted, or Closed — turned into an invoice), open
 *  (Pending, or nothing said), or turned down (Rejected: never read, never offered) */
export function estStanding(e: Pick<QbEst, 'status'>): 'approved' | 'open' | 'rejected' {
  const st = (e.status || '').trim().toLowerCase()
  return st === 'rejected' ? 'rejected' : /^(accepted|closed|converted)$/.test(st) ? 'approved' : 'open'
}
const lastOf = (customer: string) => norm(customer.split(':').map((x) => x.trim()).filter(Boolean).pop() || '')
/** (Dec 9) the homeowner's upgrades: billed to a customer named like the contract's with a person's name before it
 *  ("Acme Builders:Maple Place Project:Smith 12 Maple Place Lot 1.04" beside "Acme Builders:12 Maple Place Lot
 *  1.04"), or "upgrade" said in its customer or its note. The ids of those estimates */
export function upgradesIn(list: QbEst[]): Set<string> {
  const names = Array.from(new Set(list.map((e) => lastOf(e.customer)))).filter(Boolean)
  return new Set(list.filter((e) => {
    if (/upgrade/i.test(`${e.customer} ${e.memo || ''}`)) return true
    const me = lastOf(e.customer)
    return names.some((n) => n !== me && me.endsWith(' ' + n))
  }).map((e) => e.id))
}
const partsMemo = new Map<string, string[]>()
const partsOf = (customer: string) => { let p = partsMemo.get(customer); if (!p) { if (partsMemo.size > 20000) partsMemo.clear(); p = customer.split(':').map((x) => x.trim()).filter(Boolean); partsMemo.set(customer, p) } return p }
type Named = Pick<Job, 'name' | 'address'> & { id?: string; qb?: Job['qb'] }
type OfEst = Pick<QbEst, 'customer'> & { id?: string }
/** how surely an estimate is a project's. 3: it was said so (approved for it, here). 2: the job on it is named for the project or its
 *  address. 1: only the customer over that job is ("Millennium:Millennium Fireplace", for Millennium): it may be a part of
 *  it, or a job of its own. 0: not its */
export function fitOf(job: Named, e: OfEst): 0 | 1 | 2 | 3 {
  if (e.id && job.qb?.ids?.includes(e.id)) return 3
  const parts = partsOf(e.customer)
  const hit = (p: string) => [job.name, job.address].some((x) => { if (!x) return false; const nx = norm(x); return sameJob(p, x) || sameJob(x, p) || (nx.length >= 6 && norm(p).endsWith(' ' + nx)) })
  if (!parts.length) return 0
  if (hit(parts[parts.length - 1])) return 2
  return parts.slice(0, -1).some(hit) ? 1 : 0
}
/* who an estimate was given to by hand, and which of QuickBooks' jobs are a project of their own: worked out once for the
   same projects */
const owners = new WeakMap<object, { ids: Map<string, string>; own: Map<string, boolean> }>()
const ownersOf = (jobs: Record<string, Job>) => {
  let o = owners.get(jobs)
  if (!o) { o = { ids: new Map(), own: new Map() }; for (const j of Object.values(jobs)) j.qb?.ids?.forEach((id) => o!.ids.set(id, j.id)); owners.set(jobs, o) }
  return o
}
/** surely this project's: its customer is named for the project or its address — and it isn't surely another project's
 *  (Dec 26: "Millennium Fireplace", a project of its own, isn't Millennium's too) */
export function surelyFor(job: Named, e: OfEst, jobs: Record<string, Job> = useStore.getState().jobs): boolean {
  const f = fitOf(job, e)
  if (!f || f === 3) return f === 3
  const o = ownersOf(jobs)
  const by = e.id ? o.ids.get(e.id) : undefined
  if (by && by !== job.id) return false
  if (f === 2) return true
  let own = o.own.get(e.customer)
  if (own === undefined) { own = Object.values(jobs).some((j) => fitOf(j, { customer: e.customer }) === 2); o.own.set(e.customer, own) }
  return !own
}
/** how sure it is that an estimate is this project's: its customer (or a job under a customer, "Hudson Row:118 Park")
 *  names the project or its address (10), its street is the project's (6), its customer is the project's client (3) */
export function matchScore(job: Pick<Job, 'name' | 'address' | 'client'> & { id?: string; qb?: Job['qb'] }, e: QbEst): number {
  if (job.qb?.ids?.includes(e.id)) return 100
  const parts = partsOf(e.customer)
  let score = 0
  /* (Dec 9) a person's name before it is still this project ("Smith 12 Maple Place Lot 1.04": the homeowner's) */
  if (surelyFor(job, e)) score += 10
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

/** (Dec 9 14:13) every approved estimate of this project in QuickBooks — the contract and every extra since (change
 *  orders, an area added, the homeowner's upgrades): surely its (its name or its address on it), never a declined one,
 *  the oldest first (the contract) */
export function approvedFor(job: Pick<Job, 'name' | 'address' | 'client'> & { id?: string; qb?: Job['qb'] }, list: QbEst[]): QbEst[] {
  /* (Dec 28) the same project and the same estimates as a moment ago: the same answer (a PO's window asks for it for every
     installer). Only for a project as it's kept, never one that's being changed right now */
  const jobs = useStore.getState().jobs, kept = !!job.id && jobs[job.id] === job
  const had = kept ? approvedMemo.get(job) : undefined
  if (had && had.list === list && had.jobs === jobs) return had.is
  const is = list.filter((e) => estStanding(e) === 'approved' && surelyFor(job, e)).sort((a, b) => a.date.localeCompare(b.date) || Number(a.id) - Number(b.id))
  if (kept) approvedMemo.set(job, { list, jobs, is })
  return is
}
const approvedMemo = new WeakMap<object, { list: QbEst[]; jobs: object; is: QbEst[] }>()
/** its estimates still waiting for a yes in QuickBooks (Pending): not in its scope until they're approved */
export function pendingFor(job: Pick<Job, 'name' | 'address' | 'client'> & { id?: string; qb?: Job['qb'] }, list: QbEst[]): QbEst[] {
  return list.filter((e) => estStanding(e) === 'open' && surelyFor(job, e))
}
/** which of its approved estimates still go into its scope: no scope yet, all of them; a scope from QuickBooks already
 *  (read here, or its estimate read the earlier way: "Its estimate read · 1618" in its history), the ones not read yet;
 *  a scope made another way (uploaded, by hand), none — it's left as it is. With the ones counted as read already */
export function qbToRead(s: Pick<Store, 'rooms' | 'hist'>, job: Job, appr: QbEst[]): { todo: QbEst[]; had: string[] } {
  let had = job.qb?.read
  if (!had && (s.rooms[job.id] || []).length) {
    const said = new Set((s.hist[job.id] || []).map((h) => h.title.match(/^Its estimate read · #?(.+)$/)?.[1]?.trim()).filter(Boolean) as string[])
    had = appr.filter((e) => !!e.doc && said.has(e.doc)).map((e) => e.id)
    if (!had.length) return { todo: [], had: [] }
  }
  return { todo: appr.filter((e) => !(had || []).includes(e.id)), had: had || [] }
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
    if (isHeading(l)) { out.push(`== ${l.desc.trim()} ==`); continue }
    if (l.apart) out.push(`== ${WHOLE} ==`)
    /* words only, and not a floor's or a room's name: a note */
    if (!l.amount && !l.item) { out.push(`(${l.desc.trim()})`); continue }
    out.push(`- ${[l.item, l.desc].filter(Boolean).join(': ')}${l.qty ? ` · qty ${l.qty}` : ''}${l.rate ? ` · ${money(l.rate)} each` : ''}${l.amount ? ` · ${money(l.amount)}` : ''}`)
  }
  return out.join('\n')
}
export const QB_PROMPT = [
  ESTIMATE_PROMPT,
  '',
  'Here there are no pictures: the estimate comes from QuickBooks, as its lines in words, below. A line of words between == marks is a heading (often the room or the floor the lines under it are for). A line’s quantity is usually its square feet (SF) — or linear feet for a border, a base or a trim, and a count for a niche or a bench. A line can name its room and its surface in its words ("Master Bath - shower walls"). Read the rooms and the surfaces we tile from them. What’s under == Whole job == isn’t for the room over it: it’s for the whole job (waterproofing every wet wall, covering the floors), and it isn’t a room.',
].join('\n')

/** (Dec 9 14:13) several of a project's estimates read as one: the contract and its extras */
const allPrompt = (n: number, known: string[]) => [
  QB_PROMPT,
  ...(n > 1 ? ['', 'Below are this one project’s approved estimates: the contract first, then the extras approved since (change orders, areas added, the homeowner’s upgrades). Read one scope from them all: every room once (the same room in two estimates is one room, by one name) and every wall or floor once (an extra that adds a wall or a floor adds it; one that only changes the tile of a wall or floor already there doesn’t add it again). In a surface’s note, say the estimate that added it when it isn’t the first ("Extra #1897"). For "number" give the first estimate’s number, for "total" all of them added up.'] : []),
  ...(known.length ? ['', `Rooms already in this project’s scope: ${known.join(', ')}. A line for one of them goes in that room, by that same name.`] : []),
].join('\n')
export { mergeRooms } from './roommerge'
/** (Dec 9 14:13) a project's scope from its approved estimates in QuickBooks — the contract and every extra, read
 *  together, put together: the same room once, a wall or floor once; on top of the rooms there (from the estimates read
 *  before), never in place of them. The ones read are kept with the project (a new one approved later goes on top). The
 *  bar on top shows it; the pop-up says what went in. True when something went in */
export async function scopeFromQbAll(jobId: string, ests: QbEst[], o: { quiet?: boolean; /** counted as read already (read the earlier way) */ had?: string[]; /** all its approved ones added up: its contract, when it has none */ total?: number } = {}): Promise<boolean> {
  if (!ests.length) return false
  const file = ests.length === 1 ? `QuickBooks estimate${ests[0].doc ? ` #${ests[0].doc}` : ''}` : `${ests.length} estimates in QuickBooks`
  if (!o.quiet) startReading('estimate', jobId, file)
  /* a few at a time when they're long (a big contract): each lot read with the rooms the ones before found */
  const lots: QbEst[][] = []
  let size = 0
  for (const e of ests) { const n = estimateText(e).length; if (!lots.length || size + n > 30000) { lots.push([]); size = 0 } lots[lots.length - 1].push(e); size += n }
  const parts: EstRead[] = []
  const read: string[] = []
  let why = ''
  for (let i = 0; i < lots.length; i++) {
    if (!o.quiet) stepReading('estimate', jobId, { phase: 'reading', done: i, total: lots.length, pages: ests.length, per: Math.ceil(ests.length / lots.length) })
    const known = Array.from(new Set([...(useStore.getState().rooms[jobId] || []).map((r) => r.name), ...parts.flatMap((p) => p.rooms.map((r) => r.room))]))
    try {
      const text = await askAI(`${allPrompt(lots[i].length, known)}\n\n${lots[i].map(estimateText).join('\n\n')}`, [])
      parts.push(cleanEstimate(jsonIn(text)))
      read.push(...lots[i].map((e) => e.id))
    } catch (err: any) { why = err instanceof ReadError ? err.message : 'Couldn’t read the estimates just now · try again.' }
  }
  const got = parts.filter((p) => p.rooms.length)
  const r = got.length ? mergeEstimates(got) : null
  if (!o.quiet) { if (r || !why) endReading('estimate', jobId); else failReading('estimate', jobId, why) }
  if (!read.length) return false
  const st0 = useStore.getState()
  const job = st0.jobs[jobId]
  if (!job) return false
  const add = r ? roomsFrom({ ...r, kind: 'estimate' }) : []
  const have = st0.rooms[jobId] || []
  const m = mergeRooms(have, add)
  const docs = ests.filter((e) => read.includes(e.id)).map((e) => (!e.doc ? 'one without a number' : /^\d/.test(e.doc) ? `#${e.doc}` : e.doc))
  const sf = add.reduce((a, x) => a + x.surfaces.reduce((b, y) => b + (y.sf || 0), 0), 0)
  st0.commit((st) => {
    const j = st.jobs[jobId]
    if (!j) return
    if (m.touched.length) { st.rooms[jobId] = m.rooms; recalc(st, jobId, m.touched) }
    j.qb = { ...(j.qb || {}), read: Array.from(new Set([...(j.qb?.read || []), ...(o.had || []), ...read])) }
    /* the price, from what's approved there. It was the ones before these: a new one they said yes to adds to it */
    const before = (o.total || 0) - ests.reduce((n, e) => n + (e.total || 0), 0)
    if (o.total && (!j.contract || (before > 0 && Math.abs(j.contract - before) < 1))) j.contract = Math.round(o.total * 100) / 100
    if ((!j.address || /to confirm/i.test(j.address)) && r?.address) j.address = r.address
    addHist(st, jobId, { who: meOf(st.role), kind: 'pricing', title: have.length ? `Added from QuickBooks · ${docs.join(', ')}` : `The scope from QuickBooks · ${docs.length === 1 ? 'its estimate' : `${docs.length} estimates`}`, detail: (have.length ? mergedWords(m) : [docs.join(', '), m.rooms0 ? `${m.rooms0} ${m.rooms0 === 1 ? 'room' : 'rooms'}` : '', sf ? `${Math.round(sf).toLocaleString('en-US')} SF` : '', o.total ? `total ${fmtMoney(o.total)}` : ''].filter(Boolean).join(' · ')) || 'Nothing to tile on them' })
  }, o.quiet ? undefined : m.touched.length ? `${job.name}: ${have.length ? mergedWords(m) : `${m.rooms0} ${m.rooms0 === 1 ? 'room' : 'rooms'}`} from QuickBooks` : `${job.name}: nothing new to tile on ${docs.length === 1 ? 'it' : 'them'}`, { undo: false, ...(!o.quiet && docs.length > 1 ? { sub: `From ${docs.length} estimates: ${docs.join(', ')}.` } : {}) })
  return m.touched.length > 0
}
/** read one estimate picked by hand (From QuickBooks) into its scope — on top of the rooms there */
export const scopeFromQb = (jobId: string, e: QbEst, o: { quiet?: boolean } = {}) => scopeFromQbAll(jobId, [e], o)

/** a project won (not still being priced, not lost or closed) with no scope yet */
export const needsScope = (s: Pick<ReturnType<typeof useStore.getState>, 'rooms'>) => (j: Job) => !(s.rooms[j.id] || []).length && !['request', 'estimating', 'proposal', 'followup', 'lost', 'complete'].includes(j.stage)

