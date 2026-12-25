/* Material takeoff — the system works out what we have to buy, straight from the scope.
 * Every wall and floor knows its square feet, its tile and how it's set (mud bed, membrane, board and
 * waterproofing…). Coverage numbers are company rules (Settings → Material numbers). What's already ordered
 * or on site comes from our POs and delivery records, so "to order" is only what's really missing. */
import type { Store } from '@/tileos/store'
import { type Surface, tileOf } from '@/tileos/data/jobs'
import { METHODS, MAT_RULES0, OLD_WALL, type MatRules, type MethodKey, type SurfKind } from '@/tileos/data/takeoff'
import { parseMetal, metalItem } from '@/tileos/data/catalog'
import { isMetal } from './tiles'

export type Group = 'Floor prep' | 'Waterproofing' | 'Thinset and grout' | 'Metal edges' | 'Protection'
export const GROUPS: Group[] = ['Floor prep', 'Waterproofing', 'Thinset and grout', 'Metal edges', 'Protection']
const GROUP_OF: Record<string, Group> = {
  'm-sandyd': 'Floor prep', 'm-sand': 'Floor prep', 'm-portland': 'Floor prep', 'm-meshb': 'Floor prep', 'm-mesh': 'Floor prep', 'm-felt': 'Floor prep', 'm-slu': 'Floor prep', 'm-primer': 'Floor prep', 'm-membrane': 'Floor prep', 'm-strata': 'Floor prep', 'm-liner': 'Floor prep',
  'm-hbxp': 'Waterproofing', 'm-wp': 'Waterproofing', 'm-9235': 'Waterproofing', 'm-fabric': 'Waterproofing', 'm-fracture': 'Waterproofing', 'm-board': 'Waterproofing', 'm-screws': 'Waterproofing', 'm-tape': 'Waterproofing', 'm-foam': 'Waterproofing', 'm-skim': 'Waterproofing',
  'm-253g': 'Thinset and grout', 'm-253w': 'Thinset and grout', 'm-white': 'Thinset and grout', 'm-thinset': 'Thinset and grout', 'm-grout': 'Thinset and grout', 'm-clips': 'Thinset and grout', 'm-spacers': 'Thinset and grout',
  'm-jolly': 'Metal edges', 'm-trim': 'Metal edges', 'm-edge': 'Metal edges',
  'm-protect': 'Protection', 'm-ptape': 'Protection',
}
/** (Dec 24, Jacob: "Laticrete 253 White and Grey, 254 White… Hydro Ban XP and 9235… STRATA_MAT and DITRA") what each
 *  kind of material is: the company picks the product it uses (Settings → Numbers); an order of any product of the same
 *  kind counts for it — so switching products never orders it twice */
export type MatRole = 'thinset' | 'wp' | 'uncoupling'
export const ROLE: Record<string, MatRole> = {
  'm-253g': 'thinset', 'm-253w': 'thinset', 'm-white': 'thinset', 'm-thinset': 'thinset', 'm-versa': 'thinset', 'm-ultraflex': 'thinset', 'm-kerabond': 'thinset', 'm-ardex': 'thinset',
  'm-hbxp': 'wp', 'm-wp': 'wp', 'm-redgard': 'wp', 'm-9235': 'wp',
  'm-membrane': 'uncoupling', 'm-strata': 'uncoupling',
}
export const PICK0: Record<MatRole, string> = { thinset: 'm-253g', wp: 'm-hbxp', uncoupling: 'm-membrane' }
export const ROLE_LABEL: Record<MatRole, string> = { thinset: 'Thinset', wp: 'Waterproofing', uncoupling: 'Uncoupling mat' }
/** the product the company uses for each kind — one it has on its items */
export function picksOf(s: Partial<Pick<Store, 'rules' | 'items'>>): Record<MatRole, string> {
  const p = { ...PICK0, ...((s.rules as { matPick?: Partial<Record<MatRole, string>> } | undefined)?.matPick || {}) }
  const has = (id: string) => !s.items || s.items.some((i) => i.id === id)
  const old: Record<MatRole, string> = { thinset: 'm-thinset', wp: 'm-wp', uncoupling: 'm-membrane' }
  ;(Object.keys(p) as MatRole[]).forEach((k) => { if (!has(p[k])) p[k] = has(PICK0[k]) ? PICK0[k] : old[k] })
  return p
}
/** counted as is — no extra added. (Dec 24, Jacob's rates: they're what's really used — the thinset, the sand, the wire
 *  mesh, the felt paper, the protection paper and its tape) */
