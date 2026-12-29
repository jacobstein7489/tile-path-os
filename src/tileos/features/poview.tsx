/* (Dec 28, 19:19, Jacob's two pictures of a PO: "this screen can use some help… you don't know which one you selected… it's
 * like white, you don't see the areas properly… see the estimate and see the PO and have a bulk option… make sure it's
 * beautiful, nicely put together") An installer's PO, drawn the way an opened estimate is: the job and its installers on
 * Cobblestone's green, the one picked in cream with a check; the work beside it, every area a card of its own with its
 * name and what it comes to; what the customer pays beside each line when it's asked for; many lines changed at once,
 * worked out before it's kept. One set of parts for the PO being made and the one that's out */
import * as React from 'react'
import { ArrowRight, Check, ChevronDown, MoreHorizontal, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney, PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { IPO, IPOLine } from '@/tileos/data/field'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuSep } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { askDelete } from '@/tileos/components/ui/sure'
import { MARK } from './docpaper'
import { roomParts } from './qbestlist'
import { areasOf, bulkApply, bulkGroups, type BulkDone, type BulkHow, type BulkRow, type BulkWhat } from './pobulk'

const cents = (n: number) => fmtMoney(n, { cents: n % 1 !== 0 })
const num = (t: string) => { const n = Number(t.replace(/[^\d.]/g, '')); return isFinite(n) ? n : 0 }

