/* (Dec 27) A day's update sent on to the contractor (the switch in the update): what got done, the photos and the video —
 * never the note for the office, never the %. Each person on the job gets it the way he can be reached: on WhatsApp from
 * the office's number, else by email. It opens a page of the day (lib/visit.server), no sign-in. What went out, and to
 * whom, is kept on the update; what didn't reach someone says so, by name. */
import { useStore, meOf, addHist, clockNow, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { TODAY, isoFromLabel, dayShort, dayLongFull, md } from '@/tileos/lib/today'
import { sayDay } from '@/tileos/lib/updatewords'
import { asDataUrl, shrink } from '@/tileos/lib/files'
import type { VisitSnap } from '@/lib/visittypes'
import type { DiaryEntry } from '@/tileos/data/field'
import { mailUpdate, siteOf } from './mailout'
import { sendPage } from './wachat'
import { askOwn, type OwnMsg } from './ownwa'

/** someone on the contractor's side who can get it: how he's reached, and whether he's ticked */
export type OnJob = { id: string; name: string; role?: string; phone?: string; email?: string; way: 'WhatsApp' | 'email'; on: boolean }
const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)
const EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/
const isBilling = (r?: string) => /bill|account|payable|\bap\b|invoice|financ|bookkeep/i.test(r || '')
const isOurs = (r?: string) => /install|tile store|supplier/i.test(r || '')

/** the job's own people first (its site manager, the GC on it), then the client's. Ticked: the ones picked last time on
 *  this job; the first time, the job's own (none on it: the client's first). The billing people never by themselves */
export function updatePeople(s: Pick<Store, 'jobs' | 'clients'>, jobId: string): OnJob[] {
  const job = s.jobs[jobId]
  if (!job) return []
  const c = s.clients[job.clientId]
  const own = (job.contacts || []).filter((x) => !isOurs(x.role)).map((x) => ({ name: x.name, role: x.role, phone: x.phone, email: x.email, own: true }))
  const theirs = [
    ...(c?.contacts || []).map((x) => ({ name: x.name, role: x.role as string | undefined, phone: x.phone || x.more?.find((r) => r.kind === 'phone')?.value, email: x.email || x.more?.find((r) => r.kind === 'email')?.value, own: false })),
    ...(c && !(c.contacts || []).length ? [{ name: c.name, role: undefined, phone: c.phone, email: c.email, own: false }] : []),
  ]
  const seen = new Set<string>()
  const list = [...own, ...theirs].flatMap((x) => {
    const phone = ten(x.phone).length === 10 ? ten(x.phone) : ''
    const email = EMAIL.test((x.email || '').trim()) ? x.email!.trim().toLowerCase() : ''
    const way = phone && REAL.waSend ? ('WhatsApp' as const) : email ? ('email' as const) : phone ? ('WhatsApp' as const) : undefined
    const keys = [phone, email].filter(Boolean)
    if (!way || keys.some((k) => seen.has(k))) return []
    keys.forEach((k) => seen.add(k))
    return [{ id: phone || email, name: (x.name || '').trim() || email || phone, ...(x.role ? { role: x.role } : {}), ...(phone ? { phone } : {}), ...(email ? { email } : {}), way, own: x.own, billing: isBilling(x.role) }]
  })
  const picked = job.loop
  const first = list.some((x) => x.own && !x.billing) ? list.filter((x) => x.own && !x.billing) : list.filter((x) => !x.billing).slice(0, 1)
  return list.map(({ own: _o, billing: _b, ...x }) => ({ ...x, on: picked ? picked.includes(x.id) : first.some((f) => f.id === x.id) }))
}

/** that day's update as they see it */
function snapOf(s: Store, jobId: string, day: string, entries: DiaryEntry[]): VisitSnap {
  const job = s.jobs[jobId]!
  const say = sayDay(entries, s.rooms[jobId] || [])
  return { job: siteOf(job), dayLabel: md(day), dayWords: dayLongFull(day), rooms: [], waiting: [], sent: ['update'], update: { words: say.words || say.done.join(' '), ...(say.media.some((m) => m.kind === 'video') ? { video: true } : {}) } }
}
export const andList = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)

