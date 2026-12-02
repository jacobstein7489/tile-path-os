/* Where a wall or floor is: the tile is in (Tiled), then the grout (Done). (Dec 2) It comes from the crew's daily update
 * (25% · 50% · 75% · Tiled · Grouted) — the scope only shows it. A niche (or anything) can be left for later, from its
 * window. The room and the project's % follow. */
import { useStore, addHist, meOf, recalc, NOW } from '@/tileos/store'
import type { Surface } from '@/tileos/data/jobs'

/** the share of a wall or floor once its tile is in — the grout is the rest */
export const TILED_PCT = 85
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
  return p > 0 ? `${p}%` : ''
}
/** the same word for a % a daily update moved it to: 100 Done, 85 and up Tiled, else the % */
export const pctWord = (p: number) => (p >= 100 ? 'Done' : p >= TILED_PCT ? 'Tiled' : `${Math.max(0, Math.round(p))}%`)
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
