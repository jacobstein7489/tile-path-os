/* (Dec 14, Jacob: "the pop-up — 10 late, 13 due today — is pointless: you see it on your list. It should pop up what's
 * important") What pops up by itself is only what's important: urgent, a problem, or late past the company's line (2
 * work days unless he changes it) — each with why on its line. Each one pops once, and again on the first look of the
 * day; nothing important, nothing pops. "N late" on Today still opens the whole list (late, due today, no day).
 * Before: every time someone signs in, and the first time each day they open Tile OS,
 * a window lists what's late on their plate and what's due today, one plain line each (tap one to open it). The admin also
 * sees who on the team to check in on — late past the company's line (2 work days unless he changes it) — and
 * "Remind" sends it to them: it pops up on their screen the next time they look, it’s written on the task, and the
 * person is off the admin's list until it's that many more work days late. "Remind me later" snoozes the whole
 * window — in 15 minutes, half an hour, an hour, or tomorrow morning — and it comes back by itself then. The "N late"
 * on Today opens the same window any time. */
import * as React from 'react'
import { AlarmClock, ArrowRight, BellRing, Check, ChevronDown } from 'lucide-react'
import { useStore, meOf, NOW, type Store } from '@/tileos/store'
import { windowsOver } from '@/tileos/lib/dock'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuLabel } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type PersonKey, type Role } from '@/tileos/data/model'
import { REAL, awayFromMe } from '@/tileos/lib/save'
import { TODAY, TOMORROW, md, labelFromIso, isoFromLabel } from '@/tileos/lib/today'
import { timeLabel } from '@/tileos/data/calendar'
import { plateOf, taskIso, type PlateItem } from './mytasks'
import { openStep } from './stepwin'
import { checkIns, checkInDays, workdaysBetween, type CheckItem } from './teamreport'
import { catOf } from './cats'

const S = () => useStore.getState()
/** the admin on his own view (not looking through someone else's eyes) */
export const bossView = (s: Store) => REAL.admin && !awayFromMe(s) && (s.role === 'owner' || s.role === 'pm')
/** what's late on one person's plate: tasks and getting-ready steps past their date */
export const lateOf = (s: Store, role: Role, who?: PersonKey): PlateItem[] => plateOf(s, role, who).filter((x) => x.b === 'overdue' && (x.kind === 'task' || x.kind === 'step'))
const titleOf = (x: PlateItem) => (x.kind === 'step' ? x.v!.short || x.v!.label : x.t!.title)
const jobOf = (s: Store, x: PlateItem) => (x.kind === 'step' ? x.job : s.jobs[x.t!.jobId])

/** "Tomorrow": the date moves; it comes back on Today tomorrow */
export function moveToTomorrow(x: PlateItem) {
  const me = meOf(S().role)
  S().commit((st) => {
    if (x.kind === 'task') {
      const t = st.tasks.find((y) => y.id === x.t!.id)
      if (!t) return
      t.lateFrom ||= isoFromLabel(t.due) || x.iso
      t.due = md(TOMORROW)
      t.dueTone = 'neutral'
      t.rolls = (t.rolls || 0) + 1
      t.log.push({ date: NOW, who: me, text: `Moved to ${md(TOMORROW)}. It was late` })
    } else if (x.job && x.v) {
      const recs = (st.stepRecs[x.job.id] ||= {})
      const r = (recs[x.v.key] ||= {})
      r.lateFrom ||= x.iso
      r.moved = TOMORROW
      r.rolls = (r.rolls || 0) + 1
      ;(st.hist[x.job.id] ||= []).unshift({ date: NOW, who: me, kind: 'field', title: `${x.v.short}: moved to ${md(TOMORROW)}`, detail: 'It was late' } as any)
    }
  }, `${titleOf(x)}. Moved to tomorrow`, { undo: true })
}

/** "Remind": it pops up on that person's screen, it's written on the task — and it counts as checking in: off the
 *  admin's list until it's late that many more work days */
