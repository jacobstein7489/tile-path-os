/* (Dec 27, Jacob: "I really want to focus this week on every day to update jobs") Today's update from one video. He walks
 * the job and says what's done; Tile OS writes down what he said, looks at a few moments of the video, and marks each wall
 * and floor he talked about — as today's update, not sent yet: he looks it over, changes what's wrong, and sends it.
 *   what he says counts most; the pictures say it only where he didn't, and it's plain which room it is
 *   nothing goes down: a wall that's tiled stays tiled
 *   a room it can't tell is said, never guessed
 *   a job with no rooms on its scope yet: what got done, in his words, put short
 * (Dec 29, 11:14, Jacob: "It didn't catch as accurate… a little better and clear… and also a little quicker") Room by room now
 * (lib/walk): what he says is cut into lines with the moment he said each, every "done" and "not done" has to land somewhere, and
 * each room has one picture, from the moment he talks about it. The pictures aren't sent to be looked at anymore, only when
 * nobody talks in the video */
import type { Job } from '@/tileos/data/model'
import type { DiaryEntry } from '@/tileos/data/field'
import type { Room } from '@/tileos/data/jobs'
import { isVideoFile, videoFrames, stillsAt } from '@/tileos/lib/files'
import { piecesIn, type Piece } from '@/tileos/components/ui/voice'
import { cleanWalk, linesOf, picsFor, stretchOf, walkPrompt, type Spot, type Still, type Walk } from '@/tileos/lib/walk'
import { REAL } from '@/tileos/lib/save'
import { askAI, jsonIn } from './reader'
import { PREP_PCT, TILED_PCT } from './progress'
import { areasOf, setRead, setMark, roomKey, type Area, type Read } from './job/update'

/** the moments of the video it looks at */
const MOMENTS = [0.04, 0.17, 0.3, 0.43, 0.56, 0.69, 0.82, 0.95]
const STEPS: Record<string, number> = { prep: PREP_PCT, started: 25, half: 50, tiled: TILED_PCT, done: 100 }
/** what was read: where each wall and floor is now, and what else the office should know */
export type Reading = { areas: { key: string; to: number; /** the picture that shows it (1 is the first) */ pic?: number }[]; /** no rooms on the job: what got done, in a few words */ done: string; note: string; stops: string; short: string; change: string; unsure: string }

