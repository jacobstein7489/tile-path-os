/* (Dec 25, 15:51, Jacob: "I have to go to QuickBooks, find the estimate, create the purchase order… it doesn't pull in
 * the rates on its own… for certain things we don't pay, for example install saddles, so we have to manually remove
 * saddles") an installer's PO from the job's approved estimates in QuickBooks: every line of work, at his own price,
 * without what installers aren't paid for. Never what the customer pays */
import type { Store } from '@/tileos/store'
import type { IPO, IPOLine } from '@/tileos/data/field'
import type { Job } from '@/tileos/data/model'
import type { QbEstLine } from '@/lib/quickbooks'
import { qbEstimatesCached, approvedFor, estStanding, type QbEst } from './qbscope'
import { headParts, WHOLE } from '@/lib/estheads'
import { asideSays, memoSays, noPrice } from '@/lib/memo'
import { qbRooms, calm } from './qbestlist'
import { unpaidOf, type PayRule, type Unpaid } from '@/lib/unpaid'
import { payFor } from '@/lib/poline'

type S = Pick<Store, 'jobs' | 'items' | 'rules'>
/** work installers aren't paid for (lib/unpaid): saddles aren't on his PO, metals are on it with no pay, until someone says otherwise
 *  ("Never pay for this", "No pay", "Pay for this") */
