/* (Dec 29, 18:54, Jacob: "scope of work, when you expand it, it says too much information, too many words. T1, T2, the grout, straight… make like
 * sections throughout, so each thing has their column, each piece of information") A room opened: a line an area, each thing about it in its own
 * column, under the column's name. The thing itself in ink, its small detail under it (the tile's number, which walls, which way it runs). What's
 * still to decide is an amber dot in the column it's missing from. A phone: the same things, each with its small name over it. How far the crew is
 * stands on Progress, not here. Tap an area to change it */
import * as React from 'react'
import { cn } from '@/tileos/lib/utils'
import { useStore } from '@/tileos/store'
import { GROUTS, tileOf, tilesOn, type Room, type Surface, type Tile } from '@/tileos/data/jobs'
import { edgeKind, finishOf, parseMetal, profileOf } from '@/tileos/data/catalog'
import { GroutDot, TileImg } from '@/tileos/components/ui/swatch'
import { isWall } from '../heights'
import { takesTile } from '../steps'
import { isGrouted } from '../progress'
import { PATTERNS, dirOf, patternWord, splitLayout } from '../tiles'
import { surfaceLeft } from '../scopeqs'
import { STD_HEIGHT, asksFinish, curbOf, doorOf, floorTiled, hasShower } from '../roomfinish'

