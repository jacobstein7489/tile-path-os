/* (Dec 27) A daily update in words, in one place: the app, the evening's email, the page a contractor opens (the last two
 * are written on the server). Plain data in, words out: nothing here reads the app's store. */
import type { DiaryEntry, DiaryItem, Media } from '@/tileos/data/field'

/** the share of a wall or floor once its tile is in — the grout is the rest */
export const TILED_PCT = 85
/** (Dec 9) getting it ready for the tile (the floor, the walls, the waterproofing): a little of the way, no tile in yet */
export const PREP_PCT = 10
/** a wall or floor that gets tile — not the underlayment, waterproofing, metals or drains under and around it */
export const takesTile = (name: string) => !/underlay|waterproof|membrane|metal|schluter|trim|drain|skim|mud bed|self.?level|prep|saddle|threshold/i.test(name)
/** (Dec 21, Jacob: "We don't need a million options for prep. It's prep") the prep on the scope as its own line (the
 *  waterproofing, a skim coat, the leveling) — not a wall or floor of its own: it's the Prep on its floor or wall. A tile
 *  line that says waterproof ("Tile niche. Frame, waterproof and tile") is still tile */
export const isPrepLine = (name: string) =>
  /underlay|waterproof|membrane|skim|mud ?bed|self.?level|levell?ing|\bprep\b|backer|cement ?board|wire ?lath|\blath\b|primer|ditra|kerdi|red ?guard|hydro ?ban/i.test(name) && !/\btiles?\b|niche/i.test(name)
/** where Prep comes before the tile: a floor, and a bathroom's or a shower's walls (the waterproofing). Other walls get
 *  the tile right away */
export const prepFits = (room: string, surface: string) => /floor/i.test(surface) || /bath|shower|tub|steam/i.test(`${room} ${surface}`)

/** a wall or floor's word: where it's up to */
export function wordOf(p: number, takes = true, prep = true): string {
  if (!takes) return p >= 100 ? 'Done' : p > 0 ? 'Started' : ''
  /* (Dec 24, Jacob: "grout, half tile, done… very complicated") the four words of its steps */
  return p >= 100 ? 'Done' : p >= TILED_PCT ? 'Tiled' : p >= 50 ? 'Half' : p > 0 ? 'Started' : ''
}
/** "Kitchen" and "Floor": "Kitchen floor" ("Shower wall A" stays as it is; "TV wall" keeps its TV) */
export function areaName(room: string, surface: string): string {
  const r = room.trim()
  const x = surface.trim()
  if (!r || x.toLowerCase().startsWith(r.toLowerCase())) return x
  return `${r} ${/^[A-Z][a-z]/.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x}`
}
/* the everyday words in a room's name: small in a sentence. A name stays as it is ("the Pesach kitchen floor") */
const COMMON = new Set('kitchen kitchens bath baths bathroom bathrooms master primary guest kids girls boys hall hallway powder room rooms foyer entry entrance side mud mudroom laundry pantry butler’s butler\'s butlers basement floor floors wall walls shower showers tub backsplash niche lobby unit stairs stair landing porch deck closet dining living family great bedroom bed main steam gym office den playroom garage utility half full upstairs downstairs first second third en suite ensuite vanity area corridor patio terrace bar wet sunroom front back rear lower upper level wing attic bonus study library nursery top bottom left right accent feature fireplace surround hearth step steps riser risers tread treads base board baseboard border tile tiles pan bench curb ceiling countertop counter island threshold saddle and of the at in'.split(' '))
export const inSentence = (name: string) => name.split(/\s+/).map((w) => (COMMON.has(w.toLowerCase()) ? w.toLowerCase() : w)).join(' ')
/** the day's update in a person's words: "Tiled the kitchen floor and the pantry floor. Half of the powder room floor." */
export function summaryOf(items: { name: string; to: number; takes?: boolean; prep?: boolean }[]): string {
  const G: [string, string[]][] = [['Grouted', []], ['Tiled', []], ['Most of', []], ['Half of', []], ['Started', []], ['Prep done on', []], ['Finished', []]]
  items.forEach((it) => {
    const k = it.takes === false ? (it.to >= 100 ? 6 : 4) : it.to >= 100 ? 0 : it.to >= TILED_PCT ? 1 : it.to >= 55 ? 2 : it.to >= 50 ? 3 : it.to === PREP_PCT && it.prep !== false ? 5 : 4
    G[k][1].push('the ' + inSentence(it.name))
  })
  const join = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
  return G.filter((g) => g[1].length).map((g) => `${g[0]} ${join(g[1])}.`).join(' ')
}

/** (Dec 22, Jacob: "It's like a whole long thing, daily updates… it's ridiculous") a day's update on its one line:
 *  short — three or more the same: how many ("Tiled 9 floors"). Every name is in the update when it's opened */
