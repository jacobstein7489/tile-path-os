/* Where a wall or floor is: the tile is in (Tiled), then the grout (Done). (Dec 2) It comes from the crew's daily update
 * (25% · 50% · 75% · Tiled · Grouted). (Dec 3) It can be put right by hand too — on Progress, or in its window: the same
 * steps, one tap (and Undo). A niche (or anything) can be left for later, from its window. The room and the project's %
 * follow. */
import { useStore, addHist, meOf, recalc, NOW, type Store } from '@/tileos/store'
import { surfacePct, takesTile, type Surface } from '@/tileos/data/jobs'

/** the share of a wall or floor once its tile is in — the grout is the rest */
export const TILED_PCT = 85
/** (Dec 9) getting it ready for the tile (the floor, the walls, the waterproofing): a little of the way, no tile in yet */
export const PREP_PCT = 10
/** under a quarter: still the prep */
const isPrepPct = (p: number) => p > 0 && p < 25
export const isTiled = (x: Surface) => x.state === 'done' || !!x.tiledOn || (x.pct || 0) >= TILED_PCT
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
  return isPrepPct(p) ? 'Prep' : p > 0 ? `${p}%` : ''
}
/** the same word for a % a daily update moved it to: 100 Done, 85 and up Tiled, else the % */
export const pctWord = (p: number) => (p >= 100 ? 'Done' : p >= TILED_PCT ? 'Tiled' : isPrepPct(p) ? 'Prep' : `${Math.max(0, Math.round(p))}%`)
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

/** (Dec 3) the steps a wall or floor goes through — the daily update's own — to put it right by hand */
export const WALL_STEPS: { to: number; label: string; hint?: string }[] = [
  { to: 0, label: 'Not started' },
  { to: PREP_PCT, label: 'Prep', hint: 'Getting it ready for the tile' },
  { to: 25, label: '25%' },
  { to: 50, label: '50%' },
  { to: 75, label: '75%' },
  { to: TILED_PCT, label: 'Tiled', hint: 'The tile’s in. The grout is left' },
  { to: 100, label: 'Done', hint: 'Grouted' },
]
/** the step it's at now — its % down to the step under it */
export function stepOf(x: Surface): number {
  if (isGrouted(x)) return 100
  if (isTiled(x)) return TILED_PCT
  const p = surfacePct(x)
  return p >= 75 ? 75 : p >= 50 ? 50 : p >= 25 ? 25 : p > 0 ? PREP_PCT : 0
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
/** (Dec 7) a whole room at once — bringing a project up to date: every wall and floor in it to the same step (one that's
 *  stopped stays where it is) */
export function setRoomProgress(jobId: string, room: string, to: number) {
  const st = useStore.getState()
  const r0 = st.rooms[jobId]?.find((r) => r.name === room)
  if (!r0 || !r0.surfaces.some((x) => !stopped(x) && stepOf(x) !== to)) return
  st.commit((s) => {
    const r = s.rooms[jobId]?.find((y) => y.name === room)
    if (!r) return
    r.surfaces.forEach((x) => { if (!stopped(x) && stepOf(x) !== to) putAt(x, to) })
    recalc(s, jobId, [room])
    addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: `${room} · ${stepWord(to)}`, detail: 'The whole room, put right by hand' })
  }, `${room} · ${stepWord(to)}`, { sub: 'Every wall and floor in it.' })
}
/** (Dec 16, Jacob: "part of progress should be prepping, like skim coat, wire… I want to block that we did prepping today
 *  for all these") prep done today on many walls and floors at once: each not started yet goes to Prep (one further
 *  along stays where it is); what was done (skim coat, wire lath…) is said in each room's history, and kept on a wall or
 *  floor that doesn't say its prep yet. One change, one Undo */
export const PREP_KINDS = ['Skim coat', 'Wire lath', 'Mud bed', 'Waterproofing', 'Leveling', 'Backer board', 'Membrane']
export function logPrep(jobId: string, picks: { room: string; surface: string }[], kinds: string[], note = '') {
  const st = useStore.getState()
  if (!picks.length) return
  const what = [kinds.join(', ').toLowerCase(), note.trim()].filter(Boolean).join(' · ')
  const rooms = Array.from(new Set(picks.map((p) => p.room)))
  let moved = 0
  st.commit((s) => {
    rooms.forEach((room) => {
      const r = s.rooms[jobId]?.find((y) => y.name === room)
      if (!r) return
      const names = picks.filter((p) => p.room === room).map((p) => p.surface)
      r.surfaces.forEach((x) => {
        if (!names.includes(x.name)) return
        if (!stopped(x) && stepOf(x) === 0) { putAt(x, PREP_PCT); moved++ }
        if (!x.prep && kinds.length) x.prep = kinds.join(', ')
      })
      addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: `${room} · Prep today${what ? ` · ${what}` : ''}`, detail: names.join(', ') })
    })
    recalc(s, jobId, rooms)
  }, `Prep today · ${picks.length} ${picks.length === 1 ? 'wall or floor' : 'walls and floors'}`, { sub: `${rooms.length === 1 ? rooms[0] : `${rooms.length} rooms`}${what ? `. ${what.charAt(0).toUpperCase()}${what.slice(1)}` : ''}.` })
  return moved
}
/** (Dec 3) put a wall or floor at a step by hand — what the crew's update said can be put right. Down from Tiled or Done
 *  takes the tick off; up to Tiled ticks it; the room and the project's % follow. Undo puts it back */
export function setWallProgress(jobId: string, room: string, surface: string, to: number) {
  const st = useStore.getState()
  const x0 = st.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
  if (!x0 || stepOf(x0) === to) return
  const was = stepWord(stepOf(x0))
  st.commit((s) => {
    const x = s.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
    if (!x) return
    putAt(x, to)
    recalc(s, jobId, [room])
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
    addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: `${room} · ${label}`, detail: o.why || 'At the site visit' })
    o.also?.(s)
  }, o.quiet ? undefined : `${room} · ${label}`, { sub: 'Every wall and floor in it.' })
}
