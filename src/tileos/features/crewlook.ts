/* an installer on the schedule: his color, and him once (the same man twice on the team is one) */
import { CREWS, CREW_BLOCK, PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Store } from '@/tileos/store'
import { isOff } from './active'

/** one installer, one name: the same man twice on the team ("Leo", and "LEO" brought in again from a vendor list) is one
 *  row, one color, one name on the key. The same whole name, or the same first name when one of the two goes by just
 *  that. The one that stays: an active one first, then the first on the list (the standing crews come first). */
export function oneCrew(s: Pick<Store, 'inactive'>): (c?: PersonKey) => PersonKey | undefined {
  const low = (x?: string) => (x || '').trim().toLowerCase()
  const seen: { key: PersonKey; name: string; first: string }[] = []
  const to = new Map<string, PersonKey>()
  const list = [...CREWS].sort((a, b) => Number(isOff(s, 'crew', a)) - Number(isOff(s, 'crew', b)))
  list.forEach((c) => {
    const p = PEOPLE[c]
    if (!p) return
    const name = low(p.name)
    const first = low(p.short) || name
    const twin = seen.find((x) => (!!name && x.name === name) || (!!first && x.first === first && (x.name === x.first || name === first)))
    if (twin) to.set(c, twin.key)
    else seen.push({ key: c, name, first })
  })
  return (c) => (c ? to.get(c) || c : c)
}

/** each installer's color on the schedule — the same family as his avatar, so you see who's where at a glance; an
 *  installer added later gets one of these by his name */
const SPARE = [CREW_BLOCK.leo, CREW_BLOCK.philip, CREW_BLOCK.walter, CREW_BLOCK.alex, CREW_BLOCK.caesar, CREW_BLOCK.giovanni, CREW_BLOCK.jose]
export function crewColor(crew?: string) {
  if (!crew) return { bg: '#eef2fc', bar: '#2650cf', text: '#1f3d8f' }
  if (CREW_BLOCK[crew]) return CREW_BLOCK[crew]
  let h = 0
  for (const ch of crew) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return SPARE[h % SPARE.length]
}
