/* (Dec 23, Jacob: "Once you go to open project, how do you go back? There's no way to go back to the list") a project
 * page's way back: to where you came from — the Projects list as it was (this project picked), Today, the schedule,
 * another project. A computer: a link over its name; a phone: the bar on top */
import { cameFrom, type Route, type Store } from '@/tileos/store'

export function backFromProject(s: Pick<Store, 'jobs'>, jobId: string, labelOf: (page: string) => string | undefined): { label: string; to: Route } {
  const from = cameFrom()
  if (!from || from.page === 'projects' || (from.page === 'job' && from.id === jobId)) {
    return { label: 'Projects', to: { page: 'projects', q: { ...(from?.page === 'projects' ? from.q : {}), back: '1', pick: jobId } } }
  }
  return { label: from.page === 'job' ? s.jobs[from.id || '']?.name || 'Back' : labelOf(from.page) || 'Back', to: from }
}

/* (Dec 25, Jacob: "instead of having like a drop down or like a flow") a phone opens a project's parts from its Overview
 * (tap a card, the part fills the screen) — its way back is the Overview: the step before (history), the way a phone's
 * own Back goes there too; reached some other way (a link to the part), the Overview opens */
let fromOverview: string | null = null
export const openedFromOverview = (jobId: string | null) => { fromOverview = jobId }
export function backToOverview(jobId: string, go: (r: Route) => void) {
  if (fromOverview === jobId && typeof history !== 'undefined' && history.length > 1) { fromOverview = null; history.back(); return }
  go({ page: 'job', id: jobId })
}
