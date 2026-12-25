/* Purchase orders — every PO we send: materials to suppliers and work to our installers.
 * Each line carries the item and what we pay for it, so the Items page knows our prices by vendor. */
import { smp } from '@/tileos/lib/save'
import * as React from 'react'
import { PageMore } from '@/tileos/components/ui/pagemore'
import { SearchSelect } from '@/tileos/components/ui/select'
import { Mail, Plus, Send, Truck, Check, Trash2, FilePen, Hourglass, AlarmClock, PackageCheck, Layers, Package, HardHat, Building2, ArrowLeft, MapPin, CalendarCheck, Calculator, MoreHorizontal, XCircle, X } from 'lucide-react'
import { useStore, meOf, addHist, NOW } from '@/tileos/store'
import { Button, Avatar, TextInput, TextArea, Field, Chip, WIN_TITLE } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuLabel, MenuSep, Pop, DatePresets } from '@/tileos/components/ui/overlay'
import { Page, Filter, ClearFilters, Table, Th, Tr, Td, EmptyRow, Status, Path, Bubbles, Row, Col, Meta, IconTile, EmptyState } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, CREWS, fmtMoney, type PersonKey, type Tone } from '@/tileos/data/model'
import { PO_STEPS, type PO, type POLine } from '@/tileos/data/work'
import type { IPO, IPOLine } from '@/tileos/data/field'
import { ipoTotal, poRatio, crewQuotes, bestQuote, soldOf, LABOR_LINE, type Ratio } from './poratio'
import { allSubs, kindsOf } from '@/tileos/data/directory'
import { confirmPO, receivePO, followUpPO, poNext, createPO, createPOs, matBy, billsUs, cancelPO, approvePO, declinePO, poApprovers, poNeedsApproval, sameOrders } from './flows'
import { FitLine } from '@/tileos/components/ui/fit'
import { mailLive, emailPO, cancelWords, emailCancel, supplierEmails, installerEmails } from './mailout'
import { POFollowUp } from './pofollow'
import { InstallerAnswer } from './stepwin'
import { sendDraftIPO, pickInstaller, materialsFromEstimate, bookInstaller, draftIPOLines, setIPOLines, deleteIPO, crewRate } from './flows2'
import { poFromEstimates } from './poest'
import { useQbEstimates } from './qbestlist'
import { qbEstimatesCached, pendingFor } from './qbscope'
import { phoneOf } from './ordered'
import { PhoneInput, isPhone } from './reach'
import { pushIPO, vendorChoices } from './qbpo'
import { useQb } from './qbsync'
import { takeoff, qtyLabel, methodOf } from './takeoff'
import { stepsFor, isGettingReady } from './steps'
import { METHODS } from '@/tileos/data/takeoff'
import { crewFree } from './upcoming'
import { ActivityRow } from './activity'
import { ItemPicker } from './estimates'
import { allowedFor } from './newpicker'
import { WinHead, WinLine, toneCls, WIN_ROUND } from './winhead'
import { ItemThumb } from './items'
import { FormHead, FormRow, ProjectField, DAY_OPTIONS, byDay } from './formkit'
import { CalcHow } from './calc'
import { WhyPick, whyOk, whyWords, ordersBefore, type Why } from './orderwhy'
import { PAY_WEEKS, PAY_STATE, PAID_EARLIER, payRow } from './pay'
import { shiftText, TODAY, isoFromLabel } from '@/tileos/lib/today'
import { useSort, sortRows, type SortCol } from '@/tileos/components/ui/sort'

type Row = { kind: 'material'; po: PO } | { kind: 'installer'; po: IPO }
const matStatus = (p: PO): { tone: Tone; label: string; open: boolean } =>
  /cancelled/i.test(p.note) ? { tone: 'neutral', label: 'Cancelled', open: false }
  /* (Dec 24) waiting for approval, or not approved */
  : p.approval && !p.approval.ok && !p.approval.no ? { tone: 'warn', label: 'Waiting for approval', open: true }
  : p.approval?.no ? { tone: 'neutral', label: 'Not approved', open: false }
  : p.late ? { tone: 'bad', label: `Late · ${p.eta}`, open: true }
  : p.step < 3 && p.lines.some((l) => (l.got || 0) > 0) ? { tone: 'warn', label: 'Part came · rest to come', open: true }
  : { tone: p.step >= 3 ? 'ok' : p.step === 2 ? 'info' : 'warn', label: p.step === 3 ? 'Received' : p.step === 2 && p.outside ? 'Ordered outside Tile OS' : PO_STEPS[p.step], open: p.step < 3 }
/** which bubble a PO sits in */
type POBucket = 'draft' | 'waiting' | 'coming' | 'late' | 'done'
const bucketOfPO = (r: { kind: 'material'; po: PO } | { kind: 'installer'; po: IPO }): POBucket => {
  if (r.kind === 'installer') return r.po.status === 'Draft' ? 'draft' : r.po.status === 'Sent' ? 'waiting' : 'done'
  if (/cancelled/i.test(r.po.note) || r.po.approval?.no) return 'done'
  if (r.po.late) return 'late'
  return r.po.step >= 3 ? 'done' : r.po.step === 1 ? 'waiting' : r.po.step === 2 ? 'coming' : 'draft'
}
const ipoStatus = (p: IPO): { tone: Tone; label: string; open: boolean } =>
  p.status === 'Draft' ? { tone: 'warn', label: 'Draft. Approve and send', open: true }
  : p.status === 'Sent' ? { tone: 'warn', label: `Waiting for ${PEOPLE[p.crew].short}`, open: true }
  : p.status === 'Rejected' ? { tone: 'bad', label: 'Turned down', open: false }
  : { tone: 'ok', label: 'Accepted', open: false }

export function POsPage() {
  const s = useStore()
  const [tab, setTab] = React.useState<'open' | 'all' | 'calc' | POBucket>(s.route.q?.view === 'calc' ? 'calc' : 'open')
  const [type, setType] = React.useState('all')
  const [vendor, setVendor] = React.useState('all')
  const [job, setJob] = React.useState('all')
  const [q, setQ] = React.useState('')
  const rows: Row[] = [...s.pos.map((po) => ({ kind: 'material' as const, po })), ...s.ipos.map((po) => ({ kind: 'installer' as const, po }))]
  const vendorOf = (r: Row) => (r.kind === 'material' ? r.po.supplier : PEOPLE[r.po.crew].name)
  const st = (r: Row) => (r.kind === 'material' ? matStatus(r.po) : ipoStatus(r.po))
  const typeOf = (r: Row) => (r.kind === 'material' && r.po.kind === 'tile' ? 'tile' : r.kind)
  const scoped = rows.filter((r) => (type === 'all' || typeOf(r) === type) && (vendor === 'all' || vendorOf(r) === vendor) && (job === 'all' || r.po.jobId === job) && (!q || `${r.po.id} ${vendorOf(r)} ${s.jobs[r.po.jobId]?.name} ${r.kind === 'material' ? `${r.po.storeRef || ''} ${r.po.what}` : ''}`.toLowerCase().includes(q.toLowerCase())))
  const so = useSort('pos')
  const list = sortRows(scoped.filter((r) => tab === 'all' || (tab === 'open' ? bucketOfPO(r) !== 'done' : bucketOfPO(r) === tab)), so.sort, {
    po: (r) => r.po.id, vendor: vendorOf, project: (r) => s.jobs[r.po.jobId]?.name, amount: (r) => (r.kind === 'material' ? r.po.amount : ipoTotal(r.po)) || undefined, status: (r) => st(r).label,
    date: (r) => isoFromLabel((r.kind === 'material' ? r.po.date || r.po.log[0]?.date : r.po.date) || '') || undefined,
  })
  const th = (k: string, kind?: SortCol['kind']) => ({ k, on: so.sort, onSort: so.toggle, kind })
  const nB = (b: POBucket) => scoped.filter((r) => bucketOfPO(r) === b).length
  const pick = (b: POBucket | 'calc') => () => setTab(tab === b ? 'open' : b)
  /* what each project still needs, worked out from its scope — waiting for someone to send the PO. (Dec 25, Jacob: "pops
     up 1 million jobs to order. Certain jobs are already done. Why does it pop up?") Only a project getting ready whose
     materials are due to be ordered now — its underlayment and site check done, its order not out yet. One that's
     being installed, in touch-ups or done had its materials long ago; more of something is a "ran short" order from it */
  const calc = Object.values(s.jobs)
    .filter((j) => isGettingReady(j) && (job === 'all' || j.id === job))
    .filter((j) => { const st = stepsFor(s, j).find((x) => x.key === 'materials'); return !!st && (st.state === 'now' || st.state === 'bad') })
    .map((j) => {
      const t = takeoff(s, j.id)
      const miss = t.lines.filter((l) => l.toOrder > 0)
      const total = miss.reduce((n, l) => n + l.toOrder * (s.items.find((i) => i.id === l.itemId)?.cost || 0), 0)
      return { j, t, miss, total }
    })
    .filter((x) => x.miss.length)
  const calcTotal = calc.reduce((n, x) => n + x.total, 0)
  const vendors = Array.from(new Set(rows.map(vendorOf)))
  const jobs = Array.from(new Set(rows.map((r) => r.po.jobId))).filter((id) => s.jobs[id])
  const out = list.reduce((n, r) => n + (r.kind === 'material' ? r.po.amount : ipoTotal(r.po)), 0)
  return (
    <Page
      title="Purchase orders"
      sub={tab === 'calc' ? `${fmtMoney(calcTotal)} to order` : undefined}
      actions={<><Button variant="primary" icon={<Plus />} onClick={() => s.open({ t: 'newpo' })} data-new-po>New PO</Button><PageMore label="More for purchase orders" items={[{ label: 'Tile PO', icon: <Plus className="h-4 w-4" />, onSelect: () => s.open({ t: 'newtilepo' }), mark: 'data-new-tile-po' }, { label: 'One order to a supplier', hint: 'Every job that needs something from them', icon: <Layers className="h-4 w-4" />, onSelect: () => s.open({ t: 'supplierorder' }), mark: 'data-supplier-order-open' }]} /></>}
      top={
        /* the same as Projects and Estimates: All open first, picked when the page opens */
        <Bubbles
          arrows
          items={[
            /* (Dec 25, Jacob: "1 million buttons and colors and words") four: what's open, what's still to order, what's
               late, what came. Draft, sent, confirmed: each PO's own status, on its line */
            { key: 'open', label: 'Open', count: scoped.filter((r) => bucketOfPO(r) !== 'done').length, icon: <Layers />, color: 'indigo', on: tab === 'open', onClick: () => setTab('open') },
            { key: 'calc', label: 'To order', count: calc.length, icon: <Calculator />, color: 'cyan', on: tab === 'calc', onClick: pick('calc') },
            { key: 'late', label: 'Late', count: nB('late'), icon: <AlarmClock />, color: 'red', on: tab === 'late', onClick: pick('late') },
            { key: 'done', label: 'Received', count: nB('done'), icon: <PackageCheck />, color: 'green', on: tab === 'done', onClick: pick('done') },
          ]}
        />
      }
      toolbar={
        <>
          {/* the bubble on top says which ones these are — All open takes you back */}
          <Filter icon={<Layers />} label="Type" value={type} options={[{ key: 'material', label: 'Materials · suppliers' }, { key: 'tile', label: 'Tile · stores' }, { key: 'installer', label: 'Installers · subs' }]} onChange={setType} />
          <Filter icon={<Package />} label="Vendor" value={vendor} options={vendors.map((v) => ({ key: v, label: v }))} onChange={setVendor} />
          <Filter icon={<Building2 />} label="Project" value={job} options={jobs.map((id) => ({ key: id, label: s.jobs[id].name }))} onChange={setJob} width={260} />
          <ClearFilters show={type !== 'all' || vendor !== 'all' || job !== 'all' || !!q} onClear={() => { setType('all'); setVendor('all'); setJob('all'); setQ('') }} />
        </>
      }
      /* a phone: the search on top finds a PO by its number too */
      find={{ value: q, onChange: setQ, placeholder: 'Search POs' }}
    >
      {tab === 'calc' ? (
        <div>
          {calc.map(({ j, t, miss, total }) => (
            <Row
              key={j.id}
              onClick={() => s.open({ t: 'newpo', jobId: j.id, fromTakeoff: true })}
              title={j.name}
              /* (Dec 25) in words: what it needs — no row of pictures */
              meta={<><Meta className="shrink-0">{j.client}</Meta><Meta>{(() => { const names = miss.map((l) => (s.items.find((i) => i.id === l.itemId)?.name || '').split(/ ·|,/)[0]).filter(Boolean); return names.length > 3 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.join(', ') })()}</Meta></>}
            >
              <Col w={110} right className="max-md:hidden"><span className="text-[0.90625rem] font-semibold tnum text-ink">{total ? fmtMoney(total) : ''}</span></Col>
              <Col w={44} className="max-xl:hidden"><Avatar who={matBy(s)} size={24} /></Col>
              <Col w={110} right className="max-md:hidden"><Button size="sm" variant="primary" onClick={(e) => { e.stopPropagation(); s.open({ t: 'newpo', jobId: j.id, fromTakeoff: true }) }} data-calc-order>Order</Button></Col>
            </Row>
          ))}
          {!calc.length && <EmptyState icon={<Calculator />} title="Nothing to order right now" sub="A project getting ready shows here once its underlayment and site check are done." />}
        </div>
      ) : (
      <Table minWidth={860}>
        <thead>
          <tr>
            <Th className="xl:w-[16rem]" sort={th('po')}>PO</Th>
            <Th w="12rem" className="max-md:hidden" sort={th('vendor')}>Vendor</Th>
            <Th w="12rem" className="max-lg:hidden" sort={th('project')}>Project</Th>
            <Th w="8rem" right className="max-md:hidden" sort={th('amount', 'num')}>Amount</Th>
            <Th w="13rem" className="max-md:hidden" sort={th('status')}>Status</Th>
            <Th w="7.5rem" className="max-xl:hidden" sort={th('date', 'date')}>Date</Th>
          </tr>
        </thead>
        <tbody>
          {list.map((r) => {
            const x = st(r)
            const amount = r.kind === 'material' ? r.po.amount : ipoTotal(r.po)
            return (
              <Tr key={r.po.id} onClick={() => s.open({ t: r.kind === 'material' ? 'po' : 'ipo', id: r.po.id })}>
                <Td>
                  <div className="flex min-w-0 items-baseline gap-2">
                    <span className="shrink-0 text-[0.8125rem] tnum text-muted">{r.po.id}</span>
                    <span className="min-w-0 break-words text-[0.9375rem] text-ink">{r.kind === 'material' ? r.po.what : 'Installation'}</span>
                  </div>
                  <div className="break-words text-[0.78125rem] text-muted">{r.kind === 'material' ? (r.po.kind === 'tile' ? `${r.po.more ? 'More tile' : 'Tile'}${r.po.storeRef ? ` · their order ${r.po.storeRef}` : ''}` : 'Materials') : 'Installer PO'}<span className="md:hidden"> · {vendorOf(r)}{r.kind === 'material' && !billsUs(r.po) ? '' : ` · ${fmtMoney(amount)}`}</span></div>
                </Td>
                <Td className="max-md:hidden">
                  {r.kind === 'installer' ? <span className="inline-flex items-center gap-2 text-[0.84375rem]"><Avatar who={r.po.crew} size={20} />{PEOPLE[r.po.crew].name}</span> : <span className="text-[0.84375rem]">{r.po.supplier}</span>}
                </Td>
                <Td className="break-words text-[0.875rem] max-lg:hidden">{s.jobs[r.po.jobId]?.name}</Td>
                <Td right className="tnum text-ink max-md:hidden">
                  {r.kind === 'material' && !billsUs(r.po) ? <span className="text-muted">No prices</span> : fmtMoney(amount)}
                  {r.kind === 'installer' && (() => { const ra = poRatio(s, r.po); return ra.sold && ra.total ? <div className={cn('text-[0.75rem] font-semibold', ra.over ? 'text-bad-600' : 'text-muted')}>{ra.pct}% of estimate</div> : null })()}
                </Td>
                <Td className="max-md:hidden"><Status tone={x.tone}>{x.label}</Status></Td>
                <Td className="text-[0.875rem] text-muted max-xl:hidden">{r.kind === 'material' ? r.po.date || r.po.log[0]?.date : r.po.date}</Td>
              </Tr>
            )
          })}
          {!list.length && <EmptyRow colSpan={6} title="No POs here" sub="Try another filter." />}
        </tbody>
      </Table>
      )}
    </Page>
  )
}

