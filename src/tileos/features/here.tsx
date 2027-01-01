/* (Dec 29, 18:54, Jacob: "on the phone, on your to-do, as you go through it, you have to open up each task and go back. Any way to make this
 * simpler, easier to use… to see the details, to update it") A phone: a to-do opens right where it is in the list. Its whole words, what can be
 * done about it, what was written and a box to write. Pressed again it folds; another one pressed takes its place. It's the same window as
 * everywhere else (a to-do, a step, a meeting), drawn in the list: no page over it, nothing to go back from. More: the whole window */
import * as React from 'react'
import { create } from 'zustand'
import { useSmall } from '@/tileos/lib/phone'
import { HereCtx } from '@/tileos/components/ui/overlay'
import { lineOpen, useStore, type Store } from '@/tileos/store'
import { straightTo } from '@/tileos/data/work'

export type Win = { t: string; [k: string]: any }
const useOpen = create<{ key: string }>(() => ({ key: '' }))
/* (the same to-do on Today and in its project's list are two lines) */
const keyOf = (w: Win, inJob?: boolean) => [inJob && 'job', w.t, w.id || w.jobId, w.k].filter(Boolean).join(':')
let draw: ((w: Win) => React.ReactNode) | undefined
/** App draws every window: here too, the same one */
export const drawnBy = (f: (w: Win) => React.ReactNode) => { draw = f }

/* the steps that are a form to fill in, longer than the screen: a page */
const FORMS = new Set(['estimate', 'getpaper', 'rooms', 'qty', 'setup', 'design', 'change', 'tile', 'layouts', 'level', 'heights', 'installer', 'walk', 'order', 'materials'])
/** what opens right in the list. A list of its own (touch-ups with their pictures), a form and a lead are pages */
function fits(s: Store, w: Win): boolean {
  if (w.t === 'event') return s.events.some((e) => e.id === w.id)
  if (w.t === 'step') return !!s.jobs[w.jobId] && !FORMS.has(w.k)
  const t = w.t === 'task' ? s.tasks.find((x) => x.id === w.id) : undefined
  if (!t || t.lead || straightTo(t) || s.punch.some((p) => p.taskId === t.id)) return false
  const [job, k] = (t.step || '').split(':')
  return !k || job === '*' || !s.jobs[job] || !FORMS.has(k)
}

/* where the line was on the screen when it was pressed */
let was: number | undefined
const scrollerOf = (el: HTMLElement): HTMLElement | Window => { for (let x = el.parentElement; x && x !== document.body; x = x.parentElement) if (/auto|scroll/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight) return x; return window }

/** a line of a list: whether it opens right there, whether it's open, and what pressing it does */
export function useHere(w?: Win, inJob?: boolean): { open: boolean; press?: (el: HTMLElement | null) => void } {
  const small = useSmall(), key = w ? keyOf(w, inJob) : '', ok = useStore((s) => !!w && small && fits(s, w)), open = useOpen((x) => ok && x.key === key)
  return { open, press: ok ? (el) => { was = el?.getBoundingClientRect().top; useOpen.setState({ key }) } : undefined }
}

/** the open one, in its line's place */
export function HereWin({ w, inJob }: { w: Win; /** in a project's own list: its name isn't said again */ inJob?: boolean }) {
  const box = React.useRef<HTMLDivElement>(null), key = keyOf(w, inJob), close = React.useCallback(() => useOpen.setState((x) => (x.key === key ? { key: '' } : x)), [key])
  React.useLayoutEffect(() => {
    const el = box.current
    /* (open already when he came back to the page: nothing moves) */
    if (!el || was === undefined) return
    /* the one open above it folded: it stays under his finger */
    const d = el.getBoundingClientRect().top - was
    if (Math.abs(d) > 1) scrollerOf(el).scrollBy(0, d)
    was = undefined
    /* and all of it in sight, between what's pinned on top and the bar at the foot */
    const t = setTimeout(() => {
      const c = getComputedStyle(el), sc = scrollerOf(el), room = (sc instanceof Window ? innerHeight : sc.clientHeight) - (parseFloat(c.scrollMarginTop) || 0) - (parseFloat(c.scrollMarginBottom) || 0)
      el.scrollIntoView({ block: el.offsetHeight > room ? 'start' : 'nearest', behavior: 'smooth' })
    }, 30)
    return () => clearTimeout(t)
  }, [])
  /* what "close" closes, from when he presses something in it till he presses somewhere else (or it's off the list: a moment more, for what's
     still being saved) */
  React.useEffect(() => () => { setTimeout(() => { if (lineOpen.fold === close) lineOpen.fold = undefined }, 1200) }, [close])
  const inIt = () => { lineOpen.fold = close; lineOpen.under = useStore.getState().modals.length }
  return (
    <div ref={box} onPointerDownCapture={inIt} onKeyDownCapture={inIt} data-here={key}
      className="relative animate-fade-in overflow-x-clip scroll-mb-[calc(var(--inbox-bottom,0px)+0.75rem)] scroll-mt-[calc(var(--app-top,0px)+var(--ptop,0px)+0.5rem)]">
      <HereCtx.Provider value={{ close, inJob, more: () => useStore.getState().open(w as Parameters<Store['open']>[0]) }}>{draw?.(w)}</HereCtx.Provider>
    </div>
  )
}
if (typeof window !== 'undefined') window.addEventListener('pointerdown', () => { lineOpen.fold = undefined }, true)
