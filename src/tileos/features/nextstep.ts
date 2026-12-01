/* What a to-do is for, read from its words wherever the verb is: "yakov lets do this together tom order missing tiles
 * 15 pieces 48x48" is an order, not a plain to-do. Its button says what doing it is (Ordered, Called, Sent, Fixed…),
 * and the ones with something after them carry on by themselves:
 *   an order (order, reorder, place the order)  Ordered → how it gets there, and the day → it waits for it → Came in?
 *   something to buy (buy, purchase)            Bought → it's there already, or someone brings it (on their Today)
 *   a call (call, text, ask, find out, tell…)   Called → what did they say (no answer: tomorrow)
 *   anything else it knows (send, fix, pick up) its own word, and it's done
 * A verb counts wherever it is, but not as a noun: "the order", "PO order", "after the call", "order #4471". */
import { PEOPLE } from '@/tileos/data/model'

export type NextKind = 'order' | 'buy' | 'call' | 'do'
export type Next = { kind: NextKind; word: string; /** the words after the verb: what it's about ("missing tiles 15 pieces 48x48") */ rest: string }

/** a verb: its words, what kind of to-do it makes, the word for having done it — and (first) whether it only counts
 *  as the first word (after a name, "lets", "please"…): the ones that are as often a noun ("the check", "spec book") */
