/* Visit the jobs — the admin's rounds: a video from every job site, every work day (David's ask).
 *   Every job site with work going on today, in driving order from where you are. Start opens Google Maps through all
 *   of them — nothing typed. Tap an address: Google Maps to just that one.
 *   At each one: Visit — its video (recorded right there, then the phone's own share, so it goes to David on WhatsApp),
 *   then where every room is (Prep · Install · Grout · Done) and any issue. It's ticked off, said in the project's
 *   history, and the video is kept with the project (its Photos, under the day) — it waits on the phone until it's up,
 *   so going back to Google Maps doesn't lose it.
 *   Skip a stop for today (×), or add a project that isn't on it. The row on Today goes once every stop has its video. */
import * as React from 'react'
import { create } from 'zustand'
import { Navigation, Check, X, Plus, MapPinned, LocateFixed, Car, CalendarX2, Send } from 'lucide-react'
import { ListHead, WIN_ROW_GRID, WinTile, tileCls } from './winhead'
import { useStore, meOf, addHist, clockNow, NOW, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { Group } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type Job } from '@/tileos/data/model'
import { TODAY, dayShort, isoFromLabel } from '@/tileos/lib/today'
import { REAL } from '@/tileos/lib/save'
import { keepFiles } from '@/tileos/lib/files'
import { putLocal, getLocal, delLocal } from '@/tileos/lib/localdb'
import { placeOf, findPlaces, inOrder, mapsRoute, whereAmI, driveTable, guessTable, bestPath, driveWords, mileWords, type Pt } from '@/tileos/lib/route'
import { mapsWhere } from '@/lib/mappin'
import { fixPin, directionsTo, jobPlaceWords } from './pin'
import { catOf } from './cats'
import { showPop } from '@/tileos/lib/pop'
import { FitLine } from '@/tileos/components/ui/fit'

const S = () => useStore.getState()
export const roundsOn = (s: Pick<Store, 'rules'>) => !(s.rules.autoOff || []).includes('rounds')

/* ---------------- the day's stops ---------------- */
/* today's own changes, on this phone: a stop skipped, a project added */
type Picks = { skip: string[]; add: string[] }
const pickKey = (me: string) => `tileos-rounds:${me}:${TODAY}`
const readPicks = (me: string): Picks => { try { const p = JSON.parse(localStorage.getItem(pickKey(me)) || 'null'); return { skip: p?.skip || [], add: p?.add || [] } } catch { return { skip: [], add: [] } } }
/** a skip or an add: the window and the row on Today both look again */
export const usePicks = create<{ n: number }>(() => ({ n: 0 }))
function setPicks(me: string, f: (p: Picks) => Picks) {
  try { localStorage.setItem(pickKey(me), JSON.stringify(f(readPicks(me)))) } catch { /* private window: for now only */ }
  usePicks.setState((x) => ({ n: x.n + 1 }))
}
/** where the crews are today: the crew list sent last night (or this morning) — the jobs with people there. No list
 *  for today yet: the jobs with a crew booked today */
