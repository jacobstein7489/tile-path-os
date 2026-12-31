/* (Dec 28, 19:19, Jacob: "if I want to update all the floors or all the walls to a certain price and see how it adjusts, or
 * if I want to deduct square footage, like some bulk options") Many lines of a PO changed at once: which ones (all of it,
 * the floors, the walls, one kind of work, one area) and what (his rate, his pay or the square feet up or down by a percent).
 * What it comes to is worked out before anything's kept. No store, no screen */
import type { IPOLine } from '@/tileos/data/field'
import { stoneIn } from '@/lib/memo'
import { payFor, sumOf } from '@/lib/poline'

export type BulkRow = IPOLine & { k?: string }
/** (Dec 30, 20:34, Jacob: "marble we pay more") `stone:Marble`: every line that's marble, by its name, its memo, or what's said of its room */
export type BulkWhat = 'all' | 'floors' | 'walls' | `item:${string}` | `room:${string}` | `stone:${string}`
/** his rate: this much · his pay up or down by a percent · how much of it, down by a percent (Dec 29, 17:18, Jacob: "take off square
 *  feet is a percentage, not manually like 5 square feet… the same as the other ones") */
export type BulkHow = 'rate' | 'percent' | 'less'

const SF = /\bSF\b/i
const unit = (l: IPOLine) => String(l.qty || '').replace(/^[\d,.\s]+/, '').trim()
const itemKey = (l: IPOLine) => l.itemId || l.item.trim().toLowerCase()
/** measured in square feet, and a floor (or a wall) by its name. The floor of a shower and a backsplash have prices of their
 *  own (picked by their names), and a border along a floor is by the foot: none of them is changed with these. Neither is what
 *  goes under the tile, or taking the old one out: it's a floor by its name, and no tile */
const OWN = /shower\s+floors?|\bmosaics?\b|\bpans?\b|back\s?splash|\bniches?\b|\bbench|\b(?:self[- ]?)?level|\bprep|\bmembrane|\bditra|\bkerdi|\bheat|\bradiant|\bdemo|\bremov|\brip|\bprotect|\bclean|\bseal|\bwater\s?proof|\bscreed|\bmud\s?(?:job|bed)|\bunderlay|\bplywood|\bboard/i
export const isFloor = (l: IPOLine) => SF.test(l.qty) && !OWN.test(l.item) && /\bfloors?\b/i.test(l.item)
export const isWall = (l: IPOLine) => SF.test(l.qty) && !OWN.test(l.item) && !isFloor(l) && /\bwalls?\b|\btubs?\b|\bshowers?\b|\bsurrounds?\b/i.test(l.item)
/* (a room that's marble: its floors and its walls are, not its niche or its metal edge) */
export const stoneOf = (l: IPOLine) => stoneIn(l.item, l.note) || (SF.test(l.qty) ? stoneIn(l.about) : '')
export const picks = (what: BulkWhat) => (l: IPOLine) => what === 'all' || (what === 'floors' ? isFloor(l) : what === 'walls' ? isWall(l) : what.startsWith('stone:') ? stoneOf(l) === what.slice(6) : what.startsWith('item:') ? itemKey(l) === what.slice(5) : (l.room || '') === what.slice(5))
const two = (n: number) => Math.round(n * 100) / 100
/** a percent off a quantity, the way anyone would write it: 25.7, 141 (never 140.6) */
const some = (n: number) => (n >= 100 ? Math.round(n) : Math.round(n * 10) / 10)
const sum: (ls: IPOLine[]) => number = sumOf

export type BulkGroup = { what: BulkWhat; label: string; lines: number; sf: number; unit: string; /** one of the kinds the line over it is made of */ under?: boolean; /** it's only this one kind: its own name */ only?: string }
/** what there is to change: everything, the floors, the walls, then each other kind of work, the ones with most lines first.
 *  (Dec 30, 12:09, Jacob: "it says all floor tile, all wall tile, and then it says wall tile install, floor tile install. What's the
 *  difference?") what All floor tile is made of is right under it, set in; made of one kind only, it's one line that says which */
