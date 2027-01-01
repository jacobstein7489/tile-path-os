import * as React from 'react'
import {
  CheckCircle2, 
  Lock, Plus, Receipt, Check,
} from 'lucide-react'
import { Section, Empty as KitEmpty } from './kit'
import { useStore } from '@/tileos/store'
import { Button, Pill, TextInput } from '@/tileos/components/ui/core'
import { Modal, Tip } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { type Job } from '@/tileos/data/model'
import { type Surface } from '@/tileos/data/jobs'
import { addPunch, buildRooms } from '../flows'
import { openChangeFor, openRoom } from '../field'
import { TouchupsList } from '../touchups'
type JobTab = 'overview' | 'setup' | 'rooms' | 'materials' | 'pos' | 'money' | 'files' | 'history' | 'pricing'
import { shiftText } from '@/tileos/lib/today'

/* what button fixes this surface? */
export function surfaceFix(job: Job, room: string, sf: Surface): { label: string; run: () => void } | null {
  const s = useStore.getState()
  if (job.id === '119' && sf.name === 'Shower floor' && sf.state === 'blocked') return { label: 'Record answer', run: () => s.open({ t: 'drain' }) }
  if (job.id === '119' && room === 'Boys Bath' && sf.state === 'hold') return { label: 'Record approval', run: () => s.open({ t: 'coapprove', id: 'co119' }) }
  if (job.id === '119' && room === 'Girls Bath' && sf.state === 'waitmat') return { label: 'Receive', run: () => s.open({ t: 'receive', matId: 'om5' }) }
  if (job.id === '118' && sf.state === 'waitmat') return { label: 'Follow up', run: () => s.open({ t: 'po', id: 'PO-1042' }) }
  if (job.id === '530' && sf.state === 'blocked') {
    const m = s.mats.find((x) => x.jobId === '530' && x.status === 'to-order')
    return m ? { label: 'Create PO', run: () => s.open({ t: 'newpo', jobId: '530' }) } : { label: 'Open PO', run: () => s.open({ t: 'job', id: '530', tab: 'materials' }) }
  }
  if (job.id === '828' && sf.state === 'waitmat') return { label: 'Chase or reorder', run: () => s.open({ t: 'thinset' }) }
  if (job.id === '24c' && sf.state === 'waitmat') return { label: 'Follow up', run: () => s.open({ t: 'task', id: 't-tile24c' }) }
  if (sf.pending) {
    const co = sf.pending.co
    const m = s.money.find((x) => x.jobId === job.id && x.kind === 'change' && x.title.startsWith(co))
    return { label: m?.meta && !m.meta.sent ? `Price ${co}` : `Approve ${co}`, run: () => openChangeFor(job.id, co) }
  }
  if (sf.state === 'unknown') return { label: 'Verify', run: () => openRoom(job.id, room, 'surfaces', sf.name) }
  if (sf.state === 'blocked' || sf.state === 'waitmat' || sf.state === 'hold') return { label: 'Record update', run: () => s.open({ t: 'record', jobId: job.id, type: 'question' }) }
  return null
}

/* ---------------- setup / verification ---------------- */
type Check = { n: number; title: string; detail: string; state: 'ok' | 'warn' | 'bad' | 'todo'; action?: { label: string; run: () => void }; blocking?: boolean }

