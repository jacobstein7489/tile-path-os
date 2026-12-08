/* (Dec 8) What's asked of someone outside about the project (the GC, the designer, the client) and still waits on an
 * answer — on the scope of work where it belongs: in the room it's about, or, about no one room, at the end of the
 * sheet. Each opens its to-do; answered, it's gone. What the walls, floors and rooms don't say yet is on their own
 * lines ("To decide: …"). (Dec 7 had them all in a box on top: not any more.) */
import * as React from 'react'
import { useStore } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { askedOf } from '../scopeqs'
import { PAPER } from './kit'

/** who a question went to, in words: "Asked the designer", "Asked the GC", "Asked Best Tile" */
const askedWho = (who?: string) => {
  const w = (who || '').trim()
  if (!w) return 'Asked'
  if (/^(the )?(gc|g\.c\.)$/i.test(w)) return 'Asked the GC'
  if (/^(the )?(designer|client|owner|homeowner|super)$/i.test(w)) return `Asked the ${w.replace(/^the /i, '').toLowerCase()}`
  return `Asked ${w}`
}

/** a room's (room) or the project's (none) questions out with someone: a line each, in amber, under the room's lines —
 *  or, the project's, a short part of its own at the end of the sheet */
export function AskedLines({ jobId, room, className }: { jobId: string; room?: string; className?: string }) {
  const s = useStore()
  const job = s.jobs[jobId]
  if (!job || s.role === 'client' || ['punch', 'closeout', 'complete'].includes(job.stage)) return null
  const qs = askedOf(s, jobId, room)
  if (!qs.length) return null
  const lines = qs.map((x) => (
    <button key={x.key} type="button" onClick={() => s.open(x.open as Parameters<typeof s.open>[0])} className="flex w-full min-w-0 items-start gap-x-3 border-t border-line-2 px-5 py-2.5 text-left transition row-hover max-sm:px-3 lg:gap-x-5" data-scope-q={x.key}>
      <span className="w-14 shrink-0 lg:w-10" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[0.9375rem] font-semibold leading-[1.375rem] text-ink">{x.words}</span>
        <span className="block text-[0.8125rem] font-medium leading-snug text-warn-700">{askedWho(x.who)} · waiting on the answer</span>
      </span>
    </button>
  ))
  if (room) return <div data-scope-asked={room}>{lines}</div>
  return (
    <section className={cn(PAPER, className)} data-scope-asked="project">
      <header className="px-5 py-2.5 text-[0.9375rem] font-semibold text-ink max-sm:px-3">Waiting on answers</header>
      <div className="[&>button:first-child]:border-t-line-2">{lines}</div>
    </section>
  )
}
