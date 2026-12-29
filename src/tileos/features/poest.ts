/* (Dec 25, 15:51, Jacob: "I have to go to QuickBooks, find the estimate, create the purchase order… it doesn't pull in
 * the rates on its own… for certain things we don't pay, for example install saddles, so we have to manually remove
 * saddles") an installer's PO from the job's approved estimates in QuickBooks: every line of work, at his own price,
 * without what installers aren't paid for. Never what the customer pays */
import type { Store } from '@/tileos/store'
import type { IPO, IPOLine } from '@/tileos/data/field'
import type { QbEstLine } from '@/lib/quickbooks'
import { qbEstimatesCached, approvedFor, type QbEst } from './qbscope'
import { headParts } from '@/lib/estheads'
import { qbRooms, calm } from './qbestlist'

type S = Pick<Store, 'jobs' | 'items' | 'rules'>
/** work installers aren't paid for: set on a line of a PO ("Never pay for this"); saddles, until someone says otherwise */
export const noPay = (s: Pick<Store, 'rules'>, key: string, name: string) => s.rules.noPay?.[key] ?? /\bsaddles?\b/i.test(name)
export type EstPO = { lines: IPOLine[]; /** (Dec 28) what the customer pays for each line (0: it's in another line's price). The office's eyes only: never on the PO itself */ sold: number[]; /** …and a price that's for a whole room, not for one of its lines */ whole: { room: string; amount: number }[]; /** left off, with their names */ off: { key: string; name: string }[]; /** something on the estimate to look at (a discount) */ look: string[] }
const inWords = (t: string, unit: string) => { const m = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:${unit === 'LF' ? 'lf|lin' : 'sf|sq'})`, 'i').exec(t); return m ? Number(m[1].replace(/,/g, '')) : 0 }

/* (Dec 26, 22:20, Jacob: "let's say Millennium has 2 separate estimates… you want to convert the estimate into a PO, not the
 * whole job… I need only the fireplace") a PO is made from one estimate, or the ones picked: it keeps their ids */
/** the job's approved estimates, the oldest first */
export const jobEsts = (s: Pick<Store, 'jobs'>, jobId: string, list: QbEst[] | null = qbEstimatesCached()): QbEst[] => (s.jobs[jobId] && list ? approvedFor(s.jobs[jobId], list) : [])
/** a draft with nothing priced on it: who's on the job, not a PO */
export const blankPO = (p: IPO) => p.status === 'Draft' && !p.lines.some((l) => (l.amount || 0) > 0) && !p.changes.length
/** two that are for the same work: one made before they were kept by estimate is for all of the job's */
export const sameWork = (a?: string[], b?: string[]) => !a || !b || a.some((id) => b.includes(id))
/** its approved estimates with no PO yet, the newest first (`turned`: one he turned down counts as having one) */
export function freeEsts(s: Pick<Store, 'jobs' | 'ipos'>, jobId: string, o: { turned?: boolean } = {}): QbEst[] {
  const his = s.ipos.filter((p) => p.jobId === jobId && !blankPO(p) && (o.turned || p.status !== 'Rejected'))
  return jobEsts(s, jobId).filter((e) => !his.some((p) => sameWork(p.ests, [e.id]))).reverse()
}
/** (Dec 26, 22:41, Jacob: "It's supposed to pull in all line items from the estimate, and then I should be able to remove or
 *  modify whatever I'm opening up") the PO's lines for one installer (`rate`: what he gets for a piece of work), from the
 *  estimates picked (none: all of the job's): each line of the estimate its own, in its room, in the estimate's order.
 *  What isn't his to be paid for (materials, what's never paid) is listed as left off. Nothing approved in QuickBooks: null */
export function poFromEstimates(s: S, jobId: string, rate: (itemId: string) => number, list: QbEst[] | null = qbEstimatesCached(), only?: string[]): EstPO | null {
  const ests = jobEsts(s, jobId, list).filter((e) => !only || only.includes(e.id))
  if (!ests.some((e) => e.lines.length)) return null
  const lines: IPOLine[] = []
  const sold: number[] = []
  const whole1: EstPO['whole'] = []
  const off = new Map<string, string>()
  const look: string[] = []
  const itemOf = (l: QbEstLine) => { const n = (l.item || '').trim().toLowerCase(); const last = n.split(':').pop()!; return /[a-z0-9]/.test(n) ? s.items.find((i) => (i.qb || '').toLowerCase() === n || i.name.toLowerCase() === n) || s.items.find((i) => i.name.toLowerCase() === last || (i.qb || '').toLowerCase() === last) : undefined }
  /* the estimate's words, never with a price in them: that's what the customer pays */
  const wordsOf = (l: QbEstLine) => calm((l.desc || l.item || '').split('\n')[0].replace(/\s*(?:[-–—@x*=:]\s*)?\$\s?[\d,]+(?:\.\d+)?(?:\s*(?:\/|per|a|an|each)\s*[a-z.]*)?/gi, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:])/g, '$1').replace(/[\s,;:\-–—]+$/, '').trim())
  const add = (l: QbEstLine, room: string, floor?: string, covers: QbEstLine[] = []) => {
    const it = itemOf(l), words = wordsOf(l)
    const key = it?.id || `d:${words.toLowerCase().slice(0, 60)}`
    const name = it?.name || words || 'Work'
    if ((it?.type === 'material' && s.rules.noPay?.[key] !== false) || noPay(s, key, `${name} ${words}`)) { off.set(key, name); return }
    /* QuickBooks' "1", with the size in the words: "(26sf)" */
    const unit = it?.unit || (!l.item && inWords(l.desc || '', 'SF') ? 'SF' : '')
    const n = Math.round(((l.qty || 1) === 1 && (unit === 'SF' || unit === 'LF') ? inWords(l.desc || '', unit) || 1 : l.qty || 1) * 100) / 100
    const r = it ? rate(it.id) : 0
    /* the estimate's own words, when they say more than the item's name — or what a whole room's price is for */
    const note = covers.length ? Array.from(new Set(covers.map((c) => itemOf(c)?.name || wordsOf(c)))).join(', ') : it && words && words.toLowerCase() !== name.toLowerCase() ? words : ''
    lines.push({ item: name, ...(it ? { itemId: it.id } : {}), n, ...(r ? { rate: r } : {}), qty: `${n.toLocaleString('en-US')}${unit && unit !== 'LS' && unit !== 'EA' ? ` ${unit}` : ''}`, amount: Math.round(n * r), ...(room ? { room } : {}), ...(floor ? { floor } : {}), ...(note ? { note } : {}) })
    sold.push(l.amount || 0)
  }
  for (const e of ests) {
    /* a room at a time: "Complete installation as described above" is the price of the lines over it. He has a price for
       it: that's his pay. None: the lines over it are, each at his price */
    const all = qbRooms(e)
    const named = all.map((r) => { const h = headParts(r.name); return { ...r, base: h.name, more: h.more } })
    named.forEach((r) => {
      const twice = !!r.name && !!r.floor && named.some((x) => x !== r && x.base.toLowerCase() === r.base.toLowerCase() && x.floor !== r.floor)
      /* (Dec 28, 20:56) his measurements stay with the room's name: the installer needs them */
      const room = twice ? [`${calm(r.base)}, ${r.floor!.charAt(0).toLowerCase()}${r.floor!.slice(1)}`, r.more].filter(Boolean).join(' ') : r.name || r.floor || ''
      const whole = r.lines.filter((l) => l.amount > 0 && /described above|as above|\bcomplete\b/i.test(l.desc || ''))
      const paidWhole = whole.some((l) => { const it = itemOf(l); return !!it && rate(it.id) > 0 })
      const free = r.lines.filter((l) => !l.amount && !!itemOf(l))
      r.lines.forEach((l) => {
        if (l.amount < 0 || /discount/i.test(l.item || '')) { look.push(wordsOf(l) || 'A discount'); return }
        if (free.length && whole.length) { if (whole.includes(l)) { if (paidWhole) add(l, room, r.floor, free); else whole1.push({ room, amount: l.amount }); return } if (!l.amount && paidWhole) return }
        /* a plain note, with no product and no price, isn't work to pay for */
        if (!l.amount && !itemOf(l)) return
        add(l, room, r.floor)
      })
    })
  }
  return { lines, sold, whole: whole1, off: [...off].map(([key, name]) => ({ key, name })), look }
}
/** (Dec 29) each line with its floor. One saved before a PO's lines knew theirs has it from the estimate, by its room: the very same
 *  words, else the room's name alone, when only one floor has it */
export function withFloors<T extends IPOLine>(ls: T[], est?: IPOLine[] | null): T[] {
  if (!est?.some((l) => l.floor) || ls.every((l) => l.floor || !l.room)) return ls
  const just = (r: string) => r.trim().toLowerCase(), loose = (r: string) => headParts(r).name.toLowerCase()
  const by = new Map<string, Set<string>>()
  const put = (k: string, f: string) => by.set(k, (by.get(k) || new Set<string>()).add(f))
  est.forEach((l) => { if (l.room) { put(`=${just(l.room)}`, l.floor || ''); put(`~${loose(l.room)}`, l.floor || '') } })
  const only = (k: string) => { const f = by.get(k); return f?.size === 1 ? [...f][0] : '' }
  const out = ls.map((l) => { const f = l.floor || !l.room ? '' : only(`=${just(l.room)}`) || only(`~${loose(l.room)}`); return f ? { ...l, floor: f } : l })
  return out.some((l, i) => l !== ls[i]) ? out : ls
}
/** a PO's floors, from the estimates it's made from */
export const floorsOn = <T extends IPOLine>(s: S, p: Pick<IPO, 'jobId' | 'ests'>, ls: T[]): T[] => (ls.every((l) => l.floor || !l.room) ? ls : withFloors(ls, poFromEstimates(s, p.jobId, () => 0, undefined, p.ests)?.lines))
