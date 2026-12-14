/* (Dec 9) Projects from QuickBooks. Each job there is a customer, or a job under one ("Baron Builders:110 Park Place
 * Lot 1.04"). Put together by address: the contract and the homeowner's upgrades (a customer named like the contract's
 * with a person's name before it, "Baron Builders:Park Place Project:Gordon 110 Park Place Lot 1.04") are one project
 * with two who pay. With it, what each was approved for (its estimates, never a rejected one), what was invoiced and
 * what's still open. Brought in, each is a project to set up (Set up projects: where it stands, who's on it, the
 * dates) — what was billed and paid before comes with it, so the progress bills pick up from there. One that's here
 * already keeps its QuickBooks customers. Nothing in QuickBooks changes */
import { useStore, addHist, meOf, NOW } from '@/tileos/store'
import type { Job, Customer, JobContact } from '@/tileos/data/model'
import { CUSTOMERS } from '@/tileos/data/jobs'
import { REAL } from '@/tileos/lib/save'
import type { QbCust, QbInv, QbEst } from '@/lib/quickbooks'
import { streetOf } from './asanalist'
import { estStanding, qbEstimatesAll } from './qbscope'

export type QbJob = {
  /** its address, boiled down (the number and street, and the lot or unit when it says one) */
  key: string
  /** the project's name: its address as QuickBooks says it ("110 Park Place Lot 1.04") */
  name: string
  /** where it is: the customer's address in QuickBooks, else its name */
  address: string
  /** who pays the contract: the builder over it ("Baron Builders"), else the customer itself (a homeowner) */
  client: string
  clientKind: 'General contractor' | 'Homeowner'
  contract?: QbCust
  /** the homeowner's upgrades: billed to a customer of their own */
  owner?: { cust: QbCust; who: string }
  /** approved estimates: the contract's, the upgrades' — and what's still pending (not counted) */
  approved: number
  upgrades: number
  pending: number
  invoiced: number
  /** still to be paid on its invoices */
  open: number
  /** (Dec 14) the same, the contract's and the upgrades' apart */
  split: { contract: { billed: number; open: number }; upgrades: { billed: number; open: number } }
  /** its newest estimate or invoice */
  last: string
  /** the project here it is already */
  match?: string
  /** won: something approved or invoiced */
  won: boolean
  /** everything approved is invoiced and paid */
  finished: boolean
}

const norm = (t?: string) => (t || '').toLowerCase().replace(/[^a-z0-9.]+/g, ' ').trim()
const ADDR_WORD = /^(lot|unit|apt|apartment|suite|ste|bldg|building|no|number|house|home|model|upgrades?|the)$/i
/** an address boiled down: its number and street, and its lot or unit when it says one ("110 park pl · lot 1.04") */
export function placeKey(t?: string): string {
  const st = streetOf(t)
  if (!st) return ''
  const lot = norm(t).match(/\b(lot|unit|apt|suite|ste|bldg)\s+([a-z0-9.-]+)/)
  return lot ? `${st} · ${lot[1]} ${lot[2]}` : st
}
/** a customer's place: the address in its name — a person's name before it is the homeowner's ("Gordon 110 Park Place
 *  Lot 1.04"), "Upgrades" before it says so too — else the customer's own address */
export function placeOfCust(c: Pick<QbCust, 'name' | 'full' | 'addr'>): { addr: string; who?: string; upgrades?: boolean } | null {
  let leaf = (c.full.split(':').pop() || c.name).trim()
  let upgrades = false
  const up = leaf.match(/^upgrades?\b[\s:–-]*/i)
  if (up) { upgrades = true; leaf = leaf.slice(up[0].length).trim() }
  const m = leaf.match(/^([A-Za-z][A-Za-z'’.&-]*(?:\s+[A-Za-z][A-Za-z'’.&-]*){0,2})\s+(\d[\s\S]*)$/)
  if (m && streetOf(m[2]) && !ADDR_WORD.test(m[1].split(/\s+/)[0])) return { addr: m[2].trim(), who: m[1].trim(), upgrades: true }
  if (streetOf(leaf)) return { addr: leaf, ...(upgrades ? { upgrades } : {}) }
  if (c.addr && streetOf(c.addr)) return { addr: c.addr.split(',')[0].trim(), ...(upgrades ? { upgrades } : {}) }
  return null
}
const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

