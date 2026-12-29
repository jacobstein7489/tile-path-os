/* (Dec 26, Jacob: "when I send a video, I can't see it in Tile OS… this video should go into the project, so it should be
 * saved. Every time someone sends a video, it should be part of the collection") a WhatsApp message's photos, videos and
 * papers, in the app: which project they're in, put there, moved, taken out. The company's server does the same by
 * itself every minute (lib/wamedia.server), with nobody's app open; both work it out the same way (lib/wajob) and make
 * the same record, so a file is never in a project twice. */
import { useStore, addHist, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { md, TODAY } from '@/tileos/lib/today'
import type { Notice } from '@/tileos/data/work'
import type { FileRec } from '@/tileos/data/jobs'
import type { PersonKey } from '@/tileos/data/model'
import { dayHere, fileRec, filesOf, forProject, fromWords, guessJob, guessTalk, histLine, SMALL, whoIs, withFiles, type Guess, type WaData, type WaFile, type WaMsg } from '@/lib/wajob'

const S = () => useStore.getState()
const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)
const DAY = 864e5
const dataOf = (s: Store): WaData => ({ jobs: s.jobs as any, clients: s.clients as any, team: s.team as any, crewDays: s.crewDays as any })
const asMsg = (n: Notice): WaMsg => ({ id: n.id, jobId: n.jobId, wa: n.wa! })
/** a message's files that are kept */
export const waFiles = (n: Notice): WaFile[] => (n.wa ? filesOf(n.wa) : [])
/** the ones that belong in a project: photos, videos, papers (not a voice note, not a sticker) */
export const projectFiles = (n: Notice): WaFile[] => waFiles(n).filter((f) => forProject(f, n.wa!.type))
/** how many of its files aren't here yet */
export const missingOf = (n: Notice): number[] => { const have = new Set(waFiles(n).map((f) => f.i)); return (n.wa?.media || []).map((_, i) => i).filter((i) => !have.has(i)) }
const ageOf = (n: Notice) => Date.now() - (Date.parse(n.wa?.at || '') || Date.now())

/** one of its files as a kept file (in a project or not): what the viewer and the player take */
export function recOf(s: Store, n: Notice, f: WaFile): FileRec {
  const id = `${n.id}.${f.i}`
  const day = dayHere(n.wa?.at) || TODAY
  const who = whoIs(dataOf(s), n.wa?.from)
  return (s.files.find((r) => r.id === id) || fileRec({ id: n.id, at: md(day) }, f, { jobId: '', by: (n.wa?.echo ? n.wa.by : who.key) || '', from: fromWords(n.wa!, who.name) })) as FileRec
}
/** the project its files are in now */
export const savedIn = (s: Pick<Store, 'files' | 'jobs'>, n: Notice): string | undefined => {
  const f = projectFiles(n)[0]
  const id = f && s.files.find((r) => r.id === `${n.id}.${f.i}`)?.jobId
  return id && s.jobs[id] ? id : undefined
}
/** nobody knows yet which project: to be asked (not one from weeks ago, not one someone said is for no project) */
export const undecided = (s: Store, n: Notice): boolean => !!n.wa && projectFiles(n).length > 0 && !n.wa.filed && !savedIn(s, n) && ageOf(n) < 14 * DAY
export const guessFor = (s: Store, n: Notice): Guess => guessJob(dataOf(s), asMsg(n), s.notices.filter((x) => x.wa && ten(x.wa.from) === ten(n.wa!.from)).map(asMsg))

/** the projects to pick from: what it looks like, then every one they're on */
export function choicesFor(s: Store, n: Notice): string[] {
  const g = guessFor(s, { ...n, jobId: undefined })
  return Array.from(new Set([...(g.job ? [g.job] : []), ...g.among, ...whoIs(dataOf(s), n.wa?.from).jobs])).filter((id) => s.jobs[id])
}

/** what to ask: the messages whose project nobody can tell, the ones sent together (20 minutes) once, under the last of
 *  them. One that can be told goes in by itself in a moment: not asked */
