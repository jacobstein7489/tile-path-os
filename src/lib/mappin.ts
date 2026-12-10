/* (Dec 9, 22:47) A job with no address yet (new construction): a Google Maps link instead, pasted in the address box —
 * or the spot itself ("40.0812, -74.2096", copied from Google Maps). Kept as the job's pin: the link, and where it is
 * once known. Directions and the day's route go right to it. Pure: the app and the server both read links with it */

export type Pin = { url: string; lat?: number; lng?: number }
export type Pt = { lat: number; lng: number }

const MAP_LINK = /^(?:https?:\/\/)?(?:www\.)?(?:maps\.app\.goo\.gl\/|goo\.gl\/maps\/|g\.co\/kgs\/|maps\.google\.[a-z.]+\/|google\.[a-z.]+\/maps\b)/i
const NUM = '[-+]?\\d{1,3}\\.\\d{3,}'
const COORDS = new RegExp(`^\\s*(${NUM})\\s*,\\s*(${NUM})\\s*$`)

const okPt = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)

/** a Google Maps link ("https://maps.app.goo.gl/…", "google.com/maps/place/…") */
export const isMapLink = (t: string) => MAP_LINK.test((t || '').trim())
/** "40.0812, -74.2096" — a spot copied from Google Maps */
export function coordsOf(t: string): Pt | null {
  const m = COORDS.exec(t || '')
  return m && okPt(+m[1], +m[2]) ? { lat: +m[1], lng: +m[2] } : null
}
/** a link or a spot — not an address */
export const isPinText = (t: string) => isMapLink(t) || !!coordsOf(t)

/** where a Google Maps link points, when the link says it (a short link doesn't: the server follows it) */
export function ptOfLink(url: string): Pt | null {
  let u = url || ''
  try { u = decodeURIComponent(u) } catch { /* as it is */ }
  const tries = [
    /* the pin itself */
    new RegExp(`!3d(${NUM})!4d(${NUM})`),
    /* a spot asked for */
    new RegExp(`[?&](?:q|query|ll|destination|daddr|center|sll)=(?:loc:)?\\s*(${NUM})\\s*,\\s*\\+?(${NUM})`),
    new RegExp(`/(?:place|search|dir)/(${NUM}),\\s*\\+?(${NUM})`),
    /* where the map was looking */
    new RegExp(`@(${NUM}),(${NUM})`),
  ]
  for (const re of tries) {
    const m = re.exec(u)
    if (m && okPt(+m[1], +m[2])) return { lat: +m[1], lng: +m[2] }
  }
  return null
}

/** what was typed in an address box: an address, or a pin (the address then stays empty) */
export function placeFrom(text: string): { address: string; pin?: Pin } {
  const t = (text || '').trim()
  const c = coordsOf(t)
  if (c) return { address: '', pin: { url: `https://www.google.com/maps/search/?api=1&query=${c.lat},${c.lng}`, ...c } }
  if (isMapLink(t)) {
    const url = /^https?:\/\//i.test(t) ? t : `https://${t}`
    return { address: '', pin: { url, ...(ptOfLink(url) || {}) } }
  }
  return { address: t }
}

/** what an address box shows for a job: its address, else its pin's link */
export const placeText = (j: { address?: string; pin?: Pin }) => (j.address || '').trim() || j.pin?.url || ''

/** a project's name from its address, when it has none of its own: the street ("114 Park Place") — not from a link */
export const streetName = (address: string) => (isPinText(address) ? '' : (address || '').split(',')[0].trim())

/** where Google Maps should go for a job: its pin's spot when known, else its address, else its name */
export function mapsWhere(j: { address?: string; name?: string; pin?: Pin }): string {
  if (j.pin && j.pin.lat != null && j.pin.lng != null) return `${j.pin.lat},${j.pin.lng}`
  return (j.address || '').trim() || (j.pin ? '' : j.name || '')
}
