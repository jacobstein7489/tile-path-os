/* Bring in projects — the ones already going when Tile OS starts.
 *   From Asana: the project's CSV export (Cobblestone Sales Process) — every open job in its place at once: being
 *     priced on Estimates, won on Projects (getting ready, ready for the crew, in progress, touch-ups). See asanalist.
 *   Estimate files: drop each project's estimate (a PDF or photos — whatever program made it). AI reads the client, the
 *     address, every room and each wall and floor with its square feet, the number and the total. A project that's in
 *     Tile OS already (brought in from Asana) gets the rooms; a new one is made with where it stands. Its tile paperwork
 *     can come with it (the same reader fills in the tiles, grout, edges and pictures). The estimate stays with it. */
import * as React from 'react'
import { create } from 'zustand'
import { Upload, FileText, Loader2, X, Plus, CircleAlert, Check, ChevronDown, PauseCircle, Sparkles, ArrowRight, Table2 } from 'lucide-react'
import { useStore, addHist, meOf, NOW, recalc } from '@/tileos/store'
import { mergeRooms, mergedWords, knownScope, markFrom } from './roommerge'
import { Button, TextInput, Segmented } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney, CREWS, PEOPLE, type Customer, type Job, type PersonKey } from '@/tileos/data/model'
import { isOff } from './active'
import { CUSTOMERS, type Room } from '@/tileos/data/jobs'
import { keepFiles } from '@/tileos/lib/files'
import { pagesOf, askAI, jsonIn, ReadError, MAX_PAGES } from './reader'
import { startReading, stepReading, endReading, failReading, type ReadStep } from '@/tileos/lib/reading'
import { companySteps } from './steps'
import { readPaperworkFor } from './paperread'
import { jobsFromCsv, bringList, sameJob, PLACES, type ListJob, type Place } from './asanalist'
import { AddressInput } from '@/tileos/components/ui/address'
import { placeFrom } from '@/lib/mappin'

/** (Dec 24) a paper's mark: on its file, and on what it puts in the scope */
export const paperMark = () => 'paper:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

/* ================= reading an estimate ================= */
export type EstSurface = { name: string; sf?: number; note?: string }
export type EstRoom = { room: string; floor?: string; note?: string; surfaces: EstSurface[] }
export type EstRead = {
  client: string; clientPhone?: string; clientEmail?: string; clientAddress?: string
  project: string; address: string; number?: string; date?: string; total?: number
  rooms: EstRoom[]; notes?: string
  /** what it is: our priced estimate, or the tile paperwork (room sheets, a finish schedule…) read for its rooms */
  kind?: 'estimate' | 'paperwork'
  /** its pages name the tiles themselves (or show them): it's read for its tiles too — pictures, grout */
  tiles?: boolean
}

export const ESTIMATE_PROMPT = [
  'You are reading a tile installation estimate (a proposal or a quote). Cobblestone, a tile installation company, made it; the client is who it is for · never Cobblestone. The pictures are its pages.',
  'When there is no estimate yet, the pages can be the tile paperwork instead (room sheets with a page for each room, a finish schedule, a tile selection). Read it the same way: its rooms and the walls and floors we tile in them.',
  '',
  'Read:',
  '- kind: "estimate" for our priced estimate or proposal; "paperwork" for tile paperwork (room sheets, a finish schedule, a tile selection, a showroom’s quote or order of tiles)',
  '- tiles: true when the pages name the actual tiles (a product name or color, like "Calacatta Gold 24 x 48") or show pictures of them; false when they don’t',
  '- client: who the estimate is for (a general contractor, a builder, a homeowner), and clientPhone, clientEmail, clientAddress if they are shown',
  '- project: the project’s name (often the job’s street address, or a building or development name); address: the job site’s address',
  '- number: the estimate or proposal number; date: its date; total: the grand total of OUR estimate, as a number without $ (0 for tile paperwork)',
  '- rooms: every room or area, in the order of the estimate, with floor = the level it is on when the estimate groups rooms by floor ("1st Floor", "2nd Floor", "Basement"), else "".',
  '  For each room, every surface we tile, with its square feet (sf). Name it plainly: "Floor", "Walls", "Shower floor", "Shower walls", "Tub walls", "Backsplash", "Base", "Niche", "Accent wall", "Wainscot", "Fireplace", "Stairs", "Bench", "Curb", or the estimate’s own words when they are clear.',
  '  Room sheets: each tile on a room’s page has a small label saying where it goes in that room (FLOOR, ALL WALLS, SHOWER FLOOR, SHOWER WALLS, VANITY + TOILET WALL, BORDER…). Each place is a surface; a label naming two places is two ("FLOOR + REMAINING WALLS" is Floor and Walls). Room sheets often have no square feet: then sf 0; when a page does give a wall’s or floor’s square feet (or its area), use them.',
  '  Leave out lines that are not a surface (setting materials, demolition, waterproofing alone, delivery, permits, disposal), if one matters for the job, say it in the room’s note in a few words ("Waterproofing included").',
  '  note on a room: how it is tiled when the estimate says · "Fully tiled to the ceiling", "Half tiled to 4 ft", "Wet walls only".',
  '  note on a surface: only what is special about the work on it, in a few words, if anything. Never the tile’s name, size, finish or grout (the tiles are read on their own).',
  '',
  'Answer with JSON only, no other text, in exactly this shape:',
  '{"kind":"estimate","tiles":false,"client":"","clientPhone":"","clientEmail":"","clientAddress":"","project":"","address":"","number":"","date":"","total":0,"rooms":[{"room":"","floor":"","note":"","surfaces":[{"name":"","sf":0,"note":""}]}],"notes":""}',
  'In "notes" put anything that matters but fits nowhere else (exclusions, a revision). Leave a field "" (or 0) when the estimate doesn’t give it.',
].join('\n')

