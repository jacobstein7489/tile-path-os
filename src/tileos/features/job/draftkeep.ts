/* (Dec 29) An update he hasn't saved yet stays on the phone: what's marked, what he said, the pictures and the video. A phone can let
 * go of the whole app between two jobs; back in it, it's all there. Today's only: a day later it's let go, and a video in it goes to
 * its project by itself */
import * as React from 'react'
import { TODAY } from '@/tileos/lib/today'
import { delLocal, getLocal, putLocal } from '@/tileos/lib/localdb'
import type { Media } from '@/tileos/data/field'
import { clipsAfter, holdClip, sendClips, takeBack } from '../clips'
import { fillAll, fillLeft } from './fill'
import { rollsFirst, rollsLeft } from '../rolls'
import { begun, fileOf, useDrafts, type Draft } from './update'

const KEY = 'tileos-drafts'
type Kept = { day: string; drafts: Record<string, Draft>; /** each file's own on the phone (clips) */ clips: Record<string, string> }
const each = (d: Draft, f: (l: Media[]) => Media[]): Draft => ({ ...d, photos: Object.fromEntries(Object.entries(d.photos).map(([k, l]) => [k, f(l)])) })

async function write() {
  const all = Object.fromEntries(Object.entries(useDrafts.getState()).filter(([, d]) => begun(d))), clips: Kept['clips'] = {}
  if (!Object.keys(all).length) return delLocal(KEY)
  for (const [jobId, d] of Object.entries(all)) for (const m of Object.values(d.photos).flat()) { const f = fileOf[m.id], id = f && (await holdClip(jobId, f)); if (id) clips[m.id] = id }
  /* (a link to a file in this page's memory means nothing later) */
  const drafts = Object.fromEntries(Object.entries(all).map(([k, d]) => [k, each(d, (l) => l.map((m) => { const { url, ...rest } = m; return url && !url.startsWith('blob:') ? m : (rest as Media) }))]))
  await putLocal(KEY, { day: TODAY, drafts, clips } satisfies Kept)
}
/* one at a time, a moment after the last change */
let last: Promise<unknown> = Promise.resolve(), soon: ReturnType<typeof setTimeout> | undefined
const keepNow = () => { clearTimeout(soon); last = last.then(write).catch(() => undefined) }
const keep = () => { clearTimeout(soon); soon = setTimeout(keepNow, 400) }

async function bringBack() {
  const k = await getLocal<Kept>(KEY).catch(() => undefined)
  if (!k || k.day !== TODAY) return
  const back: Record<string, Draft> = {}
  for (const [jobId, d] of Object.entries(k.drafts)) {
    const photos: Draft['photos'] = {}
    for (const [key, l] of Object.entries(d.photos)) {
      const got: Media[] = []
      for (const m of l) {
        if (m.fileId) { got.push(m); continue }
        const f = k.clips[m.id] ? await takeBack(k.clips[m.id]) : undefined
        if (f) { fileOf[m.id] = f; got.push({ ...m, url: URL.createObjectURL(f) }) }
      }
      if (got.length) photos[key] = got
    }
    back[jobId] = { ...d, photos }
  }
  /* (one started since then stays as it is) */
  useDrafts.setState((x) => ({ ...back, ...x }))
}

/** in the app, always: what's not saved comes back, what's kept on this phone goes up when it opens, comes back, or gets its signal */
export function KeptOnPhone() {
  React.useEffect(() => {
    clipsAfter(bringBack().then(rollsFirst))
    const off = useDrafts.subscribe(keep), go = () => { void sendClips(); void fillAll(); void rollsLeft() }
    const seen = () => { if (document.visibilityState === 'visible') go(); else keepNow() }
    const t = setTimeout(() => { void sendClips(); void fillLeft(); void rollsLeft() }, 4000)
    window.addEventListener('online', go)
    document.addEventListener('visibilitychange', seen)
    return () => { off(); clearTimeout(t); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', seen) }
  }, [])
  return null
}
