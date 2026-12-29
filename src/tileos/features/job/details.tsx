/* Job details — the right side of the project, there at any time: what goes on this job. Read only — it's what was
 * approved; a change goes through a change order, and what's still open is picked on its track on the left.
 *   Scope of work — every room from the approved estimate and where it really is: ready, not ready (and why),
 *                   installing (how far), stopped, done
 *   Tiles         — every tile with its picture, where it goes, its grout and joint
 *   People        — the client and their contact, the designer, the installer, our site manager; the dates
 *   Documents     — the latest tile paperwork, the plans, the spec book, photos — open right here */
import { askDelete } from '@/tileos/components/ui/sure'
import { supplierNamed } from '../mailout'
import * as React from 'react'
import { sheetRooms, RoomSheets, coverageOf } from '../roomsheets'
import { Camera, Check, ChevronDown, ChevronRight, Layers, MoveVertical, MoreHorizontal, FileText, Upload, Mic, Paperclip, Package, History, Phone, Mail, CalendarDays, Lock, Printer, Pencil, Plus, Search, MessageCircle, MessageSquareText, HardHat, LayoutGrid, Palette, Trash2, ArrowUpRight, Image as ImageIcon } from 'lucide-react'
import { useStore, meOf, addHist, type Store } from '@/tileos/store'
import { Avatar, Segmented } from '@/tileos/components/ui/core'
import { TileImg, GroutDot } from '@/tileos/components/ui/swatch'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney, crewInfo, type Job, type PersonKey, type Reach } from '@/tileos/data/model'
import { GROUTS, byTag, filesFor, tilesOf, tileOf, tilesOn, surfacePct, floorsOf, type Tile, type Room, type Surface } from '@/tileos/data/jobs'
import { METHODS } from '@/tileos/data/takeoff'
import { methodOf } from '../takeoff'
import { TODAY, labelFromIso } from '@/tileos/lib/today'
import { timeLabel } from '@/tileos/data/calendar'
import { keepFiles, filesOfDoc } from '@/tileos/lib/files'
import { useSaveStatus } from '@/tileos/lib/save'
import { stepsFor, paperQty, takesTile, scopeLock, IN_FIELD_STAGES } from '../steps'
import { installerOf } from '../upcoming'
import { Circle, HEAD_ROW, BAND } from '@/tileos/components/ui/page'
import { roomsOf, ROOM_WORD, STEP_SHORT, type RoomView, type RoomCheck, type ChipTone } from '../tracks'
import { roomMedia } from '../field'
import { poRatio } from '../poratio'
import { TODO, todoOf } from '../stepwin'
import type { BoardView } from './board'
import { ScopeDoc } from './scopedoc'
import { RoomScope, plainLines } from './roomscope'
import { firstName, PaperBar, BarSum, FloorBand, PAPER, PAPER_ROW, ROOM_BAND, ROOM_GRAY, ROOM_NAME, PIC_LG, PIC_SM, ProgBar, PROG_WORD, BAR_SEG } from './kit'
import { printNode } from '@/tileos/lib/print'
import { useSmall } from '@/tileos/lib/phone'
import { Button, BAR_MAIN, BAR_ROUND } from '@/tileos/components/ui/core'
import { PageMore } from '@/tileos/components/ui/pagemore'
import { Menu, MenuItem, MenuSep } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { designerOf, NO_DESIGNER, sellsTile } from '@/tileos/data/directory'
import { setJobDesigner, addDesignerNamed, removeJobContact, removeClientContact, onlyClientsOwn } from '../jobcontacts'
import { edgeWords, parseMetal, finishOf, profileOf, edgeKind, EPOXY_EDGE } from '@/tileos/data/catalog'
import { laidWords, splitLayout, tileStoreOf } from '../tiles'
import { RoomFinishLine } from '../roomfinish'
import { roomQuestions, surfaceLeft, askedOf } from '../scopeqs'
import { AskedLines } from './scopequestions'
import { isWall } from '../heights'
import { detailsOf, setRoomDetails, surfaceDetailLines, edgeShort } from '../roomdetails'
import { PaperPanel, usePaperPicker, usePaperReview } from '../paperread'
import { ScopeStart, scopeMatches } from './scope-tab'
import { RoomMenu, RoomLines, ScopeAreaAdder } from '../roomedit'
import { isGrouted, lineWord } from '../progress'

/** a part of the job: its title (and what it is) on the left, its links on the right — then one white sheet */
function Part({ title, sub, right, children, id }: { title: string; sub?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; id: string }) {
  return (
    <section data-detail={id} className="px-5 pb-8 pt-4 max-sm:px-3">
      <header className="mb-3 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="text-[1rem] font-semibold text-ink">{title}</h3>
        {sub && <span className="min-w-0 truncate text-[0.8125rem] text-muted">{sub}</span>}
        {right && <span className="ml-auto flex shrink-0 items-center gap-1">{right}</span>}
      </header>
      <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white px-3 py-2 shadow-card">{children}</div>
    </section>
  )
}
const LINK = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.78125rem] font-semibold text-brand-700 hover:bg-brand-50'

export type JobTab = 'scope' | 'people' | 'files'
/** the job, one section at a time — no long scroll: Scope of work · Tiles · People · Documents */
/** one part of the job, full width under the project's tabs: the scope of work (every room and its walls and floors),
 *  the tiles, the people, the documents */
export function JobPart({ job, open, tab, onStep }: { job: Job; open: (v: BoardView) => void; tab: JobTab; /** something still open: the step on its track that gets it */ onStep?: (k: string) => void }) {
  return (
    <div data-details data-job-tab={tab} className="@container min-w-0">
      {tab === 'scope' ? <ScopePart job={job} open={open} /> : tab === 'people' ? <PeoplePart job={job} open={open} onStep={onStep} /> : <DocsPart job={job} open={open} onStep={onStep} />}
    </div>
  )
}

/* ---------------- Scope of work: the scope, its tiles and its layouts on one page ----------------
 * Like Cobblestone's own scope of work: room by room, every room open — nothing to open, nothing that jumps. Each room
 * in a light band: its name and short note (FLOOR ONLY), where it stands and its square feet; tap it for the room's
 * daily log and photos. Under it each wall and floor on its own line, with its tile's picture: what it is (which walls,
 * how high), and under it the tile and size, how it's laid, the grout, the edge, its note — the same two lines as Today.
 * Tap a line for its window: the one place to change it. A wall or floor with no tile says "Pick its tile". What isn't a
 * wall or floor (1 niche, a saddle) is a note under them. The tile paperwork is read in here. One Print. Whoever builds
 * the scope changes a room from its ··· (a note, its walls and floors, its floor, its note); a room is added at the
 * bottom. Change orders, if there are any, under the rooms. */
function roomWord(r: RoomView): { text: string; cls: string } {
  /* (Dec 2) plain ink — no green, no blue: only a problem has a color */
  if (r.state === 'done') return { text: 'Done', cls: 'font-medium text-ink-2' }
  if (r.state === 'installing') return { text: `${r.pct}% in`, cls: 'text-ink-2' }
  if (r.state === 'ready') return { text: 'Ready', cls: 'font-medium text-ink-2' }
  const c = r.chips[0]
  /* not started: nothing said — a quiet list, words only where something's going on */
  if (!c) return { text: '', cls: 'text-muted' }
  return { text: c.text, cls: c.tone === 'bad' ? 'font-medium text-bad-600' : c.tone === 'warn' ? 'text-warn-700' : 'text-muted' }
}
/** "Fully tiled", "48″ wainscot" — how high a wall goes, short */
/** how high, short — the height itself: "Half tiled, to 4 ft" → "To 4 ft", "Fully tiled, to the ceiling" → "To the
 *  ceiling"; "Wet walls only, to the ceiling" keeps which walls */
