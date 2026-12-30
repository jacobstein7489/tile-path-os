/* (Dec 29, 11:14, Jacob: "When you walk on the job, you take a video. It didn't catch as accurate. Like I said clearly… family
 * room… the floor was done, but the border wasn't done") What he says walking a job, turned into where each room is up to.
 *   what he said, cut into lines with the moment he said each one
 *   the AI goes through them room by room, and may not leave out one that says something is done, or isn't
 *   the plain ones ("the floor is done but the border isn't") are read here too, without the AI: one it missed is put back,
 *   one it got backwards is put right
 *   one picture for a room: the moment he talks about it, the sharpest one
 * Plain words in, plain data out: nothing here asks the AI or reads the app's store */

/** a stretch of what he said: when, in seconds from the start of the video */
export type Piece = { from: number; to: number; text: string }
export type Line = { at: number; to: number; text: string }
/** a wall or floor of the job: its room, its name, where it is now */
export type Spot = { key: string; room: string; surface: string; now: string }
export type Step = 'prep' | 'started' | 'half' | 'tiled' | 'done' | 'no'
/** one room he talked about: our name for it (or his, when it isn't on the job), what he said about it, and its walls and floors */
export type WalkRoom = { room: string; /** one of the job's rooms */ ours: boolean; say: string; lines: number[]; areas: { key: string; step: Step }[] }
export type Walk = { rooms: WalkRoom[]; note: string; stops: string; short: string; change: string; /** lines nobody can place: his own words */ unsure: string[] }

const tidy = (v: unknown, n = 400) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '')

/* ---------------- his words, a line at a time ---------------- */
/** each piece in sentences, each with about when he said it */
export function linesOf(pieces: Piece[]): Line[] {
  const out: Line[] = []
  for (const p of pieces) {
    const t = p.text.replace(/\s+/g, ' ').trim()
    if (!t) continue
    const said = t.match(/[^.!?]+(?:[.!?]+|$)/g)?.map((x) => x.trim()).filter(Boolean) || [t]
    let done = 0
    for (const x of said) {
      const a = p.from + (p.to - p.from) * (done / t.length)
      done += x.length + 1
      out.push({ at: a, to: Math.min(p.to, p.from + (p.to - p.from) * (done / t.length)), text: x })
    }
  }
  return out
}

/* ---------------- what the AI is asked ---------------- */
export function walkPrompt(job: string, spots: Spot[], lines: Line[]): string {
  const rooms = Array.from(new Set(spots.map((x) => x.room)))
  const list = rooms.flatMap((r) => [r, ...spots.map((x, i) => ({ x, i })).filter(({ x }) => x.room === r).map(({ x, i }) => `  ${i + 1}. ${x.surface}: ${x.now}`)])
  return [
    `The manager of Cobblestone, a tile installation company, walked through a job, "${job}", and said out loud what is done in each room. Turn what he said into today's update.`,
    '',
    ...(spots.length ? ['The rooms of the job. Under each, its walls and floors: a number, a name, and where it is now.', ...list] : ['The job has no list of rooms yet. Use his own names for them.']),
    '',
    'What he said, line by line (written down by a machine from a noisy job site, so a word can be a little wrong):',
    ...lines.map((l, i) => `[${i + 1}] ${l.text}`),
    '',
    'Go through his lines in order. He walks from room to room: a line is about the room he named last, until he names another.',
    'Give one entry for each room he talks about, in the order he got to them:',
    `- "room": ${spots.length ? 'the name from the list that he means. When it is not on the list, his own name for it' : 'his name for it'}`,
    '- "say": what he said about it in short plain sentences, with nothing left out: what is done, what is not, what is next. Like: "Floor is done. The border isn’t done yet."',
    '- "lines": the numbers of his lines about it',
    ...(spots.length ? [
      '- "areas": each of its walls and floors he says something about, by its number, and its step:',
      '    "done": finished. He says done, finished, complete, all set, grouted. (If he also says the grout is left, it is "tiled")',
      '    "tiled": all its tile is in and the grout is left',
      '    "half": about half its tile is in',
      '    "started": some tile is in, less than half',
      '    "prep": getting ready for tile (skim coat, waterproofing, leveling, backer board)',
      '    "no": he says it is NOT done, not started, or still has to be done',
    ] : []),
    '',
    'Rules:',
    '- Every line that says something is done, or is not done, has to end up in a room’s "say". Never leave one out.',
    ...(spots.length ? [
      '- One sentence can say two things. "The floor was done but the border wasn’t" is the floor "done" and the border "no".',
      '- His words differ from the list. "Powder" is the powder room, "primary" is the master, "the border" is the one with border in its name, "the walls" is every wall of that room, "the shower" is the shower’s walls and its floor. "The whole bathroom is done" is every wall and floor in it.',
      '- Pick the room on the list that fits best. Only when two fit the same, or none does, put the number of that line in "unsure" too.',
    ] : []),
    '- Only what he said. Never add a wall or a floor he did not talk about.',
    '',
    'Also, for the whole job, in a few plain words, or empty when he said nothing about it:',
    '- "note": anything else the office should know that is not about one room',
    '- "stops": what stops the work, or will tomorrow',
    '- "short": material that is short or missing',
    '- "change": something the client or the contractor asked to change',
    '',
    'Answer with only this JSON:',
    `{"rooms":[{"room":"","say":"","lines":[1,2]${spots.length ? ',"areas":[{"n":1,"step":"done"},{"n":2,"step":"no"}]' : ''}}],"note":"","stops":"","short":"","change":"","unsure":[]}`,
  ].join('\n')
}

