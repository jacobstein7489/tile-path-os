/* Today's route: every job he's going to today, in driving order from where he is, and Google Maps through all of them with one
 * press. Tap an address: Google Maps to just that one. At each one, Update: its photos and videos, how far each room is. Which jobs
 * are on it: the ones he checked on Today, else where the crews are */
import * as React from 'react'
import { Navigation, Check, Plus, LocateFixed, Send, Video } from 'lucide-react'
import { useStore, meOf, addHist, clockNow, NOW, type Store } from '@/tileos/store'
import { Button, buttonClass, BAR_MAIN } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job } from '@/tileos/data/model'
import { TODAY, dayShort, dow, isoFromLabel } from '@/tileos/lib/today'
import { placeOf, findPlaces, inOrder, mapsRoute, whereAmI, driveTable, guessTable, bestPath, driveWords, mileWords, type Pt } from '@/tileos/lib/route'
import { mapsWhere } from '@/lib/mappin'
import { fixPin, directionsTo, jobPlaceWords, placeBeside } from './pin'
import { catOf } from './cats'
import { dayRows, dayTo, sendsDay } from './dayjobs'
import { showPop } from '@/tileos/lib/pop'
import { FitLine } from '@/tileos/components/ui/fit'
import { Say, WorkCard } from './greenwin'
import { PoShell } from './poview'
import { useStopGo } from './stopgo'

const S = () => useStore.getState()
export const roundsOn = (s: Pick<Store, 'rules'>) => !(s.rules.autoOff || []).includes('rounds')

/* ---------------- the day's stops ---------------- */
/* today's own changes: a stop he isn't going to, a job he added. (Dec 29) With the company's rules, so what he checks on the computer
   in the morning is on his phone. (Picked before that, today, on this phone: still there) */
type Picks = { skip: string[]; add: string[] }
function readPicks(s: Pick<Store, 'rules'>, me: string): Picks {
  const p = s.rules.rounds?.[me]
  if (p?.day === TODAY) return p
  try { const o = JSON.parse(localStorage.getItem(`tileos-rounds:${me}:${TODAY}`) || 'null'); return { skip: o?.skip || [], add: o?.add || [] } } catch { return { skip: [], add: [] } }
}
const putPicks = (st: Store, me: string, p: Picks) => { st.rules.rounds = { ...(st.rules.rounds || {}), [me]: { day: TODAY, ...p } } }
function setPicks(me: string, f: (p: Picks) => Picks) { S().commit((st) => putPicks(st, me, f(readPicks(st, me))), undefined, { undo: false }) }
/** where the crews are today: the crew list sent last night (or this morning) — the jobs with people there. No list
 *  for today yet: the jobs with a crew booked today */
export function siteJobs(s: Store, day = TODAY): Job[] {
  const all = Object.values(s.jobs).filter((j) => !j.hold && j.off?.day !== day)
  const said = (j: Job) => (j.onSite?.day === day ? j.onSite : j.crewPlan?.day === day ? j.crewPlan : undefined)
  if (all.some((j) => said(j))) return all.filter((j) => (said(j)?.workers || 0) > 0)
  return all.filter((j) => s.bookings.some((b) => b.jobId === j.id && b.start <= day && b.end >= day))
}
/** (Dec 22, Jacob: "he doesn't always send out the list, and I need to go visit certain jobs… how do I add it to my
 *  list to go visit? Like 14 Cannon and touch-ups") the jobs where you have something to see today — a site visit or
 *  touch-ups to look at, due today, late or with no day: on the route too, crew or no crew */
