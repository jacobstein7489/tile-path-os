/* (Dec 29, 16:34, Jacob: "if Yaakov sends a message… I'm not going to see his message. It can get confusion between me, David, and
 * who sent what… what's going to be our source of truth to communicate?") A job's chat: the one place where everything that's said
 * about a job is. What we write to each other; what we send the contractor or the installer (each in his own WhatsApp chat with the
 * office's number, with the name of whoever wrote it); what they answer; and what was sent from the office's phone. Who wrote it,
 * who got it and how far it got is on each. The contractor and the installer never see each other's. */
import { create } from 'zustand'
import { useStore, meOf, NOW, ID, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { md } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { ChatMsg, Msg, SentTo } from '@/tileos/data/messages'
import type { Notice } from '@/tileos/data/work'
import { asDataUrl, isImage, isVideoFile, keepFiles, removeFile, shrink, videoFrame } from '@/tileos/lib/files'
import { stampOf, noticeTime, oldTime } from './messages'
import { maySee, newFor } from './wachat'
import { answerMail, isMail, mailLeft, mailNew, maySeeMail, outsideOf, talkOf, whoSays, type Mail } from './mails'
import { updatePeople } from './updateout'
import { whoByPhone } from './wain'
import { installerOf } from './upcoming'
import { phoneOf } from './mytasks'
import { siteOf, wakeForPaper } from './steps'
import { clipNow, dropClip } from './clips'
import { linePage, lineState } from './waline'
import { askOwn, handNow, type OwnMsg } from './ownwa'
import { NOT_LIVE, pagesReady } from './pocheck'
import { projectFiles } from './wafiles'
import { isPic, isVid } from '@/lib/wajob'
import { openWhatsAppTo } from '@/tileos/lib/share'
import { bareSubject } from '@/lib/mailjob'
import { minsTo, onceEach, sameSent } from '@/lib/wahand'

const S = () => useStore.getState()
export const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)

/* ---------------- what's in it ---------------- */
/** a list by job, made once for as long as the list is the same one */
function byJob<T extends { jobId?: string }>(keep: (x: T) => boolean = () => true) {
  let was: T[] | undefined, at = new Map<string, T[]>()
  return (list: T[], jobId: string): T[] => {
    if (list !== was) {
      was = list; at = new Map()
      for (const x of list) { if (!x.jobId || !keep(x)) continue; const l = at.get(x.jobId); if (l) l.push(x); else at.set(x.jobId, [x]) }
    }
    return at.get(jobId) || []
  }
}
const chatIn = byJob<ChatMsg>(), waIn = byJob<Notice>((n) => !!n.wa && !n.wa.ask && !n.wa.pick && !n.wa.team), teamIn = byJob<Notice>((n) => !!n.wa?.team && n.wa.form !== 'reply'), mailIn = byJob<Notice>((n) => !!n.mail && !n.mail.out)
type Has = Pick<Store, 'chat' | 'messages' | 'notices' | 'role' | 'seen'>
/** every message written in Tile OS, the ones from before too, the way they came */
export const written = (s: Pick<Store, 'chat' | 'messages'>, jobId: string): (Msg & Partial<ChatMsg>)[] => [...(s.messages[jobId] || []), ...chatIn(s.chat, jobId)]
/** the WhatsApps about it: theirs, and ours that were sent from anywhere else (what's sent from here is the message itself) */
export function waOf(s: Has, jobId: string): Notice[] {
  const me = meOf(s.role), mine = new Set(chatIn(s.chat, jobId).map((m) => m.id)), money = !['site', 'crew'].includes(s.role)
  /* (Dec 31) sent by hand, and WhatsApp tells it back (the office's number is read): it's the message that's here already */
  const hand = chatIn(s.chat, jobId).filter((m) => m.to?.some((t) => t.mine)), here = (n: Notice) => !!n.wa!.echo && !!n.wa!.to && hand.some((m) => m.to!.some((t) => t.mine && ten(t.p) === ten(n.wa!.from) && sameSent(onJob(s as unknown as Store, jobId, m.text || whatOf(m)), n.wa!.body, minsTo(t.mine, n.wa!.at))))
  return onceEach(waIn(s.notices, jobId)).filter((n) => maySee(s, n, me) && !(n.wa!.msg && mine.has(n.wa!.msg)) && !here(n) && (money || !['po', 'check', 'ask'].includes(linePage(n).page?.kind || '')))
}
/** (Dec 30) who of us got this one on his own WhatsApp (lib/wateam): his name and whether he read it. What's written on a job goes there
 *  for whoever is switched on in Settings; the message itself is here once */
