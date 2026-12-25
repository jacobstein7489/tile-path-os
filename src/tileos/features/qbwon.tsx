/* (Dec 25, 16:29, Jacob: "how many times the estimate doesn't get switched to accepted in QuickBooks? It needs to go
 * through some workflow… something has to trigger that") "We got it": the one tap that starts a job. The estimate is
 * Accepted in QuickBooks, the job is a project here (made if it isn't one yet), and the window to pick its installer
 * opens. Later, with the estimates sent from here, the client's own yes sets off the same thing */
import * as React from 'react'
import { useStore, meOf, addHist, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { NOW } from '@/tileos/lib/today'
import { fmtMoney, type Job, type Customer } from '@/tileos/data/model'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button, Field, TextInput } from '@/tileos/components/ui/core'
import { AddressInput } from '@/tileos/components/ui/address'
import { cn } from '@/tileos/lib/utils'
import { showPop } from '@/tileos/lib/pop'
import { qbEstimatesKept, qbEstimatesCached, qbEstimateMarked, qbEstimatesChanged, estStanding, type QbEst } from './qbscope'
import { qbJobOf, qbDay, qbWhat, qbName } from './qbestlist'
import { useSales, placesOf } from './reportsales'
import { qbWords } from './qbsync'
import { scopeFor } from './qbauto'
import { tell, gotId } from './qbnews'

const BEFORE = ['request', 'estimating', 'proposal', 'followup', 'lost']
const same = (a?: string, b?: string) => !!a && !!b && a.toLowerCase().replace(/[^a-z0-9]+/g, '') === b.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** the job of these estimates, a project from now on: the one it is already, else a new one. Its id */
export function projectFromQb(ests: QbEst[], o: { name: string; address: string; client: string }): string {
  const s0 = useStore.getState()
  const had = ests.map((e) => qbJobOf(s0, e)).find(Boolean)
  const id = had?.id || 'p' + Date.now().toString(36)
  const total = Math.round(ests.reduce((n, e) => n + e.total, 0))
  const nos = ests.map((e) => (e.doc ? `#${e.doc}` : '')).filter(Boolean).join(', ')
  s0.commit((s) => {
    const me = meOf(s.role)
    let j: Job | undefined = s.jobs[id]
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
      s.rooms[id] = []
      s.prep[id] = { target: 'TBD', meeting: { text: 'TBD' }, installer: 'tbd', confirmed: 'no', paperwork: 'no', po: 'no', material: 'no', deposit: total && s.rules.depositPct ? 'no' : 'na' } as unknown as Store['prep'][string]
      /* the company's rule for a deposit, the same as any new project */
      const pct = s.rules.depositPct
      if (total && pct) s.money.unshift({ id: 'dep-' + id, jobId: id, kind: 'deposit', title: `Deposit ${pct}%`, amount: Math.round((total * pct) / 100), step: 0, state: 'todo', due: 'Today', dueTone: 'warn', note: 'Created with the project.', log: [{ date: NOW, who: 'system', text: 'We got it' }] } as Store['money'][number])
    } else if (BEFORE.includes(j.stage)) {
      j.stage = 'setup'
      j.contract = total || j.contract
      j.keyDate = { label: 'Won', value: NOW }
      j.stageDates = { ...(j.stageDates || {}), won: NOW }
      j.status = 'info'
      j.headline = 'We got it · setup starts'
      j.next = { text: 'Pick the installer', owner: 'ys', due: 'Today' }
      s.tasks.forEach((t) => { if (t.jobId === id && t.type === 'Pricing' && t.state !== 'done') { t.state = 'done'; t.doneAt = 'Just now'; t.log.push({ date: NOW, who: me, text: 'We got it' }) } })
    }
    /* its estimates, by number: found again even under a builder's name with no address on them */
    j.qb = { ...(j.qb || {}), ids: Array.from(new Set([...(j.qb?.ids || []), ...ests.map((e) => e.id)])) }
    addHist(s, id, { who: me, kind: 'pricing', title: `We got it · ${fmtMoney(total)}`, detail: nos ? `Estimate ${nos}, accepted in QuickBooks` : 'Accepted in QuickBooks' })
    /* everyone knows, once; the to-do to start it is done */
    ests.forEach((e, i) => { if (!i) tell(s, gotId(e.id), `We got ${j!.name}`, { jobId: id, by: me }); else if (!s.notices.some((n) => n.id === gotId(e.id))) s.notices.push({ id: gotId(e.id), jobId: id, text: `We got ${j!.name}`, by: me, for: [], when: 'Just now', kind: 'money', unread: false }) })
    s.tasks.forEach((t) => { if (t.state !== 'done' && ests.some((e) => t.action?.kind === `qbwon:${e.id}`)) { t.state = 'done'; t.doneAt = 'Just now'; t.log.push({ date: NOW, who: me, text: 'We got it' }) } })
  }, undefined, { undo: false })
  return id
}
/** its to-do ("Start 88 Cedar Lane"): the same window */
export async function openWon(estId: string) {
  const e = ((await qbEstimatesKept()) || []).find((x) => x.id === estId)
  if (!e) { showPop({ title: 'QuickBooks doesn’t have this estimate anymore', tone: 'warn' }); return }
  const sales = useSales.getState().sales
  const nm = sales ? { name: placesOf(sales).job(e.customerId, e.customer), of: placesOf(sales).builder(e.customerId, e.customer) } : qbName(e)
  useStore.getState().open({ t: 'qbwon', ids: [estId], job: nm.name, client: nm.of })
}

