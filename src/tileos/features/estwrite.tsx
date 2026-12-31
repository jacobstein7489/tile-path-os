/* (Dec 25, 15:54, Jacob: "start creating estimates in Tile OS, send it from QuickBooks for now, and edit or revise it
 * here") One window to write an estimate in, new or already in QuickBooks: the same green window it's read in, with every
 * word and number open to change. A room comes with the work it usually has, at the last price; only the sizes are typed
 * in ("12x8" is 96). Save puts it in QuickBooks, line by line, the way it's written there; Send does too, shows the PDF
 * they get, and QuickBooks emails it. What's written is kept as it's typed: closed halfway, it opens where it was left */
import * as React from 'react'
import { Plus, X, MoreHorizontal, ArrowUp, ArrowDown, Check, Copy, Trash2, ExternalLink, RotateCcw, Building2, Ruler, UserRound, FileText } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { Button, TextInput } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuSep } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { askDelete } from '@/tileos/components/ui/sure'
import { cn } from '@/tileos/lib/utils'
import { NOW, TODAY } from '@/tileos/lib/today'
import { showPop } from '@/tileos/lib/pop'
import { fmtMoney, PRICING_STAGES } from '@/tileos/data/model'
import { curRev, bucketOf, openNotes, type Estimate } from '@/tileos/data/estimates'
import type { QbEst } from '@/lib/quickbooks'
import { headText, keyFor, priced, type OpenEst, type WriteLine } from '@/lib/estlines'
import { customerOf } from './qbwho'
import { EstShell } from './estlook'
import { EstTag, qbDay, qbLink, qbName, qbWhat, calm, type TagCat } from './qbestlist'
import { qbEstimatesCached, qbEstimatesAll, qbEstimatePut } from './qbscope'
import { qbLive, qbWords, estimateTo, mailEst, ccEst } from './qbsync'
import { useSales, loadSales, placesOf } from './reportsales'
import { fromOwn, toOwn, sectionsOf, headLine, workLine, sumLine, newKey, usualOf, lineFrom, findWork, priceOf, roomKey, measured, sizeOf, blocksOf, FLOOR_NAMES, floorName, nextFloor, noEmptyFloors, withCut, type FloorBlock, type WLine, type Hit, type Usual } from './estlist'
import { loadQbPrices } from './qbprices'
import { estHandOff, companyAreas } from './estflow'
import { estChanged } from './qbnews'
import { estInQb, estSend } from './flows2'
import { stepAfter, peopleOn, namesOf, turnOn } from './estpeople'
import { PdfPages } from './docview'
import type { Cut } from './trycut'
import { PayLine, useEstPay } from './estpay'
import { isHeading, WHOLE } from '@/lib/estheads'

const NEXT = 'max-sm:grow-[999]'
/* (Dec 30, 18:55, Jacob: "make the estimate nice also") written on the same sheet it's read on, and the same way as its PO: a number reads
   like a number, its box is there when its line is pointed at and while it's typed in. A phone: how many × the price, tapped to change */
const BOX = 'w-full rounded-lg border border-transparent bg-transparent text-[0.9375rem] text-ink outline-none transition-colors placeholder:text-faint [@media(hover:hover)]:hover:bg-wash focus:!border-brand-300 focus:!bg-white focus:ring-[0.1875rem] focus:ring-brand-50'
const NUM = cn(BOX, 'h-9 px-2 text-right tnum [@media(hover:hover)]:group-hover/line:bg-wash [@media(hover:hover)]:hover:!bg-wash-2')
const GRID = 'grid grid-cols-[minmax(0,1fr)_6rem_5.75rem_6rem_1.75rem] items-start gap-x-1.5 px-4 max-sm:grid-cols-[5.5rem_auto_4.75rem_minmax(0,1fr)_1.75rem] max-sm:gap-x-0.5 max-sm:px-3'
const ICON_BTN = 'inline-flex h-9 w-7 items-center justify-center rounded-lg text-faint outline-none transition-colors hover:bg-wash hover:text-ink focus-visible:bg-wash'
/* a floor's rooms, one sheet. (Its corners are the first and the last thing's own: what's found as he types hangs over the edge of it) */
const SHEET = 'rounded-[0.75rem] border border-line bg-pure [&>:first-child>:first-child]:rounded-t-[0.6875rem] [&>:last-child>:last-child]:rounded-b-[0.6875rem]'
const QUIET = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg text-[0.875rem] font-medium text-brand-700 transition-colors hover:text-brand-800'
const cash = (n: number) => `${n < 0 ? '-' : ''}${fmtMoney(Math.abs(n), { cents: Math.abs(n * 100 - Math.round(n) * 100) >= 0.5 })}`
const EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/

