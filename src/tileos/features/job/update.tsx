/* (Dec 21) The daily update, the new way. Jacob: "the way today's update moved from 50 to 85… I think there's better
 * ways to do it… we can make it even more premium", then "go for it… I want to test it today with a camera".
 *   Where it's up to   every wall and floor, floor by floor, one list: its name and its word (Started · Half tiled ·
 *                      Mostly tiled · Tiled · Grouted), and a bar: tap where it's up to. The long part is the tile (up to
 *                      Tiled), the short piece at its end is the grout. What today added shows in light green
 *   Today's update     written for you in words ("Tiled the kitchen floor. Half of the powder room floor."), each area that
 *                      moved with its own photo (the camera opens), a note, Send. What the office gets is what you see
 *   The updates        each day the same card: its words, each area's photo, word and bar
 * Nothing goes anywhere until Send: today's taps and photos wait on this phone (the Progress page and the update share
 * them). */
import * as React from 'react'
import { create } from 'zustand'
import { Camera, ImagePlus, ChevronLeft, ChevronDown, Send, TriangleAlert, Check } from 'lucide-react'
import { useStore, NOW } from '@/tileos/store'
import { Button, Avatar, TextArea } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuLabel, MenuSep } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { toast } from '@/tileos/lib/pop'
import { keepFiles, isVideoFile } from '@/tileos/lib/files'
import { PEOPLE, personOf, type Job, type PersonKey } from '@/tileos/data/model'
import { surfacePct, floorsOf, countedOf, jobPct, roomPct, takesTile, isPrepLine, type Room, type Surface } from '@/tileos/data/jobs'
import { PAPER, FloorBand, ROOM_BAND, ROOM_GRAY, ROOM_NAME } from './kit'
import type { DiaryEntry, DiaryItem, Media } from '@/tileos/data/field'
import { TODAY, addDays, dow, dayShort, md, isoFromLabel } from '@/tileos/lib/today'
import { TILED_PCT, PREP_PCT, prepFits, startOfDay, setWallProgress, setRoomProgress, setLater, isGrouted, stepOf, WALL_STEPS } from '../progress'
import { sendDailyUpdate } from '../flows'
import { letClipGo } from '../rounds'
import { IN_FIELD_STAGES } from '../steps'
import { MediaTile } from '../field'

/* ---------------- the colors: Cobblestone's green, and a fresh green for today ---------------- */
const BASE = '#335a4a'
const FRESH = '#4a9a6c'
const FRESH_TEXT = '#2f7a52'
const TRACK = '#e9e4db'

/* ---------------- the words ---------------- */
/** a wall or floor's word: where it's up to */
export function wordOf(p: number, takes = true, prep = true): string {
  if (!takes) return p >= 100 ? 'Done' : p > 0 ? 'Started' : ''
  /* (Dec 24, Jacob: "grout, half tile, done… very complicated") the four words of its steps */
  return p >= 100 ? 'Done' : p >= TILED_PCT ? 'Tiled' : p >= 50 ? 'Half' : p > 0 ? 'Started' : ''
}
/** "Kitchen" and "Floor": "Kitchen floor" ("Shower wall A" stays as it is; "TV wall" keeps its TV) */
export function areaName(room: string, surface: string): string {
  const r = room.trim()
  const x = surface.trim()
  if (!r || x.toLowerCase().startsWith(r.toLowerCase())) return x
  return `${r} ${/^[A-Z][a-z]/.test(x) ? x.charAt(0).toLowerCase() + x.slice(1) : x}`
}
/* the everyday words in a room's name: small in a sentence. A name stays as it is ("the Pesach kitchen floor") */
const COMMON = new Set('kitchen kitchens bath baths bathroom bathrooms master primary guest kids girls boys hall hallway powder room rooms foyer entry entrance side mud mudroom laundry pantry butler’s butler\'s butlers basement floor floors wall walls shower showers tub backsplash niche lobby unit stairs stair landing porch deck closet dining living family great bedroom bed main steam gym office den playroom garage utility half full upstairs downstairs first second third en suite ensuite vanity area corridor patio terrace bar wet sunroom front back rear lower upper level wing attic bonus study library nursery top bottom left right accent feature fireplace surround hearth step steps riser risers tread treads base board baseboard border tile tiles pan bench curb ceiling countertop counter island threshold saddle and of the at in'.split(' '))
export const inSentence = (name: string) => name.split(/\s+/).map((w) => (COMMON.has(w.toLowerCase()) ? w.toLowerCase() : w)).join(' ')
/** the day's update in a person's words: "Tiled the kitchen floor and the pantry floor. Half of the powder room floor." */
export function summaryOf(items: { name: string; to: number; takes?: boolean; prep?: boolean }[]): string {
  const G: [string, string[]][] = [['Grouted', []], ['Tiled', []], ['Most of', []], ['Half of', []], ['Started', []], ['Prep done on', []], ['Finished', []]]
  items.forEach((it) => {
    const k = it.takes === false ? (it.to >= 100 ? 6 : 4) : it.to >= 100 ? 0 : it.to >= TILED_PCT ? 1 : it.to >= 55 ? 2 : it.to >= 50 ? 3 : it.to === PREP_PCT && it.prep !== false ? 5 : 4
    G[k][1].push('the ' + inSentence(it.name))
  })
  const join = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
  return G.filter((g) => g[1].length).map((g) => `${g[0]} ${join(g[1])}.`).join(' ')
}

/** (Dec 22, Jacob: "It's like a whole long thing, daily updates… it's ridiculous") a day's update on its one line:
 *  short — three or more the same: how many ("Tiled 9 floors"). Every name is in the update when it's opened */
