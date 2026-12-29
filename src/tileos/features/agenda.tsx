/* The agenda — meetings, walkthroughs, deliveries and what comes back, with their times.
 * For me, for anyone in the company, or for everyone at once. One click adds a meeting; clashes are caught there. */
import * as React from 'react'
import { CalendarDays, CalendarX2, Clock, Trash2, Users, MapPin, History, Check, Handshake, CircleCheck, Undo2 } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Avatar } from '@/tileos/components/ui/core'
import { Menu, MenuItem, Modal } from '@/tileos/components/ui/overlay'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { dayLabel, rangeLabel, parseTime, type CalEvent } from '@/tileos/data/calendar'
import { removeEvent, moveEvent, setEventPeople, renameEvent, noteEvent, addEventNote, doneEvent, noTimeYet } from './calendar'
import { Notes } from './notes'
import { WinHead, WatchPop, WhenPop, WinRow, WinTile, ROW_COLOR, clock, type WhenPick } from './winhead'
import { insidePeople } from './steps-ui'
import { labelFromIso, isoFromLabel, TODAY } from '@/tileos/lib/today'
import { realOwner } from './steps'

/* ================= one meeting or walkthrough: the same window as every to-do =================
 * On top: Meeting (or Walkthrough) and its project, its name (tap to change it) and what it's about. One box: who's in it
 * (tap: tick people on or off), when (tap the day, tap the time), where. The bin cancels it — after a "sure?" at the
 * bottom. Nothing else to go into: everything is changed right where it's shown. */
const EV_TIMES = Array.from({ length: 25 }, (_, i) => 7 * 60 + i * 30)
/** a meeting's When: its day and its time, picked together on a calendar — the same in its window and on Today */
export function eventWhen(e: CalEvent): WhenPick {
  return {
    title: 'When',
    value: labelFromIso(e.date),
    presets: ['Today', 'Tomorrow', 'Next Mon'],
    time: clock(e.start),
    times: EV_TIMES.map(clock),
    needTime: true,
    onPick: () => { /* the day and the time go together (onSet) */ },
    onSet: (label, t) => moveEvent(e.id, { date: isoFromLabel(label) || e.date, start: (t ? parseTime(t) : null) ?? e.start }),
  }
}

