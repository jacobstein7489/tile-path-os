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
let filling: Promise<number> | null = null
/** once a day, when a PO is opened: from the bills this device read last (read again when they're half a day old) */
export function fillCrewPrices(): Promise<number> {
  const s0 = useStore.getState()
  if (!qbLive() || !['owner', 'pm'].includes(s0.role) || s0.rules.crewRatesAt === TODAY) return Promise.resolve(0)
  return (filling ||= (async () => {
    try {
      await loadBooks()
      const b = useBooks.getState().books
      if (!b || Date.now() - b.at > 12 * 3600e3) await readBooks()
      const books = useBooks.getState().books
      if (!books) return 0
      const s = useStore.getState()
      const add = pricesToFill(s, readInstallerBills(s, books.vendors, books.bills, books.since, s.rules.qbVendors || {}, undefined, books.invoices))
      s.commit((st) => {
        st.rules.crewRatesAt = TODAY
        if (!add.length) return
        const all = { ...(st.rules.crewRates || {}) }
        add.forEach((a) => { all[a.crew] = { ...(all[a.crew] || {}), [a.itemId]: a.rate } })
        st.rules.crewRates = all
      }, undefined, { undo: false })
      return add.length
    } catch { return 0 } finally { filling = null }
  })())
}
/** the price he has for a piece of work, his own or the standard one; none: 0 */
export const crewHas = (s: Pick<Store, 'rules' | 'items'>, crew: PersonKey, itemId: string) => s.rules.crewRates?.[crew]?.[itemId] ?? (s.items.find((i) => i.id === itemId)?.cost || 0)
/** typed on a PO: his prices from now on (`was`: put back the way they were, a price he didn't have is gone again) */
export const keepCrewRates = (crew: PersonKey, list: { itemId: string; rate?: number }[]) => useStore.getState().commit((s) => {
  const his = { ...(s.rules.crewRates?.[crew] || {}) }
  list.forEach((x) => { if (x.rate && x.rate > 0) his[x.itemId] = Math.round(x.rate * 100) / 100; else delete his[x.itemId] })
  s.rules.crewRates = { ...(s.rules.crewRates || {}), [crew]: his }
}, undefined, { undo: false })