export function toSeeJobs(s: Store, me: string): Job[] {
  const ids = new Set<string>()
  s.tasks.forEach((t) => {
    if (t.state !== 'now' || !t.jobId || !s.jobs[t.jobId]) return
    if (t.owner !== me && !((t.also || []) as string[]).includes(me)) return
    const due = isoFromLabel(t.due)
    if (!t.urgent && due && due > TODAY) return
    const touch = s.punch.some((x) => x.taskId === t.id && x.status !== 'verified')
    if (!touch && catOf(t) !== 'see') return
    ids.add(t.jobId)
  })
  /* (Dec 31, 12:28, Jacob: "I press on it, not until we're back. It still stays on my list") on hold: not one to go see */
  return Array.from(ids).map((id) => s.jobs[id]).filter((j) => !!j && !j.hold && !['complete', 'closeout'].includes(j.stage) && !j.lostReason && j.off?.day !== TODAY)
}
/** (Dec 22) a project put on today's visits by hand (the project's ··· → Visit today) — on this phone, for today */
export function addToRounds(me: string, jobId: string) {
  setPicks(me, (p) => ({ skip: p.skip.filter((k) => k !== jobId), add: [...p.add.filter((k) => k !== jobId), jobId] }))
  if (S().jobs[jobId]?.off?.day === TODAY) S().commit((s) => { delete s.jobs[jobId].off }, undefined, { undo: false })
  showPop({ title: `${S().jobs[jobId]?.name || 'It'} is on today’s list`, sub: 'It’s on your Today, and a stop on the route.', tone: 'ok' })
}
/** (Dec 29, 9:24, Jacob: "5:30 Mark is under today for daily updates, but we're not doing anything. So I need to be able to
 *  remove it") nobody's there today: off today's updates, on every phone and computer, his and the site manager's */
export function notToday(jobId: string, day: string = TODAY) {
  const name = S().jobs[jobId]?.name || 'It'
  setPicks(meOf(S().role), (p) => ({ ...p, add: p.add.filter((k) => k !== jobId) }))
  S().commit((s) => { const j = s.jobs[jobId]; if (j) { j.off = { day, by: meOf(s.role) }; addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: day === TODAY ? 'Nobody there today' : `Nobody there on ${dayShort(day)}` }) } }, `${name} is off ${day === TODAY ? 'today’s' : 'that day’s'} updates`)
}
/** on hold or finished: not one he added for today any more */
export const offDay = (jobId: string) => { const me = meOf(S().role); if (readPicks(S(), me).add.includes(jobId)) setPicks(me, (p) => ({ ...p, add: p.add.filter((k) => k !== jobId) })) }
/** nobody's there for now: on hold, till the crew list has people there again (that puts it back by itself) */
export function notForNow(jobId: string) {
  const name = S().jobs[jobId]?.name || 'It'
  setPicks(meOf(S().role), (p) => ({ ...p, add: p.add.filter((k) => k !== jobId) }))
  S().commit((s) => { const j = s.jobs[jobId]; if (j) { j.hold = { reason: 'Nobody there now', since: NOW, by: meOf(s.role), crew: true }; addHist(s, jobId, { who: meOf(s.role), kind: 'schedule', title: 'On hold · nobody there now', detail: 'The crew back on the crew list, it’s back on' }) } }, `${name} is on hold`, { sub: 'It’s back by itself when the crew list has people there.' })
}
/** the ones that are on it by themselves: where the crews are, and what he has to see. A weekend: only what the crew list says */
function onByThemselves(s: Store, me: string): Job[] {
  if ([0, 6].includes(dow(TODAY)) && !Object.values(s.jobs).some((j) => !j.hold && (j.onSite?.day === TODAY || j.crewPlan?.day === TODAY))) return []
  return Array.from(new Set([...siteJobs(s), ...toSeeJobs(s, me)]))
}
/** today's stops: those, less any skipped, with any added */
export function roundJobs(s: Store, me: string): Job[] {
  const p = readPicks(s, me)
  const base = onByThemselves(s, me).filter((j) => !p.skip.includes(j.id))
  const more = p.add.map((id) => s.jobs[id]).filter((j): j is Job => !!j && !base.includes(j))
  return [...base, ...more]
}
/** (Dec 29) today's list, the way he checked it: these, and no other */
export function setDayJobs(me: string, ids: string[]) {
  const base = onByThemselves(S(), me).map((j) => j.id), n = ids.length
  S().commit((st) => {
    putPicks(st, me, { add: ids.filter((id) => !base.includes(id)), skip: base.filter((id) => !ids.includes(id)) })
    ids.forEach((id) => { if (st.jobs[id]?.off?.day === TODAY) delete st.jobs[id].off })
  }, n ? `${n} ${n === 1 ? 'job' : 'jobs'} on today’s list` : 'No jobs on today’s list')
}
export const wentToday = (j: Job) => j.visit?.day === TODAY
/** (Dec 21) today's daily update is in for it (sent by anyone) */
export const updatedToday = (s: Pick<Store, 'diary'>, j: Job) => (s.diary[j.id] || []).some((e) => (isoFromLabel(e.date) || '') === TODAY)
/** a stop that's done for today: been there, or its daily update is in */
export const stopDone = (s: Pick<Store, 'diary'>, j: Job) => wentToday(j) || updatedToday(s, j)
/** how far the day's rounds are: stops still to go, and done */
export function roundsToday(s: Store, me: string) {
  const l = roundJobs(s, me)
  const done = l.filter((j) => stopDone(s, j)).length
  return { left: l.length - done, done }
}
/** been there: ticked off, and said in the project's history — in a change already going on (a room put at a stage, an
 *  issue logged: one Undo takes both back) */