/* ---------------- the green side ---------------- */
export const PoStone = ({ className }: { className: string }) => <span aria-hidden className={cn('pointer-events-none absolute block opacity-[.06] [&_path]:!fill-[#f6f3ec]', className)} dangerouslySetInnerHTML={{ __html: MARK }} />
/** a computer: the job on top, then what's asked of you there (who gets it), on the green, its stone cut off by the corner */
export function PoSide({ name, sub, children, foot }: { name: string; sub?: React.ReactNode; children?: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="on-green relative flex h-full flex-col overflow-hidden bg-forest-700" data-po-side>
      <PoStone className="-bottom-[12%] -left-24 aspect-[125/131] h-[46%]" />
      <div className="relative shrink-0 px-6 pb-5 pt-7">
        <div className="break-words font-display text-[1.5rem] font-bold leading-[1.15] tracking-[-0.02em] text-ink" data-po-job>{name}</div>
        {sub && <div className="mt-2 text-[0.9375rem] leading-snug text-muted">{sub}</div>}
      </div>
      {children && <div className="scroll-green relative min-h-0 flex-1 overflow-y-auto px-3 pb-6">{children}</div>}
      {foot && <div className="relative mt-auto shrink-0 px-6 pb-7 pt-4">{foot}</div>}
    </div>
  )
}
/** a phone (and a narrow window): the same green as the top of the page */
export function PoTop({ name, sub, sum, note, children }: { name: string; sub?: React.ReactNode; sum?: string; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="on-green relative overflow-hidden bg-forest-700 pb-4 pt-4 md:hidden" data-po-top>
      <PoStone className="-bottom-24 -right-16 h-64 w-64" />
      <div className="relative px-5 pr-16">
        <div className="break-words font-display text-[1.4375rem] font-bold leading-[1.15] tracking-[-0.02em] text-ink">{name}</div>
        {sub && <div className="mt-1.5 text-[0.9375rem] leading-snug text-muted">{sub}</div>}
      </div>
      {sum && <div className="relative mt-4 px-5"><div className="font-display text-[1.875rem] font-bold leading-none tracking-[-0.02em] tnum text-ink">{sum}</div>{note && <div className="mt-1.5 text-[0.9375rem] text-muted">{note}</div>}</div>}
      {children && <div className="relative mt-4 px-2">{children}</div>}
    </div>
  )
}
/** one of two, on the green: the one that's on is cream */
export function GreenTabs<T extends string>({ value, items, onChange, className }: { value: T; items: { key: T; label: string }[]; onChange: (k: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn('grid auto-cols-fr grid-flow-col gap-1 rounded-[0.75rem] bg-black/15 p-1', className)}>
      {items.map((x) => <button key={x.key} type="button" role="tab" aria-selected={x.key === value} data-tab={x.key} onClick={() => onChange(x.key)} className={cn('h-9 rounded-[0.5625rem] text-[0.9375rem] font-semibold transition-colors', x.key === value ? 'bg-[#f7f4ed] text-forest-800' : 'text-ink-2 hover:bg-white/10 hover:text-ink')}>{x.label}</button>)}
    </div>
  )
}
export type CrewRow = {
  crew: PersonKey
  /** picked: his name on cream, with a check */ on: boolean
  /** (a few are asked) the one whose PO is beside the list */ shown?: boolean
  sub: string; right?: React.ReactNode; under?: React.ReactNode
  attrs?: Record<string, string>
}
/** who gets it. One: a round mark. A few: a square one. The one picked is on cream, the only light thing on the green */
export function CrewPick({ rows, many, onTap, caption }: { rows: CrewRow[]; many?: boolean; onTap: (c: PersonKey) => void; /** a line over the first of these */ caption?: { before: PersonKey; text: string } }) {
  return (
    <div role={many ? 'group' : 'radiogroup'} aria-label="Who gets it" className="flex flex-col gap-1" data-crew-pick>
      {rows.map((r) => (
        <React.Fragment key={r.crew}>
          {caption?.before === r.crew && <div className="px-3 pb-1 pt-4 text-[0.8125rem] font-medium text-muted" data-crew-caption>{caption.text}</div>}
          <button type="button" role={many ? 'checkbox' : 'radio'} aria-checked={r.on} onClick={() => onTap(r.crew)} data-book-quote={r.crew} {...(r.attrs || {})}
            className={cn('flex w-full items-center gap-3 rounded-[0.875rem] px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60', r.on ? 'on-paper bg-[#f7f4ed] shadow-[0_0.375rem_1.25rem_-0.5rem_rgba(0,0,0,.35)]' : 'hover:bg-white/[.07]')}>
            <span className={cn('inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center transition-colors', many ? 'rounded-[0.375rem]' : 'rounded-full', r.on ? 'bg-forest-600 text-white' : 'border-[1.5px] border-white/40')} aria-hidden data-pick-mark={r.on ? '1' : '0'}>{r.on && <Check className="h-3.5 w-3.5" strokeWidth={3.2} />}</span>
            <Avatar who={r.crew} size={30} />
            <span className="min-w-0 flex-1">
              <span className={cn('block break-words text-[0.9375rem] leading-snug text-ink', r.on ? 'font-semibold' : 'font-medium')}>{PEOPLE[r.crew].name}</span>
              <span className="block text-[0.8125rem] leading-snug text-muted">{many && r.on && r.shown ? 'His PO is open' : r.sub}</span>
              {r.under}
            </span>
            {r.right && <span className="shrink-0 text-right">{r.right}</span>}
          </button>
        </React.Fragment>
      ))}
    </div>
  )
}

