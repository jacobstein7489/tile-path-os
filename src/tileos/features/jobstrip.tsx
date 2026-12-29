/* A project's little picture (its newest photo, else its initials), and its name on top of a to-do's window. */
import { Navigation } from 'lucide-react'
import { type Job } from '@/tileos/data/model'
import { directionsTo } from './pin'
import { FitLine } from '@/tileos/components/ui/fit'
import { WIN_ROUND } from './winhead'
/** a project's tile: its newest photo — or its initials ("GT", or the house number "114") */
export function initialsOf(name: string): string {
  const w = name.trim().split(/\s+/).filter(Boolean)
  if (!w.length) return '·'
  if (/^\d/.test(w[0])) return w[0].replace(/[^\d]/g, '').slice(0, 4) || w[0].slice(0, 2)
  return ((w[0][0] || '') + (w[1]?.[0] || '')).toUpperCase()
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
