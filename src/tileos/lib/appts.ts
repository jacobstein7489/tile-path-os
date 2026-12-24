/* (Dec 23, Jacob: "The system needs to constantly look and remind… if someone has a meeting today, Yaakov was supposed
 * to measure it, and he forgot. If I wouldn't have reminded him, he would have forgot… did you do this already? Pop up")
 * Anything set for a time — a meeting or walkthrough on the calendar, a to-do at a time ("Measure 12 Oak, 2 PM"):
 *   1. the morning: each person's for the day
 *   2. before it: a visit (somewhere to go) an hour before, to get there; the rest 15 minutes before
 *   3. its time over and not marked done: "Did it happen?" — Done, or Not yet (a new time)
 *   4. still nothing an hour after that: the admin, and whoever set it, hear "No answer from Yakov"
 *   5. 5:30 PM on a work day: what's still open from today, once
 * The phones (lib/remind.server) and the app (features/didit) go by these same rules. */

export type Appt = {
  kind: 'event' | 'task'
  id: string
  title: string
  jobId?: string
  /** its day (ISO) and minutes from midnight */
  day: string
  start: number
  /** when it's over: a meeting's end, a to-do's time and a half hour */
  end: number
  /** whose it is: the meeting's people, the to-do's person (and whoever shares it) */
  people: string[]
  /** who set it (or gave it) */
  by?: string
  /** somewhere to go: reminded an hour before */
  site: boolean
}

/** a visit: somewhere to go — measure, walkthrough, look at, stop by */
const VISIT = /\b(measur\w*|walk ?-?through\w*|site visit|visit\w*|stop (by|at)|go (to|see|look)|look at|inspect\w*|check (the )?(site|heights|levels|floor|subfloor)|on site)\b/i
export const isVisit = (title: string, kind?: string) => kind === 'walkthrough' || VISIT.test(title)

/** how long before: a visit, the rest */
export const BEFORE_VISIT = 60
export const BEFORE_OTHER = 15
/** a to-do at a time is asked about a half hour after it (a meeting: when it ends) */
export const ASK_AFTER = 30
/** no answer this long after it was asked: the admin hears */
export const NO_ANSWER = 60
/** 5:30 PM: what's still open from today */
export const DAY_END = 17 * 60 + 30

export function apptOfEvent(e: { id: string; jobId?: string; kind?: string; title: string; date: string; start: number; dur?: number; people?: string[]; where?: string; by?: string; done?: string | boolean }): Appt | null {
  if (e.done || !e.people?.length || typeof e.start !== 'number' || !e.date) return null
  /* one at a project is somewhere to go — unless it's the office, a call */
  const away = isVisit(e.title, e.kind) || (!!e.jobId && !/\b(office|zoom|call|phone)\b/i.test(`${e.title} ${e.where || ''}`))
  return { kind: 'event', id: e.id, title: e.title, jobId: e.jobId, day: e.date, start: e.start, end: e.start + (e.dur && e.dur > 0 ? e.dur : 60), people: e.people, by: e.by, site: away }
}

export function apptOfTask(t: { id: string; jobId?: string; title: string; owner?: string; also?: string[]; state?: string; hold?: unknown; paused?: unknown; goOver?: boolean; givenBy?: string; by?: string }, day: string | undefined, start: number | null): Appt | null {
  if (!day || start == null || t.state !== 'now' || t.hold || t.paused || t.goOver || !t.owner) return null
  return { kind: 'task', id: t.id, title: t.title, jobId: t.jobId, day, start, end: start + ASK_AFTER, people: [t.owner, ...(t.also || []).filter((p) => p !== t.owner)], by: t.givenBy || t.by, site: isVisit(t.title) }
}

/** when it's reminded before */
export const remindAt = (a: Appt) => a.start - (a.site ? BEFORE_VISIT : BEFORE_OTHER)
/** when "Did it happen?" comes */
export const askAt = (a: Appt) => a.end
/** when the admin hears nobody answered */
export const noAnswerAt = (a: Appt) => a.end + NO_ANSWER
/** its own key: moved to another time, it's a new one (asked again then) */
export const apptKey = (a: Pick<Appt, 'kind' | 'id' | 'day' | 'start'>) => `${a.kind}:${a.id}:${a.day}:${a.start}`