/* ---------------- one box at a time ---------------- */
/** a box as tall as its words: none of them cut off */
const Grow = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }>(function Grow({ value, ...rest }, out) {
  const ref = React.useRef<HTMLTextAreaElement>(null)
  React.useImperativeHandle(out, () => ref.current!)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px` }
    fit()
    /* the screen turned, or its fonts came in */
    let w = el.clientWidth
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; fit() } })
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [value])
  return <textarea ref={ref} rows={1} value={value} {...rest} />
})
/** how many, or the price: typed the way it's measured, and it counts as it's typed */
function Num({ value, onChange, money, ask, unit, by, label, onEnter, cell }: { value?: number; onChange: (n: number | undefined) => void; money?: boolean; ask?: boolean; unit?: string; /** a size: one times the other */ by?: boolean; label: string; onEnter: () => void; cell: string }) {
  const [t, setT] = React.useState<string | null>(null)
  /* what's there is picked the moment it's touched, so the next key takes its place (never a moment later: a fast one was
     lost). The tap itself puts the cursor down after that: picked again when it lifts */
  const ref = React.useRef<HTMLInputElement>(null)
  const down = React.useRef(false)
  const all = () => { const el = ref.current; if (el) el.setSelectionRange(0, el.value.length) }
  const on = t !== null
  React.useLayoutEffect(() => { if (on) all() }, [on])
  const said = value == null ? '' : money ? cash(value) : value.toLocaleString('en-US', { maximumFractionDigits: 2 })
  /* a phone's number keys have no ×: "by" is in the box while a size is typed, "12×8" (the word: an × is how a line comes
     off) */
  const times = () => {
    const el = ref.current
    if (!el || !/\d/.test(el.value)) return
    const whole = el.selectionStart === 0 && el.selectionEnd === el.value.length
    const end = whole ? el.value.length : el.selectionEnd ?? el.value.length
    el.setRangeText('×', whole ? end : el.selectionStart ?? end, end, 'end')
    setT(el.value); onChange(sizeOf(el.value)); el.focus()
  }
  const box = (
    <input
      ref={ref} inputMode="decimal" autoComplete="off" aria-label={label} data-w-cell={cell}
      value={t ?? (said && unit && !money ? `${said} ${unit}` : said)} placeholder={money ? 'Price' : unit || 'Qty'}
      onMouseDown={() => { down.current = !on }}
      onMouseUp={() => { if (down.current) all(); down.current = false }}
      onFocus={() => setT(value == null ? '' : String(value))}
      onChange={(e) => { setT(e.target.value); onChange(sizeOf(e.target.value)) }}
      onBlur={() => setT(null)}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnter() } }}
      className={cn(NUM, money ? 'max-sm:text-left' : 'max-sm:-ml-2 max-sm:w-[calc(100%+0.5rem)] max-sm:text-left', ask && '!bg-warn-50', by && '[@media(pointer:coarse)]:focus:pl-10')}
    />
  )
  if (!by) return box
  /* always in the page, only seen while its box is typed in: something taken out of a window as the next box is touched
     loses that touch */
  return (
    <span className="group/num relative block min-w-0">
      {box}
      <button type="button" tabIndex={-1} aria-label="By" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={times} className="absolute inset-y-px left-px hidden w-9 items-center justify-center rounded-l-[0.4375rem] border-r border-line-2 text-[0.875rem] font-semibold leading-none text-brand-700 active:bg-brand-50 [@media(pointer:coarse)]:group-focus-within/num:flex" data-w-times>by</button>
    </span>
  )
}
/** its words, as tall as they are. Typing finds the work written before and the items, with their prices */
function Words({ l, onChange, onPick, usual, near, onEnter }: { l: WLine; onChange: (t: string) => void; onPick: (h: Hit) => void; usual: { lines: Usual[] }; /** nothing typed yet: what this room mostly has and doesn't yet */ near: Usual[]; onEnter: () => void }) {
  const ref = React.useRef<HTMLTextAreaElement>(null)
  const list = React.useRef<HTMLDivElement>(null)
  const [open, setOpen] = React.useState(false)
  const [at, setAt] = React.useState(-1)
  const s = useStore.getState()
  const hits: Hit[] = !open ? [] : l.text.trim() ? findWork(s, usual, l.text).filter((h) => h.text !== l.text) : near.slice(0, 6).map((u) => ({ ...u, rate: priceOf(s, u.item, u.rate), key: 'n:' + u.text, unit: s.items.find((i) => i.qb === u.item || i.name === u.item)?.unit }))
  /* what's found shows whole. A phone: its keyboard covers the lower half, so the line goes to the top */
  const some = hits.length > 0
  React.useEffect(() => { if (some) (window.innerWidth < 640 ? ref.current : list.current)?.scrollIntoView({ block: window.innerWidth < 640 ? 'start' : 'nearest' }) }, [some])
  const pick = (h: Hit) => { setOpen(false); setAt(-1); onPick(h) }
  return (
    <div className="relative min-w-0 max-sm:col-span-full">
      <Grow
        ref={ref} value={l.text} placeholder={l.item && !/^[\s\-–—.]+$/.test(l.item) ? l.item : 'Description'} aria-label="Description" data-w-cell="text"
        onChange={(e) => { onChange(e.target.value.replace(/\t/g, ' ')); setOpen(true); setAt(-1) }}
        onFocus={() => { if (!l.text.trim()) setOpen(true) }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (hits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setAt((i) => (e.key === 'ArrowDown' ? Math.min(hits.length - 1, i + 1) : Math.max(-1, i - 1))) }
          if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) }
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (hits[at]) pick(hits[at]); else { setOpen(false); onEnter() } }
        }}
        className={cn(BOX, '-ml-2 block w-[calc(100%+0.5rem)] scroll-mt-4 resize-none overflow-hidden break-words px-2 pb-[0.3125rem] pt-[0.4375rem] leading-[1.375rem]')}
      />
      {hits.length > 0 && (
        <div ref={list} className="absolute left-0 top-full z-30 mt-1 w-[min(27rem,100%)] min-w-[17rem] rounded-[0.75rem] border border-line bg-white p-1 shadow-pop" data-w-hits>
          {hits.map((h, i) => (
            <button key={h.key} type="button" tabIndex={-1} onPointerDown={(e) => e.preventDefault()} onMouseEnter={() => setAt(i)} onClick={() => pick(h)} className={cn('flex w-full items-baseline gap-3 rounded-md px-2.5 py-2 text-left text-[0.875rem]', i === at ? 'bg-wash-2 text-ink' : 'text-ink-2')} data-w-hit>
              <span className="min-w-0 flex-1 break-words">{h.text}</span>
              {!!h.rate && <span className="shrink-0 tnum text-muted">{cash(Math.round(h.rate * 100) / 100)}{measured(h.unit) ? ` / ${h.unit}` : ''}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/* ---------------- the lines ---------------- */
type SetLines = (f: (l: WLine[]) => WLine[]) => void
/** (Dec 28, 16:53, Jacob: it never asked which floors) the first thing asked: which floors the work is on. Each comes with
 *  its own "Add a room". A job that isn't by floor goes on without */
function PickFloors({ onPick, copy }: { onPick: (floors: string[]) => void; copy?: React.ReactNode }) {
  const [on, setOn] = React.useState<string[]>([])
  const flip = (f: string) => setOn((l) => (l.includes(f) ? l.filter((x) => x !== f) : [...l, f]))
  return (
    <div className="border-t border-forest-200 pb-4 pt-6 max-sm:border-t-0 max-sm:pt-1" data-w-empty>
      <div className="font-display text-[1.25rem] font-bold tracking-[-0.01em] text-ink">Which floors is the work on?</div>
      <div className="mt-4 grid max-w-[34rem] grid-cols-3 gap-2.5 max-sm:grid-cols-2" role="group" aria-label="Which floors">
        {FLOOR_NAMES.map((f) => {
          const x = on.includes(f)
          return (
            <button key={f} type="button" role="checkbox" aria-checked={x} onClick={() => flip(f)} data-w-floor-pick={f} className={cn('flex h-12 items-center justify-between gap-2 rounded-[0.75rem] border-[1.5px] px-4 text-left text-[1rem] outline-none transition-colors focus-visible:ring-[0.1875rem] focus-visible:ring-brand-100', x ? 'border-forest-600 bg-[#e4ede7] font-semibold text-forest-800' : 'border-line bg-white text-ink hover:border-[#cbc4b8]')}>
              {f}<span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full', x ? 'bg-forest-600 text-white' : 'border-[1.5px] border-[#cbc4b8]')} aria-hidden>{x && <Check className="h-3 w-3" strokeWidth={3.2} />}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <Button variant="primary" disabled={!on.length} onClick={() => onPick(FLOOR_NAMES.filter((f) => on.includes(f)))} className="max-sm:w-full" data-w-floors-go>Continue</Button>
        <Button onClick={() => onPick([])} className="max-sm:grow" data-w-nofloors>No floors</Button>
        {copy}
      </div>
    </div>
  )
}
function EstLines({ lines, set, usual, copy, onOff }: { lines: WLine[]; set: SetLines; usual: ReturnType<typeof usualOf>; /** another estimate, to start from */ copy?: React.ReactNode; /** something was deleted, and the way back */ onOff: (what: string, back: () => void) => void }) {
  const s = useStore.getState()
  const box = React.useRef<HTMLDivElement>(null)
  /* not by floor: said once, while nothing's on it yet */
  const [flat, setFlat] = React.useState(false)
  const parts = sectionsOf(lines), blocks = blocksOf(parts)
  const floors = blocks.flatMap((b) => (b.floor != null ? [parts[b.floor].head!.text] : []))
  const patch = (k: string, p: Partial<WLine>) => set((ls) => ls.map((l) => { if (l.k !== k) return l; const x = { ...l, ...p }; return { ...x, amount: sumLine(x) } }))
  const goTo = (k: string, cell: string) => requestAnimationFrame(() => setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-w-line="${k}"] [data-w-cell="${cell}"]`)?.focus(), 20))
  const see = (k: string) => requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[data-w-head="${k}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  const off = (gone: WLine[], what: string) => {
    const ks = new Set(gone.map((l) => l.k))
    let was: WLine[] = []
    set((ls) => { was = ls; return ls.filter((l) => !ks.has(l.k)) })
    onOff(what, () => set(() => was))
  }
  const of = (i: number): WLine[] => [...(parts[i].head ? [parts[i].head!] : []), ...parts[i].lines]
  const all = (b: FloorBlock): WLine[] => [...(b.floor != null ? of(b.floor) : []), ...b.rooms.flatMap(of)]
  const sumOf = (ls: WLine[]) => ls.reduce((n, l) => n + sumLine(l), 0)
  /** a new line after this one (none: at the end) */
  const addAfter = (k?: string, w = workLine()) => { set((ls) => { const i = k ? ls.findIndex((l) => l.k === k) : ls.length - 1; return [...ls.slice(0, i + 1), w, ...ls.slice(i + 1)] }); goTo(w.k, 'text') }
  /** a room at the end of this floor (no floor said: at the end) */
  const addRoom = (name: string, b?: FloorBlock) => {
    const r = usual.rooms.find((x) => roomKey(x.name) === roomKey(name))
    const h = headLine(name), its = r ? r.lines.map((u) => lineFrom(s, u)) : []
    const last = b ? all(b).at(-1)?.k : undefined
    set((ls) => { const i = last ? ls.findIndex((l) => l.k === last) : ls.length - 1; return [...ls.slice(0, i + 1), h, ...its, ...ls.slice(i + 1)] })
    const to = its.find((l) => l.ask) || its[0]
    if (to) goTo(to.k, 'qty'); else see(h.k)
  }
  /** a floor in its place: the 2nd after the 1st, whatever order they're added in */
  const addFloor = (name: string, its: WLine[] = []) => {
    const h = headLine(name), at = FLOOR_NAMES.indexOf(floorName(name))
    const after = at < 0 ? undefined : blocks.find((b) => b.floor != null && FLOOR_NAMES.indexOf(floorName(parts[b.floor].head!.text)) > at)
    const before = after ? parts[after.floor!].head!.k : undefined
    set((ls) => { const i = before ? ls.findIndex((l) => l.k === before) : ls.length; return [...ls.slice(0, i), h, ...its, ...ls.slice(i)] })
    see(h.k)
  }
  const fresh = (ls: WLine[]) => ls.map((l) => ({ ...l, k: newKey(), id: undefined }))
  const moveRoom = (i: number, by: number) => set(() => { const x = parts.map((_, k) => of(k)); const [p] = x.splice(i, 1); x.splice(i + by, 0, p); return x.flat() })
  const moveFloor = (n: number, by: number) => set(() => { const x = blocks.map(all); const [p] = x.splice(n, 1); x.splice(n + by, 0, p); return x.flat() })
  const twin = (i: number) => {
    const p = parts[i], base = (p.head?.text || '').replace(/\s*#\d+$/, ''), n = parts.filter((x) => (x.head?.text || '').replace(/\s*#\d+$/, '').toLowerCase() === base.toLowerCase()).length
    const more = fresh(of(i)); more[0] = { ...more[0], text: `${base} #${n + 1}` }
    set(() => { const x = parts.map((_, k) => of(k)); x.splice(i + 1, 0, more); return x.flat() })
    see(more[0].k)
  }
  const pick = (l: WLine, h: Hit) => {
    const w = lineFrom(s, h)
    patch(l.k, { text: h.text, item: w.item, itemId: undefined, tid: w.tid, ...(w.rate ? { rate: w.rate } : {}), ...(l.qty == null ? { qty: w.qty, ask: w.ask } : {}) })
    goTo(l.k, l.qty == null && w.ask ? 'qty' : 'rate')
  }
  const unitOf = (l: WLine) => s.items.find((i) => i.id === l.tid || (!!l.item && (i.qb === l.item || i.name === l.item)))?.unit
  const row = (l: WLine, p: (typeof parts)[number]) => {
    if (l.kind === 'kept') return (
      <div key={l.k} className={cn(GRID, 'border-t border-line-2 py-[0.1875rem] text-[0.9375rem] leading-[1.375rem] text-ink-2 first:border-t-0')} data-w-kept={l.text}>
        <span className="min-w-0 break-words py-[0.4375rem] max-sm:col-span-3">{l.text}</span><span className="max-sm:hidden" /><span className="max-sm:hidden" />
        <span className="py-[0.4375rem] pr-2 text-right tnum">{l.amount ? cash(l.amount) : ''}</span><span />
      </div>
    )
    const its = unitOf(l), u = measured(its) ? its : undefined
    const room = p.head && usual.rooms.find((x) => roomKey(x.name) === roomKey(calm(p.head!.text)))
    const near = (room?.lines || usual.lines).filter((x) => !p.lines.some((y) => y.text.toLowerCase() === x.text.toLowerCase()))
    const last = p.lines[p.lines.length - 1]?.k === l.k
    const name = l.text.split('\n')[0].trim()
    return (
      <div key={l.k} className={cn(GRID, 'group/line border-t border-line-2 py-[0.1875rem] first:border-t-0 max-sm:py-1')} data-w-line={l.k}>
        <Words l={l} usual={usual} near={near} onChange={(t) => patch(l.k, { text: t })} onPick={(h) => pick(l, h)} onEnter={() => goTo(l.k, 'qty')} />
        <Num cell="qty" label="Quantity" value={l.qty} unit={u} by={!its || !!u} ask={l.ask} onChange={(n) => patch(l.k, { qty: n, ask: n == null && (l.ask || !!u) })} onEnter={() => goTo(l.k, 'rate')} />
        <span className="hidden h-9 items-center text-[0.875rem] text-faint max-sm:flex" aria-hidden>×</span>
        <Num cell="rate" label="Price" money value={l.rate ?? (l.qty == null && l.amount ? l.amount : undefined)} onChange={(n) => patch(l.k, { rate: n, ...(n == null ? { amount: 0 } : {}) })} onEnter={() => { if (last) addAfter(l.k); else goTo(p.lines[p.lines.findIndex((x) => x.k === l.k) + 1].k, 'text') }} />
        <span className="flex h-9 items-center justify-end pr-2 text-[0.9375rem] font-medium tnum text-ink" data-w-amount>{sumLine(l) ? cash(sumLine(l)) : ''}</span>
        <button type="button" aria-label={`Delete ${name || 'this line'}`} title="Delete" onClick={() => { const go = () => off([l], name || 'a line'); if (name || sumLine(l)) askDelete('Delete this line?', go, [name, sumLine(l) ? cash(sumLine(l)) : ''].filter(Boolean).join(', ')); else go() }} className={cn(ICON_BTN, '[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/line:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100')} data-w-off><X className="h-4 w-4" /></button>
      </div>
    )
  }
  const isFloor = (n: string) => FLOOR_NAMES.includes(floorName(n))
  const roomOpts = [
    ...usual.rooms.filter((r) => !isFloor(r.name)).map((r) => ({ key: r.name, label: r.name, hint: r.lines.slice(0, 3).map((l) => l.text.toLowerCase()).join(', ') })),
    ...companyAreas(s).filter((a) => !isFloor(a.name) && !usual.rooms.some((r) => roomKey(r.name) === roomKey(a.name))).map((a) => ({ key: a.name, label: a.name })),
  ]
  const roomPick = (b?: FloorBlock, big?: boolean) => {
    const add = (n: string) => addRoom(n, b)
    return <SearchSelect label="Add a room" value="" options={roomOpts} onChange={add} search searchPlaceholder="Master bathroom, Kitchen" width={360} onCreate={add} createLabel={(t) => `Add “${t}”`}
      trigger={big ? <Button icon={<Plus />} data-w-room>Add a room</Button> : <button type="button" className={QUIET} data-w-room><Plus className="h-4 w-4" />Add a room</button>} />
  }
  const leftFloors = FLOOR_NAMES.filter((f) => !floors.some((x) => floorName(x) === f))
  const floorPick = (
    <Menu align="start" width={210} trigger={<button type="button" className={QUIET} data-w-floor><Plus className="h-4 w-4" />Add a floor</button>}>
      {leftFloors.map((f) => <MenuItem key={f} onSelect={() => addFloor(f)} data-w-floor-add={f}>{f}</MenuItem>)}
    </Menu>
  )
  if (!lines.length && !flat) return <PickFloors copy={copy} onPick={(fs) => { if (fs.length) set(() => fs.map((f) => headLine(f))); else setFlat(true) }} />
  if (!lines.length) return (
    <div className="flex flex-wrap items-center gap-2.5 border-t border-forest-200 py-8 max-sm:border-t-0 max-sm:pt-0" data-w-empty>
      {roomPick(undefined, true)}
      <Button icon={<Plus />} onClick={() => addAfter()} data-w-add>Add a line</Button>
      <Button onClick={() => setFlat(false)} data-w-withfloors>Pick floors</Button>
    </div>
  )
  /* a heading: typed over like anything else, what can be done with all of it under ··· */
  const head = (h: WLine, floor: boolean, first?: string) => (
    <Grow value={h.text} aria-label={floor ? 'Floor' : 'Room'} placeholder={h.gap ? WHOLE : floor ? 'Floor' : 'Room'} autoComplete="off" onChange={(e) => patch(h.k, { text: e.target.value.replace(/\s*\n\s*/g, ' ') })} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (first) goTo(first, 'text'); else if (!floor) addAfter(h.k) } }}
      className={cn(BOX, '-ml-2 block w-[calc(100%+0.5rem)] min-w-0 resize-none overflow-hidden break-words px-2 py-[0.3125rem] leading-6', floor ? 'font-display text-[1.125rem] font-bold tracking-[-0.01em] text-forest-700' : 'text-[0.9375rem] font-semibold text-forest-800 [@media(hover:hover)]:hover:bg-white/70')} />
  )
  const HEAD_ROW = 'grid grid-cols-[minmax(0,1fr)_7rem_1.75rem] items-center gap-x-1.5 px-4 max-sm:grid-cols-[minmax(0,1fr)_6rem_1.75rem] max-sm:px-3'
  const dots = (label: string) => <button type="button" aria-label={`More for ${label}`} className={ICON_BTN} data-w-room-more><MoreHorizontal className="h-4 w-4" /></button>
  const room = (i: number, top: boolean) => {
    const p = parts[i], h = p.head, sum = sumOf(p.lines), name = h ? calm(h.text) || (h.gap ? 'the whole job' : 'the room') : ''
    return (
      <section key={h?.k || 'top'} data-w-head={h?.k} data-w-part={h ? calm(h.text) : ''} className={cn(!top && 'border-t border-line')}>
        {h && (
          <div className={cn(HEAD_ROW, 'min-h-10 bg-[#ebf2ed] py-[0.1875rem]')}>
            {head(h, false, p.lines[0]?.k)}
            <span className="pr-2 text-right text-[0.9375rem] font-semibold tnum text-forest-800" data-w-room-sum>{sum && p.lines.length > 1 ? cash(sum) : ''}</span>
            <Menu align="end" width={190} trigger={dots(name)}>
              <MenuItem icon={<Copy className="h-4 w-4" />} onSelect={() => twin(i)} data-w-twin>Duplicate</MenuItem>
              {i > 0 && <MenuItem icon={<ArrowUp className="h-4 w-4" />} onSelect={() => moveRoom(i, -1)}>Move up</MenuItem>}
              {i < parts.length - 1 && <MenuItem icon={<ArrowDown className="h-4 w-4" />} onSelect={() => moveRoom(i, 1)}>Move down</MenuItem>}
              <MenuSep />
              <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete(`Delete ${name}?`, () => off(of(i), name), [`${p.lines.length} ${p.lines.length === 1 ? 'line' : 'lines'}`, sum ? cash(sum) : ''].filter(Boolean).join(', '))} data-w-room-off>Delete</MenuItem>
            </Menu>
          </div>
        )}
        {p.lines.length > 0 && <div>{p.lines.map((l) => row(l, p))}</div>}
        <div className={cn('px-4 max-sm:px-3', (h || p.lines.length > 0) && 'border-t border-line-2')}><button type="button" onClick={() => addAfter(p.lines[p.lines.length - 1]?.k || h?.k)} className={cn(QUIET, 'text-muted hover:text-brand-700')} data-w-add><Plus className="h-4 w-4" />Add a line</button></div>
      </section>
    )
  }
  return (
    <div ref={box} data-w-lines>
      <div className={cn(GRID, 'border-x border-transparent pb-1.5 text-[0.8125rem] font-medium text-muted max-sm:hidden')}><span>Description</span><span className="pr-2 text-right">Qty</span><span className="pr-2 text-right">Price</span><span className="pr-2 text-right">Amount</span><span /></div>
      {blocks.map((b, n) => {
        const f = b.floor != null ? parts[b.floor] : undefined, h = f?.head, sum = sumOf(all(b).filter((l) => l.kind !== 'head')), up = h && nextFloor(floors, h.text), name = h ? calm(h.text) || 'the floor' : ''
        return (
          <div key={h?.k || (b.whole ? parts[b.rooms[0]].head!.k : 'none')} data-w-floor-block={h ? calm(h.text) : ''} className={cn((h || b.whole) && n > 0 && 'mt-6')}>
            {h && (
              <div className={cn(HEAD_ROW, 'mb-1 border-x border-transparent')} data-w-head={h.k} data-w-part={calm(h.text)}>
                {head(h, true, f!.lines[0]?.k)}
                <span className="pr-2 text-right font-display text-[1.0625rem] font-bold tnum text-forest-700" data-w-floor-sum>{sum ? cash(sum) : ''}</span>
                <Menu align="end" width={230} trigger={dots(name)}>
                  {up && all(b).length > 1 && <MenuItem icon={<Copy className="h-4 w-4" />} onSelect={() => addFloor(up, fresh(all(b).slice(1)))} data-w-floor-twin>Duplicate to {up}</MenuItem>}
                  {n > 0 && <MenuItem icon={<ArrowUp className="h-4 w-4" />} onSelect={() => moveFloor(n, -1)}>Move up</MenuItem>}
                  {n < blocks.length - 1 && <MenuItem icon={<ArrowDown className="h-4 w-4" />} onSelect={() => moveFloor(n, 1)}>Move down</MenuItem>}
                  <MenuSep />
                  <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => { const go = () => off(all(b), name); if (all(b).length > 1) askDelete(`Delete ${name}?`, go, [`${b.rooms.length} ${b.rooms.length === 1 ? 'room' : 'rooms'}`, sum ? cash(sum) : ''].filter(Boolean).join(', ')); else go() }} data-w-floor-off>Delete</MenuItem>
                </Menu>
              </div>
            )}
            {((f && f.lines.length > 0) || b.rooms.length > 0) && (
              <div className={SHEET}>
                {f && f.lines.length > 0 && <div>{f.lines.map((l) => row(l, f))}</div>}
                {b.rooms.map((i, k) => room(i, k === 0 && !f?.lines.length))}
              </div>
            )}
            <div className="px-4 pt-1.5 max-sm:px-3">{roomPick(b)}</div>
          </div>
        )
      })}
      {leftFloors.length > 0 && <div className="mt-3 border-t border-line px-4 pt-2 max-sm:px-3">{floorPick}</div>}
    </div>
  )
}

