/* The admin's check-ins, and the team report.
 * Everything set for a day — a task with a date, a checklist step with a date — either gets done by that day or it
 * doesn't. Still not done 2 work days after its day (the company's line, Settings → Company rules): it lands on the
 * admin's Today as "Check in with …", one row per person. Checking in — or Remind — takes it off his list; it comes
 * back if it's still not done that many work days later.
 * The team report: for each of ours, how often what was set for a day got done by that day, over the last week or
 * month, against the company's goal (85% unless the admin changes it). Waiting on someone outside doesn't count
 * against anyone; a missed follow-up does. Moving something after it's late doesn't reset it — it counts from the day
 * it was first set for. */
import * as React from 'react'
import { AlarmClock, BellRing, CalendarDays, Check, ChevronDown, ChevronRight, EyeOff, SlidersHorizontal, UserRoundCheck } from 'lucide-react'
import { useStore, meOf, NOW, DATA_KEYS, type Store } from '@/tileos/store'
import { Avatar, Button, Field, TextInput } from '@/tileos/components/ui/core'
import { Modal, MenuItem } from '@/tileos/components/ui/overlay'
import { ListHead, WhenPop, WinTile, WIN_CARD, type WhenPick } from './winhead'
import { Page, Status, PX, ProgressRing, HEAD_ROW, EVEN, evenVars } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { TILE_CHIP, TILE_CHIP_TAP } from '@/tileos/components/ui/chip'
import { PEOPLE, type PersonKey, type Role, type Tone } from '@/tileos/data/model'
import type { Task } from '@/tileos/data/work'
import { TODAY, addDays, dow, md, isoFromLabel, daysBetween } from '@/tileos/lib/today'
import { REAL, awayFromMe } from '@/tileos/lib/save'
import { lateOf, remind } from './late'
import { rangeOf, RangePick } from './reportrange'
import { isIgnored, checkIgnore, ignoreThings } from './ignore'
import { insidePeople } from './steps-ui'
import { stepsFor, setStepDue } from './steps'
import { openStep, todoOf } from './stepwin'
import type { PlateItem } from './mytasks'

/* ---------------- days ---------------- */
const MD_RE = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}$/
const ISO_RE = /^\d{4}-\d\d-\d\d$/
const shiftYear = (iso: string, n: number) => `${+iso.slice(0, 4) + n}${iso.slice(4)}`
/** a day said as "Oct 12" (or an ISO day) → the ISO day nearest today: Dec 30, said in January, is last year's */
export function dayOf(label?: string): string | undefined {
  const l = (label || '').trim()
  if (ISO_RE.test(l)) return l
  if (!MD_RE.test(l)) return undefined
  const iso = isoFromLabel(l)
  if (!iso) return undefined
  const n = daysBetween(TODAY, iso)
  return n > 183 ? shiftYear(iso, -1) : n < -183 ? shiftYear(iso, 1) : iso
}
/** a day something already happened ("Oct 12") — never a day ahead of today */
const pastDay = (label?: string) => { const d = dayOf(label); return d && d > TODAY ? shiftYear(d, -1) : d }
const isWorkday = (iso: string) => dow(iso) !== 0 && dow(iso) !== 6
/** work days (Mon–Fri) after one day, up to and including the other: Thu → Mon is 2 */
export function workdaysBetween(a: string, b: string): number {
  if (!a || !b || b <= a) return 0
  let n = 0
  for (let d = addDays(a, 1); d <= b; d = addDays(d, 1)) if (isWorkday(d)) n++
  return n
}
const workDays = (n: number) => `${n} work day${n === 1 ? '' : 's'}`
/** check in when something is this many work days late (Settings → Company rules) */
export const checkInDays = (s: Pick<Store, 'rules'>) => s.rules.checkInDays || 2
/** on time this share of the time, or the report says so */
export const onTimeGoal = (s: Pick<Store, 'rules'>) => s.rules.onTimeGoal || 85
/** the admin on his own view */
export const reportOn = (s: Store) => REAL.admin && !awayFromMe(s) && (s.role === 'owner' || s.role === 'pm')