/** QuickBooks' customers, estimates and invoices → its jobs, one a place: the newest first, the ones going first */
export function qbJobsFrom(customers: QbCust[], estimates: QbEst[], invoices: QbInv[], jobs: Pick<Job, 'id' | 'name' | 'address'>[]): QbJob[] {
  const byId = new Map(customers.map((c) => [c.id, c]))
  const parents = new Set(customers.map((c) => c.parentId).filter(Boolean) as string[])
  /* what each customer was approved for and invoiced */
  const est = new Map<string, { approved: number; pending: number; last: string }>()
  estimates.forEach((e) => {
    const st = estStanding(e)
    if (st === 'rejected') return
    const x = est.get(e.customerId) || { approved: 0, pending: 0, last: '' }
    if (st === 'approved') x.approved += e.total
    else x.pending += e.total
    if (e.date > x.last) x.last = e.date
    est.set(e.customerId, x)
  })
  const inv = new Map<string, { total: number; open: number; last: string }>()
  invoices.forEach((i) => {
    const x = inv.get(i.customerId) || { total: 0, open: 0, last: '' }
    x.total += i.total
    x.open += i.balance
    if (i.date > x.last) x.last = i.date
    inv.set(i.customerId, x)
  })
  /* the places: a customer with no jobs under it, named for an address (or with one of its own) */
  const groups = new Map<string, { addr: string; contract: QbCust[]; owner: { cust: QbCust; who: string }[] }>()
  customers.forEach((c) => {
    if (parents.has(c.id)) return
    const p = placeOfCust(c)
    if (!p) return
    const key = placeKey(p.addr)
    if (!key) return
    const g = groups.get(key) || { addr: p.addr, contract: [], owner: [] }
    if (p.upgrades) g.owner.push({ cust: c, who: p.who || '' })
    else { g.contract.push(c); g.addr = p.addr }
    groups.set(key, g)
  })
  const activity = (c?: QbCust) => (c ? [est.get(c.id)?.last || '', inv.get(c.id)?.last || ''].sort().pop() || '' : '')
  const topOf = (c: QbCust): QbCust => { let x = c; for (let i = 0; i < 6 && x.parentId && byId.get(x.parentId); i++) x = byId.get(x.parentId)!; return x }
  const out: QbJob[] = []
  groups.forEach((g, key) => {
    /* more than one for the contract (the same address years apart): the newest */
    const contract = g.contract.sort((a, b) => activity(b).localeCompare(activity(a)))[0]
    const owner = g.owner.sort((a, b) => activity(b.cust).localeCompare(activity(a.cust)))[0]
    const lead = contract || owner?.cust
    if (!lead) return
    const top = topOf(lead)
    const gc = top.id !== lead.id
    /* (Dec 9) a customer named for its address: its person's name if QuickBooks has it, else nobody yet (never the address
       again as who pays) */
    const person = [lead.first, lead.last].filter(Boolean).join(' ')
    const named = !placeOfCust({ name: lead.name, full: lead.name })
    const own = lead.company || (named ? lead.name : person)
    const who = (c?: QbCust) => (c ? est.get(c.id) : undefined)
    const paid = (c?: QbCust) => (c ? inv.get(c.id) : undefined)
    const approved = who(contract)?.approved || 0
    const upgrades = who(owner?.cust)?.approved || 0
    const pending = (who(contract)?.pending || 0) + (who(owner?.cust)?.pending || 0)
    const invoiced = (paid(contract)?.total || 0) + (paid(owner?.cust)?.total || 0)
    const open = (paid(contract)?.open || 0) + (paid(owner?.cust)?.open || 0)
    const won = approved + upgrades > 0 || invoiced > 0
    const finished = won && invoiced > 0 && open < 1 && invoiced >= (approved + upgrades) * 0.98
    /* here already: the same address — a lot that one of them doesn't say still the same house */
    const base = (k: string) => k.split(' · ')[0]
    const same = (k: string) => !!k && (k === key || (base(k) === base(key) && (!k.includes(' · ') || !key.includes(' · '))))
    const match = jobs.find((j) => same(placeKey(j.name)) || same(placeKey(j.address)))?.id
    out.push({
      key, name: g.addr.replace(/[\s,;:–-]+$/, ''), address: (lead.addr || g.addr).replace(/[\s,;:–-]+$/, ''),
      client: gc ? top.name : owner && !contract ? (owner.who || person || lead.name) : own,
      clientKind: gc || (lead.company && !owner) ? 'General contractor' : 'Homeowner',
      ...(contract ? { contract } : {}), ...(owner ? { owner } : {}),
      approved, upgrades, pending, invoiced, open, last: [activity(contract), activity(owner?.cust)].sort().pop() || '',
      split: { contract: { billed: paid(contract)?.total || 0, open: paid(contract)?.open || 0 }, upgrades: { billed: paid(owner?.cust)?.total || 0, open: paid(owner?.cust)?.open || 0 } },
      ...(match ? { match } : {}), won, finished,
    })
  })
  const rank = (j: QbJob) => (j.won && !j.finished ? 0 : j.won ? 1 : 2)
  return out.sort((a, b) => rank(a) - rank(b) || b.last.localeCompare(a.last) || a.name.localeCompare(b.name))
}
/** in a few words: who pays, the contract, the upgrades — "Baron Builders · $24,000 · Upgrades $6,100 (Gordon)" */
export const qbJobWords = (j: QbJob) => [j.client, j.approved ? money(j.approved) : '', j.upgrades || j.owner ? `Upgrades${j.upgrades ? ` ${money(j.upgrades)}` : ''}${j.owner?.who ? ` (${j.owner.who})` : ''}` : ''].filter(Boolean).join(' · ')
/** what's been invoiced: "Invoiced $12,000 · $3,000 open", "Paid in full", "Not invoiced yet" */
export const qbBillWords = (j: QbJob) => (!j.invoiced ? (j.pending && !j.won ? `Estimate pending ${money(j.pending)}` : 'Not invoiced yet') : j.open >= 1 ? `Invoiced ${money(j.invoiced)} · ${money(j.open)} open` : `Invoiced ${money(j.invoiced)} · paid`)

