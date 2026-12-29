/* (Dec 28, 16:53, Jacob: an estimate's prices come from what's set in QuickBooks, not from an average) The price each product
 * and service has in QuickBooks. Read once in a while and kept on this device, so it's there the moment an estimate is
 * written; the Items list takes the same prices. One with no price there keeps what it was charged last */
import { create } from 'zustand'
import { useStore } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { getLocal, putLocal } from '@/tileos/lib/localdb'

type Kept = { at: number; by: Record<string, number> }
const KEY = 'tileos-qb-prices'
const norm = (n: string) => n.trim().toLowerCase()
export const useQbPrices = create<Kept>(() => ({ at: 0, by: {} }))
/** a product by its whole name ("Labor:Floor Tile Install") and by its own, when only one is called that */
export function pricesBy(items: { name: string; price?: number }[]): Record<string, number> {
  const by: Record<string, number> = {}, own = new Map<string, number[]>()
  items.forEach((i) => {
    const p = Number(i.price) || 0
    if (p > 0) by[norm(i.name)] = p
    const last = norm(i.name.split(':').pop() || '')
    if (last) own.set(last, [...(own.get(last) || []), p])
  })
  own.forEach((ps, k) => { if (ps.length === 1 && ps[0] > 0 && !(k in by)) by[k] = ps[0] })
  return by
}
/** what QuickBooks has for it, none: nothing */
export const qbPrice = (item?: string): number | undefined => { if (!item) return undefined; const by = useQbPrices.getState().by; return by[norm(item)] ?? by[norm(item.split(':').pop() || '')] }

/** the Items list has the same prices (someone who may change it is looking) */
function onItems() {
  const s = useStore.getState()
  if (!['owner', 'pm', 'office'].includes(s.role)) return
  const off = s.items.filter((i) => i.type !== 'material' && !!i.qb).flatMap((i) => { const p = qbPrice(i.qb); return p && Math.abs(p - (i.price || 0)) > 0.004 ? [{ id: i.id, p }] : [] })
  if (off.length) s.commit((st) => { off.forEach((x) => { const i = st.items.find((y) => y.id === x.id); if (i) i.price = x.p }) }, undefined, { undo: false })
}
let going: Promise<void> | null = null
/** what this device has, right away; read again from QuickBooks when that's more than an hour old */
export function loadQbPrices(force = false): Promise<void> {
  if (!REAL.qb?.items) return Promise.resolve()
  return (going ||= (async () => {
    try {
      if (!useQbPrices.getState().at) { const had = await getLocal<Kept>(KEY).catch(() => null); if (had?.by && !useQbPrices.getState().at) useQbPrices.setState(had) }
      if (!force && Date.now() - useQbPrices.getState().at < 3600e3) return
      const r = await REAL.qb!.items()
      if (!r.ok) return
      const now = { at: Date.now(), by: pricesBy(r.items) }
      useQbPrices.setState(now)
      void putLocal(KEY, now).catch(() => { /* not kept: read again next time */ })
      onItems()
    } catch { /* what was read before stands */ } finally { going = null }
  })())
}
