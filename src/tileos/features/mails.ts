/* (Dec 30, Jacob: "are we going to connect all emails?… everything should be in one place… nothing should be lost") The emails about
 * jobs, in the app. The server brings them in (lib/mailin.server); here: who sees one, the conversations in the Inbox, putting one on a
 * job by hand, taking one out, and answering from Tile OS. It's worked out the way the server does it (lib/mailjob).
 *   - The office and the site manager see what's on a job. A bill: only the books and the owners. A price: not the site manager. An
 *     installer's or a contractor's own login: nothing. */
import { useStore, addHist, meOf, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { md, TODAY } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Notice } from '@/tileos/data/work'
import type { FileRec } from '@/tileos/data/jobs'
import { dayHere, type WaFile } from '@/lib/wajob'
import { bareSubject, filesGoIn, filesWord, gistOf, guessMail, low, mailFile, nameFor, whoMail, type KeptMail, type MailData, type MailPerson } from '@/lib/mailjob'
import { noticeTime } from './messages'
import { emailAnswer } from './mailout'

const S = () => useStore.getState()
export type Mail = Notice & { mail: KeptMail }
export const isMail = (n: Notice): n is Mail => !!n.mail
const hidden = ['crew', 'client']
export const maySeeMail = (s: Pick<Store, 'role'>, n: Notice, me: PersonKey): boolean => !!n.mail && !n.mail.out && !hidden.includes(s.role) && (!n.for || n.for.includes(me)) && (s.role === 'accounting' ? n.kind === 'money' : s.role !== 'site' || n.mail.topic !== 'price')
/** new for this person: theirs, written to him. One that didn't go out is new for whoever wrote it */
export const mailNew = (n: Notice, me: PersonKey): boolean => !!n.unread && !!n.mail && (n.mail.echo ? n.mail.state === 'failed' && n.mail.by === me : !n.mail.whose || n.mail.whose === me)

/* ---------------- what it goes by ---------------- */
let was: unknown[] = [], kept: MailData | undefined
/** the same as the server's, made once for as long as nothing in it changed */
export function mailData(s: Store): MailData {
  const now = [s.jobs, s.clients, s.team, s.designers, s.suppliers, s.pos, s.ipos, s.notices, s.rules]
  if (kept && now.every((x, i) => x === was[i])) return kept
  was = now
  const met: NonNullable<MailData['met']> = {}, boxes = new Set<string>()
  /* (a mailbox something came in at is ours, switched off since or not) */
  for (const n of s.notices) if (n.mail?.box) boxes.add(low(n.mail.box))
  for (const n of s.notices) if (n.mail && n.jobId && !n.mail.out && !n.mail.echo) { const x = (met[low(n.mail.from)] ||= { name: n.mail.name, jobs: [] }); if (!x.jobs.includes(n.jobId)) x.jobs.push(n.jobId) }
  const e = s.rules.email || {}
  kept = { jobs: s.jobs as any, clients: s.clients as any, team: s.team as any, designers: s.designers as any, suppliers: s.suppliers as any, pos: [...s.pos.map((p) => ({ id: p.id, jobId: p.jobId, supplier: p.supplier })), ...s.ipos.map((p) => ({ id: p.id, jobId: p.jobId }))], own: [e.other, e.estimates, e.invoices, ...Object.keys(s.rules.mailIn?.on || {}), ...boxes].filter((x): x is string => !!x), met }
  return kept
}
/** who's on an email that isn't one of us */
export function outsideOf(s: Store, m: Pick<KeptMail, 'from' | 'name' | 'to' | 'cc' | 'echo'>): MailPerson[] {
  const D = mailData(s), all = [...(m.echo ? [] : [{ email: m.from, name: m.name }]), ...(m.to || []), ...(m.cc || [])]
  return all.filter((p, i) => p.email && whoMail(D, p.email).as !== 'ours' && all.findIndex((x) => low(x.email) === low(p.email)) === i).map((p) => ({ email: low(p.email), name: nameFor(D, p) }))
}
/** what they are on the job, in a word: "Designer", "Contractor", the store's name */
export const partOfMail = (s: Store, m: KeptMail): string => { const w = whoMail(mailData(s), m.from); return w.as === 'store' && (w.part === m.name || !w.part) ? 'Store' : w.part || '' }

