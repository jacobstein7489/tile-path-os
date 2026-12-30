/* Files kept with a project — the tile paperwork, plans, photos. The real app keeps them in the company's storage;
 * the preview keeps them only while the page is open (it has nowhere private to put them).
 * Photos are made smaller before they go up (a phone photo is several MB), and keep a little preview with the record
 * so a page of photos opens at once. */
import { create } from 'zustand'
import { useStore, meOf, addHist, NOW } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { toast } from '@/tileos/lib/pop'
import type { FileRec } from '@/tileos/data/jobs'

/** the preview's files, while the page is open */
const LOCAL = new Map<string, string>()
/** links to files in storage are good for ten minutes — reuse them for nine */
const LINKS = new Map<string, { url: string; at: number }>()

const isPhoto = (f: File) => /^image\/(jpeg|png|webp|heic|heif|gif)$/i.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name)
export function shrink(f: Blob, max: number, q = 0.85): Promise<Blob | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(f)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * k))
      c.height = Math.max(1, Math.round(img.height * k))
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      c.toBlob((b) => resolve(b), 'image/jpeg', q)
    }
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null) }
    img.src = url
  })
}
export const asDataUrl = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => res(''); r.readAsDataURL(b) })
/** (Dec 13) a video's first moment, as a small picture — so a video shows what it's of, like a photo does (nothing, if
 *  this browser can't play it) */
export function videoFrame(f: Blob, max = 360): Promise<Blob | null> {
  if (typeof document === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    const url = URL.createObjectURL(f)
    const v = document.createElement('video')
    let done = false
    const end = (b: Blob | null) => { if (done) return; done = true; clearTimeout(t); v.removeAttribute('src'); try { v.load() } catch { /* gone */ } URL.revokeObjectURL(url); resolve(b) }
    const t = setTimeout(() => end(null), 5000)
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.onloadedmetadata = () => { try { v.currentTime = Math.min(0.4, (v.duration || 1) / 4) } catch { end(null) } }
    v.onseeked = () => {
      const w = v.videoWidth, h = v.videoHeight
      if (!w || !h) return end(null)
      const k = Math.min(1, max / Math.max(w, h))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(w * k))
      c.height = Math.max(1, Math.round(h * k))
      const g = c.getContext('2d')
      if (!g) return end(null)
      try { g.drawImage(v, 0, 0, c.width, c.height); c.toBlob((b) => end(b), 'image/jpeg', 0.75) } catch { end(null) }
    }
    v.onerror = () => end(null)
    v.src = url
  })
}

/** (Dec 16, Jacob: "I want to upload a video to create a task from it") a few moments of a video as pictures — for the
 *  AI to look at (it reads pictures, not videos): a little in, the middle, near the end. None, if this browser can't
 *  play it */
export function videoFrames(f: Blob, at: number[] = [0.12, 0.5, 0.88], max = 1024, /** how long to try (a phone's video of a minute, eight moments: longer) */ wait = 9000): Promise<Blob[]> {
  if (typeof document === 'undefined') return Promise.resolve([])
  return new Promise((resolve) => {
    const url = URL.createObjectURL(f)
    const v = document.createElement('video')
    const out: Blob[] = []
    let done = false
    let i = 0
    const end = () => { if (done) return; done = true; clearTimeout(t); v.removeAttribute('src'); try { v.load() } catch { /* gone */ } URL.revokeObjectURL(url); resolve(out) }
    const t = setTimeout(end, wait)
    const next = () => { if (i >= at.length) return end(); try { v.currentTime = Math.max(0.05, Math.min((v.duration || 1) - 0.05, (v.duration || 1) * at[i])) } catch { end() } }
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.onloadedmetadata = next
    v.onseeked = () => {
      const w = v.videoWidth, h = v.videoHeight
      if (!w || !h) return end()
      const k = Math.min(1, max / Math.max(w, h))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(w * k))
      c.height = Math.max(1, Math.round(h * k))
      const g = c.getContext('2d')
      if (!g) return end()
      try { g.drawImage(v, 0, 0, c.width, c.height); c.toBlob((b) => { if (b) out.push(b); i++; next() }, 'image/jpeg', 0.8) } catch { end() }
    }
    v.onerror = end
    v.src = url
  })
}
/** (Dec 29) pictures out of a video at these seconds, each with its moment. One that looks the same as the one before isn't
 *  taken twice (some phones' videos can't be moved around in: every picture would be the first) */
