/* The calendar: add a meeting or walkthrough, see who's busy, and catch a clash before it happens. */
import { useStore, addHist, closeTasks, meOf, newTask, NOW, clockNow, type Store } from '@/tileos/store'
import { CAL_TODAY, dayLabel, timeLabel, overlaps, parseTime, type CalEvent } from '@/tileos/data/calendar'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY, addDays, pickedLabel, workday } from '@/tileos/lib/today'

const S = () => useStore.getState()

export type Busy = { id: string; title: string; sub?: string; start: number; dur: number; people: PersonKey[]; jobId?: string; kind: 'meeting' | 'walkthrough' | 'report' }

/** everything with a time for these people on a day: meetings, walkthroughs and fixed-time reports */
export function busyFor(s: Pick<Store, 'events' | 'tasks' | 'jobs'>, date: string, people: PersonKey[] | null): Busy[] {
  const hit = (ps: PersonKey[]) => !people || ps.some((p) => people.includes(p))
  const out: Busy[] = s.events
    .filter((e) => e.date === date && hit(e.people))
    .map((e) => ({ id: e.id, title: e.title, sub: [e.jobId ? s.jobs[e.jobId]?.name : '', e.with ? `with ${e.with}` : ''].filter(Boolean).join(' · ') || undefined, start: e.start, dur: e.dur, people: e.people, jobId: e.jobId, kind: e.kind }))
  const wd = new Date(date + 'T12:00:00').getDay()
  if (wd > 0 && wd < 6)
    s.tasks
      .filter((t) => t.repeat && t.repeatAt && t.state !== 'done' && hit([t.owner]))
      .forEach((t) => {
        const m = parseTime(t.repeatAt)
        if (m != null) out.push({ id: t.id, title: t.title.split(/ — | · |\. (?=[A-Z])/)[0], start: m, dur: 30, people: [t.owner], kind: 'report' })
      })
  return out.sort((a, b) => a.start - b.start)
}

export function clashesWith(s: Pick<Store, 'events' | 'tasks' | 'jobs'>, slot: { date: string; start: number; dur: number }, people: PersonKey[]) {
  return busyFor(s, slot.date, people).filter((b) => overlaps(slot, { date: slot.date, start: b.start, dur: b.dur }))
}

/** the next time that works for everyone, between 7 AM and 6 PM */
export function nextFree(s: Pick<Store, 'events' | 'tasks' | 'jobs'>, date: string, from: number, dur: number, people: PersonKey[]) {
  for (let t = Math.max(7 * 60, from); t + dur <= 18 * 60; t += 30) if (!clashesWith(s, { date, start: t, dur }, people).length) return t
  return null
}

const upcomingFor = (events: CalEvent[], jobId: string) =>
  events.filter((e) => e.jobId === jobId && e.date >= CAL_TODAY).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)

export function addEvent(e: Omit<CalEvent, 'id'>) {
  const id = 'ev' + Date.now().toString(36)
  S().commit((s) => {
    s.events.push({ ...e, id, by: e.by || meOf(s.role), made: { date: NOW, time: clockNow() } })
    if (e.jobId) {
      /* the project's next meeting on the Game plan follows the calendar */
      const next = upcomingFor(s.events, e.jobId)[0]
      if (next?.id === id) s.prep[e.jobId] = { ...(s.prep[e.jobId] || {}), meeting: { text: e.title, day: dayLabel(e.date), time: timeLabel(e.start) } }
      addHist(s, e.jobId, {
        who: meOf(s.role),
        kind: 'schedule',
        title: `${e.kind === 'walkthrough' ? 'Walkthrough' : 'Meeting'} set · ${dayLabel(e.date)} ${timeLabel(e.start)}`,
        detail: [e.title, e.people.map((p) => PEOPLE[p].short).join(', '), e.with ? `with ${e.with}` : ''].filter(Boolean).join(' · '),
      })
    }
  }, `${e.title} · ${dayLabel(e.date)} at ${timeLabel(e.start)}. On the agenda`)
  return id
}

