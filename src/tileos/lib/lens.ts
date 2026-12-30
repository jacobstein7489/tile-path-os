/* (Dec 29, 18:54, Jacob: "The video… it's like cut off. It's not clear") Which of the phone's back cameras films. An iPhone lets a web
 * app have each of them by its name: the usual one (1×, the clearest) and the wide one (0.5×, a small bathroom fits in it), the same two
 * buttons its own Camera has. Left to itself it can take a mix of them that switches by itself, and cuts the picture to hide it. An
 * Android phone: the same with its zoom. A phone with one camera: no buttons */
export type Lens = 'wide' | 'main'
export type Lenses = { by: 'camera'; ids: Record<Lens, string> } | { by: 'zoom'; zoom: Record<Lens, number> }
const PICK = 'tileos-lens', IDS = 'tileos-lens-ids'
const get = (k: string) => { try { return localStorage.getItem(k) || '' } catch { return '' } }
const put = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* asked again next time */ } }

/** the one he used last (none yet: the usual one) */
export const lensNow = (): Lens => (get(PICK) === 'wide' ? 'wide' : 'main')
export const keepLens = (l: Lens) => put(PICK, l)
/** its cameras, as found the last time: it opens on the right one at once */
export function lensesKnown(): Lenses | undefined { try { const x = JSON.parse(get(IDS) || 'null'); return x?.wide && x?.main ? { by: 'camera', ids: x } : undefined } catch { return undefined } }
export const forgetLenses = () => { try { localStorage.removeItem(IDS) } catch { /* fine */ } }

/** what this phone has (once it may use the camera: their names aren't said before) */
export async function lensesOf(st: MediaStream): Promise<Lenses | undefined> {
  const all = (await navigator.mediaDevices.enumerateDevices().catch(() => [] as MediaDeviceInfo[])).filter((d) => d.kind === 'videoinput' && d.label && d.deviceId && !/front|facetime|desk view/i.test(d.label))
  const wide = all.find((d) => /ultra/i.test(d.label)), main = all.find((d) => /^back (wide )?camera$/i.test(d.label.trim())) || all.find((d) => d !== wide && !/ultra|tele|dual|triple|depth|macro/i.test(d.label))
  if (wide && main) { const ids = { wide: wide.deviceId, main: main.deviceId }; put(IDS, JSON.stringify(ids)); return { by: 'camera', ids } }
  const zoom = (st.getVideoTracks()[0]?.getCapabilities?.() as { zoom?: { min: number; max: number } } | undefined)?.zoom
  return zoom && zoom.min <= 0.7 && zoom.max >= 1 ? { by: 'zoom', zoom: { wide: Math.max(0.5, zoom.min), main: 1 } } : undefined
}
/** the camera for it, full HD: as clear as a phone gives a web app */
export const asked = (face: 'environment' | 'user', id?: string): MediaTrackConstraints => ({ ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: face } }), width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30, max: 30 } })
/** how much it may write a second: full HD needs more than the old 720p, or every step he takes is a blur */
export function bitsFor(st: MediaStream): number { const x = st.getVideoTracks()[0]?.getSettings?.(); return (x?.width || 1280) * (x?.height || 720) > 1_500_000 ? 5_500_000 : 3_000_000 }
/** a light, when the phone lets a web app turn it on */
export const hasLight = (st?: MediaStream | null) => !!(st?.getVideoTracks()[0]?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch
export const setLight = (st: MediaStream | null, on: boolean) => st?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => undefined)
export const setZoom = (st: MediaStream | null, zoom: number) => st?.getVideoTracks()[0]?.applyConstraints({ advanced: [{ zoom } as MediaTrackConstraintSet] }).catch(() => undefined)
