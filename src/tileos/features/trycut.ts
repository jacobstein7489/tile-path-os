/* (Dec 30, 18:47, Jacob: "sometimes someone asks for a discount and I need to figure out if I adjust this and then I run a PO, is it
 * possible or not?… Right now you have to adjust the estimate and then actually create a PO and see if it's still in range of our
 * 50-50") The estimate at another price, only to look: a percent or an amount off, a new price, on all of it or on one kind of work.
 * What it comes to then, and how far down it can go before an installer's PO is more than his share. Nothing is saved, in Tile OS or in
 * QuickBooks. No store, no screen */
import type { IPOLine } from '@/tileos/data/field'
import { isFloor, isWall, type BulkWhat } from './pobulk'

/** a percent off · dollars off · this much now (all of it; or for one of a kind: "$16 a SF") */
export type CutHow = 'pct' | 'off' | 'set'
export type Cut = { what: BulkWhat; how: CutHow; v: number }
/** the estimate's lines: the work, how much of it, what the customer pays for it */
export type SoldLine = IPOLine & { k: string; sold: number }
export type CutDone = { /** what the estimate comes to then */ sold: number; /** how much is off */ off: number; /** what each line comes to, where that changed */ lines: Map<string, number>; /** the price of one, before and after ("$18 → $16 a SF"), when they're all the same */ each?: [number, number]; unit?: string }

const mineOf = (what: BulkWhat) => (l: IPOLine) => what === 'floors' ? isFloor(l) : what === 'walls' ? isWall(l) : what.startsWith('item:') ? (l.itemId || l.item.trim().toLowerCase()) === what.slice(5) : what === 'all'
const unitOf = (l: IPOLine) => String(l.qty || '').replace(/^[\d,.\s]+/, '').trim()
const cents = (n: number) => Math.round(n * 100) / 100
/** the lines it's about: one kind of work, with a price of its own */
export const cutLines = (rows: SoldLine[], what: BulkWhat) => (what === 'all' ? [] : rows.filter((l) => l.sold > 0 && mineOf(what)(l)))

/** what it'd come to. `all`: the whole estimate (more than its lines here: what isn't on a PO, a room priced as one) */
export function cutOf(rows: SoldLine[], all: number, cut: Cut): CutDone | null {
  const v = cut.v
  if (!(v > 0) || !(all > 0)) return null
  if (cut.what === 'all') {
    const sold = Math.round(cut.how === 'pct' ? all * (1 - Math.min(100, v) / 100) : cut.how === 'off' ? all - v : v)
    return sold < 0 ? null : { sold, off: all - sold, lines: new Map() }
  }
  const mine = cutLines(rows, cut.what), was = mine.reduce((n, l) => n + l.sold, 0)
  if (!mine.length || !was) return null
  /* the same price on every one of them ("$18 a SF"): said that way */
  const each = mine.every((l) => l.n) ? mine.map((l) => cents(l.sold / l.n!)) : [], one = each.length && each.every((x) => Math.abs(x - each[0]) < 0.02) ? each[0] : undefined
  const units = Array.from(new Set(mine.map(unitOf))), unit = units.length === 1 ? units[0] : ''
  if (cut.how === 'set' && !mine.every((l) => l.n)) return null
  const share = cut.how === 'pct' ? 1 - Math.min(100, v) / 100 : cut.how === 'off' ? (was - v) / was : 0
  if (share < 0) return null
  const lines = new Map(mine.map((l) => [l.k, cents(cut.how === 'set' ? l.n! * v : l.sold * share)]))
  const now = [...lines.values()].reduce((n, x) => n + x, 0), sold = Math.round(all - was + now)
  return { sold, off: Math.round(all) - sold, lines, ...(one ? { each: [one, cut.how === 'set' ? v : cents(one * share)] as [number, number], unit } : {}) }
}
/** the lowest price the estimate can go to with this much for the installers, at no more than their share of it */
export const leastFor = (pay: number, limit: number) => (pay > 0 && limit > 0 ? Math.ceil(pay / (limit / 100) - 1e-9) : 0)
/** how much off that is, in percent: "30% off", "2.5% off" (never more than there is) */
export const pctOff = (from: number, to: number) => { const p = from > 0 ? ((from - to) / from) * 100 : 0; return p >= 10 ? Math.floor(p) : Math.floor(p * 10) / 10 }
/** the same words everywhere: "10% off", "$2,000 off", "$48,000" */
export const cutSaid = (cut: Cut, cash: (n: number) => string) => (cut.how === 'pct' ? `${cut.v}% off` : cut.how === 'off' ? `${cash(cut.v)} off` : cash(cut.v))