/* ---------------- kept as it's typed ---------------- */
function useLines(start: WLine[], keep: (l: WLine[]) => void) {
  const [lines, setLines] = React.useState(start)
  const now = React.useRef(lines), wrote = React.useRef(false), wait = React.useRef<ReturnType<typeof setTimeout>>(undefined), how = React.useRef(keep)
  how.current = keep
  const flush = React.useCallback(() => { clearTimeout(wait.current); if (!wrote.current) return; wrote.current = false; how.current(now.current) }, [])
  const set: SetLines = React.useCallback((f) => { now.current = f(now.current); setLines(now.current); wrote.current = true; clearTimeout(wait.current); wait.current = setTimeout(flush, 700) }, [flush])
  React.useEffect(() => { document.addEventListener('visibilitychange', flush); return () => { document.removeEventListener('visibilitychange', flush); flush() } }, [flush])
  return { lines, set, flush, now, /** thrown away: what's typed isn't kept */ drop: () => { wrote.current = false; clearTimeout(wait.current) } }
}

/** the lines as they go: nothing empty, a new room's name the way the rest are written (on QuickBooks' "-" when they are) */
export function ready(lines: WLine[], was: WriteLine[], dash?: string, /** where work with no item of its own goes */ other?: string): WriteLine[] {
  const old = new Map(was.filter((l) => l.id).map((l) => [l.id!, l]))
  const on = was.find((l) => l.kind === 'head' && l.item)?.item || (was.length ? undefined : dash)
  return noEmptyFloors(lines.filter((l) => l.kind === 'kept' || !!l.text.trim() || priced(l))).map(({ k: _k, tid: _t, ask: _a, ...l }) => {
    const same = l.id && old.get(l.id)?.text === l.text
    if (l.kind === 'work') return { ...l, ...(!l.text.trim() && l.item && !same ? { text: calm(l.item) } : {}), ...(other && !l.item && !l.itemId && priced(l) ? { itemId: other } : {}) }
    if (l.kind !== 'head' || same) return l
    const item = l.item || (l.id ? undefined : on)
    return { ...l, text: item && l.id ? l.text.trim() : headText(l.text), ...(item ? { item, qty: l.qty ?? 1 } : {}) }
  })
}

