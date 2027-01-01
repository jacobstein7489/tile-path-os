/* (Dec 26, 21:00, Jacob: "I want to create a PO, but I want David to review it first… someone could review it to make
 * modifications, something very easy") An installer's PO, looked over before it goes. David gets it on WhatsApp and by
 * email, on a page of his own (lib/pocheck.server; no sign-in): he changes what he wants and approves it, or sends it back
 * with a note. What he did comes back onto the PO here, and approved it goes on to the installer: his email by itself, his
 * WhatsApp with one press (Dec 30: lib/wahand). */
import { useStore, meOf, addHist, newTask, closeTasks, clockNow, NOW, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { popDone, showPop } from '@/tileos/lib/pop'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import type { IPO, IPOCheck, IPOLine } from '@/tileos/data/field'
import { ipoTotal, LABOR_LINE, soldOf } from './poratio'
import { livePOs, putOn } from './flows2'
import { phoneOf } from './ordered'
import { floorsOn, poFromEstimates, sameWork } from './poest'
import { besideOf, keyed } from './podraft'
import { qbEstimatesKept } from './qbscope'
import { sendPage } from './wachat'
import { briefWords, sumOf } from '@/lib/poline'
import { emailWork } from './mailout'
import { checkGoes } from './pomail'
import { askOwn, wasOpened, type OwnMsg } from './ownwa'
import { byHand } from '@/lib/wahand'

const S = () => useStore.getState()
const sum: (ls: IPOLine[]) => number = sumOf
export type Checker = { name: string; key?: PersonKey; phone?: string; email?: string }
/** who looks them over: the one picked, else David (Jacob's own words); his number from the team, else as typed here.
 *  (Dec 29, 10:37, Jacob: "no, not there") someone put in to try it out, himself, before the window showed what goes out, was
 *  kept: his own PO had nobody to send it to. That one is let go of, it's David's again. Picked from now on: it stays */
const keptOf = (r: Store['rules']['poCheck']): NonNullable<Store['rules']['poCheck']> => (r && (r.picked || !r.name || /^david\b/i.test(r.name)) ? r : {})
export function checkerOf(s: Pick<Store, 'rules' | 'team'>): Checker {
  const r = keptOf(s.rules.poCheck)
  const name = r.name || 'David'
  const m = r.key ? s.team.find((x) => x.key === r.key) : s.team.find((x) => x.role !== 'crew' && x.status !== 'off' && [x.first, `${x.first} ${x.last || ''}`.trim()].some((n) => (n || '').toLowerCase() === name.toLowerCase()))
  return { name: m?.first || name, key: m?.key, phone: r.phone || m?.phone, email: r.email || m?.email }
}
/** his name on "Send to David": it's always there */
export const looksItOver = (s: Pick<Store, 'rules' | 'team'>) => checkerOf(s).name
export const setCheck = (o: Partial<NonNullable<Store['rules']['poCheck']>>) => S().commit((s) => { s.rules.poCheck = { ...keptOf(s.rules.poCheck), ...('name' in o ? { picked: true } : {}), ...o } }, undefined, { undo: false })
/** what happens once he approves it: by itself, or (Dec 30, WhatsApp goes by hand: lib/wahand) it's sent on from here */
export const sendsOn = (s: Pick<Store, 'rules' | 'team'>, crew: PersonKey) => byHand(s.rules) && !(s.rules.poWay?.noWa && !s.rules.poWay.noMail) && !!phoneOf(s, crew)
export const thenWords = (s: Pick<Store, 'rules' | 'team'>, crew: PersonKey) => (sendsOn(s, crew) ? `you send it to ${PEOPLE[crew].short}` : `it goes to ${PEOPLE[crew].short} by itself`)
/** he has it now */
export const withHim = (p: IPO) => !!p.check && p.check.ok === undefined && (p.status === 'Draft' || !!p.check.lines)
/** he sent it back, and it's still to fix */
export const sentBack = (p: IPO) => p.check?.ok === false && (p.status === 'Draft' || !!p.check.lines)
const waiting = (s: Store, id: string) => s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === 'ipo:' + id).map((t) => t.id)

/** (Dec 29, 10:34, Jacob: "once he gets it, he should see the same thing that I do, right?") what his page shows beside the pay:
 *  what the customer pays, line by line, how much of it may go to installers, and whoever else has a PO on the job */
