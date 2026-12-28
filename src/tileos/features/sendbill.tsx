/* (Dec 28, 17:00) An invoice went to a client from a button that read "It's invoiced in QuickBooks": it made a new one and
 * emailed it (Jacob: "was it triggered by you?… It's very important for me to know"). From now on every invoice and
 * reminder that goes to a client goes through this one small window: how much, who gets it, who's copied. Nothing goes out
 * before Send is pressed here. Already in QuickBooks: the invoice that's there is picked and linked, nothing is sent */
import * as React from 'react'
import { X } from 'lucide-react'
import { useStore, addHist, closeTasks, meOf, setIssues, type Store } from '@/tileos/store'
import { REAL, awayFromMe, realMe } from '@/tileos/lib/save'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button, TextInput } from '@/tileos/components/ui/core'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { showPop } from '@/tileos/lib/pop'
import { NOW } from '@/tileos/lib/today'
import { fmtMoney, PEOPLE } from '@/tileos/data/model'
import type { MoneyItem } from '@/tileos/data/work'
import type { QbSaleInv } from '@/lib/quickbooks'
import { advanceBill, createInvoice, requestRetainage } from './flows'
import { billTo, emailBill, firstNameOf, qbLive, syncQb } from './qbsync'
import { MailPreview, WordsFields } from './mailwords'
import { billKey, billMail } from './mailmake'
import { fillKnown, mailOf, strayFills, wordsOf, type FillValues, type MailWords } from '@/tileos/lib/mailwords'
import { useSales, loadSales, readSales } from './reportsales'
import { customerOf, custPath, qbPlace } from './qbwho'

/** send: make it and email it · there: it's in QuickBooks already · again: the same one once more · remind: a reminder */
export type BillWay = 'send' | 'there' | 'again' | 'remind'
const cash = (n: number) => fmtMoney(n, { cents: Math.abs(n * 100 - Math.round(n) * 100) >= 0.5 })
const day = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return isNaN(+d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }) }
const same = (a: number, b: number) => Math.abs(a - b) < 1
const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** the job's own invoices in QuickBooks that aren't on another bill here: the same amount first, then the newest */
function invoicesOf(s: Store, m: MoneyItem, all: QbSaleInv[]): QbSaleInv[] {
  const j = s.jobs[m.jobId]
  if (!j) return []
  const c = customerOf(s, m.jobId), name = key(j.name)
  const used = new Set(s.money.filter((x) => x.id !== m.id && x.qb?.id && !x.qb.gone).map((x) => x.qb!.id!))
  const mine = (i: QbSaleInv) => (!!c.id && i.customerId === c.id) || (name.length > 3 && key(i.customer).includes(name)) || (!!c.under?.id && i.customerId === c.under.id && same(i.total, m.amount || 0))
  return all.filter((i) => !used.has(i.id) && mine(i)).sort((a, b) => Number(same(b.total, m.amount || 0)) - Number(same(a.total, m.amount || 0)) || b.date.localeCompare(a.date))
}
/** it's in QuickBooks already: this bill is that invoice from now on. Nothing is made there, and nothing is sent */
function linkBill(id: string, inv: QbSaleInv) {
  const doc = inv.doc ? `#${inv.doc}` : ''
  useStore.getState().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m) return
    const who = realMe(s as Store), paid = inv.balance <= 0.005
    m.amount = inv.total
    m.ref = doc || m.ref
    m.step = paid ? 99 : m.kind === 'progress' ? 2 : 1
    m.state = paid ? 'paid' : 'waiting'
    if (paid) { m.paid = inv.total; m.date = NOW } else m.due = `Invoiced ${day(inv.date)}`.trim()
    m.dueTone = undefined
    m.action = 'Record payment'
    m.qb = { id: inv.id, doc: inv.doc, customerId: inv.customerId, total: inv.total, balance: inv.balance, linked: true, sent: 0, fromQb: 0, before: m.paid || 0, at: new Date().toISOString() }
    m.log.push({ date: NOW, who, text: `Linked to invoice ${doc} in QuickBooks. Nothing was sent`.replace('  ', ' ') })
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'money:' + id).map((t) => t.id), 'Invoiced in QuickBooks')
    if (m.kind === 'deposit') setIssues(s, m.jobId, (iss) => iss.filter((i) => !(paid && /deposit/i.test(i.text))).map((i) => (/deposit/i.test(i.text) ? { tone: 'warn', text: `Deposit invoiced ${doc} · not paid` } : i)))
    addHist(s, m.jobId, { who, kind: 'money', title: `${m.title} · invoice ${doc} in QuickBooks`.replace('  ', ' '), detail: fmtMoney(inv.total) })
  }, undefined, { undo: false })
  showPop({ title: `Linked to invoice ${doc}`.trim(), sub: 'Nothing was sent to the client.' })
  void syncQb()
}

