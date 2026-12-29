/* Who was on each job, day by day: the crew list as it was sent for that day (or fixed after). The one place the whole
 * app reads it from: Where the crews are, the Schedule's days, Today, the installers. A day with no list: nobody said,
 * so nothing is made up. */
import type { Store } from '@/tileos/store'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { CrewLine, CrewSent } from '@/tileos/lib/crewmail'
import { TODAY, addDays, dayShort, isoFromLabel } from '@/tileos/lib/today'

/** the list kept for a day: its own (Dec 15 on), else the one kept in the settings that first day */
export const sentFor = (s: Pick<Store, 'rules' | 'crewDays'>, day: string): CrewSent | undefined => s.crewDays?.[day] || s.rules.crewSent?.[day]
export type Row = CrewLine
export type Listed = { rows: Row[]; jobs: Record<string, any>; by?: string; on?: string; time?: string; fixed?: CrewSent['fixed']; added?: boolean }
type Src = Pick<Store, 'rules' | 'jobs' | 'crewDays' | 'hist'>

/* ---- the lists sent before each day's was kept: read back out of each project's history ("Crew for Tue, Dec 8 ·
   Leo Russo, 3 people", the evening before; "Crew report · Leo Russo, 3 people on site", that morning) ---- */
const PLAN = /^Crew for (?:[A-Z][a-z]{2}, )?([A-Z][a-z]{2} \d{1,2}(?:, \d{4})?) · (?:nobody there|(.+), (\d+) (?:person|people))$/
const MORNING = /^Crew report · (?:nobody on site today|(.+), (\d+) (?:person|people) on site)$/
const keyOf = (name?: string) => {
  const n = (name || '').replace(/’s crew$/, '').trim()
  const k = (Object.keys(PEOPLE) as PersonKey[]).find((x) => PEOPLE[x]?.name === n || PEOPLE[x]?.short === n)
  return { crew: k || '', name: k ? undefined : n || undefined }
}
type Heard = Row & { by: string; on: string; morning: boolean }
const heardMemo = new WeakMap<object, Record<string, Heard[]>>()
function heard(hist: Store['hist']): Record<string, Heard[]> {
  const hit = heardMemo.get(hist)
  if (hit) return hit
  const days: Record<string, Heard[]> = {}
  Object.entries(hist || {}).forEach(([jobId, list]) => {
    const seen = new Set<string>()
    /* the newest first: a list sent again, or that morning's, is the one that stands */
    ;(list || []).forEach((h) => {
      const t = h.title || ''
      const p = PLAN.exec(t)
      const m = p ? null : MORNING.exec(t)
      if (!p && !m) return
      const day = p ? isoFromLabel(p[1]) : isoFromLabel(h.date)
      if (!day || seen.has(day)) return
      seen.add(day)
      const name = p ? p[2] : m![1]
      const n = Number((p ? p[3] : m![2]) || 0)
      ;(days[day] ||= []).push({ jobId, ...keyOf(name), workers: n, note: h.detail || '', by: h.who, on: isoFromLabel(h.date) || day, morning: !!m })
    })
  })
  heardMemo.set(hist, days)
  return days
}
/** that day's list: as it was sent (or fixed); one sent before they were kept, out of the projects' history */
export function crewListOf(s: Src, day: string): Listed | null {
  const k = sentFor(s, day)
  if (k?.rows?.length) return { rows: k.rows, jobs: { ...s.jobs, ...(k.jobs || {}) }, by: k.by, on: k.on, time: k.time, fixed: k.fixed, added: k.added }
  let h = (heard(s.hist)[day] || []).filter((r) => s.jobs[r.jobId])
  /* sent that morning too: that one's the day's list (a project left off it isn't there) */
  if (h.some((r) => r.morning)) h = h.filter((r) => r.morning)
  if (!h.length) return null
  const rows = [...h].sort((a, b) => (b.workers > 0 ? 1 : 0) - (a.workers > 0 ? 1 : 0) || (s.jobs[a.jobId]?.name || '').localeCompare(s.jobs[b.jobId]?.name || ''))
  const last = [...h].sort((a, b) => b.on.localeCompare(a.on))[0]
  /* the time it went out: on the project, while it's still that day's */
  const at = Object.values(s.jobs).map((j) => (j.onSite?.day === day ? j.onSite : j.crewPlan?.day === day ? j.crewPlan : undefined)).find((c) => c?.time)
  return { rows: rows.map(({ by: _b, on: _o, morning: _m, ...r }) => r), jobs: s.jobs, by: last.by, on: last.on, time: at?.on === last.on ? at.time : undefined }
}
/** how many people worked that day, by its list (none sent: null) */
export function peopleOn(s: Src, day: string): number | null {
  const l = crewListOf(s, day)
  return l ? l.rows.reduce((n, r) => n + (r.workers > 0 ? r.workers : 0), 0) : null
}
/** the job's line on that day's list (no list, or the job isn't on it: undefined) */
export const saidOn = (s: Src, jobId: string, day: string): Row | undefined => (sentFor(s, day)?.rows || crewListOf(s, day)?.rows)?.find((r) => r.jobId === jobId)
/** where a crew was that day, by its list: the jobs with people (no list that day: null) */
export function jobsOfCrew(s: Src, crew: string, day: string): Row[] | null {
  const rows = sentFor(s, day)?.rows || crewListOf(s, day)?.rows
  return rows ? rows.filter((r) => r.crew === crew && r.workers > 0) : null
}
/** "3 people", "1 person" */
export const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

/** "today at 7:40 AM", "yesterday at 6:12 PM", "Fri, Dec 11 at 6:05 PM" */
const whenWords = (on?: string, time?: string) => { if (!on) return ''; const d = on === TODAY ? 'today' : on === addDays(TODAY, -1) ? 'yesterday' : dayShort(on); return time ? `${d} at ${time}` : d }
export const nameOf = (k?: string) => (k ? PEOPLE[k as PersonKey]?.short || PEOPLE[k as PersonKey]?.name || '' : '')
/** a line's crew: his short name (one no longer on the team: the name it was sent with) */
export const crewName = (r: Row) => nameOf(r.crew) || r.name || ''
/** who sent it and when; changed after: who and when too (put in after the day: just that) */
export function sentWords(list: Listed | null, me?: string): string {
  if (!list) return ''
  const who = (k?: string) => (k === me ? 'you' : nameOf(k) || 'someone')
  const fixed = list.fixed && `${who(list.fixed.by)} ${whenWords(list.fixed.on, list.fixed.time)}`
  if (list.added && fixed) return `Added by ${fixed}`
  return [list.by ? `Sent by ${who(list.by)} ${whenWords(list.on, list.time)}` : '', fixed ? `fixed by ${fixed}` : ''].filter(Boolean).join(' · ')
}
