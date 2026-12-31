/* (Dec 25, 15:51, Jacob: "for certain things we don't pay, for example install saddles, so we have to manually remove saddles")
 * (Dec 31, 12:10, about the metals: "we don't pay in the PO. I see it's not letting me move. It says Philip has no price for this
 * metals, and I have to fill it out"; 12:16: "I don't want to delete this, because we don't pay for metals")
 * What an installer isn't paid for. 'off': it isn't on his PO at all (saddles, materials). 'free': it's on his PO, so he knows it's
 * part of the job, with no pay for it (metal edges). No price is asked for it, and nothing waits for one. What someone said about it
 * comes first. No store and no screen here: it's tested on its own */
export type Unpaid = 'off' | 'free' | ''
/** what was said about a piece of work: never on a PO (true), on it with no pay ('free'), paid like the rest (false) */
export type PayRule = boolean | 'free'

/* what a line is, without "Install" in front of it and what it only mentions after: "Floor tile, up to the saddle" is a floor */
const DO = /^(?:(?:suppl(?:y|ied)|furnish(?:ed)?|provided?|install(?:ation|ing|ed)?|labou?r|set(?:ting)?|cut(?:ting)?|add(?:itional)?|extra|new|all|the)\b(?:\s+(?:and|&|of|for|to)\b)?\s*)+/i
const ENDS = /[,;:(\[@|·•\n]|\s[-–—]+\s|\s*[&+]\s*|\b(?:with|and|at|on|for|in|to|around|per|from|by|including|incl)\b|\bw\//i
export const aboutOf = (t: string): string => String(t || '').replace(/^[\s\-–—•*:]+/, '').replace(DO, '').split(ENDS)[0].trim().toLowerCase()

const EDGE = /\b(?:edges?|edgings?|trims?|strips?|corners?|profiles?|pieces?|transitions?|bars?|channels?|reducers?|nosings?)\b/
/* metal, and no edge: a tile, a lath under it, a drain */
const OTHER = /\b(?:tiles?|mosaics?|lath|mesh|studs?|fram(?:e|es|ing)|back\s?splash|drains?|grates?|pans?|doors?|sheets?|boards?)\b/
/** a metal edge: "Metals", "Metal edge install", "Schluter strips". Never "Wall tile with a metal edge", or a tile that's metal */
export const isMetal = (t: string): boolean => {
  const a = aboutOf(t)
  if (/\bmetals?\b/.test(a)) return EDGE.test(a) || !OTHER.test(a)
  return /\b(?:jolly|rondec|quadec|schiene|finec)\b/.test(a) || (/\bschluters?\b/.test(a) && (EDGE.test(a) || /^schluters?(?:\s+install(?:ation)?)?$/.test(a)))
}
export const isSaddle = (t: string): boolean => /\bsaddles?\b/.test(aboutOf(t))
/* an item that isn't a kind of work: what it is, is in its words */
const LOOSE = /^(?:misc|other|labou?r|services?|sales|hours?|custom|extras?|additional|general|work|time|install(?:ation|s)?|change\s+order|t\s*&\s*m)\b(?!\s+\S+\s+\S)/i

/** `key`: the item, or the line's words when it has none; `name`: the item's name; `words`: the estimate's own words for it */
export function unpaidOf(said: Record<string, PayRule> | undefined, key: string, name: string | undefined, words: string, material?: boolean): Unpaid {
  const x = said?.[key]
  if (x === true) return 'off'
  if (x === 'free') return 'free'
  if (x === false) return ''
  if (material) return 'off'
  if (isSaddle(name || '') || isSaddle(words)) return 'off'
  return isMetal(name && !LOOSE.test(name) ? name : words) ? 'free' : ''
}
/** no price yet: it has to have one before it goes to him. (No pay for it, on purpose: it has none, and that's fine) */
export const noPriceYet = (l: { amount: number; free?: boolean }): boolean => !l.amount && !l.free
