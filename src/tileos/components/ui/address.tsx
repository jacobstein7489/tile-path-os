/* (Dec 8) An address box: typed as before — and, once Google Maps is set up (its key in), Google's addresses under it
 * as it's typed; pick one and it's the real address, the way Google Maps knows it. No key: a plain box.
 * (Dec 9, 22:47) No address yet (new construction): paste the job's Google Maps link (or its spot, "40.08, -74.21") —
 * it says so under the box, and directions go right to it */
import * as React from 'react'
import { Check, MapPin } from 'lucide-react'
import { TextInput } from './core'
import { REAL } from '@/tileos/lib/save'
import { cn } from '@/tileos/lib/utils'
import { isPinText, placeFrom, type Pin } from '@/lib/mappin'
import { googleMatch, googlePin, nearHere } from '@/tileos/features/pin'

export type Hit = { id: string; text: string; main: string; sub: string }
/* Google Maps isn't set up: stop asking, for as long as the app is open */
let off = false
/** Google's addresses for what's being typed, a moment after it stops (on: while it's being typed; not what was there before) */
export function useAddressHits(value: string, on: () => boolean, onNew?: () => void): [Hit[], (h: Hit[]) => void] {
  const [hits, setHits] = React.useState<Hit[]>([])
  React.useEffect(() => {
    if (!on() || off || !REAL.places || value.trim().length < 4 || isPinText(value)) { setHits([]); return }
    let live = true
    const t = setTimeout(async () => {
      try {
        const r = await REAL.places!.suggest(value, await nearHere())
        if (!live) return
        if (!r.ok) { if (r.why === 'nokey') off = true; setHits([]); return }
        setHits(r.list)
        onNew?.()
      } catch { /* offline: a plain box */ }
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return [hits, setHits]
}

export function AddressInput({ value, onChange, className, spot, onSpot, confirm, ...rest }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void
  /** (Dec 15) where it is, once picked from Google's (or confirmed) — said under the box */ spot?: Pin | null
  /** (Dec 15) picked from Google's: where it is (typed over: null) */ onSpot?: (p: Pin | null) => void
  /** (Dec 15) an address typed before, not picked: Google's match under it, Use it */ confirm?: boolean }) {
  /* only while it's being typed (not what was there, not one just picked) */
  const typed = React.useRef(false)
  const [at, setAt] = React.useState(-1)
  const [hits, setHits] = useAddressHits(value, () => typed.current, () => setAt(-1))
  /* the latest of what it was given — a spot found after a moment goes to the box as it is now */
  const cb = React.useRef({ onChange, onSpot })
  cb.current = { onChange, onSpot }
  /* (Dec 15) Google's match for an address typed before (not picked), to use with one tap */
  const [match, setMatch] = React.useState<{ for: string; address: string; pin: Pin } | null | 'none'>(null)
  const located = !!spot && spot.lat != null && spot.lng != null
  const [open, setOpen] = React.useState(false)
  const pick = (h: Hit) => {
    typed.current = false
    onChange(h.text)
    setHits([]); setOpen(false)
    /* (Dec 15) where it is: asked once, kept with the address */
    if (onSpot) void nearHere().then((n) => googleMatch(h.text, n)).then((m) => { if (m) cb.current.onSpot?.(googlePin(h.text, { lat: m.pin.lat!, lng: m.pin.lng! }, h.id)) })
  }
  /* (Dec 15) typed before, not picked: what Google makes of it (after a moment; not while it's being typed) */
  React.useEffect(() => {
    if (!confirm || located || typed.current || value.trim().length < 6 || isPinText(value)) { setMatch(null); return }
    let live = true
    const t = setTimeout(() => { void nearHere().then((n) => googleMatch(value, n)).then((m) => { if (live) setMatch(m ? { for: value, ...m } : 'none') }) }, 300)
    return () => { live = false; clearTimeout(t) }
  }, [confirm, located, value])
  const showing = open && hits.length > 0
  /* a Google Maps link, or a spot: the job's pin */
  const pin = isPinText(value) ? placeFrom(value).pin : undefined
  return (
    <div className="relative w-full">
      <TextInput
        {...rest}
        value={value}
        className={className}
        onChange={(e) => { typed.current = true; setOpen(true); onChange(e.target.value); if (located) onSpot?.(null) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!showing) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(hits.length - 1, i + 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)) }
          else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); pick(hits[at]) }
          else if (e.key === 'Escape') setOpen(false)
        }}
        role="combobox"
        aria-expanded={showing}
        aria-autocomplete="list"
      />
      {showing && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-line bg-pure shadow-lift" role="listbox" data-address-hits>
          {hits.map((h, i) => (
            <button key={h.id || h.text} type="button" role="option" aria-selected={i === at} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(h)} className={cn('block w-full border-t border-line-2 px-3 py-2 text-left first:border-t-0', i === at ? 'bg-wash' : 'hover:bg-wash')} data-address-hit>
              <span className="block text-[0.9375rem] leading-snug text-ink">{h.main}</span>
              {h.sub && <span className="block text-[0.8125rem] leading-snug text-muted">{h.sub}</span>}
            </button>
          ))}
          <div className="border-t border-line-2 px-3 py-1 text-right text-[0.6875rem] text-faint">Powered by Google</div>
        </div>
      )}
      {pin && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[0.8125rem] leading-5 text-ink-2" data-address-pin={pin.lat != null ? 'spot' : 'link'}>
          <MapPin className="h-3.5 w-3.5 shrink-0 text-brand-600" />
          <span className="min-w-0">A Google Maps pin. Directions go right to it</span>
          <a href={pin.url} target="_blank" rel="noopener noreferrer" className="ml-auto shrink-0 font-semibold text-brand-700 hover:underline">Open</a>
        </div>
      )}
      {/* (Dec 15) picked from Google's: it's on the map */}
      {!pin && located && value.trim() && (
        <div className="mt-1.5 flex items-center gap-1.5 text-[0.8125rem] leading-5 text-[#1f6b45]" data-address-google="on">
          <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} />
          <span className="min-w-0">On Google Maps</span>
          <a href={spot!.url} target="_blank" rel="noopener noreferrer" className="ml-auto shrink-0 font-semibold text-brand-700 hover:underline">Open</a>
        </div>
      )}
      {/* (Dec 15) typed before, not picked: Google's match, one tap — or how to get it */}
      {!pin && !located && confirm && match && match !== 'none' && match.for === value && (
        <div className="mt-1.5 flex min-w-0 items-center gap-2 text-[0.8125rem] leading-5" data-address-match={match.address}>
          <span className="min-w-0 flex-1 break-words text-ink-2"><span className="text-muted">Google Maps: </span>{match.address}</span>
          <button type="button" onClick={() => { typed.current = false; cb.current.onChange(match.address); cb.current.onSpot?.(match.pin) }} className="shrink-0 font-semibold text-brand-700 hover:underline" data-address-use>Use it</button>
        </div>
      )}
      {!pin && !located && confirm && match === 'none' && value.trim() && (
        <div className="mt-1.5 text-[0.8125rem] leading-5 text-muted" data-address-match="none">Google Maps doesn’t know it. Type it and pick from the list, or paste the job’s Google Maps link.</div>
      )}
    </div>
  )
}
