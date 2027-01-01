/* (Dec 9) Where a whole room is, in four words: Prep, Install, Grout, Done. Plain data in, a word out: the app and the pages made on the
 * server (a builder's own page, lib/client.server) read it the same */
import { takesTile, TILED_PCT } from './updatewords'

type Surf = { name: string; state?: string; pct?: number; tiledOn?: unknown; groutedOn?: unknown; /** left for later */ later?: unknown }
const far = (x: Surf) => (x.state === 'done' ? 100 : Math.max(0, Math.min(100, x.pct || 0)))
export const isTiled = (x: Surf) => x.state === 'done' || !!x.tiledOn || (x.pct || 0) >= TILED_PCT
export const isGrouted = (x: Surf) => x.state === 'done' || !!x.groutedOn
export type RoomStage = 'none' | 'prep' | 'install' | 'grout' | 'done'
/** done once every tiled wall and floor is grouted, grout once all their tile is in, install once tile is going in, prep once anything
 *  started (the waterproofing, the floor). What's left for later doesn't hold it up */
export function roomStage(r: { surfaces: Surf[] }): RoomStage {
  const xs = r.surfaces.filter((x) => !x.later)
  if (!xs.length) return 'none'
  const tile = xs.filter((x) => takesTile(x.name)), base = tile.length ? tile : xs
  if (base.every(isGrouted)) return 'done'
  if (base.every(isTiled)) return 'grout'
  if (base.some((x) => isTiled(x) || far(x) >= 25)) return 'install'
  return xs.some((x) => far(x) > 0) ? 'prep' : 'none'
}
