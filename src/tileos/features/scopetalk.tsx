/* Changing the scope by talking — a back-and-forth, the way you'd tell the office on the phone: "all the bathrooms are
 * flush with the wood, the master bath floor is herringbone, vertical, satin brass metal on the shower walls". The
 * company's AI reads it against the scope as it is (every room, its walls and floors, how each room finishes, the
 * project's tiles) and writes it back as changes — anything there is: the tile, how high, the pattern and which way it
 * runs, the edges (which metal and its color, or 45° with epoxy), the grout, the square feet, the floor's finished
 * height, saddle or flush at the door, the door jambs, the shower curb, rooms and walls in or out. Said for many rooms
 * at once: a change for each.
 * When something isn't clear it asks back, one plain question ("Which rooms get the saddle?"); you answer by talking
 * (or typing) and the list of changes updates — nothing said is lost, nothing is guessed. Untick a change to leave it
 * out. Nothing changes until you tap the button. What the crew already started stays (taking it off is refused, the
 * same as by hand). */
import * as React from 'react'
import { ArrowUp, Check, Loader2, Mic, RotateCcw, Square, TriangleAlert } from 'lucide-react'
import { useStore, addHist, meOf, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button, TextArea } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { useVoice } from '@/tileos/components/ui/voice'
import { addSaid } from '@/tileos/components/ui/mic'
import { GROUTS, type Room, type RoomFinish, type Surface } from '@/tileos/data/jobs'
import { FLOORS } from '@/tileos/data/areas'
import { METAL_FINISHES, EPOXY_EDGE, edgeWords, parseMetal, finishOf, profileOf } from '@/tileos/data/catalog'
import { HEIGHTS, WHICH_WALLS, keepMetal, patternOf, patternWord, splitLayout, joinLayout, laidWords } from './tiles'
import { edgeValue } from './metalpick'
import { jsonIn } from './reader'
import { lineStarted, roomStarted } from './scopebuild'
import { siteOf } from './steps'
import { detailsOf } from './roomdetails'
import { orderedIn } from './flows2'
import { FLOOR_HEIGHTS, STD_HEIGHT, floorTiled, hasShower, curbTodo, doorOf, curbOf } from './roomfinish'

type Field = 'tile' | 'height' | 'walls' | 'layout' | 'dir' | 'edge' | 'grout' | 'sf' | 'notes'
type FinishField = 'height' | 'door' | 'jambs' | 'curb' | 'curbSize'
const FIELDS: Field[] = ['tile', 'height', 'walls', 'layout', 'dir', 'edge', 'grout', 'sf', 'notes']
const FINISH_FIELDS: FinishField[] = ['height', 'door', 'jambs', 'curb', 'curbSize']
export type ScopeChange =
  | { op: 'set'; room: string; surface: string; field: Field; value: string }
  /** (Dec 7) how a room finishes: the floor's height, the door, the jambs, the shower curb */
  | { op: 'finish'; room: string; field: FinishField; value: string }
  | { op: 'addSurface'; room: string; surface: string; tile?: string; height?: string; layout?: string }
  | { op: 'removeSurface'; room: string; surface: string }
  | { op: 'addRoom'; room: string; floor?: string; note?: string; surfaces?: string[] }
  | { op: 'removeRoom'; room: string }
  | { op: 'roomNote'; room: string; value: string }
  | { op: 'note'; room: string; value: string }
  /** how much of a tile was ordered (the tile store's paperwork) */
  | { op: 'ordered'; room: string; tile: string; value: string; unit: 'SF' | 'boxes' }
/** a change, checked against the scope as it is: what it does in a few words — and, when it can't be done, why; a
 *  change that takes off what the crew started: said plainly, and left unticked until you tick it */
export type Checked = { c: ScopeChange; say: string; ok: boolean; why?: string; warn?: string }
/** the admin may take off what was started too — said first, and only once ticked */
const adminOf = (s: Pick<Store, 'role'>) => s.role === 'owner' || s.role === 'pm'

const low = (t: string) => t.trim().toLowerCase()
const lowFirst = (t: string) => t.replace(/^[A-Z](?![A-Z])/, (c) => c.toLowerCase())
const FIELD_WORD: Record<Field, string> = { tile: 'tile', height: 'how high', walls: 'which walls', layout: 'laid', dir: 'runs', edge: 'edges', grout: 'grout', sf: 'square feet', notes: 'note' }

/* ---------------- what was said, in the words the scope keeps ---------------- */
/** an edge as it's said — "45 with epoxy", "mitered", "metal, satin brass", "Schluter JOLLY brushed nickel" — as it's
 *  kept, and in a few words */
