/* Purchase orders — every PO we send: materials to suppliers and work to our installers.
 * Each line carries the item and what we pay for it, so the Items page knows our prices by vendor. */
import * as React from 'react'
import { SearchSelect } from '@/tileos/components/ui/select'
import { Mail, Plus, Send, Truck, Check, FilePen, AlarmClock, PackageCheck, Layers, Package, HardHat, Building2, Calculator, XCircle, X, ChevronDown, Clock, PhoneCall, Trash2 } from 'lucide-react'
import { useStore, meOf, addHist, NOW, type Store } from '@/tileos/store'
import { Button, Avatar, TextInput, TextArea, SegmentTabs } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuLabel, MenuSep, Pop, DatePresets } from '@/tileos/components/ui/overlay'
import { Page, Filter, ClearFilters, Bubbles, EmptyState, HEAD_ROW, STICKY_HEAD, ROW_H, Pager, usePageSize } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { showPop } from '@/tileos/lib/pop'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import type { PO, POLine } from '@/tileos/data/work'
import type { Ask, IPO, IPOLine } from '@/tileos/data/field'
import { ipoTotal, poRatio, soldOf, LABOR_LINE } from './poratio'
import { kindsOf } from '@/tileos/data/directory'
import { confirmPO, receivePO, followUpPO, poNext, createPO, createPOs, billsUs, cancelPO, approvePO, declinePO, poApprovers, poNeedsApproval, sameOrders } from './flows'
import { FitLine } from '@/tileos/components/ui/fit'
import { mailLive, emailPO, cancelWords, emailCancel, followWords, emailFollow, supplierEmails, installerEmails } from './mailout'
import { answerIPO, sendDraftIPO, materialsFromEstimate, bookInstaller, leftLines, addLines, livePOs, setIPOLines, deleteIPO, dropDraft, changeDraft, crewRate } from './flows2'
import { keyed, linesWith, changed, editsFrom, noEdits, keepWork, workKey, draftOf, type Edits, type Row as WorkRow } from './podraft'
import { poFromEstimates, jobEsts, freeEsts, sameWork, blankPO } from './poest'
import { useQbEstimates, qbName, qbWhat, EstTag, type TagCat } from './qbestlist'
import { moveEst } from './qbwon'
import { matStatus, ipoStatus, askOf, openAsks, linesOf, can, oneStand, askStand, askLow } from './postand'
import { Switch } from './automations'
import { checkerOf, checkOn, setCheck, sendToCheck, deliverCheck, withHim, sentBack } from './pocheck'
import { askInstallers, deliverAsk, giveJob, closeAsk } from './poask'
import { qbEstimatesCached, pendingFor, estStanding, type QbEst } from './qbscope'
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
import { ItemThumb } from './items'
import { FormHead, FormRow, ProjectField, DAY_OPTIONS, byDay } from './formkit'
import { CalcHow } from './calc'
import { WhyPick, whyOk, whyWords, ordersBefore, type Why } from './orderwhy'
import { PAY_WEEKS, PAID_EARLIER, payRow } from './pay'
import { PAY_TAG } from './pay-page'
import { shiftText, TODAY, isoFromLabel, addDays, md } from '@/tileos/lib/today'
import { dayHere } from '@/lib/wajob'
import { phoneShown } from './wachat'
import { useSort, sortRows, SortHead, type SortCol } from '@/tileos/components/ui/sort'

type Row = { kind: 'material'; po: PO } | { kind: 'installer'; po: IPO }
/** (Dec 26, 18:23, Jacob: "How's it going to generate? It's going to go into a draft. I can just approve") a job we got
 *  with no PO for its installer yet: a draft on the list by itself, filled in from its estimate. Tapped: pick him, send */
type Start = { key: string; name: string; what?: string; date: string; go: () => void }
export function poStarts(s: Store): Start[] {
  const out: Start[] = []
  Object.values(s.jobs).forEach((j) => {
    const q = j.qb
    if (!(q?.ids?.length || q?.po) || ['closeout', 'complete', 'lost'].includes(j.stage) || s.stepRecs[j.id]?.installer?.done) return
    const date = j.stageDates?.won || '', off = q.noPo || []
    const ests = jobEsts(s, j.id).filter((e) => q.po || q.ids!.includes(e.id))
    /* (Dec 26, 22:20, Jacob: "convert the estimate into a PO, not the whole job") approved more than once: each its own draft */
    if (ests.length > 1) {
      freeEsts(s, j.id, { turned: true }).filter((e) => ests.includes(e) && !off.includes(e.id) && !askOf(s, j.id, [e.id])).forEach((e) => out.push({ key: `${j.id}|${e.id}`, name: j.name, what: e.doc ? `Estimate #${e.doc}` : qbWhat(e), date, go: () => s.open({ t: 'book', jobId: j.id, ests: [e.id] }) }))
      return
    }
    if (off.length || s.ipos.some((p) => p.jobId === j.id) || askOf(s, j.id)) return
    out.push({ key: j.id, name: j.name, date, go: () => s.open({ t: 'book', jobId: j.id }) })
  })
  /* accepted in QuickBooks, not a project here yet: made one, then its PO */
  s.tasks.forEach((t) => {
    const est = t.state !== 'done' && t.action?.kind?.startsWith('qbwon:') ? t.action.kind.slice(6) : ''
    if (est) out.push({ key: t.id, name: t.title.replace(/^Start /, '').replace(/\. Its estimate was accepted$/, ''), date: '', go: () => void import('./qbwon').then((m) => m.openWon(est, 'po')) })
  })
  return out
}
/** which bubble a PO sits in */
type POBucket = 'draft' | 'waiting' | 'coming' | 'late' | 'done'
const bucketOfPO = (r: { kind: 'material'; po: PO } | { kind: 'installer'; po: IPO }): POBucket => {
  /* he turned it down: still open, until someone else has it */
  if (r.kind === 'installer') return r.po.status === 'Draft' ? 'draft' : r.po.status === 'Accepted' ? 'done' : 'waiting'
  if (/cancelled/i.test(r.po.note) || r.po.approval?.no) return 'done'
  if (r.po.late) return 'late'
  return r.po.step >= 3 ? 'done' : r.po.step === 1 ? 'waiting' : r.po.step === 2 ? 'coming' : 'draft'
}
/** the PO list's columns: the same order as Estimates (what, who, number, date, where it stands, how much) */
const PO_ROW = 'md:grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1fr)_7rem_6rem_8.25rem_7rem] md:items-center md:gap-x-5'

