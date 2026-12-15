/* (Dec 14, Jacob: "find houses that people are building… find leads") New houses being built in New Jersey, from the
 * state's own public lists — no key, nothing to sign up for:
 *   1. NJ Construction Permit Data (data.nj.gov, dataset w9se-dmra): every town files its permits through PermitsNJ;
 *      updated monthly (the last two months aren't checked yet). New buildings (permit type 04) for people to live in
 *      (use group R), with a permit and no certificate of occupancy yet: being built now.
 *   2. NJGIN Parcels and MOD-IV Composite (the state's parcel map): each permit's block and lot → its street address and
 *      where it is. A lot too new for the map: the middle of its block.
 * These are the plain parts (no server, no fetch) — the server function that asks is in newhouses.ts */

export type NjHouse = {
  /** town code, block, lot */
  id: string
  town: string
  county: string
  /** the town's 4-digit code (county + town, the tax file's) */
  mun: string
  block: string
  lot: string
  permit: string
  /** the day the permit was issued (ISO) */
  date: string
  /** what the builder said it costs, and its size */
  cost?: number
  sqft?: number
  /** homes it makes */
  units?: number
  /** its street address, when the parcel map knows it ("12 OAK LN") */
  street?: string
  pt?: { lat: number; lng: number }
  /** the lot is too new for the parcel map: the middle of its block */
  near?: boolean
}

export const PERMITS = 'https://data.nj.gov/resource/w9se-dmra.json'
export const PARCELS = 'https://services2.arcgis.com/XVOqAjTOJ5P6ngMu/arcgis/rest/services/Parcels_Composite_NJ_WM/FeatureServer/0/query'

/** a block or lot the same way on both lists: no spaces, no leading zeros, no trailing zeros after a point
 *  ("00123" → "123", "1.040" → "1.04", "1.0" → "1", " 12a " → "12A") */
export function normBL(x: unknown): string {
  const t = String(x ?? '').trim().toUpperCase()
  if (!t) return ''
  if (/^\d+(\.\d+)?$/.test(t)) {
    const [a, b = ''] = t.split('.')
    const head = a.replace(/^0+(?=\d)/, '')
    const tail = b.replace(/0+$/, '')
    return tail ? `${head}.${tail}` : head
  }
  return t.replace(/^0+(?=[0-9])/, '').replace(/\s+/g, ' ')
}
/** "Lakewood" → "LAKEWOOD" (letters and spaces only — it goes into the state's query) */
export const townKey = (t: string) => String(t || '').toUpperCase().replace(/\bTOWNSHIP\b|\bTWP\b|\bBORO(UGH)?\b|\bCITY\b/g, ' ').replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim()
const q = (s: string) => `'${s.replace(/'/g, "''")}'`

/** the state's permit list: new homes in these towns, permitted since that day, the newest first */
export function permitsUrl(towns: string[], since: string, limit = 3000): string {
  const like = towns.map(townKey).filter(Boolean).slice(0, 12).map((t) => `upper(muniname) like ${q(t + '%')}`)
  const where = [`permittype in ('04','4')`, `upper(usegroup) like 'R%'`, `permitdate >= ${q(since)}`, like.length ? `(${like.join(' OR ')})` : 'false'].join(' AND ')
  const p = new URLSearchParams({ $where: where, $order: 'permitdate DESC', $limit: String(limit) })
  return `${PERMITS}?${p.toString()}`
}

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : undefined }
const title = (t: string) => t.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bTwp\b/, 'Township')
/** the permit rows → one house per lot (its newest permit), without the ones finished (a certificate issued), and only
 *  the towns asked (a town of the same name elsewhere, too far: the map leaves it out) */
export function housesOf(rows: unknown): NjHouse[] {
  if (!Array.isArray(rows)) return []
  const out = new Map<string, NjHouse>()
  for (const r of rows as Record<string, unknown>[]) {
    if (!r || typeof r !== 'object') continue
    if (String(r.certdate ?? '').trim()) continue
    const munRaw = String(r.treasurycode ?? '').replace(/\D/g, '')
    const mun = munRaw ? munRaw.padStart(4, '0') : ''
    const block = normBL(r.block)
    const lot = normBL(r.lot)
    if (!mun || !block || !lot) continue
    const id = `${mun}_${block}_${lot}`
    const date = String(r.permitdate ?? '').slice(0, 10)
    const was = out.get(id)
    if (was && was.date >= date) continue
    const units = (num(r.salegained) || 0) + (num(r.rentgained) || 0)
    out.set(id, {
      id,
      town: title(String(r.muniname ?? '').trim()),
      county: title(String(r.county ?? '').trim()),
      mun,
      block,
      lot,
      permit: String(r.permitno ?? r.recordid ?? '').trim(),
      date,
      ...(num(r.constcost) ? { cost: num(r.constcost) } : {}),
      ...(num(r.squarefeet) ? { sqft: num(r.squarefeet) } : {}),
      ...(units > 0 ? { units } : {}),
    })
  }
  return [...out.values()].sort((a, b) => b.date.localeCompare(a.date))
}