const whereNow = (a: Area) => (a.base <= 0 ? 'not started' : a.base >= 100 ? 'done' : !a.takes ? 'started' : a.base >= TILED_PCT ? 'tiled' : a.base >= 50 ? 'half' : a.base <= PREP_PCT ? 'prep' : 'started')
export function updatePrompt(job: Pick<Job, 'name'>, areas: Area[], said: string, pics: number): string {
  if (!areas.length) return [
    `You are writing today's update for one job of Cobblestone, a tile installation company, from ${pics ? 'a video its manager took walking through it' : 'what its manager said'}. The job is "${job.name}".`,
    '',
    'What he said:',
    said.trim() ? `"""${said.trim()}"""` : '(nothing)',
    ...(pics ? ['', `The ${pics} pictures are moments of the video, in order.`] : []),
    '',
    'Write, each in a few plain words, or empty when there is nothing:',
    '- done: what got done, one to three short sentences ("Tiled the master bath floor. Half of the shower walls.")',
    '- note: anything else the office should know',
    '- stops: what stops the work, or will tomorrow',
    '- short: material that is short or missing',
    '- change: something the client asked to change',
    'Only what he said, or what a picture plainly shows. Never guess.',
    '',
    'Answer with only this JSON:',
    '{"done":"","note":"","stops":"","short":"","change":""}',
  ].join('\n')
  return [
    `You are writing today's update for one job of Cobblestone, a tile installation company, from ${pics ? 'a video its manager took walking through it' : 'what its manager said'}.`,
    '',
    `The job is "${job.name}". Its walls and floors, each with its number and where it is now:`,
    ...areas.map((a, i) => `${i + 1}. ${a.room} · ${a.surface}: ${whereNow(a)}`),
    '',
    'What he said:',
    said.trim() ? `"""${said.trim()}"""` : '(nothing)',
    ...(pics ? ['', `The ${pics} pictures are moments of the video, in order.`] : []),
    '',
    'The steps, in order: prep (getting it ready: skim coat, waterproofing), started (tile is going in, less than half), half, tiled (all its tile is in, the grout is left), done (grouted).',
    '',
    'Say where each wall or floor is now. Only the ones he talks about, or that a picture plainly shows.',
    '- What he says counts most. Go by a picture alone only when it is plain which room it is and how far it is.',
    '- "Done" or "finished" is done, unless he says the grout is left or a picture shows it isn’t grouted: then it is tiled.',
    '- A whole room ("the master bath is tiled"): every wall and floor in it.',
    '- His words for a room can differ from ours: "powder" is the Powder room, "the shower" is the shower walls and floor of the bathroom he is in.',
    '- If you can’t tell which room or wall he means, leave it out, and put his words in "unsure".',
    '- Never guess.',
    '',
    'Also, each in a few plain words, or empty when he said nothing about it:',
    '- note: anything else the office should know',
    '- stops: what stops the work, or will tomorrow',
    '- short: material that is short or missing',
    '- change: something the client asked to change',
    '',
    'Answer with only this JSON:',
    `{"areas":[{"n":1,"step":"tiled"${pics ? ',"pic":2' : ''}}],"note":"","stops":"","short":"","change":"","unsure":""}`,
    ...(pics ? ['"pic" is the picture that shows that wall or floor best, 0 when none does.'] : []),
  ].join('\n')
}

/** the AI's answer, checked against the job: its own walls and floors only, each once, only forward */
export function cleanReading(raw: any, areas: Area[], pics: number): Reading {
  const words = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 400) : '')
  const out = new Map<string, Reading['areas'][number]>()
  for (const x of Array.isArray(raw?.areas) ? raw.areas : []) {
    const a = areas[Number(x?.n) - 1]
    const step = STEPS[String(x?.step || '').trim().toLowerCase()]
    if (!a || !step) continue
    /* (not tile, a saddle or the waterproofing: started, or done) */
    const to = a.takes ? step : step >= TILED_PCT ? 100 : 50
    if (to <= a.base || (out.get(a.key)?.to || 0) >= to) continue
    const pic = Number(x?.pic)
    out.set(a.key, { key: a.key, to, ...(pic >= 1 && pic <= pics ? { pic } : {}) })
  }
  return { areas: [...out.values()], done: areas.length ? '' : words(raw?.done), note: words(raw?.note), stops: words(raw?.stops), short: words(raw?.short), change: words(raw?.change), unsure: words(raw?.unsure) }
}

export type Step = 'hear' | 'look'
/** a video (a long one: its parts), what was said and the pictures put aside while the app recorded it, and whether it's in the project already */
export type Filmed = { files: File[]; /** pictures picked with it */ pics?: File[]; heard?: Promise<{ pieces: Piece[]; missed: boolean }>; stills?: Still[]; /** in the project already: not kept again */ kept?: { id: string; name: string; type?: string } }
/** what came out of it: each wall and floor and where it is now, what he said a room at a time, and a picture for a room */
export type Got = { marks: Record<string, number>; read: Read; pics: { key: string; file: File }[] }
export type Filled = { ok: true; got: Got } | { ok: false; why: string; /** it couldn't hear the video: he can say it instead */ deaf?: boolean; /** no signal, or the AI didn't answer: worth another try */ again?: boolean }
/** the names on the job, so they're written down right */
export const hintOf = (job: Pick<Job, 'name'> | undefined, rooms: Room[]) => `${[job?.name || '', ...new Set(rooms.flatMap((r) => [r.name, ...r.surfaces.map((x) => x.name)]))].filter(Boolean).join(', ')}`.slice(0, 640) + '. Tile, grout, border, saddle, niche, backsplash, done, not done, half done.'
const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false

