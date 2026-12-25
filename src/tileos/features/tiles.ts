/* A project's tiles and the details of each wall and floor.
 *   a tile: its tag from the finish schedule (T-1…), a picture, size, finish, maker, who orders it, and the grout it goes with
 *   a wall or floor: which tile, grout and joint, the layout, what goes under it, the edge or metal, the height, square feet
 * Every change is saved to the project's history; the materials and the scope of work follow by themselves. */
import { useStore, addHist, meOf } from '@/tileos/store'
import { GROUTS, JOINTS, hasTile, type Tile, type Surface, type Grout } from '@/tileos/data/jobs'
import { sameTile, type ReadTile, type ReadRoom } from './reader'
import { TODAY, md } from '@/tileos/lib/today'
import { METHODS, type MethodKey } from '@/tileos/data/takeoff'
import type { Item } from '@/tileos/data/items'
import { parseMetal, metalItem, metalText } from '@/tileos/data/catalog'

const S = () => useStore.getState()
const me = () => meOf(S().role)

export type SurfaceRef = { room: string; surface: string }
export const refKey = (r: SurfaceRef) => `${r.room}|${r.surface}`

/** the next free tag on a project — T-1, T-2… (or T-01 if the project's tags are written that way) */
export function nextTag(jobId: string): string {
  const tags = Object.keys(S().tiles[jobId] || {})
  const nums = tags.map((t) => Number((t.match(/(\d+)\s*$/) || [])[1] || 0))
  const n = (nums.length ? Math.max(...nums) : 0) + 1
  const lead = tags.find((t) => /^[A-Z]+-?\d/i.test(t))?.match(/^([A-Z]+-?)/i)?.[1] || 'T-'
  const padded = tags.some((t) => /\D0\d$/.test(t))
  return `${lead}${padded ? String(n).padStart(2, '0') : n}`
}

/** add a tile to a project or change one; `on` = the walls and floors it goes on (others that had it are cleared) */
/** where a job's tile comes from: the store set on the job, else the one store its tiles say (the paperwork, read) —
 *  set once, every tile and tile order on the job uses it */
export function tileStoreOf(s: { jobs: Record<string, { tileStore?: string } | undefined>; tiles: Record<string, Record<string, Tile>> }, jobId: string): string {
  const set = s.jobs[jobId]?.tileStore
  if (set) return set
  const from = Array.from(new Set(Object.values(s.tiles[jobId] || {}).map((t) => (t.supplier || '').trim()).filter(Boolean)))
  return from.length === 1 ? from[0] : ''
}

export function saveTile(jobId: string, t: Tile, o: { was?: string; on?: SurfaceRef[] } = {}) {
  const st = S()
  const was = o.was
  const fresh = !was
  st.commit(
    (s) => {
      if (!s.tiles[jobId]) s.tiles[jobId] = {}
      if (was && was !== t.tag) {
        /* the tag changed — move it, and point every wall, order and estimate line on this project at the new tag */
        delete s.tiles[jobId][was]
        ;(s.rooms[jobId] || []).forEach((r) => r.surfaces.forEach((x) => { if (x.tile === was) x.tile = t.tag; if (x.also?.includes(was)) x.also = x.also.map((a) => (a === was ? t.tag : a)) }))
        s.checks.forEach((c) => { if (c.jobId === jobId && c.tag === was) c.tag = t.tag })
        s.shortages.forEach((c) => { if (c.jobId === jobId && c.tag === was) c.tag = t.tag })
        s.estimates.filter((e) => e.jobId === jobId).forEach((e) => e.revs.forEach((r) => r.lines.forEach((l) => { if (l.tile === was) l.tile = t.tag })))
      }
      s.tiles[jobId][t.tag] = t
      /* the job's tile store, the first time a tile says where it's from — the next tiles start from it */
      const j = s.jobs[jobId]
      if (j && !j.tileStore && t.supplier?.trim()) j.tileStore = t.supplier.trim()
      if (o.on) placeOn(s, jobId, t, o.on)
      const where = o.on?.length ? ` · ${o.on.length} wall${o.on.length === 1 ? '' : 's'} and floors` : ''
      addHist(s, jobId, { who: me(), kind: 'setup', title: fresh ? `Tile added · ${t.tag} ${t.name}${where}` : `Tile changed · ${t.tag} ${t.name}${where}`, detail: [t.size, t.finish, t.maker, t.grout ? `${GROUTS[t.grout]?.name} grout` : ''].filter(Boolean).join(' · ') })
    },
    fresh ? `${t.tag} ${t.name} added` : `${t.tag} ${t.name} saved`,
    { close: true, sub: o.on?.length ? `On ${o.on.length} wall${o.on.length === 1 ? '' : 's'} and floors. The scope and the materials follow.` : 'Pick where it goes from the Scope tab.' },
  )
}