export async function stillsAt(f: Blob, secs: number[], max = 1280): Promise<{ at: number; blob: Blob; px?: number[] }[]> {
  if (typeof document === 'undefined' || !secs.length) return []
  const url = URL.createObjectURL(f), v = document.createElement('video'), out: { at: number; blob: Blob; px?: number[] }[] = []
  v.muted = true; v.playsInline = true; v.preload = 'auto'
  const wait = (ev: string, ms: number, go: () => void) => new Promise<boolean>((res) => { const t = setTimeout(() => res(false), ms); v.addEventListener(ev, () => { clearTimeout(t); res(true) }, { once: true }); go() })
  try {
    if (!(await wait('loadeddata', 12_000, () => { v.src = url }))) return []
    let was: number[] | null = null
    for (const at of [...new Set(secs.map((x) => Math.round(x * 10) / 10))].sort((a, b) => a - b).slice(0, 40)) {
      const end = Number.isFinite(v.duration) && v.duration > 0 ? v.duration - 0.05 : at
      if (!(await wait('seeked', 4_000, () => { v.currentTime = Math.max(0.05, Math.min(end, at)) }))) continue
      const w = v.videoWidth, h = v.videoHeight, k = Math.min(1, max / Math.max(w, h, 1)), c = document.createElement('canvas'), tiny = document.createElement('canvas')
      if (!w || !h) continue
      c.width = Math.round(w * k); c.height = Math.round(h * k); tiny.width = tiny.height = 12
      c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height)
      const g = tiny.getContext('2d')!; g.drawImage(c, 0, 0, 12, 12)
      const px = Array.from(g.getImageData(0, 0, 12, 12).data).filter((_, i) => i % 4 !== 3), same: boolean = !!was && px.reduce((n, x, i) => n + Math.abs(x - was![i]), 0) / px.length < 2.5
      if (same) continue
      was = px
      const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.82))
      if (blob) out.push({ at, blob, px })
    }
  } catch { /* what there is */ } finally { v.removeAttribute('src'); try { v.load() } catch { /* gone */ } URL.revokeObjectURL(url) }
  return out
}
/** (Dec 13, Jacob: "How come I can't upload videos") what's going up right now — a video takes a while: the line at the
 *  foot of the screen says so, how far it is, and to keep the app open */
export type Sending = { id: string; name: string; size: number; video: boolean; pct?: number; at: number; /** (Dec 29) it goes by itself, nobody waits for it: only the line on top */ auto?: boolean }
export const useSending = create<{ list: Sending[] }>(() => ({ list: [] }))
const sendingSet = (fn: (l: Sending[]) => Sending[]) => useSending.setState((x) => ({ list: fn(x.list) }))
/* closing the page while one is going stops it: the browser asks first */
if (typeof window !== 'undefined') window.addEventListener('beforeunload', (e) => { if (useSending.getState().list.length) { e.preventDefault(); e.returnValue = '' } })

export type Kept = { recs: FileRec[]; problem?: string; /** (Dec 13) the ones that didn't go up (with stored: not kept) */ failed?: File[] }
/** keep files with a project; says so in its history. Storage that isn't set up yet doesn't stop the work. */
export async function keepFiles(jobId: string, list: File[], kind: FileRec['kind'], o: { quiet?: boolean; doc?: string; /** only what made it into storage (a video that didn't go up waits to try again) */ stored?: boolean; /** the history already says it (a site visit's video) */ hist?: boolean
  /** (Dec 7) a photo or a video: the room it's of, and what it came with */ room?: string; from?: string; /** (Dec 24) an estimate read into the scope: its mark */ src?: string; /** (Dec 29) nobody waits for it */ auto?: boolean; /** one file, tried more than once: its own id each time, and where its upload was going */ as?: string; keep?: { at?: string; set: (at: string) => void } } = {}): Promise<Kept> {
  const s = useStore.getState()
  const me = meOf(s.role)
  const recs: FileRec[] = []
  const failed: File[] = []
  let problem: string | undefined
  for (const f of list) {
    const id = o.as || 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
    /* a photo goes up at a sensible size, with a small preview kept on the record */
    let body: Blob = f
    let name = f.name || 'file'
    let thumb: string | undefined
    if (isPhoto(f)) {
      const big = f.size > 900_000 ? await shrink(f, 2200) : null
      if (big) { body = big; name = name.replace(/\.\w+$/, '') + '.jpg' }
      const small = await shrink(f, 360, 0.75)
      if (small) thumb = await asDataUrl(small)
    } else if (isVideoFile(f)) {
      /* (Dec 13) a video: its first moment, so it shows what it's of */
      const fr = await videoFrame(f).catch(() => null)
      if (fr) thumb = await asDataUrl(fr)
    }
    let path: string | undefined
    if (REAL.files) {
      sendingSet((l) => [...l, { id, name, size: body.size, video: isVideoFile(f), at: Date.now(), ...(o.auto ? { auto: true } : {}) }])
      try { path = await REAL.files.put(jobId, id, body, name, (pct) => sendingSet((l) => l.map((x) => (x.id === id ? { ...x, pct } : x))), o.keep) } catch (e: any) { problem = e?.message || 'Couldn’t keep the file'; failed.push(f); if (o.stored) continue } finally { sendingSet((l) => l.filter((x) => x.id !== id)) }
    } else LOCAL.set(id, URL.createObjectURL(body))
    recs.push({ id, jobId, name, size: body.size, type: body.type || f.type || 'application/octet-stream', kind, ...(path ? { path } : {}), ...(thumb ? { thumb } : {}), ...(o.doc ? { doc: o.doc } : {}), ...(o.src ? { src: o.src } : {}), ...(o.room ? { room: o.room } : {}), ...(o.from ? { from: o.from } : {}), by: me, at: NOW })
  }
  if (recs.length)
    s.commit((st) => {
      st.files.push(...recs)
      if (o.hist !== false) addHist(st, jobId, { who: me, kind: kind === 'photo' ? 'field' : 'setup', title: recs.length === 1 ? `${/^video\//i.test(recs[0].type) ? 'Video' : kind === 'photo' ? 'Photo' : 'File'} added · ${recs[0].name}` : `${recs.length} ${kind === 'photo' ? 'photos' : 'files'} added`, detail: recs.map((r) => r.name).join(', ') })
    }, problem || o.quiet ? undefined : recs.length === 1 ? `${recs[0].name} added` : `${recs.length} ${kind === 'photo' ? 'photos' : 'files'} added`)
  return { recs, problem, ...(failed.length ? { failed } : {}) }
}