export function siteJobs(s: Store, day = TODAY): Job[] {
  const all = Object.values(s.jobs).filter((j) => !j.hold && j.off?.day !== day)
  const said = (j: Job) => (j.onSite?.day === day ? j.onSite : j.crewPlan?.day === day ? j.crewPlan : undefined)
  if (all.some((j) => said(j))) return all.filter((j) => (said(j)?.workers || 0) > 0)
  return all.filter((j) => s.bookings.some((b) => b.jobId === j.id && b.start <= day && b.end >= day))
}
/** where today's stops come from, in words */
export const stopsFrom = (s: Store, day = TODAY) => (Object.values(s.jobs).some((j) => !j.hold && (j.onSite?.day === day || j.crewPlan?.day === day)) ? 'from last night’s crew list' : 'with a crew booked today')
/** Visit the jobs skipped for today (on any phone or computer): off Today until the next work day */
export const roundsSkipped = (s: Pick<Store, 'rules'>, me: string) => s.rules.skipped?.['rounds:' + me] === TODAY
export function skipRounds(me: string, skip = true) {
  S().commit((st) => {
    const k = 'rounds:' + me
    const m = { ...(st.rules.skipped || {}) }
    if (skip) m[k] = TODAY
    else delete m[k]
    st.rules.skipped = m
  }, skip ? 'Skipped for today' : 'Back on Today', skip ? { sub: 'Visit the jobs is back on your Today the next work day.', undo: true } : { undo: false })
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
  return Array.from(ids).map((id) => s.jobs[id]).filter((j) => !!j && !['complete', 'closeout'].includes(j.stage) && !j.lostReason && j.off?.day !== TODAY)
}
/** (Dec 22) a project put on today's visits by hand (the project's ··· → Visit today) — on this phone, for today */
export function addToRounds(me: string, jobId: string) {
  setPicks(me, (p) => ({ skip: p.skip.filter((k) => k !== jobId), add: [...p.add.filter((k) => k !== jobId), jobId] }))
  if (S().jobs[jobId]?.off?.day === TODAY) S().commit((s) => { delete s.jobs[jobId].off }, undefined, { undo: false })
  if (roundsSkipped(S(), me)) skipRounds(me, false)
  showPop({ title: `${S().jobs[jobId]?.name || 'It'}: on Visit the jobs`, sub: 'It’s a stop on today’s route, on your Today.', tone: 'ok' })
}
/** (Dec 29, 9:24, Jacob: "5:30 Mark is under today for daily updates, but we're not doing anything. So I need to be able to
 *  remove it") nobody's there today: off today's updates, on every phone and computer, his and the site manager's */