export const onHisWa = (s: Has, jobId: string, id: string): { key: PersonKey; name: string; at: 'read' | 'sent' | 'waits' }[] => teamIn(s.notices, jobId).filter((n) => n.wa!.msg === id && !n.wa!.failed && PEOPLE[n.wa!.team!]).map((n) => ({ key: n.wa!.team!, name: PEOPLE[n.wa!.team!].short, at: n.wa!.waiting ? 'waits' : n.wa!.state === 'read' ? 'read' : 'sent' }))
/** (Dec 30) the emails about it: theirs, and what we answered, from Gmail, from Outlook or from here */
export const mailOf = (s: Has, jobId: string): Mail[] => { const me = meOf(s.role); return mailIn(s.notices, jobId).filter((n): n is Mail => isMail(n) && maySeeMail(s, n, me)) }
/** the GC's own login: what was sent to them, and what they wrote. Nothing else */
const theirs = (m: Msg & Partial<ChatMsg>) => !m.internal && (m.who === 'gcpp' || !m.jobId || !!m.to?.some((x) => x.as === 'gc'))

export type Line = { k: 'msg'; id: string; t: number; m: Msg & Partial<ChatMsg>; fresh: boolean } | { k: 'wa'; id: string; t: number; n: Notice; fresh: boolean } | { k: 'mail'; id: string; t: number; n: Mail; fresh: boolean }
export const timeOf = (m: Msg & Partial<ChatMsg>): number => (m.at && stampOf(m.at)?.t) || oldTime(m)
/** all of it, by time. from: how many were read when it was opened */
export function linesOf(s: Has, jobId: string, o: { outside?: boolean; from?: number } = {}): Line[] {
  const me = meOf(s.role), from = o.from ?? Infinity
  const own = written(s, jobId).map((m, i): Line => ({ k: 'msg', id: m.id, t: timeOf(m), m, fresh: i >= from && m.who !== me })).filter((l) => l.k === 'msg' && (!o.outside || theirs(l.m)))
  const wa = o.outside ? [] : waOf(s, jobId).map((n): Line => ({ k: 'wa', id: n.id, t: noticeTime(n, 0), n, fresh: newFor(n, me) }))
  const mail = o.outside ? [] : mailOf(s, jobId).map((n): Line => ({ k: 'mail', id: n.id, t: noticeTime(n, 0), n, fresh: mailNew(n, me) }))
  return [...own, ...wa, ...mail].sort((a, b) => a.t - b.t)
}

/* ---------------- read, and not yet ---------------- */
const seenKey = (jobId: string, me: PersonKey) => `${jobId}|${me}`
/** what one of us wrote to the others that I haven't opened yet (what he sent the contractor is there to see, it isn't asking me) */
export function unreadUs(s: Pick<Store, 'chat' | 'messages' | 'role' | 'seen'>, jobId: string): number {
  const me = meOf(s.role), mark = s.seen?.[seenKey(jobId, me)], out = s.role === 'client'
  return written(s, jobId).slice(mark?.n || 0).filter((m) => m.who !== me && !m.deleted && (out ? theirs(m) : !m.to?.length)).length || (mark?.unread ? 1 : 0)
}
/** all that's new in it: that, and what they wrote on WhatsApp or by email about this job */
export const unreadOf = (s: Has, jobId: string): number => unreadUs(s, jobId) + (s.role === 'client' ? 0 : waOf(s, jobId).filter((x) => newFor(x, meOf(s.role))).length + mailOf(s, jobId).filter((x) => mailNew(x, meOf(s.role))).length)
/** opened: read, for me. A WhatsApp that's for someone else in the office stays new for them */
export function readJob(jobId: string) {
  const s = S(), me = meOf(s.role), k = seenKey(jobId, me), n = written(s, jobId).length
  const ids = new Set([...waOf(s, jobId).filter((x) => newFor(x, me) || (x.unread && x.wa!.echo)), ...mailOf(s, jobId).filter((x) => mailNew(x, me) && x.mail.state !== 'failed')].map((x) => x.id))
  if ((s.seen?.[k]?.n || 0) === n && !s.seen?.[k]?.unread && !ids.size) return
  s.commit((x) => { x.seen ||= {}; x.seen[k] = { n }; if (ids.size) x.notices.forEach((y) => { if (ids.has(y.id)) y.unread = false }) }, undefined, { undo: false })
}

