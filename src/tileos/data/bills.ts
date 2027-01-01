/* The sample's installer bills (lib/crewbill): what each one checked off on his sample PO, week by week. Only where there's no company signed in */
import { leftOf, lineFor, mondayOf, type BillLine, type CrewBill, type PoRow } from '@/lib/crewbill'
import { addDays, TODAY } from '@/tileos/lib/today'
import { IPOS0 } from './field'

type Row = [po: string, line: number, much?: number, more?: Partial<BillLine>]
export function sampleBills(): CrewBill[] {
  const out: CrewBill[] = [], week = mondayOf(TODAY), at = (day: string, h: number) => `${day}T${h}:10:00Z`
  const add = (crew: string, back: number, day: number, state: CrewBill['state'], rows: Row[], more: Partial<CrewBill> = {}) => {
    const w = addDays(week, -7 * back), sent = at(addDays(w, day), 20), next = at(addDays(w, day), 21)
    const lines = rows.flatMap(([po, i, much, x]) => { const l = leftOf(IPOS0.find((p) => p.id === po) as unknown as PoRow, out)[i], b = l && lineFor(l, much ?? (l.of ? l.n : l.pct)); return b ? [{ ...b, ...x }] : [] })
    out.push({
      id: `${crew}.${w}`, crew, week: w, at: sent, lines, state,
      ...(['checked', 'approved', 'paid'].includes(state) ? { checked: { by: 'yakov', at: next } } : {}), ...(['approved', 'paid'].includes(state) ? { approved: { by: 'accounting', at: next } } : {}), ...(state === 'paid' ? { paid: { by: 'accounting', at: next } } : {}),
      log: [{ at: sent, who: crew, text: 'Sent his bill' }], ...more,
    })
  }
  add('philip', 2, 3, 'paid', [['IPO-828', 0, 75], ['IPO-119', 0, 90]])
  add('alex', 2, 3, 'paid', [['IPO-2385', 0, 75]])
  add('leo', 1, 3, 'checked', [['IPO-118', 0, 200], ['IPO-118', 1, 60, { now: 720, nowN: 40, say: 'The back wall isn’t done' }]])
  add('alex', 1, 3, 'approved', [['IPO-2385', 1, 50]])
  add('philip', 0, 0, 'sent', [['IPO-119', 0, 120], ['IPO-119', 1, 200], ['IPO-119', 3, 50]], { note: 'The rest of the walls next week' })
  return out
}