/** the parcel map's question for these lots of one town */
export function lotsWhere(mun: string, lots: { block: string; lot: string }[]): string {
  return `PCL_MUN = ${q(mun)} AND (${lots.map((l) => `(PCLBLOCK = ${q(l.block)} AND PCLLOT = ${q(l.lot)})`).join(' OR ')})`
}
/** …and for every lot of these blocks (to find the middle of a block) */
export function blocksWhere(mun: string, blocks: string[]): string {
  return `PCL_MUN = ${q(mun)} AND PCLBLOCK IN (${blocks.map(q).join(',')})`
}
/** a parcel's middle: the middle of its outline's corners (good enough to drive to) */
export function middleOf(g: unknown): { lat: number; lng: number } | undefined {
  const rings = (g as { rings?: number[][][] })?.rings
  if (!Array.isArray(rings) || !rings.length) return undefined
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const ring of rings) for (const p of ring || []) {
    if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue
    minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1])
  }
  if (!Number.isFinite(minX)) return undefined
  const pt = { lat: (minY + maxY) / 2, lng: (minX + maxX) / 2 }
  return Math.abs(pt.lat) <= 90 && Math.abs(pt.lng) <= 180 ? pt : undefined
}
type Feature = { attributes?: Record<string, unknown>; geometry?: unknown }
/** the parcel map's answer → each lot's street and middle, put on the houses */
export function placeLots(houses: NjHouse[], features: Feature[]): void {
  const at = new Map<string, Feature>()
  for (const f of features || []) {
    const a = f?.attributes || {}
    const id = `${String(a.PCL_MUN ?? '').replace(/\D/g, '').padStart(4, '0')}_${normBL(a.PCLBLOCK)}_${normBL(a.PCLLOT)}`
    if (!at.has(id) || (!at.get(id)!.attributes?.PROP_LOC && a.PROP_LOC)) at.set(id, f)
  }
  for (const h of houses) {
    const f = at.get(h.id)
    if (!f) continue
    const pt = middleOf(f.geometry)
    if (pt) h.pt = pt
    const street = String(f.attributes?.PROP_LOC ?? '').trim()
    if (street) h.street = title(street).replace(/\b(\d+)(St|Nd|Rd|Th)\b/g, (_, n, s) => n + s.toLowerCase())
  }
}
/** the lots too new for the parcel map: the middle of their block, from the block's other lots */
export function placeBlocks(houses: NjHouse[], features: Feature[]): void {
  const box = new Map<string, { minX: number; minY: number; maxX: number; maxY: number }>()
  for (const f of features || []) {
    const a = f?.attributes || {}
    const key = `${String(a.PCL_MUN ?? '').replace(/\D/g, '').padStart(4, '0')}_${normBL(a.PCLBLOCK)}`
    const m = middleOf(f.geometry)
    if (!m) continue
    const b = box.get(key) || { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
    b.minX = Math.min(b.minX, m.lng); b.maxX = Math.max(b.maxX, m.lng); b.minY = Math.min(b.minY, m.lat); b.maxY = Math.max(b.maxY, m.lat)
    box.set(key, b)
  }
  for (const h of houses) {
    if (h.pt) continue
    const b = box.get(`${h.mun}_${h.block}`)
    if (!b) continue
    h.pt = { lat: (b.minY + b.maxY) / 2, lng: (b.minX + b.maxX) / 2 }
    h.near = true
  }
}
/** the town's address for a house: "12 Oak Ln, Lakewood, NJ" — or its block and lot */
export const houseAddress = (h: NjHouse) => (h.street ? `${h.street}, ${h.town.replace(/ Township$/, '')}, NJ` : `Block ${h.block} Lot ${h.lot}, ${h.town}`)