export const payRule = (s: Pick<Store, 'rules'>, key: string, name: string | undefined, words: string, material?: boolean): Unpaid => unpaidOf(s.rules.noPay as Record<string, PayRule> | undefined, key, name, words, material)
/** a kind of work with no pay of its own on every PO */
export const isFree = (s: Pick<Store, 'rules' | 'items'>, itemId: string): boolean => { const it = s.items.find((i) => i.id === itemId); return payRule(s, itemId, it?.name, '', it?.type === 'material') === 'free' }
/** what decides it for a line: its item, or its words when it has none */
export const payKey = (l: Pick<IPOLine, 'itemId' | 'item'>) => l.itemId || `d:${l.item.toLowerCase().slice(0, 60)}`
/** a line of work that has no pay, with no price on it: that's how it is, wherever it came from (typed in by hand, or saved before) */
export function withFree<T extends IPOLine>(s: Pick<Store, 'rules' | 'items'>, ls: T[]): T[] {
  const none = (l: T) => !l.amount && !l.rate && !l.free && !!l.item.trim() && payRule(s, payKey(l), s.items.find((i) => i.id === l.itemId)?.name, l.item) === 'free'
  return ls.some(none) ? ls.map((l) => (none(l) ? { ...l, free: true } : l)) : ls
}
export type EstPO = { lines: IPOLine[]; /** (Dec 28) what the customer pays for each line (0: it's in another line's price). The office's eyes only: never on the PO itself */ sold: number[]; /** …and a price that's for a whole room, not for one of its lines */ whole: { room: string; amount: number }[]; /** (Dec 30, 20:34) what the estimate's own memo says that matters: the office's eyes only */ memo?: string; /** left off, with their names */ off: { key: string; name: string }[]; /** something on the estimate to look at (a discount) */ look: string[] }
type Said = Pick<QbEstLine, 'item' | 'desc' | 'qty'>
const itemOf = (items: S['items'], l: Said) => { const n = (l.item || '').trim().toLowerCase(); const last = n.split(':').pop()!; return /[a-z0-9]/.test(n) ? items.find((i) => (i.qb || '').toLowerCase() === n || i.name.toLowerCase() === n) || items.find((i) => i.name.toLowerCase() === last || (i.qb || '').toLowerCase() === last) : undefined }
/* the estimate's words, never with a price in them: that's what the customer pays */
const cleaned = (t: string) => calm(noPrice(t.replace(/\s+/g, ' ')).replace(/[\s,;:\-–—]+$/, '').trim())
const wordsOf = (l: Said) => cleaned((l.desc || l.item || '').split('\n')[0])
/** (Dec 30, 20:34, Jacob: "sometimes in the memo from the estimate says marble") every row of a line's memo, not only its first */
const memoOf = (l: Said) => (l.desc || '').split('\n').map(cleaned).filter(Boolean)
/** a line of an estimate, as work: which item it is, its words, and how much of it */
export function workOf(items: S['items'], l: Said) {
  const it = itemOf(items, l), words = wordsOf(l)
  /* QuickBooks' "1", with the size in the words: "(26sf)" */
  const unit = it?.unit || (!l.item && inWords(l.desc || '', 'SF') ? 'SF' : '')
  const n = Math.round(((l.qty || 1) === 1 && (unit === 'SF' || unit === 'LF') ? inWords(l.desc || '', unit) || 1 : l.qty || 1) * 100) / 100
  return { it, words, name: it?.name || words || 'Work', n, qty: `${n.toLocaleString('en-US')}${unit && unit !== 'LS' && unit !== 'EA' ? ` ${unit}` : ''}` }
}
const inWords = (t: string, unit: string) => { const m = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:${unit === 'LF' ? 'lf|lin' : 'sf|sq'})`, 'i').exec(t); return m ? Number(m[1].replace(/,/g, '')) : 0 }

/* (Dec 26, 22:20, Jacob: "let's say Millennium has 2 separate estimates… you want to convert the estimate into a PO, not the
 * whole job… I need only the fireplace") a PO is made from one estimate, or the ones picked: it keeps their ids */
/** the job's approved estimates, the oldest first */
export const jobEsts = (s: Pick<Store, 'jobs'>, jobId: string, list: QbEst[] | null = qbEstimatesCached()): QbEst[] => (s.jobs[jobId] && list ? approvedFor(s.jobs[jobId], list) : [])
/** (Dec 30, 18:47, Jacob: "sometimes you want to see an estimate… right now it's not pulling the items") the ones asked for by name:
 *  whatever QuickBooks says of them now, so one that's still pending can be looked at as a PO before there's a yes. Never a rejected one */
export const namedEsts = (ids: string[], list: QbEst[] | null = qbEstimatesCached()): QbEst[] => (list || []).filter((e) => ids.includes(e.id) && estStanding(e) !== 'rejected').sort((a, b) => a.date.localeCompare(b.date) || Number(a.id) - Number(b.id))
/** (Dec 30) an estimate looked at as a PO with no project for it yet: the window's job is this and the estimate's id… */
export const TRY = 'try:'
/** …and that job, in a copy of what the app holds that only the one looking has: nothing of it is saved, and it's gone when he's done.
 *  Its project, once it's approved, takes its place */
export function standIn<T extends Pick<Store, 'jobs'>>(s: T, e: QbEst, nm: { name: string; of: string }): { s: T; jobId: string } {
  const id = TRY + e.id
  const job = { id, name: nm.name, client: nm.of || nm.name, clientId: '', address: /^\d/.test(nm.name) ? nm.name : '', stage: 'proposal', status: 'info', headline: '', issues: [], next: { text: '', owner: 'ys' }, keyDate: { label: '', value: '' }, swatch: 'bianco', building: 'house', qb: { ids: [e.id] } } as unknown as Job
  return { s: { ...s, jobs: { ...s.jobs, [id]: job } }, jobId: id }
}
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
 *  What isn't his to be paid for (materials, what's never paid) is listed as left off. Nothing there in QuickBooks: null */
export function poFromEstimates(s: S, jobId: string, rate: (itemId: string) => number, list: QbEst[] | null = qbEstimatesCached(), only?: string[]): EstPO | null {
  const ests = only ? (s.jobs[jobId] ? namedEsts(only, list) : []) : jobEsts(s, jobId, list)
  if (!ests.some((e) => e.lines.length)) return null
  const lines: IPOLine[] = []
  const sold: number[] = []
  const whole1: EstPO['whole'] = []
  const off = new Map<string, string>()
  const look: string[] = []
  const itemFor = (l: QbEstLine) => itemOf(s.items, l)
  const add = (l: QbEstLine, room: string, floor?: string, covers: QbEstLine[] = [], about?: string) => {
    const { it, words, name, n, qty } = workOf(s.items, l)
    const key = it?.id || `d:${words.toLowerCase().slice(0, 60)}`
    const un = payRule(s, key, it?.name, words, it?.type === 'material')
    if (un === 'off') { off.set(key, name); return }
    const r = it && !un ? rate(it.id) : 0
    /* the estimate's own words, when they say more than the item's name — or what a whole room's price is for */
    const memo = memoOf(l), more = (it && words && words.toLowerCase() !== name.toLowerCase() ? memo : memo.slice(1)).join('\n')
    const note = covers.length ? `Includes ${Array.from(new Set(covers.map((c) => { const n1 = itemFor(c)?.name, m = n1 ? memoSays(c.desc, n1) : ''; return n1 ? `${n1}${m ? ` (${m})` : ''}` : wordsOf(c) }))).join(', ')}` : more
    lines.push({ item: name, ...(it ? { itemId: it.id } : {}), n, ...(r ? { rate: r } : {}), qty, amount: payFor(n, r), ...(room ? { room } : {}), ...(floor ? { floor } : {}), ...(note ? { note } : {}), ...(about ? { about } : {}), ...(un ? { free: true } : {}) })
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
      const paidWhole = whole.some((l) => { const it = itemFor(l); return !!it && rate(it.id) > 0 })
      const free = r.lines.filter((l) => !l.amount && !!itemFor(l))
      /* (Dec 30) lines of words alone. Over a price for "as described above": they're what it's for. Any other: what matters in one is
         about the line over it, or about the room when it's right under its name */
      const told = r.lines.filter((l) => !l.amount && !itemFor(l) && !!wordsOf(l)), first = lines.length
      let about = ''
      const put = (l: QbEstLine, covers?: QbEstLine[]) => add(l, room, r.floor, covers, about || undefined)
      r.lines.forEach((l) => {
        if (l.amount < 0 || /discount/i.test(l.item || '')) { look.push(wordsOf(l) || 'A discount'); return }
        if (free.length && whole.length) { if (whole.includes(l)) { if (paidWhole) put(l, free); else whole1.push({ room, amount: l.amount }); return } if (!l.amount && paidWhole) return }
        /* a plain note, with no product and no price, isn't work to pay for */
        if (!l.amount && !itemFor(l)) {
          const says = whole.length && !free.length ? '' : asideSays(l.desc), last = lines[lines.length - 1]
          if (says && lines.length > first) last.note = [last.note, says].filter(Boolean).join('\n')
          else if (says) about = [about, says].filter(Boolean).join(', ')
          return
        }
        put(l, whole.includes(l) && told.length ? told : undefined)
      })
    })
  }
  const memo = Array.from(new Set(ests.map((e) => asideSays(e.memo)).filter(Boolean))).join('. ')
  return { lines, sold, whole: whole1, off: [...off].map(([key, name]) => ({ key, name })), look, ...(memo ? { memo } : {}) }
}
/** (Dec 31, 16:57, Jacob: "it went into top bathroom 3 because that's the last thing") a PO from before: what's for the whole job was in the room
 *  over it. It's out of it, the way the estimate has it. The very same work in that room on the estimate too: it's that */
export function outOfRooms<T extends IPOLine>(ls: T[], est?: IPOLine[] | null): T[] {
  const same = (a: IPOLine, b: IPOLine) => (a.itemId || b.itemId ? a.itemId === b.itemId : a.item === b.item) && (a.note || '') === (b.note || '')
  const left = (est || []).filter((l) => l.room === WHOLE)
  ls.filter((l) => l.room === WHOLE).forEach((l) => { const i = left.findIndex((w) => same(w, l)); if (i >= 0) left.splice(i, 1) })
  if (!left.length) return ls
  let hit = false
  const out = ls.map((l) => {
    const i = !l.room || l.room === WHOLE || est!.some((x) => x.room === l.room && same(x, l)) ? -1 : left.findIndex((w) => same(w, l))
    if (i < 0) return l
    left.splice(i, 1); hit = true
    const { floor: _f, about: _a, ...rest } = l
    return { ...rest, room: WHOLE } as T
  })
  return hit ? out : ls
}
/** (Dec 29) each line with its floor. One saved before a PO's lines knew theirs has it from the estimate, by its room: the very same
 *  words, else the room's name alone, when only one floor has it */
export function withFloors<T extends IPOLine>(ls0: T[], est?: IPOLine[] | null): T[] {
  const ls = outOfRooms(ls0, est)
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
