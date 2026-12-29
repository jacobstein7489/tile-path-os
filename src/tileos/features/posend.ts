/* (Dec 25, Jacob: "How do we send it? What's their options once they get it?") an installer's PO goes to him by itself
 * once it's reviewed and sent: on WhatsApp (from the office's number) and by email, each with the link to his own page
 * — the work, his pay, Accept, or no with why. His answer comes back onto the PO here. */
import { useStore, meOf } from '@/tileos/store'
import { tell } from './qbnews'
import { REAL } from '@/tileos/lib/save'
import { NOW } from '@/tileos/lib/today'
import { showPop } from '@/tileos/lib/pop'
import { PEOPLE } from '@/tileos/data/model'
import { mailLive, emailIPO, installerEmails } from './mailout'
import { sendPage } from './wachat'
import { NOT_LIVE, pagesReady, takeChecks } from './pocheck'
import { tellOthers } from './poask'
import { phoneOf } from './mytasks'
import { answerIPO } from './flows2'

/** the words on WhatsApp */
export const poWords = (first: string, job: string, id: string, rev: number, link: string) =>
  `Hi ${first}, here is ${rev > 1 ? `revision ${rev} of your PO` : 'your PO'} for ${job} (${id}). Open it to see the work and your pay, and tap Accept, or tell us why not: ${link}`

export async function deliverIPO(ipoId: string): Promise<void> {
  const s = useStore.getState()
  const p = s.ipos.find((x) => x.id === ipoId)
  if (!p || !REAL.cloud) return
  const first = PEOPLE[p.crew]?.short || 'there'
  const job = s.jobs[p.jobId]?.name || 'your job'
  /* (Dec 28) WhatsApp, email, or both: as picked when one's sent. Never neither */
  const way = s.rules.poWay || {}, wa = !way.noWa || !!way.noMail, mail = !way.noMail || !!way.noWa
  if (!(await pagesReady())) { useStore.setState((st: any) => { const x = st.ipos.find((y: any) => y.id === ipoId); if (x) { x.missed = NOT_LIVE; x.log.push({ date: NOW, who: 'system', text: `Not sent to ${first}. ${NOT_LIVE}` }) } }); return }
  const link = REAL.poLink ? await REAL.poLink(p.id, p.crew) : null
  const phone = phoneOf(s, { kind: 'person', key: p.crew } as Parameters<typeof phoneOf>[1])
  const did: string[] = []
  const bad: string[] = []
  let later = false
  if (link && wa && phone) {
    /* more than a day since he wrote: the approved message with his PO on its button (else he's asked to reply first) */
    const r = await sendPage({ phone, name: PEOPLE[p.crew]?.name || first, project: job, text: poWords(first, job, p.id, p.rev || 1, link), form: 'po', link })
    later = !!r.later
    if (r.ok) did.push('WhatsApp')
    else bad.push(`WhatsApp: ${r.why}`)
  } else if (wa && !phone) bad.push('no phone number')
  if (mail && mailLive() && installerEmails(s, p.crew).length) { if (await emailIPO(p.id, { quietOk: true, link: link || undefined })) did.push('email') }
  else if (mail && !installerEmails(s, p.crew).length) bad.push('no email')
  const said = did.length ? `Sent to ${first} by ${did.join(' and ')}${later ? '. On WhatsApp it opens once he replies' : ''}` : `Not sent to ${first}: ${bad.join(', ')}`
  useStore.setState((st: any) => { const x = st.ipos.find((y: any) => y.id === ipoId); if (x) { x.log.push({ date: NOW, who: 'system', text: said }); x.missed = did.length ? undefined : bad.join(', ') || 'not sent' } if (x && did.length) tell(st, `ipo-${ipoId}-${x.rev || 1}-sent`, `${first} got his PO · ${job}`, { jobId: p.jobId, by: meOf(st.role) }) })
  showPop(did.length
    ? { title: `${p.id} sent to ${first} by ${did.join(' and ')}`, sub: later ? 'He hasn’t written to the office today, so WhatsApp asks him to reply first. The PO goes the moment he does.' : 'His answer shows here by itself.' }
    : { title: `${p.id} didn’t reach ${first}`, sub: `${bad.join('. ')}. Add his number or email on his page, then send it again.`, tone: 'warn' })
}

/** his answers from his page: onto the PO, the same as recording them here (his to-do closes; a no asks to pick another
 *  installer, with why). An answer to an older revision doesn't count */
export function takePoAnswers() {
  const s = useStore.getState()
  if (!['owner', 'pm', 'office'].includes(s.role)) return
  s.ipos.filter((p) => p.status === 'Sent' && p.answer && p.answer.rev === (p.rev || 1)).forEach((p) => answerIPO(p.id, p.answer!.ok, p.answer!.reason, { byLink: true }))
}
let watching = false
export function watchPoAnswers() {
  if (watching) return
  watching = true
  /* (Dec 26) and what whoever looks them over did, and the ones asked who didn't get the job */
  const go = () => { t = null; takeChecks(); takePoAnswers(); tellOthers() }
  let t: ReturnType<typeof setTimeout> | null = setTimeout(go, 4200)
  useStore.subscribe((st, prev) => { if (st.ipos !== prev.ipos && !t) t = setTimeout(go, 1200) })
}
