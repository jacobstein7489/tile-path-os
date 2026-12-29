/* One conversation per project — our team, the crew and the GC in one place, with photos.
 * "Team only" messages never show in the GC's login. Sample messages. */
import type { PersonKey, SwatchKey } from './model'

export interface Msg {
  id: string
  /** someone on our side (or the GC's login) */
  who: PersonKey
  text: string
  date: string
  time: string
  photos?: { sw: SwatchKey; cap: string }[]
  /** team only — the GC doesn't see it */
  internal?: boolean
  /** turned into a task, a change or a question */
  became?: string
  /** came in from WhatsApp */
  wa?: boolean
  /** a voice note: the recording (a data URL in the preview, a path in the company's storage in the real app), how
   *  long it runs in seconds, and its shape for the bars */
  audio?: string
  audioPath?: string
  dur?: number
  wave?: number[]
  /** photos sent in the conversation — kept with the project's files; a small picture rides along (before Dec 29) */
  media?: { id: string; thumb?: string; kind?: 'photo' | 'video' }[]
  /** reactions: the emoji → who gave it */
  reacts?: Record<string, PersonKey[]>
  /** an answer to an earlier message — who said it and a bit of what */
  reply?: { id: string; who: PersonKey; text: string }
  /** a document sent in the conversation (a PDF, a drawing) — kept with the project's files */
  file?: { id: string; name: string; size: number }
  /** taken back by whoever sent it */
  deleted?: boolean
}
/** (Dec 29) who outside of Tile OS a message went to: each in his own WhatsApp chat with the office's number */
export interface SentTo {
  /** his number, its last ten digits. His line in his own chat is "wa.c.<message>.<number>": how far it got is on it */
  p: string
  name: string
  as: 'gc' | 'crew'
  /** WhatsApp took it: when */
  went?: string
  /** it isn't with him, and why */
  why?: string
  /** WhatsApp doesn't let the office write to him first: it has to go from our own phone */
  own?: boolean
  /** it went from someone's own WhatsApp: when */
  mine?: string
}
/** (Dec 29, 16:34, Jacob: "what's going to be our source of truth to communicate?… it can get confusion between me, David, and who
 *  sent what") a message in a job's chat. Each one is a row of its own, so two people writing at the same moment (or one of them
 *  with no signal) never write over each other: before, a job's whole conversation was saved as one */
export interface ChatMsg extends Msg {
  jobId: string
  /** when, to the second */
  at: string
  /** who got it on WhatsApp. Nobody: only us */
  to?: SentTo[]
}
export const MESSAGES0: Record<string, Msg[]> = {
  '119': [
    { id: 'm1', who: 'gcpp', text: 'Plumber is confirmed for Thursday on the master shower drain. Can your guys stay off that floor until then?', date: 'Sep 26', time: '7:45 AM', wa: true },
    { id: 'm2', who: 'yakov', text: 'Yes · Philip holds the master shower floor and keeps going on the guest bath walls. I’ll be there Thursday.', date: 'Sep 26', time: '8:02 AM' },
    { id: 'm3', who: 'philip', text: 'Guest bath walls at 70%, niche started.', date: 'Sep 26', time: '4:30 PM', photos: [{ sw: 'subway', cap: 'Guest bath walls' }, { sw: 'toscana', cap: 'Niche' }] },
    { id: 'm4', who: 'ys', text: 'Keep the CO-004 walls at 3 ft until the GC approves · I’ll chase it Wednesday.', date: 'Sep 26', time: '5:10 PM', internal: true },
    { id: 'm5', who: 'gcpp', text: 'CO-004 is with the owner. Answer by Wednesday.', date: 'Sep 28', time: '9:10 AM' },
  ],
  '114': [
    { id: 'm6', who: 'gcpp', text: 'Walkthrough Wednesday 8 AM works. Bring the tile counts. The store says 500 SF of T-04.', date: 'Sep 28', time: '8:20 AM', wa: true },
  ],
  '118': [
    { id: 'm7', who: 'leo', text: 'Metal trim still not here. I can start the floor in the hall bath and leave the edges for later.', date: 'Sep 28', time: '7:20 AM' },
    { id: 'm8', who: 'materials', text: 'The supplier says Thursday morning. It goes straight to the site.', date: 'Sep 28', time: '9:05 AM' },
    { id: 'm9', who: 'leo', text: 'OK 👍 floors first then.', date: 'Sep 28', time: '9:12 AM', reacts: { '👍': ['materials'] } },
  ],
  '2385': [
    { id: 'm10', who: 'alex', text: 'Pool house: 12 boxes of the wall tile still missing. Is the second delivery booked?', date: 'Sep 27', time: '3:40 PM' },
    { id: 'm11', who: 'yakov', text: 'Booked for Monday. Do the shower walls with what’s there.', date: 'Sep 27', time: '4:05 PM' },
  ],
}

/** the sample's read marks: how far each person has read each conversation ("119|yakov" → 5 messages) */
export const SEEN0: Record<string, { n: number }> = { '119|yakov': { n: 5 }, '119|philip': { n: 4 }, '119|ys': { n: 4 }, '114|yakov': { n: 1 }, '118|ys': { n: 1 }, '118|leo': { n: 3 }, '118|materials': { n: 3 }, '2385|ys': { n: 2 }, '2385|alex': { n: 2 }, '2385|yakov': { n: 2 } }