/* ---------------- the work, area by area ---------------- */
type L = BulkRow
const CELL = 'h-9 w-full rounded-lg border border-transparent bg-wash px-2 text-right text-[0.9375rem] tnum text-ink outline-none transition-colors hover:bg-wash-2 focus:border-brand-300 focus:bg-white focus:ring-[0.1875rem] focus:ring-brand-50 max-sm:h-11'
const unitOf = (l: IPOLine) => l.qty.replace(/^[\d,.\s]+/, '')
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
/** an area's name the way the estimator wrote it, taken apart: its name, and his measurements small under it */
export function areaName(room: string): { name: string; more: string } {
  if (!room) return { name: 'The work', more: '' }
  const m = /^([^(]*?)\s*\(([^)]*)\)\s*[-–—:]?\s*(.*)$/.exec(room.trim())
  if (m && m[1].trim()) { const up = m[1].trim(); return { name: cap(/[A-Z]{3}/.test(up) && up === up.toUpperCase() ? up.toLowerCase() : up), more: [m[2].trim(), m[3].trim()].filter(Boolean).join(' · ') } }
  const p = roomParts(room)
  return { name: cap(p.name), more: [p.note, p.sizes].filter(Boolean).join(' · ') }
}
export function PoAreas({ lines, changes = [], onChange, prices = true, sold, hot, none, folded, onBulk, total }: {
  lines: L[]; changes?: IPO['changes']; onChange?: (ls: IPOLine[]) => void; prices?: boolean
  /** what the customer pays for a line, beside his pay (the office only) */ sold?: (l: L, i: number) => number | undefined
  /** the lines a change touches */ hot?: number[]
  /** said when there's nothing on it */ none?: string
  /** starts with only the areas and what each comes to */ folded?: boolean
  /** this area's lines changed at once */ onBulk?: (room: string) => void
  total: number
}) {
  const areas = areasOf(lines)
  const [shut, setShut] = React.useState<Record<string, boolean>>(() => (folded ? Object.fromEntries(areas.map((a) => [a.key, true])) : {}))
  const edit = !!onChange
  const set = (i: number, f: (l: IPOLine) => IPOLine) => onChange?.(lines.map((l, k) => (k === i ? f(l) : l)))
  const lit = new Set(hot || [])
  const money = (n: number | undefined) => (n ? fmtMoney(n) : '')
  /* the same columns all the way down: the names over them, each area's own total, each line */
  const G = cn('grid items-center gap-x-3 pl-4 pr-4',
    !prices ? (edit ? 'grid-cols-[minmax(0,1fr)_6.5rem_2rem]' : 'grid-cols-[minmax(0,1fr)_6.5rem]')
      : edit ? (sold ? 'grid-cols-[minmax(0,1fr)_5.5rem_5rem_5.75rem_5.5rem_2rem]' : 'grid-cols-[minmax(0,1fr)_5.75rem_5.25rem_6rem_2rem]')
        : (sold ? 'grid-cols-[minmax(0,1fr)_5.5rem_4.5rem_5.5rem_5.5rem]' : 'grid-cols-[minmax(0,1fr)_6rem_5rem_6rem]'))
  const AREA = cn('grid items-center gap-x-3 pl-4 pr-4', !prices ? (edit ? 'grid-cols-[minmax(0,1fr)_2rem]' : 'grid-cols-[minmax(0,1fr)]')
    : edit ? (sold ? 'grid-cols-[minmax(0,1fr)_5.75rem_5.5rem_2rem] max-sm:grid-cols-[minmax(0,1fr)_auto_2rem]' : 'grid-cols-[minmax(0,1fr)_6rem_2rem] max-sm:grid-cols-[minmax(0,1fr)_auto_2rem]')
      : sold ? 'grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] max-sm:grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_6rem] max-sm:grid-cols-[minmax(0,1fr)_auto]')
  /* a phone: a line's name over its boxes; not being changed, its name and his pay */
  const PHONE = !prices ? '' : edit ? 'max-sm:grid-cols-[1fr_1fr_1.15fr_2rem] max-sm:gap-x-2 max-sm:gap-y-1.5' : 'max-sm:grid-cols-[minmax(0,1fr)_auto]'
  const soldSum = (a: (typeof areas)[number]) => a.lines.reduce((n, x) => n + (sold?.(x.l, x.i) || 0), 0)
  const allSold = sold ? lines.reduce((n, l, i) => n + (sold(l, i) || 0), 0) : 0
  const named = areas.length > 1 || !!areas[0]?.room
  const allShut = areas.length > 0 && areas.every((a) => shut[a.key])
  const say = (l: L) => l.note && <span className="block break-words text-[0.8125rem] leading-snug text-muted">{l.note}</span>
  const addIn = (a?: (typeof areas)[number]) => {
    const at = a ? Math.max(...a.lines.map((x) => x.i)) + 1 : lines.length
    if (a) setShut((m) => ({ ...m, [a.key]: false }))
    onChange?.([...lines.slice(0, at), { item: '', qty: '', amount: 0, ...(a?.room ? { room: a.lines[0].l.room } : {}) }, ...lines.slice(at)])
  }
  return (
    <div data-po-table>
      {lines.length > 0 && (
        <div className={cn(G, 'sticky top-0 z-[6] mb-1 min-h-10 bg-white text-[0.8125rem] font-medium text-muted max-sm:static max-sm:flex')}>
          {named ? <button type="button" onClick={() => setShut(allShut ? {} : Object.fromEntries(areas.map((a) => [a.key, true])))} className="-ml-1 justify-self-start whitespace-nowrap rounded-md px-1 py-1 text-left font-medium text-ink-2 transition hover:text-ink" data-po-fold={allShut ? 'open' : 'shut'}>{areas.length} {areas.length === 1 ? 'area' : 'areas'}{areas.length > 1 && <span className="text-brand-700"> · {allShut ? 'Open all' : 'Close all'}</span>}</button> : <span>Work</span>}
          <span className={cn('text-right max-sm:hidden', edit && 'pr-2')}>Qty</span>
          {prices && <><span className={cn('text-right max-sm:hidden', edit && 'pr-2')}>Rate</span><span className={cn('text-right max-sm:hidden', edit && 'pr-2')}>Pay</span>{sold && <span className="text-right max-sm:hidden">Estimate</span>}</>}
          {edit && <span className="max-sm:hidden" />}
        </div>
      )}
      <div className="flex flex-col gap-3">
        {areas.map((a) => {
          const n = areaName(a.room), closed = !!shut[a.key] && named, warm = a.lines.some((x) => lit.has(x.i))
          return (
            <section key={a.key} className={cn('overflow-hidden rounded-[0.875rem] border bg-white transition-colors', warm ? 'border-forest-300' : 'border-line')} data-po-area={a.room || 'work'}>
              {named && (
                <div className={cn(AREA, 'min-h-12 bg-[#e6eee9] py-2')} data-po-room>
                  <button type="button" onClick={() => setShut((m) => ({ ...m, [a.key]: !m[a.key] }))} aria-expanded={!closed} className="flex min-w-0 items-center gap-2.5 text-left">
                    <ChevronDown className={cn('h-4 w-4 shrink-0 text-forest-600 transition-transform', closed && '-rotate-90')} strokeWidth={2.4} aria-hidden />
                    <span className="min-w-0"><span className="block break-words text-[1rem] font-semibold leading-snug text-forest-800">{n.name}</span>{n.more && <span className="block break-words text-[0.8125rem] leading-snug text-forest-500">{n.more}</span>}</span>
                  </button>
                  {prices && <span className={cn('whitespace-nowrap text-right text-[1rem] font-semibold tnum text-forest-800', edit && 'pr-2')} data-po-area-sum>{fmtMoney(a.sum)}{sold && <span className="block text-[0.8125rem] font-normal text-forest-500 sm:hidden">of {fmtMoney(soldSum(a))}</span>}</span>}
                  {prices && sold && <span className="text-right text-[0.9375rem] tnum text-forest-500 max-sm:hidden" data-po-area-sold>{money(soldSum(a))}</span>}
                  {edit && (
                    <Menu align="end" width={230} trigger={<button type="button" aria-label={`More for ${n.name}`} className="-mr-1.5 inline-flex h-9 w-9 items-center justify-center justify-self-end rounded-lg text-forest-500 transition hover:bg-white/60 hover:text-forest-800" data-po-area-more><MoreHorizontal className="h-4 w-4" /></button>}>
                      <MenuItem icon={<Plus className="h-4 w-4" />} onSelect={() => addIn(a)} data-po-area-add>Add a line here</MenuItem>
                      {onBulk && prices && a.room && <MenuItem icon={<SlidersHorizontal className="h-4 w-4" />} onSelect={() => onBulk(a.lines[0].l.room || '')} data-po-area-bulk>Change this whole area</MenuItem>}
                      <MenuSep />
                      <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete(`Delete ${n.name} from this PO?`, () => onChange!(lines.filter((_, i) => !a.lines.some((x) => x.i === i))), `${a.lines.length} ${a.lines.length === 1 ? 'line' : 'lines'}${prices && a.sum ? `, ${fmtMoney(a.sum)}` : ''}`)} data-po-area-delete>Delete this area</MenuItem>
                    </Menu>
                  )}
                </div>
              )}
              {!closed && a.lines.map(({ l, i }, at) => {
                const s1 = sold?.(l, i)
                return edit ? (
                  <div key={l.k || `${i}|${lines.length}`} className={cn(G, PHONE, 'min-h-12 py-2', at > 0 && 'border-t border-line-2', lit.has(i) && 'bg-[#eff6f1]')} data-po-line={l.itemId || i} data-po-hot={lit.has(i) ? '' : undefined}>
                    <span className={cn('min-w-0', prices && 'max-sm:col-span-full')}>
                      {/* a line typed in here is named here; the estimate's own keep its words */}
                      <textarea rows={1} defaultValue={l.item} placeholder="The work" aria-label="The work" onBlur={(e) => { const v = e.target.value.replace(/\s+/g, ' ').trim(); if (v !== l.item) set(i, (y) => ({ ...y, item: v })) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} className={cn(CELL, '-ml-[0.5625rem] block !h-auto w-[calc(100%+0.5625rem)] resize-none break-words bg-transparent py-0.5 text-left leading-6 [field-sizing:content]', !l.item && 'bg-warn-50')} data-po-work />
                      {say(l)}
                      {!!s1 && <span className="block text-[0.8125rem] text-muted sm:hidden">On the estimate {fmtMoney(s1)}</span>}
                    </span>
                    <input inputMode="decimal" key={`q${l.n}`} defaultValue={l.n ? l.qty || l.n : ''} placeholder={l.qty || 'Qty'} aria-label="How much" onBlur={(e) => { const n1 = num(e.target.value), u = e.target.value.replace(/^[\d,.\s]+/, '').trim() || unitOf(l), q = n1 ? `${n1.toLocaleString('en-US')} ${u}`.trim() : ''; if (n1 !== (l.n || 0) || (n1 && q !== l.qty)) set(i, (y) => ({ ...y, n: n1 || undefined, qty: q, amount: n1 && y.rate ? Math.round(n1 * y.rate) : y.amount })) }} className={cn(CELL, lit.has(i) && 'bg-white')} data-po-qty />
                    {prices && <>
                      <input inputMode="decimal" key={`r${l.rate}`} defaultValue={l.rate ? cents(l.rate) : ''} placeholder="Rate" aria-label="His rate" onBlur={(e) => { const r = num(e.target.value); if (r !== (l.rate || 0)) set(i, (y) => ({ ...y, rate: r || undefined, amount: r && y.n ? Math.round(r * y.n) : y.amount })) }} className={cn(CELL, lit.has(i) && 'bg-white')} data-po-rate />
                      <input inputMode="decimal" key={`a${l.amount}`} defaultValue={l.amount ? fmtMoney(l.amount) : ''} placeholder="Pay" aria-label="His pay" onBlur={(e) => { const p = num(e.target.value); if (p !== l.amount) set(i, (y) => ({ ...y, amount: p, rate: y.n && p ? Math.round((p / y.n) * 100) / 100 : undefined })) }} className={cn(CELL, 'font-medium', !l.amount ? 'bg-warn-50' : lit.has(i) && 'bg-white')} data-po-pay={l.amount ? '' : 'none'} />
                      {sold && <span className="text-right text-[0.9375rem] tnum text-muted max-sm:hidden" data-po-sold>{money(s1)}</span>}
                    </>}
                    <button type="button" aria-label={`Delete ${l.item || 'this line'}`} title="Delete" onClick={() => { const go = () => onChange!(lines.filter((_, k) => k !== i)); if (l.item.trim() || l.amount) askDelete(`Delete “${l.item.trim() || 'this line'}”?`, go, n.name !== 'The work' ? n.name : undefined); else go() }} className={cn('-mr-1.5 inline-flex h-9 w-9 items-center justify-center justify-self-end rounded-lg text-faint transition-colors hover:bg-wash hover:text-ink', prices && 'max-sm:col-start-4 max-sm:row-start-2')} data-po-off><X className="h-4 w-4" /></button>
                  </div>
                ) : (
                  <div key={i} className={cn(G, PHONE, 'min-h-12 py-2.5 text-[0.9375rem]', at > 0 && 'border-t border-line-2')} data-po-line={l.itemId || i}>
                    <span className="min-w-0 break-words text-ink">{l.item}{say(l)}{prices && <span className="block text-[0.8125rem] text-muted sm:hidden">{l.qty}{l.rate ? ` × ${cents(l.rate)}` : ''}</span>}</span>
                    <span className={cn('text-right tnum text-ink-2', prices && 'max-sm:hidden')}>{l.qty}</span>
                    {prices && <>
                      <span className="text-right tnum text-ink-2 max-sm:hidden">{l.rate ? cents(l.rate) : ''}</span>
                      <span className="text-right font-medium tnum text-ink">{fmtMoney(l.amount)}</span>
                      {sold && <span className="text-right tnum text-muted max-sm:hidden" data-po-sold>{money(s1)}</span>}
                    </>}
                  </div>
                )
              })}
            </section>
          )
        })}
        {!lines.length && none && <div className="rounded-[0.875rem] border border-line bg-white px-5 py-6 text-[0.9375rem] text-muted">{none}</div>}
        {changes.length > 0 && (
          <section className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-po-area="changes">
            <div className="flex min-h-12 items-center bg-[#e6eee9] px-4 py-2 text-[1rem] font-semibold text-forest-800">Added after</div>
            {changes.map((c, at) => (
              <div key={c.co} className={cn(G, PHONE, 'min-h-12 py-2.5 text-[0.9375rem]', at > 0 && 'border-t border-line-2')} data-po-change={c.co}>
                <span className="min-w-0 break-words text-ink">{c.text}<span className="block text-[0.8125rem] text-muted">{c.co}{c.status === 'pending' ? ' · waiting for his yes' : ''}</span></span>
                <span className="text-right tnum text-ink-2 max-sm:hidden">{c.qty}</span><span className="max-sm:hidden" />
                <span className={cn('text-right font-medium tnum', c.status === 'pending' ? 'text-muted' : 'text-ink')}>{fmtMoney(c.amount)}</span>
                {sold && <span className="max-sm:hidden" />}
              </div>
            ))}
          </section>
        )}
      </div>
      {edit && <button type="button" onClick={() => addIn()} className="mt-2 inline-flex h-11 items-center gap-2 rounded-lg px-4 text-left text-[0.9375rem] font-semibold text-brand-700 transition-colors hover:bg-wash" data-po-add><Plus className="h-4 w-4" />Add a line</button>}
      {prices && (lines.length > 0 || changes.length > 0) && (
        <div className={cn(AREA, 'mt-3 rounded-[0.875rem] bg-forest-700 py-3.5 text-[1.0625rem] font-semibold text-[#f6f3ec]')}>
          <span className="pl-[1.625rem]">Total</span>
          <span className={cn('text-right tnum', edit && 'pr-2')} data-ipo-total>{fmtMoney(total)}</span>
          {sold && <span className="text-right text-[0.9375rem] font-normal tnum text-forest-200 max-sm:hidden" data-po-sold-total>{money(allSold)}</span>}
          {edit && <span />}
        </div>
      )}
    </div>
  )
}