export function remind(who: PersonKey, items: PlateItem[], note?: string) {
  const me = meOf(S().role)
  const nudge = { by: me, at: Date.now().toString(36), day: TODAY }
  const checkIn = { by: me, day: TODAY, ...(note ? { note } : {}) }
  S().commit((st) => {
    items.forEach((x) => {
      if (x.kind === 'task') {
        const t = st.tasks.find((y) => y.id === x.t!.id)
        if (!t) return
        t.nudge = nudge
        t.checkIn = checkIn
        t.log.push({ date: NOW, who: me, text: `Reminded ${PEOPLE[t.owner]?.short || ''}. It was due ${x.iso ? md(x.iso) : 'before today'}${note ? ` · ${note}` : ''}` })
      } else if (x.job && x.v) {
        const recs = (st.stepRecs[x.job.id] ||= {})
        const r = (recs[x.v.key] ||= {})
        r.nudge = nudge
        r.checkIn = checkIn
      }
    })
  }, `Reminder sent to ${PEOPLE[who]?.short || 'them'}`, { sub: 'It pops up on their screen. Off your Today. If it’s still not done in a few work days, it’s back.', undo: false })
}

/* ---------------- by itself: every sign-in, the first look each day, whatever goes late — unless snoozed ---------------- */
const dayKey = (s: Store) => `tileos-late:${REAL.email || 'preview'}:${meOf(s.role)}`
const seenKey = (s: Store) => `tileos-late-seen:${REAL.email || 'preview'}:${meOf(s.role)}`
const snoozeKey = (s: Store) => `tileos-late-snooze:${REAL.email || 'preview'}:${meOf(s.role)}`
/** (Dec 4) the 1 PM look, once a day */
const middayKey = (s: Store) => `tileos-late-midday:${REAL.email || 'preview'}:${meOf(s.role)}`
const MIDDAY = 13 * 60
/** the sign-in screen leaves this for the first look after signing in */
export const SIGNED_IN_KEY = 'tileos-signed-in'
const readSeen = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) || '[]') } catch { return [] } }
/* the automated tests drive the app themselves — no pop-ups in their way (a test that checks this one says so) */
const quiet = () => { try { return navigator.webdriver && !localStorage.getItem('tileos-late-test') } catch { return false } }
/** what's due today on one person's plate — tasks, steps and meetings */
export const dueTodayOf = (s: Store, role: Role): PlateItem[] => plateOf(s, role).filter((x) => x.b === 'today' && (x.kind === 'task' || x.kind === 'step' || x.kind === 'meet'))
/** what's important on a plate, each with why: urgent, a problem (a step that's stuck too), or late past the company's
 *  line — the only things that pop up by themselves */
export type Important = PlateItem & { why: string }
export function importantOf(s: Store, role: Role): Important[] {
  const line = checkInDays(s)
  const had = new Set<string>()
  const out: Important[] = []
  ;[...lateOf(s, role), ...dueTodayOf(s, role)].forEach((x) => {
    if (had.has(x.key) || (x.kind !== 'task' && x.kind !== 'step')) return
    had.add(x.key)
    const t = x.kind === 'task' ? x.t : undefined
    const late = x.b === 'overdue' && x.iso && x.iso < TODAY ? workdaysBetween(x.iso, TODAY) : 0
    const why = t?.urgent ? 'Urgent' : (t && catOf(t) === 'problem') || (x.kind === 'step' && x.v?.state === 'bad') ? 'A problem' : late >= line ? `${late} days late` : ''
    if (why) out.push({ ...x, why })
  })
  /* urgent first, then a problem, then the latest */
  const rank = (x: Important) => (x.why === 'Urgent' ? 0 : x.why === 'A problem' ? 1 : 2)
  return out.sort((a, b) => rank(a) - rank(b) || (a.iso || '').localeCompare(b.iso || ''))
}
/** (Dec 16, Jacob: the 1 PM one "makes no sense ... like a whole long book. It's not effective") at 1 PM: only what's
 *  urgent and not touched yet today by whoever has it — the same as the phone says. Nothing like that: nothing at 1 */
export function middayOf(s: Store, role: Role): Important[] {
  const me = meOf(role)
  return importantOf(s, role).filter((x) => x.why === 'Urgent' && !!x.t && !(x.t.log || []).some((l) => l?.who === me && l.date === NOW && !/^Created\b/.test(l.text || '')))
}
/** (Dec 7) a to-do of your own with no day and nothing done on it today (made before today, untouched since): it can't
 *  just sit there, it needs a day — the same as the phone says in the morning ("(no day yet)"). Not one that's urgent
 *  (that's today), not "this week" (that has its Friday) */