export function notToday(jobId: string, day: string = TODAY) {
  const name = S().jobs[jobId]?.name || 'It'
  setPicks(meOf(S().role), (p) => ({ ...p, add: p.add.filter((k) => k !== jobId) }))
  S().commit((s) => { const j = s.jobs[jobId]; if (j) { j.off = { day, by: meOf(s.role) }; addHist(s, jobId, { who: meOf(s.role), kind: 'field', title: day === TODAY ? 'Nobody there today' : `Nobody there on ${dayShort(day)}` }) } }, `${name} is off ${day === TODAY ? 'today’s' : 'that day’s'} updates`)
}
/** nobody's there for now: on hold, till the crew list has people there again (that puts it back by itself) */
export function notForNow(jobId: string) {
  const name = S().jobs[jobId]?.name || 'It'
  setPicks(meOf(S().role), (p) => ({ ...p, add: p.add.filter((k) => k !== jobId) }))
  S().commit((s) => { const j = s.jobs[jobId]; if (j) { j.hold = { reason: 'Nobody there now', since: NOW, by: meOf(s.role), crew: true }; addHist(s, jobId, { who: meOf(s.role), kind: 'schedule', title: 'On hold · nobody there now', detail: 'The crew back on the crew list, it’s back on' }) } }, `${name} is on hold`, { sub: 'It’s back by itself when the crew list has people there.' })
}
/** today's stops: those, less any skipped, with any added */
export function roundJobs(s: Store, me: string): Job[] {
  const p = readPicks(me)
  const base = Array.from(new Set([...siteJobs(s), ...toSeeJobs(s, me)])).filter((j) => !p.skip.includes(j.id))
  const more = p.add.map((id) => s.jobs[id]).filter((j): j is Job => !!j && !base.includes(j))
  return [...base, ...more]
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

/* ---------------- the videos: each waits on the phone until it's up with the project ---------------- */
/* a phone that goes into a pocket — or back to Google Maps — stops an upload; the next time the app is open it goes on */
type Clip = { id: string; jobId: string; name: string; type: string; blob: Blob; tries?: number; /** what it came with: a site visit (or added on the project) */ from?: string }
const CLIPS = 'tileos-clips'
/* (Dec 13) the bucket takes far more than 50 MB now (the app’s own limit): a video picked from the phone up to 1 GB */
const MAX = 1024 * 1024 * 1024
async function clipIds(): Promise<string[]> { try { return (await getLocal<string[]>(CLIPS)) || [] } catch { return [] } }
async function dropClip(id: string) {
  await delLocal(`clip:${id}`).catch(() => undefined)
  await putLocal(CLIPS, (await clipIds()).filter((x) => x !== id)).catch(() => undefined)
}
/** keep a video with its project — now if it can, else as soon as it can */
export async function keepClip(jobId: string, f: File, from = 'Site visit') {
  if (f.size > MAX) return /* too big to keep (over 1 GB) — it still went out on WhatsApp. (Dec 9) Recorded in Tile OS it never is */
  if (!REAL.files) { void keepFiles(jobId, [f], 'photo', { from, quiet: true, hist: false }); return }
  const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
  try {
    await putLocal(`clip:${id}`, { id, jobId, name: f.name, type: f.type, blob: f, from } as Clip)
    await putLocal(CLIPS, [...(await clipIds()), id])
  } catch { void keepFiles(jobId, [f], 'photo', { from, quiet: true, stored: true, hist: false }); return }
  void sendClips()
}
/* (Dec 27) today's update, filmed: its video is on the phone at once, and goes up with the update when it's sent. Not sent
   by the time the app is closed: it goes up on its own the next time, like the others — never lost */
const held = new WeakMap<File, Promise<string | undefined>>()
const waiting = new Set<string>()
export function holdClip(jobId: string, f: File) {
  if (!REAL.files || f.size > MAX) return
  const id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
  waiting.add(id)
  held.set(f, (async () => {
    try {
      await putLocal(`clip:${id}`, { id, jobId, name: f.name, type: f.type, blob: f, from: 'Daily update' } as Clip)
      await putLocal(CLIPS, [...(await clipIds()), id])
      return id
    } catch { waiting.delete(id); return undefined }
  })())
}
/** its update went (the video with it), or he took it out of the update: the phone lets go of it. Kept: it goes up on its own */
export async function letClipGo(f: File, o: { up?: boolean } = {}) {
  const id = await held.get(f)
  if (!id) return
  waiting.delete(id)
  if (o.up) void sendClips(); else await dropClip(id)
}
let sending = false
/** the videos still on this phone, up to their projects — one at a time; one that won't go after a few tries is let go */
export async function sendClips() {
  if (sending || !REAL.files) return
  sending = true
  try {
    for (const id of await clipIds()) {
      if (waiting.has(id)) continue
      const c = await getLocal<Clip>(`clip:${id}`).catch(() => undefined)
      if (!c) { await dropClip(id); continue }
      const { recs } = await keepFiles(c.jobId, [new File([c.blob], c.name, { type: c.type })], 'photo', { from: c.from || 'Site visit', quiet: true, stored: true, hist: false })
      if (recs.length || (c.tries || 0) >= 4) await dropClip(id)
      else await putLocal(`clip:${id}`, { ...c, tries: (c.tries || 0) + 1 }).catch(() => undefined)
    }
  } finally { sending = false }
}
/** in the app: the videos waiting on this phone go up when it opens, comes back, or gets its signal back */
export function ClipsUploader() {
  React.useEffect(() => {
    const go = () => void sendClips()
    const back = () => { if (document.visibilityState === 'visible') go() }
    const t = setTimeout(go, 4000)
    window.addEventListener('online', go)
    document.addEventListener('visibilitychange', back)
    return () => { clearTimeout(t); window.removeEventListener('online', go); document.removeEventListener('visibilitychange', back) }
  }, [])
  return null
}

/* ---------------- the window ---------------- */

/** the open jobs not on today's route, by where they stand — in progress first: tap to add one, or all of a group */
const OTHER_GROUPS: { label: string; stages: string[] }[] = [
  { label: 'In progress', stages: ['installation'] },
  { label: 'Touch-ups', stages: ['punch'] },
  { label: 'Getting ready', stages: ['awarded', 'setup', 'verification', 'ready', 'scheduled'] },
]
export function OtherJobs({ on, add }: { on: Job[]; add: (ids: string[]) => void }) {
  const s = useStore()
  const groups = OTHER_GROUPS.map((g) => ({ ...g, jobs: Object.values(s.jobs).filter((j) => g.stages.includes(j.stage) && !on.some((x) => x.id === j.id) && !(j as { closed?: boolean }).closed).sort((a, b) => a.name.localeCompare(b.name)) })).filter((g) => g.jobs.length)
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

/** (Dec 7) Your day's job sites: every stop of the day (the crews' sites, and every address with something to see or
 *  do there), each with its to-dos under it — the same window, in driving order, Google Maps through all of them */
export type DaySites = { jobs: Job[]; below: (jobId: string) => React.ReactNode; /** its to-dos there */ has: (jobId: string) => boolean; /** a crew's site: its video */ round: (jobId: string) => boolean }
export function RoundsModal({ level, day }: { level: number; day?: DaySites }) {
  const s = useStore()
  const me = meOf(s.role)
  usePicks((x) => x.n)
  /* where you are (undefined: still asking the phone), and each place as the map finds it */
  const [here, setHere] = React.useState<Pt | null | undefined>(undefined)
  const [, found] = React.useReducer((n: number) => n + 1, 0)
  const jobs = day ? day.jobs : roundJobs(s, me)
  const ids = jobs.map((j) => j.id).join()
  const locate = () => { setHere(undefined); void whereAmI().then((p) => setHere(p)) }
  React.useEffect(() => { let on = true; void whereAmI().then((p) => { if (on) setHere(p) }); return () => { on = false } }, [])
  /* each address found (near where you are, once the phone says where that is) */
  /* (the map asked about every one: one it couldn't answer goes last, the rest are planned without it) */
  const [searched, setSearched] = React.useState('')
  /* (Dec 9, 22:47) a job with a Google Maps pin (no address yet) is where its pin is — nothing to look up; a short link
     not found yet is asked once */
  const pinPt = (j: Job): Pt | null | undefined => (j.pin && j.pin.lat != null && j.pin.lng != null ? { lat: j.pin.lat, lng: j.pin.lng } : j.pin && !j.address ? null : undefined)
  React.useEffect(() => { jobs.forEach((j) => { if (j.pin && (j.pin.lat == null || j.pin.lng == null)) void fixPin(j.id) }) }, [ids])
  React.useEffect(() => { if (here === undefined) return; const ac = new AbortController(); void findPlaces(jobs.filter((j) => pinPt(j) === undefined).map((j) => j.address || '').filter(Boolean), found, ac.signal, here).then(() => { if (!ac.signal.aborted) setSearched(ids) }); return () => ac.abort() }, [ids, here === undefined])
  /* (a stop with to-dos still there stays a stop after its video) */
  const left = jobs.filter((j) => !stopDone(s, j) || !!day?.has(j.id))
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
     some touch-ups") a stop: its daily update — where each wall and floor is up to, a photo or a video of each, Send;
     a job in touch-ups: its touch-ups */
  const update = (j: Job) => (j.stage === 'punch' ? s.open({ t: 'touchups', jobId: j.id }) : s.open({ t: 'daily', jobId: j.id }))
  /* (Dec 9, 21:39) the end of the day: the updates of every job visited today, not sent yet — each to its own people */
  const unsent = Object.values(s.jobs).filter((j) => wentToday(j) && j.visitSent?.day !== TODAY)
  const sendAll = !day && unsent.length > 0 ? <WinTile main={!left.length} icon={<Send />} onClick={() => s.open({ t: 'visitsendall' })} data-rounds-send-all>{`Send the updates · ${unsent.length}`}</WinTile> : null
  const skip = (id: string) => setPicks(me, (p) => ({ skip: [...p.skip, id], add: p.add.filter((k) => k !== id) }))
  const add = (ids: string[]) => setPicks(me, (p) => ({ skip: p.skip.filter((k) => !ids.includes(k)), add: [...p.add.filter((k) => !ids.includes(k)), ...ids] }))
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={day ? 'Job sites' : 'Visit the jobs'}
      header={<ListHead kind={{ icon: <MapPinned />, label: day ? 'Your day' : 'Site visit' }} title={day ? 'Job sites' : 'Visit the jobs'} sub={day ? (left.length ? `${left.length} ${left.length === 1 ? 'stop' : 'stops'} · in driving order` : 'Every stop is done') : left.length ? `${left.length} ${left.length === 1 ? 'job site' : 'job sites'} ${stopsFrom(s)}` : jobs.length ? 'Every job has its video' : `No crews out today ${stopsFrom(s).replace(/^with a crew booked today$/, 'on the calendar')}`} who={day ? undefined : me} me={me} when={day ? undefined : `Today · ${dayShort(TODAY)}`} attrs={{ 'data-rounds-head': '' }}
        /* (Dec 1) the tiles under its name: Start in Google Maps (blue), Skip today — not today: off Today until the next
           work day. All done: nothing to press */
        actions={left.length ? (
          <>
            <a href={route} target="_blank" rel="noopener noreferrer" className={tileCls(true)} data-win-tile="main" data-rounds-start>
              <Navigation /><span>{left.length > 10 ? 'Start in Google Maps · stops 1–10' : 'Start in Google Maps'}</span>
            </a>
            {sendAll}
            {!day && <WinTile icon={<CalendarX2 />} onClick={() => { skipRounds(me); s.close() }} data-rounds-skip-day>Skip today</WinTile>}
          </>
        ) : sendAll || undefined} />}
>
      <div className="-mx-6 -mt-2 max-sm:-mx-4" data-rounds>
        {/* the day's drive, before Google Maps opens: how long, how far, from where */}
        {left.length > 0 && (
          <div className="flex items-start gap-3 border-b border-line-2 bg-wash px-6 py-3.5 max-sm:px-4" data-rounds-plan>
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-brand-700 shadow-[0_0_0_1px_rgba(0,0,0,.06)]"><Car className="h-[1.125rem] w-[1.125rem]" /></span>
            <div className="min-w-0 flex-1">
              <div className="text-[0.9375rem] font-semibold text-ink" data-rounds-total>
                {total && total.sec > 0 ? <>{planned!.road ? '' : 'About '}{driveWords(total.sec)} driving · {mileWords(total.m)}</> : finding || known.length ? 'Working out the best route…' : `${left.length} ${left.length === 1 ? 'stop' : 'stops'}`}
              </div>
              <div className="mt-0.5 text-[0.8125rem] leading-snug text-muted" data-rounds-from>
                {here === undefined ? 'Finding where you are…'
                  : here ? <>{finding || (known.length && !planned) ? 'From where you are' : known.length >= 2 ? 'The quickest order, from where you are' : 'From where you are'}{planned && !planned.road ? ' · a guess, the road map didn’t answer' : ''}</>
                    : <>Your location is off, so it starts at the first stop. To turn it on: the phone’s <b className="font-medium text-ink-2">Settings → Privacy & Security → Location Services → Safari Websites → While Using</b>.</>}
              </div>
              {here === null && <button type="button" onClick={locate} className="mt-1.5 inline-flex items-center gap-1.5 text-[0.84375rem] font-semibold text-brand-700" data-rounds-locate><LocateFixed className="h-4 w-4" />Try my location again</button>}
            </div>
          </div>
        )}
        {order.map((x, i) => {
          const j = x.j
          const line = [jobPlaceWords(j), crewLine(s, j)].filter(Boolean).join(' · ')
          const leg = legOf(j.id)
          return (
            <React.Fragment key={j.id}>
            {/* Google Maps takes ten stops at a time: where the first trip ends, and that the rest come after */}
            {i === 10 && <div className="border-b border-line-2 bg-wash px-6 py-2 text-[0.8125rem] text-muted max-sm:px-4" data-rounds-split>Google Maps takes 10 stops at a time · these {order.length - 10} come next: once 1–10 have their videos, Start takes these.</div>}
            <div className={cn(WIN_ROW_GRID, 'border-b border-line-2 px-6 py-2.5 max-sm:px-4')} data-rounds-stop={j.id}>
              <span className="inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center justify-self-center rounded-full bg-brand-50 text-[0.75rem] font-bold text-brand-700 tnum">{i + 1}</span>
              <div className="min-w-0">
                <div className="break-words text-[0.9375rem] font-semibold text-ink">{j.name}</div>
                {/* the address: Google Maps to just this one */}
                <a href={directionsTo(j)} target="_blank" rel="noopener noreferrer" className="block break-words text-[0.8125rem] text-muted hover:text-brand-700" data-rounds-address>{line || 'No address yet'}</a>
                {/* the drive to it: from where you are (the first), else from the stop before */}
                {leg && leg.sec > 0 ? <div className="mt-0.5 text-[0.75rem] font-medium text-ink-2 tnum" data-rounds-leg>{planned!.road ? '' : '~'}{driveWords(leg.sec)} · {mileWords(leg.m)}{i === 0 && here ? ' from you' : ''}</div>
                  : x.pt === null ? <div className="mt-0.5 text-[0.75rem] text-warn-700" data-rounds-nomap>Not found on the map · last</div> : null}
              </div>
              <span className="flex shrink-0 items-center gap-1">
                {day && !day.round(j.id) ? null : <Button size="sm" onClick={() => update(j)} data-rounds-visit data-rounds-update={j.stage === 'punch' ? 'touchups' : 'daily'}>{j.stage === 'punch' ? 'Touch-ups' : 'Update'}</Button>}
                <button type="button" aria-label={`Skip ${j.name} today`} title="Not today" onClick={() => skip(j.id)} className="-mr-2 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-faint transition hover:bg-wash-2 hover:text-ink" data-rounds-skip><X className="h-4 w-4" /></button>
              </span>
            </div>
            {/* (Dec 7) Your day: what to see or do there, under it — the same lines as on Today */}
            {day?.has(j.id) && <div className="border-b border-line-2 pl-[1.875rem] sm:pl-[1.625rem]" data-rounds-todos={j.id}>{day.below(j.id)}</div>}
            </React.Fragment>
          )
        })}
        {!jobs.length && <div className="px-6 py-8 text-center text-[0.875rem] text-muted max-sm:px-4">{day ? 'No job sites today.' : 'No job has work going on today.'}</div>}
        {done.length > 0 && (
          <>
            <Group label="Done" count={done.length} tone="ok" />
            {/* (Dec 9) tap one: its visit again (another video, a room, an issue) */}
            {done.map((j) => (
              <button key={j.id} type="button" onClick={() => (updatedToday(s, j) ? s.open({ t: 'job', id: j.id, tab: 'progress' }) : visit(j.id))} className={cn(WIN_ROW_GRID, 'w-full border-b border-line-2 px-6 py-2.5 text-left transition hover:bg-wash max-sm:px-4')} data-rounds-done={j.id}>
                <span className="inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center justify-self-center rounded-full bg-ok-50 text-ok-600"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
                <span className="col-span-2 min-w-0">
                  <span className="block break-words text-[0.9375rem] font-semibold text-ink-2">{j.name}</span>
                  <span className="block text-[0.8125rem] text-muted">{updatedToday(s, j) ? 'Update sent' : j.visit?.video ? 'Video saved' : 'Been there'}</span>
                </span>
              </button>
            ))}
          </>
        )}
        {/* (Dec 23, Jacob: "why only 2? And if you want to add, you have to type. You want to be able to go through all
            the jobs and select. Should be easy") every other open job, by where it stands: tap one, it's a stop */}
        {!day && <OtherJobs on={jobs} add={add} />}
        {jobs.length > 1 && <div className="px-6 pb-3 text-[0.6875rem] text-faint max-sm:px-4">Addresses found with © OpenStreetMap</div>}
      </div>
    </Modal>
  )
}
