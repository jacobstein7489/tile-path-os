/* (Dec 23, Jacob: "The system has to constantly check on things and tell him, did you do this already? Pop up")
 * The app's side of lib/appts. When the time of something of yours is over — a meeting or walkthrough, a to-do at a
 * time — and it isn't marked done, a small window asks "Did it happen?": Done, or Not yet (later today, the next work
 * day, or pick a day). Put away (✕): asked again in an hour. With the app closed, the phone asks the same
 * (lib/remind.server). And what nobody answered, an hour after: on the admin's Today (and whoever set it), "No answer:
 * Measure the master bath", with whose it is. */
import * as React from 'react'
import { CalendarDays, Check, ChevronDown, ListTodo } from 'lucide-react'
import { useStore, meOf, NOW, clockNow, type Store } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem } from '@/tileos/components/ui/overlay'
import { REAL } from '@/tileos/lib/save'
import { TODAY, TOMORROW, dayLongFull, md } from '@/tileos/lib/today'
import { parseTime, timeLabel } from '@/tileos/data/calendar'
import { apptOfEvent, apptOfTask, apptKey, askAt, noAnswerAt, type Appt } from '@/tileos/lib/appts'
import { doneEvent, moveEvent, noTimeYet } from './calendar'
import { setTaskTime } from './taskshare'
import { taskIso, nextWorkDay } from './mytasks'
import type { Task } from '@/tileos/data/work'

export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() }
/* given its time after that time had already passed ("call him at 5", typed at 5:40): nothing to ask */
const setAfter = (t: Task, min: number) => {
  const l = [...(t.log || [])].reverse().find((x) => x.date === NOW && (/^Created/.test(x.text) || /^Time: /.test(x.text)))
  const at = l?.time ? parseTime(l.time) : null
  return at != null && at > min
}
/** today's things set for a time, the same as the phones go by */
export function apptsToday(s: Pick<Store, 'events' | 'tasks'>): Appt[] {
  return [
    ...s.events.map((e) => apptOfEvent(e)),
    ...s.tasks.map((t) => { const min = parseTime(t.at); return min != null && !setAfter(t, min) ? apptOfTask(t, taskIso(t) || undefined, min) : null }),
  ].filter((a): a is Appt => !!a && a.day === TODAY)
}
/* put away: asked again in an hour (by its key, on this phone or computer) */
const laterKey = (s: Store) => `tileos-didit-later:${REAL.email || 'preview'}:${meOf(s.role)}`
const readLater = (s: Store): Record<string, number> => { try { return JSON.parse(localStorage.getItem(laterKey(s)) || '{}') || {} } catch { return {} } }
export function putOffCheck(k: string, mins: number) {
  const s = useStore.getState()
  const keep = Object.fromEntries(Object.entries(readLater(s)).filter(([, t]) => t > Date.now() - 864e5))
  keep[k] = Date.now() + mins * 60e3
  try { localStorage.setItem(laterKey(s), JSON.stringify(keep)) } catch { /* private window */ }
}
/** mine whose time is over and still not marked done — the ones put away for now left out (unless asked for) */
export function myChecks(s: Store, now = nowMin(), all = false): Appt[] {
  const me = meOf(s.role)
  const later = all ? {} : readLater(s)
  return apptsToday(s).filter((a) => a.people.includes(me) && now >= askAt(a) && !((later[apptKey(a)] || 0) > Date.now())).sort((a, b) => a.start - b.start)
}
/** what nobody answered an hour after it was asked: the admin's (and whoever set it) — not their own */
export function noAnswers(s: Store, me: string = meOf(s.role), now = nowMin()): Appt[] {
  const boss = s.role === 'owner' || s.role === 'pm'
  return apptsToday(s).filter((a) => !a.people.includes(me) && (boss || a.by === me) && now >= noAnswerAt(a)).sort((a, b) => a.start - b.start)
}
const openItem = (a: Appt) => { const s = useStore.getState(); s.open(a.kind === 'event' ? { t: 'event', id: a.id } : { t: 'task', id: a.id }) }

