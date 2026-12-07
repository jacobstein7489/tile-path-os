/* (Dec 7) Your day — the two windows the card on top of Today opens.
 *   The calls: Today's Talk to, one person at a time, in its order — who they are, everything for them from every job
 *   (the same lines as on Today: tick one off, tap one to open it), Call or Text, and what they said: it goes on each
 *   of their to-dos as a note. Done takes you to the next one; Later puts them at the end. Who's been called is kept
 *   for today (daycalls), so the calls go on from the next one.
 *   The job sites: every stop of the day — each address on Go to and the crews' sites — in driving order, what to do
 *   at each under it, Google Maps through all of them (the Visit the jobs window, with the day's to-dos in it). */
import * as React from 'react'
import { Phone, MessageSquare, ArrowUp, Check } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button, NO_SUGGEST } from '@/tileos/components/ui/core'
import { Mic, addSaid } from '@/tileos/components/ui/mic'
import { cn } from '@/tileos/lib/utils'
import { showPop } from '@/tileos/lib/pop'
import { noteStep } from './steps'
import { addEventNote } from './calendar'
import { tileCls } from './winhead'
import { partsOf, dayPlanOf, TodayLines, talkWho, phoneOf, telOf, type Line, type Place } from './mytasks'
import { markCalled, useCalled } from './daycalls'
import { RoundsModal, usePicks } from './rounds'

/** the day's lines on your own Today — what the card on top of it was made from */
function dayLines(s: Store): Line[] {
  return partsOf(s, s.role, null, 'today', 'all').find((p) => p.key === 'today')?.lines || []
}

/** where what they said can go: each of their to-dos, steps and meetings (and what a check-in is about) — the day's
 *  updates and the like have no notes */
function targetsOf(lines: Line[]) {
  const tasks = new Set<string>()
  const steps = new Set<string>()
  const events = new Set<string>()
  const plate = (x: Extract<Line, { k: 'plate' }>['x']) => {
    if (x.t) tasks.add(x.t.id)
    else if (x.kind === 'step' && x.job && x.v) steps.add(`${x.job.id}\u0000${x.v.key}`)
    else if (x.kind === 'meet' && x.e) events.add(x.e.id)
    x.vs?.forEach((y) => steps.add(`${y.job.id}\u0000${y.v.key}`))
    x.ci?.items.forEach((c) => plate(c.x))
  }
  lines.forEach((l) => {
    if (l.k === 'task' || l.k === 'gc') tasks.add(l.t.id)
    else if (l.k === 'wait') steps.add(`${l.job.id}\u0000${l.v.key}`)
    else if (l.k === 'plate') plate(l.x)
  })
  return { tasks, steps, events, n: tasks.size + steps.size + events.size }
}
/** what they said, on each of them */
function noteOnLines(s: Store, lines: Line[], text: string): number {
  const { tasks, steps, events } = targetsOf(lines)
  let n = 0
  tasks.forEach((id) => { if (s.tasks.some((t) => t.id === id && t.state !== 'done')) { s.noteTask(id, text); n++ } })
  steps.forEach((k) => { const [jobId, key] = k.split('\u0000'); noteStep(jobId, key, text); n++ })
  events.forEach((id) => { addEventNote(id, text); n++ })
  return n
}

