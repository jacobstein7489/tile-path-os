/* Where a wall or floor is: the tile is in (Tiled), then the grout (Done). (Dec 2) It comes from the crew's daily update
 * (25% · 50% · 75% · Tiled · Grouted). (Dec 3) It can be put right by hand too — on Progress, or in its window: the same
 * steps, one tap (and Undo). A niche (or anything) can be left for later, from its window. The room and the project's %
 * follow. */
import { useStore, addHist, meOf, recalc, NOW, type Store } from '@/tileos/store'
import { surfacePct, takesTile, isPrepLine, type Surface } from '@/tileos/data/jobs'
import { TILED_PCT, PREP_PCT, prepFits } from '@/tileos/lib/updatewords'
import type { DiaryEntry } from '@/tileos/data/field'
import { TODAY, addDays, dow, isoFromLabel } from '@/tileos/lib/today'

export { TILED_PCT, PREP_PCT, prepFits }
/** under a quarter: still the prep */
const isPrepPct = (p: number) => p > 0 && p < 25
export const isTiled = (x: Surface) => x.state === 'done' || !!x.tiledOn || (x.pct || 0) >= TILED_PCT
/** (Dec 21, Jacob: "We don't need a million options for prep. It's prep… by walls, there's no really prep, unless by
 *  bathrooms, there's waterproofing… by floors, they put like a skim coat") the prep on the scope as its own line (the
 *  waterproofing, a skim coat, the leveling) isn't a line in the daily update or on Progress: it's the Prep on its floor
 *  or shower wall */
export { isPrepLine }
/** the prep lines a wall or floor's Prep (or its tile) finishes: a floor's skim coat, leveling, mud bed, underlayment; a
 *  wet wall's waterproofing, membrane, board */
const FLOOR_PREP = /underlay|skim|mud ?bed|self.?level|levell?ing|ditra/i
const WALL_PREP = /waterproof|membrane|kerdi|red ?guard|hydro ?ban|backer|cement ?board|lath/i
export const prepOf = (line: string, surface: string) =>
  isPrepLine(line) && (FLOOR_PREP.test(line) ? /floor/i.test(surface) : WALL_PREP.test(line) ? !/floor/i.test(surface) || /shower/i.test(surface) : true)
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** (Dec 21, Jacob: "I'm trying to put now an update on a different day, and it's not giving me the option") where a wall
 *  or floor was at the start of a past day: what that day's updates and the later ones moved it from — that day's
 *  buttons start there, not from where it is now */
export function startOfDay(diary: DiaryEntry[] | undefined, room: string, surface: string, now: number, dayIso: string): number {
  let base = now
  for (const e of diary || []) {
    const iso = isoFromLabel(e.date) || TODAY
    if (iso < dayIso) continue
    for (const r of e.rooms) if (sameName(r.room, room)) for (const it of r.items) if (sameName(it.surface, surface)) base = Math.min(base, it.from)
  }
  return base
}
export const isGrouted = (x: Surface) => x.state === 'done' || !!x.groutedOn
/** (Dec 2) where a wall or floor is — it comes from the daily updates, nothing to tick on the scope: Done (grouted),
 *  Tiled (the tile's in, the grout left), 40%, Later (left for later) — nothing when it hasn't started */
export function lineWord(x: Surface, tile = true): string {
  const p = x.state === 'done' ? 100 : Math.max(0, Math.min(100, x.pct || 0))
  /* what isn't tile (the waterproofing, a saddle): done or the % — no grout to wait on */
  if (!tile) return p >= 100 ? 'Done' : p > 0 ? `${p}%` : ''
  if (isGrouted(x)) return 'Done'
  if (x.later) return 'Later'
  if (isTiled(x)) return 'Tiled'
  return isPrepPct(p) ? 'Prep' : p === 50 ? 'Half' : p > 0 ? `${p}%` : ''
}
/** the same word for a % a daily update moved it to: 100 Done, 85 and up Tiled, 50 Half, else the % */
export const pctWord = (p: number) => (p >= 100 ? 'Done' : p >= TILED_PCT ? 'Tiled' : isPrepPct(p) ? 'Prep' : p === 50 ? 'Half' : `${Math.max(0, Math.round(p))}%`)
/** leave a wall or floor for later (a niche waiting on its shelf) — it doesn't hold the room up. From its window */
export function setLater(jobId: string, room: string, surface: string, on: boolean) {
  useStore.getState().commit((s) => {
    const x = s.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
    if (!x) return
    if (on) x.later = true
    else delete x.later
    recalc(s, jobId, [room])
    addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: `${room} · ${surface} · ${on ? 'Left for later' : 'Not for later any more'}` })
  }, on ? 'Left for later' : 'Not for later any more')
}