/* ---------------- the window ---------------- */
type Way = 'save' | 'send'
function WriteWindow({ level, title, sub, name, of, tag, kept, usual, more, docs, warn, foot, paper, noSend, onWay, copyFrom }: {
  level: number; title: string; sub?: React.ReactNode; name: string; of?: string; tag: React.ReactNode
  kept: ReturnType<typeof useLines>; usual: ReturnType<typeof usualOf>
  more?: React.ReactNode; docs?: React.ReactNode; warn?: React.ReactNode
  /** whoever's step it is, when it isn't his to send */
  foot?: React.ReactNode
  /** QuickBooks isn't connected: the paper is looked over and sent from here */
  paper?: boolean
  /** the estimator: he changes it, whoever does the final review sends it */
  noSend?: boolean
  /** save it (and send it). What went wrong, when something did */
  onWay: (w: Way, lines: WLine[]) => Promise<string>
  copyFrom?: (id: string) => void
}) {
  const s = useStore()
  const { lines, set, flush, now } = kept
  const [busy, setBusy] = React.useState<Way | null>(null)
  const [bad, setBad] = React.useState('')
  const [gone, setGone] = React.useState<{ what: string; back: () => void } | null>(null)
  React.useEffect(() => { if (!gone) return; const x = setTimeout(() => setGone(null), 8000); return () => clearTimeout(x) }, [gone])
  const total = lines.reduce((n, l) => n + (l.kind === 'kept' && /^Discount [\d.]+%$/.test(l.text) ? 0 : sumLine(l)), 0) * (1 - lines.reduce((n, l) => n + (l.kind === 'kept' ? Number(/^Discount ([\d.]+)%$/.exec(l.text)?.[1] || 0) : 0), 0) / 100)
  /* (Dec 30, 18:47, Jacob: "what if I adjust this?") what its installer's PO would be, as the prices change */
  const slow = React.useDeferredValue(lines), sum = React.useDeferredValue(total)
  const pay = useEstPay(React.useMemo(() => ({ id: 'now', customerId: '', customer: name, date: TODAY, total: sum, lines: slow.map((l) => ({ desc: l.text, amount: sumLine(l), ...(l.item ? { item: l.item } : {}), ...(l.qty != null ? { qty: l.qty } : {}), ...(l.rate != null ? { rate: l.rate } : {}) })) }) as QbEst, [slow, sum, name]), undefined, true)
  const open = lines.filter((l) => l.ask)
  const has = lines.some((l) => l.kind === 'work' && sumLine(l))
  const go = async (w: Way) => {
    if (busy) return
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    flush()
    setBad(''); setBusy(w)
    const why = await onWay(w, now.current)
    setBusy(null)
    if (why) setBad(why)
  }
  const all = qbEstimatesCached() || []
  const copy = copyFrom && all.length > 0 && (
    <SearchSelect label="Copy from another estimate" value="" search searchPlaceholder="Job name or number" width={360} onChange={copyFrom}
      options={[...all].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 400).map((x) => ({ key: x.id, label: [qbName(x).name, x.doc ? `#${x.doc}` : ''].filter(Boolean).join(' · '), hint: `${fmtMoney(x.total)} · ${qbWhat(x)}` }))}
      trigger={<Button icon={<Copy />} className="max-sm:grow" data-w-copy>Copy from another estimate</Button>} />
  )
  const say = bad ? <span className="font-medium text-bad-600" data-w-bad>{bad}.</span>
    : gone ? <span data-w-gone>Deleted {gone.what}. <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => { gone.back(); setGone(null) }} data-w-undo>Undo</button></span>
    : open.length ? <span data-w-open>{open.length === 1 ? 'One line has no quantity yet.' : `${open.length} lines have no quantity yet.`} <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => askDelete(open.length === 1 ? 'Delete the line with no quantity?' : `Delete the ${open.length} lines with no quantity?`, () => { let was: WLine[] = []; set((ls) => { was = ls; return ls.filter((l) => !l.ask) }); setGone({ what: open.length === 1 ? 'one line' : `${open.length} lines`, back: () => set(() => was) }) }, open.slice(0, 4).map((l) => l.text.split('\n')[0]).filter(Boolean).join(', ') + (open.length > 4 ? ` and ${open.length - 4} more` : ''))} data-w-open-off>{open.length === 1 ? 'Delete it' : 'Delete them'}</button></span> : null
  return (
    <EstShell
      level={level} onClose={() => { flush(); s.close() }} title={title} sub={sub} name={name} of={of} facts={[of, typeof sub === 'string' ? sub : ''].filter(Boolean).join(' · ') || title}
      sums={[{ label: 'Total', text: <span data-w-total>{cash(total)}</span> }]} tag={tag} more={pay && <PayLine pay={pay} />}
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {say && <span className="mr-auto min-w-0 py-1 text-[0.875rem] text-muted max-sm:w-full">{say}</span>}
          {more && <Menu align="end" width={250} trigger={<Button className="max-sm:grow" data-w-more>More</Button>}>{more}</Menu>}
          {foot || (
            <>
              {!paper && <Button variant={noSend ? 'primary' : undefined} className={noSend ? NEXT : 'max-sm:grow'} disabled={!has || !!open.length || !!busy} onClick={() => void go('save')} data-w-save>{busy === 'save' ? 'Saving' : 'Save'}</Button>}
              {!noSend && <Button variant="primary" className={NEXT} disabled={!has || !!open.length || !!busy} onClick={() => void go('send')} data-w-send>{busy === 'send' ? 'Saving' : paper ? 'Preview and send' : 'Send'}</Button>}
            </>
          )}
        </div>
      }
    >
      <div className="pb-4 pt-1" data-est-write>
        {warn}
        {docs}
        <EstLines lines={lines} set={set} usual={usual} copy={copy || undefined} onOff={(what, back) => setGone({ what, back })} />
        {has && <div className="mt-3 flex items-center justify-between px-3 text-[1.0625rem] font-semibold text-ink sm:hidden"><span>Total</span><span className="tnum">{cash(total)}</span></div>}
      </div>
    </EstShell>
  )
}
const useUsual = () => {
  const [list, setList] = React.useState<QbEst[]>(() => qbEstimatesCached() || [])
  React.useEffect(() => { void loadSales(); void loadQbPrices(); void qbEstimatesAll(false).then((r) => { if (r.ok) setList(r.list) }) }, [])
  return React.useMemo(() => usualOf(list), [list])
}
/** how rooms are written on the estimates there: on QuickBooks' "-", when most are */
const dashOf = (list: QbEst[]) => { let on = 0, all = 0; list.slice(0, 60).forEach((e) => e.lines.forEach((l) => { if (l.amount || l.rate || !l.desc) return; all++; if (l.item && /^[\s\-–—.]+$/.test(l.item)) on++ })); return all && on / all > 0.5 ? '-' : undefined }
/** another one's lines, to start from: its rooms, its work, its sizes and its prices */
const copied = (s: Store, id: string): WLine[] => {
  const e = qbEstimatesCached()?.find((x) => x.id === id)
  const it = (n?: string) => s.items.find((i) => !!n && (i.qb === n || i.name === n))
  return (e?.lines || []).filter((l) => l.amount || l.desc).flatMap((l): WLine[] => {
    if (isHeading(l)) return [headLine(l.desc.trim())]
    const w = workLine({ text: l.desc || l.item || '', ...(l.item ? { item: l.item, tid: it(l.item)?.id } : {}), ...(l.qty ? { qty: l.qty } : {}), ...(l.rate || l.amount ? { rate: l.rate || (l.qty ? l.amount / l.qty : l.amount) } : {}) })
    return [...(l.apart ? [{ ...headLine(''), gap: true }] : []), { ...w, amount: sumLine(w) }]
  })
}

