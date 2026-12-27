/* Every "button that does something" lives here.
 * Each flow records the event once and routes the consequences:
 * stage, tasks for the right people, money, materials, schedule, and history. */
import { toast, showPop } from '@/tileos/lib/pop'
import { isoOfDay, parseTime } from '@/tileos/data/calendar'
import { useStore, addHist, newTask, closeTasks, setIssues, NOW, meOf, recalc, clockNow, type Store } from '@/tileos/store'
import type { PersonKey, Stage, SwatchKey, Role, Member } from '@/tileos/data/model'
import { siteSpotHolder } from '@/tileos/lib/twins'
import { fmtMoney, PEOPLE } from '@/tileos/data/model'
import type { Task, MoneyItem, PO, TileCheck } from '@/tileos/data/work'
import { needWithWaste, shortNow } from '@/tileos/data/work'
import { surfacePct, tileOf, hasTile, sfFor } from '@/tileos/data/jobs'
import type { Media } from '@/tileos/data/field'
import { nextRef, nextPO } from '@/tileos/lib/utils'
import { approveEstimateInAward } from './flows2'
import { qbLive, pushBill, pushPayment, emailBill, pushEstimate } from './qbsync'
import { mailLive, emailPO, emailBatch } from './mailout'
import { stepsFor, siteOf, realOwner, isFloor } from './steps'
import { REAL } from '@/tileos/lib/save'
import { TODAY, MONDAY, addDays, md, dayShort, workday, shiftISO, shiftText, isoFromLabel, labelFromIso } from '@/tileos/lib/today'
import { sameWords } from './todokinds'
import { TILED_PCT, PREP_PCT, isPrepLine, prepOf, startOfDay } from './progress'

const S = () => useStore.getState()
const me = () => meOf(S().role)
const L = (who: PersonKey, text: string) => ({ date: NOW, time: clockNow(), who, text })

/* ---------------- task actions ---------------- */
/** who orders our materials and takes deliveries (Settings → Company rules; the site manager by default) */
/** who checks the materials in and reorders: the company's rule, else the site manager — in the real app the site
 *  manager's untaken built-in place is the company's own site manager */
export const matBy = (s: { rules: { matBy?: PersonKey }; team?: (Partial<Member> & { key: PersonKey; role: Role })[] }): PersonKey => {
  const k = s.rules?.matBy || 'yakov'
  return (k === 'yakov' && REAL.cloud && s.team ? (siteSpotHolder(s.team) as PersonKey | null) : null) || k
}
export const matFor = (s: { rules: { matBy?: PersonKey }; team?: { key: PersonKey; role: Role }[] }): Role[] => [((s.team || []).find((m) => m.key === matBy(s))?.role || 'site') as Role]

export function runTaskAction(t: Task) {
  const s = S()
  const kind = t.action?.kind || ''
  if (kind.startsWith('money:')) return s.open({ t: 'money', id: kind.slice(6) })
  /* (Dec 25) accepted in QuickBooks, not a project yet */
  if (kind.startsWith('poask:')) { S().open({ t: 'book', jobId: kind.slice(6) }); return }
  if (kind.startsWith('pomore:')) { const jobId = kind.slice(7); S().open({ t: 'book', jobId, crew: S().ipos.find((p) => p.jobId === jobId && !p.extra && ['Sent', 'Accepted'].includes(p.status))?.crew }); return }
  if (kind.startsWith('qbwon:')) { const id = kind.slice(6); void import('./qbwon').then((m) => m.openWon(id)); return }
  if (kind.startsWith('po:')) return s.open({ t: 'po', id: kind.slice(3) })
  if (kind === 'crew-confirm') return confirmCrew(t.id)
  if (kind.startsWith('co:')) return s.open({ t: 'coapprove', id: kind.slice(3) })
  if (kind.startsWith('ipo:')) {
    const [, ipo, co] = kind.split(':')
    return co ? acceptIPOChange(ipo, co, t.id) : s.open({ t: 'ipo', id: ipo })
  }
  if (kind.startsWith('estimate:')) return s.open({ t: 'estimate', id: kind.slice(9) })
  if (kind.startsWith('estchange:')) return s.open({ t: 'estimate', id: kind.slice(10) })
  if (kind.startsWith('order:')) return s.open({ t: 'newpo', jobId: kind.slice(6), fromTakeoff: true })
  if (kind.startsWith('short:')) return s.open({ t: 'short', id: kind.slice(6) })
  /* a tile found short when it came in: Order more tile, the difference filled in */
  if (kind.startsWith('moretile:')) { const [, tag, q, unit] = kind.split(':'); return s.open({ t: 'moretile', jobId: t.jobId, tags: [tag], qty: { [tag]: Number(q) || 0 }, ...(unit ? { units: { [tag]: unit } } : {}) }) }
  if (kind.startsWith('heights:')) return s.open({ t: 'heights', jobId: kind.slice(8), taskId: t.id })
  /* a custom stone curb to measure: its room's finish, where the measurements go in */
  if (kind.startsWith('curb:')) return s.open({ t: 'roomfinish', jobId: t.jobId, room: kind.slice(5) })
  if (kind.startsWith('pay:')) { const [, crew, week] = kind.split(':'); return s.open({ t: 'pay', crew, week }) }
  /* (Dec 10) over the installer budget: his PO, where the meter is */
  if (kind.startsWith('budget:')) { const jid = kind.slice(7); const p = [...s.ipos].reverse().find((x) => x.jobId === jid && !x.extra && (x.status === 'Sent' || x.status === 'Accepted')); return p ? s.open({ t: 'ipo', id: p.id }) : s.open({ t: 'job', id: jid, tab: 'billing' }) }
  /* (Dec 10) an installer's paper runs out: put the new one on file */
  if (kind.startsWith('subpaper:')) { const [, crew, k] = kind.split(':'); return s.open({ t: 'subpaper', crew, kind: k }) }
  if (kind === 'crewreport') return s.open({ t: 'crewreport', taskId: t.id })
  if (kind === 'upcoming') return s.open({ t: 'readytobook' })
  if (kind.startsWith('ipoaccept:')) return acceptIPO(kind.slice(10), t.id)
  if (kind.startsWith('walk-done:')) return walkDone(kind.slice(10), t.id)
  if (kind === 'gc-confirm') return gcConfirmed(t.id)
  /* the touch-ups open as their own list, every touch-up its own line */
  if (kind === 'tab:touchups') return s.open({ t: 'touchups', jobId: t.jobId })
  if (kind.startsWith('tab:')) return s.open({ t: 'job', id: t.jobId, tab: kind.slice(4) })
  switch (kind) {
    /* never just the project: the walk to verify what the office built is the site check — open that step; anything
       else opens the task itself (its notes, its history, the project one tap away) */
    case 'open-job': {
      const j = s.jobs[t.jobId]
      if (j && (t.type === 'Field' || /verify/i.test(t.title)) && stepsFor(s, j).some((v) => v.key === 'heights')) return s.open({ t: 'step', jobId: t.jobId, k: 'heights' })
      return s.open({ t: 'task', id: t.id })
    }
    case 'schedule': return s.open({ t: 'readytobook' })
    case 'assign': return s.open({ t: 'assign', jobId: t.jobId })
    /* a project's hold is up: Where it's up to (take it off hold, or keep it on) */
    case 'catchup': return s.open({ t: 'catchup', id: t.jobId })
    case 'followup': return s.open({ t: 'followup', jobId: t.jobId })
    case 'drain': return s.open({ t: 'drain' })
    case 'co004': return s.open({ t: 'co004' })
    case 'thinset': return s.open({ t: 'thinset' })
    case 'qty114': return s.open({ t: 'qty', jobId: '114', tag: 'T-04' })
    case 'po530': return s.open({ t: 'newpo', jobId: '530' })
    case 'receive-jolly': return s.open({ t: 'receive', matId: 'om5' })
    case 'po-confirm': return s.open({ t: 'po', id: 'PO-1045' })
    case 'follow': return s.open({ t: 'po', id: 'PO-1042' })
    case 'verify': return s.open({ t: 'verify', taskId: t.id })
    case 'meeting-wilk': return s.open({ t: 'meeting', taskId: t.id })
    case 'heights-mdrive': return s.open({ t: 'heights', jobId: 'mdrive', taskId: t.id })
    default: return s.open({ t: 'job', id: t.jobId })
  }
}

/* ================= pricing ================= */
export function assignEstimator(jobId: string, who: PersonKey) {
  S().commit((s) => {
    s.pricing[jobId].estimator = who
    s.jobs[jobId].estimator = who
    s.jobs[jobId].next = { text: 'Start estimating', owner: who, due: s.pricing[jobId].due }
    closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && /estimator/i.test(t.title)).map((t) => t.id), 'Estimator assigned')
    addHist(s, jobId, { who: me(), kind: 'pricing', title: `${PEOPLE[who].name} assigned to estimate` })
  }, `${PEOPLE[who].name} will estimate it`)
}

export function requestDoc(jobId: string, doc: string) {
  S().commit((s) => {
    const d = s.pricing[jobId].docs.find((x) => x.name === doc)
    if (d) d.note = 'Requested today · follow up Thu'
    newTask(s, { jobId, title: `${doc} from the GC`, type: 'Pricing', owner: 'office', for: ['office'], state: 'waiting', waitingOn: 'GC', followUp: 'Thu', tone: 'warn', blocks: 'Finishing the estimate', where: 'Documents', log: [L(me(), `Requested ${doc.toLowerCase()} from the GC`)] })
    addHist(s, jobId, { who: me(), kind: 'pricing', title: `Requested the ${doc.toLowerCase()} from the GC`, detail: 'Comes back Thursday if nothing arrives' })
  }, `Requested. Comes back Thursday`)
}

export function markDocIn(jobId: string, doc: string) {
  S().commit((s) => {
    const p = s.pricing[jobId]
    const d = p.docs.find((x) => x.name === doc)
    if (d) {
      d.status = 'in'
      d.note = 'Received today'
    }
    closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.title.startsWith(doc)).map((t) => t.id), 'Received')
    const missing = p.docs.filter((x) => x.status === 'missing')
    setIssues(s, jobId, (iss) => iss.filter((i) => !i.text.toLowerCase().includes(doc.toLowerCase())))
    if (!missing.length && s.jobs[jobId].stage === 'request') {
      s.jobs[jobId].headline = 'All documents in · ready to estimate'
      s.jobs[jobId].status = 'ok'
    }
    addHist(s, jobId, { who: me(), kind: 'pricing', title: `${doc} received` })
  }, `${doc} marked received`)
}

const TAKEOFF_AREAS: Record<string, string[]> = {
  b1: ['Bath 1', 'Bath 2', 'Kitchen backsplash'],
  b2: ['Lobby floor', 'Elevator walls'],
}
export function startEstimating(jobId: string) {
  S().commit((s) => {
    const j = s.jobs[jobId]
    const p = s.pricing[jobId]
    j.stage = 'estimating'
    if (!p.takeoff) p.takeoff = { pct: 0, areas: (TAKEOFF_AREAS[jobId] || ['Area 1', 'Area 2']).map((n) => ({ name: n, sf: '', done: false })) }
    j.headline = 'Takeoff started'
    j.status = p.docs.some((d) => d.status === 'missing') ? 'warn' : 'ok'
    j.next = { text: 'Finish the estimate', owner: p.estimator || 'estimator', due: p.due }
    j.keyDate = { label: 'Due', value: p.due }
    newTask(s, { jobId, title: `Estimate ${j.name}`, type: 'Pricing', owner: p.estimator || 'estimator', for: ['estimator'], state: 'now', due: p.due, tone: 'info', where: 'Estimate', action: { label: 'Open estimate', kind: 'open-job' } })
    addHist(s, jobId, { who: p.estimator || 'estimator', kind: 'pricing', title: 'Estimating started' })
  }, 'Estimating started. It’s in the estimator’s queue')
}

export function toggleArea(jobId: string, i: number) {
  S().commit((s) => {
    const t = s.pricing[jobId].takeoff
    if (!t) return
    t.areas[i].done = !t.areas[i].done
    if (t.areas[i].done && (t.areas[i].sf === '—' || !t.areas[i].sf)) t.areas[i].sf = `${300 + i * 140} SF`
    t.pct = Math.round((t.areas.filter((a) => a.done).length / t.areas.length) * 100)
  })
}
export function answerEstimQuestion(jobId: string, answer: string) {
  S().commit((s) => {
    const t = s.pricing[jobId].takeoff
    if (t?.question) {
      addHist(s, jobId, { who: me(), kind: 'decision', title: `Answer: ${answer}`, detail: t.question.text })
      t.question = undefined
    }
    closeTasks(s, s.tasks.filter((x) => x.jobId === jobId && x.state === 'waiting' && x.type === 'Pricing').map((x) => x.id), 'Answered')
    setIssues(s, jobId, (iss) => iss.filter((i) => !/question/i.test(i.text)))
  }, 'Answer saved to the estimate')
}

export function estimateReady(jobId: string, amount: number) {
  S().commit((s) => {
    const j = s.jobs[jobId]
    const p = s.pricing[jobId]
    j.stage = 'proposal'
    const n = p.revs.length + 1
    p.revs.push({ r: 'R' + n, date: '', amount, status: 'Draft', what: n === 1 ? 'Original scope' : 'Revision' })
    j.headline = `Estimate ready · R${n} to send`
    j.status = 'info'
    j.next = { text: `Send R${n}`, owner: 'office', due: 'Today' }
    closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.owner === 'estimator' && t.state === 'now').map((t) => t.id), 'Estimate ready')
    newTask(s, { jobId, title: `Send the ${j.name} proposal`, type: 'Pricing', owner: 'office', for: ['office'], state: 'now', due: 'Today', dueTone: 'warn', tone: 'info', where: `R${n} · ${fmtMoney(amount)}`, action: { label: 'Open', kind: 'open-job' } })
    addHist(s, jobId, { who: p.estimator || 'estimator', kind: 'pricing', title: `Estimate ready · R${n} ${fmtMoney(amount)}` })
  }, 'Estimate ready. The office can send it')
}

export function setRevAmount(jobId: string, r: string, amount: number) {
  S().commit((s) => {
    const rev = s.pricing[jobId].revs.find((x) => x.r === r)
    if (rev) rev.amount = amount
  })
}

export function sendProposal(jobId: string) {
  S().commit((s) => {
    const j = s.jobs[jobId]
    const p = s.pricing[jobId]
    const draft = [...p.revs].reverse().find((r) => r.status === 'Draft' || r.status === 'Pricing')
    if (!draft) return
    p.revs.forEach((r) => {
      if (r.status === 'Sent') r.status = 'Superseded'
    })
    draft.status = 'Sent'
    draft.date = NOW
    if (!draft.amount) draft.amount = Math.round(((p.revs.find((r) => r.amount)?.amount || 60000) * 0.86) / 100) * 100
    j.stage = 'followup'
    j.status = 'ok'
    j.headline = `${draft.r} sent today`
    j.keyDate = { label: 'Sent', value: NOW }
    j.next = { text: `Follow up on ${draft.r}`, owner: 'office', due: 'Thu' }
    p.nextFollowUp = shiftText('Thu Oct 1')
    closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.state !== 'done').map((t) => t.id), 'Proposal sent')
    newTask(s, { jobId, title: `${j.name} decision on ${draft.r}`, type: 'Pricing', owner: 'office', for: ['office'], watch: ['owner'], state: 'waiting', waitingOn: 'Client', followUp: 'Thu', tone: 'neutral', where: `${draft.r} · ${fmtMoney(draft.amount!)}`, action: { label: 'Record follow-up', kind: 'followup' }, log: [L(me(), `${draft.r} sent`)] })
    addHist(s, jobId, { who: me(), kind: 'pricing', title: `${draft.r} sent · ${fmtMoney(draft.amount!)}`, detail: 'First follow-up set for Thursday' })
  }, 'Proposal sent. Follow-up set for Thursday')
}

export function recordFollowUp(jobId: string, o: { how: string; outcome: string; next?: string; note?: string; changes?: string }) {
  const s0 = S()
  const j0 = s0.jobs[jobId]
  if (o.outcome === 'approved') {
    s0.commit((s) => {
      s.pricing[jobId]?.fu.push({ date: NOW, how: o.how, outcome: 'Approved', by: me(), note: o.note })
      addHist(s, jobId, { who: me(), kind: 'pricing', title: `${o.how} · approved`, detail: o.note })
    })
    s0.swap({ t: 'award', jobId })
    return
  }
  if (o.outcome === 'lost') {
    s0.commit((s) => {
      s.lost.unshift({ name: j0.name, client: j0.client, reason: o.note || 'Not proceeding', date: NOW })
      closeTasks(s, s.tasks.filter((t) => t.jobId === jobId).map((t) => t.id), 'Not proceeding')
      delete s.jobs[jobId]
    }, `${j0.name} moved to not won`)
    s0.closeAll()
    return
  }
  const labels: Record<string, string> = { reviewing: 'Still reviewing', noanswer: 'No answer', later: 'Call back later', revision: 'Revision requested' }
  s0.commit((s) => {
    const j = s.jobs[jobId]
    const p = s.pricing[jobId]
    p.fu.push({ date: NOW, how: o.how, outcome: labels[o.outcome], by: me(), note: o.changes || o.note })
    addHist(s, jobId, { who: me(), kind: 'pricing', title: `${o.how} · ${labels[o.outcome].toLowerCase()}`, detail: o.changes || o.note })
    const open = s.tasks.filter((t) => t.jobId === jobId && t.type === 'Pricing' && t.state !== 'done')
    if (o.outcome === 'revision') {
      const n = p.revs.length + 1
      p.revs.forEach((r) => {
        if (r.status === 'Sent') r.status = 'Superseded'
      })
      p.revs.push({ r: 'R' + n, date: '', amount: null, status: 'Pricing', what: o.changes || 'Changes requested' })
      j.stage = 'proposal'
      j.status = 'info'
      j.headline = `Revision requested · ${o.changes || 'changes'}`
      j.next = { text: `Price Revision ${n}`, owner: 'estimator', due: 'Wed' }
      closeTasks(s, open.map((t) => t.id), 'Revision requested')
      newTask(s, { jobId, title: `Price Revision ${n} · ${o.changes || 'changes requested'}`, type: 'Pricing', owner: 'estimator', for: ['estimator'], state: 'now', due: 'Wed', tone: 'info', where: `R${n}`, detail: `Revision ${n - 1} stays intact for reference.`, action: { label: 'Open', kind: 'open-job' } })
      p.nextFollowUp = undefined
    } else {
      const back = o.next || 'Fri'
      p.nextFollowUp = back
      j.headline = `${labels[o.outcome]} · ${o.how.toLowerCase()} today`
      j.status = o.outcome === 'noanswer' ? 'warn' : 'ok'
      j.next = { text: 'Follow up', owner: me(), due: back }
      if (open.length) {
        open.forEach((t) => {
          t.state = 'waiting'
          t.waitingOn = 'Client'
          t.followUp = back
          t.log.push(L(me(), `${o.how} · ${labels[o.outcome].toLowerCase()} · back ${back}`))
        })
      } else newTask(s, { jobId, title: `${j.name} decision`, type: 'Pricing', owner: me(), for: [s.role], state: 'waiting', waitingOn: 'Client', followUp: back, tone: 'neutral', action: { label: 'Record follow-up', kind: 'followup' } })
    }
  }, o.outcome === 'revision' ? 'Revision opened for the estimator' : `Logged. It comes back ${o.next || 'Fri'}`)
  s0.close()
}

