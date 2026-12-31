/* (Dec 28, 20:58, Jacob: "every time I open a sign in, it pops up like a million notifications… it says do now, and then
 * 50 needs you") Nothing opens by itself any more: not at sign-in, not on coming back. What's late and what's next is on
 * Today, what people wrote is in the Inbox, each with its number.
 * Only while you're working in the app, one small slip at the top (lib/pop), and gone by itself: someone gave you
 * something, wrote you or reminded you just now; a meeting is about to start; a to-do's time came; the crew list and the
 * daily updates, at their time, for whoever sends them. A few at once are one slip. With the app closed the phone says the
 * same (lib/remind.server). */
import * as React from 'react'
import { useStore, meOf, NOW, type Store } from '@/tileos/store'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { REAL } from '@/tileos/lib/save'
import type { Task, Notice } from '@/tileos/data/work'
import { updatesFor, readNotice, summaryOf, readUpdate, isTalk, isAnswer } from './inbox'
import { TODAY, TOMORROW, labelFromIso, isoFromLabel, dow } from '@/tileos/lib/today'
import { isGcWait, toldGc } from './gcwait'
import { timeLabel, parseTime, type CalEvent } from '@/tileos/data/calendar'
import { taskIso, crewsOn, crewSentFor, crewDay, crewHour, crewEvening, crewReportOn, crewWhen, dailyDue } from './mytasks'
import { autoWho } from './autowho'
import { noteForMe } from './latest'
import { stepTodos, type StepView } from './steps'
import { openStep } from './stepwin'
import { myChecks } from './didit'
import { apptKey, apptOfEvent, askAt } from '@/tileos/lib/appts'
import { showPop } from '@/tileos/lib/pop'
import type { Job } from '@/tileos/data/model'

const keyOf = (s: Store) => `tileos-seen:${REAL.email || 'preview'}:${meOf(s.role)}`
const read = (k: string): string[] | null => { try { return JSON.parse(localStorage.getItem(k) || 'null') } catch { return null } }
const write = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v.slice(-600))) } catch { /* private window */ } }
const tag = (t: Task, me?: string) => (me && t.owner !== me ? `${t.id}:f:${me}` : `${t.id}:${t.owner}`) + (t.nudge && t.nudge.by !== me && t.owner === me ? `:n${t.nudge.at}` : '')
const evTag = (e: CalEvent) => `ev:${e.id}:${e.date}:${e.start}`
/** what's on my plate right now that someone (or a hand-off) put there */
/* something for the GC someone gave you — tell him today — or reminded you about, pops up too */
const gcNow = (t: Task, me: string) => isGcWait(t) && t.owner === me && ((!toldGc(t) && (isoFromLabel(t.followUp) || '9') <= TODAY) || (!!t.nudge && t.nudge.by !== me))
const mineNow = (s: Store) => { const me = meOf(s.role); return s.tasks.filter((t) => (t.owner === me || t.also?.includes(me) || t.followers?.includes(me)) && (t.state === 'now' || gcNow(t, me)) && (t.log?.[0]?.who !== me || (t.owner === me && !!t.nudge && t.nudge.by !== me))) }
/** my steps someone reminded me about */
const stepTag = (j: Job, v: StepView, at: string) => `st:${j.id}:${v.key}:${at}`
const nudgedSteps = (s: Store) => { const me = meOf(s.role); return stepTodos(s, me).map(({ job, step }) => ({ job, step, n: s.stepRecs[job.id]?.[step.key]?.nudge })).filter((x) => x.n && x.n.by !== me) }
/** (Dec 1) a note someone else wrote on a to-do I'm on (mine, shared, watched, asked for, given) — once each note */
const notesNow = (s: Store) => { const me = meOf(s.role); return s.tasks.map((t) => ({ t, l: noteForMe(t, me) })).filter((x): x is { t: Task; l: NonNullable<ReturnType<typeof noteForMe>> } => !!x.l) }
const noteTag = (t: Task, at?: string) => `note:${t.id}:${at || ''}`
/** (Dec 4) a new update in my Inbox (a to-do finished, a daily update, tomorrow's crews, a change approved…): it pops up
 *  too — made in the last day (one that only arrives late, from a phone with no signal, isn't news any more) */
