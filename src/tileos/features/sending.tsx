/* (Dec 13, Jacob: "How come I can't upload videos") a video takes a while to go up — longer on a phone's signal. While
 * one is going: a line across the top of the screen (how far, over any window), and a small card at the foot saying
 * what, how far, and to keep the app open (closed, it stops). A photo that goes up in a blink says nothing */
import * as React from 'react'
import { Loader2 } from 'lucide-react'
import { useSending } from '@/tileos/lib/files'
import { useStore } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'

const MB = 1024 * 1024
const sizeOf = (n: number) => (n >= 1024 * MB ? `${(n / (1024 * MB)).toFixed(1)} GB` : n >= MB ? `${Math.round(n / MB)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

export function SendingBar() {
  const list = useSending((x) => x.list)
  const [, tick] = React.useReducer((n: number) => n + 1, 0)
  const going = list.length > 0
  /* the day's window says it itself, by its Send */
  const said = useStore((s) => s.modals[s.modals.length - 1]?.t === 'sendday')
  React.useEffect(() => { if (!going) return; const t = setInterval(tick, 400); return () => clearInterval(t) }, [going])
  const now = Date.now()
  /* a video, something big, or anything still going after a second and a half */
  const shown = list.filter((x) => x.video || x.size > 8 * MB || now - x.at > 1500)
  if (!shown.length) return null
  const size = shown.reduce((n, x) => n + x.size, 0)
  const known = shown.some((x) => x.pct != null)
  const pct = Math.round((shown.reduce((n, x) => n + (x.size * (x.pct || 0)) / 100, 0) / size) * 100)
  const videos = shown.filter((x) => x.video).length
  const what = shown.length === 1 ? (videos ? 'the video' : 'the picture') : videos === shown.length ? `${shown.length} videos` : `${shown.length} files`
  const big = size > 20 * MB
  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top,0px)] z-[250] h-[0.1875rem] bg-brand-100/70" aria-hidden data-sending-line>
        <div className={cn('h-full bg-brand-600 transition-[width] duration-500 ease-out', !known && 'animate-pulse')} style={{ width: known ? `${Math.max(3, pct)}%` : '30%' }} />
      </div>
      {!said && <div role="status" aria-live="polite" data-sending={shown.length} className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom,0px)+5.75rem)] left-1/2 z-[260] w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-2xl border border-line bg-white py-2.5 pl-3.5 pr-4 shadow-[0_0.5rem_1.5rem_-0.5rem_rgba(17,19,24,.35)] lg:bottom-6">
        <div className="flex items-center gap-2.5 text-[0.9375rem] font-semibold text-ink">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-600" />
          <span>Sending {what} · {sizeOf(size)}</span>
          {known && <span className="ml-auto pl-1 tnum text-brand-700" data-sending-pct>{pct}%</span>}
        </div>
        {big && <div className="pl-[1.625rem] text-[0.8125rem] text-muted">Keep the app open till it’s up</div>}
      </div>}
    </>
  )
}
