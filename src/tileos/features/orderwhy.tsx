/* (Dec 8) Why we're ordering — said on every order, kept with it on our end (never sent to the store): the job's first
 * order, or more because it ran short, came broken, was the wrong item or color, or the client changed or added
 * something; anything else in a few words. The job's first order of its kind is picked by itself; an order after that
 * waits for the why. It shows on the order's window and in the project's What happened */
import * as React from 'react'
import { TextInput } from '@/tileos/components/ui/core'
import { SearchSelect } from '@/tileos/components/ui/select'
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

/** (Dec 25, Jacob: "you pop up all these bubbles instead of having like a drop down") why we're ordering: one dropdown,
 *  and a line for a word more once it's picked (needed for Something else) — never a row of six buttons */
export function WhyPick({ value, onChange, more }: { value: Why | null; onChange: (w: Why) => void; /** more of what was ordered: no "First order" */ more?: boolean }) {
  const picks = WHY.filter((x) => !more || x.key !== 'first')
  const on = value?.key
  return (
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center" data-order-why={on || ''}>
      <span className="w-full sm:w-[16rem] sm:shrink-0" data-order-why-select>
        <SearchSelect label="Why we’re ordering" value={on || ''} placeholder="Pick why" search={false} width={280}
          options={picks.map((x) => ({ key: x.key, label: x.label }))} onChange={(k) => onChange({ key: k, note: value?.note || '' })} />
      </span>
      {on && on !== 'first' && (
        <TextInput value={value?.note || ''} onChange={(e) => onChange({ key: on, note: e.target.value })} placeholder={on === 'other' ? 'Why are we ordering?' : 'A word more, if it helps'} aria-label="Why, in a few words" className="min-w-0 flex-1" data-order-why-note />
      )}
    </div>
  )
}
