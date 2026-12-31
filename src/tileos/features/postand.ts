/* (Dec 26, Jacob: "one is bigger, one is smaller… everything needs to be consistent") where a PO stands, in one word and one
 * color: the same on the PO list, in its window and on the project */
import { PO_STEPS, type PO } from '@/tileos/data/work'
import type { Ask, AskOne, IPO, IPOLine } from '@/tileos/data/field'
import type { Store } from '@/tileos/store'
import type { TagCat } from './qbestlist'
import { sameWork } from './poest'
import { sumOf } from '@/lib/poline'

/** a PO that isn't out yet, in a sentence: with David, back from him, or just saved */
export const draftWords = (p: IPO) => (p.check && p.check.ok === undefined ? `With ${p.check.who} to approve` : p.check?.ok === false ? `${p.check.who} sent it back` : 'Not sent yet')
export type PoStand = { cat: TagCat; label: string }
export const matStatus = (p: PO): PoStand =>
  /cancelled/i.test(p.note) ? { cat: 'quiet', label: 'Cancelled' }
  /* (Dec 24) waiting for approval, or not approved */
  : p.approval && !p.approval.ok && !p.approval.no ? { cat: 'revision', label: 'To approve' }
  : p.approval?.no ? { cat: 'quiet', label: 'Not approved' }
  : p.late ? { cat: 'bad', label: 'Late' }
  : p.step < 3 && p.lines.some((l) => (l.got || 0) > 0) ? { cat: 'revision', label: 'Part came' }
  : { cat: p.step >= 3 ? 'approved' : p.step === 2 ? 'estimating' : p.step <= 0 ? 'quiet' : 'sent', label: p.step === 3 ? 'Received' : p.step === 2 && p.outside ? 'Ordered' : PO_STEPS[p.step] }
/** (Dec 29, 13:07, Jacob: "David said he didn't get a PO") the office's WhatsApp couldn't, he didn't send it from his own yet, and
 *  it isn't in his email either */
/** (Dec 30) one of the ones asked, whose WhatsApp still has to be sent (features/ownwa) */
export const TO_SEND = 'send it from your WhatsApp'
const notOut = (x: { own?: boolean; mine?: string; by?: string[] }) => !!x.own && !x.mine && !x.by?.length
export const ipoStatus = (p: IPO): PoStand =>
  /* (Dec 26) looked over before it goes: with him, or back from him */
  p.status === 'Draft' && p.check && p.check.ok === undefined ? (p.check.missed ? { cat: 'bad', label: 'Didn’t reach him' } : notOut(p.check) ? { cat: 'revision', label: 'Not sent yet' } : { cat: 'revision', label: `With ${p.check.who}` })
  : p.status === 'Draft' && p.check?.ok === false ? { cat: 'bad', label: 'Sent back' }
  : p.status === 'Draft' ? { cat: 'quiet', label: 'Draft' }
  : p.status === 'Sent' ? (p.missed ? { cat: 'bad', label: 'Didn’t reach him' } : notOut(p) ? { cat: 'revision', label: 'Not sent yet' } : { cat: 'sent', label: 'Sent' })
  : p.status === 'Rejected' ? { cat: 'lost', label: 'Turned down' }
  : { cat: 'approved', label: 'Accepted' }

/* ---------------- (Dec 26) a job put to a few installers (features/poask) ---------------- */
const sum: (ls: IPOLine[]) => number = sumOf
/** the job's question that's still open: nobody was given the job (`ests`: the one about these of its estimates) */
export const askOf = (s: Pick<Store, 'asks'>, jobId: string, ests?: string[]): Ask | undefined => (s.asks || []).find((a) => a.jobId === jobId && !a.given && sameWork(a.ests, ests))
/** the ones to show on the PO list: open, and not on their way to someone (his own PO is on the list then) */
export const openAsks = (s: Pick<Store, 'asks' | 'ipos' | 'jobs'>): Ask[] => (s.asks || []).filter((a) => !a.given && !!s.jobs[a.jobId] && !(a.po && s.ipos.some((p) => p.id === a.po && p.status !== 'Rejected')))
/** the lines he'd get the job for: his own prices once he said them */
export const linesOf = (o: AskOne): IPOLine[] => (o.answer?.say === 'price' && o.answer.lines ? o.answer.lines : o.lines)
export const can = (o: AskOne) => o.answer?.say === 'yes' || o.answer?.say === 'price'
/** where one of them stands, in a tag */
export const oneStand = (o: AskOne): PoStand =>
  o.answer?.say === 'yes' ? { cat: 'approved', label: 'Can do it' } : o.answer?.say === 'price' ? { cat: 'revision', label: 'His price' }
  : o.answer?.say === 'no' ? { cat: 'lost', label: 'Can’t' } : o.missed === TO_SEND ? { cat: 'revision', label: 'Not sent yet' } : o.missed ? { cat: 'bad', label: 'Didn’t reach him' } : { cat: 'quiet', label: 'No answer yet' }
/** where the whole question stands */
export const askStand = (a: Ask): PoStand => (a.list.some(can) ? { cat: 'revision', label: 'Pick one' } : a.list.every((o) => o.answer?.say === 'no') ? { cat: 'lost', label: 'Nobody can' } : { cat: 'sent', label: 'Asked' })
/** the lowest that would do it */
export const askLow = (a: Ask) => { const l = a.list.filter(can).map((o) => sum(linesOf(o))); return l.length ? Math.min(...l) : 0 }
