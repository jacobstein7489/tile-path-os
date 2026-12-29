/* (Dec 29) the money windows (an installer's week, a job's weekly bill) and the day's route, drawn the way a PO and an estimate are:
 * whose it is and what it comes to on Cobblestone's green, the work beside it in cards, the total at the foot. The parts they
 * share, the same on the green and on paper (the colors turn by themselves: styles, .on-green) */
import * as React from 'react'
import { cn } from '@/tileos/lib/utils'

/** one line of what it adds up to: what, how much. dot: its color in the bar over it; sub: a part of the line before it */
export function SumRow({ k, v, strong, sub, dot, bad, top, onClick, mark }: { k: React.ReactNode; v: React.ReactNode; strong?: boolean; sub?: boolean; dot?: string; bad?: boolean; /** a line over it */ top?: boolean; onClick?: () => void; mark?: string }) {
  const words = <span className={cn('min-w-0 break-words', strong && 'font-semibold text-ink')}>{k}</span>
  return (
    <div className={cn('flex items-baseline justify-between gap-4 leading-snug', sub ? 'pl-[1.125rem] text-[0.875rem]' : 'text-[0.9375rem]', top && 'mt-1 border-t border-line pt-3')} data-sum-row={mark}>
      <dt className={cn('flex min-w-0 items-baseline gap-2', sub ? 'text-muted' : 'text-ink-2')}>{dot && <span className="h-2.5 w-2.5 shrink-0 translate-y-px rounded-full" style={{ background: dot }} />}{onClick ? <button type="button" onClick={onClick} className="min-w-0 break-words text-left underline-offset-2 hover:underline">{words}</button> : words}</dt>
      <dd className={cn('m-0 shrink-0 text-right tnum', bad ? 'text-bad-600' : sub ? 'text-muted' : 'text-ink', strong && 'font-semibold')}>{v}</dd>
    </div>
  )
}
/** how much of the whole each part is (percents) */
export function SumBar({ parts, className }: { parts: { pct: number; color: string }[]; className?: string }) {
  return <div className={cn('flex h-2 overflow-hidden rounded-full bg-wash-2', className)} aria-hidden>{parts.map((p, i) => <span key={i} className="h-full" style={{ width: `${Math.max(0, Math.min(100, p.pct))}%`, background: p.color }} />)}</div>
}
/** a piece of the work, like an area of a PO: its name and what it comes to on the light green, its lines under it */
export function WorkCard({ name, more, sum, right, onClick, children, ...rest }: { name: React.ReactNode; more?: React.ReactNode; sum?: React.ReactNode; right?: React.ReactNode; onClick?: () => void; children?: React.ReactNode } & Record<`data-${string}`, string | undefined>) {
  const words = <><span className="block break-words text-[1rem] font-semibold leading-snug text-forest-800">{name}</span>{more && <span className="block break-words text-[0.8125rem] leading-snug text-forest-500">{more}</span>}</>
  return (
    <section className="overflow-hidden rounded-[0.875rem] border border-line bg-white" {...rest}>
      <div className="flex min-h-[3.25rem] items-center gap-4 bg-[#e4ede7] px-4 py-2">
        {onClick ? <button type="button" onClick={onClick} className="min-w-0 flex-1 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-forest-300">{words}</button> : <span className="min-w-0 flex-1">{words}</span>}
        {sum && <span className="shrink-0 text-right text-[1rem] font-semibold tnum text-forest-800">{sum}</span>}
        {right}
      </div>
      {children}
    </section>
  )
}
/** the whole of it, at the foot, in sight the whole time. beside: what it's held against (his bill), quieter; on a phone, under it */
export function FootSum({ label, value, beside, mark }: { label: string; value: string; beside?: { label: string; value: string; /** they don't agree */ off?: boolean }; mark?: string }) {
  return (
    <div className="grid min-h-[3.25rem] grid-cols-[minmax(0,1fr)_auto] content-center items-baseline gap-x-7 gap-y-0.5 rounded-[0.875rem] bg-forest-700 px-4 py-2.5 text-[1.0625rem] font-semibold text-[#f6f3ec] shadow-[0_0.5rem_1.25rem_-0.75rem_rgba(28,48,40,.55)] sm:grid-cols-[minmax(0,1fr)_auto_auto]" data-foot-sum={mark}>
      <span className="min-w-0 break-words">{label}</span>
      <span className="text-right tnum sm:order-last" data-foot-total>{value}</span>
      {beside && <span className="col-span-2 flex justify-between gap-2 text-[0.9375rem] font-normal text-forest-200 sm:col-span-1" data-foot-beside><span>{beside.label}</span><span className={cn('tnum', beside.off && 'text-[#ffb3a0]')}>{beside.value}</span></span>}
    </div>
  )
}
/** what to know first, over the work. tone: something's wrong (red), or only said */
export function Say({ tone, children, action, mark }: { tone?: 'bad' | 'warn'; children: React.ReactNode; action?: React.ReactNode; mark?: string }) {
  return <div className={cn('mb-4 flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-[0.875rem] px-4 py-3 text-[0.9375rem] leading-snug text-ink', tone === 'bad' ? 'bg-bad-50' : tone === 'warn' ? 'bg-warn-50' : 'bg-wash')} data-win-say={mark}><span className="min-w-0 flex-1 max-sm:basis-full">{children}</span>{action}</div>
}
