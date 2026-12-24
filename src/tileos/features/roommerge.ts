/* (Dec 16, Jacob: "I uploaded those papers… it was able to pull the areas, but not square footage. So I separately
 * uploaded the estimate, which does have the square footage, but nothing showed up") What's read goes on top of the
 * rooms there, never in place of them, and fills in what they don't say yet: a wall or floor with no square feet gets
 * the estimate's; a room with no floor gets its floor. The same room once, a wall or floor once — by its name (Master
 * Bath and Master Bathroom are one room, Wall and Walls one wall). Nothing already there is changed */
import type { Room } from '@/tileos/data/jobs'

/** a name boiled down: "Master Bathroom" → "master bath", "Shower Walls" → "shower wall" */
export const nameKey = (t: string) =>
  (t || '').toLowerCase().replace(/bathroom/g, 'bath').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w)).join(' ')

export type Merged = {
  rooms: Room[]
  /** rooms added, walls and floors added */
  rooms0: number
  walls: number
  /** walls and floors that had no square feet and got them — and how many square feet that is */
  filled: number
  sf: number
  /** the rooms something changed in */
  touched: string[]
}
/** (Dec 24, Jacob: "I uploaded the wrong estimate… how do I delete the whole thing?") what a paper puts in, marked with
 *  it: its rooms, its walls and floors, the square feet it gave — so taking the paper out takes out just that */
export function markFrom(rooms: Room[], src: string): Room[] {
  return rooms.map((r) => ({ ...r, src, surfaces: r.surfaces.map((x) => ({ ...x, src, ...(x.sf ? { sfSrc: src } : {}) })) }))
}

export function mergeRooms(have: Room[], add: Room[], /** (Dec 24) the paper it comes from: what it puts in is marked */ src?: string): Merged {
  const rooms: Room[] = have.map((r) => ({ ...r, surfaces: r.surfaces.map((x) => ({ ...x })) }))
  let rooms0 = 0, walls = 0, filled = 0, sf = 0
  const touched = new Set<string>()
  for (const a of add) {
    const h = rooms.find((r) => nameKey(r.name) === nameKey(a.name))
    if (!h) { rooms.push(src ? markFrom([a], src)[0] : { ...a, surfaces: a.surfaces.map((x) => ({ ...x })) }); rooms0++; walls += a.surfaces.length; touched.add(a.name); continue }
    if (!h.floor && a.floor) { h.floor = a.floor; touched.add(h.name) }
    if (!h.note && a.note) { h.note = a.note; touched.add(h.name) }
    for (const x of a.surfaces) {
      const y = h.surfaces.find((z) => nameKey(z.name) === nameKey(x.name))
      if (!y) { h.surfaces.push(src ? { ...x, src, ...(x.sf ? { sfSrc: src } : {}) } : { ...x }); walls++; touched.add(h.name); continue }
      if (!y.sf && x.sf) { y.sf = x.sf; if (src) y.sfSrc = src; filled++; sf += x.sf; touched.add(h.name) }
      if (!y.notes && x.notes) y.notes = x.notes
    }
  }
  return { rooms, rooms0, walls, filled, sf: Math.round(sf), touched: [...touched] }
}

/** the rooms and walls and floors there now, for the AI reading another paper of the same project: a line for one of
 *  them comes back under that same name (so it fills it in, not a second one beside it) */
export function knownScope(rooms: Room[]): string {
  if (!rooms.length) return ''
  return [
    '',
    'This project’s scope already has these rooms, each with its walls and floors:',
    ...rooms.map((r) => `- ${r.name}${r.floor ? ` (${r.floor})` : ''}: ${r.surfaces.map((x) => x.name).join(', ') || 'none yet'}`),
    'When a line is for one of these rooms, use that same room name exactly; when it is for one of its walls or floors, use that same wall or floor name exactly. Anything else, name it as usual.',
  ].join('\n')
}

/** what a merge put in, in a few words: "square feet on 6 walls and floors (412 SF), 1 more room" */
export function mergedWords(m: Merged): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`
  return [
    m.filled ? `square feet on ${n(m.filled, 'wall or floor', 'walls and floors')}${m.sf ? ` (${m.sf.toLocaleString('en-US')} SF)` : ''}` : '',
    m.rooms0 ? `${n(m.rooms0, 'more room', 'more rooms')}` : '',
    m.walls && !m.rooms0 ? `${n(m.walls, 'more wall or floor', 'more walls and floors')}` : '',
  ].filter(Boolean).join(', ')
}
