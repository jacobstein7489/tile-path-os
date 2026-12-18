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
import type { Task } from '@/tileos/data/work'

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

type Read = { short?: string; act: 'done' | 'order' }
/** the company's AI reads a few at once: its line and its button, for each */
async function aiRead(list: { t: Task; place: string }[]): Promise<Map<string, Read> | undefined> {
  const ai = (REAL as any).ai as undefined | ((p: string, pages: Blob[], signal?: AbortSignal, o?: { fast?: boolean }) => Promise<string>)
  if (!ai) return undefined
  const clean = (x: string) => x.replace(/[\n\r|]+/g, ' ').trim()
  const prompt = [
    'You read the to-do list of Cobblestone, a tile installation company in New Jersey. Its people: the office, a site manager, installers (Philip, Manuel…). Its customers are GCs and homeowners. It orders tile and setting materials (thinset, grout, drains, trim) from stores with purchase orders.',
    'For each to-do below, answer one line of JSON, in the same order, and nothing else:',
    '{"id":"<its id>","line":"<the short line>","act":"done"}',
    `line: the to-do as one line on a phone: at most ${LINE} letters, 2 to 5 words. Start with the verb when there is one. Keep people's names, numbers and tile codes. Leave out the project's name (it shows beside it). Use "&" for "and" if it helps it fit. No period.`,
    'act: "order" only when the to-do itself is to buy or order tile or materials from a store or supplier (a purchase order). Everything else is "done": telling, asking, calling or texting someone, scheduling or booking installers, checking, measuring, fixing, picking up or dropping off, paying, meeting, sending a picture. When unsure: "done".',
    '',
    'To-dos (id | project | words):',
    ...list.map(({ t, place }) => `${t.id} | ${clean(place || 'Company')} | ${clean(t.title)}${t.detail && t.detail.length <= 160 ? ` (${clean(t.detail)})` : ''}`),
  ].join('\n')
  const text = await ai(prompt, [], undefined, { fast: true })
  const ids = new Set(list.map((x) => x.t.id))
  const out = new Map<string, Read>()
  for (const m of text.matchAll(/\{[^{}]*\}/g)) {
    let j: any
    try { j = JSON.parse(m[0]) } catch { continue }
    if (!j || typeof j.id !== 'string' || !ids.has(j.id)) continue
    const line = typeof j.line === 'string' ? j.line.trim().replace(/^["“']|["”'.]$/g, '').trim() : ''
    out.set(j.id, { short: line ? fitLine(line, 34) : undefined, act: j.act === 'order' ? 'order' : 'done' })
  }
  return out.size ? out : undefined
}
export function ShortNames() {
  const tasks = useStore((s) => s.tasks)
  const busy = React.useRef(false)
  React.useEffect(() => {
    if (busy.current) return
    const need = tasks.filter((t) => t.state !== 'done' && !t.act && handMade(t) && !tried.has(t.id + t.title)).slice(0, 10)
    if (!need.length) return
    need.forEach((t) => tried.add(t.id + t.title))
    busy.current = true
    const jobs = useStore.getState().jobs
    void (async () => {
      let read: Map<string, Read> | undefined
      try { read = await aiRead(need.map((t) => ({ t, place: jobs[t.jobId]?.name || '' }))) } catch { read = undefined }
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
        })
      }, undefined, { undo: false })
    })()
  }, [tasks])
  return null
}
