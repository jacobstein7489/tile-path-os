/* (Dec 26, 22:41, Jacob: "It's supposed to pull in all line items from the estimate, and then I should be able to remove or
 * modify whatever I'm opening up. It just pulls in master shower install per plans 1370… Who decided it goes for Leo? I
 * never said it goes to Leo… I want to remove it. I can't") A PO before it goes. It's the job's: the estimate's lines, and
 * what was changed on them (a line taken off, how much, a line added) — the same whoever gets it, and kept on the job by
 * itself. Whose it is comes last: each installer's price for the same lines. Nobody is on it until he's picked */
import type { Store } from '@/tileos/store'
import type { IPO, IPOLine } from '@/tileos/data/field'
import { fmtMoney, type Job } from '@/tileos/data/model'
import { byRate, payFor } from '@/lib/poline'
import { lineKey } from './flows2'
import { blankPO, type EstPO } from './poest'
import { isGettingReady } from './steps'

export type Row = IPOLine & { k: string }
type Added = { k: string; item: string; n?: number; unit?: string; itemId?: string; room?: string; floor?: string; note?: string }
/** what was changed on the work, by line */
export type Work = { off: string[]; set: Record<string, { item?: string; n?: number }>; add: Added[] }
/** and one installer's own prices on this PO: his rate, or his pay typed in, or (Dec 31) no pay for it */
export type Edits = Work & { price: Record<string, Record<string, { rate?: number; pay?: number; free?: boolean }>> }
export const noEdits = (w?: Work): Edits => ({ off: [], set: {}, add: [], ...(w ? JSON.parse(JSON.stringify(w)) : {}), price: {} })

const unitOf = (qty: string) => qty.replace(/^[\d,.\s]+/, '')
const qtyOf = (n: number | undefined, unit: string) => (n ? `${n.toLocaleString('en-US')}${unit ? ` ${unit}` : ''}` : '')
/** each line with a name of its own (the same work twice in a room: the second is the second) */
export function keyed(ls: IPOLine[]): Row[] {
  const seen = new Map<string, number>()
  return ls.map((l) => { const b = lineKey(l), n = (seen.get(b) || 0) + 1; seen.set(b, n); return { ...l, k: n > 1 ? `${b}#${n}` : b } })
}
/** (Dec 28, 19:19, Jacob: "see the estimate and see the PO") what the customer pays, beside what he's paid: for a line, for
 *  a whole room (priced as one, not by the line), and in all. The office's eyes only */