export function shortSummaryOf(items: { name: string; to: number; takes?: boolean; prep?: boolean }[]): string {
  const G: [string, string[]][] = [['Grouted', []], ['Tiled', []], ['Most of', []], ['Half of', []], ['Started', []], ['Prep done on', []], ['Finished', []]]
  items.forEach((it) => {
    const k = it.takes === false ? (it.to >= 100 ? 6 : 4) : it.to >= 100 ? 0 : it.to >= TILED_PCT ? 1 : it.to >= 55 ? 2 : it.to >= 50 ? 3 : it.to === PREP_PCT && it.prep !== false ? 5 : 4
    G[k][1].push(it.name)
  })
  const kind = (names: string[]) => {
    const floor = names.filter((n) => /\bfloors?$/i.test(n)).length
    const wall = names.filter((n) => /\bwalls?\b|backsplash/i.test(n)).length
    return floor === names.length ? 'floors' : wall === names.length ? 'walls' : floor + wall === names.length ? 'walls and floors' : 'areas'
  }
  const join = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`)
  const said = G.filter((g) => g[1].length).map((g) => (g[1].length >= 3 ? `${g[0]} ${g[1].length} ${kind(g[1])}.` : `${g[0]} ${join(g[1].map((n) => 'the ' + inSentence(n)))}.`))
  /* what fits one short line (about 90 letters), whole sentences; the rest: how many more */
  const kept: string[] = []
  for (const x of said) { if (kept.length && [...kept, x].join(' ').length > 90) break; kept.push(x) }
  return kept.length < said.length ? `${kept.join(' ')} And ${said.length - kept.length} more.` : kept.join(' ')
}

/* ---------------- the walls and floors ---------------- */
export type Area = { key: string; room: string; surface: string; name: string; base: number; takes: boolean; prep: boolean; stopped: boolean; later: boolean; why?: string; sf: Surface }
const keyOf = (room: string, surface: string) => room + '::' + surface
/** floor by floor, every wall and floor (not the prep lines: their floor's Prep says it) — where each was that morning */
export function areasOf(rooms: Room[], diary: DiaryEntry[] | undefined, day: string) {
  return floorsOf(rooms.filter((r) => r.surfaces.length)).map((g) => ({
    floor: g.floor,
    rooms: g.rooms,
    areas: g.rooms.flatMap((r) => countedOf(r.surfaces).map((x): Area => {
      const now = surfacePct(x)
      return { key: keyOf(r.name, x.name), room: r.name, surface: x.name, name: areaName(r.name, x.name), base: day === TODAY ? now : startOfDay(diary, r.name, x.name, now, day), takes: takesTile(x.name), prep: prepFits(r.name, x.name), stopped: ['blocked', 'waitmat', 'hold'].includes(x.state), later: !!x.later, why: x.reason, sf: x }
    })),
  }))
}

/* ---------------- today's taps and photos, until Send ---------------- */
/** (Dec 27) what came with it when a video (or what he said) filled it in: his words, and what else the office should know */
export type Read = { how: 'video' | 'said'; said: string; note: string; stops: string; short: string; change: string; unsure: string; /** no rooms on the job: what got done, in words */ done?: string }
type Draft = { day: string; marks: Record<string, number>; photos: Record<string, Media[]>; read?: Read }
export const useDrafts = create<Record<string, Draft>>(() => ({}))
const fileOf: Record<string, File> = {}
const draftOf = (jobId: string, day: string): Draft => { const d = useDrafts.getState()[jobId]; return d && d.day === day ? d : { day, marks: {}, photos: {} } }
const putDraft = (jobId: string, day: string, f: (d: Draft) => Draft) => useDrafts.setState((all) => ({ ...all, [jobId]: f(draftOf(jobId, day)) }))
export function setMark(jobId: string, day: string, key: string, to: number | null) {
  putDraft(jobId, day, (d) => { const marks = { ...d.marks }; if (to === null) delete marks[key]; else marks[key] = to; return { ...d, marks } })
}
let shot = 0
export function addPhotos(jobId: string, day: string, key: string, files: FileList | File[]) {
  const list = Array.from(files)
  if (!list.length) return
  const added: Media[] = list.map((f) => { const id = `u${Date.now().toString(36)}${(shot++).toString(36)}`; fileOf[id] = f; return { id, kind: f.type.startsWith('video') ? 'video' : 'photo', url: URL.createObjectURL(f), cap: f.name.replace(/\.[^.]+$/, '') } })
  putDraft(jobId, day, (d) => ({ ...d, photos: { ...d.photos, [key]: [...(d.photos[key] || []), ...added] } }))
}
/** (Dec 27) a photo or a video that's in the project already (it came on WhatsApp, or at the visit): in the update as it
 *  is, not kept a second time */
export function addKept(jobId: string, day: string, key: string, rec: { id: string; name: string; type?: string }, url?: string) {
  putDraft(jobId, day, (d) => ((d.photos[key] || []).some((m) => m.fileId === rec.id) ? d : { ...d, photos: { ...d.photos, [key]: [...(d.photos[key] || []), { id: `k${rec.id}`, kind: isVideoFile(rec) ? 'video' : 'photo', cap: rec.name.replace(/\.[^.]+$/, ''), fileId: rec.id, ...(url ? { url } : {}) }] } }))
}
export function dropPhoto(jobId: string, day: string, key: string, id: string) {
  if (fileOf[id]) void letClipGo(fileOf[id])
  putDraft(jobId, day, (d) => ({ ...d, photos: { ...d.photos, [key]: (d.photos[key] || []).filter((m) => m.id !== id) } }))
}
/** (a second video of the same job the same day adds to the first) */
export const setRead = (jobId: string, day: string, read: Read) => putDraft(jobId, day, (d) => {
  const was = d.read
  const both = (a: string, b: string) => (!a || !b || a === b ? a || b : `${/[.!?]$/.test(a) ? a : `${a}.`} ${b}`)
  return { ...d, read: was ? { how: read.how, said: both(was.said, read.said), note: both(was.note, read.note), stops: both(was.stops, read.stops), short: both(was.short, read.short), change: both(was.change, read.change), unsure: read.unsure, done: both(was.done || '', read.done || '') } : read }
})
/* (replace, not merge: a merge would keep it) */
export const clearDraft = (jobId: string) => useDrafts.setState((all) => { const n = { ...all }; delete n[jobId]; return n }, true)
const NONE: Record<string, never> = {}
/** this project's draft for that day (another day's isn't this one's) */
export function useDraft(jobId: string, day: string): { marks: Record<string, number>; photos: Record<string, Media[]>; read?: Read } {
  const d = useDrafts((all) => all[jobId])
  return d && d.day === day ? d : { marks: NONE, photos: NONE }
}
/** what moved: every wall and floor marked past where it was */
export const movesOf = (areas: Area[], marks: Record<string, number>) => areas.filter((a) => marks[a.key] !== undefined && marks[a.key] > a.base).map((a) => ({ ...a, from: a.base, to: marks[a.key] }))

/* ---------------- the bar: tap where it's up to ---------------- */
function TapBar({ a, to, onSet, disabled }: { a: Area; to?: number; onSet: (v: number | null) => void; disabled?: boolean }) {
  const v = to ?? a.base
  const set = (x: number) => onSet(x <= a.base ? null : x)
  const snap = (f: number, max: number) => { const x = Math.round((f * max) / 5) * 5; return x < 5 ? 0 : Math.min(max, x) }
  const at = (e: React.MouseEvent<HTMLButtonElement>, max: number) => { const b = e.currentTarget.getBoundingClientRect(); return snap(Math.max(0, Math.min(1, (e.clientX - b.left) / Math.max(1, b.width))), max) }
  const key = (e: React.KeyboardEvent, max: number) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); set(Math.min(max, v + 5)) }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); set(Math.max(a.base, v - 5)) }
  }
  const said = `${a.name}: ${wordOf(v, a.takes, a.prep) || 'not started'}, ${v}%`
  const bar = 'absolute top-[0.6875rem] h-2 rounded-full'
  if (!a.takes) {
    const W = (x: number) => `${Math.max(0, Math.min(100, x))}%`
    return (
      <button type="button" disabled={disabled} role="slider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={`${said}. Tap where it’s up to`}
        onClick={(e) => { const x = at(e, 100); set(x >= 95 ? 100 : x) }} onKeyDown={(e) => key(e, 100)} className="relative block h-[1.875rem] w-full cursor-pointer disabled:cursor-default" data-mark-tile>
        <span className={cn(bar, 'inset-x-0')} style={{ background: TRACK }} />
        {Math.min(a.base, v) > 0 && <span className={cn(bar, 'left-0')} style={{ width: W(Math.min(a.base, v)), background: BASE }} />}
        {v > a.base && <span className={bar} style={{ left: W(a.base), width: W(v - a.base), background: FRESH }} />}
      </button>
    )
  }
  const T = (x: number) => (Math.max(0, Math.min(x, TILED_PCT)) / TILED_PCT) * 100
  const grout = v >= 100
  return (
    <span className="flex items-center gap-1" data-mark-bars>
      <button type="button" disabled={disabled} role="slider" aria-valuemin={0} aria-valuemax={TILED_PCT} aria-valuenow={Math.min(v, TILED_PCT)} aria-label={`${said}. Tap where the tile is up to`}
        onClick={(e) => set(at(e, TILED_PCT))} onKeyDown={(e) => key(e, TILED_PCT)} className="relative block h-[1.875rem] min-w-0 flex-[85] cursor-pointer disabled:cursor-default" data-mark-tile>
        <span className={cn(bar, 'inset-x-0')} style={{ background: TRACK }} />
        {T(Math.min(a.base, v)) > 0 && <span className={cn(bar, 'left-0')} style={{ width: `${T(Math.min(a.base, v))}%`, background: BASE }} />}
        {T(v) > T(a.base) && <span className={bar} style={{ left: `${T(a.base)}%`, width: `${T(v) - T(a.base)}%`, background: FRESH }} />}
      </button>
      <button type="button" disabled={disabled} aria-pressed={grout} aria-label={`${a.name}: grout${grout ? ', done' : ''}`} onClick={() => set(grout ? Math.max(a.base, TILED_PCT) : 100)}
        className="flex h-[1.875rem] min-w-0 flex-[15] cursor-pointer items-center disabled:cursor-default" data-mark-grout>
        <span className="block h-2 w-full rounded-full" style={{ background: grout ? (a.base >= 100 ? BASE : FRESH) : TRACK }} />
      </button>
    </span>
  )
}

/** one wall or floor: its name and its word, the bar to tap. On a computer in one line; on a phone the bar under it */
function MarkRow({ a, to, onSet, disabled, line, fix, jobId, room, label }: { a: Area; to?: number; onSet: (v: number | null) => void; disabled?: boolean; line: boolean; fix?: boolean; jobId: string; /** the room's first wall or floor, in a room of more than one: its menu sets the whole room too (bringing a project up to date) */ room?: boolean; /** what it says (under its room: the wall or floor's own name) */ label?: string }) {
  const v = to ?? a.base
  const moved = to !== undefined && to > a.base
  const word = a.stopped ? 'Stopped' : wordOf(v, a.takes, a.prep) || (a.later ? 'Later' : 'Not started')
  const wordCls = cn('text-[0.9375rem]', a.stopped ? 'font-medium text-bad-600' : moved ? 'font-bold' : word === 'Later' || word === 'Not started' ? 'text-muted' : 'font-medium text-ink-2')
  const wordEl = fix && !a.stopped ? (
    /* put it right by hand (Undo is there): any step, even back down */
    <Menu align="end" width={230} trigger={
      <button type="button" aria-label={`${a.name}: ${word || 'not started'}. Put it right`} className={cn(wordCls, 'min-h-6 rounded-md px-1 text-right transition hover:bg-wash-2')} style={moved ? { color: FRESH_TEXT } : undefined} data-progress-set={a.surface} data-mark-word={word} {...(room ? { 'data-progress-room-set': a.room } : {})}>{word}</button>
    }>
      <MenuLabel>{a.name}</MenuLabel>
      {WALL_STEPS.map((st) => <MenuItem key={st.to} checked={stepOf(a.sf) === st.to && !a.sf.later} hint={st.hint} onSelect={() => setWallProgress(jobId, a.room, a.surface, st.to)} data-progress-step={st.label}>{st.label}</MenuItem>)}
      {/* (Dec 24, Jacob: "an option always to apply to multiple things") the whole room, in one tap */}
      {room && <>
        <MenuSep />
        <MenuItem onSelect={() => setRoomProgress(jobId, a.room, 100)} data-progress-room-step="Done">The whole {inSentence(a.room)} done</MenuItem>
      </>}
    </Menu>
  ) : <span className={wordCls} style={moved ? { color: FRESH_TEXT } : undefined} title={a.stopped ? a.why : undefined} data-mark-word={word}>{word}</span>
  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-3 pb-1 pt-2.5 [grid-template-areas:"n_w"_"b_b"] sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_7.5rem] sm:items-center sm:gap-x-5 sm:px-5 sm:py-1 sm:[grid-template-areas:"n_b_w"]', line && 'border-t border-line-2')}
      data-mark-row={a.name} data-mark-to={to ?? ''} data-mark-base={a.base}>
      <span className="min-w-0 break-words text-[0.9375rem] text-ink [grid-area:n]">{label || a.name}</span>
      <span className="text-right [grid-area:w]">{wordEl}</span>
      <span className="min-w-0 [grid-area:b]"><TapBar a={a} to={to} onSet={onSet} disabled={disabled || a.stopped} /></span>
    </div>
  )
}

/** (Dec 21, Jacob: "why didn't you make it based on the areas… it's not the way the scope of work looks like") floor by
 *  floor, room by room — the Scope of work's own bands — every wall and floor, where it's up to: tap its bar. A room
 *  that's all done is its band alone (Done), in its place, until it's opened */
export function MarkList({ job, day, canMark, fix }: { job: Job; day: string; canMark: boolean; fix?: boolean }) {
  const s = useStore()
  const d = useDraft(job.id, day)
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const groups = areasOf(rooms, s.diary[job.id], day)
  const floors = groups.length > 1 || (!!groups[0] && groups[0].floor !== 'Rooms')
  const [opened, setOpened] = React.useState<string[]>([])
  if (!groups.length) return <div className="rounded-[0.875rem] border border-line bg-white px-5 py-4 text-[0.9375rem] text-muted" data-mark-none>No walls or floors on this project yet.</div>
  return (
    <div className={PAPER} data-mark-list>
      {groups.map((g) => (
        <section key={g.floor} data-mark-floor={g.floor}>
          {floors && <FloorBand floor={g.floor} rooms={g.rooms.length} />}
          {g.rooms.map((r) => {
            const areas = g.areas.filter((a) => a.room === r.name)
            const val = (a: Area) => d.marks[a.key] ?? a.base
            const done = areas.length > 0 && areas.every((a) => val(a) >= 100)
            const moved = areas.some((a) => d.marks[a.key] !== undefined && d.marks[a.key] > a.base)
            const open = !done || moved || opened.includes(r.name)
            const after = { ...r, surfaces: r.surfaces.map((x) => { const m = d.marks[keyOf(r.name, x.name)]; const p = m === undefined ? surfacePct(x) : Math.max(surfacePct(x), m); return m === undefined ? x : { ...x, pct: p, state: p >= 100 ? ('done' as const) : x.state === 'done' ? x.state : ('working' as const) } }) }
            const pct = roomPct(after)
            const band = (
              <>
                <b className={cn(ROOM_NAME, 'min-w-0 flex-1 break-words text-left')}>{r.name}</b>
                <span className={cn('shrink-0 text-[0.8125rem] font-semibold tnum', done ? 'text-forest-700' : 'text-ink-2')} data-mark-room-pct>{done ? 'Done' : `${pct}%`}</span>
                {/* (Dec 24, Jacob: "you shouldn't have to go through each area") the whole room done, one tap */}
                {fix && !done && <button type="button" onClick={() => setRoomProgress(job.id, r.name, 100)} className="-my-1 -mr-2 shrink-0 rounded-md px-2 py-1 text-[0.8125rem] font-semibold text-brand-700 transition hover:bg-brand-50" data-mark-room-done-all={r.name}>All done</button>}
              </>
            )
            return (
              <div key={r.name} data-mark-room={r.name} {...(done ? { 'data-mark-room-done': '' } : {})}>
                {done && !moved
                  ? <button type="button" onClick={() => setOpened((o) => (o.includes(r.name) ? o.filter((x) => x !== r.name) : [...o, r.name]))} aria-expanded={open} className={cn(ROOM_BAND, 'w-full border-t border-line-2 px-5 py-1.5 transition-colors hover:brightness-[0.985] max-sm:px-3')} style={{ background: ROOM_GRAY }} data-mark-room-band>{band}</button>
                  : <div className={cn(ROOM_BAND, 'border-t border-line-2 px-5 py-1.5 max-sm:px-3')} style={{ background: ROOM_GRAY }} data-mark-room-band>{band}</div>}
                {open && areas.map((a, i) => <MarkRow key={a.key} a={a} label={a.surface} to={d.marks[a.key]} line={i > 0} disabled={!canMark} fix={fix} jobId={job.id} room={i === 0 && areas.length > 1} onSet={(v) => setMark(job.id, day, a.key, v)} />)}
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}

/* ---------------- one area in an update: its photo, its name and word, a slim bar ---------------- */
function SlimBar({ from, to }: { from: number; to: number }) {
  return (
    <span className="relative mt-2 block h-1.5 rounded-full" style={{ background: TRACK }} aria-hidden data-slim={`${from}-${to}`}>
      {Math.min(from, to) > 0 && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(from, to)}%`, background: BASE }} />}
      {to > from && <span className="absolute inset-y-0 rounded-full" style={{ left: `${from}%`, width: `${Math.max(2, to - from)}%`, background: FRESH }} />}
    </span>
  )
}
function AreaLine({ name, word, from, to, photo, attr, pick }: { name: string; word: string; from: number; to: number; photo: React.ReactNode; attr: Record<string, string>; /** (Dec 27) not sent yet: the word is a tap, to put it right */ pick?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 pt-3" {...attr}>
      {photo}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 text-[0.9375rem]"><span className="min-w-0 break-words text-ink">{name}</span>{pick || <span className="shrink-0 font-semibold text-ink">{word}</span>}</div>
        <SlimBar from={from} to={to} />
      </div>
    </div>
  )
}
const SLOT = 'h-[3.75rem] w-[3.75rem] shrink-0 !aspect-square rounded-[0.875rem]'