const updTag = (n: Notice) => `upd:${n.id}`
/** when an update was made: its id carries the moment */
const bornOf = (id: string): number | undefined => {
  const dec = id.match(/(\d{13})/)
  if (dec) return Number(dec[1])
  const b36 = id.match(/^[a-z]{1,3}([0-9a-z]{8})$/)
  const v = b36 ? parseInt(b36[1], 36) : NaN
  return v > 1.6e12 && v < 4.2e12 ? v : undefined
}
/* (Dec 24, Jacob: "every time there's an update, I get 1 million") only what someone wrote you, or gave you, pops up —
   not what the app records (done, delivered, the crew list, the daily update) */
const updatesNow = (s: Store) => updatesFor(s).filter((n) => n.unread && (isTalk(n) || /^(Urgent|New) from /.test(n.text)) && Date.now() - (bornOf(n.id) ?? 0) < 864e5)
/** meetings someone else put me in, or moved */
const meetingsNow = (s: Store) => { const me = meOf(s.role); return s.events.filter((e) => e.people.includes(me) && e.by && e.by !== me && e.date >= TODAY) }
/* ---- a to-do's time has come, a meeting is about to start ---- */
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() }
const dueTag = (id: string, iso: string, min: number) => `due:${id}:${iso}:${min}`
const soonTag = (e: CalEvent) => `soon:${e.id}:${e.date}:${e.start}`
/* the daily updates: at 5 PM (their time on Today), one line for the jobs still without today's — once a day (the same
   tag the phone notification marks seen) */
const DAILY_AT = 17 * 60
const dailyTag = (day: string) => `daily:${day}`
export function dailyNow(s: Store): { jobs: string[]; min: number } | null {
  const d = new Date()
  if (d.getHours() * 60 + d.getMinutes() < DAILY_AT) return null
  const to = autoWho(s, 'daily-update')
  const items = to ? (meOf(s.role) === to ? dailyDue(s, 'site') : []) : dailyDue(s, s.role)
  const jobs = Array.from(new Set(items.filter((x) => !x.missed).map((x) => x.jobId)))
  return jobs.length ? { jobs, min: DAILY_AT } : null
}
/* the crew list: one a day (the same tag its phone notification marks seen) */
const crewTag = (day: string) => `crew:${day}`
/** the next work day's crew list, once its time has come (the evening, Settings → Automations) and while it isn't sent —
 *  when it's mine to send (the one it's set for, else the site manager). Not on a Saturday (Friday's was Monday's) */
export function crewNow(s: Store): { day: string; min: number } | null {
  const to = autoWho(s, 'crew-morning')
  if (!(to ? meOf(s.role) === to : s.role === 'site') || !crewReportOn(s) || !crewEvening() || dow(TODAY) === 6) return null
  const day = crewDay()
  if (!crewsOn(s, day).length || crewSentFor(s, day)) return null
  return { day, min: crewHour(s) * 60 }
}
/* given its time after that time had already passed ("call him at 5", typed at 5:40): nothing to remind */
const setAfter = (t: Task, min: number) => {
  const l = [...(t.log || [])].reverse().find((x) => x.date === NOW && (/^Created/.test(x.text) || /^Time: /.test(x.text)))
  const at = l?.time ? parseTime(l.time) : null
  return at != null && at > min
}
/** my open to-dos set for a time today whose time has come, and my meetings starting within 15 minutes */
export function dueNow(s: Store, now = nowMin()) {
  const me = meOf(s.role)
  const tasks = s.tasks
    .filter((t) => (t.owner === me || !!t.also?.includes(me)) && t.state === 'now' && !t.hold && !t.paused)
    .map((t) => ({ t, iso: taskIso(t), min: parseTime(t.at || t.repeatAt) }))
    .filter((x): x is { t: Task; iso: string; min: number } => x.iso === TODAY && x.min != null && x.min <= now && !setAfter(x.t, x.min))
  /* (Dec 23, lib/appts) a visit, somewhere to go: an hour before, to get there */
  const meets = s.events.filter((e) => e.people.includes(me) && !e.done && e.date === TODAY && now >= e.start - (apptOfEvent(e)?.site ? 60 : 15) && now <= e.start)
  const crew = crewNow(s)
  const daily = dailyNow(s)
  return { tasks, meets, crew, daily, keys: [...tasks.map((x) => dueTag(x.t.id, x.iso, x.min)), ...meets.map(soonTag), ...(crew ? [crewTag(crew.day)] : []), ...(daily ? [dailyTag(TODAY)] : [])] }
}
/* the automated tests drive the app themselves — no pop-ups in their way */
const quiet = () => { try { return navigator.webdriver && !localStorage.getItem('tileos-pop-test') } catch { return false } }

