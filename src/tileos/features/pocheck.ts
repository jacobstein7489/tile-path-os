/* (Dec 26, 21:00, Jacob: "I want to create a PO, but I want David to review it first… someone could review it to make
 * modifications, something very easy") An installer's PO, looked over before it goes. David gets it on WhatsApp and by
 * email, on a page of his own (lib/pocheck.server; no sign-in): he changes what he wants and sends it on to the installer
 * (it goes right then, even with nobody in Tile OS), or back with a note. What he did comes back onto the PO here. */
import { useStore, meOf, addHist, newTask, closeTasks, clockNow, NOW, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import type { IPO, IPOLine } from '@/tileos/data/field'
import { soldOf } from './poratio'
import { putOn } from './flows2'
import { sendPage } from './wachat'
import { emailWork } from './mailout'

const S = () => useStore.getState()
const sum = (ls: IPOLine[]) => ls.reduce((n, l) => n + (l.amount || 0), 0)
export type Checker = { name: string; key?: PersonKey; phone?: string; email?: string }
/** who looks them over: the one picked, else David (Jacob's own words); his number from the team, else as typed here */
export function checkerOf(s: Pick<Store, 'rules' | 'team'>): Checker {
  const r = s.rules.poCheck || {}
  const name = r.name || 'David'
  const m = r.key ? s.team.find((x) => x.key === r.key) : s.team.find((x) => x.role !== 'crew' && x.status !== 'off' && [x.first, `${x.first} ${x.last || ''}`.trim()].some((n) => (n || '').toLowerCase() === name.toLowerCase()))
  return { name: m?.first || name, key: m?.key, phone: r.phone || m?.phone, email: r.email || m?.email }
}
/** the next one goes to him first */
export const checkOn = (s: Pick<Store, 'rules'>) => !!s.rules.poCheck?.on
export const setCheck = (o: Partial<NonNullable<Store['rules']['poCheck']>>) => S().commit((s) => { s.rules.poCheck = { ...(s.rules.poCheck || {}), ...o } }, undefined, { undo: false })
/** he has it now */
export const withHim = (p: IPO) => !!p.check && p.check.ok === undefined && (p.status === 'Draft' || !!p.check.lines)
/** he sent it back, and it's still to fix */
export const sentBack = (p: IPO) => p.check?.ok === false && (p.status === 'Draft' || !!p.check.lines)
const waiting = (s: Store, id: string) => s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === 'ipo:' + id).map((t) => t.id)

/** to him: a draft — or, with lines, a change to the PO the installer has already (it stays as it is till he sends it on) */
export function sendToCheck(ipoId: string, lines?: IPOLine[], /** the estimates the change adds */ ests?: string[]) {
  const s0 = S(), p0 = s0.ipos.find((x) => x.id === ipoId)
  if (!p0) return
  const c = checkerOf(s0), me = meOf(s0.role), to = PEOPLE[p0.crew].short
  s0.commit((s) => {
    const p = s.ipos.find((x) => x.id === ipoId)!
    const sold = soldOf(s, p.jobId, p.ests && [...p.ests, ...(ests || [])]).sold
    p.check = { who: c.name, ...(c.key ? { key: c.key } : {}), at: new Date().toISOString(), from: PEOPLE[me]?.short || 'the office', ...(sold ? { sold } : {}), ...(lines ? { lines, ...(ests ? { ests } : {}) } : {}) }
    p.log.push({ date: NOW, time: clockNow(), who: me, text: `Sent to ${c.name} to check` })
    closeTasks(s, waiting(s, p.id), `With ${c.name}`)
    newTask(s, { jobId: p.jobId, title: `${c.name} to check ${to}’s PO · ${s.jobs[p.jobId]?.name}`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: c.name, followUp: 'Tomorrow', tone: 'info', where: p.id, action: { label: 'Open PO', kind: 'ipo:' + p.id } })
    addHist(s, p.jobId, { who: me, kind: 'schedule', title: `${p.id} sent to ${c.name} to check · ${fmtMoney(sum(lines || p.lines))}`, ref: { t: 'ipo', id: p.id } })
  }, `Sent to ${c.name}`, { close: true, sub: `He checks it, changes what he wants, and it goes to ${to}.` })
  void deliverCheck(ipoId)
}
/** the real app: on WhatsApp and by email, with his page */
export async function deliverCheck(ipoId: string): Promise<void> {
  const s = S(), p = s.ipos.find((x) => x.id === ipoId)
  if (!p?.check || !REAL.cloud) return
  const c = checkerOf(s), to = PEOPLE[p.crew].short, job = s.jobs[p.jobId]?.name || 'a job', lines = p.check.lines || p.lines
  const link = REAL.poPage ? await REAL.poPage(p.id) : null
  const did: string[] = [], bad: string[] = []
  let later = false
  if (link && c.phone) {
    const r = await sendPage({ phone: c.phone, name: c.name, project: job, text: `Hi ${c.name}, here is ${to}’s PO for ${job}, ${fmtMoney(sum(lines))} (${p.id}). Change what you want and send it to him, or send it back: ${link}`, form: 'check', link })
    later = !!r.later
    if (r.ok) did.push('WhatsApp'); else bad.push(`WhatsApp: ${r.why}`)
  } else if (!c.phone) bad.push('no phone number')
  if (link && c.email) { if (await emailWork({ to: [c.email], subject: `PO to check · ${job} · ${to} · ${fmtMoney(sum(lines))}`, first: c.name, say: `Here is ${to}’s PO for ${job}. Open it to change what you want and send it to him, or send it back.`, link, button: 'Check the PO', jobId: p.jobId, lines })) did.push('email'); else bad.push('email didn’t go') }
  S().commit((st) => { const x = st.ipos.find((y) => y.id === ipoId); if (x?.check) { x.check.missed = did.length ? undefined : bad.join(', ') || 'not sent'; x.log.push({ date: NOW, time: clockNow(), who: 'system', text: did.length ? `${c.name} has it by ${did.join(' and ')}${later ? '. On WhatsApp it opens once he replies' : ''}` : `It didn’t reach ${c.name}: ${bad.join(', ')}` }) } }, undefined, { undo: false })
  if (!did.length) showPop({ title: `It didn’t reach ${c.name}`, sub: `${bad.join('. ')}. Add his number on the PO, then send it again.`, tone: 'warn' })
}

