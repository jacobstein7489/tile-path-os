/* (Dec 28, 19:19, Jacob: "The rates and stuff, once I put it in, it should be saved, right?… the prices for the installers
 * should also come from whatever we use the most") Each installer's prices, kept by themselves: a rate typed on a PO for
 * work he had no price for is his price from then on; and once a day what QuickBooks says we paid him most often fills in
 * what's missing (and takes the place of a price that was worked out from it the old way, the middle one). A price
 * someone typed is never changed by QuickBooks */
import { useStore, type Store } from '@/tileos/store'
import { TODAY } from '@/tileos/lib/today'
import type { PersonKey } from '@/tileos/data/model'
import { byRate, payFor } from '@/lib/poline'
import { readInstallerBills, type QbRead } from './qbrates'
import { loadBooks, readBooks, useBooks } from './reportsdata'
import { qbLive } from './qbsync'
import { isFree } from './poest'
import { hisPrice, pricesOnPOs, type PriceFrom } from './hisprice'

const near = (a: number, b: number) => Math.abs(a - b) < 0.005
export type Fill = { crew: PersonKey; itemId: string; rate: number; /** he had none of his own */ fresh: boolean }
/** what QuickBooks changes: a price he hasn't got (the standard one is his unless he was paid another one at least twice),
 *  and one that was read from it as the middle of all he was paid */
export function pricesToFill(s: Pick<Store, 'rules' | 'items'>, read: Pick<QbRead, 'crews'>): Fill[] {
  return read.crews.flatMap((c) => c.rates.flatMap((r): Fill[] => {
    const own = s.rules.crewRates?.[c.crew]?.[r.itemId], std = s.items.find((i) => i.id === r.itemId)?.cost || 0, from = s.rules.crewRatesFrom?.[c.crew]?.[r.itemId]
    /* (Dec 31) his last PO, or somebody, said it: QuickBooks doesn't change it */
    if (!(r.rate > 0) || (from && (from.by !== 'qb' || from.sure))) return []
    if (own == null) return std > 0 && (near(std, r.rate) || r.used < 2) ? [] : [{ crew: c.crew, itemId: r.itemId, rate: r.rate, fresh: true }]
    /* (Dec 31, 16:57, Jacob: "Niche is 57.50. I think it's 50") a price nobody ever paid him: the middle of two that were, from before */
    const all = r.all || [], middle = !all.some((x) => near(x, own)) && all.some((x, i) => all.some((y, k) => k > i && near((x + y) / 2, own)))
    return (near(own, r.was) || middle) && !near(own, r.rate) ? [{ crew: c.crew, itemId: r.itemId, rate: r.rate, fresh: false }] : []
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
const putFrom = (st: Pick<Store, 'rules'>, crew: string, itemId: string, f: PriceFrom | undefined) => {
  const all = { ...(st.rules.crewRatesFrom || {}) }, his = { ...(all[crew] || {}) }
  if (f) his[itemId] = f; else delete his[itemId]
  all[crew] = his; st.rules.crewRatesFrom = all
}
/** his price changed: the drafts of his that still had the one before have it too. A price typed on one stays */
export function moveDrafts(st: Pick<Store, 'ipos'>, crew: string, itemId: string, was: number, rate: number) {
  if (!(rate > 0) || near(was, rate)) return
  st.ipos.filter((p) => p.crew === crew && p.status === 'Draft' && !p.check).forEach((p) => p.lines.forEach((l) => {
    if (l.itemId !== itemId || l.free || !near(l.rate || 0, was) || (l.amount && !byRate(l))) return
    l.rate = rate
    if (l.n) l.amount = payFor(l.n, rate)
  }))
}
/** (Dec 31, 16:57, Jacob: "I made a PO… Why didn't the prices save?") his last PO decides: what it pays for each kind of work is his price from
 *  then on, whoever sent it. Looked at whenever a PO is opened; nothing new: nothing's done */
export function learnFromPOs(): number {
  const s0 = useStore.getState(), list = ['crew', 'client', 'site'].includes(s0.role) ? [] : pricesOnPOs(s0)
  if (!list.length) return 0
  s0.commit((st) => list.forEach((x) => {
    const but = st.rules.crewRatesFrom?.[x.crew]?.[x.itemId]?.but
    st.rules.crewRates = { ...(st.rules.crewRates || {}), [x.crew]: { ...(st.rules.crewRates?.[x.crew] || {}), [x.itemId]: x.rate } }
    const f = st.rules.crewRatesFrom?.[x.crew]?.[x.itemId]
    putFrom(st, x.crew, x.itemId, { by: 'po', po: x.po, on: x.on, was: f?.po === x.po && f.was != null ? f.was : x.was, ...(but ? { but } : {}) })
    moveDrafts(st, x.crew, x.itemId, x.was, x.rate)
  }), undefined, { undo: false })
  return list.length
}
let filling: Promise<number> | null = null
/** once a day, when a PO is opened: from the bills this device read last (read again when they're half a day old) */
export function fillCrewPrices(): Promise<number> {
  learnFromPOs()
  const s0 = useStore.getState()
  if (!qbLive() || !['owner', 'pm'].includes(s0.role) || (s0.rules.crewRatesAt === TODAY && s0.rules.crewDraftsAt === TODAY && s0.rules.crewMiddleAt)) return Promise.resolve(0)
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
        st.rules.crewMiddleAt = st.rules.crewMiddleAt || TODAY
        add.forEach((a) => {
          const was = hisPrice(st, a.crew, a.itemId).rate
          st.rules.crewRates = { ...(st.rules.crewRates || {}), [a.crew]: { ...(st.rules.crewRates?.[a.crew] || {}), [a.itemId]: a.rate } }
          putFrom(st, a.crew, a.itemId, { by: 'qb', on: TODAY })
          moveDrafts(st, a.crew, a.itemId, was, a.rate)
        })
        draftsToFill(st, read).forEach((d) => { const l = st.ipos.find((p) => p.id === d.id)?.lines[d.at]; if (l) { l.rate = d.rate; if (l.n) l.amount = payFor(l.n, d.rate) } })
      }, undefined, { undo: false })
      return add.length
    } catch { return 0 } finally { filling = null }
  })())
}
/** the price he has for a piece of work, his own or the standard one; none: 0 */
export const crewHas = (s: Pick<Store, 'rules' | 'items'>, crew: PersonKey, itemId: string) => hisPrice(s, crew, itemId).rate
/** (Dec 31, 12:10, Jacob: "for metals we don't pay") from now on: his price for it, or (0) no pay for it, on every PO. A price for work
 *  that had no pay: it's paid again. It gives the way back: how it was, and that this PO's price isn't his price */