/** (Dec 1) a meeting set about a to-do (a problem: meet on site): the to-do waits for it — off Today till that day,
 *  back on it that day ("Meeting Thu 9:00 AM") to say if it's fixed */
export function waitForMeeting(taskId: string, evId: string, date: string, start: number) {
  const at = `${dayLabel(date)} ${timeLabel(start)}`
  S().commit((s) => {
    const t = s.tasks.find((x) => x.id === taskId)
    if (!t || t.state === 'done') return
    t.state = 'waiting'
    t.followUp = date <= TODAY ? 'Today' : pickedLabel(date)
    delete t.waitingOn
    delete t.check
    t.meet = { id: evId, date, start }
    ;(t.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(s.role), text: `Meeting set · ${at}` })
  }, undefined, { undo: false })
}

export function removeEvent(id: string) {
  const e0 = S().events.find((x) => x.id === id)
  S().commit((s) => {
    const e = s.events.find((x) => x.id === id)
    s.events = s.events.filter((x) => x.id !== id)
    if (e?.jobId) {
      const next = upcomingFor(s.events, e.jobId)[0]
      s.prep[e.jobId] = { ...(s.prep[e.jobId] || {}), meeting: next ? { text: next.title, day: dayLabel(next.date), time: timeLabel(next.start) } : { text: 'TBD' } }
      addHist(s, e.jobId, { who: meOf(s.role), kind: 'schedule', title: `${e.kind === 'walkthrough' ? 'Walkthrough' : 'Meeting'} canceled · ${e.title}`, detail: `Was ${dayLabel(e.date)} ${timeLabel(e.start)}` })
    }
  }, `${e0?.kind === 'walkthrough' ? 'Walkthrough' : 'Meeting'} canceled`, { sub: e0 && /design/i.test(e0.title) ? 'It’s off everyone’s calendar. The design meeting step is back to “set the meeting”.' : 'It’s off everyone’s calendar.' })
}
/** a new day or time (and who's in it) — everyone in it is told again */
export function moveEvent(id: string, p: { date: string; start: number; people?: PersonKey[]; with?: string }) {
  S().commit((s) => {
    const e = s.events.find((x) => x.id === id)
    if (!e) return
    const was = `${dayLabel(e.date)} ${timeLabel(e.start)}`
    e.date = p.date
    e.start = p.start
    /* the one that didn't happen: it's on again, and its to-do is done */
    if (e.off) { delete e.off; delete e.done; delete e.doneTime }
    closeTasks(s, s.tasks.filter((t) => t.state !== 'done' && t.action?.kind === timeKind(id)).map((t) => t.id), `New time: ${dayLabel(p.date)} ${timeLabel(p.start)}`)
    if (p.people?.length) e.people = p.people
    if (p.with !== undefined) e.with = p.with
    e.by = meOf(s.role)
    if (e.jobId) {
      const next = upcomingFor(s.events, e.jobId)[0]
      if (next) s.prep[e.jobId] = { ...(s.prep[e.jobId] || {}), meeting: { text: next.title, day: dayLabel(next.date), time: timeLabel(next.start) } }
      addHist(s, e.jobId, { who: meOf(s.role), kind: 'schedule', title: `${e.kind === 'walkthrough' ? 'Walkthrough' : 'Meeting'} moved · ${dayLabel(p.date)} ${timeLabel(p.start)}`, detail: `Was ${was}` })
    }
  }, `Moved to ${dayLabel(p.date)} ${timeLabel(p.start)}`, { sub: 'Everyone in it sees the new time.' })
}