const str = (v: any) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim())
const num = (v: any) => { const n = Number(String(v ?? '').replace(/[^\d.]/g, '')); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : undefined }
const cap = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t)
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** the AI's answer, checked: rooms with at least one surface, every surface once (the bigger square feet wins) */
export function cleanEstimate(raw: any): EstRead {
  const rooms: EstRoom[] = (Array.isArray(raw?.rooms) ? raw.rooms : []).map((r: any) => {
    const list: EstSurface[] = []
    for (const x of Array.isArray(r?.surfaces) ? r.surfaces : []) {
      const name = cap(str(x?.name))
      if (!name) continue
      const had = list.find((y) => norm(y.name) === norm(name))
      const sf = num(x?.sf)
      if (had) { if ((sf || 0) > (had.sf || 0)) had.sf = sf; continue }
      list.push({ name, sf, note: str(x?.note) || undefined })
    }
    return { room: cap(str(r?.room)), floor: str(r?.floor) || undefined, note: str(r?.note) || undefined, surfaces: list }
  }).filter((r: EstRoom) => r.room && r.surfaces.length)
  const paper = /paper|sheet|schedule|selection/i.test(str(raw?.kind))
  return {
    client: str(raw?.client), clientPhone: str(raw?.clientPhone) || undefined, clientEmail: str(raw?.clientEmail) || undefined, clientAddress: str(raw?.clientAddress) || undefined,
    project: str(raw?.project), address: str(raw?.address), number: str(raw?.number) || undefined, date: str(raw?.date) || undefined,
    /* the tile paperwork's total (a showroom's quote) is never our price */
    total: paper ? undefined : num(raw?.total),
    rooms, notes: str(raw?.notes) || undefined,
    kind: paper ? 'paperwork' : 'estimate',
    ...(raw?.tiles === true || /^(true|yes)$/i.test(str(raw?.tiles)) ? { tiles: true } : {}),
  }
}
/** what several asks found (a long estimate, 8 pages at a time), as one — the grand total is on the last page that
 *  has one; the same room (on the same floor) once */
export function mergeEstimates(parts: EstRead[]): EstRead {
  const first = <K extends keyof EstRead>(k: K) => parts.map((p) => p[k]).find((v) => !!v) as EstRead[K]
  const rooms: EstRoom[] = []
  for (const p of parts) for (const r of p.rooms) {
    const had = rooms.find((x) => norm(x.room) === norm(r.room) && norm(x.floor || '') === norm(r.floor || ''))
    if (!had) { rooms.push({ ...r, surfaces: r.surfaces.map((x) => ({ ...x })) }); continue }
    if (!had.note && r.note) had.note = r.note
    for (const x of r.surfaces) {
      const y = had.surfaces.find((z) => norm(z.name) === norm(x.name))
      if (!y) had.surfaces.push({ ...x })
      else if ((x.sf || 0) > (y.sf || 0)) y.sf = x.sf
    }
  }
  /* our estimate when any part of it is priced as one; the tile paperwork when it says so */
  const kind: EstRead['kind'] = parts.some((p) => p.kind === 'estimate' && p.total) || !parts.some((p) => p.kind === 'paperwork') ? 'estimate' : 'paperwork'
  return {
    client: first('client') || '', clientPhone: first('clientPhone'), clientEmail: first('clientEmail'), clientAddress: first('clientAddress'),
    project: first('project') || '', address: first('address') || '', number: first('number'), date: first('date'),
    total: kind === 'paperwork' ? undefined : [...parts].reverse().map((p) => p.total).find((v) => !!v), rooms, notes: parts.map((p) => p.notes).filter(Boolean).join(' ') || undefined,
    kind, ...(parts.some((p) => p.tiles) ? { tiles: true } : {}),
  }
}
/** read one estimate: its pages as pictures, 8 at a time, put together (the pages already opened, when they were) */
export async function readEstimate(files: File[], signal?: AbortSignal, onStep?: (s: ReadStep) => void, opened?: Blob[], /** (Dec 16) the project's rooms there now: a line for one comes back under its name */ known = ''): Promise<EstRead> {
  const pages = opened || (await pagesOf(files, 16, onStep))
  if (!pages.length) throw new ReadError('nopages', 'That isn’t a PDF or a picture we can read.')
  const parts: EstRead[] = []
  for (let i = 0; i < pages.length; i += 8) {
    onStep?.({ phase: 'reading', done: i / 8, total: Math.ceil(pages.length / 8), pages: pages.length, per: 8 })
    const chunk = pages.slice(i, i + 8)
    const which = pages.length > 8 ? `\n\nThese are pages ${i + 1}–${i + chunk.length} of ${pages.length}.` : ''
    const text = await askAI(ESTIMATE_PROMPT + known + which, chunk, signal)
    if (signal?.aborted) throw new ReadError('cancelled', 'Stopped.')
    parts.push(cleanEstimate(jsonIn(text)))
  }
  return mergeEstimates(parts)
}

/** rooms with names of their own — two "Bathroom"s on different floors become "Bathroom · 2nd Floor" */
export function roomsFrom(r: EstRead): Room[] {
  const out: Room[] = []
  for (const x of r.rooms) {
    let name = x.room
    if (out.some((y) => norm(y.name) === norm(name))) name = x.floor ? `${x.room} · ${x.floor}` : x.room
    let n = 2
    const base = name
    while (out.some((y) => norm(y.name) === norm(name))) name = `${base} ${n++}`
    out.push({ name, pct: 0, ...(x.floor ? { floor: x.floor } : {}), ...(x.note ? { note: x.note } : {}), surfaces: x.surfaces.map((s) => ({ name: s.name, tile: '', state: 'notstarted' as const, ...(s.sf ? { sf: s.sf } : {}), ...(s.note ? { notes: s.note } : {}) })) })
  }
  return out
}

/* ================= where each one stands ================= */
type Where = 'new' | 'tile' | 'ready' | 'installing' | 'touchups'
const WHERE: { key: Where; label: string; hint: string }[] = [
  { key: 'new', label: 'Getting ready · just won', hint: 'Every step of getting ready is still to do' },
  { key: 'tile', label: 'Getting ready. Waiting for the tile', hint: 'Left: the tile delivery, the installer, our materials' },
  { key: 'ready', label: 'Getting ready. The tile is here', hint: 'Left: the installer and our materials' },
  { key: 'installing', label: 'In progress · installing', hint: 'Getting ready is checked off as done before Tile OS' },
  { key: 'touchups', label: 'Touch-ups', hint: 'Installed. The touch-ups are left' },
]
/** what's still open at each point — the rest was done before Tile OS (the deposit too: billed outside before) */
const OPEN_AT: Record<Where, string[] | null> = {
  new: null,
  tile: ['order', 'delivered', 'installer', 'walk', 'confirmed', 'materials', 'matin'],
  ready: ['installer', 'walk', 'confirmed', 'materials', 'matin'],
  installing: [],
  touchups: [],
}