/* ---------------- who's on it ---------------- */
export type OnIt = { p: string; name: string; as: 'gc' | 'crew'; role?: string; on: boolean }
/** the contractor's people who have a phone (ticked: the ones picked last time on this job), and the installer */
export function peopleOn(s: Store, jobId: string): { gc: OnIt[]; crew: OnIt[]; /** he's on it, and there's no number for him */ noPhone?: PersonKey } {
  const job = s.jobs[jobId]
  if (!job) return { gc: [], crew: [] }
  const who = installerOf(s, job) || (job.crew as PersonKey | undefined), phone = who && ten(phoneOf(s, { kind: 'person', key: who }))
  const crew: OnIt[] = who && PEOPLE[who] && phone?.length === 10 ? [{ p: phone, name: PEOPLE[who].name || PEOPLE[who].short, as: 'crew', on: true }] : []
  const gc = updatePeople(s, jobId).flatMap((x): OnIt[] => (x.phone && !crew.some((c) => c.p === x.phone) ? [{ p: x.phone, name: x.name, as: 'gc', ...(x.role ? { role: x.role } : {}), on: x.on }] : []))
  /* (the ones ticked last time have no phone: the first who has) */
  if (gc.length && !gc.some((x) => x.on)) gc[0].on = true
  return { gc, crew, ...(who && !crew.length ? { noPhone: who } : {}) }
}
/** ours who are on it: whoever runs it and its site manager */
export const oursOn = (s: Store, jobId: string): PersonKey[] => { const j = s.jobs[jobId]; return j ? Array.from(new Set<PersonKey>([(j.pm || 'ys') as PersonKey, siteOf(s, j)])).filter((k) => PEOPLE[k]) : [] }
/** the first names of whoever is on it, for the line under the job's name */
export function whoSaid(s: Store, jobId: string): string {
  const { gc, crew } = peopleOn(s, jobId)
  const names = [...gc.filter((x) => x.on), ...crew].map((x) => first(x.name)), us = oursOn(s, jobId).map((k) => PEOPLE[k].short)
  return Array.from(new Set([...us, ...names])).join(', ')
}
export const first = (name: string) => (/^\(?\d/.test(name) ? name : name.trim().split(/\s+/)[0])
/** what someone who wrote on WhatsApp is on this job, in a word: "Contractor", "Installer". One of the office: nothing */
export function partOf(s: Store, jobId: string, phone: string, key?: PersonKey): string {
  if (key) return s.team.find((m) => m.key === key)?.role === 'crew' || PEOPLE[key]?.crew ? 'Installer' : ''
  const d = ten(phone), c = s.jobs[jobId]?.contacts?.find((x) => ten(x.phone) === d)
  return c?.role || 'Contractor'
}

/* ---------------- writing ---------------- */
type More = { to?: SentTo[]; reply?: Msg['reply']; media?: Msg['media']; file?: Msg['file'] }
export function post(jobId: string, text: string, o: More = {}): string {
  const s0 = S(), me = meOf(s0.role), at = new Date(), id = `c${at.getTime().toString(36)}${Math.random().toString(36).slice(2, 6)}${(ID.sfx || '').replace(/[^\w-]/g, '')}`
  s0.commit((s) => {
    const m: ChatMsg = { id, jobId, who: me, text, date: NOW, time: at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }), at: at.toISOString() }
    ;(Object.keys(o) as (keyof More)[]).forEach((k) => { const v = o[k]; if (v !== undefined && !(Array.isArray(v) && !v.length)) (m as any)[k] = v })
    s.chat.push(m)
    /* what I send, I've seen */
    s.seen ||= {}
    s.seen[seenKey(jobId, me)] = { n: written(s, jobId).length }
  }, undefined, { undo: false })
  return id
}
const change = (jobId: string, id: string, f: (m: Msg & Partial<ChatMsg>) => void, msg?: string, undo = false) => S().commit((s) => { const m = s.chat.find((x) => x.id === id) || s.messages[jobId]?.find((x) => x.id === id); if (m) f(m) }, msg, { undo })
/** a reaction: tap it again to take it back */
export function reactTo(jobId: string, id: string, emoji: string) {
  const me = meOf(S().role)
  change(jobId, id, (m) => {
    const r = (m.reacts ||= {}), who = r[emoji] || []
    r[emoji] = who.includes(me) ? who.filter((p) => p !== me) : [...who, me]
    if (!r[emoji].length) delete r[emoji]
  })
}
/** take a message back: it says so, for everyone. (One that went to someone's phone stays on his phone) */
export function takeDown(jobId: string, id: string) {
  change(jobId, id, (m) => { m.deleted = true; m.text = ''; for (const k of ['media', 'photos', 'audio', 'audioPath', 'file', 'reacts', 'reply', 'dur', 'wave'] as const) delete m[k] }, 'Message deleted', true)
}
/** a message, for the to-do made from it: one written here, or a WhatsApp */
export function msgFor(s: Store, jobId: string, id: string): { id: string; text: string; who?: PersonKey; name: string; date: string; time: string } | undefined {
  const m = written(s, jobId).find((x) => x.id === id), n = m ? undefined : s.notices.find((x) => x.id === id), at = stampOf(m?.at || n?.wa?.at || n?.mail?.at)
  const day = at ? md(at.iso) : m?.date || '', time = at ? `${((Math.floor(at.min / 60) + 11) % 12) + 1}:${String(at.min % 60).padStart(2, '0')} ${at.min < 720 ? 'AM' : 'PM'}` : m?.time || ''
  if (m) return { id, text: m.text, who: m.who, name: PEOPLE[m.who]?.short || 'Someone', date: day, time }
  if (n && isMail(n)) return { id, text: [bareSubject(n.mail.subject), n.mail.body.replace(/\s+/g, ' ').slice(0, 400)].filter(Boolean).join('. '), ...(n.by ? { who: n.by } : {}), name: first(whoSays(s, n)), date: day, time }
  if (!n?.wa) return undefined
  const w = whoByPhone(s, n.wa.from, n.wa.name)
  return { id, text: (n.wa.heard || n.wa.body || '').trim(), ...(n.wa.echo ? { name: 'Us' } : { who: w.key, name: first(w.name) }), date: day, time }
}
/** the to-do from it was added: it says so */
export function becameTask(jobId: string, id: string) {
  S().commit((s) => {
    const m = s.chat.find((x) => x.id === id) || s.messages[jobId]?.find((x) => x.id === id), n = m ? undefined : s.notices.find((x) => x.id === id), w = n?.wa || n?.mail
    if (m) m.became = 'task'
    else if (w && s.tasks[0]) w.made = Array.from(new Set([...(w.made || []), s.tasks[0].id]))
  }, undefined, { undo: false })
}

