/* QuickBooks, from Tile OS's side. Tile OS makes the invoices, changes them and records the payments; each one goes
 * to QuickBooks by itself, and QuickBooks keeps the books. A payment made in QuickBooks — the client paying online,
 * accounting entering a check there — comes back here every few minutes and closes the bill. The invoice email goes out
 * from Tile OS (the address and Cc in Settings → Email) with QuickBooks' own PDF and its Pay button; without email set
 * up, QuickBooks sends it itself. Nothing goes to QuickBooks from the preview or the sample projects. */
import * as React from 'react'
import { useStore, meOf, newTask, closeTasks, setIssues, type Store } from '@/tileos/store'
import { REAL, realMe } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { NOW } from '@/tileos/lib/today'
import { fmtMoney, PEOPLE, type Customer, type PersonKey } from '@/tileos/data/model'
import type { MoneyItem } from '@/tileos/data/work'
import type { Estimate } from '@/tileos/data/estimates'
import type { InvoiceIn } from '@/lib/quickbooks'
import { applyPayment } from './flows'
import { startAutoScopes, stopAutoScopes } from './qbauto'
import { qbEstimatesChanged } from './qbscope'
import { customerOf } from './qbwho'
import { billMail, estimateMail } from './mailmake'
import { lookForInvoices } from './qbmatch'
import type { MailWords } from '@/tileos/lib/mailwords'

/* ---------------- where it stands ---------------- */
export type QbView = { known: boolean; configured: boolean; connected: boolean; company?: string; env?: 'sandbox' | 'production'; since?: string; mail: boolean; problem?: string; pulled?: number; /** a link made for the QuickBooks admin, and until when it works */ link?: string; linkUntil?: string }
let view: QbView = { known: false, configured: false, connected: false, mail: false }
const subs = new Set<() => void>()
function setView(p: Partial<QbView>) { view = { ...view, ...p }; subs.forEach((f) => f()) }
export function useQb(): QbView {
  return React.useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => view, () => view)
}
/** QuickBooks is connected, and this is the company's own data */
export const qbLive = () => !!REAL.qb && REAL.cloud && view.connected

const WORDS: Record<string, string> = {
  notconnected: 'QuickBooks isn’t connected · Settings → QuickBooks, WhatsApp and maps',
  reconnect: 'QuickBooks has to be connected again · Settings → QuickBooks, WhatsApp and maps',
  auth: 'QuickBooks didn’t accept the app’s keys. Check them in Lovable (Settings → Secrets)',
  denied: 'Only the team can do this',
  notable: 'One step is left in Lovable: type “Apply pending Supabase migrations” in its chat',
  noitem: 'QuickBooks has no service to put the bill on. Add one there (Sales → Products and services)',
  nokeys: 'The QuickBooks keys aren’t in Lovable yet',
  offline: 'Couldn’t reach the server. Check the internet and try again',
  nopos: 'Purchase orders are turned off in QuickBooks. Turn on “Use purchase orders” there, in Account and settings, Expenses',
}
/** a plain reason from a QuickBooks answer */
export const qbWords = (r: { why: string; detail?: string }) => (['api', 'error', 'mail', 'db'].includes(r.why) ? r.detail || 'QuickBooks said no' : WORDS[r.why] || r.detail || 'Couldn’t reach QuickBooks')

export async function refreshQb(): Promise<QbView> {
  if (!REAL.qb) return view
  try {
    const st = await REAL.qb.status()
    setView({ known: true, problem: undefined, company: undefined, since: undefined, link: undefined, linkUntil: undefined, ...st })
  } catch {
    setView({ known: true, problem: 'offline' })
  }
  return view
}

/* ---------------- quiet changes ---------------- */
/* What QuickBooks already has isn't something Undo can take back — these change the bill without an Undo step */
function quiet(id: string, f: (m: MoneyItem, s: Store) => void) {
  useStore.setState((s: any) => { const m = s.money.find((x: MoneyItem) => x.id === id); if (m) f(m, s) })
}
const r2 = (n: number) => Math.round(n * 100) / 100
const byMe = (): PersonKey => meOf(useStore.getState().role)
const L = (who: PersonKey, text: string) => ({ date: NOW, who, text })

/* ---------------- who it's billed to ---------------- */
const EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/
/** the client's billing people: accounts payable (or the first person with an email), any email marked billing, else
 *  the client's own email */
export function billTo(s: Pick<Store, 'jobs' | 'clients'>, jobId: string): { client?: Customer; clientId?: string; name: string; first?: string; emails: string[] } {
  const j = s.jobs[jobId]
  const c = j ? s.clients[j.clientId] : undefined
  const ap = c?.contacts.find((x) => /accounts? payable|billing|accounting|\bap\b/i.test(x.role) && EMAIL.test(x.email || '')) || c?.contacts.find((x) => EMAIL.test(x.email || ''))
  const billing = [...(c?.more || []), ...(c?.contacts || []).flatMap((x) => x.more || [])].filter((r) => r.kind === 'email' && /bill|invoice|payable|accounting/i.test(r.label || '')).map((r) => r.value)
  const emails = Array.from(new Set([ap?.email, ...billing, ap ? '' : c?.email].map((x) => (x || '').trim().toLowerCase()).filter((x) => EMAIL.test(x))))
  return { client: c, clientId: j?.clientId, name: c?.name || j?.client || 'Client', first: ap?.name?.split(' ')[0], emails }
}

