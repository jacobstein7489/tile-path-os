/* (Dec 28, Jacob: "bill customer 20% doesn't say who or what") One bill's window: a deposit, a progress bill, the final,
 * retainage, a change order, the client's PO. On the green: the project, how much, where it stands, and the one or two
 * things to do next. Under it who it's for, its invoice, its estimate and how much of the job is billed; then what's in it
 * (a progress bill) and what happened to it. QuickBooks speaks up only when something isn't right there */
import * as React from 'react'
import { Banknote, BellRing, Check, ExternalLink, Mail, PencilLine, Plus, Receipt, Send } from 'lucide-react'
import { useStore, meOf, L } from '@/tileos/store'
import { Button, Field, TextInput } from '@/tileos/components/ui/core'
import { MenuItem, Modal, Pop } from '@/tileos/components/ui/overlay'
import { REAL } from '@/tileos/lib/save'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney, PEOPLE } from '@/tileos/data/model'
import { MONEY_KIND_LABEL, type MoneyItem } from '@/tileos/data/work'
import { jobMoney } from './job/money-tab'
import { recordPayment, sendReminder, addToBill, advanceBill, custPOReceived, changeBill, billReady } from './flows'
import { useQb, pushBill, retryUnsent, invoicedYet, qbLive } from './qbsync'
import { qbScreen } from './qbui'
import { useQbEstimates, qbOfJob, qbCat } from './qbestlist'
import { estAmount } from '@/tileos/data/estimates'
import { Notes } from './notes'
import { remindTask } from './mytasks'
import { remindStep } from './stepwin'
import { isGettingReady, stepsFor } from './steps'
import { WinHead, WinRow, WinTile, WIN_CAP, WIN_SEP } from './winhead'

const cash = (n: number) => fmtMoney(n, { cents: Math.abs(n * 100 - Math.round(n) * 100) >= 0.5 })
const openOn = (m: MoneyItem) => (m.amount ? Math.max(0, Math.round((m.amount - (m.paid || 0)) * 100) / 100) : 0)

/** where a bill stands, in a few plain words */
export function billStands(m: MoneyItem, pm = 'the PM'): string {
  if (m.kind === 'custpo') return m.state === 'paid' ? `Received${m.date ? ` ${m.date}` : ''}` : 'Not received yet'
  if (m.state === 'paid') return m.date ? `Paid ${m.date}` : 'Paid'
  if (m.step < 0) return m.due || 'Later'
  if (m.kind === 'change') return m.step === 0 ? 'Approved, not billed yet' : 'On the next bill'
  if (m.kind === 'retainage' && m.step === 0) return 'Held until the end'
  if (m.kind === 'progress' && m.step === 1) return `Waiting for ${pm} to OK it`
  if (m.step === 0) return 'Not sent yet'
  if (m.paid) return `${cash(m.paid)} paid, ${cash(openOn(m))} still open`
  if (m.kind === 'progress' && m.step === 2) return 'Sent. The GC has to approve it'
  return /^Due /.test(m.due || '') ? `Not paid yet. ${m.due}` : 'Sent, not paid yet'
}