/* ---------------- today's update: what the office gets ---------------- */
/** the crew it's about: the project's, else the crew booked that day */
const crewOf = (s: ReturnType<typeof useStore.getState>, job: Job, day: string): PersonKey => job.crew || (s.bookings.find((b) => b.jobId === job.id && b.start <= day && b.end >= day)?.crew as PersonKey) || (s.role === 'crew' ? 'philip' : 'ys')
/** (Dec 7) a daily update's photos and videos, kept for real: each goes up to the company's storage with the project, and
 *  the update points at the kept file — never only a link on the phone it was taken on */
async function keepDailyMedia(jobId: string, entryId: string, ups: { rn: string; id: string; f: File }[], noRooms: boolean) {
  for (const u of ups) {
    const kept = await keepFiles(jobId, [u.f], 'photo', { quiet: true, hist: false, stored: true, from: 'Daily update', ...(noRooms ? {} : { room: u.rn }) }).catch(() => undefined)
    const rec = kept?.recs[0]
    void letClipGo(u.f, { up: !rec })
    if (!rec) { toast.error(`A ${/^video\//i.test(u.f.type) ? 'video' : 'photo'} from the daily update didn’t go up${kept?.problem ? ` · ${kept.problem}` : ''}`); continue }
    useStore.getState().commit((st) => {
      const mm = (st.diary[jobId] || []).find((e) => e.id === entryId)?.rooms.find((r) => r.room === u.rn)?.media.find((x) => x.id === u.id)
      if (!mm) return
      mm.fileId = rec.id
      if (mm.url?.startsWith('blob:')) delete mm.url
    }, undefined, { undo: false })
  }
}

