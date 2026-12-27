/* (Dec 14, Jacob: "reports — financial, sales, pipeline… profit margins… conversions") Sales and the pipeline, from
 * QuickBooks. Sales: what was invoiced and paid each month, who owes us and how late (the same buckets as QuickBooks'
 * own A/R aging: days past the due date). Pipeline: every estimate, one bid per job (its revisions are one bid), which
 * we won (approved in QuickBooks, or the job was invoiced after it), turned down, or still waiting — by the month it
 * went out and by builder, with what Tile OS has out now. Read only: nothing in QuickBooks changes. Kept on this
 * device till it's read again */
import { create } from 'zustand'
import { REAL } from '@/tileos/lib/save'
import { TODAY, addDays, daysBetween, isoFromLabel } from '@/tileos/lib/today'
import type { Store } from '@/tileos/store'
import type { QbSales, QbSaleInv, QbSaleEst } from '@/lib/quickbooks'
import { estAmount } from '@/tileos/data/estimates'
import { getLocal, putLocal } from '@/tileos/lib/localdb'

export type Sales = QbSales & { at: number }
type SalesState = { sales?: Sales; reading: boolean; why?: string }

/* (Dec 15) kept on this device in its database, like the bills: opens with what was read last */
const KEY = 'tileos-sales'
export const useSales = create<SalesState>(() => ({ reading: false }))
let loading: Promise<void> | null = null
export function loadSales(): Promise<void> {
  return (loading ||= (async () => {
    try {
      const v = await getLocal<Sales>(KEY)
      if (v && Array.isArray(v.invoices) && Array.isArray(v.estimates) && !useSales.getState().sales) useSales.setState({ sales: v })
    } catch { /* no database here: read from QuickBooks */ }
    try { localStorage.removeItem(KEY) } catch { /* fine */ }
  })())
}

