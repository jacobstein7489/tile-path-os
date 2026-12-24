/* A to-do read by the company's AI (Dec 18, Jacob: "you got to implement a very good AI system that really understands
 * the tasks and can give the proper action"). Two things, read from its words:
 *   - its line on a list: a few words that fit one line on a phone ("Book the grout crew") — the whole words are in its
 *     window. "If a task has more than one line, it's over."
 *   - what its button does: Done. Only a real order of tile or materials from a store is Order (the PO — making it is
 *     doing it). No more guessing a word and a chain of steps from its words ("Ordered" → how it comes → "Came in?").
 * Read once, a few at a time, when the AI is on; new words are read again. Without the AI: its line from its first
 * words (fitLine), and Done. */
import * as React from 'react'
import { useStore } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import type { Task, Cat } from '@/tileos/data/work'

/** what fits one line on a phone, beside its button — longer words get a short line */
export const LINE = 24
/** (was: long enough to need a short name) */
export const LONG = LINE
const tried = new Set<string>()
const SMALL = new Set(['and', 'or', 'the', 'a', 'an', 'to', 'for', 'of', 'with', 'at', 'on', 'in', 'from', 'by', 'about', 'if', 'that', 'so', 'but', '&', '-', '–', '·', '/'])
/** without the AI: its first sentence or clause, if that's short enough and says something (two words at least) —
 *  else nothing. "Yakov, please call the plumber": who it's for isn't the to-do — "Call the plumber" */
export function shortFrom(title: string): string | undefined {
  const out = firstWords(title)
  return out && out.length < title.length && out.length <= 34 && out.split(/\s+/).length >= 2 ? out : undefined
}
function firstWords(title: string): string {
  let t = title.trim()
  const named = t.match(/^([A-Z][a-z]+),\s+(.+)$/)
  if (named) t = named[2]
  t = t.replace(/^(please|pls)\s+/i, '').replace(/^(we\s+|i\s+)?(need|have|got)\s+to\s+/i, '').replace(/^(make sure|remember)\s+(to\s+)?/i, '').replace(/^(to ?do|reminder|note)\s*[:\-–]\s*/i, '')
  const first = t.split(/(?<=[a-z0-9)])[.?!;]\s|\s[-–—]\s|,\s/i)[0].trim()
  return first.charAt(0).toUpperCase() + first.slice(1)
}
/** (Dec 18) one line, without the AI: the words as they are when they fit; else their first sentence or clause; still
 *  too long, the words up to where the line ends — never a word cut in half, never a "…", never ending on "and" */
export function fitLine(title: string, max = LINE): string {
  const t = (title || '').trim()
  if (t.length <= max) return t
  const first = firstWords(t)
  if (first.length <= max && first.split(/\s+/).length >= 2) return first
  const words = first.split(/\s+/)
  const out: string[] = []
  for (const w of words) {
    if ([...out, w].join(' ').length > max) break
    out.push(w)
  }
  while (out.length > 1 && SMALL.has(out[out.length - 1].toLowerCase())) out.pop()
  return out.length >= 2 ? out.join(' ').replace(/[,:;]$/, '') : first
}
/** (Dec 18) the words for its one line until the AI's short line is in: as they are when they're short; else their
 *  first sentence or clause (the line shows what fits of it, whole words only) */
export const lineWords = (title: string) => ((title || '').length <= LINE ? title : firstWords(title) || title)
/** a to-do someone made (by hand, by voice, from a message) — not the app's own (a step, a PO's, something asked for
 *  from the site, the GC's): those have their own button */
export const handMade = (t: Task) => !t.step && !t.action && !t.req && !/^(the )?gc$/i.test((t.waitingOn || '').trim())

type Read = { short?: string; head?: string; gist?: string; act: 'done' | 'order'; kind?: Cat; who?: string; same?: string; say?: string }
/** (Dec 21) the reading gets better: every open to-do is read again once (its kind, who, the same as another). (Dec 23)
 *  Its window's few words too: read again once */
export const AIV = 3
const KINDS: Cat[] = ['see', 'tell', 'follow', 'crew', 'material', 'do']
/** the company's AI reads a few at once: its line, its button, what kind it is, who to ask, the same as another, and
 *  what to send them */
