/* The helper, on every page: bottom right, always there. Tap it and talk (or type) — it makes the tasks, and it
 * answers what you ask ("where does the drain at 114 stand?", "what's Yaakov late on?"). On a phone too, just over
 * the bar at the bottom (and the first thing in +). Never in the way: while a window is open it steps aside, and the Messages page (where you type
 * at the bottom) doesn't have it, nor Leads on a phone (the map). (Dec 9) A phone: while the list scrolls it slips away (it covered the ends of the
 * lines), and comes back a moment after it stops. */
import { useStore } from '@/tileos/store'
import { Helper } from './helper'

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

