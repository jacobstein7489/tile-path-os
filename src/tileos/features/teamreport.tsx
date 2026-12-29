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
import { BellRing, CalendarDays, Check, EyeOff, UserRoundCheck } from 'lucide-react'
import { useStore, meOf, NOW, DATA_KEYS, type Store } from '@/tileos/store'
import { TextInput } from '@/tileos/components/ui/core'
import { Modal, MenuItem } from '@/tileos/components/ui/overlay'
import { ListHead, WhenPop, WinTile, WIN_CARD, type WhenPick } from './winhead'
import { cn } from '@/tileos/lib/utils'
import { TILE_CHIP, TILE_CHIP_TAP } from '@/tileos/components/ui/chip'
import { PEOPLE, type PersonKey, type Role } from '@/tileos/data/model'
import { TODAY, addDays, dow, md, isoFromLabel, daysBetween } from '@/tileos/lib/today'
import { REAL, awayFromMe } from '@/tileos/lib/save'
import { lateOf, remind } from './late'
import { isIgnored, checkIgnore, ignoreThings } from './ignore'
import { insidePeople } from './steps-ui'
import { setStepDue } from './steps'
import { todoOf } from './stepwin'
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
