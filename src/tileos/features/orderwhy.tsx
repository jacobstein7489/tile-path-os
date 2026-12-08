/* (Dec 8) Why we're ordering — said on every order, kept with it on our end (never sent to the store): the job's first
 * order, or more because it ran short, came broken, was the wrong item or color, or the client changed or added
 * something; anything else in a few words. The job's first order of its kind is picked by itself; an order after that
 * waits for the why. It shows on the order's window and in the project's What happened */
import * as React from 'react'
import { Check } from 'lucide-react'
import { TextInput } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import type { PO } from '@/tileos/data/work'

export const WHY = [
  { key: 'first', label: 'First order' },
  { key: 'short', label: 'Ran short' },
  { key: 'broken', label: 'Came broken' },
  { key: 'wrong', label: 'Wrong item or color' },
  { key: 'change', label: 'Client changed or added' },
  { key: 'other', label: 'Something else' },
] as const
export type Why = { key: string; note: string }
/** in words, on the order: "Came broken · 3 boxes cracked" */
export const whyWords = (w: Why | null): string => {
  if (!w) return ''
  const note = w.note.trim()
  if (w.key === 'other') return note
  const label = WHY.find((x) => x.key === w.key)?.label || ''
  return note ? `${label} · ${note}` : label
}
export const whyOk = (w: Why | null) => !!w && (w.key !== 'other' || !!w.note.trim())
/** the job's orders of this kind so far (a cancelled one doesn't count) */
export const ordersBefore = (pos: PO[], jobId: string, tile: boolean) => pos.filter((p) => p.jobId === jobId && !!(p.kind === 'tile') === tile && !/cancelled/i.test(p.note)).length

/** the picks, and a line for a word more (needed for Something else) */
export function WhyPick({ value, onChange, more }: { value: Why | null; onChange: (w: Why) => void; /** more of what was ordered: no "First order" */ more?: boolean }) {
  const picks = WHY.filter((x) => !more || x.key !== 'first')
  const on = value?.key
  return (
    <div className="flex min-w-0 flex-col gap-2" data-order-why={on || ''}>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Why we’re ordering">
        {picks.map((x) => {
          const sel = on === x.key
          return (
            <button key={x.key} type="button" role="radio" aria-checked={sel} onClick={() => onChange({ key: x.key, note: value?.note || '' })} data-order-why-pick={x.key}
              className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[0.875rem] font-semibold transition max-sm:h-10', sel ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-2 hover:bg-wash')}>
              {sel && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{x.label}
            </button>
          )
        })}
      </div>
      {on && on !== 'first' && (
        <TextInput value={value?.note || ''} onChange={(e) => onChange({ key: on, note: e.target.value })} placeholder={on === 'other' ? 'Why are we ordering?' : 'A word more, if it helps. Which boxes, how many'} aria-label="Why, in a few words" className="h-10" data-order-why-note />
      )}
    </div>
  )
}