export function shortSummaryOf(items: { name: string; to: number; takes?: boolean; prep?: boolean }[]): string {
  const G: [string, string[]][] = [['Grouted', []], ['Tiled', []], ['Most of', []], ['Half of', []], ['Started', []], ['Prep done on', []], ['Finished', []]]
  items.forEach((it) => {
    const k = it.takes === false ? (it.to >= 100 ? 6 : 4) : it.to >= 100 ? 0 : it.to >= TILED_PCT ? 1 : it.to >= 55 ? 2 : it.to >= 50 ? 3 : it.to === PREP_PCT && it.prep !== false ? 5 : 4
    G[k][1].push(it.name)
  })
  const kind = (names: string[]) => {
    const floor = names.filter((n) => /\bfloors?$/i.test(n)).length
    const wall = names.filter((n) => /\bwalls?\b|backsplash/i.test(n)).length
    return floor === names.length ? 'floors' : wall === names.length ? 'walls' : floor + wall === names.length ? 'walls and floors' : 'areas'
  }
  const join = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
  const said = G.filter((g) => g[1].length).map((g) => (g[1].length >= 3 ? `${g[0]} ${g[1].length} ${kind(g[1])}.` : `${g[0]} ${join(g[1].map((n) => 'the ' + inSentence(n)))}.`))
  /* what fits one short line (about 90 letters), whole sentences; the rest: how many more */
  const kept: string[] = []
  for (const x of said) { if (kept.length && [...kept, x].join(' ').length > 90) break; kept.push(x) }
  return kept.length < said.length ? `${kept.join(' ')} And ${said.length - kept.length} more.` : kept.join(' ')
}

export type Moved = { items: DiaryItem[]; notes: string[] }
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** what moved on one day, room by room — the update's rooms matched to the scope's (any case); two updates the same day:
 *  each wall or floor once, from the lowest it was to the highest it got */
export function movedOn(entries: DiaryEntry[], rooms: { name: string; surfaces: { name: string }[] }[]): Map<string, Moved> {
  const moved = new Map<string, Moved>()
  entries.forEach((e) => e.rooms.forEach((r) => {
    const rm = rooms.find((x) => sameName(x.name, r.room))
    const key = rm?.name || r.room
    const m = moved.get(key) || { items: [], notes: [] }
    /* (Dec 21) a prep line its floor's Prep finished isn't a line of its own: the floor says Prep */
    r.items.forEach((it) => {
      if (rm && isPrepLine(it.surface) && rm.surfaces.some((x) => !isPrepLine(x.name))) return
      const k = m.items.findIndex((x) => sameName(x.surface, it.surface))
      if (k >= 0) m.items[k] = { surface: it.surface, from: Math.min(m.items[k].from, it.from), to: Math.max(m.items[k].to, it.to) }
      else m.items.push({ ...it })
    })
    if (r.note) m.notes.push(r.note)
    if (m.items.length || m.notes.length) moved.set(key, m)
  }))
  return moved
}

/** a day's updates of one job, ready to say: the words, each wall and floor with where it's up to, the notes, what stops
 *  it, and its photos and videos (a wall's own first) */
export type SaidArea = { room: string; surface: string; name: string; word: string; from: number; to: number }
export type SaidDay = { words: string; areas: SaidArea[]; /** what got done, in his words (a job with no rooms on it) */ done: string[]; /** (Dec 29) what he said about each room, walking the job: what's done, what isn't. For the team, not a contractor */ said: { room: string; say: string }[]; /** the note for the office */ notes: string[]; issues: string[]; media: (Media & { room: string })[] }
export function sayDay(entries: DiaryEntry[], rooms: { name: string; surfaces: { name: string }[] }[]): SaidDay {
  const moved = movedOn(entries, rooms)
  const items = [...moved.entries()].flatMap(([room, m]) => m.items.map((it) => ({ room, surface: it.surface, name: areaName(room, it.surface), from: it.from, to: it.to, takes: takesTile(it.surface), prep: prepFits(room, it.surface) })))
  const media = entries.flatMap((e) => e.rooms.flatMap((r) => (r.media || []).map((m) => ({ ...m, room: r.room }))))
  return {
    words: summaryOf(items),
    areas: items.map((it) => ({ room: it.room, surface: it.surface, name: it.name, word: wordOf(it.to, it.takes, it.prep), from: it.from, to: it.to })),
    done: [...moved.values()].flatMap((m) => m.notes),
    said: entries.flatMap((e) => e.rooms.filter((r) => r.say).map((r) => ({ room: r.room, say: r.say! }))),
    notes: entries.map((e) => (e.note || '').trim()).filter(Boolean),
    issues: Array.from(new Set(entries.flatMap((e) => e.issues || []))),
    media: [...media.filter((m) => m.surface), ...media.filter((m) => !m.surface)],
  }
}