const AWARD_SWATCH: Record<string, SwatchKey> = { b7: 'travertine', b5: 'terrazzo', b6: 'bianco', b3: 'zellige', b1: 'subway', b2: 'calacatta', b4: 'herringbone' }
/** "Week of Oct 12" → 2026-10-12 · "November" → the first Monday · "Not known yet" → nothing */
export function startWindowISO(w: string): string | undefined {
  const m = w.match(/([A-Z][a-z]{2})[a-z]* (\d{1,2})/)
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const yearOf = (mi: number) => { const y = +TODAY.slice(0, 4); return mi + 1 < +TODAY.slice(5, 7) ? y + 1 : y }
  if (m && MONTHS.includes(m[1])) return `${yearOf(MONTHS.indexOf(m[1]))}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`
  const mm = MONTHS.findIndex((x) => w.startsWith(x))
  if (mm >= 0) {
    const d = new Date(Date.UTC(yearOf(mm), mm, 1))
    while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1)
    return d.toISOString().slice(0, 10)
  }
  return undefined
}
export function award(jobId: string, o: { rev: string; amount: number; depositPct: number; custPO: boolean; start: string; pm: PersonKey }) {
  const j0 = S().jobs[jobId]
  S().commit((s) => {
    const j = s.jobs[jobId]
    const p = s.pricing[jobId]
    /* the revision they approved: one of the estimate's ("E3") — or, on an old pricing record, its own */
    const estRev = /^E\d+$/.test(o.rev) ? Number(o.rev.slice(1)) : undefined
    p?.revs.forEach((r) => {
      if (r.r === o.rev) r.status = 'Approved'
      else if (r.status === 'Sent') r.status = 'Superseded'
    })
    j.stage = 'setup'
    j.contract = o.amount
    j.pm = o.pm
    j.site = siteOf(s, j)
    approveEstimateInAward(s, jobId, estRev)
    j.swatch = AWARD_SWATCH[jobId] || 'bianco'
    j.keyDate = { label: 'Awarded', value: NOW }
    j.stageDates = { won: NOW }
    j.next = { text: 'Check the paperwork and quantities', owner: 'estimator', due: 'Today' }
    /* the start window the client gave puts it on the Game plan, on that day, ready to book */
    const iso = startWindowISO(o.start)
    if (iso) s.prep[jobId] = { ...(s.prep[jobId] || {}), targetISO: iso, target: o.start }
    const issues: any[] = [{ tone: 'warn', text: 'Setup not started' }]
    if (o.depositPct) issues.push({ tone: 'warn', text: 'Deposit not invoiced' })
    if (o.custPO) issues.push({ tone: 'warn', text: 'Client PO not received' })
    j.issues = issues
    j.status = 'warn'
    j.headline = 'Awarded today · setup starts'
    closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.state !== 'done').map((t) => t.id), 'Awarded')
    newTask(s, { jobId, step: `${jobId}:rooms`, title: `Check the ${j.name} paperwork and quantities`, type: 'Setup', owner: 'estimator', for: ['estimator'], watch: ['owner', 'pm'], state: 'now', due: 'Today', tone: 'info', where: 'Paperwork', detail: 'The rooms and square feet came from the estimate. Check them against the final plans and finish schedule, then say they check out.', action: { label: 'Open the project', kind: 'open-job' }, log: [L('system', 'Created at award')] })
    newTask(s, { jobId, step: `${jobId}:order`, title: `Check the ${j.name} tile order against the scope of work`, type: 'Materials', owner: matBy(s), for: matFor(s), state: 'now', due: 'When paperwork arrives', tone: 'info', where: 'Quantity check', log: [L('system', 'Created at award')] })
    newTask(s, { jobId, step: `${jobId}:materials`, title: `Plan the materials for ${j.name}`, type: 'Materials', owner: matBy(s), for: matFor(s), state: 'later', laterUntil: md(addDays(MONDAY, 7)), tone: 'neutral', where: 'Installation materials', log: [L('system', 'Created at award')] })
    if (o.depositPct) {
      const amt = Math.round((o.amount * o.depositPct) / 100)
      s.money.unshift({ id: 'dep-' + jobId, jobId, kind: 'deposit', title: `Deposit ${o.depositPct}%`, amount: amt, step: 0, state: 'todo', due: 'Awarded today', dueTone: 'warn', note: `Created at award. Company rule: ${s.rules.depositRule === 'warn' ? 'warn' : 'block'} before the crew starts until it is received.`, log: [L('system', 'Deposit required. Created at award')], action: 'Create invoice' })
      newTask(s, { jobId, step: `${jobId}:deposit`, title: `Send the ${j.name} deposit invoice`, type: 'Money', owner: 'accounting', for: ['accounting'], watch: ['owner'], state: 'now', due: 'Today', dueTone: 'warn', tone: 'warn', where: `Deposit ${o.depositPct}% · ${fmtMoney(amt)}`, action: { label: 'Create invoice', kind: 'money:dep-' + jobId }, log: [L('system', 'Created at award')] })
    }
    if (o.custPO) {
      s.money.unshift({ id: 'cpo-' + jobId, jobId, kind: 'custpo', title: 'Client PO / contract', amount: null, step: 0, state: 'waiting', due: 'Requested today', note: 'Company rule: their PO before the first bill.', log: [L('office', 'Requested from the client')], action: 'Mark received' })
      newTask(s, { jobId, title: `Get the client’s PO for ${j.name}`, type: 'Setup', owner: 'office', for: ['office'], watch: ['accounting'], state: 'waiting', waitingOn: 'Client', followUp: 'Fri', tone: 'warn', where: 'Contract', detail: 'The client sends their PO before the first bill · company rule. Follow up until it comes; when it does, file it with the project’s billing. That closes this, and billing can start.', action: { label: 'The PO came · file it', kind: 'money:cpo-' + jobId }, log: [L('system', 'Created at award. The client gives a PO')] })
    }
    s.notices.unshift({ id: 'nw' + Date.now(), jobId, text: `Awarded · ${j.name}. Every department notified`, by: me(), when: 'Just now', kind: 'pricing', unread: true, open: { t: 'job', id: jobId, tab: 'ready' } })
    addHist(s, jobId, { who: me(), kind: 'pricing', title: `Awarded on ${o.rev} · ${fmtMoney(o.amount)}`, detail: `Start window ${o.start}. Deposit, setup, materials and scheduling notified.` })
  }, `${j0.name} is a project now`, {
    sub: 'Everyone got their part on their Today.',
    to: [
      { who: 'office', what: 'Build the project from the paperwork' },
      ...(o.depositPct ? [{ who: 'accounting' as PersonKey, what: `Send the deposit invoice · ${fmtMoney(Math.round((o.amount * o.depositPct) / 100))}` }] : []),
      { who: matBy(S()), what: 'Check the tile order against the scope of work' },
      { who: o.pm, what: 'Review the setup and plan the start' },
    ],
  })
  S().closeAll()
  setTimeout(() => S().open({ t: 'job', id: jobId }), 60)
  /* the estimate that's in QuickBooks: marked accepted there */
  const won = S().estimates.find((e) => e.jobId === jobId && e.status === 'approved')
  if (won?.qb?.id && qbLive()) void pushEstimate(won.id, { accepted: true })
}

export function newRequest(d: { name: string; address: string; clientId: string; client: string; due: string; scope: string; docs: string[]; estimator: PersonKey | null }) {
  const id = 'r' + Date.now().toString(36)
  S().commit((s) => {
    const missing = ['Plans', 'Spec book', 'Finish schedule'].filter((x) => !d.docs.includes(x))
    s.jobs[id] = {
      id, name: d.name, client: d.client, clientId: d.clientId, address: d.address || 'Address to confirm', stage: 'request',
      status: missing.length ? 'warn' : 'info', headline: missing.length ? `${missing.join(' and ')} missing` : 'New today · ready to estimate',
      issues: missing.map((m) => ({ tone: 'warn' as const, text: `${m} missing` })),
      next: { text: d.estimator ? 'Start estimating' : 'Assign an estimator', owner: d.estimator || 'office', due: 'Today' },
      keyDate: { label: 'Bid due', value: d.due }, swatch: 'blueprint', building: 'midrise', estimator: d.estimator, scope: d.scope,
    }
    s.pricing[id] = {
      docs: ['Plans', 'Spec book', 'Finish schedule'].map((n) => ({ name: n, status: d.docs.includes(n) ? 'in' : 'missing', note: d.docs.includes(n) ? 'Received today' : 'Not received' })) as any,
      estimator: d.estimator, due: d.due, scope: d.scope, contact: d.client, revs: [], fu: [],
    }
    missing.forEach((m) => newTask(s, { jobId: id, title: `${m} from the GC`, type: 'Pricing', owner: 'office', for: ['office'], state: 'waiting', waitingOn: 'GC', followUp: 'Thu', tone: 'warn', where: 'Documents' }))
    const estId = 'E-' + (1 + Math.max(1000, ...s.estimates.map((e) => Number(e.id.slice(2)) || 0)))
    newTask(s, { jobId: id, title: 'Start the takeoff', type: 'Pricing', owner: 'office', for: ['office'], state: 'now', due: 'Today', tone: 'info', where: missing.length ? `${missing.join(' and ')} still missing` : 'All documents in', action: { label: 'Open estimate', kind: 'estimate:' + estId } })
    s.estimates.unshift({ id: estId, jobId: id, status: 'request', estimator: d.estimator, due: d.due, revs: [{ n: 1, date: NOW, status: 'draft', what: 'Original scope', lines: [] }], log: [L(me(), `Price request received${missing.length ? ' · ' + missing.join(' and ') + ' missing' : ''}`)] })
    addHist(s, id, { who: me(), kind: 'pricing', title: `Price request received · ${estId}`, ref: { t: 'estimate', id: estId } })
  }, `${d.name} added to Estimates`)
  S().closeAll()
  const est = S().estimates.find((e) => e.jobId === id)
  setTimeout(() => S().open(est ? { t: 'estimate', id: est.id } : { t: 'job', id }), 60)
}

/* ================= setup & readiness ================= */
export function settleQty(jobId: string, tag: string, choice: 'askgc' | 'order' | 'accept') {
  const c0 = S().checks.find((x) => x.jobId === jobId && x.tag === tag)
  if (!c0) return
  /* the real difference, against the walls and floors as they are now */
  const short = shortNow(S().rooms[jobId], jobId, c0)
  const amount = `${short.toLocaleString('en-US')} ${/box/i.test(c0.unit) ? (short === 1 ? 'box' : 'boxes') : 'SF'}`
  if (choice === 'order') {
    /* Order more tile, the difference filled in */
    S().swap({ t: 'moretile', jobId, tags: [tag], qty: { [tag]: short }, units: { [tag]: /box/i.test(c0.unit) ? 'boxes' : 'SF' } })
    return
  }
  S().commit((s) => {
    const c = s.checks.find((x) => x.jobId === jobId && x.tag === tag)
    if (!c) return
    if (choice === 'askgc') {
      c.note = `GC asked to add ${amount} · waiting`
      newTask(s, { jobId, title: `GC to add ${amount} of ${tag}`, type: 'Materials', owner: 'office', for: ['office'], watch: ['materials'], state: 'waiting', waitingOn: 'GC', followUp: 'Wed', tone: 'warn', where: 'Quantity', log: [L(me(), `Asked the GC to add ${amount} of ${tag}${c.supplier ? ` to the ${c.supplier} order` : ''}`)] })
      addHist(s, jobId, { who: me(), kind: 'material', title: `Asked the GC to add ${amount} of ${tag}`, detail: 'Comes back Wednesday' })
    } else {
      c.accepted = true
      c.note = 'Store count accepted'
      addHist(s, jobId, { who: me(), kind: 'material', title: `${tag}: their count accepted`, detail: `${c.ordered.toLocaleString('en-US')} ${c.unit} ordered` })
    }
    setIssues(s, jobId, (iss) => (choice === 'askgc' ? iss.map((i) => (/short/i.test(i.text) && i.text.includes(tag) ? { tone: 'warn', text: `Waiting on the GC for ${amount} more ${tag}` } : i)) : iss.filter((i) => !(/short/i.test(i.text) && i.text.includes(tag)))))
    closeTasks(s, ['t-qty114'], 'Settled')
  }, choice === 'askgc' ? 'Sent to the GC · back Wednesday' : 'Their count accepted')
  S().close()
}

export function sendToSite(jobId: string) {
  S().commit((s) => {
    const j = s.jobs[jobId]
    j.stage = 'verification'
    j.stageDates = { ...(j.stageDates || {}), setup: NOW }
    j.next = { text: 'Walk the project and verify', owner: 'ys', due: 'Wed' }
    closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.type === 'Setup' && t.owner === 'office').map((t) => t.id), 'Setup done')
    newTask(s, { jobId, title: `Walk ${j.name} and verify what the office built`, type: 'Field', owner: 'yakov', for: ['site'], state: 'now', due: 'Wed', tone: 'info', where: 'Field verification', action: { label: 'Start walkthrough', kind: 'open-job' } })
    addHist(s, jobId, { who: me(), kind: 'setup', title: 'Setup approved · sent to the site manager' })
  }, 'Sent to the site manager for verification')
}

export function verificationDone(jobId: string) {
  S().commit((s) => {
    const j = s.jobs[jobId]
    j.stage = 'ready'
    j.readiness = 'partial'
    j.stageDates = { ...(j.stageDates || {}), verification: NOW }
    j.next = { text: 'Start the job', owner: 'ys', due: 'This week' }
    j.headline = 'Ready to start'
    addHist(s, jobId, { who: me(), kind: 'field', title: 'Getting ready is done. Ready to start' })
  }, `${S().jobs[jobId]?.name || 'The project'} is ready to start`, { sub: 'Start it from here when the crew goes in.' })
}

/** getting ready is done — all five tracks: the project is ready for the crew (no toast — the crew window opens next) */
export function readyForCrew(jobId: string) {
  const j0 = S().jobs[jobId]
  if (!j0 || !['awarded', 'setup', 'verification'].includes(j0.stage)) return
  S().commit((s) => {
    const j = s.jobs[jobId]
    j.stage = 'ready'
    j.readiness = 'partial'
    j.stageDates = { ...(j.stageDates || {}), verification: NOW }
    j.next = { text: 'Schedule the crew', owner: 'ys', due: 'This week' }
    j.headline = 'Ready for the crew'
    addHist(s, jobId, { who: me(), kind: 'field', title: 'Getting ready is done, all five tracks' })
  })
}

/* business-day helper for the schedule */
export function addBusinessDays(iso: string, days: number) {
  const d = new Date(iso + 'T12:00:00')
  let n = days - 1
  while (n > 0) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) n--
  }
  return d.toISOString().slice(0, 10)
}
export const isoLabel = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

export function assignCrew(jobId: string, o: { crew: PersonKey; start: string; days: number; workers: number; areas: string[]; confirm: boolean }) {
  const j0 = S().jobs[jobId]
  /* a day that already passed: the job's already going — it's on as started that day, nothing to do "before the start" */
  const started = o.start <= TODAY && !['punch', 'closeout'].includes(j0?.stage || '')
  S().commit((s) => {
    const j = s.jobs[jobId]
    const end = addBusinessDays(o.start, o.days)
    const isReturn = ['punch', 'closeout'].includes(j.stage)
    s.bookings.push({ id: 'bk' + Date.now(), crew: o.crew, jobId, start: o.start, end, label: isReturn ? 'Return visit' : o.areas.slice(0, 2).join(' · ') || 'Starting areas', workers: o.workers, status: o.confirm && !started ? 'pending' : 'on' })
    s.ready = s.ready.filter((r) => r.jobId !== jobId)
    if (!isReturn) {
      j.stage = started ? 'installation' : 'scheduled'
      j.stageDates = { ...(j.stageDates || {}), ready: j.stageDates?.ready || NOW, scheduled: NOW, ...(started ? { installation: isoLabel(o.start) } : {}) }
    }
    if (started) {
      j.pct = j.pct ?? 0
      j.crew = o.crew
      j.workers = o.workers
      s.prep[jobId] = { ...(s.prep[jobId] || {}), installer: o.crew, confirmed: 'yes', targetISO: o.start, started: isoLabel(o.start), target: `Started ${isoLabel(o.start)}` }
      j.keyDate = { label: 'Started', value: isoLabel(o.start) }
      j.next = { text: 'Daily updates', owner: 'ys', due: 'Every day' }
      closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.type === 'Schedule' && t.state !== 'done').map((t) => t.id), 'Started')
      addHist(s, jobId, { who: me(), kind: 'schedule', title: `Started ${isoLabel(o.start)} · ${PEOPLE[o.crew].name}, ${o.workers} workers`, detail: 'Put in after the start. It was already going' })
      return
    }
    j.crew = o.crew
    j.workers = o.workers
    if (!isReturn) s.prep[jobId] = { ...(s.prep[jobId] || {}), installer: o.crew, confirmed: o.confirm ? 'no' : 'yes', targetISO: o.start, target: `Starts ${isoLabel(o.start)}` }
    j.keyDate = { label: isReturn ? 'Return' : 'Starts', value: isoLabel(o.start) }
    if (isReturn) {
      /* the return visit is the touch-ups' day: what's still to fix is for that day — by that crew, where nobody was
         picked — and their to-do moves with them */
      const day = labelFromIso(o.start)
      const lists = new Set<string>()
      s.punch.forEach((p) => {
        if (p.jobId !== jobId || (p.status !== 'open' && p.status !== 'working')) return
        p.due = day
        if (p.note && /^Due /.test(p.note)) p.note = undefined
        if (!p.owner) p.owner = o.crew
        if (p.taskId) lists.add(p.taskId)
      })
      s.tasks.forEach((t) => { if (lists.has(t.id) && t.state === 'now') { t.due = day; (t.log ||= []).push({ date: NOW, time: clockNow(), who: me(), text: `Return visit booked · ${PEOPLE[o.crew]?.short || 'the crew'}, ${isoLabel(o.start)}` }) } })
    }
    j.next = { text: isReturn ? 'Verify the return visit' : 'Pre-start checks', owner: 'ys', due: isoLabel(o.start) }
    closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.type === 'Schedule').map((t) => t.id), 'Scheduled')
    if (!isReturn) {
      newTask(s, { jobId, title: `Confirm the ${j.name} start with the GC`, type: 'Schedule', owner: 'ys', for: ['pm'], state: 'now', due: 'Before ' + isoLabel(o.start), tone: 'info', where: 'Pre-start', action: { label: 'GC confirmed', kind: 'gc-confirm' } })
      newTask(s, { jobId, title: `Release the starting areas at ${j.name}`, type: 'Field', owner: 'yakov', for: ['site'], state: 'now', due: 'Before ' + isoLabel(o.start), tone: 'info', where: o.areas.join(', ') })
      newTask(s, { jobId, title: `Verify starting materials for ${j.name}`, type: 'Materials', owner: matBy(s), for: matFor(s), state: 'now', due: 'Before ' + isoLabel(o.start), tone: 'info', where: 'Pre-start' })
    }
    if (o.confirm) newTask(s, { jobId, title: `Waiting for ${PEOPLE[o.crew].name} to confirm ${j.name}`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: PEOPLE[o.crew].name, followUp: 'Tomorrow', tone: 'warn', where: 'Crew confirmation', action: { label: 'Mark confirmed', kind: 'crew-confirm' } })
    addHist(s, jobId, { who: me(), kind: 'schedule', title: `${isReturn ? 'Return booked' : 'Scheduled'} · ${PEOPLE[o.crew].name}, ${o.workers} workers, ${isoLabel(o.start)} – ${isoLabel(end)}`, detail: o.areas.length ? 'Starting with ' + o.areas.join(', ') : undefined })
  }, started ? `${j0.name} · started ${isoLabel(o.start)} with ${PEOPLE[o.crew].name}` : `${PEOPLE[o.crew].name} is on ${j0.name} from ${isoLabel(o.start)}`, {
    sub: started ? 'It’s In progress, and on the Schedule from that day.' : o.confirm ? 'It shows dashed on the Schedule until you mark that he confirmed.' : 'It’s on the Schedule.',
    to: started || ['punch', 'closeout'].includes(j0.stage) ? undefined : [
      { who: 'ys', what: 'Confirm the start with the GC' },
      { who: 'yakov', what: 'Release the starting areas' },
      { who: matBy(S()), what: 'Verify the starting materials' },
    ],
  })
  S().close()
}

/** the office marks that the installer said yes to his booking (he's told by phone or text — installers don't use Tile OS) */
export function confirmCrewFor(jobId: string) {
  const t = S().tasks.find((x) => x.jobId === jobId && x.action?.kind === 'crew-confirm' && x.state !== 'done')
  if (t) return confirmCrew(t.id)
  S().commit((s) => {
    s.bookings.forEach((b) => { if (b.jobId === jobId && b.status === 'pending') b.status = 'on' })
    if (s.prep[jobId]) s.prep[jobId].confirmed = 'yes'
    const b = s.bookings.find((x) => x.jobId === jobId)
    addHist(s, jobId, { who: me(), kind: 'schedule', title: `${b ? PEOPLE[b.crew as PersonKey]?.name || 'The crew' : 'The crew'} confirmed the project` })
  }, 'Crew confirmed')
}
export function confirmCrew(taskId: string) {
  S().commit((s) => {
    const t = s.tasks.find((x) => x.id === taskId)
    if (!t) return
    s.bookings.forEach((b) => {
      if (b.jobId === t.jobId && b.status === 'pending') b.status = 'on'
    })
    if (s.prep[t.jobId]) s.prep[t.jobId].confirmed = 'yes'
    closeTasks(s, [taskId], 'Crew confirmed')
    addHist(s, t.jobId, { who: me(), kind: 'schedule', title: `${t.waitingOn} confirmed the project` })
  }, 'Crew confirmed')
}