/** what isn't right with it in QuickBooks, and the one tap that fixes it */
function useQbTrouble(m?: MoneyItem): { text: string; action?: { label: string; onClick: () => void; attr?: string } } | undefined {
  const s = useStore()
  const qb = useQb()
  const [busy, setBusy] = React.useState(false)
  if (!m || !REAL.qb || !REAL.cloud || !qb.known || m.kind === 'custpo' || m.kind === 'change' || !m.amount || !invoicedYet(m)) return undefined
  const act = (label: string, f: () => Promise<unknown>, attr = 'data-qb-push') => ({ label: busy ? 'Sending' : label, attr, onClick: () => { if (busy) return; setBusy(true); void f().finally(() => setBusy(false)) } })
  if (!qb.connected) return { text: 'QuickBooks isn’t connected, so this bill isn’t there.', ...(REAL.admin ? { action: { label: 'Connect it', onClick: () => s.go({ page: 'settings', id: 'qb', tab: 'connections' }) } } : {}) }
  const k = m.qb
  if (!k?.id || k.gone) {
    const failed = !!k?.error && !k.gone
    return { text: k?.gone ? 'It was deleted in QuickBooks.' : failed ? `It’s not in QuickBooks yet. ${k!.error}` : 'It’s not in QuickBooks.', action: act(failed ? 'Try again' : k?.gone ? 'Put it back' : 'Put it in QuickBooks', () => pushBill(m.id, { findFirst: !failed && !k?.gone })) }
  }
  if (k.total !== undefined && Math.abs(k.total - m.amount) >= 0.01) return { text: `QuickBooks has ${cash(k.total)} on it.`, action: act(`Make it ${cash(m.amount)} there`, () => pushBill(m.id)) }
  const unsent = (k.unsent || []).reduce((n, p) => n + p.amount, 0)
  if (unsent > 0) return { text: `${cash(unsent)} paid here isn’t in QuickBooks yet.`, action: act('Send it now', retryUnsent, 'data-qb-pay') }
  return undefined
}