export const noDayOf = (s: Store, role: Role): PlateItem[] => {
  const me = meOf(role)
  return plateOf(s, role).filter((x) => x.kind === 'task' && !!x.t && x.t.state === 'now' && x.t.owner === me && !x.t.urgent && !x.t.step && !x.t.goOver && !taskIso(x.t) && !/this week/i.test(x.t.due || '') && !(x.t.log || []).some((l) => l.date === NOW))
}
/** (Dec 7) a day for one that had none: today or tomorrow — it's on that day's Today */
export function giveDay(x: PlateItem, iso: string) {
  const me = meOf(S().role)
  S().commit((st) => {
    const t = st.tasks.find((y) => y.id === x.t!.id)
    if (!t) return
    t.due = md(iso)
    t.dueTone = 'neutral'
    t.log.push({ date: NOW, who: me, text: `Due ${md(iso)}` })
  }, `${titleOf(x)}. ${iso === TODAY ? 'On your Today' : `On ${labelFromIso(iso)}`}`, { undo: true })
}

/** "Remind me": the window comes back by itself at that time */
export function snoozeDay(mins: number | 'tomorrow') {
  const s = S()
  const until = mins === 'tomorrow' ? (() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(7, 30, 0, 0); return d.getTime() })() : Date.now() + mins * 60 * 1000
  try { localStorage.setItem(snoozeKey(s), String(until)) } catch { /* private window */ }
  s.close()
}

export function LateWatcher() {
  React.useEffect(() => {
    if (quiet()) return
    const check = () => {
      const s = S()
      if (s.role === 'crew' || s.role === 'client' || windowsOver(s.modals)) return
      if ((s.rules.autoOff || []).includes('late')) return
      let snoozed = 0
      try { snoozed = Number(localStorage.getItem(snoozeKey(s)) || 0) } catch { /* fine */ }
      const woke = snoozed > 0 && snoozed <= Date.now()
      if (snoozed > Date.now()) return
      /* (Dec 14) only what's important pops up — not the whole list */
      const mine = importantOf(s, s.role)
      const team = bossView(s) ? checkIns(s) : []
      let signedIn = false
      try { signedIn = sessionStorage.getItem(SIGNED_IN_KEY) === '1'; if (signedIn) sessionStorage.removeItem(SIGNED_IN_KEY) } catch { /* fine */ }
      /* (Dec 4) 1 PM on a work day, once — (Dec 16) only what's urgent and not touched yet today, the same as the phone */
      const d = new Date()
      let middayDone = true
      try { middayDone = localStorage.getItem(middayKey(s)) === TODAY } catch { /* fine */ }
      const midday = !middayDone && d.getDay() >= 1 && d.getDay() <= 5 && d.getHours() * 60 + d.getMinutes() >= MIDDAY && middayOf(s, s.role).length > 0
      if (midday) {
        try { localStorage.setItem(middayKey(s), TODAY); localStorage.setItem(dayKey(s), TODAY) } catch { /* private window */ }
        s.open({ t: 'late', auto: true, midday: true, important: true })
        return
      }
      if (!mine.length && !team.length) return
      /* each late thing pops up once — the first look of the day (and every sign-in) shows them all again */
      const keys = mine.map((x) => `${x.key}@${x.iso || ''}`)
      let first = false
      try { first = localStorage.getItem(dayKey(s)) !== TODAY } catch { return }
      const seen = readSeen(seenKey(s))
      const fresh = keys.filter((k) => !seen.includes(k))
      if (!signedIn && !woke && !first && !fresh.length) return
      try {
        localStorage.setItem(dayKey(s), TODAY)
        localStorage.setItem(seenKey(s), JSON.stringify(Array.from(new Set([...seen, ...keys])).slice(-400)))
        if (woke) localStorage.removeItem(snoozeKey(s))
      } catch { /* private window */ }
      if (!signedIn && !woke && !first && !fresh.length) return
      s.open({ t: 'late', auto: true, important: true })
    }
    /* give the screen a moment (what's new pops first), then look; again whenever the person or the screen changes,
       and every minute — a snooze that's up, or something that goes late while the app is open, pops up too */
    const t = setTimeout(check, 2500)
    const every = setInterval(check, 60 * 1000)
    const off = useStore.subscribe((s, prev) => { if (s.role !== prev.role || (windowsOver(prev.modals) && !windowsOver(s.modals)) || s.tasks !== prev.tasks) setTimeout(check, 1200) })
    return () => { clearTimeout(t); clearInterval(every); off() }
  }, [])
  return null
}