/** (Dec 13) photos and videos put on something (a touch-up, a to-do): only what went up is kept — one that didn't
 *  says so, and why ("The video didn't go up · it's 2.4 GB, more than the app takes") */
export async function keepMedia(jobId: string, list: File[], from: string): Promise<FileRec[]> {
  if (!list.length) return []
  const { recs, problem, failed = [] } = await keepFiles(jobId, list, 'photo', { from, quiet: true, stored: true })
  if (problem && failed.length) toast.error(`${failed.length > 1 ? `${failed.length} of them` : isVideoFile(failed[0]) ? 'The video' : 'The picture'} didn’t go up · ${problem}`)
  return recs
}
/** (Dec 13) how many, said as what they are: "1 photo", "1 video", "3 photos and videos" */
export function mediaWords(list: { name: string; type?: string }[]): string {
  const n = list.length
  const vids = list.filter((f) => isVideoFile(f)).length
  return n === 1 ? (vids ? '1 video' : '1 photo') : vids === n ? `${n} videos` : vids ? `${n} photos and videos` : `${n} photos`
}
/** what was added, in a word or two: "Video added", "Picture added", "3 added" */
export const addedWords = (recs: { name: string; type?: string }[]) => (recs.length > 1 ? `${recs.length} added` : isVideoFile(recs[0]) ? 'Video added' : 'Picture added')

/** a link to open a kept file (or nothing, when the preview no longer has it) */
export async function fileUrl(rec: FileRec): Promise<string | undefined> {
  if (rec.path && REAL.files) {
    const hit = LINKS.get(rec.path)
    if (hit && Date.now() - hit.at < 9 * 60_000) return hit.url
    const url = await REAL.files.url(rec.path)
    LINKS.set(rec.path, { url, at: Date.now() })
    return url
  }
  return LOCAL.get(rec.id)
}

/** a kept file back as a file — to read it again (the paperwork uploaded on Get paperwork, read on Enter paperwork) */
export async function fileBlob(rec: FileRec): Promise<File | undefined> {
  try {
    const url = await fileUrl(rec)
    if (!url) return undefined
    const r = await fetch(url)
    if (!r.ok) return undefined
    const b = await r.blob()
    return new File([b], rec.name, { type: rec.type || b.type })
  } catch { return undefined }
}

/** open a kept file in a new tab */
export async function openFile(rec: FileRec) {
  /* open the tab right away (phones block a tab opened after waiting), then send it to the file */
  const tab = rec.path && REAL.files ? window.open('', '_blank') : null
  try {
    const url = await fileUrl(rec)
    if (url) {
      if (tab) tab.location.href = url
      else window.open(url, '_blank', 'noopener')
      return
    }
    tab?.close()
    toast(REAL.cloud ? 'This file isn’t in storage. Upload it again' : 'Files are only kept while the preview is open. In the real app they stay with the project')
  } catch {
    tab?.close()
    toast('Couldn’t open the file · try again')
  }
}

