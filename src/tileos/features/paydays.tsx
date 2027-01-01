/* An installer's week the way the daily updates came in: beside his bill (features/crewbill-ui), to hold it against */
import * as React from 'react'
import { useStore } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney, type PersonKey } from '@/tileos/data/model'
import { isoFromLabel, TODAY } from '@/tileos/lib/today'
import { addDaysIso } from '@/tileos/data/calendar'
import { takesTile, countedOf, surfacePct } from '@/tileos/data/jobs'
import { wordOf, areaName } from './job/update'
import { MediaTile } from './field'
import { prepFits, startOfDay } from './progress'
import { WorkCard } from './greenwin'
import type { weekPay, PayLine as PayItem } from './pay'

/** (Dec 21) day by day, the way the daily updates came in. (19:42, Jacob: "we look at the whole job as 100%… prep,
 *  install, and everything, the whole bathroom… floor, walls, whatever it is") each room that moved: how far the whole
 *  room got (floor and walls together), what was done in it, what that's worth on his PO, that day's photo */
export function PayDays({ row }: { row: { crew: PersonKey; calc: ReturnType<typeof weekPay> } }) {
  const s = useStore()
  const same = (a?: string, b?: string) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase()
  const days: { date: string; jobId: string; lines: PayItem[] }[] = []
  row.calc.lines.forEach((l) => {
    let d = days.find((x) => x.date === l.date && x.jobId === l.jobId)
    if (!d) { d = { date: l.date, jobId: l.jobId, lines: [] }; days.push(d) }
    d.lines.push(l)
  })
  const many = row.calc.jobs.length > 1
  if (!days.length) return <div className="rounded-[0.875rem] border border-line bg-white px-4 py-3.5 text-[0.9375rem] text-muted" data-pay-none>No daily update with his work this week yet.</div>
  /* how far the whole room was on a morning: every floor and wall in it, by its square feet */
  const roomAt = (jobId: string, room: string, iso: string): number | null => {
    const r = s.rooms[jobId]?.find((x) => same(x.name, room))
    if (!r) return null
    const xs = countedOf(r.surfaces)
    const w = xs.reduce((n, x) => n + (x.sf || 10), 0)
    if (!w) return null
    return Math.round(xs.reduce((n, x) => n + ((x.sf || 10) * startOfDay(s.diary[jobId], r.name, x.name, surfacePct(x), iso)) / 100, 0) / w * 100)
  }
  const low = (w: string) => w.charAt(0).toLowerCase() + w.slice(1)
  return (
    <div className="flex flex-col gap-3" data-pay-days>
      {days.map((d) => {
        /* that day's update (two sent the same day: both) */
        const es = (s.diary[d.jobId] || []).filter((x) => x.date === d.date && x.who === row.crew)
        const e = es[0]
        const media = es.flatMap((x) => x.rooms.flatMap((r) => (r.media || []).map((m) => ({ ...m, room: r.room, day: x.day, who: x.who }))))
        const notes = es.map((x) => x.note).filter(Boolean)
        const sum = d.lines.reduce((n, l) => n + (l.amount || 0), 0)
        const iso = isoFromLabel(d.date) || TODAY
        const rooms = Array.from(new Set(d.lines.map((l) => l.room)))
        return (
          <WorkCard key={d.date + d.jobId} name={e?.day || d.date} more={[many ? s.jobs[d.jobId]?.name : '', e?.workers ? `${e.workers} on site` : ''].filter(Boolean).join(', ')} sum={fmtMoney(sum)} data-pay-day={d.date}>
            {rooms.map((room, at) => {
              const ls = d.lines.filter((l) => l.room === room)
              const amount = ls.reduce((n, l) => n + (l.amount || 0), 0)
              const priced = ls.some((l) => l.amount != null)
              const pics = media.filter((m) => same(m.room, room))
              const from = roomAt(d.jobId, room, iso)
              const to = roomAt(d.jobId, room, addDaysIso(iso, 1))
              return (
                <div key={room} className={cn('flex items-start gap-3.5 px-4 py-3', at > 0 && 'border-t border-line-2')} data-pay-room={room}>
                  {pics.length > 0 && <MediaTile m={pics[0]} className="h-12 w-12 !aspect-square shrink-0 rounded-[0.625rem]" onClick={() => s.open({ t: 'media', items: media, index: media.indexOf(pics[0]) })} />}
                  <div className="min-w-0 flex-1">
                    <div className="break-words text-[0.9375rem] font-medium leading-snug text-ink">{room}{from != null && to != null && <>{' '}<span className="whitespace-nowrap font-normal text-muted tnum" data-pay-room-pct={`${from}→${to}`}>{from}% to {to}%</span></>}</div>
                    {ls.map((l) => {
                      const x = s.rooms[l.jobId]?.find((r) => same(r.name, l.room))?.surfaces.find((y) => same(y.name, l.surface))
                      const takes = takesTile(l.surface)
                      const prep = prepFits(l.room, l.surface)
                      const fromW = wordOf(l.from, takes, prep) || `${l.from}%`
                      const toW = wordOf(l.to, takes, prep) || `${l.to}%`
                      const moved = !l.from ? low(toW) : fromW === toW ? `${low(toW)}, ${l.from}% to ${l.to}%` : `${low(fromW)} to ${low(toW)}`
                      const how = l.sf != null && l.rate != null ? `${l.sf}\u00a0SF at\u00a0$${l.rate}` : l.how
                      return (
                        <div key={l.surface} className="mt-0.5 break-words text-[0.875rem] leading-snug text-muted" data-pay-line={areaName(l.room, l.surface)}>
                          <span className="text-ink-2" data-pay-area>{x?.name || l.surface}</span>: <span data-pay-moved>{moved}</span>, <span className={cn('tnum', l.amount == null && 'font-medium text-warn-700')} data-pay-how>{how}</span>
                        </div>
                      )
                    })}
                  </div>
                  <span className="shrink-0 text-right text-[0.9375rem] font-medium tnum text-ink" data-pay-amount>{priced ? fmtMoney(amount) : ''}</span>
                </div>
              )
            })}
            {notes.length > 0 && <p className="m-0 border-t border-line-2 px-4 py-2.5 text-[0.875rem] leading-snug text-ink-2" data-pay-note>{notes.join(' ')}</p>}
          </WorkCard>
        )
      })}
    </div>
  )
}