/** (Dec 3) the steps a wall or floor goes through — the daily update's own — to put it right by hand. (Dec 21, Jacob:
 *  "it's very complicated… half, tiled, whatever") the same few words everywhere: Not started · Prep · Half · Tiled ·
 *  Grouted */
/* (Dec 24, Jacob: "very complicated, the options… a million options there. Grout, half tile, done… you can simplify
   this") four: not started, half, tiled (the grout left), done */
export const WALL_STEPS: { to: number; label: string; hint?: string }[] = [
  { to: 0, label: 'Not started' },
  { to: 50, label: 'Half' },
  { to: TILED_PCT, label: 'Tiled', hint: 'The grout is left' },
  { to: 100, label: 'Done' },
]
/** the step it's at now — its % down to the step under it */
export function stepOf(x: Surface): number {
  if (isGrouted(x)) return 100
  if (isTiled(x)) return TILED_PCT
  const p = surfacePct(x)
  return p >= 25 ? 50 : p > 0 ? PREP_PCT : 0
}
/** the word for a step: Not started, 25%, Tiled, Done */
export const stepWord = (to: number) => (to <= 0 ? 'Not started' : pctWord(to))
/** a wall or floor put at a step: up to Tiled ticks it, Done grouts it, down takes the ticks off; one that's stopped
 *  (blocked, on hold, waiting on material) stays stopped — only the % moves */
function putAt(x: Surface, to: number) {
  x.pct = to
  if (to >= TILED_PCT) x.tiledOn ||= NOW
  else delete x.tiledOn
  if (to >= 100) { x.state = 'done'; x.groutedOn ||= NOW }
  else { delete x.groutedOn; if (['done', 'ready', 'notstarted', 'working'].includes(x.state)) x.state = to > 0 ? 'working' : 'ready' }
  if (to > 0) delete x.later
}
const stopped = (x: Surface) => ['blocked', 'waitmat', 'hold'].includes(x.state)
/* ---------------- done before Tile OS ---------------- */
/** what's in it that no daily update moved was done before: kept as where it started, so it's on no bill (progressbill) and
 *  nobody's pay (that goes by the daily updates) */
export function settle(s: Store, jobId: string) {
  const j = s.jobs[jobId]
  if (!j) return
  const moved: Record<string, number> = {}
  ;(s.diary[jobId] || []).forEach((e) => e.rooms.forEach((r) => r.items.forEach((it) => { if (it.to > it.from) moved[startKey(r.room, it.surface)] = (moved[startKey(r.room, it.surface)] || 0) + it.to - it.from })))
  j.start = { day: TODAY, at: Object.fromEntries((s.rooms[jobId] || []).flatMap((r) => r.surfaces.map((x) => [startKey(r.name, x.name), Math.max(0, surfacePct(x) - (moved[startKey(r.name, x.name)] || 0))] as [string, number])).filter(([, n]) => n > 0)) }
}
export const startKey = (room: string, surface: string) => `${room}\u0001${surface}`
/** put right by hand with no daily update yet: that was done before, too */
const byHand = (s: Store, jobId: string) => { if (!s.diary[jobId]?.length) settle(s, jobId) }
/** (Dec 29, 9:24, Jacob: "828 Clyde, we were there for the last 5 months. If I'm going to mark now, then it's going to go for
 *  billing") a job that was going before this week, before its first update here: where it's up to is put in first */
export const needsStart = (s: Pick<Store, 'jobs' | 'diary' | 'rooms' | 'bookings'>, jobId: string): boolean => !s.jobs[jobId]?.start && goingBefore(s, jobId)
/** (Dec 29, 18:54, Jacob: "110 Park Place, we manually marked it, but I want to take a video so it saves the data") its first video, a few days
 *  after he marked it by hand: what it finds besides was done before, too */