export function keepPays(crew: PersonKey, list: { itemId: string; rate?: number }[], po?: string): () => void {
  const s0 = useStore.getState(), was = list.map((x) => ({ itemId: x.itemId, rate: s0.rules.crewRates?.[crew]?.[x.itemId], from: s0.rules.crewRatesFrom?.[crew]?.[x.itemId] })), said = list.map((x) => ({ itemId: x.itemId, to: s0.rules.noPay?.[x.itemId] }))
  const rule = (l: { itemId: string; to?: boolean | 'free' }[]) => l.length && useStore.getState().commit((s) => {
    const all = { ...(s.rules.noPay || {}) }
    l.forEach((x) => { if (x.to === undefined) delete all[x.itemId]; else all[x.itemId] = x.to })
    s.rules.noPay = all
  }, undefined, { undo: false })
  const paid = list.filter((x) => x.rate && x.rate > 0), none = list.filter((x) => !x.rate)
  if (paid.length) keepCrewRates(crew, paid, { by: po ? 'po' : 'hand', ...(po ? { po } : {}), on: TODAY })
  rule([...paid.filter((x) => isFree(s0, x.itemId)).map((x) => ({ itemId: x.itemId, to: false as const })), ...none.map((x) => ({ itemId: x.itemId, to: 'free' as const }))])
  return () => {
    if (paid.length) {
      const back = was.filter((x) => paid.some((p) => p.itemId === x.itemId))
      keepCrewRates(crew, back)
      useStore.getState().commit((s) => back.forEach((x) => putFrom(s, crew, x.itemId, po ? { ...(x.from || { by: x.rate == null ? 'qb' as const : 'hand' as const }), but: [...(x.from?.but || []).filter((id) => id !== po), po].slice(-12) } : x.from)), undefined, { undo: false })
    }
    rule(said)
  }
}
/** the prices this PO made his, back to what they were before it */
export function unlearn(crew: PersonKey, po: string) {
  const mine = Object.entries(useStore.getState().rules.crewRatesFrom?.[crew] || {}).filter(([, f]) => f.po === po && f.was != null)
  if (!mine.length) return
  keepCrewRates(crew, mine.map(([itemId, f]) => ({ itemId, rate: f.was })))
  useStore.getState().commit((s) => mine.forEach(([itemId, f]) => putFrom(s, crew, itemId, { by: f.was ? 'hand' : 'qb', but: [...(f.but || []).filter((id) => id !== po), po].slice(-12) })), undefined, { undo: false })
}
/** his prices from now on, and where they're from (`rate` none: put back the way it was, a price he didn't have is gone again) */
export const keepCrewRates = (crew: PersonKey, list: { itemId: string; rate?: number }[], from?: PriceFrom) => useStore.getState().commit((s) => {
  const his = { ...(s.rules.crewRates?.[crew] || {}) }
  list.forEach((x) => {
    const was = hisPrice(s, crew, x.itemId).rate, f = s.rules.crewRatesFrom?.[crew]?.[x.itemId]
    if (x.rate && x.rate > 0) his[x.itemId] = Math.round(x.rate * 100) / 100; else delete his[x.itemId]
    if (from) { const but = s.rules.crewRatesFrom?.[crew]?.[x.itemId]?.but?.filter((id) => id !== from.po); putFrom(s, crew, x.itemId, { ...from, ...(from.po ? { was: f?.po === from.po && f.was != null ? f.was : was } : {}), ...(but?.length ? { but } : {}) }); if (x.rate) moveDrafts(s, crew, x.itemId, was, x.rate) }
  })
  s.rules.crewRates = { ...(s.rules.crewRates || {}), [crew]: his }
}, undefined, { undo: false })
