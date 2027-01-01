/* The page template every module uses (v10 — the first version's look, polished):
 *   big bold title on the gray ground, one line under it ............ actions
 *   [optional: the flow strip — where everything stands, with counts]
 *   one white card: tab chips and filters on top, then the list
 *   [optional: a side card]
 * Rows have a visual anchor (icon tile, progress ring, date leaf or initials), a bold title,
 * one line of details, and a few aligned facts on the right. */
import * as React from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Check, X, Lock } from 'lucide-react'
import * as DM from '@radix-ui/react-dropdown-menu'
import { cn } from '@/tileos/lib/utils'
import { SearchField, Avatar } from './core'
import type { Tone, PersonKey } from '@/tileos/data/model'
import { scrollHere, useTapOpen } from './overlay'
import { SortHead, type Sort, type SortCol } from './sort'
import { usePhone } from '@/tileos/lib/phone'

/** side padding inside a card; rows line up with it */
export const PX = 'px-5 max-sm:px-4'
/** a list's column-name row: it stays pinned under the toolbar while the rows scroll */
export const STICKY_HEAD = 'sticky top-[calc(var(--app-top,0px)+var(--bar,0px))] lg:top-[calc(var(--app-top,0px)+var(--head,0px)+var(--bar,0px))] z-[5]'
/** side padding of the page itself */
export const PAGE_PX = 'px-7 max-xl:px-6 max-lg:px-5 max-sm:px-3'
/** a list's toolbar on a phone (Dec 10): one line straight on the page, over the list's card — no white bar, no box
 *  around the two. The filters wrap onto a second line only when a long name is picked (nothing slides sideways, no
 *  word is cut); Sort stays at the end of the first line. Its own search is the one on top. Its name ("All open 13")
 *  goes — the colored bubble you picked already says it. */
const PHONE_BAR = 'max-md:min-h-0 max-md:items-start max-md:border-b-0 max-md:bg-transparent max-md:px-0 max-md:pb-2.5 max-md:[&_[data-bar-main]>div]:ml-0 max-md:[&_[data-bar-main]>div:not([role=tablist])]:flex-wrap max-md:[&_.bar-title]:hidden'

/** how wide a page gets — in the middle, with even margins on both sides once the screen is wider than a laptop's
 *  (a 1920 screen: about 180px each side). The top bar's search and your name line up with it */
/** (Dec 8) a list page is at most this wide — a big monitor gets even margins on both sides, so the columns aren't
 *  stretched edge to edge with big gaps between them (Today, in two, uses the whole width) */
/** (Dec 25, Jacob: "Projects, Today, it's different size") every page the same width, starting in the same spot —
 *  Today, the lists, a project — the whole width up to a wide screen, then the same width in the middle */
export const PAGE_MAX = 'max-w-[96rem]'
/** (Dec 25) a page inside another — a report inside Reports: ‹ and where it goes back to, over its name */
export const PageBack = React.createContext<{ label: string; onClick: () => void } | null>(null)

