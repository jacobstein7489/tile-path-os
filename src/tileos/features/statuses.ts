/* One set of words for where things stand — the same on every page, the same in every window.
 * The admin sees the whole book under Settings → Statuses. */
import type { Store } from '@/tileos/store'
import type { Job, Tone } from '@/tileos/data/model'
import type { BubbleColor } from '@/tileos/components/ui/page'

/* ---------------- projects ---------------- */
export type ProjectStatusKey = 'setup' | 'ready' | 'progress' | 'hold' | 'touchups' | 'done'
export const PROJECT_STATUS: Record<ProjectStatusKey, { label: string; tone: Tone; color: BubbleColor }> = {
  setup: { label: 'Setup', tone: 'vio', color: 'violet' },
  ready: { label: 'Ready to start', tone: 'info', color: 'blue' },
  progress: { label: 'In progress', tone: 'ok', color: 'green' },
  hold: { label: 'On hold', tone: 'bad', color: 'red' },
  touchups: { label: 'Touch-ups', tone: 'warn', color: 'amber' },
  done: { label: 'Completed', tone: 'neutral', color: 'teal' },
}
export function stageStatus(job: Job): ProjectStatusKey {
  if (['awarded', 'setup', 'verification'].includes(job.stage)) return 'setup'
  if (['ready', 'scheduled'].includes(job.stage)) return 'ready'
  if (job.stage === 'installation') return 'progress'
  if (job.stage === 'punch') return 'touchups'
  return 'done'
}
/** where a won project stands — "On hold" wins over the stage while something stops the work */
export function projectStatus(_s: Pick<Store, 'jobs'> | Store, job: Job): { key: ProjectStatusKey; label: string; tone: Tone; why?: string } {
  if (job.hold) return { key: 'hold', label: 'On hold', tone: 'bad', why: job.hold.reason }
  const k = stageStatus(job)
  return { key: k, label: PROJECT_STATUS[k].label, tone: PROJECT_STATUS[k].tone }
}
