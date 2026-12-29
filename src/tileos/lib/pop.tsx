/* What just happened, in one small slip at the top of the screen: it slides in, says it in a line, and goes by itself.
 * (Dec 28, 20:58, Jacob: "every time I open and sign in, it pops up like a million notifications") It was a card in the
 * middle of the screen, over whatever you were doing, with an OK to press. Nothing waits for an OK any more: Undo when it
 * can be undone, ✕ to put it away sooner. News that comes in while you work (someone wrote you, a meeting is about to
 * start: features/incoming) is the same slip, one at a time; tapped, it opens */
import * as React from 'react'
import { create } from 'zustand'
import { Bell, Check, TriangleAlert, X } from 'lucide-react'
import { Avatar } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'

export type FlowStep = { who?: PersonKey; label: string; state: 'done' | 'now' | 'next'; outside?: string }
export type PopData = {
  id: number; /** when it came up */ at?: number
  title: string; sub?: string
  /** where the work went: said under it, when nothing else is */ flow?: FlowStep[]; to?: { who: PersonKey; what: string }[]
  undo?: () => void; tone?: 'ok' | 'warn' | 'done' | 'wait'
  /** it came in by itself: it waits for the slip that's up, and shows whose it is */ news?: boolean; who?: PersonKey
  /** tapped: this */ open?: () => void
  /** (Dec 29) it's on its way out: what came of it takes this one's place */ going?: boolean
}
type PopStore = { pop: PopData | null; next: PopData[]; show: (p: Omit<PopData, 'id'>) => void; hide: () => void }
let pid = 0
export const usePop = create<PopStore>((set, get) => ({
  pop: null,
  next: [],
  show: (p) => { const x = { ...p, id: ++pid, at: Date.now() }; if (p.news && get().pop) set({ next: [...get().next, x].slice(-3) }); else set({ pop: x }) },
  hide: () => { const [n, ...rest] = get().next; set({ pop: n ? { ...n, at: Date.now() } : null, next: rest }) },
}))
export const showPop = (p: Omit<PopData, 'id'>) => usePop.getState().show(p)
/** (Dec 29, Jacob: "David said he didn't get a PO") it said "Sent" before anything went. It says it's sending; then what came of
 *  it, in the same place, with the same Undo */
export const popDone = (p: Omit<PopData, 'id'>) => { const was = usePop.getState().pop; showPop({ ...p, ...(was?.going && was.undo ? { undo: was.undo } : {}) }) }
export const popGone = () => { if (usePop.getState().pop?.going) usePop.getState().hide() }
/** (Dec 1) another window opened: what the last thing said is put away. One that came up just now (with this window) stays */
export const popAway = () => { const p = usePop.getState().pop; if (p && !p.news && Date.now() - (p.at || 0) > 400) usePop.getState().hide() }

/** drop-in for the old toast calls */
type Opts = { action?: { label: string; onClick: () => void }; description?: string }
export const toast = Object.assign((msg: string, o?: Opts) => showPop({ title: msg, sub: o?.description }), {
  success: (msg: string, o?: Opts) => showPop({ title: msg, sub: o?.description, undo: o?.action?.onClick }),
  error: (msg: string) => showPop({ title: msg, tone: 'warn' }),
})

if (typeof window !== 'undefined') (window as any).__pop = usePop

/** who has it now, in a line: "Next: Leo" */
const nextOf = (p: PopData) => {
  const now = p.flow?.find((f) => f.state === 'now')
  const who = now ? (now.who ? PEOPLE[now.who]?.short : '') : p.to?.length ? Array.from(new Set(p.to.map((x) => PEOPLE[x.who]?.short).filter(Boolean))).slice(0, 3).join(', ') : ''
  return who ? `Next: ${who}` : ''
}
export function CenterPop() {
  const { pop, hide } = usePop()
  const [hover, setHover] = React.useState(false)
  React.useEffect(() => {
    if (!pop || hover) return
    const t = setTimeout(hide, pop.tone === 'warn' || pop.news ? 8000 : pop.undo ? 5000 : 3200)
    return () => clearTimeout(t)
  }, [pop, hover]) // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (!pop) setHover(false) }, [pop])
  if (!pop) return null
  const sub = pop.sub || nextOf(pop), warn = pop.tone === 'warn'
  const words = (
    <>
      {pop.who && PEOPLE[pop.who] ? <Avatar who={pop.who} size={30} />
        : <span className={cn('inline-flex h-[1.875rem] w-[1.875rem] shrink-0 items-center justify-center rounded-full', warn ? 'bg-[#f5c878] text-[#5b3a06]' : pop.news ? 'bg-white/[.14] text-[#f7f4ed]' : 'bg-[#a9dcc0] text-forest-800')} aria-hidden>{warn ? <TriangleAlert className="h-4 w-4" strokeWidth={2.4} /> : pop.news ? <Bell className="h-4 w-4" /> : <Check className="h-4 w-4" strokeWidth={3} />}</span>}
      <span className="min-w-0 flex-1 py-0.5 text-left">
        <span className="block break-words text-[0.9375rem] font-medium leading-snug" data-pop-title>{pop.title}</span>
        {sub && <span className="mt-px block break-words text-[0.8125rem] leading-snug text-forest-200" data-pop-sub>{sub}</span>}
      </span>
    </>
  )
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-[400] flex justify-center px-3">
      <div key={pop.id} data-center-pop data-pop-tone={pop.tone || (pop.news ? 'news' : 'ok')} role="status" aria-live="polite" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
        className="pointer-events-auto flex min-h-[3.25rem] w-fit min-w-0 max-w-[min(34rem,100%)] animate-slip-in items-center gap-1 rounded-[1rem] bg-forest-800 py-2 pl-3 pr-1.5 text-[#f7f4ed] shadow-[0_18px_44px_-14px_rgba(20,30,25,.6),0_0_0_1px_rgba(255,255,255,.08)] max-sm:w-full">
        {pop.open ? <button type="button" onClick={() => { const go = pop.open!; hide(); go() }} className="flex min-w-0 flex-1 items-center gap-3 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white/50" data-pop-open>{words}</button> : <span className="flex min-w-0 flex-1 items-center gap-3">{words}</span>}
        {pop.undo && <button type="button" onClick={() => { const go = pop.undo!; hide(); go() }} className="ml-2 inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-[0.9375rem] font-semibold text-[#f7f4ed] transition-colors hover:bg-white/[.12]" data-pop-undo>Undo</button>}
        <button type="button" onClick={hide} aria-label="Close" className="ml-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-forest-200 transition-colors hover:bg-white/[.12] hover:text-[#f7f4ed]" data-pop-close><X className="h-4 w-4" /></button>
      </div>
    </div>
  )
}