/* ---------------- in QuickBooks ---------------- */
/** Tile OS's own estimate put in QuickBooks (or, when it's there, changed to match). What went wrong, or QuickBooks' copy */
export async function writeOwn(estId: string, given?: WLine[]): Promise<{ bad: string } | { est: QbEst; sync: string }> {
  const s = useStore.getState()
  const e = s.estimates.find((x) => x.id === estId)
  if (!e || !REAL.qb?.writeEstimate) return { bad: 'QuickBooks isn’t connected' }
  const lines = ready((given || fromOwn(s, e)).filter((l) => !l.ask), [], dashOf(qbEstimatesCached() || []), s.rules.qbItems?.progress?.id)
  if (!lines.some((l) => l.kind === 'work' && (l.rate || l.amount))) return { bad: 'Nothing on it has a price yet' }
  const fail = (r: { why: string; detail?: string }) => ({ bad: qbWords(r) })
  const off = { ok: false as const, why: 'offline', detail: undefined }
  try {
    /* in QuickBooks already (sent before, and changed since): that one */
    const there = e.qb?.id ? await REAL.qb.openEstimate!(e.qb.id).catch(() => off) : null
    if (there && !there.ok) return fail(there)
    const email = estimateTo(s, e)[0]
    const r = await REAL.qb.writeEstimate({ ...(there ? { id: there.est.id, sync: there.est.sync } : { customer: { ...customerOf(s, e.jobId), ...(email ? { email } : {}) }, date: TODAY }), key: keyFor(e.id, lines), lines, ...(email ? { email } : {}) }).catch(() => off)
    if (!r.ok) return fail(r)
    qbEstimatePut(r.est)
    return { est: r.est, sync: r.sync }
  } catch { return fail(off) }
}

