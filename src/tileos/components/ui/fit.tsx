/* (Dec 24, Jacob: "nothing should be in two lines… it's not even because based on how long the actual word is") words
 * on one line, always: what fits the room it has, whole words only — never a word cut in half, never a "…", never ending
 * on "for the" or "and". Measured against the line's real width (it changes with the screen), not a count of letters.
 * Pointing at it shows all of it.
 * How: all its words are laid out first; only when they don't fit its box are they cut to what does. Laid out again when
 * the line it's on changes size (not when it changes size by being cut). */
import * as React from 'react'
import { cn } from '@/tileos/lib/utils'

/** small words a line never ends on */
const SMALL = new Set(['and', 'or', 'the', 'a', 'an', 'to', 'for', 'of', 'with', 'at', 'on', 'in', 'from', 'by', 'about', 'if', 'that', 'so', 'but', 'as', 'is', 'are', '&', '-', '–', '—', '·', '/', '+'])
let ctx: CanvasRenderingContext2D | null = null
function widthOf(text: string, font: string, spacing: number): number {
  if (typeof document === 'undefined') return 0
  ctx ||= document.createElement('canvas').getContext('2d')
  if (!ctx) return 0
  ctx.font = font
  return ctx.measureText(text).width + Math.max(0, spacing) * text.length
}
/** the words that fit `room` pixels — all of them when they fit */
export function fitWords(text: string, room: number, font: string, spacing = 0): string {
  const t = text.trim()
  if (!t || room <= 0 || widthOf(t, font, spacing) <= room) return t
  const words = t.split(/\s+/)
  for (let n = words.length - 1; n >= 1; n--) {
    let w = words.slice(0, n)
    /* (Dec 31: "Book the return visit · 2") a count whose word didn't fit goes with it */
    while (w.length > 1 && (SMALL.has(w[w.length - 1].toLowerCase().replace(/[,.:;]$/, '')) || (w[w.length - 2] === '·' && /^\d+$/.test(w[w.length - 1])))) w = w.slice(0, -1)
    const out = w.join(' ').replace(/[,:;·–—\-/+]+$/, '').trim()
    if (widthOf(out, font, spacing) <= room) return out
  }
  return words[0]
}

/** one line of words that fit its box */
export function FitLine({ text, className, as = 'span', ...rest }: { text: string; className?: string; as?: 'span' | 'div' } & Omit<React.HTMLAttributes<HTMLElement>, 'children'>) {
  const ref = React.useRef<HTMLElement | null>(null)
  const whole = (text || '').trim()
  const [shown, setShown] = React.useState(whole)
  /* all its words are on the screen now — to be measured */
  const full = React.useRef(true)
  /* the width of the line it's on once it was cut: a change to that width is its own doing, not the screen's */
  const cutAt = React.useRef<number | null>(null)
  const again = React.useCallback(() => { full.current = true; setShown((x) => (x === whole ? x + '\u200b' : whole)) }, [whole])
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el || !full.current) return
    full.current = false
    if (el.scrollWidth <= el.clientWidth + 1) { cutAt.current = null; return }
    const cs = getComputedStyle(el)
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
    const spacing = parseFloat(cs.letterSpacing) || 0
    const room = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
    setShown(fitWords(whole, room - 1, font, spacing))
    requestAnimationFrame(() => { cutAt.current = el.parentElement?.getBoundingClientRect().width ?? null })
  })
  /* new words: all of them first */
  React.useLayoutEffect(() => { again() }, [whole]) // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    const el = ref.current
    const parent = el?.parentElement
    if (!el || !parent || typeof ResizeObserver === 'undefined') return
    let last = parent.getBoundingClientRect().width
    const ro = new ResizeObserver(() => {
      const w = parent.getBoundingClientRect().width
      if (Math.abs(w - last) < 0.5) return
      last = w
      if (cutAt.current !== null && Math.abs(w - cutAt.current) < 0.5) return
      again()
    })
    ro.observe(parent)
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts
    fonts?.ready?.then(() => again()).catch(() => {})
    return () => ro.disconnect()
  }, [again])
  const Tag = as as 'span'
  const out = shown.replace(/\u200b$/, '')
  return (
    <Tag ref={ref as React.Ref<HTMLSpanElement>} className={cn('block min-w-0 overflow-hidden whitespace-nowrap', className)} title={out !== whole ? whole : undefined} data-fit={out !== whole ? 'cut' : 'whole'} {...rest}>
      {out}
      {/* what's left off, for a screen reader (and a search of the page) — never on the screen */}
      {out !== whole && <span className="sr-only">{whole.slice(out.length)}</span>}
    </Tag>
  )
}