/* ================= a material PO ================= */
/** "16 bags", "2 rolls", "40 SF" — a quantity said the way the supplier reads it */
const qtyText = (n: number, unit?: string) => (!unit ? String(n) : /^(SF|LF|EA|SY|gal|lb|pc)$/i.test(unit) || n === 1 ? `${n} ${unit}` : `${n} ${unit.endsWith('s') ? unit : unit + 's'}`)
/** change a PO that's already out: the new lines go to the supplier, who confirms it again */
function changePO(id: string, lines: POLine[]) {
  const s = useStore.getState()
  s.commit((st) => {
    const p = st.pos.find((x) => x.id === id)
    if (!p) return
    const before = p.amount
    p.lines = lines.map((l) => ({ ...l, qty: l.n != null ? qtyText(l.n, st.items.find((i) => i.id === l.itemId)?.unit) : l.qty }))
    p.amount = Math.round(p.lines.reduce((n, l) => n + (l.price || 0) * (l.n || 0), 0) * 100) / 100
    if (p.step === 2) p.step = 1
    p.late = false
    p.note = `Changed ${NOW} · waiting for ${p.supplier} to confirm`
    const me = meOf(st.role)
    p.log.push({ date: NOW, who: me, text: `Changed · ${fmtMoney(before)} → ${fmtMoney(p.amount)} · sent to ${p.supplier}` })
    addHist(st, p.jobId, { who: me, kind: 'material', title: `${p.id} changed · sent to ${p.supplier}`, detail: p.lines.map((l) => `${l.item} ${l.qty}`).join(' · '), ref: { t: 'po', id: p.id } })
  }, 'PO changed', { sub: 'The change went to the supplier. It waits for them to confirm again.' })
  if (mailLive()) void emailPO(id, { changed: true })
}

