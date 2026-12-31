/* (Dec 22, Jacob: "Leads as a list too… import the leads I have now… goals: reaching out to a set number of existing
 * and new customers, who to contact, who was contacted and their response — shared with David and a sales manager")
 * A lead: someone to reach — a client we already work with, or someone new — where it's up to, who has it, and when
 * to follow up (that's a to-do on their Today). Every time they're reached: what they said, in its history. */
import type { PersonKey } from './model'

export type LeadStep = 'reach' | 'reached' | 'talking' | 'price' | 'sent' | 'won' | 'no'
export interface LeadLog {
  date: string
  who: PersonKey
  what: string
  /** (Dec 23, Jacob's goals: "3 calls a week new / 1 visit a week existing/new / 3 follow ups existing potential leads")
   *  a call or a visit — what this week's goals count */
  kind?: 'call' | 'visit'
  /** the first time they were reached: a new call (after that, a call is a follow-up) */
  first?: boolean
  /** (Dec 31, 8:44, Jacob: "you add a comment, you can edit it, you can delete it") the time of day, and that its words were changed after */
  time?: string
  edited?: boolean
}
/** (Dec 23, Jacob: "you want to be able to add multiple projects… which project you drive around… which project belongs
 *  to who") one of a lead's projects: a job site — seen driving by, from the state's permit list, or told about — where
 *  it is, and where it's up to */
export type ProjStep = 'new' | 'talking' | 'price' | 'sent' | 'won' | 'no'
export interface LeadProject {
  id: string
  /** where it is: an address, or a corner ("Park Ave & Norwood, Long Branch") */
  address: string
  /** its name, when it has one ("the Chabad", "2 houses") */
  name?: string
  /** found on the map */
  pin?: { lat: number; lng: number }
  step: ProjStep
  note?: string
  /** its estimate in Tile OS, once there is one */
  jobId?: string
  by?: PersonKey
  made: string
}
export const PROJ_STEPS: { key: ProjStep; label: string }[] = [
  { key: 'new', label: 'New' },
  { key: 'talking', label: 'Talking' },
  { key: 'price', label: 'Pricing' },
  { key: 'sent', label: 'Estimate sent' },
  { key: 'won', label: 'Won' },
  { key: 'no', label: 'Not for us' },
]
export const projStepLabel = (k: ProjStep) => PROJ_STEPS.find((x) => x.key === k)?.label || k
export interface Lead {
  id: string
  name: string
  company?: string
  phone?: string
  email?: string
  /** (Dec 23) where — a house, an office */
  address?: string
  /** (Dec 23) its estimate once they want a price: the project in Tile OS — from then on the lead goes where the
   *  estimate goes (pricing, sent, won, lost) */
  jobId?: string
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
  /** (Dec 23) its projects (job sites) */
  projects?: LeadProject[]
  log: LeadLog[]
  /** when it was added (yyyy-mm-dd) */
  made: string
}
/** (Dec 23, Jacob: "the whole CRM part… for the whole cycle") the cycle, start to end: reach them, they answer, a talk
 *  (a meeting, plans), they want a price (its estimate), the estimate is out, won — or not now */
export const LEAD_STEPS: { key: LeadStep; label: string; short?: string }[] = [
  { key: 'reach', label: 'To reach' },
  { key: 'reached', label: 'Reached' },
  { key: 'talking', label: 'Talking' },
  { key: 'price', label: 'Pricing' },
  { key: 'sent', label: 'Estimate sent', short: 'Sent' },
  { key: 'won', label: 'Won' },
  { key: 'no', label: 'Not now' },
]
/** a lead with its estimate: where the estimate is */
export function stepFromStage(stage?: string): LeadStep | null {
  if (!stage) return null
  if (['request', 'estimating'].includes(stage)) return 'price'
  if (['proposal', 'followup'].includes(stage)) return 'sent'
  if (stage === 'lost') return 'no'
  return 'won'
}
export const stepLabel = (k: LeadStep) => LEAD_STEPS.find((x) => x.key === k)?.label || k
/** what they said when reached — one tap each */
export const ANSWERS: { key: string; label: string; step: LeadStep; days?: number }[] = [
  { key: 'interested', label: 'Interested', step: 'talking', days: 2 },
  { key: 'callback', label: 'Call back', step: 'reached', days: 3 },
  { key: 'noanswer', label: 'No answer', step: 'reached', days: 2 },
  { key: 'price', label: 'Wants a price', step: 'price', days: 1 },
  { key: 'notnow', label: 'Not now', step: 'no' },
]
/** (Dec 23, Jacob's email to himself, "Sales": "3 calls a week new / 1 visit a week existing/ new / 3 follow ups existing
 *  potential leads") the week's goals — each person's own */
export type LeadGoals = { calls: number; visits: number; follows: number }
export const GOALS0: LeadGoals = { calls: 3, visits: 1, follows: 3 }
