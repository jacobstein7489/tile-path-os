/* (Dec 31, 16:57, Jacob: "I made a PO for Philip for 3.75 floor, 3.25 walls. I go now make another PO, pops up different pricing… Where
 * are these prices coming from?… Why didn't the prices save?") What an installer gets for a piece of work, the same answer everywhere:
 *   1. his last PO that has it, or what somebody typed for him since
 *   2. what QuickBooks shows he was paid most often for it
 *   3. floor tile he has no price for: the same as his other floor tile (a wall: as his other wall tile)
 *   4. the standard price (Items)
 * No screen, nothing saved here (crewprices.ts does) */
import type { Store } from '@/tileos/store'
import type { IPO, IPOLine } from '@/tileos/data/field'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { isoFromLabel } from '@/tileos/lib/today'
import { byRate } from '@/lib/poline'
import { isFloor, isWall, stoneOf } from './pobulk'

/** where a price of his is from: a PO, typed for him, or QuickBooks. `but`: POs whose price for it was for that PO only */
export type PriceFrom = { by: 'po' | 'hand' | 'qb'; po?: string; /** the day */ on?: string; /** picked from QuickBooks by somebody, not filled in by itself */ sure?: boolean; /** what it was before that PO (0: none) */ was?: number; but?: string[] }
type Rates = Record<string, Record<string, number>>
type S = { rules: { crewRates?: Rates; crewRatesFrom?: Record<string, Record<string, PriceFrom>> }; items: { id: string; name?: string; unit?: string; cost: number }[] }
const near = (a: number, b: number) => Math.abs(a - b) < 0.005
const kind = (i: { name?: string; unit?: string }) => { const l = { item: i.name || '', qty: `1 ${i.unit || ''}`, amount: 0 }; return isFloor(l) ? 'floor' : isWall(l) ? 'wall' : '' }

/* his floor tile and his wall tile, when all of what's from his POs is one price: figured once for the prices as they are */
const alike = new WeakMap<object, { items: unknown; by: Map<string, { floor?: number; wall?: number }> }>()
function likeOf(s: S, crew: string): { floor?: number; wall?: number } {
  const all = s.rules.crewRates
  if (!all) return {}
  let c = alike.get(all)
  if (!c || c.items !== s.items) alike.set(all, (c = { items: s.items, by: new Map() }))
  const had = c.by.get(crew)
  if (had) return had
  const seen: Record<'floor' | 'wall', number[]> = { floor: [], wall: [] }
  Object.entries(all[crew] || {}).forEach(([id, rate]) => {
    const it = s.items.find((i) => i.id === id), k = it ? kind(it) : ''
    if (k && rate > 0 && (s.rules.crewRatesFrom?.[crew]?.[id]?.by === 'po')) seen[k].push(rate)
  })
  const one = (l: number[]) => (l.length && l.every((x) => near(x, l[0])) ? l[0] : undefined)
  const out = { floor: one(seen.floor), wall: one(seen.wall) }
  c.by.set(crew, out)
  return out
}
export type HisPrice = { rate: number; by: 'po' | 'hand' | 'qb' | 'own' | 'like' | 'std' | ''; po?: string; on?: string }
export function hisPrice(s: S, crew: string | undefined | null, itemId: string): HisPrice {
  const it = s.items.find((i) => i.id === itemId)
  if (crew) {
    const own = s.rules.crewRates?.[crew]?.[itemId]
    if (own != null && own >= 0) { const f = s.rules.crewRatesFrom?.[crew]?.[itemId]; return { rate: own, by: f?.by || 'own', ...(f?.po ? { po: f.po } : {}), ...(f?.on ? { on: f.on } : {}) } }
    const k = it ? kind(it) : '', like = k ? likeOf(s, crew)[k as 'floor' | 'wall'] : undefined
    if (like) return { rate: like, by: 'like' }
  }
  return it?.cost ? { rate: it.cost, by: 'std' } : { rate: 0, by: '' }
}

/** what a PO pays for each kind of work: the rate on most of its lines (as many on two: the one with more of it). Marble and the like is
 *  paid more, by itself: it isn't his price for that work. Neither is a sum typed in, or one with no pay */