/** a bill goes to QuickBooks once it's invoiced: a deposit or final bill when it's sent, a progress bill once the PM
 *  approved it, retainage when its release is asked for. Change orders bill on the next progress bill. */
export const invoicedYet = (m: MoneyItem) => !!m.amount && m.kind !== 'custpo' && m.kind !== 'change' && (m.state === 'paid' || (m.kind === 'progress' ? m.step >= 2 : m.step >= 1))

/** who it goes to, as it was looked over before it went (sendbill.tsx) */
export type BillWho = { to: string; cc: string[]; /** (Dec 28) the words changed for this one email */ words?: MailWords }
/** the invoice as QuickBooks gets it — a progress bill with its lines (the work, each change order), the rest one line */
function invoiceOf(s: Store, m: MoneyItem, findFirst: boolean, who?: BillWho): InvoiceIn {
  const j = s.jobs[m.jobId]
  const to = billTo(s, m.jobId)
  const item = (s.rules.qbItems || {})[m.kind as 'deposit']
  const one = (amount: number, description: string, kind = m.kind) => {
    const it = (s.rules.qbItems || {})[kind as 'deposit'] || item
    return { amount: r2(amount), description, ...(it ? { itemId: it.id } : {}) }
  }
  let lines = [one(m.amount || 0, `${j?.name || 'Project'} · ${m.title}`)]
  const b = m.bill
  if (b) {
    const parts = [one(b.progress, `${j?.name || 'Project'}. Work installed through ${b.through} (${b.pct}% of ${fmtMoney(b.contract)}, less retainage and billed before)`), ...b.cos.map((c) => one(c.amount, `${j?.name || 'Project'} · ${c.title}`, 'change'))]
    if (Math.abs(parts.reduce((n, l) => n + l.amount, 0) - (m.amount || 0)) < 0.01) lines = parts.filter((l) => l.amount !== 0)
  }
  const qb = m.qb?.id && !m.qb.gone ? m.qb : undefined
  return {
    qbId: qb?.id,
    sync: qb?.sync,
    ...(who?.cc.length ? { cc: who.cc } : {}),
    customer: { name: to.name, email: who?.to || to.emails[0], address: to.client?.address || undefined, qbId: qb?.customerId || to.client?.qbId },
    /* (Dec 28) on the job, not on the builder himself. One that's there already stays where it is */
    ...(!qb && j ? { job: { ...customerOf(s, m.jobId), ...(who?.to || to.emails[0] ? { email: who?.to || to.emails[0] } : {}) } } : {}),
    lines,
    memo: [j?.name, j?.clientPO ? `Your PO ${j.clientPO}` : ''].filter(Boolean).join(' · ') || undefined,
    note: `From Tile OS · ${m.title}`,
    docNumber: m.ref || undefined,
    findFirst: findFirst && !qb,
  }
}

/* ---------------- putting a bill in QuickBooks ---------------- */
const busy = new Set<string>()
/** (Dec 28) Send was pressed and QuickBooks didn't take it: it isn't invoiced, so it doesn't say it is. It's to invoice
 *  again, on the list it was on */
function notSent(id: string, why: string) {
  quiet(id, (x, st) => {
    x.state = 'todo'
    x.step = x.kind === 'progress' ? 1 : 0
    x.ref = undefined
    x.due = 'It didn’t go out'
    x.dueTone = 'warn'
    x.action = x.kind === 'retainage' ? 'Request release' : 'Create invoice'
    x.qb = { ...(x.qb || {}), error: why }
    x.log.push(L('system', `It didn’t go out: ${why}. Still to invoice`))
    if (x.kind === 'deposit') setIssues(st, x.jobId, (iss) => iss.map((i) => (/deposit/i.test(i.text) ? { tone: 'warn', text: 'Deposit not invoiced' } : i)))
  })
  showPop({ title: 'The invoice didn’t go out', sub: `${why}. Nothing was sent. It’s still to invoice.`, tone: 'warn' })
}
/** it's in QuickBooks but the client didn't get it: that's on accounting's Today till it goes */
function toEmail(id: string, why: string) {
  useStore.setState((st: any) => {
    const m = (st.money as MoneyItem[]).find((x) => x.id === id), j = m && st.jobs[m.jobId]
    if (!m || !j || (st.tasks as { id: string; state: string }[]).some((t) => t.id === `mailbill-${id}` && t.state !== 'done')) return
    st.tasks = st.tasks.filter((t: { id: string }) => t.id !== `mailbill-${id}`)
    const owner = (st.team.find((x: any) => x.role === 'accounting' && x.status !== 'off')?.key as PersonKey) || meOf('owner')
    newTask(st, { id: `mailbill-${id}`, jobId: m.jobId, title: `Email invoice ${m.ref || ''} to ${billTo(st, m.jobId).name}`.replace('  ', ' '), detail: `It’s in QuickBooks. The email didn’t go out: ${why}.`, type: 'Money', owner, for: ['accounting'], state: 'now', due: 'Today', tone: 'warn', where: m.title, action: { label: 'Open the invoice', kind: 'money:' + id } })
  })
}
/** make the bill's invoice in QuickBooks, or change the one there to match Tile OS. `email`: then email it to the
 *  client. Says what happened unless it's asked to be quiet. */