/* ================= field ================= */
export const DRAIN_ANSWERS = [
  { a: 'Tile first; the plumber sets the final trim after', b: 'Saved to the shower floor as the installation direction. The floor is ready' },
  { a: 'The plumber sets the final drain before tile', b: 'The floor waits for his visit; nothing else does' },
  { a: 'The drain has to be replaced', b: 'He returns Tuesday; the floor stays blocked until then' },
]
export function resolveDrain(i: number) {
  S().commit((s) => {
    const room = s.rooms['119'].find((r) => r.name === 'Master Bath')!
    const sf = room.surfaces.find((x) => x.name === 'Shower floor')!
    if (i === 0) {
      sf.state = 'ready'
      sf.reason = undefined
      sf.decided = [...(sf.decided || []), `Tile first; plumber sets the final trim after · plumber, ${NOW}`]
      setIssues(s, '119', (iss) => iss.filter((x) => !/drain|shower floor/i.test(x.text)))
      closeTasks(s, ['t-drain'], 'Answered')
    } else {
      sf.reason = i === 1 ? 'Plumber sets the final drain first · booked Tue' : 'Drain to be replaced · plumber back Tue'
      const t = s.tasks.find((x) => x.id === 't-drain')
      if (t) {
        t.followUp = 'Tue'
        t.log.push(L(me(), DRAIN_ANSWERS[i].a))
      }
    }
    addHist(s, '119', { who: me(), kind: 'decision', title: `Drain answer: ${DRAIN_ANSWERS[i].a}`, detail: DRAIN_ANSWERS[i].b })
  }, i === 0 ? 'Master shower floor is ready. The crew sees it now' : 'Saved. It stays blocked until Tuesday')
  S().close()
}

export function approveCO004(o: { by: string; how: string }) {
  S().commit((s) => {
    const room = s.rooms['119'].find((r) => r.name === 'Boys Bath')!
    const sf = room.surfaces.find((x) => x.name === 'Main walls')!
    sf.state = 'ready'
    sf.reason = undefined
    sf.pending = undefined
    if (sf.sf) {
      const done = (sf.sf * surfacePct(sf)) / 100
      sf.sf += 96
      sf.pct = Math.round((done / sf.sf) * 100)
    }
    sf.height = `Full height (CO-004 approved ${NOW})`
    const ipo = s.ipos.find((p) => p.id === 'IPO-119')
    const ch = ipo?.changes.find((c) => c.co === 'CO-004')
    if (ipo && ch) {
      ch.status = 'sent'
      ipo.log.push(L(me(), 'CO-004 change sent to Philip · +96 SF wall tile'))
      newTask(s, { jobId: '119', title: 'Philip to accept the PO change · CO-004', type: 'Changes', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: 'Philip', followUp: 'Tomorrow', tone: 'info', where: 'IPO-119 · +96 SF wall tile', action: { label: 'Mark accepted', kind: 'ipo:IPO-119:CO-004' } })
    }
    recalc(s, '119')
    sf.decided = [...(sf.decided || []), `Full height · CO-004 approved by ${o.by} (${o.how.toLowerCase()})`]
    const m = s.money.find((x) => x.id === 'co119')
    if (m) {
      m.step = 0
      m.state = 'todo'
      m.due = 'Approved today'
      m.dueTone = undefined
      m.note = `Approved by ${o.by} (${o.how.toLowerCase()}). Bills with the next progress bill.`
      m.action = 'Add to next bill'
      m.log.push(L(me(), `Approved by ${o.by} · ${o.how.toLowerCase()}`))
    }
    const c = s.checks.find((x) => x.jobId === '119' && x.tag === 'T-06')
    if (c) {
      c.measured += 86
      c.note = 'CO-004 added 96 SF with waste · GC asked to order it'
    }
    const bk = s.bookings.find((b) => b.id === 'bk4')
    if (bk) bk.end = shiftISO('2026-10-12')
    s.jobs['119'].keyDate = { label: 'Finish', value: shiftText('Oct 12') }
    setIssues(s, '119', (iss) => iss.filter((x) => !/CO-004/.test(x.text)).concat([{ tone: 'warn', text: 'GC to order 96 SF more T-06 (CO-004)' }]))
    closeTasks(s, ['t-co004'], 'Approved')
    newTask(s, { jobId: '119', title: 'GC to order 96 SF more T-06 for CO-004', type: 'Materials', owner: 'office', for: ['office'], watch: ['materials'], state: 'waiting', waitingOn: 'GC', followUp: 'Wed', tone: 'warn', blocks: 'Boys bath walls above 3 ft', where: 'Boys Bath · main walls' })
    newTask(s, { jobId: '119', title: 'Bill CO-004 · boys bath full height', type: 'Money', owner: 'accounting', for: ['accounting'], state: 'now', due: 'With the October bill', tone: 'info', where: '$6,850', action: { label: 'Add to next bill', kind: 'money:co119' } })
    if (o.how === 'Verbal') newTask(s, { jobId: '119', title: 'Get CO-004 approval in writing', type: 'Changes', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: 'GC', followUp: 'Wed', tone: 'warn', where: 'Verbal approval on file' })
    addHist(s, '119', { who: me(), kind: 'change', title: `CO-004 approved by ${o.by} (${o.how.toLowerCase()})`, from: '3 ft', to: 'Full height', detail: 'Scope, tile, Philip’s PO, schedule, crew and billing updated together' })
    s.notices.unshift({ id: 'nc' + Date.now(), jobId: '119', text: 'CO-004 approved · crew instruction changed to full height', by: me(), when: 'Just now', kind: 'change', unread: true, open: { t: 'job', id: '119', tab: 'money' } })
  }, 'CO-004 approved · 6 departments updated')
  S().close()
}

export function thinsetDecision(choice: 'chase' | 'reorder') {
  if (choice === 'reorder') {
    S().swap({ t: 'newpo', jobId: '828', prefill: { supplier: 'Metal Works Inc.', lines: [{ item: 'Versabond-LFT thinset · 50 lb', qty: '24 bags' }], amount: 960, what: 'Thinset reorder', replaces: 'PO-1039' } })
    return
  }
  S().commit((s) => {
    const t = s.tasks.find((x) => x.id === 't-thinset')
    if (t) {
      t.state = 'waiting'
      t.waitingOn = 'Infinity'
      t.followUp = 'Wed'
      t.log.push(L(me(), 'Chasing Infinity. Reorder Wednesday if nothing ships'))
    }
    const po = s.pos.find((p) => p.id === 'PO-1039')
    po?.log.push(L(me(), 'Chased. Decision point Wednesday'))
    addHist(s, '828', { who: me(), kind: 'material', title: 'Chasing Infinity for the thinset', detail: 'Reorder elsewhere Wednesday if nothing ships' })
  }, 'Chasing Infinity. It comes back Wednesday')
  S().close()
}

export function receiveMat(matId: string, qty: number, condition: string) {
  S().commit((s) => {
    const m = s.mats.find((x) => x.id === matId)
    if (!m) return
    if (condition === 'Good') {
      m.status = 'delivered'
      const po = s.pos.find((p) => p.id === m.po)
      if (po) {
        po.step = 3
        po.note = 'Delivered complete'
        po.log.push(L(me(), `Received ${qty} · all here`))
      }
      if (matId === 'om5') {
        const room = s.rooms['119'].find((r) => r.name === 'Girls Bath')!
        const sf = room.surfaces.find((x) => x.name === 'Outside corners')!
        sf.state = 'ready'
        sf.reason = undefined
        setIssues(s, '119', (iss) => iss.filter((x) => !/profile/i.test(x.text)))
        closeTasks(s, ['t-jolly'], 'Received')
      }
      addHist(s, m.jobId, { who: me(), kind: 'material', title: `Received ${qty} · ${m.name}`, detail: 'All here. Waiting work opened up' })
    } else {
      newTask(s, { jobId: m.jobId, title: `${condition} · ${m.name}`, type: 'Materials', owner: matBy(s), for: matFor(s), state: 'now', due: 'Today', tone: 'bad', where: 'Replacement needed' })
      addHist(s, m.jobId, { who: me(), kind: 'material', title: `${condition} on delivery · ${m.name}`, detail: 'Replacement requested; only the work that needs it waits' })
    }
  }, condition === 'Good' ? 'Received. The girls bath corners are open' : 'Logged · replacement requested')
  S().close()
}

/** what the rooms need of a tile, in the unit it's counted in (SF, boxes…) — the walls and floors it goes on, with
 *  the extra for cuts. Unknown (no rooms with square feet on it): what was measured for it, with its own extra. */
export function needOf(s: Pick<Store, 'rooms' | 'rules'>, jobId: string, c: TileCheck): number | undefined {
  const on = (s.rooms[jobId] || []).flatMap((r) => r.surfaces).filter((x) => hasTile(x, c.tag) && sfFor(jobId, x, c.tag) > 0)
  const wallish = (n: string) => !/floor|hearth|step|landing|threshold|saddle/i.test(n)
  const needSF = Math.ceil(on.reduce((n, x) => n + sfFor(jobId, x, c.tag) * (1 + ((wallish(x.name) ? s.rules.waste?.walls : s.rules.waste?.floors) ?? 10) / 100), 0))
  if (on.length && needSF) {
    if (/^sf$/i.test(c.unit)) return needSF
    const t = tileOf(jobId, c.tag)
    if (/box/i.test(c.unit) && t?.boxSF) return Math.ceil(needSF / t.boxSF)
  }
  return c.measured && c.wastePct ? needWithWaste(c) : undefined
}
/** count what came of one tile — on its tile PO's line too (the PO is done when everything on it is here) */
function takeIn(s: Store, jobId: string, tag: string, qty: number) {
  const c = s.checks.find((x) => x.jobId === jobId && x.tag === tag)
  if (!c || qty <= 0) return
  let left = qty
  s.pos.filter((p) => p.jobId === jobId && p.kind === 'tile' && p.step >= 1 && p.step < 3 && !/cancelled/i.test(p.note)).reverse().forEach((p) => {
    p.lines.forEach((l) => {
      if (l.tag !== tag || left <= 0) return
      const q = Math.min(left, (l.n ?? 0) - (l.got || 0))
      if (q <= 0) return
      l.got = (l.got || 0) + q
      left -= q
      p.log.push(L(me(), `${tag}: ${q} ${l.unit || c.unit} came`))
    })
    if (p.lines.every((l) => (l.got || 0) >= (l.n ?? 0))) {
      p.step = 3
      p.late = false
      p.note = 'Delivered'
      closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'po:' + p.id && t.state !== 'done').map((t) => t.id), 'Delivered')
      if (p.shortId) shortCame(s, p.shortId)
    } else p.note = `Part came · still to come: ${p.lines.filter((l) => (l.got || 0) < (l.n ?? 0)).map((l) => `${l.tag} ${(l.n ?? 0) - (l.got || 0)} ${l.unit || ''}`.trim()).join(', ')}`
  })
  c.received = Math.min(c.ordered, c.received + qty)
  if (c.received >= c.ordered) {
    c.note = 'All here'
    setIssues(s, jobId, (iss) => iss.filter((x) => !x.text.includes(tag)))
  }
  addHist(s, jobId, { who: me(), kind: 'material', title: `Received ${qty} ${c.unit} of ${tag}`, from: `${c.received - qty} of ${c.ordered}`, to: `${c.received} of ${c.ordered}` })
}
/** the tile on site — or on its way — against what the rooms need: a tile that's short (the paperwork was short and
 *  nobody revised it, or it came late and the check was skipped) is said right away, on whoever orders the tile's
 *  Today, with Order more tile ready for the difference. Once per tile until it's sorted. */
function enoughTile(s: Store, jobId: string, tags: string[]): { tag: string; short: number; unit: string }[] {
  const out: { tag: string; short: number; unit: string }[] = []
  const def = (s.rules.steps || []).find((d) => d.key === 'order')?.owner || 'office'
  const orderer = (PEOPLE[def as PersonKey] ? def : 'office') as PersonKey
  tags.forEach((tag) => {
    const c = s.checks.find((x) => x.jobId === jobId && x.tag === tag)
    if (!c) return
    const need = needOf(s, jobId, c)
    if (need == null) return
    const short = Math.max(0, need - Math.max(c.ordered, c.received))
    if (!short) return
    out.push({ tag, short, unit: c.unit })
    if (s.tasks.some((t) => t.jobId === jobId && t.state !== 'done' && (t.action?.kind || '').startsWith(`moretile:${tag}:`))) return
    newTask(s, {
      jobId, title: `${tag} is ${short} ${c.unit} short of what the rooms need`, type: 'Materials', owner: orderer, for: ['office', 'owner', 'pm', 'materials'] as Role[],
      state: 'now', due: 'Today', tone: 'bad', urgent: true, where: `${tag} · ${c.where}`,
      detail: `The walls and floors it goes on need ${need} ${c.unit}, with the extra for cuts. ${c.received >= c.ordered ? `All ${c.ordered} ${c.unit} ordered came. That’s all there is.` : `${c.ordered} ${c.unit} were ordered.`}`,
      action: { label: 'Order more tile', kind: `moretile:${tag}:${short}` },
      log: [{ date: NOW, who: 'system', text: 'Checked when the tile came in' }],
    })
    addHist(s, jobId, { who: me(), kind: 'material', title: `${tag}: ${short} ${c.unit} short`, detail: `Found when it came in. The rooms need ${need} ${c.unit} with the extra` })
  })
  return out
}
/** the tile came in, counted in boxes on site: how many boxes of each, and what's in a box (asked once per tile, then
 *  kept with it). Boxes become square feet; each tile is checked in — the GC's tile that Tile OS never saw ordered
 *  too — and checked against what its walls and floors need, with the extra. Short: said right away, and Order more
 *  tile is on the Today of whoever orders the tile, with the difference filled in. */
/** (Dec 7) how much of a tile is coming, when nothing was ordered through Tile OS (the GC bought it): what its tile
 *  paperwork has, else what its walls and floors need with the extra for cuts — in square feet, or in boxes when that's
 *  how it's counted. Not known: 0 */
function expectedOf(s: Store, jobId: string, tag: string, unit: 'SF' | 'boxes', per?: number): number {
  const t = s.tiles[jobId]?.[tag]
  const p = t?.paper
  const on = (s.rooms[jobId] || []).flatMap((r) => r.surfaces).filter((x) => hasTile(x, tag) && sfFor(jobId, x, tag) > 0)
  const needSF = on.length ? Math.ceil(on.reduce((n, x) => n + sfFor(jobId, x, tag), 0) * 1.1) : 0
  if (unit === 'SF') return p?.unit === 'SF' ? p.qty : p?.unit === 'boxes' && per ? Math.round(p.qty * per) : needSF
  return p?.unit === 'boxes' ? p.qty : p?.unit === 'SF' && per ? Math.ceil(p.qty / per) : needSF && per ? Math.ceil(needSF / per) : 0
}
/** a tile's line on what's coming, made when it's first counted (or listed as not here yet) — the GC's tile too */
function checkRowFor(s: Store, jobId: string, tag: string, per?: number) {
  const t = s.tiles[jobId]?.[tag]
  const on = (s.rooms[jobId] || []).flatMap((rm) => rm.surfaces.filter((x) => hasTile(x, tag)).map((x) => `${rm.name} ${x.name.toLowerCase()}`))
  /* in square feet, unless the paperwork counts it in boxes and a box's size isn't known */
  const unit: 'SF' | 'boxes' = !per && t?.paper?.unit === 'boxes' ? 'boxes' : 'SF'
  s.checks.push({ jobId, tag, where: on.join(' · '), unit, measured: 0, wastePct: 0, ordered: expectedOf(s, jobId, tag, unit, per), received: 0, supplier: t?.supplier || '', suppliedBy: t?.suppliedBy || 'GC' })
  return s.checks[s.checks.length - 1]
}
/** the tile came in: how many boxes of each. (Dec 7) Part of it is fine: each tile says how much is here of what's
 *  coming, and a tile on the list that didn't come yet is kept as not here yet — the delivery stays open until all of
 *  it is in. waiting: the other tiles on the list (none came of them this time) */
export function receiveBoxes(jobId: string, rows: { tag: string; boxes: number; boxSF?: number }[], waiting: string[] = []) {
  const got = rows.filter((r) => r.boxes > 0)
  if (!got.length) return
  let short: { tag: string; short: number; unit: string }[] = []
  const said: string[] = []
  S().commit((s) => {
    got.forEach((r) => {
      const t = s.tiles[jobId]?.[r.tag]
      if (t && r.boxSF && t.boxSF !== r.boxSF) t.boxSF = r.boxSF
      const per = r.boxSF || t?.boxSF
      let c = s.checks.find((x) => x.jobId === jobId && x.tag === r.tag)
      /* nothing ordered through Tile OS (the GC bought it): what's coming is what its paperwork has (or its walls and
         floors need) — what came is counted against it */
      if (!c) c = checkRowFor(s, jobId, r.tag, per)
      const qty = /box/i.test(c.unit) ? r.boxes : per ? Math.round(r.boxes * per) : 0
      if (!qty) return
      /* more than was on order came (or nothing was): what came is what's ordered */
      if (c.received + qty > c.ordered) c.ordered = c.received + qty
      takeIn(s, jobId, r.tag, qty)
      said.push(`${r.tag}: ${r.boxes} ${r.boxes === 1 ? 'box' : 'boxes'}${per && !/box/i.test(c.unit) ? ` · ${qty.toLocaleString('en-US')} SF` : ''}`)
    })
    /* the tiles that didn't come this time: kept as not here yet, when it's known how much is coming */
    waiting.filter((tag) => !got.some((r) => r.tag === tag) && !s.checks.some((x) => x.jobId === jobId && x.tag === tag)).forEach((tag) => {
      const c = checkRowFor(s, jobId, tag, s.tiles[jobId]?.[tag]?.boxSF)
      if (!c.ordered) s.checks.splice(s.checks.indexOf(c), 1)
    })
    short = enoughTile(s, jobId, got.map((r) => r.tag))
  })
  /* one pop-up, said after it's counted: what came, what's still to come, and anything short — with Undo */
  const s1 = S()
  const undo = () => S().undo()
  const left = got.map((r) => { const c = s1.checks.find((x) => x.jobId === jobId && x.tag === r.tag); return c && c.ordered > c.received ? `${r.tag}: ${(c.ordered - c.received).toLocaleString('en-US')} ${c.unit} still to come` : '' }).filter(Boolean)
  const known = got.every((r) => { const c = s1.checks.find((x) => x.jobId === jobId && x.tag === r.tag); return !!c && needOf(s1, jobId, c) != null })
  if (short.length) showPop({ title: `${short.map((x) => `${x.tag} is ${x.short.toLocaleString('en-US')} ${x.unit} short`).join(' · ')} of what ${short.length > 1 ? 'their' : 'its'} walls and floors need`, sub: 'Order more tile is on the Today of whoever orders the tile. The difference filled in.', tone: 'warn', undo })
  else showPop({ title: 'Tile checked in', sub: [said.join(' · '), left.length ? left.join(' · ') : known ? 'Enough for every wall and floor it goes on' : ''].filter(Boolean).join(' · '), undo })
  S().close()
}
/** one tile came in (part of it is fine — the rest stays to come) */
export function receiveTile(jobId: string, tag: string, qty: number) {
  receiveTiles(jobId, { [tag]: qty })
}
/** the tile came in — every tile on it at once: how many of each (all of what was still to come, unless you say
 *  otherwise). Then each is checked against what its rooms need. */
export function receiveTiles(jobId: string, counts: Record<string, number>) {
  const tags = Object.keys(counts).filter((k) => counts[k] > 0)
  if (!tags.length) return
  let short: { tag: string; short: number; unit: string }[] = []
  const done = () => { const st = S(); return tags.every((tag) => { const c = st.checks.find((x) => x.jobId === jobId && x.tag === tag); return !c || c.received >= c.ordered }) }
  S().commit((s) => {
    tags.forEach((tag) => takeIn(s, jobId, tag, counts[tag]))
    short = enoughTile(s, jobId, tags)
  }, tags.length === 1 ? `Received · ${tags[0]} updated` : `Received · ${tags.length} tiles`, {
    sub: undefined,
  })
  /* what it found, said right away */
  if (short.length) toast(`${short.map((x) => `${x.tag} is ${x.short} ${x.unit} short`).join(' · ')} of what the rooms need`, { description: 'Order more tile is on the Today of whoever orders the tile.' })
  else if (done()) toast('All the tile is here, and it’s enough for every room')
  S().close()
}

export function verifyPunch(taskId: string, ok: boolean) {
  S().commit((s) => {
    const t = s.tasks.find((x) => x.id === taskId)
    if (!t) return
    if (ok) closeTasks(s, [taskId], 'Verified')
    else {
      t.log.push(L(me(), 'Needs more work. Back to the crew'))
      t.owner = 'philip'
      t.state = 'now'
    }
    addHist(s, t.jobId, { who: me(), kind: 'field', title: ok ? `Verified · ${t.title.replace('Verify the ', '')}` : 'Punch item sent back to the crew' })
  }, ok ? 'Verified' : 'Sent back to the crew')
  S().close()
}