export function asksOf(s: Store, items: Notice[]): Map<string, Notice[]> {
  const out = new Map<string, Notice[]>()
  let cur: Notice[] = []
  const t = (n: Notice) => Date.parse(n.wa!.at || '')
  for (const n of items) {
    if (!undecided(s, n) || (ageOf(n) < 3 * 60_000 && guessFor(s, n).job)) continue
    const p = cur[cur.length - 1]
    if (p && t(n) - t(p) > 20 * 60_000) { out.set(p.id, cur); cur = [] }
    cur.push(n)
  }
  if (cur.length) out.set(cur[cur.length - 1].id, cur)
  return out
}

/** put these messages' files in a project (or move them there) */
export function saveIn(list: Notice[], jobId: string, how: NonNullable<Guess['how']> = 'hand') {
  const s0 = S()
  const job = s0.jobs[jobId]
  const ids = new Set(list.filter((n) => n.wa && projectFiles(n).length).map((n) => n.id))
  if (!job || !ids.size) return
  const recs = list.flatMap((n) => projectFiles(n).map((f) => ({ ...recOf(s0, n, f), jobId })))
  const who = whoIs(dataOf(s0), list[0].wa!.from)
  s0.commit((s) => {
    s.notices.forEach((n) => { if (n.wa && ids.has(n.id)) { n.jobId = jobId; n.wa.filed = jobId; n.wa.how = how } })
    recs.forEach((r) => { const cur = s.files.find((x) => x.id === r.id); if (cur) cur.jobId = jobId; else s.files.push(r) })
    addHist(s, jobId, { who: ((list[0].wa!.echo ? list[0].wa!.by : who.key) || 'system') as PersonKey, kind: 'field', title: histLine(list.flatMap(projectFiles), fromWords(list[0].wa!, who.name)) })
  /* (it says so right under them: no pop-up) */
  }, undefined, { undo: false })
}
/** (Dec 29) these messages are about this job: they're in its chat, and their photos and videos in its photos */
export function putInJob(list: Notice[], jobId: string, how: NonNullable<Guess['how']> = 'hand') {
  const ids = new Set(list.map((n) => n.id)), files = list.filter((n) => projectFiles(n).length)
  if (!S().jobs[jobId]) return
  if (files.length) saveIn(files, jobId, how)
  S().commit((s) => { s.notices.forEach((n) => { if (n.wa && ids.has(n.id)) { n.jobId = jobId; n.wa.how = how } }) }, undefined, { undo: false })
}
/** about no job at all: it stays with the person, and isn't asked again */
export function noJob(list: Notice[]) {
  const ids = new Set(list.map((n) => n.id))
  if (list.some((n) => projectFiles(n).length)) keepOut(list)
  S().commit((s) => { s.notices.forEach((n) => { if (n.wa && ids.has(n.id)) { delete n.jobId; n.wa.filed = 'none' } }) }, undefined, { undo: false })
}
/** not for a project (or out of the one it's in): the chat keeps them, no project shows them, and it isn't asked again */
export function keepOut(list: Notice[]) {
  const ids = new Set(list.map((n) => n.id))
  const recs = new Set(list.flatMap((n) => projectFiles(n).map((f) => `${n.id}.${f.i}`)))
  S().commit((s) => {
    s.notices.forEach((n) => { if (n.wa && ids.has(n.id)) n.wa.filed = 'none' })
    s.files = s.files.filter((f) => !recs.has(f.id))
  }, undefined, { undo: false })
}