export function QbWonModal({ ids, job, client, level }: { ids: string[]; job: string; client?: string; level: number }) {
  const s = useStore()
  const docs = ids.map((id) => qbEstimatesCached()?.find((x) => x.id === id)).filter((x): x is QbEst => !!x)
  /* more than one: which ones they said yes to is his to say */
  const [on, setOn] = React.useState<string[]>(docs.length === 1 ? [docs[0].id] : [])
  const had = docs.map((e) => qbJobOf(s, e)).find(Boolean)
  /* a builder's own estimate carries no job on it: its name is asked */
  const builderOnly = (!client || same(client, job)) && !/\d/.test(job)
  const [name, setName] = React.useState(builderOnly ? '' : job)
  const [address, setAddress] = React.useState(!builderOnly && /^\d/.test(job) ? job : '')
  const [busy, setBusy] = React.useState(false)
  const [bad, setBad] = React.useState('')
  const picked = docs.filter((x) => on.includes(x.id))
  const go = async () => {
    setBusy(true); setBad('')
    for (const e of picked) {
      if (estStanding(e) === 'approved') continue
      if (!REAL.qb?.markEstimate) { setBusy(false); setBad('QuickBooks isn’t connected'); return }
      const r = await REAL.qb.markEstimate(e.id, false, true).catch(() => ({ ok: false as const, why: 'offline', detail: undefined }))
      if (!r.ok) { setBusy(false); setBad(qbWords(r)); qbEstimatesChanged(); return }
      qbEstimateMarked(e.id, r.status)
      const sa = useSales.getState().sales
      if (sa) useSales.setState({ sales: { ...sa, estimates: sa.estimates.map((x) => (x.id === e.id ? { ...x, status: r.status } : x)) } })
    }
    const id = projectFromQb(picked, { name: (name || address).trim(), address: address.trim(), client: client || job })
    s.closeAll()
    const gone = s.ipos.some((p) => p.jobId === id && ['Sent', 'Accepted'].includes(p.status))
    showPop({ title: `We got ${useStore.getState().jobs[id]?.name}`, sub: 'Accepted in QuickBooks too.' })
    setTimeout(() => { useStore.getState().open(['owner', 'pm'].includes(s.role) && !gone ? { t: 'book', jobId: id } : { t: 'job', id }) }, 60)
    /* its rooms and square feet, read from the estimate meanwhile; then the page reads QuickBooks again */
    void scopeFor(id, { quiet: true, again: true }).finally(() => qbEstimatesChanged())
  }
  return (
    <Modal level={level} size="sm" onClose={s.close} title={`We got ${builderOnly ? 'it' : job}`} inlineClose fit footer={
      <div className="flex w-full justify-end gap-2 max-sm:[&>*]:flex-1"><Button onClick={s.close}>Cancel</Button><Button variant="primary" disabled={busy || !picked.length || (!had && !(name.trim() || address.trim()))} onClick={() => void go()} data-qb-won-go>{busy ? 'Saving' : 'We got it'}</Button></div>
    }>
      <div className="flex flex-col gap-5 pb-1">
        {docs.length > 1 && (
          <div>
            <div className="mb-2 text-[0.875rem] font-medium text-ink-2">Which did they say yes to?</div>
            <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white">
              {docs.map((e) => {
                const yes = on.includes(e.id)
                return (
                  <button key={e.id} type="button" role="checkbox" aria-checked={yes} onClick={() => setOn((x) => (yes ? x.filter((y) => y !== e.id) : [...x, e.id]))} className={cn('flex w-full items-start gap-3 border-t border-line-2 px-4 py-3 text-left first:border-t-0', yes ? 'bg-brand-50' : 'hover:bg-wash')} data-qb-won-pick={e.id}>
                    <span className={cn('mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-[0.75rem] font-bold', yes ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white')} aria-hidden>{yes ? '✓' : ''}</span>
                    <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-medium text-ink">{e.doc ? `#${e.doc}` : 'No number'}</span><span className="block break-words text-[0.8125rem] text-muted">{[qbDay(e.date), qbWhat(e)].filter(Boolean).join(' · ')}</span></span>
                    <span className="shrink-0 text-[0.9375rem] font-semibold tnum text-ink">{fmtMoney(e.total)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
        {!had && (
          <>
            <Field label="Project name"><TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder={builderOnly ? 'The street address works' : ''} data-qb-won-name /></Field>
            <Field label="Address"><AddressInput value={address} onChange={setAddress} data-qb-won-address /></Field>
          </>
        )}
        <p className="m-0 text-[0.9375rem] text-ink-2">{docs.length === 1 ? (estStanding(docs[0]) === 'open' ? `This marks estimate${docs[0].doc ? ` #${docs[0].doc}` : ''} (${fmtMoney(docs[0].total)}) Accepted in QuickBooks. ` : '') : 'The ones you pick are marked Accepted in QuickBooks. '}Next, you pick the installer.</p>
        {bad && <p className="m-0 text-[0.9375rem] font-medium text-bad-600" data-qb-won-bad>{bad}. Try again.</p>}
      </div>
    </Modal>
  )
}