/** what he did, when the office's app is open: sent on (the server gave it to the installer already): the rest here, its
 *  to-do, the project's history, QuickBooks. Back: a to-do with his note. Each one once (the same ids whichever app) */
export function takeChecks() {
  const s0 = S()
  if (!['owner', 'pm', 'office'].includes(s0.role)) return
  for (const p0 of s0.ipos.filter((p) => p.check && p.check.ok !== undefined && !p.check.done)) {
    const c = p0.check!, to = PEOPLE[p0.crew], key = `poc-${p0.id}-${Date.parse(c.said || '') || 0}`
    s0.commit((s) => {
      const p = s.ipos.find((x) => x.id === p0.id)
      if (!p?.check || p.check.done) return
      p.check.done = true
      if (c.ok && c.ests && p.ests) p.ests = Array.from(new Set([...p.ests, ...c.ests]))
      closeTasks(s, waiting(s, p.id), c.ok ? 'Checked' : 'Sent back')
      const more = (c.changed || []).join('. ')
      if (c.ok) {
        putOn(s, p)
        closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === 'pomore:' + p.jobId).map((t) => t.id), 'On his PO')
        if (p.status === 'Sent' && !s.tasks.some((t) => t.id === key)) newTask(s, { id: key, jobId: p.jobId, title: `${to.name} to accept ${p.id} · ${s.jobs[p.jobId]?.name}`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: to.name, followUp: 'Tomorrow', tone: 'info', where: p.id, action: { label: 'Open PO', kind: 'ipo:' + p.id } })
        addHist(s, p.jobId, { who: (c.key || 'system') as PersonKey, kind: 'schedule', title: `${c.who} sent ${p.id} to ${to.name} · ${fmtMoney(sum(p.lines))}`, detail: more || undefined, ref: { t: 'ipo', id: p.id } })
      } else {
        if (!s.tasks.some((t) => t.id === key)) newTask(s, { id: key, jobId: p.jobId, title: `Fix ${to.short}’s PO · ${s.jobs[p.jobId]?.name}. ${c.who} sent it back`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'now', due: 'Today', tone: 'warn', where: c.note || more || p.id, action: { label: 'Open PO', kind: 'ipo:' + p.id } })
        addHist(s, p.jobId, { who: (c.key || 'system') as PersonKey, kind: 'schedule', title: `${c.who} sent back ${p.id}`, detail: [c.note, more].filter(Boolean).join('. ') || undefined, ref: { t: 'ipo', id: p.id } })
      }
    }, undefined, { undo: false })
    if (c.ok) void import('./qbpo').then((m) => m.pushIPO(p0.id))
  }
}