const MAIL = /^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]+$/
/** emails, each with its ×, and one more typed in: Enter, a comma or leaving the box puts it on */
function Mails({ list, onChange, one, label }: { list: string[]; onChange: (l: string[]) => void; /** just one: To */ one?: boolean; label: string }) {
  const [on, setOn] = React.useState(false)
  const [v, setV] = React.useState('')
  const [bad, setBad] = React.useState(false)
  const put = () => {
    const l = v.toLowerCase().split(/[\s,;]+/).filter(Boolean)
    if (!l.length) { setOn(false); setBad(false); return }
    if (l.some((x) => !MAIL.test(x))) { setBad(true); return }
    onChange(one ? l.slice(0, 1) : Array.from(new Set([...list, ...l])))
    setV(''); setBad(false); setOn(false)
  }
  const add = on || (one && !list.length)
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1.5" data-bill-mails={label}>
      {list.map((x) => (
        <span key={x} className="flex min-w-0 items-start gap-2">
          <span className="min-w-0 flex-1 break-words text-ink">{x}</span>
          <button type="button" aria-label={`Remove ${x}`} onClick={() => onChange(list.filter((y) => y !== x))} className="-my-1 -mr-2 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-faint hover:bg-wash hover:text-ink"><X className="h-4 w-4" /></button>
        </span>
      ))}
      {add ? (
        <TextInput autoFocus={on} type="email" inputMode="email" autoCapitalize="none" value={v} placeholder="name@company.com" aria-label={`${label}: add an email`} aria-invalid={bad || undefined}
          onChange={(e) => { setV(e.target.value); setBad(false) }} onBlur={put} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); put() } }} className={cn('h-10', bad && '!border-bad-500')} data-bill-mail-in={label} />
      ) : (!one && <button type="button" onClick={() => setOn(true)} className="self-start font-semibold text-brand-700 hover:underline" data-bill-mail-add={label}>Add someone</button>)}
    </span>
  )
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex gap-4 border-t border-line-2 py-2.5 text-[0.9375rem] leading-snug first:border-t-0"><span className="w-16 shrink-0 text-muted">{label}</span>{children}</div>
}

/** the job it goes on in QuickBooks ("Trifecta Builders › 49 Blue River"), made there when it isn't yet. Another one can be
 *  picked: it stays with the project, for its estimates and next invoices too */
function JobRow({ jobId }: { jobId: string }) {
  const s = useStore()
  const sales = useSales((x) => x.sales)
  const [on, setOn] = React.useState(false)
  const p = qbPlace(s, jobId)
  const opts = React.useMemo(() => {
    if (!on || !sales) return []
    const over = new Set(sales.customers.map((c) => c.parentId).filter(Boolean))
    /* the jobs first (a builder over others isn't where a job is billed) */
    return sales.customers.map((c) => ({ key: c.id, label: custPath(c.id, sales.customers), top: over.has(c.id) })).sort((a, b) => Number(a.top) - Number(b.top) || a.label.localeCompare(b.label))
  }, [on, sales])
  return (
    <Row label="Job">
      <span className="min-w-0 flex-1" data-bill-job={p.id || ''}>
        {on
          ? <SearchSelect label="Its job in QuickBooks" value={p.id || ''} options={opts} search autoOpen width={340} searchPlaceholder="Builder or address" onChange={(id) => { setOn(false); if (id) s.commit((st) => { const j = st.jobs[jobId]; if (j) j.qb = { ...(j.qb || {}), contract: id } }, undefined, { undo: false }) }} />
          : <><span className="block break-words text-ink">{p.path.split(' › ').pop()}</span>{p.path.includes(' › ') && <span className="block break-words text-[0.8125rem] text-muted">{p.path.split(' › ').slice(0, -1).join(' › ')}</span>}</>}
        {!on && p.fresh && <span className="mt-0.5 block text-[0.8125rem] font-medium text-warn-700" data-bill-job-new>{p.fresh === 'both' ? 'Not in QuickBooks yet. The builder and the job are made with it.' : 'Not in QuickBooks yet. The job is made with it.'}</span>}
      </span>
      {!on && !!sales && <button type="button" onClick={() => setOn(true)} className="-my-1 min-h-8 shrink-0 self-start font-semibold text-brand-700 hover:underline" data-bill-job-change>Change</button>}
    </Row>
  )
}