/** a thing in its column: itself, its small detail under it — or what's still to decide about it */
type Cell = { main: string; sub?: string; todo?: string }
const NONE: Cell = { main: '' }
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** how high a wall goes, just that: "Ceiling", "84″", "4 ft" — and under it which walls, or that it's half tiled */
export function heightCell(h?: string): Cell {
  const t = (h || '').replace(/\s*(?:,|·|—)?\s*metal edge on top\s*$/i, '').trim()
  if (!t) return NONE
  /* a change asked for and not approved yet: what's approved, and what's asked */
  const ap = t.match(/^approved:\s*(.+?)\s*·\s*requested:\s*(.+)$/i)
  if (ap) return { main: heightCell(ap[1]).main || ap[1], sub: `Asked for ${heightCell(ap[2].replace(/\s*\(CO-\d+\)\s*$/i, '')).main}` }
  const said = t.match(/^(fully tiled|half tiled|wet walls only)\s*(?:,|·|—)?\s*(.*)$/i)
  const rest = (said ? said[2] : t).replace(/^to\s+(?:the\s+)?/i, '').trim()
  if (said && /^fully/i.test(said[1])) return { main: rest ? cap(rest) : 'Ceiling' }
  if (said) return { main: rest ? cap(rest) : /^half/i.test(said[1]) ? 'Half' : 'Ceiling', sub: cap(said[1].toLowerCase()) }
  if (/^full height$/i.test(t)) return { main: 'Ceiling' }
  /* "48″ wainscot", "4″, bullnose top": the height, and what's said with it */
  const n = rest.match(/^(\d+(?:\.\d+)?\s*(?:″|"|in|ft|feet|′|'))(?:,?\s+(.+))?$/i)
  return n ? { main: n[1], sub: n[2] ? cap(n[2]) : undefined } : { main: cap(rest) }
}
/** its edge: "JOLLY", its color under it — "45°", with epoxy — "Bullnose" */
export function edgeCell(x: Surface): Cell {
  const top = isWall(x.name) && /metal edge on top/i.test(x.height || ''), k = edgeKind(x.edge)
  if (k === 'metal' || (!k && top)) {
    const m = parseMetal(x.edge)
    return { main: profileOf(m?.profile)?.short || 'Metal', sub: cap([finishOf(m?.finish)?.name.toLowerCase(), top && 'on top'].filter(Boolean).join(', ')) || undefined }
  }
  return k === 'mitered' ? { main: '45°', sub: 'With epoxy' } : { main: x.edge ? cap(x.edge) : '' }
}
/** how it's laid: the pattern, and which way it runs under it */
export function layoutCell(x: Surface): Cell {
  const p = splitLayout(x.layout).pattern, d = dirOf(x), way = d ? cap(d) : ''
  /* words the office wrote in a pattern's place stay as they are */
  const main = PATTERNS.includes(p) ? patternWord(p) : p
  return main ? { main, sub: way || undefined } : { main: way }
}

/* a computer: the columns, the same on every floor. The room's own line starts its name and ends its square feet in the same places */
const PAD = 'px-3 py-3.5 @4xl:pl-[2.75rem] @4xl:pr-11 @4xl:py-2.5'
const COLS = 'grid grid-cols-2 gap-x-4 gap-y-2.5 @4xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1.9fr)_minmax(0,.75fr)_minmax(0,1.15fr)_minmax(0,.95fr)_minmax(0,.85fr)_minmax(0,1.05fr)_3.5rem] @4xl:gap-x-4 @4xl:gap-y-2'
const ROW = 'w-full min-w-0 border-t border-line-2 text-left'
const REST = 'col-span-2 min-w-0 @4xl:col-start-2 @4xl:col-end-[-1]'
const NAMES = ['Area', 'Tile', 'Size', 'Grout', 'Layout', 'Height', 'Edge']
/* a phone: said in one line, the last */
const LEFT = (t: string[]) => <span className="col-span-2 text-[0.875rem] leading-snug text-warn-700 @4xl:hidden" data-surface-left={t.join(',')}>To decide: {t.join(', ')}</span>
/* its line: a phone, under its name; a computer, the first */
const at = (i: number) => ({ '--p': i + 2, '--r': i + 1 }) as React.CSSProperties
const TO_DECIDE = (t: string) => <span className="inline-block h-1.5 w-1.5 rounded-full bg-warn-500 align-middle" role="img" title={`To decide: ${t}`} aria-label={`To decide: ${t}`} data-surface-todo={t} />

function Col({ name, v, lead, className, ...rest }: { name: string; v: Cell; /** the grout's color */ lead?: React.ReactNode; className?: string } & React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn('min-w-0 @4xl:row-start-1', !v.main && '@max-4xl:hidden', className)} {...rest}>
      <span className="block text-[0.8125rem] leading-snug text-muted @4xl:hidden">{name}</span>
      {v.main ? <span className="block break-words text-[0.9375rem] leading-snug text-ink">{lead}{v.main}</span> : v.todo ? TO_DECIDE(v.todo) : null}
      {v.main && v.sub && <span className="block break-words text-[0.8125rem] leading-snug text-muted">{v.sub}</span>}
    </span>
  )
}

/** one wall or floor */
function AreaRow({ jobId, room, x, inField, asks }: { jobId: string; room: Room; x: Surface; inField: boolean; /** what it doesn't say yet shows */ asks: boolean }) {
  const s = useStore(), takes = takesTile(x.name), wall = isWall(x.name)
  const tiles = tilesOn(x).map((t) => tileOf(jobId, t)).filter(Boolean) as Tile[]
  const left = asks ? surfaceLeft(jobId, x) : [], has = (k: string) => left.some((l) => l.startsWith(k))
  const g = x.grout || tiles[0]?.grout, high = wall ? heightCell(x.height) : NONE, laid = layoutCell(x), edge = edgeCell(x)
  const cells = {
    laid: laid.main ? laid : has('how it') ? { main: '', todo: 'how it’s laid' } : NONE,
    high: high.main ? high : has('how high') ? { main: '', todo: 'how high' } : NONE,
    edge: edge.main ? edge : wall && has('which edge') ? { main: '', todo: 'which edge' } : NONE,
  }
  const start = splitLayout(x.layout).start
  const under = [start && cap(start), x.prep ? `Under the tile: ${x.prep}` : '', x.notes || ''].filter(Boolean)
  const state = !inField ? '' : ['blocked', 'waitmat', 'hold'].includes(x.state) ? 'Stopped' : x.later && !isGrouted(x) ? 'For later' : ''
  const walls = wall && x.walls ? x.walls.replace(/^The /, '') : ''
  const todo = [cells.laid.todo, has('which way') && laid.main ? 'which way it runs' : '', cells.high.todo, cells.edge.todo].filter(Boolean) as string[]
  const open = () => s.open({ t: 'surface', jobId, room: room.name, surface: x.name })
  return (
    <div role="button" tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open() }} data-surface-line={x.name}
      className={cn(ROW, PAD, COLS, 'cursor-pointer transition row-hover @4xl:items-center')}>
      <span className="col-start-1 col-end-3 row-start-1 min-w-0 pr-20 @4xl:col-end-2 @4xl:pr-0">
        <span className="block break-words text-[0.9375rem] font-semibold leading-snug text-ink" data-surface-name>{x.name}</span>
        {walls && <span className="block break-words text-[0.8125rem] leading-snug text-muted" data-surface-where>{cap(walls)}</span>}
        {state && <span className={cn('block text-[0.8125rem] leading-snug', state === 'Stopped' ? 'font-medium text-bad-600' : 'text-muted')} data-surface-status>{state}</span>}
      </span>
      {/* its tile, or two of them (a checkerboard): each with its own size beside it */}
      {(tiles.length ? tiles : [undefined]).map((t, i) => (
        <React.Fragment key={t?.tag || 'none'}>
          <span className="col-start-1 col-end-3 row-start-(--p) flex min-w-0 items-center gap-3 pr-20 @4xl:col-start-2 @4xl:row-start-(--r) @4xl:pr-0" style={at(i)} data-surface-tile={t?.tag || ''}>
            {t ? <TileImg tile={t} size={40} radius={8} /> : takes ? <span className="h-10 w-10 shrink-0 rounded-lg border border-dashed border-[#cfc8bc] bg-wash" aria-hidden /> : null}
            <span className="min-w-0">
              <span className={cn('block break-words text-[0.9375rem] leading-snug', t || x.tile ? 'text-ink' : 'text-muted')}>{t ? t.name || t.tag : x.tile || (takes ? 'Not picked yet' : 'Not tiled')}</span>
              {t && t.name && <span className="block text-[0.8125rem] leading-snug tnum text-muted" data-surface-tag>{t.tag}</span>}
            </span>
          </span>
          <span className="col-start-2 row-start-(--p) self-center justify-self-end text-[0.9375rem] leading-snug tnum text-ink-2 @4xl:col-start-3 @4xl:row-start-(--r) @4xl:justify-self-start @4xl:text-ink" style={at(i)} data-surface-cell="size">{t?.size || ''}</span>
        </React.Fragment>
      ))}
      <Col name="Grout" v={{ main: g ? GROUTS[g]?.name || g : '', sub: x.joint ? `${x.joint} joint` : undefined }} lead={g ? <GroutDot grout={g} size={10} className="mr-1.5 align-[-0.03em]" /> : undefined} className="@4xl:col-start-4" data-surface-cell="grout" />
      <Col name="Layout" v={cells.laid} className="@4xl:col-start-5" data-surface-cell="laid" />
      <Col name="Height" v={cells.high} className="@4xl:col-start-6" data-surface-cell="high" />
      <Col name="Edge" v={cells.edge} className="@4xl:col-start-7" data-surface-cell="edge" />
      <span className="col-start-2 row-start-1 text-right text-[0.9375rem] leading-snug tnum text-ink-2 @4xl:col-start-8" data-surface-sf>{x.sf ? <>{x.sf.toLocaleString('en-US')}<span className="@4xl:hidden"> SF</span></> : ''}</span>
      {under.length > 0 && <span className={cn(REST, 'break-words text-[0.875rem] leading-snug text-muted')} data-surface-under>{under.join(' · ')}</span>}
      {todo.length > 0 && LEFT(todo)}
    </div>
  )
}

