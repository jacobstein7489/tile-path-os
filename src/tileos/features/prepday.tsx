/* (Dec 16, Jacob: "part of progress should be prepping, like skim coat, wire. Like, I want to block that we did prepping
 * today for all these") Prep today, from a project's Progress: what was done (skim coat, wire lath… one tap each), then
 * the walls and floors it was done on — a room's name ticks all of it, floor by floor the way the scope shows them —
 * and Save. Each one not started yet goes to Prep; the room's history says what was done */
import * as React from 'react'
import { Check } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button, TextInput } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { floorsOf } from '@/tileos/data/jobs'
import { PREP_KINDS, logPrep, stepOf, stepWord } from './progress'

const keyOf = (room: string, surface: string) => `${room}|${surface}`

export function PrepModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const rooms = (s.rooms[jobId] || []).filter((r) => r.surfaces.length)
  const [kinds, setKinds] = React.useState<string[]>([])
  const [note, setNote] = React.useState('')
  const [on, setOn] = React.useState<string[]>([])
  if (!job) return null
  const groups = floorsOf(rooms)
  const flip = (k: string) => setOn((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))
  const save = () => {
    logPrep(jobId, on.map((k) => { const [room, surface] = k.split('|'); return { room, surface } }), kinds, note)
    s.close()
  }
  const n = on.length
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="Prep today"
      sub={job.name}
      footer={<Button variant="primary" className="ml-auto max-sm:h-12 max-sm:flex-1" disabled={!n} onClick={save} data-prep-save>{n ? `Save · ${n} ${n === 1 ? 'wall or floor' : 'walls and floors'}` : 'Tick what was prepped'}</Button>}
    >
      <div className="flex flex-col gap-4" data-prep>
        <div>
          <div className="mb-1.5 text-[0.8125rem] font-semibold text-muted">What was done</div>
          <div className="flex flex-wrap gap-1.5">
            {PREP_KINDS.map((k) => {
              const picked = kinds.includes(k)
              return <button key={k} type="button" aria-pressed={picked} onClick={() => setKinds((x) => (picked ? x.filter((y) => y !== k) : [...x, k]))} className={cn('inline-flex h-9 items-center rounded-full border px-3.5 text-[0.84375rem] font-semibold transition', picked ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-2 hover:border-[#c9c1b4]')} data-prep-kind={k}>{k}</button>
            })}
          </div>
          <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything else (optional)" className="mt-2 h-10 text-[0.9375rem]" aria-label="Anything else about the prep" data-prep-note />
        </div>
        {groups.map((g) => (
          <div key={g.floor}>
            {(groups.length > 1 || g.floor !== 'Rooms') && <div className="mb-1 text-[0.8125rem] font-semibold text-muted">{g.floor}</div>}
            <div className="flex flex-col gap-2">
              {g.rooms.map((r) => {
                const open = r.surfaces.filter((x) => stepOf(x) <= 10)
                const keys = open.map((x) => keyOf(r.name, x.name))
                const all = keys.length > 0 && keys.every((k) => on.includes(k))
                return (
                  <div key={r.name} className="overflow-hidden rounded-xl border border-line bg-white" data-prep-room={r.name}>
                    <button type="button" disabled={!keys.length} onClick={() => setOn((x) => (all ? x.filter((k) => !keys.includes(k)) : Array.from(new Set([...x, ...keys]))))} className="flex min-h-11 w-full min-w-0 items-center gap-3 bg-wash-2 px-3.5 text-left disabled:opacity-60" data-prep-room-all={r.name}>
                      <Tick on={all} />
                      <span className="min-w-0 flex-1 break-words text-[0.9375rem] font-semibold text-ink">{r.name}</span>
                      <span className="shrink-0 text-[0.78125rem] text-muted">{keys.length ? (all ? 'All of it' : 'Tap: all of it') : 'Past the prep'}</span>
                    </button>
                    {r.surfaces.map((x) => {
                      const k = keyOf(r.name, x.name)
                      const past = stepOf(x) > 10
                      const ticked = on.includes(k)
                      return (
                        <button key={x.name} type="button" disabled={past} onClick={() => flip(k)} aria-pressed={ticked} className={cn('flex min-h-11 w-full min-w-0 items-center gap-3 border-t border-line-2 px-3.5 text-left transition', ticked ? 'bg-brand-50' : 'enabled:hover:bg-wash', past && 'opacity-55')} data-prep-line={k}>
                          <Tick on={ticked} />
                          <span className="min-w-0 flex-1 break-words text-[0.9375rem] text-ink">{x.name}</span>
                          <span className="shrink-0 text-[0.78125rem] text-muted">{stepWord(stepOf(x))}</span>
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
        {!rooms.length && <div className="py-6 text-center text-[0.875rem] text-muted">No walls or floors on the scope yet.</div>}
      </div>
    </Modal>
  )
}
function Tick({ on }: { on: boolean }) {
  return <span className={cn('flex h-5 w-5 shrink-0 items-center justify-center rounded-md border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9c1b4] bg-white')}>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
}