export function MaterialPOModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const p = s.pos.find((x) => x.id === id)
  const [eta, setEta] = React.useState('Thu')
  const [said, setSaid] = React.useState('')
  const [back, setBack] = React.useState('Tomorrow')
  const [fu, setFu] = React.useState(false)
  /* changing it after it went out: the lines are worked on here, then the change goes to the supplier */
  const [edit, setEdit] = React.useState<POLine[] | null>(null)
  /* cancelling it: the email to the store, looked at (and typed over) before anything goes */
  const [cxl, setCxl] = React.useState<null | { subject: string; message: string }>(null)
  /* (Dec 24) not approved: why, typed before it goes back */
  const [no, setNo] = React.useState<string | null>(null)
  if (!p) return null
  const waiting = !!p.approval && !p.approval.ok && !p.approval.no
  const approver = poApprovers(s).includes(meOf(s.role))
  const canChange = (p.step === 1 || p.step === 2) && allowedFor(s.role, 'po') && p.kind !== 'tile'
  const editTotal = edit ? edit.reduce((n, l) => n + (l.price || 0) * (l.n || 0), 0) : 0
  const job = s.jobs[p.jobId]
  const cancelled = /cancelled/i.test(p.note)
  const tile = p.kind === 'tile'
  /* the client's tile, delivered on our PO: no bill to come — it ends when it's all here */
  const bills = billsUs(p)
  const part = p.lines.some((l) => (l.got || 0) > 0) && p.step < 3
  /* (Dec 10) one ordered outside Tile OS and logged here: it was ordered, not sent */
  const first = p.outside ? 'Ordered' : 'Sent'
  const steps = (bills ? [first, 'Confirmed', 'Delivered', 'Bill in', 'Paid'] : [first, 'Confirmed', 'Delivered']).map((label, i) => {
    const at = p.step - 1
    return { key: label, label, state: (cancelled ? 'future' : i < at ? 'done' : i === at ? (p.late && i === 1 ? 'blocked' : 'current') : 'future') as any, sub: i === 1 && p.step <= 2 ? p.eta : i === 2 && part ? 'Part came' : undefined }
  })
  /* the same top as every window: what it is and its project, the PO and who it's to, and one box of short lines */
  const ms = matStatus(p)
  const header = (
    <WinHead
      kind={{ icon: <Package />, label: tile ? 'Tile PO' : 'Materials PO' }}
      place={job?.name || 'Company'}
      onPlace={job ? () => s.open({ t: 'job', id: p.jobId, tab: 'materials' }) : undefined}
      title={`${p.id} · ${p.supplier}`}
      sub={tile ? `${p.what} · ${p.more ? (bills ? 'more tile. We buy it' : 'more of the client’s tile') : bills ? 'tile we buy' : 'the client’s tile · delivery'}` : p.what}
      attrs={{ 'data-po-win': p.id }}
      /* one rare thing under ···: call it off (before it's here) */
      more={!cancelled && p.step < 3 && allowedFor(s.role, 'po') ? (
        <Menu align="end" width={240} trigger={<button aria-label="More" title="More" className={WIN_ROUND} data-po-more><MoreHorizontal /></button>}>
          <MenuItem danger icon={<XCircle className="h-4 w-4" />} onSelect={() => setCxl(cancelWords(s, p))} data-po-cancel>Cancel the order</MenuItem>
        </Menu>
      ) : undefined}
      lines={<>
        <WinLine k="status" label="Status"><span className={cn('min-w-0 text-[0.9375rem] leading-snug', toneCls(ms.tone === 'bad' ? 'late' : ms.tone === 'warn' ? 'warn' : ms.tone === 'ok' ? 'ok' : undefined))} data-po-status>{ms.label}</span></WinLine>
        {p.eta && !cancelled && p.step < 3 && <WinLine k="when" label="Coming"><span className={cn('text-[0.9375rem]', p.late ? 'font-medium text-bad-600' : 'text-ink')}>{p.eta}</span></WinLine>}
        <WinLine k="money" label="Total">{bills ? <b className="text-[0.9375rem] font-semibold tnum text-ink" data-po-total>{fmtMoney(p.amount)}</b> : <span className="text-[0.9375rem] text-muted">No prices. The client’s tile</span>}</WinLine>
        {p.storeRef && <WinLine k="ref" label="Their order"><span className="text-[0.9375rem] font-medium text-ink">{p.storeRef}</span></WinLine>}
        {p.why && <WinLine k="why" label="Why"><span className="text-[0.9375rem] text-ink" data-po-why>{p.why}</span></WinLine>}
        {p.batch && (() => { const mates = s.pos.filter((x) => x.batch === p.batch && x.id !== p.id); return mates.length ? <WinLine k="batch" label="One order"><span className="text-[0.9375rem] text-ink" data-po-batch>With {mates.map((x) => `${x.id} (${s.jobs[x.jobId]?.name || ''})`).join(', ')}</span></WinLine> : null })()}
        {p.approval && (
          <WinLine k="approval" label="Approval">
            <span className="text-[0.9375rem] text-ink" data-po-approval={p.approval.ok ? 'ok' : p.approval.no ? 'no' : 'waiting'}>
              {p.approval.ok ? `Approved by ${PEOPLE[p.approval.ok.by as PersonKey]?.short || p.approval.ok.by}` : p.approval.no ? `Not approved · ${p.approval.no}` : `Asked by ${PEOPLE[p.approval.by as PersonKey]?.short || p.approval.by} · ${p.approval.to.map((x) => PEOPLE[x as PersonKey]?.short || x).join(' or ')} approves`}
            </span>
          </WinLine>
        )}
        {p.outside && <WinLine k="mail" label="Email"><span className="text-[0.9375rem] text-muted" data-po-outside>Not sent. Ordered outside Tile OS</span></WinLine>}
        {p.step >= 1 && !cancelled && !p.outside && (
          <WinLine k="mail" label="Email">
            {mailLive() ? <MailedLine mailed={p.mailed} who={p.supplier} onSend={() => emailPO(p.id)} />
              : <button onClick={() => s.open({ t: 'email', what: { kind: 'po', poId: p.id } })} className="inline-flex items-center gap-1 text-left text-[0.9375rem] font-medium text-brand-700 hover:underline">The email {p.supplier} got</button>}
          </WinLine>
        )}
      </>}
    />
  )
  /* cancelling: one tap — it's cancelled, the email goes on the order's own thread, and the window closes by itself */
  const cancelIt = () => {
    const w = cxl
    setCxl(null)
    const live = mailLive() && supplierEmails(s, p.supplier).length > 0
    cancelPO(p.id, { quiet: live })
    if (live && w) void emailCancel(p.id, w)
    s.closeLevel(level)
  }
  const followable = !cancelled && (p.step === 1 || (p.step === 2 && p.late)) && mailLive() && allowedFor(s.role, 'po')
  const footer = cancelled ? <span className="text-[0.84375rem] text-muted">Cancelled. Kept for the record.</span> : waiting ? (
    /* (Dec 24, Jacob: "Require approval before sending an order") whoever approves: Approve and send, or not (why) */
    approver ? (no != null ? (
      <>
        <Button variant="ghost" icon={<ArrowLeft />} onClick={() => setNo(null)}>Back</Button>
        <input autoFocus value={no} onChange={(e) => setNo(e.target.value)} placeholder="Why not, in a few words" aria-label="Why it’s not approved" className="h-10 min-w-0 flex-1 rounded-[0.625rem] border border-line bg-pure px-3 text-[0.9375rem] outline-none focus:border-brand-300" data-po-no-why />
        <Button variant="danger" onClick={() => { declinePO(p.id, no); setNo(null) }} data-po-no-send>Send it back</Button>
      </>
    ) : (
      <>
        <Button variant="ghost" icon={<XCircle />} onClick={() => setNo('')} data-po-no>Not approved</Button>
        <div className="ml-auto" aria-hidden />
        <Button variant="primary" icon={<Send />} onClick={() => approvePO(p.id)} data-po-approve>{p.batch && s.pos.filter((x) => x.batch === p.batch && x.approval && !x.approval.ok && !x.approval.no).length > 1 ? `Approve all ${s.pos.filter((x) => x.batch === p.batch && x.approval && !x.approval.ok && !x.approval.no).length} and send` : `Approve and send to ${p.supplier}`}</Button>
      </>
    )) : <span className="text-[0.84375rem] text-muted" data-po-waiting>Waiting for {p.approval!.to.map((x) => PEOPLE[x as PersonKey]?.short || x).join(' or ')} to approve it.</span>
  ) : cxl ? (
    <>
      <Button variant="ghost" icon={<ArrowLeft />} onClick={() => setCxl(null)}>Back</Button>
      <div className="ml-auto" aria-hidden />
      <Button variant="danger" icon={<XCircle />} onClick={cancelIt} data-po-cancel-go>{mailLive() ? `Cancel it and email ${p.supplier}` : 'Cancel it'}</Button>
    </>
  ) : edit ? (
    <>
      <Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
      <span className="ml-auto text-[0.84375rem] text-muted">{fmtMoney(p.amount)} → <b className="font-semibold text-ink">{fmtMoney(editTotal)}</b></span>
      <Button variant="primary" icon={<Send />} disabled={!edit.length} onClick={() => { changePO(p.id, edit); setEdit(null) }}>Send the change to {p.supplier}</Button>
    </>
  ) : (
    <>
      {canChange && <Button variant="ghost" icon={<FilePen />} onClick={() => setEdit(p.lines.map((l) => ({ ...l, n: l.n ?? (Number(String(l.qty).match(/\d+/)?.[0]) || 1) })))}>Change it</Button>}
      {/* no answer yet: follow up by email, on the order's own email — the window closes once it went */}
      {followable && <POFollowUp po={p} onSent={() => s.closeLevel(level)} />}
      {p.step === 1 && (
        <>
          <span className="text-[0.84375rem] text-muted">They confirmed · arriving</span>
          <DatePresets value={eta} onPick={setEta} presets={['Tomorrow', 'Thu', 'Fri']} />
          <Button className="ml-auto" variant="primary" icon={<Check />} onClick={() => confirmPO(p.id, eta)}>Mark confirmed</Button>
        </>
      )}
      {p.step === 2 && (
        <>
          {p.late && !followable && (
            <Pop open={fu} onOpenChange={setFu} side="top" width={340} trigger={<Button>Log a follow-up</Button>}>
              <div className="text-[0.875rem] font-medium text-ink">What did {p.supplier} say?</div>
              <TextInput className="mt-2" value={said} onChange={(e) => setSaid(e.target.value)} placeholder="e.g. Ships Thursday" />
              <div className="mt-2.5"><DatePresets value={back} onPick={setBack} presets={['Tomorrow', 'Thu', 'Fri']} /></div>
              <div className="mt-3 flex justify-end"><Button size="sm" variant="primary" disabled={!said.trim()} onClick={() => { followUpPO(p.id, said.trim(), back); setSaid(''); setFu(false) }}>Save · back {back}</Button></div>
            </Pop>
          )}
          {/* it came: all of it — or part, how much of each, and the rest stays open on this PO */}
          <Button className="ml-auto" icon={<PackageCheck />} onClick={() => s.open({ t: 'popart', id: p.id })} data-part-came>Part came</Button>
          <Button variant="primary" icon={<Truck />} onClick={() => receivePO(p.id)}>{part ? 'The rest came' : 'Received, all here'}</Button>
        </>
      )}
      {p.step === 3 && (bills ? <Button className="ml-auto" variant="primary" onClick={() => poNext(p.id)}>Supplier bill received</Button> : <span className="ml-auto text-[0.84375rem] font-medium text-ok-700">All here. Nothing to pay, it’s the client’s tile.</span>)}
      {p.step === 4 && <Button className="ml-auto" variant="primary" onClick={() => poNext(p.id)}>Mark paid</Button>}
      {p.step >= 5 && <span className="text-[0.84375rem] text-ok-700">Paid.</span>}
    </>
  )
  return (
    <Modal level={level} size="lg" onClose={s.close} inlineClose header={header} footer={footer} title={p.id} bodyClass="px-6 pb-5 pt-2 max-sm:px-4">
      {/* cancelling: the words to the store, right here (type over them) — it goes on the order's own email, the lines
          under it as on the order. Nothing goes before the button */}
      {cxl && (
        <div className="mb-6 rounded-xl border border-bad-100 bg-bad-50/40 p-4" data-po-cancel-review>
          <div className="text-[0.9375rem] font-semibold text-ink">Cancel {p.id}?</div>
          {mailLive() ? (
            <>
              <div className="mb-3 mt-0.5 text-[0.8125rem] leading-snug text-muted" data-po-cancel-to>{supplierEmails(s, p.supplier).length ? <>To {supplierEmails(s, p.supplier).join(', ')} · on the same email as the order</> : `${p.supplier} has no email in Tile OS. Call them. Here it’s marked Cancelled and kept for the record.`}</div>
              {supplierEmails(s, p.supplier).length > 0 && <TextArea rows={8} value={cxl.message} onChange={(e) => setCxl({ ...cxl, message: e.target.value })} aria-label="The email" data-po-cancel-message />}
            </>
          ) : <div className="mt-0.5 text-[0.875rem] text-ink-2">Email isn’t set up in the app yet. Call {p.supplier} to cancel it. Here it’s marked Cancelled and kept for the record.</div>}
        </div>
      )}
      {/* where it is: sent → confirmed → delivered (→ bill in → paid) */}
      {cancelled ? <div className="mb-5 rounded-lg bg-wash-2 px-4 py-3 text-[0.875rem] text-ink-2">{p.note}</div> : <Path className="mb-6" steps={steps} />}
      {edit ? <POLinesEdit lines={edit} onChange={setEdit} /> : <POLines lines={p.lines} total={p.amount} priced={bills} />}
      <div className="mt-3 flex items-center gap-2 text-[0.84375rem] text-muted"><Truck className="h-4 w-4" />Deliver to {job?.address}</div>
      {p.memo && <div className="mt-2 rounded-lg bg-wash px-3 py-2 text-[0.84375rem] text-ink-2">{p.memo}</div>}
      <div className="mt-6 text-[0.8125rem] font-medium text-muted">Activity</div>
      <div className="-mx-2 mt-1">{[...p.log].reverse().map((l, i) => <ActivityRow key={i} compact jobId={p.jobId} e={{ date: l.date, who: l.who, kind: 'material', title: l.text, ref: { t: 'po', id: p.id } }} />)}</div>
    </Modal>
  )
}

/** the lines, while you change them: how many, the price, take one off, add an item */
function POLinesEdit({ lines, onChange }: { lines: POLine[]; onChange: (ls: POLine[]) => void }) {
  const s = useStore()
  const set = (i: number, patch: Partial<POLine>) => onChange(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  const num = (v: string) => Math.max(0, Number(v.replace(/[^0-9.]/g, '')) || 0)
  return (
    <div>
      <div className="mb-2 text-[0.8125rem] text-muted">Change how many, the price, take a line off or add one. The change goes to the supplier.</div>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem_6.5rem_6.5rem_2rem] gap-2 border-b border-line pb-2 text-[0.78125rem] font-medium text-muted max-sm:grid-cols-[minmax(0,1fr)_5rem_2rem]">
        <span>Item</span><span className="text-right">How many</span><span className="text-right max-sm:hidden">Price</span><span className="text-right max-sm:hidden">Amount</span><span />
      </div>
      {lines.map((l, i) => {
        const it = s.items.find((x) => x.id === l.itemId)
        return (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_6rem_6.5rem_6.5rem_2rem] items-center gap-2 border-b border-line-2 py-2 text-[0.875rem] max-sm:grid-cols-[minmax(0,1fr)_5rem_2rem]">
            <span className="flex min-w-0 items-center gap-2.5">{it && <ItemThumb item={it} size={30} />}<span className="truncate text-ink">{l.item}</span></span>
            <input aria-label={`How many ${l.item}`} inputMode="decimal" value={l.n ?? ''} onChange={(e) => set(i, { n: num(e.target.value) })} className="h-9 w-full rounded-[0.5rem] border border-line bg-white px-2 text-right text-[0.875rem] tnum focus:border-brand-300 focus:outline-none focus:ring-[0.1875rem] focus:ring-brand-50" />
            <input aria-label={`Price of ${l.item}`} inputMode="decimal" value={l.price ?? ''} onChange={(e) => set(i, { price: num(e.target.value) })} className="h-9 w-full rounded-[0.5rem] border border-line bg-white px-2 text-right text-[0.875rem] tnum focus:border-brand-300 focus:outline-none focus:ring-[0.1875rem] focus:ring-brand-50 max-sm:hidden" />
            <span className="text-right tnum text-ink max-sm:hidden">{fmtMoney((l.price || 0) * (l.n || 0))}</span>
            <button aria-label={`Take ${l.item} off`} onClick={() => onChange(lines.filter((_, k) => k !== i))} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-faint hover:bg-bad-50 hover:text-bad-600"><Trash2 className="h-4 w-4" /></button>
          </div>
        )
      })}
      <div className="mt-2"><ItemPicker types={['material']} label="Add an item" onPick={(it) => onChange([...lines, { item: it.name, itemId: it.id, n: 1, price: it.cost, qty: `1 ${it.unit}` }])} /></div>
    </div>
  )
}

