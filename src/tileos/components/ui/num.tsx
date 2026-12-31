/* (Dec 31, 12:10, Jacob: "when you adjust the price, the decimal, like the dollar amount of stuff moves around. You can't just upload a
 * number, so it's a little annoying") A number in a box, one way everywhere: touch it and what's there is picked, so the next key takes
 * its place. What's typed stays the way it's typed, nothing is put in front of it or after it, and no number next to it moves, until
 * he's done with it (Enter, the next box, a tap anywhere). Then it's written out: "$4.25", "126 SF". Escape puts back what was there */
import * as React from 'react'

/** the number in what was typed: "$1,184.50" is 1184.5 (a dot too many: the first one counts) */
export const numIn = (t: string): number => { const [a, ...b] = t.replace(/[^\d.]/g, '').split('.'), n = Number(b.length ? `${a}.${b.join('')}` : a); return isFinite(n) ? n : 0 }
/* (a price has no letters in it: a slip of the finger isn't put in. How many can say what of: "20 LF") */
const MONEY = /^[\s$\d.,]*$/

/** what makes a box pick all of what's in it when it's touched. The tap itself puts the cursor down after that: picked again when it lifts */
export function usePicked(on: boolean) {
  const ref = React.useRef<HTMLInputElement>(null), down = React.useRef(false)
  const all = () => { const el = ref.current; if (el && document.activeElement === el) el.setSelectionRange(0, el.value.length) }
  React.useLayoutEffect(() => { if (on) all() }, [on])
  return { ref, onMouseDown: () => { down.current = !on }, onMouseUp: () => { if (down.current) all(); down.current = false } }
}
type Rest = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onBlur' | 'onFocus' | 'defaultValue' | 'type'> & { [k: `data-${string}`]: string | number | boolean | undefined }
export function NumBox({ text, onDone, onType, onLeave, words, stay, onKeyDown, ...rest }: {
  /** the number, written out, when nobody is typing in it ('' for none) */ text: string
  /** he's done, and it isn't what it was: the number, and the way he typed it. Emptied: 0, and '' */ onDone?: (n: number, typed: string) => void
  /** each time it's typed in: something that adds up as he goes (Escape: the number that was there, once more) */ onType?: (n: number, typed: string) => void
  /** he left it, changed or not */ onLeave?: () => void
  /** what it's counted in can be typed with it ("20 LF") */ words?: boolean
  /** Enter doesn't leave it */ stay?: boolean
} & Rest) {
  const [t, setT] = React.useState<string | null>(null)
  const on = t !== null, { ref, ...pick } = usePicked(on)
  /* what was there when he touched it. Leaving it: what he typed. (Escape: as if he never touched it) */
  const was = React.useRef(''), back = React.useRef(false)
  return (
    <input
      autoComplete="off" autoCorrect="off" spellCheck={false} inputMode="decimal" {...rest} ref={ref} {...pick} value={t ?? text}
      onFocus={() => { back.current = false; was.current = text; if (!rest.readOnly) setT(text) }}
      /* (not put in at all: what was picked stays picked) */
      onBeforeInput={(e) => { const d = (e as unknown as { data?: string }).data; if (!words && d && !MONEY.test(d)) e.preventDefault() }}
      onChange={(e) => { const v = e.target.value; if (!words && !MONEY.test(v)) return; setT(v); onType?.(numIn(v), v.trim()) }}
      onBlur={() => { const v = t; setT(null); if (v !== null && !back.current && v.trim() !== was.current.trim()) onDone?.(numIn(v), v.trim()); onLeave?.() }}
      /* (typed in: Escape is this box's, not the window's: ui/overlay) */
      data-editing={on && t !== was.current ? '' : undefined}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && on && t !== was.current) { e.preventDefault(); e.stopPropagation(); back.current = true; onType?.(numIn(was.current), was.current); e.currentTarget.blur(); return }
        onKeyDown?.(e)
        if (!e.defaultPrevented && e.key === 'Enter' && !stay) { e.preventDefault(); e.currentTarget.blur() }
      }}
    />
  )
}