/* ---------------- photos, videos and papers with it: they start going up while he's still writing ---------------- */
export type Att = { key: string; f: File; kind: 'photo' | 'video' | 'file'; /** its id in the project, once the phone has it */ id?: string; thumb?: string }
/** what's waiting to be sent, by job: filmed, picked, dropped. It's there when he comes back to the chat */
export const useTray = create<Record<string, Att[]>>(() => ({}))
/** the small picture of one that's still going up, on the phone it's going up from */
export const THUMBS = new Map<string, string>()
const setTray = (jobId: string, f: (l: Att[]) => Att[]) => useTray.setState((x) => ({ [jobId]: f(x[jobId] || []) }))
let n = 0
export async function addToTray(jobId: string, files: File[], /** (Dec 30) an email's own, in the Inbox */ tray = jobId): Promise<void> {
  const list = files.map((f): Att => ({ key: `a${Date.now().toString(36)}${n++}`, f, kind: isVideoFile(f) ? 'video' : isImage(f) ? 'photo' : 'file' }))
  setTray(tray, (l) => [...l, ...list])
  await Promise.all(list.map(async (a) => {
    const put = (o: Partial<Att>) => { setTray(tray, (l) => l.map((x) => (x.key === a.key ? { ...x, ...o } : x))); const now = (useTray.getState()[tray] || []).find((x) => x.key === a.key); if (now?.id && now.thumb) THUMBS.set(now.id, now.thumb) }
    if (a.kind !== 'file') void (a.kind === 'video' ? videoFrame(a.f) : shrink(a.f, 480, 0.75)).then(async (b) => b && put({ thumb: await asDataUrl(b) })).catch(() => undefined)
    /* (on the phone, once this is through: whatever happens to the app after) */
    const id = await clipNow(jobId, a.f, 'Message', a.kind === 'file' ? 'other' : 'photo')
    if (id) put({ id })
  }))
}
/** he took it out: it isn't kept with the job either */
export function takeFromTray(jobId: string, key: string) {
  const a = (useTray.getState()[jobId] || []).find((x) => x.key === key)
  setTray(jobId, (l) => l.filter((x) => x.key !== key))
  if (!a?.id) return
  void dropClip(a.id.slice(1))
  const rec = S().files.find((f) => f.id === a.id)
  if (rec) void removeFile(rec, true)
}
export const emptyTray = (jobId: string) => setTray(jobId, () => [])