export async function pushBill(id: string, o: { email?: boolean; quietOk?: boolean; findFirst?: boolean; who?: BillWho } = {}): Promise<boolean> {
  if (!REAL.qb || !REAL.cloud) return false
  if (!view.known || !view.connected) await refreshQb()
  if (!view.connected) return false
  const s = useStore.getState()
  const m = s.money.find((x) => x.id === id)
  if (!m || !m.amount || busy.has(id)) return false
  busy.add(id)
  try {
    const fresh = !m.qb?.id || !!m.qb.gone
    const invoice = invoiceOf(s, m, !!o.findFirst, o.who)
    const r = await REAL.qb.push(invoice)
    if (!r.ok) {
      if (r.why === 'reconnect' || r.why === 'notconnected') void refreshQb()
      if (o.email && fresh) { notSent(id, qbWords(r)); return false }
      quiet(id, (x) => { x.qb = { ...(x.qb || {}), error: qbWords(r) }; x.log.push(L('system', `Not in QuickBooks yet · ${qbWords(r)}`)) })
      showPop({ title: 'Not in QuickBooks yet', sub: `${qbWords(r)}. It’s saved here. Try again from the bill.`, tone: 'warn' })
      return false
    }
    const doc = r.doc ? '#' + r.doc.replace(/^#/, '') : undefined
    const before = r2(useStore.getState().money.find((x) => x.id === id)?.paid || 0)
    quiet(id, (x, st) => {
      const was = x.qb || {}
      x.qb = {
        ...was, id: r.id, sync: r.sync, doc: r.doc, customerId: r.customerId, link: r.link || was.link, total: r.total, balance: r.balance,
        at: new Date().toISOString(), error: undefined, gone: undefined,
        /* the payments recorded here: on a bill that was already in QuickBooks (accounting made it there) they're
           counted as there; on a new invoice they go to QuickBooks right after this */
        ...(fresh ? { sent: 0, fromQb: 0, before: r.linked ? before : 0, linked: r.linked || undefined } : {}),
      }
      if (doc) x.ref = doc
      const job = st.jobs[x.jobId], c = st.clients[job?.clientId || '']
      const top = r.topId || (invoice.job ? undefined : r.customerId)
      if (c && top && c.qbId !== top) c.qbId = top
      /* the job it's on there: the next one goes on the same */
      if (job && invoice.job && !r.linked && r.customerId && !job.qb?.contract) job.qb = { ...(job.qb || {}), contract: r.customerId }
      x.log.push(L('system', r.linked ? `Linked to invoice ${doc || ''} already in QuickBooks` : fresh ? `In QuickBooks as invoice ${doc || ''}` : `Updated in QuickBooks${doc ? ` · ${doc}` : ''}`))
    })
    /* a new invoice for a bill that has payments recorded on it already: they go on it there too */
    if (fresh && !r.linked && before > 0) await pushPayment(id, before, 'Recorded in Tile OS before it was in QuickBooks', { quietOk: true })
    /* nobody picked to get it: made there, not emailed, and that's how it was meant */
    if (o.email && o.who && !o.who.to) { showPop({ title: `In QuickBooks as ${doc || 'a new invoice'}`, sub: 'Nothing was emailed.' }); return true }
    if (o.email) return await emailBill(id, { first: true, who: o.who })
    if (!o.quietOk) showPop({ title: r.linked ? `Linked to ${doc || 'the invoice'} in QuickBooks` : fresh ? `In QuickBooks as ${doc || 'a new invoice'}` : 'QuickBooks is updated', sub: r.linked ? 'It was there already. Nothing was made twice.' : undefined })
    return true
  } catch (e: any) {
    const x0 = useStore.getState().money.find((x) => x.id === id)
    if (o.email && (!x0?.qb?.id || x0.qb.gone)) { notSent(id, WORDS.offline); return false }
    quiet(id, (x) => { x.qb = { ...(x.qb || {}), error: WORDS.offline } })
    showPop({ title: 'Not in QuickBooks yet', sub: WORDS.offline, tone: 'warn' })
    return false
  } finally {
    busy.delete(id)
  }
}

/* ---------------- the invoice email ---------------- */
const NOT_A_NAME = /^(the|a\/?p|a\/?r|accounts?|accounting|admin|billing|bills?|bookkeep(?:er|ing)|builders?|client|company|construction|contractor|customer|developer|estimat(?:es?|ing|or)|field|finance|foreman|front|gc|general|home|homeowner|info|invoices?|job|main|manager|office|orders?|owners?|payables?|pm|project|purchasing|receivables?|sales|secretary|site|super|superintendent|supervisor|team|tile|vendor)$/i
/** the first name of whoever has this email on the client's page: "Hello Leah,". Someone who isn't on it: "Hello," */
export function firstNameOf(c: Pick<Customer, 'contacts'> | undefined, email?: string): string | undefined {
  const e = (email || '').trim().toLowerCase()
  if (!e) return undefined
  const p = (c?.contacts || []).find((x) => [x.email, ...(x.more || []).filter((r) => r.kind === 'email').map((r) => r.value)].some((y) => (y || '').trim().toLowerCase() === e))
  const n = (p?.name || '').trim().split(/\s+/)[0]
  /* a person, not an office: never "Hello Accounting," */
  return n && /^[\p{L}'’.-]{2,}$/u.test(n) && !NOT_A_NAME.test(n) ? n : undefined
}
/** email the invoice to the client's billing people, from the address Settings → Email has for invoices (else the
 *  person sending it), copying who it says — QuickBooks' PDF attached, its Pay button in the email */
export async function emailBill(id: string, o: { reminder?: boolean; first?: boolean; who?: BillWho } = {}): Promise<boolean> {
  if (!REAL.qb) return false
  const s = useStore.getState()
  const m = s.money.find((x) => x.id === id)
  if (!m?.qb?.id) return false
  const j = s.jobs[m.jobId]
  const to = o.who ? { ...billTo(s, m.jobId), emails: [o.who.to].filter(Boolean) } : billTo(s, m.jobId)
  const doc = m.ref || (m.qb.doc ? '#' + m.qb.doc : 'invoice')
  if (!to.emails.length) {
    quiet(id, (x) => x.log.push(L('system', `Not emailed · ${to.name} has no email for invoices`)))
    toEmail(id, `${to.name} has no email for invoices`)
    showPop({ title: o.first ? `In QuickBooks as ${doc}, not emailed` : 'Not emailed', sub: `${to.name} has no email for invoices. Add one on their page (Clients → ${to.name}), then use “Email it” on the bill.`, tone: 'warn' })
    return false
  }
  const mail = s.rules.email || {}
  /* (Dec 28) in the name of whoever is signed in, also while he looks at someone else's view */
  const me = realMe(s)
  const mine = s.team.find((x) => x.key === me)
  const fromAddr = mail.invoices || REAL.email || mine?.email
  const name = PEOPLE[me]?.name || 'Cobblestone Tile'
  const cc = o.who ? o.who.cc : Array.from(new Set([...(mail.cc || []), ...(mail.ccInvoices || []), ...to.emails.slice(1)]))
  const words = billMail(s.rules, m, { project: j?.name || 'the project', first: firstNameOf(to.client, to.emails[0]), by: name, link: m.qb.link, reminder: o.reminder, words: o.who?.words })
  const r = await REAL.qb.send({
    id: m.qb.id, to: to.emails[0], cc,
    from: fromAddr ? `${mail.invoices ? 'Cobblestone Tile' : `${name} · Cobblestone Tile`} <${fromAddr}>` : undefined,
    replyTo: fromAddr ? [fromAddr] : undefined,
    subject: words.subject, html: words.html,
    file: `Invoice ${doc.replace(/^#/, '')}.pdf`,
  }).catch(() => ({ ok: false as const, why: 'offline' }))
  if (!r.ok) {
    quiet(id, (x) => x.log.push(L('system', `The email didn’t go out · ${qbWords(r)}`)))
    if (!o.reminder) toEmail(id, qbWords(r))
    showPop({ title: o.first ? `In QuickBooks as ${doc}. The email didn’t go out` : 'The email didn’t go out', sub: `${qbWords(r)}. Try “Email it” on the bill again.`, tone: 'warn' })
    return false
  }
  const list = [to.emails[0], ...cc].join(', ')
  quiet(id, (x, st) => {
    if (!x.qb) return
    x.qb.emailed = new Date().toISOString()
    x.qb.emailedTo = to.emails[0]
    x.log.push(L(me, `${o.reminder ? 'Reminder emailed' : 'Emailed'} to ${list}${r.via === 'quickbooks' ? ' (sent by QuickBooks)' : ''}`))
    /* the reminder that was waiting on someone's Today is done */
    closeTasks(st, st.tasks.filter((t) => t.id.startsWith(`remind-${id}-`) && t.state !== 'done').map((t) => t.id), 'Reminder sent')
    closeTasks(st, st.tasks.filter((t) => t.id === `mailbill-${id}` && t.state !== 'done').map((t) => t.id), 'Emailed')
  })
  showPop({ title: o.reminder ? `Reminder sent to ${to.emails[0]}` : `Invoice ${doc} sent to ${to.emails[0]}`, sub: o.first ? `It’s in QuickBooks too${m.qb.link ? ', with the Pay button in the email' : ''}.` : cc.length ? `Copied: ${cc.join(', ')}` : undefined })
  return true
}

/* ---------------- estimates ---------------- */
/** who an estimate goes to: the client's first person with an email, else the client's email */
export function estimateTo(s: Pick<Store, 'jobs' | 'clients'>, e: Estimate): string[] {
  const j = s.jobs[e.jobId]
  const c = j ? s.clients[j.clientId] : undefined
  return Array.from(new Set([c?.contacts?.find((x) => EMAIL.test(x.email || ''))?.email, c?.email].map((x) => (x || '').trim().toLowerCase()).filter((x) => EMAIL.test(x)))).slice(0, 1)
}
/** who's copied on every estimate (Settings → Email) */
export const ccEst = (): string[] => { const m = useStore.getState().rules.email || {}; return Array.from(new Set([...(m.cc || []), ...(m.ccEstimates || [])])) }
/** (Dec 25, 15:54, Jacob: "send it from QuickBooks for now") an estimate that's in QuickBooks, emailed: QuickBooks does it,
 *  the same as from there. Settings → Email says which address estimates go out from: then from that one, with its copies
 *  and QuickBooks' PDF */
export async function mailEst(id: string, to: string, o: { doc?: string; job?: string; first?: string; total?: number } = {}) {
  if (!REAL.qb) return { ok: false as const, why: 'notconnected', detail: undefined }
  const mail = useStore.getState().rules.email || {}
  const no = o.doc ? `#${o.doc}` : ''
  const cc = ccEst()
  const words = mail.estimates ? estimateMail(useStore.getState().rules, { doc: o.doc, project: o.job || 'the project', first: o.first, total: o.total, by: PEOPLE[realMe(useStore.getState())]?.name || 'Cobblestone Tile' }) : undefined
  const ours = words ? { from: `Cobblestone Tile <${mail.estimates}>`, replyTo: [mail.estimates!], subject: words.subject, html: words.html, file: `Estimate ${o.doc || ''}`.trim() + '.pdf' } : {}
  return REAL.qb.send({ id, kind: 'estimate', to, ...(cc.length ? { cc } : {}), ...ours }).catch(() => ({ ok: false as const, why: 'offline', detail: undefined }))
}
/** put the estimate in QuickBooks, line by line (one that's there is changed) and, `email`, send it to the client.
 *  `accepted`: the client said yes — it's marked accepted there, and nothing else on it is touched */
export async function pushEstimate(estId: string, o: { email?: boolean; accepted?: boolean } = {}): Promise<boolean> {
  if (!REAL.qb || !REAL.cloud) return false
  if (!view.known || !view.connected) await refreshQb()
  if (!view.connected) return false
  const s = useStore.getState()
  const e = s.estimates.find((x) => x.id === estId)
  if (!e) return false
  const note = (text: string, patch: Partial<NonNullable<Estimate['qb']>> = {}) => useStore.setState((st: any) => { const x = st.estimates.find((y: Estimate) => y.id === estId); if (!x) return; x.qb = { ...(x.qb || {}), ...patch }; x.log.push(L('system', text)) })
  if (o.accepted) {
    if (!e.qb?.id || !REAL.qb.markEstimate) return false
    const r = await REAL.qb.markEstimate(e.qb.id, false, true).catch(() => ({ ok: false as const, why: 'offline', detail: undefined }))
    note(r.ok ? 'Marked accepted in QuickBooks' : `Not marked accepted in QuickBooks · ${qbWords(r)}`)
    if (!r.ok) showPop({ title: 'It isn’t marked accepted in QuickBooks yet', sub: `${qbWords(r)}.`, tone: 'warn' })
    qbEstimatesChanged()
    return r.ok
  }
  const w = await (await import('./estwrite')).writeOwn(estId)
  if ('bad' in w) {
    note(`Not in QuickBooks yet · ${w.bad}`, { error: w.bad })
    showPop({ title: o.email ? `${e.id} is marked sent, but it didn’t go out` : 'QuickBooks didn’t take the estimate', sub: `${w.bad}.${o.email ? ' Download PDF and email it yourself this time.' : ''}`, tone: 'warn' })
    return false
  }
  const r = w.est, no = r.doc ? `#${r.doc}` : ''
  useStore.setState((st: any) => { const j = st.jobs[e.jobId]; if (j) j.qb = { ...(j.qb || {}), ids: Array.from(new Set([...(j.qb?.ids || []), r.id])) } })
  note(e.qb?.id ? 'Updated in QuickBooks' : `In QuickBooks as estimate ${no}`, { id: r.id, sync: w.sync, doc: r.doc, customerId: r.customerId, at: new Date().toISOString(), error: undefined })
  qbEstimatesChanged()
  if (!o.email) return true
  const to = estimateTo(s, e)
  const j = s.jobs[e.jobId]
  if (!to.length) {
    note('Not emailed. The client has no email')
    showPop({ title: `Estimate ${no} is in QuickBooks, not emailed`, sub: `${j?.client || 'The client'} has no email in Tile OS. Open it and press Send.`, tone: 'warn' })
    return false
  }
  const first = (j ? s.clients[j.clientId] : undefined)?.contacts?.find((x) => (x.email || '').toLowerCase() === to[0])?.name?.split(' ')[0]
  const sent = await mailEst(r.id, to[0], { doc: r.doc, job: j?.name, first, total: r.total })
  if (!sent.ok) {
    note(`The email didn’t go out · ${qbWords(sent)}`)
    showPop({ title: `Estimate ${no} is in QuickBooks. The email didn’t go out`, sub: `${qbWords(sent)}. Open it and press Send.`, tone: 'warn' })
    return false
  }
  note(`Emailed to ${to[0]}${sent.via === 'quickbooks' ? ' (sent by QuickBooks)' : ''}`, { emailed: new Date().toISOString(), emailedTo: to[0] })
  showPop({ title: `Estimate ${no} is sent`, sub: `To ${to[0]}` })
  return true
}

/* ---------------- payments ---------------- */
/** a payment recorded here goes on the invoice in QuickBooks; if it can't now, it's kept and goes again by itself */
export async function pushPayment(id: string, amount: number, how?: string, o: { quietOk?: boolean } = {}): Promise<boolean> {
  if (!REAL.qb || !(amount > 0)) return false
  const m = useStore.getState().money.find((x) => x.id === id)
  if (!m?.qb?.id || !m.qb.customerId) return false
  const r = await REAL.qb.pay({ invoiceId: m.qb.id, customerId: m.qb.customerId, amount: r2(amount), ref: how && how.length <= 21 ? how : undefined, note: `Recorded in Tile OS by ${PEOPLE[byMe()]?.name || 'the office'}${how ? ` · ${how}` : ''}` }).catch(() => ({ ok: false as const, why: 'offline' }))
  if (!r.ok) {
    quiet(id, (x) => { if (x.qb) x.qb.unsent = [...(x.qb.unsent || []), { amount: r2(amount), how, at: new Date().toISOString() }] })
    showPop({ title: 'Payment saved here, not in QuickBooks yet', sub: `${qbWords(r)}. It goes to QuickBooks by itself next time.`, tone: 'warn' })
    return false
  }
  quiet(id, (x) => {
    if (!x.qb) return
    x.qb.sent = r2((x.qb.sent || 0) + amount)
    x.qb.balance = r2(Math.max(0, (x.qb.balance ?? x.amount ?? 0) - amount))
    x.log.push(L('system', `${fmtMoney(amount, { cents: amount % 1 !== 0 })} recorded in QuickBooks too`))
  })
  if (!o.quietOk) showPop({ title: `${fmtMoney(amount, { cents: amount % 1 !== 0 })} recorded · QuickBooks too`, sub: 'The invoice there shows it paid.' })
  return true
}
/** payments that didn't reach QuickBooks: once more */
export async function retryUnsent(): Promise<void> {
  if (!REAL.qb) return
  for (const m of useStore.getState().money.filter((x) => x.qb?.id && x.qb.unsent?.length)) {
    const list = m.qb!.unsent!
    quiet(m.id, (x) => { if (x.qb) x.qb.unsent = undefined })
    for (const p of list) await pushPayment(m.id, p.amount, p.how, { quietOk: true })
  }
}

/* ---------------- what happened in QuickBooks comes here ---------------- */
let pulling = false
/** (Dec 28) its invoice was deleted (or voided) in QuickBooks: it isn't invoiced here either. It's to invoice again, on
 *  accounting's Today, with no reminders for it (it still read "Invoiced", with a button to remind the client) */
function notInvoiced(id: string, how: 'deleted' | 'voided') {
  quiet(id, (x, st) => {
    if (!x.qb) return
    const no = x.qb.doc ? `Invoice #${x.qb.doc}` : 'Its invoice'
    if (!x.qb.gone) x.log.push(L('system', `${no} was ${how} in QuickBooks. To invoice again`))
    x.qb.gone = true
    x.qb.emailed = undefined; x.qb.emailedTo = undefined
    x.state = 'todo'
    x.step = x.kind === 'progress' ? 1 : 0
    x.ref = undefined; x.date = undefined
    x.paid = undefined
    x.due = `${no} was ${how}`
    x.dueTone = 'warn'
    x.action = x.kind === 'retainage' ? 'Request release' : 'Create invoice'
    closeTasks(st, st.tasks.filter((t) => t.id.startsWith(`remind-${id}-`) && t.state !== 'done').map((t) => t.id), `${no} was ${how} in QuickBooks`)
    if (x.kind === 'deposit') setIssues(st, x.jobId, (iss) => iss.map((i) => (/deposit/i.test(i.text) ? { tone: 'warn', text: 'Deposit not invoiced' } : i)))
  })
}
/** each bill's invoice in QuickBooks: what's been paid there that isn't here yet is recorded ("Paid in QuickBooks");
 *  a payment taken off there comes off here. Returns how many bills changed. */
export async function pullQb(o: { say?: boolean } = {}): Promise<number> {
  if (!REAL.qb || pulling) return 0
  /* the ones found deleted before (Dec 28): they read "Invoiced" till now */
  useStore.getState().money.filter((m) => m.qb?.gone && m.state === 'waiting' && m.kind !== 'change').forEach((m) => notInvoiced(m.id, 'deleted'))
  const bills = useStore.getState().money.filter((m) => m.qb?.id && !m.qb.gone && m.amount).slice(-200)
  if (!bills.length) { setView({ pulled: Date.now() }); if (o.say) showPop({ title: 'Up to date with QuickBooks', sub: 'No invoices there from Tile OS yet.' }); return 0 }
  pulling = true
  try {
    const r = await REAL.qb.pull(bills.map((m) => m.qb!.id!)).catch(() => ({ ok: false as const, why: 'offline' }))
    if (!r.ok) {
      if (r.why === 'reconnect' || r.why === 'notconnected') void refreshQb()
      if (o.say) showPop({ title: 'Couldn’t check QuickBooks', sub: qbWords(r), tone: 'warn' })
      return 0
    }
    const there = new Map(r.invoices.map((x) => [x.id, x]))
    /* most of them missing at once isn't someone deleting them (another company's QuickBooks was connected, or it
       answered with nothing): nothing here is taken back for it */
    const lost = bills.filter((x) => !there.has(x.qb!.id!)).length
    const odd = lost >= 3 && lost > bills.length / 2
    let changed = 0
    const back: string[] = []
    for (const b of bills) {
      const inv = there.get(b.qb!.id!)
      const where = () => { const st = useStore.getState(); return `${b.qb?.doc ? `#${b.qb.doc}` : b.title} on ${st.jobs[b.jobId]?.name || 'a project'}` }
      if (!inv) { if (odd) continue; notInvoiced(b.id, 'deleted'); back.push(where()); changed++; continue }
      /* voided: everything on it is 0 there */
      if (inv.total === 0 && (b.amount || 0) > 0) { notInvoiced(b.id, 'voided'); back.push(where()); changed++; continue }
      const m = useStore.getState().money.find((x) => x.id === b.id)
      if (!m?.qb) continue
      /* its amount changed there (it was the same till now): the same here */
      const was = m.amount || 0
      const moved = Math.abs((m.qb.total ?? was) - was) < 0.01 && Math.abs(inv.total - was) >= 0.01
      const paidThere = r2(inv.total - inv.balance)
      const known = r2((m.qb.sent || 0) + (m.qb.fromQb || 0) + (m.qb.before || 0))
      const extra = r2(paidThere - known)
      quiet(m.id, (x, st) => {
        if (!x.qb) return
        x.qb.balance = inv.balance
        x.qb.total = inv.total
        x.qb.sync = inv.sync
        if (inv.doc && x.qb.doc !== inv.doc) { x.qb.doc = inv.doc; x.ref = `#${inv.doc.replace(/^#/, '')}` }
        if (moved) {
          x.amount = inv.total
          x.log.push(L('system', `Changed in QuickBooks: ${fmtMoney(was, { cents: was % 1 !== 0 })} is ${fmtMoney(inv.total, { cents: inv.total % 1 !== 0 })} now`))
          if (x.state === 'paid' && (x.paid || 0) < inv.total - 0.01 && extra < 0.01) { x.state = 'waiting'; x.step = x.kind === 'progress' ? 3 : 1; x.date = undefined; x.action = 'Record payment'; x.due = `${fmtMoney(inv.total - (x.paid || 0))} open` }
        }
        if (extra >= 0.01) {
          /* paid in QuickBooks: recorded here, and not sent back */
          x.qb.fromQb = r2((x.qb.fromQb || 0) + extra)
          applyPayment(st, x.id, extra, 'Paid in QuickBooks', 'system')
        } else if (extra <= -0.01) {
          /* a payment taken off in QuickBooks (deleted, or the check bounced): it comes off here */
          let off = -extra
          for (const k of ['fromQb', 'sent', 'before'] as const) { const t = Math.min(off, x.qb[k] || 0); x.qb[k] = r2((x.qb[k] || 0) - t); off = r2(off - t) }
          x.paid = r2(Math.max(0, (x.paid || 0) + extra))
          if (x.state === 'paid' && x.amount && x.paid < x.amount - 0.01) { x.state = 'waiting'; x.step = x.kind === 'progress' ? 3 : 1; x.date = undefined; x.action = 'Record payment' }
          if (x.state !== 'paid' && x.amount) x.due = `${fmtMoney(x.amount - (x.paid || 0))} open`
          x.log.push(L('system', `QuickBooks shows ${fmtMoney(-extra, { cents: extra % 1 !== 0 })} less paid. Taken off here to match`))
        }
      })
      if (Math.abs(extra) >= 0.01 || moved) changed++
    }
    setView({ pulled: Date.now() })
    /* only when it was asked for: a check that runs by itself doesn't stop anyone (what changed is on the bill, and an
       invoice deleted there is back on accounting's Today) */
    if (o.say) {
      if (back.length) showPop({ title: back.length === 1 ? 'An invoice was taken out of QuickBooks' : `${back.length} invoices were taken out of QuickBooks`, sub: `${back.slice(0, 3).join(', ')}. To invoice again.`, tone: 'warn' })
      else if (changed) showPop({ title: changed === 1 ? 'A payment came in from QuickBooks' : `${changed} payments came in from QuickBooks`, sub: 'They’re on the bills here now.' })
      else showPop({ title: 'Up to date with QuickBooks', sub: 'Nothing new paid there.' })
    }
    return changed
  } finally {
    pulling = false
  }
}

/* ---------------- invoice reminders (Settings → Automations) ---------------- */
/** an unpaid invoice that went out — or was last reminded — that many days ago lands on accounting's Today (the admin's,
 *  with nobody in accounting), ready to send with one click. One per bill and email, whoever's app sees it first. */
export function remindLate() {
  const s = useStore.getState()
  if ((s.rules.autoOff || []).includes('inv-remind')) return
  const days = Math.max(1, s.rules.reminderDays || 3)
  const books = s.team.find((m) => m.role === 'accounting' && m.status !== 'off')
  /* whoever the admin picked for it (Settings → Automations), else whoever does the books */
  const picked = s.rules.autoWho?.['inv-remind']
  const pickedRole = picked ? s.team.find((m) => m.key === picked)?.role : undefined
  const owner = picked || (books?.key as PersonKey) || meOf('owner')
  const add = s.money.filter((m) => m.state !== 'paid' && m.qb?.id && !m.qb.gone && m.qb.emailed && (m.qb.balance ?? 1) > 0.005 && Date.now() - Date.parse(m.qb.emailed) >= days * 86_400_000)
    .filter((m) => !s.tasks.some((t) => t.id === `remind-${m.id}-${m.qb!.emailed!.slice(0, 10)}`))
  if (!add.length) return
  useStore.setState((st: any) => {
    for (const m of add) {
      const j = st.jobs[m.jobId]
      const open = (m.amount || 0) - (m.paid || 0)
      newTask(st, { id: `remind-${m.id}-${m.qb!.emailed!.slice(0, 10)}`, jobId: m.jobId, title: `Remind ${billTo(st, m.jobId).name} · invoice ${m.ref || ''} has ${fmtMoney(open)} open`, type: 'Money', owner, for: [pickedRole || (books ? 'accounting' : 'owner')] as any, state: 'now', due: 'Today', tone: 'warn', where: `${j?.name || ''} · ${m.title}`, action: { label: 'Remind', kind: 'money:' + m.id } })
    }
  })
}

/* ---------------- keeping in step while the app is open ---------------- */
let timer: ReturnType<typeof setInterval> | null = null
let onVis: (() => void) | null = null
const seesMoney = () => ['owner', 'pm', 'accounting'].includes(useStore.getState().role)
/** payments that didn't reach QuickBooks go again, then what's been paid there comes here */
export async function syncQb(o: { say?: boolean } = {}) {
  if (!REAL.qb) return
  if (!view.connected) { await refreshQb(); if (!view.connected) return }
  await retryUnsent()
  await pullQb(o)
  await lookForInvoices(!!o.say)
  remindLate()
}
/** the real app, once it's open: where QuickBooks stands, then a look every 10 minutes (and when the app comes back
 *  into view) — by whoever can see the money */
export async function startQbSync() {
  stopQbSync()
  if (!REAL.qb || typeof document === 'undefined') return
  await refreshQb()
  /* (Dec 9) and each project's scope of work from its estimate there, by itself */
  if (view.connected) startAutoScopes()
  /* (Dec 31) an installer's PO that didn't get in goes again by itself: when it's opened, every ten minutes, and the moment the app is back in
     view (sent from a phone, his WhatsApp opens over it and the phone cuts it off) */
  const pos = (now?: boolean) => {
    if (!view.connected) return
    /* (his bills after his POs: each bill is on its PO there) */
    void import('./qbpo').then((m) => m.retryPOs({ now })).catch(() => undefined).then(() => import('./qbbill')).then((m) => m.syncBills({ now })).catch(() => undefined)
  }
  const tick = () => { if (document.visibilityState !== 'visible') return; pos(); if (seesMoney() && view.connected) void syncQb() }
  tick()
  timer = setInterval(tick, 10 * 60_000)
  onVis = () => { if (document.visibilityState !== 'visible') return; pos(true); if (seesMoney() && Date.now() - (view.pulled || 0) > 3 * 60_000) void syncQb() }
  document.addEventListener('visibilitychange', onVis)
}
export function stopQbSync() {
  stopAutoScopes()
  if (timer) clearInterval(timer)
  timer = null
  if (onVis && typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis)
  onVis = null
}

/* ---------------- connecting ---------------- */
/** the admin connects: off to Intuit to say yes, back on Settings → Connections */
export async function connectQb(): Promise<void> {
  if (!REAL.qb) return
  const r = await REAL.qb.connect().catch(() => ({ ok: false as const, why: 'offline' }))
  if (!r.ok) { showPop({ title: 'Couldn’t start connecting', sub: r.why === 'denied' ? 'Only the admin connects QuickBooks.' : qbWords(r), tone: 'warn' }); return }
  window.location.href = r.url
}
/** (Dec 9) only a QuickBooks admin can connect it: a link for the company's QuickBooks admin, who opens it, signs in
 *  to QuickBooks with their own login, picks the company and clicks Connect. Two days, once. The link, or null (said why) */
export async function qbAdminLink(): Promise<{ url: string; until?: string } | null> {
  if (!REAL.qb) return null
  const r = await REAL.qb.connect({ link: true }).catch(() => ({ ok: false as const, why: 'offline' }))
  if (!r.ok) { showPop({ title: 'Couldn’t make the link', sub: r.why === 'denied' ? 'Only the admin makes it.' : qbWords(r), tone: 'warn' }); return null }
  setView({ link: r.url, linkUntil: r.until })
  return { url: r.url, until: r.until }
}
/** what the link says, for WhatsApp or a text */
export const qbLinkWords = (url: string) => `Hi, can you connect our QuickBooks to Tile OS? Open this link, sign in with your QuickBooks login, pick Cobblestone and click Connect. It takes a minute and works for 2 days:\n${url}`
export async function disconnectQb(): Promise<void> {
  if (!REAL.qb) return
  const r = await REAL.qb.disconnect().catch(() => ({ ok: false, why: 'offline' }))
  if (!r.ok) { showPop({ title: 'Couldn’t disconnect', sub: r.why === 'denied' ? 'Only the admin can.' : qbWords({ why: r.why || 'error' }), tone: 'warn' }); return }
  await refreshQb()
  showPop({ title: 'QuickBooks disconnected', sub: 'Nothing more goes there until it’s connected again. The invoices already there stay.' })
}
/** back from Intuit (the address says how it went): say so */
export function qbArrived(how: string) {
  const say: Record<string, { title: string; sub: string; tone?: 'warn' }> = {
    'qb-ok': { title: 'QuickBooks is connected', sub: 'Every invoice made here goes there now, and payments made there come back.' },
    'qb-no': { title: 'QuickBooks wasn’t connected', sub: 'The connection was cancelled on the QuickBooks page. Try again when you’re ready.', tone: 'warn' },
    'qb-expired': { title: 'That took too long', sub: 'The QuickBooks page waits 15 minutes. Click Connect QuickBooks again.', tone: 'warn' },
    'qb-fail': { title: 'QuickBooks didn’t connect', sub: 'Usually the keys in Lovable don’t match the app on developer.intuit.com, or its Redirect URL is missing. Check both, then try again.', tone: 'warn' },
  }
  const p = say[how]
  if (p) setTimeout(() => showPop(p), 400)
  void refreshQb().then(() => { if (how === 'qb-ok') void syncQb() })
}
