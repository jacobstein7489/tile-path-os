/* (Dec 31, 16:57, Jacob: "I want to know if the vendor and the GC's portal is worked out") What an installer sees on his own page besides his bill
 * (lib/listpage draws it): his jobs, when he's on each, what's left for him there, a PO that waits for his yes. Always as it is now: what's
 * added later is on it too. Worked out in one place for the page his link opens (made on the server, lib/list.server) and for the same page
 * shown in the office. Plain data in, plain data out. Only what's his, and only once he was told: a job he's only planned for isn't on it */
import { beyond } from '@/lib/esc'
import { isPrepLine, takesTile } from './updatewords'

type Surf = { name: string; sf?: number; state?: string; pct?: number }
type Room = { name: string; floor?: string; surfaces: Surf[] }
type Job = { id: string; name: string; address?: string; stage: string; hold?: unknown; crew?: string }
type Punch = { id: string; jobId: string; text: string; where?: string; owner?: string; status: string; note?: string; due?: string; media?: string[]; byLink?: string; byLinkWho?: string }
type Todo = { id: string; jobId?: string | null; title: string; short?: string; owner?: string; state?: string; due?: string }
type Booking = { jobId: string; crew: string; start: string; end: string; label?: string; status?: string }
type Po = { id: string; jobId: string; crew: string; status: string }
export type HisIn = {
  who: string; /** "2026-12-31", where the jobs are */ today: string;
  jobs: Job[]; /** who each job was given to */ installer: Record<string, string | undefined>; rooms: Record<string, Room[] | undefined>; bookings: Booking[]; punch: Punch[]; tasks: Todo[]; pos: Po[];
}
export type HisFix = { id: string; text: string; where?: string; when?: string; late?: boolean; /** its pictures and videos, by their files */ media: string[]; /** he said it's done, or it was checked */ done?: 'his' | 'checked'; /** he can take it back */ undo?: boolean }
export type HisJob = {
  id: string; name: string; address?: string; /** …and what's left of it to say, under its name */ place?: string; /** he's there now, it's on hold, or the day he starts (or goes back) */ stand?: 'now' | 'hold'; start?: string; back?: boolean;
  fix: HisFix[]; done: HisFix[]; todo: { text: string; when?: string; late?: boolean }[]; /** what's still to install, a room at a time */ rooms: { name: string; what: string; pct: number }[]; pos: string[];
}
export type HisWork = { jobs: HisJob[]; /** his, and nothing to do there yet: the next one first */ soon: HisJob[]; /** POs he didn't answer yet */ wait: { po: string; job: string }[]; /** how many there are to fix */ left: number }