export const firstFilm = (s: Pick<Store, 'jobs' | 'diary' | 'rooms' | 'bookings'>, jobId: string): boolean => (s.jobs[jobId]?.start?.day || TODAY) >= addDays(TODAY, -7) && goingBefore(s, jobId)
function goingBefore(s: Pick<Store, 'jobs' | 'diary' | 'rooms' | 'bookings'>, jobId: string): boolean {
  const j = s.jobs[jobId]
  /* (Dec 29) one that still says it's getting ready too: it can be going for weeks and nobody moved it */
  if (!j || s.diary[jobId]?.length || !['awarded', 'setup', 'verification', 'ready', 'scheduled', 'installation', 'punch'].includes(j.stage) || !(s.rooms[jobId] || []).some((r) => r.surfaces.length)) return false
  const first = [...s.bookings.filter((b) => b.jobId === jobId && b.label !== 'Return visit').map((b) => b.start), j.dates?.start ? isoFromLabel(j.dates.start) || '' : ''].filter(Boolean).sort()[0]
  return !first || first < addDays(TODAY, -dow(TODAY))
}
/** where it was up to: every wall and floor said, in one change */
export type BeforeMark = { room: string; surface: string; to: number }
export function putBefore(jobId: string, marks: BeforeMark[]) {
  useStore.getState().commit((s) => beforeIn(s, jobId, marks), marks.length ? 'Saved' : undefined, { sub: 'It’s not on a bill or on anyone’s pay.' })
}
/** the same, inside a change that's going on (its first update) */
export function beforeIn(s: Store, jobId: string, marks: BeforeMark[]) {
  const touched = new Set<string>()
  marks.forEach((m) => {
    const r = s.rooms[jobId]?.find((y) => y.name === m.room), x = r?.surfaces.find((y) => y.name === m.surface)
    if (!r || !x || stopped(x)) return
    putAt(x, m.to)
    if (m.to >= PREP_PCT && !isPrepLine(x.name)) r.surfaces.forEach((y) => { if (prepOf(y.name, x.name) && !stopped(y) && surfacePct(y) < 100) putAt(y, 100) })
    touched.add(r.name)
  })
  if (touched.size) recalc(s, jobId, [...touched])
  settle(s, jobId)
  if (marks.length) addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: 'Where it was up to, put in', detail: 'Done before. Not on a bill, not on anyone’s pay' })
}
/** (Dec 29) an update put right after it was saved: what it moved goes back to where it was first (not what something moved since) */
export function unmove(s: Store, jobId: string, e: DiaryEntry) {
  const touched = new Set<string>()
  const back = (room: string, surface: string, from: number, to: number) => {
    const r = s.rooms[jobId]?.find((y) => y.name === room), x = r?.surfaces.find((y) => y.name === surface)
    if (r && x && surfacePct(x) === to) { putAt(x, from); touched.add(r.name) }
  }
  /* (the last one first: half, then done, goes back the same way) */
  e.rooms.forEach((r) => { [...r.items].reverse().forEach((it) => back(r.room, it.surface, it.from, it.to)); r.items = [] })
  ;(e.before || []).forEach((m) => back(m.room, m.surface, m.from, m.to))
  if (touched.size) recalc(s, jobId, [...touched])
  if (e.before?.length) { delete e.before; settle(s, jobId) }
}
/** (Dec 7) a whole room at once — bringing a project up to date: every wall and floor in it to the same step (one that's
 *  stopped stays where it is) */
export function setRoomProgress(jobId: string, room: string, to: number) {
  const st = useStore.getState()
  const r0 = st.rooms[jobId]?.find((r) => r.name === room)
  /* (Dec 21) the prep lines under its walls and floors: done once the room's past Not started */
  const toOf = (r: { surfaces: Surface[] }, x: Surface) => (isPrepLine(x.name) && r.surfaces.some((y) => !isPrepLine(y.name)) ? (to >= PREP_PCT ? 100 : 0) : to)
  if (!r0 || !r0.surfaces.some((x) => !stopped(x) && stepOf(x) !== toOf(r0, x))) return
  st.commit((s) => {
    const r = s.rooms[jobId]?.find((y) => y.name === room)
    if (!r) return
    r.surfaces.forEach((x) => { const t = toOf(r, x); if (!stopped(x) && stepOf(x) !== t) putAt(x, t) })
    recalc(s, jobId, [room])
    byHand(s, jobId)
    addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: `${room} · ${stepWord(to)}`, detail: 'The whole room, put right by hand' })
  }, `${room} · ${stepWord(to)}`, { sub: 'Every wall and floor in it.' })
}
/** (Dec 24, Jacob: "you want to have an option always to apply to multiple things… let's say I want to do everything
 *  done") every room at once — one change, one Undo */
export function setJobProgress(jobId: string, to: number) {
  const st = useStore.getState()
  const rooms0 = st.rooms[jobId] || []
  const toOf = (r: { surfaces: Surface[] }, x: Surface) => (isPrepLine(x.name) && r.surfaces.some((y) => !isPrepLine(y.name)) ? (to >= PREP_PCT ? 100 : 0) : to)
  if (!rooms0.some((r) => r.surfaces.some((x) => !stopped(x) && stepOf(x) !== toOf(r, x)))) return
  st.commit((s) => {
    const moved: string[] = []
    ;(s.rooms[jobId] || []).forEach((r) => {
      let any = false
      r.surfaces.forEach((x) => { const t = toOf(r, x); if (!stopped(x) && stepOf(x) !== t) { putAt(x, t); any = true } })
      if (any) moved.push(r.name)
    })
    recalc(s, jobId, moved)
    byHand(s, jobId)
    addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: `Every room · ${stepWord(to)}`, detail: 'The whole job, put right by hand' })
  }, `Every room · ${stepWord(to)}`, { sub: 'Every wall and floor on the job.' })
}
/** (Dec 3) put a wall or floor at a step by hand — what the crew's update said can be put right. Down from Tiled or Done
 *  takes the tick off; up to Tiled ticks it; the room and the project's % follow. Undo puts it back */