export interface DailyInput {
  /** (Dec 7) a day that was missed, sent late: the update is that day's */
  day?: string
  who: PersonKey
  workers?: number
  rooms: { room: string; items: { surface: string; to: number }[]; media: Media[]; note?: string }[]
  blocked: boolean
  shortage: boolean
  change: boolean
  tomorrow: string[]
  note?: string
  gc: boolean
}
/* The daily update: what was tiled today, measured against the original plan, with photos and videos per room. */
export function sendDailyUpdate(jobId: string, d: DailyInput): string {
  let moved = 0
  let made = ''
  let finished = 0
  let media = 0
  const lines: string[] = []
  /* (Dec 14) the rooms whose floor this update finished: the GC can cover them */
  const floorsDone: string[] = []
  /* (Dec 7) a missed day's, sent late: dated that day (it's that day's on the room diaries, and it's sent) */
  const late = d.day && d.day !== TODAY ? d.day : undefined
  /* (Dec 18) and the walls and floors it finished are tiled and grouted that day, not the day it was typed */
  const onDay = late ? md(late) : NOW
  S().commit((s) => {
    const j = s.jobs[jobId]
    const rooms = s.rooms[jobId] || []
    const touched: string[] = []
    const diary = s.diary[jobId] || []
    /* (Dec 21) a day before a later one already went in: that later day's update starts where this one got to, so
       nothing is counted twice (an empty move comes off it) */
    const laterFrom = (room: string, surface: string, to: number) => {
      if (!late) return
      for (const e of diary) {
        if ((isoFromLabel(e.date) || TODAY) <= late) continue
        for (const r of e.rooms) {
          if (r.room.trim().toLowerCase() !== room.trim().toLowerCase()) continue
          r.items = r.items.map((x) => (x.surface.trim().toLowerCase() === surface.trim().toLowerCase() && x.from < to ? { ...x, from: Math.min(to, x.to) } : x)).filter((x) => x.to > x.from)
        }
      }
    }
    /* a day's date, to say which of two came first ("Dec 16" before "Dec 17") */
    const before = (a?: string, b?: string) => !!a && !!b && (isoFromLabel(a) || '') < (isoFromLabel(b) || '')
    const entryRooms = d.rooms
      .map((r) => {
        const room = rooms.find((x) => x.name === r.room)
        const items = r.items
          .map((it) => {
            const sf = room?.surfaces.find((x) => x.name === it.surface)
            if (!sf) return null
            /* (Dec 21) a past day starts where it was that morning, not where it is now */
            const now0 = surfacePct(sf)
            const from = late ? startOfDay(diary, r.room, sf.name, now0, late) : now0
            if (it.to <= from) return null
            /* never lower than where a later day already got it */
            sf.pct = Math.max(now0, it.to)
            /* (Dec 2) the same marks the scope shows: the tile's in (Tiled, 85%), then the grout (Done) — and once the crew
               is on it, it isn't left for later any more. (Dec 21) A past day's mark is that day's, even if a later
               update said it first */
            if (it.to >= TILED_PCT && (!sf.tiledOn || before(onDay, sf.tiledOn))) sf.tiledOn = onDay
            delete sf.later
            if (it.to >= 100) {
              if (sf.state !== 'done') finished++
              sf.state = 'done'
              if (!sf.groutedOn || before(onDay, sf.groutedOn)) sf.groutedOn = onDay
              if (isFloor(sf.name) && !floorsDone.includes(r.room)) floorsDone.push(r.room)
            } else if (['ready', 'notstarted', 'working'].includes(sf.state)) sf.state = 'working'
            laterFrom(r.room, sf.name, it.to)
            moved++
            lines.push(`${r.room} ${sf.name.toLowerCase()} ${from}→${it.to}%`)
            return { surface: sf.name, from, to: it.to }
          })
          .filter(Boolean) as { surface: string; from: number; to: number }[]
        /* (Dec 21, Jacob: "It's prep") the room's prep lines — the waterproofing, the skim coat — are done with the prep
           (or the tile) of the floor or wall they're under; they aren't lines of their own in the update */
        if (room) {
          items.filter((x) => x.to >= PREP_PCT && !isPrepLine(x.surface)).forEach((x) => {
            room.surfaces.filter((y) => prepOf(y.name, x.surface) && y.state !== 'done' && !items.some((z) => z.surface === y.name)).forEach((y) => {
              const yf = surfacePct(y)
              y.pct = 100
              y.state = 'done'
              items.push({ surface: y.name, from: yf, to: 100 })
              moved++
            })
          })
        }
        if (items.length) touched.push(r.room)
        media += r.media.length
        return { room: r.room, items, media: r.media, note: r.note }
      })
      .filter((r) => r.items.length || r.media.length || r.note)
    recalc(s, jobId, touched)
    if (!s.diary[jobId]) s.diary[jobId] = []
    const issues = [d.blocked ? 'Something is blocking tomorrow' : '', d.shortage ? 'Short on material' : '', d.change ? 'Change asked on site' : ''].filter(Boolean)
    const entryId = 'd' + Date.now()
    made = entryId
    s.diary[jobId].unshift({ id: entryId, date: late ? md(late) : NOW, day: dayShort(late || TODAY), who: d.who, workers: d.workers, rooms: entryRooms, issues, tomorrow: d.tomorrow, gc: d.gc, note: d.note, time: clockNow(), by: meOf(s.role) })
    addHist(s, jobId, {
      who: d.who, kind: 'field',
      title: `Daily update · ${moved ? `${moved} surface${moved > 1 ? 's' : ''} moved${finished ? `, ${finished} finished` : ''}` : 'no tile progress'}${media ? ` · ${media} photo${media > 1 ? 's' : ''}/video${media > 1 ? 's' : ''}` : ''}`,
      detail: [lines.join(' · '), d.tomorrow.length ? 'Tomorrow: ' + d.tomorrow.join(', ') : '', d.note || ''].filter(Boolean).join(' · '),
    })
    if (d.gc) addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: 'Progress report sent to the GC', detail: `${j?.name} · ${j?.pct ?? 0}% installed · ${media} photos` })
    /* (Dec 22, Jacob: "How does it move from on hold to in progress? I constantly have to come and update and remember…
       At what point does it go into touch-ups?") the project moves by itself with its updates — work logged on it: off
       hold, and in progress if it was still getting ready; every floor and wall at 100%: touch-ups. Each said in its
       history (where it can be put back by hand) */
    if (j && moved && !late) {
      const by = meOf(s.role)
      if (j.hold) {
        const why = j.hold.reason
        delete j.hold
        addHist(s, jobId, { who: by, kind: 'schedule', title: 'Back on · work logged today', detail: `Was on hold: ${why}. From the daily update` })
      }
      if (['awarded', 'setup', 'verification', 'ready', 'scheduled'].includes(j.stage)) {
        j.stage = 'installation'
        addHist(s, jobId, { who: by, kind: 'schedule', title: 'In progress · the first work logged', detail: 'From the daily update' })
      }
      if (j.stage === 'installation' && (j.pct ?? 0) >= 100) {
        j.stage = 'punch'
        addHist(s, jobId, { who: by, kind: 'schedule', title: 'Touch-ups · every floor and wall is done', detail: 'From the daily update. What’s left goes on its touch-ups list' })
      }
    }
    if (d.blocked) newTask(s, { jobId, title: 'Tomorrow is blocked. Reported in the daily update', type: 'Field', owner: 'ys', for: ['site', 'pm'], state: 'now', due: 'Today', tone: 'bad', where: touched.join(', ') || undefined })
    if (d.shortage) newTask(s, { jobId, title: 'Material short. Reported in the daily update', type: 'Materials', owner: matBy(s), for: matFor(s), state: 'now', due: 'Today', tone: 'warn' })
    if (floorsDone.length && j) tellCover(s, jobId, floorsDone)
    s.notices.unshift({ id: 'nd' + Date.now(), jobId, text: `${PEOPLE[d.who].name} sent ${late ? `${md(late)}’s` : 'today’s'} update · ${j?.name}${moved ? ` · ${moved} surfaces moved` : ''}`, when: 'Just now', kind: 'field', unread: true, open: { t: 'job', id: jobId, tab: 'install' }, by: meOf(s.role), entry: entryId })
  }, d.gc ? 'Update sent. The room diaries, the office and the GC have it' : 'Update sent. The room diaries and the office have it')
  return made
}

/** (Dec 14, Jacob: "a floor done — the contractor gets told he can cover it") A daily update finished a room's floor:
 *  the GC hears it from us (he never talks to the installer) — "Tell the GC: cover the floor in …" on the Today of the
 *  project's site manager and its manager, the words ready to send (WhatsApp, or copy); whoever tells him taps Told.
 *  One a project at a time: another floor done before he's told goes on the same one. Off in Settings → Automations */
export const COVER_TITLE = 'Tell the GC: cover the floor in '
export function tellCover(s: Store, jobId: string, rooms: string[]) {
  if ((s.rules.autoOff || []).includes('cover-floor')) return
  const j = s.jobs[jobId]
  if (!j || !rooms.length) return
  const open = s.tasks.find((x) => x.state !== 'done' && x.jobId === jobId && x.title.startsWith(COVER_TITLE))
  const all = Array.from(new Set([...(open ? open.title.slice(COVER_TITLE.length).split(', ') : []), ...rooms])).filter(Boolean)
  const gc = j.contacts?.find((c) => /\bgc\b|general contractor|contractor|super/i.test(c.role || ''))?.name
  const low = (r: string) => r.toLowerCase()
  const what = all.length === 1 ? `the ${low(all[0])} floor is` : `the floors in the ${all.slice(0, -1).map(low).join(', ')} and the ${low(all[all.length - 1])} are`
  const words = `${gc ? `Hi ${gc.split(' ')[0]}` : 'Hi'}, ${what} done at ${j.name}. You can cover ${all.length === 1 ? 'it' : 'them'} now.`
  const title = COVER_TITLE + all.join(', ')
  if (open) {
    open.title = title
    open.detail = words
    open.log.push(L(me(), `Daily update: ${rooms.join(', ')} floor done`))
    return
  }
  const site = siteOf(s, j)
  const pm = realOwner(s, (j.pm || 'ys') as PersonKey)
  const owner = (PEOPLE[site] ? site : pm) as PersonKey
  const also = [pm].filter((k) => k !== owner && !!PEOPLE[k]) as PersonKey[]
  newTask(s, { jobId, title, type: 'Field', owner, ...(also.length ? { also } : {}), for: ['site', 'pm'], state: 'now', due: 'Today', tone: 'warn', detail: words, log: [L(me(), `Daily update: ${rooms.join(', ')} floor done`)] })
}

/* ---------- old one-screen version (kept for the crew view shortcut) ---------- */
export function dailyUpdate(jobId: string, d: { who: PersonKey; rooms: string[]; pct: number; blocked: boolean; shortage: boolean; change: boolean; tomorrow: string[]; note?: string }) {
  S().commit((s) => {
    const j = s.jobs[jobId]
    if (d.pct) j.pct = d.pct
    addHist(s, jobId, { who: d.who, kind: 'field', title: `Daily update · ${d.rooms.join(', ') || 'site'}${d.pct ? ` · project at ${d.pct}%` : ''}`, detail: [d.tomorrow.length ? 'Tomorrow: ' + d.tomorrow.join(', ') : '', d.note || ''].filter(Boolean).join(' · ') })
    if (d.blocked) newTask(s, { jobId, title: 'Tomorrow is blocked. Reported in the daily update', type: 'Field', owner: 'ys', for: ['site', 'pm'], state: 'now', due: 'Today', tone: 'bad', where: d.rooms.join(', ') })
    if (d.shortage) newTask(s, { jobId, title: 'Material short. Reported in the daily update', type: 'Materials', owner: matBy(s), for: matFor(s), state: 'now', due: 'Today', tone: 'warn' })
    if (d.change) newTask(s, { jobId, title: 'Possible change asked on site', type: 'Changes', owner: 'ys', for: ['pm'], state: 'now', due: 'Today', tone: 'warn', detail: 'Crew holds until it is reviewed and approved.' })
    s.notices.unshift({ id: 'nd' + Date.now(), jobId, text: `${PEOPLE[d.who].name} sent the daily update · ${j.name}`, by: meOf(s.role), when: 'Just now', kind: 'field', unread: true, open: { t: 'job', id: jobId, tab: 'install' } })
  }, 'Daily update sent', { sub: 'Progress, billing and this week’s installer pay are updated from it.' })
  S().close()
}

/* ================= money ================= */
export function createInvoice(id: string) {
  /* QuickBooks connected: the invoice goes there, and from there to the client by email (its number is QuickBooks') */
  const live = qbLive()
  const ref = nextRef()
  S().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m) return
    m.step = 1
    m.state = 'waiting'
    m.ref = ref
    m.due = 'Sent today'
    m.dueTone = undefined
    m.action = 'Record payment'
    m.log.push(L(me(), live ? 'Invoiced · going to QuickBooks and the client' : `Invoice ${ref} sent from QuickBooks`))
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'money:' + id).map((t) => t.id), 'Invoiced')
    if (m.kind === 'deposit') setIssues(s, m.jobId, (iss) => iss.map((i) => (/deposit/i.test(i.text) ? { tone: 'warn', text: `Deposit invoiced ${ref} · not paid` } : i)))
    if (m.kind === 'final' || m.kind === 'retainage') setIssues(s, m.jobId, (iss) => iss.filter((i) => !/final invoice/i.test(i.text)))
    addHist(s, m.jobId, { who: me(), kind: 'money', title: `${m.title} invoiced`, detail: m.amount ? fmtMoney(m.amount) : undefined })
  }, live ? 'Invoiced. Going to QuickBooks' : `Invoice ${ref} sent`, live ? { sub: 'Then it’s emailed to the client with the Pay button.', undo: false } : { sub: 'Reminders go out by themselves until it’s paid.', flow: [{ who: 'accounting', label: 'Invoiced', state: 'done' }, { label: 'Client pays', state: 'now' }, { who: 'accounting', label: 'Paid', state: 'next' }] })
  if (live) void pushBill(id, { email: true })
}
/** what a payment changes on a bill — on the store being changed (a payment recorded here, or one made in QuickBooks) */
export function applyPayment(s: Store, id: string, amount: number, how?: string, who: PersonKey = me()) {
  const m = s.money.find((x) => x.id === id)
  if (!m || !m.amount) return
  if (how) m.log.push({ date: NOW, who, text: `${how} · ${fmtMoney(amount)}` })
  m.paid = Math.round(((m.paid || 0) + amount) * 100) / 100
  if (m.paid >= m.amount - 0.005) {
    m.state = 'paid'
    m.step = 99
    m.date = NOW
    m.log.push({ date: NOW, who, text: `Paid in full · ${fmtMoney(amount)}` })
    if (m.kind === 'deposit') setIssues(s, m.jobId, (iss) => iss.filter((i) => !/deposit/i.test(i.text)))
    ;(m.bill?.cos || []).forEach((c) => {
      const co = s.money.find((x) => x.id === c.id)
      if (!co || co.state === 'paid') return
      co.state = 'paid'
      co.step = 99
      co.date = NOW
      co.log.push({ date: NOW, who, text: `Paid with ${m.title.split(' · ')[0]}` })
    })
  } else {
    m.due = `${fmtMoney(m.amount - m.paid)} open`
    m.log.push({ date: NOW, who, text: `${fmtMoney(amount)} received · ${fmtMoney(m.amount - m.paid)} still open` })
  }
  closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'money:' + id).map((t) => t.id), 'Paid')
  addHist(s, m.jobId, { who, kind: 'money', title: `Payment received${m.ref ? ' · invoice ' + m.ref : ''} · ${m.title}`, detail: `${fmtMoney(amount)}${how ? ' · ' + how : ''}` })
}
export function recordPayment(id: string, amount: number, how?: string) {
  const m0 = S().money.find((x) => x.id === id)
  const left = m0?.amount ? m0.amount - (m0.paid || 0) - amount : 0
  /* the bill's invoice is in QuickBooks: the payment goes there too (no Undo — QuickBooks has it) */
  const live = qbLive() && !!m0?.qb?.id && !m0.qb.gone
  S().commit((s) => applyPayment(s, id, amount, how), m0?.ref ? `${fmtMoney(amount)} recorded on invoice ${m0.ref}` : 'Payment recorded', { sub: (left <= 0 ? 'Paid in full · it’s closed.' : `${fmtMoney(left)} still open${live ? '' : '. Reminders keep going'}.`) + (live ? ' Going to QuickBooks too.' : ''), close: true, undo: live ? false : undefined })
  if (live) void pushPayment(id, amount, how, { quietOk: true })
}
export function sendReminder(id: string) {
  /* in QuickBooks: a real reminder email, with the invoice and its Pay button again */
  const m = S().money.find((x) => x.id === id)
  if (qbLive() && m?.qb?.id && !m.qb.gone) { void emailBill(id, { reminder: true }); return }
  /* the real app: a reminder needs the invoice in QuickBooks (its PDF and Pay button) */
  if (REAL.cloud) { toast.error(qbLive() ? 'Put it in QuickBooks first (on the bill), then remind them' : 'Reminders go out once QuickBooks is connected · Settings → Connections'); return }
  S().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    m?.log.push(L(me(), 'Reminder emailed to the client'))
  }, 'Reminder sent')
}
/** change a bill — what it's for and its amount. In QuickBooks, its invoice there changes the same way. */
export function changeBill(id: string, p: { amount: number; title: string }) {
  const m0 = S().money.find((x) => x.id === id)
  if (!m0 || !(p.amount > 0)) return
  const amount = Math.round(p.amount * 100) / 100
  const title = p.title.trim() || m0.title
  if (amount === m0.amount && title === m0.title) return
  const live = qbLive() && !!m0.qb?.id && !m0.qb.gone
  S().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m) return
    const was = m.amount || 0
    const what = [amount !== was ? `Amount ${fmtMoney(was)} → ${fmtMoney(amount)}` : '', title !== m.title ? `now “${title}”` : ''].filter(Boolean).join(' · ')
    m.amount = amount
    m.title = title
    const open = amount - (m.paid || 0)
    if (m.state === 'paid' && open > 0.005) { m.state = 'waiting'; m.step = m.kind === 'progress' ? 3 : 1; m.date = undefined; m.action = 'Record payment' }
    if (m.state !== 'paid' && m.paid) m.due = `${fmtMoney(open)} open`
    m.log.push(L(me(), `Changed · ${what}`))
    addHist(s, m.jobId, { who: me(), kind: 'money', title: `${m.title} changed`, detail: what })
  }, 'Bill changed', live ? { sub: 'QuickBooks gets the change. Email it again if the client has the old one.', undo: false } : undefined)
  if (live) void pushBill(id, { quietOk: true })
}
export function addToBill(id: string) {
  S().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m) return
    m.step = 1
    m.state = 'waiting'
    m.due = 'On the next bill'
    m.action = undefined
    m.log.push(L(me(), 'Added to the next progress bill'))
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'money:' + id).map((t) => t.id), 'Added to bill')
    addHist(s, m.jobId, { who: me(), kind: 'money', title: `${m.title} added to the next bill` })
  }, 'Added to the next bill')
}
export function requestRetainage(id: string) {
  const live = qbLive()
  S().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m) return
    m.step = 1
    m.state = 'waiting'
    m.ref = nextRef()
    m.due = 'Requested today'
    m.action = 'Record payment'
    m.log.push(L(me(), 'Retainage release requested'))
  }, 'Retainage release requested', live ? { sub: 'Its invoice goes to QuickBooks and the client.', undo: false } : undefined)
  if (live) void pushBill(id, { email: true })
}
export function advanceBill(id: string) {
  /* the PM approved it: QuickBooks connected, its invoice goes there and to the GC by email */
  const m0 = S().money.find((x) => x.id === id)
  const live = qbLive() && m0?.step === 1
  S().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m) return
    if (m.step <= 0) {
      m.step = 1
      m.state = 'todo'
      m.due = 'With the PM'
      m.log.push(L(me(), 'Draft sent to the PM for review'))
      newTask(s, { jobId: m.jobId, title: `Review the ${s.jobs[m.jobId].name} progress bill`, type: 'Money', owner: 'ys', for: ['pm', 'owner'], state: 'now', due: 'Today', tone: 'info', where: m.title, action: { label: 'Review', kind: 'money:' + m.id } })
    } else if (m.step === 1) {
      m.step = 2
      m.state = 'waiting'
      m.ref = nextRef()
      m.due = 'With the GC'
      m.log.push(L(me(), live ? 'PM approved · going to QuickBooks and the GC' : `PM approved · invoice ${m.ref} sent from QuickBooks`))
      closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'money:' + m.id).map((t) => t.id), 'Reviewed')
    } else if (m.step === 2) {
      m.step = 3
      m.due = 'Due in 30 days'
      m.log.push(L(me(), 'GC approved the pay application'))
    }
    addHist(s, m.jobId, { who: me(), kind: 'money', title: `${m.title} · ${['Draft', 'PM review', 'Sent', 'Approved'][Math.min(m.step, 3)]}` })
  }, live ? 'Approved. Going to QuickBooks' : 'Progress bill moved forward', live ? { sub: 'Then it’s emailed to the GC with the Pay button.', undo: false } : undefined)
  if (live) void pushBill(id, { email: true })
}
export function custPOReceived(id: string) {
  S().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m) return
    m.step = 1
    m.state = 'paid'
    m.date = NOW
    m.log.push(L(me(), 'Client PO received and filed'))
    closeTasks(s, s.tasks.filter((t) => t.jobId === m.jobId && /client(’s|'s)? po/i.test(t.title)).map((t) => t.id), 'Received')
    setIssues(s, m.jobId, (iss) => iss.filter((i) => !/client po/i.test(i.text)))
    addHist(s, m.jobId, { who: me(), kind: 'money', title: 'Client PO received' })
  }, 'Client PO filed')
}