/** (Dec 27) its word, not sent yet: a tap puts it right — or leaves it out of today */
function WordPick({ a, to, onSet }: { a: Area; to: number; onSet: (v: number | null) => void }) {
  const steps = a.takes ? [...(a.prep && a.base < PREP_PCT ? [PREP_PCT] : []), 25, 50, TILED_PCT, 100] : [50, 100]
  return (
    <Menu align="end" width={210} trigger={
      <button type="button" className="-my-1 -mr-1.5 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 font-semibold text-ink transition hover:bg-wash" aria-label={`Change the ${inSentence(a.name)}`} data-review-word={a.name}>{to > a.base ? wordOf(to, a.takes, a.prep) : 'No change'}<ChevronDown className="h-4 w-4 text-faint" /></button>
    }>
      {steps.filter((x) => x > a.base).map((x) => <MenuItem key={x} checked={to === x} onSelect={() => onSet(x)} data-review-to={x}>{wordOf(x, a.takes, a.prep)}</MenuItem>)}
      <MenuSep />
      <MenuItem onSelect={() => onSet(null)} data-review-to="none">Not today</MenuItem>
    </Menu>
  )
}

export function ReviewPanel({ job, day, onSent, dayPick, onMark, film }: { /** a job with no rooms: film it, or say it, right here */ film?: React.ReactNode; job: Job; day: string; onSent: () => void; /** the day, to pick right here (no rooms: there's no step before this one) */ dayPick?: React.ReactNode; /** back to where each one is marked */ onMark?: () => void }) {
  const s = useStore()
  const d = useDraft(job.id, day)
  const past = day !== TODAY
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const noRooms = !rooms.length
  const areas = areasOf(rooms, s.diary[job.id], day).flatMap((g) => g.areas)
  const moves = movesOf(areas, d.marks)
  /* what's in the update: what moved, then any other wall or floor with a photo */
  const shown = [...moves, ...areas.filter((a) => !moves.some((m) => m.key === a.key) && (d.photos[a.key] || []).length).map((a) => ({ ...a, from: a.base, to: a.base }))]
  const loose = d.photos['*'] || []
  /* (Dec 27) filled in from his video: what he said besides the walls and floors is the note, and its ticks */
  const read = d.read
  const noteOf = (read?: Read) => (read ? [read.note, read.stops, read.short && !new RegExp('short|missing|need', 'i').test(read.short) ? `Short on ${read.short}` : read.short, read.change].filter(Boolean).map((x) => { const t = x.charAt(0).toUpperCase() + x.slice(1); return /[.!?]$/.test(t) ? t : `${t}.` }).join(' ') : '')
  const [note, setNote] = React.useState(() => noteOf(read))
  const [done, setDone] = React.useState(() => read?.done || '')
  const [gc, setGc] = React.useState(false)
  const [blocked, setBlocked] = React.useState(!!read?.stops)
  const [shortage, setShortage] = React.useState(!!read?.short)
  const [change, setChange] = React.useState(!!read?.change)
  const [heard, setHeard] = React.useState(false)
  /* filmed (or said) right here, on a job with no rooms: what it heard goes in the boxes as it comes */
  const seen = React.useRef(read)
  React.useEffect(() => {
    if (!read || seen.current === read) return
    seen.current = read
    setNote(noteOf(read)); setDone(read.done || '')
    if (read.stops) setBlocked(true)
    if (read.short) setShortage(true)
    if (read.change) setChange(true)
  }, [read])
  const cam = React.useRef<HTMLInputElement>(null)
  const lib = React.useRef<HTMLInputElement>(null)
  const camFor = React.useRef('*')
  const who = crewOf(s, job, day)
  const crewName = personOf(who)?.short || PEOPLE[who]?.short || 'The crew'
  const summary = summaryOf(moves)
  const shoot = (key: string) => { camFor.current = key; cam.current?.click() }
  const send = () => {
    const byRoom = new Map<string, { room: string; items: { surface: string; to: number }[]; media: Media[]; note?: string }>()
    const roomOf = (room: string) => { let r = byRoom.get(room); if (!r) { r = { room, items: [], media: [] }; byRoom.set(room, r) } return r }
    moves.forEach((m) => roomOf(m.room).items.push({ surface: m.surface, to: m.to }))
    Object.entries(d.photos).forEach(([k, list]) => { if (k === '*' || !list.length) return; const [room, surface] = k.split('::'); roomOf(room).media.push(...list.map((m) => ({ ...m, surface }))) })
    const home = moves[0]?.room || rooms[0]?.name || 'The job'
    if (loose.length) roomOf(home).media.push(...loose)
    if (noRooms && done.trim()) roomOf(home).note = done.trim()
    const ups = [...byRoom.values()].flatMap((r) => r.media.filter((m) => fileOf[m.id]).map((m) => ({ rn: r.room, id: m.id, f: fileOf[m.id] })))
    const entryId = sendDailyUpdate(job.id, { who, workers: job.workers, gc, blocked, shortage, change, tomorrow: [], note: note.trim() || undefined, day: past ? day : undefined, rooms: [...byRoom.values()] })
    if (entryId && ups.length) void keepDailyMedia(job.id, entryId, ups, noRooms)
    clearDraft(job.id)
    onSent()
    if (change) setTimeout(() => useStore.getState().open({ t: 'sitechange', jobId: job.id }), 80)
  }
  const chip = 'inline-flex h-9 items-center rounded-full bg-pure px-3.5 text-[0.875rem] font-semibold text-ink shadow-[0_1px_2px_rgba(31,30,27,.06)]'
  const flag = (on: boolean, set: (v: boolean) => void, label: string, attr: string) => (
    <button type="button" onClick={() => set(!on)} aria-pressed={on} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[0.84375rem] font-semibold transition', on ? 'bg-warn-50 text-warn-800 ring-1 ring-warn-300' : 'bg-pure text-ink-2 shadow-[0_1px_2px_rgba(31,30,27,.06)] hover:bg-wash')} {...{ [attr]: '' }}>
      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{label}
    </button>
  )
  const slot = (key: string, name: string) => {
    const pics = d.photos[key] || []
    const last = pics[pics.length - 1]
    return last ? (
      <span className="relative shrink-0" data-review-photo={name}>
        <MediaTile small m={last} className={SLOT} onClick={() => shoot(key)} onRemove={() => dropPhoto(job.id, day, key, last.id)} />
        {pics.length > 1 && <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-black/55 px-1.5 text-[0.6875rem] font-semibold text-white">{pics.length}</span>}
      </span>
    ) : (
      <button type="button" onClick={() => shoot(key)} aria-label={`Take a photo of the ${inSentence(name)}`} className={cn(SLOT, 'flex flex-col items-center justify-center gap-0.5 border-[1.5px] border-dashed border-[#b9b2a6] text-[0.6875rem] font-semibold text-ink-2 transition hover:bg-wash')} data-review-shoot={name}>
        <Camera className="h-5 w-5" />Photo
      </button>
    )
  }
  return (
    <div className="flex flex-col gap-4" data-review>
      <input ref={cam} type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={(e) => { if (e.target.files) addPhotos(job.id, day, camFor.current, e.target.files); e.target.value = '' }} data-review-camera />
      <input ref={lib} type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => { if (e.target.files) addPhotos(job.id, day, '*', e.target.files); e.target.value = '' }} data-review-library />
      <div className="flex flex-wrap gap-2" data-review-chips>
        {dayPick || <span className={chip} data-review-day>{past ? `${dayShort(day)} · sent late` : `Today, ${md(TODAY)}`}</span>}
        <span className={chip}>{crewName}{job.workers && job.workers > 1 ? ` · ${job.workers} people` : ''}</span>
      </div>
      {noRooms && !read && film}
      {noRooms ? (
        <section className="rounded-[1.25rem] bg-pure p-4 shadow-[0_1px_2px_rgba(31,30,27,.05)]" data-daily-norooms>
          <div className="text-[1rem] font-semibold text-ink">{past ? `What got done ${dayShort(day)}?` : 'What got done today?'}</div>
          <TextArea className="mt-2" value={done} onChange={(e) => setDone(e.target.value)} placeholder="e.g. Prepped the master bath walls, set the shower pan" aria-label="What got done" data-review-done />
        </section>
      ) : (
        <article className="rounded-[1.25rem] bg-pure p-4 shadow-[0_1px_2px_rgba(31,30,27,.05)] sm:p-5" data-review-card>
          <p className={cn('text-[1.0625rem] leading-relaxed', summary ? 'text-ink' : 'text-muted')} data-review-summary>{summary || 'Nothing marked yet. It still counts: the crew was there.'}</p>
          {read ? (
            <div className="mt-1 text-[0.8125rem] text-muted" data-review-from={read.how}>
              {read.how === 'video' ? 'Filled in from your video.' : 'Filled in from what you said.'}
              {read.said && <button type="button" onClick={() => setHeard((x) => !x)} aria-expanded={heard} className="ml-1.5 font-semibold text-brand-700" data-review-heard-open>{heard ? 'Hide your words' : 'Your words'}</button>}
              {heard && <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-2" data-review-heard>“{read.said}”</p>}
            </div>
          ) : summary && <p className="mt-1 text-[0.8125rem] text-muted">Written for you from what you marked.</p>}
          {shown.map((a) => <AreaLine key={a.key} name={a.name} word={wordOf(a.to, a.takes, a.prep)} from={a.from} to={a.to} photo={slot(a.key, a.name)} attr={{ 'data-review-area': a.name }} pick={<WordPick a={a} to={a.to} onSet={(v) => setMark(job.id, day, a.key, v)} />} />)}
          {/* a room it couldn't tell: said, never guessed */}
          {read?.unsure && (
            <div className="mt-4 flex items-start gap-2.5 rounded-[0.875rem] bg-warn-50 px-3.5 py-3 text-[0.9375rem] leading-snug text-warn-800" data-review-unsure>
              <span className="min-w-0 flex-1">Which one is this? “{read.unsure}”</span>
              {onMark && <button type="button" onClick={onMark} className="shrink-0 font-semibold underline underline-offset-2" data-review-unsure-mark>Mark it</button>}
            </div>
          )}
        </article>
      )}
      {/* photos for the whole day: from the camera, or the ones already on the phone */}
      <div className="flex flex-wrap items-center gap-2" data-review-more>
        {loose.map((m) => <MediaTile small key={m.id} m={m} className={SLOT} onRemove={() => dropPhoto(job.id, day, '*', m.id)} />)}
        <button type="button" onClick={() => shoot('*')} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-pure px-3.5 text-[0.875rem] font-semibold text-ink-2 shadow-[0_1px_2px_rgba(31,30,27,.06)] hover:bg-wash" data-review-shoot-any><Camera className="h-4 w-4" />Photo</button>
        <button type="button" onClick={() => lib.current?.click()} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-pure px-3.5 text-[0.875rem] font-semibold text-ink-2 shadow-[0_1px_2px_rgba(31,30,27,.06)] hover:bg-wash" data-review-pick><ImagePlus className="h-4 w-4" />From the phone</button>
      </div>
      {/* (Dec 27) as tall as what's in it: a note is never cut */}
      <TextArea value={note} onChange={(e) => setNote(e.target.value)} rows={Math.min(6, Math.max(1, Math.ceil(note.length / (window.innerWidth < 640 ? 38 : 88))))} placeholder="A note for the office (optional)" aria-label="A note for the office" className="min-h-12 rounded-[1.25rem] py-3 leading-snug [field-sizing:content]" data-review-note />
      <div className="flex flex-wrap gap-1.5" data-daily-flags>
        {flag(blocked, setBlocked, 'Something blocks tomorrow', 'data-flag-blocked')}
        {flag(shortage, setShortage, 'Short on material', 'data-flag-short')}
        {flag(change, setChange, 'Client asked for a change', 'data-flag-change')}
      </div>
      {s.role !== 'crew' && (
        <button type="button" role="switch" aria-checked={gc} onClick={() => setGc((v) => !v)} className="flex items-center gap-3 text-left" data-daily-gc>
          <span className={cn('inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition', gc ? 'bg-forest-700' : 'bg-[#d5d0c7]')}><span className={cn('h-5 w-5 rounded-full bg-white shadow transition', gc && 'translate-x-5')} /></span>
          <span className="min-w-0 text-[0.9375rem] text-ink-2">Also send {job.client} this update</span>
        </button>
      )}
      <button type="button" onClick={send} className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand-600 text-[1.0625rem] font-semibold text-white transition hover:bg-brand-700" data-daily-send-update><Send className="h-[1.125rem] w-[1.125rem]" />Send update</button>
      <p className="-mt-1 text-center text-[0.875rem] text-muted">The office gets it, and it’s kept in {job.name}’s updates.</p>
    </div>
  )
}

/* ---------------- the update's window (from Today, or Daily update on the project) ---------------- */
/** (Dec 18) the days an update can be for: today, and the week before it (not Saturdays). A past day's is sent late */
export const updateDayOptions = () => DAYS()
const DAYS = () => {
  const out: { key: string; label: string }[] = []
  for (let d = TODAY; out.length < 7; d = addDays(d, -1)) {
    if (dow(d) === 6) continue
    out.push({ key: d, label: d === TODAY ? `Today · ${dayShort(d)}` : d === addDays(TODAY, -1) ? `Yesterday · ${dayShort(d)}` : dayShort(d) })
  }
  return out
}
export function DailyModal({ jobId, level, day: askedDay, review, film }: { /** (Dec 27) film it or say it, on a job with no rooms yet (features/job/filmit) */ film?: (day: string) => React.ReactNode; jobId: string; room?: string; level: number; day?: string; /** opened from the Progress page's Send update: what was tapped there, to send */ review?: boolean }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const [day, setDay] = React.useState(askedDay || TODAY)
  const hasRooms = (s.rooms[jobId] || []).some((r) => r.surfaces.length)
  const [step, setStep] = React.useState<'mark' | 'review'>(review || !hasRooms ? 'review' : 'mark')
  /* opened at where it's up to (from Today): Back goes there. From the Progress page's Send update: its own Back, on top */
  const [marked] = React.useState(!review && hasRooms)
  const d = useDraft(jobId, day)
  /* (Dec 21, Jacob: "it's all process, next… complicated") a project with rooms: its update is done on its Progress
     (tap where it's up to, Send update) — this window takes you there, on the day asked for */
  /* (Dec 22) a project not started yet (crew booked, on hold before its first day) has no Progress yet: its first update
     is marked right here — sent, the project is In progress and has its Progress from then on */
  const there = !review && hasRooms && !!job && (IN_FIELD_STAGES.includes(job.stage) || !!s.diary[jobId]?.length)
  React.useEffect(() => {
    if (!there) return
    /* the day asked for (a day not sent yet, from Today): Progress shows that day — what was tapped for another one goes */
    if ((useDrafts.getState()[jobId]?.day || TODAY) !== day) useDrafts.setState((all) => ({ ...all, [jobId]: { day, marks: {}, photos: {} } }))
    const st = useStore.getState()
    st.close()
    setTimeout(() => useStore.getState().open({ t: 'job', id: jobId, tab: 'progress' }), 0)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!job || there) return null
  const past = day !== TODAY
  const areas = areasOf((s.rooms[jobId] || []).filter((r) => r.surfaces.length), s.diary[jobId], day).flatMap((g) => g.areas)
  const n = movesOf(areas, d.marks).length
  const dayPick = <SearchSelect label="Day" value={day} onChange={(v) => setDay(v)} options={DAYS()} search={false} width={260} />
  return (
    <Modal level={level} size="lg" tall onClose={s.close}
      title={step === 'mark' ? 'Daily update' : past ? `${dayShort(day)}’s update` : 'Today’s update'}
      sub={`${job.name} · ${dayShort(day)}${past ? ' · sent late' : ''}`}
      bodyClass="px-6 pb-6 pt-3 max-sm:px-4" footerClass="px-6"
      footer={step === 'mark' ? (
        <>
          <span className="min-w-0 text-[0.9375rem] text-muted" data-daily-sum>{n ? <><b className="text-ink">{n}</b> changed</> : 'Tap where each one is up to'}</span>
          <Button className="ml-auto" variant="primary" onClick={() => setStep('review')} data-daily-next>Next</Button>
        </>
      ) : marked ? <Button variant="ghost" icon={<ChevronLeft />} onClick={() => setStep('mark')} data-daily-back>Back</Button> : undefined}
    >
      <div className="mx-auto flex w-full max-w-[52rem] flex-col gap-4" data-daily-page data-daily-step={step}>
        {step === 'mark' ? (
          <>
            {/* the day it's for: today unless another is picked (another day starts where it was that morning) */}
            <div className="flex items-center gap-3" data-daily-day={day}>
              <span className="text-[0.9375rem] font-semibold text-ink">Day</span>
              {dayPick}
            </div>
            <p className="-mt-1 px-1 text-[0.875rem] text-muted">Tap the bar where it’s up to. The short piece at the end is the grout. <span className="font-semibold" style={{ color: FRESH_TEXT }}>What changed {past ? 'that day' : 'today'} shows in light green.</span></p>
            <MarkList job={job} day={day} canMark />
          </>
        ) : <ReviewPanel job={job} day={day} onSent={() => s.close()} film={hasRooms ? undefined : film?.(day)} onMark={marked ? () => setStep('mark') : hasRooms ? () => { s.close(); setTimeout(() => useStore.getState().open({ t: 'job', id: jobId, tab: 'progress' }), 0) } : undefined} dayPick={!review && !hasRooms ? <span className="contents" data-daily-day={day}>{dayPick}</span> : undefined} />}
      </div>
    </Modal>
  )
}

/* ---------------- the updates: each one the card the office got ---------------- */
type Moved = { items: DiaryItem[]; notes: string[] }
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
/** what moved on one day, room by room — the update's rooms matched to the scope's (any case); two updates the same day:
 *  each wall or floor once, from the lowest it was to the highest it got */
export function movedOn(entries: DiaryEntry[], rooms: Room[]): Map<string, Moved> {
  const moved = new Map<string, Moved>()
  entries.forEach((e) => e.rooms.forEach((r) => {
    const rm = rooms.find((x) => same(x.name, r.room))
    const key = rm?.name || r.room
    const m = moved.get(key) || { items: [], notes: [] }
    /* (Dec 21) a prep line its floor's Prep finished isn't a line of its own: the floor says Prep */
    r.items.forEach((it) => {
      if (rm && isPrepLine(it.surface) && rm.surfaces.some((x) => !isPrepLine(x.name))) return
      const k = m.items.findIndex((x) => same(x.surface, it.surface))
      if (k >= 0) m.items[k] = { surface: it.surface, from: Math.min(m.items[k].from, it.from), to: Math.max(m.items[k].to, it.to) }
      else m.items.push({ ...it })
    })
    if (r.note) m.notes.push(r.note)
    if (m.items.length || m.notes.length) moved.set(key, m)
  }))
  return moved
}
/** one day's update, as the office got it: who, the words, each area's photo, word and bar; the day's note and flags */
export function UpdateCard({ job, label, entries, flat, bare }: { job: Job; label: string; entries: DiaryEntry[]; /** inside another window (the Inbox): no card of its own, no day on top (the window says it) */ flat?: boolean; /** opened under its day's line: the words are on the line already */ bare?: boolean }) {
  const s = useStore()
  const rooms = s.rooms[job.id] || []
  const moved = movedOn(entries, rooms)
  const items = [...moved.entries()].flatMap(([room, m]) => m.items.map((it) => ({ room, surface: it.surface, name: areaName(room, it.surface), from: it.from, to: it.to, takes: takesTile(it.surface), prep: prepFits(room, it.surface) })))
  const notes = [...moved.values()].flatMap((m) => m.notes)
  const media = entries.flatMap((e) => e.rooms.flatMap((r) => (r.media || []).map((m) => ({ ...m, room: r.room, day: e.day, who: e.who }))))
  const of = (it: { room: string; surface: string }) => media.filter((m) => same(m.room, it.room) && !!m.surface && same(m.surface, it.surface))
  const rest = media.filter((m) => !items.some((it) => same(m.room, it.room) && !!m.surface && same(m.surface!, it.surface)))
  const look = (m: (typeof media)[number]) => s.open({ t: 'media', items: media, index: media.indexOf(m) })
  const issues = entries.flatMap((e) => e.issues || [])
  const summary = summaryOf(items)
  return (
    <article className={flat ? 'px-5 pb-4 pt-1 max-sm:px-4' : 'rounded-[1.25rem] bg-pure p-4 shadow-[0_1px_2px_rgba(31,30,27,.05)] sm:p-5'} data-update-card={label}>
      <div className={cn('flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1', flat && 'hidden')}>
        <span className="font-display text-[1.0625rem] font-semibold text-ink" data-update-day>{label}</span>
        <span className="flex flex-wrap items-center gap-x-1.5 text-[0.875rem] text-muted">
          {entries.map((e, k) => (
            <span key={e.id} className="inline-flex items-center gap-1.5">
              {k > 0 && <span aria-hidden>·</span>}
              <Avatar who={e.who} size={18} />
              <span>{PEOPLE[e.who]?.short || 'The crew'}{e.workers && e.workers > 1 ? ` · ${e.workers} people` : ''}</span>
            </span>
          ))}
          {entries.some((e) => e.gc) && <span>· sent to the GC</span>}
        </span>
      </div>
      {summary && !bare && <p className="mt-2 text-[1rem] leading-relaxed text-ink" data-update-summary>{summary}</p>}
      {[...entries.filter((e) => e.note).map((e) => e.note!), ...notes].map((x, k) => <p key={k} className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2" data-update-note>{x}</p>)}
      {issues.map((x) => <p key={x} className="mt-2 flex items-start gap-1.5 text-[0.875rem] font-medium text-bad-600"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{x}</p>)}
      {items.map((it) => {
        const pics = of(it)
        return (
          <AreaLine key={it.room + it.surface} name={it.name} word={wordOf(it.to, it.takes, it.prep)} from={it.from} to={it.to} attr={{ 'data-update-area': it.name }}
            photo={pics.length ? (
              <span className="relative shrink-0"><MediaTile m={pics[0]} className={SLOT} onClick={() => look(pics[0])} />{pics.length > 1 && <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-black/55 px-1.5 text-[0.6875rem] font-semibold text-white">{pics.length}</span>}</span>
            ) : <span className={cn(SLOT, 'flex items-center justify-center border-[1.5px] border-line text-center text-[0.6875rem] leading-tight text-muted')}>No photo</span>} />
        )
      })}
      {rest.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2" data-update-photos>
          {rest.slice(0, 8).map((m) => <MediaTile key={m.id} m={m} className={SLOT} onClick={() => look(m)} />)}
          {rest.length > 8 && <span className={cn(SLOT, 'flex items-center justify-center bg-wash text-[0.875rem] font-semibold text-ink-2')}>+{rest.length - 8}</span>}
        </div>
      )}
      {!summary && !rest.length && !notes.length && !entries.some((e) => e.note) && !issues.length && <p className="mt-2 text-[0.9375rem] text-muted">The crew was there. Nothing marked.</p>}
    </article>
  )
}
/** (Dec 21, Jacob: "you have to scroll down a million times every day") one day's update, one line: the day, its
 *  words, how many photos — tap it, the rest opens under it */
export function UpdateLine({ job, label, entries, open, onToggle }: { job: Job; label: string; entries: DiaryEntry[]; open: boolean; onToggle: () => void }) {
  const s = useStore()
  const moved = movedOn(entries, s.rooms[job.id] || [])
  const items = [...moved.entries()].flatMap(([room, m]) => m.items.map((it) => ({ name: areaName(room, it.surface), to: it.to, takes: takesTile(it.surface), prep: prepFits(room, it.surface) })))
  const pics = entries.reduce((n, e) => n + e.rooms.reduce((k, r) => k + (r.media || []).length, 0), 0)
  const words = shortSummaryOf(items) || entries.find((e) => e.note)?.note || [...moved.values()].flatMap((m) => m.notes)[0] || 'The crew was there. Nothing marked.'
  return (
    <div className="border-t border-line-2 first:border-t-0" data-update-line={label}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 px-5 py-3 text-left transition-colors hover:bg-[#f7f5f1] max-sm:px-3" data-update-line-head>
        <span className="w-[6.5rem] shrink-0 text-[0.9375rem] font-semibold text-ink max-sm:w-[6rem]">{label}</span>
        <span className="min-w-0 flex-1 text-[0.9375rem] leading-snug text-ink-2" data-update-line-words>{words}</span>
        <span className="flex shrink-0 items-center gap-1.5 text-[0.8125rem] text-muted tnum">{pics ? `${pics} ${pics === 1 ? 'photo' : 'photos'}` : ''}<ChevronDown className={cn('h-4 w-4 text-faint transition-transform', open && 'rotate-180')} /></span>
      </button>
      {open && <UpdateCard job={job} label={label} entries={entries} flat bare />}
    </div>
  )
}
/** a project's updates, a day at a time (two updates on one day: one card), the newest first */
export function updateDays(diary: DiaryEntry[]): { label: string; entries: DiaryEntry[]; iso: string }[] {
  const yest = md(addDays(TODAY, -1))
  const dayOf = (e: DiaryEntry) => (e.date === NOW || e.date === md(TODAY) ? 'Today' : e.date === yest ? 'Yesterday' : e.day || e.date)
  const out: { label: string; entries: DiaryEntry[]; iso: string }[] = []
  diary.forEach((e) => { const l = dayOf(e); const g = out.find((x) => x.label === l); if (g) g.entries.push(e); else out.push({ label: l, entries: [e], iso: isoFromLabel(e.date) || TODAY }) })
  return out.sort((a, b) => (a.iso < b.iso ? 1 : a.iso > b.iso ? -1 : 0))
}
