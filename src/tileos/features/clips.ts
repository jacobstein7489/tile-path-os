/* What's filmed or taken on this phone stays on it until it's up with its project. A phone that goes into a pocket (or back to
 * Google Maps) stops an upload, and can let go of the whole app: each file is kept on the phone first, then they go up one at a
 * time, now or the next time Tile OS is open.
 * (Dec 29, 11:17, Jacob: "I want to send the raw video for the update, so David can watch the video") One that's in a day's update
 * goes to its own place in it once it's up, however much later that is. Before, one that was cut off went up to the project and
 * the update never had it */
import { useStore } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { toast } from '@/tileos/lib/pop'
import { isVideoFile, keepFiles } from '@/tileos/lib/files'
import { delLocal, getLocal, putLocal } from '@/tileos/lib/localdb'

const S = () => useStore.getState()
type Clip = { id: string; jobId: string; name: string; type: string; blob: Blob; when?: number; tries?: number; /** what it came with */ from?: string; /** a moment out of a video, not a photo he took: nothing without its update */ still?: boolean; /** a paper, not a photo */ kind?: 'photo' | 'other'; /** the recording it is (rolls) */ roll?: string }
/** where it goes in a day's update */
export type Place = { entry: string; media: string; /** its room, for the project's photos */ room?: string }
const CLIPS = 'tileos-clips', AT = (id: string) => `clip-at:${id}`, OF = (id: string) => `clip:${id}`, UP = (id: string) => `clip-up:${id}`
/* (Dec 13) the bucket takes far more than 50 MB now (the app's own limit): a video picked from the phone up to 1 GB */
const MAX = 1024 * 1024 * 1024, TWO_WEEKS = 14 * 86_400_000

const ids = async (): Promise<string[]> => { try { return (await getLocal<string[]>(CLIPS)) || [] } catch { return [] } }
/* the list is changed by one at a time: three pictures at once were writing over each other */
let line: Promise<unknown> = Promise.resolve()
const setIds = (f: (l: string[]) => string[]) => { const p = line.then(async () => putLocal(CLIPS, f(await ids()))); line = p.catch(() => undefined); return p }
async function store(jobId: string, f: File, o: { from: string; still?: boolean; kind?: Clip['kind']; roll?: string }): Promise<string> {
  const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  await putLocal(OF(id), { id, jobId, name: f.name, type: f.type, blob: f, when: Date.now(), ...o } satisfies Clip)
  await setIds((l) => [...l, id])
  return id
}
async function drop(id: string) {
  await Promise.all([OF(id), AT(id), UP(id)].map((k) => delLocal(k).catch(() => undefined)))
  await setIds((l) => l.filter((x) => x !== id)).catch(() => undefined)
}

/** keep a video with its project: now if it can, else as soon as it can */
export async function keepClip(jobId: string, f: File, from = 'Site visit') {
  if (f.size > MAX) return /* too big to keep (over 1 GB): it still went out on WhatsApp. (Dec 9) Recorded in Tile OS it never is */
  if (!REAL.files) { void keepFiles(jobId, [f], 'photo', { from, quiet: true, hist: false }); return }
  try { await store(jobId, f, { from }) } catch { void keepFiles(jobId, [f], 'photo', { from, quiet: true, stored: true, hist: false }); return }
  void sendClips()
}

/** (Dec 29) with a message in a job's chat: it starts going up while he's still writing. Its id in the project is known right away, so
 *  the message can go before it's up. Nothing: this phone couldn't keep it */
export async function clipNow(jobId: string, f: File, from: string, kind: 'photo' | 'other' = 'photo'): Promise<string | undefined> {
  if (!REAL.files || f.size > MAX) return undefined
  try { const id = await store(jobId, f, { from, kind }); void sendClips(); return `f${id}` } catch { return undefined }
}

/* ---------------- a day's update: on the phone at once, up when it's saved ---------------- */
const held = new WeakMap<File, Promise<string | undefined>>(), known = new WeakMap<File, string>()
/** a film's own id in its update: made from what's on the phone, so one that was cut off is known again */
export const filmId = (clip: string) => `v${clip}`
export const filmOf = (f: File) => { const id = known.get(f); return id && filmId(id) }
/* the ones in an update that isn't saved yet wait for it */
const waiting = new Set<string>()
export function holdClip(jobId: string, f: File, o: { still?: boolean; roll?: string } = {}): Promise<string | undefined> {
  const was = held.get(f)
  if (was) return was
  const p = (async () => {
    if (!REAL.files || f.size > MAX) return undefined
    try { const id = await store(jobId, f, { from: 'Daily update', ...o }); waiting.add(id); known.set(f, id); return id } catch { return undefined }
  })()
  held.set(f, p)
  return p
}
/** its update is saved: it goes up to its place in it. False: the phone couldn't keep it */
export async function placeClip(jobId: string, f: File, at: Place): Promise<boolean> {
  const id = await holdClip(jobId, f)
  if (!id) return false
  try { await putLocal(AT(id), at) } catch { return false }
  /* they go up in the order they're put in their update */
  await setIds((l) => [...l.filter((x) => x !== id), id]).catch(() => undefined)
  waiting.delete(id)
  return true
}
/** he took it out of the update: the phone lets go of it */
export async function letClipGo(f: File) {
  const id = await held.get(f)
  if (id) { waiting.delete(id); await drop(id) }
}
/** he pressed Stop and the app closed right then, before its update was kept: the whole video is here. It isn't sent up on its own
 *  (rolls puts it in its update). With the update it was put in already, if it was */