/** a small change to a tile — its picture, its grout, the paperwork's quantity. The walls and floors that had the
 *  tile's old grout follow the new one. */
export function patchTile(jobId: string, tag: string, p: Partial<Tile>, msg?: string) {
  S().commit((s) => {
    const t = s.tiles[jobId]?.[tag]
    if (!t) return
    const was = t.grout
    Object.assign(t, p)
    if (p.grout) (s.rooms[jobId] || []).forEach((r) => r.surfaces.forEach((x) => { if (x.tile === tag && (!x.grout || x.grout === was)) x.grout = p.grout }))
    if (p.joint) (s.rooms[jobId] || []).forEach((r) => r.surfaces.forEach((x) => { if (x.tile === tag && !x.joint) x.joint = p.joint }))
  }, msg)
}
/** a tile comes off a wall or floor: if it was its tile, the next one on it (a checkerboard's other color) takes its
 *  place */
function takeOff(s: { tiles: Record<string, Record<string, Tile>> }, jobId: string, x: Surface, tag: string) {
  if (x.also?.includes(tag)) x.also = x.also.filter((a) => a !== tag)
  if (x.tile !== tag) return
  const next = (x.also || []).find((a) => !s.tiles[jobId]?.[a]?.trim)
  x.tile = next || ''
  if (next) x.also = x.also!.filter((a) => a !== next)
  if (x.also && !x.also.length) delete x.also
}
/** a tile on exactly these walls and floors: each gets it (a trim piece goes on with the wall's own tile), and any
 *  other that had it lets it go */
function placeOn(s: { tiles: Record<string, Record<string, Tile>>; rooms: Record<string, { name: string; surfaces: Surface[] }[]> }, jobId: string, t: Tile, on: SurfaceRef[]) {
  const want = new Set(on.map(refKey))
  ;(s.rooms[jobId] || []).forEach((r) =>
    r.surfaces.forEach((x) => {
      if (!want.has(refKey({ room: r.name, surface: x.name }))) { takeOff(s, jobId, x, t.tag); return }
      if (!hasTile(x, t.tag)) {
        if (t.trim && x.tile) x.also = [...(x.also || []), t.tag]
        else {
          x.tile = t.tag
          if (t.grout) x.grout = t.grout
          if (t.joint) x.joint = t.joint
        }
      }
      if (x.tile === t.tag) {
        if (!x.grout && t.grout) x.grout = t.grout
        if (!x.joint && t.joint) x.joint = t.joint
      }
      if (x.state === 'unknown' && /tile not (confirmed|picked)/i.test(x.reason || '')) { x.state = 'ready'; x.reason = undefined }
    }),
  )
}
/** where a tile goes: these walls and floors get it, any other that had it lets it go */
export function setTileOn(jobId: string, tag: string, on: SurfaceRef[]) {
  S().commit((s) => {
    const t = s.tiles[jobId]?.[tag]
    if (t) placeOn(s, jobId, t, on)
  })
}

