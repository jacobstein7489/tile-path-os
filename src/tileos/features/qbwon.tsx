/* (Dec 25, 16:29, Jacob: "how many times the estimate doesn't get switched to accepted in QuickBooks?… something has to
 * trigger that") Where an estimate stands, changed here and written in QuickBooks with it: Pending, Revision needed,
 * Approved, Lost. (Dec 26, 22:20: "47 Oak Lane… 1 pending and 2 lost, but the bottom of it says we got it") it's changed on
 * the estimate itself, on its own tag, so it's never a guess which one. Approved: its job is a project from then on (made
 * if it isn't one yet) and nothing else opens ("It asked me right away to make a PO. I don't want to make a PO now"). Its
 * PO waits, on the estimate and under Purchase orders */
import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { useStore, meOf, addHist, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { NOW, TODAY } from '@/tileos/lib/today'
import { fmtMoney, type Job, type Customer } from '@/tileos/data/model'
import { Modal, Menu, MenuItem } from '@/tileos/components/ui/overlay'
import { Button, Field, TextInput } from '@/tileos/components/ui/core'
import { AddressInput } from '@/tileos/components/ui/address'
import { SearchSelect } from '@/tileos/components/ui/select'
import { showPop } from '@/tileos/lib/pop'
import { qbEstimatesKept, qbEstimatesCached, qbEstimateMarked, qbEstimatesChanged, estStanding, fitOf, type QbEst } from './qbscope'
import { qbJobOf, qbName, qbWord, EstTag, TAG, type StandCat } from './qbestlist'
import { useSales, placesOf, standId } from './reportsales'
import { qbWords } from './qbsync'
import { scopeFor } from './qbauto'
import { tell, gotId, lostId, morePO } from './qbnews'
import { approveEstimateInAward } from './flows2'
import { dropJob } from './cleanup'
import { blankPO } from './poest'

const BEFORE = ['request', 'estimating', 'proposal', 'followup', 'lost']
const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase().replace(/[^a-z0-9]+/g, '') === b.toLowerCase().replace(/[^a-z0-9]+/g, '')
const S = () => useStore.getState()
/** what it's called: "Estimate #2048", or the job's when it has no number */
const called = (e: QbEst) => (e.doc ? `Estimate #${e.doc}` : `The estimate for ${whose(e).name}`)
/** the job it's for and the builder it's under, the way QuickBooks files them */
export function whose(e: QbEst) {
  const sales = useSales.getState().sales
  return sales ? { name: placesOf(sales).job(e.customerId, e.customer), of: placesOf(sales).builder(e.customerId, e.customer) } : qbName(e)
}

/* ---------------- the project it's for ---------------- */
/** surely its own already: by its name or address, or the one our own estimate for it is on */
const hadOf = (s: Store, e: QbEst): Job | undefined => qbJobOf(s, e, true) || s.jobs[s.estimates.find((x) => x.qb?.id === e.id)?.jobId || '']
/** made out to the builder alone: the job isn't on it. (A client with just this one job: his name is the job's) */
function nameless(e: QbEst) {
  const nm = whose(e)
  const top = (x: QbEst) => x.customer.split(':')[0].trim().toLowerCase()
  return (!nm.of || same(nm.of, nm.name)) && !/\d/.test(nm.name) && (qbEstimatesCached() || []).some((x) => x.id !== e.id && top(x) === top(e))
}
const theirs = (j: Job, e: QbEst) => !['complete', 'lost'].includes(j.stage) && (fitOf(j, e) > 0 || e.customer.split(':').some((p) => same(p, j.client)))
/** only he knows: the job's name isn't on it, or it may be one of the client's projects under another name. An address that
 *  isn't here yet is a new project */
const unsure = (s: Store, e: QbEst) => !hadOf(s, e) && (nameless(e) || (!/^\d/.test(whose(e).name) && Object.values(s.jobs).some((j) => theirs(j, e))))

/** its job, a project from now on: the one it is already, else a new one. Its id, and whether it's new */
function projectFromQb(e: QbEst, o: { name: string; address: string; client: string; /** a part of this project */ into?: string }): { id: string; made: boolean } {
  const had = (o.into && S().jobs[o.into]) || hadOf(S(), e)
  const id = had?.id || 'p' + Date.now().toString(36)
  const total = Math.round(e.total)
  S().commit((s) => {
    const me = meOf(s.role)
    let j: Job | undefined = s.jobs[id]
    let got: NonNullable<Job['qb']>['got']
    if (!j) {
      let clientId = Object.values(s.clients).find((c) => same(c.name, o.client))?.id
      if (!clientId) {
        clientId = 'c' + id
        s.clients[clientId] = { id: clientId, name: o.client, kind: 'General contractor', address: '', phone: '', email: '', notes: '', contacts: [] } as Customer
      }
      s.jobs[id] = {
        id, name: o.name, client: s.clients[clientId].name, clientId, address: o.address, stage: 'setup', kind: 'install', status: 'info', headline: 'New project · setup starts',
        issues: [{ tone: 'warn', text: 'Setup not started' }], pm: 'ys', site: 'yakov', next: { text: 'Pick the installer', owner: 'ys', due: 'Today' },
        keyDate: { label: 'Won', value: NOW }, swatch: 'bianco', building: 'house', contract: total || undefined, stageDates: { won: NOW, setup: NOW },
      } as Job
      j = s.jobs[id]
      got = { est: e.id, made: true }
      s.rooms[id] = []
      s.prep[id] = { target: 'TBD', meeting: { text: 'TBD' }, installer: 'tbd', confirmed: 'no', paperwork: 'no', po: 'no', material: 'no', deposit: total && s.rules.depositPct ? 'no' : 'na' } as unknown as Store['prep'][string]
      /* the company's rule for a deposit, the same as any new project */
      const pct = s.rules.depositPct
      if (total && pct) s.money.unshift({ id: 'dep-' + id, jobId: id, kind: 'deposit', title: `Deposit ${pct}%`, amount: Math.round((total * pct) / 100), step: 0, state: 'todo', due: 'Today', dueTone: 'warn', note: 'Created with the project.', log: [{ date: NOW, who: 'system', text: 'Estimate approved' }] } as Store['money'][number])
    } else if (BEFORE.includes(j.stage)) {
      const { stage, contract, keyDate, stageDates, status, headline, next } = j
      got = { est: e.id, was: { stage, contract, keyDate, stageDates, status, headline, next } }
      j.stage = 'setup'
      j.contract = total || j.contract
      j.keyDate = { label: 'Won', value: NOW }
      j.stageDates = { ...(j.stageDates || {}), won: NOW }
      j.status = 'info'
      j.headline = 'Approved · setup starts'
      j.next = { text: 'Pick the installer', owner: 'ys', due: 'Today' }
      s.tasks.forEach((t) => { if (t.jobId === id && t.type === 'Pricing' && t.state !== 'done') { t.state = 'done'; t.doneAt = 'Just now'; t.log.push({ date: NOW, who: me, text: 'Approved' }) } })
    } else morePO(s, id, e.doc)
    if (s.estimates.some((x) => x.jobId === id && x.qb?.id === e.id && x.status !== 'approved')) approveEstimateInAward(s, id)
    /* its estimate, by number: found again even under a builder's name with no address on it */
    j.qb = { ...(j.qb || {}), ids: Array.from(new Set([...(j.qb?.ids || []), e.id])), ...(got ? { got } : {}) }
    addHist(s, id, { who: me, kind: 'pricing', title: `Estimate approved · ${fmtMoney(total)}`, detail: `${e.doc ? `Estimate #${e.doc}, accepted` : 'Accepted'} in QuickBooks` })
    /* everyone knows, once; the to-do to start it is done */
    tell(s, gotId(e.id), `${j.name} is approved`, { jobId: id, by: me })
    s.tasks.forEach((t) => { if (t.state !== 'done' && t.action?.kind === `qbwon:${e.id}`) { t.state = 'done'; t.doneAt = 'Just now'; t.log.push({ date: NOW, who: me, text: 'Approved' }) } })
  }, undefined, { undo: false })
  return { id, made: !had }
}
/** a yes taken back: the project it made goes with it, as long as nothing was done on it; a job that was being priced is
 *  priced again. What became of the project, in a few words */
function takeBack(s: Store, e: QbEst): string {
  s.notices = s.notices.filter((n) => n.id !== gotId(e.id))
  const j = Object.values(s.jobs).find((x) => x.qb?.got?.est === e.id)
  const got = j?.qb?.got
  if (!j || !got) return ''
  if (s.ipos.some((p) => p.jobId === j.id && !blankPO(p)) || [s.pos, s.bookings, s.asks || []].some((l) => (l as { jobId?: string }[]).some((x) => x.jobId === j.id))) return `${j.name} is still in Projects: work was started on it.`
  if (got.made) { const { name, clientId } = j; dropJob(s, j.id); if (clientId === 'c' + j.id) delete s.clients[clientId]; return `${name} is off Projects.` }
  Object.assign(j, got.was)
  delete j.qb!.got
  const own = s.estimates.find((x) => x.jobId === j.id && x.qb?.id === e.id)
  if (own?.status === 'approved') { own.status = 'sent'; own.approvedOn = undefined; own.revs.forEach((r) => { if (r.status === 'approved') r.status = 'sent' }) }
  return `${j.name} is off Projects.`
}

/* ---------------- changing it ---------------- */
/** the same word in QuickBooks. What went wrong, when something did */
async function write(e: QbEst, to: 'Accepted' | 'Rejected' | 'Pending'): Promise<string> {
  if (!REAL.qb?.markEstimate) return 'QuickBooks isn’t connected'
  const r = await REAL.qb.markEstimate(e.id, to === 'Rejected', to === 'Accepted', qbWord(e)).catch(() => ({ ok: false as const, why: 'offline', detail: undefined }))
  if (!r.ok) { qbEstimatesChanged(); return qbWords(r) }
  qbEstimateMarked(e.id, r.status)
  /* Reports' win rate too */
  const sa = useSales.getState().sales
  if (sa) useSales.setState({ sales: { ...sa, estimates: sa.estimates.map((x) => (x.id === e.id ? { ...x, status: r.status } : x)) } })
  return ''
}
/** what opens next: in place of the window that asked for it, or over the estimate, to come back to */
const next = (w: { t: string; [k: string]: unknown }) => (['qbwon', 'pojob'].includes(S().modals.at(-1)?.t || '') ? S().swap(w) : S().open(w))
export type Move = { /** where it's shown to stand now */ now: StandCat; /** what's next once it's approved: its PO, or its project */ then?: 'po' | 'job'; /** the project, answered */ sure?: { name: string; address?: string; into?: string } }
/** move it: QuickBooks first, then here. What went wrong, when something did (nothing is changed then) */
export async function moveEst(e: QbEst, to: StandCat, o: Move): Promise<string> {
  if (to === 'approved' && !o.sure && unsure(S(), e)) { next({ t: 'qbwon', id: e.id, now: o.now, then: o.then }); return '' }
  const want = to === 'approved' ? 'Accepted' : to === 'lost' ? 'Rejected' : 'Pending'
  if (qbWord(e) !== want && !(to === 'approved' && estStanding(e) === 'approved')) { const bad = await write(e, want); if (bad) { if (!o.sure) showPop({ title: `${called(e)} wasn’t changed`, sub: `${bad}.`, tone: 'warn' }); return bad } }
  const nm = whose(e)
  const pro = to === 'approved' ? projectFromQb(e, { name: o.sure?.name || nm.name, address: o.sure?.address ?? (/^\d/.test(nm.name) ? nm.name : ''), client: nm.of || nm.name, into: o.sure?.into }) : undefined
  let sub = pro?.made ? `${S().jobs[pro.id]?.name} is a project now.` : ''
  S().commit((s) => {
    const me = meOf(s.role)
    if (o.now === 'approved' && to !== 'approved') sub = takeBack(s, e)
    /* a revision needed: QuickBooks has no word for it, so it's kept here, on this estimate */
    s.qbStand = s.qbStand || {}
    Object.keys(s.qbStand).forEach((k) => { if (s.qbStand[k].newest === e.id) delete s.qbStand[k] })
    if (to === 'revision') s.qbStand[standId(e.id)] = { cat: 'revision', by: me, on: TODAY, newest: e.id, was: qbWord(e) === want ? e.status || '' : want }
    /* written in Tile OS: its own copy says the same, and nobody follows it up any more */
    const ours = s.estimates.find((x) => x.qb?.id === e.id)
    if (ours && to === 'lost') { ours.status = 'lost'; s.tasks.forEach((t) => { if (t.jobId === ours.jobId && t.type === 'Pricing' && t.state !== 'done') { t.state = 'done'; t.doneAt = 'Just now'; t.log.push({ date: NOW, who: me, text: 'Lost' }) } }) } else if (ours?.status === 'lost') ours.status = 'sent'
    if (to === 'lost') tell(s, lostId(e.id), `${nm.name} is lost`, { by: me, kind: 'pricing' })
    else s.notices = s.notices.filter((n) => n.id !== lostId(e.id))
  }, undefined, { undo: false })
  if (pro) {
    if (o.then === 'po') next({ t: 'book', jobId: pro.id, ests: [e.id] })
    if (o.then === 'job') { S().closeAll(); S().go({ page: 'job', id: pro.id }) }
    /* its rooms and square feet, read from the estimate meanwhile */
    void scopeFor(pro.id, { quiet: true, again: true }).finally(() => qbEstimatesChanged())
  }
  if (o.then !== 'po') showPop({
    title: `${called(e)} ${to === 'approved' ? 'is approved' : to === 'lost' ? 'is lost' : to === 'revision' ? 'needs a revision' : 'is pending'}`,
    sub: [sub, qbWord(e) === want ? '' : 'Changed in QuickBooks too.'].filter(Boolean).join(' ') || undefined,
    undo: o.now === to ? undefined : () => void moveEst({ ...e, status: want }, o.now, { now: to, sure: o.now === 'approved' ? { name: nm.name } : undefined }),
  })
  return ''
}
/** its to-do ("Start 88 Cedar Lane"), accepted in QuickBooks itself: its job, a project */
export async function openWon(estId: string, then: Move['then'] = 'job') {
  const e = ((await qbEstimatesKept()) || []).find((x) => x.id === estId)
  if (!e) { showPop({ title: 'QuickBooks doesn’t have this estimate anymore', tone: 'warn' }); return }
  void moveEst(e, 'approved', { now: 'approved', then })
}

/** where it stands, on its own tag: a tap on it and the four are there. One made into an invoice only says it */
export function EstStatus({ e, now, align = 'end' }: { e: QbEst; now: StandCat; align?: 'start' | 'end' }) {
  const role = useStore((s) => s.role)
  const [busy, setBusy] = React.useState(false)
  const word = now === 'approved' && /^(closed|converted)$/i.test(e.status || '') ? 'Invoiced' : undefined
  if (word || !['owner', 'pm', 'office', 'estimator'].includes(role)) return <EstTag cat={now} />
  const pick = (c: StandCat) => { if (c === now || busy) return; setBusy(true); void moveEst(e, c, { now }).finally(() => setBusy(false)) }
  /* on a line that opens the estimate: picking here isn't a tap on the line */
  const stop = (ev: React.SyntheticEvent) => ev.stopPropagation()
  return (
    <span className="inline-flex" onClick={stop} onKeyDown={stop}>
    <Menu align={align} width={210} trigger={
      <button type="button" aria-label={`${TAG[now].word}. Change it`} className="rounded-full outline-none transition-[filter] hover:brightness-[.97] focus-visible:ring-2 focus-visible:ring-brand-600" data-est-status={now}>
        <EstTag cat={now} word={busy ? 'Saving' : undefined} right={<ChevronDown className="h-3.5 w-3.5" strokeWidth={2.25} />} />
      </button>
    }>
      {(['sent', 'revision', 'approved', 'lost'] as StandCat[]).map((c) => (
        <MenuItem key={c} icon={<span className="block h-2.5 w-2.5 rounded-full" style={{ background: TAG[c].fg }} />} checked={now === c} onSelect={() => pick(c)} data-est-to={c}>{TAG[c].word}</MenuItem>
      ))}
    </Menu>
    </span>
  )
}

/** the one thing asked before it's approved: which project it's for. (Its PO wanted while it's still pending: approved first,
 *  said plainly) */
export function QbWonModal({ id, now = 'sent', then, level }: { id: string; now?: StandCat; then?: Move['then']; level: number }) {
  const s = useStore()
  const e = qbEstimatesCached()?.find((x) => x.id === id)
  const nm = e ? whose(e) : { name: '', of: '' }
  const [none] = React.useState(() => !!e && nameless(e))
  const [ask] = React.useState(() => !!e && unsure(S(), e))
  const [into, setInto] = React.useState('')
  const [name, setName] = React.useState(none ? '' : nm.name)
  const [address, setAddress] = React.useState(!none && /^\d/.test(nm.name) ? nm.name : '')
  const [busy, setBusy] = React.useState(false)
  const [bad, setBad] = React.useState('')
  if (!e) return null
  const projects = Object.values(s.jobs).filter((j) => !['complete', 'lost'].includes(j.stage)).map((j) => ({ j, own: theirs(j, e) })).sort((a, b) => Number(b.own) - Number(a.own) || a.j.name.localeCompare(b.j.name))
  const go = async () => {
    setBusy(true); setBad('')
    const why = await moveEst(e, 'approved', { now, then, sure: { name: (name || address).trim(), address: address.trim(), into: into || undefined } })
    setBusy(false)
    if (why) setBad(why)
    else if (!then) s.close()
  }
  return (
    <Modal level={level} size="sm" onClose={s.close} title={ask ? 'Which project is it for?' : `Approve ${e.doc ? `estimate #${e.doc}` : 'it'}?`} inlineClose fit footer={
      <div className="flex w-full justify-end gap-2 max-sm:[&>*]:flex-1"><Button onClick={s.close}>Cancel</Button><Button variant="primary" disabled={busy || (ask && !into && !(name.trim() || address.trim()))} onClick={() => void go()} data-qb-won-go>{busy ? 'Saving' : now === 'approved' ? 'Add to Projects' : 'Approve'}</Button></div>
    }>
      <div className="flex flex-col gap-5 pb-1">
        <p className="m-0 text-[0.9375rem] text-ink-2" data-qb-won-say>{ask ? [nm.of && nm.of !== nm.name ? nm.of : nm.name, e.doc ? `#${e.doc}` : '', fmtMoney(e.total)].filter(Boolean).join(' · ') : `${nm.name} is still pending. Its PO can be made once it’s approved. It changes in QuickBooks too.`}</p>
        {ask && projects.length > 0 && (
          <Field label="Project">
            <SearchSelect label="Project" value={into} emptyLabel="A new project" placeholder="A new project" onChange={setInto} options={projects.map(({ j }) => ({ key: j.id, label: j.name, hint: j.client !== j.name ? j.client : undefined }))} search className="w-full" />
          </Field>
        )}
        {ask && !into && (
          <>
            <Field label="Project name"><TextInput value={name} onChange={(ev) => setName(ev.target.value)} placeholder={none ? 'The street address works' : ''} data-qb-won-name /></Field>
            <Field label="Address"><AddressInput value={address} onChange={setAddress} data-qb-won-address /></Field>
          </>
        )}
        {bad && <p className="m-0 text-[0.9375rem] font-medium text-bad-600" data-qb-won-bad>{bad}. Nothing was changed.</p>}
      </div>
    </Modal>
  )
}
