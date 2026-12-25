/* (Dec 14, Jacob: "make a map… all the estimates / invoices, all the addresses… which region did we touch… things we
 * can go look for… routes to drive through and find houses that people are building… leads") What the Reports map
 * shows: every job we did and every estimate we sent (QuickBooks, two years, and Tile OS's projects), each where it
 * is; the towns we work in; and the new houses being built in those towns (the state's permit list). */
import { create } from 'zustand'
import { REAL } from '@/tileos/lib/save'
import type { Store } from '@/tileos/store'
import { placeOf, miles, type Pt } from '@/tileos/lib/route'
import { townKey, houseAddress, type NjHouse } from '@/lib/njhouses'
import { bidsOf, placesOf, type Sales, type Standing } from './reportsales'
import { getLocal, putLocal } from '@/tileos/lib/localdb'

export type SpotKind = Standing | 'new' | 'lead'
/** one place on the map */
export type Spot = {
  key: string
  kind: SpotKind
  /** the job (the street, for a new house) */
  name: string
  builder: string
  town: string
  /** what it's found by, and driven to */
  address: string
  /** its own spot (a project's pin, a lot on the state's map) — else found from the address */
  pin?: Pt
  amount?: number
  /** the estimate's day, or the permit's */
  date?: string
  jobId?: string
  /** an estimate in Tile OS */
  estimateId?: string
  house?: NjHouse
  /** (Dec 23) one of a lead's projects: whose, and where it's up to */
  leadId?: string
  projId?: string
  leadStep?: string
}
/** the pins' colors: ours in the app's blue, what's waiting in amber, what we didn't get in a quiet gray (context),
 *  new houses in teal — checked apart for color-blind eyes on the map's gray */
export const KIND_COLOR: Record<SpotKind, string> = { won: '#0071e3', open: '#b06a0c', lost: '#a1a1a6', new: '#0d8a78', lead: '#6b4fd0' }
export const KIND_WORD: Record<SpotKind, string> = { won: 'Ours', open: 'Waiting for a yes', lost: 'Didn’t get', new: 'Being built', lead: 'A lead’s project' }