/* ---------------- sending ---------------- */
/** in the chat right away; to the contractor or the installer, on WhatsApp. Its videos and photos go up behind it: nobody waits */
export async function say(jobId: string, text: string, o: { to?: OnIt[]; reply?: Msg['reply']; atts?: Att[]; /** (Dec 30) the press that sent it opened his WhatsApp, with it written */ opened?: boolean } = {}): Promise<string[]> {
  const to = (o.to || []).map((x): SentTo => ({ p: x.p, name: x.name, as: x.as, ...(o.opened ? { mine: new Date().toISOString() } : {}) })), atts = o.atts || [], ids: string[] = []
  /* the ones this phone couldn't keep by itself (the preview, no room on it): kept now, the old way */
  const kept = new Map<string, string>()
  for (const a of atts.filter((x) => !x.id)) { const { recs } = await keepFiles(jobId, [a.f], a.kind === 'file' ? 'other' : 'photo', { from: 'Message', quiet: true, hist: false }); if (recs[0]) kept.set(a.key, recs[0].id) }
  const idOf = (a: Att) => a.id || kept.get(a.key)
  const media = atts.filter((a) => a.kind !== 'file' && idOf(a)).map((a) => ({ id: idOf(a)!, kind: a.kind as 'photo' | 'video' }))
  const docs = atts.filter((a) => a.kind === 'file' && idOf(a)).map((a) => ({ id: idOf(a)!, name: a.f.name, size: a.f.size }))
  const words = text.trim()
  if (words || media.length) ids.push(post(jobId, words, { to, reply: o.reply, media }))
  docs.forEach((file, i) => ids.push(post(jobId, '', { to, file, ...(!ids.length && !i ? { reply: o.reply } : {}) })))
  if (to.length) void sendOut(ids)
  return ids
}
/** (Dec 26, Jacob: "I want David to review it first") one that's only ours, on to the contractor or the installer: mine is sent, as it
 *  is; someone else's goes in my name, with what's in it */
export async function passOn(l: Line, jobId: string, who: OnIt[]): Promise<void> {
  const s = S(), me = meOf(s.role), to = who.map((x): SentTo => ({ p: x.p, name: x.name, as: x.as }))
  if (!to.length) return
  if (l.k === 'msg' && l.m.who === me && s.chat.some((x) => x.id === l.id)) { change(jobId, l.id, (m) => { m.to = to }); return sendOut([l.id]) }
  const kept = l.k === 'mail' ? (l.n.mail.files || []).map((f) => ({ id: `${l.n.id}.${f.i}`, type: f.type, name: f.name || 'A file', size: f.size || 0 })).filter((f) => s.files.some((r) => r.id === f.id)) : l.k === 'wa' ? projectFiles(l.n).map((f) => ({ id: `${l.n.id}.${f.i}`, type: f.type, name: f.name || 'A file', size: f.size || 0 })).filter((f) => s.files.some((r) => r.id === f.id)) : []
  const media = l.k === 'msg' ? l.m.media : kept.filter((f) => isPic(f.type) || isVid(f.type)).map((f) => ({ id: f.id, kind: isVid(f.type) ? 'video' as const : 'photo' as const }))
  const paper = l.k === 'msg' ? l.m.file : kept.filter((f) => !isPic(f.type) && !isVid(f.type)).map(({ id, name, size }) => ({ id, name, size }))[0]
  return sendOut([post(jobId, l.k === 'msg' ? l.m.text : l.k === 'mail' ? l.n.mail.body : (l.n.wa!.heard || l.n.wa!.body || '').trim(), { to, media, file: paper })])
}
/** (Dec 30) the answer to an email, from the job's chat: by email, to whoever it was with. What was added goes with it */
export async function sayMail(jobId: string, th: string, text: string, atts: Att[] = []): Promise<void> {
  const ids: string[] = []
  for (const a of atts) { if (a.id) { ids.push(a.id); continue } const { recs } = await keepFiles(jobId, [a.f], a.kind === 'file' ? 'other' : 'photo', { from: 'Message', quiet: true, hist: false }); if (recs[0]) ids.push(recs[0].id) }
  answerMail(th, text, { atts: ids })
}
/** who an answer to it goes to, by name */
export const mailWho = (s: Store, n: Mail): string => { const m = n.mail.echo ? [...talkOf(s, n.mail.th)].reverse().find((x) => !x.mail.echo) || n : n; return m.mail.echo ? outsideOf(s, m.mail)[0]?.name || 'them' : m.mail.name || m.mail.from }
/** what it is, said when it has no words: "A video" */
export function whatOf(m: Pick<ChatMsg, 'text' | 'media' | 'file' | 'photos'>): string {
  const media = m.media || [], vids = media.filter((x) => x.kind === 'video').length, n = media.length || m.photos?.length || 0
  return m.file ? m.file.name : !n ? '' : vids === n ? (n > 1 ? `${n} videos` : 'A video') : vids ? `${n} photos and videos` : n > 1 ? `${n} photos` : 'A photo'
}
/** the button that opens it on their phone */
export const seeWords = (m: Pick<ChatMsg, 'media' | 'file'>): string => { const v = (m.media || []).filter((x) => x.kind === 'video').length, n = m.media?.length || 0; return m.file ? 'Open the file' : !n ? 'Read it' : v === n ? (n > 1 ? 'See the videos' : 'See the video') : v ? 'See them' : n > 1 ? 'See the photos' : 'See the photo' }
export const lineId = (msg: string, p: string) => `wa.c.${msg}.${p}`

