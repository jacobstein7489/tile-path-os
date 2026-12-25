/* (Dec 25, Jacob: "the reports… we don't have a date to look at dates… Have a date picker like QuickBooks. You can
 * select last 3 months, quarter, custom dates") A report's dates: one pill on its top with QuickBooks' own words for
 * them (This month, Last quarter, Last 12 months…), or two days of your own. Each report opens on its usual dates and
 * keeps the last ones picked, on this device */
import * as React from 'react'
import { CalendarDays, Check, ChevronDown, ChevronLeft } from 'lucide-react'
import { Pop, MonthCal } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { TODAY, addDays, md } from '@/tileos/lib/today'

export type RangeKey = 'all' | 'month' | 'lastmonth' | 'last3' | 'quarter' | 'lastquarter' | 'year' | 'lastyear' | 'last12' | 'last7' | 'last30' | 'custom'
export type Range = { key: RangeKey; from: string; to: string }
export const RANGE_WORD: Record<RangeKey, string> = {
  all: 'All dates', month: 'This month', lastmonth: 'Last month', last3: 'Last 3 months', quarter: 'This quarter', lastquarter: 'Last quarter',
  year: 'This year', lastyear: 'Last year', last12: 'Last 12 months', last7: 'Last 7 days', last30: 'Last 30 days', custom: 'Custom dates',
}
/** the usual list, in QuickBooks' order */
export const MONEY_RANGES: RangeKey[] = ['month', 'lastmonth', 'last3', 'quarter', 'lastquarter', 'year', 'lastyear', 'last12', 'all']
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m, d)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}` }
/** a range's first and last day, both counted (All dates: none) */
export function rangeOf(key: RangeKey, today = TODAY, own?: { from?: string; to?: string }): Range {
  const y = +today.slice(0, 4)
  const m = +today.slice(5, 7) - 1
  const q = Math.floor(m / 3) * 3
  switch (key) {
    case 'month': return { key, from: ymd(y, m, 1), to: today }
    case 'lastmonth': return { key, from: ymd(y, m - 1, 1), to: ymd(y, m, 0) }
    case 'last3': return { key, from: ymd(y, m - 2, 1), to: today }
    case 'quarter': return { key, from: ymd(y, q, 1), to: today }
    case 'lastquarter': return { key, from: ymd(y, q - 3, 1), to: ymd(y, q, 0) }
    case 'year': return { key, from: ymd(y, 0, 1), to: today }
    case 'lastyear': return { key, from: ymd(y - 1, 0, 1), to: ymd(y - 1, 11, 31) }
    case 'last12': return { key, from: ymd(y, m - 11, 1), to: today }
    case 'last7': return { key, from: addDays(today, -7), to: addDays(today, -1) }
    case 'last30': return { key, from: addDays(today, -30), to: addDays(today, -1) }
    case 'custom': {
      const a = own?.from || own?.to || today
      const b = own?.to || own?.from || today
      return { key, from: a <= b ? a : b, to: a <= b ? b : a }
    }
    default: return { key: 'all', from: '', to: '' }
  }
}
/** a day inside it (All dates: every day) */
export const inRange = (r: Pick<Range, 'from' | 'to'>, iso?: string) => !r.from || (!!iso && iso.slice(0, 10) >= r.from && iso.slice(0, 10) <= r.to)
/** "Oct 1 – Dec 25" (with the year when it isn't this one's) */
export function rangeWords(r: Pick<Range, 'from' | 'to'>, today = TODAY): string {
  if (!r.from) return ''
  const y = today.slice(0, 4)
  const other = r.from.slice(0, 4) !== y || r.to.slice(0, 4) !== y
  const a = `${md(r.from)}${other && r.from.slice(0, 4) !== r.to.slice(0, 4) ? `, ${r.from.slice(0, 4)}` : ''}`
  const b = `${md(r.to)}${other ? `, ${r.to.slice(0, 4)}` : ''}`
  return r.from === r.to ? b : `${a} – ${b}`
}

/* the last dates picked for each report, on this device */
const keyOf = (report: string) => `tileos-range:${report}`
export function useRange(report: string, dflt: RangeKey, keys: RangeKey[]): [Range, (r: Range) => void] {
  const [r, setR] = React.useState<Range>(() => {
    try {
      const x = JSON.parse(localStorage.getItem(keyOf(report)) || 'null')
      if (x?.key && (keys.includes(x.key) || x.key === 'custom')) return rangeOf(x.key, TODAY, x)
    } catch { /* private window */ }
    return rangeOf(dflt)
  })
  const set = (x: Range) => {
    setR(x)
    try { localStorage.setItem(keyOf(report), JSON.stringify(x.key === 'custom' ? x : { key: x.key })) } catch { /* private window */ }
  }
  return [r, set]
}

/** the pill on a report's top: the dates' name (and the days, on a computer). Tap it: QuickBooks' list, and two days of
 *  your own under it — each day picked on a calendar right there (a phone: it comes up from the bottom) */
export function RangePick({ value, onChange, keys, own = true }: { value: Range; onChange: (r: Range) => void; keys: RangeKey[]; /** two days of your own under the list */ own?: boolean }) {
  const [open, setOpen] = React.useState(false)
  const [end, setEnd] = React.useState<'from' | 'to' | null>(null)
  const words = rangeWords(value)
  const name = value.key === 'custom' ? words : RANGE_WORD[value.key]
  const openChange = (v: boolean) => { setOpen(v); if (!v) setEnd(null) }
  const pickDay = (iso: string) => {
    const from = end === 'from' ? iso : value.from || iso
    const to = end === 'to' ? iso : value.to || iso
    onChange(rangeOf('custom', TODAY, { from, to }))
    setEnd(null)
  }
  const dayBtn = (which: 'from' | 'to') => {
    const iso = value.key === 'all' ? '' : value[which]
    return (
      <button type="button" onClick={() => setEnd(which)} className="flex min-w-0 flex-1 flex-col items-start rounded-[0.625rem] border border-line bg-white px-3 py-1.5 text-left transition hover:border-[#cdc7bc]" data-range-day={which}>
        <span className="text-[0.75rem] text-muted">{which === 'from' ? 'From' : 'To'}</span>
        <span className={cn('tnum text-[0.9375rem]', iso ? 'text-ink' : 'text-faint')}>{iso ? `${md(iso)}${iso.slice(0, 4) !== TODAY.slice(0, 4) ? `, ${iso.slice(0, 4)}` : ''}` : 'Pick a day'}</span>
      </button>
    )
  }
  return (
    <Pop open={open} onOpenChange={openChange} sheet width={372} align="end" trigger={
      <button type="button" aria-label={`Dates: ${name}${words && value.key !== 'custom' ? `, ${words}` : ''}`}
        className="inline-flex h-9 min-w-0 items-center gap-2 rounded-full border border-line bg-white px-3.5 text-[0.875rem] text-ink transition-colors hover:border-[#cfc9be] max-md:h-11 max-md:flex-1 max-md:px-4 max-md:text-[0.9375rem]"
        data-range={value.key} data-range-from={value.from} data-range-to={value.to}>
        <CalendarDays className="h-4 w-4 shrink-0 text-muted" />
        <span className="font-semibold">{name}</span>
        {value.key !== 'custom' && words && <span className="tnum text-muted max-lg:hidden" data-range-words>{words}</span>}
        <ChevronDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
      </button>
    }>
      {end ? (
        <div className="p-1 max-sm:px-5 max-sm:pb-6 max-sm:pt-3" data-range-cal={end}>
          <button type="button" onClick={() => setEnd(null)} className="mb-2 inline-flex items-center gap-0.5 text-[0.9375rem] font-semibold text-muted hover:text-ink" data-range-cal-back><ChevronLeft className="h-4 w-4" />{end === 'from' ? 'From' : 'To'}</button>
          <MonthCal big value={(value.key !== 'all' && value[end]) || undefined} min="2000-01-01" onPick={pickDay} />
        </div>
      ) : (
        <div className="p-1.5 max-sm:px-3 max-sm:pb-5 max-sm:pt-2" data-range-list>
          {keys.map((k) => {
            const r = rangeOf(k)
            return (
              <button key={k} type="button" onClick={() => { onChange(r); openChange(false) }} className="flex min-h-10 w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left text-[0.875rem] text-ink-2 transition-colors hover:bg-brand-50 hover:text-ink max-sm:min-h-12 max-sm:text-[1rem]" data-range-pick={k}>
                <span className="min-w-0 flex-1 whitespace-nowrap">{RANGE_WORD[k]}</span>
                <span className="tnum shrink-0 text-[0.8125rem] text-muted">{rangeWords(r)}</span>
                <span className="flex h-4 w-4 shrink-0 items-center justify-center">{value.key === k && <Check className="h-4 w-4 text-brand-600" strokeWidth={2.4} />}</span>
              </button>
            )
          })}
          {own && (
            <div className="mx-1 mt-1.5 border-t border-line-2 pb-1 pt-2.5" data-range-own>
              <div className="flex items-center justify-between px-1.5 pb-1.5 text-[0.8125rem] font-semibold text-muted"><span>Custom dates</span>{value.key === 'custom' && <Check className="h-4 w-4 text-brand-600" strokeWidth={2.4} />}</div>
              <div className="flex gap-2">{dayBtn('from')}{dayBtn('to')}</div>
            </div>
          )}
        </div>
      )}
    </Pop>
  )
}