export const EXACT = new Set(['m-liner', 'm-jolly', 'm-trim', 'm-edge', 'm-mesh', 'm-meshb', 'm-sandyd', 'm-felt', 'm-protect', 'm-ptape', ...Object.keys(ROLE).filter((k) => ROLE[k] === 'thinset')])

/* ---------------- reading a surface ---------------- */
export function kindOf(x: Surface): SurfKind {
  const n = x.name.toLowerCase()
  if (/shower floor|shower pan/.test(n)) return 'shower-floor'
  if (/floor|hearth|step|landing|curb|threshold|field/.test(n)) return 'floor'
  return 'wall'
}
function fromPrep(prep: string, k: SurfKind): MethodKey | undefined {
  if (/waterproof/i.test(prep)) return k === 'wall' ? 'wpwall' : undefined
  if (/cement board/i.test(prep)) return 'cbu'
  if (/uncoupling/i.test(prep)) return 'membrane'
  if (/mud/i.test(prep)) return k === 'shower-floor' ? 'mudpan' : 'mud'
  if (/self-level/i.test(prep)) return 'slu'
  if (/foam/i.test(prep)) return 'foam'
  if (/skim/i.test(prep)) return 'skim'
  return undefined
}
/** what the system suggests when nobody said how it's set */
export function suggestMethod(room: string, x: Surface): MethodKey {
  const k = kindOf(x)
  if (k === 'shower-floor') return 'mudpan'
  if (k === 'floor') return /bath|powder|laundry/i.test(room) && !/curb/i.test(x.name) ? 'mud' : 'slab'
  /* a wet wall (the shower's, the tub's, a niche): waterproofing. Every other wall: thinset */
  return isWet(x.name) ? 'wpwall' : 'drywall'
}
/** a wall that gets wet: the shower's, the tub's, a niche, a steam room */
export const isWet = (name: string) => /shower|tub|niche|steam|wet/i.test(name)
export function methodOf(room: string, x: Surface): { key: MethodKey; auto: boolean } {
  /* a wall set on an old choice (board, foam, skim): the nearest one now */
  const now = (k: MethodKey) => OLD_WALL[k] || k
  if (x.method && METHODS[x.method as MethodKey]) return { key: now(x.method as MethodKey), auto: false }
  const p = x.prep ? fromPrep(x.prep, kindOf(x)) : undefined
  if (p) return { key: now(p), auto: false }
  return { key: suggestMethod(room, x), auto: true }
}
export const methodsFor = (x: Surface) => (Object.keys(METHODS) as MethodKey[]).filter((k) => METHODS[k].kinds.includes(kindOf(x)))

function dims(jobId: string, tag: string): [number, number] {
  const t = tileOf(jobId, tag)
  if (!t) return [12, 12]
  const m = t.size.match(/(\d+(?:\.\d+)?)\s*[×x]\s*(\d+(?:\.\d+)?)/)
  if (m) return [Number(m[1]), Number(m[2])]
  const d = Number(t.size.match(/(\d+)/)?.[1] || 2)
  return [d, d]
}
const JOINTS: Record<string, number> = { '1/32': 1 / 32, '1/16': 1 / 16, '1/8': 1 / 8, '3/16': 3 / 16, '1/4': 1 / 4 }
function joint(x: Surface, k: SurfKind): [number, string] {
  const j = x.joint?.match(/(\d+\/\d+)/)?.[1]
  if (j && JOINTS[j]) return [JOINTS[j], `${j}″`]
  return k === 'wall' ? [1 / 16, '1/16″'] : [1 / 8, '1/8″']
}
function heightFt(h?: string): number | null {
  if (!h || /ceiling|full height/i.test(h)) return null
  const ft = h.match(/(\d+(?:\.\d+)?)\s*ft/)
  if (ft) return Number(ft[1])
  const inch = h.match(/(\d+)\s*″/)
  return inch ? Number(inch[1]) / 12 : null
}
/** metal edges: an 8 ft piece per vertical edge that runs to the ceiling, or enough to cap a wall that stops short */
function metalOf(x: Surface, items?: { id: string }[]): { itemId: string; pcs: number; note: string } | null {
  if (!x.edge || !isMetal(x.edge)) return null
  /* a metal picked from the list is its own item (that profile, finish and size); an older one goes by its words */
  const spec = parseMetal(x.edge)
  const exact = spec?.profile ? metalItem(spec).id : ''
  const itemId = exact && (!items || items.some((i) => i.id === exact)) ? exact : /brass/i.test(x.edge) ? 'm-jolly' : /nickel/i.test(x.edge) ? 'm-trim' : 'm-edge'
  const corners = Number((x.notes || '').match(/(\d+)\s*corners/)?.[1] || 0)
  if (corners) return { itemId, pcs: corners, note: `${corners} outside corners` }
  const h = heightFt(x.height)
  if (h && x.sf) {
    const lf = x.sf / h
    return { itemId, pcs: Math.ceil(lf / 8), note: `Cap on top · about ${Math.round(lf)} LF` }
  }
  return { itemId, pcs: 1, note: 'Outside edge, floor to ceiling' }
}