/** off to whoever it's for. The server sends each one once, however often it's asked (a phone that lost its signal asks again) */
export async function sendOut(ids: string[]): Promise<void> {
  const own: OwnMsg[] = []
  for (const id of ids) {
    const s = S(), m = s.chat.find((x) => x.id === id), job = m && s.jobs[m.jobId]
    const left = (m?.to || []).filter((x) => !x.mine && !s.notices.some((y) => y.id === lineId(id, x.p) && !y.wa?.failed))
    if (!m || !job || !left.length) continue
    const words = m.text || whatOf(m), see = m.media?.length || m.file ? seeWords(m) : undefined
    /* its page isn't on the published site yet: his link would open nothing */
    if (see && !(await pagesReady())) { change(m.jobId, id, (y) => { y.to?.forEach((t) => { if (left.some((l) => l.p === t.p)) t.why = NOT_LIVE }) }); continue }
    /* (Dec 30) WhatsApp goes by hand (lib/wahand): his chat opens, written; the page with what's in it has its link */
    const r = handNow() ? { ok: true as const, link: (see && (await REAL.chatLink?.(m.jobId, id).catch(() => null))) || '', got: Object.fromEntries(left.map((x) => [x.p, { ok: false as const, own: true, why: 'Not sent yet' }])) }
      : REAL.chatSend
      ? await REAL.chatSend({ jobId: m.jobId, id, job: job.name, by: m.who, from: PEOPLE[m.who]?.short || 'Cobblestone', words, ...(see ? { see } : {}), to: left.map((x) => ({ p: x.p, name: x.name })) }).catch(() => null)
      : { ok: true as const, link: '', got: Object.fromEntries(left.map((x) => [x.p, { ok: false as const, why: 'It goes out once Tile OS is published' }])) }
    /* (no signal: it stays "Sending", and goes when the signal is back) */
    if (!r) continue
    const at = new Date().toISOString()
    S().commit((x) => {
      const y = x.chat.find((z) => z.id === id)
      y?.to?.forEach((t) => {
        const g = r.ok ? r.got[t.p] : left.some((l) => l.p === t.p) ? { ok: false as const, why: r.why } : undefined
        if (!g) return
        delete t.why; delete t.own
        if (g.ok) t.went = at
        else { t.why = g.why || 'WhatsApp didn’t take it'; if ('own' in g && g.own) t.own = true }
      })
    }, undefined, { undo: false })
    if (r.ok) for (const t of left) { const g = r.got[t.p]; if (g && !g.ok && 'own' in g && g.own) own.push(ownText(S(), id, t, r.link)) }
  }
  askOwn(own)
}
/** his words, with the job they're about in front */
export const onJob = (s: Pick<Store, 'jobs'>, jobId: string, words: string) => `${s.jobs[jobId]?.name || 'Your job'}: ${words}`
/** the same, for his own WhatsApp: the job, the words and the page */
export function ownText(s: Store, id: string, t: Pick<SentTo, 'p' | 'name'>, link: string): OwnMsg {
  const m = s.chat.find((x) => x.id === id)!, see = m.media?.length || m.file ? seeWords(m) : ''
  return { name: t.name, phone: t.p, text: [onJob(s, m.jobId, m.text || whatOf(m)), see && link ? `${see}: ${link}` : ''].filter(Boolean).join('\n\n'), mark: { t: 'chat', id, p: t.p } }
}
/** from his own WhatsApp instead: its page is asked for again */
export async function fromMine(id: string): Promise<void> {
  const s = S(), m = s.chat.find((x) => x.id === id), left = (m?.to || []).filter((x) => x.own || x.why || failedOn(s, id, x.p))
  if (!m || !left.length) return
  const link = m.media?.length || m.file ? (await REAL.chatLink?.(m.jobId, id).catch(() => null)) || '' : ''
  askOwn(left.map((t) => ownText(S(), id, t, link)))
}
const failedOn = (s: Pick<Store, 'notices'>, id: string, p: string) => !!s.notices.find((x) => x.id === lineId(id, p))?.wa?.failed