/* ---------------- what's late right now ---------------- */
export type CheckIn = { by: PersonKey; day: string; note?: string }
/** one late thing on someone's plate: the day it was first set for, how many work days late, how often it was moved —
 *  and where it came from (who asked for it, or what in the flow made it) */
export type CheckItem = { x: PlateItem; key: string; who: PersonKey; title: string; jobName: string; setFor: string; late: number; rolls: number; checkIn?: CheckIn; from: string }
/** where a thing on someone's list came from: what made it (Tile OS, at award…) or who asked for it */
export function originOf(x: PlateItem): string {
  if (x.kind === 'step') return 'a getting-ready step'
  const t = x.t
  if (!t) return ''
  const first = (t.log || [])[0]
  const said = first?.text ? first.text.charAt(0).toLowerCase() + first.text.slice(1) : ''
  if (first && first.who === 'system') return `made by Tile OS${said ? ` · ${said}` : ''}`
  if (t.by && PEOPLE[t.by]) return `asked by ${PEOPLE[t.by].short}`
  if (first && PEOPLE[first.who as PersonKey]) return `from ${PEOPLE[first.who as PersonKey].short}${said && !/^created$/i.test(said) ? ` · ${said}` : ''}`
  return 'made by Tile OS'
}
const recOf = (s: Store, x: PlateItem) => (x.kind === 'step' && x.job && x.v ? s.stepRecs[x.job.id]?.[x.v.key] : undefined)
function itemOf(s: Store, x: PlateItem, who: PersonKey): CheckItem {
  const t = x.kind === 'task' ? x.t : undefined
  const r = recOf(s, x)
  const setFor = (t ? t.lateFrom : r?.lateFrom) || x.iso || TODAY
  return {
    x, key: x.key, who,
    title: x.kind === 'step' ? todoOf(x.v!) : t!.title,
    jobName: (x.kind === 'step' ? x.job?.name : s.jobs[t!.jobId]?.name) || 'Company',
    setFor, late: workdaysBetween(setFor, TODAY), rolls: (t ? t.rolls : r?.rolls) || 0,
    checkIn: t ? t.checkIn : r?.checkIn,
    from: originOf(x),
  }
}
const roleOf = (s: Store, p: PersonKey): Role => (s.team.find((m) => m.key === p)?.role as Role) || 'office'
/** what's late on one person's plate right now, oldest first */
export function lateNow(s: Store, who: PersonKey): CheckItem[] {
  const seen = new Set<string>()
  return lateOf(s, roleOf(s, who), who)
    .filter((x) => x.who === who && !seen.has(x.key) && (seen.add(x.key), true))
    .map((x) => itemOf(s, x, who))
    .sort((a, b) => a.setFor.localeCompare(b.setFor))
}
/* every list and count on the screen asks this — worked out once for each change of the data */
const memo = <T,>(f: (s: Store) => T) => {
  let last: { k: unknown[]; v: T } | null = null
  return (s: Store): T => {
    const k = [...DATA_KEYS.map((d) => (s as any)[d]), s.role, TODAY]
    if (last && last.k.every((x, i) => x === k[i])) return last.v
    const v = f(s)
    last = { k, v }
    return v
  }
}
/** what the admin checks in on: late past the company's line — by person. Checked in on or reminded: off the list
 *  (and off Today) — if it's still not done that many more work days later, it's back */
export const checkIns = memo((s: Store): { who: PersonKey; items: CheckItem[] }[] => {
  const n = checkInDays(s)
  const me = meOf(s.role)
  return insidePeople(s)
    .filter((p) => p !== me && PEOPLE[p])
    /* (Dec 1) not what the admin ignored */
    .map((p) => ({ who: p, items: lateNow(s, p).filter((c) => c.late >= n && !handledOf(s, c) && !isIgnored(s, me, checkIgnore(c.key))) }))
    .filter((g) => g.items.length)
})
/** checked in on or reminded lately: "Reminded Nov 9" — said quietly instead of how late it is, for a few work days */
export const handledOf = (s: Store, c: CheckItem): string | undefined => {
  if (!c.checkIn || workdaysBetween(c.checkIn.day, TODAY) >= checkInDays(s)) return undefined
  const reminded = c.x.kind === 'task' ? c.x.t?.nudge?.day === c.checkIn.day : true
  return `${reminded ? 'Reminded' : 'Checked in'} ${c.checkIn.day === TODAY ? 'today' : md(c.checkIn.day)}`
}