export const isVideoFile = (f: { name: string; type?: string }) => /^video\//i.test(f.type || '') || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name)
/** a photo or a video — what opens in the viewer you flip through */
export const isMediaFile = (f: { name: string; type?: string; kind?: string }) => f.kind === 'photo' || isImage(f) || isVideoFile(f)
/** a kept file opened right here, in the app — never a new tab: a photo or a video in the viewer (with the others it
 *  came with, to flip through), anything else (a PDF, a document) in its own window, page by page */
export async function showFile(rec: FileRec, among: FileRec[] = [rec], o: { /** what it's a picture of (a touch-up's words) — else the file's name */ cap?: string; /** where that is ("Guest bath") */ room?: string } = {}) {
  const S = useStore.getState()
  if (!isMediaFile(rec)) { S.open({ t: 'file', id: rec.id }); return }
  const list = (among.some((f) => f.id === rec.id) ? among : [rec, ...among]).filter(isMediaFile)
  const items = await Promise.all(list.map(async (p) => ({ id: p.id, kind: isVideoFile(p) ? ('video' as const) : ('photo' as const), url: (await fileUrl(p).catch(() => undefined)) || p.thumb, cap: o.cap || p.name, room: o.room, day: p.at, who: p.by })))
  S.open({ t: 'media', items, index: Math.max(0, items.findIndex((x) => x.id === rec.id)) })
}

/** take a file off a project (and out of storage — one that came on WhatsApp stays in its chat) */
export async function removeFile(rec: FileRec, /** (Dec 29) taken out of a message before it was sent: nothing to say about it */ quiet?: boolean) {
  if (rec.path && REAL.files && !/^(wa|mail)\//.test(rec.path)) { try { await REAL.files.remove(rec.path) } catch { /* the record goes either way */ } }
  LOCAL.delete(rec.id)
  const s = useStore.getState()
  s.commit((st) => {
    st.files = st.files.filter((f) => f.id !== rec.id)
    if (!quiet) addHist(st, rec.jobId, { who: meOf(st.role), kind: 'setup', title: `${rec.kind === 'photo' ? 'Photo' : 'File'} removed · ${rec.name}` })
  }, quiet ? undefined : `${rec.name} removed`, quiet ? { undo: false } : {})
}

/** the files that are one of the estimate's documents — tagged when they came in, or named like it */
/** the files that are one named document — the tile paperwork, the plans, the spec book, the finish schedule. A file
 *  given that name when it was added is it; one added without a name counts only when its file name says that one
 *  document and no other (a "spec book and finish schedule.pdf" is neither — it stays with the other files). */
const DOC_LIKE: Record<string, RegExp> = { Plans: /plan|drawing|arch|^A\d/i, 'Spec book': /spec/i, 'Finish schedule': /finish|schedule/i }
export function filesOfDoc(files: FileRec[], jobId: string, doc: string): FileRec[] {
  if (doc === 'Tile paperwork') return files.filter((f) => f.jobId === jobId && f.kind === 'paperwork')
  const mine = files.filter((f) => f.jobId === jobId && f.kind !== 'photo' && f.kind !== 'paperwork')
  const tagged = mine.filter((f) => f.doc === doc)
  if (tagged.length) return tagged
  const like = DOC_LIKE[doc]
  if (!like) return []
  const others = Object.entries(DOC_LIKE).filter(([k]) => k !== doc).map(([, r]) => r)
  return mine.filter((f) => !f.doc && (like.test(f.name) || (doc === 'Plans' && f.kind === 'plans')) && !others.some((r) => r.test(f.name)))
}
export const isPdf = (f: { name: string; type?: string }) => /pdf/i.test(f.type || '') || /\.pdf$/i.test(f.name)
export const isImage = (f: { name: string; type?: string }) => /^image\//i.test(f.type || '') || /\.(jpe?g|png|webp|gif|heic)$/i.test(f.name)

export const sizeLabel = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`)
export const KIND_LABEL: Record<FileRec['kind'], string> = { paperwork: 'Tile paperwork', plans: 'Plans and specs', photo: 'Photos', other: 'Other files' }

/** a kept file's name, changed — its kind of file stays (a PDF stays a PDF: the ".pdf" is kept if it's left off) */
export function renameFile(id: string, name: string) {
  const f0 = useStore.getState().files.find((x) => x.id === id)
  let n = name.trim()
  if (!f0 || !n || n === f0.name) return
  const ext = (f0.name.match(/\.[a-z0-9]{2,5}$/i) || [''])[0]
  if (ext && !/\.[a-z0-9]{2,5}$/i.test(n)) n += ext
  /* its new name shows right there — no pop-up for it */
  useStore.getState().commit((s) => { const f = s.files.find((x) => x.id === id); if (f) f.name = n }, undefined, { undo: false })
}