/* ---------------- the conversations ---------------- */
export type MailTalk = { key: string; items: Mail[]; last: Mail; /** who it's with */ name: string; who?: PersonKey; subject: string; jobId?: string; unread: number; t: number; away: boolean; whose?: PersonKey }
const awayKey = (id: string, me: PersonKey) => `u:${id}|${me}`
export function talkOf(s: Store, th: string): Mail[] {
  const me = meOf(s.role)
  return s.notices.filter((n): n is Mail => n.mail?.th === th && maySeeMail(s, n, me)).sort((a, b) => noticeTime(a, 0) - noticeTime(b, 0))
}
/** every conversation this login sees, the newest first: one line each, whoever answered */
export function mailTalks(s: Store, withAway = false): MailTalk[] {
  const me = meOf(s.role), by = new Map<string, Mail[]>()
  for (const n of s.notices) if (isMail(n) && maySeeMail(s, n, me)) { const l = by.get(n.mail.th); if (l) l.push(n); else by.set(n.mail.th, [n]) }
  const out: MailTalk[] = []
  by.forEach((list, key) => {
    const items = [...list].sort((a, b) => noticeTime(a, 0) - noticeTime(b, 0)), last = items[items.length - 1], away = items.every((n) => !!s.seen?.[awayKey(n.id, me)]?.away)
    if (away && !withAway) return
    const theirs = [...items].reverse().find((n) => !n.mail.echo), with_ = theirs ? { name: theirs.mail.name || theirs.mail.from, who: theirs.by } : { name: (last.mail.us ? last.mail.name : last.mail.to?.[0]?.name || last.mail.to?.[0]?.email) || 'An email', who: undefined }
    out.push({ key, items, last, name: with_.name, who: with_.who, subject: bareSubject(items[0].mail.subject), jobId: [...items].reverse().find((n) => n.jobId && s.jobs[n.jobId])?.jobId, unread: items.filter((n) => mailNew(n, me)).length, t: noticeTime(last, 0), away, whose: theirs?.mail.whose as PersonKey | undefined })
  })
  return out.sort((a, b) => b.t - a.t)
}
export function readMails(items: Notice[]) {
  const me = meOf(S().role), ids = new Set(items.filter((n) => mailNew(n, me) || (n.unread && n.mail?.echo && n.mail.state !== 'failed')).map((n) => n.id))
  if (ids.size) S().commit((x) => { x.notices.forEach((n) => { if (ids.has(n.id)) n.unread = false }) }, undefined, { undo: false })
}
export function unreadMail(items: Notice[]) {
  const id = [...items].reverse().find((n) => !n.mail?.echo)?.id
  if (id) S().commit((x) => { const n = x.notices.find((y) => y.id === id); if (n) n.unread = true }, undefined, { undo: false })
}
export function archiveMails(items: Notice[], on: boolean) {
  const me = meOf(S().role), ids = new Set(items.map((n) => n.id))
  S().commit((x) => {
    x.seen ||= {}
    for (const id of ids) { if (on) x.seen[awayKey(id, me)] = { n: 0, away: 1 }; else delete x.seen[awayKey(id, me)] }
    if (on) x.notices.forEach((n) => { if (ids.has(n.id)) n.unread = false })
  }, on ? 'Archived' : 'Back in the inbox', { undo: true })
}

/* ---------------- its files ---------------- */
/** one of its files as a kept file (in a job or not): what the viewer takes */
export function mailRec(s: Store, n: Mail, f: WaFile): FileRec {
  return (s.files.find((r) => r.id === `${n.id}.${f.i}`) || mailFile(n, f, { jobId: '', day: md(dayHere(n.mail.at) || TODAY), who: whoSays(s, n) })) as FileRec
}
/** whoever wrote it, by the name we go by */
export const whoSays = (s: Pick<Store, 'team'>, n: Mail) => (n.mail.echo ? PEOPLE[n.mail.by as PersonKey]?.short || n.mail.name || 'Us' : n.mail.name || n.mail.from)

