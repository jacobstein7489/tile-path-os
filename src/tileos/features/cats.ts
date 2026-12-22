/* What kind of thing a to-do is (Dec 3) — every to-do is in one, and it moves from there:
 *   Problems     something's wrong                     Being fixed → when to check it's fixed → Fixed
 *   Meetings     at a time                             it happens
 *   Tell or ask  someone has to hear it (the GC, a crew, the client, a supplier) — or answer
 *                                                      Told / Asked → when to check → back here as Follow up
 *   Follow up    someone else is on it: check back     Done · Not yet (the next day to check)
 *   Go see       go look at it on site                 Went → what's next: tell someone, book a crew, order, or done
 *   Crews        book a crew, the crew list, the daily updates, touch-ups
 *   Materials    order, buy, pick up, bring            Ordered → how it comes → Came in
 *   To do        anything else: you just do it         Done
 * The words pick it by themselves ("Tell Philip…", "Order…", "Go check the floor…"); it can be changed by hand (the line
 * on top of its window, or the new to-do's form), and then it stays. Waiting on someone always makes it a follow-up —
 * that's where everything told, asked or ordered comes back to. Today's list is these, in this order. */
import type { Task, Cat } from '@/tileos/data/work'
import { isRequest, useStore, meOf, NOW, clockNow } from '@/tileos/store'
import { isGcWait, toldGc } from './gcwait'
import { nextOf } from './nextstep'

export type { Cat }
/** the order on Today */
export const CAT_ORDER: Cat[] = ['problem', 'meet', 'tell', 'follow', 'see', 'crew', 'material', 'do']
/** a group's name on Today */
export const CAT_LABEL: Record<Cat, string> = { problem: 'Problems', meet: 'Meetings', tell: 'Tell or ask', follow: 'Follow up', see: 'Go see', crew: 'Crews', material: 'Materials', do: 'To do' }
/** one of them, on top of its window and in the pickers */
export const CAT_ONE: Record<Cat, string> = { problem: 'Problem', meet: 'Meeting', tell: 'Tell or ask', follow: 'Follow up', see: 'Go see', crew: 'Crews', material: 'Materials', do: 'To do' }
/** what it means, under its name in the pickers */
export const CAT_HINT: Record<Cat, string> = {
  problem: 'Something’s wrong. Then: being fixed, fixed',
  meet: 'At a time',
  tell: 'Someone has to hear it or answer. Then: follow up',
  follow: 'Someone else is on it. Check back on a day',
  see: 'Go look at it. Then: what’s next',
  crew: 'Book a crew, a return visit, the crew list',
  material: 'Order, buy, pick up, bring',
  do: 'You just do it',
}
/** (Dec 3) the part of Today each kind goes under — Talk to, Go to, Do (a problem: a red line wherever its words put it) */
export const CAT_PART: Record<Cat, string> = { tell: 'Follow-up', follow: 'Follow-up', see: 'Site visit', meet: 'Site visit', crew: 'Task', material: 'Task', do: 'Task', problem: 'Problems' }
/** the ones a to-do can be put in by hand (a meeting is made as a meeting) */
export const CAT_PICK: Cat[] = ['tell', 'follow', 'see', 'crew', 'material', 'problem', 'do']

const SEE = /\b(?:go\s+(?:see|check|look)|check\s+(?:it\s+)?out|take\s+a\s+look|look\s+at|visit|site\s+visit|walk\s?-?through|walk\s+the\b|inspect|see\s+(?:the|it|what|how|if|why))\b/i
const CREWISH = /\b(?:crews?|installers?|tilers?|guys|helpers?|return\s+visit|touch-?\s?ups?|punch)\b/i
const BOOK = /\b(?:schedule|book|send|put|line\s+up|get)\b/i
/** what kind it is from its words alone (a new to-do's form: before it's made) */
export function catOfWords(title: string, type?: Task['type']): Cat {
  const n = nextOf(title || '')
  if (SEE.test(title)) return 'see'
  if (n?.kind === 'order' || n?.kind === 'buy') return 'material'
  if (n?.kind === 'call') return n.word === 'Followed up' ? 'follow' : 'tell'
  if (n?.kind === 'do') {
    if (['Picked up', 'Collected', 'Delivered', 'Dropped off'].includes(n.word)) return 'material'
    if (['Checked', 'Measured'].includes(n.word)) return 'see'
    if (n.word === 'Booked' && CREWISH.test(title)) return 'crew'
  }
  if (CREWISH.test(title) && BOOK.test(title)) return 'crew'
  if (/\btouch-?\s?ups?\b/i.test(title)) return 'crew'
  if (type === 'Schedule') return 'crew'
  if (type === 'Materials') return 'material'
  return 'do'
}
/** what kind a to-do is now: a problem stays a problem till it's fixed; the GC's — not told yet: tell, told: follow up;
 *  waiting on anyone: follow up; else what it was put in by hand, or what its words say */
export function catOf(t: Task): Cat {
  if (t.tone === 'bad' && t.state !== 'done' && !t.urgent) return 'problem'
  if (isGcWait(t)) return toldGc(t) ? 'follow' : 'tell'
  if (t.state === 'waiting') return 'follow'
  if (t.cat && t.cat !== 'meet') return t.cat
  if (isRequest(t)) return 'material'
  /* (Dec 21) what the company's AI read it to be (check at the job, ask someone, someone else is on it…) — by hand wins */
  if (t.ai?.kind) return t.ai.kind
  return catOfWords(t.title, t.type)
}

/** (Dec 3) put a to-do in another kind, by hand — it stays there. A problem is red (tone); taken out of Problems it
 *  isn't any more. Waiting, put in anything but Follow up: it's back on its person's Today, today */
export function setTaskCat(id: string, c: Cat) {
  useStore.getState().commit((s) => {
    const x = s.tasks.find((y) => y.id === id)
    if (!x) return
    x.cat = c
    if (c === 'problem') x.tone = 'bad'
    else if (x.tone === 'bad') x.tone = 'info'
    if (x.state === 'waiting' && c !== 'follow') { x.state = 'now'; x.due = 'Today'; delete x.followUp; delete x.check }
    ;(x.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(s.role), text: c === 'problem' ? 'Marked as a problem' : `Moved to ${CAT_PART[c]}` })
  }, c === 'problem' ? 'Marked as a problem' : `Moved to ${CAT_PART[c]}`, { sub: c === 'problem' ? 'A red line on Today, till it’s fixed.' : 'That’s where it is on Today now.' })
}
/** (Dec 3) urgent or not — the one way to put something on top of Today (in bold, under Urgent) */
export function setTaskUrgent(id: string, on: boolean) {
  useStore.getState().commit((s) => {
    const x = s.tasks.find((y) => y.id === id)
    if (!x) return
    if (on) x.urgent = true
    else delete x.urgent
    ;(x.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(s.role), text: on ? 'Urgent' : 'Not urgent any more' })
  }, on ? 'Urgent' : 'Not urgent', { sub: on ? 'On top of Today, in bold, till it’s done.' : 'Back with the others of its kind.' })
}
