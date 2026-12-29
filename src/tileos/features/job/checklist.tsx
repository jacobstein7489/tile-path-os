/* Two windows the project opens from its header:
 *   Getting ready — the whole checklist in one list, part by part (the paperwork, the design meeting, the site, the
 *     installer, the deliveries, the deposit): each step, where it stands, whose it is. Tap one to work on it.
 *   The installer — who's installing it, his days, his PO, the daily updates and the touch-ups. */
import { useStore } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { PEOPLE } from '@/tileos/data/model'
import { Button } from '@/tileos/components/ui/core'
import { installerOf } from '../upcoming'
import { InstallerTab } from './crew-tab'

export function InstallerModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  if (!job) return null
  const crew = installerOf(s, job) || job.crew
  return (
    <Modal level={level} size="xl" tall onClose={s.close} title="The installer" sub={job.name} bodyClass="bg-canvas p-5 max-sm:p-3"
      /* (Dec 8) what's still open on his projects, and when — sent to him on WhatsApp */
      footer={crew && ['owner', 'pm', 'office', 'site'].includes(s.role) ? <Button className="ml-auto" variant="primary" onClick={() => s.open({ t: 'sendlist', who: crew })} data-installer-sendlist>What’s open · send it to {PEOPLE[crew]?.short || 'him'}</Button> : undefined}>
      <InstallerTab job={job} />
    </Modal>
  )
}
