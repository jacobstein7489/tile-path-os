/* An estimate's lines while they're written (features/estwrite): the same list whether it's Tile OS's own or one from
 * QuickBooks — a heading is a floor or a room, the lines under it are its work. And what usually goes on one: the lines,
 * and the rooms with their lines, from the estimates already made — so a room comes with its work, at the price QuickBooks
 * has for it, and only the sizes are typed in */
import type { Store } from '@/tileos/store'
import { curRev, type Estimate, type EstLine } from '@/tileos/data/estimates'
import type { QbEst } from '@/lib/quickbooks'
import { amountOf, type WriteLine } from '@/lib/estlines'
import { paperGroups, paperText } from './estpaper'
import { headParts, WHOLE } from '@/lib/estheads'
import { floorIn, calm, qbRooms } from './qbestlist'
import { qbPrice } from './qbprices'
import { workOf } from './poest'
import { cutOf, type Cut } from './trycut'

export type WLine = WriteLine & {
  /** this line, on the screen */
  k: string
  /** Tile OS's own item */
  tid?: string
  /** how many is still to be typed in: nothing until it is */
  ask?: boolean
}
let n = 0
export const newKey = () => 'w' + Date.now().toString(36) + (++n).toString(36)
export const headLine = (text: string): WLine => ({ k: newKey(), kind: 'head', text, amount: 0 })
export const workLine = (o: Partial<WLine> = {}): WLine => ({ k: newKey(), kind: 'work', text: '', amount: 0, ...o })
/** what it comes to: nothing yet while its size isn't in */
export const sumLine = (l: WLine) => (l.ask ? 0 : amountOf(l))
/** a unit you measure (SF, LF): one can't be guessed */
export const measured = (u?: string) => !!u && /^(sf|lf|sy|sq|cy)$/i.test(u)

/* ---------------- sections: a heading and what's under it ---------------- */
export type Section = { head?: WLine; lines: WLine[]; /** its floor ("2nd floor"), when the heading is one or says one */ floor?: string; /** only a floor's name: its rooms come after it */ only: boolean }
export function sectionsOf(lines: WLine[]): Section[] {
  const out: Section[] = []
  for (const l of lines) {
    /* (a blank line there, with work right under it: what's under it is for the whole job) */
    if (l.kind === 'head') { const f = floorIn(calm(l.text.trim())); out.push({ head: l, lines: [], floor: f?.floor, only: !!f && !f.room }) }
    else { if (!out.length) out.push({ lines: [], only: false }); out[out.length - 1].lines.push(l) }
  }
  return out
}

/* ---------------- Tile OS's own estimate ---------------- */
export function fromOwn(s: Pick<Store, 'items'>, e: Estimate): WLine[] {
  const rev = curRev(e)
  const groups = paperGroups(rev)
  const named = (f: string) => !['Scope', 'Other areas'].includes(f)
  const out: WLine[] = []
  /* what's on no floor first: under a floor's name it would be on that floor */
  ;[...groups.filter((g) => !named(g.floor)), ...groups.filter((g) => named(g.floor))].forEach((g) => {
    if (named(g.floor)) out.push({ k: 'f:' + g.floor, kind: 'head', text: g.floor, amount: 0 })
    g.areas.forEach((a) => {
      if (a.name) out.push({ k: 'r:' + a.name, kind: 'head', text: a.note ? `${a.name} | ${a.note}` : a.name, amount: 0 })
      a.lines.forEach((l) => {
        const it = s.items.find((i) => i.id === l.itemId)
        const w: WLine = { k: l.id, kind: 'work', text: paperText(l, it?.name, e.jobId), amount: 0, ...(it ? { item: it.qb || it.name, tid: it.id } : {}), ...(l.qty ? { qty: l.qty } : {}), ...(l.rate ? { rate: l.rate } : {}), ...(l.qty || !it ? {} : { ask: true }) }
        out.push({ ...w, amount: sumLine(w) })
      })
    })
  })
  return out
}
/** and back: its rooms and its lines. A line whose words weren't touched keeps the surface and the tile it's for */
export function toOwn(s: Pick<Store, 'items'>, e: Estimate, lines: WLine[]): { areas: { name: string; floor?: string; note?: string }[]; lines: EstLine[] } {
  const was = new Map(curRev(e).lines.map((l) => [l.id, l]))
  const areas: { name: string; floor?: string; note?: string }[] = []
  const out: EstLine[] = []
  let floor: string | undefined, area = ''
  for (const l of lines) {
    if (l.kind === 'kept') continue
    if (l.kind === 'head') {
      const t = l.text.trim()
      if (!t) { if (l.gap) { area = ''; floor = undefined } continue }
      const f = floorIn(t)
      if (f) floor = f.floor
      if (f && !f.room) { area = ''; continue }
      const [name, ...note] = (f ? f.room : t).split('|').map((x) => x.trim())
      let one = name, i = 2
      while (areas.some((a) => a.name.toLowerCase() === one.toLowerCase())) one = `${name} #${i++}`
      areas.push({ name: one, ...(floor ? { floor } : {}), ...(note.join(' | ') ? { note: note.join(' | ') } : {}) })
      area = one
      continue
    }
    if (!l.text.trim() && !l.item && l.rate == null) continue
    const old = was.get(l.k)
    const same = old && paperText(old, s.items.find((i) => i.id === old.itemId)?.name, e.jobId) === l.text
    out.push({
      id: l.k, area, itemId: l.tid || '', qty: l.ask ? 0 : l.qty ?? (l.rate != null ? 1 : 0), rate: l.rate ?? 0,
      ...(same && old.desc ? { desc: old.desc } : !same && l.text.trim() ? { desc: l.text.trim() } : {}),
      ...(same && old.surface ? { surface: old.surface } : {}), ...(same && old.tile ? { tile: old.tile } : {}),
    })
  }
  return { areas, lines: out }
}

