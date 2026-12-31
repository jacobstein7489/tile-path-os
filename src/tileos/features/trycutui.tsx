/* (Dec 30, 18:47, Jacob: "someone asks for a discount and I need to figure out if I adjust this and then I run a PO, is it possible or
 * not?") The box to try one in, on the green, right over the installers: a percent off, dollars off or a new price, on everything or on
 * one kind of work. What the estimate comes to then, whether it still works, and how far down it can go. Nothing is saved from here */
import * as React from 'react'
import { BadgePercent, Check, ChevronDown, X } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney } from '@/tileos/data/model'
import { SearchSelect } from '@/tileos/components/ui/select'
import type { EstPO } from './poest'
import { bulkGroups, type BulkWhat } from './pobulk'
import { besideOf, keyed, type Beside } from './podraft'
import { cutLines, cutOf, type Cut, type CutDone, type CutHow, type SoldLine } from './trycut'

const num = (t: string) => { const n = Number(t.replace(/[^\d.]/g, '')); return isFinite(n) ? n : 0 }
const cents = (n: number) => fmtMoney(n, { cents: n % 1 !== 0 })
/** what's typed in the box */
export type Trying = { open: boolean; what: BulkWhat; how: CutHow; v: string }
const NONE: Trying = { open: false, what: 'all', how: 'pct', v: '' }
/** what it can be on: all of it, or one kind of work ("Floor tile install", 1,068 SF at $18) */
type CutOn = { what: BulkWhat; label: string; hint: string; under?: boolean; /** one of it: "SF" */ unit?: string; /** a price can be put on one of it */ each?: boolean }
export type Tried = { t: Trying; set: (t: Partial<Trying>) => void; cut: Cut | null; done: CutDone | null; /** what the estimate comes to: as it is, or with what's being tried */ sold: number; /** …and as it is */ was: number; /** line by line */ beside?: Beside; on: CutOn[] }
/** a discount being tried on the estimate a PO is made from (`key`: which one, or ones). It's in the window only: closed, or another
 *  estimate, or its price changed: it's gone */
export function useTry(key: string, est: Pick<EstPO, 'lines' | 'sold' | 'whole'> | null | undefined, sold: number, start?: boolean): Tried {
  const at = `${key}|${sold}`
  const [now, setNow] = React.useState<{ at: string; t: Trying }>({ at: '', t: NONE })
  const t = now.at === at ? now.t : { ...NONE, open: !!start }
  const rows: SoldLine[] = est ? keyed(est.lines).map((l, i) => ({ ...l, sold: est.sold[i] || 0 })) : []
  const n = num(t.v), cut: Cut | null = t.open && n > 0 && sold > 0 ? { what: t.what, how: t.how, v: n } : null
  const done = cut ? cutOf(rows, sold, cut) : null
  const b = besideOf(est, sold)
  const on: CutOn[] = [{ what: 'all', label: 'Everything', hint: sold ? fmtMoney(sold) : '' }]
  bulkGroups(rows).filter((g) => g.what !== 'all').forEach((g) => {
    const ls = cutLines(rows, g.what), sum = ls.reduce((k, l) => k + l.sold, 0)
    if (!sum) return
    const each = ls.every((l) => l.n) ? ls.map((l) => l.sold / l.n!) : [], one = each.length && each.every((x) => Math.abs(x - each[0]) < 0.02) ? each[0] : 0
    const many = ls.reduce((k, l) => k + (l.n || 0), 0)
    on.push({ what: g.what, label: g.label, under: g.under, unit: g.unit, each: each.length > 0, hint: one && many > 1 ? `${many.toLocaleString('en-US')}${g.unit ? ` ${g.unit}` : ''} at ${cents(Math.round(one * 100) / 100)}` : fmtMoney(sum) })
  })
  return {
    t, set: (p) => setNow({ at, t: { ...t, ...p } }), cut, done, was: sold, sold: done ? done.sold : sold, on,
    beside: b && done ? { ...b, all: done.sold, cut: cut!.what === 'all' ? done.off : 0, of: (l, i) => (l.k ? done.lines.get(l.k) : undefined) ?? b.of(l, i) } : b,
  }
}