/* ================= the projects being brought in ================= */
/** an estimate dropped in: read, then a new project — or the rooms for one that's there already */
type Card = {
  id: string
  file: File
  paper: File[]
  st: 'waiting' | 'reading' | 'read' | 'bad'
  msg?: string; read?: EstRead
  name: string; client: string; address: string; where: Where; pct: string; hold: boolean; why: string; open: boolean
  /** the installer on it (in progress, touch-ups) — can be picked later */
  crew: string
  /** the project that's already in Tile OS (from Asana) this estimate is for — it gets the rooms; '' makes a new one */
  into: string
}
const READABLE = (f: File) => /pdf|image/.test(f.type) || /\.(pdf|jpe?g|png|webp|heic)$/i.test(f.name)
const bare = (f: string) => f.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim()
const clientOf = (name: string): Customer | undefined => { const k = norm(name); return k ? Object.values(CUSTOMERS).find((c) => norm(c.name) === k) : undefined }
const sfOf = (r?: EstRead) => (r ? r.rooms.reduce((a, x) => a + x.surfaces.reduce((b, y) => b + (y.sf || 0), 0), 0) : 0)
const uid = (i = 0) => `${Date.now().toString(36)}${i}${Math.random().toString(36).slice(2, 5)}`
/** the project in Tile OS this estimate is for — by its name or its address (the number and the street) */
const existingFor = (r: EstRead) => Object.values(useStore.getState().jobs).find((j) => [r.project, r.address].some((x) => !!x && (sameJob(j.name, x) || sameJob(j.address, x))))

/** read one project's estimate and put it into that project: its rooms, walls, floors and square feet (when it has no
 *  rooms yet), its total (when it has none) — and the estimate kept with it. The pop-up says what went in. */
/* an estimate being read into a project: how far it is (lib/reading — the bar on top, and the scope's card, wherever
   you go), and its Stop */
const estCtl: Record<string, AbortController> = {}
export function stopEstimate(jobId: string) { estCtl[jobId]?.abort(); endReading('estimate', jobId) }
/** what was read goes into the project: its rooms, walls and floors (when it has none yet), our total (from our
 *  estimate, never from the tile paperwork), its address — and a line in its history. True when the rooms went in */
export function roomsInto(jobId: string, r: EstRead, o: { quiet?: boolean; /** (Dec 24) the paper's mark (its file has it): what it puts in can be taken out */ src?: string } = {}): boolean {
  const st0 = useStore.getState()
  const job = st0.jobs[jobId]
  if (!job) return false
  const me = meOf(st0.role)
  const rooms0 = roomsFrom(r)
  const rooms = o.src && r.kind !== 'paperwork' ? markFrom(rooms0, o.src) : rooms0
  const had = (st0.rooms[jobId] || []).length > 0
  const paper = r.kind === 'paperwork'
  const n = `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'}`
  /* (Dec 16) an estimate onto rooms there already (read from the tile paperwork, say): it fills them in — the square feet
     they don't have, the rooms and walls and floors they're missing. Nothing there is changed */
  const m = had && !paper ? mergeRooms(st0.rooms[jobId] || [], rooms0, o.src) : null
  const added = m ? mergedWords(m) : ''
  st0.commit((st) => {
    const j = st.jobs[jobId]
    if (!j) return
    if (!(st.rooms[jobId] || []).length && rooms.length) st.rooms[jobId] = rooms
    else if (m && m.touched.length) { st.rooms[jobId] = m.rooms; recalc(st, jobId, m.touched) }
    if (!paper && !j.contract && r.total) j.contract = r.total
    if ((!j.address || /to confirm/i.test(j.address)) && r.address) j.address = r.address
    addHist(st, jobId, paper
      ? { who: me, kind: 'setup', title: 'Rooms read from the tile paperwork', detail: n }
      : { who: me, kind: 'pricing', title: `Its estimate read${r.number ? ` · ${r.number}` : ''}`, detail: [r.total ? `total ${fmtMoney(r.total)}` : '', m ? added || 'nothing new for the scope' : n, !m && sfOf(r) ? `${Math.round(sfOf(r)).toLocaleString('en-US')} SF` : ''].filter(Boolean).join(' · ') })
  }, o.quiet ? undefined : m ? (added ? `${job.name}: ${added} from its estimate` : `${job.name}: the estimate is kept. The scope had all of it`) : had ? `${job.name}: the paperwork is kept. Its rooms stay as they were` : `${job.name}: ${n} from ${paper ? 'the tile paperwork' : 'its estimate'}`, { undo: false, ...(!o.quiet && !had && r.tiles ? { sub: 'Its tiles are being read now. They fill in by themselves.' } : {}) })
  return !had && rooms.length > 0
}

export async function estimateInto(jobId: string, file: File, o: { /** kept with the project already, as its estimate (dropped while setting it up) */ kept?: boolean; /** (Dec 24) its mark, on its file and on what it puts in */ src?: string } = {}): Promise<void> {
  const src = o.src || paperMark()
  estCtl[jobId]?.abort()
  const c = (estCtl[jobId] = new AbortController())
  startReading('estimate', jobId, file.name)
  let r: EstRead
  /* the pages are opened once: for the rooms here, and for the tiles right after (when it names them) */
  let pages: Blob[] = []
  try {
    const step = (st: ReadStep) => { if (!c.signal.aborted) stepReading('estimate', jobId, st) }
    pages = await pagesOf([file], MAX_PAGES, step)
    r = await readEstimate([file], c.signal, step, pages.slice(0, 16), knownScope(useStore.getState().rooms[jobId] || []))
  } catch (e: any) {
    if (estCtl[jobId] === c) { delete estCtl[jobId]; c.signal.aborted ? endReading('estimate', jobId) : failReading('estimate', jobId, e instanceof ReadError ? e.message : 'Couldn’t read the estimate just now · try again.') }
    throw e
  }
  if (estCtl[jobId] === c) delete estCtl[jobId]
  endReading('estimate', jobId)
  if (c.signal.aborted) return
  const into = roomsInto(jobId, r, { src })
  /* our estimate stays with the project as its estimate; the tile paperwork is kept as the tile paperwork (below) */
  if (r.kind !== 'paperwork' && !o.kept) await keepFiles(jobId, [file], 'other', { quiet: true, doc: 'Estimate', src }).catch(() => undefined)
  /* it names the tiles too (room sheets, a finish schedule): the same file is read for them right away — their
     pictures, grout, edges — onto the rooms it just made. One upload, all of it */
  const job = useStore.getState().jobs[jobId]
  if (into && r.tiles && job) await readPaperworkFor(job, [file], { kept: !!o.kept || r.kind !== 'paperwork', pages }).catch(() => undefined)
}