/* ---------------- many at once ---------------- */
const HOWS: { key: string; how: BulkHow; label: string; sign?: number; unit: '$' | '%' | 'SF' }[] = [
  { key: 'rate', how: 'rate', label: 'Set the rate to', unit: '$' },
  { key: 'down', how: 'percent', label: 'Lower the pay by', sign: -1, unit: '%' },
  { key: 'up', how: 'percent', label: 'Raise the pay by', sign: 1, unit: '%' },
  { key: 'less', how: 'less', label: 'Take off', unit: 'SF' },
  { key: 'lesspct', how: 'lesspct', label: 'Take off a percent', unit: '%' },
]
/** what to change and how much: the lines it touches light up and the new total shows as it's typed. Kept only with its button */
export function BulkBar({ rows, start, onShow, onApply, onClose }: { rows: BulkRow[]; start?: BulkWhat; onShow: (d: BulkDone | null) => void; onApply: (d: BulkDone, how: BulkHow) => void; onClose: () => void }) {
  const groups = bulkGroups(rows)
  const room = start?.startsWith('room:') ? start.slice(5) : ''
  const [what, setWhat] = React.useState<BulkWhat>(start || (groups.some((g) => g.what === 'floors') ? 'floors' : 'all'))
  const [how, setHow] = React.useState('rate')
  const [v, setV] = React.useState('')
  const h = HOWS.find((x) => x.key === how)!
  const here = room ? rows.filter((l) => (l.room || '') === room) : []
  const all = [...(room ? [{ ...bulkGroups(here)[0], what: `room:${room}` as BulkWhat, label: areaName(room).name }] : []), ...groups]
  const g = all.find((x) => x.what === what) || all[0]
  const n = num(v)
  const done = n > 0 ? bulkApply(rows, what, h.how, h.sign ? n * h.sign : n) : null
  const good = !!done && done.hit.length > 0
  const mark = good ? `${what}|${how}|${n}` : ''
  React.useEffect(() => { onShow(good ? done : null) }, [mark, rows]) // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => onShow(null), []) // eslint-disable-line react-hooks/exhaustive-deps
  const diff = done ? done.after - done.before : 0
  const unit = h.unit === 'SF' ? g?.unit || 'SF' : h.unit
  const lines = (k: number) => `${k} ${k === 1 ? 'line' : 'lines'}`
  return (
    <div className="mb-4 rounded-[1rem] border border-forest-200 bg-[#eff5f1] p-4" data-po-bulk>
      <div className="mb-3 flex items-center gap-3">
        <span className="min-w-0 flex-1 text-[1rem] font-semibold text-forest-800">Change many at once</span>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 -mt-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-forest-500 transition hover:bg-white/70 hover:text-forest-800" data-bulk-close><X className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_8rem] gap-2 max-sm:grid-cols-[minmax(0,1fr)_8rem]">
        <span className="min-w-0 max-sm:col-span-2" data-bulk-what={what}>
          <SearchSelect label="What to change" value={what} onChange={(k) => setWhat(k as BulkWhat)} search={all.length > 9} plain width={360} className="w-full"
            options={all.map((x) => ({ key: x.what, label: x.label, hint: [lines(x.lines), x.sf ? `${x.sf.toLocaleString('en-US')} ${x.unit}` : ''].filter(Boolean).join(', ') }))} />
        </span>
        <span className="min-w-0" data-bulk-how={how}><SearchSelect label="How" value={how} onChange={setHow} search={false} plain width={250} className="w-full" options={HOWS.map((x) => ({ key: x.key, label: x.unit === 'SF' ? `Take off ${g?.unit === 'LF' ? 'feet' : 'square feet'}` : x.key === 'lesspct' ? `Take off % of the ${g?.unit === 'LF' ? 'feet' : 'square feet'}` : x.label }))} /></span>
        <label className="flex h-11 items-center gap-1.5 rounded-[0.75rem] border border-line bg-white px-3 focus-within:border-brand-300 focus-within:ring-[0.1875rem] focus-within:ring-brand-50">
          {unit === '$' && <span className="text-[1rem] text-muted">$</span>}
          <input value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && good) onApply(done!, h.how) }} inputMode="decimal" autoFocus aria-label="How much" placeholder="0" className="h-full w-full min-w-0 bg-transparent text-[1rem] font-medium tnum text-ink outline-none placeholder:text-faint" data-bulk-value />
          {unit !== '$' && <span className="shrink-0 text-[0.9375rem] text-muted">{unit}</span>}
        </label>
      </div>
      <div className="mt-3 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-2.5">
        {good ? (
          <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[0.9375rem] text-ink-2 max-sm:basis-full" data-bulk-say>
            <span className="tnum">{fmtMoney(done!.before)}</span><ArrowRight className="h-3.5 w-3.5 self-center text-muted" aria-hidden />
            <span className="font-display text-[1.25rem] font-bold tracking-[-0.01em] tnum text-forest-800" data-bulk-after>{fmtMoney(done!.after)}</span>
            <span className="text-muted">{diff === 0 ? 'the same' : `${fmtMoney(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'}`}{done!.off ? `, ${done!.off.toLocaleString('en-US')} ${done!.unit} off` : ''}</span>
          </span>
        ) : <span className="min-w-0 flex-1 text-[0.9375rem] text-muted max-sm:basis-full">{n > 0 ? 'Nothing here to change that way.' : `${lines(g?.lines || 0)}${g?.sf ? `, ${g.sf.toLocaleString('en-US')} ${g.unit}` : ''}. Type a number to see the new total.`}</span>}
        <Button variant="primary" disabled={!good} onClick={() => onApply(done!, h.how)} className="max-sm:w-full" data-bulk-apply>{good ? `Change ${lines(done!.hit.length)}` : 'Change them'}</Button>
      </div>
    </div>
  )
}

