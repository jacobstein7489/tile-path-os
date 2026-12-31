/* (Dec 26, 21:00, Jacob: "what if I want to send a PO to a few people? And I'll see who accepts it. And obviously should go
 * with their pricing… Because I don't want to send it and then I'm going to be screwed") One job put to a few installers,
 * each with his own prices: can you do it? Each answers on his own page (lib/pocheck.server): yes, no, or his price. A yes
 * gives him nothing: nobody has the job until the office gives it to one of them. That one gets his PO, the others are
 * told it's taken. */
import { useStore, meOf, addHist, newTask, closeTasks, NOW, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import type { Ask, IPOLine } from '@/tileos/data/field'
import { askOf, TO_SEND } from './postand'
import { phoneOf } from './ordered'
import { bookInstaller } from './flows2'
import { NOT_LIVE, pagesReady, sendToCheck } from './pocheck'
import { sendPage, sendFromOffice, canWrite } from './wachat'
import { emailWork, emailText, installerEmails } from './mailout'
import { askGoes } from './pomail'
import { askOwn, handNow, type OwnMsg } from './ownwa'
import { sumOf } from '@/lib/poline'

const S = () => useStore.getState()
const sum: (ls: IPOLine[]) => number = sumOf
const names = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`)
const taskOf = (s: Store, askId: string) => s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === 'poask:' + askId).map((t) => t.id)

/** ask them (or a few more, when it's open already) */
export function askInstallers(jobId: string, picks: { crew: PersonKey; lines: IPOLine[] }[], ests?: string[]) {
  const s0 = S(), job = s0.jobs[jobId], open = askOf(s0, jobId, ests)
  const fresh = picks.filter((x) => x.lines.length && !open?.list.some((o) => o.crew === x.crew))
  if (!job || !fresh.length) return
  const id = open?.id || `ask-${Date.now().toString(36)}`, me = meOf(s0.role), who = names(fresh.map((x) => PEOPLE[x.crew].short))
  s0.commit((s) => {
    const a = s.asks.find((x) => x.id === id)
    if (a) a.list.push(...fresh); else s.asks.push({ id, ...(ests?.length ? { ests } : {}), jobId, date: NOW, at: new Date().toISOString(), by: me, list: fresh })
    if (!taskOf(s, id).length) newTask(s, { jobId, title: `Who can do ${job.name}? Pick one`, type: 'Schedule', owner: 'ys', for: ['owner', 'pm'], state: 'waiting', waitingOn: 'The installers', followUp: 'Tomorrow', tone: 'info', where: who, action: { label: 'See who can', kind: 'poask:' + id } })
    addHist(s, jobId, { who: me, kind: 'schedule', title: `Asked ${who} if they can do it`, detail: fresh.map((x) => `${PEOPLE[x.crew].short} ${fmtMoney(sum(x.lines))}`).join(', ') })
  }, `Asked ${who}`, { close: true, sub: 'Nobody has the job until you give it.' })
  void deliverAsk(id, fresh.map((x) => x.crew))
}
/** the real app: each his own page, on WhatsApp and by email */
export async function deliverAsk(id: string, crews: PersonKey[]): Promise<void> {
  if (!REAL.cloud) return
  if (!(await pagesReady())) { S().commit((st) => { st.asks.find((x) => x.id === id)?.list.forEach((o) => { if (crews.includes(o.crew)) o.missed = NOT_LIVE }) }, undefined, { undo: false }); return }
  const missed: string[] = [], own: OwnMsg[] = []
  for (const crew of crews) {
    const s = S(), a = s.asks.find((x) => x.id === id), one = a?.list.find((o) => o.crew === crew)
    if (!a || !one) continue
    const first = PEOPLE[crew].short, job = s.jobs[a.jobId]?.name || 'a job', phone = phoneOf(s, crew), mails = installerEmails(s, crew)
    const link = REAL.poPage ? await REAL.poPage(id, crew) : null, goes = link ? askGoes(s, { jobId: a.jobId, crew, lines: one.lines }, link) : null
    const did: string[] = [], bad: string[] = []
    if (link && phone) {
      const r = await sendPage({ phone, name: PEOPLE[crew].name, project: job, ...goes!, link, jobId: a.jobId })
      if (r.ok) did.push('WhatsApp'); else if (r.own) own.push({ name: first, phone, text: goes!.text, mark: { t: 'ask', id, crew } }); else bad.push(`WhatsApp: ${r.why}`)
    } else if (!phone) bad.push('no phone number')
    if (link && mails.length && (await emailWork(mails, goes!.mail))) did.push('email')
    const mine = own.some((x) => x.name === first), why = did.length ? undefined : mine ? TO_SEND : bad.join(', ') || 'no way to reach him'
    if (why && !mine) missed.push(`${first}: ${why}`)
    S().commit((st) => { const o = st.asks.find((x) => x.id === id)?.list.find((x) => x.crew === crew); if (o) o.missed = why }, undefined, { undo: false })
  }
  askOwn(own)
  if (missed.length) showPop({ title: missed.length === 1 ? 'One didn’t get it' : `${missed.length} didn’t get it`, sub: `${missed.join('. ')}. Add his number on his page, then ask him again.`, tone: 'warn' })
}

/** the job is his: his PO goes to him now, or to whoever checks it first. The others hear once it's out */
export function giveJob(askId: string, crew: PersonKey, lines: IPOLine[], o: { check?: boolean } = {}) {
  const a = S().asks.find((x) => x.id === askId)
  if (!a) return
  const id = bookInstaller(a.jobId, crew, { send: !o.check, lines, instead: a.po, quiet: o.check, ests: a.ests })
  if (!id) return
  S().commit((s) => { const x = s.asks.find((y) => y.id === askId); if (x) x.po = id }, undefined, { undo: false })
  if (o.check) sendToCheck(id)
  tellOthers(true)
}
/** nobody gets it: the question is closed */
export function closeAsk(askId: string) {
  S().commit((s) => { const a = s.asks.find((x) => x.id === askId); if (!a) return; a.given = 'none'; a.told = true; closeTasks(s, taskOf(s, a.id), 'Closed') }, 'Closed. Nobody got it', { undo: true, close: true })
}
/** his PO is out: the job is his, and the ones who didn't get it hear it's taken (not the ones who said no). now: he just gave it, so
 *  their WhatsApps are his to send right here (Dec 30, by hand). Else nothing pops up: by email, and their page says it's taken */
export function tellOthers(now?: boolean) {
  const s0 = S()
  if (!['owner', 'pm', 'office'].includes(s0.role)) return
  for (const a of (s0.asks || []).filter((x) => x.po && !x.told)) {
    const p = s0.ipos.find((x) => x.id === a.po && (x.status === 'Sent' || x.status === 'Accepted'))
    if (!p) continue
    s0.commit((s) => { const x = s.asks.find((y) => y.id === a.id); if (x) { x.given = p.crew; x.told = true } closeTasks(s, taskOf(s, a.id), `${PEOPLE[p.crew].short} got it`) }, undefined, { undo: false })
    if (REAL.cloud) void tell(a, p.crew, now)
  }
}
async function tell(a: Ask, got: PersonKey, now?: boolean) {
  const job = S().jobs[a.jobId]?.name || 'The job', own: OwnMsg[] = []
  for (const o of a.list.filter((x) => x.crew !== got && x.answer?.say !== 'no' && !x.missed)) {
    const s = S(), first = PEOPLE[o.crew].short, phone = phoneOf(s, o.crew), mails = installerEmails(s, o.crew)
    const words = `Hi ${first}, ${job} is taken.${o.answer ? ' Thank you for answering.' : ''} We’ll ask you again for the next one.`
    if (phone && now && handNow()) own.push({ name: first, phone, text: words })
    else if (phone && canWrite(s, phone)) await sendFromOffice(phone, words)
    else if (mails.length) await emailText({ to: mails.join(', '), subject: `${job} is taken`, text: words })
  }
  askOwn(own)
}
