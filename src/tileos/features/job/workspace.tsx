/* A project as its own page (Open full page from the project window). The window and the page are the same
 * thing — see project-window.tsx. */
import { useStore } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { ProjectPage } from './project-window'

export type JobTab = 'overview' | 'setup' | 'rooms' | 'materials' | 'pos' | 'money' | 'files' | 'history' | 'pricing'

export function JobPage() {
  const route = useStore((s) => s.route)
  const job = useStore((s) => s.jobs[route.id || ''])
  const go = useStore((s) => s.go)
  if (!job)
    return (
      <div className="py-20 text-center">
        <div className="text-[1.125rem] font-semibold text-ink">That project isn’t here anymore.</div>
        <Button className="mt-4" onClick={() => go({ page: 'projects' })}>Back to Projects</Button>
      </div>
    )
  return <div className="animate-fade-up"><ProjectPage job={job} tab={route.tab} /></div>
}
