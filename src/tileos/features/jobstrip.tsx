/* A project's little picture (its newest photo, else its initials), and its name on top of a to-do's window. */
import { Building2, Navigation } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { type Job } from '@/tileos/data/model'
import type { Media } from '@/tileos/data/field'
import { useFileSrc } from '@/tileos/lib/mediasrc'
import { directionsTo } from './pin'
import { FitLine } from '@/tileos/components/ui/fit'
import { WIN_ROUND } from './winhead'

/** the job's newest photo (or video) from its daily updates */
export function newestMedia(s: ReturnType<typeof useStore.getState>, jobId: string): Media | undefined {
  for (const e of s.diary[jobId] || []) for (const r of e.rooms || []) { const m = (r.media || []).find((x) => x.kind !== 'video') || (r.media || [])[0]; if (m) return m }
  return undefined
}
export function Thumb({ m }: { m: Media }) {
  const rec = useStore((s) => (m.fileId ? s.files.find((f) => f.id === m.fileId) : undefined))
  const kept = useFileSrc(rec)
  const url = rec ? kept : m.url
  if (!url) return <Building2 className="h-5 w-5 text-ink-2" />
  return m.kind === 'video' ? <video src={url} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={url} alt="" className="h-full w-full object-cover" />
}
/** a project's tile: its newest photo — or its initials ("GT", or the house number "114") */
export function initialsOf(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean)
  if (!w.length) return '·'
  if (/^\d/.test(w[0])) return w[0].replace(/[^\d]/g, '').slice(0, 4) || w[0].slice(0, 2)
  return ((w[0][0] || '') + (w[1]?.[0] || '')).toUpperCase()
}
export function ProjectTile({ job, size = 40, className }: { job: Job; size?: number; className?: string }) {
  const m = useStore((s) => newestMedia(s, job.id))
  const txt = initialsOf(job.name)
  return (
    <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-[0.75rem] bg-[#edebe6] font-display font-bold tracking-[-0.02em] text-[#514e48] shadow-[inset_0_0_0_1px_rgba(31,28,22,.05)]', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * (txt.length > 2 ? 0.3 : 0.36)) }} data-project-tile={m ? 'photo' : 'initials'} aria-hidden>
      {m ? <Thumb m={m} /> : txt}
    </span>
  )
}
/** a to-do's job on its window's first line: its name (tap it: the project). (Dec 28) Where it stands and how far are on the
 *  project; Directions is with the window's other buttons */
export function JobName({ job, onOpen }: { job: Job; onOpen: () => void }) {
  return <button type="button" onClick={onOpen} className="min-w-0 rounded-sm text-left text-[0.9375rem] font-semibold text-ink underline-offset-[0.1875rem] hover:underline" aria-label={`${job.name}. Open the project`} data-win-place data-win-project data-job-strip={job.id}><FitLine text={job.name} data-job-strip-name /></button>
}
export function JobDirections({ job }: { job: Job }) {
  const href = directionsTo(job)
  if (!href) return null
  return <a href={href} target={/^https?:/.test(href) ? '_blank' : undefined} rel="noopener noreferrer" className={WIN_ROUND} aria-label="Directions" title="Directions" data-win-directions data-win-band-act><Navigation /></a>
}