export function POsPage() {
  const s = useStore()
  const [tab, setTab] = React.useState<'open' | 'all' | 'calc' | POBucket>(s.route.q?.view === 'calc' ? 'calc' : 'open')
  const [type, setType] = React.useState('all')
  /* a page at a time */
  const [at, setAt] = React.useState(0)
  const [size, setSize] = usePageSize()
  const [q, setQ] = React.useState('')
  const rows: Row[] = [...s.pos.map((po) => ({ kind: 'material' as const, po })), ...s.ipos.map((po) => ({ kind: 'installer' as const, po }))]
  const vendorOf = (r: Row) => (r.kind === 'material' ? r.po.supplier : PEOPLE[r.po.crew].name)
  const st = (r: Row) => (r.kind === 'material' ? matStatus(r.po) : ipoStatus(r.po))
  const typeOf = (r: Row) => (r.kind === 'material' && r.po.kind === 'tile' ? 'tile' : r.kind)
  const scoped = rows.filter((r) => (type === 'all' || typeOf(r) === type) && (!q || `${r.po.id} ${vendorOf(r)} ${s.jobs[r.po.jobId]?.name} ${r.kind === 'material' ? `${r.po.storeRef || ''} ${r.po.what}` : ''}`.toLowerCase().includes(q.toLowerCase())))
  const so = useSort('pos')
  /* what needs you first (a draft, one he turned down or that didn't reach him, one that's late), then the newest */
  const dayOf = (r: Row) => isoFromLabel((r.kind === 'material' ? r.po.date || r.po.log[0]?.date : r.po.date) || '') || ''
  const needs = (r: Row) => (r.kind === 'installer' ? (r.po.status === 'Draft' ? (withHim(r.po) && !r.po.check?.missed ? 3 : 0) : r.po.status === 'Rejected' || r.po.missed ? 1 : 3) : r.po.approval && !r.po.approval.ok && !r.po.approval.no ? 1 : r.po.late ? 2 : 3)
  const inTab = scoped.filter((r) => tab === 'all' || (tab === 'open' ? bucketOfPO(r) !== 'done' : bucketOfPO(r) === tab))
  const list = sortRows(so.sort ? inTab : [...inTab].sort((a, b) => needs(a) - needs(b) || dayOf(b).localeCompare(dayOf(a))), so.sort, {
    po: (r) => r.po.id, what: (r) => (r.kind === 'installer' ? 'Installation' : r.po.what), vendor: vendorOf, project: (r) => s.jobs[r.po.jobId]?.name, amount: (r) => (r.kind === 'material' ? r.po.amount : ipoTotal(r.po)) || undefined, status: (r) => st(r).label,
    date: (r) => dayOf(r) || undefined,
  })
  /* the drafts waiting for an installer, on top of what's open */
  const starts = ['owner', 'pm', 'office'].includes(s.role) && (type === 'all' || type === 'installer') ? poStarts(s).filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase())) : []
  /* (Dec 26) a job put to a few installers: one line, on top once one of them can */
  const asks = ['owner', 'pm', 'office'].includes(s.role) && (type === 'all' || type === 'installer') ? openAsks(s).filter((a) => !q || `${s.jobs[a.jobId]?.name} ${a.list.map((o) => PEOPLE[o.crew].name).join(' ')}`.toLowerCase().includes(q.toLowerCase())) : []
  const askRows = [...asks].sort((a, b) => Number(b.list.some(can)) - Number(a.list.some(can)) || b.at.localeCompare(a.at)).map((a): Start & { ask: typeof a } => ({ key: a.id, name: s.jobs[a.jobId]?.name || 'A job', date: a.date, go: () => s.open({ t: 'book', jobId: a.jobId, ests: a.ests }), ask: a }))
  const onTop: (Start & { ask?: (typeof asks)[number] })[] = tab === 'open' || tab === 'all' ? [...askRows, ...starts] : []
  const th = (k: string, kind?: SortCol['kind']) => ({ k, sort: so.sort, onSort: so.toggle, kind })
  const nB = (b: POBucket) => scoped.filter((r) => bucketOfPO(r) === b).length
  const pick = (b: POBucket | 'calc') => () => { setTab(tab === b ? 'open' : b); setAt(0) }
  /* what each project still needs, worked out from its scope — waiting for someone to send the PO. (Dec 25, Jacob: "pops
     up 1 million jobs to order. Certain jobs are already done. Why does it pop up?") Only a project getting ready whose
     materials are due to be ordered now — its underlayment and site check done, its order not out yet. One that's
     being installed, in touch-ups or done had its materials long ago; more of something is a "ran short" order from it */
  const calc = Object.values(s.jobs)
    .filter((j) => isGettingReady(j))
    .filter((j) => { const st = stepsFor(s, j).find((x) => x.key === 'materials'); return !!st && (st.state === 'now' || st.state === 'bad') })
    .map((j) => {
      const t = takeoff(s, j.id)
      const miss = t.lines.filter((l) => l.toOrder > 0)
      const total = miss.reduce((n, l) => n + l.toOrder * (s.items.find((i) => i.id === l.itemId)?.cost || 0), 0)
      return { j, t, miss, total }
    })
    .filter((x) => x.miss.length)
  const count = onTop.length + list.length
  const on = Math.min(at, Math.max(0, Math.ceil(count / size) - 1))
  const page = [...onTop.map((x) => ({ start: x })), ...list.map((r) => ({ r }))].slice(on * size, (on + 1) * size) as { start?: (typeof onTop)[number]; r?: Row }[]
  /* what it's for: his work, or the first thing on it */
  const whatOf = (r: Row) => {
    if (r.kind !== 'installer') return r.po.what
    const of = r.po.ests?.length === 1 ? jobEsts(s, r.po.jobId) : []
    const e = of.length > 1 ? of.find((x) => x.id === r.po.ests![0]) : undefined
    return e?.doc ? `Estimate #${e.doc}` : 'Installation'
  }
  return (
    <Page
      title="Purchase orders"
      actions={
        <Menu align="end" width={240} trigger={<Button variant="primary" icon={<Plus />} data-new-po>New PO</Button>}>
          <MenuItem icon={<HardHat className="h-4 w-4" />} onSelect={() => s.open({ t: 'pojob' })} data-new-ipo>For an installer</MenuItem>
          <MenuItem icon={<Package className="h-4 w-4" />} onSelect={() => s.open({ t: 'newpo' })} data-new-mat-po>For materials</MenuItem>
          <MenuItem icon={<Layers className="h-4 w-4" />} onSelect={() => s.open({ t: 'newtilepo' })} data-new-tile-po>For tile</MenuItem>
          <MenuSep />
          <MenuItem icon={<Truck className="h-4 w-4" />} onSelect={() => s.open({ t: 'supplierorder' })} data-supplier-order-open>Materials for a few jobs</MenuItem>
        </Menu>
      }
      top={
        /* the same as Projects and Estimates: All open first, picked when the page opens */
        <Bubbles
          arrows
          items={[
            /* (Dec 25, Jacob: "1 million buttons and colors and words") four: what's open, what's still to order, what's
               late, what came. Draft, sent, confirmed: each PO's own status, on its line */
            { key: 'open', label: 'Open', count: scoped.filter((r) => bucketOfPO(r) !== 'done').length + starts.length + asks.length, icon: <Layers />, color: 'indigo', on: tab === 'open', onClick: () => { setTab('open'); setAt(0) } },
            { key: 'calc', label: 'To order', count: calc.length, icon: <Calculator />, color: 'cyan', on: tab === 'calc', onClick: pick('calc') },
            { key: 'late', label: 'Late', count: nB('late'), icon: <AlarmClock />, color: 'red', on: tab === 'late', onClick: pick('late') },
            { key: 'done', label: 'Done', count: nB('done'), icon: <PackageCheck />, color: 'green', on: tab === 'done', onClick: pick('done') },
          ]}
        />
      }
      toolbar={
        <>
          {tab !== 'calc' && <Filter icon={<Layers />} label="For" value={type} options={[{ key: 'installer', label: 'Installers' }, { key: 'material', label: 'Materials' }, { key: 'tile', label: 'Tile' }]} onChange={(v) => { setType(v); setAt(0) }} />}
          <ClearFilters show={type !== 'all' || !!q} onClear={() => { setType('all'); setQ(''); setAt(0) }} />
        </>
      }
      /* a phone: the search on top finds a PO by its number too */
      find={{ value: q, onChange: (v) => { setQ(v); setAt(0) }, placeholder: 'Search POs' }}
    >
      <div data-po-list>
        <div className={cn(HEAD_ROW, 'px-5', PO_ROW, STICKY_HEAD, 'max-md:hidden')} data-list-head>
          <span>{tab === 'calc' ? 'Job' : <SortHead {...th('project')}>Job</SortHead>}</span>
          <span>{tab === 'calc' ? 'For' : <SortHead {...th('what')}>For</SortHead>}</span>
          <span>{tab === 'calc' ? 'To' : <SortHead {...th('vendor')}>To</SortHead>}</span>
          <span>{tab === 'calc' ? 'No.' : <SortHead {...th('po')}>No.</SortHead>}</span>
          <span>{tab === 'calc' ? 'Date' : <SortHead {...th('date', 'date')}>Date</SortHead>}</span>
          <span>{tab === 'calc' ? 'Status' : <SortHead {...th('status')}>Status</SortHead>}</span>
          <span className="text-right">{tab === 'calc' ? 'Amount' : <SortHead {...th('amount', 'num')} right>Amount</SortHead>}</span>
        </div>
        {tab === 'calc' ? calc.filter((x) => !q || `${x.j.name} ${x.j.client}`.toLowerCase().includes(q.toLowerCase())).map(({ j, miss, total }) => (
          <POLineRow key={j.id} mark={{ 'data-calc-order': j.id }} onClick={() => s.open({ t: 'newpo', jobId: j.id, fromTakeoff: true })} job={j.name} what="Materials" to={vendorsOf(s, miss.map((l) => l.itemId))} cat="revision" word="To order" money={total ? fmtMoney(total) : ''} />
        )) : page.map(({ start, r }) => {
          if (start?.ask) {
            const x = askStand(start.ask), low = askLow(start.ask), out = start.ask.list.length - start.ask.list.filter((o) => o.answer).length
            return <POLineRow key={start.key} mark={{ 'data-po-ask': start.key }} onClick={start.go} job={start.name} what={out ? `${out} still to answer` : 'All answered'} to={start.ask.list.map((o) => PEOPLE[o.crew].short).join(', ')} date={start.date} cat={x.cat} word={x.label} money={low ? fmtMoney(low) : ''} />
          }
          if (start) return <POLineRow key={start.key} mark={{ 'data-po-start': start.key }} onClick={start.go} job={start.name} what={start.what || 'Installation'} to="Pick the installer" date={start.date} cat="quiet" word="Draft" />
          const x = st(r!)
          return (
            <POLineRow
              key={r!.po.id} mark={{ 'data-po-row': r!.po.id }} onClick={() => s.open({ t: r!.kind === 'material' ? 'po' : 'ipo', id: r!.po.id })}
              job={s.jobs[r!.po.jobId]?.name || 'Company'} what={whatOf(r!)} to={vendorOf(r!)} no={r!.po.id} date={(r!.kind === 'material' ? r!.po.date || r!.po.log[0]?.date : r!.po.date) || ''}
              cat={x.cat} word={x.label} money={r!.kind === 'material' && !billsUs(r!.po) ? '' : fmtMoney(r!.kind === 'material' ? r!.po.amount : ipoTotal(r!.po))}
            />
          )
        })}
        {tab === 'calc' ? !calc.length && <EmptyState icon={<Calculator />} title="Nothing to order right now" sub="A job shows here when it’s time to order its materials." />
          : !count && <EmptyState icon={<Package />} title="No POs here" sub="Try another filter." />}
        {tab !== 'calc' && <Pager at={on} total={count} onAt={setAt} size={size} onSize={setSize} />}
      </div>
    </Page>
  )
}