export function bulkGroups(rows: BulkRow[]): BulkGroup[] {
  const of = (what: BulkWhat, label: string): BulkGroup => {
    const ls = rows.filter(picks(what)), us = Array.from(new Set(ls.filter((l) => l.n).map(unit).filter(Boolean)))
    const u = us.length === 1 ? us[0] : ls.some((l) => SF.test(l.qty)) ? 'SF' : ''
    return { what, label, lines: ls.length, sf: u ? two(ls.filter((l) => unit(l).toLowerCase() === u.toLowerCase()).reduce((n, l) => n + (l.n || 0), 0)) : 0, unit: u }
  }
  const kinds = new Map<string, string>()
  rows.forEach((l) => { if (l.item.trim() && !kinds.has(itemKey(l))) kinds.set(itemKey(l), l.item.trim()) })
  const each = (mine: (l: IPOLine) => boolean) => Array.from(kinds.entries()).filter(([k]) => rows.some((l) => itemKey(l) === k && mine(l))).map(([k, name]) => of(`item:${k}`, name)).sort((a, b) => b.lines - a.lines || a.label.localeCompare(b.label))
  const made = (what: 'floors' | 'walls', label: string, mine: (l: IPOLine) => boolean): BulkGroup[] => {
    const ks = each(mine)
    return !ks.length ? [] : ks.length === 1 ? [{ ...of(what, label), only: ks[0].label }] : [of(what, label), ...ks.map((g) => ({ ...g, under: true }))]
  }
  const stones = Array.from(new Set(rows.map(stoneOf).filter(Boolean))).map((x) => of(`stone:${x}`, x)).filter((g) => g.lines < rows.length)
  return [of('all', 'Everything'), ...stones, ...made('floors', 'All floor tile', isFloor), ...made('walls', 'All wall tile', isWall), ...each((l) => !isFloor(l) && !isWall(l))]
}
/** the ones it's asked for, when there are any: else all of it */
export const bulkStart = (gs: BulkGroup[], want?: BulkWhat): BulkWhat => (want && (want.startsWith('room:') || gs.some((g) => g.what === want)) ? want : !want && gs.some((g) => g.what === 'floors') ? 'floors' : 'all')
export type BulkDone = { rows: BulkRow[]; /** which lines (by place) */ hit: number[]; before: number; after: number; /** how much came off */ off: number; unit: string }
/** the lines as they'd be. A line with no quantity keeps its pay when the rate is set (there's nothing to multiply) */
export const bulkApply = (rows: BulkRow[], what: BulkWhat, how: BulkHow, value: number): BulkDone => bulkOn(rows, picks(what), how, value, what.startsWith('item:'))
/** the same, on whichever lines (`own`: they were picked by name, so work with no pay of its own is changed too) */
export function bulkOn(rows: BulkRow[], mine: (l: BulkRow, i: number) => boolean, how: BulkHow, value: number, own = false): BulkDone {
  const ls = rows.filter(mine), us = Array.from(new Set(ls.filter((l) => l.n).map(unit).filter(Boolean)))
  const said = us.length === 1 ? us[0] : 'SF', u = said.toLowerCase()
  const counts = (l: IPOLine) => !!l.n && unit(l).toLowerCase() === u
  const share = how === 'less' ? Math.min(100, Math.max(0, value)) / 100 : 0
  const hit: number[] = []
  let off = 0
  const next = rows.map((l0, i) => {
    if (!mine(l0, i)) return l0
    /* (Dec 31) work with no pay of its own (metals) isn't given one with everything else: only when it's the one picked */
    if (l0.free && !l0.amount && !own) return l0
    const { free: _none, ...l } = l0
    if (how === 'rate') {
      if (!l.n || !(value > 0)) return l0
      hit.push(i)
      return { ...l, rate: two(value), amount: payFor(l.n, two(value)) }
    }
    if (how === 'percent') {
      if (!value || (!l.amount && !l.rate)) return l0
      hit.push(i)
      const x = 1 + value / 100
      if (l.rate && l.n) { const r = Math.max(0, two(l.rate * x)); return { ...l, rate: r || undefined, amount: payFor(l.n, r) } }
      return { ...l, amount: Math.max(0, Math.round(l.amount * x)) }
    }
    if (!counts(l) || !(share > 0)) return l0
    hit.push(i)
    const n = some(l.n! * (1 - share))
    off += l.n! - n
    return { ...l0, n: n || undefined, qty: n ? `${n.toLocaleString('en-US')} ${unit(l)}`.trim() : '', amount: l.rate ? payFor(n, l.rate) : Math.round(l.amount * (1 - share)) }
  })
  return { rows: next, hit, before: sum(rows), after: sum(next), off: two(off), unit: said }
}

export type Area<T extends IPOLine = BulkRow> = { key: string; room: string; /** the floor it's on */ floor: string; lines: { l: T; i: number }[]; sum: number }
/** the lines by area, in the order they come (an area that comes back later is the same one) */
export function areasOf<T extends IPOLine>(rows: T[]): Area<T>[] {
  const out: Area<T>[] = []
  rows.forEach((l, i) => {
    const room = (l.room || '').trim()
    let a = out.find((x) => x.room.toLowerCase() === room.toLowerCase())
    if (!a) out.push((a = { key: room || '-', room, floor: '', lines: [], sum: 0 }))
    a.floor ||= l.floor || ''
    a.lines.push({ l, i }); a.sum = Math.round((a.sum + (l.amount || 0)) * 100) / 100
  })
  return out
}