/** a grout named on paperwork, as one of ours (a new one is added to the company's list) */
function groutKeyFor(s: { rules: { grouts?: Record<string, Grout> } }, name: string): string {
  const n = name.toLowerCase().replace(/\b(grout|sanded|unsanded|epoxy|color)\b/g, '').replace(/\s+/g, ' ').trim()
  /* a grout the paperwork names by its maker's color and number ("Mapei Frost #5077", "Laticrete Frosty #09") stays
     exactly as written — the installer buys that one; only a plain color ("frost", "warm gray") is one of the common
     ones, as a whole word */
  const word = (g: Grout) => new RegExp(`\\b${g.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(n)
  const hit = Object.entries(GROUTS).find(([, g]) => g.name.toLowerCase() === n) || (/\d/.test(n) ? undefined : Object.entries(GROUTS).find(([, g]) => n && word(g)))
  if (hit) return hit[0]
  const key = 'g-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const g: Grout = { name: name.replace(/\s*grout\s*$/i, ''), color: guessColor(name) }
  GROUTS[key] = g
  s.rules.grouts = { ...(s.rules.grouts || {}), [key]: g }
  return key
}
const jointOf = (j: string) => JOINTS.find((x) => x.replace(/[^\d/]/g, '') === j.replace(/[^\d/]/g, '')) || j

/** what was read off the tile paperwork goes onto the project in one go: new tiles added, known ones filled in, the
 *  walls and floors pointed at their tile, and the paperwork's quantity kept for the check */
/* what the paperwork says, in the words the lists use */
const WALLISH = /wall|backsplash|splash|wainscot|niche|tub|shower w/i
function readEdge(e: string) {
  const m = parseMetal(e)
  if (m?.profile) return metalText(m)
  if (/miter/i.test(e)) return 'Mitered'
  if (/bullnose/i.test(e)) return 'Bullnose tile'
  if (/pencil/i.test(e)) return 'Pencil liner'
  return e
}
function readHeight(h: string) {
  if (/wet/i.test(h)) return 'Wet walls only, to the ceiling'
  if (/half|\b4\s*(ft|feet|′|')|48\s*(″|"|in)/i.test(h)) return 'Half tiled, to 4 ft'
  if (/full|ceiling/i.test(h)) return 'Fully tiled, to the ceiling'
  return h
}
/** a wall's or floor's note that only says its tile again ("Pietra Antica Crema 32 × 32 matte", from the rooms read
 *  off the same paperwork) — once the tile itself is on it, with its picture, the note goes */
export function onlySaysTile(note: string, t: Pick<Tile, 'name' | 'size' | 'finish' | 'maker' | 'grout'>, grout?: string): boolean {
  const ws = (v: string) => v.toLowerCase().replace(/[×]/g, ' x ').split(/[^a-z0-9.#]+/).map((w) => w.replace(/^#|\.$/g, '')).filter((w) => w && w !== 'x')
  const have = new Set(ws([t.name, t.size, t.finish, t.maker, t.grout && GROUTS[t.grout]?.name, grout].filter(Boolean).join(' ')))
  const said = ws(note)
  return said.length > 0 && said.every((w) => have.has(w) || /^(tile|tiles|grout|cm|mm|in|inch|inches|stock|sheet|sheets|mosaic|field|and|with)$/.test(w))
}

export function applyRead(jobId: string, picks: ReadTile[], o: { file?: string; rooms?: ReadRoom[] } = {}): string[] {
  let added = 0
  let placed = 0
  /* how many of our walls and floors it matched — counted first, for the pop-up (it's written before it's entered) */
  const known = new Set((S().rooms[jobId] || []).flatMap((r) => r.surfaces.map((x) => `${r.name} · ${x.name}`)))
  const matched = new Set(picks.flatMap((p) => p.goesOn.filter((l) => known.has(l)))).size
  /* the tag each tile from the paperwork got, in the paperwork's order */
  const tags: string[] = []
  /* (Dec 24) a number newer paperwork changed: what it was, and what it is now */
  const revised: string[] = []
  S().commit(
    (s) => {
      const mine = (s.tiles[jobId] ||= {})
      const taken = new Set(Object.keys(mine))
      const next = () => {
        const lead = [...taken].find((t) => /^[A-Z]+-?\d/i.test(t))?.match(/^([A-Z]+-?)/i)?.[1] || 'T-'
        let n = Math.max(0, ...[...taken].map((t) => Number((t.match(/(\d+)\s*$/) || [])[1] || 0))) + 1
        while (taken.has(`${lead}${n}`)) n++
        return `${lead}${n}`
      }
      /* the walls and floors this paperwork has given a tile already — a second tile on one of them (a checkerboard's
         other color) goes on with the first, not in its place */
      const got = new Set<string>()
      const enter = (p: ReadTile, i: number) => {
        const same = (p.tag && mine[p.tag]) || Object.values(mine).find((t) => sameTile(t, p))
        const tag = same ? same.tag : p.tag && !taken.has(p.tag) ? p.tag : next()
        taken.add(tag)
        tags[i] = tag
        const base: Tile = same ? { ...same } : { tag, name: p.name, size: '', finish: '', maker: '', supplier: '', suppliedBy: 'GC', sku: '' }
        const was = same?.paper
        const unit = p.unit || 'SF'
        const changed = !!(p.qty && was && (was.qty !== p.qty || was.unit !== unit))
        if (changed && was) revised.push(`${tag} ${was.qty.toLocaleString('en-US')} → ${p.qty!.toLocaleString('en-US')} ${unit === 'boxes' ? 'boxes' : 'SF'}`)
        const t: Tile = {
          ...base,
          name: p.name || base.name,
          ...(p.size ? { size: p.size } : {}), ...(p.finish ? { finish: p.finish } : {}), ...(p.maker ? { maker: p.maker } : {}), ...(p.supplier ? { supplier: p.supplier } : {}),
          ...(p.grout ? { grout: groutKeyFor(s, p.grout) } : {}), ...(p.joint ? { joint: jointOf(p.joint) } : {}), ...(p.boxSF ? { boxSF: p.boxSF } : {}),
          ...(p.qty ? { paper: { qty: p.qty, unit } } : {}), ...(p.note && !base.note ? { note: p.note } : {}),
          ...(changed && was ? { revs: [...(base.revs || []), { qty: was.qty, unit: was.unit, at: md(TODAY), ...(o.file ? { file: o.file } : {}) }] } : {}),
          ...(p.trim ? { trim: true } : {}),
          /* its picture from the paperwork — unless someone put one on it already */
          ...(p.pic && !base.photo ? { photo: p.pic, color: p.picColor } : {}),
        }
        mine[tag] = t
        if (!same) added++
        p.goesOn.forEach((label) => {
          /* "Room · Wall" — a room's own name can have a " · " in it ("Bathroom · 2nd floor"): the wall is after the last one */
          const cut = label.lastIndexOf(' · ')
          const room = label.slice(0, cut), surface = label.slice(cut + 3)
          const x = s.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
          if (!x) return
          const k = `${room}|${surface}`
          placed++
          /* a trim piece (a wall cap), or a second tile on a floor this paperwork already gave one: it goes on with it */
          if (t.trim || (got.has(k) && x.tile && x.tile !== tag)) {
            if (!hasTile(x, tag)) x.also = [...(x.also || []), tag]
            if (p.layout && !t.trim && !x.layout) x.layout = p.layout
            return
          }
          /* the paperwork's tile for it — whatever older paperwork put there goes */
          got.add(k)
          x.tile = tag
          delete x.also
          if (x.notes && onlySaysTile(x.notes, t, p.grout)) delete x.notes
          if (t.grout) x.grout = t.grout
          if (t.joint) x.joint = t.joint
          /* how it's laid, the edges (mitered or which metal), how high — when the paperwork says */
          if (p.layout) x.layout = p.layout
          if (p.edge) { x.edge = readEdge(p.edge); keepMetal(s, x.edge) }
          if (p.height && WALLISH.test(x.name)) x.height = readHeight(p.height)
          if (x.state === 'unknown' && /tile not (confirmed|picked)/i.test(x.reason || '')) { x.state = 'ready'; x.reason = undefined }
        })
      }
      /* the field tiles first, then the trim that goes on with them */
      picks.forEach((p, i) => { if (!p.trim) enter(p, i) })
      picks.forEach((p, i) => { if (p.trim) enter(p, i) })
      /* what it says about a room as a whole — "9 ft ceiling; wet walls full, other walls to 4 ft" */
      ;(o.rooms || []).forEach((r) => { const room = s.rooms[jobId]?.find((y) => y.name === r.room); if (room && !room.note) room.note = r.note })
      /* the paperwork names one store for all of it: that's where this job's tile comes from */
      const stores = Array.from(new Set(picks.map((p) => (p.supplier || '').trim()).filter(Boolean)))
      const jj = s.jobs[jobId]
      if (jj && !jj.tileStore && stores.length === 1) jj.tileStore = stores[0]
      addHist(s, jobId, { who: me(), kind: 'setup', title: `Read from the tile paperwork${o.file ? ` · ${o.file}` : ''}`, detail: `${picks.length} tile${picks.length === 1 ? '' : 's'} (${added} new) · ${placed} wall${placed === 1 ? '' : 's'} and floors matched` })
      if (revised.length) addHist(s, jobId, { who: me(), kind: 'material', title: 'Tile paperwork revised', detail: revised.join(' · ') })
    },
    `Read from the paperwork · ${picks.length} tile${picks.length === 1 ? '' : 's'}`,
    { sub: `${matched} wall${matched === 1 ? '' : 's'} and floors matched. Check where each one goes.` },
  )
  return tags
}

/** take a tile off a project — the walls and floors that had it go back to "no tile" */
export function removeTile(jobId: string, tag: string) {
  const name = S().tiles[jobId]?.[tag]?.name || ''
  S().commit(
    (s) => {
      ;(s.rooms[jobId] || []).forEach((r) => r.surfaces.forEach((x) => takeOff(s, jobId, x, tag)))
      if (s.tiles[jobId]) delete s.tiles[jobId][tag]
      addHist(s, jobId, { who: me(), kind: 'setup', title: `Tile removed · ${tag} ${name}` })
    },
    `${tag} removed`,
    { close: true },
  )
}

export type SurfaceEdit = Partial<Pick<Surface, 'tile' | 'grout' | 'joint' | 'layout' | 'dir' | 'method' | 'edge' | 'height' | 'walls' | 'sf' | 'notes'>>
const LABEL: Record<keyof SurfaceEdit, string> = { tile: 'Tile', grout: 'Grout', joint: 'Joint', layout: 'Layout', dir: 'Which way', method: 'Under it', edge: 'Edge', height: 'How high', walls: 'Which walls', sf: 'SF', notes: 'Note' }
const shown = (k: keyof SurfaceEdit, v: any) => (v === undefined || v === '' || v === null ? '' : k === 'grout' ? GROUTS[v]?.name || v : k === 'method' ? METHODS[v as MethodKey]?.short || v : k === 'sf' ? `${v} SF` : String(v))

/** save what changed on one wall or floor, in one go */
export function saveSurface(jobId: string, room: string, surface: string, p: SurfaceEdit) {
  const x0 = S().rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
  if (!x0) return
  const changed = (Object.keys(p) as (keyof SurfaceEdit)[]).filter((k) => (p[k] ?? '') !== ((x0 as any)[k] ?? ''))
  if (!changed.length) {
    S().close()
    return
  }
  S().commit(
    (s) => {
      const x = s.rooms[jobId]?.find((r) => r.name === room)?.surfaces.find((y) => y.name === surface)
      if (!x) return
      changed.forEach((k) => {
        const v = p[k]
        if (v === undefined || v === '' || (k === 'sf' && !v)) delete (x as any)[k]
        else (x as any)[k] = v
      })
      if (x.tile === undefined) x.tile = ''
      /* a metal picked from the list is in Items from now on — the materials order counts it by the piece */
      if (changed.includes('edge')) keepMetal(s, x.edge)
      if (changed.includes('tile') && x.tile && x.state === 'unknown' && /tile not (confirmed|picked)/i.test(x.reason || '')) { x.state = 'ready'; x.reason = undefined }
      /* the room's progress follows the square feet */
      addHist(s, jobId, {
        who: me(),
        kind: 'setup',
        title: `${room} · ${surface.toLowerCase()} · ${changed.map((k) => LABEL[k].toLowerCase()).join(', ')}`,
        detail: changed.map((k) => `${LABEL[k]}: ${shown(k, (x0 as any)[k])} → ${shown(k, p[k])}`).join(' · '),
      })
    },
    `${room} · ${surface} saved`,
    { close: true, sub: changed.some((k) => ['tile', 'method', 'sf', 'edge'].includes(k)) ? 'The materials and the scope of work follow by themselves.' : undefined },
  )
}

/** a metal edge picked from the list goes into the company's Items (once), so orders and the takeoff can count it */
export function keepMetal(s: { items: Item[] }, edge?: string) {
  const m = parseMetal(edge)
  if (!m?.profile) return
  const it = metalItem(m)
  if (!s.items.some((i) => i.id === it.id)) s.items.push(it)
}

/** a grout color the company uses that isn't on the list yet */
export function addGrout(name: string): string {
  const key = 'g-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  if (GROUTS[key]) return key
  const g: Grout = { name, color: guessColor(name) }
  GROUTS[key] = g
  S().commit((s) => { s.rules.grouts = { ...(s.rules.grouts || {}), [key]: g } })
  return key
}
/** a sensible color from the grout's name, so the dot looks about right */
function guessColor(name: string) {
  const n = name.toLowerCase()
  const pairs: [RegExp, string][] = [[/black|ebony|onyx/, '#2a2b2d'], [/charcoal|graphite|iron|slate/, '#4d4f52'], [/cobblestone|greige|taupe|driftwood/, '#a39b8e'], [/pewter|gray|grey|smoke|ash/, '#9a9a96'], [/silver|platinum|mist/, '#c3c5c6'], [/umber|caramel|latte/, '#b09f86'], [/brown|mocha|walnut|chocolate|coffee/, '#76604d'], [/sand|beige|tan|khaki|camel/, '#d4c09e'], [/bone|cream|ivory|linen|biscuit|alabaster|almond/, '#e4dac6'], [/white|snow|frost|avalanche|arctic/, '#f1f1ee'], [/blue|navy/, '#5b6f8f'], [/green|sage/, '#8a9a7f']]
  return pairs.find(([rx]) => rx.test(n))?.[1] || '#c9c4bb'
}

/** a picture of a tile, made small enough to keep with the project (about 30 KB), and its average color
 *  (the layout drawing paints the tile in it) */
export function readPhoto(file: File, max = 480): Promise<{ photo: string; color: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.width * k))
      c.height = Math.max(1, Math.round(img.height * k))
      const g = c.getContext('2d')!
      g.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      let color = '#e9e5de'
      try {
        const d = g.getImageData(0, 0, c.width, c.height).data
        let r = 0, gg = 0, b = 0, n = 0
        for (let i = 0; i < d.length; i += 16) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++ }
        const hx = (v: number) => Math.round(v / n).toString(16).padStart(2, '0')
        if (n) color = `#${hx(r)}${hx(gg)}${hx(b)}`
      } catch { /* a picture from another site can't be read back — keep the neutral color */ }
      resolve({ photo: c.toDataURL('image/jpeg', 0.8), color })
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file isn’t a picture we can read.')) }
    img.src = url
  })
}