/** checked in: written on each thing, and off the admin's list until it's that many more work days late */
export function recordCheckIn(who: PersonKey, items: CheckItem[], note?: string) {
  const s = useStore.getState()
  const me = meOf(s.role)
  const n = checkInDays(s)
  const ci: CheckIn = { by: me, day: TODAY, ...(note ? { note } : {}) }
  s.commit((st) => {
    items.forEach((c) => {
      if (c.x.kind === 'task') {
        const t = st.tasks.find((y) => y.id === c.x.t!.id)
        if (!t) return
        t.checkIn = ci
        ;(t.log ||= []).push({ date: NOW, who: me, text: `Checked in with ${PEOPLE[who]?.short || ''} · ${workDays(c.late)} late${note ? ` · ${note}` : ''}` })
      } else if (c.x.job && c.x.v) {
        const r = ((st.stepRecs[c.x.job.id] ||= {})[c.x.v.key] ||= {})
        r.checkIn = ci
        ;(st.hist[c.x.job.id] ||= []).unshift({ date: NOW, who: me, kind: 'field', title: `${c.x.v.short}: checked in with ${PEOPLE[who]?.short || ''}`, detail: note || `${workDays(c.late)} late` } as any)
      }
    })
  }, `Checked in with ${PEOPLE[who]?.short || 'them'}`, { tone: 'done', sub: `Off your Today. If it’s still not done in ${n} work ${n === 1 ? 'day' : 'days'}, it’s back.`, undo: true })
}