/** who from us is in it — ticked on or off right in its window; the line says it (no pop-up for each one) */
export function setEventPeople(id: string, people: PersonKey[]) {
  if (!people.length) return
  S().commit((s) => {
    const e = s.events.find((x) => x.id === id)
    if (!e) return
    e.people = people
    if (e.jobId) addHist(s, e.jobId, { who: meOf(s.role), kind: 'schedule', title: `${e.kind === 'walkthrough' ? 'Walkthrough' : 'Meeting'} · who’s in it`, detail: people.map((p) => PEOPLE[p]?.short || p).join(', ') })
  }, undefined, { undo: false })
}
/** its name, changed right in its window */
export function renameEvent(id: string, title: string) {
  const t = title.trim()
  if (!t) return
  S().commit((s) => { const e = s.events.find((x) => x.id === id); if (e) e.title = t }, undefined, { undo: false })
}
/** a note on it — the same as on a to-do */
export function addEventNote(id: string, text: string) {
  const t = text.trim()
  if (!t) return
  S().commit((s) => { const e = s.events.find((x) => x.id === id); if (e) (e.notes ||= []).push({ date: NOW, time: clockNow(), who: meOf(s.role), text: t }) }, undefined, { undo: false })
}
/** it happened: done — off Today, in the project's history */
export function doneEvent(id: string) {
  const e0 = S().events.find((x) => x.id === id)
  if (!e0) return
  S().commit((s) => {
    const e = s.events.find((x) => x.id === id)
    if (!e) return
    e.done = NOW
    e.doneTime = clockNow()
    if (e.jobId) addHist(s, e.jobId, { who: meOf(s.role), kind: 'schedule', title: `${e.kind === 'walkthrough' ? 'Walkthrough' : 'Meeting'} done · ${e.title}` })
  }, `${e0.title} · done`, { tone: 'done' })
}
/** (Dec 29, 9:24, Jacob: "that guy didn't show up. He said we'll reschedule. We don't know yet, so we don't have such an
 *  option. The system asks you when") it didn't happen and nobody knows the new time: off Today and everyone's calendar, and a
 *  to-do comes back in two work days to set one. Set, it's the same meeting on its new day */
const timeKind = (id: string) => 'evtime:' + id
export function noTimeYet(id: string) {
  const e0 = S().events.find((x) => x.id === id)
  if (!e0) return
  const day = workday(addDays(workday(addDays(TODAY, 1)), 1)), what = e0.kind === 'walkthrough' ? 'walkthrough' : 'meeting'
  S().commit((s) => {
    const e = s.events.find((x) => x.id === id)
    if (!e) return
    const me = meOf(s.role)
    e.done = NOW
    e.doneTime = clockNow()
    e.off = NOW
    if (!s.tasks.some((t) => t.state !== 'done' && t.action?.kind === timeKind(id))) newTask(s, { jobId: e.jobId || '', title: `Set a new time: ${e.title}`, type: 'Schedule', owner: me, for: [s.role], state: 'now', due: pickedLabel(day), tone: 'neutral', where: e.with ? `With ${e.with}` : undefined, detail: `It didn’t happen on ${dayLabel(e.date)}. No new time yet.`, action: { label: 'Set the time', kind: timeKind(id) }, log: [{ date: NOW, time: clockNow(), who: me, text: `The ${what} on ${dayLabel(e.date)} didn’t happen` }] } as any)
    if (e.jobId) {
      const next = upcomingFor(s.events.filter((x) => x.id !== id), e.jobId)[0]
      s.prep[e.jobId] = { ...(s.prep[e.jobId] || {}), meeting: next ? { text: next.title, day: dayLabel(next.date), time: timeLabel(next.start) } : { text: 'TBD' } }
      addHist(s, e.jobId, { who: me, kind: 'schedule', title: `${what[0].toUpperCase()}${what.slice(1)} didn’t happen · ${e.title}`, detail: 'No new time yet' })
    }
  }, 'Off your list, no new time yet', { sub: `A to-do comes back ${dayLabel(day)} to set one.` })
}
/** what it's about — the note under its name (empty: none) */
export function noteEvent(id: string, note: string) {
  S().commit((s) => { const e = s.events.find((x) => x.id === id); if (!e) return; const n = note.trim(); if (n) e.note = n; else delete e.note }, undefined, { undo: false })
}
