/* (Dec 15, Jacob: "where do I see the daily list… on schedule… show all the people working") Schedule → Crews: the
 * crew list that was sent, the way it went out — the same as its email: each crew and where, how many people, who's
 * nowhere and why, the touch-ups still open, what's on hold. Today's, and the next work day's once it's sent. Who sent
 * it and when. Whoever sends it (and the admin) can change it: sent again, it's emailed again, and that morning's
 * email is the new one. */
import * as React from 'react'
import { HardHat, Send } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { crewMailCompose, faceColors, type CrewLine } from '@/tileos/lib/crewmail'
import { PUBLISHED } from '@/tileos/lib/save'
import { TODAY, addDays, dayShort, dayLongFull } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'
import { nextWorkDay, crewHour } from './mytasks'

type Listed = { rows: CrewLine[]; jobs: Record<string, any>; punch: any[]; by?: string; on?: string; time?: string; kept: boolean }
/** that day's list: as it was sent (kept since Dec 15); a list sent before then, from each project's crew for that day */
export function crewListOf(s: Pick<Store, 'rules' | 'jobs' | 'punch'>, day: string): Listed | null {
  const k = s.rules.crewSent?.[day]
  if (k?.rows?.length) return { rows: k.rows, jobs: k.jobs || {}, punch: k.punch || [], by: k.by, on: k.on, time: k.time, kept: true }
  const plans = Object.values(s.jobs).flatMap((j) => {
    const c = j.onSite?.day === day ? j.onSite : j.crewPlan?.day === day ? j.crewPlan : undefined
    return c ? [{ j, c }] : []
  })
  if (!plans.length) return null
  const first = plans[0].c
  return { rows: plans.map(({ j, c }) => ({ jobId: j.id, crew: c.crew, workers: c.workers, note: '' })), jobs: s.jobs, punch: s.punch, by: first.by, on: first.on, time: first.time, kept: false }
}
/** "today at 7:40 AM", "yesterday at 6:12 PM", "Fri, Dec 11 at 6:05 PM" */
function sentWords(on?: string, time?: string) {
  if (!on) return ''
  const when = on === TODAY ? 'today' : on === addDays(TODAY, -1) ? 'yesterday' : dayShort(on)
  return time ? `${when} at ${time}` : when
}

export function CrewsView() {
  const s = useStore()
  const next = nextWorkDay(TODAY)
  const days = [TODAY, next]
  const [day, setDay] = React.useState(TODAY)
  const list = crewListOf(s, day)
  const me = meOf(s.role)
  /* whoever sends it, and the admin, can send or change it */
  const canSend = s.role === 'site' || s.role === 'owner'
  const sheet = React.useMemo(() => {
    if (!list) return ''
    const nm = (k: string) => PEOPLE[k as PersonKey]?.name
    return crewMailCompose({ jobs: list.jobs, punch: list.punch, nameOf: nm, shortOf: (k) => PEOPLE[k as PersonKey]?.short, faceOf: (k) => faceColors(PEOPLE[k as PersonKey]), by: (list.by && nm(list.by)) || 'the site manager', site: PUBLISHED }, list.rows, day, { morning: day === TODAY, inApp: true }).html.split(`${PUBLISHED}/`).join('/')
  }, [list, day])
  const on = (list?.rows || []).filter((r) => r.workers > 0)
  const people = on.reduce((n, r) => n + r.workers, 0)
  const sender = list?.by ? PEOPLE[list.by as PersonKey]?.short || PEOPLE[list.by as PersonKey]?.name : ''
  const site = PEOPLE[meOf('site')]?.short || 'the site manager'
  const hour = crewHour(s)
  const hourWord = `${hour > 12 ? hour - 12 : hour} ${hour >= 12 ? 'PM' : 'AM'}`
  return (
    <div className="flex min-h-0 flex-1 flex-col" data-crews-view>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-2 px-5 py-3 max-sm:px-3">
        <div className="flex rounded-[0.625rem] bg-wash p-1" role="tablist" aria-label="Which day">
          {days.map((d) => {
            const sent = !!crewListOf(s, d)
            return (
              <button key={d} type="button" role="tab" aria-selected={day === d} onClick={() => setDay(d)} className={cn('inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[0.8125rem] font-semibold transition max-md:h-10', day === d ? 'bg-white text-ink shadow-[0_1px_2px_rgba(35,34,30,.12)]' : 'text-muted hover:text-ink')} data-crews-day={d}>
                {d === TODAY ? 'Today' : d === addDays(TODAY, 1) ? 'Tomorrow' : dayLongFull(d).split(',')[0]}
                {!sent && <span className="h-1.5 w-1.5 rounded-full bg-faint" title="Not sent yet" />}
              </button>
            )
          })}
        </div>
        {list && (
          /* a phone: Change it beside the days, this under them */
          <span className="min-w-0 text-[0.8125rem] text-muted max-md:order-3 max-md:basis-full" data-crews-sent>
            <b className="font-semibold text-ink-2">{on.length} {on.length === 1 ? 'job' : 'jobs'} · {people} {people === 1 ? 'person' : 'people'}</b>
            {sender ? ` · sent by ${list.by === me ? 'you' : sender} ${sentWords(list.on, list.time)}` : ''}
          </span>
        )}
        {list && canSend && (
          <Button size="sm" className="ml-auto max-md:order-2 max-md:h-10" onClick={() => s.open({ t: 'crewreport', day })} data-crews-change>Change it</Button>
        )}
      </div>
      {list ? (
        <div className="min-h-0 flex-1 overflow-auto [&_table]:w-full" data-crews-list={day} dangerouslySetInnerHTML={{ __html: sheet }} />
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-14 text-center" data-crews-empty={day}>
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-wash text-muted"><HardHat className="h-5 w-5" /></span>
          <div>
            <div className="text-[0.9375rem] font-semibold text-ink">{day === TODAY ? 'Today’s list wasn’t sent' : 'Not sent yet'}</div>
            <div className="mt-0.5 text-[0.8125rem] text-muted">{day === TODAY ? 'Nobody sent where the crews are today.' : `It comes up for ${s.role === 'site' ? 'you' : site} at ${hourWord}, the evening before.`}</div>
          </div>
          {canSend && <Button variant="primary" icon={<Send />} onClick={() => s.open({ t: 'crewreport', day })} data-crews-send>{s.role === 'site' ? 'Send it' : 'Send it now'}</Button>}
        </div>
      )}
    </div>
  )
}
