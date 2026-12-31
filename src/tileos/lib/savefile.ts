/* (Dec 29, 16:41, Jacob: "also wanna be able to download a pic, video from the system, no option yet") A photo or a video, onto the
 * device. A computer (and an Android phone): into Downloads, the browser does it. An iPhone keeps a photo or a video only through its
 * own sheet ("Save Video", or right to WhatsApp, a text, an email): the file is fetched first, then the sheet opens. That took longer
 * than Safari allows between a tap and its sheet: the button says "Save it", and the second tap opens it at once */
import * as React from 'react'
import { useStore } from '@/tileos/store'
import type { FileRec } from '@/tileos/data/jobs'
import { fileUrl } from './files'
import { toast } from './pop'
import { wholeVideo } from './mp4whole'

export type ToSave = { /** the kept file, when it's one of a project's */ rec?: FileRec; url?: string; video: boolean; name: string }
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/3gpp': '3gp' }
/** "48 Harbor Lane, Powder room, Dec 29.jpg" */
export function saveName(parts: (string | undefined)[], o: { video: boolean; type?: string; was?: string }): string {
  const said = Array.from(new Set(parts.map((x) => (x || '').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean))).join(', ').slice(0, 90)
  const ext = EXT[(o.type || '').split(';')[0].toLowerCase()] || /\.(jpe?g|png|webp|heic|gif|mp4|mov|m4v|webm|3gp)$/i.exec(o.was || '')?.[1].toLowerCase() || (o.video ? 'mp4' : 'jpg')
  return `${said || (o.video ? 'Video' : 'Photo')}.${ext}`
}
/** the same name twice: the second is "… (2)" */
export function eachOwn(names: string[]): string[] {
  const n = new Map<string, number>()
  return names.map((x) => { const k = (n.get(x) || 0) + 1; n.set(x, k); return k > 1 ? x.replace(/(\.\w+)$/, ` (${k})$1`) : x })
}
const iphone = () => typeof navigator !== 'undefined' && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) && typeof navigator.share === 'function' && typeof navigator.canShare === 'function'
/** its link, asking the browser to keep it instead of opening it */
export const keepLink = (url: string, name: string) => (/\/object\/sign\//.test(url) ? `${url}${url.includes('?') ? '&' : '?'}download=${encodeURIComponent(name)}` : url)
function byBrowser(url: string, name: string) {
  const a = document.createElement('a')
  a.href = keepLink(url, name); a.download = name; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); a.remove()
}
/** (Dec 31) a file made right here (a PO's PDF): into Downloads; an iPhone's own sheet (Files, Print, WhatsApp) */
export async function saveMade(data: Uint8Array<ArrayBuffer>, name: string, type = 'application/pdf') {
  const f = new File([data], name, { type }), url = URL.createObjectURL(f)
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  if (iphone() && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }) } catch (e) { if ((e as Error)?.name === 'NotAllowedError') window.open(url, '_blank', 'noopener') } return }
  byBrowser(url, name); toast('It’s in your Downloads')
}
/** (Dec 29, 18:54) a video filmed in the app before it was kept as an ordinary one: Photos and WhatsApp can cut it short */
async function inPieces(url: string): Promise<boolean> {
  try { const r = await fetch(url, { headers: { Range: 'bytes=0-65535' } }), read = r.body?.getReader(); if (!r.ok || !read) return false; let got = ''; while (got.length < 65_536) { const { done, value } = await read.read(); if (done) break; got += String.fromCharCode(...value.subarray(0, 65_536 - got.length)) } void read.cancel().catch(() => undefined); return got.includes('mvex') && got.includes('moof') } catch { return false }
}
/** the whole file, saying how far it is */
async function fetchFile(url: string, name: string, how: (part: number) => void): Promise<File> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(String(r.status))
  const all = Number(r.headers.get('content-length')) || 0, type = (r.headers.get('content-type') || '').split(';')[0]
  if (!r.body || !all) return new File([await r.blob()], name, { type })
  const read = r.body.getReader(), parts: BlobPart[] = []
  for (let got = 0; ;) { const { done, value } = await read.read(); if (done) break; parts.push(value as unknown as BlobPart); got += value.length; how(Math.min(1, got / all)) }
  return new File(parts, name, { type })
}