/** how far it got with each of them: "Read", "Sending". bad: it isn't with him, and why */
export function gotOf(s: Pick<Store, 'notices'>, m: Msg & Partial<ChatMsg>): { name: string; as: SentTo['as']; word: string; bad?: string; own?: boolean }[] {
  return (m.to || []).map((t) => {
    const n = s.notices.find((x) => x.id === lineId(m.id, t.p)), name = first(t.name)
    if (t.mine) return { name, as: t.as, word: 'Sent on WhatsApp' }
    if (n?.wa?.failed || t.why) return { name, as: t.as, word: '', bad: n?.wa?.failed || t.why, own: t.own }
    if (n) return { name, as: t.as, word: lineState(n) || 'Sent' }
    /* (nothing came back in three minutes: said, with the button) */
    if (!t.went && Date.now() - Date.parse(m.at || '') > 3 * 60_000) return { name, as: t.as, word: '', bad: 'It didn’t go out' }
    return { name, as: t.as, word: t.went ? 'Sent' : 'Sending' }
  })
}
/** the ones of mine that never got off (the app closed right then, no signal): off they go, up to a couple of hours after. Later than
 *  that it may not be true anymore: it says it didn't go, and whoever wrote it decides */
export function sendLeft() {
  const s = S(), me = meOf(s.role), day = Date.now() - 2 * 3600_000
  /* (by hand, nothing goes later by itself: what wasn't sent says so, with its button) */
  if (!REAL.chatSend || handNow()) return
  const ids = s.chat.filter((m) => m.who === me && Date.parse(m.at) > day && !m.deleted && m.to?.some((t) => !t.went && !t.mine && !t.why && !s.notices.some((x) => x.id === lineId(m.id, t.p)))).map((m) => m.id)
  if (ids.length) void sendOut(ids)
}

let watching = false
export function watchChat() {
  if (watching || typeof window === 'undefined') return
  watching = true
  setTimeout(sendLeft, 5000)
  setTimeout(mailLeft, 8000)
  window.addEventListener('online', () => setTimeout(sendLeft, 1500))
  /* (Dec 30) the tile paperwork came by email: what waited for it is up again */
  let t: ReturnType<typeof setTimeout> | undefined
  const paper = () => { t = undefined; wakeForPaper() }
  setTimeout(paper, 6000)
  useStore.subscribe((st, prev) => { if (st.files !== prev.files && !t) t = setTimeout(paper, 1200) })
}

