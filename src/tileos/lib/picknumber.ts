/* (Dec 31, 12:10, Jacob: "when you adjust the price… you can't just upload a number, so it's a little annoying") Every box that takes a
 * number, everywhere in the app: touch it and all of what's in it is picked, so what's typed takes its place, with nothing to clear
 * first. Touched once more, the cursor goes where the finger is. (On an iPhone the tap itself puts the cursor down after the box has
 * the keyboard: picked again when it lifts) */
let on = false
export function pickNumbers() {
  if (on || typeof document === 'undefined') return
  on = true
  let fresh: HTMLInputElement | null = null
  const mine = (t: EventTarget | null): t is HTMLInputElement => t instanceof HTMLInputElement && /^(?:decimal|numeric)$/.test(t.inputMode) && !t.readOnly && !t.disabled
  const all = (t: HTMLInputElement) => { try { t.select() } catch { /* not a box that can be picked */ } }
  document.addEventListener('focusin', (e) => { fresh = mine(e.target) ? e.target : null; if (fresh) all(fresh) })
  document.addEventListener('mouseup', (e) => { if (fresh && e.target === fresh && document.activeElement === fresh) all(fresh); fresh = null })
  document.addEventListener('input', () => { fresh = null })
}
