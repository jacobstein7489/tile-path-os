/* (Dec 25, 15:51, Jacob: "I have to go to QuickBooks, find the estimate, create the purchase order… it doesn't pull in
 * the rates on its own… for certain things we don't pay, for example install saddles, so we have to manually remove
 * saddles") an installer's PO from the job's approved estimates in QuickBooks: every line of work, at his own price,
 * without what installers aren't paid for. Never what the customer pays */
import type { Store } from '@/tileos/store'
import type { IPOLine } from '@/tileos/data/field'
import type { QbEstLine } from '@/lib/quickbooks'
import { qbEstimatesCached, approvedFor, type QbEst } from './qbscope'

type S = Pick<Store, 'jobs' | 'items' | 'rules'>
/** work installers aren't paid for: set on a line of a PO ("Never pay for this"); saddles, until someone says otherwise */
export const noPay = (s: Pick<Store, 'rules'>, key: string, name: string) => s.rules.noPay?.[key] ?? /\bsaddles?\b/i.test(name)
export type EstPO = { lines: IPOLine[]; /** left off, with their names */ off: { key: string; name: string }[]; /** something on the estimate to look at (a discount) */ look: string[] }
const isRoom = (l: QbEstLine) => !l.amount && !l.rate && (!l.item || /^[\s\-–—.]*$/.test(l.item))
const inWords = (t: string, unit: string) => { const m = new RegExp(`(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:${unit === 'LF' ? 'lf|lin' : 'sf|sq'})`, 'i').exec(t); return m ? Number(m[1].replace(/,/g, '')) : 0 }

/** the PO's lines for one installer (`rate`: what he gets for a piece of work). Nothing approved in QuickBooks: null */
export function poFromEstimates(s: S, jobId: string, rate: (itemId: string) => number, list: QbEst[] | null = qbEstimatesCached()): EstPO | null {
  const job = s.jobs[jobId]
  const ests = job && list ? approvedFor(job, list) : []
  if (!ests.some((e) => e.lines.length)) return null
  const by = new Map<string, IPOLine & { key: string }>()
  const off = new Map<string, string>()
  const look: string[] = []
  const itemOf = (l: QbEstLine) => { const n = (l.item || '').trim().toLowerCase(); const last = n.split(':').pop()!; return n ? s.items.find((i) => (i.qb || '').toLowerCase() === n || i.name.toLowerCase() === n) || s.items.find((i) => i.name.toLowerCase() === last || (i.qb || '').toLowerCase() === last) : undefined }
  const add = (l: QbEstLine, pay: boolean) => {
    const it = itemOf(l)
    if (it && it.type !== 'labor') return
    const words = (l.desc || l.item || '').split('\n')[0].trim()
    const key = it?.id || `d:${words.toLowerCase().slice(0, 60)}`
    const name = it?.name || words || 'Work'
    if (noPay(s, key, `${name} ${words}`)) { off.set(key, name); return }
    const unit = it?.unit || ''
    /* QuickBooks' "1", with the size in the words: "(26sf)" */
    const n = (l.qty || 1) === 1 && (unit === 'SF' || unit === 'LF') ? inWords(l.desc || '', unit) || 1 : l.qty || 1
    const r = it && pay ? rate(it.id) : 0
    const was = by.get(key)
    if (was) { was.n = (was.n || 0) + n; if (r) was.rate = r }
    else by.set(key, { key, item: name, itemId: it?.id, n, rate: r, qty: unit, amount: 0 })
  }
  for (const e of ests) {
    /* a room at a time: "Complete installation as described above" is the price of the lines over it. He has a price for
       it: that's his pay. None: the lines over it are, each at his price */
    let room: QbEstLine[] = []
    const flush = () => {
      const whole = room.filter((l) => l.amount > 0 && /described above|as above|\bcomplete\b/i.test(l.desc || ''))
      const paidWhole = whole.some((l) => { const it = itemOf(l); return !!it && rate(it.id) > 0 })
      const free = room.some((l) => !l.amount)
      room.forEach((l) => {
        if (l.amount < 0 || /discount/i.test(l.item || '')) { look.push((l.desc || l.item || 'A discount').split('\n')[0].trim()); return }
        if (free && whole.length) { if (whole.includes(l)) { if (paidWhole) add(l, true); return } if (!l.amount && paidWhole) return }
        /* a plain note, with no product and no price, isn't work to pay for */
        if (!l.amount && !itemOf(l)) return
        add(l, true)
      })
      room = []
    }
    e.lines.forEach((l) => { if (isRoom(l)) flush(); else room.push(l) })
    flush()
  }
  const lines = [...by.values()].map(({ key: _k, qty: unit, ...l }) => {
    const n = Math.round((l.n || 0) * 100) / 100
    return { ...l, n, qty: `${n.toLocaleString('en-US')}${unit && unit !== 'LS' && unit !== 'EA' ? ` ${unit}` : ''}`, amount: Math.round(n * (l.rate || 0)) }
  })
  return { lines, off: [...off].map(([key, name]) => ({ key, name })), look }
}