/* ================= purchase orders ================= */
/** (Dec 24, Jacob: "Require approval before sending an order") who approves the company's orders (Settings → Rules):
 *  the admin unless it says. Someone who approves sends their own order right away — anyone else's waits for them */
export function poApprovers(s: Pick<Store, 'rules'>): PersonKey[] {
  const a = (s.rules as { poApproval?: { on?: boolean; by?: PersonKey[] } }).poApproval
  if (a && a.on === false) return []
  return a?.by?.length ? a.by : [meOf('owner')]
}
export const poNeedsApproval = (s: Pick<Store, 'rules' | 'role'>) => { const a = poApprovers(s); return a.length > 0 && !a.includes(meOf(s.role)) }
/** (Dec 24, Jacob: "Prevent duplicate orders") the project's orders still open with the same supplier that already have
 *  some of these items (sent, waiting for approval, or partly here) */
export function sameOrders(s: Pick<Store, 'pos'>, jobId: string, supplier: string, itemIds: string[]): { po: PO; items: string[] }[] {
  return s.pos.filter((p) => p.jobId === jobId && p.supplier === supplier && p.kind !== 'tile' && !/cancel/i.test(p.note) && p.step < 3 && (p.step >= 1 || (!!p.approval && !p.approval.no)))
    .map((p) => ({ po: p, items: Array.from(new Set(p.lines.filter((l) => l.itemId && itemIds.includes(l.itemId) && (l.got || 0) < (l.n || 0)).map((l) => l.itemId!))) }))
    .filter((x) => x.items.length > 0)
}
const roleOfPerson = (s: Store, p: PersonKey): Role => (s.team.find((m) => m.key === p)?.role as Role) || 'owner'
export function createPO(jobId: string, o: { supplier: string; lines: { item: string; qty: string }[]; amount: number; what: string; neededBy: string; replaces?: string; tag?: string; addQty?: number; /** (Dec 8) why we're ordering (our end only) */ why?: string }) {
  const id = nextPO()
  /* (Dec 24) anyone but whoever approves: it waits for them — nothing goes to the supplier yet */
  const ask = poNeedsApproval(S())
  const to = poApprovers(S())
  const toNames = to.map((p) => PEOPLE[p]?.short || p).join(' or ')
  S().commit((s) => {
    if (ask) {
      s.pos.unshift({ id, jobId, supplier: o.supplier, what: o.what, lines: o.lines, amount: o.amount, step: 0, eta: 'Asked for ' + o.neededBy, note: `Waiting for ${toNames} to approve`, approval: { asked: NOW, by: me(), to }, ...(o.why ? { why: o.why } : {}), log: [L(me(), `Asked ${toNames} to approve${o.why ? ` · why: ${o.why}` : ''}`)] })
      to.forEach((a) => newTask(s, { jobId, title: `Approve ${id} · ${o.supplier} · ${fmtMoney(o.amount)}`, type: 'Materials', owner: a, for: [roleOfPerson(s, a)], state: 'now', due: 'Today', tone: 'warn', where: `${s.jobs[jobId]?.name || ''} · ${o.what}`, givenBy: me(), action: { label: 'Look it over', kind: 'po:' + id } }))
      closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'order:' + jobId && t.state !== 'done').map((t) => t.id), `${id} waiting for approval`)
      addHist(s, jobId, { who: me(), kind: 'material', title: `${id} waiting for approval · ${o.supplier} · ${o.what}`, detail: `${o.why ? `Why: ${o.why}. ` : ''}${o.lines.map((l) => `${l.qty} ${l.item}`).join(', ')}` })
      return
    }
    s.pos.unshift({ id, jobId, supplier: o.supplier, what: o.what, lines: o.lines, amount: o.amount, step: 1, eta: 'Asked for ' + o.neededBy, note: `Sent today · waiting for ${o.supplier} to confirm`, ...(o.why ? { why: o.why } : {}), log: [L(me(), `Sent to ${o.supplier}${o.why ? ` · why: ${o.why}` : ''}`)] })
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'order:' + jobId && t.state !== 'done').map((t) => t.id), `${id} sent to ${o.supplier}`)
    if (jobId === '530') {
      s.mats.forEach((m) => {
        if (m.jobId === '530' && m.status === 'to-order') {
          m.status = 'sent'
          m.po = id
        }
      })
      closeTasks(s, ['t-prep530'], 'PO sent')
      setIssues(s, '530', (iss) => iss.map((i) => (/floor prep/i.test(i.text) ? { tone: 'warn', text: `Floor prep ordered · ${id} not confirmed` } : i)))
    }
    if (o.replaces) {
      const old = s.pos.find((p) => p.id === o.replaces)
      if (old) {
        old.note = `Cancelled · reordered as ${id}`
        old.late = false
        old.step = 0
        old.log.push(L(me(), `Cancelled · replaced by ${id}`))
      }
      closeTasks(s, ['t-thinset'], `Reordered as ${id}`)
      const mat = s.mats.find((m) => m.po === o.replaces)
      if (mat) {
        mat.po = id
        mat.status = 'sent'
        mat.eta = 'Asked for ' + o.neededBy
      }
      setIssues(s, jobId, (iss) => iss.map((i) => (/thinset/i.test(i.text) ? { tone: 'warn', text: `Thinset reordered · ${id}` } : i)))
    }
    if (o.tag && o.addQty) {
      const c = s.checks.find((x) => x.jobId === jobId && x.tag === o.tag)
      if (c) {
        c.ordered += o.addQty
        c.note = `${o.addQty} ${c.unit} ordered by us · ${id}`
      }
      closeTasks(s, ['t-qty114'], 'Ordered the short tile')
      setIssues(s, jobId, (iss) => iss.filter((i) => !/short/i.test(i.text)))
    }
    /* whoever sent it gets the supplier's yes: it waits on their list and is back on their Today tomorrow */
    newTask(s, { jobId, title: `${id} · get ${o.supplier}’s confirmation`, type: 'Materials', owner: me(), for: [s.role], state: 'waiting', waitingOn: o.supplier, followUp: 'Tomorrow', tone: 'warn', where: `${s.jobs[jobId]?.name || ''} · ${o.what}`, action: { label: 'Mark confirmed', kind: 'po:' + id } })
    addHist(s, jobId, { who: me(), kind: 'material', title: `${id} sent to ${o.supplier} · ${o.what}`, detail: `${o.why ? `Why: ${o.why}. ` : ''}${o.lines.map((l) => `${l.qty} ${l.item}`).join(', ')}` })
  }, ask ? `${id} is waiting for ${toNames} to approve` : `${id} sent to ${o.supplier}`, ask ? { sub: `It goes to ${o.supplier} once it’s approved.` } : { sub: `Needed on site ${o.neededBy}.`, to: poTo(id, o.supplier) })
  S().close()
  /* the real app: the PO goes to the supplier by email */
  if (mailLive() && !ask) void emailPO(id)
  return id
}
/** (Dec 24) approved: it goes to the supplier now — the same as one sent right away. One order for several jobs: all of
 *  them, in its one email */
export function approvePO(id: string) {
  const p0 = S().pos.find((x) => x.id === id)
  if (!p0 || !p0.approval || p0.approval.ok || p0.step >= 1) return
  const ids = p0.batch ? S().pos.filter((x) => x.batch === p0.batch && x.approval && !x.approval.ok && !x.approval.no && !/cancel/i.test(x.note)).map((x) => x.id) : [id]
  S().commit((s) => {
    ids.forEach((pid) => {
      const p = s.pos.find((x) => x.id === pid)!
      p.approval!.ok = { at: NOW, by: me() }
      p.step = 1
      p.note = `Sent today · waiting for ${p.supplier} to confirm`
      p.log.push(L(me(), `Approved · sent to ${p.supplier}`))
      addHist(s, p.jobId, { who: me(), kind: 'material', title: `${pid} approved · sent to ${p.supplier}`, ref: { t: 'po', id: pid } })
    })
    closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && ids.some((pid) => t.action?.kind === 'po:' + pid) && /^Approve /.test(t.title)).map((t) => t.id), 'Approved')
    const by = p0.approval!.by as PersonKey
    newTask(s, { jobId: p0.jobId, title: ids.length > 1 ? `Get ${p0.supplier}’s confirmation · ${ids.length} jobs` : `${id} · get ${p0.supplier}’s confirmation`, type: 'Materials', owner: by, for: [roleOfPerson(s, by)], state: 'waiting', waitingOn: p0.supplier, followUp: 'Tomorrow', tone: 'warn', where: ids.length > 1 ? `${ids.length} jobs · ${ids.join(', ')}` : `${s.jobs[p0.jobId]?.name || ''} · ${p0.what}`, action: { label: 'Mark confirmed', kind: 'po:' + ids[0] } })
  }, ids.length > 1 ? `Approved. One order for ${ids.length} jobs sent to ${p0.supplier}` : `${id} approved and sent to ${p0.supplier}`, ids.length > 1 ? undefined : { to: poTo(id, p0.supplier) })
  if (mailLive()) void (p0.batch ? emailBatch(p0.batch) : emailPO(id))
}
/** (Dec 24, Jacob: "Generate a clean supplier order organized by job address") one order to a supplier for several
 *  projects: each project its own PO (its address, its delivery, its materials counted), all of them in one email — or
 *  waiting for one approval */
export function createPOs(supplier: string, neededBy: string, list: { jobId: string; lines: { item: string; qty: string; itemId?: string; n?: number; price?: number }[]; amount: number; what: string; why?: string }[]): string[] {
  if (!list.length) return []
  const batch = 'B' + Date.now().toString(36)
  const ask = poNeedsApproval(S())
  const to = poApprovers(S())
  const toNames = to.map((p) => PEOPLE[p]?.short || p).join(' or ')
  const ids = list.map(() => nextPO())
  const total = list.reduce((n, o) => n + o.amount, 0)
  S().commit((s) => {
    list.forEach((o, i) => {
      const id = ids[i]
      s.pos.unshift({ id, jobId: o.jobId, supplier, what: o.what, lines: o.lines, amount: o.amount, step: ask ? 0 : 1, eta: 'Asked for ' + neededBy, note: ask ? `Waiting for ${toNames} to approve` : `Sent today · waiting for ${supplier} to confirm`, batch, ...(ask ? { approval: { asked: NOW, by: me(), to } } : {}), ...(o.why ? { why: o.why } : {}), log: [L(me(), ask ? `Asked ${toNames} to approve · one order to ${supplier} for ${list.length} jobs` : `Sent to ${supplier} · one order for ${list.length} jobs`)] })
      closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'order:' + o.jobId && t.state !== 'done').map((t) => t.id), ask ? `${id} waiting for approval` : `${id} sent to ${supplier}`)
      addHist(s, o.jobId, { who: me(), kind: 'material', title: ask ? `${id} waiting for approval · ${supplier} · ${o.what}` : `${id} sent to ${supplier} · ${o.what}`, detail: `One order to ${supplier} for ${list.length} jobs. ${o.lines.map((l) => `${l.qty} ${l.item}`).join(', ')}` })
    })
    const where = `${list.length} jobs · ${ids.join(', ')}`
    if (ask) to.forEach((a) => newTask(s, { jobId: list[0].jobId, title: `Approve the order to ${supplier} · ${list.length} jobs · ${fmtMoney(total)}`, type: 'Materials', owner: a, for: [roleOfPerson(s, a)], state: 'now', due: 'Today', tone: 'warn', where, givenBy: me(), action: { label: 'Look it over', kind: 'po:' + ids[0] } }))
    else newTask(s, { jobId: list[0].jobId, title: `Get ${supplier}’s confirmation · ${list.length} jobs`, type: 'Materials', owner: me(), for: [s.role], state: 'waiting', waitingOn: supplier, followUp: 'Tomorrow', tone: 'warn', where, action: { label: 'Mark confirmed', kind: 'po:' + ids[0] } })
  }, ask ? `One order to ${supplier} is waiting for ${toNames} to approve` : `One order sent to ${supplier}`, { sub: `${list.length} jobs, each under its address.` })
  S().close()
  if (!ask && mailLive()) void emailBatch(batch)
  return ids
}
/** (Dec 24) not approved: it stays for the record; whoever asked hears why */
export function declinePO(id: string, why: string) {
  const p0 = S().pos.find((x) => x.id === id)
  if (!p0 || !p0.approval || p0.approval.ok) return
  S().commit((s) => {
    const p = s.pos.find((x) => x.id === id)!
    p.approval!.no = why.trim() || 'Not approved'
    p.note = `Not approved${why.trim() ? ` · ${why.trim()}` : ''}`
    p.log.push(L(me(), p.note))
    closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === 'po:' + id).map((t) => t.id), 'Not approved')
    /* one order for several jobs: all of them */
    if (p.batch) s.pos.forEach((x) => { if (x.batch === p.batch && x.id !== p.id && x.approval && !x.approval.ok && !x.approval.no) { x.approval.no = p.approval!.no; x.note = p.note; x.log.push(L(me(), p.note)); closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === 'po:' + x.id).map((t) => t.id), 'Not approved') } })
    const by = p.approval!.by as PersonKey
    if (by !== me()) newTask(s, { jobId: p.jobId, title: `${id} not approved${why.trim() ? `: ${why.trim()}` : ''}`, type: 'Materials', owner: by, for: [roleOfPerson(s, by)], state: 'now', due: 'Today', tone: 'warn', givenBy: me(), action: { label: 'Open it', kind: 'po:' + id } })
    addHist(s, p.jobId, { who: me(), kind: 'material', title: `${id} not approved`, detail: why.trim() || undefined, ref: { t: 'po', id } })
  }, `${id} not approved`, { sub: 'It stays on the list, for the record.' })
}
/** a PO called off: it stays for the record, marked Cancelled; the tile on it isn't counted as ordered any more, and
 *  its to-dos (the store's yes) are done */
export function cancelPO(id: string, o: { /** the email's pop-up says it (it goes on the order's own email) */ quiet?: boolean } = {}) {
  const p0 = S().pos.find((x) => x.id === id)
  if (!p0) return
  S().commit((s) => {
    const p = s.pos.find((x) => x.id === id)!
    p.note = `Cancelled ${NOW}`
    p.late = false
    p.log.push(L(me(), 'Cancelled'))
    if (p.kind === 'tile') p.lines.forEach((l) => {
      const c = s.checks.find((x) => x.jobId === p.jobId && x.tag === l.tag)
      if (c && l.n) { c.ordered = Math.max(c.received, c.ordered - Math.max(0, l.n - (l.got || 0))); if (c.note === p.id) c.note = undefined }
    })
    closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === 'po:' + id).map((t) => t.id), 'Cancelled')
    addHist(s, p.jobId, { who: me(), kind: 'material', title: `${id} cancelled · ${p.supplier}`, ref: { t: 'po', id } })
  }, o.quiet ? undefined : `${id} cancelled`, { sub: 'It stays on the list, marked Cancelled. For the record.' })
}
export function confirmPO(id: string, eta: string) {
  S().commit((s) => {
    const p = s.pos.find((x) => x.id === id)
    if (!p) return
    p.step = 2
    p.eta = eta
    p.late = false
    p.note = `Confirmed · arrives ${eta}`
    p.log.push(L(me(), `${p.supplier} confirmed · ETA ${eta}`))
    s.mats.forEach((m) => {
      if (m.po === id && m.status === 'sent') {
        m.status = 'confirmed'
        m.eta = eta
      }
    })
    closeTasks(s, s.tasks.filter((t) => t.title.startsWith(id) || t.action?.kind === 'po:' + id || (id === 'PO-1045' && t.id === 't-po1045')).map((t) => t.id), 'Confirmed')
    setIssues(s, p.jobId, (iss) => iss.filter((i) => !i.text.includes(id) && !/supplier has not confirmed/i.test(i.text)))
    addHist(s, p.jobId, { who: me(), kind: 'material', title: `${p.supplier} confirmed ${id}`, detail: `Arrives ${eta}` })
    /* tile: each of its tiles knows the day, and the tile's "get the delivery date" step is done */
    if (p.kind === 'tile') {
      p.lines.forEach((l) => { const c = l.tag ? s.checks.find((x) => x.jobId === p.jobId && x.tag === l.tag) : undefined; if (c && c.received < c.ordered) c.eta = eta })
      const iso = isoFromLabel(eta)
      const r = (s.stepRecs[p.jobId] ||= {})
      if (!r.order?.done) r.order = { ...(r.order || {}), done: NOW, by: me(), note: `${id} · delivery ${eta}` }
      if (iso) r.delivered = { ...(r.delivered || {}), due: iso }
    }
    /* the day it comes: on the Today of whoever takes deliveries, to check it in (a project getting ready has its own
       "materials delivered" / "receive tile" step for this) */
    if (!deliveryStepOn(s, p.jobId, p.kind === 'tile' ? 'delivered' : 'matin')) newTask(s, { jobId: p.jobId, title: `Check in ${id} from ${p.supplier}`, type: 'Materials', owner: matBy(s), for: matFor(s), state: 'now', due: eta, tone: 'info', where: `${s.jobs[p.jobId]?.name || ''} · ${p.what}`, action: { label: 'Check it in', kind: 'po:' + id } })
  }, `${id} confirmed · arrives ${eta}`, { close: true, to: [{ who: matBy(S()), what: `Check in ${id} when it comes · ${eta}` }] })
}
/** who gets what once a PO is out: the sender gets the supplier's yes, whoever takes deliveries checks it in */
function poTo(id: string, supplier: string): { who: PersonKey; what: string }[] {
  const out: { who: PersonKey; what: string }[] = [{ who: me(), what: `Confirm it with ${supplier} · tomorrow` }]
  const rec = matBy(S())
  out.push({ who: rec, what: `Check in ${id} the day it comes` })
  return out
}
/** a project getting ready checks its materials (and its tile) in on its own step — no second task for it */
function deliveryStepOn(s: Store, jobId: string, key: 'matin' | 'delivered' = 'matin'): boolean {
  const j = s.jobs[jobId]
  if (!j) return false
  try { return stepsFor(s, j).some((v) => v.key === key && v.state !== 'done' && v.state !== 'na') } catch { return false }
}
export function receivePO(id: string) {
  const tile = S().pos.find((x) => x.id === id)?.kind === 'tile'
  S().commit((s) => {
    const p = s.pos.find((x) => x.id === id)
    if (!p) return
    /* what was still to come on each line came now — tile counts in on its tile */
    p.lines.forEach((l) => {
      const n = l.n ?? 0
      const left = Math.max(0, n - (l.got || 0))
      l.got = n
      if (p.kind === 'tile' && l.tag && left) tileIn(s, p.jobId, l.tag, left)
    })
    p.step = 3
    p.late = false
    p.note = 'Delivered'
    p.log.push(L(me(), 'Delivered to site · all lines'))
    if (p.kind === 'tile') tileStepIn(s, p.jobId)
    if (p.shortId) shortCame(s, p.shortId)
    s.mats.forEach((m) => {
      if (m.po === id) m.status = 'delivered'
    })
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'po:' + id || (id === 'PO-1042' && t.id === 't-trim118') || (id === 'PO-1041' && t.id === 't-jolly') || (id === 'PO-1039' && t.id === 't-thinset')).map((t) => t.id), 'Delivered')
    const thinset828 = p.jobId === '828' && (id === 'PO-1039' || /thinset/i.test(p.what))
    setIssues(s, p.jobId, (iss) => iss.filter((i) => !i.text.includes(id) && !(id === 'PO-1042' && /trim/i.test(i.text)) && !(thinset828 && /thinset/i.test(i.text))))
    if (thinset828) {
      const r = s.ready.find((x) => x.jobId === '828' && x.kind === 'hold')
      if (r) {
        r.kind = 'return'
        r.label = 'Return visit'
        r.warn = undefined
      }
      s.punch.forEach((x) => {
        if (x.jobId === '828' && /thinset/i.test(x.note || '')) x.note = 'Thinset on site'
      })
      closeTasks(s, ['t-thinset'], 'Delivered')
      s.jobs['828'].keyDate = { label: 'Return', value: 'Not booked', tone: 'warn' }
      newTask(s, { jobId: '828', title: 'Schedule the 828 Clyde return', type: 'Schedule', owner: 'ys', for: ['pm', 'owner'], state: 'now', due: 'This week', tone: 'neutral', where: 'Lobby repairs · landing · about 2 days', action: { label: 'Schedule', kind: 'assign' } })
    }
    addHist(s, p.jobId, { who: me(), kind: 'material', title: `${id} delivered · ${p.what}`, detail: thinset828 ? 'The return is off hold. Ready to book' : undefined })
  }, `${id} delivered. It’s on site`, { close: true, flow: [{ who: matBy(S()), label: 'Sent', state: 'done' }, { label: 'Confirmed', state: 'done' }, { label: 'Delivered', state: 'done' }, ...(tile && !billsUs(S().pos.find((x) => x.id === id)) ? [] : [{ who: 'accounting' as PersonKey, label: 'Bill', state: 'now' as const }])] })
}
/** a PO we pay for has a bill to come — the client's tile, delivered on our PO, doesn't */
export const billsUs = (p?: PO) => !!p && (p.kind !== 'tile' || p.paidBy === 'us')

