/* (Dec 9, 22:47) A job's place: its address, or — new construction, no address yet — a Google Maps link pasted in the
 * address box (its pin). Saved the same way wherever an address is typed; a short link is followed once (the server
 * asks Google where it points) and the spot kept on the job, so directions and the day's route go right to it */
import { useStore, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { mapsTo } from '@/tileos/lib/route'
import { placeFrom, mapsWhere, type Pin } from '@/lib/mappin'
import type { Job } from '@/tileos/data/model'

/** what was typed in a job's address box, on the job: the address — or its pin, the address left empty */
export function putPlace(j: Job, text: string) {
  const p = placeFrom(text)
  j.address = p.address
  if (p.pin) j.pin = p.pin
  else delete j.pin
}

/** a pin whose spot isn't known yet (a short link): asked once, kept on the job */
export async function fixPin(jobId: string): Promise<void> {
  const p0 = useStore.getState().jobs[jobId]?.pin
  if (!p0 || (p0.lat != null && p0.lng != null) || !REAL.places?.pin) return
  const r = await REAL.places.pin(p0.url).catch(() => null)
  if (!r || !r.ok) return
  useStore.getState().commit((st) => {
    const x = st.jobs[jobId]
    if (x?.pin && x.pin.url === p0.url) { x.pin.lat = r.pt.lat; x.pin.lng = r.pt.lng }
  }, undefined, { undo: false })
}
/** every job with a pin not found yet — once when the app opens with Google set up */
export function fixPins(s: Pick<Store, 'jobs'>) {
  Object.values(s.jobs).filter((j) => j.pin && (j.pin.lat == null || j.pin.lng == null)).slice(0, 10).forEach((j) => void fixPin(j.id))
}

/** the link that takes you there: driving directions to the address or the pin's spot — a pin not found yet opens its
 *  own link (Google Maps, where Directions is one tap) */
export function directionsTo(j: { address?: string; name?: string; pin?: Pin }): string {
  if (j.pin && (j.pin.lat == null || j.pin.lng == null) && !(j.address || '').trim()) return j.pin.url
  return mapsTo(mapsWhere(j))
}
/** a job's place in words, where an address is shown: the address, or that it's a pin */
export const jobPlaceWords = (j: { address?: string; pin?: Pin }) => (j.address || '').trim() || (j.pin ? 'Google Maps pin' : '')