/** how the room finishes: the floor's height, the door, the jambs, the curb — each under its own small name. Tap it to change it */
function FinishRow({ jobId, room, asks }: { jobId: string; room: Room; asks: boolean }) {
  const s = useStore(), f = room.finish || {}
  if (!asksFinish(room)) return null
  const door = doorOf(room), curb = curbOf(room), floor = floorTiled(room), all: { k: string; name: string; v: Cell }[] = []
  if (floor) {
    all.push({ k: 'height', name: 'Floor height', v: { main: f.height || STD_HEIGHT } })
    all.push({ k: 'door', name: 'Door', v: { main: door ? (door === 'saddle' ? 'Saddle' : 'Flush') : '', todo: 'saddle or flush' } })
    all.push({ k: 'jambs', name: 'Jambs', v: { main: f.jambs ? cap(f.jambs) : '', todo: 'the door jambs' } })
  }
  if (hasShower(room)) all.push({ k: 'curb', name: 'Curb', v: { main: curb ? (curb === 'stone' ? 'Custom stone' : curb === 'saddle' ? 'Saddle' : 'Tiled') : '', sub: curb === 'stone' ? f.curbSize || 'To measure' : undefined, todo: 'the shower curb' } })
  const shown = all.filter((c) => c.v.main || asks), todo = shown.filter((c) => !c.v.main).map((c) => c.v.todo!)
  if (!shown.length) return null
  return (
    <button type="button" onClick={() => s.open({ t: 'roomfinish', jobId, room: room.name })} className={cn(ROW, PAD, COLS, 'transition row-hover')} data-room-finish={room.name}>
      <span className="col-span-2 text-[0.9375rem] font-semibold leading-snug text-ink @4xl:col-span-1">Finish</span>
      <span className={cn(REST, 'grid grid-cols-2 gap-x-4 gap-y-2.5 @4xl:flex @4xl:gap-x-12')} data-room-finish-words>
        {shown.map((c) => (
          <span key={c.k} className={cn('min-w-0', !c.v.main && '@max-4xl:hidden')} data-finish-cell={c.k}>
            <span className="block text-[0.8125rem] leading-snug text-muted">{c.name}</span>
            <span className="block break-words text-[0.9375rem] leading-snug text-ink">{c.v.main || TO_DECIDE(c.v.todo!)}</span>
            {c.v.sub && <span className="block break-words text-[0.8125rem] leading-snug tnum text-muted">{c.v.sub}</span>}
          </span>
        ))}
        {todo.length > 0 && LEFT(todo)}
      </span>
    </button>
  )
}