/** read QuickBooks: two years of invoices, payments and estimates, every invoice still open, and the customers */
export async function readSales(): Promise<void> {
  const read = REAL.qb?.sales
  if (!read) { useSales.setState({ why: 'notconnected' }); return }
  if (useSales.getState().reading) return
  useSales.setState({ reading: true, why: undefined })
  try {
    const r = await read()
    if (!r.ok) { useSales.setState({ reading: false, why: r.why }); return }
    const sales: Sales = { since: r.since, invoices: r.invoices, payments: r.payments, estimates: r.estimates, customers: r.customers, at: Date.now() }
    useSales.setState({ reading: false, sales })
    void putLocal(KEY, sales).catch(() => { /* not kept: read again next time */ })
  } catch {
    useSales.setState({ reading: false, why: 'offline' })
  }
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
export type Month = { key: string; label: string; year: number }
/** the last twelve months, the oldest first, this one last */
export function lastMonths(n = 12, today = TODAY): Month[] {
  const y = +today.slice(0, 4)
  const m = +today.slice(5, 7) - 1
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - (n - 1 - i), 1))
    return { key: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`, label: MON[d.getUTCMonth()], year: d.getUTCFullYear() }
  })
}
const r2 = (n: number) => Math.round(n * 100) / 100
/** (Dec 25) the months from one day to another, the oldest first — three years at most (the last 36) */
export function monthsBetween(from: string, to: string): Month[] {
  const out: Month[] = []
  let y = +from.slice(0, 4)
  let m = +from.slice(5, 7) - 1
  const ty = +to.slice(0, 4)
  const tm = +to.slice(5, 7) - 1
  for (let i = 0; i < 1200 && (y < ty || (y === ty && m <= tm)); i++) {
    out.push({ key: `${y}-${pad(m + 1)}`, label: MON[m], year: y })
    if (++m > 11) { m = 0; y++ }
  }
  return out.slice(-36)
}
/** a report's dates: between two days (from '' — all of it, since the first one there is) */
export type Days = { from: string; to: string }
const inDays = (r: Days, iso?: string) => { const d = (iso || '').slice(0, 10); return !!d && (!r.from || (d >= r.from && d <= r.to)) }

/** where a customer sits: its builder (the customer it's under, at the top), its own name (the job), and whether jobs
 *  sit under it (a builder's own name: its invoices are every job's) */
export function placesOf(sales: Pick<QbSales, 'customers'>) {
  const byId = new Map(sales.customers.map((c) => [c.id, c]))
  const parents = new Set(sales.customers.map((c) => c.parentId).filter(Boolean) as string[])
  const top = (id: string) => {
    let c = byId.get(id)
    for (let i = 0; i < 8 && c?.parentId && byId.has(c.parentId); i++) c = byId.get(c.parentId)
    return c
  }
  const parts = (name: string) => name.split(':').map((x) => x.trim()).filter(Boolean)
  return {
    builder: (id: string, name: string) => top(id)?.name || parts(name)[0] || name || 'No customer',
    job: (id: string, name: string) => byId.get(id)?.name || parts(name).pop() || name,
    hasJobs: (id: string) => parents.has(id),
  }
}

/* ================= sales: invoiced, paid, owed ================= */
export type AgeKey = 'current' | 'd30' | 'd60' | 'd90' | 'over90'
export const AGE_WORD: Record<AgeKey, string> = { current: 'Not due yet', d30: '1–30 days late', d60: '31–60 days late', d90: '61–90 days late', over90: 'Over 90 days late' }
/** days past its due date (no due date: 30 days after it was invoiced, QuickBooks' usual terms) */
export const lateOf = (i: Pick<QbSaleInv, 'date' | 'due'>, today = TODAY) => daysBetween(i.due || addDays(i.date || today, 30), today)
export const ageOf = (late: number): AgeKey => (late <= 0 ? 'current' : late <= 30 ? 'd30' : late <= 60 ? 'd60' : late <= 90 ? 'd90' : 'over90')
export type OpenInv = QbSaleInv & { job: string; late: number }
export type BuilderSales = { builder: string; billed: number; paid: number; owed: number; age: Record<AgeKey, number>; open: OpenInv[] }
export type SalesReport = {
  months: (Month & { billed: number; paid: number })[]
  /** the last twelve months */
  billed: number
  paid: number
  /** still to be paid on every open invoice, however old */
  owed: number
  /** of it, more than 60 days past due */
  late60: number
  rows: BuilderSales[]
}
const AGE0 = (): Record<AgeKey, number> => ({ current: 0, d30: 0, d60: 0, d90: 0, over90: 0 })
export function salesReport(sales: Sales, today = TODAY, days?: Days): SalesReport {
  /* (Dec 25) between two days (the report's dates on top), else the last twelve months */
  const first = days ? days.from || [...sales.invoices, ...sales.payments].map((x) => (x.date || '').slice(0, 10)).filter(Boolean).sort()[0] || String(sales.since || today).slice(0, 10) : ''
  const months = (days ? monthsBetween(first, days.to || today) : lastMonths(12, today)).map((m) => ({ ...m, billed: 0, paid: 0 }))
  const at = new Map(months.map((m, i) => [m.key, i]))
  const from = months[0]?.key || today.slice(0, 7)
  const counts = (iso?: string) => (days ? inDays(days, iso) : (iso || '').slice(0, 7) >= from && at.has((iso || '').slice(0, 7)))
  let billedT = 0
  let paidT = 0
  const pl = placesOf(sales)
  const by = new Map<string, BuilderSales>()
  const row = (id: string, name: string) => {
    const b = pl.builder(id, name)
    let x = by.get(b)
    if (!x) { x = { builder: b, billed: 0, paid: 0, owed: 0, age: AGE0(), open: [] }; by.set(b, x) }
    return x
  }
  sales.invoices.forEach((i) => {
    const k = (i.date || '').slice(0, 7)
    if (counts(i.date)) { if (at.has(k)) months[at.get(k)!].billed += i.total; billedT += i.total; row(i.customerId, i.customer).billed += i.total }
    if (i.balance >= 0.01) {
      const x = row(i.customerId, i.customer)
      const late = lateOf(i, today)
      x.owed += i.balance
      x.age[ageOf(late)] += i.balance
      x.open.push({ ...i, job: pl.job(i.customerId, i.customer), late })
    }
  })
  sales.payments.forEach((p) => {
    const k = (p.date || '').slice(0, 7)
    if (counts(p.date)) { if (at.has(k)) months[at.get(k)!].paid += p.total; paidT += p.total; row(p.customerId, p.customer).paid += p.total }
  })
  const rows = [...by.values()]
    .map((x) => ({ ...x, billed: r2(x.billed), paid: r2(x.paid), owed: r2(x.owed), age: Object.fromEntries(Object.entries(x.age).map(([k, v]) => [k, r2(v)])) as Record<AgeKey, number>, open: x.open.sort((a, b) => b.late - a.late || b.balance - a.balance) }))
    .filter((x) => x.billed >= 1 || x.owed >= 1 || x.paid >= 1)
  return {
    months: months.map((m) => ({ ...m, billed: r2(m.billed), paid: r2(m.paid) })),
    billed: r2(billedT),
    paid: r2(paidT),
    owed: r2(rows.reduce((n, x) => n + x.owed, 0)),
    late60: r2(rows.reduce((n, x) => n + x.age.d90 + x.age.over90, 0)),
    rows,
  }
}

/* ================= the pipeline: estimates, won, waiting ================= */
export type Standing = 'won' | 'lost' | 'open'
export const STANDING_WORD: Record<Standing, string> = { won: 'Won', lost: 'Turned down', open: 'No answer yet' }
/** one job's estimates, as one bid: when it first went out, what it came to, how it stands */
export type Bid = {
  key: string
  builder: string
  job: string
  /** the first estimate's day */
  date: string
  /** the last one's (a revision sent since) */
  last: string
  /** won: what was approved (or the last number before the work was invoiced); otherwise the last number sent */
  amount: number
  standing: Standing
  /** the day the work was first invoiced (won by invoice) */
  wonOn?: string
  /** QuickBooks' estimates in it, the newest first */
  docs: QbSaleEst[]
  /** out now from Tile OS, not in QuickBooks: its estimate there */
  tileos?: string
  /** where it stands as set in Tile OS (QuickBooks has no news since) */
  own?: 'sent' | 'revision' | 'approved' | 'lost'
}
const said = (e: Pick<QbSaleEst, 'status'>): 'yes' | 'no' | 'open' => {
  const st = (e.status || '').trim().toLowerCase()
  return st === 'rejected' ? 'no' : /^(accepted|closed|converted)$/.test(st) ? 'yes' : 'open'
}
/** (Dec 25) a revision asked for, set in Tile OS (QuickBooks has no word for it): on this estimate, while it's still pending
 *  there. Kept by the estimate (set before Dec 26: by its job in QuickBooks) */
export const standId = (est: string) => `e${est}`
export function standOf(s: { qbStand?: Store['qbStand'] }, cid: string, e?: Pick<QbSaleEst, 'id' | 'status'>): Store['qbStand'][string] | undefined {
  if (!e || said(e) !== 'open') return undefined
  return [s.qbStand?.[standId(e.id)], s.qbStand?.[cid]].find((x) => x && x.cat === 'revision' && x.newest === e.id && x.was === (e.status || ''))
}
/** what a job is filed under: its QuickBooks customer — an estimate made out to a builder that has jobs of its own under
 *  it is a job by itself (two of them aren't revisions of each other) */
export const standKey = (pl: ReturnType<typeof placesOf> | null, cid: string, estId: string) => (pl?.hasJobs(cid) ? `${cid}|${estId}` : cid)
/** every bid: QuickBooks' estimates, one per job (its customer); and what's out from Tile OS that QuickBooks doesn't
 *  have yet. Tile OS knows best about its own: an estimate it lost, or a project it won (linked to that customer) */
export function bidsOf(s: Pick<Store, 'estimates' | 'jobs'> & { qbStand?: Store['qbStand'] }, sales: Sales | undefined, o: { qbOnly?: boolean } = {}): Bid[] {
  const out: Bid[] = []
  const inQb = new Set((sales?.estimates || []).map((e) => e.id))
  if (sales) {
    const pl = placesOf(sales)
    const invs = new Map<string, string[]>()
    sales.invoices.forEach((i) => { const l = invs.get(i.customerId); if (l) l.push(i.date); else invs.set(i.customerId, [i.date]) })
    const groups = new Map<string, QbSaleEst[]>()
    sales.estimates.forEach((e) => { const k = standKey(pl, e.customerId, e.id); const l = groups.get(k); if (l) l.push(e); else groups.set(k, [e]) })
    /* Tile OS's word on them: an estimate it sent (QuickBooks' id on it) lost or won; a project of that customer won */
    const lostHere = new Set<string>()
    const wonHere = new Set<string>()
    s.estimates.forEach((e) => {
      if (!e.qb?.id) return
      if (e.status === 'lost') lostHere.add(e.qb.id)
      if (e.status === 'approved') wonHere.add(e.qb.id)
    })
    const PRICING = ['request', 'estimating', 'proposal', 'followup']
    const wonJobs = new Set<string>()
    Object.values(s.jobs).forEach((j) => {
      if (PRICING.includes(j.stage)) return
      if (j.qb?.contract) wonJobs.add(j.qb.contract)
      if (j.qb?.upgrades) wonJobs.add(j.qb.upgrades)
    })
    groups.forEach((list, key) => {
      const cid = list[0].customerId
      const docs = [...list].sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id))
      const first = docs[docs.length - 1]
      const last = docs[0]
      const yes = docs.filter((e) => said(e) === 'yes' || wonHere.has(e.id))
      /* invoiced after it: won — unless jobs sit under this customer (a builder's own name: its invoices are every job's) */
      const billed = pl.hasJobs(cid) ? undefined : (invs.get(cid) || []).filter((d) => d >= first.date).sort()[0]
      let standing: Standing = 'open'
      let amount = last.total
      let wonOn: string | undefined
      /* what was said beats what it looks like: approved, then turned down (in QuickBooks, or lost in Tile OS), then
         invoiced after it (or its project won in Tile OS) */
      if (yes.length) {
        standing = 'won'
        amount = yes.reduce((n, e) => n + e.total, 0)
        wonOn = billed
      } else if (said(last) === 'no' || lostHere.has(last.id)) {
        standing = 'lost'
      } else if (billed || wonJobs.has(cid)) {
        standing = 'won'
        wonOn = billed
        /* the last number sent before the work was invoiced */
        amount = (billed ? docs.find((e) => e.date <= billed) : undefined)?.total ?? last.total
      }
      /* (Dec 25) where it really stands, set in Tile OS (QuickBooks doesn't know a revision is asked for, or a yes on
         the phone): it counts — until QuickBooks has news */
      const own = standing === 'open' ? docs.map((e) => standOf(s, key, e)).find(Boolean) : undefined
      out.push({ key: 'q' + key, builder: pl.builder(cid, first.customer), job: pl.job(cid, first.customer), date: first.date, last: last.date, amount: r2(amount), standing, ...(wonOn ? { wonOn } : {}), docs, ...(own ? { own: own.cat } : {}) })
    })
  }
  /* out from Tile OS and not in QuickBooks (sent before QuickBooks was connected, or brought in): waiting for a yes */
  if (!o.qbOnly) s.estimates.forEach((e) => {
    if (e.status !== 'sent' && e.status !== 'revision') return
    if (e.qb?.id && inQb.has(e.qb.id)) return
    const j = s.jobs[e.jobId]
    if (!j) return
    const sent = [...e.revs].reverse().find((r) => r.sentOn)
    const date = isoFromLabel(sent?.sentOn || sent?.date) || TODAY
    out.push({ key: 't' + e.id, builder: j.client || 'No client', job: j.name, date, last: date, amount: r2(estAmount(e)), standing: 'open', docs: [], tileos: e.id })
  })
  return out
}

/** waiting for a yes: no answer yet, sent (or sent again) in the last six months (older: no answer — counted, not chased) */
export const WAIT_DAYS = 183
export type BuilderBids = { builder: string; bids: Bid[]; quoted: number; won: number; wonN: number; n: number; waiting: number }
export type PipeReport = {
  months: (Month & { quoted: number; won: number; open: number })[]
  /** bids out in the last twelve months */
  n: number
  quoted: number
  wonN: number
  won: number
  /** won ÷ every bid out (by how many) */
  rate: number | null
  /** no answer yet, out in the last six months: the ones to chase */
  waiting: Bid[]
  rows: BuilderBids[]
}
export function pipeReport(bids: Bid[], today = TODAY, days?: Days): PipeReport {
  /* (Dec 25) between two days (the report's dates on top), else the last twelve months */
  const first = days ? days.from || bids.map((b) => b.date).filter(Boolean).sort()[0] || today : ''
  const months = (days ? monthsBetween(first, days.to || today) : lastMonths(12, today)).map((m) => ({ ...m, quoted: 0, won: 0, open: 0 }))
  const at = new Map(months.map((m, i) => [m.key, i]))
  const from = months[0]?.key || today.slice(0, 7)
  const year = bids.filter((b) => (days ? inDays(days, b.date) : b.date.slice(0, 7) >= from && at.has(b.date.slice(0, 7))))
  const inYear = new Set(year)
  year.forEach((b) => {
    const m = months[at.get(b.date.slice(0, 7))!]
    if (!m) return
    m.quoted += b.amount
    if (b.standing === 'won') m.won += b.amount
    if (b.standing === 'open') m.open += b.amount
  })
  const since = addDays(today, -WAIT_DAYS)
  const waiting = bids.filter((b) => b.standing === 'open' && b.last >= since).sort((a, b) => b.amount - a.amount)
  const isWaiting = new Set(waiting)
  const by = new Map<string, Bid[]>()
  ;[...year, ...waiting.filter((b) => !inYear.has(b))].forEach((b) => { const l = by.get(b.builder); if (l) l.push(b); else by.set(b.builder, [b]) })
  const rows: BuilderBids[] = [...by.entries()].map(([builder, list]) => {
    const mine = list.filter((b) => inYear.has(b))
    const won = mine.filter((b) => b.standing === 'won')
    return {
      builder,
      bids: [...list].sort((a, b) => b.date.localeCompare(a.date)),
      quoted: r2(mine.reduce((n, b) => n + b.amount, 0)),
      won: r2(won.reduce((n, b) => n + b.amount, 0)),
      wonN: won.length,
      n: mine.length,
      waiting: r2(list.filter((b) => isWaiting.has(b)).reduce((n, b) => n + b.amount, 0)),
    }
  })
  const wonN = year.filter((b) => b.standing === 'won').length
  return {
    months: months.map((m) => ({ ...m, quoted: r2(m.quoted), won: r2(m.won), open: r2(m.open) })),
    n: year.length,
    quoted: r2(year.reduce((n, b) => n + b.amount, 0)),
    wonN,
    won: r2(year.filter((b) => b.standing === 'won').reduce((n, b) => n + b.amount, 0)),
    rate: year.length ? Math.round((wonN / year.length) * 100) : null,
    waiting,
    rows,
  }
}