export function tickVisit(s: Store, jobId: string, video: boolean) {
  const j = s.jobs[jobId]
  if (!j) return
  const me = meOf(s.role)
  j.visit = { day: TODAY, by: me, video, time: clockNow() }
  addHist(s, jobId, { who: me, kind: 'field', title: video ? 'Site visit · video' : 'Site visit' })
}
/** been there: ticked off, and said in the project's history */
export function markVisited(jobId: string, video: boolean) {
  S().commit((s) => tickVisit(s, jobId, video))
}
/** who's there today and how many — the crew list, else the installer */
export function crewLine(s: Store, j: Job): string {
  const c = j.onSite?.day === TODAY ? j.onSite : j.crewPlan?.day === TODAY ? j.crewPlan : undefined
  if (c) return c.workers ? `${PEOPLE[c.crew]?.short || 'Crew'} · ${c.workers} ${c.workers === 1 ? 'person' : 'people'}` : 'nobody there today'
  const b = s.bookings.find((x) => x.jobId === j.id && x.start <= TODAY && x.end >= TODAY)
  const who = b?.crew || j.crew
  return who && PEOPLE[who] ? PEOPLE[who].short : ''
}

/* ---------------- the window ---------------- */

/** the open jobs not on today's route, by where they stand — in progress first: tap to add one, or all of a group */
const OTHER_GROUPS: { label: string; is: (j: Job) => boolean }[] = [
  { label: 'In progress', is: (j) => j.stage === 'installation' && !j.hold },
  { label: 'Touch-ups', is: (j) => j.stage === 'punch' && !j.hold },
  { label: 'On hold', is: (j) => !!j.hold && !['request', 'estimating', 'proposal', 'followup', 'closeout', 'complete'].includes(j.stage) },
  { label: 'Getting ready', is: (j) => ['awarded', 'setup', 'verification', 'ready', 'scheduled'].includes(j.stage) && !j.hold },
]
export function OtherJobs({ on, add }: { on: Job[]; add: (ids: string[]) => void }) {
  const s = useStore()
  const groups = OTHER_GROUPS.map((g) => ({ ...g, jobs: Object.values(s.jobs).filter((j) => g.is(j) && !on.some((x) => x.id === j.id) && !(j as { closed?: boolean }).closed).sort((a, b) => a.name.localeCompare(b.name)) })).filter((g) => g.jobs.length)
  if (!groups.length) return null
  return (
    <div className="border-t border-line-2 pb-2" data-rounds-others>
      <div className="px-6 pb-1 pt-4 text-[0.9375rem] font-semibold text-ink max-sm:px-4">Add a job</div>
      {groups.map((g) => (
        <div key={g.label} data-rounds-other-group={g.label}>
          <div className="flex items-center gap-3 px-6 pb-1 pt-3 max-sm:px-4">
            <span className="min-w-0 flex-1 text-[0.8125rem] font-semibold text-muted">{g.label} · {g.jobs.length}</span>
            {g.jobs.length > 1 && <button type="button" onClick={() => add(g.jobs.map((j) => j.id))} className="inline-flex h-9 items-center rounded-full px-3 text-[0.84375rem] font-semibold text-brand-700 hover:bg-brand-50" data-rounds-add-all={g.label}>Add all {g.jobs.length}</button>}
          </div>
          {g.jobs.map((j) => (
            <button key={j.id} type="button" onClick={() => add([j.id])} className="row-hover relative flex min-h-[3.25rem] w-full items-center gap-3 border-t border-line-2 px-6 py-2 text-left max-sm:px-4" data-rounds-other={j.id}>
              <span className="min-w-0 flex-1">
                <FitLine text={j.name} className="text-[0.9375rem] font-medium text-ink" />
                {jobPlaceWords(j) && <FitLine text={jobPlaceWords(j)} className="text-[0.8125rem] text-muted" />}
              </span>
              <span className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-wash px-3 text-[0.84375rem] font-semibold text-ink-2" aria-hidden><Plus className="h-4 w-4" />Add</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}

/** the day's stops in driving order, and Google Maps through all of them. (Dec 29) Drawn like the PO and the bill: how long the drive is
 *  on the green, the stops beside it, Start at the foot */
export function RoundsModal({ level }: { level: number }) {
  const s = useStore()
  const me = meOf(s.role)
  /* where you are (undefined: still asking the phone), and each place as the map finds it */
  const [here, setHere] = React.useState<Pt | null | undefined>(undefined), [asked, setAsked] = React.useState(false)
  const [, found] = React.useReducer((n: number) => n + 1, 0)
  const jobs = roundJobs(s, me)
  const ids = jobs.map((j) => j.id).join()
  const locate = () => { setAsked(true); setHere(undefined); void whereAmI().then((p) => setHere(p)) }
  React.useEffect(() => { let on = true; void whereAmI().then((p) => { if (on) setHere(p) }); return () => { on = false } }, [])
  /* each address found (near where you are, once the phone says where that is) */
  /* (the map asked about every one: one it couldn't answer goes last, the rest are planned without it) */
  const [searched, setSearched] = React.useState('')
  /* (Dec 9, 22:47) a job with a Google Maps pin (no address yet) is where its pin is — nothing to look up; a short link
     not found yet is asked once */
  const pinPt = (j: Job): Pt | null | undefined => (j.pin && j.pin.lat != null && j.pin.lng != null ? { lat: j.pin.lat, lng: j.pin.lng } : j.pin && !j.address ? null : undefined)
  React.useEffect(() => { jobs.forEach((j) => { if (j.pin && (j.pin.lat == null || j.pin.lng == null)) void fixPin(j.id) }) }, [ids])
  React.useEffect(() => { if (here === undefined) return; const ac = new AbortController(); void findPlaces(jobs.filter((j) => pinPt(j) === undefined).map((j) => j.address || '').filter(Boolean), found, ac.signal, here).then(() => { if (!ac.signal.aborted) setSearched(ids) }); return () => ac.abort() }, [ids, here === undefined])
  const left = jobs.filter((j) => !stopDone(s, j))
  const done = jobs.filter((j) => !left.includes(j))
  const stops = left.map((j) => { const pp = pinPt(j); const pt = pp !== undefined ? pp : j.address ? placeOf(j.address) : null; return { id: j.id, j, pt: pt === undefined && searched === ids ? null : pt } })
  const finding = here === undefined || stops.some((x) => x.pt === undefined)
  /* the quickest way, by road: the drive between every two stops (and from where you are), every order tried */
  const known = stops.filter((x) => x.pt) as (typeof stops[number] & { pt: Pt })[]
  const key = `${here ? `${here.lat.toFixed(3)},${here.lng.toFixed(3)}` : '-'}|${known.map((x) => x.id).join()}`
  const [plan, setPlan] = React.useState<{ key: string; ids: string[]; legs: { sec: number; m: number }[]; road: boolean } | null>(null)
  React.useEffect(() => {
    if (finding || known.length < 1) return
    const ac = new AbortController()
    const pts = [...(here ? [here] : []), ...known.map((x) => x.pt)]
    void driveTable(pts, ac.signal).then((t) => {
      if (ac.signal.aborted) return
      const g = t || guessTable(pts)
      const path = bestPath(g.sec, !!here)
      const visit = here ? path.slice(1) : path
      const legs = visit.map((p, i) => { const from = i === 0 ? (here ? 0 : -1) : visit[i - 1]; return from < 0 ? { sec: 0, m: 0 } : { sec: g.sec[from][p], m: g.m[from][p] } })
      setPlan({ key, ids: visit.map((p) => known[p - (here ? 1 : 0)].id), legs, road: !!t })
    })
    return () => ac.abort()
  }, [key, finding])
  const planned = plan && plan.key === key ? plan : null
  const order = planned ? [...planned.ids.map((id) => stops.find((x) => x.id === id)!).filter(Boolean), ...stops.filter((x) => !x.pt)] : inOrder(stops, here)
  const legOf = (id: string) => { const i = planned ? planned.ids.indexOf(id) : -1; return i >= 0 ? planned!.legs[i] : undefined }
  const total = planned ? planned.legs.reduce((a, l) => ({ sec: a.sec + l.sec, m: a.m + l.m }), { sec: 0, m: 0 }) : null
  const route = mapsRoute(order.map((x) => mapsWhere(x.j)).filter(Boolean))
  /* (Dec 9) a stop: its visit — the video, where every room is, any issue */
  const visit = (jobId: string) => s.open({ t: 'visit', jobId })
  /* (Dec 21, 21:40, Jacob: "as I head to a job… I take pictures, videos… certain jobs is already all done, just doing
     some touch-ups") a stop's button: the same one it has on Today */
  const goOf = useStopGo()
  /* (Dec 9, 21:39) the end of the day: the updates of every job visited today, not sent yet — each to its own people */
  const unsent = Object.values(s.jobs).filter((j) => wentToday(j) && j.visitSent?.day !== TODAY)
  const wait = sendsDay(s) ? dayRows(s).filter((r) => !r.sent).length : 0
  const main = left.length ? 'secondary' as const : 'primary' as const, pick = () => s.open({ t: 'pickday' })
  const send = wait > 0 ? <Button variant={main} icon={<Send />} onClick={() => s.open({ t: 'sendday' })} className="max-sm:flex-1" data-rounds-send-day>{`Send to ${dayTo(s).name} · ${wait}`}</Button> : unsent.length > 0 ? <Button variant={main} icon={<Send />} onClick={() => s.open({ t: 'visitsendall' })} className="max-sm:flex-1" data-rounds-send-all>{`Send the updates · ${unsent.length}`}</Button> : null
  /* the drive, before Google Maps opens: how long, how far, from where */
  const about = planned && !planned.road ? 'About ' : '', drive = total && total.sec > 0 ? `${about}${driveWords(total.sec)}` : ''
  const says = !left.length ? '' : drive ? `${mileWords(total!.m)}${here ? ' from where you are' : ' from the first stop'}` : finding || (known.length > 0 && !planned) ? 'Working out the drive' : ''
  const locator = here === null && left.length > 0 && <button type="button" onClick={locate} className="inline-flex min-h-9 items-center gap-1.5 text-[0.9375rem] font-semibold text-ink underline-offset-2 hover:underline" data-rounds-locate><LocateFixed className="h-4 w-4" />Start from where I am</button>
  const ROW = 'flex min-h-[4.25rem] items-center gap-3.5 px-4 py-3'
  return (
    <PoShell level={level} size="est" onClose={s.close} name="Today’s route" sub={left.length > 1 ? 'In driving order' : undefined} title={left.length ? `${left.length} ${left.length === 1 ? 'stop' : 'stops'}` : jobs.length ? 'Every stop is done' : 'No stops yet'} always="line"
      sideFoot={drive || says || locator ? <>{drive && <><div className="text-[0.9375rem] text-muted">Driving</div><div className="mb-2.5 mt-1 font-display text-[2.25rem] font-bold leading-none tracking-[-0.02em] tnum text-ink" data-rounds-total>{drive}</div></>}{says && <div className="text-[0.9375rem] text-muted" data-rounds-from>{says}</div>}{locator && <div className="mt-1.5">{locator}</div>}</> : undefined}
      sum={drive || undefined} sumOf={drive ? 'Driving' : undefined} note={drive ? says : undefined} top={(!drive && says) || locator ? <div className="px-3">{!drive && says && <div className="text-[0.9375rem] text-muted">{says}</div>}{locator}</div> : undefined}
      tools={jobs.length ? <Button onClick={pick} className={BAR_MAIN} data-rounds-pick>Change</Button> : undefined}
      footer={
        <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
          {send}
          {left.length > 0 ? <a href={route} target="_blank" rel="noopener noreferrer" className={buttonClass('primary', 'rounded-full max-md:rounded-full sm:h-9 max-sm:w-full')} data-rounds-start><Navigation />{left.length > 10 ? 'Start in Google Maps, stops 1 to 10' : 'Start in Google Maps'}</a>
            : !jobs.length ? <Button variant="primary" onClick={pick} className="max-sm:w-full" data-rounds-pick>Pick the jobs</Button> : !send && <Button onClick={s.close} className="max-sm:w-full">Close</Button>}
        </div>
      }>
      <div data-rounds>
        {asked && here === null && <Say tone="warn" mark="where">Your phone doesn’t share where you are. On the iPhone: Settings, Privacy &amp; Security, Location Services, Safari Websites, While Using.</Say>}
        {order.length > 0 && (
          <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white">
            {order.map((x, i) => {
              const j = x.j, leg = legOf(j.id), g = goOf(j)
              return (
                <React.Fragment key={j.id}>
                  {/* Google Maps takes ten stops at a time: where the first trip ends, and that the rest come after */}
                  {i === 10 && <div className="border-t border-line-2 bg-wash px-4 py-2.5 text-[0.875rem] leading-snug text-muted" data-rounds-split>Google Maps takes 10 stops at a time. When 1 to 10 are done, Start takes these.</div>}
                  <div className={cn(ROW, i > 0 && 'border-t border-line-2')} data-rounds-stop={j.id}>
                    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#e4ede7] text-[0.875rem] font-semibold tnum text-forest-800">{i + 1}</span>
                    <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="break-words text-[1rem] font-medium leading-snug text-ink">{j.name}</div>
                        {/* where it is: Google Maps to just this one */}
                        <a href={directionsTo(j)} target="_blank" rel="noopener noreferrer" className="block break-words text-[0.875rem] leading-snug text-muted underline-offset-2 hover:underline" data-rounds-address>{placeBeside(j) || 'No address yet'}</a>
                      </div>
                      {/* the drive to it, from the stop before (the first: from where he is) */}
                      {leg && leg.sec > 0 ? <div className="shrink-0 text-[0.875rem] leading-snug text-ink-2 tnum sm:text-right" data-rounds-leg>{about}{driveWords(leg.sec)}, {mileWords(leg.m)}</div>
                        : x.pt === null ? <div className="text-[0.875rem] leading-snug text-warn-700 sm:max-w-[11rem] sm:text-right" data-rounds-nomap>Not found on the map, so it’s last</div> : null}
                    </div>
                    <Button icon={g.kind === 'film' ? <Video /> : undefined} onClick={g.go} className={cn(BAR_MAIN, 'w-[6.75rem] shrink-0 px-0 max-md:w-[6.5rem] max-md:px-0')} data-rounds-go={g.kind}>{g.word}</Button>
                  </div>
                </React.Fragment>
              )
            })}
          </div>
        )}
        {!jobs.length && <div className="rounded-[0.875rem] border border-line bg-white px-4 py-5 text-[0.9375rem] text-muted">Pick the jobs you’re going to today, and they’re here in driving order.</div>}
        {done.length > 0 && (
          <div className={cn(order.length > 0 && 'mt-3')}>
            <WorkCard name="Done" sum={done.length} data-rounds-done-card="">
              {/* (Dec 9) tap one: its visit again (another video, a room, an issue) */}
              {done.map((j, i) => (
                <button key={j.id} type="button" onClick={() => (updatedToday(s, j) ? s.open({ t: 'job', id: j.id, tab: 'progress' }) : visit(j.id))} className={cn(ROW, 'min-h-[3.75rem] w-full text-left transition hover:bg-wash', i > 0 && 'border-t border-line-2')} data-rounds-done={j.id}>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ok-50 text-ok-600"><Check className="h-4 w-4" strokeWidth={2.8} /></span>
                  <span className="min-w-0 flex-1 break-words text-[1rem] font-medium leading-snug text-ink">{j.name}<span className="block text-[0.875rem] font-normal text-muted">{updatedToday(s, j) ? 'Update saved' : j.visit?.video ? 'Video saved' : 'Been there'}</span></span>
                </button>
              ))}
            </WorkCard>
          </div>
        )}
        {jobs.length > 1 && <div className="mt-3 px-1 text-[0.75rem] text-faint">Addresses found with © OpenStreetMap</div>}
      </div>
    </PoShell>
  )
}