/* ================= tile on a PO: an order, or our call for a delivery — a number to follow =================
 * A tile PO is a PO like our materials': its own number, emailed to the store with the number in the subject, on the
 * Purchase orders page and on the project. Prices only when we buy the tile; when the client bought it (the store's
 * order number goes on it), the PO is our call for the delivery. What comes is checked in against it — all of it, or
 * part (how much of each tile), and whatever didn't come stays open on the same PO until it does. */
export type TilePOLine = { tag: string; name: string; n: number; unit: string; price?: number }
export function createTilePO(jobId: string, o: { supplier: string; lines: TilePOLine[]; paidBy: 'us' | 'GC' | 'Owner'; storeRef?: string; neededBy: string; memo?: string; /** (Dec 8) why we're ordering — (Dec 9, 22:55) in the email too */ why?: string; /** more of the same tile, on top of what was ordered */ more?: boolean; /** the shortage it reorders */ shortId?: string; /** one of several POs sent together (tile from two stores) — no pop-up, the window stays */ quiet?: boolean; /** what the last one's pop-up says instead */ says?: string; /** the email's words, as reviewed before it went — (Dec 9, 23:13) and who else gets a copy (the contractor's people) */ mail?: { subject?: string; message?: string; cc?: string[] }
  /** (Dec 10) ordered already, outside Tile OS: logged — confirmed, coming on neededBy (the day it comes). Nothing is sent */ outside?: boolean }) {
  const id = nextPO()
  const out = !!o.outside
  const us = o.paidBy === 'us'
  const amount = us ? Math.round(o.lines.reduce((n, l) => n + (l.price || 0) * l.n, 0) * 100) / 100 : 0
  const tags = o.lines.map((l) => l.tag)
  const ref = o.storeRef?.trim()
  /* a reported shortage of one of these tiles, not reordered yet, is reordered on this PO */
  const short = o.shortId ? S().shortages.find((x) => x.id === o.shortId) : o.more ? S().shortages.find((x) => x.jobId === jobId && x.step === 'short' && tags.includes(x.tag)) : undefined
  S().commit((s) => {
    const rooms = s.rooms[jobId] || []
    s.pos.unshift({
      id, jobId, kind: 'tile', paidBy: o.paidBy, ...(ref ? { storeRef: ref } : {}), ...(o.memo?.trim() ? { memo: o.memo.trim() } : {}), ...(o.more ? { more: true } : {}), ...(short ? { shortId: short.id } : {}), ...(o.why ? { why: o.why } : {}),
      supplier: o.supplier, what: `${o.more ? 'More tile' : 'Tile'} · ${tags.join(', ')}`, amount, date: NOW,
      /* ordered outside: it's confirmed already — what's left is it coming in */
      ...(out ? { outside: true, step: 2, eta: o.neededBy, note: `Ordered outside Tile OS · arrives ${o.neededBy}` } : { step: 1, eta: 'Asked for ' + o.neededBy, note: `Sent today · waiting for ${o.supplier} to confirm` }),
      lines: o.lines.map((l) => ({ item: `${l.tag} ${l.name}`.trim(), qty: `${l.n.toLocaleString('en-US')} ${l.unit}`, n: l.n, unit: l.unit, tag: l.tag, got: 0, ...(us && l.price != null ? { price: l.price } : {}) })),
      log: [L(me(), `${out ? `Logged · ordered from ${o.supplier} outside Tile OS · arrives ${o.neededBy}` : `Sent to ${o.supplier}`}${o.why ? ` · why: ${o.why}` : o.more ? ' · more tile. The project came up short' : ''}${ref ? ` · their order ${ref}` : ''}${us ? '' : ' · the client’s tile. Our call for the delivery'}`)],
    })
    /* the job's tile store, set by its first tile PO — every tile PO and "Order more tile" after goes there */
    const jj = s.jobs[jobId]
    if (jj && !jj.tileStore) jj.tileStore = o.supplier
    /* each tile on the project knows it's on this PO: how much, from which store, when — and a tile with no store yet
       keeps this one, so the next order goes there too */
    o.lines.forEach((l) => {
      const t = s.tiles[jobId]?.[l.tag]
      if (t && !t.supplier) t.supplier = o.supplier
      const c = s.checks.find((x) => x.jobId === jobId && x.tag === l.tag)
      if (c) {
        /* more tile is on top of what was ordered; the client's first order is the same tile, called for delivery */
        if (us || o.more) c.ordered += l.n
        else c.ordered = Math.max(c.ordered, c.received + l.n)
        c.supplier = o.supplier
        c.eta = o.neededBy
        c.note = id
      } else {
        const where = rooms.flatMap((r) => r.surfaces.filter((x) => hasTile(x, l.tag)).map((x) => `${r.name} ${x.name.toLowerCase()}`)).join(' · ')
        s.checks.push({ jobId, tag: l.tag, where, unit: l.unit, measured: l.n, wastePct: 0, ordered: l.n, received: 0, supplier: o.supplier, suppliedBy: us ? 'Us' : o.paidBy, eta: o.neededBy, note: id })
      }
    })
    /* the shortage it reorders: reordered, on this PO */
    if (short) shortReordered(s, short.id, { by: us ? 'Us' : o.paidBy === 'Owner' ? 'Client' : 'GC', from: o.supplier, eta: o.neededBy, po: id })
    /* what asked for this tile — a problem logged on site, a shortage found when it came in — is on this PO now: done;
       the PO itself carries it on (their yes, then it coming in) */
    closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.state !== 'done' && tags.some((g) => (t.action?.kind || '').startsWith(`moretile:${g}:`))).map((t) => t.id), `Ordered on ${id}`)
    if (out) {
      /* ordered outside: the day it comes is known — the tile's "get the delivery date" step is done, and it's on the
         Today of whoever takes deliveries that day, to check it in (a project getting ready has its own step for it) */
      const iso = isoFromLabel(o.neededBy)
      const r = (s.stepRecs[jobId] ||= {})
      if (!r.order?.done) r.order = { ...(r.order || {}), done: NOW, by: me(), note: `${id} · delivery ${o.neededBy}` }
      if (iso) r.delivered = { ...(r.delivered || {}), due: iso }
      if (!deliveryStepOn(s, jobId, 'delivered')) newTask(s, { jobId, title: `Check in ${id} from ${o.supplier}`, type: 'Materials', owner: matBy(s), for: matFor(s), state: 'now', due: o.neededBy, tone: 'info', where: `${s.jobs[jobId]?.name || ''} · tile ${tags.join(', ')}`, action: { label: 'Check it in', kind: 'po:' + id } })
    } else {
      /* whoever sent it gets the store's yes: it waits on their list and is back on their Today tomorrow */
      newTask(s, { jobId, title: `${id} · get ${o.supplier}’s confirmation`, type: 'Materials', owner: me(), for: [s.role], state: 'waiting', waitingOn: o.supplier, followUp: 'Tomorrow', tone: 'warn', where: `${s.jobs[jobId]?.name || ''} · tile ${tags.join(', ')}`, action: { label: 'Mark confirmed', kind: 'po:' + id } })
    }
    addHist(s, jobId, { who: me(), kind: 'material', title: out ? `${id} logged · ordered from ${o.supplier} outside Tile OS · tile ${tags.join(', ')}` : `${id} sent to ${o.supplier} · tile ${tags.join(', ')}`, detail: (o.why ? `Why: ${o.why}. ` : '') + o.lines.map((l) => `${l.tag} ${l.n} ${l.unit}`).join(', ') + (ref ? ` · their order ${ref}` : '') + (out ? ` · arrives ${o.neededBy}` : ''), ref: { t: 'po', id } })
  }, o.quiet ? undefined : o.says || (out ? `${id} logged · ${o.supplier}` : `${id} sent to ${o.supplier}`), o.quiet ? { undo: false } : out ? { sub: `${o.more ? 'More tile' : 'Tile'} ${tags.join(', ')} · coming ${o.neededBy}. Nothing was sent.`, to: [{ who: matBy(S()), what: `Check in ${id} when it comes · ${o.neededBy}` }] } : { sub: `${o.more ? 'More tile' : 'Tile'} ${tags.join(', ')} · needed on site ${o.neededBy}.`, to: poTo(id, o.supplier) })
  if (!o.quiet) S().close()
  if (mailLive() && !out) void emailPO(id, o.mail || {})
  return id
}
/** a shortage reordered on a tile PO: where it is, its task waits on the store, the hold says when */
function shortReordered(s: Store, shId: string, o: { by: 'GC' | 'Client' | 'Us'; from: string; eta: string; po: string }) {
  const x = s.shortages.find((y) => y.id === shId)
  if (!x || x.step !== 'short') return
  x.step = 'reordered'
  x.orderedBy = o.by
  x.orderedFrom = o.from
  x.orderedOn = NOW
  x.eta = o.eta
  x.po = o.po
  x.log.push(L(me(), `Reordered on ${o.po} · ${x.qty} ${x.unit} from ${o.from} · needed ${o.eta}`))
  s.tasks.filter((t) => t.action?.kind === 'short:' + shId && t.state === 'now').forEach((t) => {
    t.state = 'waiting'
    t.waitingOn = o.from
    t.followUp = o.eta
    t.title = `${x.tag} reordered on ${o.po} · needed ${o.eta}`
    t.action = { label: 'It came in', kind: 'short:' + shId }
    t.log.push(L(me(), `Reordered on ${o.po}`))
  })
  const j = s.jobs[x.jobId]
  if (j?.hold?.shortage === shId) j.hold.reason = `Waiting for ${x.qty} ${x.unit} of ${x.tag} · ${o.po}`
}
/** the tile a shortage waited for is all here (it came on its PO): the walls and floors open up, off hold, the crew is
 *  told — the tile itself was counted in already, on its tile */
function shortCame(s: Store, shId: string) {
  const x = s.shortages.find((y) => y.id === shId)
  if (!x || x.step === 'received') return
  x.step = 'received'
  x.receivedOn = NOW
  x.log.push(L(me(), `All here${x.po ? ` · ${x.po}` : ''}`))
  x.surfaces.forEach((f) => {
    const y = s.rooms[x.jobId]?.find((r) => r.name === f.room)?.surfaces.find((z) => z.name === f.surface)
    if (y && y.state === 'waitmat') { y.state = 'ready'; y.reason = undefined }
  })
  const j = s.jobs[x.jobId]
  if (j?.hold?.shortage === shId) j.hold = undefined
  closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'short:' + shId && t.state !== 'done').map((t) => t.id), `${x.tag} came in`)
  setIssues(s, x.jobId, (iss) => iss.filter((i) => !i.text.includes(x.tag)))
  const crew = (j?.crew || s.bookings.find((b) => b.jobId === x.jobId)?.crew || 'yakov') as PersonKey
  if (x.surfaces.length) newTask(s, { jobId: x.jobId, title: `${x.tag} is on site · back to ${x.surfaces.map((f) => `${f.room} ${f.surface.toLowerCase()}`).join(', ')}`, type: 'Field', owner: crew, for: ['site'], watch: ['owner'], state: 'now', due: 'Tomorrow', tone: 'info', where: x.surfaces.map((f) => `${f.room} · ${f.surface}`).join(' · ') })
}
/** tile came in on a tile: counted on its record, and its problem cleared once it's all here */
function tileIn(s: Store, jobId: string, tag: string, qty: number) {
  const c = s.checks.find((x) => x.jobId === jobId && x.tag === tag)
  if (!c || qty <= 0) return
  c.received = Math.min(c.ordered, c.received + qty)
  if (c.received >= c.ordered) {
    c.note = 'All here'
    setIssues(s, jobId, (iss) => iss.filter((x) => !x.text.includes(tag)))
  }
}
/** every tile on the project is here: the tile's "receive" step is done */
function tileStepIn(s: Store, jobId: string) {
  const all = s.checks.filter((c) => c.jobId === jobId)
  if (!all.length || all.some((c) => c.received < c.ordered)) return
  const r = ((s.stepRecs[jobId] ||= {}).delivered ||= {})
  if (r.done) return
  r.done = NOW
  r.by = me()
  r.note = `All here · checked in ${NOW}`
  if (s.prep[jobId]) s.prep[jobId].tile = 'yes'
}
/** part of a PO came: how many of each line — the rest stays open on the same PO, back on the sender's list */
export function receivePOPart(id: string, counts: number[], said?: string) {
  const p0 = S().pos.find((x) => x.id === id)
  if (!p0) return
  const came = counts.reduce((a, b) => a + (b || 0), 0)
  if (!came) return
  const done = p0.lines.every((l, i) => (l.got || 0) + (counts[i] || 0) >= (l.n ?? 0))
  if (done) return receivePO(id)
  S().commit((s) => {
    const p = s.pos.find((x) => x.id === id)
    if (!p) return
    const parts: string[] = []
    p.lines.forEach((l, i) => {
      const q = Math.max(0, Math.min((l.n ?? 0) - (l.got || 0), counts[i] || 0))
      if (!q) return
      l.got = (l.got || 0) + q
      parts.push(`${l.tag || l.item} ${q}${l.unit ? ` ${l.unit}` : ''}`)
      if (p.kind === 'tile' && l.tag) tileIn(s, p.jobId, l.tag, q)
    })
    const left = p.lines.filter((l) => (l.got || 0) < (l.n ?? 0)).map((l) => `${l.tag || l.item} ${(l.n ?? 0) - (l.got || 0)}${l.unit ? ` ${l.unit}` : ''}`)
    p.late = false
    p.note = `Part came · still to come: ${left.join(', ')}`
    p.log.push(L(me(), `Part came · ${parts.join(', ')} · still to come: ${left.join(', ')}${said ? ` · ${p.supplier}: “${said}”` : ''}`))
    /* the rest is followed up: on the sender's list, back tomorrow */
    const owner = s.tasks.find((t) => t.action?.kind === 'po:' + id)?.owner || matBy(s)
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'po:' + id && t.state !== 'done').map((t) => t.id), 'Part came')
    newTask(s, { jobId: p.jobId, title: `${id} · the rest from ${p.supplier}`, type: 'Materials', owner, for: [s.role], state: 'waiting', waitingOn: p.supplier, followUp: 'Tomorrow', tone: 'warn', where: `${s.jobs[p.jobId]?.name || ''} · still to come: ${left.join(', ')}`, action: { label: 'Check it in', kind: 'po:' + id } })
    addHist(s, p.jobId, { who: me(), kind: 'material', title: `${id} · part came`, detail: `${parts.join(', ')} · still to come: ${left.join(', ')}`, ref: { t: 'po', id } })
  }, `${id} · part came. The rest stays open`, { close: true })
}
export function poNext(id: string) {
  S().commit((s) => {
    const p = s.pos.find((x) => x.id === id)
    if (!p || !billsUs(p)) return
    p.step = Math.min(5, p.step + 1)
    p.note = p.step === 4 ? 'Supplier bill received' : p.step === 5 ? 'Paid' : p.note
    p.log.push(L(me(), p.step === 4 ? 'Supplier bill received. Matched to the PO' : 'Paid'))
  }, 'PO updated')
}
export function followUpPO(id: string, said: string, back: string) {
  S().commit((s) => {
    const p = s.pos.find((x) => x.id === id)
    if (!p) return
    p.log.push(L(me(), `Called ${p.supplier} · “${said}”`))
    p.eta = said
    s.tasks.forEach((t) => {
      if ((id === 'PO-1042' && t.id === 't-trim118') || (id === 'PO-1039' && t.id === 't-thinset')) {
        t.state = 'waiting'
        t.waitingOn = p.supplier
        t.followUp = back
        t.log.push(L(me(), `${p.supplier}: “${said}” · back ${back}`))
      }
    })
    addHist(s, p.jobId, { who: me(), kind: 'material', title: `Followed up ${id} with ${p.supplier}`, detail: `“${said}” · back ${back}` })
  }, `Logged. It comes back ${back}`)
}

/* ================= record what happened ================= */
export function recordEvent(e: { jobId: string; type: string; label: string; kind?: string; where?: string; from?: string; to?: string; waitingOn?: string; back?: string; note?: string }) {
  S().commit((s) => {
    const j = s.jobs[e.jobId]
    const title = `${e.label}${e.kind ? ' · ' + e.kind : ''}`
    addHist(s, e.jobId, { who: me(), kind: e.type === 'change' ? 'change' : e.type === 'question' ? 'question' : e.type === 'delivery' || e.type === 'shortage' ? 'material' : e.type === 'decision' ? 'decision' : e.type === 'payment' ? 'money' : 'field', title, detail: [e.where, e.from && e.to ? `${e.from} → ${e.to}` : '', e.note].filter(Boolean).join(' · ') || undefined, from: e.from, to: e.to })
    if (e.type === 'change') {
      newTask(s, { jobId: e.jobId, title: `Price the change · ${e.where || j.name}`, type: 'Changes', owner: 'estimator', for: ['estimator'], state: 'now', due: 'Wed', tone: 'info', where: e.where, detail: `${e.from || ''} → ${e.to || ''}. The approved scope stays in history.` })
      newTask(s, { jobId: e.jobId, title: `Change requested · ${e.where || ''}`, type: 'Changes', owner: 'ys', for: ['pm', 'owner'], state: 'now', due: 'Today', tone: 'warn', where: e.where, blocks: 'Crew holds until approved', detail: 'Decide: included or extra. If extra, it goes to pricing and approval.' })
    }
    if (e.type === 'question') newTask(s, { jobId: e.jobId, title: e.kind ? `Question · ${e.kind}` : 'Technical question', type: 'Field', owner: me(), for: [s.role], state: 'waiting', waitingOn: e.waitingOn || 'GC', followUp: e.back || 'Tomorrow', tone: 'warn', where: e.where, blocks: e.where ? `${e.where} only` : undefined })
    /* a request from the site: whoever orders our materials gets it over there, and says "Delivered" — the one who asked hears it */
    if (e.type === 'shortage') newTask(s, { jobId: e.jobId, title: `Get to the site · ${e.kind || 'material'}${e.note ? ` · ${e.note}` : ''}`, detail: `${PEOPLE[me()]?.name || 'The site'} asked for it${e.where ? ` · ${e.where}` : ''}`, type: 'Materials', owner: matBy(s), for: matFor(s), by: me(), followers: [me()].filter((p) => p !== matBy(s)), state: 'now', due: 'Today', tone: 'bad', where: e.where })
    if (e.type === 'delivery' && e.kind && !/^All of it/.test(e.kind)) newTask(s, { jobId: e.jobId, title: `Delivery · ${e.kind.toLowerCase()} · ${e.where || 'check it'}`, type: 'Materials', owner: matBy(s), for: matFor(s), state: 'now', due: 'Today', tone: e.kind === 'Part of it' ? 'warn' : 'bad', where: e.where })
    if (e.type === 'call' && e.back) {
      const open = s.tasks.find((t) => t.jobId === e.jobId && t.state !== 'done' && t.type === 'Pricing')
      if (open) {
        open.state = 'waiting'
        open.waitingOn = e.waitingOn || 'Client'
        open.followUp = e.back
        open.log.push(L(me(), `${e.kind} · back ${e.back}`))
      }
    }
  }, 'Recorded. The right people have it')
  S().closeAll()
}

export const STAGE_ORDER: Stage[] = ['setup', 'verification', 'ready', 'scheduled', 'installation', 'punch', 'closeout', 'complete']

