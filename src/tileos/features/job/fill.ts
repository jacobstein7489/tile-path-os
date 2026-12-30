/* (Dec 29, 13:07, Jacob: "I took a video and I don't have time to wait till it uploads and everything. I gotta be able to upload and
 * move on to the next thing… I exited and it didn't save… It needs to be 100% perfect")
 * Stop is all there is to do. The update is saved that second, with the whole video in it; the camera closes and he goes to the next
 * job. What he said is written down and put on the rooms by itself, here, while he does something else.
 *   the video is on the phone before it says saved (clips), and goes up by itself
 *   what's still to fill in is on the phone too: the app closed in the middle, no signal in the basement: it goes on from there
 *   it couldn't: the update says so, with one button to try again. The video is in it either way */
import { useStore, meOf } from '@/tileos/store'
import { showPop } from '@/tileos/lib/pop'
import { TODAY, addDays, isoFromLabel } from '@/tileos/lib/today'
import { fileBlob } from '@/tileos/lib/files'
import { delLocal, getLocal, putLocal } from '@/tileos/lib/localdb'
import type { Piece } from '@/tileos/components/ui/voice'
import type { DiaryEntry, Media } from '@/tileos/data/field'
import { clipFile, filmOf, holdClip, letClipGo } from '../clips'
import { dropUpdate, sendDailyUpdate } from '../flows'
import { rollBack } from '../rolls'
import { firstFilm, needsStart } from '../progress'
import { readWalk, wordsOf, type Filmed } from '../videoread'
import { clearDraft, fileOf, inputOf, keepDailyMedia, mediaId, noteOf, panel, upsOf, useDrafts } from './update'

const S = () => useStore.getState()
/** one film still to be read: which update it's in, its files on this phone, and what was written down of it so far */
type Todo = { id: string; entry: string; jobId: string; day: string; /** its first update, on a job that was going already */ first?: boolean; clips: string[]; /** the video's own id in the update */ film?: string; pieces?: Piece[]; lost?: boolean; tries?: number; when: number }
const KEY = 'tileos-fill'
/* what this page still has in its hands: his words as they're written down, the pictures put aside, the files */
const live = new Map<string, Filmed>()

/* the list, on the phone: changed by one at a time. (No room to keep it there: in this page only) */
let mem: Todo[] | undefined, line: Promise<unknown> = Promise.resolve()
const todos = async (): Promise<Todo[]> => (mem ||= (await getLocal<Todo[]>(KEY).catch(() => undefined)) || [])
const change = (f: (l: Todo[]) => Todo[]) => (line = line.then(async () => { mem = f(await todos()); await (mem.length ? putLocal(KEY, mem) : delLocal(KEY)).catch(() => undefined) }))
const put = (t: Todo) => change((l) => l.map((x) => (x.id === t.id ? t : x)))
const drop = (t: Todo) => { live.delete(t.id); return change((l) => l.filter((x) => x.id !== t.id)) }
const entryOf = (jobId: string, id: string) => (S().diary[jobId] || []).find((e) => e.id === id)

/** he pressed Stop (or picked a video): saved, with whatever he marked before it */
export async function filmed(jobId: string, day: string, from: Filmed): Promise<string> {
  if (!S().jobs[jobId] || !from.files.length) return ''
  /* its window is open under the camera: what's typed in it goes in first, and it closes. He's on his way */
  const w = panel.current
  if (w?.jobId === jobId && w.changed()) w.save()
  const top = S().modals[S().modals.length - 1]
  if (top?.t === 'daily' && top.jobId === jobId) S().close()
  const s = S(), job = s.jobs[jobId]
  const d0 = useDrafts.getState()[jobId], d = d0 && d0.day === day && !d0.entry ? d0 : { marks: {}, photos: {} as Record<string, Media[]>, read: undefined }
  const first = firstFilm(s, jobId), his = (s.diary[jobId] || []).find((e) => e.by === meOf(s.role) && (isoFromLabel(e.date) || TODAY) === day)
  const take = (f: File, kind: Media['kind']): Media => { const id = (kind === 'video' && filmOf(f)) || mediaId(); fileOf[id] = f; return { id, kind, url: URL.createObjectURL(f), cap: f.name.replace(/\.[^.]+$/, '') } }
  const films: Media[] = from.kept ? [{ id: `k${from.kept.id}`, kind: 'video', cap: from.kept.name.replace(/\.[^.]+$/, ''), fileId: from.kept.id }]
    : [...from.files.map((f) => take(f, 'video')), ...(from.pics || []).map((f) => take(f, 'photo'))]
  const input = inputOf(s, job, day, { ...d, photos: { ...d.photos, '*': [...(d.photos['*'] || []), ...films] } }, { first, old: true, note: noteOf(d.read), done: d.read?.done, blocked: !!d.read?.stops, shortage: !!d.read?.short, change: !!d.read?.change })
  const entry: string = sendDailyUpdate(jobId, { ...input, filling: true, ...(his ? { into: his.id } : { undo: () => unfilm(jobId, entry) }) })
  clearDraft(jobId)
  if (!entry) return ''
  const id = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
  live.set(id, from)
  const clips = from.kept ? [] : (await Promise.all(from.files.map((f) => holdClip(jobId, f)))).filter((x): x is string => !!x)
  await change((l) => [...l, { id, entry, jobId, day, ...(first ? { first } : {}), clips, ...(films.length && films.filter((m) => m.kind === 'video').length === 1 ? { film: films.find((m) => m.kind === 'video')!.id } : {}), when: Date.now() }])
  void keepDailyMedia(jobId, entry, upsOf(input.rooms))
  void fillAll()
  return entry
}

