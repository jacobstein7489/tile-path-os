/* (Dec 29, 11:14, Jacob: "I don't want to send updates every time I finish a job. I want to send at the end of the day all the jobs I
 * visited") The day's jobs that go to David together: who gets them, which are saved, which he has. Its window is sendday; Today
 * shows what's saved and not sent */
import { addHist, clockNow, meOf, type Store } from '@/tileos/store'
import type { Job } from '@/tileos/data/model'
import type { DiaryEntry } from '@/tileos/data/field'
import type { Notice } from '@/tileos/data/work'
import { TODAY, isoFromLabel } from '@/tileos/lib/today'
import { autoWho } from './autowho'
import { checkerOf, type Checker } from './pocheck'
import { linePage, lineState } from './waline'

/** who gets the day: whoever was put in for it, else David, the way his POs reach him */
export function dayTo(s: Pick<Store, 'rules' | 'team'>): Checker {
  const r = s.rules.dayTo || {}, d = checkerOf(s)
  if (!r.name) return { ...d, phone: r.phone || d.phone, email: r.email || d.email }
  const m = r.key ? s.team.find((x) => x.key === r.key) : undefined
  return { name: m?.first || r.name, key: r.key, phone: r.phone || m?.phone, email: r.email || m?.email }
}
/** whose job it is to send it: the one who walks the jobs. Never the one who gets it */
export function sendsDay(s: Pick<Store, 'rules' | 'team' | 'role'>): boolean {
  const me = meOf(s.role), who = autoWho(s, 'rounds')
  return (who ? me === who : s.role === 'owner') && dayTo(s).key !== me
}

export type DayRow = { job: Job; entries: DiaryEntry[]; videos: number; photos: number; /** he has it already */ sent: boolean }
/** the jobs with an update that day, as they were saved */
export function dayRows(s: Pick<Store, 'rules' | 'team' | 'diary' | 'jobs'>, day: string = TODAY): DayRow[] {
  const to = [dayTo(s).name, ...(s.rules.daySent?.day === day ? [s.rules.daySent.to] : [])]
  return Object.entries(s.diary).flatMap(([id, all]): (DayRow & { at: number })[] => {
    const job = s.jobs[id], entries = (all || []).filter((e) => (isoFromLabel(e.date) || TODAY) === day)
    if (!job || !entries.length) return []
    const media = entries.flatMap((e) => e.rooms.flatMap((r) => r.media || [])), videos = media.filter((m) => m.kind === 'video').length
    return [{ job, entries, videos, photos: media.length - videos, sent: entries.every((e) => to.some((n) => e.shared?.to.includes(n))), at: Number(/\d{13}/.exec(entries[entries.length - 1].id)?.[0] || 0) }]
  }).sort((a, b) => a.at - b.at)
}
/** he has these: said on each, and on Today */
export function sentDay(s: Store, day: string, ids: string[], to: string, by: string[]) {
  s.rules.daySent = { day, at: new Date().toISOString(), to, by: Array.from(new Set([...(s.rules.daySent?.day === day && s.rules.daySent.to === to ? s.rules.daySent.by : []), ...by])) }
  ids.forEach((id) => {
    const l = (s.diary[id] || []).filter((e) => (isoFromLabel(e.date) || TODAY) === day)
    if (l.some((e) => !e.shared?.to.includes(to))) addHist(s, id, { who: meOf(s.role), kind: 'field', title: `Sent to ${to} with the day’s jobs` })
    l.forEach((e) => { e.shared = { to: Array.from(new Set([...(e.shared?.to || []), to])), day: TODAY, time: clockNow() } })
  })
}
/** the last message with that day's page */
export const dayLine = (s: Pick<Store, 'notices'>, day: string = TODAY): Notice | undefined =>
  s.notices.filter((n) => { const p = n.wa?.echo ? linePage(n).page : null; return p?.kind === 'jobs' && p.url.includes(`/d.${day}.`) }).sort((a, b) => Date.parse(b.wa!.at || '') - Date.parse(a.wa!.at || ''))[0]
/** "Sent to David at 5:40 PM, read" */
export function daySentWords(s: Pick<Store, 'rules' | 'notices'>, day: string = TODAY): string {
  const x = s.rules.daySent
  if (x?.day !== day) return ''
  const n = dayLine(s, day), got = n ? (n.wa?.failed ? 'the WhatsApp didn’t go' : lineState(n).toLowerCase()) : ''
  return `Sent to ${x.to} at ${new Date(x.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}${got && got !== 'sent' ? `, ${got}` : ''}`
}