export type Beside = { of: (l: IPOLine & { k?: string }, i: number) => number | undefined; room: (room: string) => number; all: number; /** (Dec 30) a discount on all of it, being tried: it's off of `all`, and on no line */ cut?: number }
export function besideOf(est: Pick<EstPO, 'lines' | 'sold' | 'whole'> | null | undefined, all: number): Beside | undefined {
  if (!est || !all) return undefined
  const by = new Map(keyed(est.lines).map((l, i) => [l.k, est.sold[i]]))
  const rooms = new Map<string, number>()
  est.whole.forEach((w) => rooms.set(w.room.trim().toLowerCase(), (rooms.get(w.room.trim().toLowerCase()) || 0) + w.amount))
  return { of: (l) => (l.k ? by.get(l.k) : undefined), room: (r) => rooms.get(r.trim().toLowerCase()) || 0, all }
}
/** the PO for one installer (`base`: the estimate's lines at his prices), with what was changed on it */
export function linesWith(base: Row[], e: Edits, crew: string | undefined, rate: (itemId: string) => number): Row[] {
  const work: Row[] = [
    ...base.filter((l) => !e.off.includes(l.k)).map((l) => {
      const c = e.set[l.k]
      if (!c) return l
      const n = c.n === undefined ? l.n : c.n || undefined
      return { ...l, item: c.item ?? l.item, ...(c.n === undefined ? {} : { n, qty: qtyOf(n, unitOf(l.qty)), amount: n && l.rate ? payFor(n, l.rate) : 0 }) }
    }),
    ...e.add.map(({ unit = '', ...a }) => { const r = a.itemId ? rate(a.itemId) : 0; return { ...a, qty: qtyOf(a.n, unit), ...(r ? { rate: r } : {}), amount: a.n && r ? payFor(a.n, r) : 0 } }),
  ]
  const his = (crew && e.price[crew]) || {}
  return work.map((l) => {
    const p = his[l.k]
    if (!p) return l
    const amount = p.pay ?? (l.n && p.rate ? payFor(l.n, p.rate) : 0), { free: _was, ...rest } = l
    return { ...rest, rate: p.rate, amount, ...(p.free && !amount ? { free: true } : {}) }
  })
}
/** (Dec 31, 17:04, Jacob: "when I adjust something on the PO for square footage… I should know that I adjusted 3% from it") */
export function byPct(was: number, now: number): string {
  if (!(was > 0) || Math.abs(was - now) < 0.005) return ''
  const p = (Math.abs(now - was) / was) * 100, n = p >= 1 ? Math.round(p) : Math.max(0.1, Math.round(p * 10) / 10)
  return `${n}% ${now < was ? 'less' : 'more'}`
}
/** how much of it the estimate has, when the PO has more or less: "Estimate 396 SF, 3% less" */
const qtyWas = (b: IPOLine | undefined, l: IPOLine) => (b?.n && (l.n || 0) !== b.n ? `Estimate ${b.qty}${l.n ? `, ${byPct(b.n, l.n)}` : ''}` : '')
/** (Dec 30, 12:09, Jacob: "trying to see if the adjustment should show… every time I edit it to show what was edited") what a line was
 *  before it was changed here: how much the estimate has, his usual price. The same as it was: nothing. The office's eyes only */
export function wasOf(b: IPOLine | undefined, l: IPOLine): string {
  const r = b?.rate && (l.rate || 0) !== b.rate ? `was ${fmtMoney(b.rate, { cents: b.rate % 1 !== 0 })}` : ''
  const f = b?.free && l.amount ? 'was no pay' : b && !b.free && !b.rate && l.free ? 'had no price' : ''
  return [qtyWas(b, l), r || f].filter(Boolean).join(' · ').replace(/^./, (c) => c.toUpperCase())
}
/** a PO beside the estimate it's from, once it's saved or out: what's more or less of on a line, what isn't on the estimate, and all of it in a
 *  few words. One from before its lines came in by room can't be held against it line by line: nothing's said */
