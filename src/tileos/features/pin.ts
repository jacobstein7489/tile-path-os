/* (Dec 9, 22:47) A job's place: its address, or — new construction, no address yet — a Google Maps link pasted in the
 * address box (its pin). Saved the same way wherever an address is typed; a short link is followed once (the server
 * asks Google where it points) and the spot kept on the job, so directions and the day's route go right to it */
import { useStore, addHist, meOf } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { mapsTo } from '@/tileos/lib/route'
import { placeFrom, mapsWhere, isPinText, type Pin, type Pt } from '@/lib/mappin'
import type { Job } from '@/tileos/data/model'

/** what was typed in a job's address box, on the job: the address — or its pin, the address left empty.
 *  (Dec 15) An address picked from Google's (spot): where it is, kept on the job — every phone has it, the map, the
 *  day's route and "you're at this job" go right to it. The same address saved again keeps its spot; a new one typed
 *  in (not picked): its old spot goes */
export function putPlace(j: Job, text: string, spot?: Pin | null) {
  const p = placeFrom(text)
  const was = (j.address || '').trim()
  j.address = p.address
  if (p.pin) { if (j.pin?.url !== p.pin.url) j.pin = p.pin }
  else if (spot && spot.lat != null && spot.lng != null) j.pin = spot
  else if (!p.address.trim() || p.address.trim() !== was) delete j.pin
}

/* ---- (Dec 15) every project's address from Google ---- */
/** its spot is known: an address picked from Google's (or confirmed), or a Google Maps link found */
export const hasSpot = (j: { pin?: Pin }) => j.pin?.lat != null && j.pin?.lng != null
export const spotOf = (j: { pin?: Pin }): Pt | null => (hasSpot(j) ? { lat: j.pin!.lat!, lng: j.pin!.lng! } : null)
/** an address picked from Google's: its Google Maps link and where it is */
export function googlePin(address: string, pt: Pt, placeId?: string): Pin {
  return { url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}${placeId ? `&query_place_id=${encodeURIComponent(placeId)}` : ''}`, lat: pt.lat, lng: pt.lng }
}
/** (Dec 21, 23:05) where addresses are looked for first: where you are, when the phone already lets the app know it
 *  (it never asks for it here) — else the middle of the company's job sites — else central New Jersey */
const NJ_MIDDLE: Pt = { lat: 40.06, lng: -74.4 }
export function homeArea(): Pt {
  const pts = Object.values(useStore.getState().jobs).map(spotOf).filter((p): p is Pt => !!p)
  if (!pts.length) return NJ_MIDDLE
  const mid = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)] }
  return { lat: mid(pts.map((p) => p.lat)), lng: mid(pts.map((p) => p.lng)) }
}
let hereKept: { pt: Pt; at: number } | null = null
export async function nearHere(): Promise<Pt> {
  if (hereKept && Date.now() - hereKept.at < 10 * 60_000) return hereKept.pt
  try {
    const st = await (navigator as any).permissions?.query({ name: 'geolocation' })
    if (st?.state === 'granted') {
      const pt = await new Promise<Pt | null>((res) => navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { enableHighAccuracy: false, timeout: 4000, maximumAge: 10 * 60_000 }))
      if (pt) { hereKept = { pt, at: Date.now() }; return pt }
    }
  } catch { /* no location here: the company's area */ }
  return homeArea()
}
/** Google's address for what was typed, and where it is — asked once a session (a box opened again doesn't ask again).
 *  Not set up, offline, or Google doesn't know it: null */
const matches = new Map<string, Promise<{ address: string; pin: Pin } | null>>()
export function googleMatch(text: string, near?: Pt | null): Promise<{ address: string; pin: Pin } | null> {
  const q = (text || '').trim()
  if (q.length < 6 || isPinText(q) || !REAL.places?.locate) return Promise.resolve(null)
  const k = q.toLowerCase().replace(/\s+/g, ' ')
  let m = matches.get(k)
  if (!m) {
    m = REAL.places.locate(q, near || null).then((r) => (r.ok && r.pt ? { address: (r.address || q).replace(/, USA$/, ''), pin: googlePin((r.address || q).replace(/, USA$/, ''), r.pt) } : null)).catch(() => null)
    matches.set(k, m)
    /* not answered (offline, or not set up): asked again next time */
    void m.then((x) => { if (!x) matches.delete(k) })
  }
  return m
}
/** (Dec 15) the address from Google, on the project — said in its history */
export function putGooglePlace(jobId: string, address: string, pin: Pin) {
  useStore.getState().commit((st) => {
    const j = st.jobs[jobId]
    if (!j) return
    const was = (j.address || '').trim()
    j.address = address
    j.pin = pin
    addHist(st, jobId, { who: meOf(st.role), kind: 'setup', title: 'Address from Google Maps', detail: was && was !== address ? `Was “${was}”` : undefined })
  }, undefined, { undo: false })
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

/** the link that takes you there: driving directions to the address or the pin's spot — a pin not found yet opens its
 *  own link (Google Maps, where Directions is one tap) */
export function directionsTo(j: { address?: string; name?: string; pin?: Pin }): string {
  if (j.pin && (j.pin.lat == null || j.pin.lng == null) && !(j.address || '').trim()) return j.pin.url
  return mapsTo(mapsWhere(j))
}
/** a job's place in words, where an address is shown: the address, or that it's a pin */
export const jobPlaceWords = (j: { address?: string; pin?: Pin }) => (j.address || '').trim() || (j.pin ? 'Google Maps pin' : '')
/** the same beside the job's name: a job named after its street ("119 Park Place") only needs the town */
export function placeBeside(j: { name: string; address?: string; pin?: Pin }): string {
  const all = jobPlaceWords(j), [street, ...rest] = all.split(','), town = rest.join(',').replace(/,?\s*(?:USA|United States)\s*$/i, '').replace(/\s+\d{5}(?:-\d{4})?\s*$/, '').trim()
  const words = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' '), a = words(street), n = words(j.name)
  return town && a.length > 1 && a[0] === n[0] && a[1] === n[1] ? town : all
}