export function setWallProgress(jobId: string, room: string, surface: string, to: number) {
  const st = useStore.getState()
  const x0 = st.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
  if (!x0 || stepOf(x0) === to) return
  const was = stepWord(stepOf(x0))
  st.commit((s) => {
    const r = s.rooms[jobId]?.find((y) => y.name === room)
    const x = r?.surfaces.find((y) => y.name === surface)
    if (!r || !x) return
    putAt(x, to)
    /* (Dec 21) its Prep (or more) finishes the prep lines under it: a floor's skim coat, a shower wall's waterproofing */
    if (to >= PREP_PCT && !isPrepLine(surface)) r.surfaces.forEach((y) => { if (prepOf(y.name, surface) && !stopped(y) && surfacePct(y) < 100) putAt(y, 100) })
    recalc(s, jobId, [room])
    byHand(s, jobId)
    addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: `${room} · ${surface} · ${stepWord(to)}`, detail: `Put right by hand. It was ${was.toLowerCase()}` })
  }, `${surface} · ${stepWord(to)}`, { sub: `${room}. It was ${was.toLowerCase()}.` })
}

/* ---------------- (Dec 9) a room in four words: Prep · Install · Grout · Done ---------------- */
/** where a whole room is, the easy way — set by hand at a site visit */
export type RoomStage = 'none' | 'prep' | 'install' | 'grout' | 'done'
export const ROOM_STAGES: { k: Exclude<RoomStage, 'none'>; label: string; hint: string }[] = [
  { k: 'prep', label: 'Prep', hint: 'Getting it ready: the floor, the walls, the waterproofing' },
  { k: 'install', label: 'Install', hint: 'The tile is going in' },
  { k: 'grout', label: 'Grout', hint: 'The tile is in. The grout is left' },
  { k: 'done', label: 'Done', hint: 'Grouted. Finished' },
]
/** where a room is: done once every tiled wall and floor is grouted, grout once all their tile is in, install once tile
 *  is going in, prep once anything started (the waterproofing, the floor). What's left for later doesn't hold it up */
export function roomStage(r: { surfaces: Surface[] }): RoomStage {
  const xs = r.surfaces.filter((x) => !x.later)
  if (!xs.length) return 'none'
  const tile = xs.filter((x) => takesTile(x.name))
  const base = tile.length ? tile : xs
  if (base.every(isGrouted)) return 'done'
  if (base.every(isTiled)) return 'grout'
  if (base.some((x) => isTiled(x) || surfacePct(x) >= 25)) return 'install'
  if (xs.some((x) => surfacePct(x) > 0)) return 'prep'
  return 'none'
}
/** a whole room put at a stage, by hand: every wall and floor in it moves with it — the tile to its step, what isn't tile
 *  (the waterproofing, the floor prep) done once the tile goes in. One that's stopped stays stopped */
export function setRoomStage(jobId: string, room: string, k: Exclude<RoomStage, 'none'>, o: { why?: string; /** more in the same change (the visit ticked off): one Undo */ also?: (s: Store) => void; /** no pop-up: the four words show it (a visit, room after room) */ quiet?: boolean } = {}) {
  const st = useStore.getState()
  const r0 = st.rooms[jobId]?.find((r) => r.name === room)
  const label = ROOM_STAGES.find((x) => x.k === k)?.label || k
  if (!r0 || roomStage(r0) === k) return
  const toOf = (x: Surface) => (k === 'prep' ? PREP_PCT : !takesTile(x.name) ? 100 : k === 'install' ? 50 : k === 'grout' ? TILED_PCT : 100)
  st.commit((s) => {
    const r = s.rooms[jobId]?.find((y) => y.name === room)
    if (!r) return
    r.surfaces.forEach((x) => {
      if (stopped(x)) return
      const to = toOf(x)
      /* already there: as it is (a wall at 75% stays at 75% when the room is put at Install) */
      const at = k === 'install' && takesTile(x.name) ? !isTiled(x) && surfacePct(x) >= 25 : stepOf(x) === to
      if (!at) putAt(x, to)
    })
    recalc(s, jobId, [room])
    byHand(s, jobId)
    addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: `${room} · ${label}`, detail: o.why || 'At the site visit' })
    o.also?.(s)
  }, o.quiet ? undefined : `${room} · ${label}`, { sub: 'Every wall and floor in it.' })
}