/* ---------------- the takeoff ---------------- */
export interface Use { room: string; surface: string; sf: number; raw: number; note: string }
export interface TakeLine { itemId: string; group: Group; raw: number; need: number; have: number; onSite: number; toOrder: number; uses: Use[]; refs: string[]; manual?: boolean; edited?: number }
export interface Takeoff { lines: TakeLine[]; skipped: { room: string; surface: string; why: string }[]; sf: number; counted: number; total: number; rules: MatRules; off: string[] }

export function takeoff(s: Pick<Store, 'rooms' | 'pos' | 'mats' | 'rules'> & Partial<Pick<Store, 'prep' | 'items'>>, jobId: string): Takeoff {
  const R: MatRules = { ...MAT_RULES0, ...(s.rules?.mat || {}) }
  const P = picksOf(s)
  /* (Dec 24) a project that already ordered sand by the bag, or wire mesh by the sheet: it stays that way (never ordered
     twice in two units) */
  const live = s.pos.filter((p) => p.jobId === jobId && !/cancel/i.test(p.note))
  const ordered = (id: string) => live.some((p) => p.lines.some((l) => l.itemId === id)) || s.mats.some((m) => m.jobId === jobId && m.itemId === id)
  const sandBags = ordered('m-sand') && !ordered('m-sandyd'), meshSheets = ordered('m-mesh') && !ordered('m-meshb')
  const w = 1 + R.waste / 100
  const rooms = s.rooms[jobId] || []
  const acc: Record<string, { raw: number; uses: Use[] }> = {}
  const add = (itemId: string, raw: number, use: Omit<Use, 'raw'>) => {
    if (!(raw > 0)) return
    const a = (acc[itemId] ||= { raw: 0, uses: [] })
    a.raw += raw
    a.uses.push({ ...use, raw })
  }
  const skipped: Takeoff['skipped'] = []
  let sf = 0
  let counted = 0
  let total = 0
  for (const r of rooms) {
    for (const x of r.surfaces) {
      total++
      if (!x.sf) { skipped.push({ room: r.name, surface: x.name, why: 'No square feet yet' }); continue }
      if (x.state === 'unknown' && /tile not confirmed/i.test(x.reason || '')) { skipped.push({ room: r.name, surface: x.name, why: 'Tile not confirmed yet' }); continue }
      /* (Dec 24, Jacob: "not counted yet… why is it not counted?") everything is counted from the square feet right
         away — a wall or floor whose tile isn't picked yet: its thinset and grout as for a 12×24 tile, until it is */
      counted++
      sf += x.sf
      const k = kindOf(x)
      const m = methodOf(r.name, x).key
      const base = { room: r.name, surface: x.name, sf: x.sf }
      const [L, W] = x.tile ? dims(jobId, x.tile) : [12, 24]
      const big = Math.max(L, W)
      {
        const size = x.tile ? tileOf(jobId, x.tile)?.size || '' : '12 × 24'
        const which = x.tile ? `${size} tile` : 'tile not picked yet, counted as 12 × 24'
        /* (Dec 24, Jacob: "Floor thinset: 1 bag per 60–65 SF. Wall thinset: 1 bag per 36 SF") thinset by floor or wall */
        const cov = k === 'wall' ? R.thinWall : R.thinFloor
        add(P.thinset, x.sf / cov, { ...base, note: `${x.sf} SF of ${k === 'wall' ? 'wall' : 'floor'} ÷ ${cov} SF a bag` })
        void which
        /* grout from the joint: width × tile thickness × joint length */
        const [J, jl] = joint(x, k)
        const T = big >= 16 ? 0.375 : big >= 6 ? 0.3125 : 0.25
        /* 12 ≈ grout weight per cubic inch × 144, with the mixing loss the grout makers' charts include */
        const lb = x.sf * ((L + W) / (L * W)) * J * T * 12
        add('m-grout', lb / (R.groutBag || 25), { ...base, note: `${x.tile ? `${size} tile` : 'Tile not picked yet, 12 × 24'} with a ${jl} joint → ${lb < 10 ? lb.toFixed(1) : Math.round(lb)} lb · ${R.groutBag || 25} lb a bag` })
      }
      /* what's under it */
      if (m === 'mud' || m === 'mudpan') {
        const inch = m === 'mud' ? R.mudIn : R.panIn
        /* (Dec 24, Jacob) sand by the cubic yard: 1 for every 300 SF of mud bed */
        if (sandBags) add('m-sand', (x.sf / 100) * inch * R.sand, { ...base, note: `${x.sf} SF × ${inch}″ of mud × ${R.sand} bags per 100 SF an inch (this project orders sand by the bag)` })
        else add('m-sandyd', x.sf / (R.sandYd || 300), { ...base, note: `${x.sf} SF of mud bed ÷ ${R.sandYd || 300} SF a cubic yard` })
        add('m-portland', x.sf / (R.portlandSf || 55), { ...base, note: `${x.sf} SF of mud ÷ ${R.portlandSf || 55} SF a bag (a best guess, change it under Products and services)` })
        if (m === 'mud') {
          if (meshSheets) add('m-mesh', x.sf / (R.mesh || 17), { ...base, note: `${x.sf} SF ÷ ${R.mesh || 17} SF a sheet (this project orders it by the sheet)` })
          else add('m-meshb', x.sf / (R.meshBundle || 130), { ...base, note: `${x.sf} SF ÷ ${R.meshBundle || 130} SF a bundle` })
          add('m-felt', x.sf / (R.felt || 240), { ...base, note: `${x.sf} SF ÷ ${R.felt || 240} SF a roll, under the mud bed` })
          add('m-nails', x.sf / (R.nailsSf || 500), { ...base, note: `${x.sf} SF ÷ ${R.nailsSf || 500} SF a box, for the mesh and felt (a best guess)` })
        }
        if (m === 'mudpan') add('m-liner', 1, { ...base, note: 'One liner for the shower' })
      }
      if (m === 'slu') {
        add('m-slu', x.sf / R.slu, { ...base, note: `${x.sf} SF ÷ ${R.slu} SF a bag at ¼″` })
        add('m-primer', x.sf / R.primer, { ...base, note: `${x.sf} SF ÷ ${R.primer} SF a gallon` })
      }
      if (m === 'membrane') {
        add(P.uncoupling, x.sf / R.roll, { ...base, note: `${x.sf} SF ÷ ${R.roll} SF a roll` })
        add(P.thinset, x.sf / R.thinBond, { ...base, note: `Setting the mat · ${x.sf} SF ÷ ${R.thinBond} SF a bag` })
      }
      if (m === 'cbuwp' || m === 'cbu') {
        const sheets = x.sf / R.board
        add('m-board', sheets, { ...base, note: `${x.sf} SF ÷ ${R.board} SF a sheet` })
        add('m-screws', sheets / (R.screwsBox || 12), { ...base, note: `A box for every ${R.screwsBox || 12} sheets` })
        add('m-tape', x.sf / (R.tapeRoll || 300), { ...base, note: `A roll for every ${R.tapeRoll || 300} SF` })
        if (m === 'cbuwp') add(P.wp, x.sf / R.wp, { ...base, note: `${x.sf} SF ÷ ${R.wp} SF a pail, 2 coats` })
      }
      /* a wet wall: waterproofing on it, 2 coats */
      if (m === 'wpwall') add(P.wp, x.sf / R.wp, { ...base, note: `${x.sf} SF ÷ ${R.wp} SF a pail, 2 coats` })
      /* (Dec 24, Jacob: "Floor protection paper: 1 roll per 240 SF. Tape: 1 roll per 400 SF") every floor but the shower's */
      if (k === 'floor') {
        add('m-protect', x.sf / (R.protect || 240), { ...base, note: `${x.sf} SF ÷ ${R.protect || 240} SF a roll` })
        add('m-ptape', x.sf / (R.protectTape || 400), { ...base, note: `${x.sf} SF ÷ ${R.protectTape || 400} SF a roll` })
      }
      if (m === 'foam') add('m-foam', x.sf / R.foam, { ...base, note: `${x.sf} SF ÷ ${R.foam} SF a sheet` })
      if (m === 'skim') add('m-skim', x.sf / R.skim, { ...base, note: `${x.sf} SF ÷ ${R.skim} SF a bag` })
      /* large format gets leveling clips */
      if (x.tile && big >= 24) {
        const clips = x.sf * (144 / (L * W)) * (R.clipsTile || 3)
        add('m-clips', clips / (R.clipsBag || 250), { ...base, note: `About ${Math.round(clips)} clips · ${R.clipsTile || 3} a tile · ${R.clipsBag || 250} a bag` })
      }
      const metal = metalOf(x, (s as any).items)
      if (metal) add(metal.itemId, metal.pcs, { ...base, note: metal.note })
    }
  }

  /* what we already have: our POs, then delivery records without a PO */
  const cover: Record<string, { have: number; onSite: number; refs: string[] }> = {}
  /* an order of another product of the same kind (another thinset, an older waterproofing): it counts for this one */
  const put = (id0: string, have: number, onSite: number, ref: string) => {
    const r = ROLE[id0]
    const id = acc[id0] || !r || !acc[P[r]] ? id0 : P[r]
    const c = (cover[id] ||= { have: 0, onSite: 0, refs: [] })
    c.have += have
    c.onSite += onSite
    if (!c.refs.includes(ref)) c.refs.push(ref)
  }
  /* (Dec 24) a PO waiting for approval counts as ordered too — it never gets ordered twice while it waits */
  s.pos.filter((p) => p.jobId === jobId && (p.step >= 1 || !!(p as { approval?: { no?: string } }).approval && !(p as { approval?: { no?: string } }).approval!.no) && !/cancel/i.test(p.note)).forEach((p) => {
    const got = p.note.match(/(\d+) of (\d+) received/)
    p.lines.forEach((l) => {
      if (!l.itemId || !l.n) return
      /* (Dec 24) a part delivery: what each line says came */
      const here = p.step >= 3 ? l.n : l.got != null ? Math.min(l.n, l.got) : got ? Math.min(l.n, Number(got[1])) : 0
      put(l.itemId, l.n, here, p.id)
    })
  })
  let all: { onSite: boolean; ref: string } | null = null
  const scoped: { rooms: Set<string> | null; items: Set<string> | null; onSite: boolean; ref: string }[] = []
  s.mats.filter((m) => m.jobId === jobId && !m.po && !['to-order', 'suggested'].includes(m.status)).forEach((m) => {
    const here = m.status === 'delivered'
    if (m.itemId && m.n) put(m.itemId, m.n, here ? m.n : 0, m.name)
    else if (m.rooms === 'all' && !m.items) all = { onSite: here, ref: m.name }
    else if (m.rooms || m.items) scoped.push({ rooms: m.rooms && m.rooms !== 'all' ? new Set(m.rooms.map((r) => r.toLowerCase())) : null, items: m.items ? new Set(m.items) : null, onSite: here, ref: m.name })
  })

  /* what was changed by hand: a material added, a different amount, one taken off the list */
  const ed = s.prep?.[jobId]?.mats || {}
  const manual = new Set<string>()
  ;(ed.add || []).forEach((m) => {
    if (!(m.qty > 0)) return
    if (!acc[m.itemId]) { acc[m.itemId] = { raw: 0, uses: [] }; manual.add(m.itemId) }
    acc[m.itemId].raw += m.qty / (manual.has(m.itemId) ? 1 : w)
    acc[m.itemId].uses.push({ room: 'Added by hand', surface: m.note || '', sf: 0, raw: m.qty, note: m.note || 'added by hand' })
  })
  const off = (ed.off || []).filter((id) => acc[id])
  off.forEach((id) => delete acc[id])
  const lines: TakeLine[] = Object.entries(acc).map(([itemId, a]) => {
    const worked = manual.has(itemId) || EXACT.has(itemId) ? Math.ceil(a.raw - 1e-9) : Math.ceil(a.raw * w - 1e-9)
    const need = ed.qty?.[itemId] != null ? ed.qty[itemId] : worked
    const c = cover[itemId] || { have: 0, onSite: 0, refs: [] }
    let have = c.have
    let onSite = c.onSite
    const refs = [...c.refs]
    scoped.forEach((sc) => {
      if (sc.items && !sc.items.has(itemId)) return
      const raw = a.uses.filter((u) => !sc.rooms || sc.rooms.has(u.room.toLowerCase())).reduce((n, u) => n + u.raw, 0)
      if (!raw) return
      const q = EXACT.has(itemId) ? Math.ceil(raw - 1e-9) : Math.ceil(raw * w - 1e-9)
      have += q
      if (sc.onSite) onSite += q
      if (!refs.includes(sc.ref)) refs.push(sc.ref)
    })
    if (all) {
      const a0 = all as { onSite: boolean; ref: string }
      have = Math.max(have, need)
      if (a0.onSite) onSite = Math.max(onSite, need)
      if (!refs.includes(a0.ref)) refs.push(a0.ref)
    }
    return { itemId, group: GROUP_OF[itemId] || 'Thinset and grout', raw: a.raw, need, have, onSite: Math.min(onSite, have), toOrder: Math.max(0, need - have), uses: a.uses, refs, manual: manual.has(itemId) || undefined, edited: ed.qty?.[itemId] != null ? worked : undefined }
  })
  const order = (id: string) => Object.keys(GROUP_OF).indexOf(id)
  lines.sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || order(a.itemId) - order(b.itemId))
  return { lines, skipped, sf, counted, total, rules: R, off }
}