/** who we buy these from */
const vendorsOf = (s: Store, ids: string[]) => Array.from(new Set(ids.map((id) => s.items.find((i) => i.id === id)?.vendor || 'Infinity'))).join(', ')
/** one line of the PO list: the same columns whatever it is */
function POLineRow({ mark, onClick, job, what, to, no, date, cat, word, money }: { mark: Record<string, string>; onClick: () => void; job: string; what: string; to: string; no?: string; date?: string; cat: TagCat; word: string; money?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn(ROW_H, 'block w-full border-t border-line-2 px-5 py-2 text-left transition-colors row-hover first:border-t-0 focus-visible:outline-none max-md:px-4 max-md:py-3', PO_ROW)} {...mark}>
      <span className="min-w-0 break-words text-[0.9375rem] font-medium leading-5 text-ink max-md:hidden">{job}</span>
      <span className="min-w-0 break-words text-[0.875rem] leading-5 text-ink-2 max-md:hidden">{what}</span>
      <span className="min-w-0 break-words text-[0.875rem] leading-5 text-ink-2 max-md:hidden">{to}</span>
      <span className="whitespace-nowrap text-[0.875rem] tnum text-muted max-md:hidden">{no || '–'}</span>
      <span className="whitespace-nowrap text-[0.875rem] text-muted max-md:hidden">{date || '–'}</span>
      <span className="max-md:hidden" data-po-status-tag><EstTag cat={cat} word={word} /></span>
      <span className="text-right text-[0.9375rem] font-medium tnum text-ink max-md:hidden">{money || '–'}</span>
      <span className="hidden max-md:block">
        <span className="flex items-start gap-2.5"><span className="min-w-0 flex-1 break-words text-[0.9375rem] font-medium leading-[1.375rem] text-ink">{job}</span>{money && <span className="shrink-0 text-[0.9375rem] font-medium leading-[1.375rem] tnum text-ink">{money}</span>}</span>
        <span className="mt-1 flex items-center gap-2 text-[0.8125rem] leading-[1.125rem]"><span className="min-w-0 flex-1 break-words text-muted">{[/^Estimate #/.test(what) ? what : '', to, no, date].filter(Boolean).join(' · ')}</span><EstTag cat={cat} word={word} /></span>
      </span>
    </button>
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

/** (Dec 26, 18:23, Jacob: "Too many buttons, too much stuff… super clean and super modern") the same window as an installer's
 *  PO: whose job and who it's from, one tag for where it is, one table, one button for what's next. Everything else is
 *  under More */
export function MaterialPOModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const p = s.pos.find((x) => x.id === id)
  /* changing it after it went out: the lines are worked on here, then the change goes to the supplier */
  const [edit, setEdit] = React.useState<POLine[] | null>(null)
  /* a message to the store, looked at (and typed over) before anything goes: a follow-up, or that it's cancelled */
  const [mail, setMail] = React.useState<null | { kind: 'follow' | 'cancel'; subject: string; message: string }>(null)
  /* what they said on the phone */
  const [said, setSaid] = React.useState<null | { text: string; back: string }>(null)
  /* (Dec 24) not approved: why, typed before it goes back */
  const [no, setNo] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [past, setPast] = React.useState(false)
  if (!p) return null
  const job = s.jobs[p.jobId]
  const tile = p.kind === 'tile'
  /* the client's tile, delivered on our PO: no bill to come, it ends when it's all here */
  const bills = billsUs(p)
  const cancelled = /cancelled/i.test(p.note)
  const waiting = !!p.approval && !p.approval.ok && !p.approval.no
  const approver = poApprovers(s).includes(meOf(s.role))
  const mine = allowedFor(s.role, 'po')
  const open = !cancelled && !waiting && (p.step === 1 || p.step === 2)
  const canChange = open && mine && !tile
  const part = p.lines.some((l) => (l.got || 0) > 0) && p.step < 3
  const to = supplierEmails(s, p.supplier)
  const live = mailLive() && to.length > 0
  const x = matStatus(p)
  const editTotal = edit ? edit.reduce((n, l) => n + (l.price || 0) * (l.n || 0), 0) : 0
  const mates = p.batch ? s.pos.filter((y) => y.batch === p.batch && y.id !== p.id) : []
  const toOk = p.batch ? s.pos.filter((y) => y.batch === p.batch && y.approval && !y.approval.ok && !y.approval.no).length : 1
  const short = (k: string) => PEOPLE[k as PersonKey]?.short || k
  /* when it's coming, in a few words */
  const eta = cancelled || p.step >= 3 || !p.eta ? '' : /^was /i.test(p.eta) ? p.eta.replace(/^was /i, 'Was due ') : p.step === 1 || /^(was|asked)/i.test(p.eta) ? p.eta : `Coming ${/^(mon|tue|wed|thu|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(p.eta) ? p.eta : p.eta.charAt(0).toLowerCase() + p.eta.slice(1)}`
  const send = async () => {
    if (!mail) return
    if (mail.kind === 'cancel') {
      /* one tap: it's cancelled, the email goes on the order's own thread, and the window closes */
      cancelPO(p.id, { quiet: live })
      if (live) void emailCancel(p.id, { subject: mail.subject, message: mail.message })
      s.closeLevel(level)
      return
    }
    setBusy(true)
    const ok = await emailFollow(p.id, mail.message.trim())
    setBusy(false)
    if (ok) s.closeLevel(level)
  }
  /* a phone: side by side, what's next is the wide one */
  const FULL = NEXT
  const back = (f: () => void) => <Button onClick={f} className={ALSO}>Back</Button>
  const more = (
    <Menu align="end" width={250} trigger={<Button className={ALSO} data-po-more>More</Button>}>
      {canChange && <MenuItem icon={<FilePen className="h-4 w-4" />} onSelect={() => setEdit(p.lines.map((l) => ({ ...l, n: l.n ?? (Number(String(l.qty).match(/\d+/)?.[0]) || 1) })))} data-po-change>Change it</MenuItem>}
      {open && mine && live && !p.outside && <MenuItem icon={<Mail className="h-4 w-4" />} onSelect={() => setMail({ kind: 'follow', subject: '', message: followWords(useStore.getState(), p) })} data-po-follow={p.id}>Follow up by email</MenuItem>}
      {open && mine && <MenuItem icon={<PhoneCall className="h-4 w-4" />} onSelect={() => setSaid({ text: '', back: 'Tomorrow' })} data-po-said>They told me something</MenuItem>}
      {p.step >= 1 && !cancelled && !waiting && !p.outside && (mailLive()
        ? <MenuItem icon={<Send className="h-4 w-4" />} onSelect={() => void emailPO(p.id)} data-po-mail-again>{p.mailed ? 'Email it again' : 'Email it'}</MenuItem>
        : <MenuItem icon={<Mail className="h-4 w-4" />} onSelect={() => s.open({ t: 'email', what: { kind: 'po', poId: p.id } })}>The email they got</MenuItem>)}
      {job && <MenuItem icon={<Building2 className="h-4 w-4" />} onSelect={() => { s.closeAll(); s.go({ page: 'job', id: p.jobId }) }}>Open the project</MenuItem>}
      <MenuItem icon={<Clock className="h-4 w-4" />} onSelect={() => setPast(!past)} data-po-past>{past ? 'Hide the history' : 'History'}</MenuItem>
      {!cancelled && p.step < 3 && mine && <><MenuSep /><MenuItem danger icon={<XCircle className="h-4 w-4" />} onSelect={() => setMail({ kind: 'cancel', ...cancelWords(s, p) })} data-po-cancel>Cancel the order</MenuItem></>}
    </Menu>
  )
  /* what's next, one button */
  const main = cancelled ? null
    : p.step === 1 ? (
      <Pop side="top" align="end" width={340} trigger={<Button variant="primary" iconRight={<ChevronDown className="h-4 w-4" />} className={FULL} data-po-confirm>They confirmed</Button>}>
        <div className="mb-2.5 text-[0.9375rem] font-medium text-ink">When is it coming?</div>
        <DatePresets onPick={(v) => confirmPO(p.id, v)} presets={['Tomorrow', 'Thu', 'Fri']} />
      </Pop>
    ) : p.step === 2 ? (
      <Menu align="end" width={220} trigger={<Button variant="primary" iconRight={<ChevronDown className="h-4 w-4" />} className={FULL} data-po-came>It came</Button>}>
        <MenuItem icon={<PackageCheck className="h-4 w-4" />} onSelect={() => receivePO(p.id)} data-po-all>{part ? 'All the rest' : 'All of it'}</MenuItem>
        <MenuItem icon={<Package className="h-4 w-4" />} onSelect={() => s.open({ t: 'popart', id: p.id })} data-part-came>Part of it</MenuItem>
      </Menu>
    ) : p.step === 3 && bills ? <Button variant="primary" onClick={() => poNext(p.id)} className={FULL} data-po-billed>Their bill came</Button>
      : p.step === 4 ? <Button variant="primary" onClick={() => poNext(p.id)} className={FULL} data-po-paid>We paid it</Button> : null
  const footer = (
    <div className="flex w-full items-center gap-2 max-sm:flex-wrap">
      <span className="mr-auto min-w-0 text-[0.875rem] text-muted empty:hidden max-sm:w-full" data-po-say>
        {edit ? `${fmtMoney(p.amount)} before` : waiting && !approver ? <span data-po-waiting>Waiting for {p.approval!.to.map(short).join(' or ')} to approve it</span> : cancelled ? 'Kept for the record' : p.step === 3 && !bills ? 'All here. The client pays for it' : ''}
      </span>
      {edit ? <>
        <Button onClick={() => setEdit(null)} className={ALSO}>Cancel</Button>
        <Button variant="primary" icon={<Send />} disabled={!edit.length} onClick={() => { changePO(p.id, edit); setEdit(null) }} className={FULL} data-po-send-change>Send the change · {fmtMoney(editTotal)}</Button>
      </> : mail ? <>
        {back(() => setMail(null))}
        <Button variant={mail.kind === 'cancel' ? 'danger' : 'primary'} disabled={busy || (mail.kind === 'follow' && !mail.message.trim())} onClick={() => void send()} className={FULL} data-po-cancel-go={mail.kind === 'cancel' ? '' : undefined} data-po-follow-send={mail.kind === 'follow' ? '' : undefined}>{busy ? 'Sending' : mail.kind === 'follow' ? 'Send it' : live ? 'Cancel the order and email them' : 'Cancel the order'}</Button>
      </> : said ? <>
        {back(() => setSaid(null))}
        <Button variant="primary" disabled={!said.text.trim()} onClick={() => { followUpPO(p.id, said.text.trim(), said.back); setSaid(null) }} className={FULL} data-po-said-save>Save</Button>
      </> : no != null ? <>
        {back(() => setNo(null))}
        <Button variant="danger" onClick={() => { declinePO(p.id, no); setNo(null) }} className={FULL} data-po-no-send>Send it back</Button>
      </> : waiting ? (approver ? <>
        <Button onClick={() => setNo('')} className={FULL} data-po-no>Not approved</Button>
        <Button variant="primary" icon={<Send />} onClick={() => approvePO(p.id)} className={FULL} data-po-approve>{toOk > 1 ? `Approve all ${toOk} and send` : 'Approve and send'}</Button>
      </> : more) : <>{more}{main}</>}
    </div>
  )
  const BOXED = 'mb-4 rounded-[0.875rem] border border-line bg-white p-4'
  const facts: [string, React.ReactNode, Record<string, string>?][] = [
    ...(job?.address ? [['Deliver to', job.address] as [string, React.ReactNode]] : []),
    ...(p.storeRef ? [['Their order', p.storeRef] as [string, React.ReactNode]] : []),
    ...(p.why ? [['Why', p.why, { 'data-po-why': '' }] as [string, React.ReactNode, Record<string, string>]] : []),
    ...(mates.length ? [['Ordered with', mates.map((y) => `${y.id} (${s.jobs[y.jobId]?.name || 'Company'})`).join(', '), { 'data-po-batch': '' }] as [string, React.ReactNode, Record<string, string>]] : []),
    ...(p.approval ? [['Approval', p.approval.ok ? `Approved by ${short(p.approval.ok.by)}` : p.approval.no ? `Not approved. ${p.approval.no}` : `Asked by ${short(p.approval.by)}`, { 'data-po-approval': p.approval.ok ? 'ok' : p.approval.no ? 'no' : 'waiting' }] as [string, React.ReactNode, Record<string, string>]] : []),
    ...(p.outside ? [['Email', 'Not sent. Ordered outside Tile OS', { 'data-po-outside': '' }] as [string, React.ReactNode, Record<string, string>]] : []),
    ...(p.mailed ? [['Emailed', `${new Date(p.mailed.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${p.mailed.to}`, { 'data-mailed': 'yes' }] as [string, React.ReactNode, Record<string, string>]] : []),
    ...(p.memo ? [['Note', p.memo] as [string, React.ReactNode]] : []),
  ]
  const notSent = mailLive() && !p.mailed && !p.outside && open
  return (
    <Modal level={level} size="lg" onClose={s.close} title={`${job?.name || 'Company'} · ${p.supplier}`} inlineClose footer={footer}>
      <div data-po-win={p.id}>
        <div className="-mt-1 mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.9375rem] text-ink-2">
          <span data-po-status><EstTag cat={x.cat} word={x.label} /></span>
          <span>{[p.id, tile ? (bills ? 'Tile we buy' : 'The client’s tile') : p.date || p.log[0]?.date, eta].filter(Boolean).join(' · ')}</span>
        </div>
        {notSent && !mail && (
          <div className={WARN_ROW} data-mailed="no">
            <span className="min-w-0 flex-1">{to.length ? `${p.supplier} didn’t get an email for this yet.` : `${p.supplier} has no email in Tile OS. Add it on their page.`}</span>
            {to.length > 0 && <Button disabled={busy} onClick={() => { setBusy(true); void Promise.resolve(emailPO(p.id)).finally(() => setBusy(false)) }}>{busy ? 'Sending' : 'Email it'}</Button>}
          </div>
        )}
        {mail && (
          <div className={BOXED} data-po-cancel-review={mail.kind === 'cancel' ? '' : undefined} data-po-follow-box={mail.kind === 'follow' ? '' : undefined}>
            <div className="text-[0.9375rem] font-semibold text-ink">{mail.kind === 'cancel' ? `Cancel ${p.id}?` : `Ask ${p.supplier}`}</div>
            {live ? <>
              <div className="mb-3 mt-0.5 break-words text-[0.875rem] text-muted" data-po-cancel-to={mail.kind === 'cancel' ? '' : undefined} data-po-follow-to={mail.kind === 'follow' ? '' : undefined}>To {to.join(', ')}</div>
              <TextArea rows={7} value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} aria-label="The email" data-po-cancel-message={mail.kind === 'cancel' ? '' : undefined} data-po-follow-message={mail.kind === 'follow' ? '' : undefined} />
            </> : <div className="mt-0.5 text-[0.9375rem] text-ink-2" data-po-cancel-to="">Call {p.supplier} to cancel it. {mailLive() ? 'They have no email in Tile OS.' : 'Email isn’t set up yet.'}</div>}
          </div>
        )}
        {said && (
          <div className={BOXED} data-po-said-box>
            <div className="mb-2 text-[0.9375rem] font-semibold text-ink">What did {p.supplier} say?</div>
            <TextInput autoFocus value={said.text} onChange={(e) => setSaid({ ...said, text: e.target.value })} placeholder="It ships Thursday" />
            <div className="mb-2 mt-4 text-[0.875rem] font-medium text-ink-2">Remind me</div>
            <DatePresets value={said.back} onPick={(v) => setSaid({ ...said, back: v })} presets={['Tomorrow', 'Thu', 'Fri']} />
          </div>
        )}
        {no != null && (
          <div className={BOXED}>
            <div className="mb-2 text-[0.9375rem] font-semibold text-ink">Why not?</div>
            <TextInput autoFocus value={no} onChange={(e) => setNo(e.target.value)} placeholder="A few words" aria-label="Why it’s not approved" data-po-no-why />
          </div>
        )}
        <MatTable lines={edit || p.lines} total={edit ? editTotal : p.amount} priced={bills} onChange={edit ? setEdit : undefined} />
        {facts.length > 0 && !edit && (
          <dl className="m-0 mt-4 grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-2 px-5 text-[0.9375rem] max-sm:px-1">
            {facts.map(([k, v, at]) => <React.Fragment key={k}><dt className="text-muted">{k}</dt><dd className="m-0 min-w-0 break-words text-ink" {...at}>{v}</dd></React.Fragment>)}
          </dl>
        )}
        {past && (
          <div className="mt-6">
            <div className="text-[0.8125rem] font-medium text-muted">History</div>
            <div className="-mx-2 mt-1">{[...p.log].reverse().map((l, i) => <ActivityRow key={i} compact jobId={p.jobId} e={{ date: l.date, who: l.who, kind: 'material', title: l.text, ref: { t: 'po', id: p.id } }} />)}</div>
          </div>
        )}
      </div>
    </Modal>
  )
}
/** what he changed, "$6 → $5.50" never split over two lines */
const together = (l: string[]) => l.map((x) => x.replace(/ → /g, '\u00a0→\u00a0')).join('. ')
/* a phone's two buttons at the foot: side by side when they fit (what's next is the wide one), else each the whole line */
const ALSO = 'max-sm:grow'
const NEXT = 'max-sm:grow-[999]'
/** (Dec 26, 22:41, Jacob: "I want to remove it. I can't. Why can't I?") on the left of the foot, in words, never inside a menu */
const DELETE = 'mr-auto inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg pr-3 text-[0.875rem] font-semibold text-bad-600 hover:underline'
/** one line on top of a PO: something to put right, and the button that does it */
const WARN_ROW = 'mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[0.875rem] bg-warn-50 px-4 py-3 text-[0.9375rem] text-ink'
/** a box in a PO's table: quiet until it's touched, amber when what goes in it is missing */
const CELL = 'h-9 w-full rounded-lg border border-transparent bg-wash px-2 text-right text-[0.9375rem] tnum text-ink outline-none transition-colors hover:bg-wash-2 focus:border-brand-600 focus:bg-white'
const CELL_X = 'inline-flex h-9 w-9 items-center justify-center rounded-lg text-faint transition-colors hover:bg-wash hover:text-ink'
const HEAD_CELLS = 'h-10 bg-wash text-[0.8125rem] font-semibold text-ink-2'
const TOTAL_ROW = 'flex justify-between border-t border-line bg-wash px-5 py-3 text-[1rem] font-semibold text-ink max-sm:px-4'

/** a materials PO's lines, the same table as an installer's. Being changed: how many and the price can be typed in */
function MatTable({ lines, total, priced = true, onChange }: { lines: POLine[]; total: number; /** the client's tile: no prices */ priced?: boolean; onChange?: (ls: POLine[]) => void }) {
  const s = useStore()
  const came = lines.some((l) => l.got != null && l.got > 0)
  const cents = (n: number) => fmtMoney(n, { cents: n % 1 !== 0 })
  const num = (v: string) => Math.max(0, Number(v.replace(/[^0-9.]/g, '')) || 0)
  const set = (i: number, patch: Partial<POLine>) => onChange?.(lines.map((l, k) => (k === i ? { ...l, ...patch } : l)))
  const G = cn('grid items-center gap-x-3 pl-5 max-sm:pl-4', onChange ? 'grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_6.5rem_2.25rem] pr-2 max-sm:grid-cols-[1fr_1fr_1fr_2.25rem] max-sm:gap-y-2' : priced ? 'grid-cols-[minmax(0,1fr)_7rem_5.5rem_6.5rem] pr-5 max-sm:grid-cols-[minmax(0,1fr)_6rem] max-sm:pr-4' : 'grid-cols-[minmax(0,1fr)_7rem_7rem] pr-5 max-sm:grid-cols-[minmax(0,1fr)_6rem] max-sm:pr-4')
  return (
    <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-po-table>
      <div className={cn(G, HEAD_CELLS, onChange ? 'max-sm:[&>span:first-child]:hidden' : 'max-sm:hidden')}><span>Item</span><span className="text-right">Qty</span>{priced ? <><span className="text-right">Price</span><span className="text-right">Amount</span></> : <span className="text-right">Came</span>}{onChange && <span />}</div>
      {lines.map((l, i) => {
        const it = s.items.find((x) => x.id === l.itemId)
        const got = l.got || 0
        const all = l.n != null && got >= l.n
        if (onChange) return (
          <div key={`${i}|${lines.length}`} className={cn(G, 'min-h-12 border-t border-line-2 py-1.5')} data-po-line={l.itemId || i}>
            <span className="min-w-0 break-words text-[0.9375rem] text-ink max-sm:col-span-full">{l.item}</span>
            <input aria-label={`How many ${l.item}`} inputMode="decimal" value={l.n ?? ''} onChange={(e) => set(i, { n: num(e.target.value) })} className={CELL} />
            <input aria-label={`Price of ${l.item}`} inputMode="decimal" defaultValue={l.price ? cents(l.price) : ''} placeholder="Price" onChange={(e) => set(i, { price: num(e.target.value) })} className={cn(CELL, !l.price && 'bg-warn-50')} />
            <span className="pr-2 text-right text-[0.9375rem] font-medium tnum text-ink">{fmtMoney((l.price || 0) * (l.n || 0))}</span>
            <button type="button" aria-label={`Take ${l.item} off`} onClick={() => onChange(lines.filter((_, k) => k !== i))} className={CELL_X}><X className="h-4 w-4" /></button>
          </div>
        )
        return (
          <div key={i} className={cn(G, 'min-h-12 border-t border-line-2 py-2 text-[0.9375rem]')} data-po-line={l.tag || i}>
            <span className="min-w-0 break-words text-ink">
              {l.item}
              <span className="block text-[0.8125rem] text-muted sm:hidden">{l.qty}{priced && l.price ? ` × ${cents(l.price)}` : ''}</span>
              {/* which QuickBooks item it books to: only accounting needs to see that */}
              {it?.qb && s.role === 'accounting' && <span className="block break-words text-[0.8125rem] text-muted">QuickBooks: {it.qb}</span>}
              {priced && came && <span className={cn('block text-[0.8125rem]', all ? 'text-ok-700' : 'text-warn-700')}>{all ? 'All came' : got ? `${got} came, ${(l.n ?? 0) - got} to come` : 'Not here yet'}</span>}
            </span>
            <span className="text-right tnum text-ink-2 max-sm:hidden">{l.qty}</span>
            {priced ? <>
              <span className="text-right tnum text-ink-2 max-sm:hidden">{l.price ? cents(l.price) : ''}</span>
              <span className="text-right font-medium tnum text-ink">{l.price && l.n ? fmtMoney(l.price * l.n) : ''}</span>
            </> : <span className={cn('text-right tnum', all ? 'font-medium text-ok-700' : got ? 'font-medium text-warn-700' : 'text-muted')}>{all ? 'All here' : got ? `${got} of ${l.n}` : 'Not yet'}</span>}
          </div>
        )
      })}
      {onChange && <div className="border-t border-line-2 px-3 py-1.5"><ItemPicker types={['material']} label="Add an item" onPick={(it) => onChange([...lines, { item: it.name, itemId: it.id, n: 1, price: it.cost, qty: `1 ${it.unit}` }])} /></div>}
      {priced ? <div className={TOTAL_ROW}><span>Total</span><span className="tnum" data-po-total>{fmtMoney(total)}</span></div> : null}
    </div>
  )
}

/* ================= an installer PO ================= */
/* ================= book the installer: pick him, look over his PO, send it ================= */
/* (Dec 25, 15:51, Jacob: "I can see right away the prices, and I can select, okay, I want this guy, and boom, it goes
 * out, right? But not always I want to go with the cheapest") one screen: every installer with his price and when he's
 * free, the PO of the one picked beside them, Send. Nothing is picked for you */
/** (Dec 26, 21:00, Jacob: "I want David to review it first") beside the button that sends it: on, it goes to him first. It
 *  stays the way it was left */
function CheckFirst() {
  const s = useStore()
  const c = checkerOf(s), on = checkOn(s)
  return (
    <span className="inline-flex min-h-10 items-center gap-2.5 whitespace-nowrap pr-1 text-[0.875rem] text-ink-2 max-sm:w-full max-sm:justify-between max-sm:text-[0.9375rem]" data-check-first={on ? '1' : '0'}>
      {c.name} checks it first
      <Switch on={on} onClick={() => setCheck({ on: !on })} label={`${c.name} checks it first`} />
    </span>
  )
}
/** under the PO, when it goes to him first: where he gets it. His number is asked once; someone else can take his place */
function WhoChecks() {
  const s = useStore()
  const c = checkerOf(s)
  const [edit, setEdit] = React.useState(false)
  const [name, setName] = React.useState(c.name)
  const [num, setNum] = React.useState('')
  if (!edit && (c.phone || c.email)) return (
    <div className="mt-4 px-5 text-[0.875rem] text-muted max-sm:px-1" data-check-who>
      {c.name} gets it {c.phone ? `on WhatsApp, ${phoneShown(c.phone)}` : `by email, ${c.email}`}. <button type="button" onClick={() => { setName(c.name); setNum(c.phone || ''); setEdit(true) }} className="font-medium text-brand-700 hover:underline" data-check-change>Change</button>
    </div>
  )
  return (
    <div className="mt-5" data-check-ask>
      <div className="flex flex-wrap gap-3">
        {edit && <label className="block w-[14rem] max-sm:w-full"><span className="mb-1.5 block text-[0.875rem] font-medium text-ink-2">Who checks it</span><TextInput value={name} onChange={(e) => setName(e.target.value)} onBlur={() => { const n = name.trim(); if (n && n !== c.name) setCheck({ name: n, key: undefined, phone: undefined, email: undefined }) }} aria-label="Who checks it" /></label>}
        <div className="w-[14rem] max-sm:w-full">
          <div className="mb-1.5 text-[0.875rem] font-medium text-ink-2">{name || c.name}’s WhatsApp number</div>
          <PhoneInput value={num} onChange={(v) => { setNum(v); if (isPhone(v)) setCheck({ phone: v }) }} label={`${c.name}’s WhatsApp number`} />
        </div>
      </div>
      <div className="mt-1.5 text-[0.8125rem] text-muted">Saved for next time.</div>
    </div>
  )
}
const sameName = (a?: string, b?: string) => !!a && !!b && a.toLowerCase().replace(/[^a-z0-9]+/g, '') === b.toLowerCase().replace(/[^a-z0-9]+/g, '')
/** one installer PO that isn't out yet: the work, every line of the estimate to look over, and who gets it. Opened from an
 *  estimate, a project, the PO list — or a draft saved for someone, to go on with */
export function BookInstallerModal({ jobId, crew: first, instead, ests: from, level }: { jobId: string; crew?: PersonKey; /** the draft it goes on with, or the one turned down it takes the place of */ instead?: string; /** the estimates it's made from (none said: the newest with no PO yet) */ ests?: string[]; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const qb = useQbEstimates()
  /* (Dec 26, 22:41, Jacob: "who decided it goes for Leo?") nobody, until he's tapped here */
  const [crew, setCrew] = React.useState<PersonKey | undefined>(first)
  const [num, setNum] = React.useState('')
  /* saved for someone, not sent: the same PO, gone on with */
  const draft = draftOf(s, instead)
  /* (Dec 26, 22:20, Jacob: "I need only the fireplace, the estimate from the whole thing") the PO is made from one estimate:
     the one it was opened on, the draft's (all of them, on one from before), else the newest with no PO yet. Another one, or
     all of them, is picked on top */
  const appr = jobEsts(s, jobId)
  const [sel, setSel] = React.useState<string[] | undefined>(from)
  const [start] = React.useState(() => s.ipos.find((p) => p.id === instead)?.ests || s.asks?.find((a) => a.jobId === jobId && !a.given)?.ests)
  const has = (l?: string[]) => (l?.some((id) => appr.some((e) => e.id === id)) ? l : undefined)
  const on = has(sel) || has(start) || (!appr.length ? undefined : draft && !draft.ests ? appr.map((e) => e.id) : [(freeEsts(s, jobId)[0] || appr[appr.length - 1]).id])
  /* (Dec 26, 21:00, Jacob: "what if I want to send a PO to a few people? And I'll see who accepts it") one installer: his PO.
     A few: each is asked if he can do it, at his prices. Asked already: their answers, and the job is given to one */
  const ask = askOf(s, jobId, on)
  const [few, setFew] = React.useState(false)
  const [picks, setPicks] = React.useState<PersonKey[]>([])
  const [said, setSaid] = React.useState<Record<string, IPOLine[]>>({})
  const way: 'one' | 'few' | 'answers' = few ? 'few' : ask ? 'answers' : 'one'
  /* the work, before anyone's prices, and what was changed on it: the same whoever gets it, and kept on the job as it is */
  const reading = !!job && qb.state === 'loading' && !qbEstimatesCached()
  const rateOf = (c?: PersonKey) => (id: string) => (c ? crewRate(s, c, id) : 0)
  const baseOf = (c?: PersonKey) => keyed(leftLines(s, jobId, c || null, on))
  const key = workKey(on)
  const seed = React.useMemo(() => (!job || reading ? noEdits() : draft && !sel ? editsFrom(draft.lines, baseOf(draft.crew), draft.crew) : noEdits(job.qb?.work?.[key])), [reading, key, instead, sel]) // eslint-disable-line react-hooks/exhaustive-deps
  const [ed, setEd] = React.useState<{ key: string; e: Edits } | null>(null)
  if (!job) return null
  const e = ed?.key === key ? ed.e : seed
  const free = crewFree(s)
  const { sold } = soldOf(s, jobId, on)
  const limit = s.rules.laborPct || LABOR_LINE
  const est = reading ? null : poFromEstimates(s, jobId, rateOf(crew), undefined, on)
  /* a PO is out for this already: this one is for what isn't on it yet. The same installer has one PO on a job: more work
     goes on it */
  const out = livePOs(s, jobId).filter((p) => p.id !== instead)
  const live = out.filter((p) => sameWork(p.ests, on))
  const his = out.find((p) => p.crew === crew)
  const one = (c?: PersonKey) => (way === 'answers' ? ask!.list.find((o) => o.crew === c) : undefined)
  const rowsFor = (c?: PersonKey): WorkRow[] => (c && one(c) ? keyed(said[c] || linesOf(one(c)!)) : linesWith(baseOf(c), e, c, rateOf(c)))
  const linesFor = (c: PersonKey): IPOLine[] => rowsFor(c).map(({ k: _k, ...l }) => l)
  const quotes = free.filter((f) => (way === 'answers' ? !!one(f.crew) : way === 'few' ? !ask?.list.some((o) => o.crew === f.crew) : true)).map((f) => {
    const ls = rowsFor(f.crew)
    const sum = ls.reduce((n, l) => n + l.amount, 0)
    const pct = sold && sum && !live.length ? Math.round((sum / sold) * 100) : undefined
    const o = one(f.crew)
    return { crew: f.crew, total: sum, miss: ls.filter((l) => !l.amount).length, pct, over: pct != null && pct > limit, o, rank: !o ? 0 : can(o) ? 0 : o.answer ? 2 : 1 }
  })
  /* (Dec 26, 22:20, Jacob: "it should go in the order based on the cheapest, no? I see it's just mixed up") the lowest first. One
     with a price that isn't in has no total to compare: he says how many are missing, after the ones who have it (a price
     nobody has isn't held against anyone: it's asked on the PO) */
  const least = Math.min(...quotes.filter((q) => q.total).map((q) => q.miss))
  const short = (q: (typeof quotes)[number]) => (!q.total ? 2 : !q.o && q.miss > least ? 1 : 0)
  quotes.sort((a, b) => a.rank - b.rank || short(a) - short(b) || a.total - b.total)
  const picked = crew && quotes.some((q) => q.crew === crew) ? crew : undefined
  const rows = way === 'answers' && !picked ? [] : rowsFor(picked)
  const lines = picked ? linesFor(picked) : []
  const total = lines.reduce((n, l) => n + l.amount, 0)
  const empty = lines.filter((l) => !l.amount).length
  const all = total + live.reduce((n, p) => n + ipoTotal(p), 0)
  const pct = sold ? Math.round((all / sold) * 100) : undefined
  /* (16:29, "how does the system know their number?") his number is on his page; not there yet: asked here once, and kept */
  const saved = crew ? phoneOf(s, crew) : ''
  const mailed = crew ? installerEmails(s, crew).length > 0 : false
  const asking = !!crew && !saved
  /* the job's estimate is still pending: no yes yet, and nothing to make the PO from */
  const waits = !est && qbEstimatesCached() ? pendingFor(job, qbEstimatesCached()!) : []
  /* its estimate goes by another name in QuickBooks: picked here once, it's this job's from then on */
  const year = est || reading || waits.length ? [] : (qbEstimatesCached() || []).filter((x) => x.date >= addDays(TODAY, -365) && estStanding(x) !== 'rejected')
    .map((x) => ({ x, own: x.customer.split(':').some((p) => sameName(p, job.client)) })).sort((a, b) => Number(b.own) - Number(a.own) || b.x.date.localeCompare(a.x.date))
    .map(({ x }) => ({ key: x.id, label: [x.doc ? `#${x.doc}` : '', qbName(x).name].filter(Boolean).join(' · '), hint: fmtMoney(x.total) }))
  const tie = (id: string) => { if (id) s.commit((st) => { const j = st.jobs[jobId]; j.qb = { ...(j.qb || {}), ids: Array.from(new Set([...(j.qb?.ids || []), id])) } }, 'Its estimate is on the job') }
  const keepNum = () => { if (crew && asking && isPhone(num)) s.commit((st) => { const m = st.team.find((x) => x.key === crew); if (m) m.phone = num.trim(); else st.team.push({ key: crew, first: PEOPLE[crew].name, phone: num.trim(), role: 'crew', status: 'active' }) }, undefined, { undo: false }) }
  /* it goes to David first: a draft with him (or, for the PO he has already, the change) */
  const chk = checkerOf(s), first1 = checkOn(s), noChk = first1 && !chk.phone && !chk.email
  const send = (go: boolean) => {
    keepNum()
    if (!crew) return
    if (go && way === 'answers') return giveJob(ask!.id, crew, lines, { check: first1 })
    if (draft && !(go && his)) {
      changeDraft(draft.id, crew, lines, on)
      if (go) (first1 ? sendToCheck : sendDraftIPO)(draft.id)
      else { showPop({ title: `Saved for ${PEOPLE[crew].name}` }); s.close() }
      return
    }
    if (go && first1) { if (his) return sendToCheck(his.id, addLines(his.lines, lines), on); const id = bookInstaller(jobId, crew, { send: false, lines, instead, quiet: true, ests: on }); if (id) sendToCheck(id); return }
    if (bookInstaller(jobId, crew, { send: go, lines, instead, ests: on })) s.close()
  }
  /* the ones to ask: what's missing on one of them is said by name */
  const noWay = picks.find((c) => !phoneOf(s, c) && !installerEmails(s, c).length && !(c === crew && isPhone(num)))
  const noPrice = picks.find((c) => { const ls = linesFor(c); return !ls.length || ls.some((l) => !l.amount || !l.item.trim()) })
  const askThem = () => { keepNum(); askInstallers(jobId, picks.map((c) => ({ crew: c, lines: linesFor(c) })), on) }
  const show = (c: PersonKey | undefined) => { keepNum(); setNum(''); setCrew(c) }
  const tap = (c: PersonKey) => {
    if (way !== 'few') return show(crew === c ? undefined : c)
    if (!picks.includes(c)) { setPicks([...picks, c]); show(c) } else if (crew !== c) show(c); else { setPicks(picks.filter((x) => x !== c)); show(undefined) }
  }
  const o1 = one(crew)
  /* changed: kept right away, on the draft, or on the job while it's nobody's */
  const keep = (next: Edits) => {
    setEd({ key, e: next })
    if (draft) changeDraft(draft.id, draft.crew, linesWith(baseOf(draft.crew), next, draft.crew, rateOf(draft.crew)).map(({ k: _k, ...l }) => l), on)
    else s.commit((st) => keepWork(st, jobId, on, { ...next, add: next.add.filter((a) => a.item.trim() || a.n) }), undefined, { undo: false })
  }
  const change = (ls: IPOLine[]) => (way === 'answers' ? crew && setSaid((m) => ({ ...m, [crew]: ls.map(({ k: _k, ...l }: IPOLine & { k?: string }) => l) })) : keep(changed(e, rows, ls, picked)))
  /* what isn't on it: taken off here, or never paid for */
  const every = baseOf(picked)
  const gone = way === 'answers' ? [] : e.off.flatMap((k) => { const l = every.find((x) => x.k === k); return l && !e.add.some((a) => a.k.startsWith('s') && a.itemId === l.itemId) ? [l] : [] })
  const never = (k: string, yes: boolean, name: string) => s.commit((st) => { st.rules.noPay = { ...(st.rules.noPay || {}), [k]: yes } }, yes ? `${name}: never on a PO` : `${name}: back on POs`)
  const freeWord = (iso: string) => (iso === TODAY ? 'Free now' : `Free ${new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`)
  const QUIET = 'shrink-0 text-[0.875rem] font-medium text-brand-700 hover:underline'
  /* (Dec 26, 22:41, Jacob: "I want to remove it. I can't. Why can't I?") on the list, not out: off with one tap */
  const listed = !!draft || (way === 'one' && !live.length && poStarts(s).some((x) => x.key === jobId || x.key === `${jobId}|${on?.[0]}`))
  const remove = (more: string) => listed && <button type="button" onClick={() => dropDraft(jobId, on, draft?.id)} className={cn(DELETE, more)} data-book-delete><Trash2 className="h-4 w-4" />Delete this PO</button>
  const back = draft ? sentBack(draft) : false
  const from1 = draft?.log?.[draft.log.length - 1]
  return (
    <Modal level={level} size="xl" onClose={s.close} title={`${way === 'one' ? 'Pick the installer' : 'Who can do it'} · ${job.name}`} inlineClose footer={way === 'few' ? (
      <div className="flex w-full items-center gap-3 max-sm:flex-wrap">
        <span className="mr-auto min-w-0 text-[0.875rem] text-muted max-sm:w-full" data-ask-say>{noPrice ? <span className="font-medium text-warn-700">{PEOPLE[noPrice].short} has a line with no price yet</span> : noWay ? <span className="font-medium text-warn-700">{PEOPLE[noWay].short} has no number yet</span> : 'Nobody has the job until you give it.'}</span>
        <Button variant="primary" icon={<Send />} disabled={!picks.length || !!noWay || !!noPrice} onClick={askThem} className={NEXT} data-ask-send>{picks.length > 1 ? `Ask ${picks.length} installers` : picks.length ? `Ask ${PEOPLE[picks[0]].short}` : 'Pick who to ask'}</Button>
      </div>
    ) : picked && (way === 'one' || o1) ? (
      <div className="flex w-full items-center gap-2 max-sm:flex-wrap">
        {/* a phone: it's under the lines, so the foot stays small */}
        {remove('max-sm:hidden')}
        <span className={cn('mr-3 min-w-0 text-[0.875rem] text-muted empty:hidden max-sm:w-full', !listed && 'mr-auto')} data-book-say>{empty ? <span className="font-medium text-warn-700">{empty} {empty === 1 ? 'line has' : 'lines have'} no price yet</span> : pct != null ? <span className={pct > limit ? 'font-medium text-bad-600' : ''}>{pct}% of the {fmtMoney(sold)} estimate{live.length ? ', with what’s out already' : ''}</span> : null}</span>
        <CheckFirst />
        {way === 'answers' ? <AskMore ask={ask!} /> : !his && draft?.crew !== picked && <Button onClick={() => send(false)} disabled={!lines.length} className={ALSO} data-book-draft><span className="max-sm:hidden">Save as a draft</span><span className="sm:hidden">Save draft</span></Button>}
        <Button variant="primary" icon={<Send />} disabled={!lines.length || empty > 0 || lines.some((l) => !l.item.trim()) || (asking && (num.trim() ? !isPhone(num) : !mailed)) || noChk} onClick={() => send(true)} className={NEXT} data-book-send>{first1 ? `Send to ${chk.name}` : way === 'answers' ? `Give it to ${PEOPLE[picked].short}` : his ? `Add to ${PEOPLE[picked].short}’s PO` : `Send to ${PEOPLE[picked].short}`} · {fmtMoney(total)}</Button>
      </div>
    ) : way === 'answers' ? <div className="flex w-full justify-end"><AskMore ask={ask!} /></div> : (
      <div className="flex min-h-10 w-full items-center gap-3">{remove('')}<span className="ml-auto text-right text-[0.875rem] text-muted max-sm:hidden" data-book-hint>Pick an installer to see his price</span></div>
    )}>
      {draft && (
        <div className="-mt-1 mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.9375rem] text-ink-2" data-book-saved={draft.id}>
          <EstTag cat={ipoStatus(draft).cat} word={ipoStatus(draft).label} />
          <span>{[draft.id, from1 && PEOPLE[from1.who as PersonKey] ? `Saved by ${PEOPLE[from1.who as PersonKey].short}, ${from1.date}` : draft.date].filter(Boolean).join(' · ')}</span>
        </div>
      )}
      {back && (
        <div className={WARN_ROW} data-check-back>
          <span className="min-w-0 flex-1"><b className="font-semibold">{draft!.check!.who} sent it back.</b>{draft!.check!.note ? ` ${draft!.check!.note}` : ''}{draft!.check!.changed?.length ? <span className="mt-0.5 block text-[0.875rem] text-ink-2">He changed {together(draft!.check!.changed)}</span> : null}</span>
        </div>
      )}
      {waits.length > 0 && (
        <div className={WARN_ROW} data-book-pending>
          <span className="min-w-0 flex-1">{waits.length === 1 ? `Estimate${waits[0].doc ? ` #${waits[0].doc}` : ''} is still pending.` : 'Its estimates are still pending.'}</span>
          <Button onClick={() => (waits.length === 1 ? void moveEst(waits[0], 'approved', { now: 'sent' }) : s.open({ t: 'qbest', id: waits[0].id, ids: waits.map((x) => x.id), all: true }))} data-book-got>{waits.length === 1 ? 'Mark approved' : 'See them'}</Button>
        </div>
      )}
      {!est && !waits.length && !live.length && year.length > 0 && (
        <div className={WARN_ROW} data-book-noest>
          <span className="min-w-0 flex-1">No estimate in QuickBooks has this job’s name.</span>
          <span className="w-64 max-sm:w-full"><SearchSelect label="Pick its estimate" value="" placeholder="Pick its estimate" onChange={tie} options={year} search width={380} className="w-full" /></span>
        </div>
      )}
      {live.map((p) => (
        <div key={p.id} className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[0.875rem] border border-line bg-white px-4 py-3 text-[0.9375rem] text-ink" data-book-live={p.id}>
          <span className="min-w-0 flex-1">{PEOPLE[p.crew].short} has a PO on this job, {fmtMoney(ipoTotal(p))}.</span>
          <Button onClick={() => s.swap({ t: 'ipo', id: p.id })}>Open it</Button>
        </div>
      ))}
      {appr.length > 1 && <PickEst ests={appr} on={on || []} has={(id) => { const p = out.find((x) => x.ests?.includes(id)); return p ? `${PEOPLE[p.crew].short} has it` : '' }} onPick={(ids) => { setSel(ids); setFew(false); setPicks([]) }} />}
      <div className="grid grid-cols-[20rem_minmax(0,1fr)] items-start gap-6 max-md:grid-cols-1">
        <div className="min-w-0">
        {(!live.length || ask) && (
          <SegmentTabs<'one' | 'few'> value={few ? 'few' : 'one'} onChange={(k) => { setFew(k === 'few'); setPicks([]); show(undefined) }} className="mb-3 !grid w-full grid-cols-2 max-sm:!grid-cols-2"
            items={ask ? [{ key: 'one', label: 'Answers' }, { key: 'few', label: 'Ask more' }] : [{ key: 'one', label: 'One installer' }, { key: 'few', label: 'Ask a few' }]} />
        )}
        <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-book-list={way}>
          {quotes.map((q) => {
            const f = free.find((x) => x.crew === q.crew)!
            return (
              <button key={q.crew} type="button" aria-pressed={way === 'few' ? picks.includes(q.crew) : crew === q.crew} onClick={() => tap(q.crew)} data-book-quote={q.crew} className={cn('flex w-full items-center gap-3 border-t border-line-2 px-4 py-3 text-left transition-colors first:border-t-0', /* a phone: the one picked, then his PO under him */ way !== 'few' && crew && crew !== q.crew && 'max-md:hidden', crew === q.crew ? 'bg-brand-50' : 'hover:bg-wash')}>
                {way === 'few' && <span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors', picks.includes(q.crew) ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#cbc4b8] bg-white')} aria-hidden>{picks.includes(q.crew) && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>}
                <Avatar who={q.crew} size={32} />
                {q.o ? (
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2"><span className="min-w-0 break-words text-[0.9375rem] font-medium text-ink">{PEOPLE[q.crew].name}</span><span className="shrink-0 text-[0.9375rem] font-semibold tnum text-ink">{q.o.answer?.say === 'no' ? '' : fmtMoney(q.total)}</span></span>
                    <span className="mt-1.5 flex items-center justify-between gap-2" data-ask-stand={oneStand(q.o).label}><EstTag cat={oneStand(q.o).cat} word={oneStand(q.o).label} />{q.o.answer?.say === 'price' && <span className="text-[0.8125rem] tnum text-muted">was {fmtMoney(q.o.lines.reduce((n, l) => n + l.amount, 0))}</span>}</span>
                  </span>
                ) : <>
                <span className="min-w-0 flex-1"><span className="block break-words text-[0.9375rem] font-medium text-ink">{PEOPLE[q.crew].name}</span><span className="block text-[0.8125rem] text-muted">{freeWord(f.iso)}</span></span>
                {short(q) ? <span className="shrink-0 text-right text-[0.875rem] text-muted" data-book-short={short(q)}>{short(q) === 2 ? 'No prices' : `${q.miss - least} ${q.miss - least === 1 ? 'price' : 'prices'} missing`}</span>
                  : <span className="shrink-0 text-right"><span className="block text-[0.9375rem] font-semibold tnum text-ink">{fmtMoney(q.total)}</span>{q.pct != null && <span className={cn('block text-[0.8125rem] tnum', q.over ? 'font-medium text-bad-600' : 'text-muted')}>{q.pct}%</span>}</span>}
                </>}
              </button>
            )
          })}
          {!quotes.length && <div className="px-4 py-6 text-center text-[0.9375rem] text-muted">Everyone is asked already.</div>}
        </div>
        </div>
        {reading ? <div className="py-12 text-center text-[0.9375rem] text-muted" data-book-reading>Reading the estimate from QuickBooks</div>
          : way === 'answers' && !picked ? <div className="mx-auto max-w-[24rem] py-12 text-center text-[0.9375rem] leading-relaxed text-muted max-md:hidden">Pick who gets the job. He gets the PO, and the others hear it’s taken.</div> : (
          <div className="min-w-0" data-book-po={picked || 'work'}>
            {way === 'few' && picked && <div className="mb-2 px-1 text-[0.9375rem] font-semibold text-ink">What {PEOPLE[picked].short} is asked</div>}
            {o1?.answer && (o1.answer.note || o1.answer.reason) && <div className="mb-3 rounded-[0.875rem] bg-wash px-5 py-3 text-[0.9375rem] text-ink max-sm:px-4" data-ask-note>{PEOPLE[crew!].short}: {o1.answer.reason || o1.answer.note}</div>}
            <PoTable key={picked || 'work'} lines={rows} total={total} changes={[]} prices={!!picked} onChange={change} none={live.length ? 'Everything on the estimate is on a PO already. More work? Add a line.' : est ? 'No lines on it. Add one.' : 'No lines yet. They come from the approved estimate. Or add a line.'} />
            {(gone.length > 0 || (way !== 'answers' && est && est.off.length > 0)) && (
              <div className="mt-4" data-book-off>
                <div className="mb-1 px-5 text-[0.8125rem] font-semibold text-ink-2 max-sm:px-1">Not on this PO</div>
                {gone.map((l) => (
                  <div key={l.k} className="flex items-center gap-4 px-5 py-1.5 text-[0.9375rem] max-sm:px-1">
                    <span className="min-w-0 flex-1 break-words text-ink-2">{l.room ? `${l.item}, ${l.room}` : l.item}</span>
                    <button type="button" className={QUIET} onClick={() => never(l.itemId || `d:${l.item.toLowerCase().slice(0, 60)}`, true, l.item)} data-book-never>Never pay for this</button>
                    <button type="button" className={QUIET} onClick={() => keep({ ...e, off: e.off.filter((k) => k !== l.k) })} data-book-back>Put it back</button>
                  </div>
                ))}
                {est?.off.map((o) => (
                  <div key={o.key} className="flex items-center gap-4 px-5 py-1.5 text-[0.9375rem] max-sm:px-1">
                    <span className="min-w-0 flex-1 break-words text-ink-2">{o.name}</span>
                    <button type="button" className={QUIET} onClick={() => never(o.key, false, o.name)}>Pay for this</button>
                  </div>
                ))}
              </div>
            )}
            {est && est.look.length > 0 && <div className="mt-3 px-5 text-[0.9375rem] font-medium text-warn-700 max-sm:px-1" data-book-look>The estimate has a discount: {est.look.join(', ')}. Check the lines.</div>}
            {picked && asking && (
              <div className="mt-5" data-book-phone>
                <div className="mb-1.5 text-[0.875rem] font-medium text-ink-2">{PEOPLE[picked].short}’s WhatsApp number</div>
                <PhoneInput value={num} onChange={setNum} label={`${PEOPLE[picked].short}’s WhatsApp number`} className="max-w-[18rem]" />
                <div className="mt-1.5 text-[0.8125rem] text-muted">Saved for next time.</div>
              </div>
            )}
            {picked && way !== 'few' && first1 && <WhoChecks />}
            {picked && way === 'one' && <div className="mt-5 sm:hidden">{remove('')}</div>}
          </div>
        )}
      </div>
    </Modal>
  )
}

/** which of the job's estimates the PO is made from: the one it's on, and the others (or all of them) a tap away */
function PickEst({ ests, on, has, onPick }: { ests: QbEst[]; on: string[]; /** who has it already */ has: (id: string) => string; onPick: (ids: string[]) => void }) {
  const list = [...ests].reverse()
  const sum = ests.reduce((n, e) => n + e.total, 0)
  const all = on.length >= ests.length
  const cur = list.find((e) => on.includes(e.id))
  return (
    <div className="mb-5 flex items-center gap-3 max-sm:flex-col max-sm:items-stretch max-sm:gap-1.5" data-book-est={all ? 'all' : on.join()}>
      <span className="shrink-0 text-[0.875rem] font-medium text-ink-2">Estimate</span>
      <SearchSelect label="Estimate" value={all ? 'all' : on[0]} onChange={(k) => onPick(k === 'all' ? ests.map((e) => e.id) : [k])} width={520} search={false}
        options={[...list.map((e) => ({ key: e.id, label: [e.doc ? `#${e.doc}` : '', qbWhat(e)].filter(Boolean).join('  '), hint: [fmtMoney(e.total), has(e.id)].filter(Boolean).join(', ') })), { key: 'all', label: ests.length === 2 ? 'Both of them' : `All ${ests.length} of them`, hint: fmtMoney(sum) }]}
        trigger={
          <button type="button" className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-[0.75rem] border border-line bg-white px-4 py-2 text-left text-[0.9375rem] transition-colors hover:border-[#cdc7bc]" aria-label="Another estimate" data-book-est-pick>
            <span className="min-w-0 flex-1 break-words text-ink">{all ? <span className="font-medium">{ests.length === 2 ? 'Both estimates' : `All ${ests.length} estimates`}</span> : <>{cur?.doc && <span className="mr-2.5 font-medium">#{cur.doc}</span>}<span className="text-ink-2">{cur ? qbWhat(cur) : ''}</span></>}</span>
            <span className="shrink-0 font-medium tnum text-ink">{fmtMoney(all ? sum : cur?.total || 0)}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-faint" aria-hidden />
          </button>
        } />
    </div>
  )
}

/** the rest about a job put to a few: asked again, or nobody gets it */
function AskMore({ ask }: { ask: Ask }) {
  const quiet = ask.list.filter((o) => !o.answer)
  return (
    <Menu align="end" width={250} trigger={<Button className={ALSO} data-ask-more>More</Button>}>
      {quiet.length > 0 && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={() => { void deliverAsk(ask.id, quiet.map((o) => o.crew)); showPop({ title: `Asked ${quiet.map((o) => PEOPLE[o.crew].short).join(' and ')} again` }) }} data-ask-again>Ask again who didn’t answer</MenuItem>}
      <MenuItem danger icon={<XCircle className="h-4 w-4" />} onSelect={() => closeAsk(ask.id)} data-ask-close>Nobody gets it, close it</MenuItem>
    </Menu>
  )
}

/** (Dec 26, 18:23, Jacob: "I don't like the look of this whole PO page. Too many buttons, too much stuff") an installer's PO, the
 *  same as where it was made: the work, how much, his rate, his pay, the total. Its state in the same tag as everywhere,
 *  one button for what's next; the rest under ···. Something wrong (it didn't reach him, QuickBooks doesn't have it) is
 *  one line on top with what to do */
export function IPOModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const qb = useQb()
  const p = s.ipos.find((x) => x.id === id)
  /* changing a PO he already has: the lines are worked on here, then go to him as a new revision */
  const [draft, setDraft] = React.useState<IPOLine[] | null>(null)
  const [past, setPast] = React.useState(false)
  if (!p) return null
  /* (Dec 26, 22:41) not sent and not with David: the window it's made in, to go on with it */
  if (p.status === 'Draft' && !withHim(p)) return <BookInstallerModal key={p.id} jobId={p.jobId} crew={blankPO(p) ? undefined : p.crew} instead={p.id} level={level} />
  const job = s.jobs[p.jobId]
  /* (Dec 26, 21:00) looked over before it goes: with David now, or back from him with a note */
  const chk = checkerOf(s), first = checkOn(s), noChk = first && !chk.phone && !chk.email
  const has = withHim(p), back = sentBack(p)
  const lines = draft || p.lines
  const ratio = poRatio(s, { jobId: p.jobId, lines, changes: p.changes, ests: p.ests })
  const made = jobEsts(s, p.jobId).filter((e) => p.ests?.includes(e.id) && e.doc).map((e) => `#${e.doc}`)
  const total = ratio.total
  const who = PEOPLE[p.crew].short
  const x = ipoStatus(p)
  const change = () => setDraft(p.lines.map((l) => ({ ...l })))
  const again = () => void import('./posend').then((m) => m.deliverIPO(p.id))
  /* a second installer on the job: the share is of all of them together */
  const others = p.status === 'Rejected' ? [] : livePOs(s, p.jobId).filter((y) => y.id !== p.id && sameWork(y.ests, p.ests))
  const pct = ratio.sold ? Math.round(((total + others.reduce((n, y) => n + ipoTotal(y), 0)) / ratio.sold) * 100) : 0
  const share = ratio.sold && ratio.total ? `${pct}% of the ${fmtMoney(ratio.sold)} estimate${others.length ? `, with ${others.map((y) => PEOPLE[y.crew].short).join(' and ')}` : ''}` : ''
  const empty = lines.filter((l) => !l.amount).length
  const qbBad = p.status !== 'Draft' && p.status !== 'Rejected' && (!!p.qb?.error || (qb.connected && !p.qb?.id))
  const main = draft
    ? <Button variant="primary" icon={<Send />} disabled={!lines.length || empty > 0 || noChk} onClick={() => { if (first) sendToCheck(p.id, draft); else setIPOLines(p.id, draft, { revise: true }); setDraft(null) }} className={NEXT} data-ipo-send-change>{first ? `Send to ${chk.name}` : 'Send the change'} · {fmtMoney(total)}</Button>
    /* he has it: nothing to do but wait (or not) */
    : p.status === 'Draft' && has ? <Button onClick={() => { s.commit((st) => { const y = st.ipos.find((z) => z.id === p.id); if (y) delete y.check }, undefined, { undo: false }); sendDraftIPO(p.id) }} className={NEXT} data-ipo-nowait>Don’t wait, send to {who}</Button>
      : p.status === 'Sent' ? (
        <Menu align="end" width={250} trigger={<Button variant="primary" iconRight={<ChevronDown className="h-4 w-4" />} className={NEXT} data-ipo-answer>He told me</Button>}>
          <MenuItem icon={<Check className="h-4 w-4" />} onSelect={() => answerIPO(p.id, true)} data-ipo-yes>He said yes</MenuItem>
          <MenuSep />
          <MenuLabel>He said no</MenuLabel>
          {['Booked on another job', 'Price too low', 'Too far', 'Something else'].map((r) => <MenuItem key={r} onSelect={() => answerIPO(p.id, false, r === 'Something else' ? undefined : r)} data-ipo-why={r}>{r}</MenuItem>)}
        </Menu>
      ) : p.status === 'Rejected' ? <Button variant="primary" onClick={() => s.swap({ t: 'book', jobId: p.jobId, instead: p.id, ests: p.ests })} className={NEXT}>Pick another installer</Button> : null
  return (
    <Modal level={level} size="lg" onClose={s.close} title={`${job?.name || 'Company'} · ${PEOPLE[p.crew].name}`} inlineClose footer={
      <div className="flex w-full items-center gap-2 max-sm:flex-wrap">
        {p.status === 'Rejected' && <button type="button" onClick={() => deleteIPO(p.id)} className={DELETE} data-ipo-off><Trash2 className="h-4 w-4" />Delete this PO</button>}
        <span className={cn('mr-auto min-w-0 text-[0.875rem] empty:hidden max-sm:w-full', ratio.sold > 0 && pct > ratio.line ? 'font-medium text-bad-600' : 'text-muted')} data-ipo-share>{empty && draft ? <span className="font-medium text-warn-700">{empty} {empty === 1 ? 'line has' : 'lines have'} no price yet</span> : share}</span>
        {draft && <CheckFirst />}
        {draft ? <Button onClick={() => setDraft(null)} className={ALSO}>Cancel</Button> : (
          <Menu align="end" width={240} trigger={<Button className={ALSO} data-ipo-more>More</Button>}>
            {has && <MenuItem icon={<FilePen className="h-4 w-4" />} onSelect={() => { const ls = p.check?.lines; s.commit((st) => { const y = st.ipos.find((z) => z.id === p.id); if (y) delete y.check }, undefined, { undo: false }); if (ls) setDraft(ls.map((l) => ({ ...l }))) }} data-ipo-takeback>Take it back and change it</MenuItem>}
            {has && !p.check?.missed && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={() => { void deliverCheck(p.id); showPop({ title: `Sent to ${p.check!.who} again` }) }}>Send it to {p.check!.who} again</MenuItem>}
            {(p.status === 'Sent' || p.status === 'Accepted') && !has && <MenuItem icon={<FilePen className="h-4 w-4" />} onSelect={change} data-ipo-change>Change it</MenuItem>}
            {p.status === 'Sent' && !p.missed && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={again}>Send it again</MenuItem>}
            {job && <MenuItem icon={<Building2 className="h-4 w-4" />} onSelect={() => { s.closeAll(); s.go({ page: 'job', id: p.jobId }) }}>Open the project</MenuItem>}
            <MenuItem icon={<Clock className="h-4 w-4" />} onSelect={() => setPast(!past)} data-ipo-past>{past ? 'Hide the history' : 'History'}</MenuItem>
            <MenuSep />
            <MenuItem danger icon={<XCircle className="h-4 w-4" />} onSelect={() => deleteIPO(p.id)} data-ipo-delete>Delete this PO</MenuItem>
          </Menu>
        )}
        {main}
      </div>
    }>
      <div data-ipo-win={p.id}>
        <div className="-mt-1 mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-[0.9375rem] text-ink-2">
          <span data-ipo-status><EstTag cat={x.cat} word={x.label} /></span>
          <span>{[`${p.id}${p.rev && p.rev > 1 ? `, revision ${p.rev}` : ''}`, p.status === 'Draft' ? (has ? md(dayHere(p.check!.at)) : '') : p.date, made.length ? `Estimate ${made.join(' and ')}` : '', p.status === 'Rejected' ? p.reason : ''].filter(Boolean).join(' · ')}</span>
          {p.qb?.id && !p.qb.error && <span data-ipo-qb-in>· <IPOQb p={p} /></span>}
        </div>
        {has && p.check?.missed && <div className={WARN_ROW} data-check-missed><span className="min-w-0 flex-1">It didn’t reach {p.check.who}: {p.check.missed}.</span><Button onClick={() => void deliverCheck(p.id)}>Send again</Button></div>}
        {has && p.check?.lines && <div className={WARN_ROW} data-check-change><span className="min-w-0 flex-1">{p.check.who} is checking a change: {fmtMoney(ipoTotal(p))} → {fmtMoney(p.check.lines.reduce((n, l) => n + l.amount, 0))}.</span></div>}
        {back && !draft && (
          <div className={WARN_ROW} data-check-back>
            <span className="min-w-0 flex-1"><b className="font-semibold">{p.check!.who} sent {p.check!.lines ? 'the change' : 'it'} back.</b>{p.check!.note ? ` ${p.check!.note}` : ''}{p.check!.changed?.length ? <span className="mt-0.5 block text-[0.875rem] text-ink-2">He changed {together(p.check!.changed)}</span> : null}</span>
            {p.check!.lines && <Button onClick={() => setDraft(p.check!.lines!.map((l) => ({ ...l })))}>Open the change</Button>}
          </div>
        )}
        {p.check?.ok && !!p.check.changed?.length && p.status === 'Sent' && <div className="mb-3 rounded-[0.875rem] bg-wash px-5 py-3 text-[0.9375rem] text-ink max-sm:px-4" data-check-changed>{p.check.who} changed: {together(p.check.changed)}</div>}
        {p.status === 'Sent' && p.missed && <div className={WARN_ROW} data-ipo-missed><span className="min-w-0 flex-1">It didn’t reach {who}: {p.missed}.</span><Button onClick={again}>Send again</Button></div>}
        {qbBad && <div className={WARN_ROW} data-ipo-qb-warn><IPOQb p={p} /></div>}
        <PoTable lines={lines} total={total} changes={draft ? [] : p.changes} onChange={draft ? setDraft : undefined} />
        {draft && first && <WhoChecks />}
        <IPOPay p={p} total={total} />
        {past && <IPOHistory p={p} />}
      </div>
    </Modal>
  )
}

/** a PO's lines, the same table wherever it's shown: each line of the estimate in its room. Being changed: every box can be
 *  typed in, every line taken off. `prices` off: the work alone, before anyone is picked */
function PoTable({ lines, total, changes, onChange, none, prices = true }: { lines: (IPOLine & { k?: string })[]; total: number; changes: IPO['changes']; onChange?: (ls: IPOLine[]) => void; /** said when there's nothing on it */ none?: string; prices?: boolean }) {
  const cents = (n: number) => fmtMoney(n, { cents: n % 1 !== 0 })
  const num = (t: string) => { const n = Number(t.replace(/[^\d.]/g, '')); return isFinite(n) ? n : 0 }
  const set = (i: number, f: (l: IPOLine) => IPOLine) => onChange?.(lines.map((l, k) => (k === i ? f(l) : l)))
  const G = cn('grid items-center gap-x-3 pl-5 max-sm:pl-4', !prices ? (onChange ? 'grid-cols-[minmax(0,1fr)_6.5rem_2.25rem] pr-2' : 'grid-cols-[minmax(0,1fr)_6.5rem] pr-5 max-sm:pr-4')
    : onChange ? 'grid-cols-[minmax(0,1fr)_6rem_5.5rem_6.5rem_2.25rem] pr-2 max-sm:grid-cols-[1fr_1fr_1fr_2.25rem] max-sm:gap-y-2' : 'grid-cols-[minmax(0,1fr)_6rem_5rem_6.5rem] pr-5 max-sm:grid-cols-[minmax(0,1fr)_6rem] max-sm:pr-4')
  const unit = (l: IPOLine) => l.qty.replace(/^[\d,.\s]+/, '')
  const wide = prices ? 'max-sm:col-span-full' : ''
  const room = (l: IPOLine, i: number) => !!l.room && l.room !== lines[i - 1]?.room && <div className="border-t border-line-2 bg-[#f7f4ee] px-5 py-1.5 text-[0.8125rem] font-semibold text-ink-2 max-sm:px-4" data-po-room>{l.room}</div>
  const said = (l: IPOLine) => l.note && <span className="block break-words text-[0.8125rem] leading-snug text-muted">{l.note}</span>
  return (
    <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-po-table>
      <div className={cn(G, HEAD_CELLS, prices && (onChange ? 'max-sm:[&>span:first-child]:hidden' : 'max-sm:hidden'))}><span>Work</span><span className={cn('text-right', onChange && 'pr-2')}>Qty</span>{prices && <><span className={cn('text-right', onChange && 'pr-2')}>Rate</span><span className={cn('text-right', onChange && 'pr-2')}>Pay</span></>}{onChange && <span />}</div>
      {lines.map((l, i) => (
        <React.Fragment key={l.k || `${i}|${lines.length}`}>
          {room(l, i)}
          {onChange ? (
            <div className={cn(G, 'min-h-12 border-t border-line-2 py-1.5', l.room && l.room !== lines[i - 1]?.room && 'border-t-0')} data-po-line={l.itemId || i}>
              <span className={cn('min-w-0', wide)}>
                {/* a line that was typed in here is named here; the estimate's own keep its words */}
                <textarea rows={1} defaultValue={l.item} placeholder="The work" aria-label="The work" onBlur={(e) => { const v = e.target.value.replace(/\s+/g, ' ').trim(); if (v !== l.item) set(i, (y) => ({ ...y, item: v })) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} className={cn(CELL, '-ml-[0.5625rem] block !h-auto w-[calc(100%+0.5625rem)] resize-none break-words bg-transparent py-0.5 text-left leading-6 [field-sizing:content]', !l.item && 'bg-warn-50')} data-po-work />
                {said(l)}
              </span>
              <input inputMode="decimal" key={`q${l.n}`} defaultValue={l.n ? l.qty || l.n : ''} placeholder={l.qty || 'Qty'} aria-label="How much" onBlur={(e) => { const n = num(e.target.value), u = e.target.value.replace(/^[\d,.\s]+/, '').trim() || unit(l), q = n ? `${n.toLocaleString('en-US')} ${u}`.trim() : ''; if (n !== (l.n || 0) || (n && q !== l.qty)) set(i, (y) => ({ ...y, n: n || undefined, qty: q, amount: n && y.rate ? Math.round(n * y.rate) : y.amount })) }} className={CELL} data-po-qty />
              {prices && <>
                <input inputMode="decimal" key={`r${l.rate}`} defaultValue={l.rate ? cents(l.rate) : ''} placeholder="Rate" aria-label="His rate" onBlur={(e) => { const r = num(e.target.value); if (r !== (l.rate || 0)) set(i, (y) => ({ ...y, rate: r || undefined, amount: r && y.n ? Math.round(r * y.n) : y.amount })) }} className={CELL} data-po-rate />
                <input inputMode="decimal" key={`a${l.amount}`} defaultValue={l.amount ? fmtMoney(l.amount) : ''} placeholder="Pay" aria-label="His pay" onBlur={(e) => { const a = num(e.target.value); if (a !== l.amount) set(i, (y) => ({ ...y, amount: a, rate: y.n && a ? Math.round((a / y.n) * 100) / 100 : undefined })) }} className={cn(CELL, 'font-medium', !l.amount && 'bg-warn-50')} data-po-pay />
              </>}
              <button type="button" aria-label={`Take ${l.item || 'this line'} off`} onClick={() => onChange(lines.filter((_, k) => k !== i))} className={cn(CELL_X, prices && 'max-sm:col-start-4 max-sm:row-start-2')} data-po-off><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <div className={cn(G, 'min-h-12 border-t border-line-2 py-2 text-[0.9375rem]')} data-po-line={l.itemId || i}>
              <span className="min-w-0 break-words text-ink">{l.item}{said(l)}{prices && <span className="block text-[0.8125rem] text-muted sm:hidden">{l.qty}{l.rate ? ` × ${cents(l.rate)}` : ''}</span>}</span>
              <span className={cn('text-right tnum text-ink-2', prices && 'max-sm:hidden')}>{l.qty}</span>
              {prices && <>
                <span className="text-right tnum text-ink-2 max-sm:hidden">{l.rate ? cents(l.rate) : ''}</span>
                <span className="text-right font-medium tnum text-ink">{fmtMoney(l.amount)}</span>
              </>}
            </div>
          )}
        </React.Fragment>
      ))}
      {!lines.length && none && <div className="border-t border-line-2 px-5 py-5 text-[0.9375rem] text-muted max-sm:px-4">{none}</div>}
      {changes.map((c) => (
        <div key={c.co} className={cn(G, 'min-h-12 border-t border-line-2 py-2 text-[0.9375rem]')} data-po-change={c.co}>
          <span className="min-w-0 break-words text-ink">{c.text}<span className="block text-[0.8125rem] text-muted">{c.co}{c.status === 'pending' ? ' · waiting for his yes' : ''}</span></span>
          <span className="text-right tnum text-ink-2 max-sm:hidden">{c.qty}</span><span className="max-sm:hidden" />
          <span className={cn('text-right font-medium tnum', c.status === 'pending' ? 'text-muted' : 'text-ink')}>{fmtMoney(c.amount)}</span>
        </div>
      ))}
      {onChange && <button type="button" onClick={() => onChange([...lines, { item: '', qty: '', amount: 0 }])} className="flex h-11 w-full items-center gap-2 border-t border-line-2 px-5 text-left text-[0.9375rem] font-medium text-brand-700 transition-colors hover:bg-wash max-sm:px-4" data-po-add><Plus className="h-4 w-4" />Add a line</button>}
      {prices && <div className={TOTAL_ROW}><span>Total</span><span className={cn('tnum', onChange && 'pr-11')} data-ipo-total>{fmtMoney(total)}</span></div>}
    </div>
  )
}

/** its copy in QuickBooks: there, with its number — or not yet, why, and what to do about it */
function IPOQb({ p }: { p: IPO }) {
  const s = useStore()
  const [busy, setBusy] = React.useState(false)
  const again = () => { setBusy(true); void pushIPO(p.id, { say: true }).finally(() => setBusy(false)) }
  if (p.qb?.id && !p.qb.error) return <a href={`https://app.qbo.intuit.com/app/purchaseorder?txnId=${encodeURIComponent(p.qb.id)}`} target="_blank" rel="noopener noreferrer" className="text-[0.9375rem] text-ink underline-offset-2 hover:underline" data-ipo-qb="in">{p.qb.closed ? 'Closed in QuickBooks' : 'In QuickBooks'}</a>
  if (p.qb?.error === 'novendor') return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2" data-ipo-qb="who">
      {vendorChoices.length
        ? <span className="min-w-[14rem] flex-1"><SearchSelect label={`Which vendor is ${PEOPLE[p.crew].short}?`} value="" onChange={(v) => { if (!v) return; s.commit((st) => { st.rules.qbVendors = { ...(st.rules.qbVendors || {}), [v]: p.crew } }, undefined, { undo: false }); again() }} options={vendorChoices.map((v) => ({ key: v.id, label: v.name }))} placeholder={`Which vendor is ${PEOPLE[p.crew].short}?`} /></span>
        : <Button size="sm" disabled={busy} onClick={again}>{busy ? 'Looking' : `Pick ${PEOPLE[p.crew].short} in QuickBooks`}</Button>}
    </span>
  )
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.9375rem]" data-ipo-qb="out">
      <span className={p.qb?.error ? 'font-medium text-warn-700' : 'text-muted'}>{busy ? 'Going into QuickBooks' : p.qb?.error ? `Not in QuickBooks yet. ${p.qb.error}` : 'Not in QuickBooks yet'}</span>
      {!busy && p.status !== 'Rejected' && <Button onClick={again} data-ipo-qb-again>{p.qb?.error ? 'Try again' : 'Put it in'}</Button>}
    </span>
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
            <EstTag cat="approved" word="Paid" />
            <span className="w-[5.625rem] text-right font-semibold tnum text-ink">{fmtMoney(earlier)}</span>
          </div>
        )}
        {weeks.map(({ w, r, amount }) => (
          <button key={w.key} onClick={() => s.open({ t: 'pay', crew: p.crew, week: w.key })} className="flex items-center gap-3 border-b border-line-2 py-2.5 text-left text-[0.875rem] last:border-0 row-hover">
            <span className="flex-1 text-ink">Week of {w.label}</span>
            {r && <EstTag cat={PAY_TAG[r.state].cat} word={PAY_TAG[r.state].word} />}
            <span className="w-[5.625rem] text-right font-semibold tnum text-ink">{fmtMoney(amount)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

/* ================= a new PO, priced from our items ================= */
type DraftLine = { itemId: string; n: number; price: number }
const NEW_GRID = 'grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem_6.5rem_2.25rem] items-center gap-x-3 pl-5 pr-2 max-sm:grid-cols-[1fr_1fr_1fr_2.25rem] max-sm:gap-y-2 max-sm:pl-4'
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
          <Button className={cn(ALSO, 'ml-auto max-sm:ml-0')} disabled={!job || !lines.length} onClick={() => s.open({ t: 'email', what: { kind: 'po', draft: { jobId: job, supplier: vendor, lines, neededBy: needed, why: whyWords(why) || undefined } } })}>See the email</Button>
          <Button variant="primary" icon={<Send />} className={NEXT} disabled={!job || !lines.length || !whyOk(why) || (dupes.length > 0 && !again)} title={job && lines.length && !whyOk(why) ? 'Pick why we’re ordering first' : undefined} onClick={send} data-send-po data-po-ask={ask ? '1' : undefined}>{ask ? `Ask ${approverNames} to approve` : `Send to ${vendor}${lines.every((l) => l.price) && total ? ` · ${fmtMoney(total)}` : ''}`}</Button>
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
      {/* the same table as every PO */}
      <FormRow label="What to order" hint={useTake && j ? <SetupLine jobId={j.id} /> : undefined}>
        <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-po-table>
          <div className={cn(NEW_GRID, HEAD_CELLS, 'max-sm:[&>span:first-child]:hidden')}><span>Item</span><span className="text-right">Qty</span><span className="text-right">Price</span><span className="text-right">Amount</span><span /></div>
          {lines.map((l, i) => {
            const it = s.items.find((x) => x.id === l.itemId)!
            const set = (p: Partial<DraftLine>) => setLines((L) => L.map((x, k) => (k === i ? { ...x, ...p } : x)))
            const how = useTake ? take?.lines.find((x) => x.itemId === l.itemId) : undefined
            const sub = [it.brand ? it.name : '', it.cost ? `Last paid ${fmtMoney(it.cost, { cents: it.cost % 1 !== 0 })} a ${it.unit}` : ''].filter(Boolean).join(' · ')
            return (
              <div key={`${l.itemId}|${i}|${lines.length}`} className={cn(NEW_GRID, 'min-h-14 border-t border-line-2 py-2')} data-new-line={l.itemId}>
                <span className="flex min-w-0 items-center gap-3 max-sm:col-span-full">
                  <ItemThumb item={it} size={36} />
                  <span className="min-w-0">
                    <span className="block break-words text-[0.9375rem] text-ink">{it.brand ? `${it.brand} ${it.product}` : it.name}</span>
                    {sub && <span className="block break-words text-[0.8125rem] text-muted">{sub}</span>}
                    {how && <CalcHow line={how} unit={it.unit} waste={take!.rules.waste} className="mt-0.5" />}
                  </span>
                </span>
                <Num value={l.n} onChange={(n) => set({ n })} label={`Quantity · ${it.name}`} />
                <Num value={l.price} onChange={(n) => set({ price: n })} label={`Price · ${it.name}`} money />
                <span className="pr-2 text-right text-[0.9375rem] font-medium tnum text-ink">{fmtMoney(l.n * l.price)}</span>
                <button type="button" aria-label="Remove line" onClick={() => setLines((L) => L.filter((_, k) => k !== i))} className={CELL_X}><X className="h-4 w-4" /></button>
              </div>
            )
          })}
          <div className="border-t border-line-2 px-3 py-1.5">
            <ItemPicker types={['material']} label="Add an item" onPick={(it) => setLines((L) => [...L, { itemId: it.id, n: 1, price: it.cost }])} />
          </div>
          <div className={TOTAL_ROW}><span>Total</span><span className="tnum">{fmtMoney(total)}</span></div>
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
                    <span className="min-w-0 flex-1 break-words text-[0.9375rem] leading-5 text-ink">{it?.name || l.itemId}</span>
                    <span className="w-16 shrink-0 text-right"><Num value={n(x.j.id, l)} onChange={(k) => setQty((q) => ({ ...q, [`${x.j.id}|${l.itemId}`]: Math.max(0, k) }))} label={`How many · ${it?.name || ''} · ${x.j.name}`} /></span>
                    <span className="w-14 shrink-0 text-[0.8125rem] text-muted">{it ? qtyLabel(n(x.j.id, l), it.unit).replace(/^[\d,]+\s*/, '') : ''}</span>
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
  const text = !value ? '' : money ? fmtMoney(value, { cents: value % 1 !== 0 }) : String(value)
  const [v, setV] = React.useState(text)
  React.useEffect(() => setV(text), [text])
  /* no price yet: amber, the same as on every PO */
  return <input aria-label={label} inputMode="decimal" value={v} placeholder={money ? 'Price' : '0'} onChange={(x) => setV(x.target.value)} onBlur={() => { const n = Number(v.replace(/[^0-9.]/g, '')); if (isNaN(n)) { setV(text); return } onChange(n); if (n === value) setV(text) }} onKeyDown={(x) => { if (x.key === 'Enter') (x.target as HTMLInputElement).blur() }} className={cn(CELL, money && !value && 'bg-warn-50')} />
}