/** something that just came in: its key, and the slip that says it */
type News = { key: string; who?: PersonKey; title: string; sub?: string; /** a plain "gave you a to-do": a few from one person are one slip */ gave?: boolean; open: () => void }
const short = (p?: string) => (p ? PEOPLE[p as PersonKey]?.short || 'Someone' : 'Someone')
const line = (...x: (string | undefined)[]) => x.filter(Boolean).join(' · ')
/** what someone put on your plate, wrote you, or asked of you — and what has a time, when its time is now */
function newsNow(s: Store): News[] {
  const me = meOf(s.role), now = nowMin(), out: News[] = []
  /* a short name stays on one line ("118 Park") */
  const jobOf = (id?: string) => { const n = id ? s.jobs[id]?.name : undefined; return n && n.length <= 18 ? n.replace(/ /g, '\u00a0') : n }
  mineNow(s).forEach((t) => {
    const nudged = !!t.nudge && t.owner === me && t.nudge.by !== me
    const from = nudged ? t.nudge!.by : t.log?.[0]?.who && t.log[0].who !== 'system' ? (t.log[0].who as PersonKey) : undefined
    /* one you only watch, and what the app itself put on your list, are on their lists: not news to stop for */
    if (!from || (t.owner !== me && !t.also?.includes(me))) return
    const urgent = !!t.urgent && t.owner === me
    out.push({ key: tag(t, me), who: from, title: nudged ? `${short(from)} reminded you` : urgent ? `Urgent from ${short(from)}` : `${short(from)} ${t.owner === me ? 'gave you a to-do' : 'shared a to-do with you'}`, sub: line(jobOf(t.jobId), t.short || t.title), gave: !nudged && !urgent, open: () => useStore.getState().open({ t: 'task', id: t.id }) })
  })
  notesNow(s).forEach(({ t, l }) => out.push({ key: noteTag(t, l.at), who: l.who, title: `${short(l.who)}: ${l.text}`, sub: line(jobOf(t.jobId), t.short || t.title), open: () => useStore.getState().open({ t: 'task', id: t.id }) }))
  meetingsNow(s).forEach((e) => out.push({ key: evTag(e), who: e.by, title: `${short(e.by)} set ${e.kind === 'walkthrough' ? 'a walkthrough' : 'a meeting'} with you`, sub: line(e.title, e.date === TODAY ? timeLabel(e.start) : `${labelFromIso(e.date)}, ${timeLabel(e.start)}`), open: () => useStore.getState().open({ t: 'event', id: e.id }) }))
  nudgedSteps(s).forEach(({ job, step, n }) => out.push({ key: stepTag(job, step, n!.at), who: n!.by, title: `${short(n!.by)} reminded you`, sub: line(jobOf(job.id), step.short || step.label), open: () => openStep(job.id, step.key) }))
  updatesNow(s).filter((n) => !n.mail).filter((n) => n.wa || !/^(Note|Urgent|New) from /.test(n.text)).forEach((n) => {
    if (n.wa?.whose && n.wa.whose !== me) return
    const v = readNotice(n, jobOf(n.jobId))
    out.push({ key: updTag(n), who: v.who, title: summaryOf(n, v), sub: line(n.wa ? 'WhatsApp' : undefined, jobOf(n.jobId), isAnswer(n) ? v.extra : undefined), open: () => { readUpdate(n.id); const st = useStore.getState(); if (n.open?.t) st.open(n.open as never); else st.go({ page: 'inbox' }) } })
  })
  /* what has a time: only at its time (ten minutes), never what passed while the app was closed */
  const due = dueNow(s, now), at = (min: number) => now - min <= 10
  due.tasks.filter((x) => at(x.min)).forEach((x) => out.push({ key: dueTag(x.t.id, x.iso, x.min), title: x.t.short || x.t.title, sub: line(timeLabel(x.min), jobOf(x.t.jobId)), open: () => useStore.getState().open({ t: 'task', id: x.t.id }) }))
  due.meets.forEach((e) => out.push({ key: soonTag(e), title: `${e.title} ${e.start > now ? `in ${e.start - now} min` : 'is starting'}`, sub: line(timeLabel(e.start), jobOf(e.jobId)), open: () => useStore.getState().open({ t: 'event', id: e.id }) }))
  if (due.crew && at(due.crew.min)) { const day = due.crew.day; out.push({ key: crewTag(day), title: `Send ${day === TOMORROW ? 'tomorrow’s' : `${crewWhen(day)}’s`} crew list`, sub: `${crewsOn(s, day).length} ${crewsOn(s, day).length === 1 ? 'project' : 'projects'}`, open: () => useStore.getState().open({ t: 'crewreport', day }) }) }
  if (due.daily && at(due.daily.min)) { const jobs = due.daily.jobs; out.push({ key: dailyTag(TODAY), title: jobs.length === 1 ? 'Send today’s daily update' : `Send today’s ${jobs.length} daily updates`, sub: jobs.length === 1 ? jobOf(jobs[0]) : undefined, open: () => useStore.getState().open(jobs.length === 1 ? { t: 'daily', jobId: jobs[0] } : { t: 'dailies', who: me, jobs }) }) }
  /* (Dec 23, Jacob, about Yakov: "constantly check on things and tell him, did you do this already?") the site manager:
     its time is over and it isn't marked done */
  if (s.role === 'site') myChecks(s).filter((a) => now - askAt(a) <= 10).forEach((a) => out.push({ key: `ask:${apptKey(a)}`, title: `Did it happen? ${a.title}`, sub: line(timeLabel(a.start), jobOf(a.jobId)), open: () => useStore.getState().open({ t: 'didit', k: apptKey(a) }) }))
  return out
}
/** one slip for all of it, however much came at once */
function say(l: News[]) {
  const from = Array.from(new Set(l.map((x) => x.who)))
  if (l.length === 1) showPop({ news: true, who: l[0].who, title: l[0].title, sub: l[0].sub, open: l[0].open })
  else if (l.length <= 2) l.forEach((x) => showPop({ news: true, who: x.who, title: x.title, sub: x.sub, open: x.open }))
  else showPop({ news: true, who: from.length === 1 ? from[0] : undefined, title: from.length === 1 && from[0] && l.every((x) => x.gave) ? `${short(from[0])} gave you ${l.length} to-dos` : `${l.length} new for you`, sub: 'On your Today', open: () => useStore.getState().go({ page: 'today' }) })
}
/* what was there before you looked, and what comes in while the app is catching up after it opens or comes back, isn't
   news: it's on Today and in the Inbox, with its number */