type Verb = [RegExp, NextKind, string, boolean?]
const VERBS: Verb[] = [
  /* calls and questions first: "check with" is asking, not checking */
  [/\bfollow[\s-]?up(?:\s+(?:with|on|about)\b)?/gi, 'call', 'Followed up'],
  [/\breach(?:ed)? out(?:\s+to\b)?/gi, 'call', 'Reached out'],
  [/\bcheck(?:\s+in)?\s+with\b/gi, 'call', 'Asked'],
  [/\bfind out\b/gi, 'call', 'Asked'],
  /* (Dec 1) find something out from someone: the lead time, a price, a date — asking, not looking for a thing */
  [/\bfind\b(?=[^.]*\b(?:lead ?times?|prices?|costs?|dates?|eta|availability|status|answers?|when|how long|how much)\b)/gi, 'call', 'Asked'],
  [/\bask\b/gi, 'call', 'Asked'],
  [/\b(?:call|phone|ring)\b/gi, 'call', 'Called'],
  [/\btext\b/gi, 'call', 'Texted'],
  [/\b(?:speak|talk)\s+(?:to|with)\b/gi, 'call', 'Talked'],
  [/\btell\b/gi, 'call', 'Told'],
  [/\blet\s+(?!us\b|me\b)\w+\s+know\b/gi, 'call', 'Told'],
  /* orders */
  [/\b(?:place|put in)\s+(?:the\s+|an\s+|a\s+)?(?:re-?)?order\b/gi, 'order', 'Ordered'],
  [/\b(?:re-?)?order\b/gi, 'order', 'Ordered'],
  [/\b(?:buy|purchase)\b/gi, 'buy', 'Bought'],
  /* the rest: the word for having done it */
  [/\b(?:send|email|e-mail)\b/gi, 'do', 'Sent'],
  [/\bmail\b/gi, 'do', 'Sent', true],
  [/\b(?:pick\s*up|pickup)\b/gi, 'do', 'Picked up'],
  [/\bcollect\b/gi, 'do', 'Collected'],
  [/\bdeliver\b/gi, 'do', 'Delivered'],
  [/\b(?:drop\s*off|bring(?!\s+up\b))\b/gi, 'do', 'Dropped off'],
  [/\b(?:fix|repair|patch)\b/gi, 'do', 'Fixed'],
  [/\binstall\b/gi, 'do', 'Installed'],
  [/\b(?:inspect|verify)\b/gi, 'do', 'Checked'],
  [/\bcheck\b/gi, 'do', 'Checked', true],
  [/\bconfirm\b/gi, 'do', 'Confirmed'],
  [/\bschedule\b/gi, 'do', 'Booked'],
  [/\bbook\b/gi, 'do', 'Booked', true],
  [/\bset\s*up\b/gi, 'do', 'Set up'],
  [/\bpay\b/gi, 'do', 'Paid', true],
  [/\bmeasure\b/gi, 'do', 'Measured'],
  [/\bupload\b/gi, 'do', 'Uploaded'],
  [/\bprint\b/gi, 'do', 'Printed', true],
  [/\bclean\b/gi, 'do', 'Cleaned', true],
  [/\bclear\b/gi, 'do', 'Cleared', true],
  [/\bsign\b/gi, 'do', 'Signed', true],
  [/\bprice\b/gi, 'do', 'Priced', true],
]
/** said as a thing, not a thing to do: a word like "the", "PO", "after" just before it… */
const NOUN_BEFORE = /(?:^|[\s,(])(?:the|a|an|this|that|these|those|my|your|his|her|our|their|its|po|purchase|work|change|back|special|tile|tiles|grout|new|same|next|last|first|per|in|on|of|from|for|after|before|about|by|no|any|each|every|whole|full|old|big|small|phone|conference|zoom|spec|site)\s+$/i
/** …or a word just after it: "order #4471", "the call is at 3", "order came in" */
const NOUN_AFTER = /^\s*(?:#|number\b|no\.?\s*\d|is\b|was\b|came\b|arrived\b|status\b|confirmation\b|form\b|sheet\b|date\b|total\b|of\b|list\b|log\b|app\b)/i
/** what can come before the first word without being the to-do: a name, "lets", "please", "need to"… */
const FILLER = ['hey', 'hi', 'yo', 'ok', 'okay', 'please', 'pls', 'plz', 'lets', "let's", 'let’s', 'let us', 'we', 'i', 'you', 'u', 'can you', 'could you', 'need to', 'needs to', 'have to', 'has to', 'got to', 'gotta', 'must', 'should', 'make sure to', 'make sure you', 'remember to', "don't forget to", 'dont forget to', 'don’t forget to', 'go', 'and', 'then', 'also', 'asap', 'urgent', 'urgently', 'today', 'tomorrow', 'tmrw', 'tmr', 'to']
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** the team's places that aren't a person's name ("Back office", "Tile OS"): their words stay words */
const NOT_NAMES = new Set(['system', 'office', 'takeoff', 'estimator', 'materials', 'accounting', 'gcpp'])
function leadIn(): RegExp {
  const names = Object.values(PEOPLE).filter((p) => !NOT_NAMES.has(p.key)).flatMap((p) => [p.short, p.name, p.name?.split(' ')[0]]).filter((x): x is string => !!x && x.length > 1 && !/[()]/.test(x))
  const words = Array.from(new Set([...FILLER, ...names.map((x) => x.toLowerCase())])).sort((a, b) => b.length - a.length).map(esc)
  return new RegExp(`^(?:[\\s,.:;!\\-–—]+|(?:${words.join('|')})(?=$|[\\s,.:;!\\-–—]))`, 'i')
}
/** where the to-do itself starts: past a name, "lets", "please"… ("Yakov, please call the GC" → "call the GC") */
export function startOf(title: string): number {
  const re = leadIn()
  let i = 0
  for (let n = 0; n < 12; n++) {
    const m = title.slice(i).match(re)
    if (!m || !m[0]) break
    i += m[0].length
  }
  return i
}

/** what the to-do is for, from its words — the first verb in it that's a thing to do (none: a plain to-do) */
export function nextOf(title: string): Next | undefined {
  const text = title || ''
  /* waiting for something isn't a thing to do */
  if (/^\s*waiting\s+(?:for|on)\b/i.test(text)) return undefined
  const start = startOf(text)
  let best: { at: number; end: number; kind: NextKind; word: string } | undefined
  for (const [re, kind, word, first] of VERBS) {
    re.lastIndex = 0
    for (const m of text.matchAll(re)) {
      const at = m.index ?? 0
      if (best && at >= best.at) break
      if (first && at !== start) continue
      const before = text.slice(0, at)
      const after = text.slice(at + m[0].length)
      /* the first word is a verb unless a word after it says it's a thing ("Order #4471 came"); later ones not when a
         word before or after says so */
      if (NOUN_AFTER.test(after) || (at > start && NOUN_BEFORE.test(before))) continue
      best = { at, end: at + m[0].length, kind, word }
      break
    }
  }
  if (!best) return undefined
  const rest = text.slice(best.end).replace(/^[\s,.:;\-–—]+/, '').trim()
  return { kind: best.kind, word: best.word, rest }
}
/** (Dec 1) what comes after it's done, read from its words — so it comes back when it has to:
 *   tell (let … know) someone TO do something → check they did it: "Did Philip remove the butler's pantry?"
 *   ask, find out, check with, follow up, reach out → wait for the answer
 *   anything else → nothing after: it's done */
export type After = { kind: 'check'; /** as it's said in the words: "Philip", "the GC", "him" */ who: string; question: string } | { kind: 'answer'; who?: string }
/** the one being told, as the question says it: "him" → "he" ("Did he fix it?") */
const SUBJ: Record<string, string> = { him: 'he', her: 'she', them: 'they', 'em': 'they' }
const whoOf = (w: string) => w.replace(/^\s+|[\s,:;]+$/g, '')
const subjOf = (w: string) => SUBJ[w.toLowerCase()] || w
/** someone, in a few words: "Philip", "the GC", "Yakov's guy" — never a whole sentence */
const WHO = String.raw`((?:the\s+|our\s+|his\s+|her\s+)?[A-Za-z][\w'’.-]*(?:\s+(?!(?:to|that|about|know|we|he|she|they|it|the|a|an|this|these|those|my|your|our|their|its|is|are|was|were|will|has|have|had)\b)[A-Za-z][\w'’.-]*){0,2}?)`
/** what someone is told to do, said without "to" ("Tell Philip remove the pantry") — starts with one of these */
const DO_WORDS = 'remove|fix|take|bring|send|order|install|call|move|change|raise|lower|cut|clean|check|add|finish|start|put|get|make|schedule|book|pay|measure|replace|return|drop|deliver|pick|come|stop|hold|redo|patch|level|grind|close|open|cover|protect|clear|demo|prep|seal|grout|caulk|paint|sand|buy|email|text|confirm|sign|approve|give|leave|use|keep|do|go|reach|build|re-?do|re-?tile|re-?grout|pull|lift|shim|skim|tear|rip'
const TOLD_TO = [
  /* tell Philip to remove … · let Yakov know to order … */
  new RegExp(String.raw`^(?:tell|let)\s+${WHO}\s+(?:know\s+)?to\s+(.+?)[.!]*$`, 'i'),
  /* tell Philip that he needs to remove … · tell the GC he has to fix … */
  new RegExp(String.raw`^(?:tell|let)\s+${WHO}\s+(?:know\s+)?(?:that\s+)?(?:he|she|they|it)\s+(?:needs?|has|have|must|should|got)\s+(?:to\s+)?(.+?)[.!]*$`, 'i'),
  /* tell Philip remove … (no "to") */
  new RegExp(String.raw`^(?:tell|let)\s+${WHO}\s+(?:know\s+)?((?:${DO_WORDS})\b.+?)[.!]*$`, 'i'),
]
export function afterOf(title: string): After | undefined {
  const n = nextOf(title)
  if (!n || n.kind !== 'call') return undefined
  const t = (title || '').slice(startOf(title)).replace(/\s+/g, ' ').trim()
  if (n.word === 'Told') {
    for (const re of TOLD_TO) {
      const m = t.match(re)
      if (!m) continue
      const who = whoOf(m[1])
      const what = m[2].trim().replace(/^please\s+/i, '')
      if (!who || !what) continue
      return { kind: 'check', who, question: `Did ${subjOf(who)} ${what}?` }
    }
    return undefined
  }
  if (/^(Asked|Followed up|Reached out)$/.test(n.word)) {
    const w = t.match(new RegExp(String.raw`^(?:ask|check(?:\s+in)?\s+with|follow[\s-]?up\s+with|reach(?:ed)?\s+out\s+to)\s+${WHO}\s+(?:about|if|whether|for|to|when|what|how|on|re|regarding)\b`, 'i'))
    return { kind: 'answer', who: w ? whoOf(w[1]) : undefined }
  }
  return undefined
}

/** the word for having done it: Ordered, Called, Sent, Fixed… — else Done */
export const doneWord = (title: string) => nextOf(title)?.word || 'Done'
/** a call, a text, a question: its button asks what they said */
export const isCall = (title: string) => nextOf(title)?.kind === 'call'
/** something to order or buy: its button asks how it gets there, then it's followed until it's there */
export const isOrder = (title: string) => { const k = nextOf(title)?.kind; return k === 'order' || k === 'buy' }
/** what's being ordered, in a few words for the one who brings it ("Missing tiles 15 pieces 48x48") */
export function whatOf(title: string): string {
  const n = nextOf(title)
  const w = (n?.rest || title).replace(/\s+/g, ' ').trim()
  return w ? w.charAt(0).toUpperCase() + w.slice(1) : title
}