/** send it on: right away (its page finds the photos and the video as they come up from the phone). photos: the ones just
 *  taken, for the email itself */
export async function shareUpdate(jobId: string, entryId: string, to: OnJob[], photos: File[] = []): Promise<{ ok: string[]; bad: { name: string; why: string }[] }> {
  const s = useStore.getState()
  const job = s.jobs[jobId]
  const entry = (s.diary[jobId] || []).find((e) => e.id === entryId)
  if (!job || !entry || !to.length) return { ok: [], bad: [] }
  const day = isoFromLabel(entry.date) || TODAY
  const entries = (s.diary[jobId] || []).filter((e) => e.date === entry.date)
  const snap = snapOf(s, jobId, day, entries)
  const link = REAL.visitLink ? await REAL.visitLink(jobId, day, snap) : { ok: false as const, why: 'It goes out once the app is published' }
  if (!link.ok) return { ok: [], bad: to.map((p) => ({ name: p.name, why: link.why })) }
  const words = snap.update!.words
  const say = sayDay(entries, s.rooms[jobId] || [])
  const pics = say.media.some((m) => m.kind === 'photo'), video = say.media.some((m) => m.kind === 'video')
  const whose = day === TODAY ? 'today’s update' : `the update for ${dayShort(day)}`
  const ok: string[] = [], bad: { name: string; why: string }[] = [], byMail: OnJob[] = [], own: OwnMsg[] = []
  for (const p of to) {
    if (p.way === 'email' || !p.phone) { byMail.push(p); continue }
    const first = p.name.split(/\s+/)[0]
    const text = `Hi${/^\(?\d/.test(first) ? '' : ` ${first}`}, ${whose} on ${job.name}.${words ? `\n\n${words}` : ''}\n\n${video ? (pics ? 'The photos and the video' : 'The video') : pics ? 'The photos' : 'See it here'}: ${link.url}`
    const r = await sendPage({ phone: p.phone, name: p.name, project: job.name, text, form: 'update', link: link.url }).catch(() => ({ ok: false as const, why: 'Couldn’t reach WhatsApp' }))
    if (r.ok) ok.push(p.name)
    else if (p.email) byMail.push(p)
    else if ('own' in r && r.own) own.push({ name: p.name, phone: p.phone, text, mark: { t: 'job', jobId, entry: entryId } })
    else bad.push({ name: p.name, why: r.why || 'WhatsApp didn’t take it' })
  }
  if (byMail.length) {
    const small: string[] = []
    for (const f of photos.slice(0, 6)) { const b = await shrink(f, 640, 0.75).catch(() => null); if (b) small.push(await asDataUrl(b)) }
    const r = await mailUpdate({ to: byMail.map((p) => p.email!).filter(Boolean), site: siteOf(job), day: dayShort(day), today: day === TODAY, words, pics: small, link: link.url, button: video ? 'Watch the video' : pics ? 'See the photos' : 'Open the update' })
    if (r.ok) ok.push(...byMail.map((p) => p.name)); else byMail.forEach((p) => bad.push({ name: p.name, why: r.why }))
  }
  if (ok.length) useStore.getState().commit((st) => {
    const e = (st.diary[jobId] || []).find((x) => x.id === entryId)
    if (e) e.shared = { to: Array.from(new Set([...(e.shared?.to || []), ...ok])), day: TODAY, time: clockNow() }
    addHist(st, jobId, { who: meOf(st.role), kind: 'field', title: `Daily update sent to ${andList(ok)}` })
  }, undefined, { undo: false })
  askOwn(own)
  return { ok, bad }
}
/** who it didn't reach, and why (everyone got it: nothing to say, the update's card has their names) */
export function shareWords(r: { ok: string[]; bad: { name: string; why: string }[] }): { title: string; sub?: string; tone?: 'warn' } | null {
  if (!r.bad.length) return null
  const why = r.bad[0].why.replace(/\.$/, '')
  return { title: `It didn’t reach ${andList(r.bad.map((x) => x.name))}`, sub: `${why}.${r.ok.length ? ` ${andList(r.ok)} got it.` : ''}`, tone: 'warn' }
}
