/* (Dec 14, Jacob: "a good way of pulling in the bills… reports, financial reports, sales, pipeline — a full suite for
 * profit margins") What every project cost and what it made, from QuickBooks: every bill and check — each line says
 * which job it's for — the installers', the materials', the rest; next to what was invoiced, and next to what Tile OS
 * has (where the two don't agree, it says so). Read only: nothing in QuickBooks changes. Kept on this device; read
 * again in the background when it's more than half a day old, or with one tap */
import { create } from 'zustand'
import { REAL } from '@/tileos/lib/save'
import type { Store } from '@/tileos/store'
import type { QbPaid, QbBilled } from '@/lib/quickbooks'
import { crewOfVendor, jobOfLine } from './qbrates'
import { pictureOf } from './progressbill'
import { getLocal, putLocal } from '@/tileos/lib/localdb'

export type CostKind = 'installer' | 'materials' | 'other'
export const COST_WORD: Record<CostKind, string> = { installer: 'Installers', materials: 'Materials', other: 'Other' }
/** one line of a bill or a check, as a project's cost */
export type CostLine = { id: string; kind: CostKind; vendor: string; amount: number; date: string; desc: string; doc: 'Bill' | 'Check' }
/** one project's money: Tile OS's, QuickBooks', and what it made */
export type JobMoney = {
  jobId: string
  /** what it comes to: the contract, the change orders, the homeowner's upgrades */
  worth: number
  /** what Tile OS has as billed (what was billed before it, and every bill since) */
  billedHere: number
  /** QuickBooks: the invoices to its customers (none: it isn't linked to QuickBooks) */
  invoiced: number | null
  /** still to be paid on them (an older server doesn't say) */
  open: number | null
  cost: Record<CostKind, number> & { total: number }
  lines: CostLine[]
  /** the installers' POs in QuickBooks: what was agreed with them */
  pos: number
  /** linked to QuickBooks (its customers there), and QuickBooks read: what it made can be worked out */
  linked: boolean
  /** what it made so far: invoiced less what it cost (not linked: none — its costs aren't known) */
  margin: number | null
  marginPct: number | null
  /** the installers' bills ÷ invoiced (the company's rule: about 50%) */
  installerPct: number | null
  /** QuickBooks and Tile OS don't agree, in words */
  diff?: string
}
export type Books = { since: string; at: number; vendors: { id: string; name: string }[]; bills: QbPaid[]; invoices: (QbBilled & { balance?: number })[] }
type BooksState = { books?: Books; reading: boolean; why?: string }

/* (Dec 15, Jacob: "every time I open it, it's very slow") kept on this device in its database (three years of bills
   didn't fit where it was kept before, so it was read from QuickBooks every time): it opens with what was read last,
   and reads again in the background when that's more than half a day old */
const KEY = 'tileos-books'
export const useBooks = create<BooksState>(() => ({ reading: false }))
let loading: Promise<void> | null = null
/** what was read last, from this device — once */
export function loadBooks(): Promise<void> {
  return (loading ||= (async () => {
    try {
      const v = await getLocal<Books>(KEY)
      if (v?.bills && !useBooks.getState().books) useBooks.setState({ books: v })
    } catch { /* no database here: read from QuickBooks */ }
    try { localStorage.removeItem(KEY) } catch { /* fine */ }
  })())
}

/** read QuickBooks: every bill, check and PO, and the invoices — three years back */
export async function readBooks(): Promise<void> {
  const read = REAL.qb?.bills
  if (!read) { useBooks.setState({ why: 'notconnected' }); return }
  if (useBooks.getState().reading) return
  useBooks.setState({ reading: true, why: undefined })
  const since = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10)
  try {
    const r = await read(since)
    if (!r.ok) { useBooks.setState({ reading: false, why: r.why }); return }
    const books: Books = { since: r.since, at: Date.now(), vendors: r.vendors, bills: r.bills, invoices: (r.invoices || []) as Books['invoices'] }
    useBooks.setState({ reading: false, books })
    void putLocal(KEY, books).catch(() => { /* not kept: read again next time */ })
  } catch {
    useBooks.setState({ reading: false, why: 'offline' })
  }
}