export function besideEst(est: IPOLine[] | undefined, lines: Row[]): { of: (l: IPOLine & { k?: string }) => string; words: string } | undefined {
  if (!est?.length || !lines.length) return undefined
  const base = new Map(keyed(est).map((b) => [b.k, b])), on = lines.filter((l) => base.has(l.k))
  if (on.length < lines.length * 0.6) return undefined
  const more = lines.length - on.length, off = base.size - on.length, sf = (ls: IPOLine[]) => ls.reduce((n, l) => n + (/\bSF\b/i.test(l.qty) ? l.n || 0 : 0), 0)
  const was = on.map((l) => base.get(l.k)!), other = on.filter((l) => !/\bSF\b/i.test(base.get(l.k)!.qty) && !!base.get(l.k)!.n && l.n !== base.get(l.k)!.n).length, p = byPct(sf(was), sf(on)), say = (n: number, w: string) => (n ? `${n} ${n === 1 ? 'line' : 'lines'} ${w}` : '')
  const words = [p && `${p} square feet`, other ? `${other} other ${other === 1 ? 'quantity' : 'quantities'} changed` : '', say(more, 'added'), say(off, 'taken off')].filter(Boolean).join(', ')
  return { of: (l) => (l.k && base.has(l.k) ? qtyWas(base.get(l.k), l) : l.item.trim() ? 'Not on the estimate' : ''), words: words ? `Against the estimate: ${words}` : '' }
}
/** all of it as it was: the estimate's quantities and his usual prices. What was taken off, added or named here stays */
export function asItWas(e: Edits, base: Row[], crew: string): Edits {
  const had = new Map(base.map((b) => [b.k, b]))
  const set: Edits['set'] = {}
  Object.entries(e.set).forEach(([k, v]) => { if (v.item !== undefined) set[k] = { item: v.item }; if (v.n !== undefined && !had.get(k)?.n) set[k] = { ...set[k], n: v.n } })
  return { ...e, set, price: { ...e.price, [crew]: Object.fromEntries(Object.entries(e.price[crew] || {}).filter(([k]) => !had.get(k)?.rate && !had.get(k)?.free)) } }
}
/** what he just did on the lines, kept: a line off or changed is off or changed for everyone; a price is this one's */
export function changed(e: Edits, before: Row[], after: (IPOLine & { k?: string })[], crew?: string): Edits {
  const out: Edits = JSON.parse(JSON.stringify(e))
  before.filter((b) => !after.some((a) => a.k === b.k)).forEach((b) => { if (out.add.some((a) => a.k === b.k)) out.add = out.add.filter((a) => a.k !== b.k); else out.off.push(b.k) })
  after.forEach((a) => {
    const b = a.k ? before.find((x) => x.k === a.k) : undefined
    if (!b) { const k = `n${Date.now().toString(36)}${out.add.length}`; out.add.push({ k, item: a.item, n: a.n, unit: unitOf(a.qty), itemId: a.itemId, room: a.room, ...(a.floor ? { floor: a.floor } : {}) }); return }
    const own = out.add.find((x) => x.k === b.k)
    if (a.item !== b.item) { if (own) own.item = a.item; else out.set[b.k] = { ...out.set[b.k], item: a.item } }
    if (own && a.n && unitOf(a.qty) !== own.unit) own.unit = unitOf(a.qty)
    if ((a.n || 0) !== (b.n || 0)) {
      if (own) { own.n = a.n; own.unit = unitOf(a.qty) } else out.set[b.k] = { ...out.set[b.k], n: a.n || 0 }
      /* how much changed: the pay follows the rate again */
      Object.values(out.price).forEach((m) => { if (m[b.k]?.rate) delete m[b.k].pay })
    } else if (crew && ((a.rate || 0) !== (b.rate || 0) || a.amount !== b.amount || !!a.free !== !!b.free)) {
      const same = byRate(a)
      out.price[crew] = { ...out.price[crew], [b.k]: { rate: a.rate, ...(same ? {} : { pay: a.amount }), ...(a.free && !a.amount ? { free: true } : {}) } }
    }
  })
  return out
}
/** a PO saved for someone, opened again: his lines, as what's different from the estimate's */
export function editsFrom(lines: IPOLine[], base: Row[], crew: string): Edits {
  const e = noEdits()
  const work = (ls: IPOLine[]) => { const m = new Map<string, number>(); ls.forEach((l) => { const k = lineKey({ ...l, room: '' }); m.set(k, (m.get(k) || 0) + (l.n || 0)) }); return m }
  /* saved before the lines came in by room: the same work, added up. Room by room now, at the rate he had */
  const mine = work(lines), all = work(base)
  if (base.some((l) => l.room) && !lines.some((l) => l.room) && mine.size === all.size && [...mine].every(([k, n]) => Math.abs((all.get(k) ?? -1) - n) < 0.02)) {
    lines.forEach((l) => base.filter((b) => lineKey({ ...b, room: '' }) === lineKey(l) && l.rate && b.rate !== l.rate).forEach((b) => { e.price[crew] = { ...e.price[crew], [b.k]: { rate: l.rate } } }))
    return e
  }
  const left = new Map(base.map((b) => [b.k, b]))
  keyed(lines).forEach((l, i) => {
    const b = left.get(l.k), k = b ? l.k : `s${i}`
    if (b) {
      left.delete(l.k)
      if ((l.n || 0) !== (b.n || 0)) e.set[k] = { n: l.n || 0 }
      /* (one saved with a line that has no pay now, and no price typed for it: it's the same line) */
      if ((l.rate || 0) === (b.rate || 0) && (byRate(l) || l.amount === payFor(l.n, b.rate)) && (!l.free || b.free)) return
    } else e.add.push({ k, item: l.item, n: l.n, unit: unitOf(l.qty), itemId: l.itemId, room: l.room, ...(l.floor ? { floor: l.floor } : {}), note: l.note })
    if (l.rate || l.amount || l.free) { const same = byRate(l); e.price[crew] = { ...e.price[crew], [k]: { rate: l.rate, ...(same ? {} : { pay: l.amount }), ...(l.free && !l.amount ? { free: true } : {}) } } }
  })
  e.off = [...left.keys()]
  return e
}

