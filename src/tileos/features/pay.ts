/* An installer's week, worked out from the site manager's daily updates and his PO: every day the update says how far each wall and floor moved;
 * square feet × the rate on his PO. (Dec 31) What he's paid is his bill (features/crewbills); this is only held beside it, so nobody bills for
 * work that isn't on the wall */
import type { Store } from '@/tileos/store'
import { kindOf } from './takeoff'
import { fmtMoney, type PersonKey } from '@/tileos/data/model'
import { tileOf } from '@/tileos/data/jobs'
import { addDaysIso } from '@/tileos/data/calendar'
import type { IPO } from '@/tileos/data/field'
import { shiftDeep } from '@/tileos/lib/today'

export interface PayWeek { key: string; label: string; dates: string[]; current?: boolean }
/** "Oct 5 – 10", or "Sep 28 – Oct 3" across a month */
export function weekRange(key: string) {
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const end = addDaysIso(key, 5)
  const m = (iso: string) => `${M[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`
  return key.slice(5, 7) === end.slice(5, 7) ? `${m(key)} – ${+end.slice(8, 10)}` : `${m(key)} – ${m(end)}`
}
const labelled = <T extends PayWeek>(w: T): T => ({ ...w, label: weekRange(w.key) })
/** the week we're in — a running total, approved once it's over */
export const THIS_WEEK: PayWeek = labelled(shiftDeep({ key: '2026-09-28', label: 'Sep 28 – Oct 3', dates: ['Sep 28', 'Sep 29', 'Sep 30', 'Oct 1', 'Oct 2', 'Oct 3'], current: true }))
export const PAY_WEEKS: PayWeek[] = shiftDeep([
  { key: '2026-09-21', label: 'Sep 21 – 26', dates: ['Sep 21', 'Sep 22', 'Sep 23', 'Sep 24', 'Sep 25', 'Sep 26'] },
  { key: '2026-09-14', label: 'Sep 14 – 19', dates: ['Sep 14', 'Sep 15', 'Sep 16', 'Sep 17', 'Sep 18', 'Sep 19'] },
]).map(labelled)
/** the six work days of a week, for column heads: "Mon 21" */
export const weekDays = (w: PayWeek) => w.dates.map((d, i) => ({ date: d, head: new Date(addDaysIso(w.key, i) + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short' }), num: d.split(' ')[1] }))

export interface PayLine { jobId: string; date: string; room: string; surface: string; from: number; to: number; sf: number | null; rate: number | null; amount: number | null; how: string }

/** the rate on his PO for this kind of work: per SF where the PO says so, or the PO line's amount ÷ its square feet */
function rateFor(lines: IPO['lines'], want: 'floor' | 'wall' | 'mosaic' | 'large' | 'border') {
  const perSF = (l: IPO['lines'][number]) => l.rate || (() => { const n = Number((l.qty.match(/([\d,]+)\s*SF/i)?.[1] || '').replace(/,/g, '')); return n ? Math.round((l.amount / n) * 100) / 100 : 0 })()
  const pick =
    want === 'mosaic' ? lines.find((l) => l.itemId === 'i-mosaic' || /mosaic/i.test(l.item)) :
    want === 'large' ? lines.find((l) => l.itemId === 'i-large' || /large|field/i.test(l.item)) :
    want === 'border' ? lines.find((l) => /border/i.test(l.item)) :
    want === 'wall' ? lines.find((l) => l.itemId === 'i-wall' || /wall/i.test(l.item)) :
    lines.find((l) => l.itemId === 'i-floor' || /floor|field|lobby/i.test(l.item))
  const l = pick || lines.find((x) => perSF(x) > 0)
  return l ? { rate: perSF(l), item: l.item } : null
}

type PayData = Pick<Store, 'diary' | 'rooms' | 'ipos'>
export function weekPay(s: PayData, crew: PersonKey, week: PayWeek) {
  const lines: PayLine[] = []
  Object.entries(s.diary).forEach(([jobId, entries]) => {
    const ipo = s.ipos.find((p) => p.jobId === jobId && p.crew === crew && p.status !== 'Rejected')
    entries
      .filter((e) => e.who === crew && week.dates.includes(e.date))
      .forEach((e) =>
        e.rooms.forEach((r) =>
          r.items.forEach((it) => {
            const x = s.rooms[jobId]?.find((rm) => rm.name === r.room)?.surfaces.find((y) => y.name === it.surface)
            const moved = it.to - it.from
            if (moved <= 0) return
            const base = { jobId, date: e.date, room: r.room, surface: it.surface, from: it.from, to: it.to }
            /* a lump-sum change order, paid by how far it got */
            const co = ipo?.changes.find((c) => c.status !== 'pending' && new RegExp(it.surface.split(' ')[0], 'i').test(c.text))
            if (!x?.sf && co) {
              lines.push({ ...base, sf: null, rate: null, amount: Math.round((co.amount * moved) / 100), how: `${co.co} · ${moved}% of ${fmtMoney(co.amount)}` })
              return
            }
            if (!x?.sf || !ipo) {
              lines.push({ ...base, sf: null, rate: null, amount: null, how: !ipo ? 'No PO for this project' : 'No square feet on this surface yet' })
              return
            }
            const k = kindOf(x)
            const t = tileOf(jobId, x.tile)
            const big = t ? Math.max(...(t.size.match(/\d+/g) || ['12']).map(Number)) : 12
            const want = k === 'shower-floor' ? (big <= 4 ? 'mosaic' : 'floor') : /border/i.test(x.name) ? 'border' : k === 'wall' ? 'wall' : big >= 48 ? 'large' : 'floor'
            const r0 = rateFor(ipo.lines, want)
            const sf = Math.round(((x.sf * moved) / 100) * 10) / 10
            const amount = r0 ? Math.round(sf * r0.rate) : null
            lines.push({ ...base, sf, rate: r0?.rate ?? null, amount, how: r0 ? `${sf} SF × $${r0.rate}` : 'No rate on the PO' })
          }),
        ),
      )
  })
  const order = (d: string) => week.dates.indexOf(d)
  lines.sort((a, b) => order(a.date) - order(b.date))
  const total = lines.reduce((n, l) => n + (l.amount || 0), 0)
  const days = new Set(lines.map((l) => l.date)).size
  const sf = Math.round(lines.reduce((n, l) => n + (l.sf || 0), 0))
  const jobs = Array.from(new Set(lines.map((l) => l.jobId)))
  const unpriced = lines.filter((l) => l.amount == null).length
  return { lines, total, days, sf, jobs, unpriced }
}
