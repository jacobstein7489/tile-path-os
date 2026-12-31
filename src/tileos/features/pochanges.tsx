/* (Dec 30, 18:55, Jacob: "David made some changes. Why… looks like this weird? What's supposed to happen?") What whoever approves a PO
 * did with it, over its lines: who, his words, and what he changed, each kind of change once ("Floor Tile Install, $4 → $5, 12 areas"),
 * never a line for every room */
import * as React from 'react'
import { Undo2, Check } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney } from '@/tileos/data/model'
import type { IPOLine } from '@/tileos/data/field'
import { briefOf, sumBefore, sumOf } from '@/lib/poline'

export function CheckerSaid({ title, note, changed, before, lines, ok, children, ...rest }: {
  title: string; note?: string; changed?: string[]; before?: number; lines: IPOLine[]; /** he approved it (else it's back) */ ok?: boolean; children?: React.ReactNode
} & Record<`data-${string}`, string>) {
  const [all, setAll] = React.useState(false)
  const list = briefOf(changed, lines), few = all || list.length <= 6 ? list : list.slice(0, 5)
  const was = before ?? (list.length ? sumBefore(changed, lines) : undefined), now = sumOf(lines)
  return (
    <section className={cn('mb-4 overflow-hidden rounded-[0.875rem] border', ok ? 'border-forest-200 bg-[#eff5f1]' : 'border-warn-100 bg-warn-50')} {...rest}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <span className={cn('inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full', ok ? 'bg-forest-600 text-white' : 'bg-[#f3dfb4] text-warn-700')} aria-hidden>{ok ? <Check className="h-4 w-4" strokeWidth={3} /> : <Undo2 className="h-4 w-4" strokeWidth={2.4} />}</span>
        <span className="min-w-0 flex-1 text-[0.9375rem] leading-snug text-ink"><b className="font-semibold">{title}</b>{note ? <span className="mt-0.5 block text-ink-2">“{note}”</span> : null}</span>
        {children}
      </div>
      {few.length > 0 && (
        <div className={cn('border-t bg-white/60 px-4 py-1', ok ? 'border-forest-200' : 'border-warn-100')} data-check-list={list.length}>
          {few.map((c, i) => (
            <div key={i} className="grid min-h-9 grid-cols-[minmax(0,1fr)_auto_minmax(5rem,auto)] items-baseline gap-x-4 py-1.5 text-[0.9375rem] leading-snug max-sm:grid-cols-[minmax(0,1fr)_auto]">
              <span className="min-w-0 break-words text-ink">{c.what}{c.at && <span className="block text-[0.8125rem] text-muted sm:hidden">{c.at}</span>}</span>
              <span className={cn('tnum text-ink', c.from ? 'whitespace-nowrap font-medium' : 'text-right')}>{c.from && <span className="font-normal text-muted">{c.from} → </span>}{c.to}</span>
              <span className="max-w-[11rem] break-words text-right text-[0.875rem] text-muted max-sm:hidden">{c.at}</span>
            </div>
          ))}
          {few.length < list.length && <button type="button" onClick={() => setAll(true)} className="min-h-9 text-[0.9375rem] font-semibold text-brand-700 hover:underline" data-check-all>{list.length - few.length} more</button>}
          {!!was && was !== now && <div className="grid min-h-10 grid-cols-[minmax(0,1fr)_auto_minmax(5rem,auto)] items-center gap-x-4 border-t border-line-2 text-[0.9375rem] font-semibold text-ink max-sm:grid-cols-[minmax(0,1fr)_auto]" data-check-sum><span>His pay</span><span className="whitespace-nowrap tnum"><span className="font-normal text-muted">{fmtMoney(was)} → </span>{fmtMoney(now)}</span><span className="max-sm:hidden" /></div>}
        </div>
      )}
    </section>
  )
}