export type Saving = { /** nothing · on its way (0 to 100) · here, one more tap */ at: 'idle' | 'busy' | 'ready'; pct?: number }
export function useSaver() {
  const [st, setSt] = React.useState<Saving>({ at: 'idle' })
  const files = React.useRef<File[]>([]), live = React.useRef(true)
  React.useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  const set = (x: Saving) => { if (live.current) setSt(x) }
  const sheet = async () => {
    const list = files.current
    try { await navigator.share({ files: list }); files.current = []; set({ at: 'idle' }) }
    catch (e) { if ((e as Error)?.name === 'NotAllowedError') set({ at: 'ready' }); else { files.current = []; set({ at: 'idle' }) } }
  }
  const save = async (list: ToSave[]) => {
    if (st.at === 'busy' || !list.length) return
    if (st.at === 'ready' && files.current.length) return sheet()
    set({ at: 'busy' })
    try {
      const names = eachOwn(list.map((x) => x.name)), urls = await Promise.all(list.map(async (x) => (x.rec ? await fileUrl(x.rec).catch(() => undefined) : undefined) || x.url))
      if (urls.some((u) => !u)) { set({ at: 'idle' }); toast.error(list.length > 1 ? 'Some of them aren’t in storage yet' : 'It isn’t in storage yet. Try again in a minute'); return }
      if (!iphone()) {
        for (let i = 0; i < urls.length; i++) {
          if (list[i].video && (await inPieces(urls[i]!))) { const f = await wholeVideo(await fetchFile(urls[i]!, names[i], (p) => set({ at: 'busy', pct: Math.round(((i + p) / urls.length) * 100) }))), u = URL.createObjectURL(f); byBrowser(u, names[i]); setTimeout(() => URL.revokeObjectURL(u), 60_000) } else byBrowser(urls[i]!, names[i])
          if (urls.length > 1) await new Promise((r) => setTimeout(r, 350))
        }
        set({ at: 'idle' }); toast(list.length > 1 ? `${list.length} files are in your Downloads` : 'It’s in your Downloads')
        return
      }
      const got: File[] = []
      for (let i = 0; i < urls.length; i++) { const f = await fetchFile(urls[i]!, names[i], (p) => set({ at: 'busy', pct: Math.round(((i + p) / urls.length) * 100) })); got.push(list[i].video ? await wholeVideo(f) : f) }
      files.current = got
      if (!navigator.canShare({ files: got })) { files.current = []; set({ at: 'idle' }); window.open(urls[0]!, '_blank', 'noopener'); return }
      await sheet()
    } catch { set({ at: 'idle' }); toast.error('Couldn’t download it. Try again') }
  }
  return { st, save, /** another one is open: what was fetched isn't it */ reset: () => { files.current = []; setSt((x) => (x.at === 'idle' ? x : { at: 'idle' })) } }
}
/** a photo or video as it's shown, ready to save: its kept file when it's one, its job, room and day in its name */
export function toSave(m: { id: string; fileId?: string; url?: string; kind: 'photo' | 'video'; room?: string; day?: string; cap?: string }): ToSave | null {
  const s = useStore.getState(), rec = s.files.find((f) => f.id === (m.fileId || m.id)), video = m.kind === 'video'
  if (!rec && !m.url) return null
  return { rec, url: m.url, video, name: saveName([rec?.jobId ? s.jobs[rec.jobId]?.name : undefined, m.room || rec?.room, m.day || rec?.at], { video, type: rec?.type, was: rec?.name }) }
}
