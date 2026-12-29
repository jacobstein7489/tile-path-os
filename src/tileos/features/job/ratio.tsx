/* The installer's PO against our estimate — what we pay him next to what we sold the work for. It should stay under a
 * share of the estimate (half, unless Settings says otherwise). Shown big and plain wherever his PO shows:
 *   RatioBlock          — "Leo's PO is 38% of our estimate", the money, and a bar with the line on it
 *   InstallerVsEstimate — the same, then line by line: what we sold it for, his price, his share
 * Before there's a PO it says what to keep it under. */
import { useStore } from '@/tileos/store'
import { Tip } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney } from '@/tileos/data/model'
import type { IPO } from '@/tileos/data/field'
import { poRatio, type Ratio } from '../poratio'
const toneOf = (r: Ratio) => (r.over ? 'bad' : r.pct > r.line - 5 ? 'warn' : 'ok')
const TEXT = { bad: 'text-bad-700', warn: 'text-ink', ok: 'text-ink' }
const BAR = { bad: 'bg-bad-500', warn: 'bg-[#2c4a3e]', ok: 'bg-[#2c4a3e]' }

/** "Leo's PO is 38% of our estimate" — and the bar, with the line marked */
export function RatioBlock({ ipo, className }: { ipo: IPO; className?: string }) {
  const s = useStore()
  const r = poRatio(s, ipo)
  const who = PEOPLE[ipo.crew]?.short || 'His'
  if (!r.total) return <div className={cn('text-[0.875rem] font-semibold text-ink-2', className)}>{who}’s PO has no prices on it yet. Open it and put his prices in, then it’s compared with our estimate.</div>
  if (!r.sold) return <div className={cn('text-[0.875rem] text-muted', className)}>{who}’s PO is <b className="font-semibold text-ink">{fmtMoney(r.total)}</b>. There’s no estimate to compare it with yet.</div>
  const tone = toneOf(r)
  const left = Math.round((r.sold * r.line) / 100) - r.total
  return (
    <div className={className}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="text-[1rem] font-semibold text-ink">{who}’s PO is <span className={cn('font-bold', TEXT[tone])}>{r.pct}%</span> of our estimate</span>
        <span className="text-[0.8125rem] tnum text-muted">{fmtMoney(r.total)} of {fmtMoney(r.sold)}</span>
      </div>
      <div className="relative mt-2.5 h-3 rounded-full bg-wash-2">
        <div className={cn('h-full rounded-full transition-all', BAR[tone])} style={{ width: `${Math.min(100, Math.max(2, r.pct))}%` }} />
        <Tip label={`The line: ${r.line}% of our estimate`}><span className="absolute -bottom-1 -top-1 w-[0.1875rem] rounded-full bg-ink" style={{ left: `calc(${r.line}% - 0.09375rem)` }} /></Tip>
      </div>
      <div className={cn('mt-1.5 text-[0.78125rem]', r.over ? 'font-semibold text-bad-700' : 'text-muted')}>
        {r.over ? `Over the ${r.line}% line by ${fmtMoney(-left)}` : `Under the ${r.line}% line · ${fmtMoney(left)} of room left`}
      </div>
    </div>
  )
}
