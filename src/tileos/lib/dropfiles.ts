/* (Dec 10) Pictures and videos brought in without the file picker: dragged in — from the computer, or from another
 * window (WhatsApp, an email, a website) — or pasted (a picture that was copied). One way for every place that takes
 * them: a to-do, a touch-up, the touch-ups form. A picture dragged off a web page comes as its address: it's fetched
 * when the site lets it, else the pop-up says how to bring it in. A drop that misses never opens the picture over the
 * app (guardDrops). */
import * as React from 'react'
import { toast } from './pop'

const PIC = /\.(jpe?g|png|gif|webp|heic|heif|bmp)$/i
const VID = /\.(mov|mp4|m4v|webm|3gp)$/i
const isMedia = (f: File, video: boolean) => /^image\//.test(f.type) || PIC.test(f.name) || (video && (/^video\//.test(f.type) || VID.test(f.name)))

/** whether a drag carries what could be a picture: files, or a picture off a web page */
export const dragHasMedia = (dt: DataTransfer | null | undefined) => !!dt && Array.from(dt.types || []).some((t) => t === 'Files' || t === 'text/uri-list' || t === 'text/html')

/** what a drop holds, read while it's still there (it's gone once the drop is over): its files, or a picture's address */
function readDrop(dt: DataTransfer, video: boolean): { files: File[]; others: number; src?: string } {
  const all = Array.from(dt.files || [])
  const files = all.filter((f) => isMedia(f, video))
  if (all.length) return { files, others: all.length - files.length }
  const html = dt.getData('text/html') || ''
  const img = html.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1]
  const uri = (dt.getData('text/uri-list') || '').split(/\r?\n/).find((l) => l && !l.startsWith('#'))
  return { files: [], others: 0, src: (img || uri || '').replace(/&amp;/g, '&') || undefined }
}
/** a picture off a web page, by its address — when the site lets it be fetched */
async function fetchPicture(src: string, video: boolean): Promise<File | null> {
  try {
    const r = await fetch(src)
    if (!r.ok) return null
    const b = await r.blob()
    if (!/^image\//.test(b.type) && !(video && /^video\//.test(b.type))) return null
    const ext = (b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '') || 'jpg'
    const name = decodeURIComponent((src.split(/[?#]/)[0].split('/').pop() || '').trim())
    return new File([b], PIC.test(name) || VID.test(name) ? name : `picture.${ext}`, { type: b.type })
  } catch { return null }
}
/** the pictures (and videos) in a drop — call it in the drop itself, before anything waits */
export function takeDrop(dt: DataTransfer, onFiles: (f: File[]) => void, video = true) {
  const d = readDrop(dt, video)
  if (d.files.length) { onFiles(d.files); if (d.others) toast(`${d.others} ${d.others === 1 ? 'file' : 'files'} left out`, { description: 'Only pictures and videos go here.' }); return }
  if (d.others) { toast('Only pictures and videos go here'); return }
  if (!d.src) return
  void fetchPicture(d.src, video).then((f) => {
    if (f) onFiles([f])
    else toast('That picture didn’t come through', { description: 'Copy it and paste it here, or save it and drag it in.' })
  })
}
/** the pictures in a paste (a copied picture) — none when it's words (the words paste as usual) */
export function pastedMedia(e: React.ClipboardEvent | ClipboardEvent, video = true): File[] {
  return Array.from(e.clipboardData?.files || []).filter((f) => isMedia(f, video)).map((f, i) => (f.name && f.name !== 'image.png' ? f : new File([f], `pasted-${Date.now().toString(36)}${i ? '-' + i : ''}.${(f.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, { type: f.type })))
}
/** a place pictures can be dropped on (or pasted into): its handlers, and whether a drag is over it now — to show it */
export function useDrop(onFiles: (f: File[]) => void, o: { video?: boolean; off?: boolean; paste?: boolean } = {}) {
  const [over, setOver] = React.useState(false)
  const depth = React.useRef(0)
  const take = React.useRef(onFiles)
  take.current = onFiles
  const video = o.video !== false
  if (o.off) return { over: false, props: {} as Record<string, never> }
  const props = {
    onDragEnter: (e: React.DragEvent) => { if (!dragHasMedia(e.dataTransfer)) return; e.preventDefault(); e.stopPropagation(); depth.current++; setOver(true) },
    onDragOver: (e: React.DragEvent) => { if (!dragHasMedia(e.dataTransfer)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy' },
    onDragLeave: (e: React.DragEvent) => { if (!dragHasMedia(e.dataTransfer)) return; e.stopPropagation(); depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false) },
    onDrop: (e: React.DragEvent) => { if (!dragHasMedia(e.dataTransfer)) return; e.preventDefault(); e.stopPropagation(); depth.current = 0; setOver(false); takeDrop(e.dataTransfer, (f) => take.current(f), video) },
    ...(o.paste ? { onPaste: (e: React.ClipboardEvent) => { const f = pastedMedia(e, video); if (f.length) { e.preventDefault(); take.current(f) } } } : {}),
  }
  return { over, props }
}
/** a drop anywhere else does nothing — the browser would open the picture over the app (and leave it) */
let guarded = false
export function guardDrops() {
  if (guarded || typeof window === 'undefined') return
  guarded = true
  const files = (e: DragEvent) => Array.from(e.dataTransfer?.types || []).includes('Files')
  window.addEventListener('dragover', (e) => { if (files(e)) e.preventDefault() })
  window.addEventListener('drop', (e) => { if (files(e)) e.preventDefault() })
}

/** a picked file as a small picture (while it's being added — before it's kept). (Dec 13) A video: its first moment */
export function useFileUrl(f?: File): string | undefined {
  const [url, setUrl] = React.useState<string>()
  React.useEffect(() => {
    if (f && (/^video\//.test(f.type) || VID.test(f.name))) {
      let u = ''
      let live = true
      setUrl(undefined)
      void import('./files').then((m) => m.videoFrame(f)).then((b) => { if (live && b) { u = URL.createObjectURL(b); setUrl(u) } }).catch(() => { /* no picture of it here */ })
      return () => { live = false; if (u) URL.revokeObjectURL(u) }
    }
    if (!f || !/^image\//.test(f.type)) { setUrl(undefined); return }
    const u = URL.createObjectURL(f)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [f])
  return url
}