/* ---------------- Tile OS's own ---------------- */
function WriteOwn({ e, level }: { e: Estimate; level: number }) {
  const s = useStore()
  const j = s.jobs[e.jobId]
  const usual = useUsual()
  const keep = (lines: WLine[]) => useStore.getState().commit((st) => {
    const x = st.estimates.find((y) => y.id === e.id)
    if (!x || curRev(x).status !== 'draft') return
    const o = toOwn(st as Store, x, lines)
    curRev(x).lines = o.lines
    curRev(x).areas = o.areas
    if (x.status === 'request') { x.status = 'estimating'; x.step ||= 'takeoff' }
  }, undefined, { undo: false })
  const kept = useLines(React.useMemo(() => fromOwn(s, e), []), keep) // eslint-disable-line react-hooks/exhaustive-deps
  const boss = ['owner', 'pm', 'office'].includes(s.role)
  const step = bucketOf(e)
  const nextStep = stepAfter(s, step === 'request' ? 'takeoff' : step)
  const live = qbLive() && !!REAL.qb?.writeEstimate
  const notes = openNotes(e).length
  const desk = () => { kept.flush(); s.swap({ t: 'estimate', id: e.id, desk: true }) }
  const onWay = async (w: Way): Promise<string> => {
    if (!live) { s.open({ t: 'estsend', id: e.id }); return '' }
    const r = await writeOwn(e.id, kept.now.current)
    if ('bad' in r) return r.bad
    kept.drop()
    estInQb(e.id, r.est, r.sync)
    useStore.getState().swap({ t: 'qbest', id: r.est.id })
    if (w === 'send') useStore.getState().open({ t: 'estmail', id: r.est.id })
    else showPop({ title: `Estimate${r.est.doc ? ` #${r.est.doc}` : ''} is in QuickBooks` })
    return ''
  }
  const docs = (s.pricing[e.jobId]?.docs || []).filter((d) => d.status !== 'missing')
  const openDoc = (doc: string) => { const f = [...s.files].reverse().find((x) => x.jobId === e.jobId && (x as { doc?: string }).doc === doc); if (f) s.open({ t: 'file', id: f.id }); else desk() }
  return (
    <WriteWindow
      level={level} title={curRev(e).n > 1 ? `Revision ${curRev(e).n}` : 'New estimate'} sub={e.due ? `Due ${e.due.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+/i, '')}` : undefined}
      name={j.name} of={j.client !== j.name ? j.client : ''} tag={<EstTag cat={(e.status === 'revision' ? 'revision' : 'estimating') as TagCat} />}
      kept={kept} usual={usual} onWay={onWay} copyFrom={(id) => kept.set(() => copied(s, id))}
      docs={docs.length || notes ? (
        <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.875rem]" data-w-docs>
          {docs.map((d) => <button key={d.name} type="button" onClick={() => openDoc(d.name)} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline"><FileText className="h-4 w-4" />{d.name}</button>)}
          {notes > 0 && <button type="button" onClick={desk} className="font-medium text-warn-700 hover:underline" data-w-notes>{notes === 1 ? 'One note to check off' : `${notes} notes to check off`}</button>}
        </div>
      ) : undefined}
      paper={!live}
      foot={boss ? undefined : !turnOn(s, e).includes(meOf(s.role)) ? <span className="mr-auto text-[0.875rem] text-muted" data-w-with>With {namesOf(turnOn(s, e), null, true)}</span> : (
        <Button variant="primary" className={NEXT} disabled={!kept.lines.some((l) => l.kind === 'work') || notes > 0} onClick={() => { kept.flush(); estHandOff(e.id) }} data-w-hand>{nextStep && step !== 'final' ? `Submit to ${namesOf(peopleOn(s, e, e.backTo || nextStep))}` : 'Submit'}</Button>
      )}
      more={
        <>
          {boss && nextStep && step !== 'final' && <MenuItem icon={<UserRound className="h-4 w-4" />} onSelect={() => { kept.flush(); estHandOff(e.id) }} data-w-hand>Assign to {namesOf(peopleOn(s, e, nextStep), null, true)}</MenuItem>}
          <MenuItem icon={<Ruler className="h-4 w-4" />} onSelect={desk} data-w-desk>Takeoff and notes</MenuItem>
          {!PRICING_STAGES.includes(j.stage) && <MenuItem icon={<Building2 className="h-4 w-4" />} onSelect={() => { kept.flush(); s.closeAll(); s.go({ page: 'job', id: j.id }) }}>Open project</MenuItem>}
          {boss && <><MenuSep /><MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => s.open({ t: 'delete', kind: 'estimate', id: e.id })}>Delete estimate</MenuItem></>}
        </>
      }
    />
  )
}

/* ---------------- one that's in QuickBooks ---------------- */
function WriteQb({ id, ids, o, usual, again, cut, level }: { id: string; ids?: string[]; o: OpenEst; usual: ReturnType<typeof usualOf>; again: () => void; /** a discount to put on it */ cut?: Cut; level: number }) {
  const s = useStore()
  const sales = useSales((x) => x.sales)
  const was = s.estDrafts?.[id]
  const old = !!was && was.sync !== o.sync
  const kept = useLines(React.useMemo(() => { const ls = was?.lines || o.lines.map((l): WLine => ({ ...l, k: l.id || newKey() })); return cut ? withCut(s, ls, cut) : ls }, []), (lines) => useStore.getState().commit((st) => { // eslint-disable-line react-hooks/exhaustive-deps
    ;(st.estDrafts ||= {})[id] = { lines, sync: useStore.getState().estDrafts?.[id]?.sync || o.sync, by: meOf(st.role), at: NOW }
  }, undefined, { undo: false }))
  const pl = sales ? placesOf(sales) : null
  const nm = pl ? { name: pl.job(o.customerId, o.customer), of: pl.builder(o.customerId, o.customer) } : qbName(o)
  const drop = () => { kept.drop(); useStore.getState().commit((st) => { if (st.estDrafts) delete st.estDrafts[id] }, undefined, { undo: false }) }
  const read = () => useStore.getState().swap({ t: 'qbest', id, ids })
  const onWay = async (w: Way, lines: WLine[]): Promise<string> => {
    const r = await REAL.qb!.writeEstimate!({ id, sync: useStore.getState().estDrafts?.[id]?.sync || o.sync, key: keyFor(id, lines), lines: ready(lines, o.lines, undefined, useStore.getState().rules.qbItems?.progress?.id) }).catch(() => ({ ok: false as const, why: 'offline', detail: undefined }))
    if (!r.ok) return qbWords(r)
    drop()
    const before = qbEstimatesCached()?.find((x) => x.id === id)
    qbEstimatePut(r.est)
    estChanged(before, r.est)
    /* the revision they asked for is made: it waits for their answer again */
    useStore.getState().commit((st) => { Object.keys(st.qbStand || {}).forEach((k) => { if (st.qbStand[k].newest === id) delete st.qbStand[k] }) }, undefined, { undo: false })
    read()
    if (w === 'send') useStore.getState().open({ t: 'estmail', id })
    else showPop({ title: `Estimate${o.doc ? ` #${o.doc}` : ''} is changed in QuickBooks` })
    return ''
  }
  return (
    <WriteWindow
      level={level} title={`Estimate${o.doc ? ` #${o.doc}` : ''}`} sub={qbDay(o.date)} name={nm.name} of={nm.of !== nm.name ? nm.of : ''} tag={<EstTag cat="revision" word="Editing" />}
      kept={kept} usual={usual} onWay={onWay} noSend={!['owner', 'pm', 'office'].includes(s.role)}
      warn={old ? <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[0.875rem] bg-warn-50 px-4 py-3 text-[0.9375rem] text-ink" data-w-old><span className="min-w-0 flex-1">It was changed in QuickBooks after you started this.</span><Button onClick={() => { drop(); again() }}>Load the latest</Button></div>
        : cut ? <div className="mb-4 rounded-[0.875rem] bg-[#ebf2ed] px-4 py-3 text-[0.9375rem] leading-snug text-forest-800" data-w-cut>{cut.what === 'all' ? 'The discount is its last line.' : 'The new price is on it.'} Nothing changes in QuickBooks until you save.</div> : undefined}
      more={
        <>
          <MenuItem icon={<RotateCcw className="h-4 w-4" />} onSelect={() => askDelete('Discard your changes?', () => { drop(); read() }, 'The estimate stays the way it is in QuickBooks.', 'Discard')} data-w-drop>Discard changes</MenuItem>
          <MenuItem icon={<ExternalLink className="h-4 w-4" />} onSelect={() => window.open(qbLink({ id }), '_blank', 'noopener')}>Open in QuickBooks</MenuItem>
        </>
      }
    />
  )
}
function OpenQb({ id, ids, cut, level }: { id: string; ids?: string[]; cut?: Cut; level: number }) {
  const s = useStore()
  const usual = useUsual()
  const [o, setO] = React.useState<OpenEst | null>(null)
  const [bad, setBad] = React.useState('')
  const [n, setN] = React.useState(0)
  React.useEffect(() => {
    let live = true
    setO(null); setBad('')
    void (REAL.qb?.openEstimate ? REAL.qb.openEstimate(id) : Promise.resolve({ ok: false as const, why: 'notconnected', detail: undefined })).catch(() => ({ ok: false as const, why: 'offline', detail: undefined })).then((r) => { if (!live) return; if (r.ok) setO(r.est); else setBad(qbWords(r)) })
    return () => { live = false }
  }, [id, n])
  if (o) return <WriteQb key={`${id}|${n}`} id={id} ids={ids} o={o} usual={usual} again={() => setN((x) => x + 1)} cut={cut} level={level} />
  const e = qbEstimatesCached()?.find((x) => x.id === id)
  const nm = e ? qbName(e) : { name: 'Estimate', of: '' }
  return (
    <EstShell level={level} onClose={s.close} title={`Estimate${e?.doc ? ` #${e.doc}` : ''}`} sub={e ? qbDay(e.date) : undefined} name={nm.name} of={nm.of} facts={nm.of} sums={e ? [{ label: 'Total', text: cash(e.total) }] : []} footer={bad ? <div className="flex w-full justify-end"><Button onClick={() => setN((x) => x + 1)}>Try again</Button></div> : undefined}>
      <div className="border-t border-forest-200 py-4 text-[0.9375rem] text-muted" data-w-opening>{bad ? `${bad}.` : 'Opening it from QuickBooks'}</div>
    </EstShell>
  )
}

export function EstWriteModal({ est, qb, ids, cut, level }: { /** Tile OS's own */ est?: string; /** one in QuickBooks */ qb?: string; ids?: string[]; /** (Dec 30) a discount that was tried, to put on it */ cut?: Cut; level: number }) {
  const e = useStore((s) => s.estimates.find((x) => x.id === est))
  const job = useStore((s) => (e ? s.jobs[e.jobId] : undefined))
  if (qb) return <OpenQb id={qb} ids={ids} cut={cut} level={level} />
  return e && job ? <WriteOwn e={e} level={level} /> : null
}

/* ---------------- it goes out ---------------- */
/** the PDF they get, who gets it, and Send. QuickBooks emails it, the same as from there */
export function EstMailModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const e = qbEstimatesCached()?.find((x) => x.id === id)
  const nm = e ? qbName(e) : { name: '', of: '' }
  const own = s.estimates.find((x) => x.qb?.id === id)
  const whose = (nm.of || nm.name).toLowerCase().replace(/[^a-z0-9]+/g, '')
  const [to, setTo] = React.useState(() => s.rules.estTo?.[whose] || (own ? estimateTo(s, own)[0] : '') || '')
  const typed = React.useRef(false)
  const [url, setUrl] = React.useState('')
  const [noPdf, setNoPdf] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [bad, setBad] = React.useState('')
  React.useEffect(() => {
    let live = true, made = ''
    void REAL.qb?.estimatePdf?.(id).then((r) => {
      if (!live) return
      if (!r.ok) { setNoPdf(true); return }
      made = URL.createObjectURL(new Blob([Uint8Array.from(atob(r.pdf), (c) => c.charCodeAt(0))], { type: 'application/pdf' }))
      setUrl(made)
    }).catch(() => { if (live) setNoPdf(true) })
    /* the email it has in QuickBooks */
    void REAL.qb?.openEstimate?.(id).then((r) => { if (live && r.ok && r.est.email && !typed.current) setTo(r.est.email) }).catch(() => undefined)
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [id])
  if (!e) return null
  const send = async () => {
    const mail = to.trim().toLowerCase()
    setBusy(true); setBad('')
    const r = await mailEst(id, mail, { doc: e.doc, job: nm.name, total: e.total })
    setBusy(false)
    if (!r.ok) { setBad(qbWords(r)); return }
    s.commit((st) => { st.rules.estTo = { ...(st.rules.estTo || {}), [whose]: mail } }, undefined, { undo: false })
    if (own) { estSend(own.id, { there: true }); useStore.getState().commit((st) => { const x = st.estimates.find((y) => y.id === own.id); if (x) { x.qb = { ...(x.qb || {}), emailed: new Date().toISOString(), emailedTo: mail }; x.log.push({ date: NOW, who: meOf(st.role), text: `Emailed to ${mail}` }) } }, undefined, { undo: false }) }
    useStore.getState().close()
    showPop({ title: `Estimate${e.doc ? ` #${e.doc}` : ''} is sent`, sub: `To ${mail}` })
  }
  return (
    <Modal level={level} size="xl" tall onClose={s.close} title={`Send estimate${e.doc ? ` #${e.doc}` : ''}`} inlineClose bodyClass="p-0"
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          {bad && <span className="mr-auto text-[0.875rem] font-medium text-bad-600" data-mail-bad>{bad}.</span>}
          <Button className="max-sm:grow" onClick={s.close}>Cancel</Button>
          <Button variant="primary" className={NEXT} disabled={busy || !EMAIL.test(to.trim())} onClick={() => void send()} data-mail-send>{busy ? 'Sending' : 'Send'}</Button>
        </div>
      }>
      <div className="flex h-full min-h-0 flex-col" data-est-mail={id}>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-line px-6 pb-4 pt-3 max-sm:px-4">
          <label className="flex min-w-0 items-center gap-3 max-sm:w-full"><span className="shrink-0 text-[0.9375rem] text-muted">To</span><TextInput type="email" inputMode="email" autoCapitalize="none" value={to} onChange={(x) => { typed.current = true; setTo(x.target.value) }} placeholder="Their email" aria-label="Their email" className="w-[22rem] max-sm:w-full" data-mail-to /></label>
          {ccEst().length > 0 && <span className="min-w-0 break-words text-[0.875rem] text-muted" data-mail-cc>Cc {ccEst().join(', ')}</span>}
        </div>
        <div className="relative min-h-[55vh] flex-1 bg-wash-2">
          {url ? <PdfPages url={url} name={`Estimate ${e.doc || ''}`} /> : <div className="p-6 text-[0.9375rem] text-muted" data-mail-pdf>{noPdf ? 'QuickBooks didn’t give the PDF just now. It can still be sent.' : 'Opening the PDF from QuickBooks'}</div>}
        </div>
      </div>
    </Modal>
  )
}