/** the town in an address: "12 Oak Ln, Lakewood, NJ 08701" → "Lakewood" ("" when it doesn't say) */
export function townOf(address: string): string {
  const parts = String(address || '').split(',').map((x) => x.trim()).filter(Boolean)
  while (parts.length > 1 && /^(?:[A-Z]{2}(?:\s+\d{5}(?:-\d{4})?)?|\d{5}(?:-\d{4})?|USA|United States)$/i.test(parts[parts.length - 1])) parts.pop()
  if (parts.length < 2) return ''
  return parts[parts.length - 1].replace(/\s+[A-Z]{2}(?:\s+\d{5}(?:-\d{4})?)?$/, '').replace(/\s+(?:Twp|Township)$/i, '').trim()
}
/** a job named like a place ("110 Park Place Lot 1.04", "Gordon 110 Park Place"): the street in it — "" if none */
export function streetIn(name: string): string {
  const m = String(name || '').match(/\b\d+[A-Za-z]?\s+[A-Za-z][\w .'-]*/)
  if (!m) return ''
  return m[0].replace(/\b(?:lot|unit|bldg|building|#)\b.*$/i, '').replace(/[\s,.-]+$/, '').trim()
}
const sameStreet = (a: string) => String(a || '').split(',')[0].toLowerCase().replace(/\b(?:lot|unit)\b.*$/, '').replace(/[^a-z0-9]+/g, ' ').trim()
const PRICING = ['request', 'estimating', 'proposal', 'followup']

/** every place of ours: QuickBooks' bids (one a job), the jobs only invoiced (no estimate there), Tile OS's projects —
 *  one place once (a project linked to its QuickBooks customer, or at the same street, is the same place) */
export function ourSpots(s: Pick<Store, 'estimates' | 'jobs'>, sales: Sales | undefined): Spot[] {
  const out: Spot[] = []
  const pl = sales ? placesOf(sales) : undefined
  const cust = new Map((sales?.customers || []).map((c) => [c.id, c]))
  /* where a QuickBooks customer is: its own address; else a street in its name, in its builder's town */
  const whereOf = (cid: string, name: string) => {
    const c = cust.get(cid)
    if (c?.addr) return { address: c.addr, town: c.city || townOf(c.addr) }
    const street = streetIn(c?.name || name.split(':').pop() || '')
    if (!street) return null
    let p = c?.parentId ? cust.get(c.parentId) : undefined
    for (let i = 0; i < 6 && p && !p.city && p.parentId; i++) p = cust.get(p.parentId)
    const town = p?.city || ''
    return { address: [street, town || 'NJ'].join(', '), town }
  }
  const byCust = new Map<string, Spot>()
  for (const b of bidsOf(s, sales)) {
    if (b.tileos) {
      const e = s.estimates.find((x) => x.id === b.tileos)
      const j = e ? s.jobs[e.jobId] : undefined
      if (!j) continue
      const pin = j.pin?.lat != null && j.pin?.lng != null ? { lat: j.pin.lat, lng: j.pin.lng } : undefined
      if (!j.address && !pin) continue
      out.push({ key: b.key, kind: 'open', name: j.name, builder: b.builder, town: townOf(j.address), address: j.address || `${pin!.lat},${pin!.lng}`, ...(pin ? { pin } : {}), amount: b.amount, date: b.last, jobId: j.id, estimateId: b.tileos })
      continue
    }
    const cid = b.key.slice(1)
    if (pl?.hasJobs(cid)) continue
    const w = whereOf(cid, b.docs[0]?.customer || b.job)
    if (!w) continue
    const spot: Spot = { key: b.key, kind: b.standing, name: b.job, builder: b.builder, town: w.town, address: w.address, amount: b.amount, date: b.date }
    byCust.set(cid, spot)
    out.push(spot)
  }
  /* a job only invoiced (no estimate in two years): ours */
  if (sales && pl) {
    const billed = new Map<string, { total: number; date: string; name: string }>()
    for (const i of sales.invoices) {
      if (byCust.has(i.customerId) || pl.hasJobs(i.customerId)) continue
      const x = billed.get(i.customerId)
      billed.set(i.customerId, { total: (x?.total || 0) + i.total, date: !x || i.date < x.date ? i.date : x.date, name: i.customer })
    }
    billed.forEach((x, cid) => {
      if (x.total < 1) return
      const w = whereOf(cid, x.name)
      if (!w) return
      const spot: Spot = { key: 'i' + cid, kind: 'won', name: pl.job(cid, x.name), builder: pl.builder(cid, x.name), town: w.town, address: w.address, amount: Math.round(x.total), date: x.date }
      byCust.set(cid, spot)
      out.push(spot)
    })
  }
  /* Tile OS's projects: the same place as its QuickBooks customer (its own address and pin are better), or its own */
  const streets = new Map(out.map((x) => [sameStreet(x.address), x]))
  for (const j of Object.values(s.jobs)) {
    const pin = j.pin?.lat != null && j.pin?.lng != null ? { lat: j.pin.lat, lng: j.pin.lng } : undefined
    if (!j.address && !pin) continue
    const same = (j.qb?.contract && byCust.get(j.qb.contract)) || (j.qb?.upgrades && byCust.get(j.qb.upgrades)) || (j.address ? streets.get(sameStreet(j.address)) : undefined) || out.find((x) => x.jobId === j.id)
    if (same) {
      same.jobId ||= j.id
      if (j.address) { same.address = j.address; same.town = townOf(j.address) || same.town }
      if (pin) same.pin = pin
      if (same.kind !== 'won' && !PRICING.includes(j.stage)) same.kind = 'won'
      continue
    }
    const est = s.estimates.filter((e) => e.jobId === j.id)
    const kind: SpotKind = !PRICING.includes(j.stage) ? 'won' : est.length && est.every((e) => e.status === 'lost') ? 'lost' : 'open'
    const spot: Spot = { key: 'j' + j.id, kind, name: j.name, builder: j.client || '', town: townOf(j.address), address: j.address || `${pin!.lat},${pin!.lng}`, ...(pin ? { pin } : {}), jobId: j.id }
    out.push(spot)
    if (j.address) streets.set(sameStreet(j.address), spot)
  }
  return out
}

/** where it is: its own spot, or found (undefined: not looked up yet; null: the map doesn't know it) */
export const ptOf = (x: Spot): Pt | null | undefined => x.pin || placeOf(x.address)
/** the middle of where we work (the place to look near): the middle of the known spots, each way */
export function middleOf(pts: Pt[]): Pt | null {
  if (!pts.length) return null
  const mid = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)] }
  return { lat: mid(pts.map((p) => p.lat)), lng: mid(pts.map((p) => p.lng)) }
}

/* ================= new houses being built: the state's list, kept a day on this device ================= */
type HousesState = { houses: NjHouse[]; towns: string[]; at?: number; reading: boolean; why?: string; detail?: string; found?: number; missed?: string }
const HKEY = 'tileos-newhouses'
export const useNewHouses = create<HousesState>(() => ({ houses: [], towns: [], reading: false }))
let loadingH: Promise<void> | null = null
/** what was read last, from this device — once */
export function loadNewHouses(): Promise<void> {
  return (loadingH ||= (async () => {
    try {
      const v = await getLocal<Partial<HousesState>>(HKEY)
      if (v && Array.isArray(v.houses) && !useNewHouses.getState().at) useNewHouses.setState(v)
    } catch { /* fine: read again */ }
    try { localStorage.removeItem(HKEY) } catch { /* fine */ }
  })())
}
/* asked for other towns while reading: read for those once it's done */
let next: string[] | null = null
/** read the state's list for these towns (a day old, or other towns: read again) */
export async function readNewHouses(towns: string[], force = false): Promise<void> {
  const st = useNewHouses.getState()
  if (st.reading) { next = towns; return }
  const same = towns.length === st.towns.length && towns.every((t) => st.towns.includes(t))
  if (!force && same && st.at && Date.now() - st.at < 24 * 3600_000) return
  const read = REAL.newHouses
  if (!read) { useNewHouses.setState({ why: 'notlive' }); return }
  useNewHouses.setState({ reading: true, why: undefined, detail: undefined })
  try {
    const r = await read(towns)
    if (!r.ok) { next = null; useNewHouses.setState({ reading: false, why: r.why, detail: r.detail }); return }
    const got = { houses: r.houses, towns, at: Date.now(), found: r.found, missed: r.missed }
    useNewHouses.setState({ ...got, reading: false })
    void putLocal(HKEY, got).catch(() => { /* not kept: read again next time */ })
  } catch {
    useNewHouses.setState({ reading: false, why: 'offline' })
  }
  if (next) { const t = next; next = null; await readNewHouses(t) }
}
/** new houses as places on the map: only the ones near where we work (40 miles — a town of the same name elsewhere
 *  stays off) */
export function houseSpots(houses: NjHouse[], center: Pt | null): Spot[] {
  return houses
    .filter((h) => h.pt && (!center || miles(center, h.pt) <= 40))
    .map((h) => ({ key: 'h' + h.id, kind: 'new' as const, name: h.street || `Block ${h.block} Lot ${h.lot}`, builder: '', town: h.town.replace(/ Township$/, ''), address: houseAddress(h), pin: h.pt, amount: h.cost, date: h.date, house: h }))
}

/* ================= the towns ================= */
export type Town = { key: string; town: string; won: number; wonAmt: number; open: number; openAmt: number; lost: number; houses: number; pts: Pt[] }
/** each town we work in (and the new houses in it), the most of ours first */
export function townsOf(spots: Spot[], placed: Map<string, Pt>): Town[] {
  const by = new Map<string, Town>()
  for (const x of spots) {
    const key = townKey(x.town)
    if (!key) continue
    let t = by.get(key)
    if (!t) { t = { key, town: x.town, won: 0, wonAmt: 0, open: 0, openAmt: 0, lost: 0, houses: 0, pts: [] }; by.set(key, t) }
    if (x.kind === 'won') { t.won++; t.wonAmt += x.amount || 0 }
    if (x.kind === 'open') { t.open++; t.openAmt += x.amount || 0 }
    if (x.kind === 'lost') t.lost++
    if (x.kind === 'new') t.houses++
    else if (t.town.length > x.town.length && x.town) t.town = x.town
    const pt = placed.get(x.key)
    if (pt) t.pts.push(pt)
  }
  return [...by.values()].filter((t) => t.won + t.open + t.lost > 0 || t.houses > 0).sort((a, b) => b.won - a.won || b.open - a.open || b.houses - a.houses || a.town.localeCompare(b.town))
}