/* ---------------- the window ----------------
 * (Dec 7) One plain list, every line the same: what it is, its project under it, its day on the right (red when it's
 * late). Tap one: it opens, and everything about it is there (moving it to tomorrow too). No buttons on the lines;
 * the team's late ones the same, under each person's name with one Remind. */
const LABEL = 'flex items-baseline gap-2 pb-1.5 text-[0.875rem] font-semibold text-ink-2'
const LINE = 'flex min-h-[3rem] w-full min-w-0 items-start gap-3 border-t border-line-2 py-2.5 text-left transition row-hover'

/** open what a line is: its to-do, its getting-ready step, its meeting */
function openItem(x: PlateItem) {
  const s = S()
  if (x.kind === 'step' && x.job && x.v) openStep(x.job.id, x.v.key)
  else if (x.kind === 'meet' && x.e) s.open({ t: 'event', id: x.e.id })
  else if (x.t) s.open({ t: 'task', id: x.t.id })
}
/** one line: what, its project under it, its day on the right */
function Line({ title, where, day, late, onOpen, attrs }: { title: string; where: string; day?: string; late?: boolean; onOpen: () => void; attrs?: Record<string, string> }) {
  return (
    <button type="button" onClick={onOpen} className={LINE} {...attrs}>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[0.9375rem] leading-snug text-ink">{title}</span>
        <span className="mt-0.5 block break-words text-[0.8125rem] leading-snug text-muted">{where}</span>
      </span>
      {day && <span className={cn('shrink-0 pt-px text-[0.8125rem] font-medium tnum', late ? 'text-bad-600' : 'text-muted')}>{day}</span>}
    </button>
  )
}

/** (Dec 14) what popped up by itself: only what's important — what it is, its project under it, why on the right (red).
 *  The admin: the team's late ones too. Tap one: it opens */
