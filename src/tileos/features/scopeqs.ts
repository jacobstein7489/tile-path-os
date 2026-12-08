/* (Dec 7) Open questions on the scope of work — what isn't said yet, so it shows the moment the scope opens:
 *   each wall and floor not started yet: how it's laid (and which way it runs, when that matters), and a wall's height and
 *   its edge;
 *   how each room finishes: saddle or flush at the door, the door jambs, the shower curb, a custom stone's measurements;
 *   and what we asked someone outside about the project (the GC, the designer, the client) that still waits on an answer.
 * Each one opens where it's answered; answered, it's gone. A project in its touch-ups or later asks nothing more */
import type { Store } from '@/tileos/store'
import type { Room, Surface } from '@/tileos/data/jobs'
import { tileOf } from '@/tileos/data/jobs'
import { takesTile } from './steps'
import { isWall } from './heights'
import { splitLayout, dirOf } from './tiles'
import { floorTiled, hasShower, doorOf, curbOf } from './roomfinish'
import { lineStarted } from './scopebuild'

/** one question: its words, and the window it's answered in */
export type ScopeQ = { key: string; words: string; open: { t: string; [k: string]: unknown } }
export type RoomQs = { room: string; qs: ScopeQ[] }

/* the patterns that run one way or the other (a diamond, a basketweave or a vertical stack don't ask) */
const RUNS = /^(Stacked|Brick|⅓ offset|Herringbone|Chevron)$/
/** a square tile ("24 × 24", "2x2 mosaic") runs the same both ways */
function square(size?: string): boolean {
  const m = (size || '').match(/(\d+(?:\.\d+)?)\s*["″]?\s*[x×]\s*(\d+(?:\.\d+)?)/i)
  return !!m && Number(m[1]) === Number(m[2])
}

/** what a wall or floor doesn't say yet — "how it's laid", "which way", "how high", "which edge" */
export function surfaceLeft(jobId: string, x: Surface): string[] {
  if (!takesTile(x.name) || lineStarted(x)) return []
  const out: string[] = []
  const pattern = splitLayout(x.layout).pattern
  if (!pattern) out.push('how it’s laid')
  else if (RUNS.test(pattern) && !dirOf(x) && !square(tileOf(jobId, x.tile)?.size)) out.push('which way')
  if (isWall(x.name)) {
    if (!x.height) out.push('how high')
    if (!x.edge) out.push('which edge')
  }
  return out
}

/** what a room doesn't say yet about how it finishes */
export function finishQs(jobId: string, r: Room): ScopeQ[] {
  const f = r.finish || {}
  const open = { t: 'roomfinish', jobId, room: r.name }
  const out: ScopeQ[] = []
  if (floorTiled(r) && !doorOf(r)) out.push({ key: 'door', words: 'Saddle or flush at the door?', open })
  if (floorTiled(r) && !f.jambs) out.push({ key: 'jambs', words: 'Door jambs: standard or extended?', open })
  if (hasShower(r) && !curbOf(r)) out.push({ key: 'curb', words: 'Shower curb: saddle, custom stone or tiled?', open })
  if (curbOf(r) === 'stone' && !f.curbSize) out.push({ key: 'curbsize', words: 'The stone curb’s measurements?', open })
  return out
}

/** a room's open questions, in the order the room reads: its walls and floors, then how it finishes */
export function roomQuestions(jobId: string, r: Room): ScopeQ[] {
  const out: ScopeQ[] = []
  r.surfaces.forEach((x) => {
    const left = surfaceLeft(jobId, x)
    if (left.length) out.push({ key: `s:${x.name}`, words: `${x.name}: ${left.join(', ')}?`, open: { t: 'surface', jobId, room: r.name, surface: x.name, edit: true } })
  })
  return [...out, ...finishQs(jobId, r)]
}

/** a question out with someone (the GC, the designer, the client) on this project, still waiting on its answer */
const askedOut = (t: Store['tasks'][number]) => t.state === 'waiting' && /\?\s*$/.test(t.title || '')
const LATE_STAGES = ['punch', 'closeout', 'complete']

/** (Dec 8) what's asked of someone outside, still waiting: about one room (its name in the words) — or, with no room,
 *  the ones that name none of the project's rooms */
export function askedOf(s: Pick<Store, 'rooms' | 'tasks'>, jobId: string, room?: string): (ScopeQ & { who?: string })[] {
  const names = (s.rooms[jobId] || []).map((r) => r.name)
  const says = (t: string, n: string) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(t)
  return s.tasks.filter((t) => t.jobId === jobId && askedOut(t))
    .filter((t) => (room ? says(t.title, room) : !names.some((n) => says(t.title, n))))
    .map((t) => ({ key: `t:${t.id}`, words: t.title, who: t.waitingOn || undefined, open: { t: 'task', id: t.id } }))
}
/** the project's open questions: room by room, and what's asked and still waiting */
export function scopeQuestions(s: Pick<Store, 'jobs' | 'rooms' | 'tasks'>, jobId: string): { rooms: RoomQs[]; asked: (ScopeQ & { who?: string })[]; n: number } {
  const job = s.jobs[jobId]
  if (!job || LATE_STAGES.includes(job.stage)) return { rooms: [], asked: [], n: 0 }
  const rooms = (s.rooms[jobId] || []).map((r) => ({ room: r.name, qs: roomQuestions(jobId, r) })).filter((r) => r.qs.length)
  const asked = s.tasks.filter((t) => t.jobId === jobId && askedOut(t)).map((t) => ({ key: `t:${t.id}`, words: t.title, who: t.waitingOn || undefined, open: { t: 'task', id: t.id } }))
  return { rooms, asked, n: rooms.reduce((k, r) => k + r.qs.length, 0) + asked.length }
}
