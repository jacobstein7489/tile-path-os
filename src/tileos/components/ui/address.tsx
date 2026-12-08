/* (Dec 8) An address box: typed as before — and, once Google Maps is set up (its key in), Google's addresses under it
 * as it's typed; pick one and it's the real address, the way Google Maps knows it. No key: a plain box */
import * as React from 'react'
import { TextInput } from './core'
import { REAL } from '@/tileos/lib/save'
import { cn } from '@/tileos/lib/utils'

type Hit = { id: string; text: string; main: string; sub: string }
/* Google Maps isn't set up: stop asking, for as long as the app is open */
let off = false

export function AddressInput({ value, onChange, className, ...rest }: Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'> & { value: string; onChange: (v: string) => void }) {
  const [hits, setHits] = React.useState<Hit[]>([])
  const [open, setOpen] = React.useState(false)
  const [at, setAt] = React.useState(-1)
  /* only while it's being typed (not what was there, not one just picked) */
  const typed = React.useRef(false)
  React.useEffect(() => {
    if (!typed.current || off || !REAL.places || value.trim().length < 4) { setHits([]); return }
    let live = true
    const t = setTimeout(async () => {
      try {
        const r = await REAL.places!.suggest(value)
        if (!live) return
        if (!r.ok) { if (r.why === 'nokey') off = true; setHits([]); return }
        setHits(r.list)
        setAt(-1)
      } catch { /* offline: a plain box */ }
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [value])
  const pick = (h: Hit) => { typed.current = false; onChange(h.text); setHits([]); setOpen(false) }
  const showing = open && hits.length > 0
  return (
    <div className="relative w-full">
      <TextInput
        {...rest}
        value={value}
        className={className}
        onChange={(e) => { typed.current = true; setOpen(true); onChange(e.target.value) }}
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
    </div>
  )
}