/* the list lives outside the window: closing it doesn't stop the reading, and opening it again shows where it's at */
const useCards = create<{ cards: Card[] }>(() => ({ cards: [] }))
const setCards = (f: (cs: Card[]) => Card[]) => useCards.setState((x) => ({ cards: f(x.cards) }))
const patch = (id: string, p: Partial<Card>) => setCards((cs) => cs.map((c) => (c.id === id ? { ...c, ...p } : c)))
const cardOf = (id: string) => useCards.getState().cards.find((c) => c.id === id)
/* one at a time — a stack of estimates doesn't jam the AI */
let queue: Promise<void> = Promise.resolve()
function enqueue(id: string) {
  queue = queue.then(async () => {
    const c = cardOf(id)
    if (!c) return
    patch(id, { st: 'reading', msg: undefined })
    try {
      const r = await readEstimate([c.file])
      if (!cardOf(id)) return
      if (!r.rooms.length && !r.client && !r.project) { patch(id, { st: 'bad', msg: 'Nothing on it looked like an estimate. Try a clearer PDF.' }); return }
      const had = existingFor(r)
      patch(id, { st: 'read', read: r, name: r.project || r.address.split(',')[0] || bare(c.file.name), client: r.client, address: r.address || r.project, into: had?.id || '' })
    } catch (e: any) {
      if (cardOf(id)) patch(id, { st: 'bad', msg: e instanceof ReadError ? e.message : 'Couldn’t read it just now · try again.' })
    }
  })
}

/** (Dec 7) an estimate for a project that isn't in Tile OS yet (dropped on Set up projects): it's brought in from it —
 *  read, then looked over in Bring in projects like any other */
export function bringInFiles(files: File[]) {
  const fresh: Card[] = files.filter(READABLE).map((f, i) => ({ id: uid(i), file: f, paper: [], st: 'waiting', name: '', client: '', address: '', where: 'new', pct: '', hold: false, why: '', open: false, crew: '', into: '' }))
  if (!fresh.length) return
  setCards((cs) => [...cs, ...fresh])
  fresh.forEach((c) => enqueue(c.id))
  const s = useStore.getState()
  if (!s.modals.some((m) => m.t === 'bringin')) s.open({ t: 'bringin' })
}

