/* (Dec 28) A bill here and its invoice in QuickBooks. Accounting makes one there the way it always did, or here: either
 * way it's the same one. A bill waiting to be invoiced whose invoice shows up there (its job, its amount) is invoiced here
 * too, by itself, and off the to-do list. Nothing is made, and nothing is sent */
import { useStore, addHist, closeTasks, setIssues, type Store } from '@/tileos/store'
import { REAL, realMe } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { NOW, TODAY, addDays } from '@/tileos/lib/today'
import { fmtMoney } from '@/tileos/data/model'
import type { MoneyItem } from '@/tileos/data/work'
import type { QbSaleInv } from '@/lib/quickbooks'
import { customerOf } from './qbwho'
import { loadSales, readSales, useSales } from './reportsales'

export const sameSum = (a: number, b: number) => Math.abs(a - b) < 1
const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const day = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return isNaN(+d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) }

/** the job's own invoices in QuickBooks that aren't on another bill here: the same amount first, then the newest */
export function invoicesOf(s: Store, m: MoneyItem, all: QbSaleInv[]): QbSaleInv[] {
  const j = s.jobs[m.jobId]
  if (!j) return []
  const c = customerOf(s, m.jobId), name = key(j.name), sum = m.amount || 0
  const used = new Set(s.money.filter((x) => x.id !== m.id && x.qb?.id && !x.qb.gone).map((x) => x.qb!.id!))
  const mine = (i: QbSaleInv) => (!!c.id && i.customerId === c.id) || (name.length > 3 && key(i.customer).includes(name)) || (!!c.under?.id && i.customerId === c.under.id && sameSum(i.total, sum))
  return all.filter((i) => !used.has(i.id) && mine(i)).sort((a, b) => Number(sameSum(b.total, sum)) - Number(sameSum(a.total, sum)) || b.date.localeCompare(a.date))
}

/** this bill is that invoice from now on. `auto`: seen there by itself, nobody picked it */
export function linkBill(id: string, inv: QbSaleInv, auto = false) {
  const doc = inv.doc ? `#${inv.doc}` : ''
  useStore.getState().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m) return
    const who = auto ? ('system' as const) : realMe(s as Store), paid = inv.balance <= 0.005
    m.amount = inv.total
    m.ref = doc || m.ref
    m.step = paid ? 99 : m.kind === 'progress' ? 2 : 1
    m.state = paid ? 'paid' : 'waiting'
    if (paid) { m.paid = inv.total; m.date = NOW } else m.due = `Invoiced ${day(inv.date)}`.trim()
    m.dueTone = undefined
    m.action = 'Record payment'
    m.qb = { id: inv.id, doc: inv.doc, customerId: inv.customerId, total: inv.total, balance: inv.balance, linked: true, sent: 0, fromQb: 0, before: m.paid || 0, at: new Date().toISOString() }
    m.log.push({ date: NOW, who, text: (auto ? `Invoice ${doc} was made in QuickBooks. It’s this one` : `Linked to invoice ${doc} in QuickBooks. Nothing was sent`).replace('  ', ' ') })
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'money:' + id).map((t) => t.id), 'Invoiced in QuickBooks')
    if (m.kind === 'deposit') setIssues(s, m.jobId, (iss) => iss.filter((i) => !(paid && /deposit/i.test(i.text))).map((i) => (/deposit/i.test(i.text) ? { tone: 'warn', text: `Deposit invoiced ${doc} · not paid` } : i)))
    if (m.kind === 'final' || m.kind === 'retainage') setIssues(s, m.jobId, (iss) => iss.filter((i) => !/final invoice/i.test(i.text)))
    addHist(s, m.jobId, { who, kind: 'money', title: `${m.title} · invoice ${doc} in QuickBooks`.replace('  ', ' '), detail: fmtMoney(inv.total) })
  }, undefined, { undo: false })
  if (!auto) showPop({ title: `Linked to invoice ${doc}`.trim(), sub: 'Nothing was sent to the client.' })
}

/* ---------------- by itself ---------------- */
const BILLS = ['deposit', 'progress', 'final', 'retainage']
/** the bills waiting to be invoiced */
const waiting = (s: Store) => s.money.filter((m) => m.state === 'todo' && !!m.amount && BILLS.includes(m.kind) && (!m.qb?.id || !!m.qb.gone) && !!s.jobs[m.jobId])
/** each one whose invoice is there now: on this very job, for this amount, made lately. Only when there's no doubt: one
 *  such bill here and one such invoice there. How many were put together */
export function matchBills(invoices: QbSaleInv[]): number {
  const from = addDays(TODAY, -45)
  let n = 0
  for (const { id } of waiting(useStore.getState())) {
    const s = useStore.getState(), m = s.money.find((x) => x.id === id)!
    const c = customerOf(s, m.jobId)
    if (!c.id) continue
    const hits = invoicesOf(s, m, invoices).filter((i) => i.customerId === c.id && sameSum(i.total, m.amount!) && i.date >= from && i.id !== m.qb?.id)
    const alike = waiting(s).filter((x) => x.jobId === m.jobId && sameSum(x.amount!, m.amount!))
    if (hits.length === 1 && alike.length === 1) { linkBill(id, hits[0], true); n++ }
  }
  return n
}
let looked = 0
/** what was made there lately, looked at when a bill here waits for its invoice (at most every few minutes) */
export async function lookForInvoices(force = false): Promise<number> {
  const read = REAL.qb?.recent
  if (!read || !waiting(useStore.getState()).length || (!force && Date.now() - looked < 5 * 60_000)) return 0
  looked = Date.now()
  /* the jobs there, to know which is which: the ones kept on this device, else read once */
  await loadSales()
  if (!useSales.getState().sales) await readSales()
  const r = await read(addDays(TODAY, -45)).catch(() => null)
  return r?.ok ? matchBills(r.invoices) : 0
}
