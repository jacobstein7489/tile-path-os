/* (Dec 28, Jacob: Hudy's "bill customer 20%" doesn't say who or what) The bill a to-do is about: the one its button opens,
 * the job's deposit, or, typed by hand ("Bill customer 20%"), the one its words mean. Nothing made on the job yet: what it
 * comes to, the percent of the contract. So its line says how much, and its window who, how much, and sends it */
import { useStore, L, meOf, type Store } from '@/tileos/store'
import { fmtMoney } from '@/tileos/data/model'
import type { MoneyItem, MoneyKind, Task } from '@/tileos/data/work'
import { pictureOf } from './progressbill'

export type TaskBill = { /** none yet: it's made when it's sent */ m?: MoneyItem; kind: MoneyKind; amount: number; pct?: number; /** "Deposit 20%" */ what: string }

/* words about billing someone: an invoice, a deposit, "bill the client", "bill 30%" (never "Call Bill") */
const BILLING = /\b(?:invoice|deposit|retainage)\b|\bbill(?:ing)?\s+(?:the\s+|our\s+|this\s+)?(?:clients?|customers?|gc|owner|builder|homeowner|contractor|final|balance|rest|next|co\b|change|for\b|\$|\d)|\b(?:send|make|create|prepare|email)\s+(?:the\s+|a\s+|an\s+|out\s+)*(?:\w+\s+){0,3}bill\b/i
const r2 = (n: number) => Math.round(n * 100) / 100
const of = (m: MoneyItem): TaskBill => ({ m, kind: m.kind, amount: m.state === 'paid' ? m.amount || 0 : r2(Math.max(0, (m.amount || 0) - (m.paid || 0))), what: m.title.replace(/ · partly paid$/i, '') })

export function depositOf(s: Pick<Store, 'money'>, jobId: string) { return s.money.find((m) => m.jobId === jobId && m.kind === 'deposit') }

export function billOfTask(s: Store, t: Pick<Task, 'jobId' | 'title' | 'action' | 'step' | 'req' | 'lead'>): TaskBill | undefined {
  const k = t.action?.kind || ''
  if (k.startsWith('money:')) { const m = s.money.find((x) => x.id === k.slice(6)); return m && m.amount ? of(m) : undefined }
  const [sj, sk] = (t.step || '').split(':')
  if (sk === 'deposit') { const d = depositOf(s, sj); return d ? of(d) : undefined }
  if (t.step || k || t.req || t.lead || !t.jobId || !s.jobs[t.jobId] || !BILLING.test(t.title)) return undefined
  const w = t.title
  const pct = Number(w.match(/(\d{1,3})\s?%/)?.[1]) || undefined
  const kind: MoneyKind | undefined = /retainage/i.test(w) ? 'retainage' : /\bfinal\b|\bbalance\b|\brest\b/i.test(w) ? 'final' : /progress/i.test(w) ? 'progress' : /change order|\bCO[- ]?\d/i.test(w) ? 'change' : pct || /deposit/i.test(w) ? 'deposit' : undefined
  const here = s.money.filter((m) => m.jobId === t.jobId && m.kind !== 'custpo' && !!m.amount && m.step >= 0)
  const open = here.filter((m) => m.state !== 'paid')
  const hit = kind ? open.find((m) => m.kind === kind) || here.find((m) => m.kind === kind) : open.length === 1 ? open[0] : undefined
  if (hit) return of(hit)
  const p = pictureOf(s, t.jobId), whole = p.contract + p.changes
  if (pct && pct <= 100 && whole > 0) return { kind: 'deposit', pct, amount: r2((whole * pct) / 100), what: `${pct}% of ${fmtMoney(whole)}` }
  return undefined
}
/** the amount at the end of its line */
export const billSum = (b?: TaskBill) => (b && b.amount ? fmtMoney(b.amount, { cents: Math.abs(b.amount * 100 - Math.round(b.amount) * 100) >= 0.5 }) : '')
/** what its button says */
export function billAct(b: TaskBill): string {
  const m = b.m
  if (!m || (m.step === 0 && ['deposit', 'final', 'retainage'].includes(m.kind))) return 'Send invoice'
  if (m.kind === 'change' && m.step === 0) return 'Add to bill'
  if (m.kind === 'progress' && m.step <= 1) return 'Look it over'
  return 'Open the bill'
}
/** its button: the window that sends it (asking first), or the bill itself. None made yet: it's made, and the to-do is done
 *  by itself once the invoice goes out */
export function runBill(b: TaskBill, t?: Pick<Task, 'id' | 'jobId'>) {
  const s = useStore.getState()
  let id = b.m?.id
  if (!id && t?.jobId) {
    id = s.money.some((m) => m.id === `dep-${t.jobId}`) ? `bill-${Date.now().toString(36)}` : `dep-${t.jobId}`
    const made = id
    s.commit((st) => {
      st.money.unshift({ id: made, jobId: t.jobId, kind: 'deposit', title: `Deposit ${b.pct}%`, amount: b.amount, step: 0, state: 'todo', due: 'Today', note: '', log: [L(meOf(st.role), 'Made from the to-do')], action: 'Create invoice' })
    }, undefined, { undo: false })
  }
  if (!id) return
  const m = useStore.getState().money.find((x) => x.id === id)
  /* the to-do and its bill are one from here on: sent, both are done */
  if (t && m && m.state !== 'paid') s.commit((st) => { const x = st.tasks.find((y) => y.id === t.id); if (x && !x.step && !x.action) x.action = { label: 'Send the invoice', kind: `money:${id}` } }, undefined, { undo: false })
  s.open(m && m.step === 0 && ['deposit', 'final', 'retainage'].includes(m.kind) ? { t: 'sendbill', id } : { t: 'money', id })
}