/* ---------------- the choices the windows offer ---------------- */
export const TILE_SIZES = ['1 × 1 mosaic', '2″ hex', '2 × 2 mosaic', '3 × 6', '3 × 12', '4 × 4', '4 × 12', '2 × 8', '6 × 6', '6 × 24', '8 × 8', '8 × 48', '12 × 12', '12 × 24', '24 × 24', '24 × 48', '32 × 32', '48 × 48', '48 × 96 slab']
export const FINISHES = ['Matte', 'Honed', 'Polished', 'Gloss', 'Textured', 'Lappato']
export const WHO_ORDERS: { key: string; label: string }[] = [{ key: 'GC', label: 'The GC' }, { key: 'Us', label: 'Us' }, { key: 'Owner', label: 'The owner' }]
/** how the tile is laid — the same words on the scope, the crew's sheet and the layout drawing */
export const PATTERNS = ['Stacked', 'Brick', '⅓ offset', 'Vertical stack', 'Herringbone', 'Chevron', 'Basketweave', 'Diagonal', 'Pitched to the drain']
/** the pattern a layout's first words mean — old words too ("Straight lay", "Offset ½" → Stacked, Brick) */
export function patternOf(first: string): string {
  const f = first.trim()
  if (!f) return ''
  const known = PATTERNS.find((p) => p.toLowerCase() === f.toLowerCase())
  if (known) return known
  if (/vertical/i.test(f)) return 'Vertical stack'
  if (/1\/3|⅓|third/i.test(f)) return '⅓ offset'
  if (/1\/2|½|half|offset|brick|running/i.test(f)) return 'Brick'
  if (/^straight|^stack|^grid/i.test(f)) return 'Stacked'
  if (/herring/i.test(f)) return 'Herringbone'
  if (/chevron/i.test(f)) return 'Chevron'
  if (/basket/i.test(f)) return 'Basketweave'
  if (/diagonal|diamond/i.test(f)) return 'Diagonal'
  if (/pitched|to the drain/i.test(f)) return 'Pitched to the drain'
  return f
}
export const STARTS = ['Best start · no slivers', 'Centered', 'Full tile at the door', 'Full tile at the doorway', 'Full tile at the floor', 'From the top', 'Centered on the niche', 'Centered on the tub', 'Centered on the window', 'Long side to the door']
export const EDGES = ['Schluter JOLLY · satin brass · 10 mm', 'Schluter JOLLY · brushed nickel · 10 mm', 'Schluter JOLLY · matte black · 10 mm', 'Schluter JOLLY · aluminum · 10 mm', 'Schluter RONDEC · brushed stainless', 'Mitered', 'Bullnose tile', 'Pencil liner', 'Marble saddle at the door', 'Flush to the wood floor', 'Metal transition strip']
/** how high a wall is tiled — fully, half, wet walls only, or a height */
/** which walls a wall's tile goes on — said plainly; anything else typed in */
export const WHICH_WALLS = ['All the walls', 'The wet walls', 'The back wall', 'The back and side walls', 'One wall · an accent']
export const HEIGHTS = ['Fully tiled, to the ceiling', 'Half tiled, to 4 ft', 'Wet walls only, to the ceiling', '96″', '84″', '84″, metal edge on top', '72″', '60″', '48″ wainscot', '42″ wainscot', '36″', '18″ backsplash', '4″ base']

