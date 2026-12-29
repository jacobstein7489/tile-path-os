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
import { Camera, ImagePlus, ChevronLeft, ChevronDown, TriangleAlert, Check } from 'lucide-react'
import { useStore, NOW } from '@/tileos/store'
import { Button, Avatar, TextArea } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuLabel, MenuSep } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { toast } from '@/tileos/lib/pop'
import { keepFiles, isVideoFile } from '@/tileos/lib/files'
import { PEOPLE, personOf, type Job, type PersonKey } from '@/tileos/data/model'
import { surfacePct, floorsOf, countedOf, roomPct, takesTile, type Room, type Surface } from '@/tileos/data/jobs'
import { PAPER, FloorBand } from './kit'
import type { DiaryEntry, Media } from '@/tileos/data/field'
import { TODAY, addDays, dow, dayShort, md, isoFromLabel } from '@/tileos/lib/today'
import { TILED_PCT, PREP_PCT, prepFits, startOfDay, setWallProgress, setRoomProgress, stepOf, WALL_STEPS, needsStart, putBefore } from '../progress'
import { sendDailyUpdate } from '../flows'
import { holdClip, letClipGo, placeClip, placeFile, sendClips } from '../clips'
import { MediaTile } from '../field'
import { wordOf, areaName, inSentence, summaryOf, shortSummaryOf, movedOn, sameName as same } from '@/tileos/lib/updatewords'
import { plainSaid } from '@/tileos/lib/walk'
/* (the words live in lib/updatewords: the evening's email says them too) */
export { wordOf, areaName, inSentence, summaryOf, shortSummaryOf, movedOn }

/* ---------------- the colors: Cobblestone's green, and a fresh green for today ---------------- */
const BASE = '#335a4a'
const FRESH = '#4a9a6c'
const FRESH_TEXT = '#2f7a52'
const TRACK = '#e9e4db'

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
export type Read = { how: 'video' | 'said'; said: string; note: string; stops: string; short: string; change: string; unsure: string; /** no rooms on the job: what got done, in words */ done?: string; /** (Dec 29) room by room, what he said about each, and what isn't done yet */ rooms?: ReadRoom[] }
export type ReadRoom = { room: string; /** one of the job's */ ours: boolean; say: string; /** the walls and floors he said are done (or how far), and the ones he said aren't */ yes: string[]; no: string[] }
/** a room's own picture (not one wall's or floor's) */
export const roomKey = (room: string) => `${room}::`
export type Draft = { day: string; marks: Record<string, number>; photos: Record<string, Media[]>; read?: Read }
export const useDrafts = create<Record<string, Draft>>(() => ({}))
/** the files themselves, till they're up */
export const fileOf: Record<string, File> = {}
/** something's in it already */
export const begun = (d?: Draft) => !!d && (!!d.read || Object.keys(d.marks).length > 0 || Object.values(d.photos).some((l) => l.length))
const draftOf = (jobId: string, day: string): Draft => { const d = useDrafts.getState()[jobId]; return d && d.day === day ? d : { day, marks: {}, photos: {} } }
const putDraft = (jobId: string, day: string, f: (d: Draft) => Draft) => useDrafts.setState((all) => ({ ...all, [jobId]: f(draftOf(jobId, day)) }))
export function setMark(jobId: string, day: string, key: string, to: number | null) {
  putDraft(jobId, day, (d) => { const marks = { ...d.marks }; if (to === null) delete marks[key]; else marks[key] = to; return { ...d, marks } })
}
let shot = 0
export function addPhotos(jobId: string, day: string, key: string, files: FileList | File[], o: { /** a moment out of the video */ still?: boolean } = {}) {
  const list = Array.from(files)
  if (!list.length) return
  list.forEach((f) => void holdClip(jobId, f, o))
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
  return { ...d, read: was ? { how: read.how, said: both(was.said, read.said), note: both(was.note, read.note), stops: both(was.stops, read.stops), short: both(was.short, read.short), change: both(was.change, read.change), unsure: read.unsure, done: both(was.done || '', read.done || ''), rooms: [...(was.rooms || []).map((r) => { const more = read.rooms?.find((x) => same(x.room, r.room)); return more ? { ...r, say: both(r.say, more.say), yes: more.yes, no: more.no } : r }), ...(read.rooms || []).filter((x) => !was.rooms?.some((r) => same(r.room, x.room)))] } : read }
})
/** a room's words, put right by hand */
export const setSay = (jobId: string, day: string, room: string, say: string) => putDraft(jobId, day, (d) => (d.read ? { ...d, read: { ...d.read, rooms: d.read.rooms?.map((r) => (r.room === room ? { ...r, say } : r)) } } : d))
/** his name for a room, and the job's room it is: its walls and floors follow what he said */
function placeRoom(jobId: string, day: string, from: string, to: string, areas: Area[]) {
  const said = draftOf(jobId, day).read?.rooms?.find((r) => r.room === from)
  if (!said) return
  const here = areas.filter((a) => a.room === to)
  const got = plainSaid([{ at: 0, to: 0, text: said.say.split(from).join(' ') }].map((l) => ({ ...l, text: `${to}, ${l.text}` })), here.map((a) => ({ key: a.key, room: to, surface: a.surface, now: '' })))
  const no = got.filter((x) => x.step === 'no').flatMap((x) => x.keys)
  got.filter((x) => x.step !== 'no').forEach((x) => x.keys.forEach((k) => { const a = here.find((y) => y.key === k)!, v = { prep: PREP_PCT, started: 25, half: 50, tiled: TILED_PCT, done: 100, no: 0 }[x.step]; const v1 = a.takes ? v : v >= TILED_PCT ? 100 : 50; if (v1 > a.base) setMark(jobId, day, k, v1) }))
  putDraft(jobId, day, (d) => {
    const photos = { ...d.photos }, pics = photos[roomKey(from)]
    if (pics) { delete photos[roomKey(from)]; photos[roomKey(to)] = [...(photos[roomKey(to)] || []), ...pics] }
    return { ...d, photos, read: d.read && { ...d.read, rooms: d.read.rooms?.map((r) => (r.room === from ? { ...r, room: to, ours: true, yes: got.filter((x) => x.step !== 'no').flatMap((x) => x.keys), no } : r)) } }
  })
}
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
 *  floor, room by room, every wall and floor and where it's up to.
 *  (Dec 29, 9:27, Jacob: "the progress page, make it a little cleaner, a little nicer. It's like too much there") A room is one
 *  line: its name, how far, done or not. Tap it: its walls and floors, to tap where each is up to. One or two rooms are
 *  open already, and so is a room where something changed */