/** his words out of a video: written down while he filmed; what isn't there (or a video that was here already): out of the video
 *  itself. lost: its sound couldn't be written down now */
export async function wordsOf(job: Job, rooms: Room[], from: Filmed): Promise<{ pieces: Piece[]; lost: boolean }> {
  const live = await from.heard?.catch(() => null)
  if (live && !live.missed && live.pieces.length) return { pieces: live.pieces, lost: false }
  const hint = hintOf(job, rooms), all: Piece[] = []
  let off = 0, lost = false
  for (const f of from.files.filter(isVideoFile)) { const l = await piecesIn(f, hint, off).catch(() => { lost = true; return [] as Piece[] }); all.push(...l); off = (all[all.length - 1]?.to || off) + 1 }
  return all.length ? { pieces: all, lost } : { pieces: live?.pieces || [], lost }
}

/** what he said, turned into the day's update. plain: the AI didn't answer a few times, his plain sentences are read without it */
export async function readWalk(job: Job, rooms: Room[], diary: DiaryEntry[] | undefined, day: string, pieces: Piece[], files: File[] = [], stills?: Still[], o: { plain?: boolean; lost?: boolean } = {}): Promise<Filled> {
  const areas = areasOf(rooms, diary, day).flatMap((g) => g.areas), vids = files.filter(isVideoFile)
  if (!REAL.ai && !(globalThis as any).claude) return { ok: false, why: 'This works in your real app' }
  const lines = linesOf(pieces), said = pieces.map((p) => p.text).join(' ').trim()
  if (!said) return o.lost && offline() ? { ok: false, why: 'There’s no signal', again: true } : seenOnly(job, areas, files, !!o.lost)
  const spots: Spot[] = areas.map((a) => ({ key: a.key, room: a.room, surface: a.surface, now: whereNow(a) }))
  let walk: Walk
  try { walk = cleanWalk(jsonIn(await askAI(walkPrompt(job.name, spots, lines), [], undefined, { walk: true })), spots, lines) } catch (e: any) {
    const why = String(e?.message || 'It couldn’t read it just now').replace(/\.$/, '')
    if (!o.plain) return { ok: false, why, again: true }
    walk = cleanWalk(null, spots, lines)
    if (!walk.rooms.length) return { ok: false, why }
  }
  const marks: Record<string, number> = {}
  for (const x of walk.rooms.flatMap((r) => r.areas)) {
    const a = areas.find((y) => y.key === x.key)!, step = x.step === 'no' ? 0 : STEPS[x.step]
    const to = !step ? 0 : a.takes ? step : step >= TILED_PCT ? 100 : 50
    /* (nothing goes down) */
    if (to > a.base) marks[a.key] = to
  }
  /* each room's own part of it (one video: a very long one, in parts, doesn't say which) */
  const part = stretchOf(walk.rooms, lines)
  const read: Read = { how: files.length ? 'video' : 'said', said, note: walk.note, stops: walk.stops, short: walk.short, change: walk.change, unsure: walk.unsure.join(' '), done: areas.length ? '' : walk.rooms.map((r) => `${r.room}: ${r.say}`).join('\n'),
    rooms: walk.rooms.map((r, i) => ({ room: r.room, ours: r.ours, say: r.say, ...(vids.length === 1 && part[i] ? { clip: { of: '', ...part[i]! } } : {}), yes: r.areas.filter((a) => a.step !== 'no').map((a) => a.key), no: r.areas.filter((a) => a.step === 'no').map((a) => a.key) })) }
  if (!walk.rooms.length && !walk.note && !walk.stops && !walk.short && !walk.change && !walk.unsure.length) return { ok: false, why: areas.length ? 'It didn’t hear which walls or floors are done' : 'It didn’t hear what got done', deaf: true }
  /* a room's pictures, from the moments he talks about it */
  const live = !vids.length ? [] : stills?.length ? stills : vids.length === 1 ? await stillsAt(vids[0], walk.rooms.flatMap((r) => { const l = r.lines.map((k) => lines[k - 1]).filter(Boolean); if (!l.length) return []; const a = l[0].at, b = l[l.length - 1].to; return [a + (b - a) * 0.3, a + (b - a) * 0.7, ...l.slice(0, 5).map((x) => (x.at + x.to) / 2)] })).catch(() => []) : []
  const pics = live.length ? picsFor(walk.rooms, lines, live).flatMap((l, i) => l.map((x) => ({ key: roomKey(walk.rooms[i].room), file: new File([x.blob], `${walk.rooms[i].room}.jpg`, { type: 'image/jpeg' }) }))) : []
  return { ok: true, got: { marks, read, pics } }
}
/** nobody talks in it: what the pictures plainly show (Dec 27's way) */
async function seenOnly(job: Job, areas: Area[], files: File[], deaf: boolean): Promise<Filled> {
  const vids = files.filter(isVideoFile), each = Math.max(1, Math.floor(MOMENTS.length / Math.max(1, vids.length)))
  const at = each === MOMENTS.length ? MOMENTS : Array.from({ length: each }, (_, i) => (i + 0.5) / each)
  const frames: Blob[] = files.filter((f) => !isVideoFile(f)).slice(0, 2)
  for (const f of vids.slice(0, MOMENTS.length)) frames.push(...await videoFrames(f, at, 1024, 25_000).catch(() => []))
  if (!frames.length) return { ok: false, why: 'It couldn’t open the video', deaf: true }
  let read: Reading
  try { read = cleanReading(jsonIn(await askAI(updatePrompt(job, areas, '', frames.length), frames)), areas, frames.length) } catch (e: any) { return { ok: false, why: String(e?.message || 'It couldn’t read it just now').replace(/\.$/, ''), again: true } }
  if (!read.areas.length && !read.done && !read.note && !read.stops && !read.short && !read.change && !read.unsure) return { ok: false, why: deaf ? 'It couldn’t hear what you said in the video' : 'Nobody talks in the video, and it couldn’t tell from the pictures', deaf: true }
  const used = new Set<number>(), pics: Got['pics'] = []
  /* a picture is used once */
  for (const a of read.areas) if (a.pic && !used.has(a.pic) && vids.length) { used.add(a.pic); pics.push({ key: a.key, file: new File([frames[a.pic - 1]], `${areas.find((x) => x.key === a.key)?.name || 'Photo'}.jpg`, { type: 'image/jpeg' }) }) }
  return { ok: true, got: { marks: Object.fromEntries(read.areas.map((a) => [a.key, a.to])), read: { how: 'video', said: '', note: read.note, stops: read.stops, short: read.short, change: read.change, unsure: read.unsure, done: read.done }, pics } }
}

/** today's update, open in front of him, filled in from what he says */
export async function fillUpdate(job: Job, rooms: Room[], diary: DiaryEntry[] | undefined, day: string, said: string): Promise<Filled> {
  const pieces: Piece[] = [{ from: 0, to: 1, text: said.trim() }], go = (plain: boolean) => readWalk(job, rooms, diary, day, pieces, [], undefined, { plain })
  let r = await go(false)
  if (!r.ok && r.again) r = await go(true)
  if (!r.ok) return r
  Object.entries(r.got.marks).forEach(([k, v]) => setMark(job.id, day, k, v))
  /* ("not done" said now takes back a mark not saved yet) */
  r.got.read.rooms?.forEach((x) => x.no.forEach((k) => setMark(job.id, day, k, null)))
  setRead(job.id, day, r.got.read)
  return r
}