async function aiRead(list: { t: Task; place: string }[], others: { t: Task; place: string }[]): Promise<Map<string, Read> | undefined> {
  const ai = (REAL as any).ai as undefined | ((p: string, pages: Blob[], signal?: AbortSignal, o?: { fast?: boolean }) => Promise<string>)
  if (!ai) return undefined
  const clean = (x: string) => x.replace(/[\n\r|]+/g, ' ').trim()
  const last = (t: Task) => [...(t.log || [])].reverse().find((l) => l.who !== 'system' && !/^(Created|Moved|Set for|Handed|Marked|Back on)/i.test(l.text))?.text
  const row = ({ t, place }: { t: Task; place: string }) => `${t.id} | ${clean(place || 'Company')} | ${clean(t.title)}${t.detail ? ` (${clean(t.detail).slice(0, 400)})` : ''}${t.where && t.where.trim() !== place ? ` {where: ${clean(t.where).slice(0, 80)}}` : ''}${last(t) && last(t)!.length <= 160 ? ` [last note: ${clean(last(t)!)}]` : ''}`
  const prompt = [
    'You read the to-do list of Cobblestone, a tile installation company in New Jersey. Its people: the office, a site manager who goes to the jobs, installers (Philip, Manuel…). Its customers are GCs and homeowners; a designer picks the tile with the client. It orders tile and setting materials (thinset, grout, drains, trim) from stores with purchase orders.',
    'For each to-do below, answer one line of JSON, in the same order, and nothing else:',
    '{"id":"<its id>","line":"<the short line>","title":"<its title>","note":"","act":"done","kind":"see","who":"","same":"","say":""}',
    `line: the to-do as one line on a phone: at most ${LINE} letters. Use its own words, in its own order: only leave words out, never change a word for another one (keep "figure out", never make it "find"). Keep people's names, numbers and tile codes. Leave out the project's name (it shows beside it). No period.`,
    'act: "order" only when the to-do itself is to buy or order tile or materials from a store or supplier (a purchase order). Everything else is "done": telling, asking, calling or texting someone, scheduling or booking installers, checking, measuring, fixing, picking up or dropping off, paying, meeting, sending a picture. When unsure: "done".',
    'kind, what it really takes: "see" = go to the job and check, look, measure, inspect someone\'s work, see if the job is ready; "tell" = ask or tell someone something (a question for the designer, the GC, the client, an installer, a store): a call or a message; "follow" = someone else has to do it now (the framer fixes the floor, the plumber moves a drain) and it only needs checking on; "crew" = book installers, a return visit, touch-ups; "material" = order, buy, pick up or bring tile or materials; "do" = anything else, at the desk. Read the last note too: it can change what it takes now.',
    'title: the title of its window: what has to be done, in a few clear words (at most 50 letters), the best words for it, said once. Keep names, numbers and tile codes. A capital first letter, no period, no project name.',
    'note: anything else it takes to do it that the title doesn\'t say (the room or wall, a date, a size, what\'s missing), in at most 70 letters, plain words. Never the title again, never the project\'s name. Nothing more to say: "".',
    'who: for "tell" and "follow" only: who, as short as it can be: the name when the words have one (Donna, Philip, Hoffman), else the role (the designer, the GC, the framer, the client, the plumber). Else "".',
    'same: when this to-do is really the same work as another one on the same project (in the list below or in the other open to-dos), that one\'s id. Else "".',
    'say: for "tell" only: the message to send them, short and friendly, in plain words, a question when it is one ("Which trim for the foyer tile?"). Else "".',
    '',
    'To-dos (id | project | words):',
    ...list.map(row),
    ...(others.length ? ['', 'The other open to-dos on these projects (for "same" only):', ...others.map(row)] : []),
  ].join('\n')
  const text = await ai(prompt, [], undefined, { fast: true })
  const ids = new Set(list.map((x) => x.t.id))
  const known = new Set([...list, ...others].map((x) => x.t.id))
  const out = new Map<string, Read>()
  const str = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/^["“']|["”']$/g, '').trim() : '')
  for (const m of text.matchAll(/\{[^{}]*\}/g)) {
    let j: any
    try { j = JSON.parse(m[0]) } catch { continue }
    if (!j || typeof j.id !== 'string' || !ids.has(j.id)) continue
    const line = str(j.line).replace(/\.$/, '')
    const head = str(j.title).replace(/\.$/, '').slice(0, 70)
    const note = str(j.note).replace(/\s+/g, ' ').slice(0, 110)
    const kind = KINDS.includes(j.kind) ? (j.kind as Cat) : undefined
    const same = str(j.same)
    out.set(j.id, {
      short: line ? fitLine(line, 34) : undefined,
      head: head || undefined,
      gist: note && note.toLowerCase() !== head.toLowerCase() ? note : undefined,
      act: j.act === 'order' ? 'order' : 'done',
      kind,
      who: kind === 'tell' || kind === 'follow' ? str(j.who).slice(0, 40) || undefined : undefined,
      same: same && same !== j.id && known.has(same) ? same : undefined,
      say: kind === 'tell' ? str(j.say).slice(0, 200) || undefined : undefined,
    })
  }
  return out.size ? out : undefined
}
export function ShortNames() {
  const tasks = useStore((s) => s.tasks)
  const busy = React.useRef(false)
  React.useEffect(() => {
    if (busy.current) return
    const need = tasks.filter((t) => t.state !== 'done' && ((t.aiv || 0) < AIV || !t.act) && handMade(t) && !tried.has(t.id + t.title)).slice(0, 10)
    if (!need.length) return
    need.forEach((t) => tried.add(t.id + t.title))
    busy.current = true
    const jobs = useStore.getState().jobs
    void (async () => {
      let read: Map<string, Read> | undefined
      /* the other open to-dos on the same projects: to see when two are really the same */
      const ids = new Set(need.map((t) => t.id))
      const jobsOf = new Set(need.map((t) => t.jobId).filter(Boolean))
      const others = tasks.filter((t) => !ids.has(t.id) && t.state !== 'done' && jobsOf.has(t.jobId) && handMade(t)).slice(0, 40)
      try { read = await aiRead(need.map((t) => ({ t, place: jobs[t.jobId]?.name || '' })), others.map((t) => ({ t, place: jobs[t.jobId]?.name || '' }))) } catch { read = undefined }
      busy.current = false
      if (!read) return
      useStore.getState().commit((st) => {
        need.forEach((t0) => {
          const x = st.tasks.find((y) => y.id === t0.id)
          const r = read!.get(t0.id)
          /* its words changed while it was being read: read again */
          if (!x || !r || x.title !== t0.title) return
          x.act = r.act
          if (r.short && r.short.length < x.title.length) x.short = r.short
          else delete x.short
          if (r.head) x.head = r.head
          else delete x.head
          if (r.gist) x.gist = r.gist
          else delete x.gist
          const ai = { ...(r.kind ? { kind: r.kind } : {}), ...(r.who ? { who: r.who } : {}), ...(r.same ? { same: r.same } : {}), ...(r.say ? { say: r.say } : {}) }
          if (Object.keys(ai).length) x.ai = ai
          else delete x.ai
          x.aiv = AIV
        })
      }, undefined, { undo: false })
    })()
  }, [tasks])
  return null
}
