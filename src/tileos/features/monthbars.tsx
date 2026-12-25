/* (Dec 14) A month by month chart: two bars a month — Profit (billed and paid) and the win rate (quoted and won) */
import * as React from 'react'
import { cn } from '@/tileos/lib/utils'
import { money } from './reportsdata'
import type { Month } from './reportsales'

/* ================= a month by month chart: two bars a month ================= */
/* (the dataviz way: one blue, two steps — the whole in the light one, what came of it in the strong one — checked as an
   ordered pair on this white; thin bars from one baseline, a hairline grid, the numbers on hover and in "Numbers") */
const LIGHT = '#95abe9'
const STRONG = '#2650cf'
const short = (n: number) => (n >= 1e6 ? `$${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`)
function niceStep(raw: number) {
  const p = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1))))
  return ([1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw) || 10 * p)
}
export type BarPt = Month & { a: number; b: number; c?: number }
export function MonthBars({ points, aName, bName, cName, label }: { points: BarPt[]; aName: string; bName: string; /** a third line on hover only (what's still waiting) */ cName?: string; label: string }) {
  const [at, setAt] = React.useState<number | null>(null)
  const [table, setTable] = React.useState(false)
  const max = Math.max(...points.map((p) => Math.max(p.a, p.b)), 0)
  const step = niceStep(max / 3 || 1)
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
  const h = (v: number) => `${Math.max(0, Math.min(100, (v / top) * 100))}%`
  const full = (p: BarPt) => `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+p.key.slice(5, 7) - 1]} ${p.year}`
  const tip = at != null ? points[at] : null
  return (
    <section className="border-b border-line-2 px-5 pb-3 pt-4 max-md:px-3.5" data-month-chart aria-label={label}>
      <div className="mb-3 flex items-center gap-4 text-[0.8125rem] text-ink-2">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[0.1875rem]" style={{ background: LIGHT }} />{aName}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[0.1875rem]" style={{ background: STRONG }} />{bName}</span>
        <button type="button" onClick={() => setTable(!table)} className="ml-auto text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-chart-numbers>{table ? 'Chart' : 'Numbers'}</button>
      </div>
      {table ? (
        <table className="w-full text-[0.8125rem]" data-chart-table>
          <thead><tr className="text-muted"><th className="py-1 text-left font-semibold">Month</th><th className="py-1 text-right font-semibold">{aName}</th><th className="py-1 text-right font-semibold">{bName}</th>{cName && <th className="py-1 text-right font-semibold max-sm:hidden">{cName}</th>}</tr></thead>
          <tbody>{[...points].reverse().map((p) => <tr key={p.key} className="border-t border-line-2"><td className="py-1.5 text-ink-2">{full(p)}</td><td className="tnum py-1.5 text-right text-ink">{money(p.a)}</td><td className="tnum py-1.5 text-right font-semibold text-ink">{money(p.b)}</td>{cName && <td className="tnum py-1.5 text-right text-muted max-sm:hidden">{money(p.c || 0)}</td>}</tr>)}</tbody>
        </table>
      ) : (
        <div className="flex gap-2">
          {/* the amounts up the side, round ones */}
          <div className="relative h-[8.25rem] w-10 shrink-0 max-sm:h-[7.25rem] max-sm:w-9" aria-hidden>
            {ticks.map((t) => <span key={t} className="tnum absolute right-0 translate-y-1/2 text-[0.6875rem] leading-none text-muted" style={{ bottom: h(t) }}>{short(t)}</span>)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-[8.25rem] max-sm:h-[7.25rem]" onMouseLeave={() => setAt(null)}>
              {ticks.map((t) => <span key={t} className={cn('absolute inset-x-0 h-px', t === 0 ? 'bg-line' : 'bg-line-2')} style={{ bottom: h(t) }} aria-hidden />)}
              <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
                {points.map((p, i) => (
                  <div
                    key={p.key}
                    tabIndex={0}
                    role="img"
                    aria-label={`${full(p)}: ${aName.toLowerCase()} ${money(p.a)}, ${bName.toLowerCase()} ${money(p.b)}${cName ? `, ${cName.toLowerCase()} ${money(p.c || 0)}` : ''}`}
                    onMouseEnter={() => setAt(i)}
                    onFocus={() => setAt(i)}
                    onBlur={() => setAt(null)}
                    onPointerDown={(e) => { if (e.pointerType !== 'mouse') setAt(at === i ? null : i) }}
                    className={cn('flex h-full items-end justify-center gap-[2px] rounded-md px-[18%] outline-none transition-colors focus-visible:bg-brand-50', at === i && 'bg-wash/70')}
                    data-chart-month={p.key}
                  >
                    <span className="w-full max-w-[1.5rem] rounded-t-[0.25rem]" style={{ height: h(p.a), background: LIGHT, minHeight: p.a > 0 ? 2 : 0 }} />
                    <span className="w-full max-w-[1.5rem] rounded-t-[0.25rem]" style={{ height: h(p.b), background: STRONG, minHeight: p.b > 0 ? 2 : 0 }} />
                  </div>
                ))}
              </div>
              {/* on hover (a tap on a phone): the month, its numbers first — beside it, inside the chart (never cut off by
                  the box around it) */}
              {tip && (
                <div
                  className="pointer-events-none absolute top-1 z-[6] min-w-[9.5rem] rounded-lg border border-line bg-white px-3 py-2 shadow-[0_8px_24px_-12px_rgba(35,34,30,.35)]"
                  style={at! < points.length / 2 ? { left: `calc(${((at! + 1) / points.length) * 100}% + 0.25rem)` } : { right: `calc(${((points.length - at!) / points.length) * 100}% + 0.25rem)` }}
                  data-chart-tip
                >
                  <div className="text-[0.75rem] text-muted">{full(tip)}</div>
                  {[{ n: tip.a, w: aName, c: LIGHT }, { n: tip.b, w: bName, c: STRONG }, ...(cName ? [{ n: tip.c || 0, w: cName, c: '' }] : [])].map((x) => (
                    <div key={x.w} className="mt-0.5 flex items-center gap-2 text-[0.8125rem]">
                      <span className="h-0.5 w-3 rounded-full" style={{ background: x.c || 'var(--color-faint)' }} />
                      <span className="tnum font-semibold text-ink">{money(x.n)}</span>
                      <span className="text-muted">{x.w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-1.5 grid" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }} aria-hidden>
              {/* a phone: the month's first letter (J F M A…), so they never touch */}
              {/* (Dec 25) more than a year of months (the report's dates): every second or third one's name, and each
                  January with its year, so they never touch */}
              {points.map((p, i) => {
                const every = points.length > 24 ? 3 : points.length > 13 ? 2 : 1
                const show = every === 1 || (points.length - 1 - i) % every === 0
                const jan = points.length > 13 && p.label === 'Jan'
                return <span key={p.key} className="whitespace-nowrap text-center text-[0.6875rem] text-muted">{show || jan ? (jan ? <span>{`’${String(p.year).slice(2)}`}</span> : <><span className="sm:hidden">{p.label[0]}</span><span className="max-sm:hidden">{p.label}</span></>) : null}</span>
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