/* ---------------- the drafts nobody meant ---------------- */
/** a line nobody wrote: "Master shower. Install per plans", at a share of the contract */
const filler = (l: IPOLine) => /(?:— |· |\. )[Ii]nstall per plans$/.test(l.item) && l.qty === 'Per plans'
type D = Pick<Store, 'jobs' | 'ipos' | 'prep' | 'bookings'>
/** nothing says he's on this job but a draft with his name: it's still being got ready, he has no days on it, no PO */
const onlyADraft = (d: D, j: Job, crew: string, but: string[]) => isGettingReady(j) && !(d.bookings || []).some((b) => b.jobId === j.id && b.crew === crew) && !d.ipos.some((p) => p.jobId === j.id && p.crew === crew && !but.includes(p.id) && !blankPO(p))
/** off the job, when a draft is all that put him there */
export function letGo(d: D, jobId: string, crew: string, but: string[]) {
  const j = d.jobs[jobId]
  if (!j || !onlyADraft(d, j, crew, but)) return
  if (j.crew === crew) delete j.crew
  if (d.prep[jobId]?.installer === crew) d.prep[jobId] = { ...d.prep[jobId], installer: 'tbd' }
}
/** until Dec 25 one tap on an installer's name in a project, even just to see his price, made him a PO (a line a room, at a
 *  share of the contract) and put him on the job. Those are off, and so is he. The job's PO is still to make: on the list,
 *  with nobody picked, filled in from its estimate. None of them: null */
export function noTapDrafts<T extends D>(d: T): T | null {
  const made = (d.ipos || []).filter((p) => p.status === 'Draft' && !p.check && !p.changes?.length && p.lines.length > 0 && p.lines.every(filler))
  if (!made.length) return null
  const ids = made.map((p) => p.id)
  const out: T = { ...d, jobs: { ...d.jobs }, prep: { ...d.prep }, ipos: d.ipos.filter((p) => !ids.includes(p.id)) }
  made.forEach((p) => {
    const j = out.jobs[p.jobId]
    if (!j) return
    out.jobs[j.id] = { ...j, qb: { ...(j.qb || {}), po: true } }
    letGo(out, j.id, p.crew, ids)
  })
  return out
}
/** its PO isn't wanted (now): off the list. It can still be made, from the project or the estimate */
export function skipPO(s: Pick<Store, 'jobs'>, jobId: string, ests?: string[]) {
  const j = s.jobs[jobId]
  if (j) j.qb = { ...(j.qb || {}), noPo: Array.from(new Set([...(j.qb?.noPo || []), ...(ests?.length ? ests : ['all'])])) }
}
/** the work as it was left, for these estimates */
export const workKey = (ests?: string[]) => (ests?.length ? [...ests].sort().join('+') : 'all')
export const isBlank = (w: Work) => !w.off.length && !w.add.length && !Object.keys(w.set).length
/** kept on the job by itself, as it's changed (`null`: it's on a PO now) */
export function keepWork(s: Pick<Store, 'jobs'>, jobId: string, ests: string[] | undefined, w: Work | null) {
  const j = s.jobs[jobId]
  if (!j) return
  const all = { ...(j.qb?.work || {}) }
  if (w && !isBlank(w)) all[workKey(ests)] = { off: w.off, set: w.set, add: w.add }
  else delete all[workKey(ests)]
  j.qb = { ...(j.qb || {}), work: all }
}
export const draftOf = (s: Pick<Store, 'ipos'>, id?: string): IPO | undefined => (id ? s.ipos.find((p) => p.id === id && p.status === 'Draft') : undefined)