function edgeIn(v: string): { value: string; say: string } {
  const t = v.trim()
  if (!t || /^(none|no edge|nothing)$/i.test(t)) return { value: '', say: 'none' }
  if (/45|miter|epoxy/i.test(t)) return { value: 'Mitered', say: EPOXY_EDGE }
  const m = parseMetal(/metal|schluter|jolly|rondec|quadec|finec|profile|trim|strip/i.test(t) ? t : `Metal · ${t}`)
  if (m && (m.profile || m.finish || /metal/i.test(t))) {
    const words = [profileOf(m.profile)?.short, finishOf(m.finish)?.name.toLowerCase()].filter(Boolean).join(', ')
    return { value: edgeValue('metal', m, ''), say: `metal${words ? `, ${words}` : ''}` }
  }
  if (/bullnose/i.test(t)) return { value: 'Bullnose tile', say: 'bullnose' }
  if (/pencil/i.test(t)) return { value: 'Pencil liner', say: 'pencil liner' }
  return { value: t, say: lowFirst(t) }
}
/** which way it runs, as it's said */
const dirIn = (v: string): 'vertical' | 'horizontal' | '' | null => (!v.trim() ? '' : /vert|up and down|standing/i.test(v) ? 'vertical' : /horiz|across|lying|flat/i.test(v) ? 'horizontal' : null)
/** the floor's finished height, as it's said — "three quarter", "3/4", "1 inch" → ¾″, 1″ */
export function heightIn(v: string): string {
  const raw = v.trim()
  const t = raw.toLowerCase().replace(/inch(es)?|\bin\b|″|"/g, '').replace(/\s+/g, ' ').trim()
  if (!t) return ''
  if (/^(1 ?1\/4|1 ?¼|1\.25|one and a quarter)$/.test(t)) return '1¼″'
  if (/^(1 ?1\/2|1 ?½|1\.5|one and a half)$/.test(t)) return '1½″'
  if (/^(3\/4|¾|0?\.75|three.?quarters?)$/.test(t) || /standard/.test(t)) return STD_HEIGHT
  if (/^(1\/2|½|0?\.5|half|a half)$/.test(t)) return '½″'
  if (/^(1|one)$/.test(t)) return '1″'
  return /″|"/.test(raw) ? raw : `${raw}″`
}
/** one thing about how a room finishes, as it's said — as it's kept, and in a few words */
function finishIn(field: FinishField, v: string): { value: string; say: string } | null {
  const t = v.trim()
  if (field === 'height') { const h = heightIn(t); return h ? { value: h, say: `floor finished at ${h}` } : null }
  if (field === 'door') return /flush|wood|no saddle|without/i.test(t) ? { value: 'flush', say: 'flush with the wood at the door' } : /saddle|threshold/i.test(t) ? { value: 'saddle', say: 'saddle at the door' } : null
  if (field === 'jambs') return /exten/i.test(t) ? { value: 'extended', say: 'door jambs extended' } : /stand|regular|normal/i.test(t) ? { value: 'standard', say: 'door jambs standard' } : null
  if (field === 'curb') return /custom/i.test(t) ? { value: 'stone', say: 'shower curb: custom stone, we measure it' }
    : /saddle|threshold|prefab|standard/i.test(t) ? { value: 'saddle', say: 'shower curb: standard saddle' }
      : /stone|marble|quartz|granite/i.test(t) ? { value: 'stone', say: 'shower curb: custom stone, we measure it' }
        : /tile/i.test(t) ? { value: 'tiled', say: 'shower curb: tiled' } : null
  return t ? { value: t, say: `shower curb measurements: ${t}` } : null
}

/* ---------------- the AI: the scope, the conversation, and what it can change ---------------- */
/** one turn of the conversation: what the person said, or what the AI asked back */
export type Turn = { who: 'me'; text: string } | { who: 'ai'; ask: string }

/** what goes to the AI: the scope as it is, the tiles, the words people use — the conversation so far, and the changes
 *  it wrote last time (it writes the whole list again, with what was just said) */
export function scopePrompt(s: Store, jobId: string, said: string | Turn[], before: ScopeChange[] = []): string {
  const job = s.jobs[jobId]
  const turns: Turn[] = typeof said === 'string' ? [{ who: 'me', text: said }] : said
  const rooms = (s.rooms[jobId] || []).map((r) => {
    const f = r.finish || {}
    return {
      room: r.name, floor: r.floor || '', note: r.note || '',
      walls_and_floors: r.surfaces.map((x) => ({ name: x.name, tile: x.tile || '', more_tiles: x.also || [], how_high: x.height || '', which_walls: x.walls || '', pattern: laidWords(x) || x.layout || '', edges: x.edge ? edgeWords(x.edge) : '', grout: x.grout ? GROUTS[x.grout]?.name || x.grout : '', sf: x.sf || 0, note: x.notes || '' })),
      ...(floorTiled(r) || hasShower(r) ? { how_it_finishes: { ...(floorTiled(r) ? { floor_finished_at: f.height || `${STD_HEIGHT} (standard)`, at_the_door: doorOf(r) || 'not said', door_jambs: f.jambs || 'not said' } : {}), ...(hasShower(r) ? { shower_curb: curbOf(r) || 'not said', ...(f.curbSize ? { curb_measurements: f.curbSize } : {}) } : {}) } } : {}),
    }
  })
  const tiles = Object.values(s.tiles[jobId] || {}).map((t) => { const c = s.checks.find((x) => x.jobId === jobId && x.tag === t.tag); return { tag: t.tag, name: t.name, size: t.size, ordered: c ? `${c.ordered} ${c.unit}` : t.paper ? `${t.paper.qty} ${t.paper.unit}` : '' } })
  const talk = turns.map((t) => (t.who === 'me' ? `The person: """${t.text.trim()}"""` : `You asked: """${t.ask.trim()}"""`)).join('\n')
  return [
    'You help Cobblestone, a tile installation company, change a project’s scope of work by talking, the way a sharp project manager would on the phone. Below is the scope as it is now (every room, its walls and floors, how each room finishes) and the project’s tiles. Then the conversation so far. It was spoken, so it may be loose.',
    'Write back the WHOLE list of changes the person wants, from everything said in the conversation: keep your changes from before unless the person changed them or took them back, and add what was just said. When you need to know something to make a change, ask back.',
    `Project: ${job?.name || ''}`,
    'The scope now (JSON):',
    JSON.stringify(rooms),
    'The project’s tiles (JSON):',
    JSON.stringify(tiles),
    'What can be changed, as JSON:',
    '- On a wall or floor: {"op":"set","room":"","surface":"","field":"tile|height|walls|layout|dir|edge|grout|sf|notes","value":""}. value "" clears it.',
    '    tile: the tag from the tiles list.',
    `    height (a wall): how high. One of these when it fits, else the words said: ${HEIGHTS.join(' | ')}`,
    `    walls (a wall): which walls. ${WHICH_WALLS.join(' | ')}`,
    '    layout: the pattern: Straight | Brick | ⅓ offset | Herringbone | Chevron | Basketweave | Diamond. Where it starts may follow after " · " ("Herringbone · centered on the vanity").',
    '    dir: which way the tile runs, on a wall or a floor: vertical | horizontal.',
    `    edge: how its open edges are finished: "${EPOXY_EDGE}" (mitered), or "Metal · <color>" with the color from: ${METAL_FINISHES.map((f) => f.name).join(' | ')}. "" for none.`,
    `    grout: a grout color: ${Object.values(GROUTS).map((g) => g.name).join(' | ')}`,
    '    sf: a number. notes: a short note for the crew.',
    '- How a room finishes: {"op":"finish","room":"","field":"height|door|jambs|curb|curbSize","value":""}.',
    `    height: the floor’s finished height: ${FLOOR_HEIGHTS.join(' | ')} (¾″ is standard).`,
    '    door: "saddle", or "flush" (flush with the wood floor, no saddle).',
    '    jambs: the door jambs: "standard" or "extended".',
    '    curb: the shower curb: "saddle" (a standard saddle), "stone" (a custom stone we measure), or "tiled".',
    '    curbSize: a custom stone curb’s measurements ("36 × 4½″").',
    '- {"op":"addSurface","room":"","surface":"","tile":"","height":"","layout":""}. One more wall or floor in a room (fill in only what was said).',
    '- {"op":"removeSurface","room":"","surface":""}. A wall or floor taken out ("no backsplash", "take out the niche").',
    `- {"op":"addRoom","room":"","floor":"","note":"","surfaces":["Floor"]}. A new room, with its walls and floors. Floors of a house: ${FLOORS.join(' | ')}`,
    '- {"op":"removeRoom","room":""}. A room taken off the scope. "Delete everything" is one for every room.',
    '- {"op":"roomNote","room":"","value":""}. The short note next to the room’s name ("Floor only", "Not tiled").',
    '- {"op":"note","room":"","value":""}. Something for the room that isn’t a wall or floor ("1 niche", "Cut the border on site").',
    '- {"op":"ordered","tile":"","value":"","unit":"SF|boxes"}. How much of a tile was ordered: the tag, a number, SF or boxes. "T-2, 240 feet" is 240 SF of T-2.',
    'How to read what’s said:',
    '- Said for many rooms or walls at once ("all the bathrooms are flush with the wood", "satin brass metal on every shower wall", "everything vertical") is one change for each room or wall it covers. "All" or "everything" is every room on the scope where it fits.',
    '- Use the names of the rooms and walls exactly as written in the scope. "The master" is the room whose name says master.',
    '- "Straight lay", "stacked" is layout Straight. "Diamond", "on the diagonal" is Diamond. "Running bond", "offset", "50%" is Brick. "Vertical stack" is layout Straight and dir vertical.',
    `- "45", "45 with epoxy", "mitered" is edge "${EPOXY_EDGE}". "Metal", "Schluter", "trim" with a color is edge "Metal · <color>".`,
    '- "Flush with the wood", "no saddle" is finish door flush. "Saddle", "threshold" at a door is finish door saddle. "Standard height", "three quarter" is finish height ¾″.',
    '- A custom stone curb needs its measurements: set curb "stone". Only set curbSize when numbers were said.',
    '- Don’t guess. When you need to know something to make a change (which rooms, what color, how high), ask: ONE short, plain question, the way a person would ("Which rooms get the saddle?", "What color is the metal?"). Still write every change you are sure of. When the person answers, use the answer together with what was said before.',
    'Answer with JSON only: {"changes":[...],"ask":""}. "ask" is your one question back, or "" when nothing is unclear.',
    ...(before.length ? ['Your changes so far (JSON):', JSON.stringify(before)] : []),
    'The conversation so far:',
    talk,
  ].join('\n')
}

/** the AI's answer, read: its changes (only the kinds there are) and what it asks back */
export function readChanges(text: string): { changes: ScopeChange[]; ask: string; unclear: string } {
  const j = jsonIn(text) || {}
  const str = (v: any) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
  const out: ScopeChange[] = []
  ;(Array.isArray(j.changes) ? j.changes : []).forEach((c: any) => {
    const op = str(c?.op), room = str(c?.room), surface = str(c?.surface)
    if (op === 'ordered' && str(c.tile) && str(c.value)) { out.push({ op, room: '', tile: str(c.tile), value: str(c.value), unit: /box/i.test(str(c.unit)) ? 'boxes' : 'SF' }); return }
    if (!room) return
    if (op === 'set' && surface && (FIELDS as string[]).includes(str(c.field))) out.push({ op, room, surface, field: str(c.field) as Field, value: str(c.value) })
    else if (op === 'finish' && (FINISH_FIELDS as string[]).includes(str(c.field))) out.push({ op, room, field: str(c.field) as FinishField, value: str(c.value) })
    else if (op === 'addSurface' && surface) out.push({ op, room, surface, tile: str(c.tile) || undefined, height: str(c.height) || undefined, layout: str(c.layout) || undefined })
    else if (op === 'removeSurface' && surface) out.push({ op, room, surface })
    else if (op === 'addRoom') out.push({ op, room, floor: str(c.floor) || undefined, note: str(c.note) || undefined, surfaces: Array.isArray(c.surfaces) ? c.surfaces.map(str).filter(Boolean) : undefined })
    else if (op === 'removeRoom') out.push({ op, room })
    else if ((op === 'roomNote' || op === 'note') && str(c.value)) out.push({ op, room, value: str(c.value) })
  })
  /* the same change written twice: once */
  const seen = new Set<string>()
  const uniq = out.filter((c) => { const k = JSON.stringify(c); if (seen.has(k)) return false; seen.add(k); return true })
  const ask = str(j.ask) || str(j.question) || str(j.unclear)
  return { changes: uniq, ask, unclear: ask }
}

/* ---------------- each change, checked against the scope ---------------- */
const roomIn = (rooms: Room[], name: string) => rooms.find((r) => low(r.name) === low(name))
const surfIn = (r: Room | undefined, name: string) => r?.surfaces.find((x) => low(x.name) === low(name))
const tileIn = (s: Store, jobId: string, v: string) => { const all = Object.values(s.tiles[jobId] || {}); return all.find((t) => low(t.tag) === low(v)) || all.find((t) => low(t.name) === low(v)) || all.find((t) => low(`${t.tag} ${t.name}`) === low(v)) }
const groutIn = (v: string) => (GROUTS[v] ? v : Object.entries(GROUTS).find(([, g]) => low(g.name) === low(v))?.[0])
/** a pattern as it's kept: "Diamond" → Diagonal, "Straight" → Stacked — where it starts after it, as said */
const layoutIn = (v: string) => { const [first, ...rest] = v.split(' · '); const p = patternOf(first); return joinLayout(p || first.trim(), rest.join(' · ')) }

export function checkChanges(s: Store, jobId: string, list: ScopeChange[]): Checked[] {
  const rooms = s.rooms[jobId] || []
  const admin = adminOf(s)
  return list.map((c): Checked => {
    if (c.op === 'ordered') {
      const t = tileIn(s, jobId, c.tile)
      const n = Number(c.value.replace(/[^\d.]/g, ''))
      const amount = `${n.toLocaleString('en-US')} ${c.unit === 'boxes' ? (n === 1 ? 'box' : 'boxes') : 'SF'}`
      if (!t) return { c, say: `${c.tile} · ordered: ${c.value}`, ok: false, why: `No tile called ${c.tile} on this project` }
      return n >= 0 && c.value.trim() && !isNaN(n) ? { c, say: `${t.tag} ${t.name} · ordered: ${amount}`, ok: true } : { c, say: `${t.tag} · ordered: ${c.value}`, ok: false, why: 'Not a number' }
    }
    const r = roomIn(rooms, c.room)
    const at = (x?: Surface) => `${r?.name || c.room} · ${x?.name || ('surface' in c ? c.surface : '')}`
    if (c.op === 'addRoom') {
      if (r) return { c, say: `Add a room: ${c.room}`, ok: false, why: `${r.name} is already on the scope` }
      const walls = c.surfaces?.length ? c.surfaces : ['Floor']
      /* its walls and floors said only when it's more than a floor */
      const more = walls.length > 1 || low(walls[0]) !== 'floor' ? ` · ${walls.join(', ')}` : ''
      return { c, say: `Add a room: ${c.room}${c.floor ? ` on the ${c.floor}` : ''}${c.note ? ` · ${c.note}` : ''}${more}`, ok: true }
    }
    if (!r) return { c, say: `${c.room}`, ok: false, why: `There’s no ${c.room} on the scope` }
    if (c.op === 'removeRoom') return !roomStarted(r) ? { c, say: `Take ${r.name} off the scope`, ok: true } : admin ? { c, say: `Take ${r.name} off the scope`, ok: true, warn: 'The crew started there. What they did goes too. Tick it to take it off.' } : { c, say: `Take ${r.name} off the scope`, ok: false, why: 'The crew started there · it stays' }
    if (c.op === 'roomNote') return { c, say: `${r.name}. Next to its name: ${c.value}`, ok: true }
    if (c.op === 'note') return { c, say: `${r.name} · a note: ${c.value}`, ok: true }
    if (c.op === 'finish') {
      const f = finishIn(c.field, c.value)
      if (!f) return { c, say: `${r.name} · ${c.value}`, ok: false, why: 'Not something a room finishes with' }
      return { c, say: `${r.name} · ${f.say}`, ok: true }
    }
    if (c.op === 'addSurface') {
      if (surfIn(r, c.surface)) return { c, say: `${r.name} · add ${c.surface}`, ok: false, why: `${r.name} has ${c.surface} already` }
      const t = c.tile ? tileIn(s, jobId, c.tile) : undefined
      return { c, say: `${r.name} · add ${c.surface}${t ? ` · ${t.name}` : ''}${c.height ? ` · ${lowFirst(c.height)}` : ''}${c.layout ? ` · ${lowFirst(patternWord(patternOf(c.layout.split(' · ')[0])) || c.layout)}` : ''}`, ok: true }
    }
    const x = surfIn(r, c.surface)
    if (!x) return { c, say: `${r.name} · ${c.surface}`, ok: false, why: `${r.name} has no ${c.surface}` }
    if (c.op === 'removeSurface') return !lineStarted(x) ? { c, say: `${at(x)}. Take it off`, ok: true } : admin ? { c, say: `${at(x)}. Take it off`, ok: true, warn: 'The crew started it. What they did goes too. Tick it to take it off.' } : { c, say: `${at(x)}. Take it off`, ok: false, why: 'The crew started it · it stays' }
    /* set one thing */
    const v = c.value
    if (c.field === 'tile') { const t = v ? tileIn(s, jobId, v) : undefined; return v && !t ? { c, say: `${at(x)} · tile: ${v}`, ok: false, why: `No tile called ${v} on this project` } : { c, say: `${at(x)} · tile: ${t ? `${t.tag} ${t.name}` : 'none'}`, ok: true } }
    if (c.field === 'grout') { const g = v ? groutIn(v) : ''; return v && !g ? { c, say: `${at(x)} · grout: ${v}`, ok: false, why: `No grout color called ${v}` } : { c, say: `${at(x)} · grout: ${g ? GROUTS[g].name : 'none'}`, ok: true } }
    if (c.field === 'sf') { if (!v.trim()) return { c, say: `${at(x)} · square feet: none`, ok: true }; const n = Math.round(Number(v.replace(/[^\d.]/g, ''))); return n > 0 ? { c, say: `${at(x)} · ${n.toLocaleString('en-US')} SF`, ok: true } : { c, say: `${at(x)} · square feet: ${v}`, ok: false, why: 'Not a number of square feet' } }
    if (c.field === 'dir') { const d = dirIn(v); return d === null ? { c, say: `${at(x)} · runs: ${v}`, ok: false, why: 'Vertical or horizontal?' } : { c, say: `${at(x)} · ${d ? `runs ${d}` : 'which way: not said'}`, ok: true } }
    if (c.field === 'edge') return { c, say: `${at(x)} · edges: ${edgeIn(v).say}`, ok: true }
    if (c.field === 'layout') { const w = v ? patternWord(patternOf(v.split(' · ')[0])) : ''; return { c, say: `${at(x)} · laid: ${v ? lowFirst([w || v.split(' · ')[0], ...v.split(' · ').slice(1)].join(' · ')) : 'none'}`, ok: true } }
    return { c, say: `${at(x)} · ${FIELD_WORD[c.field]}: ${v ? lowFirst(v) : 'none'}`, ok: true }
  })
}

/** the changes made — one save, one line in the project's history each. A custom stone curb: measuring it goes on the
 *  site manager's list */
export function applyChanges(jobId: string, list: Checked[]) {
  const go = list.filter((x) => x.ok)
  if (!go.length) return
  const s0 = useStore.getState()
  const job = s0.jobs[jobId]
  const site = job ? siteOf(s0, job) : undefined
  useStore.getState().commit((st) => {
    st.rooms[jobId] ||= []
    const who = meOf(st.role)
    const admin = adminOf(st)
    const finished = new Set<string>()
    go.forEach(({ c, say }) => {
      if (c.op === 'ordered') {
        const t = tileIn(st as Store, jobId, c.tile)
        const n = Number(c.value.replace(/[^\d.]/g, ''))
        if (t && !isNaN(n)) orderedIn(st as Store, jobId, t.tag, n, c.unit)
        return
      }
      const r = roomIn(st.rooms[jobId] || [], c.room)
      if (c.op === 'addRoom') {
        if (r) return
        const walls = c.surfaces?.length ? c.surfaces : ['Floor']
        ;(st.rooms[jobId] ||= []).push({ name: c.room, pct: 0, ...(c.floor ? { floor: c.floor } : {}), ...(c.note ? { note: c.note } : {}), surfaces: walls.map((n) => ({ name: n, tile: '', state: 'notstarted' as const })) })
      } else if (!r) return
      else if (c.op === 'removeRoom') { if (!roomStarted(r) || admin) st.rooms[jobId] = (st.rooms[jobId] || []).filter((y) => y !== r) }
      else if (c.op === 'roomNote') r.note = c.value
      else if (c.op === 'note') r.details = [...detailsOf(st, jobId, r).lines, c.value]
      else if (c.op === 'finish') {
        const f = finishIn(c.field, c.value)
        if (!f) return
        const next: RoomFinish = { ...(r.finish || {}), [c.field]: f.value } as RoomFinish
        if (next.curb !== 'stone') delete next.curbSize
        r.finish = next
        finished.add(r.name)
      } else if (c.op === 'addSurface') {
        if (surfIn(r, c.surface)) return
        const t = c.tile ? tileIn(st as Store, jobId, c.tile) : undefined
        r.surfaces.push({ name: c.surface, tile: t?.tag || '', state: 'notstarted', ...(c.height ? { height: c.height } : {}), ...(c.layout ? { layout: layoutIn(c.layout) } : {}) })
      } else {
        const x = surfIn(r, c.surface)
        if (!x) return
        if (c.op === 'removeSurface') { if (!lineStarted(x) || admin) r.surfaces = r.surfaces.filter((y) => y !== x) }
        else if (c.op === 'set') {
          const v = c.value
          if (c.field === 'tile') { x.tile = v ? tileIn(st as Store, jobId, v)?.tag || x.tile : ''; if (x.tile && x.state === 'unknown' && /tile not (confirmed|picked)/i.test(x.reason || '')) { x.state = 'ready'; x.reason = undefined } }
          else if (c.field === 'grout') { const g = v ? groutIn(v) : ''; if (g) x.grout = g; else delete x.grout }
          else if (c.field === 'sf') { delete x.sfSrc; if (!v.trim()) delete x.sf; else { const n = Math.round(Number(v.replace(/[^\d.]/g, ''))); if (n > 0) x.sf = n } }
          else if (c.field === 'dir') { const d = dirIn(v); if (d) x.dir = d; else if (d === '') delete x.dir }
          else if (c.field === 'edge') { const e = edgeIn(v); if (e.value) { x.edge = e.value; keepMetal(st, x.edge) } else delete x.edge }
          else if (c.field === 'layout') { if (v) x.layout = layoutIn(v); else delete x.layout }
          else { const k = c.field === 'notes' ? 'notes' : c.field; if (v) (x as any)[k] = v; else delete (x as any)[k] }
          /* a straight lay that runs vertical is kept as a vertical stack (the drawing to scale goes by it) */
          const lay = splitLayout(x.layout)
          if (x.dir === 'vertical' && lay.pattern === 'Stacked') x.layout = joinLayout('Vertical stack', lay.start)
          else if (x.dir === 'horizontal' && lay.pattern === 'Vertical stack') x.layout = joinLayout('Stacked', lay.start)
        }
      }
      addHist(st, jobId, { who, kind: 'setup', title: `Scope changed · ${say}`, detail: 'Said, and checked before it was saved' })
    })
    /* a custom stone curb: measuring it is on the site manager's list */
    if (site) finished.forEach((name) => { const r = roomIn(st.rooms[jobId] || [], name); if (r) curbTodo(st, jobId, r.name, r.finish || {}, site) })
  }, `${go.length} change${go.length === 1 ? '' : 's'} made`, { close: true, sub: 'The scope of work, the materials and the room sheets follow.' })
}

/* ---------------- the window: a conversation ---------------- */
export function ScopeTalkModal({ jobId, room, level }: { jobId: string; room?: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const [words, setWords] = React.useState(room ? `${room}: ` : '')
  /* the conversation: what was said, what it asked back — and the changes, all of them, as they stand now */
  const [turns, setTurns] = React.useState<Turn[]>([])
  const [raw, setRaw] = React.useState<ScopeChange[]>([])
  const [list, setList] = React.useState<Checked[]>([])
  const [ask, setAsk] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [fail, setFail] = React.useState('')
  /* ticks you changed yourself, by what the change says — kept when the list is written again */
  const [ticks, setTicks] = React.useState<Record<string, boolean>>({})
  const abort = React.useRef<AbortController | null>(null)
  const end = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => () => abort.current?.abort(), [])
  const talking = turns.length > 0
  /* the mic: what's said goes into the box; when you stop, it's read right away. On a computer it starts listening as the
     window opens (you tapped Change by talking); a phone listens from the tap on the mic. It stays open between turns */
  const said = React.useRef(words)
  said.current = words
  const hint = [...(s.rooms[jobId] || []).map((r) => r.name), ...Object.keys(s.tiles[jobId] || {})].join(', ')
  const v = useVoice((t) => setWords((w) => addSaid(w, t.charAt(0).toUpperCase() + t.slice(1))), hint, { keep: true })
  const startMic = () => v.start()
  React.useEffect(() => {
    const phone = typeof navigator !== 'undefined' && /iPad|iPhone|iPod|Android/.test(navigator.userAgent)
    if (!phone && v.can && !room) startMic()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  /* it was listening, and it's done (written down): read what was said */
  const wasOn = React.useRef(false)
  React.useEffect(() => {
    if (v.on || v.busy) { if (v.on) wasOn.current = true; return }
    if (!wasOn.current) return
    wasOn.current = false
    if (said.current.trim() && !busy) void look(said.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.on, v.busy])
  /* the newest of the conversation in view */
  React.useEffect(() => { if (talking) end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [turns.length, busy, talking])
  if (!job) return null
  const look = async (text = words) => {
    if (v.on) { v.stop(); return }
    if (!text.trim() || busy) return
    if (!REAL.ai) { setFail('The AI isn’t on in this copy. Tap a line on the scope to change it.'); return }
    const next: Turn[] = [...turns, { who: 'me', text: text.trim() }]
    setTurns(next)
    setWords('')
    setFail('')
    setBusy(true)
    const ac = (abort.current = new AbortController())
    try {
      const st = useStore.getState()
      const text2 = await REAL.ai(scopePrompt(st, jobId, next, raw), [], ac.signal)
      if (ac.signal.aborted) return
      const r = readChanges(text2)
      setRaw(r.changes)
      setList(checkChanges(useStore.getState(), jobId, r.changes))
      setAsk(r.ask)
      setTurns([...next, ...(r.ask ? [{ who: 'ai' as const, ask: r.ask }] : [])])
    } catch (e: any) {
      if (ac.signal.aborted) return
      /* what was said stays in the box, to send again */
      setTurns(turns)
      setWords(text)
      setFail(e?.message || 'Couldn’t read it just now · try again.')
    } finally {
      setBusy(false)
    }
  }
  /* what takes off something the crew started waits for its tick */
  const isOn = (x: Checked) => x.ok && (ticks[x.say] ?? !x.warn)
  const picked = list.filter(isOn)
  const restart = () => { abort.current?.abort(); setTurns([]); setRaw([]); setList([]); setAsk(''); setTicks({}); setFail(''); setBusy(false); setWords(room ? `${room}: ` : '') }
  const mic = (big?: boolean) => v.can && (
    <button type="button" onClick={v.on ? v.stop : startMic} disabled={v.busy || busy} aria-label={v.on ? 'Stop · I’m done' : 'Tap and talk'} aria-pressed={v.on}
      className={cn('inline-flex shrink-0 items-center justify-center rounded-full text-white shadow-sm transition disabled:opacity-60', big ? 'h-16 w-16' : 'h-11 w-11', v.on ? 'bg-bad-500' : v.busy ? 'animate-pulse bg-brand-500' : 'bg-brand-600 hover:bg-brand-700')}
      style={v.on ? { boxShadow: `0 0 0 ${Math.round((big ? 4 : 2) + v.level * (big ? 12 : 7))}px rgba(239, 68, 68, ${0.14 + v.level * 0.26})` } : undefined}
      data-talk-mic={v.on ? 'on' : v.busy ? 'busy' : 'off'}>
      {v.on ? <Square className={big ? 'h-5 w-5 fill-current' : 'h-4 w-4 fill-current'} /> : <Mic className={big ? 'h-7 w-7' : 'h-5 w-5'} />}
    </button>
  )
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="Change the scope"
      sub={`${job.name}. Say what changed. It asks if something isn’t clear. Nothing changes until you OK it.`}
      footer={talking ? (
        <>
          <Button variant="ghost" icon={<RotateCcw />} onClick={restart} data-talk-back>Start over</Button>
          <Button className="ml-auto" variant="primary" icon={<Check />} disabled={!picked.length || busy} onClick={() => applyChanges(jobId, picked)} data-talk-apply>{picked.length ? `Make ${picked.length === 1 ? 'this change' : `these ${picked.length} changes`}` : 'Nothing to change yet'}</Button>
        </>
      ) : (
        /* listening: it stops, writes it down and reads it right away */
        <Button className="ml-auto" variant="primary" disabled={(!words.trim() && !v.on) || busy || v.busy} onClick={() => void look()} data-talk-look>{busy || v.busy ? 'Reading it…' : v.on ? 'Done · look at it' : 'Look at it'}</Button>
      )}
    >
      {!talking && (
        <div data-talk-say>
          {/* the big mic: tap and talk, tap when you're done — what you said is written in the box and read right away */}
          {v.can && (
            <div className="mb-4 flex flex-col items-center gap-2 pt-1 text-center" data-talk-mic-box>
              {mic(true)}
              <div className="text-[0.9375rem] font-medium text-ink" data-talk-mic-say>{v.busy ? 'Writing it down…' : v.on ? (v.quiet ? 'I don’t hear anything. Is the mic on?' : 'Listening… tap when you’re done') : 'Tap and say what changed'}</div>
              {v.on && v.hearing && <div className="max-w-full text-[0.875rem] text-muted">{v.hearing}</div>}
              {v.err && <div className="max-w-full text-[0.8125rem] text-bad-700" data-talk-mic-err>{v.err}</div>}
            </div>
          )}
          <TextArea mic={false} autoFocus={!v.can} value={words} onChange={(e) => setWords(e.target.value)} placeholder={v.can ? 'Or type it · e.g. All the bathrooms are flush with the wood. The master bath floor is herringbone.' : 'e.g. All the bathrooms are flush with the wood. The master bath floor is herringbone. Satin brass metal on the shower walls.'} className="min-h-[7rem] text-[0.9375rem]" data-talk-words />
          {busy && <div className="mt-3 flex items-center gap-2 text-[0.875rem] text-muted" data-talk-busy><Loader2 className="h-4 w-4 animate-spin text-brand-600" />Reading what you said against the scope…</div>}
          {fail && <div className="mt-3 flex items-start gap-2 rounded-lg bg-warn-50 px-3 py-2.5 text-[0.875rem] text-warn-800" data-talk-fail><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{fail}</div>}
        </div>
      )}
      {talking && (
        <div className="flex flex-col gap-4" data-talk-check>
          {/* the conversation: what you said (on the right), what it asked back (on the left) */}
          <div className="flex flex-col gap-2" data-talk-thread>
            {turns.map((t, i) => t.who === 'me'
              ? <div key={i} className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-brand-600 px-3.5 py-2 text-[0.9375rem] leading-snug text-white" data-talk-me>{t.text}</div>
              : <div key={i} className="mr-auto max-w-[85%] break-words rounded-2xl rounded-bl-md bg-wash-2 px-3.5 py-2 text-[0.9375rem] leading-snug text-ink" data-talk-ask={i === turns.length - 1 ? 'now' : 'before'}>{t.ask}</div>)}
            {busy && <div className="mr-auto inline-flex items-center gap-2 rounded-2xl rounded-bl-md bg-wash-2 px-3.5 py-2 text-[0.875rem] text-muted" data-talk-busy><Loader2 className="h-4 w-4 animate-spin text-brand-600" />Reading it against the scope…</div>}
          </div>
          {/* the changes, all of them as they stand — untick one to leave it out */}
          {list.length > 0 && (
            <div>
              <div className="mb-2 text-[0.875rem] font-semibold text-ink">{list.length === 1 ? 'The change' : `${list.length} changes`} · untick one to leave it out</div>
              <div className={cn('overflow-hidden rounded-xl border border-line transition-opacity', busy && 'opacity-60')}>
                {list.map((x, i) => {
                  const on = isOn(x)
                  return (
                    <button key={x.say + i} type="button" disabled={!x.ok || busy} onClick={() => setTicks((o) => ({ ...o, [x.say]: !on }))} role="checkbox" aria-checked={on} className="flex w-full items-start gap-3 border-t border-line-2 px-4 py-2.5 text-left first:border-t-0 enabled:row-hover" data-talk-change={i} data-talk-ok={x.ok || undefined}>
                      <span className={cn('mt-0.5 inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-[0.3125rem] border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9ced6] bg-white')}>{on && <Check className="h-3 w-3" strokeWidth={3.2} />}</span>
                      <span className="min-w-0 flex-1">
                        <span className={cn('block break-words text-[0.9375rem]', x.ok ? 'text-ink' : 'text-muted line-through decoration-faint')}>{x.say}</span>
                        {x.why && <span className="block text-[0.8125rem] text-warn-700">{x.why}</span>}
                        {x.warn && <span className="block text-[0.8125rem] font-medium text-bad-600" data-talk-warn>{x.warn}</span>}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          {!busy && !list.length && !ask && <div className="text-[0.9375rem] text-muted" data-talk-none>No change found in what you said. Say it another way.</div>}
          {fail && <div className="flex items-start gap-2 rounded-lg bg-warn-50 px-3 py-2.5 text-[0.875rem] text-warn-800" data-talk-fail><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{fail}</div>}
          {/* answer it, or say more — by talking or typing */}
          <div className="flex items-end gap-2" data-talk-reply>
            {mic()}
            <div className="relative min-w-0 flex-1">
              <TextArea mic={false} rows={1} value={words} onChange={(e) => setWords(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void look() } }} placeholder={v.on ? 'Listening… tap the mic when you’re done' : ask ? 'Answer it. Talk or type' : 'Anything else? Talk or type'} className="min-h-11 pr-12 text-[0.9375rem]" data-talk-words />
              <button type="button" onClick={() => void look()} disabled={!words.trim() || busy} aria-label="Send" className="absolute bottom-1.5 right-1.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-white transition enabled:hover:bg-brand-700 disabled:bg-[#d3d3d7]" data-talk-send><ArrowUp className="h-4 w-4" /></button>
            </div>
          </div>
          {v.on && v.hearing && <div className="-mt-2 text-[0.875rem] text-muted">{v.hearing}</div>}
          <div ref={end} />
        </div>
      )}
    </Modal>
  )
}