/** "102 bags", "1 box", "15 sheets" */
export function qtyLabel(n: number, unit: string) {
  if (unit === 'LS') return `${n}`
  const plural = n === 1 ? unit : unit === 'box' ? 'boxes' : unit === 'pc' ? 'pcs' : unit + 's'
  return `${n.toLocaleString('en-US')} ${plural}`
}

/** where a project stands on our materials — one answer for the Game plan, the Now panel and the Orders tab */
export type MatState = { state: 'yes' | 'no' | 'part' | 'wait'; label: string; hint: string; go: 'order' | 'orders' | 'scope' }
export function materialStatus(s: Pick<Store, 'rooms' | 'pos' | 'mats' | 'rules' | 'items'>, jobId: string): MatState {
  const t = takeoff(s, jobId)
  const name = (id: string) => (s.items.find((i) => i.id === id)?.name || id).split(' ·')[0].replace(' 3×5', '')
  if (!t.total) return { state: 'no', label: 'No scope', hint: 'Build the rooms first. The materials calculate from them', go: 'scope' }
  if (!t.counted) return { state: 'no', label: 'Add SF', hint: 'Add square feet to the scope and the materials calculate by themselves', go: 'scope' }
  const miss = t.lines.filter((l) => l.toOrder > 0)
  if (miss.length) {
    const names = miss.slice(0, 3).map((l) => name(l.itemId).toLowerCase())
    return { state: t.lines.some((l) => l.have > 0) ? 'part' : 'no', label: `${miss.length} to order`, hint: `${names.join(', ')}${miss.length > 3 ? ` and ${miss.length - 3} more` : ''}. Worked out from the scope`, go: 'order' }
  }
  const coming = t.lines.filter((l) => l.onSite < l.need)
  if (coming.length) {
    const refs = Array.from(new Set(coming.flatMap((l) => l.refs))).slice(0, 2)
    return { state: 'wait', label: 'Ordered', hint: `${refs.join(', ')}. On the way`, go: 'orders' }
  }
  return { state: 'yes', label: 'On site', hint: 'Everything the scope needs is on site', go: 'orders' }
}