/** "Did it happen?" — one thing, its project and time; Done, or Not yet */
export function DidItModal({ k, level }: { k: string; level: number }) {
  const s = useStore()
  const a = myChecks(s, nowMin(), true).find((x) => apptKey(x) === k)
  /* done or moved meanwhile (on another phone): nothing to ask */
  React.useEffect(() => { if (!a) useStore.getState().closeLevel(level) }, [!a]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) return null
  const job = a.jobId ? s.jobs[a.jobId]?.name : undefined
  const later = () => { putOffCheck(k, 60); s.close() }
  const done = () => { s.close(); if (a.kind === 'event') doneEvent(a.id); else s.completeTask(a.id) }
  /* not yet: a new time — later today (an hour from now, on the quarter hour), the next work day at its time, or a
     day picked in its own window */
  const soon = Math.ceil((nowMin() + 60) / 15) * 15
  const lateNight = soon > 20 * 60
  const next = nextWorkDay(TODAY)
  const nextWord = next === TOMORROW ? 'Tomorrow' : dayLongFull(next).split(',')[0]
  const move = (to: 'soon' | 'next') => {
    s.close()
    if (a.kind === 'event') { moveEvent(a.id, to === 'soon' ? { date: TODAY, start: soon } : { date: next, start: a.start }); return }
    if (to === 'soon') { setTaskTime(a.id, timeLabel(soon)); return }
    s.commit((st) => {
      const t = st.tasks.find((x) => x.id === a.id)
      if (!t) return
      t.due = md(next)
      t.dueTone = 'neutral'
      ;(t.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(st.role), text: `Moved to ${md(next)} · it didn’t happen at ${timeLabel(a.start)}` })
    }, `Moved to ${nextWord.toLowerCase() === 'tomorrow' ? 'tomorrow' : nextWord}, ${timeLabel(a.start)}`, { tone: 'done' })
  }
  return (
    <Modal
      level={level}
      size="sm"
      /* a phone: a short card at the bottom */
      className="max-sm:mt-auto max-sm:h-auto max-sm:max-h-[85dvh]"
      onClose={later}
      title="Did it happen?"
      footer={<>
        <Menu align="start" width={220} trigger={<button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-[0.5625rem] px-3 text-[0.875rem] font-semibold text-ink-2 hover:bg-wash max-sm:h-11" data-didit-notyet>Not yet<ChevronDown className="h-4 w-4 text-faint" /></button>}>
          {!lateNight && <MenuItem onSelect={() => move('soon')} hint={timeLabel(soon)} data-didit-soon>Later today</MenuItem>}
          <MenuItem onSelect={() => move('next')} hint={timeLabel(a.start)} data-didit-next>{nextWord}</MenuItem>
          <MenuItem onSelect={() => { s.close(); openItem(a) }} data-didit-pick>Pick a day</MenuItem>
          {a.kind === 'event' && <MenuItem onSelect={() => { s.close(); noTimeYet(a.id) }} data-didit-notime>No new time yet</MenuItem>}
        </Menu>
        <Button className="ml-auto max-sm:flex-1" variant="primary" icon={<Check />} onClick={done} data-didit-done>Done</Button>
      </>}
    >
      <button type="button" onClick={() => { s.close(); openItem(a) }} className="-mx-2 flex w-[calc(100%+1rem)] items-start gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-wash/70" data-didit={k}>
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-wash-2 text-[#8a8478] [&_svg]:h-4 [&_svg]:w-4" aria-hidden>{a.kind === 'event' ? <CalendarDays /> : <ListTodo />}</span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[1rem] font-semibold leading-snug text-ink" data-didit-title>{a.title}</span>
          <span className="block text-[0.875rem] leading-5 text-muted" data-didit-when>{[job, timeLabel(a.start)].filter(Boolean).join(' · ')}</span>
        </span>
      </button>
    </Modal>
  )
}