const heightShort = (h?: string) => {
  if (!h) return ''
  const [a, b] = h.split(/\s+[—·]\s+|\.\s+(?=[A-Z])|,\s+(?=to\b)/i).map((x) => x.trim())
  if (!b) return a
  return /^(fully|half) tiled$/i.test(a) ? b.charAt(0).toUpperCase() + b.slice(1) : `${a}, ${b}`
}
/** printing the scope of work, or the room sheets to hang in each room — from Print (a computer) or the ··· (a phone) */
function usePrint(job: Job) {
  const s = useStore()
  const [what, setWhat] = React.useState<'scope' | 'sheets' | null>(null)
  const ref = React.useRef<HTMLDivElement>(null)
  const n = sheetRooms(s, job.id).length
  React.useEffect(() => {
    if (!what) return
    const t = setTimeout(() => {
      printNode(what === 'sheets' ? (ref.current?.firstElementChild as HTMLElement | null) : ref.current, `${job.name} · ${what === 'sheets' ? 'Room sheets' : 'Scope of work'}`)
      if (what === 'sheets') s.commit((st) => { addHist(st, job.id, { who: meOf(st.role), kind: 'setup', title: `Hang room sheets: printed · ${n} room${n === 1 ? '' : 's'}` }) }, undefined, { undo: false })
      setWhat(null)
    }, 60)
    return () => clearTimeout(t)
  }, [what])
  /* the scope of work to hang up: room by room, its details and its tiles with their pictures */
  const node = (
    <>
      {what === 'scope' && <div className="hidden"><RoomScope jobId={job.id} innerRef={ref} /></div>}
      {what === 'sheets' && <div className="hidden" ref={ref}><RoomSheets job={job} /></div>}
    </>
  )
  return { n, print: (w: 'scope' | 'sheets') => { if (w === 'scope' || n) setWhat(w) }, node }
}
/** one Print: the scope of work, or the room sheets to hang in each room */
function PrintMenu({ job }: { job: Job }) {
  const pr = usePrint(job)
  return (
    <>
      <Menu align="end" width={240} trigger={<Button className={BAR_SEG} icon={<Printer />} data-print-menu>Print<ChevronDown className="-mr-1 h-3.5 w-3.5 text-faint" /></Button>}>
        <MenuItem icon={<FileText className="h-4 w-4" />} onSelect={() => pr.print('scope')}>The scope of work</MenuItem>
        <MenuItem icon={<Printer className="h-4 w-4" />} onSelect={() => pr.print('sheets')} hint={pr.n ? `${pr.n} room${pr.n === 1 ? '' : 's'}. One in each` : 'Once the tile is in'}>The room sheets</MenuItem>
      </Menu>
      {pr.node}
    </>
  )
}
/** a phone: the scope's one main button, and the rest in its ··· — one slim row, nothing cut off */
function ScopeMore({ job, canEdit, canChange, onPaper, allOpen, onAll }: { job: Job; canEdit: boolean; canChange: boolean; onPaper: () => void; /** every room open */ allOpen?: boolean; onAll?: () => void }) {
  const s = useStore()
  const pr = usePrint(job)
  return (
    <>
      <Menu align="end" width={280} trigger={<Button icon={<MoreHorizontal />} aria-label="More for the scope" className={BAR_ROUND} data-scope-more />}>
        {onAll && <MenuItem icon={<ChevronDown className="h-4 w-4" />} onSelect={onAll} data-scope-openall={allOpen ? 'open' : 'closed'}>{allOpen ? 'Close every room' : 'Open every room'}</MenuItem>}
        {canEdit && <MenuItem icon={<Upload className="h-4 w-4" />} onSelect={onPaper} data-scope-paper>Tile paperwork</MenuItem>}
        {canEdit && (s.rooms[job.id] || []).length > 1 && <MenuItem icon={<Layers className="h-4 w-4" />} onSelect={() => s.open({ t: 'floors', jobId: job.id })} data-scope-floors data-scope-floors-menu>Which floor each room is on</MenuItem>}
        <MenuItem icon={<FileText className="h-4 w-4" />} onSelect={() => pr.print('scope')} data-scope-print>Print the scope of work</MenuItem>
        <MenuItem icon={<Printer className="h-4 w-4" />} onSelect={() => pr.print('sheets')} hint={pr.n ? `${pr.n} room${pr.n === 1 ? '' : 's'}. One in each` : 'Once the tile is in'}>Print the room sheets</MenuItem>
        {canChange && <MenuItem icon={<Plus className="h-4 w-4" />} onSelect={() => s.open({ t: 'sitechange', jobId: job.id })} data-new-change>Change order</MenuItem>}
      </Menu>
      {pr.node}
    </>
  )
}
function ScopePart({ job }: { job: Job; open: (v: BoardView) => void }) {
  const s = useStore()
  const steps = stepsFor(s, job)
  const rooms = roomsOf(s, job, steps)
  const inField = IN_FIELD_STAGES.includes(job.stage)
  /* whoever has the scope (and the admin) builds it right here — anyone else asks for a change order */
  const canEdit = scopeLock(s, job.id).canEdit
  /* a change to the scope goes through a change order — started here, whether or not there are any yet */
  const canChange = s.role !== 'accounting' && s.role !== 'client'
  const viewOf = (name: string) => rooms.find((r) => r.room.name === name)!
  /* (Dec 2) one rule, every time: each room starts as one line with where it's up to — tap it to open its walls and
     floors; Open all opens every one. A search opens what it finds. Nothing opens by itself, nothing is kept */
  const [opened, setOpened] = React.useState<string[] | 'all'>([])
  const keepOpen = (v: string[] | 'all') => setOpened(v)
  /* (Dec 2) the search, the same as the tile's: a room, a wall, a tile, a grout — what it finds stays, open */
  const [q, setQ] = React.useState('')
  const hits = scopeMatches(job.id, rooms.map((r) => r.room), q)
  const lineHit = (room: string, x: string) => !hits || hits.lines.has(`${room}|${x}`)
  const shown = hits ? rooms.filter((r) => r.room.surfaces.some((x) => lineHit(r.room.name, x.name))) : rooms
  const isOpen = (name: string) => !!hits || opened === 'all' || opened.includes(name)
  const allOpen = rooms.every((r) => isOpen(r.room.name))
  const groups = floorsOf(shown.map((r) => r.room))
  const floors = groups.length > 1 || (groups[0] && groups[0].floor !== 'Rooms')
  const toggleRoom = (name: string) => { const list = opened === 'all' ? rooms.map((r) => r.room.name) : opened; keepOpen(list.includes(name) ? list.filter((n) => n !== name) : [...list, name]) }
  /* the room whose walls and floors are being ticked, and the room a note is being added to (both from its ···) */
  const [lines, setLines] = React.useState<string | null>(null)
  const [adding, setAdding] = React.useState<string | null>(null)
  const totalSf = rooms.reduce((n, r) => n + (r.sf || 0), 0)
  /* the tile paperwork comes in here: read, its tiles matched to the walls and floors — and what it entered shows on
     top to check, the rooms waiting under it (one list at a time) */
  const picker = usePaperPicker(job)
  const checking = usePaperReview(job.id) && canEdit
  const small = useSmall()
  /* the bar stays on top while the rooms scroll under it (a computer) — an open room's name pins right under it */
  const barRef = React.useRef<HTMLDivElement>(null)
  const [barH, setBarH] = React.useState(0)
  const hasRooms = rooms.length > 0
  React.useLayoutEffect(() => {
    const el = barRef.current
    if (!el) return
    /* rounded down, so a room's name pins a hair under the bar's edge, never leaving a slit the rows show through */
    const set = () => setBarH(Math.floor(el.getBoundingClientRect().height))
    const ro = new ResizeObserver(set)
    ro.observe(el)
    set()
    return () => ro.disconnect()
  }, [hasRooms])
  return (
    <section data-detail="scope" className="px-5 pb-8 pt-4 max-sm:px-3" style={{ '--scope-bar': `${small ? 0 : barH}px` } as React.CSSProperties}>
      {/* one slim bar — the tab already says "Scope of work": how much there is (and, installing, the last daily update)
          on the left, its buttons on the right. The rooms say the rest */}
      {rooms.length > 0 && (
        <div ref={barRef} className="-mx-5 -mt-4 bg-canvas px-5 pb-3 pt-4 md:sticky md:top-0 md:z-[7] max-sm:-mx-3 max-sm:px-3" data-scope-sticky>
        <PaperBar
          className="mb-0"
          mark="data-scope-bar"
          buttonsMark="data-scope-buttons"
          lead={
            /* (Dec 24, Jacob: "a million buttons, million sections") how much there is — the rest is under ··· */
            <span className="min-w-0 text-[0.9375rem] leading-snug text-muted" data-scope-sum>
              <b className="font-semibold text-ink">{rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}</b>
              {totalSf > 0 && <span className="tnum"> · {totalSf.toLocaleString('en-US')} SF</span>}
            </span>
          }
          search={
            <label className="relative block w-[12rem] max-sm:w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" title="A room, a wall or floor, a tile, a grout" aria-label="Search the scope of work" data-scope-search className="h-9 w-full rounded-full border border-line bg-pure pl-9 pr-3 text-[0.875rem] text-ink outline-none transition placeholder:text-faint focus:border-brand-400 focus:ring-2 focus:ring-brand-100 max-md:h-11 max-md:text-[0.9375rem]" />
            </label>
          }
        >
          {/* one main button (say what changed: it shows the changes to OK first); everything else under ··· */}
          <span className="flex items-center gap-2 max-sm:w-full">
            {canEdit && <Button variant="primary" icon={<Mic />} onClick={() => s.open({ t: 'scopetalk', jobId: job.id })} className={cn(BAR_MAIN, 'max-sm:flex-1')} data-scope-talk>Change by talking</Button>}
            <ScopeMore job={job} canEdit={canEdit} canChange={canChange} onPaper={picker.pick} allOpen={allOpen} onAll={rooms.length > 1 && !hits ? () => keepOpen(allOpen ? [] : 'all') : undefined} />
          </span>
        </PaperBar>
        </div>
      )}
      {canEdit && picker.input}
      {canEdit && rooms.length > 0 && <PaperPanel job={job} className="mb-4" />}
      {/* building it by hand: the first room goes on, and it's built on from here (a room added by hand opens with its
          walls and floors to tick) */}
      {!rooms.length && <ScopeStart job={job} onAdded={(room) => { setLines(room); if (opened !== 'all') keepOpen([...opened, room]) }} />}
      {hits && !shown.length && <div className="rounded-[0.875rem] border border-line bg-white px-5 py-4 text-[0.875rem] text-muted max-sm:px-3" data-scope-nothing>Nothing on {job.name} matches “{q.trim()}”. Try a room, a wall or floor, or a tile number.</div>}
      {shown.length > 0 && !checking && (
        <div data-paper className="flex flex-col gap-5">
          {groups.map((g) => (
            <section key={g.floor} data-floor={g.floor}>
              {/* (Dec 24) a floor: its name over its rooms, in plain words */}
              {floors && (
                <div className="mb-2 flex items-baseline gap-2 px-1" data-floor-band data-band>
                  <h3 className="text-[0.9375rem] font-semibold text-ink">{roomCase(g.floor).replace(/^./, (c) => c.toUpperCase())}</h3>
                  <span className="text-[0.8125rem] text-muted">{g.rooms.length} {g.rooms.length === 1 ? 'room' : 'rooms'}</span>
                </div>
              )}
              <div className={SCOPE_CARD}>
                {g.rooms.map((room, i) => (
                  <ScopeRoom
                    key={room.name}
                    job={job}
                    room={room}
                    view={viewOf(room.name)}
                    inField={inField}
                    canEdit={canEdit}
                    first={i === 0}
                    ticking={lines === room.name}
                    onTicking={(o) => { setLines(o ? room.name : null); if (o && !isOpen(room.name)) toggleRoom(room.name) }}
                    open={isOpen(room.name) || lines === room.name || adding === room.name}
                    onToggle={() => toggleRoom(room.name)}
                    only={hits ? (name) => lineHit(room.name, name) : undefined}
                    adding={adding === room.name}
                    onAdding={(o) => setAdding(o ? room.name : null)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {/* (Dec 8) what's asked of someone outside about this project, still waiting on the answer (not one room's) */}
      {shown.length > 0 && !checking && !hits && <AskedLines jobId={job.id} className="mt-4" />}
      {/* one more room — the same box as on an estimate */}
      {rooms.length > 0 && canEdit && !checking && !hits && <div className="mt-4"><ScopeAreaAdder jobId={job.id} onAdded={(room) => { setLines(room); if (opened !== 'all') keepOpen([...opened, room]) }} /></div>}
      <ChangeOrders job={job} />
    </section>
  )
}

/* Each wall and floor in plain words, the way Cobblestone's own paper says it — no columns to decode:
 *   on the left what it is (and which walls), and under it what we're doing there: how high in the paper's words
 *   (Fully tiled, Half tiled, Tiled to 48″), how it's laid (Herringbone, vertical), the edge (which metal and its color,
 *   or 45° with epoxy), its note; then how the room finishes (the floor's height, the door, the jambs, the curb)
 *   on the right its tile (the picture, its number, name and size) and the grout
 *   its square feet (once the crew is on it: how far) at the end
 * A phone: the same, the tile under the words. */
/** how high a wall goes, just the height: "84″, metal edge on top" → "84″" (the metal is its edge) */
const heightOnly = (h?: string) => heightShort((h || '').replace(/\s*(?:,|·|—)?\s*metal edge on top\s*$/i, '').trim())
/** how high, in the words Cobblestone's own paper uses: "Fully tiled, to the ceiling", "Half tiled, to 4 ft", "Wet walls
 *  only, to the ceiling", "Tiled to 84″", "Tiled to the mantel", "18″ backsplash" */
export function heightWordsOf(h?: string): string {
  if (!h) return ''
  /* a change asked for and not approved yet: what's approved, and what's asked */
  const ap = h.match(/^approved:\s*(.+?)\s*·\s*requested:\s*(.+)$/i)
  if (ap) return `${heightWordsOf(ap[1])} (asked for ${ap[2].replace(/\s*\((CO-\d+)\)\s*$/i, ', $1')})`
  /* the paper's own: "Half tiled" or "Wet walls only", and how high it says after it */
  const said = h.match(/^(half tiled|wet walls only)\s*(?:,|·|—)?\s*(.*)$/i)
  if (said) {
    const rest = said[2].replace(/\s*(?:,|·|—)?\s*metal edge on top\s*$/i, '').trim()
    return `${said[1].charAt(0).toUpperCase()}${said[1].slice(1).toLowerCase()}${rest ? `, ${/^\d/.test(rest) ? 'to ' : ''}${rest.charAt(0).toLowerCase()}${rest.slice(1)}` : ''}`
  }
  if (/fully tiled|full height|^to the ceiling$/i.test(h.trim())) return 'Fully tiled, to the ceiling'
  const t = heightOnly(h)
  /* just how high: "84″" → "Tiled to 84″" (and what's said with it: "4″, bullnose top" → "Tiled to 4″, bullnose top") */
  const n = t.match(/^(\d+(?:\.\d+)?\s*(?:″|"|in|ft|feet|′|'))(?:,\s*(.+))?$/i)
  if (n) return `Tiled to ${n[1]}${n[2] ? `, ${n[2]}` : ''}`
  if (/^to\s/i.test(t)) return `Tiled ${t.charAt(0).toLowerCase()}${t.slice(1)}`
  return t.charAt(0).toUpperCase() + t.slice(1)
}
/** a wall's edge, in words: "Metal edge on top: JOLLY, satin brass", "Edges: 45° with epoxy" */
export function edgeWordsOf(x: Surface): string {
  if (!isWall(x.name)) return ''
  const top = /metal edge on top/i.test(x.height || '')
  const k = edgeKind(x.edge)
  if (k === 'metal') {
    const m = parseMetal(x.edge)
    const what = [profileOf(m?.profile)?.short, finishOf(m?.finish)?.name.toLowerCase()].filter(Boolean).join(', ')
    return `Metal edge${top ? ' on top' : ''}${what ? `: ${what}` : ''}`
  }
  if (k === 'mitered') return `Edges: ${EPOXY_EDGE}`
  if (x.edge) return `Edge: ${x.edge}`
  return top ? 'Metal edge on top' : ''
}
/** what we're doing on a wall or floor, in a line of plain words: how high, how it's laid (the pattern and which way it
 *  runs: "Herringbone, vertical"), its edge (which metal and its color, or 45° with epoxy), its note — each said once
 *  (a note that already says the pattern says it) */
const doingOf = (x: Surface) => {
  const parts = [isWall(x.name) ? heightWordsOf(x.height) : '', laidWords(x), edgeWordsOf(x), x.notes || ''].filter(Boolean)
  const low = parts.map((p) => p.toLowerCase())
  return parts.filter((_, i) => !low.some((q, k) => k !== i && q.includes(low[i]) && (q.length > low[i].length || k < i))).join(' · ')
}
/** a wall or floor's tile in words: its number, name and size — two tiles on one wall: both */
function tileWordsOf(jobId: string, x: Surface): { words: React.ReactNode; tile?: Tile; grout?: string } {
  const tiles = tilesOn(x).map((t) => tileOf(jobId, t)).filter(Boolean) as Tile[]
  const g = x.grout || tiles[0]?.grout
  const words = tiles.length
    ? tiles.map((t, i) => <React.Fragment key={t.tag}>{i > 0 && ' + '}<b className="font-semibold tnum text-ink">{t.tag}</b> {t.name}{t.size ? <span className="whitespace-nowrap text-muted"> · {t.size}</span> : null}</React.Fragment>)
    : x.tile || ''
  return { words, tile: tiles[0], grout: g }
}
/** (Dec 16) a wall or floor's things, each in its own place: how high (a wall), how it's laid (the pattern, which way,
 *  where it starts), the edge (a wall's metal or 45°; a floor's: flush, a saddle) — and what's still to decide about
 *  each, said there; what goes under the tile and its note, under the row */
type CellV = { text: string; todo?: boolean }
function cellsOf(x: Surface, left: string[]): { high: CellV; laid: CellV; edge: CellV; under: string } {
  const has = (k: string) => left.some((l) => l.startsWith(k))
  const wall = isWall(x.name)
  const l = splitLayout(x.layout)
  const laid = [laidWords(x) || l.pattern, l.start].filter(Boolean).join(' · ')
  const top = /metal edge on top/i.test(x.height || '')
  const edge = wall ? [edgeShort(x.edge) || (top ? 'Metal' : ''), top ? 'on top' : ''].filter(Boolean).join(', ') : x.edge || ''
  return {
    /* (Dec 24, Jacob: "too much wording… we have to simplify this") what's still to decide is a quiet dash here — the
       room's line says how many, the wall's window says what */
    high: wall ? (x.height ? { text: heightWordsOf(x.height) } : has('how high') ? { text: '', todo: true } : { text: '' }) : { text: '' },
    laid: laid ? (has('which way') ? { text: laid, todo: true } : { text: laid }) : has('how it') ? { text: '', todo: true } : { text: '' },
    edge: edge ? { text: edge } : wall && has('which edge') ? { text: '', todo: true } : { text: '' },
    under: [x.prep ? `Under the tile: ${x.prep}` : '', x.notes || ''].filter(Boolean).join(' · '),
  }
}
/** a room's name the way it reads — "POWDER ROOM #1" → "Powder Room #1" (a name already in mixed case stays) */
const roomCase = (n: string) => (/[a-z]/.test(n) ? n : n.toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (_, a: string, c: string) => a + c.toUpperCase()))
/** one thing in its column: its words, "To decide" in amber, a dash when there's nothing (a floor has no height) */
function Cell({ c, k, wall = true }: { c: CellV; k: string; wall?: boolean }) {
  return <span className={cn('min-w-0 break-words text-[0.8125rem] leading-snug', 'text-ink-2')} data-surface-cell={k} {...(c.todo ? { 'data-surface-left': k, title: 'To decide' } : {})}>{c.text || <span className="text-faint">{wall ? '—' : ''}</span>}</span>
}
/** (Dec 24) a floor's rooms on one white card — the same card as every window's */
const SCOPE_CARD = 'overflow-clip rounded-[1.125rem] bg-pure shadow-[0_1px_2px_rgba(35,30,20,.05),0_0_0_1px_rgba(35,30,20,.045)]'
/** a computer: each thing in its own column — the picture, the wall or floor, the tile, the grout, how high, how it's
 *  laid, the edge, (installing: where it is) the square feet */
const SURF_COLS = 'lg:grid-cols-[2.5rem_minmax(0,1.1fr)_minmax(0,1.35fr)_minmax(0,0.95fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1fr)_4rem]'
const SURF_COLS_FIELD = 'lg:grid-cols-[2.5rem_minmax(0,1.05fr)_minmax(0,1.3fr)_minmax(0,0.9fr)_minmax(0,0.95fr)_minmax(0,0.85fr)_minmax(0,0.95fr)_6.75rem_4rem]'
/** a computer: what it is and what we're doing | its tile and grout | its square feet. A phone: one under the other */
const LINE_GRID = 'lg:grid lg:grid-cols-[2.5rem_minmax(0,1.35fr)_minmax(0,1fr)_4.5rem] lg:items-center lg:gap-x-5 lg:min-h-[3.75rem]'
/** installing: the same, with where it is (its bar and the word, from the daily updates) before the square feet — the
 *  same width on every line, so they line up down the room */
const LINE_GRID_FIELD = 'lg:grid lg:grid-cols-[2.5rem_minmax(0,1.5fr)_minmax(0,1fr)_8.25rem_4.5rem] lg:items-center lg:gap-x-5'

/** one room: its band (tap it to open or close its walls and floors; ↗ opens the room — its daily log and photos), then
 *  each wall and floor in plain words, with its tile's picture. Installing: where each one is — it comes from the daily
 *  updates (a small bar, and Done, Tiled or the %), nothing to tick here. Its notes (a niche, a saddle) under them. */
function ScopeRoom({ job, room, view, inField, canEdit, first, ticking, onTicking, adding, onAdding, open, onToggle, only }: {
  job: Job; room: Room; view: RoomView; inField: boolean; canEdit: boolean; first: boolean
  /** a search: only the walls and floors it found */ only?: (surface: string) => boolean
  /** its walls and floors being ticked (from its ···) */ ticking: boolean; onTicking: (o: boolean) => void
  /** a note being added (from its ···) */ adding: boolean; onAdding: (o: boolean) => void
  /** its walls and floors shown — tap the room's line to open or close it */ open: boolean; onToggle: () => void
}) {
  const s = useStore()
  const w = roomWord(view)
  /* (Dec 2) where it's up to, from the daily updates — the crew says it there, nobody ticks it here. A wall or floor left
     for later (from its window) doesn't hold the room up */
  const later = room.surfaces.filter((x) => takesTile(x.name) && x.later && !isGrouted(x))
  const counted = room.surfaces.filter((x) => !(x.later && !isGrouted(x)))
  const wt = counted.reduce((n, x) => n + (x.sf || 10), 0)
  const pctNow = wt ? Math.round((counted.reduce((n, x) => n + ((x.sf || 10) * surfacePct(x)) / 100, 0) / wt) * 100) : 0
  /* a problem says itself (red, amber) instead of how far it is; not on site yet: Ready, or what's to come */
  const problem = w.text && /bad-|warn-/.test(w.cls) ? w : null
  const laterWord = later.length ? `${later.length} for later` : ''
  const showProgress = inField && !problem && (pctNow > 0 || !!laterWord)
  /* (Dec 24, Jacob: "too much wording") a real problem says itself (red); what's left to decide is its count */
  const said = problem && /bad-/.test(problem.cls) ? problem : null
  /* (Dec 7) what this room doesn't say yet — on its line, so it shows closed too */
  const qn = ['punch', 'closeout', 'complete'].includes(job.stage) || s.role === 'client' ? 0 : roomQuestions(job.id, room).length + askedOf(s, job.id, room.name).length
  return (
    <div data-room={room.name} data-room-state={view.state} data-room-open={open ? '' : undefined} className={cn('scroll-mt-[calc(var(--scope-bar,0px)+0.5rem)]', !first && 'border-t border-line-2')}>
      {/* the room's line: its name in capitals and its short note — then how far it is (a small bar and the word) and its
          square feet. Tap it to open (or close) its walls and floors; ↗ opens the room itself */}
      <div className={cn('flex min-h-[3.25rem] min-w-0 items-center pr-3 transition-colors max-sm:pr-2', open ? 'sticky top-0 z-[5] bg-pure md:top-[var(--scope-bar,0px)]' : 'hover:bg-[#faf9f7]')} data-room-band>
        <button type="button" onClick={onToggle} aria-expanded={open} data-room-head className={cn(ROOM_BAND, 'group flex-1 gap-3 py-2 pl-4 pr-2 text-left max-sm:flex-wrap max-sm:gap-x-2 max-sm:gap-y-0.5 max-sm:pl-3')}>
          <ChevronRight className={cn('h-4 w-4 shrink-0 text-[#8a8f98] transition-transform group-hover:text-brand-700', open && 'rotate-90')} aria-hidden />
          {/* a phone: the name and its note wrap rather than end in "…" */}
          <span className="min-w-0 flex-1 truncate text-[0.9375rem] max-sm:whitespace-normal max-sm:leading-snug"><b className="font-semibold text-ink group-hover:text-brand-700">{roomCase(room.name)}</b>{room.note && <span className="text-muted" data-room-cover> · {room.note}</span>}</span>
          {/* installing: how far it is — the same small bar as everywhere, and Done or the % (a phone: on its own line under
              the name) */}
          {showProgress && (
            <span className="flex shrink-0 items-center gap-2.5 max-sm:order-last max-sm:w-full max-sm:pl-6" data-room-why={pctNow >= 100 ? 'Done' : `${pctNow}%`} data-room-progress={pctNow}>
              {laterWord && <span className="text-[0.8125rem] text-muted" data-room-later>{laterWord}</span>}
              {pctNow > 0 && <><ProgBar pct={pctNow} className="w-14" /><span className={cn(PROG_WORD, 'w-[2.75rem]')}>{pctNow >= 100 ? 'Done' : `${pctNow}%`}</span></>}
            </span>
          )}
          {/* a problem, or (not on site yet) where it stands — whole, never cut short */}
          {!showProgress && said && <span data-room-why className={cn('min-w-0 max-w-[45%] text-right text-[0.8125rem] leading-snug max-sm:order-last max-sm:w-full max-sm:max-w-none max-sm:pl-6 max-sm:text-left', said.cls)} title={view.chips.map((c) => c.text).join(' · ')}>{said.text}</span>}
          {qn > 0 && <span className="shrink-0 text-[0.8125rem] font-semibold text-warn-700 max-sm:order-last max-sm:pl-6" data-room-questions={qn}>{qn} to decide</span>}
          {/* the same columns as its lines under it (a computer): how far it is over theirs, its square feet over theirs */}
          <span className="w-[4.5rem] shrink-0 text-right text-[0.875rem] tnum text-ink-2 max-sm:hidden lg:ml-2">{view.sf > 0 ? `${view.sf.toLocaleString('en-US')} SF` : ''}</span>
        </button>
        {canEdit
          ? <RoomMenu jobId={job.id} room={room} onOpen={() => s.open({ t: 'room', jobId: job.id, room: room.name })} onLines={() => onTicking(true)} onDetail={() => onAdding(true)} />
          : (
            <Menu align="end" width={240} trigger={<button type="button" aria-label={`More for ${room.name}`} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-faint transition hover:bg-wash hover:text-ink" data-room-menu={room.name}><MoreHorizontal className="h-4 w-4" /></button>}>
              <MenuItem icon={<ArrowUpRight className="h-4 w-4" />} onSelect={() => s.open({ t: 'room', jobId: job.id, room: room.name })} data-room-open-window>Open the room</MenuItem>
            </Menu>
          )}
      </div>
      {/* (Dec 16, Jacob: "display it very nicely across the screen with sections for each thing, not within, like,
          underneath") the room opened: how it finishes, each in its own place under its name; then its walls and floors
          — a computer: each thing in its own column (the tile, the grout, how high, how it's laid, the edge, the square
          feet) under the columns' names; a phone: each thing on its own line with its name. What's still to decide is in
          its own place, in amber. Its details (1 niche, a saddle) under them. Tap a wall or floor to change it */}
      {open && (
      <div data-room-body>
        {!only && <RoomFinishLine jobId={job.id} room={room} canEdit={canEdit} />}
        {room.surfaces.filter((x) => !only || only(x.name)).map((x) => {
          const takes = takesTile(x.name)
          const wall = isWall(x.name)
          const walls = wall && x.walls ? x.walls.replace(/^The /, '') : ''
          const { words, tile, grout } = tileWordsOf(job.id, x)
          const stopped = ['blocked', 'waitmat', 'hold'].includes(x.state)
          const sf = x.sf ? `${x.sf.toLocaleString('en-US')} SF` : ''
          /* where it is: Done, Tiled, 40%, Later — nothing before it starts */
          const word = inField && !stopped ? lineWord(x, takes) : ''
          const openLine = () => s.open({ t: 'surface', jobId: job.id, room: room.name, surface: x.name })
          const left = qn ? surfaceLeft(job.id, x) : []
          const c = cellsOf(x, left)
          const tileWords = words || (takes ? <span className="text-muted" data-surface-notile-word>Not picked</span> : <span className="text-faint">Not tiled</span>)
          const groutWords = grout ? `${GROUTS[grout]?.name || grout}${x.joint ? ` · ${x.joint}` : ''}` : ''
          const status = stopped && inField ? <span className="text-[0.8125rem] font-medium text-bad-600" data-surface-status>Stopped</span> : word ? <>{word !== 'Later' && <ProgBar pct={surfacePct(x)} className="w-12" />}<span className={cn(PROG_WORD, 'w-[2.75rem]', word === 'Later' && 'font-normal text-muted')}>{word}</span></> : null
          /* a phone: each thing on its own line, with its name — only what it has (or still has to decide) */
          const phoneRows: [string, React.ReactNode, boolean?][] = [
            ['Tile', tileWords],
            ['Grout', groutWords],
            ['How high', c.high.text],
            ['Laid', c.laid.text],
            ['Edge', c.edge.text],
            ['Under it', x.prep || ''],
            ['Note', x.notes || ''],
          ]
          /* what goes with its tile, in one gray line: the grout, how high, how it's laid, the edge, what's under it */
          const bits: React.ReactNode[] = [
            grout ? <span key="g" className="inline-flex items-center gap-1" data-surface-grout><GroutDot grout={grout} size={9} />{groutWords}</span> : null,
            c.high.text ? <span key="h" data-surface-cell="high">{c.high.text}</span> : null,
            c.laid.text ? <span key="l" data-surface-cell="laid">{c.laid.text}</span> : null,
            c.edge.text ? <span key="e" data-surface-cell="edge">{c.edge.text}</span> : null,
          ].filter(Boolean)
          const todo = [c.high.todo && 'how high', c.laid.todo && 'how it’s laid', c.edge.todo && 'the edge'].filter(Boolean) as string[]
          const detail = (bits.length > 0 || todo.length > 0 || c.under) && (
            <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.8125rem] leading-snug text-muted" data-surface-details>
              {bits.map((b, k) => <React.Fragment key={k}>{k > 0 && <span className="text-faint" aria-hidden>·</span>}{b}</React.Fragment>)}
              {/* (Dec 24, Jacob: "too much wording") what's left to decide: a small amber dot (its words when pointed at) —
                  the room's line says how many */}
              {todo.length > 0 && <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-warn-500" title={`To decide: ${todo.join(', ')}`} aria-label={`To decide: ${todo.join(', ')}`} data-surface-left={todo.join(',')} />}
              {c.under && <span className="basis-full" data-surface-under>{c.under}</span>}
            </span>
          )
          return (
            <div key={x.name} role="button" tabIndex={0} onClick={openLine} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) openLine() }} data-surface-line={x.name}
              className="w-full min-w-0 cursor-pointer border-t border-line-2 py-3 pl-4 pr-3 text-left transition row-hover max-sm:pl-3">
              <div className="flex min-w-0 items-start gap-3">
                {tile ? <TileImg tile={tile} size={44} radius={8} />
                  : takes ? <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#cfc8bc] bg-wash text-[0.625rem] font-semibold leading-tight text-muted" data-surface-notile>No tile</span>
                    : <span className="h-11 w-11 shrink-0 rounded-lg bg-wash-2" />}
                <span className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,0.8fr)_minmax(0,2fr)] lg:gap-x-6">
                  <span className="block min-w-0 break-words text-[0.9375rem] font-semibold leading-snug text-ink" data-surface-name>{x.name}{walls && <span className="block text-[0.8125rem] font-normal text-muted" data-surface-where>{walls}</span>}</span>
                  <span className="mt-0.5 block min-w-0 lg:mt-0">
                    <span className="block break-words text-[0.875rem] leading-snug text-ink-2" data-surface-tile>{tileWords}</span>
                    {detail}
                  </span>
                </span>
                {inField && <span className="flex min-h-6 shrink-0 items-center justify-end gap-2 max-sm:hidden" data-line-status={stopped ? 'Stopped' : word}>{status}</span>}
                {/* its square feet — a phone: where it is instead, when the crew is on it */}
                <span className="w-[4.5rem] shrink-0 text-right text-[0.875rem] tnum text-ink-2" data-surface-sf data-surface-right>
                  {stopped && inField ? <><span className="font-medium text-bad-600 sm:hidden">Stopped</span><span className="max-sm:hidden">{sf}</span></>
                    : word ? <><span className={cn('sm:hidden', word === 'Later' ? 'text-muted' : 'font-medium')}>{word}</span><span className="max-sm:hidden">{sf}</span></>
                      : sf}
                </span>
              </div>
            </div>
          )
        })}
        {!room.surfaces.length && <div className="border-t border-line-2 px-5 py-3 text-[0.875rem] text-muted first:border-t-0 max-sm:px-3" data-room-empty>No tile installation</div>}
        {/* (Dec 8) what's asked of someone outside about this room, still waiting on the answer */}
        {!only && <AskedLines jobId={job.id} room={room.name} />}
        <RoomNotes job={job} room={room} canEdit={canEdit} adding={adding} onAdding={onAdding} />
      </div>
      )}
      {/* whoever builds the scope: tick the walls and floors this room has (from its ···) */}
      {canEdit && ticking && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line-2 px-5 py-1.5 max-sm:px-3" data-add-row>
          <RoomLines jobId={job.id} room={room} bare open onOpenChange={onTicking} />
        </div>
      )}
    </div>
  )
}

/** a room's notes — what isn't a wall or floor (1 niche, a saddle, "cut the border on site"): the estimate's extras,
 *  or what someone wrote. What its walls and floors already say isn't said again. Tap one to change it (emptied:
 *  gone); "A detail" (the room's ···) adds one. */
function RoomNotes({ job, room, canEdit, adding, onAdding }: { job: Job; room: Room; canEdit: boolean; adding: boolean; onAdding: (o: boolean) => void }) {
  const s = useStore()
  /* the room's whole list (what the print uses) — the notes are the lines its walls and floors don't already say */
  const { lines: all } = detailsOf(s, job.id, room)
  /* what they say now, and how it was said before (a list written then still has those words) */
  const said = new Set([...surfaceDetailLines(room), ...surfaceDetailLines(room, { raw: true })].map((l) => l.toLowerCase()))
  const at = all.map((l, i) => (said.has(l.toLowerCase()) ? -1 : i)).filter((i) => i >= 0)
  const [editing, setEditing] = React.useState<number | null>(null)
  const [text, setText] = React.useState('')
  if (!at.length && !adding) return null
  const save = (k: number | null, v: string) => {
    const next = [...all]
    const t = v.trim()
    if (k == null) { if (t) next.push(t) } else if (t) next[at[k]] = t
    else next.splice(at[k], 1)
    if (JSON.stringify(next) !== JSON.stringify(all)) setRoomDetails(job.id, room.name, next)
    setEditing(null)
    setText('')
    if (k == null) onAdding(false)
  }
  const box = (k: number | null) => (
    <input
      autoFocus
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => { if (e.key === 'Enter') save(k, text); if (e.key === 'Escape') { setEditing(null); setText(''); if (k == null) onAdding(false) } }}
      onBlur={() => save(k, text)}
      placeholder={k == null ? 'A note · e.g. 1 niche, saddle · white quartz' : 'Leave it empty to delete it'}
      aria-label={k == null ? `A note for ${room.name}` : `Change the note`}
      data-room-detail-input
      className="my-0.5 h-8 w-full min-w-0 rounded-lg border border-brand-300 bg-white px-2.5 text-[0.875rem] text-ink outline-none ring-2 ring-brand-100"
    />
  )
  /* (Dec 16) its own section, its name on the left — one detail a line */
  return (
    <div data-room-details={room.name} className="flex min-w-0 gap-2.5 border-t border-line-2 px-5 py-2 first:border-t-0 max-sm:px-3 lg:gap-4 lg:pl-[4.75rem]">
      <span className="w-[4.25rem] shrink-0 pt-[0.1875rem] text-[0.75rem] text-muted">Details</span>
      <ul className="m-0 flex min-w-0 flex-1 list-none flex-col p-0">
        {at.map((i, k) => <li key={i} className="min-w-0">{editing === k ? box(k) : (
          <button type="button" disabled={!canEdit} onClick={() => { setEditing(k); setText(all[i]) }} title={canEdit ? 'Tap to change' : undefined} data-room-detail className="flex w-full min-w-0 py-0.5 text-left text-[0.875rem] leading-5 text-ink-2 enabled:hover:text-brand-700">
            <span className="min-w-0 break-words">{all[i]}</span>
          </button>
        )}</li>)}
        {adding && <li className="min-w-0">{box(null)}</li>}
      </ul>
    </div>
  )
}

/** change orders on the job — what changed from the contract, and where each one is (the amounts are in Billing).
 *  Nothing shows when there are none. */
function ChangeOrders({ job }: { job: Job }) {
  const s = useStore()
  const money = !['site', 'crew', 'client'].includes(s.role)
  const list = s.money.filter((m) => m.jobId === job.id && m.kind === 'change')
  if (!list.length) return null
  return (
    <div data-changes className="mt-4 overflow-hidden rounded-[0.875rem] border border-line bg-white">
      <header className="flex items-baseline gap-2 px-5 pb-2.5 pt-3.5 max-sm:px-3">
        <h4 className="text-[0.9375rem] font-semibold text-ink">Change orders</h4>
        <span className="text-[0.8125rem] font-medium tnum text-faint">{list.length}</span>
      </header>
      {list.map((m) => {
        const words = m.state === 'paid' ? { t: 'Paid', c: 'text-[#2c8a5b]' } : m.step < 0 ? { t: 'Waiting for the client’s OK', c: 'text-warn-700' } : m.step >= 1 ? { t: 'Billed', c: 'text-ink-2' } : { t: 'Approved', c: 'text-[#2c8a5b]' }
        const where = m.meta ? [m.meta.room, m.meta.surface].filter(Boolean).join(' · ') : ''
        return (
          <button key={m.id} data-change={m.id} onClick={() => (money ? s.open({ t: 'money', id: m.id }) : undefined)} disabled={!money} title={[m.ref, where, m.meta?.from && m.meta?.to ? `${m.meta.from} → ${m.meta.to}` : ''].filter(Boolean).join(' · ') || undefined} className="flex w-full min-w-0 items-center gap-4 border-t border-line-2 px-5 py-2.5 text-left transition enabled:row-hover max-sm:px-3">
            <span className="min-w-0 flex-1 break-words text-[0.875rem] text-ink">{m.title}</span>
            <span className={cn('shrink-0 text-[0.8125rem]', words.c)}>{words.t}</span>
          </button>
        )
      })}
    </div>
  )
}

/* ---------------- People: everyone on the job, to reach out to ---------------- */
type Reachable = { phone?: string; email?: string; more?: Reach[] }
const telHref = (v: string) => `tel:${v.replace(/ext.*$/i, '').replace(/[^\d+]/g, '')}`
const smsHref = (v: string) => `sms:${v.replace(/ext.*$/i, '').replace(/[^\d+]/g, '')}`
/** the round buttons on the right: call, text, email — each only when there's a number or an address */
function ReachButtons({ r, who, onMessage }: { r: Reachable; who: string; onMessage?: () => void }) {
  const phone = r.phone || r.more?.find((x) => x.kind === 'phone' && x.value)?.value
  const email = r.email || r.more?.find((x) => x.kind === 'email' && x.value)?.value
  const btn = 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-brand-50 hover:text-brand-700 [&_svg]:h-4 [&_svg]:w-4'
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {onMessage && <button onClick={onMessage} aria-label={`Message ${who}`} title="Message on this project" className={btn}><MessageCircle /></button>}
      {phone && <a href={telHref(phone)} aria-label={`Call ${who}`} title={`Call ${phone}`} className={btn}><Phone /></a>}
      {phone && <a href={smsHref(phone)} aria-label={`Text ${who}`} title={`Text ${phone}`} className={cn(btn, 'max-sm:hidden')}><MessageSquareText /></a>}
      {email && <a href={`mailto:${email}`} aria-label={`Email ${who}`} title={`Email ${email}`} className={btn}><Mail /></a>}
    </span>
  )
}
/** a person on the job — the same kind of line as every list in the app: their circle and name · what they are · what
 *  they have on this job · the buttons to reach them (call, text, email — the number and the address show when you
 *  point at them), each in its own column, lined up top to bottom. On a phone what they are goes under the name. */
const PEOPLE_COLS = { '--list': 'minmax(0,1.2fr) minmax(0,0.8fr) minmax(0,1.5fr) 9.25rem' } as React.CSSProperties
const PERSON_ROW = 'flex min-h-[3.25rem] min-w-0 items-center gap-3 border-t border-line-2 px-5 py-2 max-sm:px-3 md:grid md:gap-x-6'
function Contact({ initials, who, name, role, r, sub, onName, onMessage, tone, noReach, menu, mark }: { initials?: string; who?: PersonKey; name: string; role: string; r: Reachable; sub?: React.ReactNode; onName?: () => void; onMessage?: () => void; tone?: string; /** you: nothing to reach yourself with */ noReach?: boolean; /** its ···: change it, take it off */ menu?: React.ReactNode; mark?: string }) {
  return (
    <div data-person={role} data-subrow className={PERSON_ROW} {...(mark ? { [mark]: '' } : {})}>
      <span className="flex min-w-0 flex-1 items-center gap-3">
        {who ? <Avatar who={who} size={30} /> : <span className={cn('inline-flex h-[1.875rem] w-[1.875rem] shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-semibold', tone || 'bg-wash-3 text-[#4a5361]')}>{initials}</span>}
        <span className="min-w-0 leading-snug">
          {onName ? <button onClick={onName} className="block max-w-full break-words text-left text-[0.9375rem] text-ink hover:text-brand-700">{name}</button> : <span className="block max-w-full break-words text-[0.9375rem] text-ink">{name}</span>}
          {/* a phone: what they are, and what they have on this job, under the name — whole */}
          <span className="block min-w-0 break-words text-[0.8125rem] text-muted md:hidden">{role}{sub && <><span className="text-faint"> · </span>{sub}</>}</span>
        </span>
      </span>
      <span className="min-w-0 break-words text-[0.875rem] text-muted max-md:hidden" data-person-role>{role}</span>
      <span className="flex min-w-0 text-[0.875rem] text-ink-2 max-md:hidden [&>*]:min-w-0 [&>*]:break-words" data-person-on>{sub || <span className="text-faint"></span>}</span>
      <span className="flex shrink-0 items-center justify-end gap-1">{!noReach && <ReachButtons r={r} who={name} onMessage={onMessage} />}{menu}</span>
    </div>
  )
}
const MORE_BTN = 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-faint transition hover:bg-wash hover:text-ink'
/** the designer on this job, picked right on its line: from Designers, none, or a new one typed in */
/** (Dec 24) the job's tile store, picked right on its line: from the stores, or a new one typed in */
export function StorePick({ job, trigger }: { job: Job; trigger: React.ReactNode }) {
  const s = useStore()
  const active = s.suppliers.filter((x) => !s.inactive.includes('supplier:' + x.name))
  const stores = Array.from(new Set([...active.filter((x) => sellsTile(x)), ...active.filter((x) => !sellsTile(x))].map((x) => x.name)))
  const set = (name: string) => {
    const n = name.trim()
    if (!n) return
    s.commit((st) => {
      const x = st.jobs[job.id]
      if (!x) return
      x.tileStore = n
      addHist(st, job.id, { who: meOf(st.role), kind: 'material', title: `Tile from ${n}` })
    }, `Tile from ${n}`)
  }
  return (
    <SearchSelect label="Tile store" value="" trigger={trigger} width={320} search options={stores.map((v) => ({ key: v, label: v }))} onChange={set}
      searchPlaceholder="Type a store" onCreate={set} createLabel={(t) => `Use “${t}”`} addLabel="Add a new tile store" />
  )
}

export function DesignerPick({ job, trigger }: { job: Job; trigger: React.ReactNode }) {
  const s = useStore()
  const cur = designerOf(s.designers, job)
  return (
    <SearchSelect label="Designer" value={cur?.id || ''} trigger={trigger} width={340} search emptyLabel="No designer"
      options={s.designers.map((d) => ({ key: d.id, label: d.name, hint: d.contact && d.contact !== d.name ? d.contact : undefined }))}
      onChange={(id) => setJobDesigner(job.id, id || NO_DESIGNER)}
      onCreate={(t) => t.trim() && setJobDesigner(job.id, addDesignerNamed(t))} createLabel={(t) => `Add “${t}” as a new designer`} addLabel="Add a new designer" />
  )
}
/** the installer's PO, under his name — where it is, what it comes to against our estimate (for whoever sees money),
 *  his days; tap it to open the PO, or send one when there's none yet */
function InstallerPO({ job }: { job: Job }) {
  const s = useStore()
  const ipo = [...s.ipos].reverse().find((p) => p.jobId === job.id && !p.extra)
  const money = !['site', 'crew', 'client'].includes(s.role)
  const b = s.bookings.find((x) => x.jobId === job.id && x.label !== 'Return visit')
  /* on the job without a PO (his PO steps marked "no PO") — said plainly */
  if (!ipo && s.stepRecs[job.id]?.installer?.done) return <button onClick={() => s.open({ t: 'installerwin', jobId: job.id })} data-installer-po="none" className="text-left text-muted hover:text-brand-700">No PO</button>
  if (!ipo) return <button onClick={() => s.open({ t: 'installerwin', jobId: job.id })} data-installer-po="none" className="text-left font-medium text-warn-700 hover:underline">No PO yet · send it</button>
  const r = poRatio(s, ipo)
  const word = ipo.status === 'Accepted' ? 'accepted' : ipo.status === 'Sent' ? 'waiting for his yes' : ipo.status === 'Rejected' ? 'turned down' : 'not sent'
  return (
    <button onClick={() => s.open({ t: 'ipo', id: ipo.id })} data-installer-po={ipo.id} title={[money && r.total && r.sold ? `${r.pct}% of our estimate` : '', b ? `${labelFromIso(b.start)} – ${labelFromIso(b.end)}` : ''].filter(Boolean).join(' · ') || undefined} className="max-w-full break-words text-left text-ink-2 hover:text-brand-700">
      PO {ipo.id} · {word}{money && r.total ? <> · <span className={r.over ? 'font-semibold text-bad-600' : ''}>{fmtMoney(r.total)}</span></> : null}
    </button>
  )
}
const initialsOf = (n: string) => n.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
function PeoplePart({ job, open, onStep }: { job: Job; open: (v: BoardView) => void; onStep?: (k: string) => void }) {
  const s = useStore()
  const me = meOf(s.role)
  const client = s.clients[job.clientId]
  const designer = designerOf(s.designers, job)
  const crew = installerOf(s, job) || (job.crew as PersonKey | undefined)
  const ipo = [...s.ipos].reverse().find((p) => p.jobId === job.id && !p.extra)
  const b = s.bookings.find((x) => x.jobId === job.id)
  const start = job.dates?.start || (b ? labelFromIso(b.start) : s.prep[job.id]?.targetISO ? labelFromIso(s.prep[job.id]!.targetISO!) : undefined)
  const finish = job.dates?.finish || (b ? labelFromIso(b.end) : undefined)
  const next = s.events.filter((e) => e.jobId === job.id && e.date >= TODAY).sort((a, b2) => (a.date + a.start).localeCompare(b2.date + b2.start))[0]
  /* the stores on the job: who sends the tile, who our materials come from */
  /* (Dec 24) the job's tile store first — it was on top of the project; picked right here when there's none yet */
  const picked = tileStoreOf(s, job.id)
  const storeNames = Array.from(new Set([...(picked ? [picked] : []), ...Object.values(s.tiles[job.id] || {}).map((t) => t.supplier).filter(Boolean) as string[], ...s.pos.filter((p) => p.jobId === job.id).map((p) => p.supplier)]))
  /* (Dec 9, 23:13) "Infinity Tiles" on the tile and "Infinity" on Suppliers: the same store */
  const stores = storeNames.map((n) => ({ name: n, info: supplierNamed(s.suppliers, n) }))
  /* ours: whoever has something open on this job — what it is, so you know why you'd call */
  const steps = stepsFor(s, job).filter((v) => v.state === 'now' || v.state === 'bad' || v.state === 'wait')
  const tasks = s.tasks.filter((t) => t.jobId === job.id && t.state !== 'done' && !t.step)
  const ours = Array.from(new Set([...steps.map((v) => v.owner), ...tasks.map((t) => t.owner)])).filter((p) => p && PEOPLE[p] && p !== crew)
  const memberOf = (p: PersonKey) => s.team.find((m) => m.key === p)
  const crewReach = crew ? { phone: crewInfo[crew]?.phone || memberOf(crew)?.phone, email: crewInfo[crew]?.email || memberOf(crew)?.email, more: crewInfo[crew]?.more || memberOf(crew)?.more } : {}
  const chat = () => open({ t: 'chat' })
  /* whoever isn't the client or the crew can add who to call on this job */
  const canContacts = !['client', 'crew'].includes(s.role)
  /* how many are on it: the client, their people, the job's own, the designer, the installer, the stores, ours */
  const peopleN = 1 + (client?.contacts || []).filter((c) => !onlyClientsOwn(c, client)).length + (job.contacts || []).length + (designer ? 1 : 0) + (crew ? 1 : 0) + stores.length + ours.length
  return (
    <section data-detail="people" className="px-5 pb-8 pt-4 max-sm:px-3">
      {/* (Dec 25) the same bar as every tab's: how many, and the one main button — someone to call on this job (the
          homeowner, the designer, the super) */}
      <PaperBar mark="data-people-bar" lead={<BarSum n={peopleN} one="person" many="people" />}>
        {canContacts && <Button variant="primary" className={BAR_MAIN} icon={<Plus />} onClick={() => s.open({ t: 'jobcontact', jobId: job.id })} data-person="add" data-add-job-contact>Add a person</Button>}
      </PaperBar>
      {/* one list: the client and their people, the designer, the installer, the stores, then ours — what each one is
          says it, no headings between them. Its columns lined up, the way every list is */}
      <div className="overflow-clip rounded-[0.875rem] border border-line bg-white" data-contacts>
        <div data-even-list style={PEOPLE_COLS}>
        <div className={cn(HEAD_ROW, 'sticky top-0 z-[5] px-5 md:grid md:gap-x-6 max-md:hidden')} data-list-head data-subrow><span>Name</span><span>Role</span><span>On this job</span><span /></div>
        <Contact initials={initialsOf(job.client)} tone="bg-[#e3ece6] text-[#2c4a3e]" name={job.client} role="Client" r={{ phone: client?.phone, email: client?.email, more: client?.more }} onName={() => s.open({ t: 'customer', id: job.clientId })} />
        {/* the client's people — each one can be changed or taken off (···); a nameless one that only repeats the
            client's own phone and email isn't a person, so it isn't here */}
        {(client?.contacts || []).map((c, i) => ({ c, i })).filter(({ c }) => !onlyClientsOwn(c, client)).map(({ c, i }) => (
          <Contact key={'cc' + i} mark="data-client-person" initials={initialsOf(c.name || c.role || 'C')} name={c.name || c.role || 'Contact'} role={c.name ? c.role || 'Contact' : 'Contact'} r={c} onName={canContacts ? () => s.open({ t: 'contact', clientId: job.clientId, index: i }) : undefined}
            menu={canContacts ? (
              <Menu align="end" width={260} trigger={<button aria-label={`More for ${c.name || c.role}`} className={MORE_BTN} data-client-person-more><MoreHorizontal className="h-4 w-4" /></button>}>
                <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => s.open({ t: 'contact', clientId: job.clientId, index: i })}>Change</MenuItem>
                <MenuSep />
                <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete(`Delete ${c.name || c.role || 'this person'}?`, () => removeClientContact(job.clientId, i), `From ${job.client}’s people`)} data-client-person-remove>Delete</MenuItem>
              </Menu>
            ) : undefined} />
        ))}
        {/* this job's own people — the homeowner, the designer, the super (a client like NJ Private Customer is many
            homeowners) — tap a name to change it */}
        {(job.contacts || []).map((c, i) => (
          <Contact key={'jc' + i} mark="data-job-person" initials={initialsOf(c.name)} tone="bg-[#e6eef8] text-[#1f4f8f]" name={c.name} role={c.role || 'On this job'} r={{ phone: c.phone, email: c.email }} onName={canContacts ? () => s.open({ t: 'jobcontact', jobId: job.id, index: i }) : undefined}
            menu={canContacts ? (
              <Menu align="end" width={220} trigger={<button aria-label={`More for ${c.name}`} className={MORE_BTN} data-job-person-more><MoreHorizontal className="h-4 w-4" /></button>}>
                <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => s.open({ t: 'jobcontact', jobId: job.id, index: i })}>Change</MenuItem>
                <MenuSep />
                <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete(`Remove ${c.name} from this job?`, () => removeJobContact(job.id, i), job.name, 'Remove')} data-job-person-remove>Remove from this job</MenuItem>
              </Menu>
            ) : undefined} />
        ))}
        {designer
          ? <Contact mark="data-job-designer" initials={initialsOf(designer.name)} tone="bg-[#efe6f6] text-[#5b2f86]" name={designer.name} role="Designer" r={designer} sub={designer.contact && !/^designer$/i.test(designer.contact) && designer.contact !== designer.name ? designer.contact : undefined} onName={() => s.open({ t: 'designer', id: designer.id })}
              menu={canContacts ? <DesignerPick job={job} trigger={<button aria-label="Change the designer" title="Change the designer" className={MORE_BTN} data-designer-change><Pencil className="h-4 w-4" /></button>} /> : undefined} />
          : canContacts && (
            /* no designer on it: picked right here, like the installer */
            <div data-person="Designer" data-job-designer="none" data-subrow className={PERSON_ROW}>
              <span className="flex min-w-0 flex-1 items-center gap-3"><span className="inline-flex h-[1.875rem] w-[1.875rem] shrink-0 items-center justify-center rounded-full border border-dashed border-[#d1cbc0] text-faint"><Palette className="h-3.5 w-3.5" /></span><span className="truncate text-[0.9375rem] text-muted">No designer<span className="md:hidden"> yet</span></span></span>
              <span className="text-[0.875rem] text-muted max-md:hidden">Designer</span>
              <span className="max-md:hidden"><DesignerPick job={job} trigger={<button className={cn(LINK, '-ml-1.5 text-[0.875rem]')} data-designer-pick>Pick the designer</button>} /></span>
              <span className="flex justify-end md:hidden"><DesignerPick job={job} trigger={<button className={LINK} data-designer-pick>Pick</button>} /></span>
            </div>
          )}
        {crew
          ? <Contact who={crew} name={PEOPLE[crew]?.name || crew} role="Installer" r={crewReach} sub={<InstallerPO job={job} />} onName={() => s.open({ t: 'installerwin', jobId: job.id })} />
          : (
            <div data-person="Installer" data-subrow className={PERSON_ROW}>
              <span className="flex min-w-0 flex-1 items-center gap-3"><span className="inline-flex h-[1.875rem] w-[1.875rem] shrink-0 items-center justify-center rounded-full border border-dashed border-[#d1cbc0] text-faint"><HardHat className="h-3.5 w-3.5" /></span><span className="truncate text-[0.9375rem] text-muted">Not picked yet<span className="md:hidden"> · installer</span></span></span>
              <span className="text-[0.875rem] text-muted max-md:hidden">Installer</span>
              <span className="max-md:hidden"><button onClick={() => s.open({ t: 'installerwin', jobId: job.id })} className={cn(LINK, '-ml-1.5 text-[0.875rem]')}>Pick the installer</button></span>
              <span className="flex justify-end md:hidden"><button onClick={() => s.open({ t: 'installerwin', jobId: job.id })} className={LINK}>Pick</button></span>
            </div>
          )}
        {!picked && canContacts && (
          <div data-person="Tile store" data-job-store="none" data-subrow className={PERSON_ROW}>
            <span className="flex min-w-0 flex-1 items-center gap-3"><span className="inline-flex h-[1.875rem] w-[1.875rem] shrink-0 items-center justify-center rounded-full border border-dashed border-[#d1cbc0] text-faint"><Package className="h-3.5 w-3.5" /></span><span className="truncate text-[0.9375rem] text-muted">No tile store<span className="md:hidden"> yet</span></span></span>
            <span className="text-[0.875rem] text-muted max-md:hidden">Tile store</span>
            <span className="max-md:hidden"><StorePick job={job} trigger={<button className={cn(LINK, '-ml-1.5 text-[0.875rem]')} data-store-pick>Pick the tile store</button>} /></span>
            <span className="flex justify-end md:hidden"><StorePick job={job} trigger={<button className={LINK} data-store-pick>Pick</button>} /></span>
          </div>
        )}
        {stores.map((x) => <Contact key={x.name} mark={x.name === picked ? 'data-job-store' : undefined} initials={initialsOf(x.name)} tone="bg-[#f6ecdc] text-[#7a4a0c]" name={x.name} role={x.name === picked ? 'Tile store' : 'Supplier'} r={x.info || {}} sub={x.info?.supplies}
          menu={x.name === picked && canContacts ? <StorePick job={job} trigger={<button aria-label="Change the tile store" title="Change the tile store" className={MORE_BTN} data-store-change><Pencil className="h-4 w-4" /></button>} /> : undefined} />)}
        {ours.map((p) => {
          const mine = steps.filter((v) => v.owner === p)
          const theirs = tasks.filter((t) => t.owner === p)
          const what = [...mine.map((v) => todoOf(v)), ...theirs.map((t) => t.title)]
          const m = memberOf(p)
          return (
            <Contact
              key={p}
              who={p}
              name={p === me ? 'You' : PEOPLE[p]?.name || p}
              role={PEOPLE[p]?.roleLabel || 'Team'}
              r={{ phone: m?.phone, email: m?.email, more: m?.more }}
              sub={what.length ? <button onClick={() => (mine[0] ? onStep?.(mine[0].key) : theirs[0] && s.open({ t: 'task', id: theirs[0].id }))} title={what.join(' · ')} className="max-w-full truncate text-left hover:text-brand-700">{what.length} open</button> : undefined}
              onMessage={p !== me ? chat : undefined}
              noReach={p === me}
            />
          )
        })}
        </div>
      </div>
    </section>
  )
}

