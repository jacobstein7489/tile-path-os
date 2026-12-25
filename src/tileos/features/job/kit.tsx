/* One look for every tab of the project window — plain white sheets, the Estimates page's calm:
 *   Strip   — the few numbers on top, big and plain (with an optional line of buttons under them)
 *   Section — a sheet: its name (and a count) on a plain header with its buttons, then its lines
 *   Group   — a light grey band inside a sheet ("Kitchen", "Yakov", "Setting")
 * (Only the Scope of work keeps Cobblestone's green bands — it reads like the printed document.)
 *   ROW     — the to-do grid: mark · what · who · when · button, every column the same width on every row
 *   Who     — a person, the same everywhere: plain initials and their first name ("You" for you)
 * Colour is kept for what needs it: red for a problem; everything else is ink and grey. */
import * as React from 'react'
import { useStore, meOf } from '@/tileos/store'
import { Avatar } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { BAND_GREEN, BAND_GREEN_LABEL, BandCount } from '@/tileos/components/ui/page'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'

/** Cobblestone's green — the bands on the scope of work */
export const GREEN = '#2c4a3e'
/** (Dec 3) the bars' green — a step softer than the band's, so a column of them doesn't shout */
export const BAR_GREEN = '#3f6b58'
/** (Dec 2) how far something is, the same small bar everywhere on a project (the Scope of work, Progress, the daily
 *  update, a wall's window): Cobblestone's green on a warm gray track — no blue, no bright green. Given `from` (where it
 *  was before that day): what was there already lighter, what that day added in the full green */