function POLines({ lines, total, priced = true }: { lines: POLine[]; total: number; /** the client's tile: no prices */ priced?: boolean }) {
  const s = useStore()
  const came = lines.some((l) => l.got != null && l.got > 0)
  const COLS = priced ? 'grid-cols-[minmax(0,1fr)_6.875rem_6.25rem_6.875rem]' : 'grid-cols-[minmax(0,1fr)_6.875rem_8rem]'
  return (
    <div>
      <div className={cn('grid border-b border-line pb-2 text-[0.78125rem] font-medium text-muted max-sm:grid-cols-[minmax(0,1fr)_6rem]', COLS)}>
        <span>Item</span><span className="text-right">Qty</span>{priced ? <><span className="text-right max-sm:hidden">Price</span><span className="text-right max-sm:hidden">Amount</span></> : <span className="text-right max-sm:hidden">Came</span>}
      </div>
      {lines.map((l, i) => {
        const it = s.items.find((x) => x.id === l.itemId)
        const got = l.got || 0
        const all = l.n != null && got >= l.n
        return (
          <div key={i} className={cn('grid items-center border-b border-line-2 py-2.5 text-[0.875rem] max-sm:grid-cols-[minmax(0,1fr)_6rem]', COLS)} data-po-line={l.tag || i}>
            <span className="min-w-0">
              <span className="block truncate text-ink">{l.item}</span>
              {/* which QuickBooks item it books to — only accounting needs to see that */}
              {it && s.role === 'accounting' && <span className="block truncate text-[0.75rem] text-muted">QuickBooks · {it.qb}</span>}
              {priced && came && <span className={cn('block truncate text-[0.75rem]', all ? 'text-ok-700' : 'text-warn-700')}>{all ? 'All came' : got ? `${got} came · ${(l.n ?? 0) - got} to come` : 'Not yet'}</span>}
            </span>
            <span className="text-right tnum text-ink-2">{l.qty}</span>
            {priced ? (
              <>
                <span className="text-right tnum text-ink-2 max-sm:hidden">{l.price ? fmtMoney(l.price, { cents: l.price % 1 !== 0 }) : ''}</span>
                <span className="text-right tnum text-ink max-sm:hidden">{l.price && l.n ? fmtMoney(l.price * l.n) : ''}</span>
              </>
            ) : <span className={cn('text-right tnum max-sm:hidden', all ? 'font-medium text-ok-700' : got ? 'font-medium text-warn-700' : 'text-muted')}>{all ? 'All here' : got ? `${got} of ${l.n}` : 'Not yet'}</span>}
          </div>
        )
      })}
      {priced && <div className="flex justify-end gap-6 pt-3 text-[0.9375rem] font-semibold text-ink"><span>Total</span><span className="tnum">{fmtMoney(total)}</span></div>}
    </div>
  )
}

/* ================= an installer PO ================= */
/* ================= book the installer: pick him, look over his PO, send it ================= */
/* (Dec 25, 15:51, Jacob: "I can see right away the prices, and I can select, okay, I want this guy, and boom, it goes
 * out, right? But not always I want to go with the cheapest") one screen: every installer with his price and when he's
 * free, the PO of the one picked beside them, Send. Nothing is picked for you */