/* ---------------- which room, which wall ---------------- */
const SAME: Record<string, string> = { bathroom: 'bath', bathrooms: 'bath', baths: 'bath', restroom: 'bath', washroom: 'bath', primary: 'master', entrance: 'entry', entryway: 'entry', foyer: 'entry', hallway: 'hall', halls: 'hall', girl: 'girls', boy: 'boys', "girl's": 'girls', "boy's": 'boys', kid: 'kids', "kid's": 'kids', upstairs: 'top', upper: 'top', downstairs: 'bottom', lower: 'bottom', cellar: 'basement', first: '1', '1st': '1', one: '1', second: '2', '2nd': '2', two: '2', third: '3', '3rd': '3', three: '3', fourth: '4', '4th': '4', four: '4', washer: 'laundry', 'mud-room': 'mudroom', walls: 'wall', floors: 'floor', borders: 'border', showers: 'shower', niches: 'niche', saddles: 'saddle', steps: 'stairs', stair: 'stairs' }
const PLAIN = new Set(['room', 'the', 'a', 'of', 'in', 'on', 'and', 'area', 'level', 'fl', 'floor', 'number', 'no', 'unit', 'sf', 'tile'])
const wordsOf = (x: string) => x.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[’‘]/g, "'").replace(/family-room/g, 'family room').replace(/mud room/g, 'mudroom').replace(/back splash/g, 'backsplash').replace(/#\s*(\d+)/g, ' $1 ').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean).map((w) => SAME[w] || w)
/** the words that tell a room from the others: "Powder bathroom #1" is powder, 1 (and it's a bath) */
const marksOf = (room: string) => { const w = wordsOf(room).filter((x) => !PLAIN.has(x) && !/^\d+x\d+$/.test(x)); return { own: w.filter((x) => x !== 'bath' && !/^\d+$/.test(x)), nums: w.filter((x) => /^\d+$/.test(x)), bath: w.includes('bath') } }

/** the job's room he names in a line: the one all of whose words are there. Two that fit the same: none */
export function roomIn(text: string, rooms: string[]): string | null {
  const said = wordsOf(text), has = (w: string) => said.includes(w)
  const fit = rooms.map((room) => {
    const m = marksOf(room), n = m.own.filter(has).length
    if (!m.own.length) return { room, score: m.bath && has('bath') ? (m.nums.length ? (m.nums.some(has) ? 2 : 0.4) : 1) : 0 }
    if (n < m.own.length && n < 1) return { room, score: 0 }
    const near = n / m.own.length
    /* "master" alone can be the bedroom: with "bath" it's surer. Its number, when he says one */
    return { room, score: near * 2 + (m.bath && has('bath') ? 0.6 : 0) + (m.nums.length && m.nums.some(has) ? 0.8 : 0) - (m.nums.length && !m.nums.some(has) ? 0.1 : 0) - (m.bath && !has('bath') && said.some((w) => ['bedroom', 'closet', 'hall'].includes(w)) ? 1 : 0) + n * 0.05 }
  }).filter((x) => x.score >= 1).sort((a, b) => b.score - a.score)
  if (!fit.length) return null
  return fit.length > 1 && fit[0].score - fit[1].score < 0.05 ? null : fit[0].room
}

/** the kinds of walls and floors, by the words for them (the narrower first) */
const KINDS: { said: RegExp; is: (n: string) => boolean }[] = [
  { said: /\bshower floor\b|\bshower pan\b/, is: (n) => /shower.*(floor|pan)|\bpan\b/.test(n) },
  { said: /\bshower wall/, is: (n) => /shower.*wall|wall.*shower|\bsurround\b/.test(n) },
  { said: /\bborder/, is: (n) => /border/.test(n) },
  { said: /\bniche/, is: (n) => /niche/.test(n) },
  { said: /\bback ?splash/, is: (n) => /splash/.test(n) },
  { said: /\bsaddle|\bthreshold/, is: (n) => /saddle|threshold/.test(n) },
  { said: /\bceiling/, is: (n) => /ceiling/.test(n) },
  { said: /\bbench|\bseat/, is: (n) => /bench|seat/.test(n) },
  { said: /\bcurb/, is: (n) => /curb/.test(n) },
  { said: /\bfireplace/, is: (n) => /fireplace/.test(n) },
  { said: /\bstairs?|\bsteps?\b|\brisers?|\btreads?/, is: (n) => /stair|step|riser|tread/.test(n) },
  { said: /\bwalls?\b/, is: (n) => /wall|wainscot|surround/.test(n) && !/floor/.test(n) },
  { said: /\bfloors?\b/, is: (n) => /floor/.test(n) && !/shower|border|pan\b/.test(n) },
]
const NOT = /\b(not|isn't|isnt|wasn't|wasnt|aren't|arent|weren't|werent|hasn't|hasnt|haven't|havent|didn't|didnt|ain't|aint|never|still (needs?|has|have|got)|needs? to|has to|have to|left to|yet to|nobody|without)\b/
const DONE = /\b(done|finished|complete|completed|all set|grouted|good to go)\b/
const TILED = /\b(tiled|tile is in|tile's in|tile's all in|tile is all in)\b/
const HALF = /\b(half|halfway|50 percent|fifty percent)\b/
const STARTED = /\b(started|starting|in progress|working on|began)\b/
const PREPPED = /\b(prepped|prep is|skim ?coat(ed)?|waterproof(ed|ing)?|leveled|membrane)\b/
const GROUT_LEFT = /\b(needs? grout|has to be grouted|have to be grouted|not grouted|isn't grouted|wasn't grouted|just the grout|only the grout|grout is left|no grout|before grout)\b/
const ALL = /\b(everything|whole|entire|all of it|completely|the bath is|the room is)\b/

export type Plain = { room: string; kind: 'one' | 'all'; keys: string[]; step: Step; line: number }
/** what the plain sentences say, by themselves: a room, a wall or a floor of it, done or not */
export function plainSaid(lines: Line[], spots: Spot[]): Plain[] {
  const rooms = Array.from(new Set(spots.map((x) => x.room))), out: Plain[] = []
  let room: string | null = null
  lines.forEach((l, i) => {
    const text = l.text.toLowerCase().replace(/[’‘]/g, "'")
    let held: string[] = []
    for (const part of text.split(/[,;.!?]|\bbut\b|\bexcept\b|\bhowever\b|\bthough\b|\bso\b|\bthen\b|\band (?=(?:the|its|it's|this|all|both|we|they|also)\b)/)) {
      const said = part.trim()
      if (!said) continue
      const named = roomIn(said, rooms)
      if (named) { if (named !== room) held = []; room = named }
      else if (roomish(said) && !rooms.some((r) => marksOf(r).own.some((w) => wordsOf(said).includes(w)))) { room = null; held = [] }
      if (!room) continue
      const here = spots.filter((x) => x.room === room)
      let rest = said
      const keys: string[] = []
      for (const k of KINDS) if (k.said.test(rest)) { const all = here.filter((x) => k.is(x.surface.toLowerCase())), plain = all.filter((x) => !/shower|tub|accent/i.test(x.surface)); (plain.length && !/shower|tub|accent/.test(k.said.source) ? plain : all).forEach((x) => { if (!keys.includes(x.key)) keys.push(x.key) }); rest = rest.replace(new RegExp(k.said.source, 'g'), ' ') }
      /* ("the walls" where there are walls and shower walls: the walls) */
      const no = NOT.test(said), left = GROUT_LEFT.test(said)
      const step: Step | null = left ? 'tiled' : DONE.test(said) ? (no ? 'no' : HALF.test(said) ? 'half' : 'done') : TILED.test(said) ? (no ? 'no' : HALF.test(said) ? 'half' : 'tiled') : HALF.test(said) ? 'half' : STARTED.test(said) ? (no ? 'no' : 'started') : PREPPED.test(said) ? (no ? 'no' : 'prep') : no && keys.length && /(n't|not|not yet)$/.test(said) ? 'no' : null
      if (!step) { if (keys.length) held = [...held, ...keys]; continue }
      const on = [...held, ...keys]
      held = []
      if (on.length) out.push({ room, kind: 'one', keys: Array.from(new Set(on)), step, line: i + 1 })
      else if (here.length && !saysOther(rest) && (named || ALL.test(said))) out.push({ room, kind: 'all', keys: here.map((x) => x.key), step, line: i + 1 })
    }
  })
  return out
}
/** a room is named, one or another ("the den") */
const roomish = (t: string) => /\b(room|bath|bathroom|kitchen|den|closet|garage|office|bedroom|hallway|pantry|laundry|foyer|entry|entrance|basement|porch|playroom|library|study)\b/.test(t)
/** something else is done, not the tile ("the plumbing is done") */
const saysOther = (t: string) => /\b(plumb\w*|electric\w*|paint\w*|sheetrock|drywall|framing|cabinets?|vanity|toilet|door|doors|window\w*|glass|counter ?tops?|trim|carpentry|delivery|walkthrough|measure\w*)\b/.test(t)

/* ---------------- the answer, checked ---------------- */
const STEPS = new Set<Step>(['prep', 'started', 'half', 'tiled', 'done', 'no'])
/** the AI's answer against the job and against his plain sentences */
export function cleanWalk(raw: any, spots: Spot[], lines: Line[]): Walk {
  const names = Array.from(new Set(spots.map((x) => x.room))), rooms: WalkRoom[] = []
  const nums = (v: unknown) => (Array.isArray(v) ? v : []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= lines.length)
  const oursOf = (name: string, keys: string[]) => names.find((n) => n.toLowerCase() === name.toLowerCase()) || (keys.length ? spots.find((x) => x.key === keys[0])!.room : roomIn(name, names))
  const put = (name: string, ours: boolean) => { let r = rooms.find((x) => x.room.toLowerCase() === name.toLowerCase()); if (!r) { r = { room: name, ours, say: '', lines: [], areas: [] }; rooms.push(r) } return r }
  const mark = (key: string, step: Step, over = false) => { const sp = spots.find((x) => x.key === key); if (!sp) return; const r = put(sp.room, true), was = r.areas.find((x) => x.key === key); if (!was) r.areas.push({ key, step }); else if (over) was.step = step }
  for (const x of Array.isArray(raw?.rooms) ? raw.rooms : []) {
    const name = tidy(x?.room, 60)
    const areas = (Array.isArray(x?.areas) ? x.areas : []).map((a: any) => ({ sp: spots[Number(a?.n) - 1], step: String(a?.step || '').trim().toLowerCase() as Step })).filter((a: { sp?: Spot; step: Step }) => a.sp && STEPS.has(a.step)) as { sp: Spot; step: Step }[]
    if (!name && !areas.length) continue
    const ours = oursOf(name, areas.map((a) => a.sp.key)), r = put(ours || name.charAt(0).toUpperCase() + name.slice(1), !!ours)
    const say = tidy(x?.say)
    if (say && !r.say.includes(say)) r.say = [r.say, say].filter(Boolean).join(' ')
    r.lines = Array.from(new Set([...r.lines, ...nums(x?.lines)]))
    areas.forEach((a) => mark(a.sp.key, a.step))
  }
  /* his plain sentences: one it missed is put back; one it has backwards is put right */
  const plain = plainSaid(lines, spots), last = new Map<string, Plain>()
  plain.forEach((p) => p.keys.forEach((k) => { const was = last.get(k); if (!was || p.kind === 'one' || was.kind === 'all') last.set(k, p) }))
  last.forEach((p, key) => {
    const has = rooms.flatMap((r) => r.areas).find((a) => a.key === key)
    if (!has) mark(key, p.step)
    else if (p.kind === 'one' && (has.step === 'no') !== (p.step === 'no')) mark(key, p.step, true)
    const r = rooms.find((x) => x.room === p.room)
    if (r && !r.lines.includes(p.line)) r.lines.push(p.line)
  })
  /* a room put back has his own words */
  rooms.forEach((r) => { r.lines.sort((a, b) => a - b); if (!r.say) r.say = r.lines.map((n) => { const t = lines[n - 1].text; return t.charAt(0).toUpperCase() + t.slice(1) }).join(' ').slice(0, 400) })
  const placed = new Set(rooms.flatMap((r) => r.lines))
  const unsure = Array.from(new Set(nums(raw?.unsure))).filter((n) => !placed.has(n)).map((n) => lines[n - 1].text)
  return { rooms: rooms.filter((r) => r.say || r.areas.length), note: tidy(raw?.note), stops: tidy(raw?.stops), short: tidy(raw?.short), change: tidy(raw?.change), unsure }
}

/* ---------------- one picture for a room ---------------- */
export type Still = { at: number; blob: Blob; /** a tiny copy of it (12 by 12), to tell two of the same thing */ px?: number[] }
const differ = (a: Still, b: Still) => (a.px && b.px ? a.px.reduce((n, x, i) => n + Math.abs(x - b.px![i]), 0) / a.px.length : 0)
/** (Dec 29, 18:54, Jacob: "literally have the videos and pictures from each area") a room's pictures: the best one, and up to two more
 *  from where he talks about something else in it, only when they show something else (11:17: "6 pictures of the exact same thing") */
export function picsFor(rooms: Pick<WalkRoom, 'lines'>[], lines: Line[], stills: Still[], most = 3): Still[][] {
  const first = stillsFor(rooms, lines, stills), used = new Set(first), next = nextRoom(rooms, lines)
  return rooms.map((r, i) => {
    if (!first[i]) return []
    const out = [first[i]!]
    for (const n of r.lines) {
      const l = lines[n - 1]
      if (!l || out.length >= most) continue
      const near = stills.filter((x) => !used.has(x) && x.at >= l.at && x.at <= Math.min(l.to + 1.5, next(n))).sort((a, b) => b.blob.size - a.blob.size).find((x) => out.every((y) => Math.abs(x.at - y.at) >= 1.4 && differ(x, y) > 14))
      if (near) { used.add(near); out.push(near) }
    }
    return out.sort((a, b) => (a === first[i] ? -1 : b === first[i] ? 1 : a.at - b.at))
  })
}
/** when he's in another room, after a line (its pictures aren't this room's) */
const nextRoom = (rooms: Pick<WalkRoom, 'lines'>[], lines: Line[]) => (n: number): number => { const own = rooms.find((r) => r.lines.includes(n)); for (let i = n + 1; i <= lines.length; i++) if (!own?.lines.includes(i) && rooms.some((r) => r.lines.includes(i))) return lines[i - 1].at; return Infinity }
/** each room's part of the video: from when he gets to it till he gets to the next one (where he talks about it the longest) */
export function stretchOf(rooms: Pick<WalkRoom, 'lines'>[], lines: Line[]): ({ from: number; to: number } | undefined)[] {
  const whose = lines.map((_, i) => rooms.findIndex((r) => r.lines.includes(i + 1)))
  return rooms.map((_, k) => {
    let best: { from: number; to: number } | undefined
    for (let i = 0; i < lines.length; i++) {
      if (whose[i] !== k) continue
      let j = i
      /* (a line nobody could place, in the middle of it, is still there) */
      while (j + 1 < lines.length && (whose[j + 1] === k || whose[j + 1] < 0)) j++
      const next = lines[j + 1], from = Math.max(0, lines[i].at - 1), to = Math.max(from + 3, next ? next.at : lines[j].to + 3)
      if (!best || to - from > best.to - best.from) best = { from: Math.round(from * 10) / 10, to: Math.round(to * 10) / 10 }
      i = j
    }
    return best
  })
}
/** (11:17, "it made 6 pictures of the exact same thing") the moment he talks about it: the sharpest there (a blurred one is
 *  smaller), never one another room has */
export function stillsFor(rooms: Pick<WalkRoom, 'lines'>[], lines: Line[], stills: Still[]): (Still | undefined)[] {
  const used = new Set<Still>(), next = nextRoom(rooms, lines)
  return rooms.map((r) => {
    const own = r.lines.map((n) => lines[n - 1]).filter(Boolean)
    if (!own.length || !stills.length) return undefined
    const a = Math.min(...own.map((l) => l.at)), b = Math.max(...own.map((l) => l.to))
    const near = stills.filter((x) => !used.has(x) && x.at >= a - 0.5 && x.at <= Math.min(b + 1.5, next(Math.max(...r.lines))))
    const pick = (near.length ? [...near].sort((x, y) => y.blob.size - x.blob.size) : [...stills].filter((x) => !used.has(x)).sort((x, y) => Math.abs(x.at - (a + b) / 2) - Math.abs(y.at - (a + b) / 2)).slice(0, 1).filter((x) => Math.abs(x.at - (a + b) / 2) < 8))[0]
    if (pick) used.add(pick)
    return pick
  })
}