/* ---------------- the check-in window ---------------- */
/** "Bring to 222 Acadamy Terrace: Tile" is "Bring Tile" — the project is on the line under it */
const cleanTitleOf = (t: string, job: string) => (job ? t.replace(`Bring to ${job}: `, 'Bring ').replace(new RegExp(`\\s*[—·-]\\s*${job.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), '') : t)
/* opened on top of the check-in — Back comes right back to it */
const openItem = (go: { kind: 'task'; id: string } | { kind: 'step'; jobId: string; k: string }) => {
  const s = useStore.getState()
  if (go.kind === 'step') openStep(go.jobId, go.k)
  else s.open({ t: 'task', id: go.id })
}
const goOf = (x: PlateItem) => (x.kind === 'step' ? { kind: 'step' as const, jobId: x.job!.id, k: x.v!.key } : { kind: 'task' as const, id: x.t!.id })
/** the day they agreed on, right on the check-in's line: a to-do's day, or a step's */
function newDayOf(x: PlateItem): WhenPick {
  const s = useStore.getState()
  if (x.kind === 'step' && x.job && x.v) { const j = x.job.id, k = x.v.key; return { title: 'A new day', presets: ['Today', 'Tomorrow', 'Next Mon'], onPick: (d) => setStepDue(j, k, d) } }
  const id = x.t?.id || ''
  return { title: 'A new day', presets: ['Today', 'Tomorrow', 'Next Mon'], onPick: (d) => s.setTaskDue(id, d) }
}

export function CheckInModal({ who, level }: { who: PersonKey; level: number }) {
  const s = useStore()
  const [note, setNote] = React.useState('')
  /* what's late, as it was when it opened — and anything done or deleted since (from here, or opened from here) drops
     off right away */
  const [first] = React.useState(() => checkIns(s).find((g) => g.who === who)?.items || [])
  const live = new Set((checkIns(s).find((g) => g.who === who)?.items || []).map((c) => c.key))
  const items = first.filter((c) => live.has(c.key))
  const n = checkInDays(s)
  const p = PEOPLE[who]
  const done = (how: 'remind' | 'checked') => {
    if (how === 'remind') remind(who, items.map((c) => c.x), note.trim() || undefined)
    else recordCheckIn(who, items, note.trim() || undefined)
    s.close()
  }
  return (
    <Modal
      level={level}
      size="sm"
      onClose={s.close}
      title={`Check in with ${p?.short || 'them'}`}
      header={<ListHead kind={{ icon: <UserRoundCheck />, label: 'Check-in' }} title={`Check in with ${p?.short || 'them'}`} who={meOf(s.role)} me={meOf(s.role)} when="Today" status={items.length ? `${items.length === 1 ? '1 thing' : `${items.length} things`} late` : 'Nothing to check in on right now'} statusTone={items.length ? 'late' : 'quiet'} attrs={{ 'data-checkin-head': '' }}
        /* (Dec 1) not checking in on these: off your Today for good (something else late brings it back) */
        more={items.length ? [<MenuItem key="ignore" icon={<EyeOff className="h-4 w-4" />} hint="Off your Today. Anything else late brings it back" onSelect={() => { ignoreThings(items.map((c) => checkIgnore(c.key)), `Not checking in on ${items.length === 1 ? 'it' : 'these'}. Anything else late brings it back.`); s.close() }} data-checkin-ignore>Ignore</MenuItem>] : undefined}
        /* (Dec 1) the tiles under its name: Checked in (blue), Remind them */
        actions={items.length ? (
          <>
            <WinTile main icon={<Check />} onClick={() => done('checked')} data-checkin-done>Checked in</WinTile>
            <WinTile icon={<BellRing />} onClick={() => done('remind')} data-checkin-remind>Remind {p?.short}</WinTile>
          </>
        ) : undefined} />}
    >
      {/* what's late, one line each: what, the project, how late — tap one: it opens on top, Back comes back here */}
      {items.length > 0 && (
        <section className={cn(WIN_CARD, '[&>*+*]:before:left-4')} data-checkin-items>
          {items.map((c) => (
            /* one line each, all right here: what, the project, how late — and a new day agreed on the spot (the
               calendar, right on the line). Nothing opens another window */
            <div key={c.key} className="flex w-full min-w-0 items-center gap-3 px-4 py-2.5" data-from={c.from || undefined} data-checkin-item={c.key}>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.9375rem] leading-snug text-ink">{cleanTitleOf(c.title, c.jobName)}</span>
                <span className="block text-[0.8125rem] text-muted"><span className="font-medium tnum text-bad-600">{workDays(c.late)} late</span> · {c.jobName}</span>
              </span>
              <WhenPop pick={newDayOf(c.x)} trigger={
                <button type="button" className={cn(TILE_CHIP, TILE_CHIP_TAP)} data-checkin-newday>
                  <CalendarDays />New day
                </button>
              } />
            </div>
          ))}
        </section>
      )}
      {items.length > 0 && <TextInput mic value={note} onChange={(e) => setNote(e.target.value)} placeholder="What they said (optional)" aria-label="What they said" className="mt-3" />}
    </Modal>
  )
}

/* ---------------- the team report ---------------- */
type Go = { kind: 'task'; id: string } | { kind: 'step'; jobId: string; k: string }
/** one thing that was set for a day, and how it went */
export type Judged = { key: string; title: string; jobName: string; setFor: string; doneOn?: string; late: number; open: boolean; early: boolean; rolls: number; go: Go }
export type PersonStats = { who: PersonKey; set: number; onTime: number; late: number; open: number; early: number; rolls: number; avgLate: number; pct: number | null; lateNow: number; items: Judged[] }

/** the day a task was done: kept with it, or the date it was marked done, or its last dated line */
const doneDayOf = (t: Task) => t.doneOn || (MD_RE.test(t.doneAt || '') ? pastDay(t.doneAt) : undefined) || [...(t.log || [])].reverse().map((l) => (MD_RE.test(l.date) ? pastDay(l.date) : undefined)).find(Boolean)

function judgedAll(s: Store, from: string, to: string, now: Map<PersonKey, CheckItem[]>): Map<PersonKey, Judged[]> {
  const out = new Map<PersonKey, Judged[]>()
  const add = (p: PersonKey | undefined, j: Judged) => { if (!p || !PEOPLE[p]) return; const a = out.get(p); if (a) a.push(j); else out.set(p, [j]) }
  const inWin = (d?: string): d is string => !!d && d >= from && d <= to
  const judge = (setFor: string, doneOn: string) => ({ late: doneOn > setFor ? Math.max(1, workdaysBetween(setFor, doneOn)) : 0, early: doneOn < setFor })
  const counted = new Set<string>()
  /* done tasks that were set for a day — not the ones that waited on someone outside (their timing isn't ours) */
  s.tasks.forEach((t) => {
    if (t.state !== 'done' || !t.owner || t.everyone || t.waitingOn) return
    const setFor = t.lateFrom || dayOf(t.due)
    if (!inWin(setFor)) return
    const doneOn = doneDayOf(t)
    if (!doneOn) return
    if (t.step) counted.add(t.step)
    add(t.owner, { key: t.id, title: t.title, jobName: s.jobs[t.jobId]?.name || 'Company', setFor, doneOn, ...judge(setFor, doneOn), open: false, rolls: t.rolls || 0, go: { kind: 'task', id: t.id } })
  })
  /* checklist steps done, with the day they were set for kept on them */
  Object.entries(s.stepRecs || {}).forEach(([jobId, recs]) => {
    const j = s.jobs[jobId]
    const dated = Object.entries(recs || {}).filter(([k, r]) => r?.done && inWin(r.lateFrom || r.dueWas) && !counted.has(`${jobId}:${k}`))
    if (!j || !dated.length) return
    const views = new Map(stepsFor(s, j).map((v) => [v.key, v]))
    dated.forEach(([k, r]) => {
      const setFor = (r.lateFrom || r.dueWas)!
      const doneOn = pastDay(r.done)
      if (!doneOn) return
      const v = views.get(k)
      add((v?.owner || r.by) as PersonKey, { key: `s:${jobId}:${k}`, title: v?.short || v?.label || k, jobName: j.name, setFor, doneOn, ...judge(setFor, doneOn), open: false, rolls: r.rolls || 0, go: { kind: 'step', jobId, k } })
    })
  })
  /* still not done, past its day */
  now.forEach((items, p) => items.forEach((c) => { if (inWin(c.setFor)) add(p, { key: c.key, title: c.title, jobName: c.jobName, setFor: c.setFor, late: Math.max(1, c.late), open: true, early: false, rolls: c.rolls, go: goOf(c.x) }) }))
  return out
}

function statsOf(who: PersonKey, items: Judged[], lateNowN: number): PersonStats {
  const late = items.filter((j) => j.late > 0)
  const onTime = items.length - late.length
  return {
    who, items, set: items.length, onTime, late: late.length, open: late.filter((j) => j.open).length,
    early: items.filter((j) => j.early).length, rolls: items.reduce((n, j) => n + j.rolls, 0),
    avgLate: late.length ? late.reduce((n, j) => n + j.late, 0) / late.length : 0,
    pct: items.length >= 3 ? Math.round((onTime / items.length) * 100) : null,
    lateNow: lateNowN,
  }
}
/** everyone on the team over the last few days: lowest share on time first ("not enough yet" last) */
export function teamStats(s: Store, days: number): PersonStats[] {
  const to = addDays(TODAY, -1)
  const from = addDays(TODAY, -days)
  const people = insidePeople(s).filter((p) => PEOPLE[p])
  const now = new Map(people.map((p) => [p, lateNow(s, p)]))
  const all = judgedAll(s, from, to, now)
  return people
    .map((p) => statsOf(p, all.get(p) || [], now.get(p)?.length || 0))
    .sort((a, b) => (a.pct == null ? 101 : a.pct) - (b.pct == null ? 101 : b.pct) || b.late - a.late || (PEOPLE[a.who]?.name || '').localeCompare(PEOPLE[b.who]?.name || ''))
}
export const personStats = (s: Store, who: PersonKey, days: number) => teamStats(s, days).find((r) => r.who === who) || statsOf(who, [], 0)

/** green at the goal or above, amber within 10 points, red below that */
export const verdict = (pct: number | null, goal: number): { tone: Tone; word: string } =>
  pct == null ? { tone: 'neutral', word: 'Not enough yet' } : pct >= goal ? { tone: 'ok', word: 'On track' } : pct >= goal - 10 ? { tone: 'warn', word: 'Slipping' } : { tone: 'bad', word: 'Often late' }
const one = (n: number) => (Math.round(n * 10) / 10).toString()

const DAYS_KEY = 'tileos-report-days'
export function TeamReportPage({ todayOf, after }: {
  /** how many on someone's Today — the number on their own phone */
  todayOf?: (s: Store, p: PersonKey) => number
  /** under the people: what's on nobody's list */
  after?: React.ReactNode
} = {}) {
  const s = useStore()
  const [days, setDays] = React.useState<'7' | '30'>(() => { try { return localStorage.getItem(DAYS_KEY) === '7' ? '7' : '30' } catch { return '30' } })
  const pick = (v: '7' | '30') => { setDays(v); try { localStorage.setItem(DAYS_KEY, v) } catch { /* private window */ } }
  const rows = teamStats(s, Number(days))
  const goal = onTimeGoal(s)
  const ci = checkIns(s)
  const set = rows.reduce((n, r) => n + r.set, 0)
  const on = rows.reduce((n, r) => n + r.onTime, 0)
  const teamPct = set ? Math.round((on / set) * 100) : null
  const lateNowN = rows.reduce((n, r) => n + r.lateNow, 0)
  const from = addDays(TODAY, -Number(days))
  const to = addDays(TODAY, -1)
  /* one plain list: each person, how often they get done what was set for a day, by that day — the goal and when to
     check in are settings (Settings → Company rules). Tap a person: what was late, in its own window */
  /* (Dec 25) its dates the same pill as every report's: the last 7 or 30 days, up to yesterday */
  const range = rangeOf(days === '7' ? 'last7' : 'last30')
  return (
    <Page
      title="On time"
      sub={`On time = done by the day it was set for · ${md(from)} – ${md(to)}`}
      actions={<RangePick value={range} onChange={(r) => pick(r.key === 'last7' ? '7' : '30')} keys={['last7', 'last30']} own={false} />}
      toolbar={
        <div className="flex w-full flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-[0.84375rem] text-muted tnum" data-report-team>
            Team <b className={cn('font-semibold', PCT_FG[verdict(teamPct, goal).tone])}>{teamPct != null ? `${teamPct}%` : ''}</b> on time{lateNowN ? <> · <span className="font-medium text-bad-600">{lateNowN} late now</span></> : ''}{ci.length ? ` · ${ci.length} to check in on` : ''}
          </span>
        </div>
      }
    >
      <div className={cn(HEAD_ROW, 'grid gap-x-6 max-lg:hidden', REPORT_COLS, EVEN, PX)} style={TEAM_WIDE}>
        <span>Person</span><span>Today</span><span>On time</span><span>Late by, on average</span><span>Late now</span><span />
      </div>
      <div data-report>
        {rows.map((r) => <ReportRow key={r.who} r={r} goal={goal} days={Number(days)} today={todayOf ? todayOf(s, r.who) : undefined} />)}
        {after}
      </div>
    </Page>
  )
}

/** the on-time share in its color: green at the goal, amber close, red below — gray when there's not enough yet */
const PCT_FG: Record<string, string> = { ok: 'text-ok-700', warn: 'text-warn-700', bad: 'text-bad-600', neutral: 'text-muted' }
const REPORT_COLS = 'grid-cols-[minmax(0,1fr)_5.5rem_9rem_9.5rem_6.5rem_1rem]'
/** on a wide screen: each column its room, the rest shared evenly */
const TEAM_WIDE = evenVars([16, 4.5, 7.5, 7.5, 5.5, 1], { fixedLast: true })

/** one person, one line: who, what's on their Today, on time (the share, and of how many), late by on average, late
 *  now — tap it: their list and what was late, in its own window */
function ReportRow({ r, goal, days, today }: { r: PersonStats; goal: number; days: number; today?: number }) {
  const s = useStore()
  const v = verdict(r.pct, goal)
  return (
    <button onClick={() => s.open({ t: 'report', who: r.who, days })} style={TEAM_WIDE} data-report-person={r.who} data-pct={r.pct ?? ''}
      className={cn('grid min-h-[3rem] w-full items-center gap-x-6 border-t border-line-2 py-2 text-left transition first:border-t-0 row-hover max-lg:flex max-lg:gap-3', REPORT_COLS, EVEN, PX)}>
      {/* (Dec 10) a phone: the name whole (it wraps if it must, never cut with "…"); "13 of 25" is in their window */}
      <span className="min-w-0 truncate text-[0.9375rem] text-ink max-lg:flex-1 max-sm:whitespace-normal max-sm:leading-snug"><span>{PEOPLE[r.who]?.name}</span><span className="text-muted max-sm:hidden"> · {PEOPLE[r.who]?.roleLabel}</span></span>
      <span className="shrink-0 text-[0.875rem] tnum" data-report-today={today ?? ''}>{today != null ? <><b className="font-semibold text-ink">{today}</b><span className="text-muted lg:hidden"> today</span></> : null}</span>
      <span className="truncate tnum max-lg:shrink-0">{r.pct == null ? <span className="text-[0.8125rem] text-faint" data-report-few>Not enough yet</span> : <><b className={cn('text-[0.9375rem] font-semibold', PCT_FG[v.tone])}>{r.pct}%</b><span className="text-[0.8125rem] text-muted max-sm:hidden"> · {r.onTime} of {r.set}</span></>}</span>
      <span className="text-[0.875rem] text-ink-2 tnum max-lg:hidden">{r.late ? `${one(r.avgLate)} work day${r.avgLate === 1 ? '' : 's'}` : <span className="text-faint"></span>}</span>
      <span className="text-[0.875rem] tnum max-lg:hidden">{r.lateNow ? <span className="font-medium text-bad-600">{r.lateNow} late</span> : <span className="text-faint"></span>}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </button>
  )
}

/** one person on the report: what was late in those days — one line each, red for how late; open it from here.
 *  Check in on what's late now, when there is */
export function ReportModal({ who, days, level, list }: { who: PersonKey; days: number; level: number; /** their Today, as on their own phone */ list?: React.ReactNode }) {
  const s = useStore()
  const r = personStats(s, who, days)
  const goal = onTimeGoal(s)
  const v = verdict(r.pct, goal)
  const ci = checkIns(s).find((g) => g.who === who)?.items.length || 0
  const late = r.items.filter((j) => j.late > 0).sort((a, b) => Number(b.open) - Number(a.open) || b.setFor.localeCompare(a.setFor))
  return (
    <Modal level={level} size="md" onClose={s.close}
      title={PEOPLE[who]?.name || 'Someone'}
      sub={r.pct == null ? `Not enough set for a day in the last ${days} days` : <><b className={cn('font-semibold', PCT_FG[v.tone])}>{r.pct}% on time</b> · {r.onTime} of {r.set} in the last {days} days</>}
      footer={<>{ci > 0 && <Button icon={<UserRoundCheck />} onClick={() => s.open({ t: 'checkin', who })} data-report-checkin>Check in · {ci}</Button>}<Button className="ml-auto" variant="primary" onClick={s.close}>Done</Button></>}>
      {list}
      {late.length ? (
        <section data-report-items>
          <div className="flex items-baseline gap-2 pb-1.5 text-[0.8125rem] font-semibold text-muted">Late<span className="font-medium text-faint">{late.length}</span></div>
          <div className="border-b border-line-2">
            {late.map((j) => (
              <button key={j.key} onClick={() => (j.go.kind === 'step' ? openStep(j.go.jobId, j.go.k) : s.open({ t: 'task', id: j.go.id }))} className="flex min-h-[2.75rem] w-full min-w-0 items-center gap-3 border-t border-line-2 py-2 text-left transition row-hover">
                <span className="min-w-0 flex-1 truncate text-[0.9375rem] text-ink" data-report-item>{cleanTitleOf(j.title, j.jobName)}<span className="text-muted"> · {j.jobName}</span></span>
                <span className="shrink-0 text-[0.8125rem] tnum"><span className="text-muted max-sm:hidden">{md(j.setFor)} · </span><span className="font-medium text-bad-600">{j.open ? `Not done · ${j.late} ${j.late === 1 ? 'day' : 'days'} late` : `${j.late} ${j.late === 1 ? 'day' : 'days'} late`}</span></span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <div className="flex items-center gap-2 py-3 text-[0.9375rem] text-ok-700"><Check className="h-4 w-4" />{r.set ? `Everything set for a day was done by its day.` : 'Nothing was set for a day in these days.'}</div>
      )}
    </Modal>
  )
}