export function BringInModal({ level }: { level: number }) {
  const s = useStore()
  const cards = useCards((x) => x.cards)
  const [src, setSrc] = React.useState<'asana' | 'files'>('asana')
  const [over, setOver] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)
  const add = (list: File[]) => {
    const fresh: Card[] = list.filter(READABLE).map((f, i) => ({ id: uid(i), file: f, paper: [], st: 'waiting', name: '', client: '', address: '', where: 'new', pct: '', hold: false, why: '', open: false, crew: '', into: '' }))
    setCards((cs) => [...cs, ...fresh])
    fresh.forEach((c) => enqueue(c.id))
  }
  const ready = cards.filter((c) => c.st === 'read' && (c.into || (c.name.trim() && c.client.trim())))
  const busy = cards.some((c) => c.st === 'waiting' || c.st === 'reading')

  const bring = () => {
    const me = meOf(s.role)
    const made: { card: Card; id: string }[] = []
    s.commit((st) => {
      ready.forEach((c, i) => {
        const r = c.read!
        const rooms = roomsFrom(r)
        const detail = [r.number, r.date ? `dated ${r.date}` : '', r.total ? `total ${fmtMoney(r.total)}` : '', `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'}`, sfOf(r) ? `${Math.round(sfOf(r)).toLocaleString('en-US')} SF` : ''].filter(Boolean).join(' · ')
        /* there already (brought in from Asana): its rooms come from the estimate — rooms it has stay as they are */
        const had = c.into ? st.jobs[c.into] : undefined
        if (had) {
          if (!(st.rooms[had.id] || []).length) st.rooms[had.id] = rooms
          if (!had.contract && r.total) had.contract = r.total
          if ((!had.address || /to confirm/i.test(had.address)) && r.address) had.address = r.address
          addHist(st, had.id, { who: me, kind: 'pricing', title: `Its estimate read${r.number ? ` · ${r.number}` : ''}`, detail })
          made.push({ card: c, id: had.id })
          return
        }
        const id = 'p' + uid(i)
        /* the client: the one we have by that name — or a new one from what the estimate says */
        const nm = c.client.trim()
        let clientId = clientOf(nm)?.id || Object.values(st.clients).find((x) => norm(x.name) === norm(nm))?.id
        if (!clientId) {
          clientId = 'c' + uid(i)
          st.clients[clientId] = {
            id: clientId, name: nm, kind: /\b(llc|inc|corp|co|construction|builders?|group|development|properties|homes|contracting|realty|management)\b/i.test(nm) ? 'General contractor' : 'Homeowner',
            address: r.clientAddress || '', phone: r.clientPhone || '', email: r.clientEmail || '', notes: `Brought in with ${c.name.trim()}`, contacts: [],
          } as Customer
        }
        const stage = c.where === 'installing' ? 'installation' : c.where === 'touchups' ? 'punch' : 'setup'
        const pct = Math.max(0, Math.min(100, Math.round(Number(c.pct.replace(/[^\d.]/g, '')) || 0)))
        const job: Job = {
          id, name: c.name.trim(), client: nm, clientId, address: placeFrom(c.address).address || (placeFrom(c.address).pin ? '' : r.address || ''), ...(placeFrom(c.address).pin ? { pin: placeFrom(c.address).pin } : {}), stage, kind: 'install',
          status: c.hold ? 'bad' : 'info',
          headline: c.hold ? `On hold · ${c.why.trim() || 'brought in on hold'}` : WHERE.find((w) => w.key === c.where)!.label,
          issues: [], pm: 'ys', site: 'yakov',
          next: c.where === 'new' ? { text: 'Get the tile paperwork', owner: 'estimator', due: 'This week' } : c.where === 'tile' ? { text: 'Get the tile delivery date', owner: 'office', due: 'Today' } : c.where === 'ready' ? { text: 'Send the installer his PO', owner: 'ys', due: 'Today' } : { text: c.where === 'touchups' ? 'Finish the touch-ups' : 'Keep the daily updates going', owner: 'yakov' },
          keyDate: { label: 'Brought in', value: NOW }, swatch: 'bianco', building: 'house',
          contract: r.total || undefined, stageDates: { won: NOW },
          ...(stage === 'installation' ? { pct } : {}),
          ...(c.crew && (stage === 'installation' || stage === 'punch') ? { crew: c.crew as PersonKey } : {}),
          ...(c.hold ? { hold: { reason: c.why.trim() || 'Brought in on hold', since: NOW, by: me } } : {}),
        }
        st.jobs[id] = job
        /* the rooms from the estimate; installed already: its walls and floors as far as it is */
        /* (Dec 24) marked with its estimate: taking the estimate out takes them out */
        const marked = c.read?.kind !== 'paperwork' ? markFrom(rooms, 'paper:' + c.id) : rooms
        st.rooms[id] = stage === 'punch' ? marked.map((x) => ({ ...x, pct: 100, surfaces: x.surfaces.map((y) => ({ ...y, state: 'done' as const, pct: 100 })) })) : marked
        st.prep[id] = { target: 'TBD', meeting: { text: 'TBD' }, installer: c.crew && (stage === 'installation' || stage === 'punch') ? c.crew : 'tbd', confirmed: c.crew ? 'yes' : 'no', paperwork: c.paper.length ? 'yes' : 'no', po: 'no', material: 'no', deposit: 'na' } as any
        /* already under way: what came before is checked off — only what's left lands on people's lists */
        const open = OPEN_AT[c.where]
        if (open) {
          const recs = (st.stepRecs[id] ||= {})
          companySteps(st).forEach((d) => {
            if (open.includes(d.key)) return
            recs[d.key] = d.key === 'sheets' && (c.where === 'tile' || c.where === 'ready') ? { na: true } : { done: NOW, by: me, note: 'Done before Tile OS' }
          })
        }
        addHist(st, id, { who: me, kind: 'pricing', title: `Brought in from its estimate${r.number ? ` ${r.number}` : ''}`, detail: [detail, WHERE.find((w) => w.key === c.where)!.label.toLowerCase()].filter(Boolean).join(' · ') })
        if (c.hold) addHist(st, id, { who: me, kind: 'field', title: 'On hold', detail: c.why.trim() || undefined })
        made.push({ card: c, id })
      })
    }, ready.every((c) => c.into) ? `${ready.length} ${ready.length === 1 ? 'estimate' : 'estimates'} read into ${ready.length === 1 ? 'its project' : 'their projects'}` : `${ready.length} ${ready.length === 1 ? 'project' : 'projects'} brought in`, { sub: ready.some((c) => c.paper.length) ? 'Its tile paperwork is being read now. The tiles fill in by themselves.' : 'Each one has its rooms, walls and floors.' })
    setCards((cs) => cs.filter((c) => !made.some((m) => m.card.id === c.id)))
    s.close()
    s.go({ page: 'projects' })
    /* the estimate stays with its project; the tile paperwork is read and entered, one project after another — and a
       file that was the tile paperwork itself (room sheets dropped in for the rooms) is read for its tiles too */
    void (async () => {
      for (const { card, id } of made) if (card.read?.kind !== 'paperwork') await keepFiles(id, [card.file], 'other', { quiet: true, doc: 'Estimate', src: 'paper:' + card.id }).catch(() => undefined)
      for (const { card, id } of made) {
        const job = useStore.getState().jobs[id]
        if (job && card.paper.length) await readPaperworkFor(job, card.read?.kind === 'paperwork' ? [card.file, ...card.paper] : card.paper).catch(() => undefined)
        else if (job && card.read?.tiles) await readPaperworkFor(job, [card.file], { kept: card.read.kind !== 'paperwork' }).catch(() => undefined)
      }
    })()
  }

  return (
    <Modal
      level={level}
      size="lg"
      tall
      onClose={s.close}
      title="Bring in projects"
      sub="Every job from Asana at once, then each one’s estimate, and AI builds its rooms, walls and floors"
      footer={src === 'asana' ? undefined : (
        <>
          <span className="min-w-0 truncate text-[0.8125rem] text-muted">{busy ? 'Reading… you can close this, it keeps going' : cards.length ? `${ready.length} of ${cards.length} ready` : 'One estimate per project'}</span>
          <Button className="ml-auto" variant="ghost" onClick={s.close}>{cards.length ? 'Close' : 'Cancel'}</Button>
          <Button variant="primary" icon={<Check />} disabled={!ready.length} onClick={bring} data-bring-in>{ready.length > 1 ? `Bring in ${ready.length}` : 'Bring it in'}</Button>
        </>
      )}
    >
      <Segmented value={src} onChange={setSrc} className="mb-4 w-full sm:w-auto [&>button]:flex-1 [&>button]:whitespace-nowrap" items={[{ key: 'asana', label: '1 · Jobs from Asana' }, { key: 'files', label: '2 · Estimate files' }]} />
      {src === 'asana' ? <AsanaList /> : (
        <>
          <input ref={input} type="file" multiple accept="application/pdf,image/*" className="hidden" aria-label="Estimates" data-bringin-files onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ''; add(f) }} />
          <div
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); add(Array.from(e.dataTransfer.files || [])) }}
            onClick={() => input.current?.click()}
            role="button"
            tabIndex={0}
            className={cn('flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed transition max-sm:flex-wrap', cards.length ? 'px-4 py-3' : 'px-5 py-8', over ? 'border-brand-400 bg-brand-50/60' : 'border-[#d8d2c8] bg-wash hover:border-brand-300')}
            data-bringin-drop
          >
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-xs"><Upload className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.9375rem] font-semibold text-ink">{cards.length ? 'Add more estimates' : 'Drop the estimates here, or tap to pick them'}</span>
              <span className="block text-[0.8125rem] text-muted">One per project, as many as you like. A project that’s already in (from Asana) gets its rooms; a new one is made.</span>
            </span>
          </div>
          {cards.length > 0 && (
            <div className="mt-4 flex flex-col gap-3" data-bringin-list>
              {cards.map((c) => <EstCard key={c.id} c={c} />)}
            </div>
          )}
        </>
      )}
    </Modal>
  )
}