export function ProgBar({ pct, from, className }: { pct: number; from?: number; className?: string }) {
  const to = Math.max(0, Math.min(100, Math.round(pct || 0)))
  const f = from === undefined ? 0 : Math.max(0, Math.min(to, Math.round(from)))
  return (
    <span className={cn('relative block h-1.5 shrink-0 overflow-hidden rounded-full bg-[#e5dfd5]', className)} aria-hidden data-prog-bar={to} {...(from !== undefined ? { 'data-prog-from': f } : {})}>
      {to > 0 && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(to, 3)}%`, background: BAR_GREEN }} />}
      {/* what was there before: a light sage, solid (drawn over the green, so it can't be see-through) */}
      {f > 0 && <span className="absolute inset-y-0 left-0 rounded-l-full" style={{ width: `${f}%`, background: '#a8b3a9' }} />}
    </span>
  )
}
/** (Dec 2) a button on a tab's top bar (the Scope of work, Tile & materials): a white pill with a fine line — the same as
 *  the search box beside it. No blue and gray blocks side by side; a phone: the same, two to a row */
export const BAR_BTN = 'h-9 gap-1.5 rounded-full border border-line bg-pure px-3.5 text-[0.84375rem] font-semibold text-ink shadow-none hover:border-[#cfc8bc] hover:bg-wash hover:text-ink active:bg-wash-2 disabled:bg-pure [&_svg]:text-muted max-md:h-10 max-md:rounded-full max-md:px-3.5 max-md:text-[0.875rem]'
/** (Dec 3) a tab's buttons together, in one capsule on its top bar (the Scope of work, Tile & materials, Progress): the
 *  one that's that tab's own — Change by talking, the daily update, ordering — first, in Cobblestone's green; the rest
 *  plain, a hairline between them. A phone: the capsule the whole width, its buttons sharing it */
export const BAR_SEG = 'h-8 gap-1.5 rounded-full border-0 bg-transparent px-3 text-[0.84375rem] font-semibold text-ink-2 shadow-none hover:bg-wash-2 hover:text-ink active:bg-wash-3 disabled:bg-transparent [&_svg]:text-muted max-sm:h-10 max-sm:min-w-0 max-sm:flex-1 max-sm:justify-center max-sm:px-2'
export const BAR_HERO = 'h-8 gap-1.5 rounded-full border-0 px-3.5 text-[0.84375rem] font-semibold text-white shadow-[0_1px_2px_rgba(44,74,62,.3),inset_0_1px_0_rgba(255,255,255,.14)] [background:linear-gradient(180deg,#43705c,#2c4a3e)] hover:text-white hover:[background:linear-gradient(180deg,#4a7a64,#335a4a)] active:[background:#2c4a3e] [&_svg]:text-white/90 max-sm:h-10 max-sm:min-w-0 max-sm:flex-1 max-sm:justify-center max-sm:px-2'
export function BarGroup({ children, className, mark, hero }: { children: React.ReactNode; className?: string; mark?: string; /** the first one is the green one */ hero?: boolean }) {
  const items = React.Children.toArray(children).filter(Boolean)
  if (!items.length) return null
  return (
    <span className={cn('inline-flex h-10 min-w-0 items-center gap-0.5 rounded-full border border-line bg-pure p-1 shadow-[0_1px_2px_rgba(35,34,30,.05)] max-sm:flex max-sm:h-12 max-sm:w-full', className)} data-bar-group {...(mark ? { [mark]: '' } : {})}>
      {items.map((x, i) => (
        <React.Fragment key={i}>
          {/* a hairline between two plain ones (none after the green one: its own color sets it apart) */}
          {i > 0 && !(hero && i === 1) && <span className="mx-0.5 h-4 w-px shrink-0 bg-line max-sm:hidden" aria-hidden />}
          {x}
        </React.Fragment>
      ))}
    </span>
  )
}
/** the word for how far it is, next to its bar — plain ink, the same weight for Done as for a number */
export const PROG_WORD = 'shrink-0 text-right text-[0.8125rem] font-medium tnum text-ink-2'
export const SHEET = 'overflow-hidden rounded-[0.875rem] border border-line bg-white'

/* The two paper lists — the Scope of work and Tile & materials — are one design, the same sizes to the pixel: a slim bar
 * on top (what it is on the left, its buttons on the right — it scrolls away), then the paper: the column names (they
 * stay on top), each floor in Cobblestone's dark green band, each room in its gray band (it stays under the column names
 * while its lines go by), each line 40px with a 24px picture (a phone: two lines, a 44px picture). */
/** the paper: rounded, and its column names and bands still stay on top as you scroll (clip, not hidden) */
export const PAPER = 'overflow-clip rounded-[0.875rem] border border-line bg-white'
/** a line on the paper — a computer: 40px; a phone: two lines with the big picture */
export const PAPER_ROW = 'min-h-[3.5rem] border-t border-line-2 px-5 py-2.5 max-sm:px-3 lg:min-h-[2.5rem] lg:py-1'
/** a room's gray band (the scope's and the tile's) — a group inside a floor: the gray band, a step under the green */
export const ROOM_BAND = 'flex min-h-9 min-w-0 items-center gap-2.5 text-[0.8125rem] text-ink'
/** its gray, on the screen (the printed papers keep their own) — (Dec 3) a step lighter, so it sits quietly */
export const ROOM_GRAY = 'var(--color-wash)'
/** (Dec 25) a room's name as it's written ("Master Bath") — the same as on the Scope of work, never in capitals */
export const ROOM_NAME = 'text-[0.875rem] font-semibold'
/** the picture on a line: small on a computer, big on a phone */
export const PIC_LG = 40
export const PIC_SM = 56

/** (Dec 25, Jacob: "every single page, every single button") the left of a tab's bar: how much there is, in the same
 *  words and size on every tab ("2 rooms · 675 SF", "8 to do", "3 photos"). The tab already says its name — it's never
 *  said again under it */
export const BAR_SUM = 'min-w-0 text-[0.9375rem] leading-snug text-muted'
export function BarSum({ n, one, many, none, rest, mark, countMark }: { n: number; one: string; many: string; /** said instead when there are none ("No photos yet") */ none?: string; rest?: React.ReactNode; mark?: string; /** the number's own mark (for the checks) */ countMark?: string }) {
  return (
    <span className={BAR_SUM} data-bar-sum {...(mark ? { [mark]: '' } : {})}>
      {n === 0 && none ? <b className="font-semibold text-ink">{none}</b> : <><b className="font-semibold text-ink"><span className="tnum" {...(countMark ? { [countMark]: '' } : {})}>{n}</span> {n === 1 ? one : many}</b>{rest}</>}
    </span>
  )
}
/** the slim bar on top of every tab: what it is (or the switch) on the left, its one main button and its round ones
 *  (···, +) on the right — a phone: the main button the whole width under it */
export function PaperBar({ lead, search, children, className, mark, buttonsMark }: { lead?: React.ReactNode; /** (Dec 2) its search box, after what it is (a phone: the whole width) */ search?: React.ReactNode; children?: React.ReactNode; className?: string; /** its mark for the checks */ mark?: string; buttonsMark?: string }) {
  return (
    <div className={cn('mb-3 flex min-h-9 min-w-0 flex-wrap items-center gap-x-3 gap-y-2', className)} {...(mark ? { [mark]: '' } : {})}>
      {lead}
      {search && <span className="min-w-0 max-sm:w-full">{search}</span>}
      {children && (
        /* a phone: two to a row, every one whole (nothing cut off) — the page puts the rare ones in its ··· */
        /* (Dec 25) the one main button and its round neighbors (···, +) — a phone: the main one the whole width */
        <span className="ml-auto flex shrink-0 items-center gap-2 max-sm:ml-0 max-sm:w-full max-sm:[&>button[data-variant=primary]]:flex-1" data-tab-bar-buttons {...(buttonsMark ? { [buttonsMark]: '' } : {})}>
          {children}
        </span>
      )}
    </div>
  )
}

/** a floor: THE band (Dec 3: a soft sage, its name in Cobblestone's green capitals) — a heading, nothing to open — and
 *  how many rooms on it */
export function FloorBand({ floor, rooms }: { floor: string; rooms: number }) {
  return (
    <div className={cn(BAND_GREEN, 'w-full px-5 first:border-t-0 max-sm:px-3')} data-floor-band data-band>
      <span className={cn(BAND_GREEN_LABEL, 'flex-1')}>{floor}</span>
      <span className="shrink-0 text-[0.8125rem] text-muted">{rooms} {rooms === 1 ? 'room' : 'rooms'}</span>
    </div>
  )
}
/** a person's first name — "Mordcha", not "Mordcha Shapiro" */
export const firstName = (p?: PersonKey) => (p ? PEOPLE[p]?.short || PEOPLE[p]?.name || '' : '')

export function Section({ title, count, sub, right, action, children, className, id, sticky }: { title?: React.ReactNode; count?: number; sub?: React.ReactNode; right?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; id?: string; /** its header stays on top as you scroll (under the switch on top of the tab) */ sticky?: boolean }) {
  return (
    <section id={id} className={cn(SHEET, sticky && 'overflow-visible', className)}>
      {title && (
        <>
          <header className={cn('flex min-h-[3.25rem] flex-wrap items-center gap-2 px-5 py-2 max-sm:px-4', sticky && 'sticky top-[4.5rem] z-[6] rounded-t-[0.875rem] border-b border-line-2 bg-white max-sm:top-[5.25rem]')} data-section-head>
            <h3 className="min-w-0 shrink-0 text-[0.9375rem] font-semibold text-ink">{title}</h3>
            {count != null && <span className="shrink-0 text-[0.8125rem] font-medium tnum text-faint">{count}</span>}
            <span className="flex-1" />
            {right && <span className="min-w-0 shrink truncate text-[0.8125rem] text-muted">{right}</span>}
            {action && <div className="flex min-w-0 shrink-0 items-center gap-1.5 max-sm:max-w-full max-sm:flex-wrap">{action}</div>}
          </header>
          {sub && <div className="border-b border-line-2 px-5 py-1.5 text-[0.78125rem] text-muted max-sm:px-4">{sub}</div>}
        </>
      )}
      {children}
    </section>
  )
}
export const Empty = ({ children, className }: { children: React.ReactNode; className?: string }) => <div className={cn('px-5 py-4 text-[0.84375rem] text-muted max-sm:px-4', className)}>{children}</div>
/** a group inside a sheet — a floor, the bills, the contract: THE band, the same as every list's (its name in
 *  paper-white capitals, how many after it); what's on its right in paper white too */
export const Group = ({ label, count, right, tone }: { label: React.ReactNode; count?: number; right?: React.ReactNode; tone?: 'bad' }) => (
  <div className={cn(BAND_GREEN, 'px-5 max-sm:px-4')} data-band data-group-tone={tone || undefined}>
    <span className={BAND_GREEN_LABEL}>{label}</span>{count != null && <BandCount n={count} green />}
    {right != null && <span className="ml-auto shrink-0 text-[0.8125rem] font-semibold tnum text-ink-2 [&_button]:text-brand-700 [&_button:hover]:text-brand-800">{right}</span>}
  </div>
)
/** the few numbers on top of a tab — big, plain, the same everywhere */
export type Stat = { label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: 'bad' | 'warn' }
export function Strip({ stats, footer }: { stats: Stat[]; footer?: React.ReactNode }) {
  const four = stats.length >= 4
  return (
    <section className={SHEET}>
      <div className={cn('grid', four ? 'grid-cols-4 max-md:grid-cols-2' : 'grid-cols-3 max-sm:grid-cols-1')}>
        {stats.map((x, i) => (
          <div key={x.label} className={cn('min-w-0 border-line-2 px-5 py-3 max-sm:px-4', i > 0 && 'border-l', four && 'max-md:[&:nth-child(3)]:border-l-0 max-md:[&:nth-child(n+3)]:border-t', !four && 'max-sm:border-l-0 max-sm:[&:nth-child(n+2)]:border-t')}>
            <div className="text-[0.78125rem] font-medium text-muted">{x.label}</div>
            <div className={cn('mt-0.5 truncate text-[1.375rem] font-semibold leading-tight tnum max-sm:text-[1.1875rem]', x.tone === 'bad' ? 'text-bad-700' : 'text-ink')}>{x.value}</div>
            {x.sub && <div className={cn('text-[0.78125rem] sm:truncate', x.tone === 'bad' ? 'font-semibold text-bad-600' : x.tone === 'warn' ? 'font-semibold text-ink-2' : 'text-muted')}>{x.sub}</div>}
          </div>
        ))}
      </div>
      {footer && <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-2 bg-wash px-5 py-2.5 max-sm:px-4">{footer}</div>}
    </section>
  )
}
/** where something stands, in a word — no pill: red only for a problem, Cobblestone green when it's done */
/* (Dec 2) only a problem has a color: what's fine (On site, Paid, Done) is plain ink — a touch darker than the rest */
export const Word = ({ tone, children, className }: { tone?: string; children: React.ReactNode; className?: string }) => (
  <span className={cn('whitespace-nowrap text-[0.8125rem] font-medium', tone === 'bad' ? 'text-bad-600' : tone === 'ok' ? 'text-ink' : 'text-ink-2', className)}>{children}</span>
)
/** the to-do grid: mark · what (and a line under it) · who · when · one button */
export const ROW = 'grid grid-cols-[1.75rem_minmax(0,1fr)_8.75rem_7.25rem_5.75rem] items-center gap-3 border-t border-line-2 px-5 py-2.5 first:border-t-0 max-md:grid-cols-[1.75rem_minmax(0,1fr)_5.75rem] max-sm:px-4'
/** a person: plain initials and their first name, the same everywhere */
export function Who({ who, className, size = 24 }: { who?: PersonKey; className?: string; size?: number }) {
  const role = useStore((s) => s.role)
  const me = meOf(role)
  if (!who || !PEOPLE[who]) return <span className={cn('flex min-w-0 items-center gap-2 text-[0.84375rem] text-faint', className)}></span>
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)}>
      <Avatar who={who} size={size} plain />
      <span className={cn('truncate text-[0.84375rem]', who === me ? 'font-semibold text-ink' : 'font-medium text-ink-2')}>{who === me ? 'You' : firstName(who)}</span>
    </span>
  )
}

/** a computer-sized window (the project's two sides side by side) */
export function useWide() {
  const [wide, setWide] = React.useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true))
  React.useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const f = () => setWide(mq.matches)
    f()
    mq.addEventListener('change', f)
    return () => mq.removeEventListener('change', f)
  }, [])
  return wide
}