/* ---------------- on a job, by hand ---------------- */
/** the jobs it may be, the likeliest first */
export function mailChoices(s: Store, items: Mail[]): string[] {
  const D = mailData(s), out = new Set<string>()
  for (const n of [...items].reverse()) {
    const m = n.mail, people = outsideOf(s, m).map((p) => whoMail(D, p.email)), g = guessMail(D, { subject: m.subject, words: m.body, names: (m.files || []).map((f) => f.name || ''), people })
    if (g.job) out.add(g.job)
    g.among.forEach((id) => out.add(id)); people.forEach((p) => p.jobs.forEach((id) => out.add(id)))
  }
  return [...out].filter((id) => s.jobs[id])
}
/** what came with these emails, as the job's files: not one that's there already (the same paper in every answer), not a bill's */
function recsOf(s0: Store, items: Mail[], jobId: string): FileRec[] {
  const have = s0.files.filter((f) => f.jobId === jobId)
  return items.filter((n) => filesGoIn({ ...n.mail, out: false })).flatMap((n) => (n.mail.files || []).map((f) => mailFile(n, f, { jobId, day: md(dayHere(n.mail.at) || TODAY), who: whoSays(s0, n) }) as FileRec)).filter((r, i, l) => !have.some((x) => x.id !== r.id && x.name === r.name && x.size === r.size) && l.findIndex((x) => x.name === r.name && x.size === r.size) === i)
}
/** the whole conversation is about this job: it's in its chat, and what came with it in its files. What comes in it from now on follows */
export function putMail(th: string, jobId: string) {
  const s0 = S(), items = s0.notices.filter((n): n is Mail => n.mail?.th === th), job = s0.jobs[jobId]
  if (!job || !items.length) return
  const ids = new Set(items.map((n) => n.id)), recs = recsOf(s0, items.filter((n) => !n.for), jobId)
  const news = recs.filter((r) => !s0.files.some((x) => x.id === r.id && x.jobId === jobId)), from = [...items].reverse().find((n) => news.some((r) => r.id.startsWith(`${n.id}.`)))
  s0.commit((s) => {
    s.notices.forEach((n) => { if (n.mail && ids.has(n.id)) { n.jobId = jobId; n.mail.how = 'hand'; delete n.mail.out } })
    recs.forEach((r) => { const cur = s.files.find((x) => x.id === r.id); if (cur) { cur.jobId = jobId; delete cur.readOn } else s.files.push(r) })
    if (news.length && from) addHist(s, jobId, { who: (from.mail.by || 'system') as PersonKey, kind: news.some((r) => r.kind === 'paperwork') ? 'material' : 'field', title: `${filesWord(news)} · ${whoSays(s0, from)} by email` })
  }, `It’s on ${job.name}`, { undo: true })
}
/** not about a job: it leaves Tile OS (it's still in the mailbox), and so does the rest of its conversation */
export function mailOut(th: string) {
  const ids = new Set(S().notices.filter((n) => n.mail?.th === th).map((n) => n.id))
  S().commit((s) => {
    s.notices.forEach((n) => { if (n.mail && ids.has(n.id)) { n.mail.out = true; n.unread = false; delete n.jobId } })
    s.files = s.files.filter((f) => !ids.has(f.id.replace(/\.\d+$/, '')))
  }, 'Taken out of Tile OS', { sub: 'It’s still in your email.', undo: true })
}
/** only the owners see this conversation, or everyone again */
export function mailPrivate(th: string, on: boolean) {
  const me = meOf(S().role), owners = S().team.filter((m) => m.role === 'owner' && m.status !== 'off').map((m) => m.key as PersonKey), few = Array.from(new Set([...owners, me]))
  const items = S().notices.filter((n): n is Mail => n.mail?.th === th), jobId = items.find((n) => n.jobId)?.jobId, back = !on && jobId ? recsOf(S(), items, jobId) : []
  S().commit((s) => {
    const ids = new Set<string>()
    s.notices.forEach((n) => { if (n.mail?.th !== th || n.mail.topic === 'money') return; ids.add(n.id); if (on) n.for = few; else delete n.for })
    /* (a paper in the job's files is there for everyone on the job) */
    if (on) s.files = s.files.filter((f) => !ids.has(f.id.replace(/\.\d+$/, '')))
    else back.forEach((r) => { if (!s.files.some((x) => x.id === r.id)) s.files.push(r) })
  }, on ? 'Only the owners see it now' : 'Everyone on the job sees it', { undo: true })
}