/** (Dec 14) what was billed before Tile OS, as a project keeps it: the contract's invoices (and what's paid of them);
 *  the homeowner's upgrades apart — what they came to, billed, paid */
export function beforeOf(q: QbJob): NonNullable<Job['before']> | undefined {
  const r2 = (n: number) => Math.round(n * 100) / 100
  const c = q.split?.contract || { billed: q.invoiced, open: q.open }
  const u = q.split?.upgrades || { billed: 0, open: 0 }
  if (!c.billed && !u.billed && !q.upgrades) return undefined
  return {
    billed: r2(c.billed), paid: r2(Math.max(0, c.billed - c.open)), fromQb: true,
    ...(u.billed || q.upgrades ? { upgrades: { approved: r2(q.upgrades || 0), billed: r2(u.billed), paid: r2(Math.max(0, u.billed - u.open)) } } : {}),
  }
}

/** read QuickBooks: its customers and invoices, and the estimates (kept a few minutes) */
export async function loadQbJobs(): Promise<{ ok: true; list: QbJob[] } | { ok: false; why: string; detail?: string }> {
  if (!REAL.qb?.jobs) return { ok: false, why: 'notconnected' }
  try {
    const [r, e] = await Promise.all([REAL.qb.jobs(), qbEstimatesAll(true)])
    if (!r.ok) return r
    if (!e.ok) return e
    return { ok: true, list: qbJobsFrom(r.customers, e.list, r.invoices, Object.values(useStore.getState().jobs)) }
  } catch {
    return { ok: false, why: 'offline' }
  }
}

/** bring the picked ones in — each a project to set up — and keep the QuickBooks customers on the ones here already.
 *  How many came in, and how many were here */
