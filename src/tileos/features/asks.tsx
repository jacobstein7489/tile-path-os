/* Dec 21 (Jacob: "find foyer tile trim… a question for the designer… so this is just a quick phone call or a
 * message"): what to ask one person, in one window. Who it is on top (Call, when there's a number); WhatsApp: one
 * message with all of it, written for them; each one ticked off as it's answered; Asked: back on Today tomorrow, to
 * check for the answer. */
import { MessageCircle, Hourglass } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { DoneFold } from '@/tileos/components/ui/donefold'
import { WinHead, WinTile } from './winhead'
import { taskPlace, phoneOf, bandOf, talkName, asksWords, asksMessage } from './mytasks'
import { TodoLine } from './todos'
import { openWhatsAppTo } from '@/tileos/lib/share'
import type { PersonKey } from '@/tileos/data/model'
import type { Task } from '@/tileos/data/work'

export function AsksModal({ who, ids, level }: { who: PersonKey; ids: string[]; level: number }) {
  const s = useStore()
  const ts = ids.map((id) => s.tasks.find((t) => t.id === id)).filter((t): t is Task => !!t)
  const open = ts.filter((t) => t.state === 'now'), done = ts.filter((t) => t.state === 'done')
  const first = open[0] || ts[0]
  if (!first) return null
  const place = taskPlace(s, first, who)
  const w = place.talk
  const job = s.jobs[first.jobId]
  const name = w ? talkName(s, w) : 'Someone'
  const phone = w ? phoneOf(s, w) : undefined
  const text = asksMessage(s, open, w)
  const asked = () => { open.forEach((t) => s.waitTask(t.id, name, 'Tomorrow')); s.close() }
  const title = open.length ? asksWords(open) : `All ${ts.length} done`
  return (
    <Modal level={level} size="md" side onClose={s.close} title={`${name} · ${title}`}
      header={
        <WinHead
          kind={{ icon: <MessageCircle />, label: 'Follow-up' }}
          band={bandOf(s, place, job, false)}
          place={job ? job.name : 'Company'}
          onPlace={job ? () => s.open({ t: 'job', id: job.id }) : undefined}
          title={title}
          attrs={{ 'data-asks-head': name }}
          actions={open.length ? (
            <>
              <WinTile main icon={<MessageCircle />} onClick={() => openWhatsAppTo(phone, text)} title={text} data-asks-whatsapp>WhatsApp</WinTile>
              <WinTile icon={<Hourglass />} onClick={asked} title="Back on Today tomorrow, to check for the answer" data-asks-asked>Asked</WinTile>
            </>
          ) : undefined}
        />
      }
      bodyClass="px-6 py-5 max-sm:px-4"
    >
      <div className="-mx-6 -my-5 max-sm:-mx-4" data-asks={ids.join(',')}>
        {ts.filter((t) => t.state !== 'done').map((t) => <TodoLine key={t.id} t={t} last={open.length === 1} />)}
        <DoneFold n={done.length} className="border-t border-line-2 px-6 first:border-t-0 max-sm:px-4">{done.map((t) => <TodoLine key={t.id} t={t} last={false} />)}</DoneFold>
      </div>
    </Modal>
  )
}
