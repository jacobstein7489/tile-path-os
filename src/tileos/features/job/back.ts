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