function ImportantModal({ level, midday }: { level: number; midday?: boolean }) {
  const s = useStore()
  /* (Dec 16) at 1 PM: only what's urgent and not touched yet today, nobody else's */
  const mine = midday ? middayOf(s, s.role) : importantOf(s, s.role)
  const team = bossView(s) && !midday ? checkIns(s) : []
  const n = mine.length
  const goToday = () => { s.close(); s.go({ page: 'today' }) }
  const where = (x: PlateItem) => jobOf(s, x)?.name || 'Company'
  const title = midday && n ? (n === 1 ? 'Urgent, still open' : `${n} urgent, still open`) : n ? `${n} ${n === 1 ? 'needs' : 'need'} you` : team.length ? 'Check in on the team' : 'Nothing important'
  return (
    <Modal
      level={level}
      size="md"
      /* (Dec 16) a phone: as tall as what's in it, not a whole screen for one line */
      fit
      onClose={s.close}
      title={<span className="inline-flex items-center gap-2.5">{n > 0 && <span className="bell-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bad-50 text-bad-600 ring-1 ring-bad-100"><BellRing className="h-[1.125rem] w-[1.125rem]" /></span>}{title}</span>}
      sub={n ? (midday ? `Not touched yet today. Tap ${n === 1 ? 'it' : 'one'} to open it.` : 'Urgent, a problem, or late. Tap one to open it.') : team.length ? 'Remind them. It pops up on their screen.' : undefined}
      footer={
        <>
          <Menu align="start" width={240} trigger={<button className="inline-flex h-9 items-center gap-1.5 rounded-[0.5625rem] px-3 text-[0.84375rem] font-semibold text-ink-2 hover:bg-wash" data-snooze><AlarmClock className="h-4 w-4 text-faint" />Remind me later<ChevronDown className="h-3.5 w-3.5 text-faint" /></button>}>
            <MenuLabel>Show this again</MenuLabel>
            <MenuItem onSelect={() => snoozeDay(15)}>In 15 minutes</MenuItem>
            <MenuItem onSelect={() => snoozeDay(30)}>In half an hour</MenuItem>
            <MenuItem onSelect={() => snoozeDay(60)}>In an hour</MenuItem>
            <MenuItem onSelect={() => snoozeDay('tomorrow')}>Tomorrow morning</MenuItem>
          </Menu>
          <Button className="ml-auto" variant="primary" icon={<ArrowRight />} onClick={goToday}>Go to Today</Button>
        </>
      }
    >
      {n > 0 && (
        <section data-important>
          <div className="border-b border-line-2 [&>button:first-child]:border-t-0">{mine.map((x) => <Line key={x.key} title={titleOf(x)} where={where(x)} day={x.why} late onOpen={() => openItem(x)} attrs={{ 'data-important-key': x.key }} />)}</div>
        </section>
      )}
      {team.length > 0 && (
        <section className={cn(n > 0 && 'mt-5')} data-late-team>
          <div className={LABEL}>The team · late</div>
          <div className="border-b border-line-2">
            {team.map((g) => (
              <div key={g.who} data-person={g.who} className="border-t border-line-2 pt-2.5">
                <div className="flex items-center gap-2.5 pb-1">
                  <Avatar who={g.who} size={26} />
                  <span className="min-w-0 flex-1 break-words text-[0.9375rem] font-semibold text-ink">{PEOPLE[g.who]?.name}<span className="font-medium text-bad-600"> · {g.items.length} late</span></span>
                  <Button size="sm" icon={<BellRing />} onClick={() => remind(g.who, g.items.map((c: CheckItem) => c.x))}>Remind</Button>
                </div>
                <div className="pl-[2.25rem] [&>button:first-child]:border-t-0">
                  {g.items.slice(0, 3).map((c: CheckItem) => <Line key={c.key} title={c.title} where={c.jobName || 'Company'} day={md(c.setFor)} late onOpen={() => openItem(c.x)} attrs={{ 'data-team-late': c.key }} />)}
                  {g.items.length > 3 && <div className="border-t border-line-2 py-2 text-[0.8125rem] text-muted">and {g.items.length - 3} more</div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {!n && !team.length && <div className="flex items-center gap-2 rounded-xl bg-ok-50 px-4 py-3 text-[0.875rem] font-medium text-ok-700"><Check className="h-4 w-4" />Nothing important right now.</div>}
    </Modal>
  )
}

export function LateModal({ level, midday, important }: { level: number; /** (Dec 4) opened by itself at 1 PM: what's still open today */ midday?: boolean; /** (Dec 14) popped up by itself: only what's important */ important?: boolean }) {
  const s = useStore()
  if (important) return <ImportantModal level={level} midday={midday} />
  const mine = lateOf(s, s.role)
  const today = dueTodayOf(s, s.role)
  const noDay = noDayOf(s, s.role)
  const team = bossView(s) ? checkIns(s) : []
  const n = mine.length
  const nd = noDay.length
  const others = team.reduce((a, g) => a + g.items.length, 0)
  const goToday = () => { s.close(); s.go({ page: 'today' }) }
  const where = (x: PlateItem) => (x.kind === 'meet' ? (x.e!.jobId ? s.jobs[x.e!.jobId]?.name : '') : jobOf(s, x)?.name) || 'Company'
  const title = midday && (n || today.length) ? `${n + today.length} still open today` : n ? `${n} late${today.length ? ` · ${today.length} due today` : ''}` : today.length ? `${today.length} due today` : nd ? `${nd === 1 ? '1 to-do has' : `${nd} to-dos have`} no day` : others ? 'Check in on the team' : 'Nothing is late'
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={<span className="inline-flex items-center gap-2.5">{n > 0 && <span className="bell-ring inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-bad-50 text-bad-600 ring-1 ring-bad-100"><BellRing className="h-[1.125rem] w-[1.125rem]" /></span>}{title}</span>}
      sub={midday && (n || today.length) ? 'It’s past 1. Tap one to open it.' : !n && !today.length && !nd && others ? 'Remind them. It pops up on their screen.' : !n && !today.length && !nd ? 'Everything on your Today is on time.' : undefined}
      footer={
        <>
          <Menu align="start" width={240} trigger={<button className="inline-flex h-9 items-center gap-1.5 rounded-[0.5625rem] px-3 text-[0.84375rem] font-semibold text-ink-2 hover:bg-wash" data-snooze><AlarmClock className="h-4 w-4 text-faint" />Remind me later<ChevronDown className="h-3.5 w-3.5 text-faint" /></button>}>
            <MenuLabel>Show this whole window again</MenuLabel>
            <MenuItem onSelect={() => snoozeDay(15)}>In 15 minutes</MenuItem>
            <MenuItem onSelect={() => snoozeDay(30)}>In half an hour</MenuItem>
            <MenuItem onSelect={() => snoozeDay(60)}>In an hour</MenuItem>
            <MenuItem onSelect={() => snoozeDay('tomorrow')}>Tomorrow morning</MenuItem>
          </Menu>
          <Button className="ml-auto" variant="primary" icon={<ArrowRight />} onClick={goToday}>Go to Today</Button>
        </>
      }
    >
      {n > 0 && (
        <section data-late-mine>
          <div className={LABEL}>Late<span className="font-medium text-faint">{n}</span></div>
          <div className="border-b border-line-2">{mine.map((x) => <Line key={x.key} title={titleOf(x)} where={where(x)} day={x.iso ? md(x.iso) : 'Before today'} late onOpen={() => openItem(x)} attrs={{ 'data-late-key': x.key }} />)}</div>
        </section>
      )}
      {today.length > 0 && (
        <section className={cn(n > 0 && 'mt-5')} data-due-today>
          <div className={LABEL}>Due today<span className="font-medium text-faint">{today.length}</span></div>
          <div className="border-b border-line-2">
            {today.slice(0, 5).map((x) => <Line key={x.key} title={x.kind === 'meet' ? x.e!.title : titleOf(x)} where={where(x)} day={x.time != null ? timeLabel(x.time) : undefined} onOpen={() => openItem(x)} attrs={{ 'data-due-row': '' }} />)}
            {today.length > 5 && <button onClick={goToday} className="flex min-h-[2.75rem] w-full items-center gap-1.5 border-t border-line-2 text-[0.875rem] font-semibold text-brand-700 hover:text-brand-800">{today.length - 5} more on Today<ArrowRight className="h-3.5 w-3.5" /></button>}
          </div>
        </section>
      )}
      {/* (Dec 7) nothing sits with no day: open it and give it one */}
      {nd > 0 && (
        <section className={cn((n > 0 || today.length > 0) && 'mt-5')} data-late-noday>
          <div className={LABEL}>No day yet<span className="font-medium text-faint">{nd}</span></div>
          <div className="border-b border-line-2">{noDay.map((x) => <Line key={x.key} title={titleOf(x)} where={where(x)} day="No day" onOpen={() => openItem(x)} attrs={{ 'data-noday-key': x.key }} />)}</div>
        </section>
      )}
      {team.length > 0 && (
        <section className={cn((n > 0 || today.length > 0 || nd > 0) && 'mt-5')} data-late-team>
          <div className={LABEL}>The team · late</div>
          <div className="border-b border-line-2">
            {team.map((g) => (
              <div key={g.who} data-person={g.who} className="border-t border-line-2 pt-2.5">
                {/* whose: their circle, their name, how many — one Remind for all of them */}
                <div className="flex items-center gap-2.5 pb-1">
                  <Avatar who={g.who} size={26} />
                  <span className="min-w-0 flex-1 break-words text-[0.9375rem] font-semibold text-ink">{PEOPLE[g.who]?.name}<span className="font-medium text-bad-600"> · {g.items.length} late</span></span>
                  <Button size="sm" icon={<BellRing />} onClick={() => remind(g.who, g.items.map((c: CheckItem) => c.x))}>Remind</Button>
                </div>
                <div className="pl-[2.25rem] [&>button:first-child]:border-t-0">
                  {g.items.slice(0, 3).map((c: CheckItem) => <Line key={c.key} title={c.title} where={c.jobName || 'Company'} day={md(c.setFor)} late onOpen={() => openItem(c.x)} attrs={{ 'data-team-late': c.key }} />)}
                  {g.items.length > 3 && <div className="border-t border-line-2 py-2 text-[0.8125rem] text-muted">and {g.items.length - 3} more</div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {!n && !today.length && !nd && !team.length && <div className="flex items-center gap-2 rounded-xl bg-ok-50 px-4 py-3 text-[0.875rem] font-medium text-ok-700"><Check className="h-4 w-4" />All caught up.</div>}
    </Modal>
  )
}