export function EventModal({ id, level, notes }: { id: string; level: number; /** opened from its Add notes: the notes box ready to type in */ notes?: boolean }) {
  const s = useStore()
  const e = s.events.find((x) => x.id === id)
  const [canceling, setCanceling] = React.useState(false)
  const [off, setOff] = React.useState(false)
  if (!e) return null
  const job = e.jobId ? s.jobs[e.jobId] : undefined
  const ours = insidePeople(s)
  const what = e.kind === 'walkthrough' ? 'Walkthrough' : 'Meeting'
  const me = meOf(s.role)
  /* who's in it, by their whole name — the site manager's untaken place is the company's own site manager */
  const people = Array.from(new Set(e.people.map((p) => realOwner(s, p))))
  const where = e.where || job?.address
  const toggle = (p: PersonKey) => setEventPeople(e.id, e.people.includes(p) ? e.people.filter((x) => x !== p) : [...e.people, p])
  /* (Dec 1) the same white list as a to-do's: who's in it (their circles), with whom, when, where */
  const soon = !e.done && e.date === TODAY ? 'warn' : !e.done && e.date < TODAY ? 'late' : undefined
  const rows = (
    <>
      <WatchPop title="Who’s in it" sub="From us. It’s on each one’s Today and calendar." align="end" pick={{ people: ours, me, current: e.people, onToggle: toggle, anyone: true }} trigger={
        <WinRow k="people" icon={<Users />} color={ROW_COLOR.who} label="Who’s in it" tap aria-label="Who’s in it. Add or take off" title="Who’s in it" data-event-who data-event-people={e.people.join(',')}
          value={people.length > 0
            ? <span className="flex items-center -space-x-1.5">{people.map((p) => <span key={p} className="inline-flex rounded-full ring-2 ring-white"><Avatar who={p} size={26} /><span className="sr-only">{p === me ? 'You' : PEOPLE[p]?.short || p}</span></span>)}</span>
            : <span>Add someone</span>} />
      } />
      {e.with && <WinRow k="with" icon={<Handshake />} color={ROW_COLOR.more} label="With" value={<span data-event-with>{e.with}</span>} />}
      {/* the day and the time in one: tap it — the calendar, the times beside it */}
      <WhenPop pick={eventWhen(e)} trigger={
        <WinRow k="when" icon={<CalendarDays />} color={ROW_COLOR.when} label="When" tone={soon} tap aria-label="When · change it" title="When" data-event-day data-event-time
          value={<span><span className="whitespace-nowrap">{dayLabel(e.date)}</span> <span className="whitespace-nowrap tnum">· {rangeLabel(e.start, e.dur)}</span></span>} />
      } />
      {where && <WinRow k="where" icon={<MapPin />} color={ROW_COLOR.where} label="Where" value={<span className="min-w-0">{where}</span>} />}
      {e.off ? <WinRow k="status" icon={<CalendarX2 />} color={ROW_COLOR.status} label="Status" tone="warn" value={<span data-event-off-on>It didn’t happen. No new time yet</span>} />
        : e.done && <WinRow k="status" icon={<CircleCheck />} color={ROW_COLOR.status} label="Status" tone="ok" value={<span data-event-done-on>Done {e.done}</span>} />}
    </>
  )
  return (
    <Modal
      level={level}
      /* the same size as every window that opens from a list */
      size="md"
      side
      onClose={s.close}
      title={e.title}
      header={<WinHead kind={{ icon: <CalendarDays />, label: what }} place={job ? job.name : 'Company'} onPlace={job ? () => s.swap({ t: 'job', id: job.id }) : undefined} title={e.title}
        edit={{ title: e.title, sub: e.note, onTitle: (v) => renameEvent(e.id, v), onSub: (v) => noteEvent(e.id, v) }}
        remove={() => setCanceling(true)} removeLabel={`Cancel the ${what.toLowerCase()}`} rows={rows} attrs={{ 'data-event-win': e.id }}
        /* (Dec 1) what's next, as tiles under its name: Done — or, cancelling it, the two answers */
        problem={canceling ? 'Cancel it? It comes off everyone’s calendar.' : undefined}
        actions={canceling ? (
          <>
            <WinTile icon={<Trash2 />} className="text-bad-600 [&>svg]:!text-bad-600" onClick={() => { removeEvent(e.id); s.close() }} data-event-cancel>Yes, cancel it</WinTile>
            <WinTile icon={<Undo2 />} onClick={() => setCanceling(false)}>Don’t cancel</WinTile>
          </>
        ) : !e.done ? (
          <>
            <WinTile main icon={<Check />} onClick={() => { doneEvent(e.id); s.close() }} data-event-done>Done</WinTile>
            {/* (Dec 29) he didn't show up: a new time, or none yet */}
            <Menu align="start" width={250} open={off} onOpenChange={setOff} trigger={<WinTile icon={<CalendarX2 />} data-event-off>Didn’t happen</WinTile>}>
              <MenuItem icon={<CalendarDays className="h-4 w-4" />} onSelect={() => setTimeout(() => (document.querySelector('[data-event-day]') as HTMLElement | null)?.click(), 60)} data-event-newtime>Set a new time</MenuItem>
              <MenuItem icon={<Clock className="h-4 w-4" />} onSelect={() => { noTimeYet(e.id); s.close() }} data-event-notime>No new time yet</MenuItem>
            </Menu>
          </>
        ) : e.off ? <WhenPop pick={eventWhen(e)} trigger={<WinTile main icon={<CalendarDays />} data-event-settime>Set a new time</WinTile>} /> : undefined} />}
    >
      {/* what people wrote on it — the same as every to-do's */}
      <Notes kind="event" me={me} notes={e.notes || []} onAdd={e.done ? undefined : (x) => addEventNote(e.id, x)} focus={notes} />
      {/* when it was set, and by whom — one quiet line */}
      {e.by && <div className="mt-4 flex items-center justify-center gap-1.5 text-[0.8125rem] text-faint" data-event-by><History className="h-3.5 w-3.5" />Set {e.made ? `${e.made.date}${e.made.time ? `, ${e.made.time}` : ''} ` : ''}by {e.by === me ? 'you' : PEOPLE[e.by]?.short || 'someone'}</div>}
    </Modal>
  )
}