/* ---------------- Documents ---------------- */
function DocsPart({ job, open, onStep }: { job: Job; open: (v: BoardView) => void; onStep?: (k: string) => void }) {
  const s = useStore()
  const save = useSaveStatus()
  const files = s.files.filter((f) => f.jobId === job.id)
  const sample = save.mode === 'sample' && save.where !== 'cloud' ? filesFor(job.id).filter((d) => d.current) : []
  const add = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState(false)
  const upload = async (list: File[]) => {
    if (!list.length) return
    setBusy(true)
    /* (loaded when it's needed: the papers' reading isn't part of opening a project) */
    const { kindOfPaper, fileInto, addPapers } = await import('../papers')
    const photos = list.filter((f) => f.type.startsWith('image/') && !kindOfPaper(f.name))
    const other = list.filter((f) => !photos.includes(f))
    if (photos.length) await keepFiles(job.id, photos, 'photo')
    /* (Dec 7) each paper as what its name says — the same as on Set up projects: an estimate read for its rooms, the tile
       paperwork for its tiles, the plans and the rest kept. (Dec 16, Jacob: "I uploaded the estimate… nothing showed
       up") a PDF whose name doesn't say: asked, one tap (an estimate kept as a plain file was never read) */
    const ask: File[] = []
    for (const f of other) { const k = kindOfPaper(f.name); if (k) await fileInto(job.id, f, k); else if (/pdf/i.test(f.type) || /\.pdf$/i.test(f.name)) ask.push(f); else await keepFiles(job.id, [f], 'other') }
    if (ask.length) addPapers(ask, job.id)
    setBusy(false)
  }
  /* the latest of each kind first: the tile paperwork, the plans, the spec book — then the rest */
  const last = <T,>(l: T[]) => l[l.length - 1]
  const paper = last(files.filter((f) => f.kind === 'paperwork'))
  const plans = last(files.filter((f) => f.kind === 'plans' || f.doc === 'Plans'))
  const spec = last(files.filter((f) => f.doc === 'Spec book'))
  const photos = files.filter((f) => f.kind === 'photo')
  const top = [paper, plans, spec].filter(Boolean) as typeof files
  const rest = files.filter((f) => !top.includes(f) && f.kind !== 'photo').slice(-3).reverse()
  const n = files.length + sample.length
  const row = 'flex w-full min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-wash'
  /* the papers the job has by name — each one here (tap to open it) or missing; never a step */
  const rooms = s.rooms[job.id] || []
  const sf = rooms.reduce((a, r) => a + r.surfaces.reduce((b, x) => b + (x.sf || 0), 0), 0)
  const asked = s.pricing[job.id]?.docs || []
  const tiles = Object.keys(s.tiles[job.id] || {}).length
  const sampleOf = (k: string) => sample.find((d) => d.kind === k)
  const sp = sampleOf('paperwork')
  type Paper = { name: string; here: boolean; sub: string; go: () => void }
  const NAMED: [string, string][] = [['Plans', 'plans'], ['Spec book', 'spec'], ['Finish schedule', 'finish']]
  const papers: Paper[] = [
    { name: 'Tile paperwork', here: !!paper || !!sp, sub: paper ? `${paper.name} · ${paper.at}` : sp ? `${sp.name} · ${sp.date}` : tiles ? `${tiles} ${tiles === 1 ? 'tile' : 'tiles'} entered. No file kept · tap to add it` : 'missing. Tap to add it', go: () => (paper ? open({ t: 'doc', doc: 'Tile paperwork' }) : sp ? open({ t: 'files' }) : open({ t: 'doc', doc: 'Tile paperwork' })) },
    ...(rooms.length ? [{ name: 'Scope of work', here: true, sub: `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'}${sf ? ` · ${sf.toLocaleString('en-US')} SF` : ''}`, go: () => open({ t: 'scope' }) }] : []),
    ...NAMED.flatMap(([doc, kind]): Paper[] => {
      const a = asked.find((d) => d.name === doc)
      const f = last(filesOfDoc(files, job.id, doc))
      const smp = sampleOf(kind)
      if (!a && !f && !smp) return []
      const here = !!f || !!smp || (!!a && a.status !== 'missing')
      return [{ name: doc, here: !!f || !!smp, sub: f ? `${f.name} · ${f.at}` : smp ? `${smp.rev} · ${smp.date}` : a && a.status !== 'missing' ? `${a.note || 'Came in'}. No file kept · tap to add it` : 'missing. Tap to add it', go: () => (!f && smp ? open({ t: 'files' }) : open({ t: 'doc', doc })) }]
    }),
    ...asked.filter((d) => !NAMED.some(([x]) => x === d.name)).map((d) => { const f = last(filesOfDoc(files, job.id, d.name)); return { name: d.name, here: !!f, sub: f ? `${f.name} · ${f.at}` : d.status === 'missing' ? 'missing. Tap to add it' : `${d.note || 'Came in'}. No file kept · tap to add it`, go: () => open({ t: 'doc', doc: d.name }) } }),
  ]
  const namedKinds = ['paperwork', 'plans', 'spec', 'finish']
  const named = new Set([...files.filter((f) => f.kind === 'paperwork').map((f) => f.id), ...NAMED.flatMap(([d]) => filesOfDoc(files, job.id, d).map((f) => f.id)), ...asked.flatMap((d) => filesOfDoc(files, job.id, d.name).map((f) => f.id))])
  const kindWord = (f: (typeof files)[number]) => (f.kind === 'paperwork' ? 'Tile paperwork' : f.doc || (f.kind === 'plans' ? 'Plans' : 'File'))
  /* (Dec 25) the same bar as every tab's: how many files (and what's missing, in amber), the one main button, ··· */
  const missing = papers.filter((d) => !d.here && /^missing/.test(d.sub)).length
  const others = [...top, ...rest].filter((f) => !named.has(f.id))
  const sampleRows = files.length < 3 ? sample.filter((d) => !namedKinds.includes(d.kind)).slice(0, 4 - files.length) : []
  /* what's on the list: the papers by name, the other files */
  const docsN = papers.length + others.length + sampleRows.length
  const ROW = 'flex min-h-[3.25rem] w-full min-w-0 items-center gap-3 border-t border-line-2 px-5 py-2 text-left transition row-hover first:border-t-0 max-sm:px-4'
  const ICON = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-wash text-muted'
  const NAME = 'block min-w-0 break-words text-[0.9375rem] leading-snug text-ink'
  const SUB = 'block min-w-0 break-words text-[0.8125rem] leading-snug text-muted'
  return (
    <section data-detail="docs" className="px-5 pb-8 pt-4 max-sm:px-3">
      <input ref={add} type="file" multiple className="hidden" aria-label="Add files · Documents" onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ''; void upload(f) }} />
      <PaperBar mark="data-docs-bar" lead={<BarSum n={docsN} one="document" many="documents" none="No documents yet" rest={missing ? <span className="font-medium text-warn-700"> · {missing} missing</span> : undefined} />}>
        <Button variant="primary" className={BAR_MAIN} icon={<Upload />} disabled={busy} onClick={() => add.current?.click()} data-docs-add>{busy ? 'Adding…' : 'Add a file'}</Button>
        <PageMore label="More for the documents" items={[n > 0 && { label: `Every file · ${n}`, icon: <Paperclip className="h-4 w-4" />, onSelect: () => open({ t: 'files' }), mark: 'data-docs-all' }, { label: 'What happened', icon: <History className="h-4 w-4" />, onSelect: () => open({ t: 'log' }), mark: 'data-docs-log' }]} />
      </PaperBar>
      <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-docs-list>
        {/* the papers the job has by name — here (tap: open it) or missing (tap: add it) */}
        <div data-papers>
          {papers.map((d) => (
            <button key={d.name} onClick={d.go} data-paper={d.name} data-here={d.here || undefined} className={ROW}>
              <span className={ICON}>{d.here ? <FileText className="h-[1.125rem] w-[1.125rem]" /> : <Upload className="h-4 w-4" />}</span>
              <span className="min-w-0 flex-1">
                <span className={NAME}>{d.name}</span>
                <span className={cn(SUB, !d.here && /^missing/.test(d.sub) && 'font-medium text-warn-700')}>{d.sub.replace(/^missing\b/, 'Missing')}</span>
              </span>
              {d.here && <ChevronRight className="h-4 w-4 shrink-0 text-faint" />}
            </button>
          ))}
        </div>
        {others.map((f) => (
          <button key={f.id} onClick={() => open({ t: 'file', id: f.id })} title={f.name} className={ROW}>
            {f.thumb ? <img src={f.thumb} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" /> : <span className={cn(ICON, 'text-[0.625rem] font-bold uppercase')}>{(f.name.split('.').pop() || f.kind).slice(0, 4)}</span>}
            <span className="min-w-0 flex-1">
              <span className={NAME}>{f.name}</span>
              <span className={SUB}>{kindWord(f)} · {f.at}</span>
            </span>
          </button>
        ))}
        {sampleRows.map((d) => (
          <button key={d.name} onClick={() => open({ t: 'files' })} title={d.name} className={ROW}>
            <span className={ICON}><FileText className="h-[1.125rem] w-[1.125rem]" /></span>
            <span className="min-w-0 flex-1">
              <span className={NAME}>{d.name}</span>
              <span className={SUB}>{d.rev} · {d.date}</span>
            </span>
          </button>
        ))}
        {photos.length > 0 && (
          <button onClick={() => open({ t: 'files' })} className={ROW}>
            <span className="flex shrink-0 -space-x-2">{photos.slice(-3).map((p) => p.thumb ? <img key={p.id} src={p.thumb} alt="" className="h-9 w-9 rounded-lg object-cover ring-2 ring-white" /> : <span key={p.id} className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-wash ring-2 ring-white"><ImageIcon className="h-4 w-4 text-faint" /></span>)}</span>
            <span className={cn(NAME, 'flex-1')}>{photos.length} {photos.length === 1 ? 'photo' : 'photos'}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
          </button>
        )}
      </div>
    </section>
  )
}
