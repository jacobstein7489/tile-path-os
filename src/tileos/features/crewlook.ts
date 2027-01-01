/* an installer on the schedule, once (the same man twice on the team is one) */
import { CREWS, PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { Store } from '@/tileos/store'
import { isOff } from './active'

/** one installer, one name: the same man twice on the team ("Leo", and "LEO" brought in again from a vendor list) is one
 *  row, one name. The same whole name, or the same first name when one of the two goes by just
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