const HOWS: { key: CutHow; label: string }[] = [{ key: 'pct', label: '% off' }, { key: 'off', label: '$ off' }, { key: 'set', label: 'Price' }]
export function TryCut({ tr, verdict, least, onPut }: { tr: Tried; /** can it be done, in words */ verdict?: { ok: boolean; words: string }; /** the lowest it can go */ least?: string; /** on to the estimate itself, with this on it */ onPut?: () => void }) {
  const { t, set, done, was, on } = tr
  const box = React.useRef<HTMLInputElement>(null)
  const it = on.find((x) => x.what === t.what) || on[0]
  /* there's one of these on a computer's side and one on a phone's top: the one that shows */
  const type = () => window.setTimeout(() => { if (box.current?.offsetParent) box.current.focus({ preventScroll: true }) }, 0)
  React.useEffect(() => { if (t.open && window.matchMedia('(min-width: 1024px)').matches) type() }, [t.open])
  if (!was) return null
  if (!t.open) return (
    <button type="button" onClick={() => { set({ open: true }); type() }} className="flex h-10 w-full items-center gap-2.5 rounded-[0.75rem] bg-white/[.08] px-3 text-left text-[0.9375rem] font-medium text-ink outline-none transition-colors hover:bg-white/[.14] focus-visible:ring-2 focus-visible:ring-white/60" data-cut-open><BadgePercent className="h-[1.125rem] w-[1.125rem] text-muted" aria-hidden />Try a discount</button>
  )
  return (
    <section className="rounded-[0.875rem] bg-black/[.17] px-3 pb-3 pt-1.5" data-cut={tr.cut ? `${tr.cut.what}|${tr.cut.how}|${tr.cut.v}` : ''}>
      <div className="flex items-center gap-2">
        <h3 className="m-0 min-w-0 flex-1 text-[0.9375rem] font-semibold text-ink">Try a discount</h3>
        <button type="button" onClick={() => set(NONE)} aria-label="Close" className="-mr-1.5 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted outline-none transition hover:bg-white/10 hover:text-ink focus-visible:ring-2 focus-visible:ring-white/60" data-cut-shut><X className="h-4 w-4" /></button>
      </div>
      <div className="mt-0.5 flex gap-2">
        <label className="on-paper flex h-11 min-w-0 flex-1 items-center gap-1 rounded-[0.625rem] bg-[#f7f4ed] px-3 text-ink focus-within:ring-2 focus-within:ring-[#a9dcc0]">
          {t.how !== 'pct' && <span className="text-[1rem] text-muted">$</span>}
          <input ref={box} value={t.v} onChange={(e) => set({ v: e.target.value })} inputMode="decimal" autoComplete="off" aria-label="How much" placeholder={t.how === 'set' && t.what === 'all' ? Math.round(was).toLocaleString('en-US') : '0'} className="h-full w-full min-w-0 bg-transparent text-[1.0625rem] font-semibold tnum text-ink outline-none placeholder:font-normal placeholder:text-faint" data-cut-v />
          {t.how === 'pct' ? <span className="text-[1rem] text-muted">%</span> : t.how === 'set' && t.what !== 'all' ? <span className="shrink-0 text-[0.875rem] text-muted">{it.unit ? `/ ${it.unit}` : 'each'}</span> : null}
        </label>
        <div role="radiogroup" aria-label="How" className="grid w-[9.75rem] shrink-0 grid-cols-3 rounded-[0.625rem] bg-white/[.09] p-1">
          {HOWS.map((x) => <button key={x.key} type="button" role="radio" aria-checked={x.key === t.how} disabled={x.key === 'set' && t.what !== 'all' && !it.each} onClick={() => { set({ how: x.key }); type() }} className={cn('rounded-[0.4375rem] text-[0.8125rem] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-35', x.key === t.how ? 'bg-[#f7f4ed] text-forest-800' : 'text-ink-2 hover:text-ink')} data-cut-how={x.key}>{x.label}</button>)}
        </div>
      </div>
      {on.length > 1 && (
        <SearchSelect label="What it’s on" value={t.what} search={on.length > 9} width={320} onChange={(k) => { const w = k as BulkWhat; set({ what: w, ...(t.how === 'set' && w !== 'all' && !on.find((x) => x.what === w)?.each ? { how: 'pct' as const } : {}) }) }}
          options={on.map((x) => ({ key: x.what, label: x.label, hint: x.hint, under: x.under }))}
          trigger={<button type="button" className="mt-1 inline-flex min-h-9 max-w-full items-center gap-1 rounded-md text-left text-[0.875rem] text-muted outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-white/60" data-cut-on={t.what}><span className="min-w-0 break-words">On <span className="font-semibold text-ink">{t.what === 'all' ? 'everything' : it.label}</span></span><ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden /></button>} />
      )}
      {done && (
        <div className="mt-1.5 border-t border-white/[.14] pt-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="font-display text-[1.625rem] font-bold leading-none tracking-[-0.02em] tnum text-ink" data-cut-now>{fmtMoney(done.sold)}</span>
            <span className="text-[0.875rem] tnum text-muted">was {fmtMoney(was)}</span>
          </div>
          {done.each && <div className="mt-1.5 text-[0.875rem] tnum text-muted" data-cut-each>{cents(done.each[0])} → <span className="font-semibold text-ink">{cents(done.each[1])}</span>{done.unit ? ` a ${done.unit}` : ' each'}</div>}
          {verdict && (
            <div className={cn('mt-3 flex items-start gap-2 text-[0.9375rem] font-semibold leading-snug', verdict.ok ? 'text-[#a9dcc0]' : 'text-[#ffb3a0]')} role="status" data-cut-say={verdict.ok ? 'yes' : 'no'}>
              <span className={cn('mt-px inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full text-forest-800', verdict.ok ? 'bg-[#a9dcc0]' : 'bg-[#f0937d]')} aria-hidden>{verdict.ok ? <Check className="h-3 w-3" strokeWidth={3.6} /> : <X className="h-3 w-3" strokeWidth={3.6} />}</span>
              <span className="min-w-0">{verdict.words}</span>
            </div>
          )}
        </div>
      )}
      {least && <p className={cn('m-0 text-[0.875rem] leading-snug text-muted', done ? 'mt-1.5' : 'mt-1')} data-cut-least>{least}</p>}
      {done && onPut && <button type="button" onClick={onPut} className="mt-3 h-10 w-full rounded-full bg-[#f7f4ed] text-[0.9375rem] font-semibold text-forest-800 outline-none transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-white/60" data-cut-put>Put it on the estimate</button>}
    </section>
  )
}