const SETTLE = (() => { try { const n = Number(localStorage.getItem('tileos-pop-test')); return navigator.webdriver && n > 1 ? n : 20 * 1000 } catch { return 20 * 1000 } })()
export function IncomingWatcher() {
  React.useEffect(() => {
    if (quiet()) return
    let settled = Date.now() + SETTLE
    const check = () => {
      const s = useStore.getState()
      if (s.role === 'crew' || s.role === 'client') return
      const k = keyOf(s), seen = new Set(read(k) || [])
      const fresh = newsNow(s).filter((x) => !seen.has(x.key))
      if (!fresh.length) return
      write(k, [...seen, ...fresh.map((x) => x.key)])
      if (Date.now() >= settled && document.visibilityState === 'visible') say(fresh)
    }
    check()
    /* the clock: a to-do's time comes, a meeting is 15 minutes away */
    const every = setInterval(check, 30 * 1000)
    const back = () => { if (document.visibilityState === 'visible') { settled = Date.now() + SETTLE; check() } }
    document.addEventListener('visibilitychange', back)
    const off = useStore.subscribe((s, prev) => {
      /* looking at what another login sees: theirs isn't news to you */
      if (s.role !== prev.role) settled = Date.now() + SETTLE
      if (s.tasks !== prev.tasks || s.events !== prev.events || s.stepRecs !== prev.stepRecs || s.notices !== prev.notices || s.role !== prev.role) check()
    })
    return () => { clearInterval(every); document.removeEventListener('visibilitychange', back); off() }
  }, [])
  return null
}

/** these were seen (a tap on the phone's notification counts) — they don't pop up again */
export function markSeen(keys: string[]) {
  const s = useStore.getState()
  const k = keyOf(s)
  write(k, Array.from(new Set([...(read(k) || []), ...keys])))
}