const PRICING = ['request', 'estimating', 'proposal', 'followup', 'lost'], OVER = ['closeout', 'complete'], ON = ['installation', 'punch']
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
const days = (a: string, b: string) => Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`))
/** a day the way it's kept ("2027-01-04", "Jan 4", "Jan 4, 2027"): which one. In words only ("Today", said some day) it isn't known */
export function isoOf(label: string | undefined, today: string): string | undefined {
  const l = (label || '').trim().toLowerCase(), m = /^([a-z]{3})[a-z]* (\d{1,2})(?:,? (\d{4}))?$/.exec(l), at = m ? MON.indexOf(m[1]) : -1
  if (/^\d{4}-\d\d-\d\d$/.test(l)) return l
  if (!m || at < 0) return undefined
  const of = (y: number) => `${y}-${String(at + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`, y = +today.slice(0, 4)
  return m[3] ? of(+m[3]) : [of(y), of(y + 1), of(y - 1)].reduce((a, b) => (days(today, b) < days(today, a) ? b : a))
}
const said = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(`${iso}T12:00:00Z`))
/** "Mon, Jan 4" */
export const dayOn = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' }).format(new Date(`${iso}T12:00:00Z`))
function due(label: string | undefined, today: string): { when?: string; late?: boolean } {
  const iso = isoOf(label, today)
  return !iso ? {} : iso < today ? { when: `Was due ${said(iso)}`, late: true } : { when: iso === today ? 'Today' : `By ${dayOn(iso)}` }
}
const far = (x: Surf) => (x.state === 'done' ? 100 : Math.max(0, Math.min(100, x.pct || 0)))
function pctOf(r: Room): number {
  const tile = r.surfaces.filter((x) => !isPrepLine(x.name)), xs = tile.length ? tile : r.surfaces, all = xs.reduce((n, x) => n + (x.sf || 10), 0)
  return all ? Math.round(xs.reduce((n, x) => n + ((x.sf || 10) * far(x)) / 100, 0) / all * 100) : 0
}
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** a to-do's words, without the job's name in them: it's under that job already */
const plain = (t: string, job: string) => t.replace(new RegExp(`^Bring to ${esc(job)}:\\s*`), 'Bring ').replace(new RegExp(`\\s*[—·-]\\s*${esc(job)}$`), '')
const toFix = (p: Punch) => p.status === 'open' || p.status === 'working'
/** what he said is done stays on his page for two weeks */
const KEEP = 14 * 864e5

export function hisWork(o: HisIn): HisWork {
  const { who, today } = o, yes = o.pos.filter((p) => p.crew === who && p.status === 'Accepted'), sent = o.pos.filter((p) => p.crew === who && p.status === 'Sent')
  const booked = o.bookings.filter((b) => b.crew === who && !['hold', 'pending'].includes(b.status || '')), now = Date.parse(`${today}T12:00:00Z`)
  const all = o.jobs.flatMap((j): HisJob[] => {
    const mine = booked.filter((b) => b.jobId === j.id), is = o.installer[j.id] || mine[0]?.crew || j.crew, his = is === who, pos = yes.filter((p) => p.jobId === j.id).map((p) => p.id), over = PRICING.includes(j.stage) || OVER.includes(j.stage)
    const punch = o.punch.filter((p) => p.jobId === j.id), fixes = punch.filter((p) => toFix(p) && (p.owner === who || (!p.owner && his)))
    /* on his page once he was told: his PO is accepted, he's booked, or the work is going on. Something to fix is his anywhere */
    if (!fixes.length && (over || !(pos.length || mine.length || (his && ON.includes(j.stage))))) return []
    const one = (p: Punch): HisFix => ({ id: p.id, text: cap(String(p.text || '').trim()), ...(p.where && p.where !== 'To place' ? { where: String(p.where) } : {}), media: (p.media || []).map(String) })
    const todo = o.tasks.filter((t) => t.jobId === j.id && t.owner === who && t.state === 'now').map((t) => ({ text: cap(plain(t.short || t.title, j.name)), ...due(t.due, today) }))
    const rooms = his && !j.hold && j.stage === 'installation' ? (o.rooms[j.id] || []).flatMap((r) => { const left = r.surfaces.filter((x) => takesTile(x.name) && far(x) < 100); return left.length ? [{ name: [r.floor, r.name].filter(Boolean).join(', '), what: cap(left.map((x) => x.name.toLowerCase()).join(', ')), pct: pctOf(r) }] : [] }) : []
    const here = mine.some((b) => b.start <= today && b.end >= today), next = mine.filter((b) => b.start > today).sort((a, b) => a.start.localeCompare(b.start))[0], a = (j.address || '').trim()
    return [{
      id: j.id, name: j.name, ...(a && !/to confirm/i.test(a) ? { address: a, ...(beyond(j.name, a) ? { place: beyond(j.name, a) } : {}) } : {}),
      ...(j.hold ? { stand: 'hold' as const } : here ? { stand: 'now' as const } : next ? { start: next.start, ...(next.label === 'Return visit' ? { back: true } : {}) } : {}),
      fix: fixes.map((p) => ({ ...one(p), ...due(p.due || /^Due (.+)$/.exec(p.note || '')?.[1], today) })),
      done: punch.filter((p) => (p.status === 'verify' || p.status === 'verified') && p.byLinkWho === who && now - Date.parse(p.byLink || '') < KEEP).map((p) => ({ ...one(p), done: p.status === 'verified' ? 'checked' as const : 'his' as const, ...(p.status === 'verify' ? { undo: true } : {}) })),
      todo, rooms, pos,
    }]
  })
  const busy = (j: HisJob) => j.stand === 'now' || !!(j.fix.length || j.done.length || j.todo.length || j.rooms.length), rank = (j: HisJob) => (j.stand === 'now' ? 0 : j.fix.length || j.todo.length ? 1 : j.rooms.length ? 2 : 3)
  return {
    jobs: all.filter(busy).sort((a, b) => rank(a) - rank(b) || (a.start || '9').localeCompare(b.start || '9') || a.name.localeCompare(b.name, undefined, { numeric: true })),
    /* one he didn't say yes to yet is said once, on top */
    soon: all.filter((j) => !busy(j) && (j.pos.length || !sent.some((p) => p.jobId === j.id))).sort((a, b) => (a.start || (a.stand === 'hold' ? '99' : '9')).localeCompare(b.start || (b.stand === 'hold' ? '99' : '9')) || a.name.localeCompare(b.name, undefined, { numeric: true })),
    wait: sent.map((p) => ({ po: p.id, job: o.jobs.find((j) => j.id === p.jobId)?.name || 'A job' })), left: all.reduce((n, j) => n + j.fix.length, 0),
  }
}