const SUPPLY = /\b(material|materials|supply|supplies|tile|stone|marble|thinset|mortar|grout|setting|schluter|laticrete|mapei|custom building|cost of goods|cogs|lumber|home depot|lowe'?s|floor ?& ?decor|daltile|msi|porcelanosa)\b/i
/** what a vendor is to us: an installer (one of ours, or matched by hand), a supplier (on the suppliers list, or the
 *  bill's account says materials), or something else */
export function kindOfVendor(s: Pick<Store, 'rules' | 'suppliers'>, vendorId: string, vendor: string, account?: string): CostKind {
  const hand = (s.rules.qbVendors || {})[vendorId]
  if (hand) return 'installer'
  if (hand !== '' && crewOfVendor(vendor)) return 'installer'
  const w = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  if ((s.suppliers || []).some((x) => w(x.name).length >= 3 && (w(vendor).includes(w(x.name)) || w(x.name).includes(w(vendor))))) return 'materials'
  if (SUPPLY.test(`${vendor} ${account || ''}`)) return 'materials'
  return 'other'
}

/** QuickBooks' customer → the project it is (its contract's, its homeowner's upgrades') */
export function custMap(s: Pick<Store, 'jobs'>): Map<string, string> {
  const m = new Map<string, string>()
  Object.values(s.jobs).forEach((j) => {
    if (j.qb?.contract) m.set(j.qb.contract, j.id)
    if (j.qb?.upgrades) m.set(j.qb.upgrades, j.id)
  })
  return m
}

const r2 = (n: number) => Math.round(n * 100) / 100
type MoneyOut = { rows: JobMoney[]; loose: Record<CostKind, number> & { total: number }; looseLines: CostLine[] }
/* (Dec 15) figured once for the same data — Profit and a project's window opened from it share it */
let lastMoney: { s: Store; books?: Books; k: string; out: MoneyOut } | null = null
/** every project's money, from QuickBooks' books (none: Tile OS's own) — and what isn't on any project. (Dec 25) Between
 *  two days: only the invoices, bills and checks dated in them (Tile OS's own bills have no dates to go by: left out) */
export function jobsMoney(s: Store, books?: Books, range?: { from: string; to: string }): MoneyOut {
  const k = range?.from ? `${range.from}:${range.to}` : ''
  if (lastMoney && lastMoney.s === s && lastMoney.books === books && lastMoney.k === k) return lastMoney.out
  const inDays = (iso?: string) => !!iso && iso.slice(0, 10) >= range!.from && iso.slice(0, 10) <= range!.to
  const b = books && k ? { ...books, bills: books.bills.filter((x) => inDays(x.date)), invoices: books.invoices.filter((x) => inDays(x.date)) } : books
  const out = figureMoney(s, b, !!k)
  lastMoney = { s, books, k, out }
  return out
}
function figureMoney(s: Store, books: Books | undefined, dated: boolean): MoneyOut {
  const cust = custMap(s)
  const byJob = new Map<string, CostLine[]>()
  const pos = new Map<string, number>()
  const looseLines: CostLine[] = []
  const jobOf = (customerId?: string, customer?: string, desc?: string, memo?: string) => (customerId && cust.get(customerId)) || (customer ? jobOfLine(s, { customer, desc: desc || '' }, memo) : undefined)
  ;(books?.bills || []).forEach((b) => {
    b.lines.forEach((l, i) => {
      if (!l.amount) return
      const jobId = jobOf(l.customerId, l.customer, l.desc, b.memo)
      if (b.kind === 'PO') {
        if (jobId && kindOfVendor(s, b.vendorId, b.vendor, l.account) === 'installer') pos.set(jobId, (pos.get(jobId) || 0) + l.amount)
        return
      }
      const line: CostLine = { id: `${b.id}:${i}`, kind: kindOfVendor(s, b.vendorId, b.vendor, l.account), vendor: b.vendor, amount: l.amount, date: b.date, desc: (l.desc || l.item || l.account || '').slice(0, 140), doc: b.kind === 'Bill' ? 'Bill' : 'Check' }
      if (jobId) { const ls = byJob.get(jobId); if (ls) ls.push(line); else byJob.set(jobId, [line]) }
      else looseLines.push(line)
    })
  })
  const inv = new Map<string, { total: number; open: number; known: boolean }>()
  ;(books?.invoices || []).forEach((i) => {
    const jobId = cust.get(i.customerId)
    if (!jobId) return
    const x = inv.get(jobId) || { total: 0, open: 0, known: true }
    x.total += i.total
    if (typeof i.balance === 'number') x.open += i.balance
    else x.known = false
    inv.set(jobId, x)
  })
  const sum = (ls: CostLine[]) => {
    const c = { installer: 0, materials: 0, other: 0, total: 0 }
    ls.forEach((l) => { c[l.kind] += l.amount; c.total += l.amount })
    return { installer: r2(c.installer), materials: r2(c.materials), other: r2(c.other), total: r2(c.total) }
  }
  const rows: JobMoney[] = Object.values(s.jobs)
    .filter((j) => !['request', 'estimating', 'proposal', 'followup', 'lost'].includes(j.stage))
    .map((j) => {
      const pic = pictureOf(s, j.id)
      const lines = (byJob.get(j.id) || []).sort((a, b) => b.date.localeCompare(a.date))
      const cost = sum(lines)
      const linked = !!(books && (j.qb?.contract || j.qb?.upgrades))
      const q = inv.get(j.id)
      const invoiced = linked ? r2(q?.total || 0) : null
      const base = invoiced ?? pic.billed
      const margin = linked ? r2(base - cost.total) : null
      const diff = linked && !dated && Math.abs((invoiced || 0) - pic.billed) >= 1 ? `QuickBooks ${money(invoiced || 0)} invoiced · Tile OS ${money(pic.billed)}` : undefined
      return {
        jobId: j.id, worth: r2(pic.contract + pic.changes), billedHere: r2(pic.billed), invoiced, open: linked && q?.known ? r2(q.open) : null,
        cost, lines, pos: r2(pos.get(j.id) || 0), linked, margin, marginPct: margin != null && base > 0 ? Math.round((margin / base) * 100) : null,
        installerPct: linked && base > 0 && cost.installer > 0 ? Math.round((cost.installer / base) * 100) : null, ...(diff ? { diff } : {}),
      }
    })
    /* the ones with money: billed, invoiced or a cost (between two days: invoiced or a cost in them) */
    .filter((r) => (dated ? r.linked : r.billedHere > 0) || (r.invoiced || 0) > 0 || r.cost.total > 0)
    .filter((r) => !dated || (r.invoiced || 0) > 0 || r.cost.total > 0)
  return { rows, loose: sum(looseLines), looseLines }
}
export const money = (n: number) => `${n < 0 ? '−' : ''}$${Math.round(Math.abs(n)).toLocaleString('en-US')}`