/* ================= punch, surfaces, rooms ================= */
export function setPunch(id: string, status: 'open' | 'working' | 'verify' | 'verified') {
  /* one tick is quiet (the tick itself says it) — the last one on the list gets the "all done" */
  const p0 = S().punch.find((x) => x.id === id)
  if (!p0) return
  const same = (x: { id: string; jobId: string; taskId?: string }) => (p0.taskId ? x.taskId === p0.taskId : x.jobId === p0.jobId)
  const rest = S().punch.filter((x) => same(x) && x.id !== id)
  const allChecked = status === 'verified' && rest.every((x) => x.status === 'verified')
  const allDone = status === 'verify' && rest.every((x) => x.status === 'verify' || x.status === 'verified')
  S().commit((s) => {
    const p = s.punch.find((x) => x.id === id)
    if (!p) return
    p.status = status
    /* its to-do is done once every touch-up on it is checked — not with the first one */
    if (status === 'verified' && p.taskId && s.punch.every((x) => x.taskId !== p.taskId || x.status === 'verified')) {
      /* and a to-do with the same words on the project (written twice): the same one, done with it */
      const main = s.tasks.find((t) => t.id === p.taskId)
      closeTasks(s, [p.taskId, ...(main ? s.tasks.filter((t) => t.id !== main.id && t.jobId === main.jobId && t.state !== 'done' && sameWords(t.title, main.title)).map((t) => t.id) : [])], 'Verified')
    }
    /* the crew says it's done — the site manager gets it to check, once per project */
    if (status === 'verify' && !s.tasks.some((t) => t.jobId === p.jobId && t.state !== 'done' && /check/i.test(t.title) && /touch-?up/i.test(t.title))) {
      newTask(s, { jobId: p.jobId, title: `Check the touch-ups at ${s.jobs[p.jobId]?.name || 'the project'}`, type: 'Field', owner: 'yakov', for: ['site'], watch: ['owner'], state: 'now', due: 'Tomorrow', tone: 'info', where: `${(p.owner && PEOPLE[p.owner]?.short) || 'The crew'} marked “${p.text}” done`, action: { label: 'Check them', kind: 'tab:touchups' } })
    }
    addHist(s, p.jobId, { who: me(), kind: 'field', title: `Punch · ${p.text} · ${({ open: 'reopened', working: 'crew working', verify: 'ready to verify', verified: 'verified' } as any)[status]}` })
  }, allChecked ? 'All the touch-ups are checked' : allDone ? 'All done!' : undefined, allChecked || allDone ? { tone: 'done', sub: allDone ? 'The site manager checks them next.' : undefined } : undefined)
}
/** (Dec 8) touch-ups he said are done on his list's page (the link sent on WhatsApp): the office's app picks them up
 *  — once — the same as his Done in the app: What happened says so, and the site manager gets them to check */
export function linkTicked() {
  const s0 = S()
  if (!['owner', 'pm', 'office', 'site'].includes(s0.role)) return
  const ps = s0.punch.filter((p) => p.byLink && p.status === 'verify' && !p.byLinkSeen)
  if (!ps.length) return
  const who = ps[0].byLinkWho || ps[0].owner
  const name = (who && PEOPLE[who]?.short) || 'The crew'
  S().commit((s) => {
    ps.forEach((p0) => {
      const p = s.punch.find((x) => x.id === p0.id)
      if (!p) return
      p.byLinkSeen = true
      const by = (p.byLinkWho && PEOPLE[p.byLinkWho]?.short) || 'The crew'
      if (!s.tasks.some((t) => t.jobId === p.jobId && t.state !== 'done' && /check/i.test(t.title) && /touch-?up/i.test(t.title))) {
        newTask(s, { jobId: p.jobId, title: `Check the touch-ups at ${s.jobs[p.jobId]?.name || 'the project'}`, type: 'Field', owner: 'yakov', for: ['site'], watch: ['owner'], state: 'now', due: 'Tomorrow', tone: 'info', where: `${by} marked “${p.text}” done on his list`, action: { label: 'Check them', kind: 'tab:touchups' } })
      }
      addHist(s, p.jobId, { who: p.byLinkWho || p.owner || me(), kind: 'field', title: `Punch · ${p.text} · ${by} marked it done on his list` })
    })
  }, ps.length === 1 ? `${name} marked a touch-up done` : `${name} marked ${ps.length} touch-ups done`, { sub: ps.length === 1 ? `“${ps[0].text}” · the site manager checks it next.` : 'From his list. The site manager checks them next.', undo: false, tone: 'done' })
}
let linkWatching = false
/** (Dec 8) watch for touch-ups ticked on an installer's page: when the app opens, and whenever the touch-ups change */
export function watchLinkTicks() {
  if (linkWatching) return
  linkWatching = true
  let t: ReturnType<typeof setTimeout> | null = setTimeout(() => { t = null; linkTicked() }, 4000)
  useStore.subscribe((st, prev) => { if (st.punch !== prev.punch && !t) t = setTimeout(() => { t = null; linkTicked() }, 1200) })
}
/** every touch-up still open on a list, checked in one tap (the site manager saw them all) — their to-do closes with
 *  them, the same as ticking the last one */
export function checkAllPunch(ids: string[]) {
  const open = S().punch.filter((x) => ids.includes(x.id) && x.status !== 'verified')
  if (!open.length) return
  S().commit((s) => {
    const lists = new Set<string>()
    s.punch.forEach((p) => { if (ids.includes(p.id) && p.status !== 'verified') { p.status = 'verified'; if (p.taskId) lists.add(p.taskId) } })
    lists.forEach((tid) => {
      if (!s.punch.every((x) => x.taskId !== tid || x.status === 'verified')) return
      const main = s.tasks.find((t) => t.id === tid)
      closeTasks(s, [tid, ...(main ? s.tasks.filter((t) => t.id !== main.id && t.jobId === main.jobId && t.state !== 'done' && sameWords(t.title, main.title)).map((t) => t.id) : [])], 'Verified')
    })
    /* and the to-do to check them, if the crew's "done" made one */
    const jobId = open[0].jobId
    if (s.punch.every((x) => x.jobId !== jobId || x.status === 'verified')) closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.state !== 'done' && /^check the touch-?ups/i.test(t.title)).map((t) => t.id), 'Verified')
    addHist(s, jobId, { who: me(), kind: 'field', title: `${open.length} touch-up${open.length === 1 ? '' : 's'} checked` })
  }, open.length === 1 ? 'Checked' : `All ${open.length} checked`, { tone: 'done' })
}
/** who does a touch-up — picked right on its line (or not decided yet). Its to-do follows: once every touch-up on it
 *  has someone, "Pick who does the touch-ups" becomes the crew's ("Check the touch-ups when Leo is done", for whoever
 *  checks them) or that person's ("Fix the touch-ups") */
export function setPunchOwner(id: string | string[], who?: PersonKey) {
  const ids = Array.isArray(id) ? id : [id]
  const p0 = S().punch.find((x) => ids.includes(x.id) && x.owner !== who)
  if (!p0) return
  S().commit((s) => {
    s.punch.forEach((x) => { if (ids.includes(x.id)) x.owner = who })
    if (p0.taskId) touchTaskWho(s, p0.taskId, p0.jobId)
  }, who ? `${PEOPLE[who]?.short || 'They'} has it` : 'Not decided yet')
}
/** (Dec 8) who looks after a project's touch-ups — books the return visit, checks them — picked in their window (it was
 *  always the admin for the booking, and nobody could hand it on). It lands on their Today: the to-do that carries them
 *  goes to them (one carries them all, the ones no to-do had joining it); none: a to-do of their own carries them */
export function setTouchWho(jobId: string, who: PersonKey) {
  const j0 = S().jobs[jobId]
  if (!j0) return
  S().commit((s) => {
    const j = s.jobs[jobId]
    if (!j) return
    j.touchWho = who
    const role = s.team.find((m) => m.key === who)?.role as Role | undefined
    const open = s.punch.filter((p) => p.jobId === jobId && p.status !== 'verified')
    const live = (id?: string) => !!id && s.tasks.some((t) => t.id === id && t.state !== 'done')
    const carry = s.tasks.filter((t) => t.state !== 'done' && open.some((p) => p.taskId === t.id) && !PEOPLE[t.owner as PersonKey]?.crew)
    const said = `Gave the touch-ups to ${PEOPLE[who]?.short || 'someone'}`
    carry.forEach((t) => {
      if (t.owner === who) return
      t.owner = who
      if (role && !t.for.includes(role)) t.for = [...t.for, role]
      ;(t.log ||= []).push({ date: NOW, time: clockNow(), who: me(), text: said })
    })
    const loose = open.filter((p) => !live(p.taskId))
    if (loose.length) {
      const host = carry.length === 1 ? carry[0] : carry.length ? undefined : newTask(s, {
        jobId, title: `Touch-ups at ${j.name}`, type: 'Field', owner: who, for: role ? [role] : ['site'], state: 'now', due: 'Today', tone: 'warn',
        where: `${loose.length} item${loose.length > 1 ? 's' : ''}`, action: { label: 'Open the list', kind: 'tab:touchups' },
        log: [{ date: NOW, time: clockNow(), who: me(), text: said }],
      } as any)
      if (host) loose.forEach((p) => { p.taskId = host.id })
    }
    addHist(s, jobId, { who: me(), kind: 'schedule', title: `Touch-ups · ${PEOPLE[who]?.name || who} looks after them`, detail: 'Books the return visit and checks them' })
  }, `${PEOPLE[who]?.short || 'They'} has the touch-ups`)
}
/** the to-do about a project's touch-ups, once who does them changed: all one installer's — the site manager checks
 *  them when he's done; all one person's — theirs to fix */
function touchTaskWho(s: Store, taskId: string, jobId: string) {
  const t = s.tasks.find((x) => x.id === taskId && x.state !== 'done')
  if (!t) return
  const items = s.punch.filter((x) => x.taskId === t.id && x.status !== 'verified')
  const owners = Array.from(new Set(items.map((x) => x.owner)))
  if (owners.some((o) => !o)) return
  const one = owners.length === 1 ? owners[0] as PersonKey : undefined
  const crewDoes = !!one && !!PEOPLE[one]?.crew
  const picking = /^pick who does the touch-?ups/i.test(t.title)
  if (!picking && !/^check the touch-?ups when /i.test(t.title)) return
  if (crewDoes) {
    t.title = `Check the touch-ups when ${PEOPLE[one!].short} is done`
    if (picking) { const job = s.jobs[jobId]; const site = (job?.site || 'yakov') as PersonKey; t.owner = site; t.for = ['site'] }
    t.where = `${items.length} item${items.length === 1 ? '' : 's'} · ${PEOPLE[one!].name}’s crew`
  } else if (picking && one) {
    t.title = 'Fix the touch-ups'
    t.owner = one
  }
  ;(t.log ||= []).push({ date: NOW, who: me(), text: one ? `${PEOPLE[one]?.short || 'Someone'} does the touch-ups` : 'Touch-ups split between people' })
}
/** (Dec 8) touch-ups from a few projects to one person at once — a repair man brought in for some houses, or Philip
 *  for what's left on three jobs: each project's Latest says so, and each project's to-do about its touch-ups says who
 *  does them now. Only what's still to fix (not what's fixed and waiting to be checked) */
export function handTouchups(ids: string[], who: PersonKey) {
  const picked = S().punch.filter((x) => ids.includes(x.id) && (x.status === 'open' || x.status === 'working'))
  const items = picked.filter((x) => x.owner !== who)
  const name = PEOPLE[who]?.short || 'Someone'
  /* all of them his already: nothing changes */
  if (!items.length) { if (picked.length) showPop({ title: `Already ${name}’s`, sub: 'Send him the list: he says when each will be done.' }); return }
  const mine = new Set(items.map((x) => x.id))
  const jobs = Array.from(new Set(items.map((x) => x.jobId)))
  S().commit((s) => {
    s.punch.forEach((x) => { if (mine.has(x.id)) x.owner = who })
    jobs.forEach((jobId) => {
      const here = items.filter((x) => x.jobId === jobId)
      addHist(s, jobId, { who: me(), kind: 'field', title: `${here.length === 1 ? 'A touch-up' : `${here.length} touch-ups`} given to ${PEOPLE[who]?.name || name}`, detail: here.map((x) => x.text).join(' · ') })
      Array.from(new Set(here.map((x) => x.taskId).filter(Boolean) as string[])).forEach((tid) => touchTaskWho(s, tid, jobId))
    })
  }, `${picked.length} given to ${name}`, { sub: `Send ${name} the list: he says when each will be done.` })
}
export function addPunch(jobId: string, text: string, where: string) {
  S().commit((s) => {
    s.punch.push({ id: 'pu' + Date.now(), jobId, text, where, owner: s.jobs[jobId]?.crew || 'ys', status: 'open' })
    addHist(s, jobId, { who: me(), kind: 'field', title: `Punch item added · ${text}`, detail: where })
  }, 'Punch item added')
}
export function confirmSurface(jobId: string, room: string, surf: string) {
  S().commit((s) => {
    const sf = s.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((x) => x.name === surf)
    if (!sf) return
    if (sf.state === 'unknown') {
      sf.state = 'ready'
      sf.reason = undefined
    }
    sf.decided = [...(sf.decided || []), `Verified on site · ${PEOPLE[me()].name}, ${NOW}`]
    addHist(s, jobId, { who: me(), kind: 'field', title: `Confirmed on site · ${room} · ${surf}` })
  }, `${room} · ${surf} confirmed`)
}
export function buildRooms(jobId: string, rooms: { name: string; surfaces: string[] }[]) {
  S().commit((s) => {
    s.rooms[jobId] = rooms.map((r) => ({ name: r.name, pct: 0, surfaces: r.surfaces.map((n) => ({ name: n, tile: '', state: 'notstarted' as const })) }))
    const j = s.jobs[jobId]
    setIssues(s, jobId, (iss) => iss.filter((i) => !/setup not started/i.test(i.text)))
    j.next = { text: 'Enter the tile paperwork and check quantities', owner: 'office', due: 'Wed' }
    addHist(s, jobId, { who: me(), kind: 'setup', title: `Rooms built · ${rooms.length} rooms, ${rooms.reduce((n, r) => n + r.surfaces.length, 0)} surfaces` })
  }, `${rooms.length} rooms built from the finish schedule`)
  S().close()
}

/** one more room on a project — the estimate missed it, or the paperwork has it */
export function addRoom(jobId: string, name: string, surfaces: string[]) {
  const n = name.trim()
  if (!n) return
  S().commit((s) => {
    const rooms = (s.rooms[jobId] ||= [])
    if (rooms.some((r) => r.name.toLowerCase() === n.toLowerCase())) return
    rooms.push({ name: n, pct: 0, surfaces: surfaces.map((x) => ({ name: x, tile: '', state: 'notstarted' as const })) })
    addHist(s, jobId, { who: me(), kind: 'setup', title: `Room added · ${n}`, detail: surfaces.join(', ') })
  }, `${n} added`, { sub: 'Put in the square feet so the materials and the bills follow.' })
}
/** one more wall or floor in a room */
export function addSurface(jobId: string, room: string, name: string, sf?: number) {
  const n = name.trim()
  if (!n) return
  S().commit((s) => {
    const r = s.rooms[jobId]?.find((x) => x.name === room)
    if (!r || r.surfaces.some((x) => x.name.toLowerCase() === n.toLowerCase())) return
    r.surfaces.push({ name: n, tile: '', state: 'notstarted', ...(sf ? { sf } : {}) })
    addHist(s, jobId, { who: me(), kind: 'setup', title: `${room} · ${n.toLowerCase()} added`, detail: sf ? `${sf} SF` : undefined })
  }, `${room} · ${n} added`)
}

/* ================= the designer meeting and the height check ================= */
export function logMeeting(taskId: string, o: { when: string; time: string; where: string; with: string }) {
  S().commit((s) => {
    const t = s.tasks.find((x) => x.id === taskId)
    if (!t) return
    t.state = 'waiting'
    t.waitingOn = o.with
    t.followUp = o.when
    t.title = `Meeting with the ${o.with.toLowerCase()} · ${o.when} ${o.time}`
    t.log.push(L(me(), `Meeting set · ${o.when} ${o.time} · ${o.where}`))
    const j = s.jobs[t.jobId]
    s.prep[t.jobId] = { ...(s.prep[t.jobId] || {}), meeting: { text: `${o.with === 'Designer' ? 'Design meeting' : `Meeting with the ${o.with.toLowerCase()}`}`, day: o.when, time: o.time }, nextStep: `Meet the ${o.with.toLowerCase()} · ${o.when} ${o.time}` }
    j.next = { text: `Meet the ${o.with.toLowerCase()} · ${o.when} ${o.time}`, owner: 'ys', due: o.when }
    setIssues(s, t.jobId, (iss) => iss.map((i) => (/designer/i.test(i.text) ? { tone: 'warn', text: `Master bath layout · meeting ${o.when} ${o.time}` } : i)))
    addHist(s, t.jobId, { who: me(), kind: 'decision', title: `Meeting set with the ${o.with.toLowerCase()} · ${o.when} ${o.time}`, detail: o.where })
  }, `Meeting set. It comes back to you ${o.when === 'Tomorrow' ? 'tomorrow' : 'on ' + o.when}`)
  S().close()
}

export function recordHeights(jobId: string, taskId: string | undefined, heights: { room: string; surface: string; height: string }[]) {
  S().commit((s) => {
    heights.forEach((h) => {
      const sf = s.rooms[jobId]?.find((r) => r.name === h.room)?.surfaces.find((x) => x.name === h.surface)
      if (!sf) return
      sf.height = h.height
      if (sf.state === 'unknown') {
        sf.state = 'ready'
        sf.reason = undefined
      }
      sf.decided = [...(sf.decided || []), `Height ${h.height}. Measured on site, ${NOW}`]
    })
    if (taskId) closeTasks(s, [taskId], 'Heights recorded')
    const j = s.jobs[jobId]
    setIssues(s, jobId, (iss) => iss.filter((i) => !/height/i.test(i.text)))
    if (/height/i.test(j.next.text)) j.next = { text: j.crew ? 'Pre-start checks' : 'Assign a crew · walls released', owner: 'ys', due: 'This week' }
    const r = s.ready.find((x) => x.jobId === jobId)
    if (r) {
      r.areas = Array.from(new Set([...r.areas, ...heights.map((h) => h.room)]))
      r.warn = r.warn && /height|wall tile/i.test(r.warn) ? undefined : r.warn
    }
    addHist(s, jobId, { who: me(), kind: 'field', title: `Wall heights measured on site · ${heights.length} surfaces`, detail: heights.map((h) => `${h.room} ${h.surface.toLowerCase()}: ${h.height}`).join(' · ') })
  }, 'Heights saved. The walls are released to the crew')
  S().close()
}

