/* (Dec 29, 13:07, Jacob: "I exited and it didn't save… It needs to be 100% perfect") While he films, it's on the phone second by second.
 * Stopped the usual way, the video is saved whole and these are let go of. The app closed in the middle of it (a call, a dead battery,
 * the phone let go of it): the next time Tile OS opens, what was filmed till then is saved, the same as if he had pressed Stop */
import { useStore } from '@/tileos/store'
import { delLocal, getLocal, keysLocal, putLocal } from '@/tileos/lib/localdb'
import { wholeVideo } from '@/tileos/lib/mp4whole'
import { dropClip, heldFor, keepClip, takeBack } from './clips'
import { filmed } from './job/fill'

export type Roll = { id: string; jobId: string; /** what it came with (Site visit, Added) */ from: string; /** it's for that day's update */ update?: string; name: string; type: string; when: number; /** the update it went into */ entry?: string }
const OF = (id: string) => `roll:${id}`, BIT = (id: string, part: number, n: number) => `roll-bit:${id}:${String(part).padStart(3, '0')}:${String(n).padStart(6, '0')}`, BITS = (id: string) => `roll-bit:${id}:`
/* being filmed in this page right now */
const live = new Set<string>()

export function startRoll(o: Omit<Roll, 'id' | 'when'>): Roll {
  const r: Roll = { ...o, id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, when: Date.now() }
  live.add(r.id)
  void putLocal(OF(r.id), r).catch(() => undefined)
  return r
}
/** another second of it (no room on the phone: it's still filmed, and saved when he stops) */
export const rollOn = (r: Roll, part: number, n: number, blob: Blob) => void putLocal(BIT(r.id, part, n), { blob, at: Date.now() }).catch(() => undefined)
/** the whole video is kept: these aren't needed */
export async function endRoll(r: Pick<Roll, 'id'>): Promise<void> {
  live.delete(r.id)
  await delLocal(OF(r.id)).catch(() => undefined)
  for (const k of await keysLocal(BITS(r.id)).catch(() => [] as string[])) await delLocal(k).catch(() => undefined)
}

/** it's in its update. A moment more: the update itself has to be on the phone too */
export async function rollIn(r: Roll, entry: string): Promise<void> {
  await putLocal(OF(r.id), { ...r, entry }).catch(() => undefined)
  setTimeout(() => void endRoll(r), 8_000)
}
/** he took the update back: this isn't put in again */
export async function rollBack(entry: string): Promise<void> {
  for (const key of await keysLocal('roll:').catch(() => [] as string[])) { const r = await getLocal<Roll>(key).catch(() => undefined); if (r?.entry === entry) await endRoll(r) }
}

const left = async () => { const out: Roll[] = []; for (const key of await keysLocal('roll:').catch(() => [] as string[])) { const r = await getLocal<Roll>(key).catch(() => undefined); if (r && !live.has(r.id)) out.push(r) } return out }
/** before anything goes up: what's held for one of these isn't sent on its own */
export async function rollsFirst(): Promise<void> { for (const r of await left()) if (r.update) await heldFor(r.jobId, r.name, r.when) }
let busy = false, tries = 0
/** when the app opens: one that was cut off is saved, with its day's update or with the project */
export async function rollsLeft(): Promise<void> {
  if (busy) return
  busy = true
  let more = false
  try {
    for (const r of await left()) {
      const bits = await Promise.all((await keysLocal(BITS(r.id))).map(async (k) => ({ part: k.split(':')[2], ...(await getLocal<{ blob: Blob; at: number }>(k))! })))
      const whole = r.update ? await heldFor(r.jobId, r.name, r.when) : [], size = bits.reduce((n, b) => n + b.blob.size, 0)
      /* (closed in its first seconds: there's no picture in it yet) */
      if (!whole.length && size < 20_000) { if (Date.now() - r.when > 30_000) await endRoll(r); else more = true; continue }
      /* (still being filmed in another window) */
      if (bits.length && Date.now() - bits[bits.length - 1].at < 6_000) { more = true; continue }
      /* the company's jobs aren't here yet (or the job itself is gone: two weeks) */
      if (!useStore.getState().jobs[r.jobId]) { if (Date.now() - r.when > 14 * 86_400_000) await endRoll(r); else more = true; continue }
      /* its update was kept: nothing to do */
      if (r.entry && (useStore.getState().diary[r.jobId] || []).some((e) => e.id === r.entry)) { await endRoll(r); continue }
      /* all of it was put away already, and only the update was missing: that one (an ordinary video is a hair smaller than its pieces).
         Else what there is, second by second */
      const had = whole.reduce((n, w) => n + w.size, 0) >= size * 0.95 ? (await Promise.all(whole.map((w) => takeBack(w.id)))).filter((x): x is File => !!x) : []
      if (!had.length) for (const w of whole) await dropClip(w.id)
      const parts = Array.from(new Set(bits.map((b) => b.part))), ext = /webm/i.test(r.type) ? 'webm' : 'mp4'
      const files = had.length ? had : await Promise.all(parts.map((x, i) => wholeVideo(new File(bits.filter((b) => b.part === x).map((b) => b.blob), `${r.name}${parts.length > 1 ? `-part-${i + 1}` : ''}.${ext}`, { type: r.type }))))
      if (r.update) await filmed(r.jobId, r.update, { files }); else for (const f of files) await keepClip(r.jobId, f, r.from)
      await endRoll(r)
    }
  } finally { busy = false }
  if (more && ++tries < 40) setTimeout(() => void rollsLeft(), 5_000)
}