export function SendBillModal({ id, way: asked = 'send', level }: { id: string; way?: BillWay; level: number }) {
  const s = useStore()
  const m = s.money.find((x) => x.id === id)
  const sales = useSales((x) => x.sales)
  const [way, setWay] = React.useState<BillWay>(asked)
  const [pick, setPick] = React.useState('')
  const [no, setNo] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  /* what's in QuickBooks this minute: one made there just now counts */
  const live = qbLive()
  const [read, setRead] = React.useState(!live)
  const [to, setTo] = React.useState<string[]>([])
  const [cc, setCc] = React.useState<string[]>([])
  const [knows, setKnows] = React.useState(!live && way === 'send')
  /* the email itself: looked at, and its words changed for this one */
  const [see, setSee] = React.useState(false)
  const [words, setWords] = React.useState<MailWords | null>(null)
  const [edit, setEdit] = React.useState(false)
  React.useEffect(() => {
    if (!live) return
    void loadSales()
    /* a slow QuickBooks doesn't hold it up for long */
    const x = setTimeout(() => setRead(true), 8000)
    void readSales().finally(() => { clearTimeout(x); setRead(true) })
    return () => clearTimeout(x)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  /* who gets it: the way it last went from here, else the way QuickBooks has it (Hudy sets who's copied there), else the
     email on the client's page. Our own copies (Settings, Email) come with it */
  const mail = s.rules.email || {}
  const ours = Array.from(new Set([...(mail.cc || []), ...(mail.ccInvoices || [])].map((x) => x.trim().toLowerCase()))).filter(Boolean)
  const client = m ? billTo(s, m.jobId) : undefined
  React.useEffect(() => {
    if (!m || !client || knows) return
    let on = true
    const use = (a: string[], b: string[]) => { if (!on) return; const first = a.slice(0, 1); setTo(first); setCc(Array.from(new Set([...a.slice(1), ...b, ...ours])).filter((x) => x !== first[0])); setKnows(true) }
    const saved = client.client?.billMail
    const plain = () => use(saved?.to ? [saved.to] : client.emails, saved?.to ? saved.cc : [])
    if (saved?.to || !REAL.qb?.mails || !live) { plain(); return }
    const c = customerOf(s, m.jobId)
    const x = setTimeout(plain, 9000)
    void REAL.qb.mails({ ids: [c.id, c.under?.id, client.client?.qbId].filter((y): y is string => !!y), builder: c.under?.name || client.name }).then((r) => { clearTimeout(x); if (r.ok && r.to.length) use(r.to, r.cc); else plain() }).catch(() => { clearTimeout(x); plain() })
    return () => { on = false; clearTimeout(x) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!m || !client) return null
  const j = s.jobs[m.jobId]
  const amount = m.amount || 0, open = Math.max(0, Math.round((amount - (m.paid || 0)) * 100) / 100)
  const there = sales ? invoicesOf(s, m, sales.invoices) : []
  const twin = there.find((i) => same(i.total, amount))
  const what = `${j?.name || 'The project'} · ${m.title}`
  /* the number QuickBooks gives it: the next one after the last there (a guess, till it's made) */
  const lastNo = sales ? Math.max(0, ...sales.invoices.map((i) => (/^\d{1,7}$/.test(i.doc || '') ? Number(i.doc) : 0))) : 0
  const nextNo = m.ref || (m.qb?.doc && !m.qb.gone ? `#${m.qb.doc}` : '') || (lastNo ? `#${lastNo + 1}` : '')
  const by = PEOPLE[realMe(s)]?.name || 'Cobblestone Tile'
  const first = firstNameOf(client.client, to[0])
  const key2 = way === 'remind' ? ('remind' as const) : billKey(m)
  const email = billMail(s.rules, { ...m, ref: nextNo }, { project: j?.name || 'the project', first, by, link: '#', reminder: way === 'remind', words: words || undefined })
  const send = () => {
    const who = { to: to[0] || '', cc: to[0] ? cc.filter((x) => x !== to[0]) : [], ...(words ? { words } : {}) }
    /* the same people next time, for this client */
    if (who.to && client.clientId && s.clients[client.clientId]) s.commit((st) => { const c = st.clients[client.clientId!]; if (c) c.billMail = { to: who.to, cc: who.cc.filter((x) => !ours.includes(x)) } }, undefined, { undo: false })
    useStore.getState().close()
    if (way === 'remind') void emailBill(id, { reminder: true, who })
    else if (way === 'again') void emailBill(id, { who })
    else if (m.kind === 'progress') advanceBill(id, who)
    else if (m.kind === 'retainage') requestRetainage(id, who)
    else createInvoice(id, who)
  }
  const use = (i: QbSaleInv) => { if (busy) return; setBusy(true); s.close(); linkBill(id, i) }
  /* ---- it's there already: which one ---- */
  if (way === 'there') {
    const typed = no.replace(/\D/g, '')
    const list = (typed && sales ? sales.invoices.filter((i) => (i.doc || '').includes(typed)).sort((a, b) => b.date.localeCompare(a.date)) : there).slice(0, 8)
    const on = list.find((i) => i.id === pick) || (list.length === 1 || (list[0] && same(list[0].total, amount)) ? list[0] : undefined)
    return (
      <Modal level={level} size="sm" onClose={s.close} title="Which invoice is it?" inlineClose fit footer={
        <div className="flex w-full justify-end gap-2 max-sm:[&>*]:flex-1"><Button onClick={s.close}>Cancel</Button><Button variant="primary" disabled={!on || busy} onClick={() => on && use(on)} data-bill-link>{on?.doc ? `Use #${on.doc}` : 'Use this one'}</Button></div>
      }>
        <div className="flex flex-col gap-4 pb-1" data-bill-there={id}>
          <p className="m-0 text-[0.9375rem] leading-snug text-ink-2">{what}. It gets linked. Nothing is sent to the client.</p>
          <TextInput value={no} onChange={(e) => { setNo(e.target.value); setPick('') }} inputMode="numeric" placeholder="Invoice number" aria-label="Invoice number" data-bill-no />
          {list.length > 0 ? (
            <div className="overflow-hidden rounded-[0.875rem] border border-line" role="radiogroup" aria-label="Invoices in QuickBooks">
              {list.map((i) => (
                <button key={i.id} type="button" role="radio" aria-checked={on?.id === i.id} onClick={() => setPick(i.id)} className={cn('flex w-full items-center gap-3 border-t border-line-2 px-4 py-3 text-left first:border-t-0', on?.id === i.id ? 'bg-brand-50/60' : 'hover:bg-wash')} data-bill-inv={i.doc || i.id}>
                  <span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', on?.id === i.id ? 'border-brand-600' : 'border-[#cfc8bc]')}>{on?.id === i.id && <span className="h-2.5 w-2.5 rounded-full bg-brand-600" />}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">{i.doc ? `#${i.doc}` : 'No number'}</span><span className="block break-words text-[0.8125rem] text-muted">{[i.customer.split(':').pop(), day(i.date)].filter(Boolean).join(' · ')}</span></span>
                  <span className="shrink-0 text-right"><span className="block text-[0.9375rem] font-semibold tnum text-ink">{cash(i.total)}</span><span className={cn('block text-[0.8125rem]', i.balance > 0.005 ? 'text-muted' : 'text-ok-700')}>{i.balance > 0.005 ? 'Not paid' : 'Paid'}</span></span>
                </button>
              ))}
            </div>
          ) : <p className="m-0 text-[0.9375rem] text-muted" data-bill-none>{!read ? 'Looking in QuickBooks' : typed ? 'No invoice with that number in QuickBooks.' : `No invoice for ${j?.name || 'this job'} in QuickBooks yet. Type its number to find it.`}</p>}
        </div>
      </Modal>
    )
  }
  /* ---- it goes out ---- */
  const mails = live && to.length > 0
  const ready = way === 'send' ? !live || (read && knows) : mails && knows
  const title = way === 'remind' ? 'Send a reminder?' : way === 'again' ? (m.qb?.emailed ? 'Email this invoice again?' : 'Email this invoice?') : live ? (mails ? 'Send this invoice?' : 'Make this invoice?') : REAL.cloud ? 'Mark it as invoiced?' : 'Send this invoice?'
  const yes = way === 'remind' ? 'Send reminder' : way === 'again' ? 'Send' : live ? (mails ? 'Send' : 'Make it in QuickBooks') : REAL.cloud ? 'Mark as invoiced' : 'Send'
  /* the email, the way they get it */
  if (see) {
    const fills = mailOf(key2).fills
    const v: FillValues = { 'first name': first, project: j?.name, amount: cash(open), bill: m.title, 'my name': by }
    const start = () => { const w = wordsOf(s.rules, key2); setWords({ subject: fillKnown(w.subject, v), body: fillKnown(w.body, v) }); setEdit(true) }
    const bad = !!words && (!words.subject.trim() || !words.body.trim() || strayFills(`${words.subject}\n${words.body}`, fills).length > 0)
    return (
      <Modal level={level} size="md" onClose={s.close} title="The email" inlineClose footer={
        <div className="flex w-full items-center justify-end gap-2">
          {!edit && <button type="button" onClick={start} className="mr-auto min-h-9 text-[0.9375rem] font-semibold text-brand-700 hover:underline" data-bill-words>Change the words</button>}
          <Button className="max-sm:flex-1" disabled={bad} variant="primary" onClick={() => { setSee(false); setEdit(false) }} data-bill-seen>Done</Button>
        </div>
      }>
        <div className="flex flex-col gap-5 pb-1" data-bill-email>
          {edit && words && <><WordsFields words={words} onChange={setWords} fills={['invoice number']} /><p className="m-0 -mt-1 text-[0.875rem] leading-snug text-muted">Only for this one. What it usually says is in Settings, Email.</p></>}
          <MailPreview subject={email.subject} html={email.html} />
        </div>
      </Modal>
    )
  }
  return (
    <Modal level={level} size="sm" onClose={s.close} title={title} inlineClose fit footer={
      <div className="flex w-full flex-wrap items-center justify-end gap-2">
        {way === 'send' && live && <button type="button" onClick={() => setWay('there')} className="mr-auto min-h-9 text-[0.9375rem] font-semibold text-brand-700 hover:underline max-sm:w-full max-sm:text-center" data-bill-already>Already in QuickBooks</button>}
        <Button className="max-sm:flex-1" onClick={s.close} data-bill-no-send>Cancel</Button>
        <Button className="max-sm:flex-1" variant="primary" disabled={!ready} onClick={send} data-bill-send>{live && !(read && knows) ? 'Checking QuickBooks' : yes}</Button>
      </div>
    }>
      <div className="flex flex-col gap-4 pb-1" data-bill-ask={id}>
        <div>
          <div className="font-display text-[1.75rem] font-bold leading-tight tracking-[-0.02em] tnum text-ink" data-bill-amount>{cash(way === 'send' ? amount : open)}</div>
          <div className="mt-0.5 text-[0.9375rem] text-ink-2">{what}</div>
        </div>
        {live && (
          <div className="rounded-[0.875rem] border border-line px-4 py-1" data-bill-who>
            {way === 'send' && <JobRow jobId={m.jobId} />}
            {knows ? <><Row label="To"><Mails label="To" one list={to} onChange={setTo} /></Row><Row label="Copies"><Mails label="Copies" list={cc} onChange={setCc} /></Row>{to.length > 0 && <Row label="Email"><span className="min-w-0 flex-1 break-words text-ink" data-bill-subject>{email.subject}</span><button type="button" onClick={() => setSee(true)} className="-my-1 min-h-8 shrink-0 self-start font-semibold text-brand-700 hover:underline" data-bill-see>See it</button></Row>}</> : <div className="py-2.5 text-[0.9375rem] text-muted">Looking up who gets it</div>}
          </div>
        )}
        {way === 'send' && twin && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[0.875rem] bg-warn-50 px-4 py-3 text-[0.9375rem] leading-snug text-ink" data-bill-twin={twin.doc || twin.id}>
            <span className="min-w-0 flex-1">{twin.doc ? `Invoice #${twin.doc}` : 'An invoice'} for {cash(twin.total)} is already in QuickBooks, from {day(twin.date)}.</span>
            <Button onClick={() => use(twin)} data-bill-use-twin>Use that one</Button>
          </div>
        )}
        <p className="m-0 text-[0.875rem] leading-snug text-muted" data-bill-says>
          {way === 'remind' ? 'The invoice goes out again, with what’s still open.' : way === 'again' ? 'The same invoice, with its PDF and the Pay button.' : live ? (mails ? 'It’s made in QuickBooks and emailed right away. The same people get the next one.' : 'It’s made in QuickBooks. Nothing is emailed.') : REAL.cloud ? 'QuickBooks isn’t connected, so nothing is sent.' : 'It’s made in QuickBooks and emailed right away.'}
          {awayFromMe(s) && live && ` You’re looking at ${PEOPLE[meOf(s.role)]?.short || 'someone else'}’s view. It goes out in your name.`}
        </p>
      </div>
    </Modal>
  )
}
