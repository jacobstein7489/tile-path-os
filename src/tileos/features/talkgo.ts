/* Today in three parts (Dec 3) — every line on Today is one of three things:
 *   Talk to   someone to tell, ask or check with: one card per person (an installer, the GC of a job, the client, a
 *             supplier), everything for them from every job in it — one call, or one stop when you see them
 *   Go to     somewhere to be: one card per address — what to see, measure or check there (the route for the day)
 *   Do        the rest: the office work, the daily updates, the crew list
 * Who a to-do is with comes from its words ("Tell Philip…", "Ask the GC…", "Call Infinity…", "the installer" = that
 * job's installer); where it is, from its project. Nothing here reads the store — the caller hands in what it needs. */
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { nextOf, startOf } from './nextstep'

export type TgdPart = 'talk' | 'go' | 'do'
/** someone to talk to: one of ours (an installer, a teammate), the GC of one job, the client of one job, or someone
 *  outside by name (a supplier, the designer) */
export type TalkTo =
  | { kind: 'person'; key: PersonKey }
  | { kind: 'gc'; jobId: string }
  | { kind: 'client'; jobId: string }
  | { kind: 'name'; name: string }

/** a login spot named for the work, not a person ("Materials", "Back office"): its words stay words ("order our
 *  materials") — once a real person has it ("Chana"), their name is a name */
const ROLE_WORDS = /^(?:back office|office|takeoff(?: estimator)?|estimator|materials|accounting|new person|tile os|gc super|system)$/i
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const GC = /\b(?:the\s+)?(?:gc|g\.c\.|general\s+contractor|contractor|super(?:intendent)?)\b/i
const CLIENT = /\b(?:the\s+)?(?:client|homeowner|home\s*owner|owner'?s?\s+rep)\b/i
/* (Dec 8) a role said right before the next word, even glued to it ("designerbasement") */
const DESIGNER = /\b(?:the\s+)?designer/i
/** (Dec 8) others outside we talk to, by what they are: their own card ("The architect") */
const ROLES: [RegExp, string][] = [[/\b(?:the\s+)?architect(?!ur)/i, 'The architect'], [/\b(?:the\s+)?plumber/i, 'The plumber'], [/\b(?:the\s+)?electrician/i, 'The electrician'], [/\b(?:the\s+)?inspector/i, 'The inspector']]
const CREW = /\b(?:the\s+)?(?:installer|crew|tiler|guys|setter)s?\b/i
const SUPPLIER = /\b(?:the\s+)?(?:supplier|tile\s+store|store|showroom|vendor|distributor)\b/i
/** small words that start a sentence but aren't a name ("About the drain", "If it's late") */
const NOT_A_NAME = /^(?:about|if|when|whether|what|how|why|for|to|that|this|these|those|the|a|an|our|his|her|their|its|it|him|them|we|us|me|you|tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|asap|re|on|in|at|by|with)$/i

/** the people of ours a to-do's words name — past its first words ("Yakov, please call the GC" is the GC's, not
 *  Yakov's): Philip, Leo, Alex… (never the one it's for) */
export function peopleNamed(title: string, not?: PersonKey): PersonKey[] {
  const text = (title || '').slice(startOf(title || ''))
  const out: { k: PersonKey; at: number }[] = []
  ;(Object.keys(PEOPLE) as PersonKey[]).forEach((k) => {
    if (k === not || k === 'system' || k === 'gcpp') return
    const p = PEOPLE[k]
    const names = [p?.short, p?.name, p?.name?.split(' ')[0]].filter((x): x is string => !!x && x.length > 1 && !/[()]/.test(x) && !ROLE_WORDS.test(x.trim()))
    for (const n of names) {
      const m = text.match(new RegExp(`\\b${esc(n)}\\b`, 'i'))
      if (m && m.index !== undefined) { out.push({ k, at: m.index }); break }
    }
  })
  return out.sort((a, b) => a.at - b.at).map((x) => x.k)
}

/** who a to-do is with, from its words — or nobody (it isn't a call, a message or something to hand to someone).
 *  `crewOf` gives a job's installer (for "tell the installer…", "the crew") */
export function talkOf(title: string, opt: { job?: Job; owner?: PersonKey; crewOf?: (job: Job) => PersonKey | undefined; call?: boolean } = {}): TalkTo | undefined {
  const t = title || ''
  const rest = t.slice(startOf(t))
  const n = nextOf(t)
  const call = opt.call ?? n?.kind === 'call'
  /* one of ours, by name, anywhere in it: Philip, Leo, Yakov */
  const named = peopleNamed(t, opt.owner)[0]
  if (named) return { kind: 'person', key: named }
  const job = opt.job
  if (job && GC.test(rest)) return { kind: 'gc', jobId: job.id }
  if (job && CLIENT.test(rest)) return { kind: 'client', jobId: job.id }
  if (DESIGNER.test(rest)) return { kind: 'name', name: 'The designer' }
  for (const [re, name] of ROLES) if (re.test(rest)) return { kind: 'name', name }
  if (job && CREW.test(rest) && (call || /\b(?:tell|ask|send|give|show|remind)\b/i.test(rest))) {
    const c = opt.crewOf?.(job)
    return c ? { kind: 'person', key: c } : { kind: 'name', name: 'The installer' }
  }
  if (!call) return undefined
  /* a call or a message to someone outside, by name: "Call Infinity about the thinset", "Ask Best Tile…" */
  const after = (n?.rest || '').replace(/^(?:with|to|on|up with|in with|out to)\s+/i, '')
  const m = after.match(/^(?:the\s+)?([A-Z][\w&'’.-]*(?:\s+[A-Z][\w&'’.-]*){0,2})/)
  if (m && !NOT_A_NAME.test(m[1].split(/\s+/)[0])) return { kind: 'name', name: m[1].replace(/[.,]$/, '') }
  if (SUPPLIER.test(after)) return { kind: 'name', name: 'The store' }
  return undefined
}

/** a talk card's own key (one card per person, per job's GC, per job's client, per name) */
export const talkKey = (w: TalkTo) => (w.kind === 'person' ? `p:${w.key}` : w.kind === 'gc' ? `gc:${w.jobId}` : w.kind === 'client' ? `c:${w.jobId}` : `n:${w.name.toLowerCase()}`)

/** the street of an address, to keep houses on one street next to each other on Go to ("119 Park Place" → "park place") */
export const streetOf = (a: string) => (a || '').split(',')[0].replace(/^\s*[\d-]+[a-z]?\s+/i, '').replace(/\b(?:lot|unit|#)\s*\w+\b/gi, '').trim().toLowerCase()