/* ---------------- in the Inbox: what we wrote each other about a job, a line for each ---------------- */
export type JobRow = { jobId: string; name: string; last: Msg & Partial<ChatMsg>; t: number; unread: number; away: boolean }
/** (what's said on WhatsApp is there under whoever said it, the way it is on the phone: features/wachat) */
export function jobRows(s: Has & Pick<Store, 'jobs'>, withAway = false): JobRow[] {
  const me = meOf(s.role), out = s.role === 'client', ids = new Set<string>([...Object.keys(s.messages).filter((k) => s.messages[k]?.length), ...s.chat.map((m) => m.jobId)])
  return Array.from(ids).flatMap((jobId): JobRow[] => {
    const job = s.jobs[jobId], all = written(s, jobId), us = all.filter((m) => (out ? theirs(m) : !m.to?.length)), last = us[us.length - 1]
    if (!job || !last) return []
    /* put away: till something new is said in it */
    const mark = s.seen?.[seenKey(jobId, me)], away = !!mark?.away && mark.away >= all.length
    return away && !withAway ? [] : [{ jobId, name: job.name, last, t: timeOf(last), unread: unreadUs(s, jobId), away }]
  }).sort((a, b) => b.t - a.t)
}
export function putJobAway(jobId: string, on: boolean) {
  const s0 = S(), k = seenKey(jobId, meOf(s0.role)), n = written(s0, jobId).length
  s0.commit((x) => { x.seen ||= {}; x.seen[k] = on ? { n, away: n } : { n } }, on ? 'Archived' : 'Back in the inbox', { sub: on ? 'It comes back when something new is said in it.' : undefined, undo: true })
}
/** bold, with a 1, till it's opened again */
export function markJobUnread(jobId: string) {
  const s0 = S(), k = seenKey(jobId, meOf(s0.role)), n = written(s0, jobId).length
  s0.commit((x) => { x.seen ||= {}; x.seen[k] = { ...(x.seen[k] || { n }), unread: true, away: undefined } }, undefined, { undo: false })
}

/* ---------------- who gets it ---------------- */
/** (Dec 29, 16:57, Jacob: "You have to go into the chat, you have to press who, what, when, where. The second it becomes a multi-step
 *  process, it defeats the purpose") Nobody is asked. What's written in a job's chat stays between us, every time it's opened; one tap
 *  on "To Sam" and it goes to him. Never the other way around: a word about someone can't reach him because of what the box was on */
export type Aud = { key: string; label: string; as: 'gc' | 'crew' | 'us'; to: OnIt[]; hint?: string }
export const andNames = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
export function audsOf(s: Store, jobId: string): Aud[] {
  const { gc, crew } = peopleOn(s, jobId), on = gc.filter((x) => x.on)
  const one = (x: OnIt): Aud => ({ key: x.p, label: x.name, as: x.as, to: [x], hint: x.as === 'crew' ? 'Installer' : x.role || 'Contractor' })
  return [
    ...(on.length > 1 ? [{ key: 'gc', label: andNames(on.map((x) => first(x.name))), as: 'gc' as const, to: on, hint: 'Each in his own chat' }] : []),
    ...gc.map(one), ...crew.map(one),
    { key: 'us', label: 'Only us', as: 'us', to: [], hint: 'Stays in Tile OS' },
  ]
}
/** the ones outside a message goes on to in one tap: the contractor (or the ones ticked), the installer */
export const outOf = (auds: Aud[]): Aud[] => { const gc = auds.find((a) => a.as === 'gc'), crew = auds.find((a) => a.as === 'crew'); return [gc, crew].filter((a): a is Aud => !!a) }
/** picked while the chat is open, and for a few minutes after */
const PICKED = new Map<string, { key: string; at: number }>()
export const pickAud = (jobId: string, key: string) => { PICKED.set(jobId, { key, at: Date.now() }) }
export function audNow(jobId: string, auds: Aud[]): Aud {
  const x = PICKED.get(jobId)
  return (x && auds.find((a) => a.key === x.key)) || auds.find((a) => a.key === 'us')!
}
/** opened again, a while after: between us */
export const freshAud = (jobId: string) => { const x = PICKED.get(jobId); if (x && Date.now() - x.at > 10 * 60_000) PICKED.delete(jobId) }
/** his WhatsApp. (Dec 30) by hand (lib/wahand): his own chat, on this phone. Sent by Tile OS: the job's chat, on him, and someone who
 *  isn't on it (a designer, a store) in his own */
export function goWhatsApp(jobId: string, phone: string) {
  if (handNow()) return openWhatsAppTo(phone, '')
  const s = useStore.getState(), p = ten(phone), aud = audsOf(s, jobId).find((a) => a.as !== 'us' && a.to.length === 1 && a.to[0].p === p)
  if (aud) { pickAud(jobId, aud.key); s.open({ t: 'chat', jobId }) } else openWhatsAppTo(phone, '')
}
