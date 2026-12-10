/* (Dec 10, Jacob: "I tried logging a to-do. I tried attaching a picture. It didn't work. And I also want to be able to
 * drag in") — a to-do's pictures: added in its form (Add photo, dragged in, pasted), in its window (··· → Add a photo
 * or video, dragged onto it, pasted while writing a note), shown in its window as small pictures — tap one: big. Kept
 * with the project's files, like every photo. */
import * as React from 'react'
import { Camera, Play, Plus } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { keepFiles, showFile } from '@/tileos/lib/files'
import { useDrop } from '@/tileos/lib/dropfiles'
import { cn } from '@/tileos/lib/utils'
import type { FileRec } from '@/tileos/data/jobs'
import type { Task } from '@/tileos/data/work'
import { DropHint } from './formkit'

const isVideo = (f?: FileRec) => !!f && (/^video\//.test(f.type) || /\.(mov|mp4|m4v|webm|3gp)$/i.test(f.name))

/** pictures kept, then put on a to-do — or on the touch-up it became (a to-do on a project at its touch-ups goes on
 *  that list, maybe before its pictures are kept) */
export async function addTaskMedia(taskId: string, jobId: string, files: File[]) {
  if (!files.length) return
  const { recs } = await keepFiles(jobId, files, 'photo', { from: 'To-do', quiet: true })
  if (!recs.length) return
  const ids = recs.map((r) => r.id)
  useStore.getState().commit((st) => {
    const t = st.tasks.find((x) => x.id === taskId)
    if (t) { t.media = [...(t.media || []), ...ids]; return }
    const p = st.punch.find((x) => x.id === `pu-fold-${taskId}`)
    if (p) p.media = [...(p.media || []), ...ids]
  }, ids.length === 1 ? 'Picture added' : `${ids.length} pictures added`)
}
/** pictures put on a touch-up by its id (the new to-do form, at a project's touch-ups) */
export async function addPunchMedia(punchId: string, jobId: string, files: File[]) {
  if (!files.length) return
  const { recs } = await keepFiles(jobId, files, 'photo', { from: 'Touch-up', quiet: true })
  if (!recs.length) return
  useStore.getState().commit((st) => { const p = st.punch.find((x) => x.id === punchId); if (p) p.media = [...(p.media || []), ...recs.map((r) => r.id)] })
}

/** a to-do's pictures in its window: small, in a row — tap one, it opens big; + to add more */
export function TaskPhotos({ t, canAdd }: { t: Task; canAdd: boolean }) {
  const s = useStore()
  const pick = React.useRef<HTMLInputElement>(null)
  const media = (t.media || []).map((id) => s.files.find((f) => f.id === id)).filter(Boolean) as FileRec[]
  if (!media.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2" data-task-photos={media.length}>
      {media.map((f) => (
        <button key={f.id} type="button" onClick={() => void showFile(f, media, { cap: t.title })} aria-label={`Open ${f.name}`} className="relative h-[4.5rem] w-[4.5rem] overflow-hidden rounded-xl border border-line-2 bg-wash-2 max-sm:h-16 max-sm:w-16" data-task-photo={f.id}>
          {f.thumb ? <img src={f.thumb} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center bg-ink text-white">{isVideo(f) ? <Play className="h-5 w-5" /> : <Camera className="h-5 w-5" />}</span>}
          {isVideo(f) && f.thumb && <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white"><Play className="h-5 w-5" /></span>}
        </button>
      ))}
      {canAdd && (
        <>
          <input ref={pick} type="file" accept="image/*,video/*" multiple className="hidden" aria-label="Add pictures" onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; void addTaskMedia(t.id, t.jobId, l) }} />
          <button type="button" onClick={() => pick.current?.click()} aria-label="Add a picture" title="Add a picture" className="inline-flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-xl border border-dashed border-[#cfc8bc] text-muted transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 max-sm:h-16 max-sm:w-16" data-task-photo-add><Plus className="h-5 w-5" /></button>
        </>
      )}
    </div>
  )
}

/** a to-do's window takes a picture dragged onto it, or pasted while writing in it */
export function TaskDropZone({ t, on, children }: { t: Task; on: boolean; children: React.ReactNode }) {
  const drop = useDrop((f) => void addTaskMedia(t.id, t.jobId, f), { off: !on, paste: true })
  return (
    <div className={cn('relative', drop.over && 'rounded-[1.125rem]')} {...drop.props} data-task-drop>
      {children}
      <DropHint on={drop.over} words="Drop it on the to-do" />
    </div>
  )
}