/* ================= 1 · the jobs from Asana: the project's CSV export ================= */
type Loaded = { file: string; board: string; jobs: ListJob[]; finished: number; on: string[] }
function AsanaList() {
  const s = useStore()
  const input = React.useRef<HTMLInputElement>(null)
  const [over, setOver] = React.useState(false)
  const [got, setGot] = React.useState<Loaded | null>(null)
  const [msg, setMsg] = React.useState('')
  const [shut, setShut] = React.useState<string[]>([])
  const load = async (f?: File) => {
    if (!f) return
    setMsg('')
    const text = await f.text().catch(() => '')
    const r = jobsFromCsv(text, { have: Object.values(s.jobs) })
    if (!r.columns || !r.jobs.length) { setMsg(r.columns ? 'No open jobs in that file.' : 'That doesn’t look like an Asana export. It needs a “Name” column. Export the project as CSV and drop that file.'); return }
    setGot({ file: f.name, board: r.board, jobs: r.jobs, finished: r.finished, on: r.jobs.filter((j) => !j.dup).map((j) => j.key) })
  }
  if (!got) return (
    <div className="flex flex-col gap-3" data-asana-list="empty">
      <div className="rounded-xl border border-line bg-white px-4 py-3.5 text-[0.84375rem] leading-snug text-ink-2">
        <div className="mb-1.5 text-[0.9375rem] font-semibold text-ink">Every job from Asana, in one go</div>
        <ol className="list-decimal space-y-1 pl-5">
          <li>In Asana, open the project with the jobs · <b className="font-semibold text-ink">Cobblestone Sales Process</b>.</li>
          <li>Click the arrow next to the project’s name → <b className="font-semibold text-ink">Export / Print</b> → <b className="font-semibold text-ink">CSV</b>.</li>
          <li>Drop the file here. (Or the file Claude sent you. It’s the same.)</li>
        </ol>
        <div className="mt-2 text-[0.78125rem] text-muted">Each job goes where it stands. Being priced on Estimates, won on Projects · with its client, installer, dates and notes. The papers come after, under “2 · Estimate files”.</div>
      </div>
      <input ref={input} type="file" accept=".csv,text/csv" className="hidden" aria-label="Asana CSV" data-asana-csv onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void load(f) }} />
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void load(e.dataTransfer.files?.[0]) }}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
        className={cn('flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed px-5 py-7 transition max-sm:flex-wrap', over ? 'border-brand-400 bg-brand-50/60' : 'border-[#d8d2c8] bg-wash hover:border-brand-300')}
        data-asana-drop
      >
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-xs"><Table2 className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-semibold text-ink">Drop the Asana CSV here, or tap to pick it</span>
          <span className="block text-[0.8125rem] text-muted">Only the open jobs come in. Done and lost ones stay out.</span>
        </span>
      </div>
      {msg && <div className="flex items-center gap-2 rounded-lg bg-warn-50 px-3 py-2 text-[0.8125rem] text-warn-700"><CircleAlert className="h-4 w-4 shrink-0" />{msg}</div>}
    </div>
  )
  const { jobs, on } = got
  const pick = jobs.filter((j) => on.includes(j.key))
  const setOn = (keys: string[]) => setGot({ ...got, on: keys })
  const toggle = (k: string) => setOn(on.includes(k) ? on.filter((x) => x !== k) : [...on, k])
  const groups = PLACES.filter((p) => p.on !== 'Left out').map((p) => ({ ...p, rows: jobs.filter((j) => j.place === p.key) })).filter((g) => g.rows.length)
  const priced = pick.filter((j) => PLACES.find((p) => p.key === j.place)!.on === 'Estimates').length
  const crewWord = (j: ListJob) => (j.crew ? (j.crewKey ? (PEOPLE[j.crewKey]?.short || j.crew) : `${j.crew} (not in Tile OS)`) : '')
  const go = () => {
    bringList(pick, got.board)
    setGot(null)
    s.close()
    s.go({ page: 'projects' })
  }
  return (
    <div className="flex flex-col gap-3" data-asana-list="loaded">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line bg-white px-4 py-3">
        <Table2 className="h-4 w-4 shrink-0 text-muted" />
        <span className="min-w-0 flex-1 text-[0.875rem] text-ink-2"><b className="font-semibold text-ink">{jobs.length} open jobs</b>{got.board ? ` in ${got.board}` : ''}{got.finished ? <span className="text-muted"> · {got.finished} done or lost left out</span> : null}</span>
        <button type="button" onClick={() => setGot(null)} className="text-[0.8125rem] font-semibold text-muted hover:text-ink">Another file</button>
      </div>
      {groups.map((g) => {
        const keys = g.rows.map((j) => j.key)
        const all = keys.every((k) => on.includes(k))
        const closed = shut.includes(g.key)
        return (
          <section key={g.key} className="overflow-hidden rounded-xl border border-line bg-white" data-asana-group={g.key}>
            <header className="flex min-w-0 items-center gap-3 bg-wash px-3 py-2">
              <input type="checkbox" checked={all} onChange={() => setOn(all ? on.filter((k) => !keys.includes(k)) : Array.from(new Set([...on, ...keys])))} aria-label={`All of ${g.label}`} className="h-4 w-4 shrink-0 accent-[#2650cf]" />
              <button type="button" onClick={() => setShut(closed ? shut.filter((x) => x !== g.key) : [...shut, g.key])} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                <span className="min-w-0 truncate text-[0.875rem] font-semibold text-ink">{g.label}</span>
                <span className="shrink-0 text-[0.8125rem] tnum text-muted">{keys.filter((k) => on.includes(k)).length} of {keys.length}</span>
                <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[0.75rem] font-medium text-muted"><ArrowRight className="h-3 w-3" />{g.on}</span>
                <ChevronDown className={cn('h-4 w-4 shrink-0 text-faint transition', closed && '-rotate-90')} />
              </button>
            </header>
            {!closed && g.rows.map((j) => (
              <label key={j.key} className="flex cursor-pointer items-center gap-3 border-t border-line-2 px-3 py-2 text-[0.84375rem] hover:bg-wash" data-asana-job={j.key}>
                <input type="checkbox" checked={on.includes(j.key)} onChange={() => toggle(j.key)} className="h-4 w-4 shrink-0 accent-[#2650cf]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">{j.name}</span>
                  <span className="block truncate text-[0.75rem] text-muted">{[j.client || 'Client to confirm', j.priceOut && g.on === 'Estimates' ? 'price-out' : '', crewWord(j), j.start ? `starts ${j.start.slice(5).replace('-', '/')}` : ''].filter(Boolean).join(' · ')}</span>
                </span>
                {j.dup && <span className="shrink-0 rounded-full bg-warn-50 px-2 py-0.5 text-[0.71875rem] font-semibold text-warn-700" title="A project with this name or address is in Tile OS already">Already in</span>}
              </label>
            ))}
          </section>
        )
      })}
      <div className="sticky bottom-0 -mx-6 -mb-5 flex flex-wrap items-center gap-2 border-t border-line bg-white px-6 py-3 max-sm:-mx-4 max-sm:px-4">
        <span className="min-w-0 flex-1 text-[0.8125rem] text-muted">{pick.length - priced} on Projects · {priced} on Estimates</span>
        <Button variant="primary" icon={<Check />} disabled={!pick.length} onClick={go} data-asana-bring>Bring in {pick.length}</Button>
      </div>
    </div>
  )
}