/** a room's own line under its areas (its details): the name where an area's name is, the rest from the tile's column on */
export function RoomRow({ name, children, ...rest }: { name: string; children: React.ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn(ROW, PAD, COLS)} {...rest}><span className="col-span-2 text-[0.9375rem] font-semibold leading-snug text-ink @4xl:col-span-1">{name}</span><div className={REST}>{children}</div></div>
}

/** a room's areas and how it finishes, in their columns */
export function RoomCols({ jobId, room, inField, asks, canEdit, only }: { jobId: string; room: Room; inField: boolean; asks: boolean; canEdit: boolean; /** a search: only what it found */ only?: (surface: string) => boolean }) {
  const list = room.surfaces.filter((x) => !only || only(x.name))
  return (
    <>
      {list.length > 0 && <div className={cn(PAD, COLS, 'hidden pb-1 pt-0 text-[0.8125rem] leading-snug text-muted @4xl:grid @4xl:pb-1.5 @4xl:pt-0')} data-scope-cols>{NAMES.map((n) => <span key={n}>{n}</span>)}<span className="text-right">SF</span></div>}
      {list.map((x) => <AreaRow key={x.name} jobId={jobId} room={room} x={x} inField={inField} asks={asks} />)}
      {!only && <FinishRow jobId={jobId} room={room} asks={asks && canEdit} />}
    </>
  )
}