export function checkFacts(s: Store, o: { jobId: string; lines: IPOLine[]; ests?: string[]; /** this very PO */ id?: string }): Pick<IPOCheck, 'sold' | 'est' | 'limit' | 'also'> {
  const { sold } = soldOf(s, o.jobId, o.ests)
  if (!sold) return {}
  const b = besideOf(poFromEstimates(s, o.jobId, () => 0, undefined, o.ests), sold)
  const lines = b ? keyed(o.lines).map((l, i) => Math.round(b.of(l, i) || 0)) : []
  const rooms = Object.fromEntries(Array.from(new Set(o.lines.map((l) => (l.room || '').trim().toLowerCase()))).map((r) => [r, b ? Math.round(b.room(r)) : 0] as const).filter(([, n]) => n > 0))
  const others = livePOs(s, o.jobId).filter((p) => p.id !== o.id && sameWork(p.ests, o.ests)), more = others.reduce((n, p) => n + ipoTotal(p), 0)
  return {
    sold, limit: s.rules.laborPct || LABOR_LINE,
    ...(lines.some((n) => n > 0) || Object.keys(rooms).length ? { est: { lines, ...(Object.keys(rooms).length ? { rooms } : {}) } } : {}),
    ...(more ? { also: { sum: more, who: others.map((p) => PEOPLE[p.crew].short).join(' and ') } } : {}),
  }
}
/** one that was with him before his page showed all that: it's put with it, once, so the link he has opens the same */
async function fillChecks() {
  const old = (s: Store) => s.ipos.filter((p) => withHim(p) && !!p.check!.sold && !p.check!.limit)
  if (!old(S()).length || !(await qbEstimatesKept())) return
  S().commit((s) => { old(s).forEach((p) => { p.check = { ...p.check!, ...checkFacts(s, { jobId: p.jobId, lines: p.check!.lines || p.lines, ests: p.ests && [...p.ests, ...(p.check!.ests || [])], id: p.id }) } }) }, undefined, { undo: false })
}

/** (Dec 29, 17:18) one made before its lines knew their floors: it has them when it goes out, so the page in the link is floor by floor */
export function keepFloors(ipoId: string) {
  const on = (s: Store, p: IPO) => ({ lines: floorsOn(s, p, p.lines), check: p.check?.lines ? floorsOn(s, { jobId: p.jobId, ests: p.ests && [...p.ests, ...(p.check.ests || [])] }, p.check.lines) : undefined })
  const s0 = S(), p0 = s0.ipos.find((x) => x.id === ipoId), was = p0 && on(s0, p0)
  if (!p0 || !was || (was.lines === p0.lines && was.check === p0.check?.lines)) return
  s0.commit((s) => { const p = s.ipos.find((x) => x.id === ipoId); if (!p) return; p.lines = was.lines; if (was.check && p.check) p.check.lines = was.check }, undefined, { undo: false })
}

/** to him: a draft — or, with lines, a change to the PO the installer has already (it stays as it is till he sends it on) */
export function sendToCheck(ipoId: string, lines?: IPOLine[], /** the estimates the change adds */ ests?: string[]) {
  const s0 = S(), p0 = s0.ipos.find((x) => x.id === ipoId)
  if (!p0) return
  const c = checkerOf(s0), me = meOf(s0.role), to = PEOPLE[p0.crew].short
  s0.commit((s) => {
    const p = s.ipos.find((x) => x.id === ipoId)!
    p.check = { who: c.name, ...(c.key ? { key: c.key } : {}), at: new Date().toISOString(), from: PEOPLE[me]?.short || 'the office', ...checkFacts(s, { jobId: p.jobId, lines: lines || p.lines, ests: p.ests && [...p.ests, ...(ests || [])], id: p.id }), ...(lines ? { lines, ...(ests ? { ests } : {}) } : {}) }
    p.log.push({ date: NOW, time: clockNow(), who: me, text: `Sent to ${c.name} to approve` })
    closeTasks(s, waiting(s, p.id), `With ${c.name}`)
    newTask(s, { jobId: p.jobId, title: `${c.name} to approve ${to}’s PO · ${s.jobs[p.jobId]?.name}`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: c.name, followUp: 'Tomorrow', tone: 'info', where: p.id, action: { label: 'Open PO', kind: 'ipo:' + p.id } })
    addHist(s, p.jobId, { who: me, kind: 'schedule', title: `${p.id} sent to ${c.name} to approve · ${fmtMoney(sum(lines || p.lines))}`, ref: { t: 'ipo', id: p.id } })
  }, `${REAL.cloud ? 'Sending it' : 'Sent'} to ${c.name}`, { close: true, going: !!REAL.cloud, sub: `Once he approves it, ${thenWords(s0, p0.crew)}.` })
  keepFloors(ipoId)
  void deliverCheck(ipoId)
}
/** (Dec 28, 19:19, Jacob: "it says check the PO, opens up a 404 message") the links go to the published site. The page they
 *  open isn't on it yet (it wasn't published since): nothing goes out, and it's said what to do. Asked before every send */
