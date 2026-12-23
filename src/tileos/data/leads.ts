/* (Dec 22, Jacob: "Leads as a list too… import the leads I have now… goals: reaching out to a set number of existing
 * and new customers, who to contact, who was contacted and their response — shared with David and a sales manager")
 * A lead: someone to reach — a client we already work with, or someone new — where it's up to, who has it, and when
 * to follow up (that's a to-do on their Today). Every time they're reached: what they said, in its history. */
import type { PersonKey } from './model'

export type LeadStep = 'reach' | 'reached' | 'talking' | 'price' | 'won' | 'no'
export interface LeadLog { date: string; who: PersonKey; what: string }
export interface Lead {
  id: string
  name: string
  company?: string
  phone?: string
  email?: string
  /** one of our clients already (reaching out again), or someone new */
  kind: 'client' | 'new'
  clientId?: string
  step: LeadStep
  owner?: PersonKey
  /** the day to follow up (yyyy-mm-dd) — on its owner's Today that day, as a to-do */
  next?: string
  /** that to-do */
  taskId?: string
  note?: string
  /** where it came from: a referral, a new house, the list we had */
  source?: string
  log: LeadLog[]
  /** when it was added (yyyy-mm-dd) */
  made: string
}
export const LEAD_STEPS: { key: LeadStep; label: string }[] = [
  { key: 'reach', label: 'To reach' },
  { key: 'reached', label: 'Reached out' },
  { key: 'talking', label: 'Talking' },
  { key: 'price', label: 'Price request' },
  { key: 'won', label: 'Won' },
  { key: 'no', label: 'Not now' },
]
export const stepLabel = (k: LeadStep) => LEAD_STEPS.find((x) => x.key === k)?.label || k
/** what they said when reached — one tap each */
export const ANSWERS: { key: string; label: string; step: LeadStep; days?: number }[] = [
  { key: 'interested', label: 'Interested', step: 'talking', days: 2 },
  { key: 'callback', label: 'Call back', step: 'reached', days: 3 },
  { key: 'noanswer', label: 'No answer', step: 'reached', days: 2 },
  { key: 'price', label: 'Wants a price', step: 'price', days: 1 },
  { key: 'notnow', label: 'Not now', step: 'no' },
]