/* ---------------- answering ---------------- */
/** who an answer goes to: whoever wrote last, with a copy to the others outside who were on it */
export function answerTo(s: Store, items: Mail[]): { to: MailPerson[]; cc: MailPerson[]; on: Mail } | null {
  const seen = items.filter((n) => !n.mail.us && n.mail.state !== 'failed'), theirs = [...seen].reverse().find((n) => !n.mail.echo), on = theirs || seen[seen.length - 1]
  if (!on) return null
  const all = outsideOf(s, on.mail), to = theirs ? all.filter((p) => p.email === low(on.mail.from)) : all.slice(0, 1)
  return to.length ? { to, cc: all.filter((p) => !to.some((x) => x.email === p.email)), on } : null
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** in the conversation right away, and off by email behind it. Its files go when they're up */
export function answerMail(th: string, text: string, o: { /** files of the job that go with it */ atts?: string[] } = {}): string | null {
  const s = S(), items = talkOf(s, th), a = answerTo(s, items), me = meOf(s.role)
  if (!a || (!text.trim() && !o.atts?.length)) return null
  const id = `mail.o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, last = a.on, subject = bareSubject(last.mail.subject)
  s.commit((x) => {
    x.notices.forEach((n) => { if (n.mail?.th === th && !n.mail.echo && n.unread) n.unread = false })
    x.notices.unshift({
      id, ...(last.jobId ? { jobId: last.jobId } : {}), text: `${PEOPLE[me]?.short || 'Us'}: ${subject || 'An email'}`, when: 'Just now', kind: last.kind === 'money' ? 'money' : 'field', unread: false, by: me, ...(last.for ? { for: Array.from(new Set([...last.for, me])) } : {}),
      mail: { from: low(x.rules.email?.other || REAL.email || ''), name: PEOPLE[me]?.name || 'Us', to: a.to, ...(a.cc.length ? { cc: a.cc } : {}), subject: `Re: ${subject}`, body: text.trim(), at: new Date().toISOString(), th, ...(last.mail.box ? { box: last.mail.box } : {}), echo: true, by: me, ...(last.mail.topic ? { topic: last.mail.topic } : {}), ...(last.mail.how ? { how: last.mail.how } : {}), state: 'sending', ...(o.atts?.length ? { atts: o.atts } : {}) },
    } as Notice)
  }, undefined, { undo: false })
  void sendMail(id)
  return id
}
const going = new Set<string>()
export async function sendMail(id: string): Promise<void> {
  if (going.has(id)) return
  going.add(id)
  const mark = (f: (m: KeptMail, n: Notice) => void) => S().commit((x) => { const n = x.notices.find((y) => y.id === id); if (n?.mail) f(n.mail, n) }, undefined, { undo: false })
  const no = (why: string) => mark((m, n) => { m.state = 'failed'; m.why = why; n.unread = true })
  try {
    const n = S().notices.find((x) => x.id === id) as Mail | undefined
    if (!n?.mail.state) return
    if (n.mail.state === 'failed') mark((m, y) => { m.state = 'sending'; delete m.why; y.unread = false })
    /* what goes with it is on its way up: a few minutes at the most */
    const want = n.mail.atts || []
    let recs: FileRec[] = []
    for (let i = 0; want.length && i < 120; i++) { recs = want.map((x) => S().files.find((f) => f.id === x)).filter((f): f is FileRec => !!f && (!REAL.files || !!f.path)); if (recs.length === want.length) break; await wait(1500) }
    if (recs.length < want.length) return no('The files didn’t go up')
    const items = S().notices.filter((x): x is Mail => x.mail?.th === n.mail.th && x.id !== id && !x.mail.us), on = [...items].filter((x) => !!x.mail.mid && Date.parse(x.mail.at) <= Date.parse(n.mail.at)).sort((a, b) => Date.parse(b.mail.at) - Date.parse(a.mail.at))[0]
    const files = recs.filter((r) => !!r.path).map((r) => ({ path: r.path!, name: r.name, type: r.type }))
    const r = await emailAnswer({ id, to: (n.mail.to || []).map((p) => p.email), cc: (n.mail.cc || []).map((p) => p.email), subject: n.mail.subject, text: n.mail.body, box: n.mail.box, ...(on?.mail.mid ? { answer: { mid: on.mail.mid, refs: on.mail.refs } } : {}), ...(on ? { under: { who: whoSays(S(), on), day: md(dayHere(on.mail.at) || TODAY), words: on.mail.body } } : {}), files })
    if (!r.ok) return no(r.why)
    mark((m) => { delete m.state; delete m.why; m.from = r.from; if (recs.length) { m.files = recs.map((f, i) => ({ i, path: f.path || '', type: f.type, size: f.size, name: f.name })); delete m.atts } })
  } finally { going.delete(id) }
}
/** the ones of mine that never got off (the app closed right then): off they go, up to two hours after. Later than that it says it didn't go */
export function mailLeft() {
  const s = S(), me = meOf(s.role)
  if (!REAL.mail) return
  for (const n of s.notices) if (n.mail?.state === 'sending' && n.mail.by === me && !going.has(n.id)) { if (Date.now() - Date.parse(n.mail.at) < 2 * 3600_000) void sendMail(n.id); else S().commit((x) => { const y = x.notices.find((z) => z.id === n.id); if (y?.mail) { y.mail.state = 'failed'; y.mail.why = 'It didn’t go out'; y.unread = true } }, undefined, { undo: false }) }
}
export { bareSubject, gistOf, filesWord }