export function BookInstallerModal({ jobId, crew: first, level }: { jobId: string; crew?: PersonKey; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  useQbEstimates()
  const [crew, setCrew] = React.useState<PersonKey | undefined>(first)
  /* what was changed on his PO before it goes: amounts typed, lines taken off this time */
  const [typed, setTyped] = React.useState<Record<string, number>>({})
  const [out, setOut] = React.useState<string[]>([])
  const [num, setNum] = React.useState('')
  if (!job) return null
  const free = crewFree(s)
  const quotes = crewQuotes(s, jobId, free.map((f) => f.crew))
  const best = bestQuote(quotes)
  const { sold } = soldOf(s, jobId)
  const line = s.rules.laborPct || LABOR_LINE
  const keyOf = (l: IPOLine) => l.itemId || `d:${l.item.toLowerCase().slice(0, 60)}`
  const est = poFromEstimates(s, jobId, (id) => crewRate(s, crew, id))
  const lines = draftIPOLines(s, jobId, crew).filter((l) => !out.includes(keyOf(l))).map((l) => { const t = typed[`${crew}|${keyOf(l)}`]; return t == null ? l : { ...l, amount: t, rate: l.n ? Math.round((t / l.n) * 100) / 100 : undefined } })
  const total = lines.reduce((n, l) => n + l.amount, 0)
  const empty = lines.filter((l) => !l.amount).length
  const pct = sold ? Math.round((total / sold) * 100) : undefined
  /* (16:29, "how does the system know their number?") his number is on his page; not there yet: asked here once, and kept */
  const saved = crew ? phoneOf(s, crew) : ''
  const mailed = crew ? installerEmails(s, crew).length > 0 : false
  const asking = !!crew && !saved
  /* the job's estimate is still pending in QuickBooks: no yes yet, and nothing to make the PO from */
  const waits = !est && qbEstimatesCached() ? pendingFor(job, qbEstimatesCached()!) : []
  const keepNum = () => { if (crew && asking && isPhone(num)) s.commit((st) => { const m = st.team.find((x) => x.key === crew); if (m) m.phone = num.trim(); else st.team.push({ key: crew, first: PEOPLE[crew].name, phone: num.trim(), role: 'crew', status: 'active' }) }, undefined, { undo: false }) }
  const send = (go: boolean) => { keepNum(); if (crew && bookInstaller(jobId, crew, { send: go, lines })) s.close() }
  const never = (key: string, on: boolean, name: string) => s.commit((st) => { st.rules.noPay = { ...(st.rules.noPay || {}), [key]: on } }, on ? `${name}: never on a PO` : `${name}: back on POs`)
  const freeWord = (iso: string) => (iso === TODAY ? 'Free now' : `Free ${new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`)
  return (
    <Modal level={level} size="xl" onClose={s.close} title={`Pick the installer · ${job.name}`} inlineClose footer={crew ? (
      <div className="flex w-full items-center gap-2 max-sm:flex-wrap">
        <span className="mr-auto min-w-0 text-[0.875rem] text-muted max-sm:-order-1 max-sm:w-full" data-book-say>{empty ? <span className="font-medium text-warn-700">{empty} {empty === 1 ? 'line has' : 'lines have'} no price yet</span> : pct != null ? <span className={pct > line ? 'font-medium text-bad-600' : ''}>{pct}% of the {fmtMoney(sold)} estimate{pct > line ? ` · over ${line}%` : ''}</span> : null}</span>
        <Button onClick={() => send(false)} disabled={!lines.length} className="max-sm:w-full">Save for later</Button>
        <Button variant="primary" icon={<Send />} disabled={!lines.length || empty > 0 || (asking && (num.trim() ? !isPhone(num) : !mailed))} onClick={() => send(true)} className="max-sm:w-full" data-book-send>Send to {PEOPLE[crew].short} · {fmtMoney(total)}</Button>
      </div>
    ) : undefined}>
      {waits.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[0.875rem] bg-warn-50 px-4 py-3" data-book-pending>
          <span className="min-w-0 text-[0.9375rem] text-ink">{waits.length === 1 ? `Estimate${waits[0].doc ? ` #${waits[0].doc}` : ''} is` : 'Its estimates are'} still pending in QuickBooks.</span>
          <Button onClick={() => s.swap({ t: 'qbwon', ids: waits.map((x) => x.id), job: job.name, client: job.client })} data-book-got>We got it</Button>
        </div>
      )}
      <div className="grid grid-cols-[20rem_minmax(0,1fr)] items-start gap-6 max-md:grid-cols-1">
        <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-book-list>
          {quotes.map((q) => {
            const f = free.find((x) => x.crew === q.crew)!
            return (
              <button key={q.crew} type="button" aria-pressed={crew === q.crew} onClick={() => setCrew(crew === q.crew ? undefined : q.crew)} data-book-quote={q.crew} className={cn('flex w-full items-center gap-3 border-t border-line-2 px-4 py-3 text-left transition-colors first:border-t-0', /* a phone: the one picked, then his PO right under him; a tap on him brings the others back */ crew && crew !== q.crew && 'max-md:hidden', crew === q.crew && 'max-md:border-t-0', crew === q.crew ? 'bg-brand-50' : 'hover:bg-wash')}>
                <Avatar who={q.crew} size={32} />
                <span className="min-w-0 flex-1"><span className="block break-words text-[0.9375rem] font-medium text-ink">{PEOPLE[q.crew].name}</span><span className="block text-[0.8125rem] text-muted">{freeWord(f.iso)}{q === best && quotes.length > 1 ? ' · lowest' : ''}</span></span>
                <span className="shrink-0 text-right"><span className="block text-[0.9375rem] font-semibold tnum text-ink">{q.total ? fmtMoney(q.total) : 'No prices'}</span>{q.pct != null && <span className={cn('block text-[0.8125rem] tnum', q.over ? 'font-medium text-bad-600' : 'text-muted')}>{q.pct}%</span>}</span>
              </button>
            )
          })}
        </div>
        {!crew ? <div className="py-10 text-center text-[0.9375rem] text-muted max-md:hidden">Pick an installer to see his PO.</div> : (
          <div className="min-w-0">
            <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-book-po>
              <div className={cn(BOOK_GRID, 'h-10 bg-wash text-[0.8125rem] font-semibold text-ink-2 max-sm:hidden')}><span>Work</span><span className="text-right">Qty</span><span className="text-right">Rate</span><span className="text-right">Pay</span><span /></div>
              {lines.map((l) => {
                const k = keyOf(l)
                return (
                  <div key={`${crew}|${k}`} className={cn(BOOK_GRID, 'min-h-12 border-t border-line-2 py-1.5 text-[0.9375rem] max-sm:grid-cols-[minmax(0,1fr)_6rem_2.25rem]')} data-book-line={k}>
                    <span className="min-w-0 break-words text-ink">{l.item}<span className="block text-[0.8125rem] text-muted sm:hidden">{l.qty}{l.rate ? ` × ${fmtMoney(l.rate, { cents: l.rate % 1 !== 0 })}` : ''}</span></span>
                    <span className="text-right tnum text-ink-2 max-sm:hidden">{l.qty}</span>
                    <span className="text-right tnum text-ink-2 max-sm:hidden">{l.rate ? fmtMoney(l.rate, { cents: l.rate % 1 !== 0 }) : ''}</span>
                    <input inputMode="decimal" aria-label={`Pay for ${l.item}`} defaultValue={l.amount || ''} placeholder="Price" onBlur={(ev) => { const n = Number(ev.target.value.replace(/[^\d.]/g, '')); if (isFinite(n) && n !== l.amount) setTyped((t) => ({ ...t, [`${crew}|${k}`]: Math.round(n) })) }} className={cn('h-9 w-full rounded-lg border bg-white px-2 text-right tnum text-ink outline-none focus:border-brand-600', l.amount ? 'border-transparent hover:border-line' : 'border-[#e2b96f]')} />
                    <Menu align="end" width={260} trigger={<button type="button" aria-label={`Take ${l.item} off`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-faint hover:bg-wash hover:text-ink"><X className="h-4 w-4" /></button>}>
                      <MenuItem onSelect={() => setOut((o) => [...o, k])}>Take it off this PO</MenuItem>
                      <MenuItem onSelect={() => never(k, true, l.item)} data-book-never>Never pay installers for this</MenuItem>
                    </Menu>
                  </div>
                )
              })}
              {!lines.length && <div className="px-5 py-6 text-[0.9375rem] text-muted">Nothing to pay for yet. The approved estimate or the scope of work fills it in.</div>}
              <div className="flex justify-between border-t border-line bg-wash px-5 py-3 text-[1rem] font-semibold text-ink"><span>Total</span><span className="tnum" data-book-total>{fmtMoney(total)}</span></div>
            </div>
            {asking && (
              <div className="mt-4" data-book-phone>
                <div className="mb-1.5 text-[0.875rem] font-medium text-ink-2">{PEOPLE[crew].short}’s WhatsApp number</div>
                <PhoneInput value={num} onChange={setNum} label={`${PEOPLE[crew].short}’s WhatsApp number`} className="max-w-[18rem]" />
                <div className="mt-1.5 text-[0.8125rem] text-muted">Saved for next time.</div>
              </div>
            )}
            {est && (est.off.length > 0 || out.length > 0) && (
              <div className="mt-3 text-[0.875rem] text-muted" data-book-off>Not on it: {est.off.map((o) => <button key={o.key} type="button" className="mr-2 underline underline-offset-2 hover:text-ink" title="Put it back on POs" onClick={() => never(o.key, false, o.name)}>{o.name}</button>)}{out.length > 0 && <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => setOut([])}>Put back what you took off</button>}</div>
            )}
            {est && est.look.length > 0 && <div className="mt-2 text-[0.875rem] font-medium text-warn-700" data-book-look>The estimate has a discount: {est.look.join(', ')}. Check the lines.</div>}
          </div>
        )}
      </div>
    </Modal>
  )
}
const BOOK_GRID = 'grid grid-cols-[minmax(0,1fr)_5.5rem_4.5rem_6rem_2.25rem] items-center gap-x-3 pl-5 pr-2'

export function IPOModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const qb = useQb()
  const p = s.ipos.find((x) => x.id === id)
  /* changing a PO he already has: the lines are worked on here, then go to him as a new revision */
  const [draft, setDraft] = React.useState<IPOLine[] | null>(null)
  if (!p) return null
  const job = s.jobs[p.jobId]
  const editing = p.status === 'Draft' || !!draft
  const lines = draft || p.lines
  const setLines = (ls: IPOLine[]) => (draft ? setDraft(ls) : setIPOLines(p.id, ls))
  const ratio = poRatio(s, { jobId: p.jobId, lines, changes: p.changes })
  const total = ratio.total
  const name = PEOPLE[p.crew].name
  /* the same top as every window: the installer, where it stands, what we pay him. (Dec 8) Where it stands is said once,
     in Status — no steps drawn over the lines too. Its ··· has Delete this PO */
  const header = (
    <WinHead
      kind={{ icon: <HardHat />, label: 'Installer PO' }}
      remove={() => deleteIPO(p.id)}
      removeLabel="Delete this PO"
      place={job?.name || 'Company'}
      onPlace={job ? () => s.open({ t: 'job', id: p.jobId }) : undefined}
      title={`${p.id}${p.rev ? ` · rev ${p.rev}` : ''} · ${name}`}
      sub={job?.address && job.address !== job.name ? job.address : undefined}
      attrs={{ 'data-ipo-win': p.id }}
      lines={<>
        {/* (Dec 8) who he is is in its name (IPO-119 · Philip): not said again */}
        <WinLine k="status" label="Status">{p.status === 'Sent' && p.missed ? <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-ipo-missed><span className="text-[0.9375rem] font-medium text-warn-700">It didn’t reach {PEOPLE[p.crew].short}: {p.missed}</span><Button size="sm" onClick={() => void import('./posend').then((m) => m.deliverIPO(p.id))}>Send again</Button></span> : <span className={cn('min-w-0 text-[0.9375rem]', toneCls(p.status === 'Accepted' ? 'ok' : p.status === 'Rejected' ? 'late' : p.status === 'Sent' ? 'warn' : 'quiet'))} data-ipo-status>{p.status === 'Accepted' ? `Accepted ${p.date || ''}`.trim() : p.status === 'Sent' ? `Sent · waiting for ${PEOPLE[p.crew].short}’s yes` : p.status === 'Rejected' ? `Turned down${p.reason ? ` · ${p.reason.toLowerCase()}` : ''}` : 'Draft, not sent yet'}</span>}</WinLine>
        <WinLine k="money" label="What we pay"><span className="text-[0.9375rem]"><b className="font-semibold tnum text-ink" data-ipo-total>{fmtMoney(total)}</b>{smp(' · sample amounts') ? <span className="text-muted">{smp(' · sample amounts')}</span> : null}</span></WinLine>
        {p.status !== 'Draft' && mailLive() && <WinLine k="mail" label="Email"><MailedLine mailed={p.mailed} who={PEOPLE[p.crew].short} onSend={() => import('./posend').then((m) => m.deliverIPO(p.id)).then(() => true)} /></WinLine>}
        {p.status !== 'Draft' && (qb.connected || p.qb) && <WinLine k="qb" label="QuickBooks"><IPOQb p={p} /></WinLine>}
      </>}
    />
  )
  const footer = (
    <>
      {p.status === 'Draft' && (
        <>
          <Menu align="start" width={260} trigger={<Button>Change installer</Button>}>
            <MenuLabel>Draft it for someone else</MenuLabel>
            {CREWS.filter((c) => c !== p.crew).map((c) => <MenuItem key={c} icon={<Avatar who={c} size={20} />} onSelect={() => s.swap({ t: 'book', jobId: p.jobId, crew: c })}>{PEOPLE[c].name}</MenuItem>)}
          </Menu>
          <Button className="ml-auto" variant="primary" icon={<Send />} onClick={() => sendDraftIPO(p.id)}>Send PO to {PEOPLE[p.crew].short}</Button>
        </>
      )}
      {draft && (
        <>
          <Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button>
          <span className="ml-auto text-[0.84375rem] text-muted">{fmtMoney(ipoTotal(p))} → <b className="font-semibold text-ink">{fmtMoney(total)}</b></span>
          <Button variant="primary" icon={<Send />} onClick={() => { setIPOLines(p.id, draft, { revise: true }); setDraft(null) }}>Send revision {(p.rev || 1) + 1} to {PEOPLE[p.crew].short}</Button>
        </>
      )}
      {!draft && p.status === 'Sent' && (
        /* his answer — the same three buttons as on the step "Did the installer say yes?" */
        <>
          <Button variant="ghost" icon={<FilePen />} onClick={() => setDraft(p.lines.map((l) => ({ ...l })))}>Change it</Button>
          <div className="ml-auto" aria-hidden />
          {job && <InstallerAnswer ipo={p} job={job} />}
        </>
      )}
      {/* (Dec 8) where it stands is said once, in Status — not again next to its button */}
      {!draft && p.status === 'Accepted' && <Button className="ml-auto" icon={<FilePen />} onClick={() => setDraft(p.lines.map((l) => ({ ...l })))}>Revise the PO</Button>}
      {p.status === 'Rejected' && <Button className="ml-auto" variant="primary" onClick={() => s.swap({ t: 'book', jobId: p.jobId })}>Pick another installer</Button>}
    </>
  )
  return (
    <Modal level={level} size="lg" onClose={s.close} inlineClose header={header} footer={footer} title={p.id} bodyClass="px-6 pb-5 pt-2 max-sm:px-4">
      <IPOSheet p={p} lines={lines} editing={editing} ratio={ratio} onChange={setLines} />
      <IPOPay p={p} total={total} />
      <IPOHistory p={p} />
    </Modal>
  )
}

/* His PO next to what we sell the work for, line by line — the same in the flow (this window) as on Billing. On top,
 * staying put while the lines scroll: the share of the whole estimate on a bar with the company's line, and the column
 * names. Each line: the work, how much, his rate, what we pay him, what the estimate gets for that work, and the share
 * (red past the line). Then the change orders, the rest of the estimate (not his work) and the total. While it's a
 * draft (or being changed) the work, quantity, rate and lump sums are typed right in the line. On a phone each line
 * stacks: the work, then the numbers, then what we sell it for and the share. */
/** its copy in QuickBooks: there, with its number — or not yet, why, and what to do about it */
function IPOQb({ p }: { p: IPO }) {
  const s = useStore()
  const [busy, setBusy] = React.useState(false)
  const again = () => { setBusy(true); void pushIPO(p.id, { say: true }).finally(() => setBusy(false)) }
  if (p.qb?.id && !p.qb.error) return <a href={`https://app.qbo.intuit.com/app/purchaseorder?txnId=${encodeURIComponent(p.qb.id)}`} target="_blank" rel="noopener noreferrer" className="text-[0.9375rem] text-ink underline-offset-2 hover:underline" data-ipo-qb="in">{p.qb.closed ? 'Closed' : p.qb.doc || 'It’s there'}</a>
  if (p.qb?.error === 'novendor') return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2" data-ipo-qb="who">
      {vendorChoices.length
        ? <span className="min-w-[14rem] flex-1"><SearchSelect label={`Which vendor is ${PEOPLE[p.crew].short}?`} value="" onChange={(v) => { if (!v) return; s.commit((st) => { st.rules.qbVendors = { ...(st.rules.qbVendors || {}), [v]: p.crew } }, undefined, { undo: false }); again() }} options={vendorChoices.map((v) => ({ key: v.id, label: v.name }))} placeholder={`Which vendor is ${PEOPLE[p.crew].short}?`} /></span>
        : <Button size="sm" disabled={busy} onClick={again}>{busy ? 'Looking' : `Pick ${PEOPLE[p.crew].short} in QuickBooks`}</Button>}
    </span>
  )
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.9375rem]" data-ipo-qb="out">
      <span className={p.qb?.error ? 'font-medium text-warn-700' : 'text-muted'}>{busy ? 'Going in' : p.qb?.error ? `Not there yet. ${p.qb.error}` : 'Not there yet'}</span>
      {!busy && p.status !== 'Rejected' && <Button size="sm" onClick={again} data-ipo-qb-again>{p.qb?.error ? 'Try again' : 'Put it in'}</Button>}
    </span>
  )
}
const IPO_GRID = 'grid grid-cols-[minmax(0,1fr)_5.25rem_5.25rem_6.25rem_6.75rem_3.75rem_2rem] items-center gap-x-2 max-sm:grid-cols-[1fr_1fr_1fr_2rem]'
/** (Dec 8) no estimate to set it against: just his lines — the work, how much, his rate, what we pay him */
const IPO_GRID_PLAIN = 'grid grid-cols-[minmax(0,1fr)_5.25rem_5.25rem_6.25rem_2rem] items-center gap-x-2 max-sm:grid-cols-[1fr_1fr_1fr_2rem]'
function IPOSheet({ p, lines, editing, ratio, onChange }: { p: IPO; lines: IPOLine[]; editing: boolean; ratio: Ratio; onChange: (ls: IPOLine[]) => void }) {
  const s = useStore()
  const set = (i: number, patch: Partial<IPOLine>) => {
    const next = lines.map((l, j) => {
      if (j !== i) return l
      const m = { ...l, ...patch }
      if (m.n != null && m.rate != null && (patch.n != null || patch.rate != null)) {
        m.amount = Math.round(m.n * m.rate)
        m.qty = `${m.n.toLocaleString('en-US')} ${(l.qty.match(/[A-Za-z].*$/) || ['SF'])[0]}`
      }
      return m
    })
    onChange(next)
  }
  const share = (pct?: number, extra?: string) => <span className={cn('block text-right text-[0.875rem] tnum', pct == null ? 'text-faint' : pct > ratio.line ? 'font-semibold text-bad-600' : 'text-ink-2', extra)}>{pct != null ? `${pct}%` : ''}</span>
  const money = (n?: number | null, cls = 'text-ink-2', extra?: string) => <span className={cn('block text-right text-[0.875rem] tnum', n ? cls : 'text-faint', extra)}>{n ? fmtMoney(n) : ''}</span>
  const lineSold = ratio.lines.reduce((n, l) => n + (l.sold || 0), 0)
  const rest = ratio.estimate ? Math.max(0, ratio.estimate - lineSold) : 0
  const cos = p.changes.map((c) => {
    const m = s.money.find((x) => x.jobId === p.jobId && x.kind === 'change' && x.title.startsWith(c.co))
    const sold = m ? m.amount || m.meta?.estimate || 0 : 0
    return { c, sold, pct: sold ? Math.round((c.amount / sold) * 100) : undefined }
  })
  const tone = !ratio.sold ? 'neutral' : ratio.over ? 'bad' : ratio.pct > ratio.line - 5 ? 'warn' : 'ok'
  /* (Dec 8) with no estimate yet there's nothing to set it against: no box saying so, no empty columns */
  const est = !!ratio.sold
  const G = est ? IPO_GRID : IPO_GRID_PLAIN
  const phoneSub = (sold?: number | null, pct?: number) => (sold ? <span className="col-span-4 text-[0.75rem] text-muted sm:hidden">We sell it for {fmtMoney(sold)}{pct != null ? <> · <span className={pct > ratio.line ? 'font-semibold text-bad-600' : ''}>{pct}%</span></> : null}</span> : null)
  return (
    <div data-ipo-sheet>
      {/* stays on top while the lines scroll */}
      <div className="sticky -top-5 z-10 -mx-6 -mt-5 bg-white px-6 pt-5 max-sm:-mx-4 max-sm:px-4" data-ipo-top>
        {ratio.sold ? (
          <div className="rounded-xl border border-line px-4 py-3" data-ipo-ratio>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="text-[0.9375rem] text-ink">His PO is <b className={cn('font-bold tnum', tone === 'bad' ? 'text-bad-700' : tone === 'warn' ? 'text-warn-700' : 'text-ok-700')}>{ratio.pct}%</b> of the estimate</span>
              <span className="text-[0.8125rem] tnum text-muted">{fmtMoney(ratio.total)} of {fmtMoney(ratio.sold)} · keep it under {ratio.line}%</span>
            </div>
            <div className="relative mt-2.5 h-2 rounded-full bg-wash-2">
              <div className={cn('h-full rounded-full transition-all', tone === 'bad' ? 'bg-bad-500' : tone === 'warn' ? 'bg-warn-500' : 'bg-ok-500')} style={{ width: `${Math.min(100, Math.max(2, ratio.pct))}%` }} />
              <span className="absolute -bottom-1 -top-1 w-[0.1875rem] rounded-full bg-ink" style={{ left: `calc(${ratio.line}% - 0.09375rem)` }} title={`The line: ${ratio.line}% of the estimate`} />
            </div>
          </div>
        ) : null}
        <div className={cn(G, est && 'mt-4', 'border-b border-line pb-2 text-[0.75rem] font-medium text-muted max-sm:hidden')}>
          <span>Work</span><span className="text-right">Qty</span><span className="text-right">His rate</span><span className="text-right">His PO</span>{est && <><span className="text-right">We sell it for</span><span className="text-right">Share</span></>}<span />
        </div>
      </div>
      {lines.map((l, i) => {
        const r = ratio.lines[i]
        return (
          <div key={i} className={cn(G, 'min-h-[3rem] border-b border-line-2 py-2 max-sm:gap-y-1.5')} data-ipo-row={i}>
            <span className="min-w-0 max-sm:col-span-3">
              {editing ? <NumField text value={l.item} onSave={(v) => set(i, { item: String(v) || l.item })} className="w-full text-left" label="Work" /> : <span className="block truncate text-[0.875rem] text-ink">{l.item}</span>}
            </span>
            {editing ? (
              <>
                {l.n != null ? <NumField value={l.n} onSave={(v) => set(i, { n: Number(v) || 0 })} label="Quantity" className="max-sm:row-start-2" /> : <span className="text-right text-[0.8125rem] text-muted max-sm:row-start-2 max-sm:text-left">{l.qty}</span>}
                {l.rate != null ? <NumField value={l.rate} money onSave={(v) => set(i, { rate: Number(v) || 0 })} label="Rate" className="max-sm:row-start-2" /> : <span className="text-right text-[0.8125rem] text-faint max-sm:row-start-2"></span>}
                {l.n != null && l.rate != null ? <span className="text-right text-[0.875rem] font-semibold tnum text-ink max-sm:row-start-2">{fmtMoney(l.amount)}</span> : <NumField value={l.amount} money onSave={(v) => set(i, { amount: Math.round(Number(v) || 0) })} label="Amount" className="max-sm:row-start-2" />}
              </>
            ) : (
              <>
                <span className="text-right text-[0.875rem] tnum text-ink-2 max-sm:row-start-2 max-sm:text-left">{l.qty}</span>
                <span className={cn('text-right text-[0.875rem] tnum max-sm:row-start-2', l.rate ? 'text-ink-2' : 'text-faint')}>{l.rate ? fmtMoney(l.rate, { cents: l.rate % 1 !== 0 }) : ''}</span>
                <span className="text-right text-[0.875rem] font-semibold tnum text-ink max-sm:row-start-2">{fmtMoney(l.amount)}</span>
              </>
            )}
            {est && money(r?.sold, 'text-ink-2', 'max-sm:hidden')}
            {est && share(r?.pct, 'max-sm:hidden')}
            {editing ? (
              <button aria-label="Take the line off" onClick={() => onChange(lines.filter((_, j) => j !== i))} className="inline-flex h-8 w-8 items-center justify-center justify-self-end rounded-md text-faint hover:bg-wash-2 hover:text-bad-600 max-sm:col-start-4 max-sm:row-start-1"><Trash2 className="h-4 w-4" /></button>
            ) : <span className="max-sm:hidden" />}
            {phoneSub(r?.sold, r?.pct)}
          </div>
        )
      })}
      {editing && <button onClick={() => onChange([...lines, { item: 'Extra work', qty: 'Lump sum', amount: 0 }])} className="mt-2 inline-flex items-center gap-1.5 rounded-md px-1 py-1.5 text-[0.8125rem] font-semibold text-brand-600 hover:underline"><Plus className="h-4 w-4" />Add a line</button>}
      {cos.map(({ c, sold, pct }) => (
        <div key={c.co} className={cn(G, 'min-h-[3rem] border-b border-line-2 py-2 max-sm:gap-y-1')} data-ipo-co={c.co}>
          <span className="min-w-0 max-sm:col-span-4"><span className="block truncate text-[0.875rem] text-ink">{c.co} · {c.text}</span>{c.status === 'pending' && <span className="block text-[0.75rem] text-muted">Waiting for the client’s yes, not counted yet</span>}</span>
          <span className="text-right text-[0.875rem] tnum text-ink-2 max-sm:text-left">{c.qty}</span>
          <span />
          <span className={cn('text-right text-[0.875rem] tnum', c.status === 'pending' ? 'text-muted' : 'font-semibold text-ink')}>{fmtMoney(c.amount)}</span>
          {est && money(sold, 'text-ink-2', 'max-sm:hidden')}
          {est && share(pct, 'max-sm:hidden')}
          <span className="max-sm:hidden" />
          {est && phoneSub(sold, pct)}
        </div>
      ))}
      {est && rest > 0 && (
        <div className={cn(G, 'min-h-[3rem] border-b border-line-2 py-2')} data-ipo-rest>
          <span className="min-w-0 max-sm:col-span-3"><span className="block truncate text-[0.875rem] text-muted">The rest of the estimate</span><span className="block truncate text-[0.75rem] text-faint">Materials and the general lines, not his work</span></span>
          <span className="max-sm:hidden" /><span className="max-sm:hidden" /><span className="max-sm:hidden" />
          {money(rest, 'text-muted', 'max-sm:col-start-4 max-sm:row-start-1')}
          <span className="max-sm:hidden" /><span className="max-sm:hidden" />
        </div>
      )}
      <div className={cn(G, 'min-h-[3rem] py-2.5 text-[0.9375rem] font-semibold')} data-ipo-total>
        <span className="text-ink max-sm:col-span-2">Total</span>
        <span className="max-sm:hidden" /><span className="max-sm:hidden" />
        <span className="text-right tnum text-ink max-sm:col-span-2">{fmtMoney(ratio.total)}</span>
        {est && <span className="text-right tnum text-ink-2 max-sm:hidden">{fmtMoney(ratio.sold)}</span>}
        {est && <span className={cn('text-right tnum max-sm:hidden', tone === 'bad' ? 'text-bad-600' : 'text-ink')}>{`${ratio.pct}%`}</span>}
        <span className="max-sm:hidden" />
        {ratio.sold ? <span className="col-span-4 text-[0.75rem] font-normal text-muted sm:hidden">We sell it for {fmtMoney(ratio.sold)} · <span className={tone === 'bad' ? 'font-semibold text-bad-600' : ''}>{ratio.pct}%</span></span> : null}
      </div>
    </div>
  )
}
/** (Dec 8) what happened with it, newest first — the last few, the rest a tap away */
function IPOHistory({ p }: { p: IPO }) {
  const [all, setAll] = React.useState(false)
  const log = [...p.log].reverse()
  if (!log.length) return null
  const shown = all ? log : log.slice(0, 3)
  return (
    <div className="mt-6" data-ipo-history={log.length}>
      <div className="text-[0.8125rem] font-medium text-muted">History</div>
      <div className="-mx-2 mt-1">{shown.map((l, i) => <ActivityRow key={i} compact jobId={p.jobId} e={{ date: l.date, who: l.who, kind: 'schedule', title: l.text, ref: { t: 'ipo', id: p.id } }} />)}</div>
      {log.length > shown.length && <button type="button" onClick={() => setAll(true)} className="mt-1 text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-ipo-history-all>Show all {log.length}</button>}
    </div>
  )
}

/** a number (or a few words) that saves when you leave the box */
function NumField({ value, onSave, money, text, label, className }: { value: number | string; onSave: (v: number | string) => void; money?: boolean; text?: boolean; label: string; className?: string }) {
  const [v, setV] = React.useState(String(value))
  React.useEffect(() => setV(String(value)), [value])
  return (
    <span className={cn('relative block', className)}>
      {money && <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[0.8125rem] text-faint">$</span>}
      <TextInput
        aria-label={label}
        inputMode={text ? undefined : 'decimal'}
        value={v}
        onChange={(e) => setV(text ? e.target.value : e.target.value.replace(/[^\d.]/g, ''))}
        onBlur={() => { if (v !== String(value)) onSave(text ? v.trim() : Number(v)) }}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        className={cn('h-9', text ? 'text-[0.875rem]' : 'text-right tnum', money && 'pl-6')}
      />
    </span>
  )
}

/** what we've paid him on this PO, week by week, from the daily updates */
function IPOPay({ p, total }: { p: IPO; total: number }) {
  const s = useStore()
  if (p.status !== 'Accepted' || !['owner', 'accounting', 'pm'].includes(s.role)) return null
  const weeks = PAY_WEEKS.map((w) => {
    const r = payRow(s, p.crew, w)
    const amount = r ? r.calc.lines.filter((l) => l.jobId === p.jobId).reduce((n, l) => n + (l.amount || 0), 0) : 0
    return { w, r, amount }
  }).filter((x) => x.amount > 0)
  const earlier = PAID_EARLIER[p.id] || 0
  if (!weeks.length && !earlier) return null
  const paid = earlier + weeks.filter((x) => x.r && ['approved', 'paid'].includes(x.r.state)).reduce((n, x) => n + x.amount, 0)
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between">
        <span className="text-[0.8125rem] font-medium text-muted">Weekly pay · from the daily updates</span>
        <span className="text-[0.8125rem] tnum text-muted">Paid <b className="font-semibold text-ink">{fmtMoney(paid)}</b> of {fmtMoney(total)}</span>
      </div>
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-wash-2"><span className="bg-ok-500" style={{ width: `${Math.min(100, (paid / total) * 100)}%` }} /></div>
      <div className="mt-2 flex flex-col">
        {earlier > 0 && (
          <div className="flex items-center gap-3 border-b border-line-2 py-2.5 text-[0.875rem]">
            <span className="flex-1 text-ink">{shiftText('Before Sep 14')} <span className="text-muted">· in QuickBooks</span></span>
            <Status tone="ok">Paid</Status>
            <span className="w-[5.625rem] text-right font-semibold tnum text-ink">{fmtMoney(earlier)}</span>
          </div>
        )}
        {weeks.map(({ w, r, amount }) => (
          <button key={w.key} onClick={() => s.open({ t: 'pay', crew: p.crew, week: w.key })} className="flex items-center gap-3 border-b border-line-2 py-2.5 text-left text-[0.875rem] last:border-0 row-hover">
            <span className="flex-1 text-ink">Week of {w.label}</span>
            {r && <Status tone={PAY_STATE[r.state].tone}>{PAY_STATE[r.state].label}</Status>}
            <span className="w-[5.625rem] text-right font-semibold tnum text-ink">{fmtMoney(amount)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/* ================= a new PO, priced from our items ================= */
type DraftLine = { itemId: string; n: number; price: number }
export function NewPOModal({ jobId, prefill, fromEstimate, fromTakeoff, fromTask, level }: { jobId?: string; prefill?: any; fromEstimate?: boolean; fromTakeoff?: boolean; /** (Dec 18) opened from a to-do's Order: sent, the to-do is done */ fromTask?: string; level: number }) {
  const s = useStore()
  const [job, setJob] = React.useState(jobId || '')
  const groups = job ? materialsFromEstimate(s, job) : []
  /* what the scope still needs, split by who we buy it from */
  const take = job ? takeoff(s, job) : null
  const missing = take ? take.lines.filter((l) => l.toOrder > 0) : []
  const byVendor = Array.from(new Set(missing.map((l) => s.items.find((i) => i.id === l.itemId)?.vendor || 'Infinity'))).map((v) => ({
    vendor: v,
    lines: missing.filter((l) => (s.items.find((i) => i.id === l.itemId)?.vendor || 'Infinity') === v).map((l) => ({ itemId: l.itemId, n: l.toOrder, price: s.items.find((i) => i.id === l.itemId)?.cost || 0 })),
  }))
  const useTake = !!fromTakeoff || (!prefill && !fromEstimate && missing.length > 0)
  const pickVendor = prefill?.supplier || (useTake && byVendor[0]?.vendor) || (fromEstimate && groups[0]?.vendor) || 'Infinity'
  const [vendor, setVendor] = React.useState<string>(pickVendor)
  const fromPrefill = (): DraftLine[] => {
    const find = (name: string) => s.items.find((i) => i.type === 'material' && (i.name.toLowerCase().includes(name.toLowerCase().split(' ·')[0].split(' ')[0]) || name.toLowerCase().includes(i.name.toLowerCase().split(' ·')[0].split(' ')[0])))
    if (prefill?.lines) return prefill.lines.map((l: any) => { const it = find(l.item); return { itemId: it?.id || 'm-thinset', n: Number(String(l.qty).replace(/[^0-9.]/g, '')) || 1, price: it?.cost || 0 } })
    if (useTake) return (byVendor.find((g) => g.vendor === pickVendor) || byVendor[0])?.lines || []
    if (fromEstimate && groups.length) return (groups.find((g) => g.vendor === pickVendor) || groups[0]).lines.map((l) => ({ itemId: l.itemId!, n: l.n || 1, price: l.price || 0 }))
    return []
  }
  const [lines, setLines] = React.useState<DraftLine[]>(fromPrefill)
  /* (Dec 24) the setup changed while this is open (Change how it's set): the lines worked out again — unless they were
     changed here by hand */
  const auto = useTake ? (byVendor.find((g) => g.vendor === vendor) || byVendor[0])?.lines || [] : null
  const autoSig = auto ? JSON.stringify(auto) : ''
  const lastAuto = React.useRef(autoSig)
  React.useEffect(() => {
    if (!auto || autoSig === lastAuto.current) return
    const was = lastAuto.current
    lastAuto.current = autoSig
    setLines((L) => (JSON.stringify(L) === was ? auto : L))
  }, [autoSig]) // eslint-disable-line react-hooks/exhaustive-deps
  const [needed, setNeeded] = React.useState('Thu')
  /* (Dec 8) why we're ordering: the job's first order says so by itself (the short tile: ran short); another order
     waits for it */
  const [whyPicked, setWhy] = React.useState<Why | null>(null)
  const why = whyPicked ?? (prefill?.addQty ? { key: 'short', note: '' } : job && !prefill?.replaces && ordersBefore(s.pos, job, false) === 0 ? { key: 'first', note: '' } : null)
  const total = lines.reduce((n, l) => n + l.n * l.price, 0)
  const j = s.jobs[job]
  /* (Dec 24, Jacob: "Prevent duplicate orders") the same items on an order still open with this supplier: said, and
     ordered again only when ticked */
  const dupes = job ? sameOrders(s, job, vendor, lines.map((l) => l.itemId)) : []
  const [again, setAgain] = React.useState(false)
  /* (Dec 24) anyone but whoever approves: it goes to them first */
  const ask = poNeedsApproval(s)
  const approverNames = poApprovers(s).map((p) => PEOPLE[p]?.short || p).join(' or ')
  const send = () => {
    const ls = lines.map((l) => {
      const it = s.items.find((i) => i.id === l.itemId)!
      return { item: it.name, qty: `${l.n} ${it.unit}${l.n === 1 || it.unit === 'LS' ? '' : 's'}`, itemId: it.id, n: l.n, price: l.price }
    })
    const ids = lines.map((l) => l.itemId)
    const what = prefill?.what || (ids.some((i) => i === 'm-sand' || i === 'm-portland') ? 'Floor prep' : ids.some((i) => i === 'm-board' || i === 'm-wp') ? 'Board and waterproofing' : ids.every((i) => /jolly|trim|edge/.test(i)) ? 'Metal edges' : 'Materials')
    createPO(job, { supplier: vendor, lines: ls, amount: Math.round(total), what, neededBy: needed, replaces: prefill?.replaces, tag: prefill?.tag, addQty: prefill?.addQty, why: whyWords(why) || undefined })
    /* (Dec 18) the to-do it was made from is done: the PO itself is followed from here (Receive, Chase it) */
    if (fromTask) { const st = useStore.getState(); if (st.tasks.some((x) => x.id === fromTask && x.state !== 'done')) st.completeTask(fromTask, `Ordered from ${vendor}`) }
  }
  /* the supplier: one dropdown, with what each one has for this project */
  const pickVendor2 = (v: string) => {
    setVendor(v)
    if (useTake) { const t = byVendor.find((x) => x.vendor === v); lastAuto.current = JSON.stringify(t ? t.lines : []); setLines(t ? t.lines : []); return }
    const g = groups.find((x) => x.vendor === v)
    if (g) setLines(g.lines.map((l) => ({ itemId: l.itemId!, n: l.n || 1, price: l.price || 0 })))
  }
  /* the suppliers that sell us materials — a store we only get tile from isn't one (its orders are tile POs) */
  const vendors = s.suppliers.filter((x) => !s.inactive.includes('supplier:' + x.name) && !(kindsOf(x).length && kindsOf(x).every((k) => k === 'tile'))).map((x) => x.name)
  const vendorHint = (v: string) => {
    const t = byVendor.find((g) => g.vendor === v)
    if (useTake && t) return `${t.lines.length} still missing on this project`
    if (!useTake && groups.some((g) => g.vendor === v)) return 'on the estimate'
    return undefined
  }
  const days = DAY_OPTIONS()
  if (!days.some((d) => d.key === needed)) days.unshift({ key: needed, label: needed })
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title={useTake && j ? `Order materials · ${j.name}` : j ? `New PO · ${j.name}` : 'New purchase order'}
      header={<FormHead k="po" kicker={j ? j.name : undefined} title={useTake ? 'Order materials' : 'Purchase order'} />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={
        <>
          <span className="text-[0.84375rem] text-muted">{lines.length} lines · <span className="font-medium text-ink">{fmtMoney(total)}</span>{smp(' · sample amounts')}</span>
          <Button className="ml-auto" icon={<Mail />} disabled={!job || !lines.length} onClick={() => s.open({ t: 'email', what: { kind: 'po', draft: { jobId: job, supplier: vendor, lines, neededBy: needed, why: whyWords(why) || undefined } } })}>What {vendor} gets</Button>
          <Button variant="primary" icon={<Send />} disabled={!job || !lines.length || !whyOk(why) || (dupes.length > 0 && !again)} title={job && lines.length && !whyOk(why) ? 'Pick why we’re ordering first' : undefined} onClick={send} data-send-po data-po-ask={ask ? '1' : undefined}>{ask ? `Ask ${approverNames} to approve` : `Send PO to ${vendor}`}</Button>
        </>
      }
    >
      {prefill?.replaces && <div className="mb-3 rounded-lg border border-warn-100 bg-warn-50 px-4 py-2.5 text-[0.875rem] text-ink-2">This replaces {prefill.replaces}, which will be cancelled and kept in the history.</div>}
      {!jobId && (
        <FormRow label="Project">
          <ProjectField value={job} onChange={setJob} keep={(x) => !['request', 'estimating', 'proposal', 'followup'].includes(x.stage)} autoFocus />
        </FormRow>
      )}
      {/* (Dec 8) why we're ordering. (Dec 9, 22:55) In the email too, so the supplier knows what to expect */}
      <FormRow label="Why we’re ordering">
        <WhyPick value={why} onChange={setWhy} />
      </FormRow>
      <FormRow label="Supplier" hint={j ? <span className="inline-flex items-center gap-1.5"><Truck className="h-3.5 w-3.5" />Delivered to {j.address}</span> : undefined}>
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2 max-sm:grid-cols-1">
          <SearchSelect label="Supplier" value={vendor} onChange={pickVendor2} search={vendors.length > 8} width={340} options={vendors.map((v) => ({ key: v, label: v, hint: vendorHint(v) }))} />
          <SearchSelect label="Needed on site by" value={needed} onChange={setNeeded} search={false} width={260} options={days.map((d) => ({ key: d.key, label: byDay(d.label, 'Needed by') }))} plain />
        </div>
      </FormRow>
      {dupes.length > 0 && (
        <div className="mb-4 rounded-[0.75rem] bg-warn-50 px-4 py-3 text-[0.875rem] leading-snug text-ink-2" data-po-dupes={dupes.map((d) => d.po.id).join(',')}>
          <div className="font-semibold text-ink">Already on an order from {vendor}</div>
          {dupes.map((d) => <div key={d.po.id} className="mt-0.5">{d.po.id}: {d.items.map((i) => (s.items.find((x) => x.id === i)?.name || i).split(' ·')[0]).join(', ')} · {d.po.step === 0 ? 'waiting for approval' : d.po.lines.some((l) => (l.got || 0) > 0) ? 'part came' : 'not here yet'}</div>)}
          <label className="mt-2 flex items-center gap-2 font-medium text-ink"><input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} className="h-4 w-4 accent-brand-600" data-po-again />Order them again anyway</label>
        </div>
      )}
      <FormRow label="What to order" hint={useTake && j ? <SetupLine jobId={j.id} /> : 'Priced from QuickBooks. What you last paid is filled in.'}>
        <div className="grid grid-cols-[minmax(0,1fr)_5.625rem_6.25rem_6.25rem_2rem] border-b border-line pb-2 pt-2.5 text-[0.78125rem] font-medium text-muted max-sm:hidden">
          <span>Item</span><span className="text-right">Qty</span><span className="text-right">Price</span><span className="text-right">Amount</span><span />
        </div>
        {lines.map((l, i) => {
          const it = s.items.find((x) => x.id === l.itemId)!
          const set = (p: Partial<DraftLine>) => setLines((L) => L.map((x, k) => (k === i ? { ...x, ...p } : x)))
          return (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_5.625rem_6.25rem_6.25rem_2rem] items-center gap-0 border-b border-line-2 py-2 max-sm:grid-cols-[minmax(0,1fr)_4.5rem_2rem] max-sm:gap-y-1">
              <span className="flex min-w-0 items-center gap-3">
                <ItemThumb item={it} size={36} />
                <span className="min-w-0">
                  <span className="block truncate text-[0.875rem] font-medium text-ink">{it.brand ? `${it.brand} ${it.product}` : it.name}</span>
                  <span className="block truncate text-[0.75rem] text-muted">{it.brand ? `${it.name} · ` : ''}Last paid {fmtMoney(it.cost, { cents: it.cost % 1 !== 0 })} / {it.unit}</span>
                  {(() => { const m = take?.lines.find((x) => x.itemId === l.itemId); return m && useTake ? <CalcHow line={m} unit={it.unit} waste={take!.rules.waste} className="mt-0.5" /> : null })()}
                </span>
              </span>
              <span className="text-right"><Num value={l.n} onChange={(n) => set({ n })} label={`Quantity · ${it.name}`} /></span>
              <span className="text-right max-sm:hidden"><Num value={l.price} onChange={(n) => set({ price: n })} label={`Price · ${it.name}`} money /></span>
              <span className="text-right text-[0.875rem] tnum text-ink max-sm:hidden">{fmtMoney(l.n * l.price)}</span>
              <button aria-label="Remove line" onClick={() => setLines((L) => L.filter((_, k) => k !== i))} className="inline-flex h-7 w-7 items-center justify-center justify-self-end rounded-md text-faint hover:bg-bad-50 hover:text-bad-600"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          )
        })}
        <div className="py-1.5">
          <ItemPicker types={['material']} label="Add an item" onPick={(it) => setLines((L) => [...L, { itemId: it.id, n: 1, price: it.cost }])} />
        </div>
      </FormRow>
    </Modal>
  )
}

/** (Dec 24, Jacob: "Generate a clean supplier order organized by job address… Prevent duplicate orders… Require approval
 *  before sending an order") one order to a supplier: every project still missing something they sell, each under its
 *  address with its lines (amounts changed right here, a project left out with its tick) — one email to the supplier, or
 *  one approval first. Only what's still missing: what's on an order already (or waiting for approval) isn't here */
export function SupplierOrderModal({ level }: { level: number }) {
  const s = useStore()
  const vendors = s.suppliers.filter((x) => !s.inactive.includes('supplier:' + x.name) && !(kindsOf(x).length && kindsOf(x).every((k) => k === 'tile'))).map((x) => x.name)
  const vendorOf = (id: string) => s.items.find((i) => i.id === id)?.vendor || 'Infinity'
  const open = Object.values(s.jobs).filter((j) => !['request', 'estimating', 'proposal', 'followup', 'complete'].includes(j.stage) && !(j as { closed?: boolean }).closed)
  const needs = (v: string) => open.map((j) => {
    const t = takeoff(s, j.id)
    return { j, lines: t.lines.filter((l) => l.toOrder > 0 && vendorOf(l.itemId) === v).map((l) => ({ itemId: l.itemId, n: l.toOrder, price: s.items.find((i) => i.id === l.itemId)?.cost || 0 })) }
  }).filter((x) => x.lines.length > 0)
  const first = vendors.find((v) => needs(v).length) || vendors[0] || 'Infinity'
  const [vendor, setVendor] = React.useState(first)
  const [needed, setNeeded] = React.useState('Thu')
  const [off, setOff] = React.useState<string[]>([])
  const [qty, setQty] = React.useState<Record<string, number>>({})
  const list = needs(vendor)
  const on = list.filter((x) => !off.includes(x.j.id))
  const n = (jobId: string, l: { itemId: string; n: number }) => qty[`${jobId}|${l.itemId}`] ?? l.n
  const total = on.reduce((t, x) => t + x.lines.reduce((m, l) => m + n(x.j.id, l) * l.price, 0), 0)
  const ask = poNeedsApproval(s)
  const approverNames = poApprovers(s).map((p) => PEOPLE[p]?.short || p).join(' or ')
  const days = DAY_OPTIONS()
  if (!days.some((d) => d.key === needed)) days.unshift({ key: needed, label: needed })
  const send = () => {
    createPOs(vendor, needed, on.map((x) => {
      const lines = x.lines.filter((l) => n(x.j.id, l) > 0).map((l) => {
        const it = s.items.find((i) => i.id === l.itemId)!
        const k = n(x.j.id, l)
        return { item: it.name, qty: `${k} ${it.unit}${k === 1 || it.unit === 'LS' ? '' : 's'}`, itemId: it.id, n: k, price: l.price }
      })
      const ids = lines.map((l) => l.itemId)
      const what = ids.some((i) => /sand|portland|mesh|felt/.test(i)) ? 'Floor prep and setting materials' : ids.every((i) => /jolly|trim|edge/.test(i)) ? 'Metal edges' : 'Setting materials'
      return { jobId: x.j.id, lines, amount: Math.round(lines.reduce((m, l) => m + l.n * l.price, 0)), what, why: ordersBefore(s.pos, x.j.id, false) === 0 ? 'First order' : undefined }
    }).filter((x) => x.lines.length > 0))
  }
  return (
    <Modal level={level} size="lg" onClose={s.close} title={`One order to ${vendor}`} sub="Every job that still needs something from them, each under its address"
      footer={<>
        <span className="text-[0.84375rem] text-muted" data-supplier-order-sum>{on.length} {on.length === 1 ? 'job' : 'jobs'} · <span className="font-medium text-ink">{fmtMoney(total)}</span></span>
        <Button variant="primary" className="ml-auto" icon={<Send />} disabled={!on.length} onClick={send} data-supplier-order-send>{ask ? `Ask ${approverNames} to approve` : `Send one order to ${vendor}`}</Button>
      </>}
    >
      <div className="flex flex-col gap-4" data-supplier-order={vendor}>
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2 max-sm:grid-cols-1">
          <SearchSelect label="Supplier" value={vendor} onChange={(v) => { setVendor(v); setOff([]); setQty({}) }} search={vendors.length > 8} width={340} options={vendors.map((v) => ({ key: v, label: v, hint: needs(v).length ? `${needs(v).length} ${needs(v).length === 1 ? 'job' : 'jobs'} need something` : undefined }))} />
          <SearchSelect label="Needed on site by" value={needed} onChange={setNeeded} search={false} width={260} options={days.map((d) => ({ key: d.key, label: byDay(d.label, 'Needed by') }))} plain />
        </div>
        {!list.length && <p className="rounded-[0.75rem] bg-wash px-4 py-6 text-center text-[0.9375rem] text-muted" data-supplier-order-none>Nothing missing from {vendor}. What the jobs need is ordered already.</p>}
        {list.map((x) => {
          const inn = !off.includes(x.j.id)
          return (
            <div key={x.j.id} className={cn('overflow-hidden rounded-[0.875rem] border border-line bg-pure', !inn && 'opacity-60')} data-supplier-order-job={x.j.id}>
              <label className="flex cursor-pointer items-center gap-3 border-b border-line-2 bg-white px-4 py-2.5">
                <input type="checkbox" checked={inn} onChange={(e) => setOff((o) => (e.target.checked ? o.filter((y) => y !== x.j.id) : [...o, x.j.id]))} className="h-4 w-4 shrink-0 accent-brand-600" aria-label={`Order for ${x.j.name}`} />
                <span className="min-w-0 flex-1">
                  <FitLine text={x.j.address || x.j.name} className="text-[0.9375rem] font-semibold text-ink" data-supplier-order-address />
                  <FitLine text={`${x.j.name} · ${x.lines.length} ${x.lines.length === 1 ? 'item' : 'items'}`} className="text-[0.8125rem] text-muted" />
                </span>
              </label>
              {inn && x.lines.map((l) => {
                const it = s.items.find((i) => i.id === l.itemId)
                return (
                  <div key={l.itemId} className="flex min-h-11 items-center gap-3 border-b border-line-2 px-4 py-1.5 last:border-0" data-supplier-order-line={l.itemId}>
                    <ItemThumb item={it} size={26} />
                    <FitLine text={it?.name || l.itemId} className="min-w-0 flex-1 text-[0.875rem] text-ink" />
                    <span className="w-20 shrink-0 text-right"><Num value={n(x.j.id, l)} onChange={(k) => setQty((q) => ({ ...q, [`${x.j.id}|${l.itemId}`]: Math.max(0, k) }))} label={`How many · ${it?.name || ''} · ${x.j.name}`} /></span>
                    <span className="w-16 shrink-0 text-[0.8125rem] text-muted">{it ? qtyLabel(n(x.j.id, l), it.unit).replace(/^[\d,]+\s*/, '') : ''}</span>
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </Modal>
  )
}

/** the setup in one line, under what to order — worked out from it; a guess says so; Change the setup opens it */
function SetupLine({ jobId }: { jobId: string }) {
  const s = useStore()
  const rows = (s.rooms[jobId] || []).flatMap((r) => r.surfaces.filter((x) => x.sf).map((x) => ({ m: methodOf(r.name, x) })))
  const guessed = rows.filter((r) => r.m.auto).length
  return (
    <span data-setup-line>
      {/* (Dec 25) a few words: where it comes from, what's still a guess, and where to change it */}
      Worked out from the scope{guessed > 0 ? <> · <span className="font-medium text-warn-700">{guessed} {guessed === 1 ? 'setup' : 'setups'} to confirm</span></> : null} ·{' '}
      <button type="button" onClick={() => s.open({ t: 'setting', jobId })} className="font-semibold text-brand-700 hover:underline">Change</button>
    </span>
  )
}

/** what we decided goes under the tile, surface by surface — the materials are worked out from it */
export function SetupPanel({ jobId }: { jobId: string }) {
  const s = useStore()
  const rows = (s.rooms[jobId] || []).flatMap((r) => r.surfaces.filter((x) => x.sf).map((x) => ({ room: r.name, x, m: methodOf(r.name, x) })))
  if (!rows.length) return null
  const guessed = rows.filter((r) => r.m.auto).length
  return (
    <div className="overflow-hidden rounded-[0.75rem] border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line-2 bg-wash px-4 py-2.5">
        <span className="text-[0.84375rem] font-semibold text-ink">How the floors and walls are set</span>
        {guessed > 0 && <span className="text-[0.78125rem] text-warn-700">{guessed} not confirmed yet</span>}
        <Button size="xs" className="ml-auto" onClick={() => s.open({ t: 'setting', jobId })}>Change</Button>
      </div>
      <div className="grid grid-cols-2 gap-x-6 px-4 py-1.5 max-md:grid-cols-1">
        {rows.map((r) => (
          <div key={r.room + r.x.name} className="flex items-center gap-3 border-b border-line-2 py-1.5 text-[0.8125rem] last:border-0 md:[&:nth-last-child(2):nth-child(odd)]:border-0">
            <span className="min-w-0 flex-1 truncate text-ink-2"><span className="font-medium text-ink">{r.room}</span> · {r.x.name.toLowerCase()} <span className="tnum text-muted">· {r.x.sf} SF</span></span>
            <span className={cn('shrink-0 font-semibold', r.m.auto ? 'text-warn-700' : 'text-ink')}>{METHODS[r.m.key].short}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
function Num({ value, onChange, label, money }: { value: number; onChange: (n: number) => void; label: string; money?: boolean }) {
  const [v, setV] = React.useState(String(value))
  React.useEffect(() => setV(String(value)), [value])
  return (
    <span className="relative inline-flex">
      {money && <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[0.8125rem] text-faint">$</span>}
      <input aria-label={label} inputMode="decimal" value={v} onChange={(x) => setV(x.target.value)} onBlur={() => { const n = Number(v.replace(/[^0-9.]/g, '')); if (!isNaN(n)) onChange(n); else setV(String(value)) }} onKeyDown={(x) => { if (x.key === 'Enter') (x.target as HTMLInputElement).blur() }} className={cn('h-8 w-[4.75rem] rounded-md border border-transparent bg-wash px-2 text-right text-[0.875rem] tnum text-ink hover:border-line focus:border-brand-300 focus:bg-white focus:outline-none', money && 'pl-5')} />
    </span>
  )
}

/** the real app: when Tile OS last emailed it, and a button to email it (again) */
function MailedLine({ mailed, who, onSend }: { mailed?: { at: string; to: string }; who: string; onSend: () => Promise<boolean> }) {
  const [busy, setBusy] = React.useState(false)
  const when = mailed ? new Date(mailed.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-[0.875rem]" data-mailed={mailed ? 'yes' : 'no'}>
      <span className="text-muted">{mailed ? `Emailed ${when} to ${mailed.to}` : `Not emailed to ${who} yet`}</span>
      <button disabled={busy} onClick={async () => { setBusy(true); try { await onSend() } finally { setBusy(false) } }} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline disabled:text-faint"><Mail className="h-3.5 w-3.5" />{busy ? 'Sending…' : mailed ? 'Email it again' : 'Email it'}</button>
    </div>
  )
}