/* ---------------- what usually goes on one ---------------- */
export type Usual = { text: string; item?: string; rate?: number; /** how many times it was on one */ n: number; /** always one of it (a niche, a saddle): no size to type */ one: boolean }
export type UsualRoom = { name: string; n: number; lines: Usual[] }
const norm = (t: string) => t.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
/** the room itself, without that job's size and what comes after it: "MASTER BATHROOM (10.5x12) Shower to ceiling" is a
 *  Master bathroom */
export const roomBase = (t: string) => calm(headParts(t).name.replace(/\s*#\s*\d+[a-z]?$/i, ''))
/** the same room said another way: "MASTER BATHROOM #2", "Master bath" */
export const roomKey = (t: string) => norm(roomBase(t).replace(/#\s*\d+/g, '')).replace(/\bbathroom\b/g, 'bath').replace(/\bprimary\b/g, 'master').replace(/\s\d+$/, '').trim()
const first = (t: string) => t.split('\n')[0].trim()
type Tally = { text: string; item?: string; rate?: number; n: number; ones: number; at: number }
const done = (x: Tally): Usual => ({ text: x.text, ...(x.item ? { item: x.item } : {}), ...(x.rate ? { rate: x.rate } : {}), n: x.n, one: x.ones / x.n >= 0.8 })
const memo = new WeakMap<QbEst[], { lines: Usual[]; rooms: UsualRoom[]; item?: string }>()
/** from every estimate, the newest first: each line once with its last price, each room once with the lines it mostly has */
export function usualOf(list: QbEst[]): { lines: Usual[]; rooms: UsualRoom[]; /** what most lines are on */ item?: string } {
  const had = memo.get(list)
  if (had) return had
  const lines = new Map<string, Tally>()
  const rooms = new Map<string, { name: string; n: number; lines: Map<string, Tally & { pos: number }> }>()
  const items = new Map<string, number>()
  const add = <T extends Tally>(m: Map<string, T>, key: string, l: QbEst['lines'][number], more: Omit<T, keyof Tally>) => {
    const x = m.get(key)
    const one = !l.qty || l.qty === 1 ? 1 : 0
    if (x) { x.n++; x.ones += one } else m.set(key, { text: calm(first(l.desc || l.item || '')), item: l.item, rate: l.rate || (l.qty ? l.amount / l.qty : l.amount), n: 1, ones: one, at: m.size, ...more } as unknown as T)
  }
  ;[...list].sort((a, b) => b.date.localeCompare(a.date)).forEach((e) => qbRooms(e).forEach((r) => {
    const work = r.lines.filter((l) => l.amount && first(l.desc || l.item || ''))
    work.forEach((l) => { add(lines, norm(first(l.desc || l.item || '')), l, {}); if (l.item) items.set(l.item, (items.get(l.item) || 0) + 1) })
    const name = r.name && r.name !== WHOLE ? roomBase(r.name) : ''
    const key = roomKey(name)
    if (!key || !work.length || key.length > 40) return
    let x = rooms.get(key)
    if (!x) { x = { name, n: 0, lines: new Map() }; rooms.set(key, x) }
    x.n++
    work.forEach((l, i) => add(x!.lines, norm(first(l.desc || l.item || '')).replace(/\d+/g, '#'), l, { pos: i }))
  }))
  const out = {
    lines: [...lines.values()].sort((a, b) => b.n - a.n || a.at - b.at).map(done),
    rooms: [...rooms.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).map((r) => {
      const all = [...r.lines.values()]
      /* what's in it most times. Done once or twice: what was on the last one */
      const most = r.n < 3 ? all : all.filter((l) => l.n / r.n >= 0.4)
      return { name: r.name, n: r.n, lines: (most.length ? most : all).sort((a, b) => a.pos - b.pos || a.at - b.at).slice(0, 10).map(done) }
    }),
    item: [...items.entries()].sort((a, b) => b[1] - a[1])[0]?.[0],
  }
  memo.set(list, out)
  return out
}
/** (Dec 28, 16:53) what a piece of work costs: the price its item has in QuickBooks, else on the Items list. None there:
 *  what it was charged the last time */
export const priceOf = (s: Pick<Store, 'items'>, item?: string, last?: number): number | undefined => qbPrice(item) || (item ? s.items.find((i) => i.qb === item || i.name === item)?.price : 0) || last || undefined
/** one of them, as a line to write: its price is in, its size is asked */
export function lineFrom(s: Pick<Store, 'items'>, u: Pick<Usual, 'text' | 'item' | 'rate' | 'one'>): WLine {
  const it = u.item ? s.items.find((i) => i.qb === u.item || i.name === u.item) : undefined
  const rate = priceOf(s, u.item, u.rate)
  const w = workLine({ text: u.text, ...(u.item ? { item: u.item } : {}), ...(it ? { tid: it.id } : {}), ...(rate ? { rate: Math.round(rate * 100) / 100 } : {}), ...(u.one ? { qty: 1 } : { ask: true }) })
  return { ...w, amount: sumLine(w) }
}
/** what's typed, found: in the lines made before, then in the items. Every word of it is in there */
export type Hit = Usual & { key: string; unit?: string }
export function findWork(s: Pick<Store, 'items'>, u: { lines: Usual[] }, typed: string, max = 7): Hit[] {
  const q = norm(typed).split(' ').filter(Boolean)
  if (!q.length) return []
  const score = (t: string) => { const w = ' ' + norm(t); return q.every((x) => w.includes(' ' + x)) ? (w.startsWith(' ' + q.join(' ')) ? 2 : 1) : 0 }
  const unit = (item?: string) => s.items.find((i) => i.qb === item || i.name === item)?.unit
  const old = u.lines.map((l) => ({ l, p: score(l.text) || (score(`${l.text} ${l.item || ''}`) ? 0.5 : 0) })).filter((x) => x.p).sort((a, b) => b.p - a.p || b.l.n - a.l.n).slice(0, max).map(({ l }): Hit => ({ ...l, ...(priceOf(s, l.item, l.rate) ? { rate: priceOf(s, l.item, l.rate) } : {}), key: 'l:' + l.text, unit: unit(l.item) }))
  const seen = new Set(old.map((h) => norm(h.text)))
  /* an item whose work is there already, in its own words and at its price: once */
  const its = s.items.filter((i) => i.id !== 'o-room' && !/^[\s\-–—.]+$/.test(i.name) && score(`${i.name} ${i.desc || ''}`) && !seen.has(norm(i.name)) && !old.some((h) => h.item === (i.qb || i.name)))
    .sort((a, b) => score(b.name) - score(a.name) || Number(b.type === 'labor') - Number(a.type === 'labor'))
    .map((i): Hit => ({ key: 'i:' + i.id, text: calm(first(i.desc || '') || i.name), item: i.qb || i.name, ...(priceOf(s, i.qb || i.name, i.price) ? { rate: priceOf(s, i.qb || i.name, i.price) } : {}), n: 0, one: !measured(i.unit) && !!i.unit, unit: i.unit }))
  return [...old, ...its].slice(0, max)
}

/** (Dec 30, 18:47) a discount that was tried on its PO, on the estimate's own lines. On all of it: a line of its own, "Discount". On one
 *  kind of work: the new price, on each line of it */
export function withCut(s: Pick<Store, 'items'>, lines: WLine[], cut: Cut): WLine[] {
  const work = lines.filter((l) => l.kind === 'work' && sumLine(l) > 0)
  const all = lines.reduce((n, l) => n + sumLine(l), 0)
  const rows = work.map((l) => { const w = workOf(s.items, { item: l.item, desc: l.text, qty: l.qty }); return { k: l.k, item: w.name, ...(w.it ? { itemId: w.it.id } : {}), n: w.n, qty: w.qty, amount: 0, sold: sumLine(l) } })
  const done = cutOf(rows, all, cut)
  if (!done) return lines
  if (cut.what !== 'all') return lines.map((l) => { const now = done.lines.get(l.k); if (now == null) return l; const w = { ...l, rate: Math.round((now / (l.qty || 1)) * 100) / 100 }; return { ...w, amount: sumLine(w) } })
  const off = Math.round((cut.how === 'pct' ? (all * Math.min(100, cut.v)) / 100 : cut.how === 'off' ? cut.v : all - cut.v) * 100) / 100
  const its = s.items.find((i) => /^discounts?$/i.test(i.name))
  const w = workLine({ text: cut.how === 'pct' ? `Discount ${cut.v}%` : 'Discount', qty: 1, rate: -off, ...(its ? { item: its.qb || its.name, tid: its.id } : {}) })
  return off ? [...lines, { ...w, amount: sumLine(w) }] : lines
}

/** a size typed the way it's measured: "12x8" is 96, "12x8+10" is 106, "30.4 SF" is 30.4 */
export function sizeOf(t: string): number | undefined {
  const s = t.toLowerCase().replace(/[,$\s'’′"″]/g, '').replace(/[×*]/g, 'x').replace(/(sf|lf|sqft|ft|sy|ea|sq)$/, '')
  let sum = 0, any = false
  for (const part of s.match(/[+-]?[^+-]+/g) || []) {
    const f = part.replace(/^[+-]/, '').split('x').filter(Boolean).map(Number)
    if (!f.length || f.some((x) => !isFinite(x))) continue
    sum += (part[0] === '-' ? -1 : 1) * f.reduce((a, b) => a * b, 1)
    any = true
  }
  return any ? Math.round(sum * 100) / 100 : undefined
}

/* ---------------- floors, and the rooms on each ---------------- */
/** (Dec 28, 16:53) a floor and what's on it: its heading's place, its rooms' places (in the sections' order). Rooms before any
 *  floor: a block with none */
export type FloorBlock = { floor?: number; rooms: number[]; /** (Dec 31) for the whole job, on no floor */ whole?: boolean }
export function blocksOf(parts: Section[]): FloorBlock[] {
  const out: FloorBlock[] = []
  parts.forEach((p, i) => { if (p.only) out.push({ floor: i, rooms: [] }); else if (p.head?.gap && !p.head.text.trim()) out.push({ rooms: [i], whole: true }); else { if (!out.length) out.push({ rooms: [] }); out[out.length - 1].rooms.push(i) } })
  return out
}
/** the floors a house has, from the ground up the way they're worked on */
export const FLOOR_NAMES = ['Basement', '1st floor', '2nd floor', '3rd floor', 'Attic', 'Outside']
/** "Main floor", "First floor" and "1ST FLOOR" are the 1st one */
export const floorName = (t: string) => { const x = calm(t.trim()).toLowerCase(); return /^(main|ground|first|1st|downstairs|d\/s)\b/.test(x) ? '1st floor' : /^(second|2nd|upper|upstairs|u\/s)\b/.test(x) ? '2nd floor' : /^(third|3rd|top)\b/.test(x) ? '3rd floor' : FLOOR_NAMES.find((f) => f.toLowerCase() === x) || calm(t.trim()) }
/** the next floor up that isn't on it yet: where a copy of one goes */
export const nextFloor = (have: string[], from: string): string | undefined => { const i = FLOOR_NAMES.indexOf(floorName(from)), free = (f: string) => !have.some((h) => floorName(h) === f); return [...FLOOR_NAMES.slice(i + 1), ...FLOOR_NAMES.slice(0, Math.max(0, i))].find(free) }
/** what goes to QuickBooks: a floor nothing was put on isn't on the estimate */
export function noEmptyFloors<T extends WLine>(lines: T[]): T[] {
  const parts = sectionsOf(lines), blocks = blocksOf(parts)
  const off = new Set(blocks.filter((b) => b.floor != null && !b.rooms.length && !parts[b.floor].lines.length).map((b) => parts[b.floor!].head!.k))
  return off.size ? lines.filter((l) => !off.has(l.k)) : lines
}