export function Page({
  title, sub, actions, tabs, tab, onTab, toolbar, children, className, aside, top, bare, phoneTitle, pinTop, flat, find, sort, wide,
}: {
  /** (Dec 31, 12:48, Jacob: "why this calendar so small") as wide as the screen, however big: a calendar, never a list */
  wide?: boolean
  title: React.ReactNode
  sub?: React.ReactNode
  actions?: React.ReactNode
  tabs?: { key: string; label: string; count?: number; tone?: Tone }[]
  tab?: string
  onTab?: (k: any) => void
  toolbar?: React.ReactNode
  children: React.ReactNode
  /** kept for older callers */
  fill?: boolean
  className?: string
  aside?: React.ReactNode
  /** something above the main card, e.g. the flow strip */
  top?: React.ReactNode
  /** render the children as they are, without the main card */
  bare?: boolean
  /** its name shows on a phone too (Today's "Good afternoon, …") — the bar on top only says which page it is */
  phoneTitle?: boolean
  /** (Dec 9) a phone: what's on top (Today's boxes and its line of filters) stays in place under the bar on top while
   *  the list scrolls, as on a computer — what pins in the list pins under it (--pin) */
  pinTop?: boolean
  /** (Dec 9, Dec 28) its own cards straight on the page, on every screen: no sheet around them, never a box in a box
   *  (Today: what's next, the day's updates, the list) */
  flat?: boolean
  /** (Dec 10) the list's own search — a computer: the box at the end of the bar. A phone has the one search on top
   *  (it finds projects, estimates and POs): one search on the screen, never two, and the filters' line stays one
   *  line. What it can't find (items, materials, builders) keeps its own box on a phone (phone: true) */
  find?: { value: string; onChange: (v: string) => void; placeholder: string; /** (Dec 23) on a phone too: what the search on top can't find (items, materials, builders) */ phone?: boolean; /** (Dec 31) a phone: on the line it's on, not one of its own */ inline?: boolean }
  /** (Dec 10) the Sort button: last on the bar — on a phone at the end of the filters' first line, never on a line of
   *  its own */
  sort?: React.ReactNode
}) {
  /* how tall the pinned parts are — the page's head (its name and its bubbles) and the toolbar — so each pins right
     under the one above it, and the column names under both */
  const headRef = React.useRef<HTMLDivElement>(null)
  const barRef = React.useRef<HTMLDivElement>(null)
  const topRef = React.useRef<HTMLDivElement>(null)
  const [head, setHead] = React.useState(0)
  const [bar, setBar] = React.useState(0)
  /* (Dec 25) a report inside Reports: ‹ Reports over its own name (a phone too: its name, under the bar's "Reports") */
  const back = React.useContext(PageBack)
  const pt = phoneTitle || !!back
  /* (Dec 7) a phone: the bubbles on top scroll away with the list (like any iPhone app) — only the bar on top stays,
     and a list's group names pin right under it, so the screen is the list. (Dec 9) Unless the page pins its top
     (Today): then it stays, and what pins in the list pins under it */
  const ptop = 0
  const [pin, setPin] = React.useState(0)
  React.useLayoutEffect(() => {
    const el = topRef.current
    if (!pinTop || !el) { setPin(0); return }
    const phone = window.matchMedia('(max-width: 47.99rem)')
    const set = () => setPin(phone.matches ? Math.floor(el.getBoundingClientRect().height) : 0)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    phone.addEventListener('change', set)
    return () => { ro.disconnect(); phone.removeEventListener('change', set) }
  }, [pinTop, !!top])
  React.useLayoutEffect(() => {
    const el = headRef.current
    if (!el) { setHead(0); return }
    /* rounded down: what pins under it then tucks a hair under its edge, never leaving a thin slit the list shows through */
    const set = () => setHead(Math.floor(el.getBoundingClientRect().height))
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  React.useLayoutEffect(() => {
    const el = barRef.current
    if (!el) { setBar(0); return }
    const set = () => setBar(Math.floor(el.getBoundingClientRect().height))
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [!!(tabs || toolbar || find || sort)])
  return (
    <div className={cn('min-h-full pb-28 max-lg:pb-24', className)}>
      {/* centered: as wide as a laptop's screen at most — a big monitor gets even margins on both sides, so nothing is
          stretched edge to edge with big gaps in the rows (the top bar lines up with it) */}
      <div className={cn('mx-auto w-full', !wide && PAGE_MAX)} style={{ '--head': head + 'px', '--ptop': ptop + 'px', '--pin': pin + 'px' } as React.CSSProperties} data-page-frame>
        {/* the head stays where it is while the list scrolls under it (on a computer): the page's name, its button,
            the bubbles — and the toolbar right under them */}
        {/* on a phone the head is "contents" there: its bubbles scroll away with the list, only the top bar stays */}
        <div ref={headRef} className="bg-canvas max-md:contents lg:sticky lg:top-[var(--app-top,0px)] lg:z-[16]" data-page-head>
          {/* on a phone the bar on top already says which page this is — so no title here, only the line under it
              (when there is one: Today's "1 overdue" opens what's late) and the page's button */}
          <header className={cn('flex min-h-[3.75rem] items-start justify-between gap-6 pb-4 pt-6 max-lg:min-h-0 max-lg:pt-4 max-md:flex-col max-md:items-start max-md:gap-2.5 max-sm:pb-3 max-sm:pt-3', !actions && !sub && !pt && 'max-sm:hidden', PAGE_PX)}>
            <div className={cn('min-w-0', !sub && !pt && 'max-sm:hidden')}>
              {back && <button type="button" onClick={back.onClick} className="-ml-1 mb-0.5 inline-flex h-7 items-center gap-0.5 rounded-md pl-0.5 pr-1.5 text-[0.875rem] font-medium text-brand-600 transition-colors hover:text-brand-700" data-page-back><ChevronLeft className="h-4 w-4" strokeWidth={2.25} />{back.label}</button>}
              <h1 className={cn('font-display text-[2rem] font-bold leading-10 tracking-[-0.025em] text-ink', pt ? 'max-sm:text-[1.5rem] max-sm:leading-8' : 'max-sm:hidden')} data-page-title>{title}</h1>
              {sub && <div className="mt-1 max-w-[51.25rem] text-[0.84375rem] leading-snug text-muted max-sm:mt-0">{sub}</div>}
            </div>
            {/* (Dec 25) its buttons the same size and shape as every bar's (BAR_MAIN): pills 36px tall, ··· a circle; a phone:
                44px, the main one the whole width beside its ··· */}
            {actions && <div className="flex shrink-0 flex-wrap items-center gap-2 max-md:w-full [&>button]:rounded-full md:[&>button]:h-9 max-md:[&>button]:h-11 max-md:[&>button[data-variant=primary]]:flex-1" data-page-actions>{actions}</div>}
          </header>
          {top && <div ref={topRef} className={cn('pb-3.5 max-md:pb-2.5 max-md:pt-2', pinTop && 'max-md:sticky max-md:top-[var(--app-top,0px)] max-md:z-[14] max-md:bg-canvas max-md:pb-2.5 max-md:pt-2.5 max-md:shadow-[0_1px_0_var(--color-line)]', PAGE_PX)} data-page-top {...(pinTop ? { 'data-page-top-pinned': '' } : {})}>{top}</div>}
        </div>
        <div className={cn('flex flex-col gap-3.5', PAGE_PX)}>
          <div className={cn('flex items-start gap-4', aside && 'max-xl:flex-col max-xl:items-stretch')}>
            {bare ? (
              <div className="min-w-0 flex-1">{children}</div>
            ) : (
              /* (Dec 8) the same soft ground as Today's list (not a big white sheet): the bar on top white, as there.
                 (Dec 10) A phone: no ground at all — the filters' line and the list's one white card straight on the
                 page, as wide as the boxes on top (never a box in a box) */
              <section className="min-w-0 flex-1 overflow-clip max-md:overflow-visible" style={{ '--bar': bar + 'px', '--sheet-bg': 'var(--color-white)' } as React.CSSProperties} data-page-sheet>
                {(tabs || toolbar || find || sort) && (
                  <div ref={barRef} className={cn('md:sticky md:top-[var(--app-top,0px)] lg:top-[calc(var(--app-top,0px)+var(--head,0px))] md:z-[15] flex min-h-[3.25rem] items-center gap-2 bg-canvas pb-3 pt-0.5 max-md:bg-transparent max-sm:has-[[data-bar-phone-empty]]:hidden', PHONE_BAR, top ? 'max-md:pt-0' : 'max-md:pt-3')} data-page-bar>
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2" data-bar-main>
                      {tabs && <ChipTabs value={tab as string} onChange={(k) => onTab?.(k)} items={tabs} />}
                      {toolbar}
                      {find && <ToolbarSearch value={find.value} onChange={find.onChange} placeholder={find.placeholder} className={find.phone ? (find.inline ? 'max-md:h-11 max-md:w-auto max-md:min-w-0 max-md:flex-1' : undefined) : 'max-md:hidden'} />}
                    </div>
                    {sort && <div className="contents" data-bar-sort>{sort}</div>}
                  </div>
                )}
                {/* (Dec 8, 18:30) the list in one white box on the soft ground — the same as Today's boxes (white here and
                    there, not all beige) */}
                <div className={flat ? undefined : 'overflow-clip rounded-[0.875rem] border border-line bg-pure max-md:m-0 [&_[data-band]]:bg-[#faf8f4] [&_[data-band-rest]]:bg-[#faf8f4] [&_[data-band]:first-child]:border-t-0'} style={{ '--sheet-bg': 'var(--color-pure)' } as React.CSSProperties} data-page-box>{children}</div>
              </section>
            )}
            {aside}
          </div>
        </div>
      </div>
    </div>
  )
}

/** a white card with an optional bold title */
export function Card({ title, count, right, sub, children, className, pad = true, id }: { title?: React.ReactNode; count?: number | string; right?: React.ReactNode; sub?: React.ReactNode; children?: React.ReactNode; className?: string; pad?: boolean; id?: string }) {
  return (
    <section id={id} className={cn('min-w-0 overflow-clip rounded-[1rem] border border-[#ebe6dd] bg-white shadow-card', className)}>
      {title && (
        <div className={cn('flex items-start justify-between gap-3 pb-3 pt-4', PX)}>
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-[1rem] font-semibold tracking-[-0.01em] text-ink">
              {title}
              {count !== undefined && <CountPill>{count}</CountPill>}
            </h2>
            {sub && <div className="mt-0.5 text-[0.8125rem] text-muted">{sub}</div>}
          </div>
          {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
        </div>
      )}
      <div className={cn(pad && !title && 'pt-1')}>{children}</div>
    </section>
  )
}

/** a day, a week or a month, with its arrows (the Schedule, Where the crews are); not today's: Today, to come back */
export function DateStep({ label, onBack, onForward, today }: { label: string; onBack: () => void; onForward?: () => void; today?: () => void }) {
  const arrow = 'inline-flex h-9 w-9 items-center justify-center text-ink-2 hover:bg-wash disabled:text-faint/50 disabled:hover:bg-transparent max-md:h-11 max-md:w-11'
  return (
    <>
      <div className="flex items-center overflow-hidden rounded-[0.625rem] border border-line bg-white max-md:flex-1" data-date-step>
        <button type="button" aria-label="Back" onClick={onBack} className={arrow} data-date-back><ChevronLeft className="h-4 w-4" /></button>
        <span className="inline-flex h-9 min-w-[8.5rem] flex-1 items-center justify-center whitespace-nowrap border-x border-line px-3 text-[0.875rem] font-semibold text-ink max-md:h-11">{label}</span>
        <button type="button" aria-label="Forward" onClick={onForward} disabled={!onForward} className={arrow} data-date-forward><ChevronRight className="h-4 w-4" /></button>
      </div>
      {today && <button type="button" onClick={today} className="inline-flex h-9 items-center rounded-[0.625rem] border border-line bg-white px-3.5 text-[0.875rem] font-semibold text-ink-2 hover:bg-wash max-md:h-11" data-sched-today>Today</button>}
    </>
  )
}

/** a count next to a name: just the number, quiet (red only for problems) */
export function CountPill({ children, tone = 'info' }: { children: React.ReactNode; tone?: Tone }) {
  return <span className={cn('text-[0.8125rem] font-medium tnum', tone === 'bad' ? 'text-bad-600' : 'text-faint')}>{children}</span>
}

/** tabs as chips — the one you're on is blue */
export function ChipTabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; count?: number; tone?: Tone }[] }) {
  return (
    /* (Dec 24) one row, everywhere — a phone slides it sideways rather than stacking rows of them */
    <div className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto" role="tablist">
      {items.map((it) => {
        const on = it.key === value
        return (
          <button
            key={it.key}
            role="tab"
            aria-selected={on}
            onClick={() => onChange(it.key)}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[0.84375rem] font-semibold transition-colors',
              on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-2 hover:border-[#d1cbc0] hover:text-ink',
            )}
          >
            {it.label}
            {it.count !== undefined && <span className={cn('text-[0.78125rem] font-semibold tnum', on ? 'text-brand-600' : it.tone === 'bad' ? 'text-bad-600' : 'text-faint')}>{it.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
/** kept for older callers */
export const Tabs = ChipTabs

/* ---------------- filters on top ---------------- */
export function Filter<T extends string>({
  label, value, options, onChange, allLabel = 'All', width = 240, dflt = 'all', icon,
}: {
  label: string
  value: T | 'all'
  options: { key: T; label: string; hint?: string }[]
  onChange: (v: T | 'all') => void
  allLabel?: string
  width?: number
  /** the value that counts as "no filter" */
  dflt?: string
  icon?: React.ReactNode
}) {
  const cur = options.find((o) => o.key === value)
  const set = value !== dflt
  /* a phone: it opens on a tap, never when a finger scrolling the page happens to start on it */
  const tap = useTapOpen()
  return (
    <DM.Root modal={false} open={tap.open} onOpenChange={tap.onOpenChange}>
      <DM.Trigger asChild {...tap.trigger}>
        {/* (Dec 10) a phone: as tall as Today's buttons, and short — its name alone ("Client") while it's All, what's
            picked alone ("Forest Circle LLC", blue) once it's set; no mark. They share the line evenly, a long name
            wraps (never cut with "…") */}
        <button
          aria-label={`${label}: ${cur?.label || allLabel}`}
          className={cn(
            /* (Dec 23, v19) a light pill: white, a thin joint around it — set, it turns cobalt-soft */
            'inline-flex h-9 max-w-[17.5rem] items-center gap-1.5 rounded-full border px-3.5 text-[0.84375rem] transition-colors [&_svg]:h-4 [&_svg]:w-4 max-md:h-auto max-md:min-h-10 max-md:max-w-full max-md:flex-auto max-md:justify-center max-md:py-1.5 max-md:text-[0.9375rem]',
            set ? 'border-brand-200 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-2 hover:border-[#cfc9be] hover:bg-[#cdc7bc]',
          )}
          data-filter={label}
          data-filter-set={set ? '' : undefined}
        >
          {icon && <span className={cn('shrink-0 max-md:hidden', set ? 'text-brand-600' : 'text-faint')}>{icon}</span>}
          <span className={cn(set ? 'text-brand-700/80 max-md:hidden' : 'text-muted max-md:text-ink-2')}>{label}</span>
          <span className={cn('truncate font-semibold max-md:whitespace-normal max-md:text-left max-md:leading-snug', !set && 'max-md:hidden')}>{cur?.label || allLabel}</span>
          <ChevronDown className="shrink-0 opacity-50" />
        </button>
      </DM.Trigger>
      <DM.Portal>
        <DM.Content {...scrollHere} align="start" sideOffset={6} className="scroll-soft z-[300] max-h-[min(26.25rem,70vh)] overflow-y-auto rounded-xl border border-line bg-white p-1.5 shadow-pop animate-pop-in" style={{ width }}>
          {[{ key: 'all' as const, label: allLabel }, ...options].map((o) => (
            <DM.Item
              key={o.key}
              onSelect={() => onChange(o.key as T | 'all')}
              className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[0.875rem] text-ink-2 outline-none data-[highlighted]:bg-brand-50 data-[highlighted]:text-ink"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{o.label}</span>
                {'hint' in o && o.hint && <span className="block truncate text-[0.78125rem] text-muted">{o.hint}</span>}
              </span>
              {value === o.key && <Check className="h-4 w-4 text-brand-600" strokeWidth={2.4} />}
            </DM.Item>
          ))}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  )
}

export function ClearFilters({ show, onClear }: { show: boolean; onClear: () => void }) {
  if (!show) return null
  return (
    <button onClick={onClear} className="inline-flex h-9 items-center gap-1 rounded-[0.625rem] px-2.5 text-[0.84375rem] font-semibold text-brand-600 hover:bg-brand-50 max-md:h-10 max-md:text-[0.9375rem]" data-filters-clear>
      <X className="h-4 w-4" /> Clear
    </button>
  )
}

export function ToolbarSearch({ value, onChange, placeholder, className }: { value: string; onChange: (v: string) => void; placeholder: string; className?: string }) {
  return <SearchField value={value} onChange={onChange} placeholder={placeholder} className={cn('ml-auto h-9 w-[15rem] rounded-full border-line shadow-none max-md:ml-0 max-md:w-full [&_input]:text-[0.84375rem]', className)} />
}

/* ================= the list inside a card ================= */
const DOT: Record<Tone, string> = { bad: 'bg-bad-500', warn: 'bg-warn-500', ok: 'bg-ok-500', info: 'bg-brand-600', vio: 'bg-vio-500', neutral: 'bg-faint' }

/** columns that share a row the same way on every page, on a laptop or a full-screen monitor: each column gets the room
 *  its content needs (in rem), and what's left over is shared out evenly between them — so the space from one column to
 *  the next is about the same everywhere, never one huge gap after the first column. A last column that's pinned to the
 *  right (a date, an amount) keeps just its own room, so its gap isn't doubled. Set it on the list as --cols-xl and
 *  put EVEN on the head and the rows; below xl the list keeps its own columns. */
export function evenCols(widths: number[], o: { fixedLast?: boolean; gap?: number } = {}): string {
  const gap = o.gap ?? 1.5
  const n = widths.length
  const share = o.fixedLast ? n - 1 : n
  const used = widths.reduce((a, b) => a + b, 0) + (n - 1) * gap
  const slack = `max(0rem, (100% - ${used}rem) / ${share})`
  return widths.map((w, i) => (o.fixedLast && i === n - 1 ? `${w}rem` : `minmax(0, calc(${w}rem + ${slack}))`)).join(' ')
}
export const EVEN = 'xl:grid-cols-[var(--cols-xl)]'
export const evenVars = (widths: number[], o?: { fixedLast?: boolean; gap?: number }) => ({ '--cols-xl': evenCols(widths, o) }) as React.CSSProperties
/** every line of every list is the same height — one line or two */
export const ROW_H = 'min-h-[3rem]'

/** a list's column names, on top: easy to read (dark gray, semibold, near the size of the rows), pinned while the rows
 *  scroll. Its line under it is the first row's (or band's) line — every line in a list is the same one line. */
export const HEAD_ROW = 'h-10 items-center bg-[var(--sheet-bg,var(--color-white))] text-[0.8125rem] font-semibold text-ink-2 shadow-[0_0.0625rem_0_var(--color-line)]'
/** THE band — a section's name in every list, on every screen (Nov 26: light, never dark green): a soft beige band the
 *  full width, the name in dark capitals, how many after it (a status on Projects and Estimates, a part of the day on
 *  Today, a floor on a scope, a category on Items, "To fix" in a window). A status says its own color with its small
 *  mark. One look everywhere — a list never has its own. A quiet link on the right if any. */
export const BAND = 'flex min-h-[2.125rem] items-center gap-2 border-t border-line bg-wash text-ink'
/** a band's name: as it's written ("14 Cannon", not capitals), semibold, dark — the same on every list */
export const BAND_LABEL = 'min-w-0 truncate text-[0.875rem] font-semibold leading-5 text-ink'
/** something to press on a band (a link, an arrow): gray until pointed at */
export const BAND_LINK = 'text-muted transition hover:text-ink'
/** how many in a group, after its name */
export function BandCount({ n, green }: { n: number; /** (a group inside a group — the same gray now) */ sub?: boolean; /** on the green band */ green?: boolean }) {
  return <span className={cn('shrink-0 text-[0.75rem] font-semibold leading-none tnum', green ? 'text-muted' : 'text-muted')} data-band-count>{n}</span>
}
/** (Nov 26) the green band — only where a project's sheet is read like a document, a few sections each with a lot under
 *  it: a scope of work's floors, the tile and materials, the progress. Never on a list of records (Projects, Estimates)
 *  or where groups come one after another (Billing): those are the soft band */
/* (Dec 3) soft: a light sage band, its name in Cobblestone's dark green — still the scope's green, without the dark block
   against the light rows */
/* (Dec 25, Jacob: "every page consistent") the one band here too — a floor's name as written, no capitals, no green */
export const BAND_GREEN = BAND
export const BAND_GREEN_LABEL = 'min-w-0 break-words text-[0.875rem] font-semibold leading-5 text-ink'
/** a group's band stays on top while its rows scroll by — under the column names on a computer, under the boxes on top
 *  on a phone — so you always see which group you're in (Projects, Estimates, Today: the same) */
/* (under the column names — a list without them says --colhead: 0px) */
export const GROUP_STICKY = 'sticky z-[4] top-[calc(var(--app-top,0px)+var(--ptop,0px))] md:top-[calc(var(--app-top,0px)+var(--bar,0px)+var(--colhead,2.5rem))] lg:top-[calc(var(--app-top,0px)+var(--head,0px)+var(--bar,0px)+var(--colhead,2.5rem))]'
export function Group({ label, count, tone, open = true, onToggle, right, strong, sticky }: { label: string; count?: number; tone?: Tone; open?: boolean; onToggle?: () => void; hint?: React.ReactNode; right?: React.ReactNode; strong?: boolean; /** stays on top while its rows scroll by */ sticky?: boolean }) {
  return (
    <div className={cn(BAND, PX, sticky && GROUP_STICKY)} data-group-tone={tone || 'neutral'} data-band data-strong={strong || undefined}>
      <button onClick={onToggle} disabled={!onToggle} className="inline-flex min-w-0 items-center gap-2 text-left disabled:cursor-default">
        <span className={BAND_LABEL}>{label}</span>
        {count !== undefined && <BandCount n={count} />}
        {onToggle && (open ? <ChevronDown className="h-3.5 w-3.5 self-center text-muted" /> : <ChevronRight className="h-3.5 w-3.5 self-center text-muted" />)}
      </button>
      {right && <div className={cn('ml-auto flex items-center gap-2', BAND_LINK)}>{right}</div>}
    </div>
  )
}

/** one row of a list. lead = the visual anchor; children = the aligned facts on the right */
export function Row({ lead, title, meta, children, onClick, className, dim, leaving }: {
  lead?: React.ReactNode
  title: React.ReactNode
  meta?: React.ReactNode
  children?: React.ReactNode
  onClick?: () => void
  className?: string
  dim?: boolean
  tall?: boolean
  leaving?: boolean
}) {
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onClick() } : undefined}
      className={cn(
        'group/row relative flex min-h-[3rem] items-center gap-3 border-t border-line-2 py-1.5 transition-colors',
        PX,
        onClick && 'cursor-pointer row-hover focus-visible:outline-none',
        dim && 'opacity-70',
        leaving && 'row-out',
        className,
      )}
    >
      {lead && <div className="shrink-0">{lead}</div>}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[0.875rem] font-semibold leading-5 text-ink">{title}</div>
        {meta && <div className="mt-0.5 flex min-w-0 items-center gap-x-3 gap-y-1 overflow-hidden text-[0.78125rem] leading-[1.125rem] text-muted">{meta}</div>}
      </div>
      {children}
    </div>
  )
}

/** a fixed-width slot on the right of a row, so facts line up from row to row */
export function Col({ w, children, className, right }: { w: number; children?: React.ReactNode; className?: string; right?: boolean }) {
  return (
    <div className={cn('shrink-0', right && 'text-right', className)} style={{ width: `${w / 16}rem` }}>
      {children}
    </div>
  )
}

/** a small fact in a meta line: an icon and a few words */
export function Meta({ icon, children, tone, className }: { icon?: React.ReactNode; children: React.ReactNode; tone?: Tone; className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 shrink items-center gap-1.5 [&_svg]:h-[0.9375rem] [&_svg]:w-[0.9375rem] [&_svg]:shrink-0', tone === 'bad' ? 'font-medium text-bad-600' : tone === 'warn' ? 'text-warn-700' : tone === 'ok' ? 'text-ok-700' : tone === 'info' ? 'text-brand-700' : '', className)}>
      {icon && <span className={cn('inline-flex', !tone && 'text-faint')}>{icon}</span>}
      <span className="truncate">{children}</span>
    </span>
  )
}

/** progress as a ring with the number inside — the anchor for projects */
export function ProgressRing({ pct, size = 40, tone = 'info', label }: { pct: number; size?: number; tone?: Tone; label?: React.ReactNode }) {
  const sw = size >= 44 ? 4 : 3.5
  const r = (size - sw) / 2
  const c = 2 * Math.PI * r
  const color = { info: '#2650cf', ok: '#2e9e62', warn: '#dd8c16', bad: '#d9493b', vio: '#7462d8', neutral: '#9aa1ad' }[tone]
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8eaee" strokeWidth={sw} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, pct)) / 100)} />
      </svg>
      <span className={cn('absolute font-bold tnum text-ink', size >= 44 ? 'text-[0.71875rem]' : 'text-[0.65625rem]')}>{label ?? `${Math.round(pct)}%`}</span>
    </span>
  )
}

/** people, overlapping */
export function AvatarStack({ who, size = 26, max = 3 }: { who: PersonKey[]; size?: number; max?: number }) {
  const shown = who.slice(0, max)
  return (
    <span className="inline-flex items-center">
      {shown.map((p, i) => <Avatar key={p + i} who={p} size={size} ring className={cn(i > 0 && '-ml-2')} />)}
      {who.length > max && <span className="-ml-2 inline-flex items-center justify-center rounded-full bg-wash-2 text-[0.6875rem] font-bold text-muted ring-2 ring-white" style={{ width: size, height: size }}>+{who.length - max}</span>}
    </span>
  )
}

/** one checklist step as a pill: done, partly, waiting, not yet, a problem, or not needed */
export type StepState = 'yes' | 'part' | 'wait' | 'no' | 'bad' | 'na'

export function EmptyState({ title, sub, action, icon }: { title: string; sub?: string; action?: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center border-t border-line-2 px-6 py-16 text-center">
      {icon && <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 [&_svg]:h-6 [&_svg]:w-6">{icon}</span>}
      <div className="text-[1rem] font-semibold text-ink">{title}</div>
      {sub && <div className="mt-1 max-w-sm text-[0.875rem] text-muted">{sub}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

/* ================= the bubbles on top of a page: each status, its count, one tap to filter =================
 * Calm: white tiles, every little icon the same quiet gray (red only for a problem), and the one you're on in the app's
 * one blue. On a phone they're one white panel with thin lines between them — every one in sight, every row filled. */
export type BubbleColor = 'blue' | 'violet' | 'green' | 'amber' | 'red' | 'rose' | 'teal' | 'slate' | 'orange' | 'cyan' | 'indigo'
export const BC: Record<BubbleColor, { tint: string; solid: string }> = {
  blue: { tint: '#eaf0fc', solid: '#2650cf' },
  indigo: { tint: '#eeeffc', solid: '#4b4fc6' },
  violet: { tint: '#f1eefb', solid: '#6b55c9' },
  green: { tint: '#e9f5ee', solid: '#23854f' },
  amber: { tint: '#fbf2e2', solid: '#b06a0c' },
  red: { tint: '#fbecea', solid: '#c03a2d' },
  rose: { tint: '#fbecf1', solid: '#b83a5e' },
  teal: { tint: '#e7f4f2', solid: '#1a8073' },
  slate: { tint: '#eeeae3', solid: '#4a5464' },
  orange: { tint: '#fcefe6', solid: '#c25a1a' },
  cyan: { tint: '#e6f3f8', solid: '#1a7c9c' },
}
export function StatusBand({ color, icon, label, count, sticky = true, attrs }: { color: BubbleColor; icon?: React.ReactNode; label: string; count?: number; sticky?: boolean; attrs?: Record<string, string> }) {
  const c = BC[color] || QUIET
  /* (Dec 9, 23:39) just a touch of color: its mark in its box's color, its name dark. (Dec 24, Jacob: "keep everything
     consistent… very, very clean") the same quiet band as every other list's — no tint of its own */
  return (
    <div className={cn(BAND, PX, sticky && GROUP_STICKY)} data-band data-strong data-band-color={color} {...attrs}>
      {icon && <span className="inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center text-faint [&_svg]:h-[0.9375rem] [&_svg]:w-[0.9375rem]" aria-hidden data-band-mark data-band-hue={c.solid}>{icon}</span>}
      <span className={BAND_LABEL}>{label}</span>
      {count !== undefined && <BandCount n={count} />}
    </div>
  )
}
/** a little color, not a lot: each status its own soft color — its icon on a computer, a small dot on a phone, and the
 *  picked one in its own soft shade */
const QUIET = { tint: '#f1efea', solid: '#646a74' }
export type Bubble = { key: string; label: string; /** its name on a phone, where they're all on one row ("Waiting") */ short?: string; count: React.ReactNode; sub?: React.ReactNode; subBad?: boolean; icon: React.ReactNode; color: BubbleColor; on?: boolean; onClick?: () => void; gapBefore?: boolean; plainBefore?: boolean }
/** a phone's panel: up to four in a row (Today's five too); six go three by two; with five or seven the first ("All")
 *  is twice as tall, so the rest fill two even rows — never a row left part empty */
export function phoneGrid(n: number, row?: boolean, four?: boolean): { cols: number; tall: boolean } {
  if (n <= 3 || (row && n <= 5)) return { cols: Math.max(1, n), tall: false }
  if (n === 4) return { cols: four || row ? 4 : 2, tall: false }
  if (n === 5) return { cols: 3, tall: true }
  if (n === 6) return { cols: 3, tall: false }
  if (n === 7) return { cols: 4, tall: true }
  if (n === 8) return { cols: 4, tall: false }
  return { cols: 3, tall: (n - 1) % 3 === 0 }
}
export function Bubbles({ items, arrows, wrap, four, row, big }: { items: Bubble[]; arrows?: boolean; wrap?: boolean; /** on a phone, four a row */ four?: boolean; /** on a phone, all on one row with their short names (Today's) */ row?: boolean; /** (every page's are soft now — the same boxes on top of every page) */ soft?: boolean
  /** (Dec 7) a computer: a little taller, the number big beside its name (Today beside its list) */ big?: boolean }) {
  /* one look on every page: the picked one in its own soft color, never a solid block */
  const soft = true
  const g = phoneGrid(items.length, row, four)
  /* (Dec 9) a phone, three on one row (Today's): one slim line each, the number beside its name — they stay in place on
     top. More (Projects', Estimates'): the number over its short name, as before */
  const inline = !!row && items.length <= 3
  return (
    <div
      className={cn(
        /* (Dec 23, v19) one strip of tiles set with thin joints — the same on a computer as on a phone */
        wrap ? 'grid grid-cols-[repeat(auto-fill,minmax(9.375rem,1fr))] gap-px overflow-hidden rounded-[0.875rem] border border-line bg-line' : 'no-scrollbar flex items-stretch gap-px overflow-x-auto rounded-[0.875rem] border border-line bg-line',
        'max-sm:m-0 max-sm:grid max-sm:auto-rows-fr max-sm:grid-cols-[repeat(var(--cols),minmax(0,1fr))] max-sm:gap-px max-sm:overflow-hidden max-sm:rounded-[0.875rem] max-sm:border max-sm:border-line max-sm:bg-line max-sm:p-0',
      )}
      style={{ '--cols': g.cols } as React.CSSProperties}
      role="tablist"
      data-bubbles
      data-phone-cols={g.cols}
    >
      {items.map((b, i) => {
        /* (Dec 25, Jacob: "you have like a little color, like on the icon. I happen to be liking it. I think it gives a
           little more clarity") each box keeps its own little color: its icon always, the picked one's tint too */
        const c = BC[b.color] || QUIET
        const tall = i === 0 && g.tall
        /* every bubble always shows, even at 0 — they're the shape of the page, and the same every day */
        return (
          <React.Fragment key={b.key}>
            {/* (a gap before one: a wider joint) */}
            <button
              role="tab"
              aria-selected={!!b.on}
              onClick={b.onClick}
              disabled={!b.onClick}
              data-bubble={b.key}
              data-tall={tall || undefined}
              className={cn(
                /* a computer: a tile of its own — with many (seven), the icon small in the corner so every name shows */
                'group relative flex h-[3.5rem] flex-1 basis-0 items-center gap-2.5 overflow-hidden border-0 px-3 text-left transition-colors duration-150 disabled:cursor-default', items.length >= 8 ? 'min-w-[5.5rem]' : items.length >= 7 ? 'min-w-[6.5rem]' : 'min-w-[9.375rem]',
                /* (Dec 23) a tablet with many: a long name goes on to a second line — never cut with "…" */
                'sm:max-lg:h-auto sm:max-lg:min-h-[3.5rem] sm:max-lg:py-2 sm:max-lg:[&_[data-bubble-text]>span]:whitespace-normal sm:max-lg:[&_[data-bubble-text]>span]:[overflow:visible] sm:max-lg:[&_[data-bubble-text]>span]:pr-4',
                b.gapBefore && i > 0 && !wrap && 'sm:ml-[0.1875rem]',
                /* a phone: a cell of the panel — the number, its name under it, no icon */
                'max-sm:h-auto max-sm:min-h-[3.375rem] max-sm:min-w-0 max-sm:flex-col max-sm:items-start max-sm:justify-start max-sm:gap-0 max-sm:rounded-none max-sm:border-0 max-sm:px-2.5 max-sm:py-2',
                tall && 'max-sm:row-span-2 max-sm:justify-center',
                g.cols >= 4 && !row && '[@media(max-width:24rem)]:px-2',
                big && 'sm:h-[3.75rem] sm:px-4',
                /* (Jan 1) only Today's three are in the middle of their box; on every other page a box reads from the left */
                inline && 'max-sm:items-center max-sm:justify-center max-sm:px-1 max-sm:text-center [@media(max-width:22rem)]:px-0.5', row && !inline && g.cols >= 4 && 'max-sm:pl-2 max-sm:pr-0.5',
                inline && 'max-sm:min-h-[2.75rem] max-sm:flex-row max-sm:py-1',
                b.on
                  ? soft
                    ? 'text-ink'
                    : 'border-transparent bg-[#2650cf] text-white shadow-[0_10px_22px_-14px_#2650cf] max-sm:shadow-none'
                  : 'bg-white enabled:hover:bg-[#cdc7bc]',
              )}
              /* the picked one on a list page: its own soft color */
              /* the picked one: its soft color, a line of its color along its bottom */
              style={b.on && soft ? { background: c.tint, boxShadow: `inset 0 -2px 0 ${c.solid}` } : undefined}
            >
              {/* its icon small in the corner — the same on every page, however many there are. (Dec 24, Jacob: "too many
                  colors") a quiet gray mark, no colored square; the picked one's in its color */}
              <span className="flex shrink-0 items-center justify-center max-sm:hidden sm:absolute sm:right-2.5 sm:top-2.5 sm:h-4 sm:w-4 sm:[&_svg]:h-[0.875rem] sm:[&_svg]:w-[0.875rem]" style={b.on ? (soft ? { color: c.solid } : { color: '#fff' }) : { color: c === QUIET ? '#b5afa4' : c.solid, opacity: 0.85 }} data-bubble-icon>
                {b.icon}
              </span>
              {/* a phone: a small dot of its color in the corner — a little color, and the name keeps its whole width */}
              {/* (Today's row has its icon before the number instead — one color mark, not two) */}
              {/* (Dec 24, Jacob: "too many colors") a phone: no colored dot in the corner — the picked one has its color */}
              {/* just the number and the name — nothing else crowds the top of the page */}
              <span className={cn('min-w-0 flex-1 max-sm:w-full max-sm:flex-none', big && 'sm:flex sm:items-baseline sm:gap-2.5', inline && 'max-sm:flex max-sm:items-baseline max-sm:justify-center max-sm:gap-1.5')} data-bubble-text>
                {/* a phone (Today's row): the same little color as on a computer — its icon, small, before the number */}
                {row ? (
                  <span className={cn('flex items-center max-sm:gap-1', inline && 'max-sm:justify-center')}>
                    {/* (a phone: just the number and its name — no colored icons, the top stays calm) */}
                    <span className={cn('display-num block text-[1.125rem] font-bold leading-5 sm:text-[1.375rem] sm:leading-6', big && 'sm:text-[1.75rem] sm:leading-8', b.on ? (soft ? '' : 'text-white') : 'text-ink')} style={b.on && soft ? { color: c.solid } : undefined} data-bubble-count>{b.count}</span>
                  </span>
                ) : <span className={cn('display-num block text-[1.125rem] font-bold leading-5 sm:text-[1.375rem] sm:leading-6', b.on ? (soft ? '' : 'text-white') : 'text-ink')} style={b.on && soft ? { color: c.solid } : undefined} data-bubble-count>{b.count}</span>}
                {row && b.short
                  ? <><span className={cn('block truncate text-[0.75rem] font-medium leading-4 max-sm:hidden', big && 'sm:text-[0.96875rem] sm:leading-5', b.on ? (soft ? 'text-ink' : 'text-white/90') : 'text-ink-2')}>{b.label}</span><span className={cn('block whitespace-nowrap font-medium sm:hidden', inline ? 'text-[0.875rem] leading-5 [@media(max-width:22rem)]:text-[0.8125rem]' : 'mt-0.5 text-[0.6875rem] leading-[0.875rem] [@media(max-width:22rem)]:text-[0.625rem]', b.on ? (soft ? 'text-ink' : 'text-white/90') : 'text-ink-2')}>{b.short}</span></>
                  /* (Dec 10) a small phone, four in a row: a hair smaller, so a word ("Confirmed") is never broken in two */
                  : <span className={cn('block truncate text-[0.75rem] font-medium leading-4 max-sm:mt-0.5 max-sm:text-[0.71875rem] max-sm:leading-[0.9375rem]', big && 'sm:text-[0.96875rem] sm:leading-5', inline ? 'max-sm:mt-0 max-sm:whitespace-nowrap max-sm:text-[0.875rem] max-sm:leading-5 [@media(max-width:22rem)]:text-[0.8125rem]' : row ? 'max-sm:whitespace-normal max-sm:text-[0.6875rem] max-sm:leading-[0.8125rem] [@media(max-width:22rem)]:text-[0.625rem]' : cn('max-sm:whitespace-normal max-sm:break-words', g.cols >= 4 && '[@media(max-width:24rem)]:text-[0.6875rem]'), b.on ? (soft ? 'text-ink' : 'text-white/90') : 'text-ink-2')}>{b.label}</span>}
              </span>
            </button>
          </React.Fragment>
        )
      })}
    </div>
  )
}

/* ================= table (for the few views that compare numbers) ================= */
export function Table({ children, minWidth, className, auto }: { children: React.ReactNode; minWidth?: number; className?: string; auto?: boolean }) {
  return (
    <div className={cn('scroll-soft overflow-x-auto xl:overflow-visible', className)}>
      <table className={cn('w-full border-separate border-spacing-0 text-left', !auto && 'table-fixed', minWidth && 'md:[min-width:var(--tmin)]')} style={minWidth ? ({ '--tmin': minWidth + 'px' } as React.CSSProperties) : undefined}>
        {children}
      </table>
    </div>
  )
}
const EDGE = 'first:pl-5 last:pr-5 max-sm:first:pl-4 max-sm:last:pr-4'
export function Th({ children, className, w, right, title, sort }: { children?: React.ReactNode; className?: string; w?: number | string; right?: boolean; title?: string
  /** tap the name: the table sorts by this column (again: the other way; a third time: its own order) */
  sort?: { k: string; on: Sort; onSort: (k: string) => void; kind?: SortCol['kind'] } }) {
  return (
    /* the same column names as every list (Projects, Estimates): dark gray, semibold, near the size of the rows */
    <th title={title} style={w !== undefined ? { width: w } : undefined} aria-sort={sort && sort.on?.k === sort.k ? (sort.on.dir === 1 ? 'ascending' : 'descending') : undefined} className={cn('h-10 whitespace-nowrap border-b border-line-2 bg-white px-3 text-[0.875rem] font-semibold text-[#363b45] xl:sticky xl:top-[calc(var(--app-top,0px)+var(--head,0px)+var(--bar,0px))] xl:z-[5]', EDGE, right && 'text-right', className)}>
      {sort && children ? <SortHead k={sort.k} sort={sort.on} onSort={sort.onSort} right={right} kind={sort.kind}>{children}</SortHead> : children}
    </th>
  )
}
export function Tr({ children, onClick, className, dim }: { children: React.ReactNode; onClick?: () => void; className?: string; dim?: boolean }) {
  return (
    <tr
      onClick={onClick}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onClick() } : undefined}
      tabIndex={onClick ? 0 : undefined}
      className={cn('group transition-colors [&>td]:border-b [&>td]:border-line-2', onClick && 'cursor-pointer row-hover focus-visible:outline-none', dim && 'text-muted', className)}
    >
      {children}
    </tr>
  )
}
export function Td({ children, className, right, colSpan }: { children?: React.ReactNode; className?: string; right?: boolean; colSpan?: number }) {
  return (
    <td colSpan={colSpan} className={cn('h-[3rem] px-3 py-1.5 align-middle text-[0.84375rem] text-ink-2', EDGE, right && 'text-right', className)}>
      {children}
    </td>
  )
}
/** a group heading inside a table.
 * It spans the columns with a second cell that phones hide, so hidden columns never come back as empty ones. */
const FIRST = 'pl-5 max-sm:pl-4'
export function GroupRow({ label, count, colSpan, open = true, onToggle, tone, hint, phoneSpan }: { label: string; count?: number; colSpan: number; open?: boolean; onToggle?: () => void; tone?: Tone; hint?: string
  /** (Dec 10) how many columns a phone shows — the band then goes the whole width there too, not just the first column */
  phoneSpan?: number }) {
  const phone = usePhone()
  return (
    <tr>
      {/* THE band, in a table: the same soft beige, dark capitals and count as every list's */}
      <td colSpan={phone && phoneSpan ? phoneSpan : undefined} className={cn('h-[2.125rem] whitespace-nowrap border-t border-line bg-wash py-0', FIRST)} data-group-tone={tone || 'neutral'} data-band>
        <button onClick={onToggle} disabled={!onToggle} className="inline-flex items-center gap-2 text-left disabled:cursor-default">
          <span className={BAND_LABEL}>{label}</span>
          {count !== undefined && <BandCount n={count} />}
          {onToggle && (open ? <ChevronDown className="h-3.5 w-3.5 self-center text-muted" /> : <ChevronRight className="h-3.5 w-3.5 self-center text-muted" />)}
        </button>
      </td>
      {colSpan > 1 && <td colSpan={colSpan - 1} className="border-t border-line bg-wash max-md:hidden" data-band-rest />}
    </tr>
  )
}
export function EmptyRow({ colSpan, title, sub, action, phoneSpan }: { colSpan: number; title: string; sub?: string; action?: React.ReactNode
  /** (Dec 10) how many columns a phone shows, when it's more than one — the words then go the whole width there too */
  phoneSpan?: number }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-6 py-16 text-center max-md:hidden">
        <div className="text-[1rem] font-semibold text-ink">{title}</div>
        {sub && <div className="mx-auto mt-1 max-w-sm text-[0.875rem] text-muted">{sub}</div>}
        {action && <div className="mt-4">{action}</div>}
      </td>
      <td colSpan={phoneSpan} className="px-4 py-12 text-center md:hidden">
        <div className="text-[1rem] font-semibold text-ink">{title}</div>
        {sub && <div className="mx-auto mt-1 max-w-sm text-[0.875rem] text-muted">{sub}</div>}
        {action && <div className="mt-4">{action}</div>}
      </td>
    </tr>
  )
}

/* ---------------- status: a soft tinted pill ---------------- */
const CHIP: Record<Tone, string> = {
  bad: 'bg-bad-50 text-bad-700', warn: 'bg-warn-50 text-warn-700', ok: 'bg-ok-50 text-ok-700', info: 'bg-brand-50 text-brand-700', vio: 'bg-vio-50 text-vio-600', neutral: 'bg-wash-2 text-ink-2',
}
/** where something stands, in a word or two: a small dot and the words in its color — no pill behind it. Red only for a
 *  problem. */
const WORD: Record<Tone, string> = { bad: 'text-bad-600', warn: 'text-warn-700', ok: 'text-ok-700', info: 'text-brand-700', vio: 'text-vio-600', neutral: 'text-ink-2' }
export function Status({ tone = 'neutral', children, className, plain }: { tone?: Tone; children: React.ReactNode; className?: string; plain?: boolean }) {
  return (
    <span className={cn('inline-flex h-6 min-w-0 max-w-full items-center gap-1.5 whitespace-nowrap text-[0.8125rem] font-medium', plain ? WORD.neutral : WORD[tone], className)}>
      <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT[plain ? 'neutral' : tone])} />
      <span className="truncate">{children}</span>
    </span>
  )
}
/* the old soft pills — kept for the few things that are a tag, not a state */
export const PILL = CHIP

/* ================= circles: every step a circle that fills — done is green with a check, a problem is red, waiting
 * is amber, whose turn it is is blue. "beside": the words next to each circle, in one line (the estimate); "below":
 * the words under each, in groups with a name over them (the project — every part of the job). ================= */
export type CircleState = 'done' | 'now' | 'wait' | 'bad' | 'later' | 'todo'
export type CircleStep = { key: string; label: string; sub?: string; state: CircleState; pct?: number; center?: React.ReactNode; mine?: boolean; attrs?: Record<string, string>
  /** whose step it is — their initials in a small circle before the line under the name */
  who?: PersonKey
  /** a gate: it can't start until what's before it is done — a dashed ring with a lock */
  lock?: boolean
  /** while it's the one going on: how far it's got (0–100) — the line after it fills that far, like a parcel's
   *  tracking line */
  link?: number }
/* blue is "your turn" (and where the project is) — someone else's open step is a dark ring: to do */
const C_ARC: Record<CircleState, string> = { done: '#2c8a5b', now: '#2650cf', wait: '#d98c0b', bad: '#d7342a', later: '#cfc8bc', todo: '#3f4654' }

/** the line between two circles: green as far as the work has got, gray after it. Between steps that are simply done
 *  or not, it's all or nothing; only the project's own line (one stage after another, each with a real "how far") moves
 *  part of the way into the next stage, like a parcel's tracking line. It grows into place when it first shows. */
export function Link({ pct, className, style }: { pct: number; className?: string; style?: React.CSSProperties }) {
  const p = Math.max(0, Math.min(100, Math.round(pct)))
  return (
    <span aria-hidden data-link={p} className={cn('relative block overflow-hidden rounded-full bg-wash-3', className)} style={style}>
      {p > 0 && <span className="line-grow absolute inset-y-0 left-0 rounded-full bg-[#2c8a5b] transition-[width] duration-700 ease-out" style={{ width: `${p}%` }} />}
    </span>
  )
}

/** one circle, always whole: green and full with a check when done, red with ! for a problem, else a full ring in the
 *  step's color — blue your turn, dark someone else's, amber waiting on someone outside, light gray not yet. Never a
 *  part of a ring (it reads as a circle cut off); how far a part has got is said in words beside it. */
const C_RING: Record<CircleState, string> = { done: '#2c8a5b', now: '#2650cf', wait: '#d98c0b', bad: '#d7342a', later: '#d9d3c9', todo: '#3f4654' }
export function Circle({ st, size = 36, on, solid }: { st: CircleStep; size?: number; on?: boolean; /** "where it's up to": filled blue, breathing */ solid?: boolean }) {
  const w = size >= 34 ? 3 : 2.5
  const r = (size - w) / 2
  if (st.lock) {
    return (
      <span className="relative inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size }} data-lock>
        <svg width={size} height={size} aria-hidden><circle cx={size / 2} cy={size / 2} r={r} fill="#faf8f4" stroke="#bdb5a8" strokeWidth={1.6} strokeDasharray="3.2 3" /></svg>
        <Lock className="absolute h-3.5 w-3.5 text-[#8b8478]" strokeWidth={2.4} />
      </span>
    )
  }
  const filled = st.state === 'done' || st.state === 'bad' || (!!solid && st.state === 'now')
  const txt = size >= 34 ? 'text-[0.6875rem]' : 'text-[0.625rem]'
  return (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center rounded-full transition-shadow', on && 'shadow-[0_0_0_0.25rem_rgba(38,80,207,.16)]', solid && st.state === 'now' && 'animate-pulse-ring')} style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={filled ? size / 2 : r} fill={filled ? C_ARC[st.state] : '#fff'} stroke={filled ? 'none' : C_RING[st.state]} strokeWidth={w} />
      </svg>
      <span className={cn('absolute inset-0 flex items-center justify-center font-bold tnum leading-none', txt, filled ? 'text-white' : st.state === 'now' ? 'text-brand-700' : st.state === 'wait' ? 'text-warn-700' : st.state === 'todo' ? 'text-ink-2' : 'text-faint')}>
        {st.state === 'done' ? <Check className={size >= 34 ? 'h-4 w-4' : 'h-3.5 w-3.5'} strokeWidth={3.2} /> : st.state === 'bad' ? '!' : st.center}
      </span>
      {st.mine && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-brand-600 ring-2 ring-white" aria-label="Your turn" />}
    </span>
  )
}

/** how many lines a page, as picked last on this device */
export const PAGE_SIZES = [25, 50, 100]
export function usePageSize(): [number, (n: number) => void] {
  const [n, setN] = React.useState(() => { try { const v = Number(localStorage.getItem('tileos-page-size')); return PAGE_SIZES.includes(v) ? v : 25 } catch { return 25 } })
  return [n, (v) => { setN(v); try { localStorage.setItem('tileos-page-size', String(v)) } catch { /* this time only */ } }]
}
/** (Dec 26, Jacob: "make some pages on it… an option how many you want on a page") a long list, a page at a time: how
 *  many a page, "1–25 of 197" and the two arrows, at its foot. A short one: nothing */
export function Pager({ at, total, onAt, size, onSize }: { at: number; total: number; onAt: (n: number) => void; size: number; onSize: (n: number) => void }) {
  if (total <= PAGE_SIZES[0]) return null
  const last = Math.ceil(total / size) - 1
  const go = (n: number, el: HTMLElement) => { onAt(n); let x: HTMLElement | null = el.parentElement; while (x) { if (x.scrollTop) x.scrollTop = 0; x = x.parentElement } }
  const B = 'inline-flex h-9 w-9 items-center justify-center rounded-[0.625rem] border border-line bg-white text-ink-2 transition-colors hover:bg-wash disabled:opacity-35 disabled:hover:bg-white'
  return (
    <div className="flex items-center gap-3 border-t border-line-2 px-5 py-2.5 max-md:px-4" data-pager>
      <label className="relative mr-auto inline-flex h-9 items-center rounded-[0.625rem] border border-line bg-white text-[0.875rem] text-ink-2 transition-colors hover:bg-wash">
        <select value={size} onChange={(e) => { onSize(Number(e.target.value)); onAt(0) }} aria-label="How many on a page" className="h-full cursor-pointer appearance-none bg-transparent pl-3 pr-8 outline-none" data-pager-size>{PAGE_SIZES.map((n) => <option key={n} value={n}>{n} a page</option>)}</select>
        <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-faint" aria-hidden />
      </label>
      <span className="text-[0.875rem] tnum text-muted" data-pager-at>{at * size + 1}–{Math.min(total, (at + 1) * size)} of {total}</span>
      <button type="button" className={B} disabled={at <= 0} aria-label="The page before" onClick={(e) => go(at - 1, e.currentTarget)} data-pager-prev><ChevronLeft className="h-4 w-4" /></button>
      <button type="button" className={B} disabled={at >= last} aria-label="The next page" onClick={(e) => go(at + 1, e.currentTarget)} data-pager-next><ChevronRight className="h-4 w-4" /></button>
    </div>
  )
}