/** a rate typed on a PO, kept as his price: said once, with a way back. One he had a price for already: asked */
export type Kept = { crew: PersonKey; saved: { itemId: string; name: string; rate: number }[]; ask: { itemId: string; name: string; rate: number; was: number }[] }
export function RateKept({ k, onSave, onUndo, onClose }: { k: Kept; onSave: () => void; onUndo: () => void; onClose: () => void }) {
  const he = PEOPLE[k.crew].short, one = k.ask[0] || k.saved[0]
  if (!one) return null
  const asks = k.ask.length > 0
  return (
    <div className="sticky bottom-0 z-[7] mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[0.875rem] border border-forest-200 bg-[#eff5f1] px-4 py-3 text-[0.9375rem] text-ink shadow-[0_0.5rem_1.5rem_-0.75rem_rgba(28,48,40,.35)]" data-rate-kept={asks ? 'ask' : 'saved'}>
      <span className="min-w-0 flex-1 leading-snug max-sm:basis-full">
        {asks ? (k.ask.length === 1 ? <>Use {cents(one.rate)} for {one.name} every time? {he}’s price is {cents((one as Kept['ask'][number]).was)}.</> : <>Use these {k.ask.length} prices for {he} every time?</>)
          : <><Check className="mr-1.5 inline h-4 w-4 align-[-0.1875rem] text-forest-600" strokeWidth={2.8} />{k.saved.length === 1 ? <>Saved. {he} gets {cents(one.rate)} for {one.name} from now on.</> : <>Saved. {k.saved.length} prices for {he}, from now on.</>}</>}
      </span>
      {asks ? <span className="flex gap-2"><Button size="sm" onClick={onClose} data-rate-once>Only this PO</Button><Button size="sm" variant="primary" onClick={onSave} data-rate-save>Yes, save {k.ask.length === 1 ? 'it' : 'them'}</Button></span>
        : <span className="flex items-center gap-1"><button type="button" onClick={onUndo} className="rounded-lg px-2 py-1 font-semibold text-brand-700 hover:underline" data-rate-undo>Undo</button><button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-forest-500 hover:bg-white/70" data-rate-close><X className="h-4 w-4" /></button></span>}
    </div>
  )
}
