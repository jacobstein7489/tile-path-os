/* (Dec 7) The same to-do twice is one. Every time a to-do is made (and when the data comes in), the open to-dos are
 * looked over: one person's, on one project, saying the same thing in nearly the same words ("Call Philip about the
 * grout color" and "Call Philip re the grout colors") are one — the older one stays; the other's notes, watchers and
 * details go into it, its day is the sooner of the two, urgent if either was, and its history says what was merged.
 * Another room, another number, another thing to do, another person or project: never merged. What the app keeps on
 * its own (a step, something to bring, a repeat, one on everyone's Today) is never touched */
import type { Task } from '@/tileos/data/work'

/* small words that don't change what a to-do is */
const STOP = new Set(['the', 'a', 'an', 'to', 'for', 'of', 'at', 'in', 'on', 'and', 'with', 'it', 'is', 'be', 'we', 'our', 'his', 'her', 'their', 'about', 're', 'regarding', 'from', 'by', 'this', 'that', 'please', 'pls', 'asap', 'need', 'needs', 'go', 'get'])
/** what a to-do says, as its words: lower case, no small words, plurals as one ("colors" is "color") */
export function wordsOf(title: string): string[] {
  const ws = (title || '').toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ')
    .filter((w) => w && !STOP.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w))
  return Array.from(new Set(ws))
}
/** the same thing in nearly the same words: most of the words the same (4 of 5), or every word of a short one in the
 *  other (3 words or more, and most of the other's) */
export function sameWords(a: string, b: string): boolean {
  const A = wordsOf(a), B = wordsOf(b)
  if (!A.length || !B.length) return false
  const both = A.filter((w) => B.includes(w)).length
  const j = both / new Set([...A, ...B]).size
  if (j >= 0.8) return true
  const [small, big] = A.length <= B.length ? [A, B] : [B, A]
  return small.length >= 3 && small.every((w) => big.includes(w)) && j >= 0.6
}

/** a to-do that can be one of twins: open, someone's, on a project, written by a person (not one the app keeps) */
export const twinable = (t: Task, skip?: Set<string>) => t.state === 'now' && !!t.owner && !!t.jobId && !t.step && !t.req && !t.everyone && !t.repeat && !(t.action && t.action.kind !== 'open-job') && !(t as { gc?: unknown }).gc && !skip?.has(t.id)
const first = (t: Task) => t.log?.[0]?.date || ''

/** merge the twins among these to-dos — the list without the ones merged in, and what was merged (to say so) */
export function mergeTwins(tasks: Task[], o: { now: string; isoOf: (label?: string) => string | undefined; skip?: Set<string> }): { tasks: Task[]; merged: { keep: string; gone: string; title: string }[] } {
  const merged: { keep: string; gone: string; title: string }[] = []
  const gone = new Set<string>()
  const open = tasks.map((t, i) => ({ t, i })).filter((x) => twinable(x.t, o.skip))
  for (let a = 0; a < open.length; a++) {
    for (let b = a + 1; b < open.length; b++) {
      const x = open[a], y = open[b]
      if (gone.has(x.t.id) || gone.has(y.t.id)) continue
      if (x.t.owner !== y.t.owner || x.t.jobId !== y.t.jobId || (x.t.tone === 'bad') !== (y.t.tone === 'bad')) continue
      if (!sameWords(x.t.title, y.t.title)) continue
      /* the older one stays: the first one made (new ones go on top of the list, so further down is older) */
      const fx = o.isoOf(first(x.t)) || '', fy = o.isoOf(first(y.t)) || ''
      const [keep, drop] = fx && fy && fx !== fy ? (fx < fy ? [x.t, y.t] : [y.t, x.t]) : x.i > y.i ? [x.t, y.t] : [y.t, x.t]
      into(keep, drop, o)
      gone.add(drop.id)
      merged.push({ keep: keep.id, gone: drop.id, title: drop.title })
    }
  }
  return { tasks: gone.size ? tasks.filter((t) => !gone.has(t.id)) : tasks, merged }
}
/** everything the other one had goes into the one that stays */
function into(keep: Task, drop: Task, o: { now: string; isoOf: (label?: string) => string | undefined }) {
  const notes = (drop.log || []).filter((l) => (l as { note?: boolean }).note)
  keep.log = [...(keep.log || []), ...notes, { date: o.now, who: 'system' as Task['owner'], text: `Merged in the same to-do: “${drop.title}”` }]
  const union = <T,>(a?: T[], b?: T[]) => Array.from(new Set([...(a || []), ...(b || [])]))
  if (drop.also?.length) keep.also = union(keep.also, drop.also).filter((p) => p !== keep.owner)
  if (drop.followers?.length) keep.followers = union(keep.followers, drop.followers).filter((p) => p !== keep.owner)
  if (drop.urgent) keep.urgent = true
  if (!keep.at && drop.at) keep.at = drop.at
  const dk = o.isoOf(keep.due), dd = o.isoOf(drop.due)
  if (dd && (!dk || dd < dk)) keep.due = drop.due
  if (drop.detail && drop.detail !== keep.detail && !(keep.detail || '').includes(drop.detail)) keep.detail = keep.detail ? `${keep.detail} · ${drop.detail}` : drop.detail
}

/** (Dec 8) someone a to-do talks to, glued to the next word when it was written ("Confirm designerbasement needs 4
 *  saddles"): the two apart — "Confirm designer: basement needs 4 saddles" — so it reads right and goes in the
 *  designer's card. Only those words, and only a whole word after it ("designers", "architectural" stay as they are) */
const GLUED = /\b(designer|architect|plumber|electrician|contractor|homeowner|installer|inspector)(?!s\b|ural|ure\b|ly\b|ship|ing\b|ed\b)(?=[a-z]{4,}\b)/gi
export function ungluedTitle(title: string): string | null {
  const t = title || ''
  const fixed = t.replace(GLUED, '$1: ')
  return fixed !== t ? fixed : null
}