/** Undo: the update goes, with what it marked, and so does the video on the phone */
function unfilm(jobId: string, entry: string) {
  const files = (entryOf(jobId, entry)?.rooms || []).flatMap((r) => r.media).map((m) => fileOf[m.id]).filter((x): x is File => !!x)
  dropUpdate(jobId, entry)
  files.forEach((f) => void letClipGo(f))
  void rollBack(entry)
  void change((l) => l.filter((x) => x.entry !== entry))
}

/* ---------------- by itself ---------------- */
let going = false, again = false, soon: ReturnType<typeof setTimeout> | undefined
export async function fillAll(): Promise<void> {
  if (going) { again = true; return }
  going = true
  try { do { again = false; for (const t of [...(await todos())]) await one(t).catch((e) => { console.error('update not filled in', e); return put({ ...t, tries: (t.tries || 0) + 1 }) }) } while (again) } finally { going = false }
  /* one that's waiting is tried again while the app is open: a little longer each time */
  const wait = (await todos()).map((t) => t.tries || 0)
  clearTimeout(soon)
  /* (a check can make the wait short) */
  if (wait.length) soon = setTimeout(() => void fillAll(), (globalThis as { __fillWait?: number }).__fillWait || Math.min(120_000, 8_000 * (Math.min(...wait) + 1)))
}
/** the video itself: in this page, on this phone, or up with the project already */
async function filesFor(t: Todo, e: DiaryEntry): Promise<File[]> {
  const had = live.get(t.id)?.files
  if (had?.length) return had
  const kept = (await Promise.all(t.clips.map((c) => clipFile(c)))).filter((x): x is File => !!x)
  if (kept.length) return kept
  const films = e.rooms.flatMap((r) => r.media).filter((m) => m.kind === 'video'), here = films.map((m) => fileOf[m.id]).filter((x): x is File => !!x)
  if (here.length) return here
  const ids = films.flatMap((m) => (m.fileId ? [m.fileId] : [])), recs = S().files.filter((f) => ids.includes(f.id))
  return (await Promise.all(recs.map((r) => fileBlob(r)))).filter((x): x is File => !!x)
}
async function one(t: Todo): Promise<void> {
  const e = entryOf(t.jobId, t.entry), job = S().jobs[t.jobId], tries = t.tries || 0
  /* its update isn't here (yet, or he took it back) */
  if (!e || !job) { if (tries >= 4) await drop(t); else await put({ ...t, tries: tries + 1 }); return }
  /* filled in from somewhere else */
  if (!e.filling) { await drop(t); return }
  if (e.filling.no) return
  const later = async (why: string) => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    if (tries >= 6) { await drop(t); cant(t, why); return }
    await put({ ...t, tries: tries + 1 })
  }
  const roomsNow = () => (S().rooms[t.jobId] || []).filter((r) => r.surfaces.length), files = await filesFor(t, e)
  if (!t.pieces) {
    if (!files.length) return later('The video isn’t on this phone')
    const w = await wordsOf(job, roomsNow(), { files, heard: live.get(t.id)?.heard })
    if (w.lost && !w.pieces.length && tries < 4) return later('It couldn’t write down what you said')
    t = { ...t, pieces: w.pieces, ...(w.lost ? { lost: true } : {}) }
    await put(t)
  }
  const r = await readWalk(job, roomsNow(), S().diary[t.jobId], t.day, t.pieces!, files, live.get(t.id)?.stills, { plain: tries >= 2, lost: t.lost })
  if (!r.ok) { if (r.again) return later(r.why); await drop(t); cant(t, r.why); return }
  const { got } = r, photos: Record<string, Media[]> = {}, film = t.film || (() => { const l = e.rooms.flatMap((x) => x.media).filter((m) => m.kind === 'video'); return l.length === 1 ? l[0].id : undefined })()
  got.read.rooms?.forEach((x) => { if (x.clip && film) x.clip.of = film; else delete x.clip })
  got.pics.forEach((p) => { const id = mediaId(); fileOf[id] = p.file; void holdClip(t.jobId, p.file, { still: true }); photos[p.key] = [...(photos[p.key] || []), { id, kind: 'photo', url: URL.createObjectURL(p.file), cap: p.file.name.replace(/\.[^.]+$/, '') }] })
  const input = inputOf(S(), S().jobs[t.jobId], t.day, { marks: got.marks, photos, read: got.read }, { first: t.first, old: true, note: noteOf(got.read), done: got.read.done, blocked: !!got.read.stops, shortage: !!got.read.short, change: !!got.read.change })
  await drop(t)
  const more = (await todos()).some((x) => x.entry === t.entry)
  if (sendDailyUpdate(t.jobId, { ...input, into: t.entry, auto: true, ...(more ? { filling: true } : {}) })) { void keepDailyMedia(t.jobId, t.entry, upsOf(input.rooms)); if (!more) tell(t) }
}
/** he's told once, in a line, unless he's filming or looking at it */
function tell(t: Todo) {
  const s = S(), top = s.modals[s.modals.length - 1]
  if (s.modals.some((m) => m.t === 'video') || (top?.t === 'daily' && top.jobId === t.jobId)) return
  const e = entryOf(t.jobId, t.entry), rooms = (e?.rooms || []).filter((r) => r.say || r.items.length).map((r) => r.room), n = rooms.length
  /* (its first one: what's done went in as done before today, on no bill and no pay) */
  const old = e?.before?.length ? ' Put in as done before today.' : ''
  showPop({ news: true, title: `${s.jobs[t.jobId]?.name || 'It'} is filled in`, sub: `${n ? `${rooms.slice(0, 2).join(', ')}${n > 2 ? ` and ${n - 2} more` : ''}.` : ''}${old} Tap to look it over.`.trim(), open: () => S().open({ t: 'daily', jobId: t.jobId, day: t.day, entry: t.entry }) })
}
function cant(t: Todo, why: string) {
  S().commit((s) => { const e = (s.diary[t.jobId] || []).find((x) => x.id === t.entry); if (e?.filling) e.filling = { no: why.replace(/\.$/, '') } }, undefined, { undo: false })
}
/** Try again, on the update itself */
export async function fillAgain(jobId: string, entry: string): Promise<void> {
  const e = entryOf(jobId, entry)
  if (!e) return
  S().commit((s) => { const x = (s.diary[jobId] || []).find((y) => y.id === entry); if (x) x.filling = {} }, undefined, { undo: false })
  if (!(await todos()).some((t) => t.entry === entry)) await change((l) => [...l, { id: `t${Date.now().toString(36)}`, entry, jobId, day: isoFromLabel(e.date) || TODAY, ...(needsStart(S(), jobId) ? { first: true } : {}), clips: [], when: Date.now() }])
  void fillAll()
}
/** when the app opens: one of his that's waiting with nobody working on it (another phone, or this one lost its list): from the
 *  video that's up with the project */
export async function fillLeft(): Promise<void> {
  const s = S(), me = meOf(s.role), list = await todos()
  for (const [jobId, l] of Object.entries(s.diary)) for (const e of l || []) {
    if (!e.filling || e.filling.no || e.by !== me || (isoFromLabel(e.date) || '') < addDays(TODAY, -3) || list.some((t) => t.entry === e.id) || Date.now() - Number(e.id.slice(1)) < 15 * 60_000) continue
    if (e.rooms.some((r) => r.media.some((m) => m.kind === 'video' && m.fileId))) await fillAgain(jobId, e.id)
  }
  void fillAll()
}