/* ---------------- punch / closeout ---------------- */
export function CloseOverview({ job, setTab, simple }: { job: Job; setTab: (t: JobTab) => void; simple?: boolean }) {
  const s = useStore()
  const items = s.punch.filter((p) => p.jobId === job.id)
  const left = items.filter((p) => p.status !== 'verified')
  const booking = s.bookings.find((b) => b.jobId === job.id)
  const hold = s.ready.find((r) => r.jobId === job.id && r.kind === 'hold')
  const fin = s.money.find((m) => m.jobId === job.id && m.kind === 'final')
  const changesOpen = s.money.filter((m) => m.jobId === job.id && m.kind === 'change' && m.state !== 'paid' && m.step < 1)
  const [adding, setAdding] = React.useState(false)
  const [txt, setTxt] = React.useState('')
  const checks: { t: string; ok: boolean; d: string }[] = [
    { t: 'Required punch verified', ok: !left.length, d: left.length ? `${left.length} item${left.length > 1 ? 's' : ''} still open` : 'All verified' },
    { t: 'Approved changes billed', ok: !changesOpen.length, d: changesOpen.length ? `${changesOpen[0].title} not billed yet` : 'Nothing unbilled' },
    { t: 'Final photos', ok: true, d: 'On file' },
    { t: 'GC sign-off', ok: job.stage === 'closeout', d: job.stage === 'closeout' ? shiftText('Signed Sep 25') : 'Request after punch' },
    { t: 'Material returns', ok: true, d: 'Nothing to return' },
    { t: 'Final billing to accounting', ok: !!fin && fin.step >= 0, d: fin && fin.step >= 0 ? (fin.state === 'paid' ? 'Paid' : fin.step === 0 ? 'Ready. Accounting has it' : `Invoiced ${fin.ref}`) : 'Created the moment closeout passes' },
  ]
  const done = checks.filter((c) => c.ok).length
  return (
    <>
      <Section
        title="Touch-ups"
        count={left.length || undefined}
        action={<Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => s.open({ t: 'punchnew', jobId: job.id })}>Add touch-ups</Button>}
      >
        {adding && (
          <div className="flex gap-2.5 border-b border-line-2 bg-wash px-5 py-3">
            <TextInput data-autofocus value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="What needs fixing, and where?" autoFocus />
            <Button variant="primary" disabled={!txt.trim()} onClick={() => { addPunch(job.id, txt.trim(), 'To place'); setTxt(''); setAdding(false) }}>Add</Button>
            <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
          </div>
        )}
        {items.length > 0 && <TouchupsList job={job} />}
        {!items.length && <KitEmpty>No touch-ups. Add them when the GC or the client finds something.</KitEmpty>}
      </Section>
      {!simple && <Section
        title="Closing out"
        right={`${done} of ${checks.length} done`}
        action={
          job.stage === 'closeout' ? (
            <Button size="sm" variant="primary" icon={<Receipt className="h-4 w-4" />} onClick={() => fin && s.open({ t: 'money', id: fin.id })}>Final bill</Button>
          ) : (
            <Tip label={left.length ? 'Verify the touch-ups first' : 'Run the closeout checks'}>
              <span className="inline-block">
                <Button size="sm" variant="primary" disabled={!!left.length} icon={left.length ? <Lock className="h-4 w-4" /> : undefined}>Review for completion</Button>
              </span>
            </Tip>
          )
        }
      >
        <div className="grid grid-cols-2 max-md:grid-cols-1">
          {checks.map((c) => (
            <div key={c.t} className="flex min-h-[2.75rem] items-center gap-3 border-t border-line-2 px-5 py-2 odd:border-r md:[&:nth-child(-n+2)]:border-t-0 max-md:odd:border-r-0 max-md:first:border-t-0 max-sm:px-4">
              {c.ok
                ? <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#2c4a3e] text-white"><Check className="h-3 w-3" strokeWidth={3} /></span>
                : <span className="h-5 w-5 shrink-0 rounded-full border-[0.09375rem] border-[#cfc9be]" />}
              <span className="min-w-0 flex-1">
                <span className={cn('block truncate text-[0.84375rem] font-semibold', c.ok ? 'text-ink-2' : 'text-ink')}>{c.t}</span>
                <span className="block truncate text-[0.75rem] text-muted">{c.d}</span>
              </span>
            </div>
          ))}
        </div>
      </Section>}
    </>
  )
}

/* ---------------- build rooms (setup) ---------------- */
export function BuildRoomsModal({ jobId, level }: { jobId: string; level: number }) {
  const close = useStore((s) => s.close)
  const job = useStore((s) => s.jobs[jobId])
  const proposal = [
    { name: 'Lobby', surfaces: ['Floor', 'Base', 'Feature wall'] },
    { name: 'Elevator vestibule', surfaces: ['Floor', 'Walls'] },
    { name: 'Corridors 2–4', surfaces: ['Floor', 'Base'] },
    { name: 'Mail room', surfaces: ['Floor'] },
  ]
  const [pick, setPick] = React.useState(proposal.map((p) => p.name))
  return (
    <Modal
      level={level}
      size="md"
      onClose={close}
      title={`Build ${job?.name} from the paperwork`}
      sub="Read from the finish schedule. Keep only what Cobblestone is tiling. The site manager verifies it later."
      footer={
        <>
          <Button className="ml-auto" variant="primary" disabled={!pick.length} onClick={() => buildRooms(jobId, proposal.filter((p) => pick.includes(p.name)))}>
            Create {pick.length} rooms
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2.5">
        {proposal.map((p) => {
          const on = pick.includes(p.name)
          return (
            <button key={p.name} onClick={() => setPick((x) => (on ? x.filter((y) => y !== p.name) : [...x, p.name]))} className={cn('flex items-center gap-4 rounded-2xl border p-4 text-left transition', on ? 'border-brand-500 bg-brand-50/50' : 'border-line hover:bg-wash')}>
              <span className={cn('inline-flex h-5 w-5 items-center justify-center rounded-md border-2', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#CDD4DE]')}>{on && <CheckCircle2 className="h-3.5 w-3.5" />}</span>
              <div className="flex-1">
                <div className="text-[0.9375rem] font-semibold text-ink">{p.name}</div>
                <div className="text-[0.8125rem] text-muted">{p.surfaces.join(' · ')}</div>
              </div>
              <Pill tone="neutral" size="sm">{p.surfaces.length} surfaces</Pill>
            </button>
          )
        })}
      </div>
    </Modal>
  )
}