/** (Dec 29) words that came or went before they were put in a job's chat by the server (lib/waplace): the last two weeks' */
function settleWords() {
  const s = S(), D = dataOf(s), open = s.notices.filter((n) => n.wa && !n.jobId && !n.wa.ask && !n.wa.pick && !n.wa.waiting && n.wa.filed !== 'none' && !withFiles(n.wa as WaMsg['wa']) && ageOf(n) < 14 * DAY)
  if (!open.length) return
  const all = s.notices.filter((n) => n.wa && !n.wa.ask).map((n) => ({ ...asMsg(n), wa: { ...n.wa! } })) as WaMsg[], by = new Map<string, WaMsg[]>(), found = new Map<string, Guess>()
  all.forEach((m) => { const k = ten(m.wa.from); by.set(k, [...(by.get(k) || []), m]) })
  for (const n of open.sort((a, b) => ageOf(b) - ageOf(a))) {
    const chat = by.get(ten(n.wa!.from)) || [], me = chat.find((m) => m.id === n.id), g = me ? guessTalk(D, me, chat) : undefined
    if (me && g?.job) { me.jobId = g.job; me.wa.how = g.how; found.set(n.id, g) }
  }
  if (found.size) S().commit((x) => { x.notices.forEach((n) => { const g = found.get(n.id); if (g && n.wa && !n.jobId) { n.jobId = g.job; n.wa.how = g.how } }) }, undefined, { undo: false })
}
/** one just sent from here: into its job's chat right away */
export function placeOne(id: string, jobId?: string) {
  const s = S(), n = s.notices.find((x) => x.id === id)
  if (!n?.wa || n.jobId) return
  const g = jobId ? { job: jobId, how: 'hand' as const } : guessTalk(dataOf(s), asMsg(n), s.notices.filter((x) => x.wa && !x.wa.ask && ten(x.wa.from) === ten(n.wa!.from)).map(asMsg))
  if (g.job) s.commit((x) => { const y = x.notices.find((z) => z.id === id); if (y?.wa && !y.jobId) { y.jobId = g.job; y.wa.how = g.how } }, undefined, { undo: false })
}
/** words from someone who's on a job (or more), and nobody can tell which it's about */
export const lost = (s: Store, n: Notice): boolean => !!n.wa && !n.wa.echo && !n.jobId && !n.wa.pick && n.wa.filed !== 'none' && !withFiles(n.wa as WaMsg['wa']) && !SMALL.test((n.wa.heard || n.wa.body || '').trim()) && ageOf(n) < 14 * DAY && whoIs(dataOf(s), n.wa.from).jobs.length > 0

/** every message whose project is known now goes in it — the ones it can't tell are asked in the chat */
export function settle() {
  const s = S()
  if (!REAL.cloud || !REAL.admin) return
  settleWords()
  const go = new Map<string, { job: string; how: Guess['how']; list: Notice[] }>()
  for (const n of s.notices.filter((x) => undecided(s, x) && (x.wa!.done || x.wa!.echo) && ageOf(x) < 7 * DAY)) {
    const g = guessFor(s, n)
    if (!g.job) continue
    /* the ones sent together go in together: one line in the project's history */
    const k = [g.job, g.how, ten(n.wa!.from), !!n.wa!.echo].join('|')
    const at = go.get(k)
    if (at) at.list.push(n); else go.set(k, { job: g.job, how: g.how, list: [n] })
  }
  go.forEach((x) => saveIn(x.list, x.job, x.how))
}

const asking = new Set<string>()
/** its files that aren't here yet, asked for now: nothing said when they came, else why not */
export async function getFiles(n: Notice): Promise<string | undefined> {
  if (!REAL.waMedia || asking.has(n.id)) return undefined
  asking.add(n.id)
  try {
    const got: WaFile[] = []
    let why = ''
    for (const i of missingOf(n)) { const r = await REAL.waMedia({ notice: n.id, n: i }).catch(() => null); if (r?.ok) got.push(r.file); else why = r?.why || 'No connection' }
    if (got.length) S().commit((s) => { const x = s.notices.find((y) => y.id === n.id); if (x?.wa) putFiles(x.wa, got) }, undefined, { undo: false })
    return why || undefined
  } finally { asking.delete(n.id) }
}
/** new ones written on the message, with the ones it has */
export function putFiles(wa: NonNullable<Notice['wa']>, got: WaFile[]) {
  const files = [...filesOf(wa).filter((f) => !got.some((g) => g.i === f.i)), ...got].sort((a, b) => a.i - b.i)
  if (files.length) { wa.files = files; wa.kept = files.map((f) => f.path) }
}
