/* (Dec 25, Jacob: "Yakov wants to see a report, by the daily list before he sends it out. So like where the crews are…
 * all the jobs, all the outstanding. He doesn't have a way to see it only by going there") Where the crews are — the
 * crew list as a page anyone who runs the jobs can open at any time, without sending anything: today's (as it was sent
 * this morning or last night), or the next work day's as it stands. The same parts as the email: on site (by crew),
 * nobody there and why, the touch-ups still open, what's on hold — each job's problems and touch-ups under it. Tap a job:
 * its project. Send the crew list (or change it, once it's out) from its top */
import * as React from 'react'
import { CircleAlert, HardHat, PauseCircle, Send, Wrench, UsersRound } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Page, Bubbles, Group } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import { TODAY, addDays, dayShort } from '@/tileos/lib/today'
import { crewDay, crewLines, crewWhen, nextWorkDay } from './mytasks'
import { sentFor } from './crewday'

type Line = ReturnType<typeof crewLines>[number]
const held = (j?: Job) => !!j?.hold && !['complete', 'closeout'].includes(j.stage)
const siteOf = (j?: Job) => (j ? (j.address || '').trim() || j.name : '')
const ppl = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`

/** the day's list, in its parts — as the email has them */
export function crewsView(s: Store, day: string) {
  const rows = crewLines(s, day).filter((r) => s.jobs[r.jobId])
  const name = (r: Line) => PEOPLE[r.crew as PersonKey]?.name || '~'
  const on = rows.filter((r) => r.workers > 0).sort((a, b) => name(a).localeCompare(name(b)) || siteOf(s.jobs[a.jobId]).localeCompare(siteOf(s.jobs[b.jobId])))
  const off = rows.filter((r) => !(r.workers > 0) && !held(s.jobs[r.jobId]))
  const listed = new Set(rows.map((r) => r.jobId))
  const touchups = (id: string) => s.punch.filter((p) => p.jobId === id && p.status !== 'verified')
  const tu = Object.values(s.jobs).filter((j) => j.stage === 'punch' && !j.hold && !listed.has(j.id) && touchups(j.id).length).sort((a, b) => siteOf(a).localeCompare(siteOf(b)))
  const hold = Object.values(s.jobs).filter((j) => held(j)).sort((a, b) => siteOf(a).localeCompare(siteOf(b)))
  return { rows, on, off, tu, hold, touchups, people: on.reduce((n, r) => n + r.workers, 0) }
}
/** today's, for the number on Reports */
export const crewsNow = (s: Store) => crewsView(s, TODAY)

type Part = 'all' | 'on' | 'off' | 'tu' | 'hold'
export function CrewsReportPage() {
  const s = useStore()
  const next = nextWorkDay(TODAY)
  const [day, setDay] = React.useState(() => (crewDay() === TODAY ? TODAY : next))
  const [part, setPart] = React.useState<Part>('all')
  const v = crewsView(s, day)
  const kept = sentFor(s, day)
  const canSend = s.role === 'site' || s.role === 'owner'
  const sentWords = kept ? `Sent by ${kept.byName || PEOPLE[kept.by as PersonKey]?.short || 'the site manager'} ${kept.on === TODAY ? 'today' : kept.on === addDays(TODAY, -1) ? 'yesterday' : dayShort(kept.on)}${kept.time ? ` at ${kept.time}` : ''}` : 'Not sent yet'
  const pick = (k: Part) => () => setPart(part === k ? 'all' : k)
  const show = (k: Part) => part === 'all' || part === k
  const problems = (id: string) => s.tasks.filter((t) => t.jobId === id && t.state !== 'done' && t.tone === 'bad')
  /* one job: its crew's circle, the job site in bold, what to know under it (its problems in red, its touch-ups), and
     what's on its right */
  const row = (jobId: string, o: { who?: string; under?: string; right: React.ReactNode; rightCls?: string }) => {
    const j = s.jobs[jobId]
    const tus = v.touchups(jobId)
    const bad = problems(jobId)
    return (
      <button key={jobId} type="button" onClick={() => s.go({ page: 'job', id: jobId })} className="flex w-full items-start gap-3 border-t border-line-2 px-4 py-3 text-left transition-colors first:border-t-0 hover:bg-[#f7f5f1] max-md:px-3.5" data-crews-job={jobId}>
        <span className="mt-0.5 shrink-0">{o.who ? <Avatar who={o.who as PersonKey} size={26} /> : <span className="block h-[1.625rem] w-[1.625rem]" />}</span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[0.9375rem] font-semibold leading-snug text-ink">{siteOf(j)}</span>
          {o.under && <span className="block break-words text-[0.8125rem] leading-snug text-muted">{o.under}</span>}
          {bad.map((t) => <span key={t.id} className="block break-words text-[0.8125rem] leading-snug text-bad-600" data-crews-problem>{t.title}</span>)}
          {tus.map((p) => <span key={p.id} className="block break-words text-[0.8125rem] leading-snug text-ink-2" data-crews-touchup>• {p.text}{p.status === 'verify' ? ' (fixed, to check)' : ''}</span>)}
        </span>
        <span className={cn('tnum shrink-0 pt-0.5 text-[0.875rem]', o.rightCls || 'text-ink-2')}>{o.right}</span>
      </button>
    )
  }
  const crewOf = (r: Line) => [PEOPLE[r.crew as PersonKey]?.short || PEOPLE[r.crew as PersonKey]?.name, r.note].filter(Boolean).join(' · ')
  const why = (r: Line) => [PEOPLE[r.crew as PersonKey]?.short, r.note || (r.why ? r.why.replace(/^./, (c) => c.toUpperCase()) : '')].filter(Boolean).join(' · ')
  const holdWhy = (j: Job) => { const h = j.hold && typeof j.hold === 'object' ? j.hold : undefined; return [h?.shortage ? 'Waiting for the tile' : h?.reason || 'On hold', h?.since ? `since ${h.since}` : ''].filter(Boolean).join(' · ') }
  const nothing = !v.on.length && !v.off.length && !v.tu.length && !v.hold.length
  return (
    <Page
      title="Where the crews are"
      sub={`${dayShort(day)} · ${sentWords}`}
      phoneTitle
      actions={canSend && (
        <Button variant="primary" icon={kept ? undefined : <Send />} onClick={() => s.open({ t: 'crewreport', day })} data-crews-send>{kept ? 'Change the crew list' : 'Send the crew list'}</Button>
      )}
      tabs={[{ key: TODAY, label: 'Today' }, { key: next, label: crewWhen(next) === 'tomorrow' ? 'Tomorrow' : crewWhen(next) }]}
      tab={day}
      onTab={(k) => { setDay(k); setPart('all') }}
      top={
        <Bubbles
          items={[
            { key: 'on', label: 'On site', count: v.on.length ? `${v.on.length} · ${ppl(v.people)}` : 0, icon: <HardHat />, color: 'green', on: part === 'on', onClick: pick('on') },
            { key: 'off', label: 'Nobody there', count: v.off.length, icon: <UsersRound />, color: 'amber', on: part === 'off', onClick: pick('off') },
            { key: 'tu', label: 'Touch-ups', count: v.tu.length + v.on.filter((r) => v.touchups(r.jobId).length).length, icon: <Wrench />, color: 'indigo', on: part === 'tu', onClick: pick('tu') },
            { key: 'hold', label: 'On hold', count: v.hold.length, icon: <PauseCircle />, color: 'slate', on: part === 'hold', onClick: pick('hold') },
          ]}
        />
      }
    >
      <div data-crews-report={day}>
        {show('on') && !!v.on.length && (
          <>
            <Group label="On site" count={v.on.length} right={<span className="tnum">{ppl(v.people)}</span>} />
            {v.on.filter((r) => part !== 'tu' || v.touchups(r.jobId).length).map((r) => row(r.jobId, { who: r.crew, under: crewOf(r), right: ppl(r.workers) }))}
          </>
        )}
        {part === 'tu' && v.on.some((r) => v.touchups(r.jobId).length) && (
          <>
            <Group label="On site, with touch-ups" count={v.on.filter((r) => v.touchups(r.jobId).length).length} />
            {v.on.filter((r) => v.touchups(r.jobId).length).map((r) => row(r.jobId, { who: r.crew, under: crewOf(r), right: `${v.touchups(r.jobId).length} to fix` }))}
          </>
        )}
        {show('off') && !!v.off.length && (
          <>
            <Group label={`Nobody there ${crewWhen(day)}`} count={v.off.length} />
            {v.off.map((r) => row(r.jobId, { who: r.crew, under: why(r), right: 'Nobody', rightCls: 'text-muted' }))}
          </>
        )}
        {show('tu') && !!v.tu.length && (
          <>
            <Group label="Touch-ups still open" count={v.tu.length} />
            {v.tu.map((j) => row(j.id, { who: v.touchups(j.id).find((p) => p.owner)?.owner, right: `${v.touchups(j.id).length} to fix` }))}
          </>
        )}
        {show('hold') && !!v.hold.length && (
          <>
            <Group label="On hold" count={v.hold.length} />
            {v.hold.map((j) => row(j.id, { under: holdWhy(j), right: 'On hold', rightCls: 'text-warn-700' }))}
          </>
        )}
        {(nothing || (part !== 'all' && !(part === 'on' ? v.on.length : part === 'off' ? v.off.length : part === 'tu' ? v.tu.length + v.on.filter((r) => v.touchups(r.jobId).length).length : v.hold.length))) && (
          <div className="flex items-center gap-2.5 px-4 py-8 text-[0.9375rem] text-muted" data-crews-empty><CircleAlert className="h-4 w-4 text-faint" />{nothing ? `No project has a crew ${crewWhen(day) === 'today' ? 'today' : crewWhen(day) === 'tomorrow' ? 'tomorrow' : `on ${crewWhen(day)}`}.` : 'Nothing here.'}</div>
        )}
      </div>
    </Page>
  )
}