/* ================= 2 · one estimate being read ================= */
/** reading it, then what it found — the rooms, and which project they go to (one that's there, or a new one) */
function EstCard({ c }: { c: Card }) {
  const s = useStore()
  const paperIn = React.useRef<HTMLInputElement>(null)
  const set = (p: Partial<Card>) => patch(c.id, p)
  const remove = () => setCards((cs) => cs.filter((x) => x.id !== c.id))
  const retry = () => { set({ st: 'waiting', msg: undefined }); enqueue(c.id) }
  const r = c.read
  const known = c.client.trim() ? clientOf(c.client) : undefined
  const sf = sfOf(r)
  const nSurf = r ? r.rooms.reduce((a, x) => a + x.surfaces.length, 0) : 0
  const had = c.into ? s.jobs[c.into] : undefined
  const match = r ? existingFor(r) : undefined
  const where = WHERE.find((w) => w.key === c.where)!
  return (
    <section className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-est-card={c.st} data-est-into={c.into || undefined}>
      <header className="flex min-w-0 items-center gap-3 border-b border-line-2 bg-wash px-4 py-2.5">
        {c.st === 'reading' || c.st === 'waiting' ? <Loader2 className={cn('h-4 w-4 shrink-0 text-brand-600', c.st === 'reading' && 'animate-spin')} /> : c.st === 'bad' ? <CircleAlert className="h-4 w-4 shrink-0 text-bad-600" /> : <FileText className="h-4 w-4 shrink-0 text-muted" />}
        <span className="min-w-0 flex-1 truncate text-[0.8125rem] font-medium text-ink-2">{c.file.name}</span>
        {r && (r.number || r.total) && <span className="shrink-0 text-[0.8125rem] tnum text-muted">{[r.number, r.total ? fmtMoney(r.total) : ''].filter(Boolean).join(' · ')}</span>}
        <button type="button" onClick={remove} aria-label="Take this one out" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-faint hover:bg-wash hover:text-ink"><X className="h-4 w-4" /></button>
      </header>
      {c.st === 'waiting' && <div className="px-4 py-3 text-[0.84375rem] text-muted">Waiting its turn…</div>}
      {c.st === 'reading' && <div className="px-4 py-3 text-[0.84375rem] text-muted">Reading the estimate. The client, the address, every room, wall and floor. Up to a minute.</div>}
      {c.st === 'bad' && (
        <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-[0.84375rem]">
          <span className="min-w-0 flex-1 text-bad-700">{c.msg}</span>
          <Button size="sm" onClick={retry}>Try again</Button>
        </div>
      )}
      {c.st === 'read' && r && (
        <div className="flex flex-col gap-3 px-4 py-3.5">
          {/* what it found: the rooms, every wall and floor, the square feet — open it to check */}
          <div className="rounded-lg border border-line-2">
            <button type="button" onClick={() => set({ open: !c.open })} aria-expanded={c.open} className="flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left" data-est-rooms>
              <span className="min-w-0 flex-1 truncate text-[0.84375rem] text-ink-2"><b className="font-semibold text-ink">{r.rooms.length} {r.rooms.length === 1 ? 'room' : 'rooms'}</b> · {nSurf} {nSurf === 1 ? 'wall or floor' : 'walls and floors'}{sf ? ` · ${Math.round(sf).toLocaleString('en-US')} SF` : ''}<span className="text-muted"> · {r.rooms.map((x) => x.room).slice(0, 4).join(', ')}{r.rooms.length > 4 ? '…' : ''}</span></span>
              <ChevronDown className={cn('h-4 w-4 shrink-0 text-faint transition', c.open && 'rotate-180')} />
            </button>
            {c.open && (
              <div className="border-t border-line-2 px-3 py-2">
                {r.rooms.map((x, i) => (
                  <div key={i} className="py-1.5 text-[0.8125rem]">
                    <div className="font-semibold text-ink">{x.room}{x.floor ? <span className="font-normal text-muted"> · {x.floor}</span> : null}{x.note ? <span className="font-normal text-muted"> · {x.note}</span> : null}</div>
                    <div className="text-ink-2">{x.surfaces.map((y) => `${y.name}${y.sf ? ` ${y.sf} SF` : ''}`).join(' · ')}</div>
                  </div>
                ))}
                {!r.rooms.length && <div className="py-1.5 text-[0.8125rem] text-muted">No rooms found on it. They can be added on the project.</div>}
              </div>
            )}
          </div>
          {had ? (
            /* the project's already in (from Asana): the rooms go there */
            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#eef6f1] px-3 py-2.5 text-[0.84375rem]" data-est-goes-into>
              <Check className="h-4 w-4 shrink-0 text-[#2c8a5b]" />
              <span className="min-w-0 flex-1 text-ink-2">For <b className="font-semibold text-ink">{had.name}</b> · already in Tile OS. {(s.rooms[had.id] || []).length ? 'It has rooms already · they stay; the estimate is kept with it.' : 'The rooms go there.'}</span>
              <button type="button" onClick={() => set({ into: '' })} className="text-[0.8125rem] font-semibold text-muted hover:text-ink" data-est-new-instead>A new project instead</button>
            </div>
          ) : (
            <>
              {match && <div className="flex flex-wrap items-center gap-2 rounded-lg bg-warn-50 px-3 py-2 text-[0.8125rem] text-warn-700"><CircleAlert className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1">{match.name} is in Tile OS already.</span><button type="button" onClick={() => set({ into: match.id })} className="font-semibold underline-offset-2 hover:underline">Put the rooms there</button></div>}
              <div className="grid grid-cols-3 gap-3 max-md:grid-cols-1">
                <label className="min-w-0">
                  <span className="mb-1 block text-[0.75rem] font-semibold text-muted">Project</span>
                  <TextInput value={c.name} onChange={(e) => set({ name: e.target.value })} aria-label="Project name" data-est-name />
                </label>
                <label className="min-w-0">
                  <span className="mb-1 flex items-baseline justify-between gap-2 text-[0.75rem] font-semibold text-muted"><span>Client</span>{c.client.trim() ? <span className={cn('font-medium', known ? 'text-[#2c8a5b]' : 'text-brand-700')}>{known ? 'Already a client' : 'New client'}</span> : <span className="font-medium text-warn-700">Type the client</span>}</span>
                  <TextInput value={c.client} onChange={(e) => set({ client: e.target.value })} aria-label="Client" data-est-client />
                </label>
                <label className="min-w-0">
                  <span className="mb-1 block text-[0.75rem] font-semibold text-muted">Address</span>
                  <AddressInput value={c.address || ''} onChange={(v) => set({ address: v })} aria-label="Job address" data-est-address />
                </label>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 max-sm:grid-cols-1">
                <label className="min-w-0">
                  <span className="mb-1 block text-[0.75rem] font-semibold text-muted">Where it stands</span>
                  <SearchSelect label="Where it stands" value={c.where} onChange={(k) => set({ where: (k || 'new') as Where })} search={false} plain options={WHERE.map((w) => ({ key: w.key, label: w.label }))} />
                </label>
                {c.where === 'installing' && (
                  <label className="w-36 max-sm:w-full">
                    <span className="mb-1 block text-[0.75rem] font-semibold text-muted">How far</span>
                    <span className="relative block"><TextInput inputMode="numeric" value={c.pct} onChange={(e) => set({ pct: e.target.value.replace(/[^\d]/g, '').slice(0, 3) })} placeholder="0" aria-label="How far · percent installed" className="pr-14" data-est-pct /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[0.8125rem] text-muted">% in</span></span>
                  </label>
                )}
              </div>
              <div className="-mt-1.5 text-[0.75rem] text-muted">{where.hint}</div>
              {(c.where === 'installing' || c.where === 'touchups') && (
                <label className="min-w-0 sm:max-w-[22rem]">
                  <span className="mb-1 block text-[0.75rem] font-semibold text-muted">Installer on it</span>
                  <SearchSelect label="Installer on it" value={c.crew} onChange={(k) => set({ crew: k || '' })} placeholder="Pick later" search={false} plain options={CREWS.filter((x) => !isOff(s, 'crew', x)).map((x) => ({ key: x, label: PEOPLE[x]?.name || x }))} />
                </label>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => set({ hold: !c.hold })} aria-pressed={c.hold} data-est-hold className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[0.8125rem] font-semibold transition', c.hold ? 'border-bad-300 bg-bad-50 text-bad-700' : 'border-line bg-white text-ink-2 hover:bg-wash')}><PauseCircle className="h-4 w-4" />On hold</button>
                {c.hold && <span className="min-w-[12rem] flex-1"><TextInput value={c.why} onChange={(e) => set({ why: e.target.value })} placeholder="Why. Waiting on the GC, the tile…" aria-label="Why it’s on hold" data-est-why /></span>}
              </div>
            </>
          )}
          {/* its tile paperwork, if it's handy: read and entered once it's in */}
          <div className="flex flex-wrap items-center gap-2 border-t border-line-2 pt-3">
            <input ref={paperIn} type="file" multiple accept="application/pdf,image/*" className="hidden" aria-label="Tile paperwork" data-est-paper-files onChange={(e) => { const f = Array.from(e.target.files || []).filter(READABLE); e.target.value = ''; if (f.length) set({ paper: [...c.paper, ...f] }) }} />
            <Button size="sm" icon={c.paper.length ? <Sparkles /> : <Plus />} onClick={() => paperIn.current?.click()} data-est-paper>{c.paper.length ? 'More tile paperwork' : 'Its tile paperwork'}</Button>
            {c.paper.length > 0
              ? <span className="min-w-0 flex-1 truncate text-[0.8125rem] text-ink-2">{c.paper.map((f) => f.name).join(', ')} <span className="text-muted">· AI reads it once it’s in</span><button type="button" onClick={() => set({ paper: [] })} className="ml-2 font-semibold text-muted hover:text-ink">Remove</button></span>
              : <span className="text-[0.8125rem] text-muted">If you have it. The tiles, grout, edges and pictures fill in by themselves.</span>}
          </div>
        </div>
      )}
    </section>
  )
}
