/* (Dec 28) Each email to a client, an installer or a supplier, put together one way: the logo, the company's words
 * (lib/mailwords, set in Settings → Email), what it's about in a box or a table, the sign-off, the line at the bottom.
 * What's shown before it goes (sendbill, Settings) is this very email */
import type { Store } from '@/tileos/store'
import type { MoneyItem } from '@/tileos/data/work'
import { fmtMoney } from '@/tileos/data/model'
import { mailCard, mailFrame, mailParas } from '@/lib/mailkit'
import { fillBody, fillSubject, footOf, signOf, wordsOf, type FillValues, type MailKey, type MailWords } from '@/tileos/lib/mailwords'

const cash = (n: number) => fmtMoney(n, { cents: Math.abs(n * 100 - Math.round(n) * 100) >= 0.5 })
type Rules = Store['rules']
export const lookOf = (rules: Rules) => ({ ...(rules.mailLook?.logo ? { logo: rules.mailLook.logo } : {}), ...(rules.mailLook?.style ? { style: rules.mailLook.style } : {}), ...(rules.mailLook?.font ? { font: rules.mailLook.font } : {}), foot: footOf(rules) })
/** `inside`: what goes between the words and the sign-off, as html */
export function makeMail(rules: Rules, k: MailKey, v: FillValues, o: { words?: MailWords; inside?: string; insideText?: string } = {}): { subject: string; html: string; text: string } {
  const w = o.words || wordsOf(rules, k)
  const body = fillBody(w.body, v), sign = fillBody(signOf(rules), v)
  return {
    subject: fillSubject(w.subject, v),
    html: mailFrame(`${mailParas(body)}\n${o.inside || ''}\n${mailParas(sign)}`, lookOf(rules)),
    text: [body, o.insideText, sign, footOf(rules)].filter(Boolean).join('\n\n'),
  }
}

/* ---------------- an invoice, and its reminder ---------------- */
export const billKey = (m: Pick<MoneyItem, 'kind'>): MailKey => (m.kind === 'deposit' || m.kind === 'final' || m.kind === 'retainage' ? m.kind : 'progress')
/** what QuickBooks will number it isn't known before it's made */
export function billMail(rules: Rules, m: MoneyItem, o: { project: string; first?: string; by: string; link?: string; reminder?: boolean; words?: MailWords }) {
  const doc = m.ref || (m.qb?.doc ? `#${m.qb.doc}` : '')
  const amount = m.amount || 0, open = Math.round((amount - (m.paid || 0)) * 100) / 100
  const v: FillValues = { 'first name': o.first, project: o.project, amount: cash(open), 'invoice number': doc, bill: m.title, 'my name': o.by }
  const top = `Invoice ${doc}`.trim(), sub = [m.title, m.paid ? `${cash(m.paid)} of ${cash(amount)} paid` : ''].filter(Boolean).join(' · ')
  return makeMail(rules, o.reminder ? 'remind' : billKey(m), v, {
    words: o.words,
    inside: mailCard({ top, big: cash(open), sub, link: o.link, button: 'Pay online' }),
    insideText: [`${top}: ${cash(open)}`, sub, o.link ? `Pay online: ${o.link}` : ''].filter(Boolean).join('\n'),
  })
}

/* ---------------- an estimate ---------------- */
export function estimateMail(rules: Rules, o: { doc?: string; project: string; first?: string; total?: number; by: string; words?: MailWords }) {
  const no = o.doc ? `#${o.doc}` : ''
  return makeMail(rules, 'estimate', { 'first name': o.first, project: o.project, amount: o.total ? cash(o.total) : '', 'estimate number': no, 'my name': o.by }, {
    words: o.words,
    ...(o.total ? { inside: mailCard({ top: `Estimate ${no}`.trim(), big: cash(o.total), sub: o.project }), insideText: `Estimate ${no}: ${cash(o.total)}` } : {}),
  })
}
