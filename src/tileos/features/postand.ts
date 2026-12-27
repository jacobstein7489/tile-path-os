/* (Dec 26, Jacob: "one is bigger, one is smaller… everything needs to be consistent") where a PO stands, in one word and one
 * color: the same on the PO list, in its window and on the project */
import { PO_STEPS, type PO } from '@/tileos/data/work'
import type { IPO } from '@/tileos/data/field'
import type { TagCat } from './qbestlist'

export type PoStand = { cat: TagCat; label: string }
export const matStatus = (p: PO): PoStand =>
  /cancelled/i.test(p.note) ? { cat: 'quiet', label: 'Cancelled' }
  /* (Dec 24) waiting for approval, or not approved */
  : p.approval && !p.approval.ok && !p.approval.no ? { cat: 'revision', label: 'To approve' }
  : p.approval?.no ? { cat: 'quiet', label: 'Not approved' }
  : p.late ? { cat: 'bad', label: 'Late' }
  : p.step < 3 && p.lines.some((l) => (l.got || 0) > 0) ? { cat: 'revision', label: 'Part came' }
  : { cat: p.step >= 3 ? 'approved' : p.step === 2 ? 'estimating' : p.step <= 0 ? 'quiet' : 'sent', label: p.step === 3 ? 'Received' : p.step === 2 && p.outside ? 'Ordered' : PO_STEPS[p.step] }
export const ipoStatus = (p: IPO): PoStand =>
  p.status === 'Draft' ? { cat: 'quiet', label: 'Draft' }
  : p.status === 'Sent' ? (p.missed ? { cat: 'bad', label: 'Didn’t reach him' } : { cat: 'sent', label: 'Sent' })
  : p.status === 'Rejected' ? { cat: 'lost', label: 'Turned down' }
  : { cat: 'approved', label: 'Accepted' }