export async function heldFor(r: { id: string; jobId: string; name: string; when: number }): Promise<{ id: string; entry?: string }[]> {
  const out: { id: string; entry?: string }[] = []
  for (const id of await ids()) {
    const c = await getLocal<Clip>(OF(id)).catch(() => undefined)
    if (!c || c.jobId !== r.jobId || c.still || c.from !== 'Daily update' || !(c.roll ? c.roll === r.id : c.name.startsWith(r.name) && (c.when || 0) >= r.when)) continue
    waiting.add(id); out.push({ id, entry: (await getLocal<Place>(AT(id)).catch(() => undefined))?.entry })
  }
  return out
}
/** its update is here after all: it goes up to its place in it */
export const freeClip = (id: string) => { waiting.delete(id); void sendClips() }
export const dropClip = (id: string) => { waiting.delete(id); return drop(id) }
/** the app was let go of before the update was saved: the file, back in it */
export async function takeBack(id: string): Promise<File | undefined> {
  const c = await getLocal<Clip>(OF(id)).catch(() => undefined)
  if (!c) return undefined
  const f = new File([c.blob], c.name, { type: c.type })
  await delLocal(AT(id)).catch(() => undefined)
  held.set(f, Promise.resolve(id)); known.set(f, id); waiting.add(id)
  return f
}
/** a file that's on this phone still */
export async function clipFile(id: string): Promise<File | undefined> {
  const c = await getLocal<Clip>(OF(id)).catch(() => undefined)
  return c ? new File([c.blob], c.name, { type: c.type }) : undefined
}
/** it's up: the update points at the kept file, never only at a link on the phone it was taken on */
export function placeFile(jobId: string, at: Place, fileId: string) {
  S().commit((st) => {
    const m = (st.diary[jobId] || []).find((e) => e.id === at.entry)?.rooms.flatMap((r) => r.media || []).find((x) => x.id === at.media)
    if (!m) return
    m.fileId = fileId
    if (m.url?.startsWith('blob:')) delete m.url
  }, undefined, { undo: false })
}

/* ---------------- up they go ---------------- */
let sending = false, again = false
/* nothing goes before the updates that weren't saved are back: theirs wait */
let ready: Promise<unknown> = Promise.resolve()
export const clipsAfter = (p: Promise<unknown>) => { ready = p.catch(() => undefined) }
export async function sendClips() {
  if (!REAL.files) return
  if (sending) { again = true; return }
  sending = true
  try {
    await ready
    do { again = false; for (const id of await ids()) if (!waiting.has(id) && navigator.onLine !== false) await sendOne(id) } while (again)
  } finally { sending = false }
}
async function sendOne(id: string) {
  const c = await getLocal<Clip>(OF(id)).catch(() => undefined), at = await getLocal<Place>(AT(id)).catch(() => undefined)
  if (!c || (c.still && !at)) return drop(id)
  const there = !at || (S().diary[c.jobId] || []).some((e) => e.id === at.entry), tries = c.tries || 0
  /* its update isn't here (yet, or it was undone): asked a few times, then it's the project's alone */
  if (!there && tries < 3) { await putLocal(OF(id), { ...c, tries: tries + 1 }).catch(() => undefined); return }
  /* it was up already, and the app closed before it could say so */
  const as = `f${c.id}`, done = S().files.find((f) => f.id === as)
  if (done) { if (at && there) placeFile(c.jobId, at, done.id); return drop(id) }
  const keep = { at: await getLocal<string>(UP(id)).catch(() => undefined), set: (x: string) => void putLocal(UP(id), x).catch(() => undefined) }
  const { recs, problem } = await keepFiles(c.jobId, [new File([c.blob], c.name, { type: c.type })], c.kind || 'photo', { from: c.from || 'Site visit', quiet: true, stored: true, hist: false, auto: true, as, keep, ...(at?.room ? { room: at.room } : {}) })
  if (recs[0]) { if (at && there) placeFile(c.jobId, at, recs[0].id); return drop(id) }
  /* never let go of because the signal was bad a few times: two weeks */
  if (Date.now() - (c.when || Date.now()) > TWO_WEEKS) return drop(id)
  if (!tries && at) toast.error(`A ${isVideoFile(c) ? 'video' : 'photo'} of ${S().jobs[c.jobId]?.name || 'a job'} didn’t go up yet${problem ? ` · ${problem}` : ''}. It’s on this phone, and it goes by itself the next time Tile OS is open`)
  await putLocal(OF(id), { ...c, when: c.when || Date.now(), tries: tries + 1 }).catch(() => undefined)
}