export function bringQbJobs(list: QbJob[]): { made: string[]; linked: string[] } {
  const s = useStore.getState()
  const me = meOf(s.role)
  const made: string[] = []
  const linked: string[] = []
  s.commit((st) => {
    const clients = new Map<string, string>()
    const clientIdOf = (name: string, kind: string, i: number, from?: QbCust) => {
      const k = norm(name)
      if (clients.has(k)) return clients.get(k)!
      const had = Object.values(st.clients).find((c) => norm(c.name) === k) || Object.values(CUSTOMERS).find((c) => norm(c.name) === k)
      const id = had?.id || 'cq' + Date.now().toString(36) + i
      if (!had) st.clients[id] = { id, name, kind, address: from?.addr || '', phone: from?.phone || '', email: from?.email || '', notes: 'From QuickBooks', contacts: [] } as Customer
      clients.set(k, id)
      return id
    }
    list.forEach((q, i) => {
      const qb = { ...(q.contract ? { contract: q.contract.id } : {}), ...(q.owner ? { upgrades: q.owner.cust.id, ...(q.owner.who ? { homeowner: q.owner.who } : {}) } : {}) }
      /* here already: its QuickBooks customers, kept on it */
      if (q.match && st.jobs[q.match]) {
        const j = st.jobs[q.match]
        j.qb = { ...qb, ...(j.qb || {}) }
        /* (Dec 14) what was billed before, read again: while nothing's been billed from Tile OS yet (that would be in
           QuickBooks too) and it came from QuickBooks (typed in by hand stays) */
        const billedHere = st.money.some((m) => m.jobId === j.id && ['deposit', 'progress', 'final', 'retainage'].includes(m.kind) && (m.state === 'waiting' || m.state === 'paid' || !!(m as { qb?: unknown }).qb))
        const fromQb = !j.before || j.before.fromQb || (!('retainage' in j.before) && !('changes' in j.before))
        const b = beforeOf(q)
        if (!billedHere && fromQb && b) j.before = { ...b, ...(j.before?.retainage ? { retainage: j.before.retainage } : {}) }
        if (!j.contract && q.approved) j.contract = Math.round(q.approved * 100) / 100
        linked.push(j.id)
        return
      }
      const id = 'q' + Date.now().toString(36) + i
      const top = q.contract || q.owner?.cust
      const clientId = clientIdOf(q.client || 'Client to confirm', q.clientKind, i, q.clientKind === 'Homeowner' ? top : undefined)
      const ownerCust = q.owner?.cust
      const homeowner: JobContact | undefined = ownerCust ? { name: [ownerCust.first, ownerCust.last].filter(Boolean).join(' ') || q.owner!.who || ownerCust.name, role: 'Homeowner', ...(ownerCust.phone ? { phone: ownerCust.phone } : {}), ...(ownerCust.email ? { email: ownerCust.email } : {}) } : undefined
      const job: Job = {
        id, name: q.name, client: q.client || 'Client to confirm', clientId, address: q.address || q.name, stage: 'setup', kind: 'install', status: 'info',
        headline: 'From QuickBooks', issues: [], pm: meOf('owner'), site: meOf('site'),
        next: { text: 'Set where it stands', owner: me, due: 'This week' },
        keyDate: { label: 'Brought in', value: NOW }, swatch: 'bianco', building: 'house', stageDates: { won: NOW },
        ...(q.approved ? { contract: Math.round(q.approved * 100) / 100 } : {}),
        /* what was billed and paid before: the progress bills pick up from there. (Dec 14) The contract's only — the
           homeowner's upgrades apart, so the contract's progress bills don't take them off */
        ...(beforeOf(q) ? { before: beforeOf(q)! } : {}),
        ...(homeowner ? { contacts: [homeowner] } : {}),
        qb,
      }
      st.jobs[id] = job
      addHist(st, id, { who: me, kind: 'setup', title: 'Brought in from QuickBooks', detail: [qbJobWords(q), qbBillWords(q)].filter(Boolean).join(' · ') })
      made.push(id)
    })
  }, list.length ? `${list.filter((q) => !q.match).length} ${list.filter((q) => !q.match).length === 1 ? 'project' : 'projects'} in from QuickBooks` : undefined, { sub: 'Each one is on Set up projects: where it stands, who’s on it, the dates.', undo: true })
  return { made, linked }
}
/** the ones to bring in, as it opens: going (won, not finished), not here yet */
export const qbJobsToBring = (list: QbJob[]) => list.filter((j) => j.won && !j.finished && !j.match).map((j) => j.key)
