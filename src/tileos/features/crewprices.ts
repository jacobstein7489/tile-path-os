/* (Dec 28, 19:19, Jacob: "The rates and stuff, once I put it in, it should be saved, right?… the prices for the installers
 * should also come from whatever we use the most") Each installer's prices, kept by themselves: a rate typed on a PO for
 * work he had no price for is his price from then on; and once a day what QuickBooks says we paid him most often fills in
 * what's missing (and takes the place of a price that was worked out from it the old way, the middle one). A price
 * someone typed is never changed by QuickBooks */
import { useStore, type Store } from '@/tileos/store'
import { TODAY } from '@/tileos/lib/today'
import type { PersonKey } from '@/tileos/data/model'
import { readInstallerBills, type QbRead } from './qbrates'
import { loadBooks, readBooks, useBooks } from './reportsdata'
import { qbLive } from './qbsync'
import { isFree } from './poest'

const near = (a: number, b: number) => Math.abs(a - b) < 0.005
export type Fill = { crew: PersonKey; itemId: string; rate: number; /** he had none of his own */ fresh: boolean }
/** what QuickBooks changes: a price he hasn't got (the standard one is his unless he was paid another one at least twice),
 *  and one that was read from it as the middle of all he was paid */
export function pricesToFill(s: Pick<Store, 'rules' | 'items'>, read: Pick<QbRead, 'crews'>): Fill[] {
  return read.crews.flatMap((c) => c.rates.flatMap((r): Fill[] => {
    const own = s.rules.crewRates?.[c.crew]?.[r.itemId], std = s.items.find((i) => i.id === r.itemId)?.cost || 0
    if (!(r.rate > 0)) return []
    if (own == null) return std > 0 && (near(std, r.rate) || r.used < 2) ? [] : [{ crew: c.crew, itemId: r.itemId, rate: r.rate, fresh: true }]
    return near(own, r.was) && !near(own, r.rate) ? [{ crew: c.crew, itemId: r.itemId, rate: r.rate, fresh: false }] : []
  }))
}
/** (Dec 29, 9:30, Jacob: "did you update even draft POs to pull the price that was used the most for that installer?") a draft
 *  made before still has the price it was made with, the middle one or the standard one: it takes his price now. A price
 *  someone typed stays */
export function draftsToFill(s: Pick<Store, 'rules' | 'items' | 'ipos'>, read: Pick<QbRead, 'crews'>): { id: string; at: number; rate: number }[] {
  return s.ipos.filter((p) => p.status === 'Draft' && !p.check).flatMap((p) => {
    const rates = read.crews.find((c) => c.crew === p.crew)?.rates || []
    return p.lines.flatMap((l, at) => {
      const now = l.itemId ? crewHas(s, p.crew, l.itemId) : 0
      if (!l.rate || !now || near(l.rate, now)) return []
      const was = rates.find((r) => r.itemId === l.itemId)?.was, std = s.items.find((i) => i.id === l.itemId)?.cost || 0
      return (was && near(l.rate, was)) || (std && near(l.rate, std)) ? [{ id: p.id, at, rate: now }] : []
    })
  })
}
let filling: Promise<number> | null = null
/** once a day, when a PO is opened: from the bills this device read last (read again when they're half a day old) */
export function fillCrewPrices(): Promise<number> {
  const s0 = useStore.getState()
  if (!qbLive() || !['owner', 'pm'].includes(s0.role) || (s0.rules.crewRatesAt === TODAY && s0.rules.crewDraftsAt === TODAY)) return Promise.resolve(0)
  return (filling ||= (async () => {
    try {
      await loadBooks()
      const b = useBooks.getState().books
      if (!b || Date.now() - b.at > 12 * 3600e3) await readBooks()
      const books = useBooks.getState().books
      if (!books) return 0
      const s = useStore.getState()
      const read = readInstallerBills(s, books.vendors, books.bills, books.since, s.rules.qbVendors || {}, undefined, books.invoices), add = pricesToFill(s, read)
      s.commit((st) => {
        st.rules.crewRatesAt = TODAY
        st.rules.crewDraftsAt = TODAY
        if (add.length) {
          const all = { ...(st.rules.crewRates || {}) }
          add.forEach((a) => { all[a.crew] = { ...(all[a.crew] || {}), [a.itemId]: a.rate } })
          st.rules.crewRates = all
        }
        draftsToFill(st, read).forEach((d) => { const l = st.ipos.find((p) => p.id === d.id)?.lines[d.at]; if (l) { l.rate = d.rate; if (l.n) l.amount = Math.round(l.n * d.rate) } })
      }, undefined, { undo: false })
      return add.length
    } catch { return 0 } finally { filling = null }
  })())
}
/** the price he has for a piece of work, his own or the standard one; none: 0 */
export const crewHas = (s: Pick<Store, 'rules' | 'items'>, crew: PersonKey, itemId: string) => s.rules.crewRates?.[crew]?.[itemId] ?? (s.items.find((i) => i.id === itemId)?.cost || 0)
/** (Dec 31, 12:10, Jacob: "for metals we don't pay") from now on: his price for it, or (0) no pay for it, on every PO. A price for work
 *  that had no pay: it's paid again. It gives the way back */
export function keepPays(crew: PersonKey, list: { itemId: string; rate?: number }[]): () => void {
  const s0 = useStore.getState(), rates = list.map((x) => ({ itemId: x.itemId, rate: s0.rules.crewRates?.[crew]?.[x.itemId] })), said = list.map((x) => ({ itemId: x.itemId, to: s0.rules.noPay?.[x.itemId] }))
  const rule = (l: { itemId: string; to?: boolean | 'free' }[]) => l.length && useStore.getState().commit((s) => {
    const all = { ...(s.rules.noPay || {}) }
    l.forEach((x) => { if (x.to === undefined) delete all[x.itemId]; else all[x.itemId] = x.to })
    s.rules.noPay = all
  }, undefined, { undo: false })
  const paid = list.filter((x) => x.rate && x.rate > 0), none = list.filter((x) => !x.rate)
  if (paid.length) keepCrewRates(crew, paid)
  rule([...paid.filter((x) => isFree(s0, x.itemId)).map((x) => ({ itemId: x.itemId, to: false as const })), ...none.map((x) => ({ itemId: x.itemId, to: 'free' as const }))])
  return () => { if (paid.length) keepCrewRates(crew, rates.filter((x) => paid.some((p) => p.itemId === x.itemId))); rule(said) }
}
/** typed on a PO: his prices from now on (`was`: put back the way they were, a price he didn't have is gone again) */
export const keepCrewRates = (crew: PersonKey, list: { itemId: string; rate?: number }[]) => useStore.getState().commit((s) => {
  const his = { ...(s.rules.crewRates?.[crew] || {}) }
  list.forEach((x) => { if (x.rate && x.rate > 0) his[x.itemId] = Math.round(x.rate * 100) / 100; else delete his[x.itemId] })
  s.rules.crewRates = { ...(s.rules.crewRates || {}), [crew]: his }
}, undefined, { undo: false })