/** (Dec 31) a button whose link isn't here: why, and what to do */
export async function noLink() { if (await pagesReady()) showPop({ title: 'The link isn’t ready', sub: 'Try it again in a minute.', tone: 'warn' }) }
export async function pagesReady(): Promise<boolean> {
  if (!REAL.pagesLive || (await REAL.pagesLive())) return true
  showPop({ title: 'Not sent yet. Publish Tile OS first', sub: 'The page in the link isn’t on your published site yet. In Lovable press Publish, then Publish changes. Then send it again.', tone: 'warn' })
  return false
}
export const NOT_LIVE = 'Tile OS has to be published first'
/** the real app: on WhatsApp and by email, with his page */
export async function deliverCheck(ipoId: string): Promise<void> {
  const s = S(), p = s.ipos.find((x) => x.id === ipoId), here = wasOpened({ t: 'check', id: ipoId })
  if (!p?.check || !REAL.cloud) return
  const c = checkerOf(s), job = s.jobs[p.jobId]?.name || 'a job', lines = p.check.lines || p.lines
  const way = s.rules.poCheck || {}, wa = !way.noWa || !!way.noMail, mail = !way.noMail || !!way.noWa
  if (!(await pagesReady())) { S().commit((st) => { const x = st.ipos.find((y) => y.id === ipoId); if (x?.check) { x.check.missed = NOT_LIVE; x.log.push({ date: NOW, time: clockNow(), who: 'system', text: `Not sent to ${c.name}. ${NOT_LIVE}` }) } }, undefined, { undo: false }); return }
  const link = REAL.poPage ? await REAL.poPage(p.id) : null, goes = link ? checkGoes(s, { id: p.id, jobId: p.jobId, crew: p.crew, lines, who: c.name }, link) : null
  const did: string[] = [], bad: string[] = []
  let own = false
  if (link && wa && c.phone) {
    const r: { ok: boolean; own?: boolean; why?: string } = here ? { ok: true } : await sendPage({ phone: c.phone, name: c.name, project: job, ...goes!, link, jobId: p.jobId })
    own = !!r.own
    if (r.ok) did.push('WhatsApp'); else bad.push(`WhatsApp: ${r.why}`)
  } else if (wa && !c.phone) bad.push('no phone number')
  if (link && mail && c.email) { if (await emailWork([c.email], goes!.mail)) did.push('email'); else bad.push('the email didn’t go') } else if (mail && !wa && !c.email) bad.push('no email')
  S().commit((st) => { const x = st.ipos.find((y) => y.id === ipoId); if (x?.check) { x.check.by = did.length ? did : undefined; x.check.missed = did.length || own ? undefined : bad.join(', ') || 'not sent'; if (own) x.check.own = true; else delete x.check.own; if (did.length || !own) x.log.push({ date: NOW, time: clockNow(), who: 'system', text: did.length ? `Sent to ${c.name} by ${did.join(' and ')}` : `It didn’t reach ${c.name}: ${bad.join(', ')}` }) } }, undefined, { undo: false })
  if (own) askOwn([{ name: c.name, phone: c.phone!, text: goes!.text, mark: { t: 'check', id: p.id } }])
  else if (did.length) popDone({ title: `Sent to ${c.name} by ${did.join(' and ')}`, sub: `Once he approves it, ${thenWords(s, p.crew)}.` })
  else showPop({ title: `It didn’t reach ${c.name}`, sub: `${bad.join('. ')}. Add his number or his email on the PO, then send it again.`, tone: 'warn' })
}

