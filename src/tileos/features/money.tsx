import { smp } from '@/tileos/lib/save'
import * as React from 'react'
import { Mail, Receipt, CheckCircle2, Send, BellRing, Plus, Trash2, Truck, AlertTriangle, FileText, Building2, Ban } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button, Avatar, Field, TextInput, Chip } from '@/tileos/components/ui/core'
import { Modal, DatePresets } from '@/tileos/components/ui/overlay'
import { MiniSteps } from '@/tileos/components/ui/progress'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney, PEOPLE } from '@/tileos/data/model'
import { MONEY_STEPS, MONEY_KIND_LABEL, type MoneyItem } from '@/tileos/data/work'
import { billingOf, jobMoney } from './job/money-tab'
import { recordPayment, sendReminder, addToBill, advanceBill, custPOReceived, createPO, changeBill } from './flows'
import { QbBillRow } from './qbui'
import { qbLive } from './qbsync'
import { WinHead, WinLine, toneCls } from './winhead'
import { askDelete } from '@/tileos/components/ui/sure'

/* ---------------- money item popup ---------------- */
export function MoneyModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const m = s.money.find((x) => x.id === id)
  const [amt, setAmt] = React.useState('')
  const [editing, setEditing] = React.useState(false)
  if (!m) return null
  const job = s.jobs[m.jobId]
  const steps = MONEY_STEPS[m.kind]
  const at = m.state === 'paid' ? steps.length - 1 : m.step
  const open = m.amount ? m.amount - (m.paid || 0) : 0
  const b = job ? billingOf(job) : undefined
  const jm = job ? jobMoney(job) : undefined
  const est = s.estimates.find((e) => e.jobId === m.jobId && e.status === 'approved')

  /* the same top as every window: what it is and its project, its name, one box of short lines */
  const where = m.state === 'paid' ? `Paid${m.date ? ` ${m.date}` : ''}` : m.step < 0 ? (m.due || 'Not yet') : steps[Math.max(0, Math.min(at, steps.length - 1))]
  const header = (
    <WinHead
      kind={{ icon: <Receipt />, label: MONEY_KIND_LABEL[m.kind] }}
      place={job?.name || 'Company'}
      onPlace={job ? () => s.open({ t: 'job', id: m.jobId, tab: 'money' }) : undefined}
      title={m.title}
      attrs={{ 'data-bill-win': m.id }}
      lines={<>
        <WinLine k="money" label="Amount"><span className="text-[0.9375rem]"><b className="font-semibold tnum text-ink" data-bill-amount>{m.amount ? fmtMoney(m.amount) : ''}</b>{m.paid ? <span className="font-medium text-[#2c8a5b]"> · {fmtMoney(m.paid)} paid</span> : <span className="text-muted"> · {smp('sample amount') || 'not paid yet'}</span>}</span></WinLine>
        <WinLine k="status" label="Status"><span className={cn('text-[0.9375rem]', toneCls(m.state === 'paid' ? 'ok' : m.step < 0 ? 'quiet' : undefined))} data-bill-where>{where}</span></WinLine>
        <WinLine k="ref" label="Invoice"><span className={cn('text-[0.9375rem]', m.ref ? 'font-medium text-ink' : 'text-muted')}>{m.ref ? `Invoice ${m.ref}` : 'Not invoiced yet'}</span></WinLine>
        <WinLine k="client" label="Client">
          <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.9375rem]">
            <span className="text-ink">{job?.client || ''}</span>
            <span className="text-muted">{job?.clientPO ? <>Client PO <b className="font-semibold text-ink-2">{job.clientPO}</b></> : 'No client PO yet'}</span>
            {est && <button onClick={() => s.open({ t: 'estimate', id: est.id })} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline"><FileText className="h-3.5 w-3.5" />Estimate {est.id}</button>}
          </span>
        </WinLine>
      </>}
    />
  )
  let actions: React.ReactNode = null
  if (m.state === 'paid') actions = <div className="flex items-center gap-2 text-[0.90625rem] font-semibold text-ok-600"><CheckCircle2 className="h-5 w-5" />Paid {m.date}</div>
  else if ((m.kind === 'deposit' || m.kind === 'final') && m.step === 0)
    actions = (
      <>
        <button onClick={() => s.open({ t: 'email', what: { kind: 'invoice', id: m.id } })} className="rounded-xl border border-line bg-white p-4 text-left transition hover:border-brand-300 hover:shadow-xs">
          <div className="flex items-center justify-between text-[0.8125rem] font-semibold text-muted"><span>Invoice preview</span><span className="inline-flex items-center gap-1 text-brand-600"><Mail className="h-3.5 w-3.5" />See what they get</span></div>
          <div className="mt-2 flex justify-between text-[0.875rem]"><span className="text-ink-2">{m.title}{b ? ` of ${fmtMoney(b.contract + b.changes)}` : ''}</span><span className="font-semibold tnum">{fmtMoney(m.amount || 0)}</span></div>
          <div className="mt-1 flex justify-between text-[0.8125rem] text-muted"><span>To</span><span>{job?.client}</span></div>
        </button>
        <Button full size="lg" variant="primary" icon={<Send className="h-[1.125rem] w-[1.125rem]" />} onClick={() => s.open({ t: 'sendbill', id: m.id })} data-bill-out>Send the invoice</Button>
        <Button full onClick={() => s.open({ t: 'sendbill', id: m.id, way: 'there' })} data-bill-there-open>Already in QuickBooks</Button>
        <div className="text-[0.78125rem] text-muted">{(s.rules.autoOff || []).includes('inv-remind') ? 'Reminders are off · Settings → Automations.' : `While it’s unpaid, a reminder is ready on accounting’s Today every ${s.rules.reminderDays} days. Nothing goes out by itself.`}</div>
      </>
    )
  else if (m.kind === 'retainage' && m.step === 0) actions = <Button full size="lg" variant="primary" icon={<Send className="h-[1.125rem] w-[1.125rem]" />} onClick={() => s.open({ t: 'sendbill', id: m.id })}>Request release</Button>
  else if (m.kind === 'change' && m.step === 0) actions = <Button full size="lg" variant="primary" icon={<Plus className="h-[1.125rem] w-[1.125rem]" />} onClick={() => addToBill(m.id)}>Add to the next bill</Button>
  else if (m.kind === 'change' && m.step < 0) actions = <Button full size="lg" onClick={() => s.open({ t: 'co004' })}>Record the approval</Button>
  else if (m.kind === 'custpo') actions = <Button full size="lg" variant="primary" icon={<FileText className="h-[1.125rem] w-[1.125rem]" />} onClick={() => custPOReceived(m.id)}>Mark received</Button>
  else if (m.kind === 'progress' && m.step <= 1)
    actions = (
      <Button full size="lg" variant="primary" icon={<Send className="h-[1.125rem] w-[1.125rem]" />} onClick={() => (m.step <= 0 ? advanceBill(m.id) : s.open({ t: 'sendbill', id: m.id }))}>
        {m.step <= 0 ? 'Send to the PM for review' : 'PM approved · send it'}
      </Button>
    )
  else if (m.kind === 'progress' && m.step === 2) actions = <Button full size="lg" variant="primary" onClick={() => advanceBill(m.id)}>GC approved it</Button>
  else
    actions = (
      <>
        <Field label="Record a payment">
          <div className="flex gap-2">
            <TextInput value={amt} onChange={(e) => setAmt(e.target.value)} placeholder={fmtMoney(open)} />
          </div>
        </Field>
        <div className="flex gap-2">
          <Button className="flex-1" variant="primary" onClick={() => recordPayment(m.id, open)}>Paid in full</Button>
          <Button className="flex-1" disabled={!amt} onClick={() => { recordPayment(m.id, Number(amt.replace(/[^0-9]/g, ''))); setAmt('') }}>Partial</Button>
        </div>
        <Button full icon={<BellRing className="h-[1.125rem] w-[1.125rem]" />} onClick={() => (qbLive() && m.qb?.id && !m.qb.gone ? s.open({ t: 'sendbill', id: m.id, way: 'remind' }) : sendReminder(m.id))}>Send a reminder</Button>
      </>
    )

  return (
    <Modal level={level} size="lg" onClose={s.close} inlineClose header={header} title={m.title} bodyClass="px-6 pb-6 pt-4 max-sm:px-4">
      {/* where it is, step by step */}
      <div className="mb-6">
        {m.step >= 0 || m.state === 'paid' ? (
          <MiniSteps steps={steps} at={at} tone={m.state === 'paid' ? 'ok' : 'info'} />
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl bg-wash-2 px-4 py-3 text-[0.875rem] text-ink-2">
            <Ban className="h-4 w-4 text-muted" /> {m.due} · {m.kind === 'change' ? 'billing opens the moment the approval is recorded.' : 'it opens by itself when the project gets there.'}
          </div>
        )}
      </div>
      <div className="grid grid-cols-[1fr_18.75rem] gap-8 max-md:grid-cols-1 max-md:gap-6">
        <div className="min-w-0">
          {jm && jm.contract > 0 && (
            <div className="mb-5 rounded-2xl border border-line px-4 py-3.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-[0.8125rem]">
                <span className="font-semibold text-ink">Invoiced so far on {job!.name}</span>
                <span className="tnum text-muted"><b className="font-bold text-ink">{fmtMoney(jm.invoiced)}</b> of {fmtMoney(jm.contract)} · {jm.billedPct}%</span>
              </div>
              <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-wash-2">
                <span className="h-full bg-ok-500" style={{ width: `${jm.paidPct}%` }} />
                <span className="h-full bg-brand-400" style={{ width: `${Math.max(0, jm.billedPct - jm.paidPct)}%` }} />
              </div>
              <div className="mt-1.5 flex gap-4 text-[0.75rem] text-muted">
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-ok-500" />Paid {fmtMoney(jm.paid)}</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-brand-400" />Invoiced, not paid {fmtMoney(jm.invoiced - jm.paid)}</span>
                <span className="ml-auto">Left to invoice {fmtMoney(jm.contract - jm.invoiced)}</span>
              </div>
            </div>
          )}
          <p className="text-[0.9375rem] leading-relaxed text-ink">{m.note}</p>
          {m.bill && (
            <div className="mt-5 overflow-hidden rounded-2xl border border-line">
              <button onClick={() => s.open({ t: 'progress', jobId: m.jobId, week: m.bill!.week })} className="flex w-full items-center justify-between bg-wash px-4 py-2.5 text-left hover:bg-wash-2">
                <span className="text-[0.84375rem] font-semibold text-ink">From the daily updates · week of {m.bill.label}</span>
                <span className="text-[0.78125rem] font-semibold text-brand-600">See the week</span>
              </button>
              {m.bill.rooms.map((r) => (
                <div key={r.room} className="flex items-baseline justify-between gap-4 border-t border-line-2 px-4 py-2 text-[0.84375rem]">
                  <span className="min-w-0 truncate text-ink-2">{r.room}</span>
                  <span className="shrink-0 tnum text-ink">{fmtMoney(r.amount)}</span>
                </div>
              ))}
              <div className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 border-t border-line bg-wash/60 px-4 py-2.5 text-[0.84375rem]">
                <span className="text-muted">Installed through {m.bill.through} · {m.bill.pct}% of {fmtMoney(m.bill.contract)}</span>
                <span className="text-right tnum text-ink-2">{fmtMoney(m.bill.installed)}</span>
                <span className="text-muted">Less retainage {m.bill.retainagePct}%</span>
                <span className="text-right tnum text-ink-2">−{fmtMoney(m.bill.held)}</span>
                {m.bill.credit > 0 && <><span className="text-muted">Less the deposit’s share</span><span className="text-right tnum text-ink-2">−{fmtMoney(m.bill.credit)}</span></>}
                <span className="text-muted">Less billed before</span>
                <span className="text-right tnum text-ink-2">−{fmtMoney(m.bill.before)}</span>
                <span className="font-semibold text-ink">Progress</span>
                <span className="text-right font-semibold tnum text-ink">{fmtMoney(m.bill.progress)}</span>
                {m.bill.cos.map((c) => <React.Fragment key={c.id}><span className="truncate text-muted">{c.title}</span><span className="text-right tnum text-ink-2">+{fmtMoney(c.amount)}</span></React.Fragment>)}
                <span className="border-t border-line-2 pt-1.5 font-bold text-ink">This bill</span>
                <span className="border-t border-line-2 pt-1.5 text-right font-bold tnum text-ink">{fmtMoney(m.amount || 0)}</span>
              </div>
            </div>
          )}
          <div className="mt-6 text-[0.84375rem] font-semibold text-muted">Log</div>
          <div className="mt-3 flex flex-col">
            {[...m.log].reverse().map((l, i) => (
              <div key={i} className="flex gap-3 border-b border-line-2 py-2.5 last:border-0">
                <Avatar who={l.who} size={26} />
                <div>
                  <div className="text-[0.875rem] text-ink">{l.text}</div>
                  <div className="text-[0.78125rem] text-muted">{PEOPLE[l.who].name} · {l.date}</div>
                </div>
              </div>
            ))}
            {!m.log.length && <div className="text-[0.875rem] text-muted">Nothing logged yet.</div>}
          </div>
        </div>
        <div className="flex flex-col gap-3 self-start rounded-2xl border border-line bg-wash/60 p-4 max-md:order-first max-md:self-stretch">
          {editing ? (
            <BillEdit m={m} onDone={() => setEditing(false)} />
          ) : (
            <>
              <div className="text-[0.84375rem] font-semibold text-muted">Next step</div>
              {actions}
              <QbBillRow m={m} />
              {m.amount && m.state !== 'paid' && m.kind !== 'custpo' && (
                <button onClick={() => setEditing(true)} className="self-start text-[0.8125rem] font-semibold text-brand-600 hover:underline" data-bill-change>Change this bill</button>
              )}
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}

/* ---------------- new purchase order ---------------- */
const SUPPLIERS = ['Infinity', 'Metal Works Inc.', 'Best Tile']
const DEFAULT_LINES: Record<string, { item: string; qty: string }[]> = {
  '530': [{ item: 'Portland cement · 94 lb', qty: '12 bags' }, { item: 'Concrete sand · 50 lb', qty: '30 bags' }],
}
export function NewPOModal({ jobId, prefill, level }: { jobId: string; prefill?: any; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const [supplier, setSupplier] = React.useState(prefill?.supplier || 'Infinity')
  const [lines, setLines] = React.useState<{ item: string; qty: string }[]>(prefill?.lines || DEFAULT_LINES[jobId] || [{ item: 'LFT thinset · 50 lb', qty: '20 bags' }])
  const [needed, setNeeded] = React.useState('Thu')
  const amount = prefill?.amount || (jobId === '530' ? 410 : 780)
  if (!job) return null
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title={`New purchase order · ${job.name}`}
      sub="Sent to the supplier from here. The PO number, confirmation and delivery are all tracked."
      footer={
        <>
          <span className="text-[0.84375rem] text-muted">The supplier’s confirmation comes back as its own step. Nothing to remember.</span>
          <div className="ml-auto" aria-hidden />
          <Button variant="primary" icon={<Send className="h-[1.125rem] w-[1.125rem]" />} disabled={!lines.some((l) => l.item.trim())} onClick={() => createPO(jobId, { supplier, lines: lines.filter((l) => l.item.trim()), amount, what: prefill?.what || (jobId === '530' ? 'Floor prep' : 'Materials'), neededBy: needed, replaces: prefill?.replaces, tag: prefill?.tag, addQty: prefill?.addQty })}>
            Send PO to {supplier}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-6">
        {prefill?.replaces && (
          <div className="flex items-center gap-3 rounded-2xl border border-warn-100 bg-warn-50/70 px-4 py-3 text-[0.875rem] text-ink-2">
            <AlertTriangle className="h-5 w-5 text-warn-600" /> This replaces {prefill.replaces}, which will be cancelled and kept in history.
          </div>
        )}
        <Field label="Supplier">
          <div className="flex flex-wrap gap-2">
            {SUPPLIERS.map((x) => (
              <Chip key={x} on={supplier === x} onClick={() => setSupplier(x)} icon={<Building2 className="h-4 w-4 text-muted" />}>{x}</Chip>
            ))}
          </div>
        </Field>
        <Field label="What to order" hint="Every line stays linked to the project and where it’s used.">
          <div className="overflow-hidden rounded-2xl border border-line">
            {lines.map((l, i) => (
              <div key={i} className="grid grid-cols-[1fr_9.375rem_2.5rem] items-center gap-2 border-b border-line-2 p-2 last:border-0 max-sm:grid-cols-[1fr_5.75rem_2.25rem]">
                <TextInput value={l.item} onChange={(e) => setLines((p) => p.map((x, k) => (k === i ? { ...x, item: e.target.value } : x)))} className="border-transparent" />
                <TextInput value={l.qty} onChange={(e) => setLines((p) => p.map((x, k) => (k === i ? { ...x, qty: e.target.value } : x)))} className="border-transparent text-right" />
                <button type="button" aria-label={`Delete line ${i + 1}`} onClick={() => { const off = () => setLines((p) => p.filter((_, k) => k !== i)); if (l.item.trim() || l.qty.trim()) askDelete('Delete this line?', off, [l.item, l.qty].filter(Boolean).join(', ')); else off() }} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-faint hover:bg-wash hover:text-bad-600"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
            <button onClick={() => setLines((p) => [...p, { item: '', qty: '' }])} className="flex w-full items-center gap-2 px-4 py-3 text-[0.875rem] font-semibold text-brand-600 hover:bg-wash"><Plus className="h-4 w-4" />Add line</button>
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-6 max-sm:grid-cols-1 max-sm:gap-4">
          <Field label="Needed on site by"><DatePresets value={needed} onPick={setNeeded} presets={['Tomorrow', 'Thu', 'Fri', 'Next Mon']} /></Field>
          <Field label="Deliver to"><div className="flex h-11 items-center gap-2 rounded-xl border border-line bg-wash px-3.5 text-[0.875rem] text-ink-2"><Truck className="h-4 w-4 text-muted" />{job.address}</div></Field>
        </div>
      </div>
    </Modal>
  )
}

/** change a bill in place of its next step: what it's for and the amount — QuickBooks gets the change */
function BillEdit({ m, onDone }: { m: MoneyItem; onDone: () => void }) {
  const [title, setTitle] = React.useState(m.title)
  const [amount, setAmount] = React.useState(String(m.amount ?? ''))
  const n = Number(amount.replace(/[^0-9.]/g, ''))
  const ok = n > 0 && !!title.trim() && (n !== m.amount || title.trim() !== m.title)
  const inQb = qbLive() && !!m.qb?.id && !m.qb.gone
  return (
    <div className="flex flex-col gap-3" data-bill-edit>
      <div className="text-[0.84375rem] font-semibold text-muted">Change this bill</div>
      <Field label="What it’s for"><TextInput value={title} onChange={(e) => setTitle(e.target.value)} aria-label="What it’s for" /></Field>
      <Field label="Amount"><TextInput inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" /></Field>
      {m.paid ? <div className="text-[0.78125rem] text-muted">{fmtMoney(m.paid)} is paid on it already.</div> : null}
      {m.bill && n !== m.amount && <div className="text-[0.78125rem] leading-snug text-muted">The breakdown from the daily updates stays as it was; the bill goes out with the new amount.</div>}
      <div className="flex gap-2">
        <Button className="flex-1" variant="primary" disabled={!ok} onClick={() => { changeBill(m.id, { amount: n, title }); onDone() }}>Save</Button>
        <Button className="flex-1" onClick={onDone}>Cancel</Button>
      </div>
      {inQb && <div className="text-[0.78125rem] text-muted">The invoice in QuickBooks changes the same way.</div>}
    </div>
  )
}