export function MarkList({ job, day, canMark, fix, whole }: { job: Job; day: string; canMark: boolean; /** a word can be put right by hand */ fix?: boolean; /** "All done" on every room's line (putting in what was done before) */ whole?: boolean }) {
  const s = useStore()
  const d = useDraft(job.id, day)
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const groups = areasOf(rooms, s.diary[job.id], day)
  const floors = groups.length > 1 || (!!groups[0] && groups[0].floor !== 'Rooms')
  const [flipped, setFlipped] = React.useState<string[]>([])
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
            const stuck = areas.some((a) => a.stopped)
            const open = (rooms.length <= 2 && !done) !== flipped.includes(r.name)
            const after = { ...r, surfaces: r.surfaces.map((x) => { const m = d.marks[keyOf(r.name, x.name)]; const p = m === undefined ? surfacePct(x) : Math.max(surfacePct(x), m); return m === undefined ? x : { ...x, pct: p, state: p >= 100 ? ('done' as const) : x.state === 'done' ? x.state : ('working' as const) } }) }
            const pct = roomPct(after)
            const all = () => (canMark ? areas.forEach((a) => { if (!a.stopped && val(a) < 100) setMark(job.id, day, a.key, 100) }) : setRoomProgress(job.id, r.name, 100))
            return (
              <div key={r.name} className="border-t border-line-2 first:border-t-0" data-mark-room={r.name} {...(done ? { 'data-mark-room-done': '' } : {})}>
                <div className="flex items-center gap-1 pr-3 max-sm:pr-2">
                  <button type="button" onClick={() => setFlipped((o) => (o.includes(r.name) ? o.filter((x) => x !== r.name) : [...o, r.name]))} aria-expanded={open} className="row-hover grid min-h-[3rem] min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_1rem] items-center gap-x-3 px-5 py-2 text-left sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_3.5rem_1rem] sm:gap-x-5 max-sm:px-3.5" data-mark-room-band>
                    <span className="min-w-0 break-words text-[0.9375rem] font-medium leading-snug text-ink">{r.name}{stuck && !done && !whole && <span className="ml-2 font-normal text-bad-600">Stopped</span>}</span>
                    <span className="h-1.5 overflow-hidden rounded-full max-sm:hidden" style={{ background: TRACK }} aria-hidden><span className="block h-full rounded-full transition-[width] duration-300" style={{ width: `${pct}%`, background: moved ? FRESH : BASE }} /></span>
                    <span className={cn('text-right text-[0.9375rem] tnum', done ? 'font-semibold text-forest-700' : pct ? 'text-ink-2' : 'text-muted')} style={moved && !done ? { color: FRESH_TEXT, fontWeight: 600 } : undefined} data-mark-room-pct>{done ? 'Done' : `${pct}%`}</span>
                    <ChevronDown className={cn('h-4 w-4 text-faint transition-transform', open && 'rotate-180')} aria-hidden />
                  </button>
                  {/* (Dec 24, Jacob: "you shouldn't have to go through each area") the whole room, one tap */}
                  {(whole || (open && (canMark || fix))) && (done && !moved ? <span className="w-[4.75rem] shrink-0" /> : <button type="button" onClick={done ? () => areas.forEach((a) => setMark(job.id, day, a.key, null)) : all} className="h-9 w-[4.75rem] shrink-0 rounded-full text-[0.875rem] font-semibold text-brand-700 transition hover:bg-brand-50" data-mark-room-done-all={r.name}>{done ? 'Undo' : 'All done'}</button>)}
                </div>
                {open && <div className="pb-2">{areas.map((a, i) => <MarkRow key={a.key} a={a} label={a.surface} to={d.marks[a.key]} line={false} disabled={!canMark} fix={fix} jobId={job.id} room={i === 0 && areas.length > 1} onSet={(v) => setMark(job.id, day, a.key, v)} />)}</div>}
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
  /* the pictures first: they're small */
  for (const u of [...ups].sort((a, b) => Number(isVideoFile(a.f)) - Number(isVideoFile(b.f)))) {
    const at = { entry: entryId, media: u.id, ...(noRooms ? {} : { room: u.rn }) }
    if (await placeClip(jobId, u.f, at)) continue
    /* (this phone has no room to keep it: straight up) */
    const kept = await keepFiles(jobId, [u.f], 'photo', { quiet: true, hist: false, stored: true, from: 'Daily update', ...(noRooms ? {} : { room: u.rn }) }).catch(() => undefined)
    if (kept?.recs[0]) placeFile(jobId, at, kept.recs[0].id); else toast.error(`A ${isVideoFile(u.f) ? 'video' : 'photo'} from the daily update didn’t go up${kept?.problem ? ` · ${kept.problem}` : ''}`)
  }
  void sendClips()
}

/** (Dec 27) its word, not saved yet: a tap puts it right, or leaves it out of today */
function WordPick({ a, to, onSet, no }: { a: Area; to: number; onSet: (v: number | null) => void; /** he said it isn't done */ no?: boolean }) {
  const steps = a.takes ? [...(a.prep && a.base < PREP_PCT ? [PREP_PCT] : []), 25, 50, TILED_PCT, 100] : [50, 100]
  return (
    <Menu align="end" width={210} trigger={
      <button type="button" className={cn('-my-1 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-1 font-semibold transition hover:bg-wash', to > a.base || (!no && a.base > 0) ? 'text-ink' : 'text-muted')} aria-label={`Change the ${inSentence(a.name)}`} data-review-word={a.name}>{to > a.base ? wordOf(to, a.takes, a.prep) : no ? 'Not done' : a.base > 0 ? wordOf(a.base, a.takes, a.prep) : 'Not started'}<ChevronDown className="h-4 w-4 text-faint" /></button>
    }>
      {steps.filter((x) => x > a.base).map((x) => <MenuItem key={x} checked={to === x} onSelect={() => onSet(x)} data-review-to={x}>{wordOf(x, a.takes, a.prep)}</MenuItem>)}
      <MenuSep />
      <MenuItem onSelect={() => onSet(null)} data-review-to="none">{no ? 'Not done' : 'Not today'}</MenuItem>
    </Menu>
  )
}
/** what he said about a room: tap it to put it right */
function SayLine({ text, onSet, name }: { text: string; onSet: (v: string) => void; name: string }) {
  const ref = React.useRef<HTMLTextAreaElement>(null)
  const fit = () => { const e = ref.current; if (e) { e.style.height = 'auto'; e.style.height = `${e.scrollHeight}px` } }
  React.useLayoutEffect(fit, [text])
  return <textarea ref={ref} value={text} rows={1} onChange={(e) => onSet(e.target.value)} aria-label={`What’s said about the ${inSentence(name)}`} spellCheck className="-mx-1.5 mt-0.5 block w-[calc(100%+0.75rem)] resize-none overflow-hidden rounded-md bg-transparent px-1.5 py-0.5 text-[0.9375rem] leading-snug text-ink-2 outline-none transition focus:bg-wash" data-review-say={name} />
}
type RoomRow = { room: string; ours: boolean; say?: string; areas: (Area & { to: number; no: boolean })[] }

/** (Dec 29, 11:14 and 11:17, Jacob: "It didn't pick up as the floor was done… it made 6 pictures of the exact same thing… I want to
 *  send the raw video… I don't want to send updates every time I finish a job") What was heard, a room at a time: its picture, what
 *  he said, each wall and floor he talked about with its word to tap. The whole video on top. Save: it's in the project; the day's
 *  updates go to David together (sendday) */
export function ReviewPanel({ job, day, onSent, dayPick, onMark, film, first, saver }: { /** its Save is at the foot of the window */ saver: React.MutableRefObject<(() => void) | null>; /** the job was going already, and this is its first update here */ first?: boolean; /** a job with no rooms: film it, or say it, right here */ film?: React.ReactNode; job: Job; day: string; onSent: () => void; /** the day, to pick right here (no rooms: there's no step before this one) */ dayPick?: React.ReactNode; /** back to where each one is marked */ onMark?: () => void }) {
  const s = useStore()
  const d = useDraft(job.id, day)
  const past = day !== TODAY
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const noRooms = !rooms.length
  const areas = areasOf(rooms, s.diary[job.id], day).flatMap((g) => g.areas)
  const moves = movesOf(areas, d.marks)
  const read = d.read
  const all = Object.entries(d.photos).filter(([, l]) => l.length)
  const loose = (d.photos['*'] || []).filter((m) => m.kind !== 'video'), videos = all.flatMap(([k, l]) => l.filter((m) => m.kind === 'video').map((m) => ({ k, m })))
  /* a room at a time: the way he walked, then any other that moved or has a picture */
  const rowsOf: RoomRow[] = (read?.rooms || []).map((r) => ({ room: r.room, ours: r.ours, say: r.say, areas: [] }))
  const rowOf = (room: string) => { let r = rowsOf.find((x) => same(x.room, room)); if (!r) { r = { room, ours: rooms.some((x) => same(x.name, room)), areas: [] }; rowsOf.push(r) } return r }
  const noKeys = new Set((read?.rooms || []).flatMap((r) => r.no)), yesKeys = new Set((read?.rooms || []).flatMap((r) => r.yes))
  areas.forEach((a) => { const to = d.marks[a.key], moved = to !== undefined && to > a.base; if (moved || noKeys.has(a.key) || yesKeys.has(a.key)) rowOf(a.room).areas.push({ ...a, to: moved ? to : a.base, no: noKeys.has(a.key) }) })
  all.forEach(([k, l]) => { if (k !== '*' && l.some((m) => m.kind !== 'video')) rowOf(k.split('::')[0]) })
  /* (Dec 27) what he said besides the rooms is the note, and its ticks */
  const noteOf = (read?: Read) => (read ? [read.note, read.stops, read.short && !new RegExp('short|missing|need', 'i').test(read.short) ? `Short on ${read.short}` : read.short, read.change].filter(Boolean).map((x) => { const t = x.charAt(0).toUpperCase() + x.slice(1); return /[.!?]$/.test(t) ? t : `${t}.` }).join(' ') : '')
  const [note, setNote] = React.useState(() => noteOf(read))
  const [done, setDone] = React.useState(() => read?.done || '')
  const [blocked, setBlocked] = React.useState(!!read?.stops)
  const [shortage, setShortage] = React.useState(!!read?.short)
  const [change, setChange] = React.useState(!!read?.change)
  const [heard, setHeard] = React.useState(false)
  /* (Dec 29) its first update: what's done was done before today, till he says it's today's */
  const [old, setOld] = React.useState(true)
  /* filmed (or said) right here: what it heard goes in the boxes as it comes */
  const seen = React.useRef(read?.said)
  React.useEffect(() => {
    if (!read || seen.current === read.said) return
    seen.current = read.said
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
  const shoot = (key: string) => { camFor.current = key; cam.current?.click() }
  const save = () => {
    const byRoom = new Map<string, { room: string; items: { surface: string; to: number }[]; media: Media[]; note?: string; say?: string }>()
    const roomOf = (room: string) => { let r = byRoom.get(room); if (!r) { r = { room, items: [], media: [] }; byRoom.set(room, r) } return r }
    if (!noRooms) (read?.rooms || []).forEach((r) => { if (r.say.trim()) roomOf(r.room).say = r.say.trim() })
    if (was) moves.forEach((m) => { if (!read?.rooms?.some((r) => same(r.room, m.room))) { const r = roomOf(m.room); r.say = [r.say, `${m.surface} ${wordOf(m.to, m.takes, m.prep).toLowerCase()}.`].filter(Boolean).join(' ') } })
    else moves.forEach((m) => roomOf(m.room).items.push({ surface: m.surface, to: m.to }))
    all.forEach(([k, list]) => { if (k === '*') return; const [room, surface] = k.split('::'); roomOf(noRooms ? 'The job' : room).media.push(...list.map((m) => (surface ? { ...m, surface } : m))) })
    const home = byRoom.keys().next().value || rooms[0]?.name || 'The job'
    if ((d.photos['*'] || []).length) roomOf(home).media.push(...d.photos['*'])
    if (noRooms && done.trim()) roomOf(home).note = done.trim()
    const ups = [...byRoom.values()].flatMap((r) => r.media.filter((m) => fileOf[m.id]).map((m) => ({ rn: r.room, id: m.id, f: fileOf[m.id] })))
    const entryId = sendDailyUpdate(job.id, { who, workers: job.workers, blocked, shortage, change, tomorrow: [], note: note.trim() || undefined, day: past ? day : undefined, rooms: [...byRoom.values()], ...(first ? { before: was ? moves.map((m) => ({ room: m.room, surface: m.surface, to: m.to })) : [] } : {}) })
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
  /** a room's picture: the last one, how many, one more with a tap */
  const slot = (room: string) => {
    const pics = all.filter(([k]) => k !== '*' && same(k.split('::')[0], room)).flatMap(([k, l]) => l.filter((m) => m.kind !== 'video').map((m) => ({ k, m }))), last = pics[pics.length - 1]
    return last ? (
      <span className="relative shrink-0" data-review-photo={room}>
        <MediaTile small m={last.m} className={SLOT} onClick={() => shoot(roomKey(room))} onRemove={() => dropPhoto(job.id, day, last.k, last.m.id)} />
        {pics.length > 1 && <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-black/55 px-1.5 text-[0.6875rem] font-semibold text-white">{pics.length}</span>}
      </span>
    ) : (
      <button type="button" onClick={() => shoot(roomKey(room))} aria-label={`Take a photo of the ${inSentence(room)}`} className={cn(SLOT, 'flex flex-col items-center justify-center gap-0.5 border-[1.5px] border-dashed border-[#b9b2a6] text-[0.6875rem] font-semibold text-ink-2 transition hover:bg-wash')} data-review-shoot={room}>
        <Camera className="h-5 w-5" />Photo
      </button>
    )
  }
  const words = (r: RoomRow) => {
    /* the whole room the same: one word for all of it */
    const big = r.areas.find((a) => a.takes) || r.areas[0], word = (a: RoomRow['areas'][number]) => wordOf(a.to, a.takes, a.prep)
    const one = r.areas.length > 2 && r.areas.every((a) => !a.no && a.to > 0 && word(a) === word(big))
    if (one) return <span className="inline-flex items-center gap-1.5" data-review-all={r.areas.length}><span className="text-muted">All {r.areas.length}</span><WordPick a={{ ...big, name: r.room, base: Math.min(...r.areas.map((a) => a.base)) }} to={big.to} onSet={(v) => r.areas.forEach((a) => setMark(job.id, day, a.key, v === null || a.takes ? v : v >= TILED_PCT ? 100 : 50))} /></span>
    return r.areas.map((a) => <span key={a.key} className="inline-flex items-center gap-1.5" data-review-area={a.name}><span className="text-muted">{a.surface}</span><WordPick a={a} to={a.to} no={a.no} onSet={(v) => setMark(job.id, day, a.key, v)} /></span>)
  }
  saver.current = save
  const mine = ['owner', 'pm', 'office'].includes(s.role), was = !!first && old && moves.length > 0
  return (
    <div className="flex flex-col gap-4" data-review>
      <input ref={cam} type="file" accept="image/*,video/*" capture="environment" className="hidden" onChange={(e) => { if (e.target.files) addPhotos(job.id, day, camFor.current, e.target.files); e.target.value = '' }} data-review-camera />
      <input ref={lib} type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => { if (e.target.files) addPhotos(job.id, day, '*', e.target.files); e.target.value = '' }} data-review-library />
      <div className="flex flex-wrap gap-2" data-review-chips>
        {dayPick || <span className={chip} data-review-day>{past ? `${dayShort(day)} · put in late` : `Today, ${md(TODAY)}`}</span>}
        <span className={chip}>{crewName}{job.workers && job.workers > 1 ? ` · ${job.workers} people` : ''}</span>
      </div>
      {noRooms && !read && film}
      {/* the whole video, the way he took it */}
      {videos.length > 0 && (
        <section className="flex items-center gap-3 rounded-[1.25rem] bg-pure p-3 shadow-[0_1px_2px_rgba(31,30,27,.05)]" data-review-video={videos.length}>
          <span className="flex shrink-0 gap-2">{videos.slice(0, 3).map(({ k, m }) => <MediaTile small key={m.id} m={m} className={SLOT} onClick={() => s.open({ t: 'media', items: videos.map((v) => v.m), index: videos.findIndex((v) => v.m.id === m.id) })} onRemove={() => dropPhoto(job.id, day, k, m.id)} />)}</span>
          <span className="min-w-0 flex-1"><span className="block text-[1rem] font-semibold text-ink">{videos.length > 1 ? `Your ${videos.length} videos` : 'Your video'}</span><span className="mt-0.5 block text-[0.9375rem] leading-snug text-muted">All of it goes with the update.</span></span>
        </section>
      )}
      {noRooms ? (
        <section className="rounded-[1.25rem] bg-pure p-4 shadow-[0_1px_2px_rgba(31,30,27,.05)]" data-daily-norooms>
          <div className="text-[1rem] font-semibold text-ink">{past ? `What got done ${dayShort(day)}?` : 'What got done today?'}</div>
          <TextArea className="mt-2 [field-sizing:content]" rows={Math.max(2, done.split('\n').length + 1)} value={done} onChange={(e) => setDone(e.target.value)} placeholder="e.g. Prepped the master bath walls, set the shower pan" aria-label="What got done" data-review-done />
        </section>
      ) : (
        <article className="rounded-[1.25rem] bg-pure px-4 py-1 shadow-[0_1px_2px_rgba(31,30,27,.05)] sm:px-5" data-review-card>
          {!rowsOf.length && <p className="py-3 text-[1rem] leading-relaxed text-muted" data-review-summary>Nothing marked yet. It still counts: the crew was there.</p>}
          {rowsOf.map((r, i) => (
            <div key={r.room} className={cn('flex items-start gap-3.5 py-3.5', i > 0 && 'border-t border-line-2')} data-review-room={r.room}>
              {slot(r.room)}
              <div className="min-w-0 flex-1">
                <div className="break-words text-[1rem] font-semibold leading-snug text-ink">{r.room}</div>
                {r.say !== undefined && <SayLine text={r.say} name={r.room} onSet={(v) => setSay(job.id, day, r.room, v)} />}
                {r.ours ? r.areas.length > 0 && <div className="mt-1 flex flex-wrap gap-x-5 text-[0.9375rem]">{words(r)}</div> : (
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.9375rem] text-warn-800" data-review-which={r.room}>
                    <SearchSelect label="Which room is it?" value="" search={rooms.length > 7} width={280} searchPlaceholder="Type a room" options={rooms.map((x) => ({ key: x.name, label: x.name }))} onChange={(x) => placeRoom(job.id, day, r.room, x, areas)}
                      trigger={<button type="button" className="inline-flex min-h-9 items-center gap-1 font-semibold underline decoration-warn-300 underline-offset-4" data-review-which-pick>Which room is it?<ChevronDown className="h-4 w-4" /></button>} />
                  </div>
                )}
              </div>
            </div>
          ))}
          {/* a line nobody could place: said, never guessed */}
          {read?.unsure && (
            <div className="mb-3 mt-1 flex items-start gap-2.5 rounded-[0.875rem] bg-warn-50 px-3.5 py-3 text-[0.9375rem] leading-snug text-warn-800" data-review-unsure>
              <span className="min-w-0 flex-1">Which one is this? “{read.unsure}”</span>
              {onMark && <button type="button" onClick={onMark} className="shrink-0 font-semibold underline underline-offset-2" data-review-unsure-mark>Mark it</button>}
            </div>
          )}
          {read?.said && (
            <div className="border-t border-line-2 py-2.5 text-[0.9375rem]" data-review-from={read.how}>
              <button type="button" onClick={() => setHeard((x) => !x)} aria-expanded={heard} className="min-h-9 font-semibold text-brand-700" data-review-heard-open>{heard ? 'Hide everything it heard' : 'Everything it heard'}</button>
              {heard && <p className="mb-1 mt-0.5 leading-relaxed text-ink-2" data-review-heard>“{read.said}”</p>}
            </div>
          )}
        </article>
      )}
      {noRooms && read?.said && (
        <div className="px-1 text-[0.9375rem]" data-review-from={read.how}>
          <button type="button" onClick={() => setHeard((x) => !x)} aria-expanded={heard} className="min-h-9 font-semibold text-brand-700" data-review-heard-open>{heard ? 'Hide everything it heard' : 'Everything it heard'}</button>
          {heard && <p className="mt-0.5 leading-relaxed text-ink-2" data-review-heard>“{read.said}”</p>}
        </div>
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
      {/* (Dec 29, 9:24, Jacob: "If I'm going to mark now, then it's going to go for billing") one switch, in the same window: it was a
          step of its own before, and what he said looked lost after it */}
      {first && moves.length > 0 && (
        <button type="button" role="switch" aria-checked={old} onClick={() => setOld(!old)} className="flex items-center gap-4 rounded-[1.25rem] bg-pure px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(31,30,27,.05)]" data-review-old={old ? '1' : '0'}>
          <span className="min-w-0 flex-1"><span className="block text-[1rem] font-semibold leading-snug text-ink">Done before today</span><span className="mt-0.5 block text-[0.9375rem] leading-snug text-muted">{old ? 'It won’t go on a bill or on anyone’s pay.' : 'It’s today’s work: it goes on the bill and the pay.'}</span></span>
          <span className={cn('inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition', old ? 'bg-forest-700' : 'bg-[#d5d0c7]')} aria-hidden><span className={cn('h-5 w-5 rounded-full bg-white shadow transition', old && 'translate-x-5')} /></span>
        </button>
      )}
      <p className="text-center text-[0.875rem] leading-snug text-muted" data-daily-where>{mine ? `Kept in ${job.name}. Nothing is sent yet: at the end of the day you send all the jobs together.` : `The office gets it, and it’s kept in ${job.name}.`}</p>
    </div>
  )
}

const DAYS = () => {
  const out: { key: string; label: string }[] = []
  for (let d = TODAY; out.length < 7; d = addDays(d, -1)) {
    if (dow(d) === 6) continue
    out.push({ key: d, label: d === TODAY ? `Today · ${dayShort(d)}` : d === addDays(TODAY, -1) ? `Yesterday · ${dayShort(d)}` : dayShort(d) })
  }
  return out
}
/** (Dec 29, 9:27, Jacob: "one opens up the whole project by progress, and the other only opens up today's updates. I don't know
 *  how it should be") One window for every job, wherever it's opened from: film it or tap where it's up to, look it over, send.
 *  A job that was going before this week: where it's up to comes first, once. That's done before, so it's on no bill and
 *  nobody's pay */
export function DailyModal({ jobId, level, day: askedDay, review, film, before }: { /** (Dec 27) film it or say it (features/job/filmit) */ film?: (day: string) => React.ReactNode; jobId: string; room?: string; level: number; day?: string; /** filled in already (a video was read): straight to looking it over */ review?: boolean; /** what was done before, asked for */ before?: boolean }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const [day, setDay] = React.useState(askedDay || TODAY)
  const hasRooms = (s.rooms[jobId] || []).some((r) => r.surfaces.length)
  const [first] = React.useState(() => hasRooms && !before && needsStart(s, jobId))
  const [step, setStep] = React.useState<'before' | 'mark' | 'review'>(before && hasRooms ? 'before' : review || !hasRooms ? 'review' : 'mark')
  const d = useDraft(jobId, day)
  const saver = React.useRef<(() => void) | null>(null)
  /* (Dec 27) filmed (or said) right here: what it filled in, to look over */
  React.useEffect(() => { if (d.read) setStep((x) => (x === 'before' ? x : 'review')) }, [d.read])
  if (!job) return null
  const past = day !== TODAY
  const areas = areasOf((s.rooms[jobId] || []).filter((r) => r.surfaces.length), s.diary[jobId], day).flatMap((g) => g.areas)
  const moves = movesOf(areas, d.marks), n = moves.length
  const dayPick = <SearchSelect label="Day" value={day} onChange={(v) => setDay(v)} options={DAYS()} search={false} width={260} />
  const sent = (s.diary[jobId] || []).find((e) => (isoFromLabel(e.date) || '') === day)
  const keepBefore = (some: boolean) => {
    putBefore(jobId, some ? moves.map((m) => ({ room: m.room, surface: m.surface, to: m.to })) : [])
    useDrafts.setState((all) => (all[jobId] ? { ...all, [jobId]: { ...all[jobId], marks: {} } } : all))
    if (before) s.close(); else setStep(d.read || Object.values(d.photos).some((x) => x.length) ? 'review' : 'mark')
  }
  return (
    <Modal level={level} size="lg" onClose={s.close}
      title={step === 'before' ? 'Where is it up to?' : past ? `${dayShort(day)}’s update` : 'Today’s update'}
      sub={job.name}
      bodyClass="px-6 pb-6 pt-3 max-sm:px-4" footerClass="px-6"
      footer={step === 'before' ? (
        <>
          <Button className="ml-auto max-sm:ml-0 max-sm:grow" onClick={() => keepBefore(false)} data-before-none>{before ? 'Cancel' : 'Nothing yet'}</Button>
          <Button variant="primary" className="max-sm:grow-[999]" disabled={!n} onClick={() => keepBefore(true)} data-before-save>Save</Button>
        </>
      ) : step === 'mark' ? (
        <>
          <span className="min-w-0 text-[0.9375rem] text-muted" data-daily-sum>{n ? <><b className="text-ink">{n}</b> changed</> : 'Nothing changed yet'}</span>
          <Button className="ml-auto" variant="primary" onClick={() => setStep('review')} data-daily-next>Next</Button>
        </>
      ) : (
        <>
          {hasRooms && <Button icon={<ChevronLeft />} onClick={() => setStep('mark')} data-daily-back>Back</Button>}
          <Button variant="primary" className="ml-auto min-w-[8rem] max-sm:ml-0 max-sm:grow-[999]" onClick={() => saver.current?.()} data-daily-save>Save</Button>
        </>
      )}
    >
      <div className="mx-auto flex w-full max-w-[52rem] flex-col gap-4" data-daily-page data-daily-step={step}>
        {step === 'before' ? (
          <>
            <p className="px-1 text-[0.9375rem] leading-relaxed text-ink-2" data-before-says>Put in what was done before today, once. <b className="font-semibold text-ink">It won’t go on a bill or on anyone’s pay.</b> Then today’s work goes in as usual.</p>
            {!d.read && film?.(day)}
            <MarkList job={job} day={day} canMark whole />
          </>
        ) : step === 'mark' ? (
          <>
            {/* the day it's for: today unless another is picked (another day starts where it was that morning) */}
            <div className="flex flex-wrap items-center gap-3 px-1" data-daily-day={day}>
              <span className="min-w-0 flex-1 text-[0.9375rem] text-muted">{sent ? <span data-daily-sent>Saved{sent.time ? ` at ${sent.time}` : ''}. Is there more? Add it here.</span> : film && !d.read ? 'Film it, or tap where each room is up to.' : 'Open a room and tap where it’s up to.'}</span>
              <span className="w-[13.75rem] max-sm:w-full">{dayPick}</span>
            </div>
            {!d.read && film?.(day)}
            <MarkList job={job} day={day} canMark whole={first} />
          </>
        ) : <ReviewPanel saver={saver} job={job} day={day} first={first} onSent={() => s.close()} film={hasRooms ? undefined : film?.(day)} onMark={hasRooms ? () => setStep('mark') : undefined} dayPick={!review && !hasRooms ? <span className="contents" data-daily-day={day}>{dayPick}</span> : undefined} />}
      </div>
    </Modal>
  )
}

/* ---------------- the updates: each one the card the office got ---------------- */
/** one day's update, as the office got it: who, the words, each area's photo, word and bar; the day's note and flags */
export function UpdateCard({ job, label, entries, flat }: { job: Job; label: string; entries: DiaryEntry[]; /** inside another window (the Inbox): no card of its own, no day on top (the window says it) */ flat?: boolean }) {
  const s = useStore()
  const rooms = s.rooms[job.id] || []
  const moved = movedOn(entries, rooms)
  const items = [...moved.entries()].flatMap(([room, m]) => m.items.map((it) => ({ room, surface: it.surface, name: areaName(room, it.surface), from: it.from, to: it.to, takes: takesTile(it.surface), prep: prepFits(room, it.surface) })))
  const notes = [...moved.values()].flatMap((m) => m.notes)
  const media = entries.flatMap((e) => e.rooms.flatMap((r) => (r.media || []).map((m) => ({ ...m, room: r.room, day: e.day, who: e.who }))))
  const look = (m: (typeof media)[number]) => s.open({ t: 'media', items: media, index: media.indexOf(m) })
  const issues = entries.flatMap((e) => e.issues || [])
  /* (Dec 29) the whole video first; then a room at a time: its picture, what he said about it, how far each wall and floor is */
  const videos = media.filter((m) => m.kind === 'video'), pics = media.filter((m) => m.kind !== 'video')
  const names = Array.from(new Set([...entries.flatMap((e) => e.rooms.filter((r) => r.say).map((r) => r.room)), ...items.map((it) => it.room)]))
  const says = (room: string) => Array.from(new Set(entries.flatMap((e) => e.rooms.filter((r) => same(r.room, room) && r.say).map((r) => r.say!)))).join(' ')
  const byRoom = names.filter((n, i) => names.findIndex((x) => same(x, n)) === i).map((room) => ({ room, say: says(room), items: items.filter((it) => same(it.room, room)), pics: pics.filter((m) => same(m.room, room)) }))
  const rest = pics.filter((m) => !byRoom.some((r) => same(r.room, m.room)))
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
          {entries.some((e) => e.shared?.to.length) && <span data-update-shared>· sent to {Array.from(new Set(entries.flatMap((e) => e.shared?.to || []))).join(', ')}</span>}
        </span>
      </div>
      {videos.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2.5" data-update-videos={videos.length}>
          {videos.map((m) => <MediaTile small key={m.id} m={m} className={SLOT} onClick={() => look(m)} />)}
          <button type="button" onClick={() => look(videos[0])} className="min-h-10 text-[0.9375rem] font-semibold text-brand-700">{videos.length > 1 ? `Watch the ${videos.length} videos` : 'Watch the video'}</button>
        </div>
      )}
      {[...entries.filter((e) => e.note).map((e) => e.note!), ...notes].map((x, k) => <p key={k} className="mt-2 whitespace-pre-line text-[0.9375rem] leading-relaxed text-ink-2" data-update-note>{x}</p>)}
      {issues.map((x) => <p key={x} className="mt-2 flex items-start gap-1.5 text-[0.875rem] font-medium text-bad-600"><TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{x}</p>)}
      {byRoom.map((r) => (
        <div key={r.room} className="flex items-start gap-3.5 border-t border-line-2 py-3 first:border-t-0" data-update-room={r.room}>
          {r.pics.length ? (
            <span className="relative shrink-0"><MediaTile m={r.pics[0]} className={SLOT} onClick={() => look(r.pics[0])} />{r.pics.length > 1 && <span className="pointer-events-none absolute bottom-1 left-1 rounded-full bg-black/55 px-1.5 text-[0.6875rem] font-semibold text-white">{r.pics.length}</span>}</span>
          ) : <span className={cn(SLOT, 'flex items-center justify-center border-[1.5px] border-line text-center text-[0.6875rem] leading-tight text-muted')}>No photo</span>}
          <div className="min-w-0 flex-1">
            <div className="break-words text-[0.9375rem] font-semibold leading-snug text-ink">{r.room}</div>
            {r.say && <p className="mt-0.5 text-[0.9375rem] leading-snug text-ink-2" data-update-say>{r.say}</p>}
            {r.items.length > 0 && <div className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5 text-[0.9375rem]">{r.items.map((it) => <span key={it.surface} data-update-area={it.name}><span className="text-muted">{it.surface}</span> <span className="font-semibold text-ink">{wordOf(it.to, it.takes, it.prep)}</span></span>)}</div>}
          </div>
        </div>
      ))}
      {rest.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2" data-update-photos>
          {rest.slice(0, 8).map((m) => <MediaTile key={m.id} m={m} className={SLOT} onClick={() => look(m)} />)}
          {rest.length > 8 && <span className={cn(SLOT, 'flex items-center justify-center bg-wash text-[0.875rem] font-semibold text-ink-2')}>+{rest.length - 8}</span>}
        </div>
      )}
      {!byRoom.length && !rest.length && !videos.length && !notes.length && !entries.some((e) => e.note) && !issues.length && <p className="mt-2 text-[0.9375rem] text-muted">The crew was there. Nothing marked.</p>}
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
  const said = entries.flatMap((e) => e.rooms.filter((r) => r.say).map((r) => `${r.room}: ${r.say}`))[0]
  const words = shortSummaryOf(items) || said || entries.find((e) => e.note)?.note || [...moved.values()].flatMap((m) => m.notes)[0] || 'The crew was there. Nothing marked.'
  return (
    <div className="border-t border-line-2 first:border-t-0" data-update-line={label}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 px-5 py-3 text-left transition-colors hover:bg-[#f7f5f1] max-sm:px-3" data-update-line-head>
        <span className="w-[6.5rem] shrink-0 text-[0.9375rem] font-semibold text-ink max-sm:w-[6rem]">{label}</span>
        <span className="min-w-0 flex-1 text-[0.9375rem] leading-snug text-ink-2" data-update-line-words>{words}</span>
        <span className="flex shrink-0 items-center gap-1.5 text-[0.8125rem] text-muted tnum">{pics ? `${pics} ${pics === 1 ? 'photo' : 'photos'}` : ''}<ChevronDown className={cn('h-4 w-4 text-faint transition-transform', open && 'rotate-180')} /></span>
      </button>
      {open && <UpdateCard job={job} label={label} entries={entries} flat />}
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
