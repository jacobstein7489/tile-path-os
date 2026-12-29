/* The helper, on every page: bottom right, always there. Tap it and talk (or type) — it makes the tasks, and it
 * answers what you ask ("where does the drain at 114 stand?", "what's Yaakov late on?"). On a phone too, just over
 * the bar at the bottom (and the first thing in +). Never in the way: while a window is open it steps aside, and the Messages page (where you type
 * at the bottom) doesn't have it, nor Leads on a phone (the map). (Dec 9) A phone: while the list scrolls it slips away (it covered the ends of the
 * lines), and comes back a moment after it stops. */
import * as React from 'react'
import { useStore } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { Helper } from './helper'

/** scrolling right now (and a moment after) */
function useScrolling(ms = 1100): boolean {
  const [on, setOn] = React.useState(false)
  React.useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null
    const scrolled = () => { setOn(true); if (t) clearTimeout(t); t = setTimeout(() => setOn(false), ms) }
    window.addEventListener('scroll', scrolled, { capture: true, passive: true })
    return () => { window.removeEventListener('scroll', scrolled, { capture: true }); if (t) clearTimeout(t) }
  }, [ms])
  return on
}

export function AskButton() {
  const open = useStore((s) => s.open)
  const busy = useStore((s) => s.modals.length > 0)
  const page = useStore((s) => s.route.page)
  const scrolling = useScrolling()
  if (busy || page === 'inbox') return null
  return (
    <button
      type="button"
      /* it opens — you tap the mic when you're ready (it never starts listening by itself) */
      onClick={() => open({ t: 'capture' })}
      aria-label="Talk to Tile OS. Ask, or say what’s going on"
      title="Ask me, or tell me what’s going on"
      data-ask-button
      {...(scrolling ? { 'data-ask-away': '' } : {})}
      /* (Nov 26) a phone too: bottom right, just over the bar at the bottom — always there, like on a computer */
      className={cn(
        'fixed bottom-6 right-6 z-30 inline-flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-[0_0.75rem_1.75rem_-0.625rem_rgba(38,80,207,.55),0_0_0_0.0625rem_rgba(38,80,207,.14)] transition hover:-translate-y-0.5 hover:shadow-[0_1rem_2rem_-0.625rem_rgba(38,80,207,.6),0_0_0_0.0625rem_rgba(38,80,207,.2)] active:scale-95 max-lg:bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] max-lg:right-4 max-lg:h-14 max-lg:w-14 max-lg:duration-300',
        scrolling && 'max-lg:pointer-events-none max-lg:translate-y-6 max-lg:opacity-0',
        /* (Dec 15) Leads: the map is the screen — it would sit on a pin's buttons and on Where I am (it's in + there) */
        page === 'leads' && 'hidden',
      )}
    >
      <Helper size={46} mood="idle" />
    </button>
  )
}

/** (Dec 23) the helper in its place — the side menu on a computer, the bar on top on a phone — so it never sits on a
 *  line of a list (the round button floating in the corner did). The same window opens. */
export function AskIcon({ row }: { /** the side menu's line: the robot and its words */ row?: boolean }) {
  const open = useStore((s) => s.open)
  if (row)
    return (
      <button type="button" onClick={() => open({ t: 'capture' })} aria-label="Talk to Tile OS. Ask, or say what’s going on" title="Ask me, or tell me what’s going on" data-ask-button
        className="group flex h-[var(--nav-ask)] w-full items-center gap-2.5 rounded-[0.625rem] px-2 text-[0.9375rem] font-medium text-ink-2 outline-none transition-colors hover:bg-white/[.08] hover:text-ink focus-visible:ring-2 focus-visible:ring-white/40">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#f7f4ed]"><Helper size={22} mood="idle" still /></span>
        <span className="min-w-0 flex-1 truncate text-left">Ask Tile OS</span>
      </button>
    )
  return (
    <button type="button" onClick={() => open({ t: 'capture' })} aria-label="Talk to Tile OS. Ask, or say what’s going on" data-ask-button
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-[0_0_0_1px_rgba(38,80,207,.16),0_2px_8px_-3px_rgba(38,80,207,.45)] transition active:scale-95">
      <Helper size={28} mood="idle" still />
    </button>
  )
}

