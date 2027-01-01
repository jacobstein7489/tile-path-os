/* (Dec 25, Jacob: "How do we send it? What's their options once they get it?") an installer's PO goes to him once it's
 * reviewed and sent: on WhatsApp (his chat opens with it written: features/ownwa) and by email, by itself, each with the
 * link to his own page — the work, his pay, Accept, or no with why. His answer comes back onto the PO here. */
import { useStore, meOf } from '@/tileos/store'
import { tell } from './qbnews'
import { REAL } from '@/tileos/lib/save'
import { NOW } from '@/tileos/lib/today'
import { popDone, showPop } from '@/tileos/lib/pop'
import { PEOPLE } from '@/tileos/data/model'
import { mailLive, emailIPO, installerEmails } from './mailout'
import { sendPage } from './wachat'
import { askOwn, wasOpened, type OwnMsg } from './ownwa'
import type { IPO } from '@/tileos/data/field'
import { keepFloors, NOT_LIVE, pagesReady, takeChecks } from './pocheck'
import { tellOthers } from './poask'
import { takeStates } from './waline'
import { poGoes } from './pomail'
import { phoneOf } from './mytasks'
import { answerIPO } from './flows2'
import { takeClientSaid } from './flows'

export async function deliverIPO(ipoId: string): Promise<void> {
  keepFloors(ipoId)
  const s = useStore.getState(), here = wasOpened({ t: 'po', id: ipoId })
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
  let own = false
  if (link && wa && phone) {
    /* the press opened his chat, written, or the small window does */
    const r: { ok: boolean; own?: boolean; why?: string } = here ? { ok: true } : await sendPage({ phone, name: PEOPLE[p.crew]?.name || first, project: job, ...poGoes(s, p, link), link, jobId: p.jobId })
    own = !!r.own
    if (r.ok) did.push('WhatsApp')
    else bad.push(`WhatsApp: ${r.why}`)
  } else if (wa && !phone) bad.push('no phone number')
  if (mail && mailLive() && installerEmails(s, p.crew).length) { if (await emailIPO(p.id, { quietOk: true, link: link || undefined })) did.push('email') }
  else if (mail && !installerEmails(s, p.crew).length) bad.push('no email')
  const said = did.length ? `Sent to ${first} by ${did.join(' and ')}` : own ? '' : `Not sent to ${first}: ${bad.join(', ')}`
  useStore.setState((st: any) => { const x = st.ipos.find((y: any) => y.id === ipoId); if (x) { if (said) x.log.push({ date: NOW, who: 'system', text: said }); x.by = did.length ? did : undefined; x.missed = did.length || own ? undefined : bad.join(', ') || 'not sent'; /* (sent once more, and closed without sending: he still has the first one) */ if (own && !x.mine) x.own = true; else delete x.own } if (x && did.length) tell(st, `ipo-${ipoId}-${x.rev || 1}-sent`, `${first} got his PO · ${job}`, { jobId: p.jobId, by: meOf(st.role) }) })
  if (own) { askOwn([{ name: first, phone: phone!, text: poGoes(s, p, link!).text, mark: { t: 'po', id: p.id } }]); return }
  if (did.length) popDone({ title: `${p.id} sent to ${first} by ${did.join(' and ')}`, sub: 'His answer shows here by itself.' })
  else showPop({ title: `${p.id} didn’t reach ${first}`, sub: `${bad.join('. ')}. Add his number or email on his page, then send it again.`, tone: 'warn' })
}

/** (Dec 30) his PO's message, its link in it, for a button that opens his chat (features/ownwa SendButton). Nothing: no number, or the
 *  page isn't on the published site yet, and the longer way says so */
export async function poMsg(p: Pick<IPO, 'id' | 'jobId' | 'crew' | 'rev' | 'lines' | 'changes'>, num?: string): Promise<OwnMsg | null> {
  const s = useStore.getState(), phone = num || phoneOf(s, { kind: 'person', key: p.crew } as Parameters<typeof phoneOf>[1])
  if (!phone || !REAL.poLink || (REAL.pagesLive && !(await REAL.pagesLive()))) return null
  const link = await REAL.poLink(p.id, p.crew)
  return link ? { name: PEOPLE[p.crew]?.short || 'him', phone, text: poGoes(s, p, link).text, mark: { t: 'po', id: p.id, jobId: p.jobId, crew: p.crew } } : null
}
/** (Dec 29) the way that can't get stuck: Jacob's own WhatsApp */
export async function poFromMine(ipoId: string): Promise<void> {
  const s = useStore.getState(), p = s.ipos.find((x) => x.id === ipoId)
  if (!p) return
  const first = PEOPLE[p.crew]?.short || 'him', phone = phoneOf(s, { kind: 'person', key: p.crew } as Parameters<typeof phoneOf>[1])
  if (!phone) { showPop({ title: `No number for ${first}`, sub: 'Put it in on his page in Contacts, then send it again.', tone: 'warn' }); return }
  if (!(await pagesReady())) return
  keepFloors(ipoId)
  const link = REAL.poLink ? await REAL.poLink(p.id, p.crew) : `https://cobblestone.lovable.app/p/${p.id}`
  if (link) askOwn([{ name: first, phone, text: poGoes(s, p, link).text, mark: { t: 'po', id: p.id } }])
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
  const go = () => { t = null; takeChecks(); takePoAnswers(); takeClientSaid(); tellOthers(); takeStates() }
  let t: ReturnType<typeof setTimeout> | null = setTimeout(go, 4200)
  useStore.subscribe((st, prev) => { if ((st.ipos !== prev.ipos || st.notices !== prev.notices || st.money !== prev.money) && !t) t = setTimeout(go, 1200) })
}