/* ================= a change asked on site: one click starts everything ================= */
export function nextCO(s: { money: MoneyItem[] }, jobId: string) {
  const n = s.money
    .filter((m) => m.jobId === jobId && m.kind === 'change')
    .map((m) => Number((m.title.match(/CO-(\d+)/) || [])[1] || 0))
  return 'CO-' + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0')
}
export interface SiteChangeInput {
  jobId: string; room: string; surface: string
  label: string; from: string; to: string
  by: string; note?: string
  /** change in tiled area (+ more, − less) */
  sfDelta: number
  /** tile to order for it, before waste */
  tileTag: string; tileSF: number
  ipoQty: string; ipoAmount: number
  doIPO: boolean; doTile: boolean
  /** decided at the design meeting, when the scope is confirmed */
  meeting?: boolean
}
export function siteChange(o: SiteChangeInput) {
  const co = nextCO(S(), o.jobId)
  S().commit((s) => {
    const j = s.jobs[o.jobId]
    const sf = s.rooms[o.jobId]?.find((r) => r.name === o.room)?.surfaces.find((x) => x.name === o.surface)
    const id = 'co-' + co.toLowerCase() + '-' + o.jobId
    const estimate = Math.max(450, Math.round((Math.abs(o.sfDelta) * 68 + o.tileSF * 6) / 10) * 10)
    s.money.unshift({
      id, jobId: o.jobId, kind: 'change', title: `${co} · ${o.room} ${o.surface.toLowerCase()} · ${o.label.toLowerCase()} ${o.to.toLowerCase()}`,
      amount: null, step: -1, state: 'upcoming', due: 'Being priced', note: `${o.label}: ${o.from} → ${o.to}. ${o.meeting ? 'Decided at the design meeting' : 'Asked on site'} by the ${o.by.toLowerCase()}. Billable the moment the approval is recorded.`,
      log: [L(me(), `${o.meeting ? 'Decided at the design meeting' : 'Asked on site'} by the ${o.by.toLowerCase()}${o.note ? ' · ' + o.note : ''}`)],
      meta: { room: o.room, surface: o.surface, label: o.label, from: o.from, to: o.to, sfDelta: o.sfDelta, tileTag: o.tileTag, tileSF: o.tileSF, ipoQty: o.ipoQty, ipoAmount: o.ipoAmount, doTile: o.doTile, doIPO: o.doIPO, by: o.by, estimate, ...(o.meeting ? { meeting: true } : {}) },
    })
    if (sf) {
      sf.pending = { co, label: o.label, from: o.from, to: o.to }
      sf.state = 'hold'
      sf.reason = `${co} · ${o.label.toLowerCase()} ${o.from} → ${o.to}. Hold until approved`
    }
    newTask(s, { jobId: o.jobId, title: `Price ${co} · ${o.room} ${o.surface.toLowerCase()}`, type: 'Changes', owner: 'estimator', for: ['estimator'], watch: ['owner', 'pm'], state: 'now', due: 'Today', dueTone: 'warn', tone: 'info', where: `${o.label}: ${o.from} → ${o.to}`, detail: `${o.sfDelta ? `About ${o.sfDelta > 0 ? '+' : ''}${o.sfDelta} SF. ` : ''}Both scopes and the photos are attached. Send it to the GC from here.`, action: { label: 'Price it', kind: 'co:' + id } })
    if (o.doIPO) {
      let ipo = s.ipos.find((p) => p.jobId === o.jobId && !p.extra)
      if (!ipo && j?.crew) {
        ipo = { id: 'IPO-' + o.jobId.toUpperCase(), jobId: o.jobId, crew: j.crew, status: 'Accepted', date: NOW, lines: [], changes: [], log: [] }
        s.ipos.push(ipo)
      }
      if (ipo) {
        ipo.changes.push({ co, text: `${o.room} ${o.surface.toLowerCase()} · ${o.label.toLowerCase()} ${o.from} → ${o.to}`, qty: o.ipoQty, amount: o.ipoAmount, status: 'pending' })
        ipo.log.push(L(me(), `${co} drafted · goes to ${PEOPLE[ipo.crew].name} when approved`))
      }
    }
    if (o.doTile && o.tileSF > 0) {
      const c = s.checks.find((x) => x.jobId === o.jobId && x.tag === o.tileTag)
      if (c) c.note = `If ${co} is approved: +${Math.ceil(o.tileSF * (1 + c.wastePct / 100))} SF with waste`
    }
    setIssues(s, o.jobId, (iss) => [...iss, { tone: 'warn', text: `${co} waiting on pricing and approval · ${o.room}` }])
    addHist(s, o.jobId, { who: me(), kind: 'change', title: `${co} ${o.meeting ? 'from the design meeting' : 'asked on site'} · ${o.room} ${o.surface.toLowerCase()}`, from: o.from, to: o.to, detail: `Asked by the ${o.by.toLowerCase()}. ${o.meeting ? 'That surface waits' : 'The crew holds that surface'}; the price, the installer’s PO and the tile wait for approval.` })
    s.notices.unshift({ id: 'nco' + Date.now(), jobId: o.jobId, text: `${co} ${o.meeting ? 'from the design meeting' : 'asked on site'} · ${j?.name} · ${o.room}`, by: me(), when: 'Just now', kind: 'change', unread: true, open: { t: 'job', id: o.jobId, tab: 'money' } })
  }, `${co} started. Estimator, crew hold, installer PO and tile are all lined up`, o.meeting ? { sub: 'The estimator prices it, then it goes to the client for the OK. The tile and the installer’s PO follow.' } : undefined)
  return co
}
export function sendCO(id: string, amount: number) {
  S().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m || !m.meta) return
    m.amount = amount
    m.meta.sent = true
    m.due = 'Waiting on GC approval'
    m.log.push(L(me(), `Priced at ${fmtMoney(amount)} · sent to the GC`))
    const co = m.title.split(' · ')[0]
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'co:' + id && t.owner === 'estimator').map((t) => t.id), 'Priced and sent')
    newTask(s, { jobId: m.jobId, title: `${co} waiting on the GC`, type: 'Changes', owner: 'ys', for: ['owner', 'pm'], watch: ['estimator', 'accounting', 'site'], state: 'waiting', waitingOn: 'GC', followUp: 'Wed', tone: 'warn', blocks: `${m.meta.room} ${m.meta.surface.toLowerCase()}`, where: `${m.meta.room} · ${m.meta.surface}`, detail: `${m.meta.label}: ${m.meta.from} → ${m.meta.to}. Priced at ${fmtMoney(amount)}.`, action: { label: 'Record approval', kind: 'co:' + id } })
    setIssues(s, m.jobId, (iss) => iss.map((i) => (i.text.startsWith(co) ? { ...i, text: `${co} waiting on GC approval` } : i)))
    addHist(s, m.jobId, { who: me(), kind: 'change', title: `${co} priced and sent to the GC · ${fmtMoney(amount)}` })
  }, 'Sent to the GC. It comes back Wednesday by itself')
}
export function approveChange(id: string, o: { by: string; how: string }) {
  S().commit((s) => {
    const m = s.money.find((x) => x.id === id)
    if (!m || !m.meta) return
    const co = m.title.split(' · ')[0]
    const x = m.meta
    const amount = m.amount || x.estimate || 0
    m.amount = amount
    m.step = 0
    m.state = 'todo'
    m.due = 'Approved today'
    m.action = 'Add to next bill'
    m.note = `Approved by ${o.by} (${o.how.toLowerCase()}). Bills with the next progress bill.`
    m.log.push(L(me(), `Approved by ${o.by} · ${o.how.toLowerCase()}`))
    const sf = s.rooms[m.jobId]?.find((r) => r.name === x.room)?.surfaces.find((y) => y.name === x.surface)
    if (sf) {
      if (x.label === 'Height') sf.height = x.to
      if (x.label === 'Tile') sf.tile = x.tileTag
      if (x.label === 'Layout') sf.layout = x.to
      if (sf.sf && x.sfDelta) {
        const done = (sf.sf * surfacePct(sf)) / 100
        sf.sf = Math.max(1, sf.sf + x.sfDelta)
        sf.pct = Math.min(100, Math.round((done / sf.sf) * 100))
      } else if (sf.state === 'done' && x.sfDelta > 0) sf.pct = 60
      sf.state = (sf.pct || 0) >= 100 ? 'done' : 'ready'
      sf.pending = undefined
      sf.reason = undefined
      sf.decided = [...(sf.decided || []), `${x.label}: ${x.to} · ${co} approved by ${o.by}`]
    }
    recalc(s, m.jobId)
    const ipo = s.ipos.find((p) => p.jobId === m.jobId && !p.extra)
    const ch = ipo?.changes.find((c) => c.co === co)
    if (ipo && ch) {
      ch.status = 'sent'
      ipo.log.push(L(me(), `${co} change sent to ${PEOPLE[ipo.crew].name} · ${ch.qty}`))
      newTask(s, { jobId: m.jobId, title: `${PEOPLE[ipo.crew].name} to accept the PO change · ${co}`, type: 'Changes', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: PEOPLE[ipo.crew].name, followUp: 'Tomorrow', tone: 'info', where: `${ipo.id} · ${ch.qty}`, action: { label: 'Mark accepted', kind: `ipo:${ipo.id}:${co}` } })
    }
    let tileLine = ''
    let gcTile = true
    if (x.doTile && x.tileSF > 0) {
      const t = tileOf(m.jobId, x.tileTag)
      const c = s.checks.find((y) => y.jobId === m.jobId && y.tag === x.tileTag)
      const need = Math.ceil(x.tileSF * (1 + (c?.wastePct || 12) / 100))
      if (c) {
        c.measured += x.tileSF
        c.note = `${co} added ${need} SF with waste · ${t?.suppliedBy === 'GC' || c.suppliedBy === 'GC' ? 'GC asked to order it' : 'order placed'}`
      }
      tileLine = `${need} SF more ${x.tileTag}`
      gcTile = !t || t.suppliedBy === 'GC' || c?.suppliedBy === 'GC' || c?.suppliedBy === 'Owner'
      if (gcTile) {
        newTask(s, { jobId: m.jobId, title: `GC to order ${tileLine} for ${co}`, type: 'Materials', owner: 'office', for: ['office'], watch: ['materials'], state: 'waiting', waitingOn: 'GC', followUp: 'Wed', tone: 'warn', blocks: `${x.room} ${x.surface.toLowerCase()}`, where: `${x.room} · ${x.surface}` })
      } else {
        newTask(s, { jobId: m.jobId, title: `Order ${tileLine} for ${co}`, type: 'Materials', owner: matBy(s), for: matFor(s), watch: ['pm'], state: 'now', due: 'Today', dueTone: 'warn', tone: 'warn', blocks: `${x.room} ${x.surface.toLowerCase()}`, where: `${x.room} · ${x.surface}` })
      }
    }
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'co:' + id).map((t) => t.id), 'Approved')
    setIssues(s, m.jobId, (iss) => iss.filter((i) => !i.text.startsWith(co)).concat(tileLine ? [{ tone: 'warn', text: gcTile ? `GC to order ${tileLine} (${co})` : `${tileLine} to order (${co})` }] : []))
    newTask(s, { jobId: m.jobId, title: `Bill ${co} · ${x.room} ${x.surface.toLowerCase()}`, type: 'Money', owner: 'accounting', for: ['accounting'], state: 'now', due: 'With the next bill', tone: 'info', where: fmtMoney(amount), action: { label: 'Add to next bill', kind: 'money:' + id } })
    if (o.how === 'Verbal') newTask(s, { jobId: m.jobId, title: `Get ${co} approval in writing`, type: 'Changes', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: 'GC', followUp: 'Wed', tone: 'warn', where: 'Verbal approval on file' })
    addHist(s, m.jobId, { who: me(), kind: 'change', title: `${co} approved by ${o.by} (${o.how.toLowerCase()})`, from: x.from, to: x.to, detail: `Billable · crew instruction changed${ch ? ' · installer PO change sent' : ''}${tileLine ? ' · ' + tileLine + ' requested' : ''}` })
    s.notices.unshift({ id: 'nca' + Date.now(), jobId: m.jobId, text: `${co} approved · crew instruction changed`, by: me(), when: 'Just now', kind: 'change', unread: true, open: { t: 'money', id: m.id } })
  }, 'Approved. Billing, the crew, the installer PO and the tile are updated')
  S().close()
}
export function acceptIPOChange(ipoId: string, co: string, taskId?: string) {
  S().commit((s) => {
    const ipo = s.ipos.find((p) => p.id === ipoId)
    const ch = ipo?.changes.find((c) => c.co === co)
    if (!ipo || !ch) return
    ch.status = 'accepted'
    ipo.log.push(L(ipo.crew, `Accepted ${co} · ${ch.qty}`))
    if (taskId) closeTasks(s, [taskId], 'Accepted')
    addHist(s, ipo.jobId, { who: ipo.crew, kind: 'change', title: `${PEOPLE[ipo.crew].name} accepted the PO change · ${co}`, detail: `${ch.text} · ${ch.qty}` })
  }, `${co} accepted. The installer PO is up to date`)
  void import('./qbpo').then((m) => m.pushIPO(ipoId))
  S().close()
}

/* ================= before the start: the "Coming up" board ================= */
/** what we pay the crew, built from the takeoff (sample rates: floors $15/SF, walls $18/SF) */
export function sendIPO(jobId: string) {
  const s0 = S()
  const j0 = s0.jobs[jobId]
  const crew = (j0?.crew || s0.bookings.find((b) => b.jobId === jobId)?.crew) as PersonKey | undefined
  if (!j0 || !crew) return
  S().commit((s) => {
    const rooms = s.rooms[jobId] || []
    const isFloor = (tag: string) => rooms.some((r) => r.surfaces.some((x) => hasTile(x, tag) && /floor|base|hearth/i.test(x.name))) && !rooms.some((r) => r.surfaces.some((x) => hasTile(x, tag) && /wall|splash|shower w|tub/i.test(x.name)))
    const lines = s.checks
      .filter((c) => c.jobId === jobId && c.unit === 'SF')
      .map((c) => {
        const floor = isFloor(c.tag)
        return { item: `${floor ? 'Floor' : 'Wall'} tile · ${tileOf(jobId, c.tag)?.name || c.tag}, set and grout`, qty: `about ${c.measured} SF`, amount: c.measured * (floor ? 15 : 18) }
      })
    if (!lines.length) lines.push({ item: 'Install per the rooms and surfaces', qty: 'per scope', amount: Math.round(((s.jobs[jobId].contract || 40000) * 0.3) / 10) * 10 })
    const id = /^\d/.test(jobId) ? 'IPO-' + jobId.toUpperCase() : 'IPO-' + (201 + s.ipos.length)
    s.ipos = s.ipos.filter((p) => p.id !== id)
    s.ipos.push({ id, jobId, crew, status: 'Sent', date: NOW, lines, changes: [], log: [L(me(), `Sent to ${PEOPLE[crew].name}`)] })
    newTask(s, { jobId, title: `${PEOPLE[crew].name} to accept the installer PO · ${s.jobs[jobId].name}`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: PEOPLE[crew].name, followUp: 'Tomorrow', tone: 'info', where: id, action: { label: 'Mark accepted', kind: 'ipoaccept:' + id } })
    addHist(s, jobId, { who: me(), kind: 'schedule', title: `Installer PO ${id} sent to ${PEOPLE[crew].name}`, detail: lines.map((l) => `${l.item} · ${l.qty}`).join(' · ') })
  }, `Installer PO sent to ${PEOPLE[crew].name}. It comes back when he accepts`)
  const sent = S().ipos.find((p) => p.jobId === jobId && p.crew === crew && p.status === 'Sent')
  if (REAL.cloud && sent) { const id = sent.id; void import('./posend').then((m) => m.deliverIPO(id)) }
}
export function acceptIPO(ipoId: string, taskId?: string) {
  const ipo0 = S().ipos.find((p) => p.id === ipoId)
  if (!ipo0) return
  S().commit((s) => {
    const ipo = s.ipos.find((p) => p.id === ipoId)!
    ipo.status = 'Accepted'
    ipo.date = NOW
    ipo.log.push(L(ipo.crew, 'Accepted'))
    /* every to-do waiting on his yes is done — "Alex to accept PO-1047" too */
    closeTasks(s, [...(taskId ? [taskId] : []), ...s.tasks.filter((t) => t.state !== 'done' && (t.action?.kind === 'ipoaccept:' + ipoId || t.action?.kind === 'ipo:' + ipoId)).map((t) => t.id)], 'Accepted')
    addHist(s, ipo.jobId, { who: ipo.crew, kind: 'schedule', title: `${PEOPLE[ipo.crew].name} accepted installer PO ${ipoId}` })
  }, `${PEOPLE[ipo0.crew].name} accepted the installer PO`)
  S().close()
}
/** the walkthrough with the crew before the start */
export function setWalk(jobId: string, o: { when: string; time: string; with: string; where: string }) {
  S().commit((s) => {
    const j = s.jobs[jobId]
    s.prep[jobId] = { ...(s.prep[jobId] || {}), walk: { state: 'set', when: `${o.when} ${o.time}`, with: o.with }, meeting: { text: `Installer meeting · ${o.with}`, day: o.when, time: o.time } }
    closeTasks(s, s.tasks.filter((t) => t.action?.kind === 'walk-done:' + jobId).map((t) => t.id), 'Rescheduled')
    newTask(s, { jobId, title: `Walkthrough at ${j.name} with ${o.with} · ${o.when} ${o.time}`, type: 'Field', owner: 'ys', for: ['owner', 'pm', 'site'], state: 'waiting', waitingOn: o.with, followUp: o.when, tone: 'info', where: o.where, action: { label: 'Mark done', kind: 'walk-done:' + jobId } })
    addHist(s, jobId, { who: me(), kind: 'schedule', title: `Walkthrough set with ${o.with} · ${o.when} ${o.time}`, detail: o.where })
  }, `Walkthrough set. It comes back ${o.when === 'Tomorrow' ? 'tomorrow' : 'on ' + o.when}`)
  S().close()
}
export function walkDone(jobId: string, taskId?: string) {
  S().commit((s) => {
    const w = s.prep[jobId]?.walk
    s.prep[jobId] = { ...(s.prep[jobId] || {}), walk: { state: 'done', when: w?.when, with: w?.with } }
    closeTasks(s, taskId ? [taskId] : s.tasks.filter((t) => t.action?.kind === 'walk-done:' + jobId).map((t) => t.id), 'Walked it')
    addHist(s, jobId, { who: me(), kind: 'field', title: `Walked the project with ${w?.with || 'the crew'}` })
  }, 'Walkthrough done')
  if (S().modals.some((m) => m.t === 'task')) S().close()
}
export function gcConfirmed(taskId: string) {
  const t0 = S().tasks.find((x) => x.id === taskId)
  if (!t0) return
  S().commit((s) => {
    closeTasks(s, [taskId], 'GC confirmed the start')
    addHist(s, t0.jobId, { who: me(), kind: 'schedule', title: 'GC confirmed the start date' })
  }, 'The GC confirmed the start')
  if (S().modals.some((m) => m.t === 'task')) S().close()
}

/* ================= notes ================= */
export function addNote(jobId: string, text: string) {
  S().commit((s) => {
    s.notes[jobId] = [{ id: 'note' + Date.now(), who: me(), date: 'Just now', text }, ...(s.notes[jobId] || [])]
  }, 'Note added')
}

/* ================= the game plan (Coming up) ================= */
const PLAN_LABEL: Record<string, string> = { target: 'Start / timing', meeting: 'Next meeting', installer: 'Installer', confirmed: 'Installer confirmed', paperwork: 'Latest tile paperwork', po: 'PO made', material: 'Material ordered', deposit: 'Deposit request', nextStep: 'Next step', notes: 'Notes' }
const showVal = (k: string, v: any) =>
  k === 'installer' ? (v && v !== 'tbd' ? PEOPLE[v as PersonKey].name : 'TBD') : k === 'meeting' ? [v?.text, v?.day, v?.time].filter(Boolean).join(' · ') : v === 'yes' ? 'Yes' : v === 'no' ? 'No' : v === 'na' ? 'N/A' : v === 'qty' ? 'Sent to update QTY' : String(v || '')
/** change one answer on the game plan — it's logged on the project like everything else */
export function setPlan(jobId: string, patch: Record<string, any>) {
  const [k, v] = Object.entries(patch)[0]
  S().commit((s) => {
    s.prep[jobId] = { ...(s.prep[jobId] || {}), ...patch }
    /* a next meeting with a day and a time goes on the calendar too — one place for every meeting */
    if (k === 'meeting') {
      const date = isoOfDay(v?.day)
      const start = parseTime(v?.time)
      const ev = s.events.find((e) => e.jobId === jobId && e.plan)
      if (date && start != null) {
        if (ev) Object.assign(ev, { title: v.text, date, start })
        else s.events.push({ id: 'ev-' + jobId + Date.now().toString(36), jobId, kind: /walk/i.test(v.text) ? 'walkthrough' : 'meeting', title: v.text, date, start, dur: 60, people: [me()], plan: true })
      } else if (ev) s.events = s.events.filter((e) => e !== ev)
    }
    if (k === 'nextStep' && s.jobs[jobId] && v) s.jobs[jobId].next = { ...s.jobs[jobId].next, text: v }
    addHist(s, jobId, { who: me(), kind: 'setup', title: `${PLAN_LABEL[k] || k}: ${showVal(k, v)}` })
  }, `${PLAN_LABEL[k] || k} · ${showVal(k, v)}`)
}
/** the project starts: it moves down to In progress, the crew is on the schedule, and the daily updates begin */
export function startProject(jobId: string) {
  const s0 = S()
  const j0 = s0.jobs[jobId]
  if (!j0) return
  /* (Dec 3) the installer, wherever he was picked: on the plan, on his booking, on the project — the same one the
     Start button saw. Start used to do nothing when he was only on the booking */
  const picked = s0.prep[jobId]?.installer
  const crew = (picked && picked !== 'tbd' ? picked : undefined) || (s0.bookings.find((b) => b.jobId === jobId && b.label !== 'Return visit')?.crew as PersonKey | undefined) || j0.crew
  /* nobody picked yet: Start opens the booking — pick him there, then it starts */
  if (!crew) { s0.open({ t: 'book', jobId }); return }
  S().commit((s) => {
    startJob(s, jobId, crew, workday(TODAY))
    addHist(s, jobId, { who: me(), kind: 'schedule', title: `Started · ${PEOPLE[crew].name} is on site`, detail: 'Moved to In progress on the game plan' })
  }, `${j0.name} started`, { sub: 'It’s In progress. The daily update shows up on the site manager’s Today from now on.', to: [{ who: crew as PersonKey, what: 'On site' }, { who: 'yakov', what: 'Daily update every day' }] })
}
/** (Dec 15) a project starting, its crew on it from that day: booked on the schedule, In progress, the daily updates
 *  begin, its scheduling to-dos done. Start, and the crew list sending a crew to one that's getting ready, both do this */
export function startJob(s: Store, jobId: string, crew: PersonKey, startIso: string) {
  const j = s.jobs[jobId]
  if (!j) return
  const end = addBusinessDays(startIso, 5)
  const on = startIso > TODAY ? labelFromIso(startIso) : NOW
  const b = s.bookings.find((x) => x.jobId === jobId && x.label !== 'Return visit')
  if (!b) s.bookings.push({ id: 'bk' + Date.now() + jobId, crew, jobId, start: startIso, end, label: (s.ready.find((r) => r.jobId === jobId)?.areas || []).slice(0, 2).join(' · ') || 'Starting areas', workers: j.workers || 2, status: 'on' })
  else {
    if (b.start > startIso) b.start = startIso
    if (b.end < end) b.end = end
    b.crew = crew
    b.status = 'on'
  }
  s.ready = s.ready.filter((r) => r.jobId !== jobId)
  j.stage = 'installation'
  j.crew = crew
  j.workers = j.workers || 2
  j.pct = j.pct ?? 0
  j.stageDates = { ...(j.stageDates || {}), scheduled: j.stageDates?.scheduled || on, installation: on }
  j.keyDate = { label: 'Started', value: on }
  j.next = { text: 'Daily updates', owner: 'ys', due: 'Every day' }
  s.prep[jobId] = { ...(s.prep[jobId] || {}), installer: crew, started: on, target: `Started ${on}`, confirmed: 'yes' }
  closeTasks(s, s.tasks.filter((t) => t.jobId === jobId && t.type === 'Schedule' && t.state !== 'done').map((t) => t.id), 'Started')
}
