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
import type { Store } from '@/tileos/store'
import { Avatar, Button, WIN_TITLE } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuSep, Modal } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { askDelete } from '@/tileos/components/ui/sure'
import { Stone } from '@/tileos/components/ui/stone'
import { NumBox, numIn } from '@/tileos/components/ui/num'
import { noPriceYet } from '@/lib/unpaid'
import { areaParts, byFloor, underFloor, WHOLE } from '@/lib/estheads'
import { memoAll, memoSays, pieces } from '@/lib/memo'
import { inCents, payFor } from '@/lib/poline'
import type { Beside } from './podraft'
import { areasOf, bulkApply, bulkGroups, bulkStart, type BulkDone, type BulkHow, type BulkRow, type BulkWhat } from './pobulk'

const cents = (n: number) => fmtMoney(n, { cents: n % 1 !== 0 })

/* ---------------- the green side ---------------- */
export const PoStone = Stone
/** a computer: the job on top, then what's asked of you there (who gets it), on the green, its stone cut off by the corner */
export function PoSide({ name, sub, under, children, foot }: { name: string; sub?: React.ReactNode; /** what can be tried with its estimate */ under?: React.ReactNode; children?: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <div className="on-green relative flex h-full flex-col overflow-hidden bg-forest-700" data-po-side>
      <PoStone className="-bottom-[12%] -left-24 aspect-[125/131] h-[46%]" />
      <div className="relative shrink-0 px-6 pb-5 pt-7">
        <div className="break-words font-display text-[1.5rem] font-bold leading-[1.15] tracking-[-0.02em] text-ink" data-po-job>{name}</div>
        {sub && <div className="mt-2 text-[0.9375rem] leading-snug text-muted">{sub}</div>}
      </div>
      {(children || under) && <div className="scroll-green relative min-h-0 flex-1 overflow-y-auto px-3 pb-6">{under && <div className="mb-3">{under}</div>}{children}</div>}
      {foot && <div className="relative mt-auto shrink-0 px-6 pb-7 pt-4">{foot}</div>}
    </div>
  )
}
/** a phone (and a narrow window): the same green as the top of the page */
export function PoTop({ name, sub, sum, sumOf, note, under, children }: { name: string; sub?: React.ReactNode; sum?: string; sumOf?: React.ReactNode; note?: React.ReactNode; under?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="on-green relative overflow-hidden bg-forest-700 pb-4 pt-4 lg:hidden" data-po-top>
      <PoStone className="-bottom-24 -right-16 h-64 w-64" />
      <div className="relative px-5 pr-16">
        <div className="break-words font-display text-[1.4375rem] font-bold leading-[1.15] tracking-[-0.02em] text-ink">{name}</div>
        {sub && <div className="mt-1.5 text-[0.9375rem] leading-snug text-muted">{sub}</div>}
      </div>
      {sum && <div className="relative mt-4 px-5">{sumOf && <div className="mb-1.5 text-[0.9375rem] leading-snug text-muted" data-po-sum-of>{sumOf}</div>}<div className="font-display text-[1.875rem] font-bold leading-none tracking-[-0.02em] tnum text-ink">{sum}</div>{note && <div className="mt-1.5 text-[0.9375rem] text-muted">{note}</div>}</div>}
      {under && <div className="relative mt-3 px-2">{under}</div>}
      {children && <div className={cn('relative px-2', under ? 'mt-3' : 'mt-4')}>{children}</div>}
    </div>
  )
}
/* ---------------- the window they're in ---------------- */
export function PoShell({ level, size, onClose, name, sub, under, side, sideFoot, top, sum, sumOf, note, title, pick, tag, line, tools, toolsWide, dots, always, sideWide, pin, pinPhone, footer, children }: {
  level: number; size: 'xl' | 'est'; onClose: () => void; /** more room on the green (boxes to type in) */ sideWide?: boolean
  /** the job, what's under its name, and what can be tried with its estimate */ name: string; sub?: React.ReactNode; under?: React.ReactNode
  /** on the green: a computer's side, a phone's top */ side?: React.ReactNode; sideFoot?: React.ReactNode; top?: React.ReactNode; sum?: string; /** a phone: whose it is, over the amount ("Philip’s pay", "Infinity") */ sumOf?: React.ReactNode; note?: React.ReactNode
  /** over the work: whose it is, where it stands, the small facts, and what can be shown or done with all of it */ title: string; /** (Jan 1) a computer: his name is tapped to give it to someone else */ pick?: { open: boolean; onClick: () => void }; tag?: React.ReactNode; line?: React.ReactNode; tools?: React.ReactNode; /** …on a computer only */ toolsWide?: boolean; /** a phone: its ···, at the end of where it stands */ dots?: React.ReactNode; /** its name on a phone too. 'line': and its one small button beside it, on the same line */ always?: boolean | 'line'; /** at the foot of what scrolls, always in sight */ pin?: React.ReactNode; /** …on a phone only: a computer has it on the green */ pinPhone?: boolean
  /** (none: nothing's next) */ footer?: React.ReactNode; children: React.ReactNode
}) {
  return (
    <Modal level={level} size={size} tall fit inlineClose barClass="on-green !bg-forest-700" barName={name} onClose={onClose} title={`${title} · ${name}`} asideClass={cn('max-lg:hidden', sideWide ? 'w-[22.5rem]' : size === 'xl' ? 'w-[19.5rem]' : 'w-[18rem]')}
      aside={<PoSide name={name} sub={sub} under={under} foot={sideFoot}>{side}</PoSide>}
      header={
        <>
          <PoTop name={name} sub={sub} under={under} sum={sum} sumOf={sumOf} note={note}>{top}</PoTop>
          {/* a phone: his name is on the green already, so only what the green doesn't say */}
          {always ? (
            <div className={cn('flex flex-wrap items-center gap-x-5 gap-y-3 px-7 pb-2 pt-3 max-lg:px-4 max-lg:pb-1 max-lg:pt-5', level === 0 && (always === 'line' ? 'lg:pr-[4.75rem] lg:pt-6' : 'lg:pr-[4.75rem] lg:pt-[1.125rem]'))}><span className={cn(WIN_TITLE, 'min-w-0 flex-1', always !== 'line' && 'max-sm:basis-full')} data-po-who>{title}</span>{tools}</div>
          ) : (
          /* (Dec 30, 18:47, Jacob: "make it a little cleaner, more crispy") his name and where it stands, and what can be done with all of it:
             one line, level with the ✕. The small facts are under them. (Jan 1) A phone the same: where it stands, and its buttons at the
             end of that line */
          <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 px-7 pb-2 pt-[1.5rem] max-lg:gap-x-3 max-lg:gap-y-1.5 max-lg:px-4 max-lg:pb-1 max-lg:pt-3">
            <div className={cn('flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1', !tag && !line && 'max-lg:hidden')}>{pick
                ? <button type="button" onClick={pick.onClick} aria-expanded={pick.open} title="Give it to someone else" className={cn(WIN_TITLE, '-mx-1.5 inline-flex items-center gap-1.5 rounded-lg px-1.5 text-left outline-none transition-colors hover:bg-wash-2 focus-visible:ring-2 focus-visible:ring-brand-100 max-lg:hidden')} data-po-who data-book-change>{title}<ChevronDown className={cn('h-5 w-5 shrink-0 text-muted transition-transform', pick.open && 'rotate-180')} aria-hidden /></button>
                : <span className={cn(WIN_TITLE, 'max-lg:hidden')} data-po-who>{title}</span>}{tag}{!tag && line && <span className="text-[0.9375rem] leading-snug text-muted lg:hidden">{line}</span>}{dots && <span className="ml-auto lg:hidden">{dots}</span>}</div>
            {tools && <span className={cn('flex min-w-0 items-center gap-2', !tag && !line && 'max-lg:w-full', level === 0 && 'lg:mr-[3.25rem]', toolsWide && 'max-lg:hidden')} data-po-tools>{tools}</span>}
            {line && <div className={cn('basis-full break-words text-[0.875rem] leading-snug text-muted max-lg:text-[0.9375rem]', !tag && 'max-lg:hidden')} data-po-line-facts>{line}</div>}
          </div>
          )}
        </>
      }
      bodyClass="px-7 max-lg:px-4" footer={footer} footerClass="px-7 max-lg:px-4"
    >
      {/* (Dec 29, 10:16, Jacob: "it's like scrolling behind it") the room over the first line is part of what scrolls: as a
          padding, the lines showed in it over the pinned names */}
      <div className="flex min-h-full flex-col">
        <div className="h-3 shrink-0 max-lg:h-2.5" aria-hidden />
        {children}
        {pin && <div className={cn('sticky bottom-0 z-[7] mt-auto bg-[linear-gradient(to_top,var(--color-white)_calc(100%-1rem),transparent)] pb-3 pt-5 max-lg:pb-2.5', pinPhone && 'lg:hidden')} data-po-pin>{pin}</div>}
        {(!pin || pinPhone) && <div className={cn('h-6 shrink-0', pin && 'max-lg:hidden')} aria-hidden />}
      </div>
    </Modal>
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
export function CrewPick({ rows, many, onTap }: { rows: CrewRow[]; many?: boolean; onTap: (c: PersonKey) => void }) {
  return (
    <div role={many ? 'group' : 'radiogroup'} aria-label="Who gets it" className="flex flex-col gap-1" data-crew-pick>
      {rows.map((r) => (
        <React.Fragment key={r.crew}>
          <button type="button" role={many ? 'checkbox' : 'radio'} aria-checked={r.on} onClick={() => onTap(r.crew)} data-book-quote={r.crew} {...(r.attrs || {})}
            className={cn('flex w-full items-center gap-3 rounded-[0.875rem] px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60', r.on ? 'on-paper bg-[#f7f4ed] shadow-[0_0.375rem_1.25rem_-0.5rem_rgba(0,0,0,.35)]' : 'hover:bg-white/[.07]')}>
            <span className={cn('inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center transition-colors', many ? 'rounded-[0.375rem]' : 'rounded-full', r.on ? 'bg-forest-600 text-white' : 'border-[1.5px] border-white/40')} aria-hidden data-pick-mark={r.on ? '1' : '0'}>{r.on && <Check className="h-3.5 w-3.5" strokeWidth={3.2} />}</span>
            <span className="on-paper inline-flex shrink-0"><Avatar who={r.crew} size={30} /></span>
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
/* (Dec 30, 18:47, Jacob: "cleaner, more crispy") a number reads like a number: its box is there when its line is pointed at, and when
   it's typed in. A phone: the same number, tapped */
const CELL = 'h-8 w-full rounded-md border border-transparent bg-transparent px-2 text-right text-[0.9375rem] tnum text-ink outline-none transition-colors [@media(hover:hover)]:group-hover/line:bg-wash [@media(hover:hover)]:hover:!bg-wash-2 focus:!border-brand-300 focus:!bg-white focus:ring-[0.1875rem] focus:ring-brand-50 max-sm:h-9'
const unitOf = (l: IPOLine) => l.qty.replace(/^[\d,.\s]+/, '')
/** an area's name the way the estimator wrote it, taken apart: its name, and his measurements small under it */
export const areaName = (room: string, /** the heading it's under says it already */ floor?: string): { name: string; more: string } => { const r = underFloor(room, floor); return r ? areaParts(r) : { name: 'The work', more: '' } }
/** what was typed on a line: how much, his rate, or his pay */
export type Typed = { i: number; what: 'qty' | 'rate' | 'pay' }
/** the columns of an area's name and the total: his pay, what the customer pays, what's under ··· */
const AREA_COLS = (prices: boolean, edit: boolean, est: boolean) => cn('grid items-center gap-x-2 px-4 max-sm:px-3', !prices ? (edit ? 'grid-cols-[minmax(0,1fr)_2rem]' : 'grid-cols-[minmax(0,1fr)]')
  : edit ? (est ? 'grid-cols-[minmax(0,1fr)_6.75rem_5.25rem_1.75rem] max-sm:grid-cols-[minmax(0,1fr)_auto_1.75rem]' : 'grid-cols-[minmax(0,1fr)_6.75rem_1.75rem] max-sm:grid-cols-[minmax(0,1fr)_auto_1.75rem]')
    : est ? 'grid-cols-[minmax(0,1fr)_6.75rem_5.25rem] max-sm:grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_6.75rem] max-sm:grid-cols-[minmax(0,1fr)_auto]')
/** how much of the estimate it comes to, with whoever else is on the job (over: more than it should be) */
export type Share = { pct: number; sold: number; over: boolean; limit: number; /** the others on it: "Leo" */ with?: string; /** with a discount that's only being tried */ tried?: boolean }
/** (Dec 29, 10:34, Jacob: "you should see the total, estimate PO the whole time, so you can see the ratio as you adjust things…
 *  now you have to scroll down to the bottom to see") his total and how much of the estimate that is, in sight the whole time.
 *  (Jan 1, 11:48, Jacob: "a little cleaner. Too much going on. On the edit view") said once: a computer has it big on the green (PayFoot), a
 *  phone, where the green scrolls away, in this bar */
export function PoSum({ total, share, kept, cents: c2 = total % 1 !== 0 }: { total: number; /** its lines show their cents */ cents?: boolean; share?: Share; /** what was just done, right over it */ kept?: React.ReactNode }) {
  return (
    <>
      {kept}
      <div className="flex min-h-12 items-center justify-between gap-x-4 rounded-[0.875rem] bg-forest-700 px-4 py-2 font-semibold text-[#f6f3ec] lg:hidden" data-po-sum>
        <span className="text-[1.125rem] tnum" data-ipo-total>{fmtMoney(total, { cents: c2 })}</span>
        {share && <span className="text-right text-[0.9375rem] font-normal tnum text-forest-200" data-po-share={share.pct}><b className={cn('text-[1.0625rem] font-semibold', share.over ? 'text-[#ffb3a0]' : 'text-[#f6f3ec]')}>{share.pct}%</b> of {fmtMoney(share.sold)}{share.with && `, with ${share.with}`}</span>}
      </div>
    </>
  )
}
/** his pay, big on the green, and how much of the estimate it is */
export function PayFoot({ who, total, share, cents: c2 = total % 1 !== 0 }: { who: string; total: number; share?: Share; cents?: boolean }) {
  return (
    <>
      <div className="text-[0.9375rem] text-muted">{who}’s pay</div>
      <div className="mt-1 font-display text-[2.25rem] font-bold leading-none tracking-[-0.02em] tnum text-ink" data-ipo-pay>{fmtMoney(total, { cents: c2 })}</div>
      {share && <div className={cn('mt-2.5 text-[0.9375rem] leading-snug', share.over ? 'font-semibold text-bad-600' : 'text-muted')} data-ipo-share={share.pct}>{share.pct}% of the {fmtMoney(share.sold)} estimate{share.tried && ', with the discount'}{share.with && `, with ${share.with}`}</div>}
    </>
  )
}
/** (Dec 30, 20:34, Jacob: "marble we pay more, so I do need it to show that detail") words with the stone in them standing out */
export const Said = ({ t }: { t: string }) => <>{pieces(t).map((x, i) => (x.stone ? <b key={i} className="font-semibold text-warn-700" data-stone>{x.t}</b> : x.t))}</>
export function PoAreas({ lines, changes = [], onChange, prices = true, beside, each, hot, locked, none, folded, onBulk, find, was, whole }: {
  /** all of each line's memo, not only what matters in it */ whole?: boolean
  /** (being made) what a line was before it was changed: small, under its name */ was?: (l: L) => string
  lines: L[]; changes?: IPO['changes']; onChange?: (ls: IPOLine[], did?: Typed) => void; prices?: boolean
  /** the customer's price, by area. each: on every line too, and what's on the estimate and not on this PO */ beside?: Beside; each?: boolean
  /** the lines a change touches */ hot?: number[]
  /** a change is being looked at: these are the numbers as they'd be, not to type in */ locked?: boolean
  /** said when there's nothing on it */ none?: string
  /** starts with only the areas and what each comes to */ folded?: boolean
  /** this area's lines changed at once */ onBulk?: (room: string) => void
  /** counted up: go to the first line with no pay */ find?: number
}) {
  const areas = areasOf(lines)
  const [shut, setShut] = React.useState<Record<string, boolean>>(() => (folded ? Object.fromEntries(areas.map((a) => [a.key, true])) : {}))
  const box = React.useRef<HTMLDivElement>(null)
  const edit = !!onChange
  React.useEffect(() => {
    if (!find) return
    /* the ones with no price of his are asked for on top, all at once: there first */
    const ask = box.current?.parentElement?.querySelector<HTMLInputElement>('[data-po-missing-rate]')
    if (ask) { ask.closest('[data-po-missing]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); ask.focus({ preventScroll: true }); return }
    const bare = areas.filter((a) => a.lines.some((x) => noPriceYet(x.l) || !x.l.item.trim())).map((a) => a.key)
    setShut((m) => ({ ...m, ...Object.fromEntries(bare.map((k) => [k, false])) }))
    const t = window.setTimeout(() => { const el = box.current?.querySelector<HTMLInputElement>('[data-po-pay=none]'); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); el?.focus({ preventScroll: true }) }, 60)
    return () => window.clearTimeout(t)
  }, [find]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (i: number, f: (l: IPOLine) => IPOLine, what?: Typed['what']) => { if (!locked) onChange?.(lines.map((l, k) => (k === i ? f(l) : l)), what ? { i, what } : undefined) }
  /* (Dec 31) a price on a line that had no pay: it's paid. A 0 typed in: no pay for it, on purpose */
  const paid = (l: IPOLine): IPOLine => { const { free, ...rest } = l; return l.amount || !free ? rest : l }
  const noPay = (i: number) => { const l = lines[i]; if (!l.free || l.amount) set(i, (y) => ({ ...y, amount: 0, rate: undefined, free: true }), 'pay') }
  const lit = new Set(hot || [])
  const money = (n: number | undefined) => (n ? fmtMoney(n) : '')
  /* (Dec 31) his pay is to the cent: one of them has cents, they all show theirs */
  const c2 = inCents(lines), pay = (n: number) => fmtMoney(n, { cents: c2 })
  /* the estimate's amounts beside his: only when a line or a room of it has one, never an empty column */
  const est = prices && beside && (lines.some((l, i) => !!beside.of(l, i)) || areas.some((a) => !!beside.room(a.room))) ? beside : undefined
  /* the same columns all the way down: the names over them, each area's own total, each line */
  const G = cn('grid items-center gap-x-2 px-4 max-sm:px-3',
    !prices ? (edit ? 'grid-cols-[minmax(0,1fr)_6.5rem_1.75rem]' : 'grid-cols-[minmax(0,1fr)_6.5rem]')
      : edit ? (est ? 'grid-cols-[minmax(0,1fr)_6rem_5rem_6.75rem_5.25rem_1.75rem]' : 'grid-cols-[minmax(0,1fr)_6rem_5rem_6.75rem_1.75rem]')
        : (est ? 'grid-cols-[minmax(0,1fr)_6rem_5rem_6.75rem_5.25rem]' : 'grid-cols-[minmax(0,1fr)_6rem_5rem_6.75rem]'))
  const AREA = AREA_COLS(prices, edit, !!est)
  /* a phone: the work and his pay, and under them how much of it, his rate and the estimate */
  const PHONE = !prices ? '' : edit ? 'max-sm:grid-cols-[auto_auto_minmax(0,1fr)_auto_1.75rem] max-sm:gap-x-0.5 max-sm:gap-y-0' : 'max-sm:grid-cols-[minmax(0,1fr)_auto]'
  const soldIn = (a: (typeof areas)[number]) => (est ? a.lines.reduce((n, x) => n + (est.of(x.l, x.i) || 0), est.room(a.room)) : 0)
  /* the rest of the estimate: what's on it and isn't on this PO (a discount being tried is said by itself) */
  const rest = est ? Math.round(est.all + (est.cut || 0) - areas.reduce((n, a) => n + soldIn(a), 0)) : 0
  const named = areas.length > 1 || !!areas[0]?.room
  const floors = byFloor(areas)
  const allShut = areas.length > 0 && areas.every((a) => shut[a.key])
  /* what the estimate says of a line that matters: marble, a design, a comment. The same work on two lines of a room: what tells them apart */
  const say = (l: L, a: (typeof areas)[number], more?: string) => {
    const t = whole ? memoAll(l.note, l.item) : memoSays(l.note, l.item, a.lines.some((x) => x.l !== l && x.l.item === l.item))
    return t && <span className={cn('min-w-0 break-words text-[0.875rem] leading-snug text-ink-2', more)} data-po-memo><Said t={t} /></span>
  }
  const HEAD = cn('text-right max-sm:hidden', edit && 'pr-2')
  const still = locked ? { readOnly: true, tabIndex: -1 } : {}
  const cell = (more?: string | false, i?: number) => cn(CELL, i != null && lit.has(i) && 'font-semibold text-forest-600', locked && 'pointer-events-none', more)
  const addIn = (a?: (typeof areas)[number]) => {
    const at = a ? Math.max(...a.lines.map((x) => x.i)) + 1 : lines.length
    if (a) setShut((m) => ({ ...m, [a.key]: false }))
    onChange?.([...lines.slice(0, at), { item: '', qty: '', amount: 0, ...(a?.room ? { room: a.lines[0].l.room } : {}), ...(a?.floor ? { floor: a.floor } : {}) }, ...lines.slice(at)])
  }
  return (
    <div data-po-table data-beside={est ? '1' : '0'} ref={box}>
      {lines.length > 0 && (
        <div className={cn(G, 'sticky top-0 z-[6] min-h-9 border-x border-transparent bg-white text-[0.8125rem] font-medium text-muted max-sm:static max-sm:flex max-sm:justify-between')}>
          {named && areas.length > 1 ? <button type="button" onClick={() => setShut(allShut ? {} : Object.fromEntries(areas.map((a) => [a.key, true])))} className="-ml-1 justify-self-start whitespace-nowrap rounded-md px-1 py-1 text-left font-medium text-muted transition hover:text-ink" data-po-fold={allShut ? 'open' : 'shut'}>{allShut ? 'Open all' : 'Close all'}</button> : <span className="max-sm:hidden">Work</span>}
          <span className={HEAD}>Qty</span>
          {prices && <><span className={HEAD}>Rate</span><span className={HEAD}>Pay</span>{est && <span className="text-right max-sm:hidden">Estimate</span>}</>}
          {edit && <span className="max-sm:hidden" />}
        </div>
      )}
      {floors.map((f, at0) => (
        <React.Fragment key={f.floor || '-'}>
        {/* (Dec 29, 17:18, Jacob: "the estimate has first floor, second floor, basement. Try to see if you can display it this way")
            its heading, the way the estimate has it, with what the floor comes to under the same columns */}
        {f.floor && (
          <h3 className={cn(AREA, 'mb-2 mt-0 items-baseline border-x border-transparent font-display text-[1.125rem] font-bold tracking-[-0.01em] text-forest-700', at0 > 0 ? 'mt-6' : 'mt-2')} data-po-floor={f.floor}>
            <span className="min-w-0 break-words">{f.floor}</span>
            {prices && <span className={cn('whitespace-nowrap text-right text-[1rem] tnum tracking-normal', edit && 'pr-2')} data-po-floor-sum>{pay(f.areas.reduce((n, a) => n + a.sum, 0))}</span>}
            {est && <span className="text-right text-[0.9375rem] font-normal tnum tracking-normal text-forest-500 max-sm:hidden">{money(f.areas.reduce((n, a) => n + soldIn(a), 0))}</span>}
          </h3>
        )}
        {/* (Dec 30, 18:47, Jacob: "cleaner, more crispy") one sheet, hairlines, an area's name on a light band: never a card of its own */}
        <div className={cn('overflow-hidden rounded-[0.75rem] border border-line bg-pure', at0 > 0 && !f.floor && 'mt-4')}>
        {f.areas.map((a, at1) => {
          const n = areaName(a.room, f.floor), closed = !!shut[a.key] && named, bare = a.lines.filter((x) => noPriceYet(x.l)).length
          const more = [n.more, a.lines.find((x) => x.l.about)?.l.about, closed ? `${a.lines.length}\u00a0${a.lines.length === 1 ? 'line' : 'lines'}` : '', closed && prices && bare ? `${bare} with no price` : ''].filter(Boolean).join('\u00a0· ')
          return (
            <section key={a.key} className={cn(at1 > 0 && 'border-t border-line')} data-po-area={a.room || 'work'}>
              {/* (what's for the whole job: its heading says it, no band under it) */}
              {named && !(f.floor === WHOLE && f.areas.length === 1) && (
                <div className={cn(AREA, 'group/band min-h-10 bg-[#ebf2ed] py-1.5')} data-po-room>
                  <button type="button" onClick={() => setShut((m) => ({ ...m, [a.key]: !m[a.key] }))} aria-expanded={!closed} className="-ml-1 flex min-w-0 items-center gap-1.5 rounded-md pl-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-forest-300">
                    <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-forest-500 transition-transform', closed && '-rotate-90')} strokeWidth={2.6} aria-hidden />
                    <span className="min-w-0 break-words leading-snug"><span className="text-[0.9375rem] font-semibold text-forest-800" data-po-room-name>{n.name}</span>{more && <span className="ml-2 text-[0.8125rem] text-forest-500 max-sm:ml-0 max-sm:block" data-po-room-more><Said t={more} /></span>}</span>
                  </button>
                  {prices && <span className={cn('whitespace-nowrap text-right text-[0.9375rem] font-semibold tnum text-forest-800', edit && 'pr-2')} data-po-area-sum>{pay(a.sum)}{est && !!soldIn(a) && <span className="block text-[0.8125rem] font-normal text-forest-500 sm:hidden">of {fmtMoney(soldIn(a))}</span>}</span>}
                  {est && <span className="text-right text-[0.9375rem] tnum text-forest-500 max-sm:hidden" data-po-area-sold>{money(soldIn(a))}</span>}
                  {edit && (locked ? <span /> : (
                    <Menu align="end" width={230} trigger={<button type="button" aria-label={`More for ${n.name}`} className="-mr-1.5 inline-flex h-8 w-8 items-center justify-center justify-self-end rounded-md text-forest-500 outline-none transition hover:bg-white/70 hover:text-forest-800 focus-visible:ring-2 focus-visible:ring-forest-300 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover/band:opacity-100 [@media(hover:hover)]:data-[state=open]:opacity-100" data-po-area-more><MoreHorizontal className="h-4 w-4" /></button>}>
                      <MenuItem icon={<Plus className="h-4 w-4" />} onSelect={() => addIn(a)} data-po-area-add>Add a line here</MenuItem>
                      {onBulk && prices && a.room && <MenuItem icon={<SlidersHorizontal className="h-4 w-4" />} onSelect={() => onBulk(a.lines[0].l.room || '')} data-po-area-bulk>Change this whole area</MenuItem>}
                      <MenuSep />
                      <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete(`Delete ${n.name} from this PO?`, () => onChange!(lines.filter((_, i) => !a.lines.some((x) => x.i === i))), `${a.lines.length} ${a.lines.length === 1 ? 'line' : 'lines'}${prices && a.sum ? `, ${fmtMoney(a.sum)}` : ''}`)} data-po-area-delete>Delete this area</MenuItem>
                    </Menu>
                  ))}
                </div>
              )}
              {!closed && a.lines.map(({ l, i }, at) => {
                const s1 = each ? est?.of(l, i) : undefined, m1 = edit && say(l, a, 'max-sm:-mt-0.5 max-sm:block max-sm:pb-1')
                return edit ? (
                  <div key={l.k || `${i}|${lines.length}`} className={cn(G, PHONE, 'group/line min-h-10 py-[0.1875rem] transition-colors max-sm:py-1.5', at > 0 && 'border-t border-line-2', lit.has(i) && 'bg-[#f1f7f3]')} data-po-line={l.itemId || i} data-po-hot={lit.has(i) ? '' : undefined}>
                    <span className={cn('min-w-0 sm:flex sm:flex-wrap sm:items-center sm:gap-x-2.5', prices && 'max-sm:[grid-area:1/1/2/4]')}>
                      {/* a line typed in here is named here; the estimate's own keep its words */}
                      <textarea rows={1} defaultValue={l.item} placeholder="The work" aria-label="The work" {...still} onBlur={(e) => { const v = e.target.value.replace(/\s+/g, ' ').trim(); if (v !== l.item) set(i, (y) => ({ ...y, item: v })) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} className={cn(CELL, '-ml-[0.5625rem] block !h-auto w-[calc(100%+0.5625rem)] resize-none break-words py-1 text-left leading-[1.375rem] [field-sizing:content] [@media(hover:hover)]:group-hover/line:bg-transparent', !!m1 && 'sm:supports-[field-sizing:content]:w-auto sm:supports-[field-sizing:content]:max-w-full', !l.item && '!bg-warn-50', locked && 'pointer-events-none')} data-po-work />
                      {m1}
                      {was?.(l) && <span className="block w-full pb-0.5 text-[0.8125rem] leading-snug tnum text-forest-500" data-po-was>{was(l)}</span>}
                    </span>
                    <NumBox words text={l.n ? l.qty || String(l.n) : ''} placeholder={l.qty || 'Qty'} aria-label="How much" {...still} onDone={(n1, t) => { const u = t.replace(/^[\d,.\s]+/, '').trim() || unitOf(l), q = n1 ? `${n1.toLocaleString('en-US')} ${u}`.trim() : ''; if (n1 !== (l.n || 0) || (n1 && q !== l.qty)) set(i, (y) => ({ ...y, n: n1 || undefined, qty: q, amount: n1 && y.rate ? payFor(n1, y.rate) : y.amount }), 'qty') }} className={cell(prices && 'max-sm:-ml-2 max-sm:w-[5.5rem] max-sm:text-left max-sm:[grid-area:2/1/3/2]', i)} data-po-qty />
                    {prices && <>
                      <span className="flex items-center sm:contents max-sm:[grid-area:2/2/3/3]"><span className={cn('text-[0.875rem] text-faint sm:hidden', l.free && !l.rate && 'invisible')} aria-hidden>×</span>
                        <NumBox text={l.rate ? cents(l.rate) : ''} placeholder={l.free ? '' : 'Rate'} aria-label="His rate" {...still} onDone={(r0, t) => { const r = Math.round(r0 * 100) / 100; if (!r && t) return noPay(i); if (r !== (l.rate || 0)) set(i, (y) => paid({ ...y, rate: r || undefined, amount: r && y.n ? payFor(y.n, r) : y.amount }), 'rate') }} className={cell('max-sm:w-[4.5rem] max-sm:text-left', i)} data-po-rate />
                      </span>
                      <NumBox text={l.amount ? pay(l.amount) : ''} placeholder={l.free ? 'No pay' : 'Pay'} aria-label="His pay" {...still} onDone={(p, t) => { if (!p && t) return noPay(i); if (p !== l.amount || l.free) set(i, (y) => paid({ ...y, amount: p, rate: y.n && p ? Math.round((p / y.n) * 100) / 100 : undefined, free: undefined }), 'pay') }} className={cell(cn('font-medium max-sm:w-[6.75rem] max-sm:self-start max-sm:[grid-area:1/4/2/5]', noPriceYet(l) && '!bg-warn-50', l.free && !l.amount && 'font-normal placeholder:text-muted'), l.amount ? i : undefined)} data-po-pay={l.amount ? '' : l.free ? 'free' : 'none'} />
                      {est && <span className="text-right text-[0.9375rem] tnum text-muted max-sm:hidden" data-po-sold>{money(s1)}</span>}
                      {!!s1 && <span className="self-center justify-self-end pr-2 text-[0.8125rem] tnum text-muted sm:hidden [grid-area:2/3/3/5]">of {fmtMoney(s1)}</span>}
                    </>}
                    {locked ? <span className={cn(prices && 'max-sm:[grid-area:1/5/3/6]')} /> : <button type="button" aria-label={`Delete ${l.item || 'this line'}`} title="Delete" onClick={() => { const go = () => onChange!(lines.filter((_, k) => k !== i)); if (l.item.trim() || l.amount) askDelete(`Delete ${l.item.trim() || 'this line'}?`, go, [n.name !== 'The work' ? n.name : '', l.amount && prices ? fmtMoney(l.amount) : l.qty].filter(Boolean).join(', ')); else go() }} className={cn('-mr-1.5 inline-flex h-8 w-8 items-center justify-center justify-self-end rounded-md text-faint outline-none transition hover:bg-wash hover:text-ink focus-visible:ring-2 focus-visible:ring-brand-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-hover/line:opacity-100', prices && 'max-sm:self-center max-sm:[grid-area:1/5/3/6]')} data-po-off><X className="h-4 w-4" /></button>}
                  </div>
                ) : (
                  <div key={i} className={cn(G, PHONE, 'min-h-10 py-2 text-[0.9375rem] leading-snug', at > 0 && 'border-t border-line-2')} data-po-line={l.itemId || i}>
                    <span className="min-w-0 break-words text-ink">{l.item}{say(l, a, 'sm:ml-2.5 max-sm:block')}{prices && <span className="block text-[0.8125rem] text-muted sm:hidden">{l.qty}{l.rate ? ` × ${cents(l.rate)}` : ''}</span>}{was?.(l) && <span className="block text-[0.8125rem] leading-snug tnum text-forest-500" data-po-was>{was(l)}</span>}</span>
                    <span className={cn('text-right tnum text-ink-2', prices && 'max-sm:hidden')}>{l.qty}</span>
                    {prices && <>
                      <span className="text-right tnum text-ink-2 max-sm:hidden">{l.rate ? cents(l.rate) : ''}</span>
                      <span className={cn('text-right tnum', l.free && !l.amount ? 'text-muted' : 'font-medium text-ink')}>{l.free && !l.amount ? 'No pay' : pay(l.amount)}{!!s1 && <span className="block text-[0.8125rem] font-normal text-muted sm:hidden">of {fmtMoney(s1)}</span>}</span>
                      {est && <span className="text-right tnum text-muted max-sm:hidden" data-po-sold>{money(s1)}</span>}
                    </>}
                  </div>
                )
              })}
            </section>
          )
        })}
        </div>
        </React.Fragment>
      ))}
      {!lines.length && none && <div className="rounded-[0.75rem] border border-line bg-pure px-5 py-6 text-[0.9375rem] text-muted">{none}</div>}
      {changes.length > 0 && (
        <section className="mt-4 overflow-hidden rounded-[0.75rem] border border-line bg-pure" data-po-area="changes">
          <div className="flex min-h-10 items-center bg-[#ebf2ed] px-4 py-1.5 text-[0.9375rem] font-semibold text-forest-800 max-sm:px-3">Added after</div>
          {changes.map((c, at) => (
            <div key={c.co} className={cn(G, 'min-h-10 py-2 text-[0.9375rem] leading-snug max-sm:grid-cols-[minmax(0,1fr)_auto]', at > 0 && 'border-t border-line-2')} data-po-change={c.co}>
              <span className="min-w-0 break-words text-ink">{c.text}<span className="block text-[0.8125rem] text-muted">{c.co}{c.status === 'pending' ? ' · waiting for his yes' : ''}</span></span>
              <span className="text-right tnum text-ink-2 max-sm:hidden">{c.qty}</span><span className="max-sm:hidden" />
              <span className={cn('text-right font-medium tnum', c.status === 'pending' ? 'text-muted' : 'text-ink')}>{fmtMoney(c.amount)}</span>
              {est && <span className="max-sm:hidden" />}{edit && <span className="max-sm:hidden" />}
            </div>
          ))}
        </section>
      )}
      <div className="flex flex-wrap items-center">
        {edit && !locked && <button type="button" onClick={() => addIn()} className="mt-1 inline-flex h-10 items-center gap-2 rounded-lg px-4 text-left text-[0.9375rem] font-semibold text-brand-700 transition-colors hover:bg-wash max-sm:px-3" data-po-add><Plus className="h-4 w-4" />Add a line</button>}
      </div>
      {est && lines.length > 0 && ([[!!each && Math.abs(rest) >= 1, 'On the estimate, not on this PO', rest, 'data-po-rest'], [!!est.cut, 'The discount you’re trying', -(est.cut || 0), 'data-po-cut']] as [boolean, string, number, string][]).map(([on, words, n, mark]) => on && (
        <div key={mark} className={cn(AREA, 'min-h-9 border-x border-transparent text-[0.9375rem] text-muted max-sm:hidden')} {...{ [mark]: '' }}>
          <span>{words}</span><span /><span className="text-right tnum">{n < 0 ? `-${fmtMoney(-n)}` : fmtMoney(n)}</span>{edit && <span />}
        </div>
      ))}
    </div>
  )
}

/* ---------------- the prices he hasn't got ---------------- */
/** (Dec 28, 19:19, Jacob: "The rates and stuff, once I put it in, it should be saved, right?… certain things didn't have a
 *  price") each kind of work he has no price for, once: typed here, it's his from then on, and every line of it has it */
export function MissingPrices({ who, rows, items, onSave, onFree }: { who: string; rows: BulkRow[]; items: Store['items']; onSave: (itemId: string, name: string, rate: number) => void; /** (Dec 31) we don't pay for it: on every PO, with no pay */ onFree: (itemId: string, name: string) => void }) {
  const kinds = new Map<string, { itemId: string; name: string; n: number; lines: number; unit: string }>()
  rows.forEach((l) => {
    if (!l.itemId || l.amount || l.rate || l.free || !l.n) return
    const k = kinds.get(l.itemId) || { itemId: l.itemId, name: items.find((i) => i.id === l.itemId)?.name || l.item, n: 0, lines: 0, unit: unitOf(l) }
    kinds.set(l.itemId, { ...k, n: Math.round((k.n + l.n) * 100) / 100, lines: k.lines + 1 })
  })
  const list = Array.from(kinds.values())
  const box = React.useRef<HTMLDivElement>(null)
  if (!list.length) return null
  return (
    <div ref={box} className="mb-4 rounded-[1rem] border border-warn-100 bg-warn-50 px-4 py-3.5" data-po-missing={list.length}>
      <div className="text-[1rem] font-semibold leading-snug text-ink">{who} has no price for {list.length === 1 ? 'this' : `these ${list.length}`}</div>
      <div className="mt-1.5">
        {list.map((k) => (
          <form key={k.itemId} onSubmit={(e) => { e.preventDefault(); (e.currentTarget.querySelector('input') as HTMLInputElement | null)?.blur() }} className="flex min-h-[3.25rem] items-center gap-3 border-t border-warn-100 py-1.5 first:border-t-0" data-po-missing-item={k.itemId}>
            <span className="min-w-0 flex-1 break-words text-[0.9375rem] leading-snug text-ink">{k.name}<span className="block text-[0.8125rem] text-muted">{k.n.toLocaleString('en-US')}{k.unit ? ` ${k.unit}` : ''}{k.lines > 1 ? ` in ${k.lines} areas` : ''}<button type="button" onClick={() => onFree(k.itemId, k.name)} className="-my-2 ml-1 px-2.5 py-2 text-[0.9375rem] font-semibold text-brand-700 sm:hidden" data-po-missing-free>No pay</button></span></span>
            <button type="button" onClick={() => onFree(k.itemId, k.name)} className="h-10 shrink-0 rounded-[0.625rem] px-2.5 text-[0.9375rem] font-semibold text-brand-700 outline-none transition-colors hover:bg-white/70 focus-visible:ring-2 focus-visible:ring-brand-100 max-sm:hidden" data-po-missing-free>No pay</button>
            <label className="flex h-10 w-[8.25rem] shrink-0 items-center gap-1 rounded-[0.625rem] border border-[#e6d7b6] bg-pure px-2.5 focus-within:border-brand-300 focus-within:ring-[0.1875rem] focus-within:ring-brand-50 max-sm:h-11">
              <span className="text-[0.9375rem] text-muted">$</span>
              <NumBox text="" aria-label={`${who}’s price for ${k.name}`} placeholder="0" onDone={(n, t) => { const r = Math.round(n * 100) / 100; if (r > 0) onSave(k.itemId, k.name, r); else if (t) onFree(k.itemId, k.name) }} className="h-full w-full min-w-0 bg-transparent text-right text-[0.9375rem] font-medium tnum text-ink outline-none placeholder:text-faint" data-po-missing-rate />
              <span className="shrink-0 text-[0.8125rem] text-muted">{/^(SF|LF|SY)$/i.test(k.unit) ? `/ ${k.unit}` : 'each'}</span>
            </label>
          </form>
        ))}
      </div>
    </div>
  )
}

/* ---------------- many at once ---------------- */
const HOWS: { key: string; how: BulkHow; label: string; sign?: number; unit: '$' | '%' }[] = [
  { key: 'rate', how: 'rate', label: 'Set the rate to', unit: '$' },
  { key: 'down', how: 'percent', label: 'Lower the pay by', sign: -1, unit: '%' },
  { key: 'up', how: 'percent', label: 'Raise the pay by', sign: 1, unit: '%' },
  { key: 'less', how: 'less', label: 'Lower the square feet by', unit: '%' },
]
/** what to change and how much: the lines it touches light up and the new total shows as it's typed. Kept only with its button */
export function BulkBar({ rows, start, onShow, onApply, onClose }: { rows: BulkRow[]; start?: BulkWhat; onShow: (d: BulkDone | null) => void; onApply: (d: BulkDone, how: BulkHow) => void; onClose: () => void }) {
  const groups = bulkGroups(rows)
  const room = start?.startsWith('room:') ? start.slice(5) : ''
  const [what, setWhat] = React.useState<BulkWhat>(() => bulkStart(groups, start))
  const [how, setHow] = React.useState('rate')
  const [v, setV] = React.useState('')
  const h = HOWS.find((x) => x.key === how)!
  const here = room ? rows.filter((l) => (l.room || '') === room) : []
  const all = [...(room ? [{ ...bulkGroups(here)[0], what: `room:${room}` as BulkWhat, label: areaName(room).name }] : []), ...groups]
  const g = all.find((x) => x.what === what) || all[0]
  const n = numIn(v)
  const done = n > 0 ? bulkApply(rows, what, h.how, h.sign ? n * h.sign : n) : null
  const good = !!done && done.hit.length > 0
  /* what it'd be, shown in the lines: again when the number changes, or the lines under it do */
  const mark = good ? `${what}|${how}|${n}|${rows.map((l) => `${l.n || 0},${l.rate || 0},${l.amount}`).join(';')}` : ''
  React.useEffect(() => { onShow(good ? done : null) }, [mark]) // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => () => onShow(null), []) // eslint-disable-line react-hooks/exhaustive-deps
  const diff = done ? done.after - done.before : 0
  const lines = (k: number) => `${k} ${k === 1 ? 'line' : 'lines'}`
  return (
    <div className="mb-4 rounded-[1rem] border border-forest-200 bg-[#eff5f1] p-4" data-po-bulk>
      <div className="mb-3 flex items-center gap-3">
        <span className="min-w-0 flex-1 text-[1rem] font-semibold text-forest-800">Bulk edit</span>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 -mt-1 inline-flex h-9 w-9 items-center justify-center rounded-lg text-forest-500 transition hover:bg-white/70 hover:text-forest-800" data-bulk-close><X className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1.1fr)_8rem] gap-2 max-sm:grid-cols-[minmax(0,1fr)_5.75rem]">
        <span className="min-w-0 max-sm:col-span-2" data-bulk-what={what}>
          <SearchSelect label="What to change" value={what} onChange={(k) => setWhat(k as BulkWhat)} search={all.length > 9} plain width={360} className="w-full"
            options={all.map((x) => ({ key: x.what, label: x.label, under: x.under, hint: [x.only, lines(x.lines), x.sf ? `${x.sf.toLocaleString('en-US')} ${x.unit}` : ''].filter(Boolean).join(', ') }))} />
        </span>
        <span className="min-w-0" data-bulk-how={how}><SearchSelect label="How" value={how} onChange={setHow} search={false} plain width={250} className="w-full max-sm:text-[0.9375rem] max-sm:leading-[1.2]" options={HOWS.map((x) => ({ key: x.key, label: x.key === 'less' && g?.unit === 'LF' ? 'Lower the feet by' : x.label }))} /></span>
        <label className="flex h-10 items-center gap-1.5 rounded-[0.625rem] border border-line bg-white px-3 max-sm:h-12 max-sm:rounded-xl max-sm:px-3.5 focus-within:border-brand-300 focus-within:ring-[0.1875rem] focus-within:ring-brand-50">
          {h.unit === '$' && <span className="text-[1rem] text-muted">$</span>}
          <NumBox stay text={v} onType={(_n, t) => setV(t)} onKeyDown={(e) => { if (e.key === 'Enter' && good) onApply(done!, h.how) }} autoFocus aria-label="How much" placeholder="0" className="h-full w-full min-w-0 bg-transparent text-[1rem] font-medium tnum text-ink outline-none placeholder:text-faint" data-bulk-value />
          {h.unit === '%' && <span className="shrink-0 text-[0.9375rem] text-muted">%</span>}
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

/** what was just done on the lines, at the foot of them: many changed at once (with a way back); the prices that are his from now on
 *  (or only on this PO); and one that's asked about, because it isn't what the rest of that work is paid */
export type Kept = { crew: PersonKey; /** typed over the lines, for work he had no price for: there's nothing to keep it to */ fresh?: boolean; /** many at once: what it did */ did?: string; saved: { itemId: string; name: string; /** 0: no pay */ rate: number }[]; ask: { itemId: string; name: string; rate: number; /** 0: it had no pay (or no price) */ was: number }[] }
export function KeptBar({ k, onSave, onUndo, onOnce, onClose }: { k: Kept; onSave: () => void; /** what was done, taken back */ onUndo?: () => void; onOnce: () => void; onClose: () => void }) {
  const he = PEOPLE[k.crew].short, a = k.ask[0], v = k.saved[0], n = k.saved.length
  if (!k.did && !a && !v) return null
  const LINK = 'shrink-0 rounded-lg px-1.5 py-1 font-semibold text-brand-700 hover:underline'
  const SHUT = <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-forest-500 hover:bg-white/70" data-rate-close><X className="h-4 w-4" /></button>
  const said = k.saved.slice(0, 3).map((x) => `${x.name} ${x.rate ? cents(x.rate) : 'no pay'}`).join(', ')
  return (
    <div className="mb-2 rounded-[0.875rem] border border-forest-200 bg-[#eff5f1] px-4 py-3 text-[0.9375rem] leading-snug text-ink shadow-[0_0.625rem_1.75rem_-0.75rem_rgba(28,48,40,.4)]" data-rate-kept={a ? 'ask' : v ? 'saved' : 'did'}>
      {k.did && (
        <div className="flex items-center gap-3">
          <Check className="h-4 w-4 shrink-0 text-forest-600" strokeWidth={2.8} aria-hidden />
          <span className="min-w-0 flex-1">{k.did}</span>
          {onUndo && <button type="button" onClick={onUndo} className={LINK} data-rate-undo>Undo</button>}
          {!a && SHUT}
        </div>
      )}
      {v && (
        <div className={cn('flex items-center gap-3', k.did && 'mt-2.5 border-t border-forest-200 pt-2.5')} data-rate-saved={n}>
          <Check className={cn('h-4 w-4 shrink-0 text-forest-600', k.did && 'invisible')} strokeWidth={2.8} aria-hidden />
          <span className="min-w-0 flex-1">{n > 1 ? `${he}’s prices from now on: ${said}${n > 3 ? `, and ${n - 3} more` : ''}.` : v.rate ? `Saved. ${he} gets ${cents(v.rate)} for ${v.name} from now on.` : `Saved. No pay for ${v.name} from now on.`}</span>
          <button type="button" onClick={k.fresh && onUndo ? onUndo : onOnce} className={LINK} {...(k.fresh ? { 'data-rate-undo': '' } : { 'data-rate-only': '' })}>{k.fresh ? 'Undo' : 'Only this PO'}</button>
          {!a && !k.did && SHUT}
        </div>
      )}
      {a && (
        <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-2', (k.did || v) && 'mt-2.5 border-t border-forest-200 pt-2.5')}>
          <span className="min-w-0 flex-1 max-sm:basis-full" data-rate-ask>{k.ask.length > 1 ? <>Are these {k.ask.length} {he}’s new prices?</> : !a.rate ? <>No pay for {a.name} on every PO?</> : <>Is {cents(a.rate)} for {a.name} {he}’s new price? It was {a.was ? cents(a.was) : 'no pay'}.</>}</span>
          <span className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1"><Button onClick={onClose} data-rate-once>Only this PO</Button><Button variant="primary" onClick={onSave} data-rate-save>Yes, from now on</Button></span>
        </div>
      )}
    </div>
  )
}
