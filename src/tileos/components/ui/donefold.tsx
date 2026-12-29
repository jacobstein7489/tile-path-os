/* (Dec 28, Jacob: "Yakov complained to me about checklists. It still shows up the stuff that's done, crossed out") What's
 * done leaves the list. One quiet line at the list's end says how many, closed; a tap shows them, plain, each with its
 * green check. Nothing that's done is ever crossed out. The same line everywhere: a to-do's list, touch-ups, what to
 * bring, the day's updates. */
import * as React from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'

/** the line at the end of a list: "3 done" */
export function DoneFold({ n, word = 'done', className, children }: { n: number; word?: string; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false)
  if (!n) return null
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-done-fold={open ? 'open' : 'shut'} data-done-count={n}
        className={cn('row-hover flex min-h-11 w-full items-center gap-2.5 px-4 text-left text-[0.875rem] text-muted outline-none focus-visible:bg-wash', className)}>
        <Check className="h-4 w-4 shrink-0 text-ok-600" strokeWidth={2.6} />
        <span className="min-w-0 flex-1 tnum">{n} {word}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-faint transition-transform', open && 'rotate-180')} />
      </button>
      {open && children}
    </>
  )
}

/** a line that's finished folds away where it stands: its check first, then the line closes and the next moves up */
export function foldAway(el: HTMLElement | null, then: () => void) {
  let did = false
  const go = () => { if (!did) { did = true; then() } }
  if (!el?.animate || document.visibilityState !== 'visible' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return go()
  const h = `${el.offsetHeight}px`
  el.style.overflow = 'hidden'
  el.style.minHeight = '0'
  const a = el.animate([{ height: h, opacity: 1 }, { height: h, opacity: 1, offset: 0.5 }, { height: h, opacity: 0, offset: 0.68 }, { height: '0px', opacity: 0, paddingTop: 0, paddingBottom: 0 }], { duration: 520, easing: 'ease-out', fill: 'forwards' })
  a.onfinish = go
  a.oncancel = go
  /* (a tab put away in the middle of it: the timer still finishes it) */
  setTimeout(go, 900)
}
/** ticking a line off: [is it going, tick it]. The window closed before it's gone: it's done all the same */
export function useTickOff(run: () => void): [boolean, (el: HTMLElement | null) => void] {
  const [going, setGoing] = React.useState(false)
  const todo = React.useRef<(() => void) | null>(null)
  React.useEffect(() => () => { const f = todo.current; todo.current = null; if (f) setTimeout(f) }, [])
  return [going, (el) => {
    if (todo.current) return
    todo.current = run
    setGoing(true)
    foldAway(el, () => { const f = todo.current; todo.current = null; if (f) f(); setGoing(false) })
  }]
}