export function ratesOn(lines: IPOLine[]): Map<string, number> {
  const by = new Map<string, Map<number, { lines: number; n: number }>>()
  lines.forEach((l) => {
    if (!l.itemId || !l.rate || l.free || !byRate(l) || stoneOf(l)) return
    const m = by.get(l.itemId) || new Map<number, { lines: number; n: number }>(), r = Math.round(l.rate * 100) / 100, x = m.get(r) || { lines: 0, n: 0 }
    m.set(r, { lines: x.lines + 1, n: x.n + (l.n || 0) }); by.set(l.itemId, m)
  })
  return new Map([...by].map(([id, m]) => [id, [...m].sort((a, b) => b[1].lines - a[1].lines || b[1].n - a[1].n)[0][0]]))
}
/** the day it went to him */
const sentOn = (p: Pick<IPO, 'log' | 'date'>) => isoFromLabel([...(p.log || [])].reverse().find((l) => /\bsent to /i.test(l.text))?.date) || isoFromLabel(p.date) || ''
const num = (id: string) => Number(/(\d+)\D*$/.exec(id)?.[1] || 0)
/** it's after where his price is from now: a later day, the same day and a later number, or the very same PO (changed since) */
function after(p: Pick<IPO, 'id'>, on: string, f: PriceFrom | undefined): boolean {
  if (!f || (f.by === 'qb' && !f.sure) || f.po === p.id) return true
  return on > (f.on || '') || (on === f.on && f.by === 'po' && !!f.po && num(p.id) > num(f.po))
}
export type Learned = { crew: PersonKey; itemId: string; rate: number; /** what it was until now */ was: number; po: string; on: string }
/** what his POs say his prices are, where Tile OS says something else: the ones that went out, his last one that has that work */
export function pricesOnPOs(s: Pick<Store, 'ipos' | 'rules' | 'items'>): Learned[] {
  const out: Learned[] = [], seen = new Set<string>()
  const list = s.ipos.filter((p) => (p.status === 'Sent' || p.status === 'Accepted') && p.lines.some((l) => l.rate)).map((p) => ({ p, on: sentOn(p) })).sort((a, b) => b.on.localeCompare(a.on) || num(b.p.id) - num(a.p.id))
  list.forEach(({ p, on }) => ratesOn(p.lines).forEach((rate, itemId) => {
    const k = `${p.crew}|${itemId}`, f = s.rules.crewRatesFrom?.[p.crew]?.[itemId]
    if (seen.has(k) || f?.but?.includes(p.id)) return
    seen.add(k)
    if (!after(p, on, f) || !s.items.some((i) => i.id === itemId)) return
    const own = s.rules.crewRates?.[p.crew]?.[itemId]
    if (own == null || !near(own, rate) || f?.by !== 'po' || f.po !== p.id) out.push({ crew: p.crew, itemId, rate, was: hisPrice(s, p.crew, itemId).rate, po: p.id, on })
  }))
  return out
}

/** in words, for a price on his page */
export const fromSays = (p: HisPrice, k?: 'floor' | 'wall'): string => (p.by === 'po' ? `From ${p.po || 'his last PO'}` : p.by === 'hand' ? 'Typed in' : p.by === 'qb' ? 'QuickBooks, what he was paid most' : p.by === 'like' ? `Same as his other ${k || 'floor'} tile` : '')
export const kindOfWork = kind
/** (Jacob: "Where are these prices coming from?") one line for a PO (`me`: this one's number, what's typed on it isn't from anywhere): the
 *  last PO, else his own list. The ones nobody said for him are named: from QuickBooks, like his other tile, the standard price */
export function whereFrom(s: S, crew: PersonKey, lines: Pick<IPOLine, 'itemId' | 'item' | 'rate' | 'free'>[], me?: string): string {
  const seen = new Map<string, { name: string; p: HisPrice }>()
  lines.forEach((l) => { if (l.itemId && l.rate && !l.free && !seen.has(l.itemId)) { const p = hisPrice(s, crew, l.itemId); if (near(p.rate, l.rate) && !(me && p.po === me)) seen.set(l.itemId, { name: l.item, p }) } })
  const all = [...seen.values()], pos = all.filter((x) => x.p.by === 'po'), ids = [...new Set(pos.map((x) => x.p.po))], own = all.filter((x) => ['hand', 'own'].includes(x.p.by))
  const he = PEOPLE[crew]?.short || 'him'
  const first = pos.length ? `Prices from ${ids.length === 1 && ids[0] ? ids[0] : `${he}’s last POs`}` : own.length ? `${he}’s own prices` : ''
  const say = (by: HisPrice['by'], words: string) => { const l = all.filter((x) => x.p.by === by); return l.length ? `${l.length > 1 ? (l.length === all.length ? 'Prices' : `${l.length} ${first ? 'others' : 'prices'}`) : l[0].name} ${words}` : '' }
  return [first, say('qb', 'from QuickBooks'), say('like', 'like his other tile'), say('std', 'at the standard price')].filter(Boolean).slice(0, 3).join('. ')
}