export function DayCallsModal({ level }: { level: number }) {
  const s = useStore()
  const me = meOf(s.role)
  useCalled((x) => x.n)
  const plan = dayPlanOf(s, dayLines(s), me)
  /* who to call, in Today's order — set when the window opens (Later moves one to the end); who was called before */
  const [queue, setQueue] = React.useState<string[]>(() => plan.calls.map((g) => g.place.key).filter((k) => !plan.called.includes(k)))
  const [places] = React.useState(() => new Map<string, Place>(plan.calls.map((g) => [g.place.key, g.place])))
  const [before] = React.useState(() => plan.called.filter((k) => places.has(k)).length)
  const [at, setAt] = React.useState(0)
  const [said, setSaid] = React.useState('')
  const [put, setPut] = React.useState(0)
  const total = before + queue.length
  const key = queue[at]
  const place = key ? places.get(key) : undefined
  const w = place?.talk
  const who = w ? talkWho(s, w) : undefined
  /* their lines now (ticked off here: gone) */
  const lines = plan.calls.find((g) => g.place.key === key)?.lines || []
  const phone = w ? phoneOf(s, w) : undefined
  /* (the day's updates and the like take no note: no box for what they said) */
  const noteable = targetsOf(lines).n
  const nextKey = queue[at + 1]
  const nextW = nextKey ? places.get(nextKey)?.talk : undefined
  const nextName = nextW ? talkWho(s, nextW).name.replace(/^the\s+/i, 'the ') : ''
  const fresh = () => { setSaid(''); setPut(0) }
  const add = () => {
    const v = said.trim()
    if (!v || !noteable) return 0
    const n = noteOnLines(s, lines, v)
    setSaid('')
    setPut(n)
    if (n) showPop({ title: n === 1 ? 'Note added' : `Note added to all ${n}`, sub: who ? `What ${who.name.replace(/^the\s+/i, 'the ')} said is on ${n === 1 ? 'the to-do' : 'each to-do'}.` : undefined })
    return n
  }
  const done = () => {
    if (!key) { s.close(); return }
    add()
    markCalled(me, key)
    if (nextKey) { setAt(at + 1); fresh(); return }
    s.close()
    showPop({ title: 'Calls done', sub: `${total} ${total === 1 ? 'person' : 'people'} called today`, tone: 'done' })
  }
  const later = () => {
    if (!nextKey) { s.close(); return }
    setQueue((q) => [...q.slice(0, at), ...q.slice(at + 1), q[at]])
    fresh()
  }
  const digits = (phone || '').replace(/[^\d+]/g, '')
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="Your calls"
      sub={key ? `Call ${before + at + 1} of ${total}` : undefined}
      footer={key ? (
        <>
          <Button onClick={later} className="max-sm:!flex-none max-sm:!px-6" data-calls-later>Later</Button>
          <Button variant="primary" className="min-w-0 flex-1" onClick={done} data-calls-done>{nextKey ? `Done · next: ${nextName}` : 'Done'}</Button>
        </>
      ) : <Button variant="primary" className="ml-auto max-sm:flex-1" onClick={s.close} data-calls-close>Close</Button>}
    >
      <div className="flex flex-col gap-5" data-calls>
        {/* how far the calls are: one mark for each person — called, this one, still to call */}
        {total > 1 && (
          <div className="flex gap-1" aria-hidden data-calls-progress={`${before + at}/${total}`}>
            {Array.from({ length: total }, (_, i) => <span key={i} className={cn('h-1 min-w-0 flex-1 rounded-full', i < before + at ? 'bg-ok-600' : i === before + at ? 'bg-brand-600' : 'bg-wash-2')} />)}
          </div>
        )}
        {!key || !who ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center" data-calls-all>
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-ok-50 text-ok-600"><Check className="h-6 w-6" strokeWidth={2.6} /></span>
            <div className="text-[1.0625rem] font-semibold text-ink">Everyone’s called</div>
            <div className="text-[0.9375rem] text-muted">Anything new for someone shows on Today, in their card.</div>
          </div>
        ) : (
          <>
            {/* who: their circle, their name, who they are */}
            <div className="flex items-center gap-3.5" data-calls-who={key}>
              {who.face(52)}
              <div className="min-w-0">
                <div className="break-words font-display text-[1.375rem] font-semibold leading-tight tracking-[-0.01em] text-ink" data-calls-name>{who.name}</div>
                {who.sub && <div className="mt-0.5 break-words text-[0.9375rem] text-muted">{who.sub}</div>}
              </div>
            </div>
            {/* Call or Text — no number saved: it says so */}
            {phone ? (
              <div className="grid grid-flow-col auto-cols-fr gap-2 sm:gap-2.5" data-calls-reach>
                <a href={telOf(phone)} className={tileCls(true)} data-calls-call><Phone /><span>Call</span></a>
                <a href={`sms:${digits}`} className={tileCls()} data-calls-text><MessageSquare /><span>Text</span></a>
              </div>
            ) : <div className="rounded-[0.875rem] bg-wash px-4 py-3 text-[0.875rem] text-muted" data-calls-nophone>No phone number saved for {who.name.replace(/^the\s+/i, 'the ')}.</div>}
            {/* everything for them, from every job */}
            <div className="flex flex-col gap-2">
              <div className="text-[0.875rem] font-semibold text-ink-2">What to talk about</div>
              {lines.length ? <TodayLines lines={lines} me={me} person={w?.kind === 'person' ? w.key : undefined} />
                : <div className="rounded-[0.875rem] bg-wash px-4 py-3 text-[0.9375rem] text-muted" data-calls-nothing>Nothing left for them. All done.</div>}
            </div>
            {/* what they said: on each of their to-dos */}
            {noteable > 0 && (
              <div className="flex flex-col gap-2">
                <div className="text-[0.875rem] font-semibold text-ink-2">What they said</div>
                <div className="flex h-[3.25rem] items-center gap-1.5 rounded-full border border-[#e6e0d6] bg-[#f3f0ea] pl-[1.125rem] pr-1.5 transition-colors focus-within:border-brand-300 focus-within:bg-pure">
                  <input {...NO_SUGGEST} value={said} onChange={(e) => { setSaid(e.target.value); setPut(0) }} onKeyDown={(e) => { if (e.key === 'Enter') add() }} placeholder={noteable > 1 ? 'It goes on each to-do' : 'It goes on the to-do'} aria-label="What they said" className="h-full min-w-0 flex-1 bg-transparent text-[1rem] text-ink outline-none placeholder:text-[#a6a299] sm:text-[0.96875rem]" data-calls-said />
                  <Mic size="sm" bare onText={(t) => setSaid((v) => addSaid(v, t))} />
                  <button type="button" onClick={add} disabled={!said.trim()} aria-label="Add it" title="Add it" className={cn('inline-flex h-[2.375rem] w-[2.375rem] shrink-0 items-center justify-center rounded-full transition-colors', said.trim() ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-[#ddd6cb] text-white')} data-calls-add>
                    <ArrowUp className="h-[1.0625rem] w-[1.0625rem]" strokeWidth={2.6} />
                  </button>
                </div>
                {put > 0 && <div className="flex items-center gap-1.5 px-1 text-[0.8125rem] font-medium text-ok-700" data-calls-put={put}><Check className="h-3.5 w-3.5" strokeWidth={3} />On {put === 1 ? 'the to-do' : `all ${put} to-dos`}</div>}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}

export function DaySitesModal({ level }: { level: number }) {
  const s = useStore()
  const me = meOf(s.role)
  usePicks((x) => x.n)
  const plan = dayPlanOf(s, dayLines(s), me)
  const by = new Map(plan.stops.map((x) => [x.job.id, x]))
  return (
    <RoundsModal level={level} day={{
      jobs: plan.stops.map((x) => x.job),
      has: (id) => !!by.get(id)?.lines.length,
      round: (id) => !!by.get(id)?.round,
      below: (id) => { const x = by.get(id); return x?.lines.length ? <TodayLines bare lines={x.lines} me={me} label={x.job.name} /> : null },
    }} />
  )
}
