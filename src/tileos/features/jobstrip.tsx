/* (Dec 22, Jacob: "The detailed page… we can make something much nicer") A to-do's job on top of its window: its
 * latest photo from the daily updates, its name, where it stands and how far, and Directions — tap it: the project.
 * Under the facts, what else is open for you at the same job, one line each (tap one: it opens in its place). */
import * as React from 'react'
import { Building2, Navigation } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { STAGE_LABEL, type Job } from '@/tileos/data/model'
import type { Media } from '@/tileos/data/field'
import type { Task } from '@/tileos/data/work'
import { useFileSrc } from '@/tileos/lib/mediasrc'
import { directionsTo } from './pin'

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
/** where the job stands, in a word or two: its stage, or On hold (why is on the project) */
export const standWords = (j: Job) => (j.hold ? 'On hold' : STAGE_LABEL[j.stage] || 'Project')

export function JobStrip({ job, onOpen }: { job: Job; onOpen: () => void }) {
  const pct = Math.max(0, Math.min(100, Math.round(job.pct ?? 0)))
  const going = ['installation', 'punch'].includes(job.stage)
  const href = directionsTo(job)
  const photo = useStore((s) => !!newestMedia(s, job.id))
  return (
    /* (Dec 23, v20) no box around it: its picture as on Projects (the newest photo, else its initials), its name, where
       it stands and how far — the window's head. A narrow window (docked beside Today): Directions is its arrow alone */
    <div className="@container flex min-w-0 items-center gap-3" data-job-strip={job.id}>
      <button type="button" onClick={onOpen} className="group flex min-w-0 flex-1 items-center gap-3 rounded-[0.875rem] text-left" aria-label={`${job.name}. Open the project`} data-win-place data-win-project>
        <span className="contents" data-job-strip-photo={photo ? '1' : '0'}><ProjectTile job={job} size={46} className="bg-pure shadow-[0_1px_2px_rgba(31,28,22,.06),inset_0_0_0_1px_rgba(31,28,22,.06)]" /></span>
        <span className="min-w-0 flex-1 leading-snug">
          <span className="block break-words text-[1.0625rem] font-semibold tracking-[-0.01em] text-ink decoration-[1.5px] underline-offset-[0.1875rem] group-hover:underline sm:text-[1rem]" data-job-strip-name>{job.name}</span>
          <span className="mt-1 flex min-w-0 items-center gap-2 text-[0.8125rem] text-muted">
            <span className={cn('shrink-0 whitespace-nowrap', job.hold && 'font-medium text-bad-600')} data-job-strip-stand>{standWords(job)}</span>
            {going && !job.hold && (
              <>
                <span className="h-1.5 w-16 min-w-0 shrink overflow-hidden rounded-full bg-wash-3 max-sm:w-12" aria-hidden><span className="block h-full rounded-full bg-[#2c8a5b]" style={{ width: `${pct}%` }} /></span>
                <span className="shrink-0 font-medium text-ink-2 tnum" data-job-strip-pct>{pct}%</span>
              </>
            )}
          </span>
        </span>
      </button>
      {href && (
        <a href={href} target={/^https?:/.test(href) ? '_blank' : undefined} rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-pure px-3.5 text-[0.875rem] font-semibold text-ink @max-sm:w-10 @max-sm:justify-center @max-sm:px-0 max-sm:h-11 max-sm:w-11 max-sm:justify-center max-sm:px-0 shadow-[0_1px_2px_rgba(31,28,22,.08),0_0_0_1px_rgba(31,28,22,.07)] transition hover:shadow-[0_2px_6px_rgba(31,28,22,.12),0_0_0_1px_rgba(31,28,22,.08)] [&_svg]:h-4 [&_svg]:w-4"
          aria-label="Directions" title="Directions" data-win-directions data-win-band-act><Navigation /><span className="max-sm:hidden @max-sm:hidden">Directions</span></a>
      )}
    </div>
  )
}

/** (Dec 22) what else is open for you at this job — up to four, one line each; tap one: it opens in this one's place */
export function AlsoHere({ t, job, words, isLate }: { t: Task; job: Job; words: (x: Task) => string; isLate: (x: Task) => boolean }) {
  const s = useStore()
  const me = meOf(s.role)
  const more = s.tasks.filter((x) => x.id !== t.id && x.jobId === job.id && x.state === 'now' && (x.owner === me || (x.also || []).includes(me)))
  if (!more.length) return null
  const shown = more.slice(0, 4)
  return (
    <div className="mt-5 px-0.5" data-also-here={more.length}>
      <div className="pb-1.5 text-[0.8125rem] font-semibold text-muted">Also at {job.name}</div>
      <div className="border-y border-line-2 [&>*+*]:border-t [&>*+*]:border-line-2">
        {shown.map((x) => {
          const late = isLate(x)
          return (
            <button key={x.id} type="button" onClick={() => s.swap({ t: 'task', id: x.id })} className="flex min-h-11 w-full items-center gap-3 px-0.5 text-left text-[0.9375rem] text-ink transition-colors hover:bg-black/[.025]" data-also-task={x.id}>
              <span className="min-w-0 flex-1 break-words">{words(x)}</span>
              {(late || x.urgent) && <span className="shrink-0 text-[0.8125rem] font-medium text-bad-600">{x.urgent ? 'Urgent' : 'Late'}</span>}
            </button>
          )
        })}
      </div>
      {more.length > shown.length && <div className="pt-1.5 text-[0.8125rem] text-muted">and {more.length - shown.length} more</div>}
    </div>
  )
}