export function MoneyModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const m = s.money.find((x) => x.id === id)
  const qb = useQb()
  const trouble = useQbTrouble(m)
  const [editing, setEditing] = React.useState(false)
  const qbe = useQbEstimates()
  if (!m) return null
  const job = s.jobs[m.jobId]
  const me = meOf(s.role)
  const boss = s.role === 'owner' || s.role === 'pm'
  const pm = job?.pm && PEOPLE[job.pm] ? (job.pm === me ? 'you' : PEOPLE[job.pm]!.short) : 'the PM'
  const open = openOn(m)
  const paid = m.state === 'paid'
  const jm = job ? jobMoney(job) : undefined
  /* its estimate: the one in QuickBooks, else the one made here */
  const qbs = job && qbe.state === 'ok' ? qbOfJob(job, qbe.list).filter((e) => qbCat(e) === 'approved') : []
  const mine = s.estimates.find((e) => e.jobId === m.jobId && e.status === 'approved')
  const est = qbs.length ? { label: qbs.map((e) => (e.doc ? `#${e.doc}` : 'No number')).join(', '), sum: qbs.reduce((n, e) => n + e.total, 0), open: () => s.open({ t: 'qbest', id: qbs[0].id, ids: qbs.map((x) => x.id) }) }
    : mine ? { label: mine.id, sum: estAmount(mine) || 0, open: () => s.open({ t: 'estimate', id: mine.id }) } : undefined
  const there = !!m.qb?.id && !m.qb.gone
  const live = qbLive()
  const send = (way?: 'there' | 'again' | 'remind') => s.open({ t: 'sendbill', id: m.id, ...(way ? { way } : {}) })

  /* (Dec 28, Jacob: "everybody's tasks as if they see it") on someone else's list: Remind them, last */
  const task = s.tasks.find((x) => x.state === 'now' && x.action?.kind === `money:${m.id}`)
  const step = m.kind === 'deposit' && job && isGettingReady(job) ? stepsFor(s, job).find((v) => v.key === 'deposit') : undefined
  const holder = task?.owner || (step && ['now', 'bad'].includes(step.state) ? step.owner : undefined)
  const remind = boss && !paid && holder && holder !== me && PEOPLE[holder] ? { who: holder, onRemind: () => { if (task) remindTask(task); else if (step && job) remindStep(job, step); s.closeLevel(level) } } : undefined

  /* what can be done now: the main one first */
  const pay = <PayPop m={m} open={open} />
  let actions: React.ReactNode = null
  if (paid || editing) actions = null
  else if (m.kind === 'custpo') actions = <WinTile main icon={<Check />} onClick={() => custPOReceived(m.id)} data-bill-po-in>It came</WinTile>
  else if (m.kind === 'change') actions = m.step === 0 ? <WinTile main icon={<Plus />} onClick={() => addToBill(m.id)} data-bill-add>Put it on the next bill</WinTile> : m.step < 0 ? <WinTile main icon={<Check />} onClick={() => s.open({ t: 'co004' })}>They approved it</WinTile> : null
  else if (m.step < 0) actions = null
  else if (m.kind === 'progress' && m.step <= 1)
    actions = boss
      ? <WinTile main icon={<Send />} onClick={() => { if (m.step <= 0) billReady(m.id); send() }} data-bill-out>Send the bill</WinTile>
      : m.step <= 0
        ? <WinTile main icon={<Send />} onClick={() => advanceBill(m.id)} data-bill-check>Send it to {pm} to OK</WinTile>
        : <WinTile main icon={<Send />} onClick={() => send()} data-bill-out>It’s OK’d. Send it</WinTile>
  else if (m.step === 0)
    actions = m.kind === 'retainage'
      ? <WinTile main icon={<Send />} onClick={() => send()} data-bill-out>Ask for it</WinTile>
      : <><WinTile main icon={<Send />} onClick={() => send()} data-bill-out>Send the invoice</WinTile>{!remind && <WinTile onClick={() => send('there')} data-bill-there-open>Already in QuickBooks</WinTile>}</>
  else if (m.kind === 'progress' && m.step === 2) actions = <><WinTile main icon={<Check />} onClick={() => advanceBill(m.id)} data-bill-approved>They approved it</WinTile>{pay}</>
  else {
    const first = live && there && !m.qb?.emailed
    actions = <><WinTile main icon={first ? <Mail /> : <BellRing />} onClick={() => (live && there ? send(first ? 'again' : 'remind') : sendReminder(m.id))} data-bill-remind>{first ? 'Email the invoice' : 'Send a reminder'}</WinTile>{pay}</>
  }

  const invoiced = !!m.ref || there
  const no = (m.qb?.doc && there ? m.qb.doc : m.ref || '').replace(/^#/, '')
  const more = [
    m.amount && m.kind !== 'custpo' && m.kind !== 'change' ? <MenuItem key="see" icon={<Mail className="h-4 w-4" />} onSelect={() => s.open({ t: 'email', what: { kind: 'invoice', id: m.id } })} data-bill-see-mail>See the email they get</MenuItem> : null,
    remind && m.step === 0 && ['deposit', 'final'].includes(m.kind) ? <MenuItem key="there" icon={<Check className="h-4 w-4" />} onSelect={() => send('there')} data-bill-there-open>Already in QuickBooks</MenuItem> : null,
    live && there && !paid && m.qb?.emailed ? <MenuItem key="again" icon={<Send className="h-4 w-4" />} onSelect={() => send('again')} data-qb-email>Email the invoice again</MenuItem> : null,
    there && REAL.cloud ? <MenuItem key="qb" icon={<ExternalLink className="h-4 w-4" />} onSelect={() => window.open(qbScreen(m.qb!.id!, qb.env), '_blank', 'noopener')} data-bill-qb>Open in QuickBooks</MenuItem> : null,
    m.amount && !paid && m.kind !== 'custpo' ? <MenuItem key="change" icon={<PencilLine className="h-4 w-4" />} onSelect={() => setEditing(true)} data-bill-change>Change the amount or the words</MenuItem> : null,
  ].filter(Boolean)
  const stands = billStands(m, pm)
  const rows = (
    <>
      {job?.client && <WinRow k="client" label="Client" value={<span data-bill-client>{job.client}</span>} {...(s.clients[job.clientId] ? { tap: true, onClick: () => s.open({ t: 'customer', id: job.clientId }) } : {})} />}
      {m.kind !== 'custpo' && m.kind !== 'change' && m.step >= 0 && <WinRow k="ref" label="Invoice" value={<span className="tnum" data-bill-ref>{invoiced ? <>#{no}{m.qb?.emailed ? <span className="text-muted"> · Emailed {new Date(m.qb.emailed).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}{m.qb.emailedTo ? ` to ${m.qb.emailedTo}` : ''}</span> : null}</> : <span className="text-muted">Not made yet</span>}</span>} />}
      {est && <WinRow k="est" label="Estimate" value={<span className="tnum">{est.label}{est.sum ? <span className="text-muted"> · {cash(est.sum)}</span> : null}</span>} tap onClick={est.open} data-bill-est />}
      {job?.clientPO && <WinRow k="po" label="Client’s PO" value={<span className="tnum">{job.clientPO}</span>} />}
      {jm && jm.contract > 0 && m.kind !== 'custpo' && (
        <WinRow k="so-far" label="Billed so far" value={
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1" data-bill-so-far>
            <span className="tnum">{cash(jm.invoiced)} of {cash(jm.contract)}</span>
            <span className="flex h-1.5 w-28 overflow-hidden rounded-full bg-[#ddd5c9]" aria-hidden><span className="h-full bg-forest-700" style={{ width: `${Math.min(100, jm.paidPct)}%` }} /><span className="h-full bg-forest-300" style={{ width: `${Math.max(0, Math.min(100, jm.billedPct) - jm.paidPct)}%` }} /></span>
            {jm.paid > 0 && <span className="text-[0.875rem] text-muted tnum">{cash(jm.paid)} paid</span>}
          </span>
        } />
      )}
    </>
  )
  return (
    <Modal level={level} size="md" side onClose={s.close} title={`${job?.name || 'Company'} · ${m.title}`} header={
      <WinHead
        kind={{ icon: <Receipt />, label: m.kind === 'custpo' || m.kind === 'change' ? MONEY_KIND_LABEL[m.kind] : 'Bill' }}
        place={job?.name || 'Company'}
        onPlace={job ? () => s.open({ t: 'job', id: m.jobId, tab: 'money' }) : undefined}
        title={m.amount ? <span className="text-[1.75rem] tracking-[-0.02em] tnum" data-bill-amount>{cash(m.amount)}</span> : m.title}
        sub={<span data-bill-where={m.state}>{m.amount ? <><span className="font-semibold text-ink">{m.title.replace(/ · partly paid$/i, '')}</span>{'. '}</> : null}{stands}</span>}
        notice={trouble}
        attrs={{ 'data-bill-win': m.id }}
        moreItems={more.length ? more : undefined}
        moreLabel="More for this bill"
        onBack={editing ? () => setEditing(false) : undefined}
        rows={editing ? undefined : rows}
        actions={actions || undefined}
        remind={editing ? undefined : remind}
      />
    }>
      {editing ? <BillEdit m={m} onDone={() => setEditing(false)} /> : (
        <div className="flex flex-col gap-6">
          {m.note && !paid && <p className="m-0 text-[0.9375rem] leading-relaxed text-ink-2" data-bill-note>{m.note}</p>}
          {m.bill && <BillParts m={m} />}
          <Notes kind="bill" me={me} notes={[]} events={m.log} onAdd={(x) => s.commit((st) => { const b = st.money.find((y) => y.id === m.id); if (b) b.log.push({ ...L(me, x), note: true, at: new Date().toISOString() }) }, undefined, { undo: false })} />
        </div>
      )}
    </Modal>
  )
}

/** a payment: the whole bill unless another amount is typed */
function PayPop({ m, open }: { m: MoneyItem; open: number }) {
  const [on, setOn] = React.useState(false)
  const [v, setV] = React.useState('')
  const n = v.trim() ? Number(v.replace(/[^0-9.]/g, '')) : open
  const left = Math.round((open - n) * 100) / 100
  const ok = n > 0 && left >= -0.005
  const save = () => { if (!ok) return; setOn(false); recordPayment(m.id, n) }
  return (
    <Pop open={on} onOpenChange={(o) => { setOn(o); if (o) setV('') }} align="start" width={300} sheet className="p-0" trigger={<WinTile icon={<Banknote />} data-bill-pay>They paid</WinTile>}>
      <div className="flex flex-col gap-3 p-4" data-bill-pay-box>
        <label className="flex flex-col gap-2"><span className="text-[1rem] font-semibold text-ink">How much came in?</span>
          <TextInput autoFocus inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }} placeholder={cash(open)} aria-label="How much came in" data-bill-pay-amount /></label>
        <p className="m-0 text-[0.875rem] leading-snug text-muted">{!ok ? `There’s only ${cash(open)} open on it.` : left > 0 ? `${cash(left)} stays open.` : 'That’s the whole bill.'}</p>
        <Button full variant="primary" disabled={!ok} onClick={save} data-bill-paid>Save</Button>
      </div>
    </Pop>
  )
}

/** a progress bill: the week's work, and how it comes to this amount */
function BillParts({ m }: { m: MoneyItem }) {
  const open = useStore((s) => s.open)
  const b = m.bill!
  const line = (k: React.ReactNode, v: string, strong?: boolean, key?: string) => (
    <div key={key} className={cn('flex items-baseline justify-between gap-4 py-2.5 text-[0.9375rem] leading-snug', strong && 'font-semibold')}>
      <span className={cn('min-w-0', strong ? 'text-ink' : 'text-ink-2')}>{k}</span><span className="shrink-0 tnum text-ink">{v}</span>
    </div>
  )
  return (
    <section data-bill-parts>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className={WIN_CAP}>Done the week of {b.label}</h3>
        <button type="button" onClick={() => open({ t: 'progress', jobId: m.jobId, week: b.week })} className="min-h-8 shrink-0 text-[0.875rem] font-semibold text-brand-700 hover:underline" data-bill-week>See the week</button>
      </div>
      <div className={WIN_SEP}>{b.rooms.map((r) => line(r.room, cash(r.amount), false, r.room))}</div>
      <h3 className={cn(WIN_CAP, 'mt-5')}>How it adds up</h3>
      <div className={WIN_SEP}>
        {line(`Installed by ${b.through}, ${b.pct}% of ${cash(b.contract)}`, cash(b.installed))}
        {b.held > 0 && line(`Held back, ${b.retainagePct}%`, `−${cash(b.held)}`)}
        {b.credit > 0 && line('Covered by the deposit', `−${cash(b.credit)}`)}
        {b.before > 0 && line('Billed before', `−${cash(b.before)}`)}
        {b.cos.map((c) => line(c.title, `+${cash(c.amount)}`, false, c.id))}
        {line('This bill', cash(m.amount || 0), true)}
      </div>
    </section>
  )
}

/** change a bill: what it's for and the amount. QuickBooks gets the change */
function BillEdit({ m, onDone }: { m: MoneyItem; onDone: () => void }) {
  const [title, setTitle] = React.useState(m.title)
  const [amount, setAmount] = React.useState(String(m.amount ?? ''))
  const n = Number(amount.replace(/[^0-9.]/g, ''))
  const ok = n > 0 && !!title.trim() && (n !== m.amount || title.trim() !== m.title)
  const inQb = qbLive() && !!m.qb?.id && !m.qb.gone
  return (
    <div className="flex flex-col gap-4" data-bill-edit>
      <Field label="Amount"><TextInput autoFocus inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" data-bill-edit-amount /></Field>
      <Field label="What it’s for"><TextInput value={title} onChange={(e) => setTitle(e.target.value)} aria-label="What it’s for" data-bill-edit-title /></Field>
      {(m.paid || inQb || (m.bill && n !== m.amount)) ? (
        <p className="m-0 text-[0.875rem] leading-snug text-muted">{[m.paid ? `${cash(m.paid)} is paid on it already.` : '', inQb ? 'Its invoice in QuickBooks changes the same way.' : '', m.bill && n !== m.amount ? 'What was done that week stays the way it was.' : ''].filter(Boolean).join(' ')}</p>
      ) : null}
      <div className="flex justify-end gap-2 max-sm:[&>*]:flex-1">
        <Button onClick={onDone}>Cancel</Button>
        <Button variant="primary" disabled={!ok} onClick={() => { changeBill(m.id, { amount: n, title }); onDone() }} data-bill-edit-save>Save</Button>
      </div>
    </div>
  )
}