/** (Dec 30) what whoever approves it gets, its link in it, for a button that opens his chat (features/ownwa SendButton) */
export async function checkMsg(p: { id: string; jobId: string; crew: PersonKey; lines: IPOLine[] }, num?: string): Promise<OwnMsg | null> {
  const s = S(), c = checkerOf(s), phone = num || c.phone
  if (!phone || !REAL.poPage || (REAL.pagesLive && !(await REAL.pagesLive()))) return null
  const link = await REAL.poPage(p.id)
  return link ? { name: c.name, phone, text: checkGoes(s, { ...p, who: c.name }, link).text, mark: { t: 'check', id: p.id, jobId: p.jobId, crew: p.crew } } : null
}
/** (Dec 29, 13:07, Jacob: "David said he didn't get a PO") the way that can't get stuck: Jacob's own WhatsApp */
export async function checkFromMine(ipoId: string): Promise<void> {
  const s = S(), p = s.ipos.find((x) => x.id === ipoId), c = checkerOf(s)
  if (!p?.check) return
  if (!c.phone) { showPop({ title: `No number for ${c.name}`, sub: 'Press More, Change it, then Send, and put it in there. It’s saved for next time.', tone: 'warn' }); return }
  if (!(await pagesReady())) return
  keepFloors(ipoId)
  const link = REAL.poPage ? await REAL.poPage(p.id) : `https://cobblestone.lovable.app/p/c.${p.id}`
  if (link) askOwn([{ name: c.name, phone: c.phone, text: checkGoes(s, { id: p.id, jobId: p.jobId, crew: p.crew, lines: p.check.lines || p.lines, who: c.name }, link).text, mark: { t: 'check', id: p.id } }])
}
/** what he did, when the office's app is open: sent on (the server gave it to the installer already): the rest here, its
 *  to-do, the project's history, QuickBooks. Back: a to-do with his note. Each one once (the same ids whichever app) */
export function takeChecks() {
  const s0 = S()
  if (!['owner', 'pm', 'office'].includes(s0.role)) return
  void fillChecks()
  for (const p0 of s0.ipos.filter((p) => p.check && p.check.ok !== undefined && !p.check.done)) {
    const c = p0.check!, to = PEOPLE[p0.crew], key = `poc-${p0.id}-${Date.parse(c.said || '') || 0}`
    s0.commit((s) => {
      const p = s.ipos.find((x) => x.id === p0.id)
      if (!p?.check || p.check.done) return
      p.check.done = true
      if (c.ok && c.ests && p.ests) p.ests = Array.from(new Set([...p.ests, ...c.ests]))
      closeTasks(s, waiting(s, p.id), c.ok ? 'Approved' : 'Sent back')
      const more = briefWords(c.changed, p.lines)
      if (c.ok) {
        putOn(s, p)
        closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === 'pomore:' + p.jobId).map((t) => t.id), 'On his PO')
        if (p.status === 'Sent' && !s.tasks.some((t) => t.id === key)) newTask(s, { id: key, jobId: p.jobId, title: `${to.name} to accept ${p.id} · ${s.jobs[p.jobId]?.name}`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: to.name, followUp: 'Tomorrow', tone: 'info', where: p.id, action: { label: 'Open PO', kind: 'ipo:' + p.id } })
        addHist(s, p.jobId, { who: (c.key || 'system') as PersonKey, kind: 'schedule', title: `${c.who} ${p.own && !p.mine && !p.by?.length ? `approved ${p.id}` : `sent ${p.id} to ${to.name}`} · ${fmtMoney(sum(p.lines))}`, detail: more || undefined, ref: { t: 'ipo', id: p.id } })
      } else {
        if (!s.tasks.some((t) => t.id === key)) newTask(s, { id: key, jobId: p.jobId, title: `Fix ${to.short}’s PO · ${s.jobs[p.jobId]?.name}. ${c.who} sent it back`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'now', due: 'Today', tone: 'warn', where: c.note || more || p.id, action: { label: 'Open PO', kind: 'ipo:' + p.id } })
        addHist(s, p.jobId, { who: (c.key || 'system') as PersonKey, kind: 'schedule', title: `${c.who} sent back ${p.id}`, detail: [c.note, more].filter(Boolean).join('. ') || undefined, ref: { t: 'ipo', id: p.id } })
      }
    }, undefined, { undo: false })
    if (c.ok) void import('./qbpo').then((m) => m.pushIPO(p0.id))
  }
}