/** (Dec 7) a pattern in the office's own words: Straight (stacked), Diamond (on the diagonal) — the rest as they are */
export const patternWord = (p?: string) => (!p ? '' : p === 'Stacked' || p === 'Vertical stack' ? 'Straight' : p === 'Diagonal' ? 'Diamond' : p === 'Pitched to the drain' ? 'To the drain' : p)
/** which way the tile runs */
export type Dir = 'vertical' | 'horizontal'
export const DIRS: { key: Dir; label: string }[] = [{ key: 'vertical', label: 'Vertical' }, { key: 'horizontal', label: 'Horizontal' }]
/** which way it runs: what's set, or what an older "Vertical stack" said */
export const dirOf = (x: { dir?: Dir; layout?: string }): Dir | undefined => x.dir || (splitLayout(x.layout).pattern === 'Vertical stack' ? 'vertical' : undefined)
/** how it's laid, in a few words — "Herringbone, vertical", "Diamond", "Straight, horizontal". Only a real pattern: words
 *  the office wrote in its place ("Field tile · mitered edges") are its note, not a pattern */
export function laidWords(x: { dir?: Dir; layout?: string }): string {
  const p = splitLayout(x.layout).pattern
  const words = [PATTERNS.includes(p) ? patternWord(p) : '', dirOf(x) || ''].filter(Boolean).join(', ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** a layout reads "Vertical stack · full tile at the doorway" — split it into the pattern and where it starts */
export function splitLayout(layout?: string): { pattern: string; start: string } {
  if (!layout) return { pattern: '', start: '' }
  const [first, ...rest] = layout.split(' · ')
  return { pattern: patternOf(first), start: rest.join(' · ') }
}
export const joinLayout = (pattern: string, start: string) => [pattern, start ? start.charAt(0).toLowerCase() + start.slice(1) : ''].filter(Boolean).join(' · ')
/** is the edge a metal profile (it goes on the materials order) */
export const isMetal = (edge?: string) => !!edge && /jolly|rondec|quadec|finec|schiene|reno-|dilex|schluter|metal|profile|strip/i.test(edge)
