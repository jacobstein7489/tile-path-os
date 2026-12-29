/* Today — your day, in the order it happens. What's late first, then the day hour by hour (meetings at their time),
 * then what can be done any time. Tomorrow and Later are the same, a day at a time. Every row: when · what ·
 * project · the one button. Checklist steps that are your turn show up by themselves — that's the hand-off.
 * Mine / Everyone switches between your list and the whole team's. */
import { askDelete } from '@/tileos/components/ui/sure'
import * as React from 'react'
import { create } from 'zustand'
import { Flame, Camera, MapPin, PencilLine, CalendarPlus, Phone, TriangleAlert, Sparkles, History, Send, MessageSquareReply, CalendarRange, Check, Flag, Plus, Repeat, Clock3, MoonStar, RotateCcw, Ban, Building2, CalendarDays, UserRound, HardHat, ListTodo, Hourglass, CircleCheckBig, Eye, Users, Megaphone, UserPlus, FileText, Star, ClipboardList, Package, ArrowLeftRight, Receipt, ListChecks, HandCoins, ChevronRight, ChevronDown, ChevronLeft, Search, X, ListPlus, Truck, UserRoundCheck, Gauge, BellRing, MoreHorizontal, ArrowRight, MessageSquare, MessageCircle, MapPinned, Trash2, PackageCheck, PhoneMissed, Forward, CirclePause, CircleDot, Sun, Navigation, Archive } from 'lucide-react'
import { useStore, meOf, NOW, isRequest, DATA_KEYS, clockNow, type Store } from '@/tileos/store'
import { starredBy, toggleTaskStar, toggleStepStar, type StarPick } from './star'
import { Button, Avatar, TextInput, TextArea, Field, Chip, Stepper, NO_SUGGEST } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuLabel, MenuSep, Pop, DatePresets, WaitPicker, LaterPicker, MonthCal, timeFromNow } from '@/tileos/components/ui/overlay'
import { Page, SplitPage, Group, EmptyState, Status, Bubbles, PX, HEAD_ROW, BAND, BAND_LABEL, BAND_SUB, BAND_SUB_LABEL, BAND_LINK, BAND_STRONG, bandStyle, bandLabel, BandCount, STICKY_HEAD } from '@/tileos/components/ui/page'
import { SearchSelect, MultiSelect } from '@/tileos/components/ui/select'
import { cn, greeting } from '@/tileos/lib/utils'
import { PRICING_STAGES, PEOPLE, CREWS, fmtMoney, loginOf, crewWords, crewInfo, type Role, type PersonKey, type Job } from '@/tileos/data/model'
import { Safe } from '@/tileos/components/ui/safe'
import { TODAY_LABEL } from '@/tileos/data/jobs'
import { REPEAT_LABEL, type Task, type TaskType } from '@/tileos/data/work'
import { runTaskAction, setPunchOwner, checkAllPunch, setPunch, addPunch } from './flows'
import { sendCrewReport, NO_CREW_WHY, goingOn, holdWhyKey } from './flows2'
import { ActivityRow } from './activity'
import { agendaFor, eventWhen } from './agenda'
import { timeLabel, rangeLabel, parseTime, dayLabel, type CalEvent } from '@/tileos/data/calendar'
import { payDue } from './pay-page'
import { payOpen, PAY_WEEKS } from './pay'
import { billsToMake, billTotal, billingOn, LAST_WEEK } from './progressbill'
import { LinkedPO, poOfTask } from './linkedpo'
import { lineWords as oneLineWords, handMade, fitLine } from './shortnames'
import { FitLine } from '@/tileos/components/ui/fit'
import { POFollowUp, canEmailFollow } from './pofollow'
import { followersOf, toggleFollow, toggleAlso, setEveryone, setGoOver, removeTask, editTask, canEditTask, canRemoveTask, setTaskTime, clearTaskWhen, putBack, editTaskNote, deleteTaskNote } from './taskshare'
import { Notes, eventWords } from './notes'
import { stepTodos, stepsFor, isGettingReady, realOwner, siteOf, emptySpot, toggleStepFollow, setStepDue, setStepOwner, BEFORE_TILE_OS, type StepView } from './steps'
import { StepButton } from './steps-ui'
import { todoOf, remindStep } from './stepwin'
import { TODAY, TOMORROW, dayShort, dayLongFull, isoFromLabel, labelFromIso, addDays, md, workday, dow, daysBetween, pickedLabel } from '@/tileos/lib/today'
import { REAL, awayFromMe, PUBLISHED } from '@/tileos/lib/save'
import { openWhatsAppTo } from '@/tileos/lib/share'
import { crewMailPeople, crewMailWords, crewMailTo, supplierNamed } from './mailout'
import { checkIns, checkInDays, reportOn, handledOf, workdaysBetween, type CheckItem } from './teamreport'
import { SuggestInput } from '@/tileos/components/ui/suggest'
import { insidePeople, fieldPeople } from './steps-ui'
import { isOff } from './active'
import { TripButtons, ROW_BTN } from './requests'
import { markMessageTask } from './messages'
import { FormHead, FormRow, FormDetails, PILL, ProjectField, ProjectChip, PICK_CHIP, FIELD_BOX, SIDE_BTN, PhotoButton, PickedThumbs, DropHint } from './formkit'
import { TaskPhotos, TaskDropZone, addTaskMedia, addPunchMedia } from './taskmedia'
import { atTouchups, addAsTouchup, isTouchWork, touchDoer } from './touchfold'
import { useDrop } from '@/tileos/lib/dropfiles'
import { WinHead, WinLine, ListHead, WhoMenu, WhenPop, WatchPop, CHIP, PROP, PROP_TAP, KindTag, TIMES, clock, WIN_ROW, WIN_ROW_GRID, WinTile, WinRow, WIN_CARD, WIN_LIST_CARD, ROW_COLOR, type WinKind, type WatchPick, type WhenPick, type WhoPick, type WinBand, AiSpark, AI_WORD } from './winhead'
import { offerNotify } from '@/tileos/lib/notify'
import { latestOf, markTaskSeen, type Latest } from './latest'
import { namesOf } from './estpeople'
import { useSmall, useWide } from '@/tileos/lib/phone'
import { touchedList, windowsOver, useDockShut } from '@/tileos/lib/dock'
import { projectIn, plainWords as words } from '@/tileos/lib/projectin'
import { mapsTo } from '@/tileos/lib/route'
import { mapsWhere } from '@/lib/mappin'
import { directionsTo } from './pin'
import { JobStrip, AlsoHere } from './jobstrip'
import { roundsToday, roundsOn, roundsSkipped, skipRounds, roundJobs, wentToday, skippedToday, usePicks, OtherJobs } from './rounds'
import { calledToday, useCalled } from './daycalls'
import { DayBar, NextCard, SEC_BOX, SecHead, Updates, stopsToday } from './todayparts'
import { sellsTile } from '@/tileos/data/directory'
/** a phone: a switch takes its share of the width, its buttons split it evenly — one line; a very narrow phone (or big
 *  text) gives each switch its own line rather than cut a word */
import { isGc, isGcWait, isQuestion, toldGc, gcState, gcWhen, gcProblem, gcSoFar, gcWaits, gcWords, gcMessage, askLabel, askedGc, setNeedBy, openWhatsApp, copyText, startOf, GcMessageBox, GcAnswer } from './gcwait'
import { TouchupLine, StrayLine, punchDue } from './touchups'
import { addTouchups } from './punch'
import { holdWords } from './common'
import { tagOfTask, todosOf, touchupsWords, strayTouchups, TOUCH_WORDS, plainTodo } from './todokinds'
import { touchNext } from './touchnext'
import { nextOf, doneWord, isCall, isOrder, afterOf } from './nextstep'
import { catOf, catOfWords, setTaskCat, setTaskUrgent, CAT_ORDER, CAT_LABEL, CAT_ONE, CAT_HINT, CAT_PICK, type Cat } from './cats'
import { isIgnored, stepIgnore, reviewedToday, reviewedSince } from './ignore'
import { apptKey, type Appt } from '@/tileos/lib/appts'
import { noAnswers } from './didit'
import { OrderedPanel, NotYetPanel, cameIn, ComingPanel } from './ordered'
import { useFirsts, type FirstMark } from './firsts'
import { autoWho } from './autowho'
import { useSort, sortRows, SortHead, SortMenu, type Sort, type SortCol } from '@/tileos/components/ui/sort'
import { talkOf, talkKey, streetOf, type TalkTo, type TgdPart } from './talkgo'
import { tileStoreOf } from './tiles'
import { useAtJobCheck, AtJobLine } from './atjob'
/** (Dec 18) who makes a PO — the same as + New's Purchase order (not the site manager, not the crew) */
const canOrder = (role: Role) => (['owner', 'pm', 'office', 'estimator', 'materials'] as Role[]).includes(role)

const TODAY_ISO = TODAY
const TYPES: TaskType[] = ['Pricing', 'Setup', 'Materials', 'Field', 'Changes', 'Schedule', 'Money']
const ASSIGNABLE: PersonKey[] = ['ys', 'yakov', 'office', 'estimator', 'takeoff', 'materials', 'accounting']
const ROLE_OF: Partial<Record<PersonKey, Role[]>> = { ys: ['owner', 'pm'], yakov: ['site'], office: ['office'], estimator: ['estimator'], takeoff: ['takeoff'], materials: ['materials'], accounting: ['accounting'] }
const TYPE_ICON: Record<TaskType, React.ElementType> = { Pricing: FileText, Setup: ClipboardList, Materials: Package, Field: HardHat, Changes: ArrowLeftRight, Schedule: CalendarDays, Money: Receipt }
/** a to-do's icon at the start of its line — the same icons as + New: a problem, touch-ups, a call, something to bring,
 *  a meeting, an order, the money; a plain one: To-do */
export const lineIcon = (t: Task, kind: string): React.ElementType =>
  kind === 'Problem' ? TriangleAlert : kind === 'Touch-ups' ? Sparkles : kind === 'To bring' ? Truck : isCallTask(t) ? Phone : t.type === 'Schedule' ? CalendarPlus : t.type === 'Materials' ? Package : t.type === 'Money' ? Receipt : t.type === 'Changes' ? ArrowLeftRight : t.type === 'Pricing' ? FileText : ListTodo
/** what kind of thing a task is, in its window's top line — so you know what you opened */
const TYPE_KIND: Record<TaskType, string> = { Pricing: 'Estimate', Setup: 'Task', Materials: 'Materials', Field: 'Task', Changes: 'Change order', Schedule: 'Schedule', Money: 'Billing' }
export function taskKind(t: Task): WinKind {
  /* (Nov 27) the same word as on its line and on + New: a problem says Problem (not its kind of work), the GC's says
     so in two words — the top line stays one line on a phone */
  if (isGcWait(t)) return { icon: <HardHat />, label: 'The GC’s' }
  if (t.tone === 'bad' && t.state !== 'done') return { icon: <TriangleAlert />, label: 'Problem' }
  if (isRequest(t)) return { icon: <Truck />, label: 'Bring to the job' }
  if (t.everyone) return { icon: <Megaphone />, label: 'On everyone’s Today' }
  /* the touch-ups' to-do: said so, the same as its line on Today */
  if (useStore.getState().punch.some((p) => p.taskId === t.id)) return { icon: <Sparkles />, label: 'Touch-ups' }
  /* (Dec 1) a call, or telling someone: a phone */
  if (isCallTask(t) || afterOf(t.title)?.kind === 'check') return { icon: <Phone />, label: TYPE_KIND[t.type] || 'Task' }
  const Ic = t.type === 'Setup' || !TYPE_ICON[t.type] ? ListTodo : TYPE_ICON[t.type]
  return { icon: <Ic />, label: TYPE_KIND[t.type] || 'Task' }
}
/** waiting on someone: the day to follow up, moved */
function setFollowUp(id: string, label: string) {
  const iso = isoFromLabel(label) || TOMORROW
  useStore.getState().commit((st) => { const x = st.tasks.find((y) => y.id === id); if (x) x.followUp = md(iso) }, `Follow up ${labelFromIso(iso) === 'Tomorrow' ? 'tomorrow' : md(iso)}`, { tone: 'wait' })
}

/** a daily update that's due today: one per project a crew is working on (the site manager sends them) — every work
 *  day, no skipping: the one for the last work day that wasn't sent is still there the next morning, late */
export type DailyItem = { kind: 'daily'; jobId: string; crew: PersonKey; workers?: number; missed?: string }
/** where the crews work on a day: every project in progress (being installed, not on hold) — with the crew on the
 *  calendar that day, or, when its days on the calendar ran out (running late) or it never had any (brought in, gone
 *  through by hand), its last crew or its installer, every work day */
export function workingOn(s: Store, iso: string): { jobId: string; crew: string; start: string; workers?: number; booked: boolean }[] {
  const live = (j?: Job) => !!j && j.stage === 'installation' && !j.hold
  const booked = s.bookings.filter((b) => b.start <= iso && b.end >= iso && live(s.jobs[b.jobId]) && b.label !== 'Return visit').map((b) => ({ jobId: b.jobId, crew: b.crew as string, start: b.start, workers: b.workers, booked: true }))
  const have = new Set(booked.map((b) => b.jobId))
  const workDay = ![0, 6].includes(new Date(iso + 'T12:00:00').getDay())
  /* (no start date: no "yesterday's is late" — it isn't known when they started) */
  const installing = !workDay ? [] : Object.values(s.jobs).filter((j) => live(j) && !have.has(j.id)).flatMap((j) => {
    const last = s.bookings.filter((b) => b.jobId === j.id && b.label !== 'Return visit').sort((a, b) => b.start.localeCompare(a.start))[0]
    /* its days on the calendar haven't come yet: not there that day */
    if (last && last.start > iso) return []
    const start = last?.start || (j.dates?.start ? isoFromLabel(j.dates.start) : undefined)
    if (!last && start && start > iso) return []
    /* (Dec 8) the installer picked comes first — then the last crew on the calendar, then the project's crew */
    const crew = ((s.prep[j.id]?.installer !== 'tbd' ? s.prep[j.id]?.installer : undefined) || last?.crew || j.crew || '') as string
    return [{ jobId: j.id, crew, start: start || '9999-12-31', workers: last?.workers ?? j.onSite?.workers, booked: false }]
  })
  return [...booked, ...installing]
}
/** touch-ups on the crew list: a job with touch-ups still open whose crew goes back that day (a return visit), or that
 *  are due by then — with what needs fixing */
export function touchupsOn(s: Store, iso: string): { jobId: string; crew: string; start: string; workers?: number; booked: boolean; fix: string[] }[] {
  if ([0, 6].includes(new Date(iso + 'T12:00:00').getDay())) return []
  return Object.values(s.jobs).filter((j) => j.stage === 'punch' && !j.hold).flatMap((j) => {
    const open = s.punch.filter((p) => p.jobId === j.id && p.status === 'open')
    if (!open.length) return []
    const back = s.bookings.find((b) => b.jobId === j.id && b.start <= iso && b.end >= iso)
    const due = open.some((p) => { const d = p.due ? isoFromLabel(p.due) : undefined; return !d || d <= iso })
    if (!back && !due) return []
    const owners = open.map((p) => p.owner).filter(Boolean) as string[]
    const most = owners.sort((a, b) => owners.filter((x) => x === b).length - owners.filter((x) => x === a).length)[0]
    return [{ jobId: j.id, crew: (back?.crew || most || j.crew || '') as string, start: back?.start || iso, workers: back?.workers ?? 1, booked: !!back, fix: open.map((p) => p.text) }]
  })
}
/** the crew list: where the crews are and how many people. Until 3 in the afternoon it's today's; after, it's the
 *  next work day's (Friday: Monday's) — planned the night before, while there's still time to sort a problem out */
export const CREW_EVENING = 18
/** the hour the next work day's crew list comes up (Settings → Automations → Crew list; 6 PM unless it's changed) */
export const crewHour = (s: Pick<Store, 'rules'> = useStore.getState()) => s.rules.crewAt ?? CREW_EVENING
/** the hour now (a test can set it) */
export const hourNow = () => {
  let h = new Date().getHours()
  try { const t = localStorage.getItem('tileos-test-hour'); if (t != null && t !== '') h = Number(t) } catch { /* fine */ }
  return h
}
export const crewEvening = () => {
  let h = new Date().getHours()
  try { const t = localStorage.getItem('tileos-test-hour'); if (t != null && t !== '') h = Number(t) } catch { /* fine */ }
  return h >= crewHour()
}
export const nextWorkDay = (iso: string) => workday(addDays(iso, 1))
/** the day the crew list is for right now */
export const crewDay = () => (crewEvening() ? nextWorkDay(TODAY_ISO) : TODAY_ISO)
/** in progress: the same projects Projects counts there (being installed, not on hold, not a repair) */
export const inProgressJob = (j: Job) => j.stage === 'installation' && !j.hold && j.kind !== 'repair'
/** (Dec 15) put on hold by the crew list (nobody there, for the material, the GC, the site): still on it, so the crew
 *  back is one tap — and it's back on */
export const crewHeld = (j: Job) => !!j.hold?.crew && (j.stage === 'installation' || j.stage === 'punch') && j.kind !== 'repair'
/** the crew list: every project in progress, whatever its calendar says (working today, most likely working tomorrow).
 *  The touch-ups and what's on hold go along in the email, with nothing to fill in; another project can be added */
export const crewsOn = (s: Store, day: string): { jobId: string; crew: string; booked: boolean }[] =>
  Object.values(s.jobs).filter((j) => inProgressJob(j) || crewHeld(j)).map((j) => {
    const bk = s.bookings.filter((b) => b.jobId === j.id && b.label !== 'Return visit')
    const that = bk.find((b) => b.start <= day && b.end >= day)
    const last = [...bk].sort((a, b) => b.start.localeCompare(a.start))[0]
    /* (Dec 8) the crew on the calendar that day; else the crew last sent on the crew list (sent after the installer was
       picked — touch-ups by someone else, say); else the installer picked (not the project's crew from before) */
    const sent = [j.onSite, j.crewPlan].filter((x): x is NonNullable<typeof x> => !!x && !!x.crew && x.day <= day).sort((a, b) => b.day.localeCompare(a.day))[0]
    const lastSent = sent && (!j.crewSetOn || (sent.on || sent.day) >= j.crewSetOn) ? sent.crew : undefined
    const crew = (that?.crew || lastSent || (s.prep[j.id]?.installer !== 'tbd' ? s.prep[j.id]?.installer : undefined) || j.crew || last?.crew || '') as string
    return { jobId: j.id, crew, booked: !!that }
  })
/** how many people a job starts with on the crew list: what was sent for that day already (opened again), else the
 *  last number sent for that job (so only what's different gets changed) — never a made-up number: 0 when it isn't known */
export const crewStart = (s: Store, jobId: string, day: string): number => {
  const j = s.jobs[jobId]
  if (j?.crewPlan?.day === day) return j.crewPlan.workers
  if (j?.onSite?.day === day) return j.onSite.workers
  const last = [j?.onSite, j?.crewPlan].filter((x): x is NonNullable<typeof x> => !!x && x.day < day).sort((a, b) => b.day.localeCompare(a.day))[0]
  return last?.workers ?? 0
}
/** the crew list's lines, as the window and the email start them */
export const crewLines = (s: Store, day: string) => {
  /* (Dec 15) sent already for that day: it opens as it was sent (a project he added, his notes, why nobody's there),
     with any project in progress since then after it */
  const kept = (s.crewDays?.[day]?.rows || s.rules.crewSent?.[day]?.rows || []).filter((r) => s.jobs[r.jobId])
  const was = kept.map((r) => ({ jobId: r.jobId, crew: r.crew as PersonKey, workers: r.workers, note: r.note || '', why: r.why as string | undefined }))
  return [...was, ...crewsOn(s, day).filter((c) => !kept.some((r) => r.jobId === c.jobId)).map((c) => ({ jobId: c.jobId, crew: c.crew as PersonKey, workers: crewStart(s, c.jobId, day), note: '', why: (s.jobs[c.jobId]?.hold?.crew ? holdWhyKey(s.jobs[c.jobId].hold!.reason) : undefined) as string | undefined }))]
}
export const crewsToday = (s: Store) => workingOn(s, TODAY_ISO)
/** in for that day: every project on it has its people — sent the night before, or that morning */
export const crewSentFor = (s: Store, day: string) => { const l = crewsOn(s, day); return l.length > 0 && l.every((c) => { const j = s.jobs[c.jobId]; return j?.onSite?.day === day || j?.crewPlan?.day === day }) }
export const crewSentToday = (s: Store) => crewSentFor(s, TODAY_ISO)
export const crewReportOn = (s: Pick<Store, 'rules'>) => !(s.rules.autoOff || []).includes('crew-morning')
/** "today", "tomorrow", or the day's name (Friday night: "Monday") */
export const crewWhen = (day: string) => (day === TODAY_ISO ? 'today' : day === TOMORROW ? 'tomorrow' : dayLongFull(day).split(',')[0])

export function dailyDue(s: Store, role: Role): DailyItem[] {
  if (role !== 'site' || (s.rules.autoOff || []).includes('daily-update')) return []
  const sent = (jobId: string, iso: string) => (s.diary[jobId] || []).some((d) => d.date === md(iso) || (iso === TODAY_ISO && d.date === NOW))
  /* (Dec 21, Jacob: "If I didn't send, I didn't send. Next.") Only today's. A day that went by without its update is
     over: it isn't on anyone's Today, late or not (it can still be sent for that day from the update's Day) */
  return workingOn(s, TODAY_ISO).filter((b) => !sent(b.jobId, TODAY_ISO)).map((b) => ({ kind: 'daily' as const, jobId: b.jobId, crew: b.crew as PersonKey, workers: b.workers }))
}
/* a project named in what was typed or said (its own small module: the papers dropped on Set up projects use it too) */
export { projectIn }
/** the task's words without the project's name at the front — the project shows next to it anyway */
export function withoutProject(title: string, j: Job): string {
  const esc = (x: string) => x.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '[\\s,.-]+')
  const re = new RegExp(`^\\s*(${[j.name, (j.address || '').split(',')[0]].filter((x) => x.trim().length >= 4).map(esc).join('|')})[\\s,:;.-]*`, 'i')
  const out = title.replace(re, '').trim()
  return out ? out.charAt(0).toUpperCase() + out.slice(1) : title
}

/** a task is mine when it has my name on it — or it's for my login type (or one folded into it) and nobody else
 * on my login has it by name. Two people on one login (the takeoff person and the office reviewer) each see their own.
 * No person (me = null): everything for the login — that's the Everyone list. */
export const isMine = (t: Task, role: Role, me: PersonKey | null = meOf(role)) => {
  if (me && (t.owner === me || t.also?.includes(me))) return true
  if (!t.for.some((r) => r === role || loginOf(r) === role)) return false
  if (!me || !t.owner) return true
  /* it has someone's name on it: it's theirs (and whoever shares it) — not everyone's on a login it's "for". Only a
     name that isn't anyone — a built-in spot nobody took ("Yakov" from the clean start), or someone who's off — leaves
     it to the login */
  const st = useStore.getState()
  return !st.team.some((m) => m.key === t.owner && m.status !== 'off' && !(REAL.cloud && emptySpot(st, m.key)))
}

/* ---------------- when: one word for each section ---------------- */
type Bucket = 'overdue' | 'today' | 'tomorrow' | 'week' | 'later' | 'aside'
const BUCKETS: { key: Bucket; label: string; tone: 'bad' | 'info' | 'neutral'; hint?: string }[] = [
  { key: 'overdue', label: 'Overdue', tone: 'bad' },
  { key: 'today', label: 'Today', tone: 'info' },
  { key: 'tomorrow', label: 'Tomorrow', tone: 'neutral' },
  { key: 'week', label: 'This week', tone: 'neutral' },
  { key: 'later', label: 'Later', tone: 'neutral' },
  { key: 'aside', label: 'Set aside', tone: 'neutral' },
]
const bucketOfIso = (iso?: string): Bucket => (!iso ? 'later' : iso < TODAY ? 'overdue' : iso === TODAY ? 'today' : iso === TOMORROW ? 'tomorrow' : iso <= addDays(TODAY, 6) ? 'week' : 'later')
const isNow = (b: Bucket) => b === 'overdue' || b === 'today'
/** on hold until a day that's come: back on Today, to check in */
export const holdUp = (t: Task) => t.state === 'later' && !!t.hold && !!t.laterUntil && (isoFromLabel(t.laterUntil) || '9999') <= TODAY
export function taskIso(t: Task): string | undefined {
  if (t.state === 'waiting') return isoFromLabel(t.followUp)
  if (t.state === 'later') return isoFromLabel(t.laterUntil)
  return isoFromLabel(t.due)
}
function taskBucket(t: Task): Bucket {
  /* urgent: on today's list whatever day it says, until it's done */
  if (t.urgent && t.state === 'now') return 'today'
  if (/this week/i.test(t.due || '')) return 'week'
  return bucketOfIso(taskIso(t))
}
/** a task's title without the project in it — the project has its own column: "Bring to 222 Acadamy: Tile" is
 *  "Bring Tile", "Call the GC — 222 Acadamy" is "Call the GC" */
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const cleanTitle = (title: string, jobName?: string | Job) => {
  const name = typeof jobName === 'string' ? jobName : jobName?.name
  if (!name) return title
  return title.replace(new RegExp(`^Bring to ${esc(name)}:\\s*`), 'Bring ').replace(new RegExp(`\\s*[—·-]\\s*${esc(name)}$`), '')
}

/* ---------------- one row, the same for everything: what · project · when ----------------
 * Calm on purpose: no lines between columns, no icon on every row, no small print under the title (it's in the task's
 * window) and no button on every row — on a computer the row's one button shows when you point at it; on a phone you
 * tap the row and its window has the button. Red only for what's late or a problem. Everyone's list says whose it is. */
const WhoCol = React.createContext(false)
/** grouped by project: the project is the group's name — the rows don't say it again */
const InJob = React.createContext(false)
/** (Dec 21, 22:33) the most a computer's line shows of a to-do's whole words — longer, its short line */
const LONG_LINE = 44
/** whose list is on the page — yours, or the person the admin picked: what's theirs needs no circle */
const Viewer = React.createContext<PersonKey | null>(null)
/** several people's lists at once: every row has its person's circle */
const Multi = React.createContext(false)
/** several people's lists at once: whose list this line is on (for a row that doesn't say whose it is itself) */
const LineOn = React.createContext<PersonKey[] | null>(null)
/** the Waiting on others list: its third column is who it's with (Alex, the GC) — on every other list it's who does it */
const WaitView = React.createContext(false)
/** (Dec 16) Today as one list: every line the same — its words, whole; under them where and when; then whose circle
 *  when it isn't only the list's own person's, and its one button. Nothing cut off, on a phone or a computer */
const OneLook = React.createContext(false)
/** (Dec 21, Jacob: "the system should know what to be worked on first") Today's first line, as a card on top: Next, and
 *  why it's first */
/** the one button on a row (requests.tsx keeps it, for the On my way / Dropped off pair too) */
const TBTN = ROW_BTN
/** Today's columns on a computer — the same kind of list as Estimates and Projects: one line a thing, straight columns,
 *  a name on top of each: Project · To do · Who · Latest · When · its button. Who only on lists that have it (and from
 *  1024 wide); Latest (new, seen, updated) from 1280 wide — a smaller screen has it in each one's window. Who's watching
 *  is in each one's window, not on the line. The button is the real next step (Called, Ordered, Send, Remind). */
const COLS_MD = 'minmax(0,0.8fr) minmax(0,1.7fr) 6rem 8.25rem'
export const todoList = (_who?: boolean, _inJob?: boolean) => COLS_MD
export const todoListLg = (who?: boolean) => (who ? 'minmax(0,0.75fr) minmax(0,1.7fr) 5.75rem 6rem 8.25rem' : COLS_MD)
export const todoListXl = (who?: boolean) => (who ? 'minmax(0,0.7fr) minmax(0,1.75fr) 5.75rem 8.25rem 6rem 8.25rem' : 'minmax(0,0.7fr) minmax(0,1.75fr) 8.25rem 6rem 8.25rem')
/** the Project column of a line about several projects: one or two → by name; more → how many */
/** (Dec 8) two or more: how many — two names made the line two lines tall ("114 Park Place, 10 Blinky") */
export const projectsWord = (s: Store, ids: (string | undefined)[], names?: string[]) => {
  const u = Array.from(new Set(names || ids.filter((x): x is string => !!x).map((id) => s.jobs[id]?.name || id)))
  return u.length <= 1 ? u.join('') : `${u.length} projects`
}
export const todoColsOf = (who?: boolean) => ({ '--list': todoList(who), '--list-lg': todoListLg(who), '--list-xl': todoListXl(who) }) as React.CSSProperties
export const todoCols = todoColsOf(false)
/** how late something is — "1 day late", "4 days late" (no date to work out) */
/** late: the day it was due, in red ("Nov 23") — calmer than "3 days late", and it says the same */
export const lateBy = (iso?: string) => (iso ? md(iso) : 'Late')

/** whose turn it is: people inside — their circles and first names — or someone outside (Alex, the GC, the store), by
 *  name: a plain circle with their initials */
export type Turn = { keys?: PersonKey[]; name?: string }
/** someone outside, by name — their initials in a plain circle ("The GC" → GC, "Alex" → A) */
export function NameDot({ name, size = 20 }: { name: string; size?: number }) {
  const w = name.replace(/^the\s+/i, '').split(/\s+/).filter(Boolean)
  const ini = /^gc$/i.test(w[0] || '') ? 'GC' : (w.length > 1 && /^[A-Z]/.test(w[1]) ? w[0][0] + w[1][0] : (w[0] || '?')[0]).toUpperCase()
  return <span title={name} className="inline-flex shrink-0 items-center justify-center rounded-full bg-wash-3 font-semibold leading-none text-[#4a5361]" style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * (ini.length > 1 ? 0.36 : 0.42))) }} data-avatar>{ini}</span>
}
/** a name someone typed ("Alex", "Yakov") that is one of the people in the app — their circle, not a plain one */
export function keyNamed(name?: string): PersonKey | undefined {
  const n = (name || '').trim().toLowerCase()
  if (!n) return undefined
  return (Object.keys(PEOPLE) as PersonKey[]).find((k) => k !== 'system' && (PEOPLE[k]?.short?.toLowerCase() === n || PEOPLE[k]?.name?.toLowerCase() === n))
}
/** someone outside — or one of ours, by name */
export const turnNamed = (name?: string): Turn => { const k = keyNamed(name); return k ? { keys: [k] } : { name: name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Someone' } }
/** the GC, by name when the project has one */
export const gcNameOf = (job?: Job) => job?.contacts?.find((c) => /\bgc\b|general contractor|contractor/i.test(c.role || ''))?.name || 'The GC'
/** who a step waits on: what was said when it was set to wait — or read from where it stands ("waiting for Alex to say
 *  yes", "Waiting on the store") */
export function stepWaitOn(on?: string, note?: string): string {
  if (on && on.trim()) return on.trim()
  const n = note || ''
  /* "waiting for Alex to say yes", "Waiting on Infinity" — or the store a delivery comes from ("PO-1041 from Metal Works
     Inc. · coming Tomorrow", "Delivery Nov 24 · Best Tile") */
  const m = n.match(/waiting (?:for|on) (the [a-z]+|[A-Z][a-zA-Z]+)/i) || n.match(/\bfrom ([A-Z][\w&'.-]*(?: [A-Z][\w&'.-]*)*)/) || n.match(/· ([A-Z][\w&'.-]*(?: [A-Z][\w&'.-]*)*)$/)
  return m ? m[1].replace(/\.$/, '') : 'Someone'
}
/** whose turn, in its column: the circle(s) and the name — "You" when it's yours (like Estimates' Whose turn) */
function TurnCell({ turn, viewer, children }: { turn: Turn; viewer: PersonKey; children?: React.ReactNode }) {
  /* "You" is always whoever is looking — on Yakov's list his own lines say Yakov (quiet: it's his list). You first,
     always: the circles in the same order as the names */
  const me = meOf(useStore((x) => x.role))
  const k0 = (turn.keys || []).filter(Boolean)
  const ks = k0.includes(me) ? [me, ...k0.filter((p) => p !== me)] : k0
  /* names only — no circles next to them (saying it twice); two people on one line: "You, Yaakov" */
  const names = ks.length ? ks.map((p) => (p === me ? 'You' : PEOPLE[p]?.short || p)) : []
  return (
    <span className="flex min-w-0 items-center gap-2" {...(ks.length ? { 'data-row-doer': ks.join(',') } : { 'data-row-turn-name': turn.name || '' })} data-row-turn>
      {/* the list's own person's stays quiet; someone else's name stands out */}
      <span className={cn('min-w-0 break-words text-[0.8125rem] leading-tight', ks.length === 1 && ks[0] === viewer ? 'text-muted' : 'font-medium text-ink')} title={ks.length ? namesOf(ks, me, true) : undefined}>{ks.length ? (names.length <= 2 ? names.join(', ') : `${names[0]} +${names.length - 1}`) : turn.name}</span>
      {children}
    </span>
  )
}
/** who's watching: their circles, side by side (more than three: +N) */
function WatchDots({ who, eye, size = 20 }: { who: PersonKey[]; eye?: boolean; size?: number }) {
  if (!who.length) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1" title={`Watching: ${who.map((p) => PEOPLE[p]?.name || p).join(', ')}`} aria-label={`Watching: ${who.map((p) => PEOPLE[p]?.name || p).join(', ')}`} data-row-watch={who.join(',')}>
      {eye && <Eye className="h-3.5 w-3.5 text-faint" />}
      <span className="flex gap-0.5">{who.slice(0, 3).map((p) => <Avatar key={p} who={p} size={size} />)}</span>
      {who.length > 3 && <span className="text-[0.75rem] font-medium tnum text-muted">+{who.length - 3}</span>}
    </span>
  )
}
/** the names on top of Today's columns — the same row as Estimates' and Projects' (tap one to sort by it): To do ·
 *  When · Who · its button. The same widths as the cells on each line, so they line up */
export function TodayHead({ waiting, sort, onSort, boxed, flat }: { /** Waiting on others: Who is who it's with */ waiting?: boolean; /** sorted by a column: tap its name */ sort?: Sort; onSort?: (k: string) => void; /** over a list of boxes: in line with the lines inside them */ boxed?: boolean; /** not grouped by project: a Project column */ flat?: boolean }) {
  const who = React.useContext(WhoCol)
  const h = (k: string, label: string, right?: boolean, kind?: SortCol['kind']) => (onSort ? <SortHead k={k} sort={sort || null} onSort={onSort} right={right} kind={kind}>{label}</SortHead> : label)
  return (
    <div className={cn(HEAD_ROW, 'flex gap-3', boxed ? 'px-[2.0625rem]' : 'px-5', STICKY_HEAD, 'max-md:hidden')} data-list-head data-subrow>
      <span className="min-w-0 flex-1">{h('todo', 'To do')}</span>
      {flat && <span className="w-[11rem] shrink-0" data-head-project>{h('project', 'Project')}</span>}
      <span className="flex w-[7.5rem] shrink-0 justify-end" data-head-when>{h('when', 'When', true, 'date')}</span>
      {who && <span className="flex w-[3.75rem] shrink-0 justify-center" data-head-turn>{h('who', waiting ? 'With' : 'Who')}</span>}
      <span className="w-[7.75rem] shrink-0" aria-hidden data-head-next />
    </div>
  )
}
/** Today sorted by a column — inside each part; the list's own order (and the line for now) when nothing's picked */
const TodaySort = React.createContext<Sort>(null)
export const TODAY_SORT: SortCol[] = [{ k: 'project', label: 'Project' }, { k: 'todo', label: 'To do' }, { k: 'who', label: 'Who' }, { k: 'when', label: 'When', kind: 'date' }]

/** a cell's own button on a computer: tap it to change it right there — the row itself still opens the thing */
const CELL_BTN = '-mx-2 inline-flex max-w-[calc(100%+1rem)] min-w-0 items-center gap-1.5 rounded-md px-2 py-1 transition hover:bg-wash-2 focus-visible:bg-wash-2 focus-visible:outline-none'
const stop = (e: React.SyntheticEvent) => e.stopPropagation()
/** (Dec 9) do these words say that place already ("Send the 114 Park Place deposit invoice" says 114 Park Place) */
/** (Dec 9, 19:44) a line's words without its project's name, when it says it ("Send the 114 Park Place deposit invoice"
 *  → "Send the deposit invoice") — the project has its own column. Nothing when that would leave it broken ("Follow up
 *  on …") */
export function dropPlace(words: string, place: string): string | null {
  const p = place.trim()
  if (p.length < 4) return null
  const re = new RegExp(`\\s*(?:[—·-]\\s*)?(?<![\\w])${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:'s|’s)?(?![\\w])\\s*`, 'i')
  if (!re.test(words)) return null
  let out = words.replace(re, ' ').replace(/\s+/g, ' ').trim().replace(/^[·—-]\s*/, '').replace(/\s*[·—-]$/, '').trim()
  if (!out || out.split(' ').length < 2 || /\b(on|at|for|to|with|from|of|in|by|the|a)\s*(?:[·—-]|$)/i.test(out)) return null
  return out.charAt(0).toUpperCase() + out.slice(1)
}
/** (Dec 9, 22:47) a project's name, short, for a line: "114 Park Place" — never the whole address ("114 Park Place,
 *  Lakewood, NJ 08701, USA") nor QuickBooks' "Client:Job" */
export function shortWhere(name: string): string {
  let n = (name || '').trim()
  if (/^[^:]{2,}:[^:]/.test(n)) { const last = n.split(':').map((x) => x.trim()).filter(Boolean).pop(); if (last && last.length >= 3) n = last }
  const i = n.indexOf(',')
  if (i > 0) {
    const first = n.slice(0, i).trim(), rest = n.slice(i + 1)
    if (first.length >= 4 && (/^\d/.test(first) || /\b(?:[A-Z]{2}|USA|United States|\d{5})\b/.test(rest))) n = first
  }
  return n
}
export function sayIn(words: string, place: string): boolean {
  const n = (t: string) => ` ${t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
  const p = n(place).trim()
  return p.length >= 4 && n(words).includes(` ${p} `)
}
/** the card a line is in — its address on top (a line in it doesn't say it again) and whether it's the card's first
 *  line. A sorted list is one card with no address on top: each line says its own */
const InCard = React.createContext<{ label: string; first: boolean; /** (Dec 7) a person's card: whose card it is (its lines don't show their circle again) */ person?: PersonKey; /** (Dec 8) one thing for a person or a place: its name goes before the words, on the one line — no row of its own */ lead?: string } | null>(null)
/** (Dec 7) Today's own list (computer and phone): each line its words, where, when and who in columns — where under the
 *  words when the list is narrow — and no button on the line (its window has them, beside the list on a computer) */
const BoardLook = React.createContext(false)
/** (Nov 26) a list that isn't grouped by project (sorted by a column; Coming up, Waiting, Done): on a computer each
 *  line's project in a column of its own, one line each — never over its words */
const FlatCols = React.createContext(false)
/** (Dec 28) what's next on Today: the same line, drawn as the card on Cobblestone's green — why it's first, and how the
 *  day is going under it */
const NextLook = React.createContext<{ why: string; foot?: React.ReactNode } | null>(null)
/** a line's button: a white pill with a fine line around it (white is what you press), the same size on every line */
const NEXT_CLS = 'flex shrink-0 items-center justify-end [&_button]:h-8 max-md:[&_button]:h-9 [&_button]:w-full [&_button]:rounded-full [&_button]:border [&_button]:border-line [&_button]:bg-pure [&_button]:px-2 [&_button]:text-[0.8125rem] [&_button]:font-semibold [&_button]:text-ink [&_button]:shadow-none [&_button:hover]:border-[#bdb6aa] [&_button:hover]:bg-pure max-sm:[&_button]:h-8 max-sm:[&_button]:text-[0.8125rem]'
/** a line on Today: a dot when it's new to you · what to do (a small gray line under it: when, seen, updated) · on a
 *  computer when, who (circles) and its next step, each the same width on every line so they line up down the page;
 *  a phone: when and who in the small line, its button at the end. Every button the same size: a soft pill */
/** (Dec 23, 21:38, Jacob: "the urgent, make it a little more visible") Urgent on a line: a small red tag, not only red
 *  words — the same on a phone and a computer */
const URGENT_TAG = <span className="inline-flex h-[1.375rem] items-center rounded-full bg-bad-50 px-2.5 text-[0.75rem] font-semibold leading-none text-bad-700 ring-1 ring-inset ring-bad-200" data-urgent-tag>Urgent</span>
function TodoRow({ when, whenTone, icon, title, long, aboutWho, detail, project, projectId, action: own, onClick: onClick0, done, leaving, owner, also, watch, flag, turn, phoneWhen = true, watchPick, whenPick, whoPick, star, kind, latest, forOthers, remind, rowId }: {
  /** the to-do it is (a to-do's line) */
  rowId?: string
  /** (Dec 21, 22:33) its whole words, when the line shows a short one: a computer has the room (the same words as its
   *  window), a phone keeps the short line */
  long?: string
  /** (Dec 22) no project: who it's about ("Moishe", "Donna Dee") — said where the project would be, instead of General */
  aboutWho?: string
  when?: React.ReactNode; whenTone?: 'bad' | 'warn' | 'strong' | 'quiet' | 'new'; icon?: React.ReactNode; title: React.ReactNode; detail?: React.ReactNode; project?: string
  /** its next step, as a button: Called, Ordered, Send, Remind… (none: the line itself opens it) */
  action?: React.ReactNode; onClick?: () => void; done?: boolean; leaving?: boolean; owner?: PersonKey
  /** the one project it's about (its card's address opens it) */
  projectId?: string
  /** what kind of thing it is — only a problem and a meeting say so, before the words */
  kind?: string
  /** shared — whoever gets to it first: the others who can do it */
  also?: PersonKey[]
  /** a word in red before it — "Problem" */
  flag?: string
  /** who's watching it: their circles after an eye, in the small line under it */
  watch?: PersonKey[]
  /** whose turn it is, when it isn't whoever does it — waiting: the one it waits on (Alex, the GC) */
  turn?: Turn
  /** a computer: When and Who are tapped right on the line to change them */
  watchPick?: WatchPick
  whenPick?: WhenPick
  whoPick?: WhoPick
  /** a phone shows the when too (false: only a computer) */
  phoneWhen?: boolean
  /** its star — the ones that matter to you go on top of your list (only on your own list) */
  star?: StarPick
  /** what's happened with it lately: new to you, not seen yet, seen, updated, how old */
  latest?: Latest | null
  /** the admin looking at someone else's list: the button there is this (Remind them) — not their own next step */
  forOthers?: React.ReactNode
  /** a line with no reminder of its own (the crew list, the daily updates…): on someone else's list, Remind sends them
   *  this — to their phone and their Messages */
  remind?: { what: string; open?: { t: string; [k: string]: any }; jobId?: string }
}) {
  const who = React.useContext(WhoCol)
  const card = React.useContext(InCard)
  const flat = React.useContext(FlatCols)
  const one = React.useContext(OneLook)
  const next = React.useContext(NextLook)
  const board = React.useContext(BoardLook)
  const me = meOf(useStore((x) => x.role))
  /* (Dec 21, 22:33, Jacob: "Check if all done" on the line, "Check if all done and if paid" in its window) a computer:
     the whole words when they fit the line — a phone, the short line */
  const small = useSmall()
  if (long && (next || (one && !small && long.length <= LONG_LINE))) title = long
  const w = when === 'Anytime' ? '' : when
  const whenCls = whenTone === 'bad' ? 'font-medium text-bad-600' : whenTone === 'warn' ? 'font-medium text-warn-700' : whenTone === 'strong' ? 'text-ink-2' : 'text-muted'
  /* whose turn: whoever does it (a line that doesn't say — a meeting, the crew list — is the list's own person's; on
     several lists, whose list it's on), or, waiting, the one it waits on */
  const viewer = React.useContext(Viewer) || me
  const multi = React.useContext(Multi)
  /* (Dec 9) an every-day line on someone else's Today (the crew list, the daily updates…): tapped, Remind them, Urgent
     or Open it — not their own window, as if it were yours */
  const plateX = React.useContext(PlateHere)
  const theirs = viewer !== me && !!remind && !!plateX && !plateX.t && EVERYDAY.has(plateX.kind) && !done
  const onClick = theirs ? () => useStore.getState().open({ t: 'theirline', who: viewer, id: hotId(plateX!), what: remind!.what, kind, when: typeof w === 'string' ? w : undefined, late: whenTone === 'bad', sub: typeof detail === 'string' ? detail : undefined, open: remind!.open, jobId: remind!.jobId }) : onClick0
  /* someone else's list (the admin looking): Remind them where it can — never their own button pressed for them */
  const remindBtn = remind && !forOthers && !done ? <Button size="sm" className={TBTN} onClick={() => remindLine(viewer, remind.what, remind.open, remind.jobId)} data-row-act="remind">Remind</Button> : undefined
  const action = !multi && viewer !== me ? forOthers || remindBtn : own
  const onLists = React.useContext(LineOn)
  const sharers = owner ? [owner, ...(also || []).filter((p) => p !== owner)] : multi && onLists ? onLists : []
  /* Who is who does it — the same as its window says. Only on Waiting on others is it who it's with (Alex, the GC) */
  const waitView = React.useContext(WaitView)
  const waitTurn = waitView ? turn : undefined
  const t0: Turn = waitTurn || { keys: sharers.length ? sharers : [viewer] }
  const turnKeys = t0.keys || []
  const watchers = (watch || []).filter((p) => !sharers.includes(p) && !turnKeys.includes(p))
  /* the line is just the list's own person's (yours, or the one whose list the admin is looking at): no circle — the
     list is theirs. Shared, someone else's, who it waits on: their circles */
  const justYou = !t0.name && turnKeys.length === 1 && turnKeys[0] === viewer && !multi
  const doers = turnKeys.includes(me) ? [me, ...turnKeys.filter((p) => p !== me)] : turnKeys
  const names = turnKeys.length ? namesOf(turnKeys, me, true) : t0.name || ''
  /* a phone: only what changes what you do. Late says Late (how many days: in its window); "Today" on Today says
     nothing; a time stays. Who else has it: only on Waiting, where who it's with is the point */
  const pw = typeof w === 'string' ? (whenTone === 'bad' || /^(\d+ (work )?days? late|was due\b|yesterday$)/i.test(w) ? 'Late' : /^today$/i.test(w) ? '' : w) : w
  const phoneCircles = !!waitView
  const circlesOf = (size: number) => justYou ? null : (
    /* whole circles side by side, never one over another: two at most, a third and more as "+2" */
    <span className="flex shrink-0 items-center gap-0.5" title={names} aria-label={names} data-row-people {...(turnKeys.length ? { 'data-row-doer': turnKeys.join(',') } : { 'data-row-turn-name': t0.name || '' })} data-row-turn>
      {turnKeys.length
        ? <>
            {(doers.length > 2 ? doers.slice(0, 1) : doers).map((p) => <Avatar key={p} who={p} size={size} />)}
            {doers.length > 2 && <span className={cn('inline-flex items-center justify-center rounded-full bg-wash-2 px-1 text-[0.6875rem] font-semibold text-muted tnum', size < 24 ? 'h-[1.125rem] min-w-[1.125rem]' : 'h-6 min-w-6')} data-row-more>+{doers.length - 1}</span>}
          </>
        : t0.name ? <NameDot name={t0.name} /> : null}
    </span>
  )
  const circles = circlesOf(24)
  /* in a card its address is the card's; a line says its own only when it's another (in the Company card: "3 job
     sites"), and on a sorted list, where every line says its own */
  /* (Dec 9) what's for every project (Installer pay) doesn't say "All projects" under it either */
  const company = project === 'Company' || project === 'All projects'
  const where = project || ''
  /* (Nov 27) a list not grouped by project: every line says its project (small, under its words). (Dec 9) Not when its
     words say it already — the fewer words the better */
  /* (Dec 9, 19:44) Today's own list: its project out of its words, into its column — shorter, straight */
  const cutTitle = (board || one) && typeof title === 'string' && !!where && !company ? dropPlace(title, where) : null
  if (cutTitle) title = cutTitle
  const saidAlready = typeof title === 'string' && !!where && sayIn(title, where)
  const ownWhere = !!where && !company && (flat || where !== card?.label) && !saidAlready
  /* the star is yours: on your own list only — not on someone else's you're looking at */
  const ownList = viewer === me && !multi
  /* no tags: the words say what it is. Only a few get a word before them — a problem and something urgent (red: they
     come first), a meeting (its words don't always say it's one) and something for everyone */
  const part = React.useContext(PartOf)
  const problem = flag === 'Problem' || kind === 'Problem'
  /* (Dec 21) an every-day line that's urgent (the crew list, every day): in bold too */
  const urgent = !problem && (flag === 'Urgent' || !!plateX?.hot) && part !== 'urgent'
  const isNew0 = latest?.tone === 'new'
  /* (Dec 2) no icons on the lines at all — no star, no triangle: the words say what it is, and every line starts in the
     same place. Only what's wrong gets a word before it, in red: a problem, or something urgent outside Urgent. A starred
     one is under Starred (its star is on top of its window) */
  /* (Dec 9) no word before it any more ("Problem ·" made lines long and uneven): a problem is a red edge on the line's
     left, and urgent is in bold, wherever it is */
  const red = problem && !done
  /* (Dec 3) urgent: in bold, on top under Urgent */
  const bold = part === 'urgent' || urgent
  /* (Dec 9) one of the three to start with: its number (1, 2, 3) where its check goes once it's done */
  const firstMark = React.useContext(FirstHere)
  const mark = firstMark && !done ? firstMark : null
  /* (Dec 9, 13:23) no number on the line: the three to start with simply come first — its window says why. (13:54) And
     a little that it's the AI's: a small spark at the end of its line */
  const markEl = null
  const dot = isNew0 ? <span className="absolute -left-3 top-[0.6875rem] h-2 w-2 -translate-y-1/2 rounded-full bg-brand-600 max-sm:-left-[0.6875rem]" aria-hidden data-row-dot="new" /> : null
  /* (Dec 9, 13:23) a problem: one small red dot where its day is — no red edge, no word */
  const edge = null
  const probDot = red ? <span className="inline-block h-[0.4375rem] w-[0.4375rem] shrink-0 rounded-full bg-bad-500" role="img" aria-label="Problem" title="Problem" data-row-problem /> : null
  /* on the line only what matters at a glance: new to you, or not seen yet (on someone else's list) */
  const seenOrNew = latest && (latest.tone === 'new' || latest.tone === 'warn') ? latest : null
  const tip = typeof detail === 'string' && detail ? detail : ''
  const whereLine = ownWhere ? (
    projectId && !done
      ? <button type="button" onClick={(e) => { e.stopPropagation(); useStore.getState().open({ t: 'job', id: projectId }) }} className="rounded-sm text-left text-muted hover:text-ink hover:underline" data-row-project-link={projectId}>{where}</button>
      : <span className="text-muted">{where}</span>
  ) : null
  const whenEl = w ? <span className={cn('text-right text-[0.8125rem] tnum', whenCls)} data-todo-when>{w}</span> : null
  /* (Dec 4) a computer: when sits under the words, after where it is ("828 Clyde · Was due Nov 10") — read in one look,
     never far off at the other end of a wide line. A list sorted by a column (Coming up, Waiting, Done) keeps its When
     column, under its name */
  const under = !flat
  /* (Dec 4) …and whose it is, when it isn't only yours: their circle at the end of that same small line */
  const whoUnder = under && !who && !!circles
  const whenUnder = under && w ? (
    whenPick ? (
      <WhenPop pick={whenPick} trigger={
        <button type="button" onClick={stop} className="rounded-sm transition hover:underline focus-visible:underline focus-visible:outline-none" aria-label="When · move it" data-row-when-pick>{whenEl}</button>
      } />
    ) : whenEl
  ) : null
  if (next) {
    const with0 = (turn?.keys || sharers).filter((p) => p !== viewer)[0]
    return <NextCard id={rowId} why={next.why} foot={next.foot} problem={red} leaving={leaving} onClick={onClick} action={action}
      title={typeof title === 'string' ? title.replace(/\b([A-Z]{1,5})-(\d)/g, '$1‑$2') : title}
      where={[where && !company ? shortWhere(where) : aboutWho || '', with0 ? PEOPLE[with0]?.short : turn?.name || ''].filter(Boolean).join(' · ')} />
  }
  if (one) {
    /* (Dec 18, Jacob: "if a task has more than one line, it's over… Installer pay is beautiful. One line.") One line:
       its words (a short line — the whole words are in its window), then, small, what fits after them: its day when
       it says something (late, in red: "Due Dec 14"; a time: "4:00 PM"), whose it is when it isn't yours, its
       project. What doesn't fit is left off whole — never half a word, never a second line */
    /* late: one short red word, Late — the day it was due is in its window */
    const wText0 = typeof w === 'string' ? (/^today$/i.test(w) ? '' : whenTone === 'bad' && /^([A-Z][a-z]{2} \d{1,2}|was due\b.*|\d+ (work )?days? late|yesterday)$/i.test(w) ? 'Late' : w) : w
    /* (Dec 21, 22:33, Jacob: "Certain places it has an address, certain places not") every line says where: its
       project, how many, who it's about, or General. (Dec 22, Jacob: "it says late, today. Do we need this really?")
       on its right only what needs you: Urgent and Late, in red, or a time — "Today" on Today says nothing */
    const hot = urgent && !done
    /* (Dec 23, Jacob: "I don't like the late on the phone… the least words, the better") a phone: no word — a late line
       gets a thin red line at its start; the top of the page says how many once ("3 late"). (Dec 23, 21:35, Jacob: "It
       still says late for whatever reason. I don't need this") a computer the same: the red line, no word. What says
       more than Late (a time, "2 late") stays in its column on a computer */
    /* (Dec 24, Jacob: "all these red lines, I don't like. It's too much for the eye") no mark on a late line either: the
       top of the page says how many once ("23 late"); its window says the day it was due. A late time stays, in gray */
    const lateMark = !hot && !done && whenTone === 'bad'
    const fillWhen = false
    const wText = hot ? 'Urgent' : wText0
    const whereText = ownWhere || (saidAlready && !company) ? shortWhere(where) : aboutWho || 'General'
    /* whose it is, when it isn't only the list's own person's: the one it waits on (the GC, Alex), the one who does it
       (what you gave them), the other one on it — one circle */
    const ot: Turn = turn || { keys: sharers.length ? sharers : [viewer] }
    const others = (ot.keys || []).filter((p) => p !== viewer)
    const face = others.length ? <Avatar who={others[0]} size={18} /> : !ot.keys?.length && ot.name ? <NameDot name={ot.name} size={18} /> : null
    /* its words: one line — a long one, its first sentence until the AI's short line is in; what doesn't fit of it is
       left off at a whole word */
    if (typeof title === 'string') title = oneLineWords(title).replace(/\b([A-Z]{1,5})-(\d)/g, '$1‑$2')
    const META = 'whitespace-nowrap text-[0.8125rem] leading-[1.35rem]'
    /* (Dec 28) a phone: nobody else on it and nothing to say at its end, its words have all the room */
    const bare = !face && !hot && (!wText || (lateMark && wText === 'Late'))
    /* (Dec 21, Jacob: "the addresses… go in and out based on how long the word is… 100% clean, consistent") straight
       columns: the project, its words, when — a computer, its button too. A phone: tap the line, its window has them */
    return (
      <div
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick ? (e) => { if ((e.currentTarget as HTMLElement).contains(e.target as Node)) onClick() } : undefined}
        onKeyDown={onClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onClick() } : undefined}
        title={tip || undefined}
        data-todo
        data-todo-id={rowId}
        data-one-row
        className={cn('group/row relative grid min-h-[3.5rem] grid-cols-[5.75rem_minmax(0,1fr)_1.25rem_auto] items-center gap-x-2 px-3 py-2 transition-colors focus-visible:outline-none sm:min-h-[3.25rem] sm:grid-cols-[10.5rem_minmax(0,1fr)_1.5rem_7.25rem] sm:gap-x-4 sm:px-4', onClick && 'cursor-pointer row-hover', leaving && 'row-out')}
      >
        {/* the hairline between two lines starts where the words do (the first in the list has none) */}
        <span className="pointer-events-none absolute left-3 right-0 top-0 h-px bg-line-2 sm:left-4" aria-hidden data-row-sep />
        <FitLine text={String(whereText || '')} className={cn('text-[0.9375rem] leading-tight', whereText === 'General' && !ownWhere ? 'text-muted' : 'text-ink-2')} data-row-where-words {...(whereText === 'General' && !ownWhere ? { 'data-where-general': '' } : !ownWhere && aboutWho ? { 'data-where-who': '' } : {})} />
        <div className={cn('relative min-w-0', bare && 'max-sm:col-span-3', done && 'pl-8')} data-row-words>
          {done && <span className={cn('absolute left-0 top-1/2 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-ok-600 text-white [&_svg]:h-3 [&_svg]:w-3', leaving && 'check-pop')} aria-label="Done" data-row-done><Check strokeWidth={3.2} /></span>}
          {dot}
          {/* one line: its words, whole — what doesn't fit goes to a second line nobody sees */}
          {/* (Dec 24, Jacob: "nothing should be in two lines… not even based on how long the actual word is") one line:
              the words that fit its real width, whole words, never ending on "for the" */}
          <div className={cn('flex h-[1.35rem] items-center gap-x-2 overflow-hidden text-[0.9375rem] leading-[1.35rem]', done ? 'text-muted' : 'text-ink')} data-row-line data-row-sub>
            {/* (Dec 24, Jacob: "all these red lines, I don't like. It's too much for the eye") a problem: a small red word
                before it — its words stay ink */}
            {red && !done && <span className="shrink-0 self-center text-[0.75rem] font-semibold text-bad-700" aria-hidden data-row-problem-tag>Problem</span>}
            {typeof title === 'string'
              ? <FitLine text={title} className={cn('shrink', done && 'line-through decoration-[#a8a39a] decoration-1', bold && !done && 'font-semibold')} data-row-title {...(red ? { 'data-row-red': 'problem' } : bold && !done ? { 'data-row-red': 'urgent' } : {})} />
              : <span className={cn('min-w-0', done && 'line-through decoration-[#a8a39a] decoration-1', bold && !done && 'font-semibold')} data-row-title {...(red ? { 'data-row-red': 'problem' } : bold && !done ? { 'data-row-red': 'urgent' } : {})}>{title}</span>}
            {red && !done && <span className="sr-only" data-row-problem>Problem</span>}
          </div>
        </div>
        {/* (Dec 25, Jacob: "the people… it goes in and out") whose it is: its own column — every circle straight under
            the one above, whatever the words' length */}
        <span className={cn('inline-flex min-w-0 items-center justify-center', bare && 'max-sm:hidden')} data-row-who-cell>
          {face && <span className="inline-flex shrink-0 items-center" title={others.length ? PEOPLE[others[0]]?.name : ot.name} data-row-who data-row-doer={others[0] || ''} data-row-turn-name={others.length ? undefined : ot.name}>{face}</span>}
        </span>
        {/* when (late, a time); a computer: pointed at, its one button in the same place (the words get the room) */}
        <div className={cn('relative flex min-w-0 items-center justify-end self-stretch', bare && 'max-sm:hidden')} data-row-end>
          <span className={cn(META, 'text-right tnum transition-opacity', lateMark && wText === 'Late' && 'hidden', action && 'sm:group-hover/row:opacity-0 sm:group-focus-within/row:opacity-0', hot ? '' : lateMark ? 'text-muted' : whenTone === 'bad' ? 'font-medium text-bad-600' : whenTone === 'new' ? 'font-medium text-brand-700' : whenTone === 'warn' ? 'font-medium text-warn-700' : 'text-muted')} data-todo-when {...(fillWhen ? { 'data-when-fill': '' } : {})} {...(hot ? { 'data-when-urgent': '' } : {})}>{hot ? URGENT_TAG : wText}</span>
          {action && <div className={cn(NEXT_CLS, 'absolute inset-y-0 right-0 w-[7.25rem] transition-opacity max-sm:hidden sm:opacity-0 sm:group-hover/row:opacity-100 sm:group-focus-within/row:opacity-100 [&_svg]:hidden [&_button]:px-1.5')} onClick={stop} data-todo-next>{action}</div>}
        </div>
      </div>
    )
  }
  if (board) {
    /* (Dec 9, 22:47) Today shows only what you need at a glance: what, where, when. Who does it and who's watching are in
       its window, not on the line (no circles). Only Waiting, where who it's with is the point, keeps them */
    const hideWho = !!card?.person && turnKeys.length === 1 && turnKeys[0] === card.person
    const whoEl = waitView && !hideWho ? circlesOf(24) : null
    /* the day: the same size and place on every line; red only when it's late */
    const bw = w ? <span className={cn('whitespace-nowrap text-[0.8125rem] tnum @2xl:text-[0.875rem]', whenTone === 'bad' ? 'font-medium text-bad-600' : whenTone === 'warn' ? 'font-medium text-warn-700' : 'text-muted')} data-todo-when>{w}</span> : null
    const bwCell = whenPick && w ? <WhenPop pick={whenPick} trigger={<button type="button" onClick={stop} className="-mx-1 rounded-md px-1 transition hover:bg-black/[.04]" aria-label="When · move it" data-row-when-pick>{bw}</button>} /> : bw
    /* (Dec 9, 13:54) a problem that's late: its red day says it — no red dot beside it too */
    const lateRed = !!w && whenTone === 'bad'
    /* "Today" on Today says nothing on a phone */
    const todayWord = typeof w === 'string' && /^today$/i.test(w)
    const latestEl = seenOrNew ? <span title={seenOrNew.tip} className={cn('font-medium', seenOrNew.tone === 'new' ? 'text-brand-700' : 'text-warn-700')} data-row-latest={seenOrNew.tone || ''}>{seenOrNew.text}</span> : null
    /* (Dec 8) someone to talk to about one thing: their name first, in bold ("The store · Order 4 white saddles") */
    const lead = card?.lead
    /* (Dec 9, 22:47) where: the project's short name ("114 Park Place" — never the whole address) */
    const whereText = ownWhere ? shortWhere(where) : ''
    /* (Dec 14, Jacob: "one thing a line — super clean, two lines make the eye work") a phone: one line (where it fits:
       a long one wraps, and its right side goes under it, at the right — never cut). On its right its
       time (or another day: Coming up), else where it is — and a red dot first when it's late or a problem */
    const lateNow = pw === 'Late' || whenTone === 'bad'
    const pwText = typeof pw === 'string' && pw && pw !== 'Late' ? pw : ''
    /* (Dec 23, Jacob: "the least words") a phone: late says no word — a thin red line at the line's start */
    const lateText = ''
    const phoneSays = lateText || pwText || whereText
    /* (Dec 9, 22:50) a reference ("PO-1042", "E-1031") stays in one piece. (Dec 18) One line: a long one, its first
       sentence, and what doesn't fit of it is left off at a whole word */
    if (typeof title === 'string') title = oneLineWords(title).replace(/\b([A-Z]{1,5})-(\d)/g, '$1\u2011$2')
    return (
      <div
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick ? (e) => { if ((e.currentTarget as HTMLElement).contains(e.target as Node)) onClick() } : undefined}
        onKeyDown={onClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onClick() } : undefined}
        title={[tip, latest && !seenOrNew ? latest.text : ''].filter(Boolean).join(' · ') || undefined}
        data-todo
        data-todo-id={rowId}
        data-board-row
        {...(card && !card.first ? { 'data-same-project': '' } : {})}
        /* (Dec 9, 22:50) a phone: two lines on every line, the same height — what (the whole of it, never cut: a long one
           takes another line), then where in gray with the day at its right. (Dec 9, 13:54) A computer (a list wider than
           a phone's): one line, what · where · when in columns, straight down the list */
        className={cn('group/row relative flex min-h-12 content-center items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2.5 transition-colors focus-visible:outline-none max-sm:px-3.5', '@lg:grid @lg:min-h-12 @lg:grid-cols-[minmax(0,57%)_minmax(0,1fr)_auto] @lg:gap-x-2.5 @lg:gap-y-0', LINE_COLS, onClick && 'cursor-pointer row-hover', leaving && 'row-out')}
      >
        {/* (Dec 9, 13:23) the hairline between two lines starts where the words do (the first in a box has none) */}
        <span className="pointer-events-none absolute left-4 right-0 top-0 h-px bg-line-2 max-sm:left-3.5" aria-hidden data-row-sep />
        <div className={cn('relative min-w-0 flex-[0_1_auto] @lg:col-span-1', done && 'pl-8')} data-row-words>
          {done && <span className={cn('absolute left-0 top-px inline-flex h-5 w-5 items-center justify-center rounded-full bg-ok-600 text-white [&_svg]:h-3 [&_svg]:w-3', leaving && 'check-pop')} aria-label="Done" data-row-done><Check strokeWidth={3.2} /></span>}
          {dot}
          {/* (Dec 7) done: a line through it, so it reads as done at a glance */}
          <div className={cn('max-h-[1.3125rem] overflow-hidden break-words text-[0.9375rem] leading-[1.3125rem] @lg:max-h-none @lg:whitespace-nowrap @lg:[mask-image:linear-gradient(90deg,#000_calc(100%-1.75rem),transparent)] @2xl:text-[0.96875rem]', done ? 'text-muted' : 'text-ink')} data-row-line>
            <span className={cn(done && 'line-through decoration-[#a8a39a] decoration-1', bold && !done && 'font-semibold')} data-row-title {...(red ? { 'data-row-red': 'problem' } : bold && !done ? { 'data-row-red': 'urgent' } : {})}>
              {lead && <span className="font-semibold text-ink" data-row-lead>{lead}<span className="font-normal text-faint"> · </span></span>}
              {title}
            </span>
            {/* what's new right after its words */}
            {latestEl && <><span className="text-faint" aria-hidden> · </span>{latestEl}</>}
          </div>
        </div>
        {/* where it is: a phone, under the words; a computer, its own column — straight down every line */}
        <div className="min-w-0 break-words text-[0.8125rem] leading-5 text-muted @max-lg:hidden @lg:overflow-hidden @lg:whitespace-nowrap @lg:[mask-image:linear-gradient(90deg,#000_calc(100%-1rem),transparent)] @2xl:text-[0.9375rem] @2xl:leading-[1.4] @2xl:[mask-image:linear-gradient(90deg,#000_calc(100%-1.5rem),transparent)]" data-row-where data-row-project-cell>{whereText ? <span data-row-where-words>{whereText}</span> : null}</div>
        {/* the day: a phone, at the right of the second line; a computer, its column (a problem's red dot in a little room
            before it, so the days stay in one straight column) */}
        <div className="flex min-w-0 items-center justify-end gap-1.5 @max-lg:hidden @2xl:justify-start" data-todo-when-cell>
          <span className="flex shrink-0 items-center @2xl:w-[0.4375rem]" aria-hidden={red && !lateRed ? undefined : true}>{lateRed ? null : probDot}</span>
          {todayWord ? <span className="hidden @2xl:contents">{bwCell}</span> : bwCell}
          {whoEl && <span className="ml-auto flex shrink-0 items-center" data-row-who>{whoEl}</span>}
        </div>
        {/* a phone: the right of the one line — a red dot (late, a problem), then its time or where; who, on Waiting */}
        {(lateNow || red || phoneSays || whoEl) && (
          <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5 whitespace-nowrap text-[0.8125rem] leading-5 text-muted @lg:hidden" data-row-phone-right>
            {/* a problem that's late: its red "2 late" says it — no dot beside it too */}
            {red && <span className="inline-block h-[0.4375rem] w-[0.4375rem] shrink-0 rounded-full bg-bad-500" role="img" aria-label="Problem" title="Problem" data-row-phone-dot="problem" />}
            {phoneSays && <span className={cn(lateText ? 'font-medium text-bad-600' : pwText && whenTone === 'warn' && 'font-medium text-warn-700')} data-row-phone-says>{phoneSays}</span>}
            {whoEl && <span className="flex shrink-0 items-center" data-row-who>{whoEl}</span>}
          </div>
        )}
      </div>
    )
  }
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      /* a click in a cell's little list (Who, When — it opens over the page) or on its button isn't a click on the line:
         only a click on the line itself opens it */
      onClick={onClick ? (e) => { if ((e.currentTarget as HTMLElement).contains(e.target as Node)) onClick() } : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onClick() } : undefined}
      /* pointing at it says what's happened with it (created, updated) — it isn't on the line */
      title={[tip, latest && !seenOrNew ? latest.text : ''].filter(Boolean).join(' · ') || undefined}
      data-todo
      data-todo-id={rowId}
      {...(card && !card.first ? { 'data-same-project': '' } : {})}
      /* a line between every two, the same as Estimates' and Projects' lists */
      /* one line, the height of an Estimates line (what's happened with it — created, updated — is in its window) */
      className={cn('group/row relative flex min-h-[3rem] items-center gap-3 border-t border-line-2 px-5 py-1 transition-colors focus-visible:outline-none max-sm:gap-2.5 max-sm:px-4 max-sm:py-3', onClick && 'cursor-pointer row-hover', leaving && 'row-out')}
      data-starred={star?.on && ownList ? '' : undefined}
    >
      {edge}
      {/* new to you: a blue dot in the margin, like an unread email — the words stay lined up with the address */}
      <div className={cn('relative min-w-0 flex-1', (done || mark) && 'pl-8')}>
        {/* (Dec 4) done: a solid green check by its first line (it pops in the moment it's done), its words still
            easy to read — no line through them */}
        {done && <span className={cn('absolute left-0 top-px inline-flex h-5 w-5 items-center justify-center rounded-full bg-ok-600 text-white [&_svg]:h-3 [&_svg]:w-3', leaving && 'check-pop')} aria-label="Done" data-row-done><Check strokeWidth={3.2} /></span>}
        {markEl}
        {/* (Dec 3) by its first line, in the margin — never against its words */}
        {dot}
        {/* what to do — whole, never cut off (a long one takes a second line); on a computer who's watching sits at the
            end of the same line (tap the circles to add or take someone off), so the line stays one line */}
        <div className="flex min-w-0 items-center gap-3">
          {/* (Dec 18) one line: a long one, its first sentence — what doesn't fit is left off at a whole word */}
          {red && !done && <span className="shrink-0 text-[0.75rem] font-semibold text-bad-700" aria-hidden data-row-problem-tag>Problem</span>}
          {typeof title === 'string'
            ? <FitLine as="div" text={oneLineWords(title)} className={cn('flex-1 text-[0.9375rem] leading-[1.375rem] max-sm:text-[1rem]', done ? 'text-ink-2' : 'text-ink', bold && !done && 'font-semibold')} data-row-title {...(red ? { 'data-row-red': 'problem' } : bold && !done ? { 'data-row-red': 'urgent' } : {})} />
            : <div className={cn('max-h-[1.375rem] min-w-0 flex-1 overflow-hidden break-words text-[0.9375rem] leading-[1.375rem] max-sm:text-[1rem]', done ? 'text-ink-2' : 'text-ink', bold && !done && 'font-semibold')} data-row-title {...(red ? { 'data-row-red': 'problem' } : bold && !done ? { 'data-row-red': 'urgent' } : {})}>{title}</div>}
          {/* (who's watching: in its window — not on the line) */}
        </div>
        {/* (Nov 27) its project, when the list isn't grouped by it: small and gray under its words, in line with them —
            never a bold line over them (a computer, on a list sorted by a column: its own column) */}
        {(whereLine || whenUnder || whoUnder) && (
          <div className={cn('mt-0.5 min-w-0 break-words text-[0.8125rem] leading-5', flat && 'md:hidden', !whereLine && 'max-md:hidden')} data-row-where>
            {whereLine}
            {whenUnder && <span className="max-md:hidden" onClick={whenPick ? stop : undefined} data-row-when-under>{whereLine && <span className="text-faint" aria-hidden> · </span>}{whenUnder}</span>}
            {whoUnder && (
              <span className="max-md:hidden" onClick={whoPick ? stop : undefined} data-row-who>
                {(whereLine || whenUnder) && <span className="text-faint" aria-hidden> · </span>}
                {whoPick && !waitTurn ? <WhoMenu pick={whoPick} trigger={<button type="button" onClick={stop} className="inline-flex items-center rounded-full align-middle transition hover:opacity-80" aria-label="Who does it · change it" data-row-who-pick>{circlesOf(20)}</button>} /> : <span className="inline-flex align-middle">{circlesOf(20)}</span>}
              </span>
            )}
          </div>
        )}
        {/* the small line under it, only when there's something to see: (a phone) only what changes what you do — its
            time, or that it's late ("Late": how many days is in its window), who it's with on Waiting · what's new —
            "New from Yaakov" (blue), "Not seen yet" (amber). Who else has it, who's watching: in its window */}
        {(seenOrNew || phoneCircles) && (
          <div className={cn('mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] leading-5', !seenOrNew && 'md:hidden', !(pw && phoneWhen) && !seenOrNew && !phoneCircles && 'max-md:hidden')} data-row-meta>

            {seenOrNew && <span title={seenOrNew.tip} className={cn('font-medium', seenOrNew.tone === 'new' ? 'text-brand-700' : 'text-warn-700')} data-row-latest={seenOrNew.tone || ''}>{pw && phoneWhen ? <span className="font-normal text-faint md:hidden" aria-hidden>· </span> : null}{seenOrNew.text}</span>}
            {phoneCircles && <span className="md:hidden">{circles}</span>}
          </div>
        )}
      </div>
      {/* a phone: when, at the right of the one line (Late in red, a time, a day) */}
      {pw && phoneWhen && (pw === 'Late'
        ? <span className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-bad-500 sm:hidden" role="img" aria-label="Late" title="Late" data-todo-when-phone="Late" />
        : <span className={cn('shrink-0 text-[0.875rem] tnum sm:hidden', whenCls)} data-todo-when-phone>{pw}</span>)}
      {/* a list not grouped by project: its project, in its own column (a computer) */}
      {flat && <div className="w-[11rem] shrink-0 break-words text-[0.875rem] leading-snug text-ink-2 max-md:hidden" data-row-project-cell>{where}</div>}
      {/* (Dec 3) your own list has no Who column — a line that isn't only yours (someone else's you gave them, one you
          share) shows their circle before its When */}
      {!who && circles && !under && (
        <div className="flex shrink-0 items-center max-md:hidden" onClick={whoPick ? stop : undefined} data-row-who>
          {whoPick && !waitTurn ? <WhoMenu pick={whoPick} trigger={<button type="button" onClick={stop} className="inline-flex items-center rounded-full p-0.5 transition hover:bg-wash-2" aria-label="Who does it · change it" data-row-who-pick>{circles}</button>} /> : circles}
        </div>
      )}
      {/* a computer, a list sorted by a column: when · who · its next step — the same widths on every line */}
      {!under && <div className="flex w-[7.5rem] shrink-0 items-center justify-end max-md:hidden" onClick={whenPick ? stop : undefined} data-todo-when-cell>
        {whenPick ? (
          <WhenPop pick={whenPick} trigger={
            <button type="button" onClick={stop} className={cn(CELL_BTN, '-mr-2 justify-end', !w && 'text-faint opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100')} aria-label="When · move it" data-row-when-pick>
              {whenEl || <CalendarDays className="h-3.5 w-3.5" />}
            </button>
          } />
        ) : whenEl}
      </div>}
      {who && (
        <div className="flex w-[3.75rem] shrink-0 items-center justify-center max-md:hidden" data-row-who>
          {/* the admin can still give it to someone: a faint person shows when the line is pointed at */}
          {whoPick && !waitTurn ? <WhoMenu pick={whoPick} trigger={<button type="button" onClick={stop} className={cn(CELL_BTN, 'justify-center px-1', justYou && 'opacity-0 focus-visible:opacity-100 group-hover/row:opacity-100')} aria-label="Who does it · change it" data-row-who-pick>{circles || <UserRound className="h-4 w-4 text-faint" />}</button>} /> : circles}
        </div>
      )}
      {/* its next step — a white pill with a fine line around it (white is what you press), the same size on every line (a phone: always there — no mouse to point with — but
          smaller); none: the line opens it (a quiet arrow says so) */}
      <div className={cn(NEXT_CLS, action ? 'w-[7.75rem] max-sm:hidden' : 'w-[7.75rem] max-md:hidden')} onClick={action ? stop : undefined} data-todo-next data-reveal={action && !leaving ? '' : undefined}>
        {action || (onClick ? <ChevronRight className="h-4 w-4 text-faint opacity-0 transition group-hover/row:opacity-100" aria-hidden /> : null)}
      </div>
    </div>
  )
}

/** "4 PM", "10:30 AM" — the hour a thing happens */
const hourLabel = (min: number) => timeLabel(min).replace(/^(\d+) /, '$1:00 ')
function taskTime(t: Task): number | null { return t.at ? parseTime(t.at) : t.repeatAt ? parseTime(t.repeatAt) : null }

/* ---------------- a line's button: the real next step, in its own word ---------------- */
/* read from the to-do's words wherever the verb is (features/nextstep): "…tom order missing tiles" → Ordered */
/** something to order or buy, still to do: Ordered asks how it gets there and the day — then it's followed until it's there */
export const isOrderTask = (t: Pick<Task, 'title' | 'state' | 'coming'>) => (t.state === 'now' || (t.state === 'waiting' && !t.coming)) && isOrder(t.title)
/** (Dec 3) to be ordered: its words say so, or it's under Materials (not something to bring — that has its own) — its
 *  button asks how it comes, then it waits for it */
const orderLike = (t: Task) => t.state === 'now' && !isRequest(t) && (isOrder(t.title) || catOf(t) === 'material')
const orderWord = (t: Task) => (isOrder(t.title) ? doneWordOf(t.title) : 'Ordered')
/** (Dec 3) a crew to book: Booked is its word (it's done) — the booking itself one tap away in its window */
const crewLike = (t: Task) => t.state === 'now' && catOf(t) === 'crew' && !isRequest(t)
/** any other to-do: the word for having done it (Sent, Fixed, Picked up…) — else Done */
export const doneWordOf = (title: string) => doneWord(title)
export const callWordOf = (title: string) => (isCall(title) ? doneWord(title) : 'Called')
/** a step's own button, short enough for the line's button (the whole words in its window) */
const SHORT_ACTION: Record<string, string> = { 'Set the meeting': 'Set meeting', 'Chase or reorder': 'Chase it', 'Send the report': 'Send report', 'Order materials': 'Order', 'Decide the setup': 'Decide', 'Send updates': 'Send updates', 'Enter heights': 'Enter heights', 'Send revised quantities': 'Send', 'Fixed. Check it again': 'Check again', 'The PO came · file it': 'File the PO', 'Print the room sheets': 'Print sheets', 'Enter the high and low': 'Enter heights', 'Report what’s short': 'Report short', 'Open project': 'Open project', 'Start walkthrough': 'Walkthrough', 'Record follow-up': 'Followed up', 'Add the estimate': 'Add estimate', 'Add to next bill': 'Add to bill' }
/** a step's "open…" button that is really its next step, said as one */
const OPEN_AS: Record<string, string> = { 'Open it': 'Chase it', 'Open the first': 'Chase it', 'Open scope': 'Fill in scope' }
/** a step's own button for the line — none when it only opens something (the line itself does that) */
export const lineAction = (l?: string) => (l && OPEN_AS[l] ? OPEN_AS[l] : l && !/^open\b/i.test(l.trim()) ? shortAction(l) : undefined)
export const shortAction = (l: string) => SHORT_ACTION[l] || (l.length <= 13 ? l : l.split(' ')[0])

/** (Dec 4) something done: the green check, its words, where, the time it was done — tap it: its window, the same as
 *  it had on Today (Reopen is there) */
function DidRow({ d }: { d: Did }) {
  const s = useStore()
  return <TodoRow rowId={d.key} done onClick={() => s.open(d.open)} title={d.title} project={d.where} projectId={d.jobId} owner={d.by} when={d.at || ''} whenTone="quiet" />
}
function TaskRow({ t, showOwner, followed, when }: { t: Task; showOwner?: boolean; followed?: boolean; when?: { text: string; tone?: 'bad' | 'warn' | 'strong' | 'quiet' } }) {
  const s = useStore()
  const job = s.jobs[t.jobId]
  const [leaving, setLeaving] = React.useState(false)
  const done = t.state === 'done'
  /* someone else's (the admin's Everyone): it opens — they finish it; you remind them or take it over from there */
  const theirs = t.owner !== meOf(s.role) && !isMine(t, s.role)
  /* a getting-ready step's task opens the step's own window */
  const stepTask = !!t.step && !t.step.startsWith('*:') && !!s.jobs[t.step.split(':')[0]]
  const act = !theirs && !stepTask && !!t.action && t.action.kind !== 'open-job' && t.state === 'now'
  const follow = followDue(t)
  const Ic = TYPE_ICON[t.type] || ListTodo
  const log = t.log || []
  const last = log[log.length - 1]
  const detail0 = t.req && !done ? `${t.req.trip === 'onway' ? 'On the way' : 'Asked'}${t.by ? ` by ${PEOPLE[t.by]?.short || ''}` : ''}${t.owner !== meOf(s.role) ? ` · ${PEOPLE[t.owner]?.short || 'someone'} brings it` : ''}` : t.state === 'waiting' ? waitWords(t) : t.blocks && !done ? `Holds up ${t.blocks.charAt(0).toLowerCase() + t.blocks.slice(1)}` : last?.text || t.where || t.detail
  const detail = followed ? <><Eye className="mr-1 inline h-3.5 w-3.5 align-[-0.125rem] text-brand-600" />{detail0 ? `Watching · ${detail0}` : 'Watching'}</> : detail0
  /* shared — two can do it, whoever gets to it first: the row has both their circles (no names in words) */
  const gcw = isGcWait(t) ? gcState(t) : undefined
  const me0 = meOf(s.role)
  const admin = s.role === 'owner' || s.role === 'pm'
  const team = insidePeople(s).length ? insidePeople(s) : ASSIGNABLE
  /* time to follow up: When says since when (the button says what to do) */
  const fu = t.followUp ? isoFromLabel(t.followUp) : undefined
  const followWhen = fu && fu < TODAY ? { text: lateBy(fu), tone: 'bad' as const } : { text: t.at ? t.at : 'Today', tone: 'warn' as const }
  /* waiting on the GC: the same day its window says (gcWhen) — the day to tell or remind him, red once it's missed */
  const gw = gcw ? gcWhen(t) : undefined
  const w = when || (gw ? { text: gw.text, tone: gw.tone } : undefined) || (t.state === 'waiting' ? (follow ? followWhen : { text: /^tomorrow$/i.test(t.followUp || '') ? 'Tomorrow' : `${t.coming ? 'Coming' : 'Back'} ${t.followUp}`, tone: undefined }) : t.state === 'done' ? { text: t.doneAt ? (t.doneAt === 'Just now' ? 'Today' : t.doneAt) : 'Done', tone: 'quiet' as const } : t.state === 'later' ? (t.hold ? { text: holdWords(t.laterUntil), tone: holdUp(t) ? 'warn' as const : undefined } : { text: `Back ${t.laterUntil}` }) : { text: 'Anytime', tone: 'quiet' as const })
  /* touch-ups: the checklist, how far along — "1 of 4 done" (tap it: the four) */
  const touch = s.punch.filter((p) => p.taskId === t.id)
  const noOne = touch.filter((p) => !p.owner && p.status !== 'verified').length
  /* the touch-ups' next step (pick who · book the return visit · check them) — this to-do's own when it carries all of
     them (the one list on the project): its words and its button say that step */
  const tn0 = touch.length && job && !done ? touchNext(s, job) : null
  const tn = tn0 && tn0.task?.id === t.id ? tn0 : null
  const touchWords = !touch.length ? '' : tn && tn.step !== 'fix' ? tn.what : noOne ? `Pick who does ${noOne === 1 ? 'it' : 'them'} · ${noOne} ${noOne === 1 ? 'touch-up' : 'touch-ups'}` : touchupsWords(touch)
  /* (Dec 18, Jacob: "I don't need this order tab. I need a done tab… It shouldn't be like those stupid steps.") Its
     button: what the app itself does next for it (send the crew list, chase the PO, remind the GC…), waiting → Follow
     up, someone else's → Remind them. Anything someone made: Done — one tap, it's done. Only a real order of tile or
     materials (the AI read it so) is Order: the PO, and making it is doing it */
  /* one tap is one: a quick second tap on the same spot never does it twice */
  const once = React.useRef(false)
  const doneTap = () => { if (once.current) return; once.current = true; setLeaving(true); setTimeout(() => s.completeTask(t.id), 220) }
  const orderAct = t.state === 'now' && t.act === 'order' && handMade(t) && !touch.length && canOrder(s.role)
  const rowAct =
        /* done: nothing to press (its window has Reopen) — so a second tap right after Done can't undo it */
        done ? undefined
        /* someone else's: remind them (pinned for everyone: only the admin reminds its person — for the rest it's to know) */
        : theirs ? (t.state === 'now' && !isRequest(t) && (!t.everyone || admin) ? <Button size="sm" className={TBTN} onClick={() => remindTask(t)} data-row-act="remind">Remind</Button> : undefined)
          /* (Dec 1) its day came to check (did Philip do it · is it fixed): done in one tap — not yet: its window */
          : follow && !t.coming && !isGcWait(t) && (waitKindOf(t) === 'check' || waitKindOf(t) === 'fix') ? <Button size="sm" className={TBTN} onClick={doneTap} data-row-act="checked">Done</Button>
          /* its day came: ordered and on its way → Came in?; waiting on someone → Follow up */
          : follow ? <Button size="sm" className={TBTN} onClick={() => s.open({ t: 'task', id: t.id, follow: true })} data-row-act={t.coming ? 'came' : 'follow'}>{t.coming ? 'Came in?' : isGcWait(t) ? askLabel(t) : 'Follow up'}</Button>
          : stepTask ? undefined
          : act && lineAction(t.action!.label) ? <Button size="sm" className={TBTN} onClick={() => runTaskAction(t)} data-row-act="own">{lineAction(t.action!.label)}</Button>
            : isRequest(t) && t.state === 'now' ? (t.owner === me0 ? <TripButtons t={t} onDone={() => setLeaving(true)} /> : undefined)
            /* a real order (the AI read it so): Order — the PO, for its project; sent, the to-do is done */
            : orderAct ? <Button size="sm" className={TBTN} onClick={() => s.open({ t: 'newpo', jobId: t.jobId && s.jobs[t.jobId] ? t.jobId : undefined, fromTask: t.id })} data-row-act="order">Order</Button>
            : t.state === 'now' && !touch.length ? <Button size="sm" className={TBTN} onClick={doneTap} data-row-act="done">Done</Button>
              /* touch-ups: their next step, right on the line — pick who (the same Who as everywhere), book the return
                 visit (its short window), check them (the list) */
              : touch.length ? (
                tn?.step === 'who' ? <WhoMenu pick={{ people: Array.from(new Set([...CREWS.filter((c) => !isOff(s, 'crew', c)), ...fieldPeople(s, job)])), me: me0, current: undefined, onPick: (k) => setPunchOwner(touch.filter((p) => !p.owner && p.status !== 'verified').map((p) => p.id), k) }} trigger={<Button size="sm" className={TBTN} data-row-act="pick">{tn.short}</Button>} />
                  : tn?.step === 'book' ? <Button size="sm" className={TBTN} onClick={() => s.open({ t: 'assign', jobId: t.jobId, crew: tn.crew, start: tn.iso })} data-row-act="book">{tn.short}</Button>
                    : <Button size="sm" className={TBTN} onClick={() => s.open({ t: 'task', id: t.id })} data-row-act="list">{tn?.step === 'check' ? tn.short : 'Open list'}</Button>
              )
              : undefined
  return (
    <TodoRow
      rowId={t.id}
      kind={tagOfTask(s, t)}
      flag={t.urgent && !done ? 'Urgent' : undefined}
      leaving={leaving}
      done={done || leaving}
      /* every row opens its window — the same window every time; what happens next is its button at the bottom */
      onClick={() => s.open({ t: 'task', id: t.id })}
      icon={t.everyone ? <Megaphone /> : t.repeat ? <Repeat /> : React.createElement(lineIcon(t, tagOfTask(s, t)))}
      title={touch.length ? <TouchWords lead={touchWords} items={touch} /> : waitTitle(t) || cleanTitle(t.short || t.title, job)}
      long={!touch.length && !waitTitle(t) && t.short && t.short !== t.title ? oneLineWords(cleanTitle(t.title, job)) : undefined}
      aboutWho={!job ? (() => { const pl = taskPlace(s, t, t.owner || me0); const n = pl.talk ? talkName(s, pl.talk) : ''; return n && !/^(someone|somebody|they|them|the [a-z]+)$/i.test(n.trim()) ? n : undefined })() : undefined}
      detail={detail}
      owner={t.owner}
      also={done ? undefined : t.also}
      watch={followersOf(t)}
      /* waiting on someone: it's their turn — Alex, the plumber, the client */
      turn={t.state === 'waiting' ? turnNamed(t.waitingOn) : undefined}
      /* a computer: who's watching, its day and (the admin) who does it — tapped right on the row */
      watchPick={!done ? { people: team, me: me0, current: followersOf(t), onToggle: (p) => toggleFollow(t.id, p, true), anyone: !theirs || admin, doers: [t.owner, ...(t.also || [])] } : undefined}
      star={!done ? taskStarPick(s, t, me0) : undefined}
      whenPick={t.state === 'now' && !gcw && (!theirs || admin) ? { value: t.due, onPick: (d) => s.setTaskDue(t.id, d), time: t.at, onTime: (v) => setTaskTime(t.id, v), onClear: t.due || t.at ? () => clearTaskWhen(t.id) : undefined } : t.state === 'waiting' && !gcw && (!theirs || admin) ? { title: 'Follow up on', value: t.followUp, presets: ['Tomorrow', 'Wed', 'Thu', 'Fri', 'Next Mon'], onPick: (d) => setFollowUp(t.id, d) } : undefined}
      /* (Dec 7) the admin, or whoever it's for (hand it on): the same for everyone */
      whoPick={(admin || !theirs) && !done ? { people: team, me: me0, current: t.owner, onPick: (p) => s.reassignTask(t.id, p), also: t.also, onAlso: (p) => toggleAlso(t.id, p, true) } : undefined}
      project={job ? job.name : 'Company'}
      projectId={job ? job.id : undefined}
      when={w.text}
      whenTone={w.tone}
      latest={done ? null : latestOf(t, me0)}
      forOthers={rowAct}
      action={rowAct}
    />
  )
}

const stepWord = (v: StepView) => lineAction(v.action?.label) || (v.state === 'bad' ? 'Fix it' : v.state === 'now' ? 'Start' : undefined)
function StepRowToday({ job, v, when, flag }: { job: Job; v: StepView; showOwner?: boolean; when?: { text: string; tone?: 'bad' | 'warn' | 'strong' | 'quiet' }; flag?: string }) {
  const s = useStore()
  const start = s.prep[job.id]?.targetISO
  const rec = s.stepRecs[job.id]?.[v.key]
  const me = meOf(s.role)
  const admin = s.role === 'owner' || s.role === 'pm'
  const open = v.state !== 'done' && v.state !== 'na'
  const team = insidePeople(s)
  return (
    <TodoRow
      kind={flag === 'Problem' || v.state === 'bad' ? 'Problem' : 'Getting ready'}
      onClick={() => s.open({ t: 'step', jobId: job.id, k: v.key })}
      icon={<ListChecks />}
      title={todoOf(v)}
      detail={[v.state === 'bad' ? 'Problem' : '', v.note, start ? `Checklist step · starts ${md(start)}` : 'Checklist step'].filter(Boolean).join(' · ')}
      owner={v.owner}
      watch={rec?.followers || []}
      /* waiting on someone outside (the store, the installer): it's their turn */
      turn={v.state === 'wait' ? turnNamed(stepWaitOn(rec?.wait?.on, v.note)) : undefined}
      watchPick={open ? { people: team, me, current: rec?.followers || [], onToggle: (p) => toggleStepFollow(job.id, v.key, p), anyone: v.owner === me || admin, doers: v.owner ? [v.owner] : [] } : undefined}
      star={open ? { on: starredBy(rec?.stars, me), toggle: () => toggleStepStar(job.id, v.key) } : undefined}
      whenPick={(v.owner === me || admin) && (v.state === 'now' || v.state === 'bad') ? { value: v.due ? labelFromIso(v.due) : 'Today', onPick: (d) => setStepDue(job.id, v.key, d) } : undefined}
      whoPick={(admin || v.owner === me) && open ? { people: team, me, current: v.owner, onPick: (p) => setStepOwner(job.id, v.key === 'fixes' && v.state === 'now' ? 'heights' : v.key, p) } : undefined}
      project={job.name}
      projectId={job.id}
      when={when?.text ?? 'Anytime'}
      whenTone={when?.tone ?? 'quiet'}
      /* its next step in its own word — a step with none: Start (a problem: Fix it); its window has the rest */
      action={stepWord(v) ? <Button size="sm" className={TBTN} onClick={() => s.open({ t: 'step', jobId: job.id, k: v.key })} data-row-act="step">{stepWord(v)}</Button> : undefined}
      forOthers={v.owner !== meOf(s.role) ? <Button size="sm" className={TBTN} onClick={() => remindStep(job, v)} data-row-act="remind">Remind</Button> : undefined}
    />
  )
}

function DailyRow({ d, showOwner }: { d: DailyItem; showOwner?: boolean }) {
  const s = useStore()
  const job = s.jobs[d.jobId]
  return (
    <TodoRow
      kind="Daily update"
      onClick={() => s.open({ t: 'daily', jobId: d.jobId })}
      icon={<ClipboardList />}
      /* yesterday's not sent: its day is on the right, in red — not twice on one line */
      title={d.missed ? 'Daily update, not sent' : 'Daily update'}
      detail={`${crewWords(d.crew)} · ${job.pct ?? 0}% installed`}
      owner={showOwner ? siteOf(s, job) : undefined}
      project={job.name}
      projectId={job.id}
      when={d.missed ? md(d.missed) : undefined}
      whenTone={d.missed ? 'bad' : undefined}
      action={<Button size="sm" className={TBTN} onClick={() => s.open({ t: 'daily', jobId: d.jobId })}>Send update</Button>}
      remind={{ what: `Send the daily update · ${job.name}`, open: { t: 'daily', jobId: d.jobId }, jobId: d.jobId }}
    />
  )
}

/** a project's plain to-dos, one person's, one row: how many are done (today) of all of them — "2 of 5 done"; tap it:
 *  the checklist (tick them there, open any one) */
function TodosRow({ x, showOwner, overdue }: { x: PlateItem; showOwner?: boolean; overdue?: boolean }) {
  const s = useStore()
  const ts = x.ts || []
  const job = s.jobs[ts[0]?.jobId || '']
  const who = (x.who || ts[0]?.owner) as PersonKey
  const l = todosOf(s, job?.id || '', who)
  const done = l.done.length
  /* (Dec 7) what's folded into this line, in the words they were written in */
  const items = ts.map((t) => t.title.replace(/\.$/, ''))
  const open = () => s.open({ t: 'todos', jobId: job?.id, who })
  const late = overdue ? lateBy(x.iso) : ''
  return (
    <TodoRow
      kind="To do"
      icon={<ListTodo />}
      onClick={open}
      /* one thing — a checklist: how many first, then what they are, lighter, so you read them right here (and how many
         are done, once some are) */
      /* (Dec 8) one short line like every other — "3 to-dos"; what they are when you point at it, and in its window */
      title={x.house ? `${items.length} ${ts.every((t) => catOf(t) === 'see') ? 'things to check' : 'to-dos'}` : <span data-todos-words title={items.join(' · ')}><span className="text-ink" data-todos-count>{items.length} {items.length === 1 ? 'to-do' : 'to-dos'}</span>{done > 0 && <span className="text-faint"> · {done} done</span>}</span>}
      detail={ts.map((t) => t.title).join(' · ')}
      owner={who}
      project={job?.name || 'Company'}
      projectId={job?.id}
      /* like every other line for today: nothing in When unless it's late (another day: its date) */
      when={late || (x.b === 'today' ? undefined : x.iso ? md(x.iso) : 'Anytime')}
      whenTone={late ? 'bad' : 'quiet'}
      action={<Button size="sm" className={TBTN} onClick={open} data-todos-open>Open list</Button>}
      remind={{ what: `${ts.map((t) => t.title.replace(/\.$/, '')).join(' · ')}${job ? ` · ${job.name}` : ''}`, open: { t: 'todos', jobId: job?.id, who }, jobId: job?.id }}
    />
  )
}

/** (Dec 21, Jacob: "these two things, the stall bench, should be combined") two to-dos that are the same work become
 *  one: one line in their own words (the AI writes it when it's on; else both, the words they share once), both their
 *  details and notes, the earlier day. Undo puts them back */
export async function putTogether(keepId: string, otherId: string) {
  const s0 = useStore.getState()
  const a = s0.tasks.find((x) => x.id === keepId)
  const b = s0.tasks.find((x) => x.id === otherId)
  if (!a || !b) return
  /* "Stall bench master" + "Stall bench guest bathroom" → "Stall bench master & guest bathroom" */
  const wa = a.title.trim().replace(/\.$/, '').split(/\s+/)
  const wb = b.title.trim().replace(/\.$/, '').split(/\s+/)
  let n = 0
  while (n < wa.length && n < wb.length && wa[n].toLowerCase() === wb[n].toLowerCase()) n++
  let title = n > 0 && n < wb.length ? `${wa.join(' ')} & ${wb.slice(n).join(' ')}` : `${wa.join(' ')} & ${wb.join(' ').charAt(0).toLowerCase()}${wb.join(' ').slice(1)}`
  const ai = (REAL as any).ai as undefined | ((p: string, pages: Blob[], signal?: AbortSignal, o?: { fast?: boolean }) => Promise<string>)
  if (ai) {
    try {
      const r = await ai(`Two to-dos of a tile installation company are really the same work. Write them as one to-do: one short line, in their own words, at most 60 letters. Answer with the line only.\n1. ${a.title}\n2. ${b.title}`, [], undefined, { fast: true })
      const line = String(r || '').split('\n')[0].trim().replace(/^["“']|["”'.]$/g, '').trim()
      if (line && line.length <= 80) title = line
    } catch { /* both their words */ }
  }
  useStore.getState().commit((s) => {
    const x = s.tasks.find((y) => y.id === keepId)
    const y = s.tasks.find((z) => z.id === otherId)
    if (!x || !y) return
    const was = y.title
    x.title = title
    delete x.short
    delete x.aiv
    if (x.ai) delete x.ai.same
    const bits = Array.from(new Set([x.detail, y.detail].filter((d): d is string => !!d)))
    if (bits.length) x.detail = bits.join(' · ')
    const dayOf = (t: Task) => isoFromLabel(t.due) || '9999'
    if (dayOf(y) < dayOf(x)) x.due = y.due
    if (y.urgent) x.urgent = true
    if (y.followers?.length) x.followers = Array.from(new Set([...(x.followers || []), ...y.followers]))
    if (y.media?.length) x.media = [...(x.media || []), ...y.media]
    ;(x.log ||= []).push(...(y.log || []).filter((l) => isNote(l)), { date: NOW, time: clockNow(), who: meOf(s.role), text: `Merged with “${was}”` })
    s.tasks = s.tasks.filter((z) => z.id !== otherId)
  }, 'Merged', { sub: title })
}
/** (Dec 21) what's on one line for one person: "2 to ask", "2 to check on" (someone else is doing them) */
export const asksWords = (ts: Task[]) => { const n = ts.length; return ts.every((t) => catOf(t) === 'tell') ? `${n} ${n === 1 ? 'question' : 'questions'}` : `${n} ${n === 1 ? 'follow-up' : 'follow-ups'}` }
/** (Dec 21) who a line of things to ask is for, short: "Philip", "Designer", "Baron Builders" */
export function talkName(s: Store, w: TalkTo): string {
  const n = talkWho(s, w).name.replace(/^the\s+/i, '')
  return w.kind === 'person' ? PEOPLE[w.key]?.short || n : n.charAt(0).toUpperCase() + n.slice(1)
}
/** the one message: "Hi Donna, about 4 Blinky:" and each thing to ask, numbered (one thing: on the same line) */
export function asksMessage(s: Store, ts: Task[], w?: TalkTo): string {
  /* "Hi Philip", "Hi Donna" — a company or a role: just "Hi" */
  const name = w ? talkName(s, w) : ''
  const greet = !w ? '' : w.kind === 'person' ? PEOPLE[w.key]?.short || '' : w.kind === 'name' && !/^the\s/i.test(w.name) && !s.suppliers.some((x) => x.name.toLowerCase() === w.name.toLowerCase()) ? w.name.split(' ')[0] : w.kind === 'client' && !/^the client$/i.test(name) ? name.split(' ')[0] : ''
  const jobs = Array.from(new Set(ts.map((t) => t.jobId).filter((j) => !!s.jobs[j])))
  const one = jobs.length <= 1
  const job = one ? s.jobs[jobs[0]] : undefined
  const items = ts.map((t) => {
    const x = (t.ai?.say || cleanTitle(t.title, s.jobs[t.jobId])).trim().replace(/\s+/g, ' ')
    return one || !s.jobs[t.jobId] ? x : `${s.jobs[t.jobId].name}: ${x}`
  })
  const hi = greet ? `Hi ${greet}` : 'Hi'
  const about = job ? `, about ${job.name}:` : ','
  return items.length === 1 ? `${hi}${about} ${items[0]}` : `${hi}${about}\n${items.map((x, i) => `${i + 1}. ${x}`).join('\n')}`
}

/** (Dec 21, Jacob: "a question for the designer… just a quick phone call or a message") what to ask one person, one
 *  line: who, how many — tap it: them all, one message with all of it */
function AsksRow({ x, overdue }: { x: PlateItem; overdue?: boolean }) {
  const s = useStore()
  const ts = x.ts || []
  const who = (x.who || ts[0]?.owner) as PersonKey
  const p = ts[0] ? taskPlace(s, ts[0], who) : undefined
  const name = p?.talk ? talkName(s, p.talk) : 'Someone'
  const open = () => s.open({ t: 'asks', who, ids: ts.map((t) => t.id) })
  const late = overdue ? lateBy(x.iso) : ''
  return (
    <TodoRow
      kind="Ask"
      icon={<MessageCircle />}
      onClick={open}
      title={asksWords(ts)}
      detail={ts.map((t) => t.title).join(' · ')}
      owner={who}
      project={name}
      when={late || (x.b === 'today' ? undefined : x.iso ? md(x.iso) : 'Anytime')}
      whenTone={late ? 'bad' : 'quiet'}
      action={<Button size="sm" className={TBTN} onClick={open} data-asks-open>Open</Button>}
      rowId={x.key}
    />
  )
}

/** the day's daily updates, one row: how many jobs, and how many are late — tap it: every job, each sent from there */
function DailiesRow({ x, showOwner }: { x: PlateItem; showOwner?: boolean }) {
  const s = useStore()
  const ds = x.ds || []
  const jobs = Array.from(new Set(ds.map((d) => d.jobId)))
  /* (Dec 7) each day missed counts (a project missed two days: 2) */
  const missed = ds.filter((d) => d.missed).length
  /* the window lists exactly these jobs — the same number as the row */
  const open = () => s.open({ t: 'dailies', who: x.who, jobs })
  return (
    <TodoRow
      kind="Daily update"
      icon={<ClipboardList />}
      onClick={open}
      title="Daily updates"
      detail={jobs.map((id) => s.jobs[id]?.name).filter(Boolean).join(' · ')}
      owner={showOwner ? x.who : undefined}
      project={projectsWord(s, jobs)}
      projectId={jobs.length === 1 ? jobs[0] : undefined}
      when={missed ? `${missed} late` : undefined}
      whenTone={missed ? 'bad' : undefined}
      action={<Button size="sm" className={TBTN} onClick={open} data-dailies-open>Send updates</Button>}
      remind={{ what: `Send the daily updates · ${jobs.length} ${jobs.length === 1 ? 'project' : 'projects'}`, open: { t: 'dailies', who: x.who, jobs } }}
    />
  )
}
/** the same step on many projects, one row: what it is, how many projects — tap it: every project in one window, the
 *  step done right there on each */
function StepsRow({ x, showOwner }: { x: PlateItem; showOwner?: boolean }) {
  const s = useStore()
  const vs = x.vs || []
  const open = () => s.open({ t: 'stepbatch', k: vs[0]?.v.key, jobs: vs.map((y) => y.job.id) })
  return (
    <TodoRow
      kind="Getting ready"
      icon={<ListChecks />}
      onClick={open}
      title={vs[0] ? todoOf(vs[0].v) : ''}
      detail={vs.map((y) => y.job.name).join(' · ')}
      owner={showOwner ? x.who : undefined}
      /* how many — which ones are in its window */
      project={projectsWord(s, vs.map((y) => y.job.id))}
      projectId={new Set(vs.map((y) => y.job.id)).size === 1 ? vs[0].job.id : undefined}
      when={x.b === 'overdue' && x.iso ? md(x.iso) : undefined}
      whenTone={x.b === 'overdue' ? 'bad' : undefined}
      action={<Button size="sm" className={TBTN} onClick={open}>Open list</Button>}
      remind={{ what: `${vs[0] ? todoOf(vs[0].v) : 'Getting ready'} · ${vs.length} ${vs.length === 1 ? 'project' : 'projects'}`, open: { t: 'stepbatch', k: vs[0]?.v.key, jobs: vs.map((y) => y.job.id) } }}
    />
  )
}
/** what's to be brought to the jobs, one row: how many things, for which job (or how many jobs) — tap it: the whole
 *  pickup list, each one On my way / Dropped off right there */
function TripsRow({ x, showOwner }: { x: PlateItem; showOwner?: boolean }) {
  const s = useStore()
  const ts = x.ts || []
  const jobs = Array.from(new Set(ts.map((t) => t.jobId)))
  const one = jobs.length === 1 ? s.jobs[jobs[0]] : undefined
  const open = () => s.open({ t: 'trips', who: x.who, day: isNow(x.b) ? 'now' : x.b })
  return (
    <TodoRow
      kind="To bring"
      icon={<Truck />}
      onClick={open}
      title={`Bring to the ${jobs.length > 1 ? 'jobs' : 'job'}: ${ts.map((t) => t.req?.what || t.title.replace(/^Bring to [^:]+:\s*/i, '')).join(', ')}`}
      detail={ts.map((t) => t.req?.what || t.title).join(' · ')}
      owner={showOwner ? x.who : undefined}
      project={one ? one.name : projectsWord(s, jobs)}
      projectId={one?.id}
      when={x.b === 'overdue' && x.iso ? md(x.iso) : undefined}
      whenTone={x.b === 'overdue' ? 'bad' : undefined}
      action={<Button size="sm" className={TBTN} onClick={open} data-trips-open>Pickup list</Button>}
      remind={{ what: `Bring to the ${jobs.length > 1 ? 'jobs' : 'job'}: ${ts.map((t) => t.req?.what || t.title.replace(/^Bring to [^:]+:\s*/i, '')).join(', ')}`, open: { t: 'trips', who: x.who, day: isNow(x.b) ? 'now' : x.b }, jobId: one?.id }}
    />
  )
}

/** the admin's: someone on the team is late past the company's line — check in with them (one line a person) */
function CheckinRow({ x }: { x: PlateItem }) {
  const s = useStore()
  const g = x.ci
  if (!g) return null
  const n = g.items.length
  const open = () => s.open({ t: 'checkin', who: g.who })
  return (
    <TodoRow
      kind="Check-in"
      icon={<UserRoundCheck />}
      onClick={open}
      title={`Check in with ${PEOPLE[g.who]?.short || 'them'}`}
      detail={g.items.map((c) => c.title).join(' · ')}
      project={projectsWord(s, [], g.items.map((c) => c.jobName || 'Company'))}
      projectId={(() => { const ids = [...new Set(g.items.map((c) => c.x.t?.jobId || c.x.job?.id || ''))]; return ids.length === 1 && ids[0] ? ids[0] : undefined })()}
      when={`${n} late`}
      whenTone="bad"
      action={<Button size="sm" className={TBTN} onClick={open} data-checkin-open>Check in</Button>}
      remind={{ what: `Check in with ${PEOPLE[g.who]?.short || 'them'}`, open: { t: 'checkin', who: g.who } }}
    />
  )
}

/** (Dec 8) someone else's to-dos — what's in their court — as one line on your Today: how many are on their Today, how
 *  many late. Tap it: their list, to look over (features/review) */
function ReviewRow({ x }: { x: PlateItem }) {
  const s = useStore()
  const who = x.who
  if (!who || !x.rv) return null
  const name = PEOPLE[who]?.short || 'their'
  /* the same count as its window */
  const lines = reviewLines(s, who)
  const late = lines.filter((l) => l.k === 'plate' && l.x.b === 'overdue').length
  /* (Dec 23) what was given to them since you last looked: "3 new", in blue — that's why the line is back */
  const fresh = x.rv.fresh || 0
  return (
    <TodoRow
      rowId={x.key}
      onClick={() => s.open({ t: 'review', who })}
      /* (Dec 21) one line on a phone too: whose (in the project's column), what, how many late */
      title={`Review ${lines.length} ${lines.length === 1 ? 'to-do' : 'to-dos'}`}
      project={name}
      owner={who}
      turn={{ keys: [] }}
      when={fresh ? `${fresh} new` : late ? `${late} late` : undefined}
      whenTone={fresh ? 'new' : 'bad'}
    />
  )
}
/** (Dec 23) "No answer: Measure the master bath" — whose it is (their circle), its project, its time in red; tap it: it */
function NoAnswerRow({ x }: { x: PlateItem }) {
  const s = useStore()
  const a = x.na
  if (!a) return null
  const who = a.people[0] as PersonKey
  return (
    <TodoRow
      rowId={x.key}
      onClick={() => s.open(a.kind === 'event' ? { t: 'event', id: a.id } : { t: 'task', id: a.id })}
      title={`No answer: ${a.title}`}
      project={a.jobId ? s.jobs[a.jobId]?.name : undefined}
      projectId={a.jobId}
      owner={who}
      turn={{ keys: [who] }}
      when={timeLabel(a.start)}
      whenTone="bad"
    />
  )
}
/** (Dec 8) someone's Today, as they see it — what's urgent, then the day (what's late first): the lines of "Review
 *  Yaakov's to-dos" and its count */
export function reviewLines(s: Store, who: PersonKey): Line[] {
  /* (Dec 16) their whole day: Today, then what's next after it (Later) — nothing late left out of a look-over */
  const role = roleOfPerson(s, who)
  return [...partsOf(s, role, who, 'today', 'all').filter((p) => p.key === 'urgent' || p.key === 'today').flatMap((p) => p.lines), ...upNextOf(s, role, who, 'all')]
    .filter((l) => !(l.k === 'plate' && l.x.kind === 'review'))
}

/** the crew list on Today until it's sent — something to do today: send tomorrow's (after 3 in the afternoon), or
 *  today's first thing — one tap */
function CrewRow() {
  const s = useStore()
  const day = crewDay()
  const n = crewsOn(s, day).length
  const go = () => s.open({ t: 'crewreport', day })
  const whose = day === TODAY_ISO ? 'today’s' : day === TOMORROW ? 'tomorrow’s' : `${crewWhen(day)}’s`
  /* its time: the evening (Settings → Automations → Crew list) — (Dec 7) today's, in the morning: it wasn't sent last
     night, in red */
  const at = crewHour(s) * 60
  const missedIt = day === TODAY_ISO
  return (
    <TodoRow
      kind="Crew list"
      onClick={go}
      icon={<HardHat />}
      when={missedIt ? 'Not sent' : hourLabel(at)}
      whenTone={missedIt ? 'bad' : 'strong'}
      /* (Dec 21) short enough for a phone's line: tomorrow's is just "the crew list" (its time says when) */
      title={whose === 'tomorrow’s' ? 'Send the crew list' : `Send ${whose} crew list`}
      rowId="crew"
      detail={`${n} ${n === 1 ? 'project' : 'projects'}. How many people on each`}
      project={n ? projectsWord(s, crewsOn(s, day).map((c) => c.jobId)) : 'Company'}
      action={<Button size="sm" className={TBTN} onClick={go} data-crew-row>Send</Button>}
      remind={{ what: `Send ${whose} crew list`, open: { t: 'crewreport', day } }}
    />
  )
}
/** the admin's rounds on Today: every job site with work going on, until a video has gone out from each */
function RoundsRow() {
  const s = useStore()
  const r = roundsToday(s, meOf(s.role))
  const go = () => s.open({ t: 'rounds' })
  return (
    <TodoRow
      kind="Site visit"
      onClick={go}
      icon={<MapPinned />}
      title="Visit the jobs"
      rowId="rounds"
      detail="Google Maps through all of them, a video from each"
      project={`${r.left + r.done} job ${r.left + r.done === 1 ? 'site' : 'sites'}`}
      when={r.done ? `${r.done} of ${r.left + r.done} done` : 'Anytime'}
      action={<Button size="sm" className={TBTN} onClick={go} data-rounds-row>{r.done ? 'Keep going' : 'Start'}</Button>}
      remind={{ what: 'Visit the jobs', open: { t: 'rounds' } }}
    />
  )
}

function PayRow() {
  const s = useStore()
  const open = payOpen(s)
  if (!open.length) return null
  const off = open.filter((r) => r.state === 'check')
  const total = open.reduce((n, r) => n + r.owe, 0)
  const go = () => s.open({ t: 'payweek' })
  return (
    <TodoRow
      kind="Installer pay"
      onClick={go}
      icon={<HandCoins />}
      /* (Dec 9) its name only — which week, how many, how much: in its window (and when you point at it) */
      title="Installer pay"
      detail={`Week of ${PAY_WEEKS[0].label} · ${off.length ? `${off.length} bill doesn’t match · ` : ''}${open.length} installers · ${fmtMoney(total)} · from the daily updates`}
      project="All projects"
      when="Anytime"
      whenTone="quiet"
      action={<Button size="sm" className={TBTN} onClick={go}>Review</Button>}
      remind={{ what: `Installer pay · week of ${PAY_WEEKS[0].label}`, open: { t: 'payweek' } }}
    />
  )
}

/* Waiting on the GC, under Waiting on others — for the admin every open one on every project, one line each: what (and
 * who has it, and what the GC said last), the project, where it stands: the days left, quiet — red only when something's
 * wrong (the GC wasn't told the same day, a reminder was skipped, the GC missed his day, a week out and not done). Tap
 * one: its window — Remind its person from there. */
function GcRow({ t }: { t: Task }) {
  const s = useStore()
  const job = s.jobs[t.jobId]
  const st = gcState(t)
  const me = meOf(s.role)
  const admin = s.role === 'owner' || s.role === 'pm'
  const team = insidePeople(s).length ? insidePeople(s) : ASSIGNABLE
  return (
    <div data-gc-row={t.id} data-gc-flag={st.flag ? '' : undefined} data-contents>
      <TodoRow
      kind="GC"
        icon={<HardHat />}
        onClick={() => s.open({ t: 'task', id: t.id })}
        title={<>{gcWords(t.title)}{t.said ? <span className="font-normal text-muted"> · GC: “{t.said.text}”</span> : null}</>}
        owner={t.owner}
        watch={followersOf(t)}
        /* it's the GC's turn — by name when the project has one */
        turn={{ name: gcNameOf(job) }}
        star={taskStarPick(s, t, me)}
        watchPick={{ people: team, me, current: followersOf(t), onToggle: (p) => toggleFollow(t.id, p, true), anyone: true, doers: [t.owner, ...(t.also || [])] }}
        whoPick={admin || t.owner === me ? { people: team, me, current: t.owner, onPick: (p) => s.reassignTask(t.id, p) } : undefined}
        detail={gcSoFar(t)}
        project={job?.name || 'Company'}
        projectId={job?.id}
        when={st.text}
        whenTone={st.tone === 'bad' ? 'bad' : st.tone === 'warn' ? 'warn' : 'quiet'}
        /* a phone: when the next reminder goes is for a computer — there it says so only when something's wrong */
        phoneWhen={st.tone === 'bad' || st.tone === 'warn'}
        latest={latestOf(t, me)}
        /* its next step: ask the GC (the message, on WhatsApp) — someone else's: remind them */
        action={t.owner === me ? <Button size="sm" className={TBTN} onClick={() => { openWhatsApp(gcMessage(s, t)); askedGc(t.id) }} data-row-act="gc">{askLabel(t)}</Button> : <Button size="sm" className={TBTN} onClick={() => remindTask(t)} data-row-act="remind">Remind</Button>}
        forOthers={t.owner !== me ? <Button size="sm" className={TBTN} onClick={() => remindTask(t)} data-row-act="remind">Remind</Button> : undefined}
      />
    </div>
  )
}

/** someone else's open steps that one of yours waits for — on the projects you're on: what's relevant to you */
function waitsOnOthers(s: Store, me: PersonKey): PlateItem[] {
  const out: PlateItem[] = []
  Object.values(s.jobs).filter(isGettingReady).forEach((j) => {
    const steps = stepsFor(s, j)
    const before = new Set(steps.filter((v) => v.owner === me && v.state !== 'done' && v.state !== 'na').flatMap((v) => v.after))
    steps.filter((v) => before.has(v.key) && v.owner !== me && (v.state === 'now' || v.state === 'bad')).forEach((v) => {
      const start = s.prep[j.id]?.targetISO
      const lead = start ? (addDays(start, -7) < TODAY ? TODAY : addDays(start, -7)) : undefined
      const iso = v.due || lead || TODAY
      const b: Bucket = v.state === 'bad' && iso > TODAY ? 'today' : bucketOfIso(iso)
      if (isNow(b)) out.push({ key: `s:${j.id}:${v.key}`, b, iso, kind: 'step', job: j, v, who: v.owner })
    })
  })
  return out
}
/* everyone's plate is worked out once for each change of the data — Today asks for it on every screen */
const teamPlateNow = (() => {
  let last: { k: unknown[]; v: PlateItem[] } | null = null
  return (s: Store): PlateItem[] => {
    const k = [...DATA_KEYS.map((d) => (s as any)[d]), TODAY]
    if (last && last.k.every((x, i) => x === k[i])) return last.v
    const v = teamPlate(s)
    last = { k, v }
    return v
  }
})()

/** a note someone wrote — not a line the app wrote when something happened (Created, Reminded, Moved, Done…) */
const APP_DID = /^(Merged with |\d+ (more )?touch-ups? logged|My part’s done|Still waiting|No answer|Being fixed · |Not yet · |Waiting · |Asked · |Followed up · |Reached out · |Followed up|Created|Marked done$|Ordered\b|Bought\b|Reminded |Told |Needed by |No date it’s needed by|Moved to |Checked in with |Done\b|Reopened|Back to needs action|Back on |Handed (from|to) |Waiting on |Not here yet|Pinned to|Unpinned from|Repeats|Set up to repeat|Due |Emailed to |Sent (to|back to) |Asked for |Brought in from|Accepted|Logged as a problem|Set aside|Taken over|Took it over|Followed up$|Shared with|Gave the touch-ups to |Crew list: |Now for |Time: |No set time$|Urgent$|Not urgent|Marked as a problem|Go over on site|On hold until|Meeting set|Been there|No day set|Return visit booked|Dropped off|On the way$|On the job)|(follows it( now)?|stopped following|is watching it( now)?|stopped watching| can do it too| taken off it)$/
export const isNote = (l: { who: string; text: string; note?: boolean }) => !!l.note || (l.who !== 'system' && !APP_DID.test(l.text))

/** the billing person's week: last week's progress, ready to bill (it works like installer pay) */
function BillRow() {
  const s = useStore()
  const rows = billsToMake(s)
  if (!rows.length) return null
  const total = rows.reduce((n, r) => n + billTotal(r), 0)
  const go = () => s.go({ page: 'money', tab: 'progress' })
  return (
    <TodoRow
      kind="Billing"
      onClick={go}
      icon={<Receipt />}
      title={`Progress billing · week of ${LAST_WEEK.label.replace(/ /g, '\u00a0')}`}
      detail={`${rows.length} ${rows.length === 1 ? 'project' : 'projects'} · ${fmtMoney(total)} to bill · from the daily updates`}
      project={projectsWord(s, rows.map((r) => r.jobId))}
      when="Anytime"
      whenTone="quiet"
      action={<Button size="sm" className={TBTN} onClick={go}>Bill</Button>}
      remind={{ what: `Progress billing · week of ${LAST_WEEK.label}` }}
    />
  )
}

function MeetingRow({ e, showOwner }: { e: CalEvent; showOwner?: boolean }) {
  const s = useStore()
  const job = e.jobId ? s.jobs[e.jobId] : undefined
  const open = () => s.open({ t: 'event', id: e.id })
  const me = meOf(s.role)
  const admin = s.role === 'owner' || s.role === 'pm'
  /* its next step: the day of it, until it ends: the way there (its address); after it (or a day ahead): what was
     said or decided — its window, notes on top and Done at the bottom */
  const where = e.where || job?.address || (job?.pin ? mapsWhere(job) : '')
  const d = new Date()
  const over = e.date < TODAY || (e.date === TODAY && d.getHours() * 60 + d.getMinutes() >= e.start + (e.dur || 60))
  const act = e.date === TODAY && !over && where
    ? <Button size="sm" className={TBTN} onClick={() => window.open(!e.where && job ? directionsTo(job) : mapsTo(where), '_blank', 'noopener')} data-row-act="directions">Directions</Button>
    : <Button size="sm" className={TBTN} onClick={() => s.open({ t: 'event', id: e.id, notes: true })} data-row-act="notes">Add notes</Button>
  /* (Dec 16) what waits at its house to go over on site, of the people in it: said on its line — those come right after it */
  const goOver = job ? s.tasks.filter((t) => t.goOver && t.state === 'now' && t.jobId === job.id && (e.people.includes(t.owner) || (t.also || []).some((p) => e.people.includes(p)))).length : 0
  return (
    <TodoRow
      kind={e.kind === 'walkthrough' ? 'Walkthrough' : 'Meeting'}
      onClick={open}
      /* its day and time, right on the line: the calendar and the times — the meeting doesn't open */
      whenPick={admin || e.people.includes(me) || e.by === me ? eventWhen(e) : undefined}
      icon={<CalendarDays />}
      title={e.title}
      detail={[e.kind === 'walkthrough' ? 'Walkthrough' : 'Meeting', rangeLabel(e.start, e.dur), e.with ? `with ${e.with}` : '', showOwner ? e.people.map((p) => PEOPLE[p]?.short).join(', ') : ''].filter(Boolean).join(' · ')}
      project={job?.name || 'Company'}
      projectId={job?.id}
      /* Who: everyone from us who's in it — you and Yakov, not just you */
      owner={e.people[0]}
      also={e.people.slice(1)}
      when={goOver && e.date === TODAY ? `${timeLabel(e.start)} · ${goOver} to go over` : hourLabel(e.start)}
      whenTone="strong"
      action={act}
      forOthers={act}
    />
  )
}

/** an estimate's follow-up with the client while the estimate isn't with the client any more (a new revision is being
 *  priced or reviewed, it was approved, or lost) — nobody follows up on it */
export function staleFollowUp(s: Pick<Store, 'estimates'>, t: Task) {
  const k = t.action?.kind || ''
  if (t.state !== 'waiting' || !k.startsWith('estimate:')) return false
  const e = s.estimates.find((x) => x.id === k.slice(9))
  return !!e && e.status !== 'sent'
}
/** a waiting task whose day has come: follow up */
const followDue = (t: Task) => t.state === 'waiting' && (isoFromLabel(t.followUp) || '9') <= TODAY

/* ================= what's on someone's plate: one list, used for the page and the sidebar count ================= */
export type PlateItem = { /** (Dec 21) the to-dos done at one house, one line: go once, do them all */ house?: boolean; key: string; b: Bucket; iso?: string; time?: number | null; kind: 'task' | 'daily' | 'crew' | 'rounds' | 'pay' | 'bill' | 'meet' | 'step' | 'checkin' | 'dailies' | 'trips' | 'steps' | 'todos' | 'review' | 'asks' | 'noanswer'; t?: Task; /** (Dec 8) someone else's to-dos, one line: how many on their Today, how many late */ rv?: { n: number; late: number; /** (Dec 23) given to them since you last looked over their list (or today) */ fresh?: number }; /** (Dec 23) something of someone else's set for a time, over an hour ago, nobody said if it happened (features/didit) */ na?: Appt; d?: DailyItem; /** one row for many: the day's daily updates */ ds?: DailyItem[]; /** one row for many: what to bring to the jobs */ ts?: Task[]; /** one row for many: the same step on many projects */ vs?: { job: Job; v: StepView }[]; e?: CalEvent; job?: Job; v?: StepView; who?: PersonKey; ci?: { who: PersonKey; items: CheckItem[] }; /** its person starred it — on top, its own line (never folded in with others) */ starred?: boolean; /** (Dec 9) an every-day line someone marked urgent for today: on top, in bold */ hot?: boolean }
const AHEAD = 21
/** everything that's mine: tasks, the daily updates I send, the pay week, my meetings, checklist steps that are my turn */
export function plateOf(s: Store, role: Role, person?: PersonKey | null): PlateItem[] {
  const me = person === undefined ? meOf(role) : person
  const out: PlateItem[] = []
  const last = addDays(TODAY, AHEAD)
  s.events.filter((e) => !e.done && e.date >= TODAY && e.date <= last && (!me || e.people.includes(me))).forEach((e) => out.push({ key: 'e' + e.id, b: bucketOfIso(e.date), iso: e.date, time: e.start, kind: 'meet', e, who: e.people[0] }))
  /* the site manager's crew list, until it's sent: the next work day's, from its time in the evening (or whoever the
     admin picked for it — Settings → Automations). Nothing in the morning: that morning the same list is emailed again by
     itself (the server, at 7 AM) — nobody has anything to do */
  const crewTo = autoWho(s, 'crew-morning')
  if ((crewTo ? me === crewTo : role === 'site') && crewReportOn(s) && crewEvening()) { const day = crewDay(); if (crewsOn(s, day).length && !crewSentFor(s, day)) out.push({ key: 'crew', b: 'today', iso: TODAY, time: crewHour(s) * 60, kind: 'crew', who: me || realOwner(s, meOf('site')), hot: true }) }
  /* (Dec 7) today's crew list wasn't sent last night: it's there in the morning, in red, until it's sent */
  else if ((crewTo ? me === crewTo : role === 'site') && crewReportOn(s) && ![0, 6].includes(new Date(TODAY + 'T12:00:00').getDay()) && crewsOn(s, TODAY).length && !crewSentFor(s, TODAY)) out.push({ key: 'crew', b: 'overdue', iso: TODAY, time: null, kind: 'crew', who: me || realOwner(s, meOf('site')), hot: true })
  /* (Dec 7) the admin: what the site manager didn't send (the daily updates of the days before) — on his Today in red,
     under the site manager, with Remind */
  if ((role === 'owner' || role === 'pm') && me === meOf(role)) {
    const site = s.team.find((m) => m.role === 'site' && m.status !== 'off')?.key as PersonKey | undefined
    const dailyTo = autoWho(s, 'daily-update') || site
    if (dailyTo && dailyTo !== me) {
      const missed = dailyDue(s, 'site').filter((d) => d.missed)
      if (missed.length) out.push({ key: 'dmiss:' + dailyTo, b: 'overdue', iso: missed[0].missed, time: null, kind: 'dailies', ds: missed, who: dailyTo })
    }
  }
  /* the admin's rounds: the job sites with work going on, on a work day, until a video has gone out from each */
  const roundsTo = autoWho(s, 'rounds')
  if ((roundsTo ? me === roundsTo : role === 'owner') && roundsOn(s) && ![0, 6].includes(dow(TODAY)) && !roundsSkipped(s, me || meOf('owner')) && roundsToday(s, me || meOf('owner')).left > 0) out.push({ key: 'rounds', b: 'today', iso: TODAY, time: null, kind: 'rounds', who: me || meOf('owner') })
  /* each project's daily update is its own site manager's — the real person, never the built-in "Yakov" spot */
  const dailyTo = autoWho(s, 'daily-update')
  ;(dailyTo ? (me === dailyTo ? dailyDue(s, 'site') : []) : dailyDue(s, role)).forEach((d) => { const who = dailyTo || siteOf(s, s.jobs[d.jobId]); out.push(d.missed ? { key: `dm${d.jobId}:${d.missed}`, b: 'overdue', iso: d.missed, time: null, kind: 'daily', d, who } : { key: 'd' + d.jobId, b: 'today', iso: TODAY, time: 17 * 60, kind: 'daily', d, who }) })
  /* (whoever's list it is — the same line on the admin's Everyone as on their own phone) */
  const payTo = autoWho(s, 'pay-review')
  if ((payTo ? me === payTo : role === 'owner' || (role === 'pm' && (!me || me === meOf('owner')))) && payDue(s)) out.push({ key: 'pay', b: 'today', iso: TODAY, time: null, kind: 'pay', who: me || meOf('owner') })
  const billTo = autoWho(s, 'billing-day')
  if ((billTo ? me === billTo : role === 'accounting') && billingOn(s) && billsToMake(s).length) out.push({ key: 'bill', b: 'today', iso: TODAY, time: null, kind: 'bill', who: me || meOf('accounting') })
  /* the admin's: who on the team to check in on — late past the company's line: one line a person */
  if (person === undefined && reportOn(s)) checkIns(s).forEach((g) => out.push({ key: 'ci:' + g.who, b: 'today', iso: TODAY, time: null, kind: 'checkin', ci: g, who: meOf(role) }))
  /* (Dec 23, Jacob: "Yaakov was supposed to measure it, and he forgot. If I wouldn't have reminded him, he would have
     forgot") what nobody answered "Did it happen?" for, an hour after: on the admin's Today (and whoever set it), with
     whose it is */
  if (person === undefined) noAnswers(s, me || meOf(role)).forEach((a) => out.push({ key: 'na:' + apptKey(a), b: 'today', iso: TODAY, time: a.start, kind: 'noanswer', na: a, who: me || meOf(role) }))
  /* a step's task whose step already happened (the paperwork came in another way) isn't anyone's to do */
  const doneSteps = new Map<string, Set<string>>()
  const stepDone = (t: Task) => {
    if (!t.step || t.step.startsWith('*:')) return false
    const [jobId, key] = t.step.split(':')
    const j = s.jobs[jobId]
    if (!j) return false
    let set = doneSteps.get(jobId)
    if (!set) { set = new Set(stepsFor(s, j).filter((v) => v.state === 'done' || v.state === 'na').map((v) => v.key)); doneSteps.set(jobId, set) }
    return set.has(key)
  }
  /* (Dec 16) the houses with a meeting of yours today (its first one's time): what waits there to go over comes with it */
  const meetHere = new Map<string, number>()
  s.events.forEach((e) => { if (!e.done && e.date === TODAY && e.jobId && (!me || e.people.includes(me))) meetHere.set(e.jobId, Math.min(meetHere.get(e.jobId) ?? 1e6, e.start)) })
  s.tasks.filter((t) => isMine(t, role, me) && t.state === 'now' && !t.paused && (!t.everyone || !me || t.owner === me) && !stepDone(t)).forEach((t) => {
    /* (Dec 16) go over on site: off Today (aside) — on the day of a meeting there, at the meeting's time, with it */
    if (t.goOver) {
      const at = meetHere.get(t.jobId)
      out.push(at != null ? { key: t.id, b: 'today', iso: TODAY, time: at, kind: 'task', t, who: realOwner(s, t.owner), starred: taskStarred(s, t, me) } : { key: t.id, b: 'aside', time: null, kind: 'task', t, who: realOwner(s, t.owner) })
      return
    }
    /* a hand-off (a takeoff, a review) is yours the moment it lands — it's on Today, with its due date */
    const b0 = taskBucket(t)
    const b = t.action?.kind?.startsWith('estimate:') && (b0 === 'tomorrow' || b0 === 'week' || b0 === 'later') ? 'today' : b0
    /* a login spot nobody took ("Estimator") is never shown as a person — it's whoever has that login */
    out.push({ key: t.id, b, iso: taskIso(t), time: taskTime(t), kind: 'task', t, who: realOwner(s, t.owner), starred: taskStarred(s, t, me) })
  })
  s.tasks.filter((t) => isMine(t, role, me) && t.state === 'later').forEach((t) => out.push({ key: t.id, b: holdUp(t) ? 'today' : 'aside', iso: taskIso(t), kind: 'task', t, who: realOwner(s, t.owner), starred: taskStarred(s, t, me) }))
  /* waiting on someone outside: locked to its follow-up day — that day it's back on the list (late after it) */
  s.tasks.filter((t) => isMine(t, role, me) && t.state === 'waiting' && !staleFollowUp(s, t) && !dupOfStep(s, t)).forEach((t) => {
    /* (Dec 1) the GC's, on a list that isn't its own person's (the admin's, someone watching it): its day is the day
       it's needed by — the reminders to the GC on the way are its person's, not late on everyone else's list */
    const notTheirs = !!me && t.owner !== me && !t.also?.includes(me)
    const iso = isGcWait(t) && notTheirs && t.needBy ? t.needBy : isoFromLabel(t.followUp)
    /* (Dec 3) its day still ahead: in Coming up, on that day, as a follow-up (no day: under No date) — there's no
       separate Waiting list to keep up with */
    if (!iso || iso > TODAY) { out.push({ key: t.id, b: iso ? bucketOfIso(iso) : 'later', iso: iso || undefined, kind: 'task', t, who: realOwner(s, t.owner) }); return }
    /* the same: an untaken login spot is whoever has that job — never a second "Yakov" */
    out.push({ key: t.id, b: bucketOfIso(iso), iso, kind: 'task', t, who: realOwner(s, t.owner), starred: taskStarred(s, t, me) })
  })
  stepTodos(s, me || 'all').forEach(({ job, step: v }) => {
    /* (Dec 1) ignored by this person: off their Today (it's still on the project) */
    if (isIgnored(s, me, stepIgnore(job.id, v.key))) return
    /* a step with no date of its own is due a week before the start (everything left has to be done by then) — no start yet, it's due now */
    const start = s.prep[job.id]?.targetISO
    const lead = start ? (addDays(start, -7) < TODAY ? TODAY : addDays(start, -7)) : undefined
    const iso = v.due || lead || TODAY
    out.push({ key: `s:${job.id}:${v.key}`, b: v.state === 'bad' && (!iso || iso > TODAY) ? 'today' : bucketOfIso(iso), iso, kind: 'step', job, v, who: v.owner, starred: starredBy(s.stepRecs[job.id]?.[v.key]?.stars, me) })
  })
  return sortPlate(out)
}
const sortPlate = (xs: PlateItem[]) => xs.sort((x, y) => (x.iso || '9999').localeCompare(y.iso || '9999') || (x.time ?? 9999) - (y.time ?? 9999))
/** everyone's plate: each inside login's list, one row per thing */
const TEAM_ROLES: Role[] = ['owner', 'site', 'office', 'takeoff', 'estimator', 'materials', 'accounting']
function teamPlate(s: Store): PlateItem[] {
  const seen = new Map<string, PlateItem>()
  TEAM_ROLES.forEach((r) => plateOf(s, r, null).forEach((x) => { if (!seen.has(x.key)) seen.set(x.key, x) }))
  s.events.filter((e) => !e.done && e.date >= TODAY && e.date <= addDays(TODAY, AHEAD)).forEach((e) => { if (!seen.has('e' + e.id)) seen.set('e' + e.id, { key: 'e' + e.id, b: bucketOfIso(e.date), iso: e.date, time: e.start, kind: 'meet', e, who: e.people[0] }) })
  return sortPlate(Array.from(seen.values()))
}
/* The same kind of thing many times is one line — tap it and its window has them all, each done right there:
 *   the daily updates (one line: "Daily updates · 6 jobs"), the same step on many projects ("Pick the installer and
 *   send his PO · 3 projects"), and what's to be brought to the jobs (one trip, every pickup in it).
 * Anything else is its own line, with its project. */
const BUCKET_ORDER: Bucket[] = ['overdue', 'today', 'tomorrow', 'week', 'later', 'aside']
export function collapse(items: PlateItem[], /** a step that stays its own line (Today: one to go do, or to ask someone) */ keep?: (x: PlateItem) => boolean): PlateItem[] {
  const out: PlateItem[] = []
  const touchIds = new Set(useStore.getState().punch.map((p) => p.taskId).filter(Boolean) as string[])
  const dailies = new Map<string, PlateItem[]>()
  const trips = new Map<string, PlateItem[]>()
  const steps = new Map<string, PlateItem[]>()
  const houses = new Map<string, PlateItem[]>()
  const asks = new Map<string, PlateItem[]>()
  const add = (m: Map<string, PlateItem[]>, k: string, x: PlateItem) => m.set(k, [...(m.get(k) || []), x])
  /* (Dec 21) done at the house itself: a touch-up, a height to check, the tile to count */
  const st0 = useStore.getState()
  const atHouse = (x: PlateItem) => !!x.t && !!x.t.jobId && !!st0.jobs[x.t.jobId] && taskPlace(st0, x.t, (x.who || x.t.owner) as PersonKey).part === 'go'
  /* a project's list of touch-ups is one line; a to-do about them said in words, same person, goes inside it */
  const touchLines = new Set(items.filter((x) => x.kind === 'task' && x.t && x.t.state === 'now' && touchIds.has(x.t.id)).map((x) => `${x.who || x.t!.owner}|${x.t!.jobId}`))
  items.forEach((x) => {
    if (x.kind === 'task' && x.t && x.t.state === 'now' && !x.starred && !touchIds.has(x.t.id) && TOUCH_WORDS.test(x.t.title) && touchLines.has(`${x.who || x.t.owner}|${x.t.jobId}`)) return
    /* starred: its own line — it goes on top */
    if (x.starred) return out.push(x)
    /* every daily update on this list together — yesterday's not sent too */
    if (x.kind === 'daily') return add(dailies, '', x)
    /* what's to be brought — today's (and late) together; a day ahead stays with that day */
    if (x.kind === 'task' && x.t && isRequest(x.t) && x.t.state === 'now' && !x.t.urgent) return add(trips, `${x.who || x.t.owner}|${isNow(x.b) ? 'now' : x.b}`, x)
    /* the same step on many projects — a problem stays its own line */
    if (x.kind === 'step' && x.v && x.job && x.v.state !== 'bad' && !keep?.(x)) return add(steps, `${x.who || x.v.owner}|${x.v.key}|${isNow(x.b) ? 'now' : x.b}`, x)
    /* (Dec 21, Jacob: "things that I just need to go down to the job and get done… check the height here and check if
       we have enough tile here") what's done at one house, the same person's: one line — go once, do them all */
    if (x.kind === 'task' && x.t && x.t.state === 'now' && !x.t.urgent && !x.t.goOver && !x.t.everyone && atHouse(x)) return add(houses, `${x.who || x.t.owner}|${x.t.jobId}|${isNow(x.b) ? 'now' : x.b}`, x)
    /* (Dec 21, Jacob: "a question for the designer… just a quick phone call or a message") what to ask or check on with
       one person, the same person's: one line — one call, or one message with all of it. A role ("the designer"): one
       project's (two projects can have two designers) */
    if (x.kind === 'task' && x.t && x.t.state === 'now' && !x.t.urgent && !x.t.everyone && !isGcWait(x.t)) {
      const p = taskPlace(st0, x.t, (x.who || x.t.owner) as PersonKey)
      if (p.part === 'talk' && p.talk && !(p.talk.kind === 'name' && /^someone$/i.test(p.talk.name))) return add(asks, `${x.who || x.t.owner}|${p.key}${p.talk.kind === 'name' && /^the\s/i.test(p.talk.name) ? `|${x.t.jobId}` : ''}|${isNow(x.b) ? 'now' : x.b}`, x)
    }
    /* plain to-dos: each its own line — the project's band keeps them together, and every to-do opens the same window
       (who, when, status, who's watching, notes); folded into one "5 to-dos" line they opened a different one */
    out.push(x)
  })
  const first = (xs: PlateItem[]) => xs.reduce((a, x) => (BUCKET_ORDER.indexOf(x.b) < BUCKET_ORDER.indexOf(a.b) || (x.b === a.b && (x.iso || '9') < (a.iso || '9')) ? x : a))
  dailies.forEach((xs) => {
    if (xs.length < 2) return out.push(...xs)
    const f = first(xs)
    out.push({ key: 'dailies', b: f.b, iso: f.iso, time: 17 * 60, kind: 'dailies', who: f.who, ds: xs.map((x) => x.d!) })
  })
  trips.forEach((xs, k) => {
    if (xs.length < 2) return out.push(...xs)
    const f = first(xs)
    out.push({ key: 'trips:' + k, b: f.b, iso: f.iso, time: null, kind: 'trips', who: f.who, ts: xs.map((x) => x.t!) })
  })
  steps.forEach((xs, k) => {
    if (xs.length < 2) return out.push(...xs)
    const f = first(xs)
    out.push({ key: 'steps:' + k, b: f.b, iso: f.iso, time: null, kind: 'steps', who: f.who, vs: xs.map((x) => ({ job: x.job!, v: x.v! })) })
  })
  houses.forEach((xs, k) => {
    if (xs.length < 2) return out.push(...xs)
    const f = first(xs)
    out.push({ key: 'house:' + k, b: f.b, iso: f.iso, time: null, kind: 'todos', who: f.who, ts: xs.map((x) => x.t!), house: true })
  })
  asks.forEach((xs, k) => {
    if (xs.length < 2) return out.push(...xs)
    const f = first(xs)
    out.push({ key: 'asks:' + k, b: f.b, iso: f.iso, time: null, kind: 'asks', who: f.who, ts: xs.map((x) => x.t!) })
  })
  return sortPlate(out)
}

/** a touch-ups line: how far along first ("5 to fix"), then each one with its number (the same order and numbers as in
 *  its window) — what's still to fix (all fixed: what's to check), four of them and how many more — so it reads as a
 *  list, not one long sentence. Each one stays whole (it goes on to the next line as one). A phone: how far along only
 *  (the line's too narrow for a list — Open list has them) */
function TouchWords({ lead, items }: { lead: string; items: { id: string; text: string; status: string }[] }) {
  const small = useSmall()
  /* (a line that says its next step first — "Check the touch-ups · 4 to fix" — has room for two) */
  /* the count only — each one, numbered, is in its window */
  const shown = small ? 0 : 0
  const open = items.filter((p) => p.status === 'open')
  const list = open.length ? open : items.filter((p) => p.status === 'verify')
  /* the numbered ones in their own column after "5 to fix": a second line starts under the first one, not under the
     count */
  return (
    <span className="flex min-w-0 items-baseline gap-x-3" data-touch-words>
      {/* (Dec 1) its words wrap to a second line when long — never run under the red dot at the end of the line */}
      <span className="min-w-0 break-words font-medium text-ink" data-touch-lead>{lead}</span>
      {shown > 0 && list.length > 0 && (
        <span className="flex min-w-0 flex-wrap items-baseline gap-x-3.5 gap-y-0.5">
          {list.slice(0, shown).map((p, i) => (
            <span key={p.id} className="inline-flex min-w-0 max-w-full items-baseline gap-1.5 text-muted" data-touch-item>
              <span className="inline-flex h-[1.0625rem] min-w-[1.0625rem] shrink-0 -translate-y-px items-center justify-center self-center rounded-full bg-wash-2 px-1 text-[0.6875rem] font-semibold leading-none tnum text-ink-2" aria-hidden>{i + 1}</span>
              <span className="min-w-0 break-words">{p.text.replace(/\.$/, '')}</span>
            </span>
          ))}
          {list.length > shown && <span className="whitespace-nowrap text-faint" data-touch-more>+{list.length - shown} more</span>}
        </span>
      )}
    </span>
  )
}

/* ================= a person's lists — one place decides what's on each ================= */
/* The page, its five numbers, the number on Today in the menu and the admin's Everyone all come from here: what's
 * counted is what's shown, and someone's list on the admin's Everyone is the list on their own phone. */
export type View = 'today' | 'coming' | 'tomorrow' | 'later' | 'waiting' | 'done'
type Tone = 'bad' | 'info' | 'warn' | 'neutral'
/** one line: something on the plate, a task shown its own way (for everyone, back tomorrow, waiting, done), the GC's,
 *  or a step waiting on someone outside */
export type Line =
  | { k: 'plate'; key: string; x: PlateItem }
  | { k: 'task'; key: string; t: Task; as: 'pinned' | 'back' | 'waiting' | 'done' | 'watch' }
  | { k: 'gc'; key: string; t: Task }
  | { k: 'wait'; key: string; job: Job; v: StepView }
  /** (Dec 4) something done — a to-do, a step, the day's updates… (Done, and Done today at the end of Today) */
  | { k: 'did'; key: string; d: Did }
/** a part of a list, with its name — Overdue, Today, For everyone… (a day's part has its day: the now line goes in it) */
export type Part = { key: string; label: string; tone: Tone; lines: Line[]; day?: string; lateLink?: boolean; /** several people's lists as one: whose list(s) each line is on, by its key */ on?: Record<string, PersonKey[]> }
export const countOf = (parts: Part[]) => parts.reduce((n, p) => n + p.lines.length, 0)
const jobOfItem = (x: PlateItem) => x.t?.jobId || x.d?.jobId || x.job?.id || x.e?.jobId || x.ds?.[0]?.jobId || x.vs?.[0]?.job.id || x.ts?.[0]?.jobId || x.na?.jobId
const asLine = (x: PlateItem): Line => ({ k: 'plate', key: x.key, x })
/** a line's project, words, person and day — what Today sorts by */
/** a line's Project words — the same as the line shows ("2 job sites", "All projects", "114 Park Place") */
function plateWhere(s: Store, x: PlateItem): string {
  const me = meOf(s.role)
  switch (x.kind) {
    case 'rounds': { const r = roundsToday(s, me); const n = r.left + r.done; return `${n} job ${n === 1 ? 'site' : 'sites'}` }
    case 'pay': return 'All projects'
    case 'bill': return projectsWord(s, billsToMake(s).map((r) => r.jobId))
    case 'checkin': return projectsWord(s, [], (x.ci?.items || []).map((c) => c.jobName || 'Company'))
    case 'review': return ''
    case 'crew': { const c = crewsOn(s, crewDay()); return c.length ? projectsWord(s, c.map((y) => y.jobId)) : 'Company' }
    case 'dailies': return projectsWord(s, (x.ds || []).map((d) => d.jobId))
    case 'trips': return projectsWord(s, (x.ts || []).map((t) => t.jobId))
    case 'steps': return projectsWord(s, (x.vs || []).map((y) => y.job.id))
    default: { const id = jobOfItem(x); return (id && s.jobs[id]?.name) || 'Company' }
  }
}
function sortLines(s: Store, lines: Line[], sort: Sort): Line[] {
  const proj = (l: Line) => (l.k === 'did' ? l.d.where : l.k === 'wait' ? l.job.name : l.k === 'plate' ? plateWhere(s, l.x) : s.jobs[l.t.jobId]?.name || 'Company')
  const words = (l: Line) => (l.k === 'did' ? l.d.title : l.k === 'wait' ? todoOf(l.v) : l.k === 'plate' ? l.x.t?.title || (l.x.v ? todoOf(l.x.v) : '') || l.x.e?.title || l.x.vs?.[0] && todoOf(l.x.vs[0].v) || l.x.kind : l.t.title)
  const whoOf = (l: Line) => { const k = l.k === 'did' ? l.d.by : l.k === 'wait' ? l.v.owner : l.k === 'plate' ? l.x.t?.owner || l.x.v?.owner || l.x.who : l.t.owner; return k ? PEOPLE[k]?.short : undefined }
  const day = (l: Line) => {
    if (l.k === 'did') return l.d.day ? `${l.d.day} ${String(Math.max(0, l.d.min)).padStart(4, '0')}` : undefined
    if (l.k === 'wait') return l.v.due
    if (l.k === 'plate') return l.x.iso ? `${l.x.iso}${l.x.time != null ? ' ' + String(l.x.time).padStart(4, '0') : ''}` : undefined
    return isoFromLabel(l.t.due || l.t.followUp || '') || undefined
  }
  return sortRows(lines, sort, { project: proj, todo: words, who: whoOf, when: day })
}
/** a task with no day on it — on Today, under "No day set", so nothing gets lost */
const undatedTask = (x: PlateItem) => x.kind === 'task' && !!x.t && x.t.state === 'now' && !x.t.goOver && !isNow(x.b) && !taskIso(x.t) && !/this week/i.test(x.t.due || '')
const dayHead = (iso: string) => (iso === TODAY ? 'Today' : iso === TOMORROW ? 'Tomorrow' : dayShort(iso))
const doneDay = (t: Task) => t.doneOn || (t.doneAt === 'Just now' || t.doneAt === 'Today' ? TODAY : isoFromLabel(t.doneAt) || '')

/** the parts made from what's on a plate: today's (for everyone, urgent, overdue, the day, no day set), tomorrow's,
 *  later's (this week, day by day, no date, set aside) */
function plateParts(plate: PlateItem[], view: View, extra: { pinned?: Task[]; back?: Task[]; watch?: Task[] } = {}): Part[] {
  const out: Part[] = []
  const add = (key: string, label: string, tone: Tone, lines: Line[], more?: Partial<Part>) => { if (lines.length) out.push({ key, label, tone, lines, ...more }) }
  if (view === 'today') {
    const now = plate.filter((x) => isNow(x.b))
    const urgent = now.filter((x) => (!!x.t?.urgent && x.t.state === 'now') || !!x.hot)
    const rest = now.filter((x) => !urgent.includes(x))
    const day = rest.filter((x) => x.b !== 'overdue')
    /* (Dec 3) the same words as the ··· menu item that puts it there */
    add('pinned', 'On everyone’s Today', 'warn', (extra.pinned || []).map((t): Line => ({ k: 'task', key: 'p:' + t.id, t, as: 'pinned' })))
    add('urgent', 'Urgent', 'bad', urgent.map(asLine))
    /* one list for the day: what's late first (each says how late, in red), then the crew list (until it's sent), then
       what's set for a time, then any time — no separate box for what's late. (Dec 3) What has no day is in it too (it
       can be done any day — it isn't lost under a box of its own), and what you gave someone or watch that's due today
       or late and isn't done (in their card, under Talk to — with Remind) */
    const late = rest.filter((x) => x.b === 'overdue')
    const watch = (extra.watch || []).map((t): Line => ({ k: 'task', key: 'w:' + t.id, t, as: 'watch' }))
    add('today', 'Today', 'info', [...[...late, ...day.filter((x) => x.kind === 'crew'), ...day.filter((x) => x.kind !== 'crew'), ...plate.filter(undatedTask)].map(asLine), ...watch], { day: TODAY, lateLink: late.length > 0 })
  } else if (view === 'tomorrow') {
    add('back', 'Back to you tomorrow', 'neutral', (extra.back || []).map((t): Line => ({ k: 'task', key: 'b:' + t.id, t, as: 'back' })))
    add('tomorrow', 'Tomorrow', 'info', plate.filter((x) => x.b === 'tomorrow').map(asLine), { day: TOMORROW })
  } else if (view === 'later') {
    const later = plate.filter((x) => (x.b === 'week' || x.b === 'later' || x.b === 'aside') && !undatedTask(x))
    /* due "this week" with no day of its own: its own part on top — not under a day it isn't on */
    const anyDay = later.filter((x) => x.b === 'week' && !!x.iso && x.iso <= TOMORROW)
    const dated = later.filter((x) => x.b !== 'aside' && !!x.iso && !anyDay.includes(x))
    add('week', 'This week', 'info', anyDay.map(asLine))
    Array.from(new Set(dated.map((x) => x.iso!))).sort().forEach((d) => add(d, dayHead(d), 'info', dated.filter((x) => x.iso === d).map(asLine), { day: d }))
    add('nodate', 'No date', 'neutral', later.filter((x) => x.b !== 'aside' && !x.iso).map(asLine))
    /* (Dec 16) what waits on its house to go over on site — each says its house */
    add('onsite', 'Go over on site', 'neutral', later.filter((x) => x.b === 'aside' && !!x.t?.goOver).map(asLine))
    add('aside', 'Set aside', 'neutral', later.filter((x) => x.b === 'aside' && !x.t?.goOver).map(asLine))
  }
  return out
}

/* worked out once for each change of the data (and of the day, the login, 3 in the afternoon) — Today, the menu's
   number and Everyone ask on every screen */
function perData<A extends unknown[], T>(f: (s: Store, ...a: A) => T): (s: Store, ...a: A) => T {
  let snap: unknown[] = []
  const cache = new Map<string, T>()
  return (s: Store, ...a: A): T => {
    const k = [...DATA_KEYS.map((d) => (s as any)[d]), TODAY, s.role, meOf(s.role), crewEvening()]
    if (k.length !== snap.length || k.some((x, i) => x !== snap[i])) { snap = k; cache.clear() }
    const id = JSON.stringify(a)
    if (!cache.has(id)) cache.set(id, f(s, ...a))
    return cache.get(id)!
  }
}
const plateNow = perData((s: Store, role: Role, person: PersonKey | null) => plateOf(s, role, person ?? undefined))

/** "Alex to accept PO-1047" is the same thing as the project's own step "Did the installer say yes?" — while that step
 *  is open, the step is the one line (its window has his PO, "Called him — waiting" and "He said yes") */
export const dupOfStep = (s: Store, t: Task): boolean => {
  if (!(t.action?.kind || '').startsWith('ipo:') || t.state === 'done') return false
  const j = s.jobs[t.jobId]
  if (!j || !isGettingReady(j)) return false
  const v = stepsFor(s, j).find((x) => x.key === 'confirmed')
  return !!v && v.state !== 'done' && v.state !== 'na'
}
/** a getting-ready step's task is the step: its star is the step's (its window is the step's window) */
const stepOfTask = (s: Store, t: Task): { jobId: string; key: string } | null => {
  if (!t.step || t.step.startsWith('*:')) return null
  const [jobId, key] = t.step.split(':')
  return s.jobs[jobId] && key ? { jobId, key } : null
}
export const taskStarred = (s: Store, t: Task, me: PersonKey | null | undefined) => {
  const st = stepOfTask(s, t)
  return st ? starredBy(s.stepRecs[st.jobId]?.[st.key]?.stars, me) : starredBy(t.stars, me)
}
export const taskStarPick = (s: Store, t: Task, me: PersonKey): StarPick => {
  const st = stepOfTask(s, t)
  return { on: taskStarred(s, t, me), toggle: () => (st ? toggleStepStar(st.jobId, st.key) : toggleTaskStar(t.id)) }
}

/** what someone starred on a list: out of its part, on top, in Starred — everything else where it was. Their own stars:
 *  someone's list on the admin's Everyone has theirs on top, as on their own phone */
const lineStarred = (s: Store, l: Line, me: PersonKey) =>
  l.k === 'did' ? false
  : l.k === 'task' || l.k === 'gc' ? taskStarred(s, l.t, me)
    : l.k === 'wait' ? starredBy(s.stepRecs[l.job.id]?.[l.v.key]?.stars, me)
      : l.x.kind === 'task' ? !!l.x.t && taskStarred(s, l.x.t, me)
        : l.x.kind === 'step' && !!l.x.job && !!l.x.v && starredBy(s.stepRecs[l.x.job.id]?.[l.x.v.key]?.stars, me)
function starredOnTop(s: Store, parts: Part[], me: PersonKey): Part[] {
  const top: Line[] = []
  const rest = parts.map((p) => {
    const keep = p.lines.filter((l) => {
      if (!lineStarred(s, l, me)) return true
      if (!top.some((x) => x.key === l.key)) top.push(l)
      return false
    })
    return keep.length === p.lines.length ? p : { ...p, lines: keep }
  }).filter((p) => p.lines.length)
  return top.length ? [{ key: 'starred', label: 'Starred', tone: 'neutral', lines: top }, ...rest] : parts
}

/** someone's list as they see it on their own Today — person left out: whoever is signed in; job: one project's. What
 *  they starred goes on top, in Starred */
export const partsOf = perData((s: Store, role: Role, person: PersonKey | null, view: View, job: string): Part[] => {
  const parts = partsRaw(s, role, person, view, job)
  /* (Dec 3) no Starred group: one way to put something on top — Urgent */
  return parts
})
/* ================= (Dec 16) Today: one list, in order — the most pressing on Today, the rest under Later =================
 * Jacob (Dec 16): "he sees a million things, and he doesn't know what he needs to work on first". One list, no parts: what's
 * urgent, what's on everyone's Today, the crew list, what's set for a time (by its time), what's late or a problem on a
 * job a crew is on today or the next work day, then any problem or anything late (the longest late first), what's due
 * today, then the rest (any time, someone else's you watch), Review someone's to-dos last. Today keeps the first ones:
 * whatever's urgent, for everyone or at a time, and up to TODAY_MAX in all. The rest wait under Later, Up next, in the
 * same order — done one, the next comes up by itself. */
export const TODAY_MAX = 8
/** the jobs a crew is on today or the next work day — what holds them up comes first */
function crewJobsSoon(s: Store): Set<string> {
  const ids = new Set<string>()
  workingOn(s, TODAY).forEach((c) => ids.add(c.jobId))
  workingOn(s, nextWorkDay(TODAY)).forEach((c) => ids.add(c.jobId))
  return ids
}
/** urgent: someone made it urgent (a to-do, or an every-day line made urgent for today) */
const urgentLine = (l: Line) => l.k === 'plate' && (!!l.x.hot || (!!l.x.t?.urgent && l.x.t.state === 'now'))
/** how many days late (0: not late) */
function daysLate(l: Line): number {
  const iso = l.k === 'plate' ? (l.x.b === 'overdue' ? l.x.iso : undefined)
    : l.k === 'task' ? (taskBucket(l.t) === 'overdue' ? taskIso(l.t) : undefined)
      : l.k === 'wait' ? l.v.due : undefined
  return iso && iso < TODAY ? daysBetween(iso, TODAY) : 0
}
/** where a line goes in the day: 0 first */
function tierOf(l: Line, crewJobs: Set<string>): number {
  if (urgentLine(l)) return 0
  if (l.k === 'task' && l.as === 'pinned') return 1
  if (l.k === 'plate' && l.x.kind === 'crew') return 1
  /* (Dec 21, 21:40, Jacob: "I need to update daily updates… all the jobs that we have people working should pop up…
     make me the route where to head first") the day's visits, with their updates: near the top, in the morning */
  if (l.k === 'plate' && l.x.kind === 'rounds') return hourNow() < 13 ? 1 : 5
  /* (Dec 23, Jacob: "I used the AI… add some tasks for Yaakov. I don't see it… on the today list") someone's list with
     something new you gave them: on Today for sure — not cut off to Later with the other reviews */
  if (l.k === 'plate' && l.x.kind === 'review') return l.x.rv?.fresh ? 5 : 7
  if (l.k === 'task' && l.as === 'watch') return 6
  const red = lineRed(l)
  /* the day's updates: due by the end of the day — never ahead of what holds a crew up */
  if (l.k === 'plate' && (l.x.kind === 'daily' || l.x.kind === 'dailies')) return red ? 4 : 5
  if (lineAt(l) < 1e6) return 2
  /* (Dec 21) today picked for it by hand (When → Today, Do it today, Later → a day that's come): on Today for sure */
  if (l.k === 'plate' && [l.x.t, ...(l.x.ts || [])].some((t) => !!t && t.state === 'now' && t.picked === TODAY)) return 2
  const today = l.k === 'plate' && l.x.b === 'today'
  if ((red || today) && crewJobs.has(projectKeyOf(l))) return 3
  if (red) return 4
  if (today) return 5
  return 6
}
/** one person's day, in order: what's on Today, and what comes up next (Later) */
export function splitDay(s: Store, lines: Line[], max = TODAY_MAX): { today: Line[]; next: Line[] } {
  const crewJobs = crewJobsSoon(s)
  const seen = new Set<string>()
  const ranked: { l: Line; tier: number; late: number; at: number; i: number }[] = []
  lines.forEach((l, i) => {
    if (seen.has(l.key)) return
    seen.add(l.key)
    ranked.push({ l, tier: tierOf(l, crewJobs), late: daysLate(l), at: lineAt(l), i })
  })
  ranked.sort((a, b) => a.tier - b.tier || a.at - b.at || b.late - a.late || a.i - b.i)
  const today: Line[] = []
  const next: Line[] = []
  /* (Dec 21, Jacob: "it says today, why is it for later?") what's due today or late is on Today, always — grouped
     (one line a job to go to, one a person to ask), so it stays short. Only what has no day, what you watch, and the
     reviews wait under Later when Today has more than its 8 */
  ranked.forEach((r) => (r.tier <= 5 || today.length < max ? today : next).push(r.l))
  return { today, next }
}
/** someone's day split once for each change of the data */
const daySplit = perData((s: Store, role: Role, person: PersonKey | null, job: string) => splitDay(s, dayParts(s, role, person, 'today', job).flatMap((p) => p.lines)))
/** what's next after Today, for the Later tab (and to count what's late) */
export const upNextOf = (s: Store, role: Role, person: PersonKey | null, job: string): Line[] => daySplit(s, role, person, job).next

const partsRaw = perData((s: Store, role: Role, person: PersonKey | null, view: View, job: string): Part[] => {
  /* (Dec 16) Later: what's next after Today (in its order), then tomorrow, then day by day after it */
  if (view === 'coming') {
    const next = upNextOf(s, role, person, job)
    return [...(next.length ? [{ key: 'next', label: 'Next on Today', tone: 'info', lines: next } as Part] : []), ...partsRaw(s, role, person, 'tomorrow', job), ...partsRaw(s, role, person, 'later', job)]
  }
  /* (Dec 16) Today: one list, the most pressing first, up to TODAY_MAX */
  if (view === 'today') {
    const { today } = daySplit(s, role, person, job)
    return today.length ? [{ key: 'today', label: 'Today', tone: 'info', lines: today, day: TODAY, lateLink: today.some(lineRed) }] : []
  }
  if (view === 'tomorrow' || view === 'later') return dayParts(s, role, person, view, job)
  return otherParts(s, role, person, view, job)
})
/** a day's parts as they come off the plate — today's (for everyone, urgent, the day), tomorrow's, later's */
function dayParts(s: Store, role: Role, person: PersonKey | null, view: 'today' | 'tomorrow' | 'later', job: string): Part[] {
  const me = person ?? meOf(role)
  const inJob = (id?: string) => job === 'all' || id === job
  {
    /* (Dec 3) Today: a step to go do or to ask someone about stays one line for each project — each goes to its own
       address (Go to) or its own person (Talk to); the rest of the same step on many projects is still one line */
    /* (Dec 16) one house picked (or the phone at it): what waits there to go over on site is on its Today */
    const plate = collapse(plateNow(s, role, person).filter((x) => inJob(jobOfItem(x))).map((x) => (job !== 'all' && x.b === 'aside' && !!x.t?.goOver ? { ...x, b: 'today' as const, iso: TODAY } : x)), view === 'today' ? (x) => !!x.job && !!x.v && stepPlace(s, x.job, x.v).part !== 'do' : undefined)
      /* (Dec 9) an every-day line someone made urgent for today: on top, in bold */
      .map((x) => (!x.t && EVERYDAY.has(x.kind) && isHot(s, me, hotId(x)) ? { ...x, hot: true } : x))
    const now = view === 'today' ? plate.filter((x) => isNow(x.b)) : []
    /* for everyone: on everyone's list (once — not again if it's already on it) */
    const pinned = view === 'today' ? s.tasks.filter((t) => t.everyone && t.state !== 'done' && inJob(t.jobId) && !quietForMe(t, me) && !now.some((x) => x.t?.id === t.id)) : []
    /* what I reminded someone about: off my Today, back tomorrow if it isn't done */
    const back = view === 'tomorrow' ? s.tasks.filter((t) => t.state !== 'done' && t.owner !== me && t.quiet?.[me] === TOMORROW && inJob(t.jobId)) : []
    /* (Dec 3) watching, by itself: what you gave someone (made for them, or handed over), asked them for, or follow —
       due today or late and not done: on your Today, in their card, with Remind. Reminded: off till tomorrow. Done:
       it's in your Inbox. Not what a check-in already has (the admin's "Check in with…") */
    const checked = new Set(now.flatMap((x) => (x.kind === 'checkin' ? x.ci?.items.map((c) => c.x.t?.id || '') || [] : [])))
    const watch = view === 'today' && me ? s.tasks.filter((t) => t.state === 'now' && !t.goOver && !t.everyone && !!t.owner && t.owner !== me && !(t.also || []).includes(me) && followersOf(t).includes(me) && inJob(t.jobId) && isNow(taskBucket(t)) && !quietForMe(t, me) && !checked.has(t.id) && !now.some((x) => x.t?.id === t.id) && !dupOfStep(s, t)) : []
    /* (Dec 8) what's in someone else's court — what you watch of theirs, a check-in on them, their daily updates not
       sent — isn't line by line on your Today: one line for each of them, "Review Yaakov’s to-dos" (how many are on
       their Today, how many late). Tap it: their list, to look over. Looked over: off your Today till tomorrow */
    if (view === 'today' && me && job === 'all') {
      /* (only the admin's line about the site manager's daily updates not sent — never your own daily updates) */
      const theirsOf = (x: PlateItem) => (x.kind === 'checkin' ? x.ci?.who : x.kind === 'dailies' && x.key.startsWith('dmiss:') && x.who && x.who !== me ? x.who : undefined)
      const theirs = new Set<PersonKey>([...watch.map((t) => t.owner as PersonKey), ...now.map(theirsOf).filter((w): w is PersonKey => !!w)])
      const rv: PlateItem[] = []
      theirs.forEach((who) => {
        if (!PEOPLE[who]) return
        /* (Dec 23, Jacob: "I used the AI to ask Tile OS to add some tasks for Yaakov. I don't see it… Where did it go?")
           looked over today: off your Today — until someone gives them something new; then the line is back, with how
           many are new ("3 new") */
        const since = reviewedSince(s, me, who)
        const their = collapse(plateNow(s, roleOfPerson(s, who), who).filter((x) => isNow(x.b)))
        if (!their.length) return
        const from = since ?? new Date(`${TODAY}T00:00:00`).getTime()
        const fresh = s.tasks.filter((t) => t.owner === who && t.state !== 'done' && !!t.given && Date.parse(t.given) > from && their.some((x) => x.t?.id === t.id || x.ts?.some((y) => y.id === t.id))).length
        if (since != null && !fresh) return
        const late = their.filter((x) => x.b === 'overdue').length
        rv.push({ key: 'rv:' + who, b: late && !fresh ? 'overdue' : 'today', iso: TODAY, time: null, kind: 'review', who, rv: { n: their.length, late, fresh } })
      })
      return plateParts([...plate.filter((x) => !theirsOf(x)), ...rv], view, { pinned, back })
    }
    return plateParts(plate, view, { pinned, back, watch })
  }
}
/** Waiting on others, and Done */
function otherParts(s: Store, role: Role, person: PersonKey | null, view: View, job: string): Part[] {
  const me = person ?? meOf(role)
  const inJob = (id?: string) => job === 'all' || id === job
  if (view === 'waiting') {
    /* what's out with the GC or a supplier, what you asked someone for or handed over, what you follow — and the steps
       waiting on someone outside, or on someone else's step first. Each with whose it is and its day */
    const follows = (t: Task) => t.owner !== me && t.state !== 'done' && followersOf(t).includes(me)
    const waiting = s.tasks.filter((t) => !staleFollowUp(s, t) && !dupOfStep(s, t) && inJob(t.jobId) && ((t.state === 'waiting' && isMine(t, role, me)) || follows(t)))
      .sort((a, b) => (taskIso(a) || '9999').localeCompare(taskIso(b) || '9999'))
    /* the GC's on their own: the admin sees every one, on every project; anyone else their own */
    const gc = role === 'owner' || role === 'pm' ? gcWaits(s).filter((t) => inJob(t.jobId)) : waiting.filter(isGcWait)
    const steps = Object.values(s.jobs).filter((j) => isGettingReady(j) && inJob(j.id)).flatMap((j) => stepsFor(s, j).filter((v) => v.state === 'wait' && v.owner === me).map((v): Line => ({ k: 'wait', key: `w:${j.id}:${v.key}`, job: j, v })))
    const ahead = waitsOnOthers(s, me).filter((x) => inJob(x.job?.id)).map((x): Line => ({ k: 'plate', key: 'a:' + x.key, x }))
    /* someone else's step you're watching — the same as a task you watch */
    const watched = Object.values(s.jobs).filter((j) => isGettingReady(j) && inJob(j.id)).flatMap((j) => stepsFor(s, j)
      .filter((v) => v.owner !== me && v.state !== 'done' && v.state !== 'na' && !!s.stepRecs[j.id]?.[v.key]?.followers?.includes(me) && !ahead.some((a) => a.k === 'plate' && a.x.job?.id === j.id && a.x.v?.key === v.key))
      .map((v): Line => ({ k: 'wait', key: `f:${j.id}:${v.key}`, job: j, v })))
    const rest: Line[] = [...waiting.filter((t) => !gc.includes(t)).map((t): Line => ({ k: 'task', key: t.id, t, as: 'waiting' })), ...steps, ...watched, ...ahead]
    /* grouped by whom it's waiting on — Yakov's, Alex's, Infinity's — the one with the most first */
    const viewer = meOf(s.role)
    const short = (p?: PersonKey) => (p ? (p === viewer ? 'you' : PEOPLE[p]?.short || PEOPLE[p]?.name || 'someone') : 'someone')
    const onWhom = (l: Line): string => l.k === 'task' ? (l.t.state === 'waiting' ? (l.t.waitingOn || 'someone') : l.t.owner === me ? 'someone' : short(l.t.owner))
      : l.k === 'wait' ? (l.v.owner !== me ? short(l.v.owner) : l.v.waitsOn && l.v.waitsOn !== me ? short(l.v.waitsOn) : 'someone outside')
        : l.k === 'plate' ? short(l.x.who) : 'someone'
    const by = new Map<string, Line[]>()
    rest.forEach((l) => { const k = onWhom(l); by.set(k, [...(by.get(k) || []), l]) })
    const out: Part[] = []
    if (gc.length) out.push({ key: 'gc', label: 'Waiting on the GC', tone: 'neutral', lines: gc.map((t): Line => ({ k: 'gc', key: 'g:' + t.id, t })) })
    Array.from(by.entries()).sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).forEach(([who, lines]) => out.push({ key: 'w:' + who, label: `Waiting on ${who}`, tone: 'neutral', lines }))
    return out
  }
  /* done: the last two weeks, newest first — by the day it was done (Today, Yesterday, Fri, Nov 20…); open one to
     reopen it. (Dec 4) Everything that was a line on Today, not only to-dos: a project's step, the daily updates, a
     meeting, the crew list, the rounds */
  const byDay = new Map<string, Did[]>()
  didOf(s, role, person, job, addDays(TODAY, -14)).forEach((d) => { const k = d.day || 'earlier'; byDay.set(k, [...(byDay.get(k) || []), d]) })
  return Array.from(byDay.entries()).map(([d, ds]): Part => ({ key: 'done:' + d, label: d === 'earlier' ? 'Earlier' : d === TODAY ? 'Today' : d === addDays(TODAY, -1) ? 'Yesterday' : dayShort(d), tone: 'neutral', lines: ds.slice(0, 40).map((x): Line => ({ k: 'did', key: x.key, d: x })) }))
}

/* ================= (Dec 4) what got done =================
 * Everything that leaves Today once it's done — a to-do, a project's step, the day's updates, a meeting, the crew list,
 * the rounds — as one list, newest first: Today's progress on top, Done today at its end, the Done tab and its number
 * are all this list. Who did it is whoever's list it is (the one who marked it, for a step, an update, the crew list) */
export type Did = {
  key: string; title: string; jobId?: string; where: string
  /** the day it was done (ISO; '' when that isn't known) and the time ("9:42 AM") */
  day: string; at?: string; min: number
  by?: PersonKey
  /** its window — the same one it had on Today (Reopen is there) */
  open: { t: string; [k: string]: any }
}
/** the time a to-do was marked done, from its history */
const doneTimeOf = (t: Task) => [...(t.log || [])].reverse().find((l) => !!l.time && /^(done\b|marked done)/i.test(l.text))?.time
/** who marked it done — the list's own person when it doesn't say */
const doneByOf = (t: Task) => [...(t.log || [])].reverse().find((l) => /^(done\b|marked done)/i.test(l.text))?.who as PersonKey | undefined
/** "9:42 AM" → minutes after midnight, for the order (no time: after the ones with one) */
const minOf = (at?: string) => (at ? parseTime(at) ?? -1 : -1)
/** a day kept in words ("Dec 4", "Today", "Just now") → its ISO day */
const dayOfWords = (l?: string) => (!l ? '' : /^(just now|today)$/i.test(l) ? TODAY : isoFromLabel(l) || '')
export const didOf = perData((s: Store, role: Role, person: PersonKey | null, job: string, from: string): Did[] => {
  const me = person ?? meOf(role)
  const inJob = (id?: string) => job === 'all' || id === job
  const jobName = (id?: string) => (id && s.jobs[id]?.name) || 'Company'
  const inDays = (d: string) => !!d && d >= from && d <= TODAY
  const out: Did[] = []
  /* to-dos: yours — the day it was done (one with no day kept: Earlier) */
  const fromTasks = new Set<string>()
  s.tasks.forEach((t) => {
    if (t.state !== 'done' || !isMine(t, role, me) || !inJob(t.jobId)) return
    const day = doneDay(t)
    if (day && !inDays(day)) return
    if (t.step) fromTasks.add(t.step)
    const at = doneTimeOf(t) || (/^\d{1,2}:\d\d\s?[ap]m$/i.test(t.doneAt || '') ? t.doneAt : undefined)
    const job0 = s.jobs[t.jobId]
    const w = doneByOf(t)
    out.push({ key: 't:' + t.id, title: cleanTitle(t.short || t.title, job0), jobId: job0 ? t.jobId : undefined, where: jobName(t.jobId), day, at, min: minOf(at), by: w && w !== ('system' as PersonKey) && PEOPLE[w] ? w : t.owner, open: { t: 'task', id: t.id } })
  })
  /* a project's steps you marked done (not the ones a to-do above already is, nor what was done before Tile OS) */
  Object.entries(s.stepRecs || {}).forEach(([jobId, recs]) => {
    const j = s.jobs[jobId]
    if (!j || !inJob(jobId)) return
    let views: Map<string, StepView> | undefined
    Object.entries(recs || {}).forEach(([k, r]) => {
      if (!r?.done || r.na || r.by !== me || r.note === BEFORE_TILE_OS || fromTasks.has(`${jobId}:${k}`)) return
      const day = dayOfWords(r.done)
      if (!inDays(day)) return
      views ||= new Map(stepsFor(s, j).map((v) => [v.key, v]))
      const v = views.get(k)
      if (!v || v.state !== 'done') return
      out.push({ key: `s:${jobId}:${k}`, title: todoOf(v), jobId, where: j.name, day, at: r.doneTime, min: minOf(r.doneTime), by: me, open: { t: 'step', jobId, k } })
    })
  })
  /* the daily updates you sent: one line a day, the same line Today had ("Daily updates" · 118 Park, 119 Park Place).
     Its who is the crew it's about — who sent it is kept since Dec 4 (before: whoever they're the duty of) */
  const dailyTo = autoWho(s, 'daily-update')
  const myDuty = dailyTo ? me === dailyTo : role === 'site'
  const updates = new Map<string, { ids: string[]; at?: string }>()
  Object.entries(s.diary || {}).forEach(([jobId, es]) => {
    if (!s.jobs[jobId] || !inJob(jobId)) return
    ;(es || []).forEach((e) => {
      const day = dayOfWords(e.date)
      if (!(e.by ? e.by === me : myDuty) || !inDays(day)) return
      const g = updates.get(day) || { ids: [] }
      if (!g.ids.includes(jobId)) g.ids.push(jobId)
      if (e.time && minOf(e.time) > minOf(g.at)) g.at = e.time
      updates.set(day, g)
    })
  })
  updates.forEach((g, day) => out.push({ key: 'd:' + day, title: g.ids.length > 1 ? 'Daily updates' : 'Daily update', jobId: g.ids.length === 1 ? g.ids[0] : undefined, where: projectsWord(s, g.ids), day, at: g.at, min: minOf(g.at), by: me, open: { t: 'job', id: g.ids[0], tab: 'progress' } }))
  /* meetings you were in, marked done */
  s.events.forEach((e) => {
    const day = dayOfWords(e.done)
    if (!e.done || !e.people.includes(me) || !inJob(e.jobId) || !inDays(day)) return
    out.push({ key: 'e:' + e.id, title: e.title, jobId: e.jobId && s.jobs[e.jobId] ? e.jobId : undefined, where: jobName(e.jobId), day, at: e.doneTime, min: minOf(e.doneTime), by: me, open: { t: 'event', id: e.id } })
  })
  /* the crew list you sent — one line for the day it's for ("Send tomorrow's crew list"), on the day it was sent */
  const lists = new Map<string, { on: string; day: string; ids: string[]; at?: string }>()
  Object.values(s.jobs).forEach((j) => [j.crewPlan, j.onSite].forEach((c) => {
    if (!c || c.by !== me || !c.on || !inDays(c.on) || !inJob(j.id)) return
    const k = `${c.on}>${c.day}`
    const g = lists.get(k) || { on: c.on, day: c.day, ids: [] }
    if (!g.ids.includes(j.id)) g.ids.push(j.id)
    if (c.time && minOf(c.time) > minOf(g.at)) g.at = c.time
    lists.set(k, g)
  }))
  lists.forEach((g, k) => {
    const whose = g.day === TODAY ? 'today’s' : g.day === TOMORROW ? 'tomorrow’s' : `${dayLongFull(g.day).split(',')[0]}’s`
    out.push({ key: 'c:' + k, title: `Send ${whose} crew list`, where: projectsWord(s, g.ids), day: g.on, at: g.at, min: minOf(g.at), by: me, open: { t: 'crewreport', day: g.day } })
  })
  /* the rounds: every job site visited today */
  const roundsTo = autoWho(s, 'rounds')
  if ((roundsTo ? me === roundsTo : role === 'owner') && roundsOn(s) && job === 'all' && inDays(TODAY)) {
    const r = roundsToday(s, me)
    if (r.done > 0 && r.left === 0) {
      const went = Object.values(s.jobs).filter((j) => j.visit?.day === TODAY && j.visit.by === me)
      const at = went.map((j) => j.visit?.time).filter((x): x is string => !!x).sort((a, b) => minOf(b) - minOf(a))[0]
      out.push({ key: 'r:' + TODAY, title: 'Visit the jobs', where: `${r.done} job ${r.done === 1 ? 'site' : 'sites'}`, day: TODAY, at, min: minOf(at), by: me, open: { t: 'rounds' } })
    }
  }
  /* newest first: by the day, then the time (what has no time after) */
  return out.sort((a, b) => (b.day || '').localeCompare(a.day || '') || b.min - a.min)
})
/** how many you got done today (the Done tab's number, and Today's progress) */
export const doneTodayN = (s: Store, role: Role, person: PersonKey | null, job: string) => didOf(s, role, person, job, TODAY).filter((d) => d.day === TODAY).length

/** the admin's Everyone: each person's list as on their own phone (you first) — and anything that's on nobody's */
export type Everyone = { people: { p: PersonKey; parts: Part[] }[]; nobody: Part[] }
export const everyoneOf = perData((s: Store, view: View, job: string): Everyone => {
  const me = meOf(s.role)
  const ppl = insidePeople(s)
  const roleOf = (p: PersonKey) => (s.team.find((m) => m.key === p)?.role as Role) || 'office'
  /* yours is your own list (with your check-ins); anyone else's, theirs */
  const who = (p: PersonKey): [Role, PersonKey | null] => (p === me ? [s.role, null] : [roleOf(p), p])
  const people = [...ppl.filter((p) => p === me), ...ppl.filter((p) => p !== me)].map((p) => ({ p, parts: partsOf(s, ...who(p), view, job) }))
  if (view !== 'today' && view !== 'tomorrow' && view !== 'later' && view !== 'coming') return { people, nobody: [] }
  /* on nobody's list: a login nobody has, a spot left empty — said, so it isn't lost */
  const keys = new Set(ppl.flatMap((p) => plateNow(s, ...who(p)).map((x) => x.key)))
  const lost = teamPlateNow(s).filter((x) => !keys.has(x.key) && x.kind !== 'meet' && (job === 'all' || jobOfItem(x) === job))
  return { people, nobody: view === 'coming' ? [...plateParts(collapse(lost), 'tomorrow'), ...plateParts(collapse(lost), 'later')] : plateParts(collapse(lost), view) }
})
/** the number on Today in the menu — the same number the page shows on top, and the same things in the list */
export const todayCount = (s: Store, role: Role) => countOf(partsOf(s, role, null, 'today', 'all'))

function PlateRow(props: { x: PlateItem; showOwner?: boolean; followed?: boolean; overdue?: boolean }) {
  return <PlateHere.Provider value={props.x}><PlateRowIn {...props} /></PlateHere.Provider>
}
function PlateRowIn({ x, showOwner, followed, overdue }: { x: PlateItem; showOwner?: boolean; followed?: boolean; overdue?: boolean }) {
  if (x.kind === 'todos') return <TodosRow x={x} showOwner={showOwner} overdue={overdue} />
  if (x.kind === 'asks') return <AsksRow x={x} overdue={overdue} />
  if (x.kind === 'meet') return <MeetingRow e={x.e!} showOwner={showOwner} />
  if (x.kind === 'noanswer') return <NoAnswerRow x={x} />
  if (x.kind === 'daily') return <DailyRow d={x.d!} showOwner={showOwner} />
  if (x.kind === 'dailies') return <DailiesRow x={x} showOwner={showOwner} />
  if (x.kind === 'trips') return <TripsRow x={x} showOwner={showOwner} />
  if (x.kind === 'steps') return <StepsRow x={x} showOwner={showOwner} />
  if (x.kind === 'checkin') return <CheckinRow x={x} />
  if (x.kind === 'review') return <ReviewRow x={x} />
  if (x.kind === 'crew') return <CrewRow />
  if (x.kind === 'rounds') return <RoundsRow />
  if (x.kind === 'pay') return <PayRow />
  if (x.kind === 'bill') return <BillRow />
  const late = overdue ? { text: lateBy(x.iso), tone: 'bad' as const } : undefined
  if (x.kind === 'step') return <StepRowToday job={x.job!} v={x.v!} showOwner={showOwner} when={late} flag={x.v?.state === 'bad' ? 'Problem' : undefined} />
  /* (Dec 16) go over on site: with a meeting there today, at it; the house picked, it says so; under Later, its house is enough */
  if (x.t?.goOver) return <TaskRow t={x.t} showOwner={showOwner} followed={followed} when={x.time != null ? { text: `At the ${timeLabel(x.time)} meeting`, tone: 'strong' } : { text: x.b === 'today' ? 'Go over on site' : '', tone: 'quiet' }} />
  const tm = x.time != null ? { text: hourLabel(x.time), tone: 'strong' as const } : undefined
  return <TaskRow t={x.t!} showOwner={showOwner} followed={followed} when={late || tm} />
}

/* ================= the team today: set for today, done, rolled over ================= */
const doneTodayTask = (t: Task) => t.doneAt === 'Just now' || t.doneAt === 'Today' || isoFromLabel(t.doneAt) === TODAY
/** for each of ours: what's set for today, what got done today, and what's late (set for a day before and not done
 *  that day) — so the admin sees who's overloaded and who isn't */
export function teamToday(s: Store): { who: PersonKey; today: number; done: number; late: number }[] {
  const doneSteps = new Map<string, number>()
  Object.values(s.stepRecs).forEach((recs) => Object.values(recs || {}).forEach((r) => { if (r?.done && r.by && isoFromLabel(r.done) === TODAY) doneSteps.set(r.by, (doneSteps.get(r.by) || 0) + 1) }))
  return insidePeople(s).map((p) => {
    const role = (s.team.find((m) => m.key === p)?.role as Role) || 'office'
    const plate = plateOf(s, role, p).filter((x) => x.kind !== 'meet' && (x.who === p || x.kind === 'daily'))
    return {
      who: p,
      today: plate.filter((x) => x.b === 'today').length,
      late: plate.filter((x) => x.b === 'overdue').length,
      done: s.tasks.filter((t) => t.owner === p && t.state === 'done' && doneTodayTask(t)).length + (doneSteps.get(p) || 0),
    }
  }).filter((r) => r.today || r.late || r.done)
}

/* ================= the page ================= */
/* Your Today — the same for everyone, the admin and the site manager: three lists on top (Today, Coming up, Waiting),
 * yours only. What's late, then today hour by hour, then any time; each thing with its job right under it.
 * One job: "All jobs" on top — your jobs first, then any other (search) — just that job's things, and the way into the
 * project for everything else on it. Someone else's list (the admin): "Mine" next to it → their name — the same list
 * they have on their own phone. */
/** someone else's waiting thing: its day — red once it's late */
const theirWhen = (t: Task, me: PersonKey): { text: string; tone?: 'bad' | 'warn' | 'strong' | 'quiet' } | undefined => {
  if (t.owner === me || t.state !== 'now') return undefined
  const b = taskBucket(t)
  return b === 'overdue' ? { text: /late/i.test(t.due || '') ? t.due! : `Was due ${t.due}`, tone: 'bad' } : b === 'today' ? { text: 'Today', tone: 'warn' } : t.due ? { text: t.due, tone: 'strong' } : { text: 'Anytime', tone: 'quiet' }
}
/** (Dec 3) someone else's to-do you gave them or watch, on your Today: due today, or since when it's late */
const watchWhen = (t: Task): { text: string; tone: 'bad' | 'warn' } => {
  const iso = taskIso(t)
  return taskBucket(t) === 'overdue' ? { text: iso ? `Was due ${md(iso)}` : 'Late', tone: 'bad' } : { text: 'Due today', tone: 'warn' }
}
/** a step waiting on someone outside: the day it's back */
const waitWhen = (v: StepView) => ({ text: v.due ? `${['delivered', 'matin'].includes(v.key) ? 'Coming' : ['design', 'walk'].includes(v.key) ? 'Set for' : 'Back'} ${md(v.due)}` : 'Waiting', tone: 'warn' as const })

/** one line of a list, whatever it is */
function LineRow({ l, me, showOwner }: { l: Line; me: PersonKey; showOwner?: boolean }) {
  if (l.k === 'gc') return <GcRow t={l.t} />
  if (l.k === 'did') return <DidRow d={l.d} />
  if (l.k === 'wait') return <StepRowToday job={l.job} v={l.v} showOwner when={l.v.state === 'wait' ? waitWhen(l.v) : l.v.due ? { text: l.v.due < TODAY ? lateBy(l.v.due) : md(l.v.due), tone: l.v.due < TODAY ? 'bad' : 'strong' } : undefined} />
  if (l.k === 'task') {
    if (l.as === 'pinned') return <TaskRow t={l.t} showOwner={showOwner} when={{ text: 'Anytime', tone: 'quiet' }} />
    if (l.as === 'back') return <TaskRow t={l.t} when={{ text: 'Reminded', tone: 'quiet' }} />
    if (l.as === 'waiting') return <TaskRow t={l.t} showOwner when={theirWhen(l.t, me)} />
    /* (Dec 3) what you gave someone, due today or late: their circle on it, Remind */
    if (l.as === 'watch') return <TaskRow t={l.t} when={watchWhen(l.t)} />
    return <TaskRow t={l.t} showOwner={showOwner} />
  }
  const t = l.x.t
  return <PlateRow x={l.x} showOwner={showOwner} overdue={l.x.b === 'overdue'} followed={!!t && t.owner !== me && followersOf(t).includes(me)} />
}
const timedLine = (l: Line): l is Extract<Line, { k: 'plate' }> => l.k === 'plate' && l.x.kind !== 'crew' && l.x.time != null
/** Everyone: the line for now would show once for each person — it's left out there */
const ShowNow = React.createContext(true)
/** the one project a line is about — none (several projects, or the company's own): the Company card */
function projectKeyOf(l: Line): string {
  if (l.k === 'did') return l.d.jobId || 'company'
  if (l.k === 'wait') return l.job.id
  if (l.k === 'task' || l.k === 'gc') return l.t.jobId || 'company'
  const x = l.x
  /* a check-in about one project's things goes in that project's card too */
  const ci = x.ci?.items.map((c) => c.x.t?.jobId || c.x.job?.id || '') || []
  const one = x.t?.jobId || x.job?.id || x.d?.jobId || x.e?.jobId || (x.ts?.length && x.ts.every((t) => t.jobId === x.ts![0].jobId) ? x.ts[0].jobId : '') || (ci.length && ci.every((j) => j && j === ci[0]) ? ci[0] : '')
  return one || 'company'
}
/* ================= (Dec 3) Today in three parts: Talk to · Go to · Do =================
 * Talk to   one card for each person — an installer, someone on the team, the GC of a job, the client, a store —
 *           everything for them from every job in it: one call, or one stop when you see them
 * Go to     one card for each address — what to see, measure or check there; houses on one street next to each other
 * Do        the rest: the office work, the daily updates, the crew list
 * Who a line is with comes from its words ("Tell Philip…", "Ask the GC…", "Call Infinity…"); where it is, from its
 * project. Urgent and On everyone's Today stay on top, the day's times in one slim line over the three. A problem is a red
 * line in whichever part it's in. One list to scroll, a header for each part — the same on a computer and a phone */
export type Place = { part: TgdPart; key: string; talk?: TalkTo; jobId?: string; where?: string }
const DO_PLACE: Place = { part: 'do', key: 'do' }
const talkPlace = (w: TalkTo): Place => ({ part: 'talk', key: talkKey(w), talk: w })
const personPlace = (k?: PersonKey | null): Place => (k ? talkPlace({ kind: 'person', key: k }) : DO_PLACE)
const goPlace = (jobId?: string): Place => (jobId ? { part: 'go', key: 'g:' + jobId, jobId } : DO_PLACE)
const namePlace = (name: string): Place => talkPlace({ kind: 'name', name })
/** the installer on a job: the one picked for it, else the one booked there */
function crewOfJob(s: Store, j: Job): PersonKey | undefined {
  const p = s.prep[j.id]?.installer
  if (p && p !== 'tbd') return p as PersonKey
  return j.crew || (s.bookings.find((b) => b.jobId === j.id)?.crew as PersonKey | undefined) || undefined
}
/** a store named in some words — Infinity, Best Tile */
const storeIn = (s: Store, text: string) => s.suppliers.find((x) => { const n = x.name.replace(/[\s,]+(inc|llc|co|corp)\.?$/i, '').trim(); return n.length > 2 && new RegExp(`\\b${esc(n)}\\b`, 'i').test(text) })?.name
/** who a to-do waits on, said in words: one of ours (Alex), the GC or the client of its job, a store, anyone else */
function waitPlace(s: Store, on: string | undefined, job?: Job): Place {
  const w = (on || '').trim()
  if (!w) return DO_PLACE
  const k = keyNamed(w)
  if (k) return personPlace(k)
  if (job && /\b(gc|g\.c\.|general contractor|contractor|super)\b/i.test(w)) return talkPlace({ kind: 'gc', jobId: job.id })
  if (job && /\b(client|home\s?owner|owner)\b/i.test(w)) return talkPlace({ kind: 'client', jobId: job.id })
  return namePlace(storeIn(s, w) || w.charAt(0).toUpperCase() + w.slice(1))
}
const tileStorePlace = (s: Store, job: Job) => namePlace(tileStoreOf(s, job.id) || 'The tile store')
const installerPlace = (s: Store, job: Job) => { const c = crewOfJob(s, job); return c ? personPlace(c) : namePlace('The installer') }
/** a getting-ready step: something to see, measure or take in on site → there; the installer's yes → him; the design
 *  meeting → the client; the store's date or paperwork → the store; a problem: where it can be fixed */
const GO_STEP = /^(walk|level|heights|fixes|sheets|delivered|matin)$/
function stepPlace(s: Store, job: Job, v: StepView): Place {
  /* a problem: whoever can fix it — the store, the installer. (Dec 9) Else where that step is done anyway: on site for
     the site's steps, at the desk for the office's (a deposit not paid isn't fixed by going to the job) */
  if (v.state === 'bad') {
    if (/^(delivered|order|getpaper)$/.test(v.key)) return tileStorePlace(s, job)
    if (/^(matin|materials)$/.test(v.key)) return namePlace('The store')
    if (/^(confirmed|installer)$/.test(v.key)) return installerPlace(s, job)
  }
  if (GO_STEP.test(v.key)) return goPlace(job.id)
  if (v.key === 'confirmed') return installerPlace(s, job)
  if (v.key === 'design') return talkPlace({ kind: 'client', jobId: job.id })
  if (v.key === 'order' || v.key === 'getpaper') return tileStorePlace(s, job)
  return DO_PLACE
}
/** a to-do: told or asked → whoever its words name; to see → its address; a problem → whoever can fix it (named, or
 *  the store it came from), else its address; something to bring → its address; anything else that names someone (send
 *  Philip the layout) → them; the rest → Do */
export function taskPlace(s: Store, t: Task, me: PersonKey): Place {
  const job = s.jobs[t.jobId]
  if (isGcWait(t)) return job ? talkPlace({ kind: 'gc', jobId: job.id }) : DO_PLACE
  /* waiting on someone: them — on its way from a store: the store (did it come in?) */
  if (t.state === 'waiting') return waitPlace(s, t.coming ? t.waitingOn || 'The store' : t.waitingOn, job)
  const c = catOf(t)
  /* put in a part by hand (its window, the form): it stays there — a problem too, a red line in it */
  const hand = t.cat && t.cat !== 'problem' && t.cat !== 'meet' ? t.cat : undefined
  const k = c === 'problem' && hand ? hand : c
  const said = (call?: boolean) => talkOf(t.title, { job, owner: me, crewOf: (j) => crewOfJob(s, j), call })
  const store = () => {
    const n = storeIn(s, t.title) || (c === 'problem' && t.type === 'Materials' ? storeIn(s, [t.detail || '', ...(t.log || []).map((l) => l.text)].join(' ')) : undefined)
    return n ? namePlace(n) : undefined
  }
  switch (k) {
    /* to tell or ask: whoever it names — nobody named: Someone (say who in its words) */
    /* (Dec 21) nobody named in its words: who the AI read it's for ("the designer", "the framer") */
    case 'tell': case 'follow': { const w = said(true); return w ? talkPlace(w) : t.ai?.who ? waitPlace(s, t.ai.who, job) : store() || namePlace('Someone') }
    case 'see': case 'meet': return goPlace(job?.id)
    /* (Dec 9) a problem nobody's named for, with the money, the price, the schedule or the setup (a deposit not paid):
       at the desk — going to the job doesn't fix it. One from the site: its address */
    case 'problem': { const w = said(); return w ? talkPlace(w) : store() || (/^(Money|Pricing|Setup|Changes|Schedule)$/.test(t.type) ? DO_PLACE : goPlace(job?.id)) }
    case 'material': return isRequest(t) ? goPlace(job?.id) : DO_PLACE
    default: {
      /* Do, picked by hand: Do, even when it names someone */
      if (t.cat === 'do') return DO_PLACE
      const w = said()
      return w ? talkPlace(w) : DO_PLACE
    }
  }
}
/** (Dec 3) the part of Today a to-do goes under, in words — "Talk to · Philip", "Go to · 119 Park Place", "Do" (the
 *  new to-do's form, and on top of its window) */
export function placeWords(s: Store, p: Place): string {
  /* (Dec 21, 21:28, Jacob: "you use weird names… super, super simple") Task, Site visit, Follow-up */
  if (p.part === 'do') return 'Task'
  if (p.part === 'go') return p.jobId ? `Site visit · ${s.jobs[p.jobId]?.name || 'its address'}` : p.where ? `Site visit · ${p.where}` : 'Site visit'
  const w = p.talk
  if (!w) return 'Follow-up'
  if (w.kind === 'person') return `Follow-up · ${PEOPLE[w.key]?.short || w.key}`
  if (w.kind === 'gc') return 'Follow-up · the GC'
  if (w.kind === 'client') return 'Follow-up · the client'
  return `Follow-up · ${w.name === 'Someone' ? 'someone' : w.name.replace(/^The /, 'the ')}`
}
/** (Dec 7) a phone number to call someone a to-do is with: one of ours (the team, an installer), the GC or the client
 *  of its job, a store — none known: no Call */
export function phoneOf(s: Store, w: TalkTo): string | undefined {
  if (w.kind === 'person') return s.team.find((m) => m.key === w.key)?.phone || crewInfo[w.key]?.phone || undefined
  const job = 'jobId' in w ? s.jobs[w.jobId] : undefined
  if (w.kind === 'gc') return job?.contacts?.find((c) => /\bgc\b|general contractor|contractor|super/i.test(c.role || ''))?.phone
  if (w.kind === 'client') return job?.contacts?.find((c) => /home\s?owner|client|owner/i.test(c.role || ''))?.phone
  return supplierNamed(s.suppliers, w.name)?.phone
}
export const telOf = (p: string) => `tel:${p.replace(/[^\d+]/g, '')}`
/** (Dec 7) on top of a to-do's window: who or where it's about, in its part's color — Talk to: the person, their circle
 *  and Call; Go to: the place and Directions; Do: its project. A problem says so, in red */
export function bandOf(s: Store, p: Place, job: Job | undefined, problem: boolean): WinBand {
  const pr = problem ? { tone: 'problem' as const, label: 'Problem' } : null
  if (p.part === 'talk' && p.talk) {
    const w = p.talk
    const j = 'jobId' in w ? s.jobs[w.jobId] : undefined
    const name = w.kind === 'person' ? PEOPLE[w.key]?.name || w.key
      : w.kind === 'gc' ? gcNameOf(j)
        : w.kind === 'client' ? j?.contacts?.find((c) => /home\s?owner|client|owner/i.test(c.role || ''))?.name || 'The client'
          : w.name
    const face = w.kind === 'person' ? <Avatar who={w.key} size={48} /> : <NameDot name={name} size={48} />
    const phone = phoneOf(s, w)
    return { ...(pr || { tone: 'talk', label: 'Follow-up' }), name, face, action: phone ? { label: 'Call', href: telOf(phone), icon: <Phone />, attr: 'data-win-call' } : undefined }
  }
  if (p.part === 'go') {
    const j = p.jobId ? s.jobs[p.jobId] : undefined
    const href = j ? directionsTo(j) : p.where ? mapsTo(p.where) : ''
    return { ...(pr || { tone: 'go', label: 'Site visit' }), name: j?.name || p.where, icon: <Building2 />, hasPlace: !!j && j.id === job?.id, action: href ? { label: 'Directions', href, icon: <Navigation />, attr: 'data-win-directions' } : undefined }
  }
  return { ...(pr || { tone: 'plain', label: 'Task' }), name: job?.name || 'General', icon: problem ? <TriangleAlert /> : <ListTodo />, hasPlace: !!job }
}
/** (Dec 7) a to-do's words under its name only when they say something new — not its name again in other words
 *  ("Review Jose (Jersey) pricing…" under "Review Jose's pricing…") */
export function saysMore(detail: string | undefined, title: string): boolean {
  const w = (x: string) => x.toLowerCase().replace(/[’']s\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((y) => y.length > 2)
  const d = w(detail || '')
  if (!d.length) return false
  const t = new Set(w(title))
  const fresh = d.filter((x) => !t.has(x)).length
  return fresh > Math.max(1, Math.floor(d.length * 0.25))
}
/** what a to-do can be put under by hand: the three parts, or a problem (a red line, wherever its words put it) */
const PART_PICK: { key: string; label: string; hint: string }[] = [
  { key: 'go', label: 'Site visit', hint: 'Go to the job: check, measure, see if it’s ready' },
  { key: 'talk', label: 'Follow-up', hint: 'A call or a message: a question, or checking on someone' },
  { key: 'do', label: 'Task', hint: 'Anything else' },
  { key: 'problem', label: 'Problem', hint: 'Something’s wrong. Red until it’s fixed' },
]
const PART_CAT: Record<string, Cat> = { talk: 'tell', go: 'see', do: 'do', problem: 'problem' }
/** the pick a to-do is on now (Go to only with a project: it needs an address) */
const partPickOf = (c: Cat | undefined, p: Place) => (c === 'problem' ? 'problem' : p.part)
const partOptions = (jobId?: string) => PART_PICK.filter((o) => o.key !== 'go' || !!jobId)
/** a meeting: at its project (or at its address) → there; on the phone or at the office → who it's with */
function meetPlace(s: Store, e?: CalEvent): Place {
  if (!e) return DO_PLACE
  const job = e.jobId ? s.jobs[e.jobId] : undefined
  const where = (e.where || '').trim()
  const away = /^(the\s+)?(phone|call|zoom|video|online|office|our office)$/i.test(where)
  if (job && !away && (!where || streetOf(where) === streetOf(job.address || job.name) || /^(the\s+)?(site|job|project)$/i.test(where))) return goPlace(job.id)
  if (where && !away) return { part: 'go', key: 'w:' + where.toLowerCase(), where }
  return e.with ? waitPlace(s, e.with, job) : DO_PLACE
}
/** which part of Today a line is in, and whose card or which address */
function placeOfLine(s: Store, l: Line, me: PersonKey): Place {
  if (l.k === 'did') return DO_PLACE
  if (l.k === 'gc') return s.jobs[l.t.jobId] ? talkPlace({ kind: 'gc', jobId: l.t.jobId }) : DO_PLACE
  if (l.k === 'wait') return l.v.owner && l.v.owner !== me ? personPlace(l.v.owner) : waitPlace(s, stepWaitOn(s.stepRecs[l.job.id]?.[l.v.key]?.wait?.on, l.v.note), l.job)
  if (l.k === 'task') return l.as === 'watch' ? personPlace(l.t.owner) : l.as === 'waiting' ? waitPlace(s, l.t.waitingOn, s.jobs[l.t.jobId]) : taskPlace(s, l.t, me)
  const x = l.x
  switch (x.kind) {
    case 'task': return x.t ? taskPlace(s, x.t, me) : DO_PLACE
    case 'checkin': return personPlace(x.ci?.who)
    case 'review': return DO_PLACE
    /* (Dec 7) the admin: the site manager's daily updates not sent — in his card */
    case 'dailies': return x.who && x.who !== me ? personPlace(x.who) : DO_PLACE
    case 'step': return x.job && x.v ? stepPlace(s, x.job, x.v) : DO_PLACE
    case 'rounds': return { part: 'go', key: 'rounds' }
    case 'meet': return meetPlace(s, x.e)
    case 'trips': { const ids = Array.from(new Set((x.ts || []).map((t) => t.jobId))); return ids.length === 1 ? goPlace(ids[0]) : DO_PLACE }
    /* (Dec 7) a project's to-dos folded into one line: where its to-dos are */
    case 'todos': return x.ts?.[0] ? taskPlace(s, x.ts[0], me) : DO_PLACE
    default: return DO_PLACE
  }
}
/** red: late, or a problem — on top in its card, and its card on top */
const lineRed = (l: Line) => l.k === 'plate' ? l.x.b === 'overdue' || (l.x.kind === 'step' && l.x.v?.state === 'bad') || (l.x.kind === 'task' && !!l.x.t && catOf(l.x.t) === 'problem')
  : l.k === 'task' ? taskBucket(l.t) === 'overdue' : l.k === 'gc' ? gcState(l.t).tone === 'bad' : l.k === 'wait' ? !!l.v.due && l.v.due < TODAY : false
/** its time today (no time: after the ones with a time) */
const lineAt = (l: Line) => (l.k === 'plate' && l.x.time != null && l.x.b !== 'overdue' && l.x.kind !== 'daily' && l.x.kind !== 'dailies' ? l.x.time : 1e6)
export type Group = { place: Place; lines: Line[]; red: boolean; at: number; /** (Dec 9) its first one to start with (1, 2, 3), if any */ first?: number }
/** the three parts: each card's lines (red first, then by the time, then as they came), the cards with something red
 *  first, then the one with the earliest time — on Go to, houses on one street next to each other. (Dec 9) What to
 *  start with (`first`: its key → 1, 2, 3) first of all: first in its card, its card first in its part */
export function boardOf(s: Store, lines: Line[], me: PersonKey, first?: Map<string, number>): { part: TgdPart; groups: Group[]; n: number }[] {
  const fk = (l: Line) => first?.get(lineKeyOf(l)) ?? 99
  const by = new Map<string, Group>()
  lines.forEach((l) => {
    const p = placeOfLine(s, l, me)
    const g = by.get(p.key)
    if (g) g.lines.push(l)
    else by.set(p.key, { place: p, lines: [l], red: false, at: 1e6 })
  })
  const groups = Array.from(by.values())
  const touchIds = new Set(s.punch.map((p) => p.taskId).filter(Boolean) as string[])
  groups.forEach((g) => {
    g.lines = g.lines.map((l, i) => ({ l, i })).sort((a, b) => fk(a.l) - fk(b.l) || Number(lineRed(b.l)) - Number(lineRed(a.l)) || lineAt(a.l) - lineAt(b.l) || a.i - b.i).map((x) => x.l)
    g.lines = foldTodos(g.lines, touchIds, first)
    g.red = g.lines.some(lineRed)
    g.at = Math.min(...g.lines.map(lineAt))
    g.first = Math.min(...g.lines.map(fk))
  })
  const rank = (a: Group, b: Group) => Number(b.place.key === 'rounds') - Number(a.place.key === 'rounds') || (a.first ?? 99) - (b.first ?? 99) || Number(b.red) - Number(a.red) || a.at - b.at || b.lines.length - a.lines.length
  return partOrder(s, me).map((part) => {
    let gs = groups.filter((g) => g.place.part === part).sort(rank)
    if (part === 'go') gs = nextDoor(s, gs)
    return { part, groups: gs, n: gs.reduce((k, g) => k + g.lines.length, 0) }
  })
}
/** (Dec 8) the parts' order — one for everyone, the site manager too: To do, then Talk to, then Go to. The same list
 *  whoever's it is (it used to put To do last for the field, all the way at the bottom) */
export const partOrder = (_s: Store, _me: PersonKey): TgdPart[] => ['do', 'talk', 'go']
/** (Dec 7) a card with many of one person's plain to-dos at one project ("West County: 6"): one line, "6 to-dos" and
 *  what they are, its list one tap away (tick them there, open any one). What's late or a problem, urgent, or at a set
 *  time stays a line of its own, on top. Two stay two lines */
const FOLD_AT = 3
function foldTodos(lines: Line[], touchIds: Set<string>, /** (Dec 9) what to start with: never folded in */ first?: Map<string, number>): Line[] {
  const keyOf = (l: Line): string | null => {
    if (l.k !== 'plate' || l.x.kind !== 'task' || !l.x.t || l.x.starred || first?.has(l.x.key)) return null
    const t = l.x.t
    if (!t.jobId || !plainTodo(t, touchIds) || lineRed(l) || lineAt(l) !== 1e6) return null
    return `${l.x.who || t.owner}|${t.jobId}`
  }
  const count = new Map<string, Line[]>()
  lines.forEach((l) => { const k = keyOf(l); if (k) count.set(k, [...(count.get(k) || []), l]) })
  const done = new Set<string>()
  const out: Line[] = []
  lines.forEach((l) => {
    const k = keyOf(l)
    const xs = k ? count.get(k)! : []
    if (!k || xs.length < FOLD_AT) { out.push(l); return }
    if (done.has(k)) return
    done.add(k)
    const f = (xs[0] as Extract<Line, { k: 'plate' }>).x
    out.push({ k: 'plate', key: `todos:${k}`, x: { key: `todos:${k}`, b: f.b, iso: f.iso, time: null, kind: 'todos', who: f.who || f.t?.owner, ts: xs.map((y) => (y as Extract<Line, { k: 'plate' }>).x.t!) } })
  })
  return out
}
/** houses on the same street next to each other: each pulled up right after the last one on its street */
function nextDoor(s: Store, gs: Group[]): Group[] {
  const st = (g: Group) => (g.place.jobId ? streetOf(s.jobs[g.place.jobId]?.address || s.jobs[g.place.jobId]?.name || '') : g.place.where ? streetOf(g.place.where) : '')
  const out: Group[] = []
  gs.forEach((g) => {
    const k = st(g)
    const i = k ? out.map(st).lastIndexOf(k) : -1
    if (i < 0) out.push(g)
    else out.splice(i + 1, 0, g)
  })
  return out
}
const TGD_LABEL: Record<TgdPart, string> = { talk: 'Follow-up', go: 'Site visit', do: 'Task' }
/** the address under a project's name, when it says more ("Brooklyn NY" under 119 Park Place) */
function addressRest(job: Job): string {
  const a = (job.address || '').trim()
  /* (Dec 9, 22:47) no address, a pin: it says so (its link is the way there) */
  if (!a && job.pin) return 'Google Maps pin'
  const first = a.split(',')[0].trim().toLowerCase()
  if (!a || a.toLowerCase() === job.name.trim().toLowerCase()) return ''
  return first === job.name.trim().toLowerCase() ? a.slice(a.indexOf(',') + 1).trim() : a
}
/** whose box or which address, on the box's band: their circle and name (the GC, the client: and the job) · the
 *  address — its name opens the project, the street after it opens the map */
function PlaceHead({ place, n }: { place: Place; n: number }) {
  const s = useStore()
  const look = useBandLook()
  const w = place.talk
  const jobOf = (id?: string) => (id ? s.jobs[id] : undefined)
  let face: React.ReactNode = null
  let name: React.ReactNode = null
  let sub: React.ReactNode = null
  if (w?.kind === 'person') {
    face = <Avatar who={w.key} size={26} />
    name = PEOPLE[w.key]?.name || w.key
  } else if (w?.kind === 'gc' || w?.kind === 'client') {
    const job = jobOf(w.jobId)
    const who = w.kind === 'gc' ? gcNameOf(job) : job?.contacts?.find((c) => /home\s?owner|client|owner/i.test(c.role || ''))?.name || 'The client'
    const said = w.kind === 'gc' ? (who === 'The GC' ? '' : 'GC') : who === 'The client' ? '' : 'Client'
    face = <NameDot name={who.replace(/^the\s+/i, '')} size={26} />
    name = who
    sub = job ? [said, job.name].filter(Boolean).join(' · ') : said
  } else if (w?.kind === 'name') {
    face = <NameDot name={w.name.replace(/^the\s+/i, '')} size={26} />
    name = w.name
  } else if (place.jobId) {
    const job = jobOf(place.jobId)
    if (job) {
      const rest = addressRest(job)
      face = <span className="inline-flex h-[1.625rem] w-[1.625rem] shrink-0 items-center justify-center rounded-full bg-[#e9e5de] text-ink-2 [&>svg]:h-[0.875rem] [&>svg]:w-[0.875rem]" aria-hidden><Building2 /></span>
      name = <button type="button" onClick={() => s.open({ t: 'job', id: job.id })} className="rounded-sm text-left underline-offset-[0.1875rem] hover:underline" data-place-open={job.id}>{job.name}</button>
      sub = rest ? <a href={directionsTo(job)} target="_blank" rel="noopener noreferrer" title="Directions" className="rounded-sm underline-offset-[0.1875rem] hover:text-ink hover:underline" data-place-map>{rest}</a> : null
    }
  } else if (place.where) {
    name = <a href={mapsTo(place.where)} target="_blank" rel="noopener noreferrer" title="Directions" className="rounded-sm underline-offset-[0.1875rem] hover:underline" data-place-map>{place.where}</a>
  }
  void look
  /* (Dec 7) pinned under its part's name while its lines scroll — you always see whose or where they are. A phone: right
     under the bar on top (its part's name scrolls away there: less pinned, and nothing shows through). (Dec 8) a light
     row inside its part's one box, not a box of its own: one kind of name for a part, one for whose or where */
  return (
    <header className="sticky top-[calc(var(--app-top,0px)+var(--pin,0px))] z-[5] flex min-h-[2.875rem] items-center gap-2.5 border-b border-line-2 bg-pure px-4 py-1.5 max-sm:min-h-10 max-sm:px-3.5 max-sm:py-1 sm:top-[calc(var(--app-top,0px)+var(--ptop,0px)+3.5rem)] [&_[data-avatar]]:!bg-[#e9e5de] [&_[data-avatar]]:!text-ink-2" data-place-head={place.key} data-card-head data-band data-band-level="2">
      {face}
      <div className="min-w-0 flex-1 break-words text-[0.9375rem] leading-snug">
        <span className="font-semibold text-ink" data-place-name>{name}</span>
        {/* (Dec 9) a phone: an address's place is one line, its name only (the way there: Route, or its name) */}
        {sub && <span className={cn('text-[0.875rem] text-muted', place.jobId && !w && 'max-sm:hidden')} data-place-sub> · {sub}</span>}
      </div>
      <span className="shrink-0 text-[0.8125rem] font-medium tnum text-muted" data-band-count>{n}</span>
    </header>
  )
}
/** the lines of a box — each says its project under its words unless the box is that project's (label) */
function BoardRows({ lines, me, label, on, showOwner, person, lead }: { lines: Line[]; me: PersonKey; label: string; on?: Record<string, PersonKey[]>; showOwner?: boolean; person?: PersonKey; lead?: string }) {
  const marks = React.useContext(FirstMarks)
  return (
    <>
      {lines.map((l, i) => (
        <div key={l.key} data-line={l.key}>
          <InCard.Provider value={{ label, first: i === 0, person, lead }}><LineOn.Provider value={on?.[l.key] || null}><FirstHere.Provider value={marks?.get(lineKeyOf(l)) || null}><Safe name={`Today line ${l.key}`}><LineRow l={l} me={me} showOwner={showOwner} /></Safe></FirstHere.Provider></LineOn.Provider></InCard.Provider>
        </div>
      ))}
    </>
  )
}
/** (Dec 8) a person's or a place's name, before the words of its one line */
function leadOf(s: Store, place: Place): string {
  const w = place.talk
  if (w?.kind === 'person') return PEOPLE[w.key]?.name || w.key
  if (w?.kind === 'gc' || w?.kind === 'client') { const job = w.jobId ? s.jobs[w.jobId] : undefined; return w.kind === 'gc' ? gcNameOf(job) : job?.contacts?.find((c) => /home\s?owner|client|owner/i.test(c.role || ''))?.name || 'The client' }
  if (w?.kind === 'name') return w.name
  if (place.jobId) return s.jobs[place.jobId]?.name || ''
  return place.where || ''
}
/** how many in a part, in words: "3 people", "2 places", "4" */
/* (Dec 9) a number only, the same on every part ("To do 12", "Talk to 10", "Go to 6"): one line on a phone, never cut */
const partWords = (part: TgdPart, groups: Group[], n: number) => {
  if (part === 'talk') return `${groups.length}`
  if (part === 'go') { const k = groups.filter((g) => g.place.key !== 'rounds').length; return `${k || n}` }
  return `${n}`
}
/** (Dec 7) the part names pinned on top hand over as the list scrolls: the part you're looking at is the last one whose
 *  name is above the top third of the list. The one pinned on top that isn't it (the end of a list, where the next part
 *  can't scroll all the way up) fades away, and its boxes' names stop pinning (styles.css: data-pin-off) */
function usePinHandover(ref: React.RefObject<HTMLDivElement | null>, key: string) {
  React.useLayoutEffect(() => {
    const board = ref.current
    if (!board || typeof window === 'undefined') return
    let raf = 0
    const scrollerOf = (el: HTMLElement): HTMLElement | null => {
      for (let x = el.parentElement; x && x !== document.body && x !== document.documentElement; x = x.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(x).overflowY) && x.scrollHeight > x.clientHeight + 1) return x
      }
      return null
    }
    const run = () => {
      raf = 0
      const cols = Array.from(board.querySelectorAll<HTMLElement>(':scope > [data-board-col]'))
      const head = cols[0]?.querySelector<HTMLElement>(':scope > [data-section-head]')
      if (!head) return
      const sc = scrollerOf(board)
      const box = sc ? sc.getBoundingClientRect() : { top: 0, bottom: window.innerHeight }
      /* where a part's name pins: the top of what scrolls, and the space above it (the bar on top on a phone, where a part's
         name isn't pinned — its boxes' names pin right under the bar) */
      const hs = getComputedStyle(head)
      const ph = board.querySelector<HTMLElement>('[data-place-head]')
      const pin = box.top + (hs.position === 'sticky' ? parseFloat(hs.top) || 0 : ph ? parseFloat(getComputedStyle(ph).top) || 0 : 0)
      const third = pin + (box.bottom - pin) * 0.35
      let at: HTMLElement | null = null
      let cur = cols[0]
      for (const c of cols) {
        const r = c.getBoundingClientRect()
        if (r.top < pin - 1 && r.bottom > pin) at = c
        if (r.top <= third) cur = c
      }
      for (const c of cols) {
        const off = c === at && c !== cur
        if (c.hasAttribute('data-pin-off') !== off) c.toggleAttribute('data-pin-off', off)
        /* pinned and showing: a hairline under it, so the list goes under a clean edge */
        const h = c.querySelector<HTMLElement>(':scope > [data-section-head]')
        const stuck = c === at && c === cur
        if (h && h.hasAttribute('data-stuck') !== stuck) h.toggleAttribute('data-stuck', stuck)
      }
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(run) }
    run()
    document.addEventListener('scroll', on, { capture: true, passive: true })
    window.addEventListener('resize', on)
    return () => {
      document.removeEventListener('scroll', on, { capture: true })
      window.removeEventListener('resize', on)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [ref, key])
}
/** (Dec 8) a part's name — the same for every part of Today (Start with, Talk to, Go to, Do): its sign, its name, how
 *  many, and its one button on the right (Start the calls, the route) */
export const PART_HEAD = 'z-[6] mt-1.5 flex h-14 items-center gap-3 bg-[var(--list-bg,var(--color-canvas))] px-4 pt-1 max-sm:mt-1 max-sm:h-11 max-sm:px-3 max-sm:pt-0'
/** (Dec 8) a line of Today, wide: what · where · when · who — the same columns on every line, Start with's too, spread
 *  evenly over the whole line: where it is about halfway, the day after it, who at the end. Nothing glued to the words
 *  with a big empty gap after it — the same look on every list */
export const LINE_COLS = '@2xl:grid-cols-[minmax(0,2.2fr)_minmax(0,1.4fr)_minmax(0,1fr)] @2xl:gap-x-6'
/** (Dec 8) a part's name in words only — no colored sign: one color on Today (ink), red only for what's late */
export function PartName({ part, label, count, children }: { part: string; label: string; count?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <>
      <span className={cn('shrink-0 whitespace-nowrap font-display text-[1.1875rem] font-semibold leading-6 tracking-[-0.01em] text-ink max-sm:text-[1.0625rem]', part === 'urgent' && 'text-bad-600')} data-part-name={part}>{label}</span>
      {count != null && <span className="shrink-0 whitespace-nowrap text-[0.9375rem] font-medium text-muted tnum max-sm:text-[0.875rem]" data-band-count>{count}</span>}
      {children && <span className="ml-auto flex shrink-0 items-center gap-2">{children}</span>}
    </>
  )
}
/** (Dec 8) on your own Today, Talk to's one button: Start the calls — one person at a time (daycalls) — until everyone's
 *  been called */
function CallsButton({ groups, me }: { groups: Group[]; me: PersonKey }) {
  const s = useStore()
  useCalled((x) => x.n)
  const called = calledToday(me)
  const toCall = groups.filter((g) => !!g.place.talk && !called.includes(g.place.key))
  if (!toCall.length) return <span className="text-[0.875rem] font-medium text-ok-700" data-myday-calls="all">Everyone’s done</span>
  const nCalled = groups.length - toCall.length
  const w = toCall[0].place.talk!
  /* (Dec 8) not always a call (a check-in, in person): "Go through them", one person at a time — the same quiet button
     as Go to's Route */
  return <Button size="sm" variant="ghost" icon={<ArrowRight />} className="-mr-2 text-brand-700 hover:bg-brand-50" onClick={() => s.open({ t: 'daycalls' })} data-myday-start data-myday-calls={`${nCalled}/${groups.length}`}>{nCalled ? `Next: ${talkWho(s, w).name.replace(/^the\s+/i, 'the ')}` : 'Go through them'}</Button>
}
/** (Dec 8) on your own Today, Go to's one button: the job sites in driving order, Google Maps through all of them */
function RouteButton({ lines, me }: { lines: Line[]; me: PersonKey }) {
  const s = useStore()
  const stops = dayPlanOf(s, lines, me).stops.length
  if (!stops) return null
  return <Button size="sm" variant="ghost" icon={<Navigation />} className="-mr-2 text-brand-700 hover:bg-brand-50" onClick={() => s.open({ t: 'daysites' })} data-myday-row="sites">{stops === 1 ? 'Directions' : 'Route'}</Button>
}
/** Talk to · Go to · Do, one under the other — the same on a computer and a phone: each part's name, then (Dec 8) one
 *  box for the part, each person or address a light row in it (their circle and name), everything for them under it;
 *  Do: just its lines. A part with nothing in it isn't there */
function TodaySections({ lines, me, on, showOwner, dayButtons, first, all }: { lines: Line[]; me: PersonKey; on?: Record<string, PersonKey[]>; showOwner?: boolean; /** (Dec 8) your own Today: Start the calls, and the route */ dayButtons?: boolean; /** (Dec 9) what to start with (its key → 1, 2, 3): first in its box */ first?: Map<string, number>
  /** (Dec 9, 22:47) the whole day, the AI's picks on top too — the calls and the route are all of it */ all?: Line[] }) {
  const s = useStore()
  const cols = boardOf(s, lines, me, first)
    .map((c) => ({ ...c, n: c.groups.reduce((k, g) => k + g.lines.length, 0) }))
    .filter((c) => c.n > 0)
  const talkAll = all ? boardOf(s, all, me).find((c) => c.part === 'talk')?.groups : undefined
  /* a box that's one project's (an address, its GC, its client): its lines don't say it again */
  const labelOf = (p: Place) => { const id = p.jobId || (p.talk?.kind === 'gc' || p.talk?.kind === 'client' ? p.talk.jobId : undefined); return id ? s.jobs[id]?.name || '' : p.where || '' }
  const board = React.useRef<HTMLDivElement>(null)
  usePinHandover(board, cols.map((c) => `${c.part}${c.n}.${c.groups.length}`).join())
  return (
    <div ref={board} data-board>
      {cols.map((c) => (
        <section key={c.part} className="scroll-mt-[calc(var(--app-top,0px)+var(--ptop,0px))]" data-board-col={c.part}>
          {/* (Dec 7) its name pinned on top while its lines scroll — you always see which part you're in */}
          <h2 className={cn(PART_HEAD, 'sm:sticky sm:top-[calc(var(--app-top,0px)+var(--ptop,0px))]')} data-section-head>
            <PartName part={c.part} label={TGD_LABEL[c.part]} count={partWords(c.part, c.groups, c.n)}>
              {dayButtons && c.part === 'talk' && <CallsButton groups={talkAll || c.groups} me={me} />}
              {dayButtons && c.part === 'go' && <RouteButton lines={all || lines} me={me} />}
            </PartName>
          </h2>
          <div className={cn(GROUP_BOX, 'mt-0')} data-part-box>
            {c.groups.map((g, i) => {
              /* (Dec 8) someone to talk to about one thing: one line, their name first ("Plumber · Final drain sequence") —
                 a row of their own only for two or more. Less to scroll. (A place keeps its row: its address and the way
                 there) */
              const single = !!g.place.talk && g.place.key !== 'rounds' && g.lines.length === 1
              const head = g.place.part !== 'do' && g.place.key !== 'rounds' && !single
              const lead = single ? leadOf(s, g.place) : undefined
              return (
                /* (Dec 9, 13:23) one hairline between two, the same as between two lines — a full one only over a name */
                <div key={g.place.key} className={cn(i > 0 && head && 'border-t border-line-2')} data-group-box data-board-group={g.place.key} {...(single ? { 'data-group-single': '' } : {})}>
                  {head && <PlaceHead place={g.place} n={g.lines.length} />}
                  <BoardRows lines={g.lines} me={me} label={single && g.place.talk ? '' : labelOf(g.place)} lead={lead} on={on} showOwner={showOwner} person={g.place.talk?.kind === 'person' ? g.place.talk.key : undefined} />
                </div>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
/* ================= (Dec 7) Your day, in order =================
 * On top of your own Today: the day as three steps. The calls first — everyone on Talk to, one button starts them, one
 * person at a time (myday.tsx); then the job sites — every address on Go to and the crews' sites, in driving order,
 * Google Maps through all of them; then the office — what's on Do. Each one goes green once it's done */
export type DayStop = { job: Job; lines: Line[]; round: boolean }
export type DayPlan = { calls: Group[]; called: string[]; stops: DayStop[]; office: Line[] }
export function dayPlanOf(s: Store, lines: Line[], me: PersonKey): DayPlan {
  /* (Dec 9) in the same order as Today shows them: what to start with first */
  const marks = Object.entries(useFirsts.getState().map)
  const cols = boardOf(s, lines, me, marks.length ? new Map(marks.map(([k, m]) => [k, m.n])) : undefined)
  const part = (p: TgdPart) => cols.find((c) => c.part === p)
  const calls = part('talk')?.groups || []
  const called = calledToday(me)
  /* the stops: each address with something there, and the crews' sites when visiting the jobs is on Today */
  const skip = skippedToday(me)
  const stops: DayStop[] = []
  const at = (j: Job) => { let x = stops.find((y) => y.job.id === j.id); if (!x) { x = { job: j, lines: [], round: false }; stops.push(x) } return x }
  ;(part('go')?.groups || []).forEach((g) => {
    if (g.place.key === 'rounds') { roundJobs(s, me).filter((j) => !wentToday(j)).forEach((j) => { at(j).round = true }); return }
    const j = g.place.jobId ? s.jobs[g.place.jobId] : undefined
    if (j && !skip.includes(j.id)) at(j).lines.push(...g.lines)
  })
  return { calls, called, stops, office: part('do')?.groups.flatMap((g) => g.lines) || [] }
}
/** (Dec 7) a line in a few words, as it reads on Today ("Installer pay", "Final review · Revision 2") */
export function lineTitle(s: Store, l: Line): string {
  try {
    if (l.k === 'did') return l.d.title
    if (l.k === 'wait') return todoOf(l.v)
    if (l.k === 'task' || l.k === 'gc') return cleanTitle(l.t.short || l.t.title, s.jobs[l.t.jobId])
    const x = l.x
    if (x.t) return cleanTitle(x.t.short || x.t.title, s.jobs[x.t.jobId])
    if (x.v) return todoOf(x.v)
    if (x.e) return x.e.title
    if (x.vs?.length) return todoOf(x.vs[0].v)
    if (x.kind === 'checkin') return x.ci ? `Check in with ${PEOPLE[x.ci.who]?.short || 'them'}` : 'Check in'
    if (x.kind === 'review') return `Review ${PEOPLE[x.who!]?.short || 'their'}’s to-dos`
    if (x.kind === 'todos') return `${x.ts?.length || 0} to-dos`
    if (x.kind === 'asks') return asksWords(x.ts || [])
    return ({ crew: 'Send the crew list', rounds: 'Visit the jobs', pay: 'Installer pay', bill: 'Progress billing', daily: 'Daily update', dailies: 'Daily updates', trips: 'What to bring to the jobs' } as Record<string, string>)[x.kind] || ''
  } catch { return '' }
}
/** (Dec 7) who a Talk to card is (Your day's calls): their name, their circle, who they are */
export function talkWho(s: Store, w: TalkTo): { name: string; sub: string; face: (size: number) => React.ReactNode } {
  if (w.kind === 'person') return { name: PEOPLE[w.key]?.name || w.key, sub: PEOPLE[w.key]?.roleLabel || (crewInfo[w.key] ? 'Installer' : ''), face: (n) => <Avatar who={w.key} size={n} /> }
  if (w.kind === 'gc' || w.kind === 'client') {
    const job = s.jobs[w.jobId]
    const who = w.kind === 'gc' ? gcNameOf(job) : job?.contacts?.find((c) => /home\s?owner|client|owner/i.test(c.role || ''))?.name || 'The client'
    return { name: who, sub: [w.kind === 'gc' ? 'GC' : 'Client', job?.name].filter(Boolean).join(' · '), face: (n) => <NameDot name={who.replace(/^the\s+/i, '')} size={n} /> }
  }
  const sup = supplierNamed(s.suppliers, w.name)
  return { name: w.name, sub: sup ? (sellsTile(sup) ? 'Tile store' : 'Supplier') : '', face: (n) => <NameDot name={w.name.replace(/^the\s+/i, '')} size={n} /> }
}
/** (Dec 7) Today's lines in a window (Your day): drawn the same as on Today — tick one off, tap one to open it.
 *  `bare`: no box of their own (under a stop on the job sites) */
export function TodayLines({ lines, me, person, label = '', bare }: { lines: Line[]; me: PersonKey; person?: PersonKey; label?: string; bare?: boolean }) {
  return (
    <Viewer.Provider value={me}><BigBands.Provider value={true}><BoardLook.Provider value={true}><PartOf.Provider value="today">
      <section className={cn(bare ? '' : cn(GROUP_BOX, 'mx-0 mt-0 max-sm:mx-0'), '[&>[data-line]:first-child_[data-todo]]:border-t-0')} data-day-lines>
        <BoardRows lines={lines} me={me} label={label} person={person} />
      </section>
    </PartOf.Provider></BoardLook.Provider></BigBands.Provider></Viewer.Provider>
  )
}
/** the day's times, in order, in one slim line over the three parts — "9 AM Walk-through · 12 PM Call Philip · 6 PM
 *  Send the crew list"; tap one: it opens */
type TimeItem = { key: string; at: number; what: string }
function timesOf(s: Store, parts: Part[]): TimeItem[] {
  const out: TimeItem[] = []
  parts.forEach((p) => {
    if (p.key !== 'urgent' && p.key !== 'today') return
    p.lines.forEach((l) => {
      if (l.k !== 'plate') return
      const x = l.x
      if (x.time == null || x.b === 'overdue') return
      if (x.kind === 'meet' && x.e) out.push({ key: l.key, at: x.time, what: x.e.title })
      else if (x.kind === 'task' && x.t && (x.t.at || x.t.repeatAt)) out.push({ key: l.key, at: x.time, what: cleanTitle(x.t.short || x.t.title, s.jobs[x.t.jobId]) })
      else if (x.kind === 'crew') out.push({ key: l.key, at: x.time, what: 'Send the crew list' })
    })
  })
  return out.sort((a, b) => a.at - b.at)
}
function TimeStrip({ items }: { items: TimeItem[] }) {
  const open = (key: string) => (document.querySelector(`[data-line="${CSS.escape(key)}"] [data-todo]`) as HTMLElement | null)?.click()
  return (
    <div className="mx-3 mt-3 flex flex-wrap items-center gap-2 max-sm:mx-2 max-sm:mt-2.5" data-time-strip>
      {items.map((it) => (
        <button key={it.key} type="button" onClick={() => open(it.key)} className="inline-flex min-h-9 max-w-full items-baseline gap-2 rounded-full border border-[#dcd4c7] bg-white px-3.5 py-1.5 text-left transition hover:border-[#bdb6aa]" data-time-item={it.key}>
          <span className="shrink-0 text-[0.8125rem] font-semibold tnum text-ink">{hourLabel(it.at)}</span>
          <span className="min-w-0 break-words text-[0.875rem] leading-5 text-ink-2">{it.what}</span>
        </button>
      ))}
    </div>
  )
}
/** (Dec 7) what to take care of first: urgent, then what's late (the longer, the sooner), a problem, then what nobody
 *  has touched in a week or more — the three most pressing on your Today, each with why. (Dec 8) Everything of yours
 *  on Today is a candidate (scored), for the company's AI to read */
export type FirstPick = { key: string; title: string; where: string; why: string; tone: 'bad' | 'warn'; score: number; open: { t: string; [k: string]: unknown }
  /** for the AI: how late, untouched how long, urgent, a problem, a step of a project */
  late?: number; idle?: number; urgent?: boolean; problem?: boolean; step?: boolean; today?: boolean }
export function firstCandidates(s: Store, lines: Line[]): FirstPick[] {
  const out: FirstPick[] = []
  const lateOf = (x: PlateItem) => (x.b === 'overdue' && x.iso && x.iso < TODAY ? Math.max(1, daysBetween(x.iso, TODAY)) : 0)
  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
  lines.forEach((l) => {
    /* yours: a line of its own, or one pinned on top (urgent) — not one you only watch or wait on */
    const pinned = l.k === 'task' && (l.as === 'pinned' || l.as === 'back')
    if (l.k !== 'plate' && !pinned) return
    const x: PlateItem = l.k === 'plate' ? l.x : { key: l.t.id, b: taskBucket(l.t), iso: taskIso(l.t), kind: 'task', t: l.t }
    const late = lateOf(x)
    if (x.kind === 'task' && x.t) {
      const t = x.t
      const last = isoFromLabel(t.log?.[t.log.length - 1]?.date)
      const idle = last && last < TODAY ? daysBetween(last, TODAY) : 0
      const problem = catOf(t) === 'problem'
      /* what someone marked urgent always comes first */
      const score = (t.urgent ? 1000 : 0) + (late ? 40 + Math.min(late, 30) * 2 : 0) + (problem ? 30 : 0) + (idle >= 7 ? Math.min(idle, 30) : 0)
      const why = t.urgent ? 'Urgent' : late ? `${days(late)} late` : problem ? 'A problem' : idle >= 7 ? `Untouched ${days(idle)}` : ''
      out.push({ key: t.id, title: cleanTitle(t.short || t.title, s.jobs[t.jobId]), where: s.jobs[t.jobId]?.name || '', why, tone: t.urgent || late || problem ? 'bad' : 'warn', score, open: { t: 'task', id: t.id }, late, idle, urgent: !!t.urgent, problem, today: x.b === 'today' })
    } else if (x.kind === 'step' && x.v && x.job) {
      const bad = x.v.state === 'bad'
      const score = (late ? 40 + Math.min(late, 30) * 2 : 0) + (bad ? 30 : 0)
      out.push({ key: `s:${x.job.id}:${x.v.key}`, title: todoOf(x.v), where: x.job.name, why: late ? `${days(late)} late` : bad ? 'A problem' : '', tone: 'bad', score, open: { t: 'step', jobId: x.job.id, k: x.v.key }, late, problem: bad, step: true, today: x.b === 'today' })
    }
  })
  return out.sort((a, b) => b.score - a.score || Number(!!b.today) - Number(!!a.today))
}
export function firstPicks(s: Store, lines: Line[]): FirstPick[] {
  return firstCandidates(s, lines).filter((c) => c.score >= 7).slice(0, 3)
}

/* ---------------- (Dec 8) what to start with, read by the company's AI ----------------
 * The AI reads everything of yours on Today — what it is, where, how late, urgent, a problem, untouched — and picks the
 * three to start with, each with why in a few words (what's at stake). Asked once in a while, not on every change: kept
 * on this device for the day, asked again when what it picked is done (at most every few minutes, a dozen times a day).
 * No AI (the preview, or it didn't answer): the same three by the rules, as before.
 * (Dec 9) no box of its own any more (it said the same lines twice): the three are marked right where they are — 1, 2,
 * 3 from the top, each first in its own box. Why: in its window */
type AiPick = { key: string; why: string }
type AiCache = { picks: AiPick[]; at: number; calls: number; /** (Dec 14) it didn't answer: why (credits, nokey…) */ why?: string }
const aiKey = (me: string) => `tileos-start-ai:${me}:${TODAY}`
const readAi = (me: string): AiCache | null => { try { const v = JSON.parse(localStorage.getItem(aiKey(me)) || 'null'); return v && Array.isArray(v.picks) ? v : null } catch { return null } }
const writeAi = (me: string, v: AiCache) => { try { localStorage.setItem(aiKey(me), JSON.stringify(v)) } catch { /* this device only */ } }
function aiPrompt(name: string, cands: FirstPick[]): string {
  const lines = cands.map((c, i) => `${i + 1}. ${JSON.stringify(c.title)}${c.where ? ` · ${c.where}` : ' · the company'} · ${c.step ? 'a step of getting the project ready' : 'a to-do'}${c.urgent ? ' · marked urgent' : ''}${c.problem ? ' · a problem' : ''}${c.late ? ` · ${c.late} ${c.late === 1 ? 'day' : 'days'} late` : c.today ? ' · due today' : ''}${!c.late && c.idle && c.idle >= 7 ? ` · untouched ${c.idle} days` : ''}`)
  return [
    `You are Tile OS, the assistant of Cobblestone, a tile installation company. This is ${name}'s list for today.`,
    'Pick the 3 he should start with, most pressing first. What matters most: anything marked urgent; what is late (the longer, the worse); a problem on a job; what a crew, an install or a delivery is waiting on; money (a deposit, a bill, a payment); a client or a GC who is waiting.',
    'For each pick, say why in at most 6 plain words, as a short fact, like a label: "Crew starts there tomorrow", "Client is waiting", "Deposit not paid yet". What is at stake, not the date (he sees the date). No "because", no full sentence, no period.',
    'Answer with JSON only, like [{"id":1,"why":"..."}].',
    '',
    ...lines,
  ].join('\n')
}
function aiParse(text: string, cands: FirstPick[]): AiPick[] {
  const m = text.match(/\[[\s\S]*\]/)
  if (!m) return []
  try {
    const arr = JSON.parse(m[0])
    if (!Array.isArray(arr)) return []
    const out: AiPick[] = []
    arr.forEach((x: any) => {
      const c = cands[Number(x?.id) - 1]
      const why = String(x?.why || '').replace(/\s+/g, ' ').trim().replace(/\.$/, '')
      if (c && !out.some((o) => o.key === c.key)) out.push({ key: c.key, why: why.length > 70 ? why.slice(0, 70).replace(/\s+\S*$/, '') : why })
    })
    return out.slice(0, 3)
  } catch { return [] }
}
function useAiPicks(me: PersonKey, cands: FirstPick[]): { picks: AiPick[] | null; reading: boolean; ai: boolean; why?: string } {
  const ask = REAL.ai
  const keys = cands.map((c) => c.key)
  const sig = keys.slice(0, 40).sort().join('|')
  const [st, setSt] = React.useState<{ picks: AiPick[] | null; reading: boolean; why?: string }>(() => ({ picks: readAi(me)?.picks || null, reading: false, why: readAi(me)?.why }))
  React.useEffect(() => {
    if (!ask || cands.length < 2) return
    const was = readAi(me)
    const still = (was?.picks || []).filter((p) => keys.includes(p.key))
    /* what it picked is still there (or it was just asked): no need to ask again */
    if (was && (still.length >= Math.min(3, cands.length) || Date.now() - was.at < 5 * 60_000 || was.calls >= 12)) { setSt({ picks: still.length ? still : null, reading: false, why: still.length ? undefined : was.why }); return }
    let live = true
    const ctl = new AbortController()
    setSt((x) => ({ picks: still.length ? still : x.picks, reading: true }))
    ask(aiPrompt(PEOPLE[me]?.short || 'Yanky', cands.slice(0, 30)), [], ctl.signal, { fast: true })
      .then((text) => { const picks = aiParse(text, cands); writeAi(me, { picks, at: Date.now(), calls: (was?.calls || 0) + 1, ...(picks.length ? {} : { why: 'unread' }) }); if (live) setSt({ picks: picks.length ? picks : null, reading: false, why: picks.length ? undefined : 'unread' }) })
      .catch((e: { code?: string }) => { const why = e?.code === 'cancelled' ? undefined : e?.code || 'error'; writeAi(me, { picks: still, at: Date.now(), calls: (was?.calls || 0) + 1, why }); if (live) setSt({ picks: still.length ? still : null, reading: false, why: still.length ? undefined : why }) })
    return () => { live = false; ctl.abort() }
  }, [sig, me]) // eslint-disable-line react-hooks/exhaustive-deps
  const picks = st.picks ? st.picks.filter((p) => keys.includes(p.key)) : null
  return { picks: picks && picks.length ? picks : null, reading: st.reading, ai: !!ask, why: st.why }
}

/** a line's key as the picks know it (a to-do's id, a step's "s:job:step") */
const lineKeyOf = (l: Line) => (l.k === 'plate' ? l.x.key : l.k === 'task' ? l.t.id : l.key)
/** (Dec 9) one of the three to start with: its number from the top of Today, and why (the AI's words) — on its line */
const FirstMarks = React.createContext<Map<string, FirstMark> | null>(null)
const FirstHere = React.createContext<FirstMark | null>(null)
/** (Dec 9) the rules' three, kept while they're on Today — they don't move about as you work through them (a call noted
 *  isn't "untouched" any more, but it's still the one you started with). What's urgent always comes in first */
/* (each person's own: yours and Yakov's both kept, looked at one after the other) */
const rulesKept = new Map<string, { day: string; keys: string[] }>()
function rulePicks(me: string, cands: FirstPick[]): { key: string; why: string }[] {
  const has = (k: string) => cands.some((c) => c.key === k)
  const was = rulesKept.get(me)
  const kept = was && was.day === TODAY ? was.keys.filter(has) : []
  const keys = Array.from(new Set([...cands.filter((c) => c.urgent).map((c) => c.key), ...kept, ...cands.filter((c) => c.score >= 7).map((c) => c.key)])).slice(0, 3)
  rulesKept.set(me, { day: TODAY, keys })
  return keys.map((key) => ({ key, why: '' }))
}
/** (Dec 9) the three to start with on your own Today: the AI's (what's urgent always first), else the rules' */
function useFirstPicks(s: Store, me: PersonKey, lines: Line[], on: boolean): { picks: { key: string; why: string }[]; byAi: boolean; aiWhy?: string } {
  const cands = on ? firstCandidates(s, lines) : []
  const ai = useAiPicks(me, cands)
  if (!on) return { picks: [], byAi: false }
  if (!ai.picks) return { picks: rulePicks(me, cands), byAi: false, aiWhy: ai.ai && !ai.reading ? ai.why : undefined }
  const urgent = cands.filter((c) => c.urgent && !ai.picks!.some((p) => p.key === c.key)).slice(0, 1).map((c) => ({ key: c.key, why: '' }))
  return { picks: [...urgent, ...ai.picks].filter((p) => cands.some((c) => c.key === p.key)).slice(0, 3), byAi: true }
}
/** (Dec 16) the lines that keep their place on top of Today whatever is picked to start with: what someone made urgent,
 *  what's on everyone's Today, the crew list, and what's set for a time (in its order) */
const fixedFirst = (l: Line) => tierOf(l, new Set()) <= 2
/** (Dec 16) someone's Today: one list, in its order (splitDay) — what's urgent, for everyone, the crew list and what's at
 *  a time first, then the three to start with (the AI's, else the rules'), then the rest as the day goes. No parts, no
 *  boxes inside boxes: the same on anyone's Today (Mine → their name), and in a window too */
function TodayParts({ parts, me, showOwner, className, dayButtons, picks: picksOn }: { parts: Part[]; me: PersonKey; showOwner?: boolean; className?: string; /** your own Today: what's picked to start with marks its windows too */ dayButtons?: boolean
  /** (Dec 10, Jacob: "when I go to Yaakov's or any other's list, I want to see what's suggested") the three to start
   *  with on anyone's Today — one person's, the same as on your own */
  picks?: boolean }) {
  const s = useStore()
  const seen = new Set<string>()
  const all = parts.flatMap((p) => p.lines).filter((l) => { if (seen.has(l.key)) return false; seen.add(l.key); return true })
  const { picks, byAi } = useFirstPicks(s, me, all, !!dayButtons || !!picksOn)
  const marks = new Map<string, FirstMark>()
  picks.filter((p) => all.some((l) => lineKeyOf(l) === p.key)).forEach((p) => marks.set(p.key, { n: marks.size + 1, why: p.why }))
  /* its window says it (and why) */
  const sig = Array.from(marks.entries()).map(([k, m]) => `${k}=${m.n}:${m.why}`).join('|')
  React.useLayoutEffect(() => {
    /* (your own: someone else's picks don't mark your windows) */
    if (!dayButtons) return
    /* a to-do that is a step opens the step's window: that one says it too */
    const map: Record<string, FirstMark> = {}
    marks.forEach((m, k) => { map[k] = m; const t = s.tasks.find((x) => x.id === k); if (t?.step && !t.step.startsWith('*:')) map[`s:${t.step}`] = m })
    useFirsts.setState({ map })
  }, [sig, !!dayButtons]) // eslint-disable-line react-hooks/exhaustive-deps
  /* (Mine → Yakov's: yours come off the windows too) */
  React.useLayoutEffect(() => { if (!dayButtons) return; return () => useFirsts.setState({ map: {} }) }, [!!dayButtons]) // eslint-disable-line react-hooks/exhaustive-deps
  /* (Dec 22, Jacob: "What's the order that you made this? What's the order that goes under?") one order, the one it
     says: Next — the AI's pick, unless something urgent, the crew list or a time that's now comes first — then urgent,
     set times, what the crews need, late, what people are waiting on, the rest (splitDay's order, as it is) */
  const lines = all
  const aiPick = byAi ? Array.from(marks.entries()).sort((a, b) => a[1].n - b[1].n).map(([k]) => all.find((l) => lineKeyOf(l) === k)).find((l): l is Line => !!l) : undefined
  /* (Dec 21, Jacob: "how do I know which one to focus on first? I have to use my own imagination") someone's own Today:
     the first one is a card on top — Next, and why it's first. Then the rest, in their order */
  const head = dayButtons || picksOn ? headOf(lines, me, aiPick) : undefined
  const rest = head ? lines.filter((l) => l !== head) : lines
  const why = head ? whyFirst(s, head, marks.get(lineKeyOf(head))?.why) : ''
  /* (Dec 21, Jacob: "huge… Next… I don't think this is the right way") a computer: no card — Next over its line, and
     its window (open beside the list) says why */
  const wide = useWide()
  const headKey = head ? lineKeyOf(head) : ''
  React.useLayoutEffect(() => {
    if (!dayButtons || !headKey) return
    const st = useFirsts.getState().map
    if (st[headKey]?.next && st[headKey]?.why === why) return
    useFirsts.setState({ map: { ...st, [headKey]: { n: 0, why, next: true } } })
  }, [headKey, why, !!dayButtons]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={className} data-today-parts data-today-one {...(dayButtons || picksOn ? { 'data-first-by': marks.size ? (byAi ? 'ai' : 'rules') : 'none' } : {})}>
      {/* (Dec 21, Jacob: "one task is big, one is small… not premium to work off") Next: a small label over its line —
          the same line as every other one. A phone says why on the label (a computer: its window beside the list) */}
      {/* (Dec 21, 22:33, Jacob: "next… should be a little more visible, like suggested by AI… keep it simple") the AI's
          spark and Next, why beside it — on a phone and a computer — over its line, in a box with the AI's soft edge */}
      {head && (
        <>
          {/* (Dec 23, 21:38, Jacob: "the AI… make it a little more visible") a hair bigger and bolder, its edge stronger */}
          <div className="flex min-w-0 items-center gap-1.5 px-1.5 pb-2 pt-1 text-[0.9375rem] leading-snug max-sm:px-3" data-today-next-label>
            <AiSpark className="h-[1.125rem] w-[1.125rem]" label="" aria-hidden />
            <span className={cn(AI_WORD, 'shrink-0 font-bold')}>Next</span>
            {why && <span className="min-w-0 text-[0.875rem] text-ink-2" data-today-why><span className="text-faint" aria-hidden>· </span>{why}</span>}
          </div>
          <div data-today-head><OneList lines={[head]} me={me} showOwner={showOwner} ai /></div>
        </>
      )}
      {head && rest.length > 0 && <div className="h-4" aria-hidden />}
      {rest.length > 0 && <OneList lines={rest} me={me} showOwner={showOwner} />}
    </div>
  )
}
/** (Dec 21) the one to do next: the first that's yours to do (not one you only watch, not someone else's on everyone's
 *  Today) — something at a time only when its time is near (an hour before, up to two after); else the first line */
function headOf(lines: Line[], me: PersonKey, pick?: Line): Line | undefined {
  const d = new Date()
  const now = d.getHours() * 60 + d.getMinutes()
  const mine = (l: Line) => !(l.k === 'task' && (l.as === 'watch' || (l.as === 'pinned' && l.t.owner !== me)))
  /* (what's urgent — the crew list too — is next whatever its time) */
  const soon = (l: Line) => { const at = lineAt(l); return urgentLine(l) || at >= 1e6 || (at - now <= 60 && now - at <= 120) }
  const first = lines.find((l) => mine(l) && soon(l)) || lines[0]
  /* (Dec 22) the AI's pick is next unless what's first can't wait: urgent, the crew list or the day's visits, everyone's,
     or a time that's now */
  const mustFirst = (l?: Line) => !!l && (urgentLine(l) || lineAt(l) < 1e6 || (l.k === 'plate' && (l.x.kind === 'crew' || l.x.kind === 'rounds')) || (l.k === 'task' && l.as === 'pinned'))
  if (pick && mine(pick) && !mustFirst(first)) return pick
  return first
}
/** (Dec 21) why the first one is first, in a few plain words — the AI's own when it picked it */
function whyFirst(s: Store, l: Line, ai?: string): string {
  /* (Dec 21, 19:42, Jacob: "next because it's 3 days late… sounds a little stupid… use normal words") a short fact */
  if (ai) return ai.replace(/^(first )?because\s+/i, '').replace(/\.$/, '').replace(/^./, (c) => c.toUpperCase())
  /* (Dec 21, 21:40, Jacob: "the first thing every day in Yakov's… urgent, send the crew list… it should stand out") */
  if (l.k === 'plate' && l.x.kind === 'crew') return l.x.b === 'overdue' ? 'Not sent last night' : 'The crews need it for tomorrow'
  if (l.k === 'plate' && l.x.kind === 'rounds') return 'Today’s daily updates'
  /* (Dec 23) urgent: its line has the red tag — not said twice */
  if (urgentLine(l)) return ''
  if (l.k === 'task' && l.as === 'pinned') return 'On everyone’s Today'
  /* (Dec 23) someone's thing at a time, nobody said if it happened */
  if (l.k === 'plate' && l.x.kind === 'noanswer' && l.x.na) return `${PEOPLE[l.x.na.people[0] as PersonKey]?.short || 'They'} didn’t say if it happened`
  if (l.k === 'plate' && l.x.kind === 'crew') return 'The crews need it for tomorrow'
  const at = lineAt(l)
  if (at < 1e6) return `At ${timeLabel(at)}`
  if (l.k === 'plate' && [l.x.t, ...(l.x.ts || [])].some((t) => !!t && t.picked === TODAY)) return 'You moved it to today'
  const late = daysLate(l)
  const lateWords = late === 1 ? '1 day late' : `${late} days late`
  const job = projectKeyOf(l)
  const today = workingOn(s, TODAY).find((c) => c.jobId === job)
  const next = today ? undefined : workingOn(s, nextWorkDay(TODAY)).find((c) => c.jobId === job)
  const c = today || next
  const crew = c ? `${PEOPLE[c.crew as PersonKey]?.short ? `${PEOPLE[c.crew as PersonKey].short}’s crew` : 'The crew'} is there ${today ? 'today' : nextWorkDay(TODAY) === TOMORROW ? 'tomorrow' : dayLongFull(nextWorkDay(TODAY)).split(',')[0]}` : ''
  if (late && crew) return `${lateWords} · ${crew}`
  if (crew) return crew
  if (late) return lateWords.charAt(0).toUpperCase() + lateWords.slice(1)
  if (lineRed(l)) return 'A problem on the job'
  if (l.k === 'plate' && (l.x.kind === 'daily' || l.x.kind === 'dailies')) return 'Due by 5 PM'
  /* due today, nothing more to say: just Next */
  return ''
}
/** (Dec 16) the lines of a one-list, in a box: every line the same (its words, where · when, whose circle, its button) */
function OneList({ lines, me, showOwner, ai }: { lines: Line[]; me: PersonKey; showOwner?: boolean; /** (Dec 21, 22:33) the AI's pick: its soft violet edge */ ai?: boolean }) {
  return (
    <section className={cn(GROUP_BOX, 'mt-0', ai && AI_BOX)} data-group-box data-one-list={lines.length} {...(ai ? { 'data-ai-edge': '' } : {})}>
      <OneRows lines={lines} me={me} showOwner={showOwner} />
    </section>
  )
}
function OneRows({ lines, me, showOwner }: { lines: Line[]; me: PersonKey; showOwner?: boolean }) {
  return (
    <OneLook.Provider value={true}>
      <PartOf.Provider value="today">
        {lines.map((l, i) => (
          <div key={l.key} data-line={l.key} {...(i === 0 ? { 'data-line-first': '' } : {})}>
            <InCard.Provider value={{ label: '', first: true }}><LineOn.Provider value={null}><FirstHere.Provider value={null}><Safe name={`Today line ${l.key}`}><LineRow l={l} me={me} showOwner={showOwner} /></Safe></FirstHere.Provider></LineOn.Provider></InCard.Provider>
          </div>
        ))}
      </PartOf.Provider>
    </OneLook.Provider>
  )
}
/** (Dec 21, 22:33) the box of the AI's pick (Next): a soft violet edge and a faint glow — the rest of the box as every box */
const AI_BOX = 'border-[1.5px] border-transparent shadow-[0_0_0_3px_rgba(120,96,240,.07),0_12px_28px_-16px_rgba(97,64,214,.55)] [background:linear-gradient(180deg,#fbfaff,var(--color-pure))_padding-box,linear-gradient(120deg,#a98ff7,#8c9df4_50%,#84b1f6)_border-box]'
/** (Dec 9, 22:47) what to start with, on top of the whole of Today — one box over every part (a to-do, someone to talk
 *  to, somewhere to go), in the AI's own look: a soft violet, its spark. Each line says its own where (and who, when it's
 *  someone to talk to) — the same lines as below, here only. Why it picked each: in its window */
const AI_EDGE = 'linear-gradient(120deg,#a78bfa,#8b9cf8 48%,#7fb0ff)'
/** (Dec 14) why the AI didn't pick, in a few words — the admin only */
const AI_OFF: Record<string, string> = { credits: 'AI credits used up', nokey: 'AI isn’t switched on', denied: '', busy: '', unread: 'The AI didn’t answer', error: 'The AI didn’t answer' }
const AI_OFF_TIP: Record<string, string> = { credits: 'Add credits in Lovable: Settings → Plans & credits. Till then the rules pick: urgent, late, a problem, untouched.', nokey: 'In Lovable, ask: “Turn on Lovable AI for this project.” Till then the rules pick.', unread: 'It answered, but not in a way the app could read. It asks again in a few minutes.', error: 'It asks again in a few minutes. Till then the rules pick: urgent, late, a problem, untouched.' }
function AiBox({ lines, me, byAi, aiWhy }: { lines: Line[]; me: PersonKey; byAi: boolean; aiWhy?: string }) {
  const s = useStore()
  const label = byAi ? 'Suggested by AI' : 'Start here'
  const off = !byAi && aiWhy && REAL.admin ? AI_OFF[aiWhy] ?? AI_OFF.error : ''
  return (
    <section data-ai-box data-ai-by={byAi ? 'ai' : 'rules'}>
      <h2 className={cn(PART_HEAD, 'gap-2')} data-ai-head>
        <AiSpark className="h-[1.1875rem] w-[1.1875rem]" label={label} aria-hidden />
        <span className="shrink-0 whitespace-nowrap bg-[linear-gradient(90deg,#6d3fd9,#3a5fe0)] bg-clip-text font-display text-[1.1875rem] font-semibold leading-6 tracking-[-0.01em] text-transparent max-sm:text-[1.0625rem]" data-part-name="ai">{label}</span>
        {off && <span className="ml-auto min-w-0 text-right font-sans text-[0.8125rem] font-normal leading-snug text-muted" title={AI_OFF_TIP[aiWhy!] || AI_OFF_TIP.error} data-ai-off={aiWhy}>{off}</span>}
      </h2>
      <div
        className="mx-3 overflow-clip rounded-[1rem] border border-transparent shadow-[0_12px_30px_-22px_rgba(97,64,214,.6)] max-sm:mx-2 [&_[data-row-sep]]:bg-[#e7e2fb] [&_.row-hover:hover]:bg-white/60"
        style={{ background: `linear-gradient(180deg,#fcfbff,#f6f5ff) padding-box, ${AI_EDGE} border-box` }}
        data-ai-lines
      >
        {lines.map((l, i) => {
          const place = placeOfLine(s, l, me)
          const lead = place.talk && place.key !== 'rounds' ? leadOf(s, place) : undefined
          return (
            <div key={l.key} data-line={l.key} data-ai-line={i + 1}>
              <InCard.Provider value={{ label: '', first: i === 0, lead }}><Safe name={`AI line ${l.key}`}><LineRow l={l} me={me} /></Safe></InCard.Provider>
            </div>
          )
        })}
      </div>
    </section>
  )
}
/** each project's lines in one card — the address once, on top, everything for it inside; what isn't one job's (the crew
 *  list, visiting the jobs, installer pay) in the Company card. The card with something late first (each card where
 *  its most pressing line is); inside it, its lines in their order */
function cardsOf(lines: Line[]): { key: string; lines: Line[] }[] {
  const order: string[] = []
  const groups = new Map<string, Line[]>()
  lines.forEach((l) => { const k = projectKeyOf(l); if (!groups.has(k)) { groups.set(k, []); order.push(k) } groups.get(k)!.push(l) })
  return order.map((key) => ({ key, lines: groups.get(key)! }))
}
/** the page's own list (not a list inside a window) */
const BigBands = React.createContext(false)
/** inside one person's list on Everyone's Today: the person is THE band (dark green) — the parts under their name are a
 *  step down (gray, like the projects), and their day has no band of its own */
const InPerson = React.createContext(false)
/** the two bands of a to-do list, the same two as a scope of work's: THE band (dark green) for a part of the list —
 *  Today, For everyone, a day, who it waits on — and the gray band a step under it for each project inside Today (as a
 *  room is inside a floor). They scroll with the list — groups of one or two lines pinned on top only piled up */
function useBandLook() {
  return {
    box: cn(BAND, 'py-1', PX), name: cn(BAND_LABEL, 'whitespace-normal break-words text-left'),
    sub: cn(BAND_SUB, 'min-h-[2.125rem] py-1', PX), subName: cn(BAND_SUB_LABEL, 'whitespace-normal break-words text-left text-[0.875rem] text-ink'),
  }
}
/** (Nov 26) on the page's own list every group is a box of its own: a thin, slightly darker edge around it, its name on
 *  the soft band on top, its lines under it — a little space between one box and the next */
export const GROUP_BOX = 'mx-3 mt-2.5 overflow-clip rounded-[1rem] border border-line bg-pure shadow-[0_1px_2px_rgba(28,27,24,.03)] max-sm:mx-2'
/** one project's lines in the list: its address on top — the soft band, its name in capitals, how many; tap it: the
 *  project — then its lines, a line between each. On the page (Today), the project in a box of its own */
function ProjectCard({ id, label, n, children }: { id?: string; label: string; n: number; children: React.ReactNode }) {
  const s = useStore()
  const look = useBandLook()
  const boxed = React.useContext(BigBands)
  /* the whole address, never cut off — a long one takes a second line in its band */
  return (
    <section data-project-card={id || 'company'} className={boxed ? GROUP_BOX : undefined} data-group-box={boxed ? '' : undefined}>
      <header className={boxed ? cn(look.box, 'border-t-0') : look.sub} data-card-head data-band data-band-level="2">
        {id
          ? <button type="button" onClick={() => s.open({ t: 'job', id })} className={cn(boxed ? look.name : look.subName, 'rounded-sm underline-offset-[0.1875rem] hover:underline')} data-card-label data-card-open={id}>{label}</button>
          : <span className={boxed ? look.name : look.subName} data-card-label>{label}</span>}
        {n > 1 && <BandCount n={n} sub />}
      </header>
      {children}
    </section>
  )
}
/** a list's lines: each project's under its address (Today) — or, under a day or a person (Coming up, Waiting, Done)
 *  and on a list sorted by a column, each line says its own project (once for a run of the same project's lines) */
function Lines({ lines: lines0, me, showOwner, on, byProject }: { lines: Line[]; me: PersonKey; day?: string; showOwner?: boolean; on?: Record<string, PersonKey[]>; byProject?: boolean }) {
  const sort = React.useContext(TodaySort)
  const s = useStore()
  /* Today on the page, sorted by a column: its lines in one box (the projects' boxes when it isn't) */
  const boxed = React.useContext(BigBands) && !!byProject
  const marks = React.useContext(FirstMarks)
  const row = (l: Line, card: { label: string; first: boolean }) => (
    <InCard.Provider key={l.key} value={card}><LineOn.Provider value={on?.[l.key] || null}><FirstHere.Provider value={marks?.get(lineKeyOf(l)) || null}><Safe name={`Today line ${l.key}`}><LineRow l={l} me={me} showOwner={showOwner} /></Safe></FirstHere.Provider></LineOn.Provider></InCard.Provider>
  )
  if (sort || !byProject) {
    /* in the picked order — or each project's lines together — the project said on the first of each run */
    const lines = sort ? sortLines(s, lines0, sort) : cardsOf(lines0).flatMap((c) => c.lines)
    let prev = ''
    return (
      <section data-runs={sort ? 'sorted' : ''} className={boxed ? GROUP_BOX : undefined}>
        {lines.map((l) => {
          const k = projectKeyOf(l)
          const same = k === prev
          prev = k
          return row(l, { label: same ? s.jobs[k]?.name || 'Company' : '', first: !same })
        })}
      </section>
    )
  }
  /* (Dec 3) Today: Talk to · Go to · Do */
  return <TodaySections lines={lines0} me={me} on={on} showOwner={showOwner} />
}
/** which part of the list a line is in — a line in Urgent or For everyone doesn't say it again before its words */
const PartOf = React.createContext('')
/** a part of a list: its name and how many in its band (the same band as Estimates' groups), then its lines. Today's
 *  day has no band (the box on top says it): its projects' addresses are the bands — what's starred, for everyone or
 *  urgent in their own groups above them, what has no day below */
function PartBlock({ p, me, showOwner, lateLink = true, byProject }: { p: Part; me: PersonKey; showOwner?: boolean; lateLink?: boolean; byProject?: boolean }) {
  const s = useStore()
  const look = useBandLook()
  const inPerson = React.useContext(InPerson)
  /* on the page: a part with a name (For everyone, Starred, a day, who it waits on) is a box of its own, like a project's */
  const boxed = React.useContext(BigBands) && !!p.label && !byProject && !inPerson
  return (
    <PartOf.Provider value={p.key}>
    <section data-day={p.day || p.key} data-part={p.key} className={boxed ? GROUP_BOX : undefined} data-group-box={boxed ? '' : undefined}>
      {/* its band — the soft band, its name in capitals and how many. Under a person's own band (Everyone's Today): a
          step down, and the day has none */}
      {p.label && !byProject && (
        <div className={boxed ? cn(look.box, 'border-t-0') : look.sub} data-group-head data-band data-band-level={inPerson ? '2' : '1'} data-group-tone={p.tone || 'neutral'}>
          <h2 className={cn(boxed ? look.name : look.subName, p.key === 'urgent' && '!text-bad-700')}>{p.label}</h2>
          <BandCount n={p.lines.length} sub />
        </div>
      )}
      {/* (Dec 21) what didn't fit on Today: says when it comes */}
      {p.key === 'next' && <p className="px-5 pb-1 pt-2 text-[0.875rem] leading-snug text-muted max-sm:px-4" data-next-says>Today is full. These move onto Today as you finish today’s.</p>}
      {/* (Dec 16) Later's Up next: Today's own list, carried on — the same lines, in its order */}
      {p.key === 'next' || p.key === 'onsite' ? <OneRows lines={p.lines} me={me} showOwner={showOwner} /> : <Lines lines={p.lines} me={me} day={p.day} showOwner={showOwner} on={p.on} byProject={byProject} />}
    </section>
    </PartOf.Provider>
  )
}
/** a list inside a window (someone's list on Team report, what's on nobody's): the same bands and lines, in a box */
function ListBox({ children }: { children: React.ReactNode }) {
  return <div className="overflow-hidden rounded-xl border border-line bg-white"><div className="-mt-px">{children}</div></div>
}

/* ---------------- someone's list, for the admin (Team report → a person) ---------------- */
export const roleOfPerson = (s: Store, p: PersonKey) => (s.team.find((m) => m.key === p)?.role as Role) || 'office'
/** what's on someone's Today — the number on their own phone */
export const theirToday = (s: Store, p: PersonKey) => (p === meOf(s.role) ? todayCount(s, s.role) : countOf(partsOf(s, roleOfPerson(s, p), p, 'today', 'all')))
/** someone's Today, as they see it on their own phone */
export function TheirList({ who }: { who: PersonKey }) {
  const s = useStore()
  const you = who === meOf(s.role)
  const parts = you ? partsOf(s, s.role, null, 'today', 'all') : partsOf(s, roleOfPerson(s, who), who, 'today', 'all')
  const n = countOf(parts)
  return (
    <section className="-mx-6 mb-5 border-b border-line-2 max-sm:-mx-4" data-their-list={who}>
      <div className={cn('flex items-baseline gap-2 pb-2', 'px-6 max-sm:px-4')}>
        <span className="text-[0.9375rem] font-semibold text-ink">{you ? 'Your Today' : `${PEOPLE[who]?.short || 'Their'}’s Today`}</span>
        <span className="text-[0.875rem] font-semibold text-faint tnum" data-their-count>{n}</span>
        <span className="min-w-0 truncate text-[0.8125rem] text-muted">· the same list as on {you ? 'your' : 'their'} phone</span>
      </div>
      {n ? (
        <div className="px-6 pb-4 max-sm:px-4" data-their-cards>
          <Viewer.Provider value={who}><TodayParts parts={parts} me={who} picks className="-mx-3 -mt-3 max-sm:-mx-2 max-sm:-mt-2.5" /></Viewer.Provider>
        </div>
      ) : <div className="px-6 pb-4 text-[0.875rem] text-muted max-sm:px-4">Nothing on it today.</div>}
    </section>
  )
}
/** on nobody's list — a login nobody has, a spot left empty: one line on Team report, so it isn't lost */
export function NobodyLine() {
  const s = useStore()
  const n = countOf(everyoneOf(s, 'today', 'all').nobody)
  if (!n) return null
  return (
    <button onClick={() => s.open({ t: 'nobodylist' })} className={cn('flex min-h-[3rem] w-full items-center gap-3 border-t border-line-2 py-2 text-left transition row-hover', PX)} data-nobody-line>
      <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium text-ink">On nobody’s list</span>
      <span className="text-[0.875rem] font-semibold text-warn-700 tnum">{n}</span>
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
    </button>
  )
}
export function NobodyModal({ level }: { level: number }) {
  const s = useStore()
  const parts = everyoneOf(s, 'today', 'all').nobody
  return (
    <Modal level={level} size="md" onClose={s.close} title="On nobody’s list" sub="For a login nobody has yet. Give each one to someone, or give the login to someone on Team.">
      <div className="pb-2" data-nobody-cards>
        {countOf(parts) > 0 && <TodayParts parts={parts} me={meOf(s.role)} className="px-3 max-sm:px-2" />}
        {!countOf(parts) && <div className="px-6 py-4 text-[0.875rem] text-muted">Nothing. Everything is on someone’s list.</div>}
      </div>
    </Modal>
  )
}

/* ---------------- whose list ---------------- */
/** the admin's pick on Today: whose list — his own, one person's (the same as on their phone), or Everyone (each one's
 *  list under their name, never mixed) — kept while the app is open, from page to page */
export const useTodayWho = create<{ who: PersonKey[]; set: (p: PersonKey[]) => void }>((set) => ({ who: [], set: (who) => set({ who }) }))
type ListOf = { role: Role; person: PersonKey | null; key: PersonKey }
/** whose lists Today shows: yours — or, for the admin, the one picked (or everyone's) */
function listsOf(s: Store, who: PersonKey[]): ListOf[] {
  const me = meOf(s.role)
  const ticked = reportOn(s) ? who.filter((p) => p === me || !!PEOPLE[p]) : []
  if (!ticked.length) return [{ role: s.role, person: null, key: me }]
  return ticked.map((p) => (p === me ? { role: s.role, person: null, key: me } : { role: roleOfPerson(s, p), person: p, key: p }))
}
/** the order a list's parts go in, whatever list they came from */
const partRank = (lists: Part[][], key: string) => Math.min(...lists.map((ps) => { const i = ps.findIndex((x) => x.key === key); return i < 0 ? 99 : i }))
/** a line's hour on today's list (the rest after, in the order they came) */
const lineHour = (l: Line) => (l.k === 'plate' && l.x.kind !== 'crew' && l.x.time != null ? l.x.time : 1e6)
/** several people's lists as one — only to count them (each thing once); the page shows each person's on its own */
function mergeParts(lists: Part[][], keys: PersonKey[] = []): Part[] {
  if (lists.length === 1) return lists[0]
  const out: Part[] = []
  lists.forEach((parts, li) => parts.forEach((p) => {
    let m = out.find((x) => x.key === p.key)
    if (!m) { m = { ...p, lines: [], on: {} }; out.push(m) }
    const into = m
    const on = into.on!
    p.lines.forEach((l) => {
      if (!into.lines.some((y) => y.key === l.key)) into.lines.push(l)
      if (keys[li] && !(on[l.key] ||= []).includes(keys[li])) on[l.key].push(keys[li])
    })
  }))
  out.forEach((p) => { p.lines = p.lines.map((l, i) => ({ l, i })).sort((a, b) => lineHour(a.l) - lineHour(b.l) || a.i - b.i).map((x) => x.l) })
  return out.sort((a, b) => partRank(lists, a.key) - partRank(lists, b.key))
}
/** the parts of the lists picked — one list, or everyone's counted as one */
const partsFor = (s: Store, lists: ListOf[], view: View, job: string) => mergeParts(lists.map((l) => partsOf(s, l.role, l.person, view, job)), lists.map((l) => l.key))
/** the pick in a word: Mine, Yakov's, Everyone */
function whoWords(s: Store, lists: ListOf[], total = 0): string {
  const me = meOf(s.role)
  const name = (k: PersonKey) => (k === me ? 'Mine' : `${PEOPLE[k]?.short || 'Their'}’s`)
  if (lists.length === 1) return name(lists[0].key)
  if (total > 1 && lists.length >= total) return 'Everyone'
  return lists.length <= 3 ? lists.map((l) => name(l.key)).join(' + ') : `${lists.length} people`
}
/** the admin: whose list — one person's (tap a name: only theirs), or more than one (the switch: tick each — each one
 *  shown apart, under its name), or Everyone. The same look as Who does it on a to-do */
function WhoPick() {
  const s = useStore()
  const who = useTodayWho((x) => x.who)
  const set = useTodayWho((x) => x.set)
  const me = meOf(s.role)
  const all = insidePeople(s).length ? [me, ...insidePeople(s).filter((p) => p !== me)] : [me]
  const lists = listsOf(s, who)
  const keys = lists.map((l) => l.key)
  const everyone = all.length > 1 && keys.length >= all.length
  const one = keys.length === 1 ? keys[0] : null
  const lost = countOf(everyoneOf(s, 'today', 'all').nobody)
  const [open, setOpen] = React.useState(false)
  const [many, setMany] = React.useState(keys.length > 1 && !everyone)
  React.useEffect(() => { if (open) setMany(keys.length > 1 && !everyone) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const words = whoWords(s, lists, all.length)
  /* me alone is the plain list (no one picked) */
  const put = (ks: PersonKey[]) => set(ks.length === 1 && ks[0] === me ? [] : all.filter((p) => ks.includes(p)))
  const tap = (p: PersonKey) => {
    if (!many) { put([p]); setOpen(false); return }
    const next = keys.includes(p) ? keys.filter((x) => x !== p) : [...keys, p]
    if (next.length) put(next)
  }
  const flip = () => { if (many) put([keys.includes(me) ? me : keys[0]]); setMany(!many) }
  const dot = (on: boolean) => <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full border', on ? 'border-brand-600 bg-brand-600' : 'border-[#c9ced6] bg-white')}>{on && <span className="h-[0.4375rem] w-[0.4375rem] rounded-full bg-white" />}</span>
  const box = (on: boolean) => <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-[0.3125rem] border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9ced6] bg-white')}>{on && <Check className="h-3 w-3" strokeWidth={3.2} />}</span>
  const row = (on: boolean) => cn('flex min-h-10 w-full items-center gap-3 rounded-lg px-2 text-left text-[0.9375rem] text-ink transition hover:bg-wash', on && !many && 'bg-brand-50/60 font-medium hover:bg-brand-50')
  return (
    <Pop open={open} onOpenChange={setOpen} align="start" width={300} trigger={
      <button type="button" aria-label="Whose list · pick" className={cn('inline-flex h-9 min-w-0 max-w-[18rem] items-center md:shrink-0 gap-2 rounded-full border px-3.5 text-[0.875rem] max-md:gap-1.5 max-md:px-2.5 transition-colors [&_svg]:h-4 [&_svg]:w-4', words !== 'Mine' ? 'border-brand-300 bg-brand-50 font-semibold text-brand-700' : 'border-line bg-white text-ink-2 hover:border-[#cfc9be] hover:bg-[#cdc7bc]')} data-today-who>
        {/* (a phone: the words alone, so All jobs, Mine, the search and Sort fit one line on a small phone) */}
        {/* (Dec 9) their circle too only on a computer: on a phone "Yakov" whole, never "Yak…" */}
        {one && one !== me ? <span className="contents max-md:hidden"><Avatar who={one} size={20} /></span> : !one ? <Users className="shrink-0 text-brand-600 max-md:hidden" /> : <UserRound className="shrink-0 text-faint max-md:hidden" />}
        <span className="min-w-0 truncate" data-today-who-picked={keys.map((k) => (k === me ? 'me' : k)).join(',')}>{words}</span>
        <ChevronDown className="shrink-0 opacity-50" />
      </button>
    }>
      <div className="text-[0.875rem] font-semibold text-ink">Whose list</div>
      <div className="mb-2 mt-0.5 text-[0.8125rem] text-muted">{many ? 'Tick each one. Each list shows apart, under its name.' : 'One person’s, the same as on their phone.'}</div>
      <div className="-mx-1 flex flex-col" role={many ? 'group' : 'radiogroup'} data-who-list>
        {all.map((p) => {
          const on = many ? keys.includes(p) : one === p
          return (
            <button key={p} type="button" onClick={() => tap(p)} className={row(on)} role={many ? 'checkbox' : 'radio'} aria-checked={on} data-who-person={p}>
              {many ? box(on) : dot(on)}<Avatar who={p} size={22} /><span className="min-w-0 flex-1 truncate">{p === me ? 'Mine' : PEOPLE[p]?.name || p}</span>
              <span className="shrink-0 text-[0.8125rem] font-normal tnum text-muted">{p === me ? todayCount(s, s.role) : theirToday(s, p)}</span>
            </button>
          )
        })}
        {all.length > 1 && (
          <button type="button" onClick={() => { put(all); setOpen(false) }} className={cn(row(everyone), 'mt-1 border-t border-line-2 pt-1')} role="radio" aria-checked={everyone} data-who-all>
            {many ? box(everyone) : dot(everyone)}<span className="inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center rounded-full bg-wash-2 text-muted"><Users className="h-3.5 w-3.5" /></span><span className="min-w-0 flex-1">Everyone <span className="font-normal text-muted">· each one apart</span></span>
          </button>
        )}
        {all.length > 2 && (
          <button type="button" role="switch" aria-checked={many} onClick={flip} className="mt-1 flex min-h-10 w-full items-center gap-3 rounded-lg border-t border-line-2 px-2 pt-1 text-left text-[0.875rem] text-ink-2 transition hover:bg-wash" data-who-many>
            <span className={cn('relative inline-flex h-[1.125rem] w-8 shrink-0 rounded-full transition-colors', many ? 'bg-brand-600' : 'bg-[#d5d0c7]')}><span className={cn('absolute top-0.5 h-[0.875rem] w-[0.875rem] rounded-full bg-white shadow-sm transition-all', many ? 'left-[0.9375rem]' : 'left-0.5')} /></span>
            <span className="min-w-0 flex-1">More than one list</span>
          </button>
        )}
        {lost > 0 && <button type="button" onClick={() => { setOpen(false); s.open({ t: 'nobodylist' }) }} className={cn(row(false), 'mt-1 border-t border-line-2 pt-1 text-warn-800')}><UserRound className="h-4 w-4 text-warn-600" /><span className="min-w-0 flex-1">On nobody’s list</span><span className="text-[0.8125rem] tnum">{lost}</span></button>}
      </div>
    </Pop>
  )
}
/** Everyone: one person's list under their name — their circle, their name, how many — the same lines as on their own
 *  phone; the next person after it. Never mixed */
function PersonList({ l, view, job, me, q = '' }: { l: ListOf; view: View; job: string; me: PersonKey; q?: string }) {
  const s = useStore()
  const sort = React.useContext(TodaySort)
  const parts = findIn(s, partsOf(s, l.role, l.person, view, job), q)
  const n = countOf(parts)
  /* (Dec 4) how much each one got done today, next to how much is left */
  const done = view === 'today' && !q ? doneTodayN(s, l.role, l.person, job) : 0
  if (!n) return null
  return (
    <section data-person-list={l.key}>
      {/* whose list: THE band — their circle and name on the dark green, how many; their parts and projects under it
          are the gray bands */}
      <div className={cn(BAND, 'min-h-10', PX)} data-person-band data-band data-band-level="1">
        <Avatar who={l.key} size={22} />
        <b className={BAND_LABEL}>{l.key === me ? 'You' : PEOPLE[l.key]?.name || l.key}</b>
        <span className="text-[0.75rem] font-semibold tnum text-muted" data-person-count>{n}</span>
        {done > 0 && <span className="text-[0.75rem] tnum text-muted" data-person-done>· {done} done</span>}
      </div>
      <InPerson.Provider value={true}>
      <Viewer.Provider value={l.key}>
        <Multi.Provider value={false}>
          <ShowNow.Provider value={false}>
            {view === 'today' && !sort ? <TodayParts parts={parts} me={l.key} className="pb-3" />
              : parts.map((p) => <PartBlock key={p.key} p={p} me={l.key} showOwner={view === 'waiting'} lateLink={l.key === me} byProject={view === 'today' && p.key === 'today'} />)}
          </ShowNow.Provider>
        </Multi.Provider>
      </Viewer.Provider>
      </InPerson.Provider>
    </section>
  )
}

/* ---------------- one job ---------------- */
/** the job picked on Today — kept while the app is open: you're at that job */
export const useTodayJob = create<{ job: string; set: (j: string) => void }>((set) => ({ job: 'all', set: (job) => set({ job }) }))
/** the jobs on your lists (Today, Coming up, Waiting), and how many things of yours on each */
function yourJobs(s: Store, role: Role, person: PersonKey | null = null): Map<string, number> {
  const ids = new Set<string>()
  const add = (id?: string) => { if (id && s.jobs[id]) ids.add(id) }
  ;(['today', 'coming', 'waiting'] as View[]).forEach((v) => partsOf(s, role, person, v, 'all').forEach((p) => p.lines.forEach((l) => {
    if (l.k === 'did') return add(l.d.jobId)
    if (l.k === 'task' || l.k === 'gc') return add(l.t.jobId)
    if (l.k === 'wait') return add(l.job.id)
    const x = l.x
    add(jobOfItem(x)); x.ds?.forEach((d) => add(d.jobId)); x.vs?.forEach((v) => add(v.job.id)); x.ts?.forEach((t) => add(t.jobId))
  })))
  const out = new Map<string, number>()
  ids.forEach((id) => { const n = (['today', 'coming', 'waiting'] as View[]).reduce((k, v) => k + countOf(partsOf(s, role, person, v, id)), 0); if (n) out.set(id, n) })
  return out
}
const byJobName = (a: Job, b: Job) => a.name.localeCompare(b.name, undefined, { numeric: true })
/** pick a job: yours first (what's on your lists), then every other one — type to find any */
export function JobPickModal({ level }: { level: number }) {
  const s = useStore()
  const cur = useTodayJob((x) => x.job)
  const set = useTodayJob((x) => x.set)
  const [q, setQ] = React.useState('')
  const small = useSmall()
  /* the jobs on the lists ticked — each one's, counted together */
  const mine = new Map<string, number>()
  listsOf(s, useTodayWho((x) => x.who)).forEach((l) => yourJobs(s, l.role, l.person).forEach((n, id) => mine.set(id, (mine.get(id) || 0) + n)))
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hit = (j: Job) => { const k = `${j.name} ${j.client} ${j.address}`.toLowerCase(); return words.every((w) => k.includes(w)) }
  const yours = Object.values(s.jobs).filter((j) => mine.has(j.id) && hit(j)).sort(byJobName)
  /* the rest: going projects when nothing's typed — anything at all (an estimate, a finished one) when it is */
  const rest = Object.values(s.jobs).filter((j) => !mine.has(j.id) && (words.length ? hit(j) : !PRICING_STAGES.includes(j.stage) && j.stage !== 'complete')).sort(byJobName)
  const MAX = 60
  const pick = (id: string) => { set(id); s.close() }
  const row = (j: Job, n?: number) => (
    <button key={j.id} type="button" onClick={() => pick(j.id)} aria-pressed={cur === j.id} className={cn('flex min-h-[3.25rem] w-full min-w-0 items-center gap-3 border-t border-line-2 px-6 py-2 text-left transition first:border-t-0 max-sm:px-4', cur === j.id ? 'bg-brand-50' : 'row-hover')} data-pick-job={j.id}>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[0.9375rem] font-semibold text-ink">{j.name}</span>
        <span className="block truncate text-[0.8125rem] text-muted">{[j.client, j.address && j.address !== j.name ? j.address : ''].filter(Boolean).join(' · ')}{PRICING_STAGES.includes(j.stage) ? ' · estimate' : ''}</span>
      </span>
      {n ? <span className="shrink-0 text-[0.875rem] font-semibold text-ink-2 tnum" data-pick-n>{n}</span> : null}
      {cur === j.id && <Check className="h-4 w-4 shrink-0 text-brand-600" />}
    </button>
  )
  const head = (t: string, n?: number) => <div className={cn(BAND, 'px-6 max-sm:px-4')} data-band><span className={BAND_LABEL}>{t}</span>{n != null && <BandCount n={n} />}</div>
  return (
    <Modal level={level} size="md" onClose={s.close} title="Pick a job" sub="See just its things. Your jobs first" bodyClass="px-0 pb-4 pt-0">
      <div className="sticky top-0 z-[1] bg-white px-6 pb-3 pt-1 max-sm:px-4">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input {...(small ? {} : { 'data-autofocus': true })} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a job. Name, address or client" aria-label="Find a job" className="h-11 w-full rounded-[0.625rem] border border-line bg-white pl-9 pr-3 text-[0.9375rem] text-ink outline-none focus:border-brand-300" data-pick-search />
        </label>
      </div>
      {cur !== 'all' && !words.length && (
        <button type="button" onClick={() => pick('all')} className="flex min-h-12 w-full items-center gap-3 border-y border-line-2 px-6 text-left text-[0.9375rem] font-semibold text-brand-700 row-hover max-sm:px-4" data-pick-job="all">
          <Building2 className="h-4 w-4" />All jobs. Everything on your list
        </button>
      )}
      {yours.length > 0 && <section data-pick-yours>{head('Yours', yours.length)}{yours.map((j) => row(j, mine.get(j.id)))}</section>}
      {rest.length > 0 && <section data-pick-rest>{head(words.length ? 'Other jobs' : 'Every other project', rest.length)}{rest.slice(0, MAX).map((j) => row(j))}{rest.length > MAX && <div className="px-6 py-3 text-[0.8125rem] text-muted max-sm:px-4">{rest.length - MAX} more. Type a name or an address to find one.</div>}</section>}
      {!yours.length && !rest.length && <div className="px-6 py-6 text-center text-[0.875rem] text-muted">No job matches “{q}”.</div>}
    </Modal>
  )
}
/** on top of the list: the job you're looking at — all of them, or one with the way into its project */
/** which job: a small list over the button, the same as Whose list — a box to type in on top, All jobs, then only the
 *  jobs with something on your list (how many on each). Typing finds any job at all. Never a long list */
function JobPickPop({ picked }: { picked?: Job }) {
  const s = useStore()
  const cur = useTodayJob((x) => x.job)
  const set = useTodayJob((x) => x.set)
  const who = useTodayWho((x) => x.who)
  const [open, setOpen] = React.useState(false)
  const [q, setQ] = React.useState('')
  const small = useSmall()
  const mine = new Map<string, number>()
  if (open) listsOf(s, who).forEach((l) => yourJobs(s, l.role, l.person).forEach((n, id) => mine.set(id, (mine.get(id) || 0) + n)))
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hit = (j: Job) => { const k = `${j.name} ${j.client} ${j.address}`.toLowerCase(); return words.every((w) => k.includes(w)) }
  const yours = open ? Object.values(s.jobs).filter((j) => mine.has(j.id) && hit(j)).sort(byJobName) : []
  /* typed: any other job that matches — an estimate, a finished one — the first few. (Dec 21, 23:05, Jacob: "I added a
     new project, 1628 Shelton… today, it's not showing up") nothing typed: every other open project too, the newest
     first — a project with nothing on your list yet is still there to pick */
  const others = !open ? [] : words.length ? Object.values(s.jobs).filter((j) => !mine.has(j.id) && hit(j)).sort(byJobName)
    : Object.values(s.jobs).filter((j) => !mine.has(j.id) && !PRICING_STAGES.includes(j.stage) && j.stage !== 'complete').sort(byJobName)
  const SHOW = 8
  const pick = (id: string) => { set(id); setOpen(false); setQ('') }
  const dot = (on: boolean) => <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full border', on ? 'border-brand-600 bg-brand-600' : 'border-[#c9ced6] bg-white')}>{on && <span className="h-[0.4375rem] w-[0.4375rem] rounded-full bg-white" />}</span>
  const rowCls = (on: boolean) => cn('flex min-h-10 w-full min-w-0 items-center gap-3 rounded-lg px-2 text-left text-[0.9375rem] text-ink transition hover:bg-wash', on && 'bg-brand-50/60 font-medium hover:bg-brand-50')
  const row = (j: Job, n?: number) => (
    <button key={j.id} type="button" onClick={() => pick(j.id)} className={rowCls(cur === j.id)} role="radio" aria-checked={cur === j.id} data-pick-job={j.id} title={[j.client, j.address].filter(Boolean).join(' · ')}>
      {dot(cur === j.id)}
      <span className="min-w-0 flex-1 truncate">{j.name}{PRICING_STAGES.includes(j.stage) ? <span className="font-normal text-muted"> · estimate</span> : null}</span>
      {n ? <span className="shrink-0 text-[0.8125rem] font-normal tnum text-muted" data-pick-n>{n}</span> : null}
    </button>
  )
  const head = (t: string) => <div className="px-2 pb-1 pt-2.5 text-[0.75rem] font-semibold text-muted">{t}</div>
  return (
    <Pop open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ('') }} align="start" width={320} trigger={
      <button type="button" aria-label={picked ? `Job: ${picked.name} · pick another` : 'Pick a job'}
        className={cn('inline-flex h-9 min-w-0 max-w-[22rem] items-center md:shrink-0 gap-2 rounded-full border px-3.5 text-[0.875rem] max-md:gap-1.5 max-md:px-2.5 transition-colors [&_svg]:h-4 [&_svg]:w-4', picked ? 'border-brand-300 bg-brand-50 font-semibold text-brand-700' : 'border-line bg-white text-ink-2 hover:border-[#cfc9be] hover:bg-[#cdc7bc]')} data-job-pick>
        <Building2 className={cn('shrink-0 max-md:hidden', picked ? 'text-brand-600' : 'text-faint')} />
        <span className="min-w-0 truncate" data-job-picked={picked?.id || 'all'}>{picked ? picked.name : 'All jobs'}</span>
        <ChevronDown className="shrink-0 opacity-50" />
      </button>
    }>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
        <input {...NO_SUGGEST} autoFocus={!small} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { const first = yours[0] || others[0]; if (first) pick(first.id) } }} placeholder="Find a job" aria-label="Find a job" className="h-10 w-full rounded-[0.625rem] border border-line bg-white pl-9 pr-3 text-[0.9375rem] text-ink outline-none focus:border-brand-300 focus:ring-[0.1875rem] focus:ring-brand-50" data-pick-search />
      </label>
      <div className="-mx-1 mt-1.5 flex max-h-[min(22rem,55vh)] flex-col overflow-y-auto" role="radiogroup" aria-label="Which job" data-pick-list>
        {!words.length && (
          <button type="button" onClick={() => pick('all')} className={rowCls(cur === 'all')} role="radio" aria-checked={cur === 'all'} data-pick-job="all">
            {dot(cur === 'all')}<span className="min-w-0 flex-1">All jobs</span>
          </button>
        )}
        {yours.length > 0 && <section data-pick-yours>{head(words.length ? 'On your list' : 'With something on your list')}{yours.map((j) => row(j, mine.get(j.id)))}</section>}
        {others.length > 0 && <section data-pick-rest>{head(words.length ? 'Other jobs' : 'Every other project')}{(words.length ? others.slice(0, SHOW) : others).map((j) => row(j))}{words.length > 0 && others.length > SHOW && <div className="px-2 py-1.5 text-[0.8125rem] text-muted">{others.length - SHOW} more. Type more of the name</div>}</section>}
        {words.length > 0 && !yours.length && !others.length && <div className="px-2 py-3 text-[0.875rem] text-muted">No job matches “{q.trim()}”.</div>}
      </div>
    </Pop>
  )
}
/* ---------------- find a to-do: type, and the list is only what matches ---------------- */
/** what's typed in the list's search — kept while the app is open */
export const useTodayFind = create<{ q: string; set: (q: string) => void; /** a phone: the search open in the line */ open: boolean; setOpen: (v: boolean) => void }>((set) => ({ q: '', set: (q) => set({ q }), open: false, setOpen: (open) => set({ open }) }))
/** the words a line is found by: what it says, its project (name, address, client), whose it is, who it's with — a
 *  line kept in an older shape (something missing) is still found by what it has, and never stops the search */
function lineWords(s: Store, l: Line): string {
  const jn = (id?: string) => { const j = id ? s.jobs[id] : undefined; return j ? `${j.name} ${j.address || ''} ${j.client || ''}` : '' }
  const pn = (p?: string) => { const x = p ? PEOPLE[p as PersonKey] : undefined; return x ? `${x.name} ${x.short}` : '' }
  const task = (t: Task) => `${t.title || ''} ${t.detail || ''} ${t.where || ''} ${t.waitingOn || ''} ${jn(t.jobId)} ${pn(t.owner)} ${(t.also || []).map(pn).join(' ')}`
  try {
    if (l.k === 'did') return `${l.d.title || ''} ${l.d.where || ''} ${jn(l.d.jobId)} ${pn(l.d.by)}`
    if (l.k === 'task' || l.k === 'gc') return task(l.t)
    if (l.k === 'wait') return `${todoOf(l.v)} ${jn(l.job?.id)} ${pn(l.v.owner)}`
    const x = l.x
    return [
      x.t ? task(x.t) : '',
      x.e ? `${x.e.title || ''} ${x.e.kind === 'walkthrough' ? 'walkthrough' : 'meeting'} ${x.e.with || ''} ${jn(x.e.jobId)} ${(x.e.people || []).map(pn).join(' ')}` : '',
      x.v ? todoOf(x.v) : '',
      x.job ? jn(x.job.id) : '',
      x.d ? `daily update ${jn(x.d.jobId)}` : '',
      x.ds ? `daily updates ${(x.ds || []).map((d) => jn(d.jobId)).join(' ')}` : '',
      x.ts ? `bring to the job ${(x.ts || []).map(task).join(' ')}` : '',
      x.vs ? (x.vs || []).map((y) => `${todoOf(y.v)} ${jn(y.job?.id)}`).join(' ') : '',
      x.ci ? `check in with ${pn(x.ci.who)}` : '',
      ({ crew: 'crew report', rounds: 'visit the jobs', pay: 'installer pay', bill: 'progress billing bill the week', daily: 'daily update', dailies: 'daily updates' } as Record<string, string>)[x.kind] || '',
    ].join(' ')
  } catch { return '' }
}
/** (Dec 7) one word typed against a line's words: in it — or, a longer word, one letter off ("Wilkinson" finds
 *  "1248 Wilkinosn", "Greentree" finds "greentree") */
function wordIn(hay: string, toks: string[], w: string): boolean {
  if (hay.includes(w)) return true
  if (w.length < 5) return false
  return toks.some((t) => Math.abs(t.length - w.length) <= 1 && oneOff(t, w))
}
/** two words the same but for one letter (one added, dropped, changed, or two swapped) */
function oneOff(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}
/** (Dec 7) the card a line is in, in words — "Yakov" finds everything in Yakov's card (his daily updates too), an
 *  address everything under it */
function cardWords(s: Store, l: Line): string {
  try {
    const p = placeOfLine(s, l, meOf(s.role))
    const w = p.talk
    if (w?.kind === 'person') return `${PEOPLE[w.key]?.name || ''} ${PEOPLE[w.key]?.short || ''}`
    if (w?.kind === 'gc') return `gc ${gcNameOf(s.jobs[w.jobId])}`
    if (w?.kind === 'client') return `client ${s.jobs[w.jobId]?.contacts?.find((c) => /home\s?owner|client|owner/i.test(c.role || ''))?.name || ''}`
    if (w?.kind === 'name') return w.name
    const j = p.jobId ? s.jobs[p.jobId] : undefined
    return j ? `${j.name} ${j.address || ''}` : p.where || ''
  } catch { return '' }
}
/** only the lines that match every word typed — the parts with none go */
export function findIn(s: Store, parts: Part[], q: string): Part[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return parts
  return parts.map((p) => ({ ...p, lines: p.lines.filter((l) => { const k = `${lineWords(s, l)} ${cardWords(s, l)}`.toLowerCase(); const toks = k.split(/[^a-z0-9]+/).filter(Boolean); return words.every((w) => wordIn(k, toks, w)) }) })).filter((p) => p.lines.length)
}
/** the search, in the same line as All jobs and Mine — a computer's a box at the end of the line; a phone's a button
 *  there that opens the box across the line (Cancel closes it). Nothing on the list matches: Search everything */
function FindBox({ compact }: { /** (Dec 15) a phone with a job picked: just the magnifier, so the job's name shows whole */ compact?: boolean }) {
  const q = useTodayFind((x) => x.q)
  const set = useTodayFind((x) => x.set)
  const open = useTodayFind((x) => x.open)
  const setOpen = useTodayFind((x) => x.setOpen)
  const small = useSmall()
  if (small) {
    /* (Dec 9) as big as the buttons next to it, and it says what it is */
    if (!open && compact) return <button type="button" onClick={() => setOpen(true)} aria-label="Search to-dos" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-white text-ink-2" data-today-find-open><Search className="h-[1.125rem] w-[1.125rem]" /></button>
    if (!open) return <button type="button" onClick={() => setOpen(true)} aria-label="Search to-dos" className="inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border border-line bg-white px-2.5 text-[0.9375rem] text-ink-2" data-today-find-open><Search className="h-[1.125rem] w-[1.125rem] shrink-0" /><span className="truncate">Search</span></button>
    return (
      <div className="flex min-w-0 flex-1 items-center gap-2" data-today-find>
        <label className="relative block min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input {...NO_SUGGEST} autoFocus value={q} onChange={(e) => set(e.target.value)} placeholder="Search to-dos" aria-label="Search to-dos" className="h-10 w-full rounded-full text-[1rem] border border-line bg-white pl-9 pr-3 text-ink outline-none placeholder:text-faint focus:border-brand-300 focus:ring-[0.1875rem] focus:ring-brand-50" data-today-find-input />
        </label>
        <button type="button" onClick={() => { set(''); setOpen(false) }} className="shrink-0 px-1 text-[0.9375rem] font-semibold text-brand-700" data-today-find-cancel>Cancel</button>
      </div>
    )
  }
  return (
    <label className="relative block w-[15.5rem] min-w-[10.5rem] max-[90rem]:w-[12rem]" data-today-find>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
      <input {...NO_SUGGEST} value={q} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') set('') }} placeholder="Search to-dos" aria-label="Search to-dos" className="h-9 w-full rounded-full border border-line bg-white pl-9 pr-8 text-[0.875rem] text-ink outline-none transition placeholder:text-faint focus:border-brand-300 focus:ring-[0.1875rem] focus:ring-brand-50" data-today-find-input />
      {q && <button type="button" onClick={() => set('')} aria-label="Clear the search" className="absolute right-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-wash hover:text-ink" data-today-find-clear><X className="h-3.5 w-3.5" /></button>}
    </label>
  )
}

function JobBar({ picked, onClear, sort }: { picked?: Job; onClear: () => void; /** a phone: the Sort button */ sort?: React.ReactNode }) {
  const s = useStore()
  const small = useSmall()
  const finding = useTodayFind((x) => x.open)
  /* a phone searching: the box across the whole line */
  if (small && finding) return <div className="flex w-full min-w-0 items-center gap-2" data-today-bar><FindBox /></div>
  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-2 md:flex-nowrap max-md:flex-nowrap max-md:[&>[data-job-pick]]:h-10 max-md:[&>[data-job-pick]]:flex-1 max-md:[&>[data-job-pick]]:justify-center max-md:[&>[data-job-pick]]:max-w-none max-md:[&>[data-today-who]]:h-10 max-md:[&>[data-today-who]]:flex-1 max-md:[&>[data-today-who]]:justify-center max-md:[&>[data-today-who]]:max-w-none" data-today-bar>
      <JobPickPop picked={picked} />
      {picked && <button type="button" onClick={onClear} aria-label="All jobs" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[0.625rem] text-muted hover:bg-wash hover:text-ink" data-job-clear><X className="h-4 w-4" /></button>}
      {/* the admin: whose list — his own, or anyone's */}
      {reportOn(s) && <WhoPick />}

      <span className="flex-1 max-md:hidden" />
      {/* (a phone: not in this line — the job's name shows whole; its things open from the list) */}
      {picked && <button type="button" onClick={() => s.open({ t: 'job', id: picked.id })} className="inline-flex shrink-0 items-center text-[0.875rem] font-semibold text-brand-700 hover:underline max-sm:hidden" data-job-open>Open project<ChevronRight className="ml-0.5 h-4 w-4" /></button>}
      {/* a computer: search the to-dos — only what matches stays */}
      <FindBox compact={!!picked} />
      {sort}
    </div>
  )
}

/** (Dec 8) looking at one other person's list: send them a list of what they still have to do by a day */
function SendListButton() {
  const s = useStore()
  const who = useTodayWho((x) => x.who)
  const me = meOf(s.role)
  if (who.length !== 1 || who[0] === me) return null
  return <button type="button" onClick={() => s.open({ t: 'sendlist', who: who[0] })} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[0.625rem] border border-line bg-pure px-3 text-[0.875rem] font-semibold text-ink-2 transition hover:bg-wash" data-today-sendlist><Send className="h-4 w-4" />Send {PEOPLE[who[0]]?.short || 'them'} a list</button>
}
/** Today / Coming up / Waiting / Done: one clean switch (the picked one a white pill on a soft track), each with its
 *  number — not four boxes */
/** sorting Today: the usual order is by project (a card each); picked here: one list in that order */
const TODAY_SORTS: SortCol[] = [{ k: 'when', label: 'When', kind: 'date' }, { k: 'project', label: 'Project' }, { k: 'todo', label: 'To do' }, { k: 'who', label: 'Who' }]

/** (Dec 3) the Done tab's top: what got done these last seven days — a small bar for each day (today the darkest) and
 *  the week's number big. Something to see, not only a list */
function DoneWeek({ role, person, job }: { role: Role; person: PersonKey | null; job: string }) {
  const s = useStore()
  const days = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i - 6))
  /* (Dec 4) everything done, the same as the list under it — not only to-dos */
  const all = didOf(s, role, person, job, days[0])
  const counts = days.map((d) => all.filter((x) => x.day === d).length)
  const total = counts.reduce((a, b) => a + b, 0)
  const max = Math.max(1, ...counts)
  return (
    <div className="mx-3 my-3 flex items-end gap-7 rounded-xl border border-[#dcd4c7] bg-white px-5 py-4 max-sm:mx-2 max-sm:gap-4 max-sm:px-4" data-done-week={total}>
      <div className="shrink-0 pb-0.5">
        <div className="font-display text-[2rem] font-semibold leading-none tnum text-ink">{total}</div>
        <div className="mt-1.5 text-[0.8125rem] text-muted">done this week</div>
      </div>
      <div className="flex h-[4.5rem] min-w-0 flex-1 items-end gap-2 max-sm:gap-1.5" aria-label={days.map((d, i) => `${dayShort(d)}: ${counts[i]}`).join(', ')}>
        {days.map((d, i) => (
          <div key={d} className="flex min-w-0 flex-1 flex-col items-center gap-1" data-done-day={d} data-done-n={counts[i]}>
            <span className="text-[0.6875rem] font-semibold leading-none tnum text-ink-2">{counts[i] || ''}</span>
            <span className="block w-full max-w-[2.25rem] rounded-[4px]" style={{ height: `${Math.max(4, (counts[i] / max) * 40)}px`, background: d === TODAY ? 'var(--color-ok-600)' : counts[i] ? 'var(--color-ok-300)' : '#ddd5c8' }} />
            <span className={cn('text-[0.6875rem] leading-none', d === TODAY ? 'font-semibold text-ink' : 'text-muted')}>{d === TODAY ? 'Today' : dayShort(d).split(',')[0]}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
/** (Dec 4) how the day is going, on top of Today's list: how many are done, a green bar that fills as things get done,
 *  how many to go. Tap it: what's done, at the end of the list */
function DayProgress({ done, left }: { done: number; left: number }) {
  const total = done + left
  const pct = total ? (done / total) * 100 : 0
  const all = !left && done > 0
  const toDone = () => { window.dispatchEvent(new Event('tileos-open-done')); setTimeout(() => document.querySelector('[data-done-today]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60) }
  return (
    <button type="button" onClick={done ? toDone : undefined} disabled={!done} aria-label={`${done} of ${total} done today`}
      className="mx-3 mt-4 flex w-[calc(100%-1.5rem)] items-center gap-4 rounded-lg px-0.5 py-1 text-left disabled:cursor-default max-sm:mx-2 max-sm:mt-3 max-sm:w-[calc(100%-1rem)] max-sm:gap-3"
      data-day-progress={`${done}/${total}`}>
      <span className={cn('shrink-0 text-[0.9375rem] font-semibold tnum', done ? 'text-ink' : 'text-muted')} data-progress-done>{all ? `All ${done} done` : `${done} done`}</span>
      <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-wash-2" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full bg-ok-600 transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} data-progress-fill />
      </span>
      <span className="shrink-0 text-[0.9375rem] tnum text-muted" data-progress-left>{left ? `${left} to go` : 'Nothing left'}</span>
    </button>
  )
}
/** (Dec 9) a phone: Today · Later · Done in one slim row — (Dec 23, v19) the same strip of tiles as every page's boxes:
 *  thin joints between them, the picked one in its soft color with a line of its color along its bottom */
const SEG_COLOR: Record<string, { tint: string; solid: string }> = { today: { tint: '#eaf0fc', solid: '#2650cf' }, coming: { tint: '#eeeffc', solid: '#4b4fc6' }, done: { tint: '#e9f5ee', solid: '#23854f' } }
function Segments({ items }: { items: { key: string; label: string; count: number; on: boolean; onClick: () => void }[] }) {
  return (
    <div role="tablist" className="grid grid-cols-3 gap-px overflow-hidden rounded-[0.875rem] border border-line bg-line" data-bubbles data-segments>
      {items.map((b) => {
        const c = SEG_COLOR[b.key] || SEG_COLOR.today
        return (
          <button key={b.key} type="button" role="tab" aria-selected={b.on} onClick={b.onClick} data-bubble={b.key}
            className={cn('flex h-11 min-w-0 items-center justify-center gap-1.5 bg-white text-[0.9375rem] transition-colors', b.on ? 'text-ink' : 'text-ink-2 active:bg-wash')}
            style={b.on ? { background: c.tint, boxShadow: `inset 0 -2px 0 ${c.solid}` } : undefined}>
            <span className="whitespace-nowrap"><span className={cn('display-num text-[1.0625rem] font-bold tnum', b.on ? '' : 'text-ink')} style={b.on ? { color: c.solid } : undefined} data-bubble-count>{b.count}</span> <span className="font-medium">{b.label}</span></span>
          </button>
        )
      })}
    </div>
  )
}
/** (Dec 9) a phone: how the day is going — one thin line, green as far as what's done */
function DayLine({ done, left }: { done: number; left: number }) {
  const total = done + left
  return (
    <div className="h-1 overflow-hidden rounded-full bg-black/[.07]" role="progressbar" aria-label={`${done} of ${total} done today`} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} data-day-line={`${done}/${total}`}>
      <div className="h-full rounded-full bg-ok-600 transition-[width] duration-700 ease-out" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
    </div>
  )
}
/** (Dec 4) what got done today, at the end of Today: the same kind of header as Talk to, Go to and Do, then one box — a
 *  green check on each, its words, where, the time, the newest first. Tap one: its window. More than 8: the newest 8,
 *  and Done has them all */
const DONE_SHOW = 8
/** (Dec 8) a part of Today that's folded to one line until it's tapped (Done today, Later today): open or not is kept
 *  on this device */
function useFold(key: string, openOn?: string): [boolean, () => void] {
  const [open, setOpen] = React.useState(() => { try { return localStorage.getItem(key) === '1' } catch { return false } })
  const set = React.useCallback((v: boolean) => { setOpen(v); try { localStorage.setItem(key, v ? '1' : '0') } catch { /* this visit only */ } }, [key])
  React.useEffect(() => {
    if (!openOn) return
    const f = () => set(true)
    window.addEventListener(openOn, f)
    return () => window.removeEventListener(openOn, f)
  }, [openOn, set])
  return [open, () => set(!open)]
}
/** its name, the count, and a chevron — one tap opens or folds it */
function FoldHead({ part, label, count, open, onFlip, attr }: { part: string; label: string; count: React.ReactNode; open: boolean; onFlip: () => void; attr: string }) {
  return (
    <button type="button" onClick={onFlip} aria-expanded={open} className="-mx-1.5 flex min-w-0 items-center gap-3 rounded-lg px-1.5 py-1 text-left transition hover:bg-black/[.03]" {...{ [attr]: '' }}>
      <PartName part={part} label={label} count={count} />
      <ChevronDown className={cn('h-[1.125rem] w-[1.125rem] shrink-0 text-muted transition-transform', open && 'rotate-180')} />
    </button>
  )
}
/** (Dec 8) folded to one line at the end of Today — what's left to do stays open; tap it (or the bar on top) to see
 *  what's done */
function DoneToday({ items, onAll }: { items: Did[]; onAll: () => void }) {
  const [open, flip] = useFold('tileos-done-today-open', 'tileos-open-done')
  return (
    <section className="scroll-mt-[calc(var(--app-top,0px)+var(--ptop,0px)+0.75rem)] md:scroll-mt-[calc(var(--app-top,0px)+var(--bar,0px)+0.75rem)] lg:scroll-mt-[calc(var(--app-top,0px)+var(--head,0px)+var(--bar,0px)+0.75rem)]" data-done-today={items.length} data-done-open={open ? '1' : '0'}>
      {/* (Dec 8) the same name as every part of Today */}
      <h2 className={cn(PART_HEAD, 'mt-3')} data-section-head data-done-head>
        <FoldHead part="done" label="Done today" count={items.length} open={open} onFlip={flip} attr="data-done-toggle" />
      </h2>
      {open && <div className={cn(GROUP_BOX, 'mt-0 [&>[data-line]:first-child_[data-todo]]:border-t-0')} data-group-box>
        {items.slice(0, DONE_SHOW).map((d) => <div key={d.key} data-line={d.key}><Safe name={`Done line ${d.key}`}><DidRow d={d} /></Safe></div>)}
        {items.length > DONE_SHOW && <button type="button" onClick={onAll} className={cn('flex min-h-[3rem] w-full items-center border-t border-line-2 text-left text-[0.875rem] font-semibold text-brand-700 transition row-hover', PX)} data-done-all>See all {items.length}</button>}
      </div>}
    </section>
  )
}
/** "5:25 PM" → minutes into the day */
const minsOf = (at?: string): number | null => { const m = /^(\d{1,2}):(\d{2})\s*([AP])\.?M\.?$/i.exec((at || '').trim()); if (!m) return null; let h = Number(m[1]) % 12; if (m[3].toUpperCase() === 'P') h += 12; return h * 60 + Number(m[2]) }
const lineTask = (l?: Line): Task | undefined => (!l ? undefined : l.k === 'task' ? l.t : l.k === 'plate' && l.x.kind === 'task' ? l.x.t : undefined)
const laterAt = (l?: Line) => lineTask(l)?.at || ''
/** (Dec 8) set for later today: a to-do of today's with a time that hasn't come yet — the minute it's back */
export function laterMins(l: Line, now = new Date()): number | null {
  const t = lineTask(l)
  if (!t || t.state !== 'now' || !t.at) return null
  const iso = l.k === 'plate' ? l.x.iso || isoFromLabel(t.due) : isoFromLabel(t.due)
  if (iso !== TODAY) return null
  const m = minsOf(t.at)
  return m != null && m > now.getHours() * 60 + now.getMinutes() ? m : null
}
/** (Dec 8) Today's list as you work from it: what's set for later today comes out (Later today), soonest first */
export function splitLater(parts: Part[], now = new Date()): { parts: Part[]; later: Line[] } {
  const later: Line[] = []
  const out = parts.map((p) => {
    if (p.key !== 'today') return p
    const keep = p.lines.filter((l) => { if (laterMins(l, now) == null) return true; later.push(l); return false })
    return keep.length === p.lines.length ? p : { ...p, lines: keep }
  })
  later.sort((a, b) => (laterMins(a, now) ?? 0) - (laterMins(b, now) ?? 0))
  return { parts: out, later }
}
/** (Dec 8) set for later today — back in an hour, or a time today that hasn't come: off the list you work from until
 *  its time, then back in it by itself (and the phone says so). Till then: one folded line at the end — how many, and
 *  when the next one's back */
function LaterToday({ lines, me }: { lines: Line[]; me: PersonKey }) {
  const [open, flip] = useFold('tileos-later-today-open')
  const next = laterAt(lines[0])
  return (
    <section data-later-today={lines.length} data-later-open={open ? '1' : '0'}>
      <h2 className={cn(PART_HEAD, 'mt-3')} data-section-head data-later-head>
        <FoldHead part="later" label="Later today" count={<>{lines.length}{next ? <span className="font-normal"> · next at {next}</span> : null}</>} open={open} onFlip={flip} attr="data-later-toggle" />
      </h2>
      {open && <div className={cn(GROUP_BOX, 'mt-0 [&>[data-line]:first-child_[data-todo]]:border-t-0')} data-group-box><OneRows lines={lines} me={me} /></div>}
    </section>
  )
}
/** (Dec 8) Done → at its end, folded: what was deleted lately (30 days) — each with Put back. The admin sees everyone's;
 *  anyone else, what they deleted */
function DeletedLately({ me }: { me: PersonKey }) {
  const s = useStore()
  const [open, flip] = useFold('tileos-deleted-open')
  const boss = s.role === 'owner' || s.role === 'pm'
  const list = (s.trash || []).filter((x) => boss || x.by === me)
  if (!list.length) return null
  const day = (iso: string) => { const d = new Date(iso); return isNaN(+d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }
  return (
    <section className="mt-2" data-deleted-lately={list.length} data-deleted-open={open ? '1' : '0'}>
      <h2 className={cn(PART_HEAD, 'mt-3')} data-section-head data-deleted-head>
        <FoldHead part="deleted" label="Deleted lately" count={<>{list.length}<span className="font-normal"> · kept 30 days</span></>} open={open} onFlip={flip} attr="data-deleted-toggle" />
      </h2>
      {open && (
        <div className={cn(GROUP_BOX, 'mt-0')} data-group-box>
          {list.map((x, i) => (
            <div key={x.id} className={cn('flex min-h-[3.25rem] items-center gap-3 py-2.5', PX, i > 0 && 'border-t border-line-2')} data-deleted-row={x.id}>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[0.96875rem] leading-snug text-ink">{x.title}</span>
                <span className="block text-[0.8125rem] text-muted">{[x.jobId ? s.jobs[x.jobId]?.name : 'Company', `Deleted by ${x.by === me ? 'you' : PEOPLE[x.by]?.short || 'someone'}`, day(x.at)].filter(Boolean).join(' · ')}</span>
              </span>
              <Button size="sm" icon={<RotateCcw />} onClick={() => putBack(x.id)} data-put-back={x.id}>Put back</Button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
/** (Dec 4) nothing left today, and something got done: said calmly, in a box like the others (the bar over it says
 *  how many) — what got done right under it */
function AllDone({ n }: { n: number }) {
  return (
    <div className={cn(GROUP_BOX, 'flex flex-col items-center px-6 py-8 text-center')} data-all-done={n}>
      <span className="check-pop inline-flex h-12 w-12 items-center justify-center rounded-full bg-ok-600 text-white"><Check className="h-6 w-6" strokeWidth={3} /></span>
      <div className="mt-3 text-[1.0625rem] font-semibold text-ink">All done for today</div>
      <div className="mt-1 max-w-sm text-[0.875rem] text-muted">New work lands here the moment it’s yours.</div>
    </div>
  )
}
export function MyTasksPage() {
  const s = useStore()
  const role = s.role
  const t0 = (s.route.tab as string) || 'today'
  /* (Dec 3) Today · Coming up · Done — what you wait on comes back on its day (in Coming up till then), no Waiting list */
  const [view, setView] = React.useState<'today' | 'coming' | 'waiting' | 'done'>(t0 === 'tomorrow' || t0 === 'later' || t0 === 'coming' || t0 === 'waiting' ? 'coming' : t0 === 'done' ? 'done' : 'today')
  const job0 = useTodayJob((x) => x.job)
  const setJob = useTodayJob((x) => x.set)
  /* (Dec 15) a phone at one of our projects: just its things (said on top) */
  useAtJobCheck(role, () => useTodayJob.getState().job, setJob)
  const picked = job0 !== 'all' ? s.jobs[job0] : undefined
  const job = picked ? picked.id : 'all'
  /* whose lists: yours — or, for the admin, the people ticked (each one's list, as on their own phone; several as one) */
  const lists = listsOf(s, useTodayWho((x) => x.who))
  const multi = lists.length > 1
  const me = lists[0].person || meOf(role)
  /* each number is what its list shows — with a job picked, its */
  /* the number on each tab is what you see under it — Everyone: each person's lines added up */
  /* typed in the search: only what matches — and each tab's number is how many match on it */
  const q0 = useTodayFind((x) => x.q).trim()
  const q = q0
  const n = (v: View) => (lists.length > 1 ? lists.reduce((k, l) => k + countOf(findIn(s, partsOf(s, l.role, l.person, v, job), q)), 0) : countOf(findIn(s, partsFor(s, lists, v, job), q)))
  const parts = findIn(s, partsFor(s, lists, view, job), q)
  const found = q ? (view === 'done' ? n('done') : n(view)) : 0
  /* what's done that matches (the Done tab's own count is today's) */
  const doneFound = q ? n('done') : 0
  /* sorted by a column (tap its name; a phone: Sort) — inside each part */
  const sorter = useSort('today')
  /* All jobs, Mine, the search (and a phone's Sort): on a computer the list's own top line, as on Estimates; on a phone
     one line under the boxes on top, pinned with them — the width of the screen, so it's always one line */
  const small = useSmall()
  const filters = (
    <div className="flex w-full min-w-0 flex-1 items-center" data-today-filters>
      {/* (a computer sorts by tapping a column's name; a phone: Sort) */}
      {/* (Dec 7) no Sort: Today is Talk to, Go to, Do — Coming up and Done by the day (few buttons) */}
      <JobBar picked={picked} onClear={() => setJob('all')} />
    </div>
  )
  /* what you finished: its own tab — its number is today's */
  const doneN = lists.reduce((k, l) => k + doneTodayN(s, l.role, l.person, job), 0)
  /* (Dec 4) one person's Today: how the day is going on top, what's done at its end */
  const mineToday = view === 'today' && !multi && !q
  /* (Dec 8) set for later today (back in an hour, a time that hasn't come): off the list you work from — one folded
     line at the end, Later today — and back in it by itself at its time */
  const [, bumpLater] = React.useReducer((x: number) => x + 1, 0)
  const laterSplit = mineToday ? splitLater(parts) : null
  const shown = laterSplit ? laterSplit.parts : parts
  const later = laterSplit ? laterSplit.later : []
  const nextBack = later.length ? laterMins(later[0]) : null
  React.useEffect(() => {
    if (nextBack == null) return
    const d = new Date()
    const ms = ((nextBack - (d.getHours() * 60 + d.getMinutes())) * 60 - d.getSeconds()) * 1000 + 500
    const tm = setTimeout(bumpLater, Math.min(Math.max(ms, 1000), 30 * 60 * 1000))
    return () => clearTimeout(tm)
  }, [nextBack])
  const doneList = mineToday ? didOf(s, lists[0].role, lists[0].person, job, TODAY).filter((d) => d.day === TODAY) : []
  const empty: Record<'today' | 'coming' | 'waiting' | 'done', { title: string; sub: string }> = {
    today: { title: picked ? `Nothing for ${picked.name} today` : 'Nothing due today', sub: n('coming') ? `${n('coming')} for later. See Later.` : 'New work lands here the moment it’s yours.' },
    coming: { title: 'Nothing for later', sub: 'What’s next after Today, tomorrow’s things, and anything with a day after it, show here.' },
    waiting: { title: 'Nothing waiting', sub: 'What you’re watching, and what’s out with the GC or a supplier, waits here until it’s done.' },
    done: { title: 'Nothing done yet', sub: 'What’s finished goes here, by the day it was done. Open one to reopen it.' },
  }

  /* on top: the name, the day, how much is on it (and how much is late — it opens what's late) */
  /* the same boxes on top as every page (Projects, Estimates, POs…): the number, its name, the picked one soft.
     (Dec 9) A phone: one slim switch — the picked one a white pill on a soft track */
  const boxes = small ? (
    <Segments items={[
      { key: 'today', label: 'Today', count: n('today'), on: view === 'today', onClick: () => setView('today') },
      { key: 'coming', label: 'Later', count: n('coming'), on: view === 'coming', onClick: () => setView('coming') },
      { key: 'done', label: 'Done', count: doneN, on: view === 'done', onClick: () => setView('done') },
    ]} />
  ) : (
    <Bubbles row soft items={[
      { key: 'today', label: 'Today', count: n('today'), icon: <CalendarDays />, color: 'blue', on: view === 'today', onClick: () => setView('today') },
      { key: 'coming', label: 'Later', count: n('coming'), icon: <CalendarRange />, color: 'indigo', on: view === 'coming', onClick: () => setView('coming') },
      /* what's finished: today's, then the days before */
      { key: 'done', label: 'Done', count: doneN, icon: <CircleCheckBig />, color: 'green', on: view === 'done', onClick: () => setView('done') },
    ]} />
  )
  /* not grouped by project (sorted by a column, or Coming up, Waiting, Done): each line's project in a column */
  const flatList = view !== 'today'
  /* (Dec 7) a computer: the list on the left, the to-do you picked on the right (lib/dock) — the first one open by
     itself; done, moved or handed on, the next one opens in its place */
  const wide = useWide()
  const split = wide
  const listEl = React.useRef<HTMLDivElement>(null)
  const at = React.useRef(0)
  const [picked0, setPicked] = React.useState<string>('')
  const docked = useStore((x) => x.modals.some((m) => m.dock))
  const over = useStore((x) => x.modals.some((m) => !m.dock))
  /* (Dec 7) closed with its ✕: nothing opens beside the list by itself until you open one */
  const shut = useDockShut()
  /* the lines that open something (not what's done) */
  const rowsOf = () => Array.from(listEl.current?.querySelectorAll<HTMLElement>('[data-todo][role="button"]') || []).filter((r) => !r.classList.contains('row-out') && !r.querySelector('[data-row-done]'))
  const keyOf = (row: Element) => { const l = row.closest('[data-line]')?.getAttribute('data-line'); return l ? `[data-line="${CSS.escape(l)}"] > [data-todo]` : row.getAttribute('data-todo-id') ? `[data-todo-id="${CSS.escape(row.getAttribute('data-todo-id')!)}"]` : '' }
  const touched = (e: React.SyntheticEvent) => {
    touchedList()
    const row = (e.target as Element).closest?.('[data-todo]')
    if (!row || row.querySelector('[data-row-done]')) return
    at.current = Math.max(0, rowsOf().indexOf(row as HTMLElement))
    setPicked(keyOf(row))
  }
  const listProps: React.HTMLAttributes<HTMLDivElement> = {
    onClickCapture: touched,
    onKeyDownCapture: (e) => { if (e.key === 'Enter' || e.key === ' ') touched(e) },
  }
  /* nothing open beside the list: the one where the last one was (the next, once that one's done) — a line that opens
     a big window instead (a project) is skipped */
  React.useEffect(() => {
    if (!split || docked || over || shut) return
    const tm = setTimeout(() => {
      if (useStore.getState().modals.length) return
      const tryAt = (i: number, tries: number) => {
        const rows = rowsOf()
        const row = rows[Math.min(i, rows.length - 1)]
        if (!row) { setPicked(''); return }
        const before = useStore.getState().modals.length
        touchedList()
        row.click()
        const after = useStore.getState().modals
        if (after.length > before && !after[after.length - 1].dock) { useStore.getState().close(); if (tries < 3 && i + 1 < rows.length) tryAt(i + 1, tries + 1) }
      }
      tryAt(at.current, 0)
    }, 420)
    return () => clearTimeout(tm)
  }, [split, docked, over, shut, view, job, q, parts.length]) // eslint-disable-line react-hooks/exhaustive-deps
  /* the page goes: what's beside its list goes with it */
  React.useEffect(() => () => { const st = useStore.getState(); if (st.modals.some((m) => m.dock)) useStore.setState({ modals: st.modals.filter((m) => !m.dock) } as any) }, [])
  const picked1 = split && docked ? picked0 : ''
  /* (Dec 16) how much is late, all of it: on Today and what's next after it (Later) */
  const lateOf = (l: Line) => (l.k === 'plate' ? l.x.b === 'overdue' : l.k === 'task' ? l.as !== 'watch' && taskBucket(l.t) === 'overdue' : false)
  const lateN = view === 'today' && !multi ? parts.reduce((k, p) => k + p.lines.filter(lateOf).length, 0) + (q ? 0 : upNextOf(s, lists[0].role, lists[0].person, job).filter(lateOf).length) : 0
  const title = multi ? (lists.length >= (insidePeople(s).length || 1) ? 'Everyone’s Today' : `Today · ${lists.map((l) => (l.key === meOf(role) ? 'You' : PEOPLE[l.key]?.short || '')).join(' and ')}`) : lists[0].person ? `${PEOPLE[lists[0].person]?.short || 'Their'}’s Today` : 'Today' /* (Dec 25) the page's name is the menu's word, the same as every page */
  /* (Dec 7) the line under the name: the day, and how much is late (it opens what's late) — how many to do is in the
     Today box already */
  const subLine = <span data-today-sub>{TODAY_LABEL}{lateN ? <> · <button type="button" onClick={() => s.open({ t: 'late' })} className="font-medium text-bad-600 hover:underline" data-today-late>{lateN} late</button></> : null}</span>
  const list = (
    <>
      {/* (Dec 2) Who only when the list has more than one person's lines (Everyone, or Waiting: who it's with) — on your
          own list every line is yours, so the column would stand empty */}
      <WhoCol.Provider value={multi || view === 'waiting'}>
      <InJob.Provider value={!!picked}>
      <Viewer.Provider value={multi ? null : me}>
      <Multi.Provider value={multi}>
      <WaitView.Provider value={view === 'waiting'}>
      <TodaySort.Provider value={null}>
      <BigBands.Provider value={true}>
      <FlatCols.Provider value={flatList}>
      <BoardLook.Provider value={true}>
      <div className="@container flex flex-col pb-3 max-sm:pb-2.5" data-list-scope="mine" data-today-list>
        {/* (Dec 15) at a project: you're there, just its things — Show everything */}
        {view === 'today' && !multi && <AtJobLine job={job} onAll={() => setJob('all')} className="px-3 pb-1 pt-2 max-sm:px-0" />}
        {/* (Dec 4) how the day is going: done, a bar that fills, to go */}
        {/* (Dec 23, Jacob: "I like the idea 0 done, 19 to go. Just put it in Today, not all the way on top somewhere") in the list, on top of it */}
      {mineToday && !small && n('today') + doneN > 0 && <DayProgress done={doneN} left={n('today')} />}
        {/* (Dec 3) Done: how much got done this week, day by day — on top, over the list */}
        {view === 'done' && !multi && !q && <DoneWeek role={role} person={lists[0].person} job={job} />}
        {/* the names of the columns (tap one to sort by it) — over the boxes' own columns */}
        {/* Waiting on others, in one line: only what you're waiting for */}
        {view === 'waiting' && n(view) > 0 && !q && <div className={cn('py-2 text-[0.8125rem] leading-snug text-muted', PX)} data-waiting-says>Only what you’re waiting for: things you gave someone or asked for, and things you watch.</div>}
        {/* searching: how many match, on this list */}
        {q && <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-[0.8125rem] text-muted', PX)} data-today-found={found}><span>{found ? `${found} ${found === 1 ? 'to-do matches' : 'to-dos match'} “${q}”` : `Nothing ${view === 'today' ? 'on Today' : view === 'coming' ? 'for later' : view === 'done' ? 'done' : 'waiting'} matches “${q}”`}</span>
          {/* (Dec 7) found on another tab: one tap there */}
          {(['today', 'coming', 'done'] as const).filter((v) => v !== view && (v === 'done' ? doneFound : n(v)) > 0).map((v) => { const k = v === 'done' ? doneFound : n(v); return <button key={v} type="button" onClick={() => setView(v)} className="font-semibold text-brand-700" data-today-found-in={v}>{k} {v === 'today' ? 'on Today' : v === 'coming' ? 'for later' : 'done'}</button> })}
          {!found && <button type="button" onClick={() => s.setPalette(true)} className="font-semibold text-brand-700" data-today-find-all>Search everything</button>}</div>}
        {/* one person's list — or Everyone: each person's under their own name, never mixed. Today: each project under
            its address; Coming up, Waiting, Done: under the day or the person, each line saying its project */}
        {multi ? lists.map((l) => <PersonList key={l.key} l={l} view={view} job={job} me={meOf(role)} q={q} />)
          /* (Dec 3) Today: Talk to · Go to · Do — sorted by a column, one list */
          : !flatList ? <TodayParts parts={shown} me={me} dayButtons={mineToday && !lists[0].person && !picked} picks={mineToday && !picked} />
            : parts.map((p) => <PartBlock key={p.key} p={p} me={me} showOwner={view === 'waiting'} />)}
        {/* (Dec 4) nothing left, something done: All done — else the usual empty */}
        {n(view) === 0 && !q && (mineToday && doneList.length ? <AllDone n={doneList.length} /> : <EmptyState icon={<Check />} title={view === 'today' && doneN ? 'All done for today' : empty[view].title} sub={view === 'today' && doneN ? 'New work lands here the moment it’s yours.' : empty[view].sub} />)}
        {/* (Dec 4) what got done today, at the end of Today: each one, with its green check and its time */}
        {mineToday && later.length > 0 && <LaterToday lines={later} me={me} />}
        {view === 'done' && !multi && !q && <DeletedLately me={me} />}
        {mineToday && doneList.length > 0 && <DoneToday items={doneList} onAll={() => setView('done')} />}
      </div>
      </BoardLook.Provider>
      </FlatCols.Provider>
      </BigBands.Provider>
      </TodaySort.Provider>
      </WaitView.Provider>
      </Multi.Provider>
      </Viewer.Provider>
      </InJob.Provider>
      </WhoCol.Provider>
    </>
  )
  if (split) {
    return (
      <SplitPage
        title={title}
        sub={subLine}
        /* (Dec 23, Jacob: "0 done, 19 to go. The top right, does it belong there?… put it in Today") not up there: in the
           list, on top of it */
        dock="today"
        /* (Dec 7) the same boxes, the same size, as on every other page */
        top={<div data-today-switch>{boxes}</div>}
        toolbar={filters}
        listProps={listProps}
        listRef={listEl}
        side={docked}
      >
        {/* the one opened beside the list: marked on it */}
        {picked1 && <style>{`[data-split-list] ${picked1}{background:#efece6!important}[data-split-list] ${picked1}::before{content:'';position:absolute;z-index:1;left:0;top:6px;bottom:6px;width:3px;border-radius:3px;background:var(--color-forest-700)}[data-split-list] ${picked1} [data-todo-next]{opacity:1}[data-split-list] ${picked1} [data-row-end]:has([data-todo-next]) [data-todo-when]{opacity:0}`}</style>}
        {list}
      </SplitPage>
    )
  }
  return (
    <Page
      title={title}
      phoneTitle
      pinTop
      flatPhone
      sub={subLine}
      top={
        <div className="flex flex-col gap-3 max-md:gap-2" data-today-top>
          <div data-today-switch>{boxes}</div>
          {small && filters}
          {/* (Dec 9) a phone: how the day is going, one thin line under them — it stays on top */}
          {small && mineToday && n('today') + doneN > 0 && <DayLine done={doneN} left={n('today')} />}
        </div>
      }
      /* the list in one box, the same as Estimates and Projects: All jobs, Mine and the search on its top line, then
         Talk to, Go to, Do — a line between every two */
      toolbar={small ? undefined : filters}
    >
      {/* (Dec 7) the parts' pinned names on the list's own paper */}
      <div className="[--list-bg:var(--color-white)] max-md:[--list-bg:transparent]">{list}</div>
    </Page>
  )
}

/** a GC item that's really ours to do (a call to make): a plain to-do for its person, due today */
function gcToTodo(id: string) {
  useStore.getState().commit((st) => {
    const x = st.tasks.find((y) => y.id === id)
    if (!x) return
    x.state = 'now'
    x.due = 'Today'
    x.tone = 'info'
    delete x.waitingOn; delete x.needBy; delete x.followUp; delete x.promised
    ;(x.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(st.role), text: 'Changed to a to-do · ours, not the GC’s' })
  }, 'It’s a to-do now', { sub: 'On their Today, today.' })
}
/** a call (call the GC, ask the client, tell Philip…): its own word (Called, Asked, Told) finishes it in one tap —
 *  nothing to type (Dec 1); what they said can go in a note, if it matters */
export const isCallTask = (t: Pick<Task, 'title' | 'state' | 'waitingOn'>) => t.state !== 'waiting' && isCall(t.title)
/** (Dec 1) the days it can come back on: tomorrow, two work days out, next Monday — the three that are asked for */
/** (Dec 8) in an hour, two, three: the time it is then (to the next 5 minutes) — today, or past midnight tomorrow */
export function inHours(n: number, now = new Date()): { day: string; at: string } {
  let m = Math.ceil((now.getHours() * 60 + now.getMinutes() + n * 60) / 5) * 5
  const day = m >= 1440 ? TOMORROW : TODAY
  m %= 1440
  const h = Math.floor(m / 60)
  return { day, at: `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}` }
}
const HOURS = [1, 2, 3]
/** (Dec 8) back in an hour, two or three — not only another day: today at that time (on Today with its time, and the
 *  phone says so then). Waiting on someone: it's checked again then; anything else: it's set for then */
export function backIn(id: string, n: number, word?: string) {
  const { day, at } = inHours(n)
  const label = day === TODAY ? 'Today' : 'Tomorrow'
  useStore.getState().commit((st) => {
    const x = st.tasks.find((y) => y.id === id)
    if (!x) return
    if (x.state === 'waiting') {
      x.followUp = label
      x.followUps = (x.followUps || 0) + 1
      ;(x.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(st.role), text: `${word || 'Not yet'} · back ${day === TODAY ? '' : 'tomorrow '}at ${at}` })
    } else {
      x.due = label
      ;(x.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(st.role), text: `Time: ${at}` })
    }
    x.at = at
  }, `Back at ${at}`, { tone: 'wait', sub: `It’s back on your Today ${day === TODAY ? '' : 'tomorrow '}at ${at}, and your phone says so then.` })
}
function backChoices(): { iso: string; label: string; hint: string }[] {
  let mon = addDays(TODAY, 1)
  while (dow(mon) !== 1) mon = addDays(mon, 1)
  const days = Array.from(new Set([TOMORROW, workday(addDays(TODAY, 2)), mon, addDays(mon, 7)])).slice(0, 3)
  return days.map((iso) => ({ iso, label: iso === TOMORROW ? 'Tomorrow' : iso === mon && daysBetween(TODAY, iso) > 6 ? 'Next Monday' : dayLongFull(iso).split(',')[0], hint: iso === TOMORROW ? dayShort(iso) : md(iso) }))
}
/** when it comes back to you — the one thing asked: a short list (no boxes to fill in, nothing to type); any other
 *  day: the calendar. Last, when there's nothing left to come back for: that (No need to check · Got the answer) */
function BackMenu({ trigger, onPick, onCalendar, label = 'It comes back to you', open, onOpenChange, last, also, align = 'end', hours }: { trigger: React.ReactNode; onPick: (iso: string) => void; onCalendar: () => void; label?: string; open?: boolean; onOpenChange?: (o: boolean) => void; last?: { label: string; onSelect: () => void }
  /** (Dec 1) another way it goes on (a problem: meet on site) — under the days */ also?: { label: string; icon: React.ReactNode; onSelect: () => void; attr?: string }; align?: 'start' | 'end'
  /** (Dec 8) back in an hour, two or three — over the days */ hours?: (n: number) => void }) {
  return (
    <Menu align={align} width={260} trigger={trigger} open={open} onOpenChange={onOpenChange}>
      <MenuLabel>{label}</MenuLabel>
      {hours && HOURS.map((n) => <MenuItem key={`h${n}`} hint={inHours(n).at} onSelect={() => hours(n)} data-back-hours={n}>{n === 1 ? 'In an hour' : `In ${n} hours`}</MenuItem>)}
      {hours && <MenuSep />}
      {backChoices().map((c) => <MenuItem key={c.iso} hint={c.hint} onSelect={() => onPick(c.iso)} data-back-day={c.label}>{c.label}</MenuItem>)}
      <MenuItem onSelect={onCalendar} data-back-calendar>Another day…</MenuItem>
      {also && <MenuSep />}
      {also && <MenuItem icon={also.icon} onSelect={also.onSelect} {...(also.attr ? { [also.attr]: '' } : {})}>{also.label}</MenuItem>}
      {last && <MenuSep />}
      {last && <MenuItem icon={<Check className="h-4 w-4" />} onSelect={last.onSelect} data-back-done>{last.label}</MenuItem>}
    </Menu>
  )
}
/** the same, with the month to pick from (in the window, with Back) */
function BackPanel({ onPick, title = 'It comes back to you', sub = 'Off your list till that day.' }: { onPick: (iso: string) => void; title?: string; sub?: string }) {
  return (
    <div data-task-panel="wait">
      <div className="text-[0.9375rem] font-semibold text-ink">{title}</div>
      <div className="mt-0.5 text-[0.8125rem] text-muted">{sub}</div>
      <div className="-mx-2 mt-2 flex flex-col">
        {backChoices().map((c) => <button key={c.iso} type="button" onClick={() => onPick(c.iso)} className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 text-left text-[0.9375rem] text-ink transition hover:bg-wash" data-back-day={c.label}><span>{c.label}</span><span className="text-[0.84375rem] text-muted">{c.hint}</span></button>)}
      </div>
      <MonthCal min={TOMORROW} onPick={onPick} className="mt-2 border-t border-line-2 pt-3" />
    </div>
  )
}

/* ---------------- what comes after its button (Dec 1) ----------------
 * Read from its words, so its button does the right thing and it comes back when it has to — nothing to work out, the
 * one thing asked is the day:
 *   told someone to do something ("Tell Philip to remove the pantry") → Told Philip: when to check he did it — that
 *     day it's back as "Did Philip remove the pantry?" (Not yet · Done)
 *   asked something ("Find the lobby tile's lead time") → Asked: when to check for the answer (or it's answered)
 *   a problem ("Floor to high") → Being fixed: when to check it's fixed — or Fixed
 *   a call, anything else → its word, and it's done (Tomorrow moves it) */
export type NextPlan = { k: 'check'; who: string; question: string; /** its own word (Called, Texted) — else Told … */ word?: string } | { k: 'answer'; who?: string; word: string } | { k: 'fix' } | { k: 'see' }
/** what the month (Another day…) is picked for: waiting on someone, still waiting, not yet, or after its button */
export type CalFor = 'wait' | 'still' | 'again' | 'move' | NextPlan['k']
export function planOf(t: Task): NextPlan | undefined {
  if (t.state !== 'now' || isRequest(t) || isGcWait(t)) return undefined
  /* (Dec 3) what comes after it is its kind's: a problem → being fixed; go see → what's next; tell or ask → when to
     check (back as a follow-up); follow up → when to check again. Anything else: its word, and it's done */
  const c = catOf(t)
  if (c === 'problem') return { k: 'fix' }
  if (c === 'see') return { k: 'see' }
  if (c !== 'tell' && c !== 'follow') return undefined
  const a = afterOf(t.title)
  if (a?.kind === 'check') return { k: 'check', who: a.who, question: a.question }
  if (a?.kind === 'answer') return { k: 'answer', who: a.who, word: doneWord(t.title) }
  if (c === 'follow') return { k: 'answer', word: 'Followed up' }
  /* a call, its words not saying who or what to check: Called (Texted…), one tap, and it's done */
  if (nextOf(t.title)?.kind === 'call') return undefined
  /* told, its words not saying who or what to check: Told, then when to check */
  return { k: 'check', who: 'them', question: '', word: 'Told' }
}
/** waiting: on what — told someone (back to check they did it), being fixed, an answer, or just someone */
export function waitKindOf(t: Task): 'check' | 'fix' | 'answer' | 'wait' {
  if (t.tone === 'bad') return 'fix'
  if (t.check) return 'check'
  if (afterOf(t.title)?.kind === 'answer') return 'answer'
  return 'wait'
}
/** its words while it waits, when they're a question: "Did Philip remove the pantry?" */
export const waitTitle = (t: Task) => (t.state === 'waiting' && t.check ? t.check : undefined)
/** where it stands while it waits: "Waiting on Philip", "Being fixed", "Waiting" */
export const waitWords = (t: Task) => (t.coming ? `Coming from ${t.waitingOn || 'the store'}` : t.meet?.date ? `Meeting ${dayLabel(t.meet.date)} ${timeLabel(t.meet.start)}` : t.tone === 'bad' ? 'Being fixed' : t.waitingOn ? `Waiting on ${t.waitingOn}` : 'Waiting')
/** (Dec 1) meet about it (a problem: on site): the meeting form, its project and words filled in — once the meeting is
 *  set, the to-do waits for that day */
export function meetAbout(t: Task) {
  useStore.getState().open({ t: 'record', jobId: t.jobId, type: 'meeting', title: `${t.tone === 'bad' ? 'On site' : 'Meeting'}: ${t.short || t.title}`, forTask: t.id } as any)
}
const PRONOUN = /^(him|her|them|he|she|they)$/i
const toldWord = (who: string) => (who.length <= 16 ? `Told ${who}` : 'Told')
const planWord = (p: NextPlan) => (p.k === 'check' ? p.word || toldWord(p.who) : p.k === 'answer' ? p.word : p.k === 'see' ? 'Been there' : 'Being fixed')
const planAsk = (p: NextPlan | { k: 'again' }) => (p.k === 'check' ? `When to check ${PRONOUN.test(p.who) ? 'it’s done' : `${p.who} did it`}` : p.k === 'answer' ? 'When to check for the answer' : p.k === 'fix' ? 'When to check it’s fixed' : p.k === 'see' ? 'What’s next' : 'When to check again')
/** "tomorrow", "Thursday", "Dec 14" — for the pop-up */
const backWords = (iso: string) => (iso === TOMORROW ? 'tomorrow' : daysBetween(TODAY, iso) < 7 ? dayLongFull(iso).split(',')[0] : md(iso))
/** its part is done: it waits, and on the day picked it's back on its person's Today, asking */
function nextThen(id: string, plan: Exclude<NextPlan, { k: 'see' }> | { k: 'again' }, iso: string) {
  const day = pickedLabel(iso)
  const when = backWords(iso)
  const word = plan.k === 'again' ? 'Not yet' : planWord(plan)
  const sub = plan.k === 'check' ? `Back ${when} to check it’s done.` : plan.k === 'answer' ? `Back ${when} to check for the answer.` : plan.k === 'fix' ? `Back ${when} to check it’s fixed.` : `Back ${when} to check again.`
  useStore.getState().commit((st) => {
    const x = st.tasks.find((y) => y.id === id)
    if (!x) return
    x.state = 'waiting'
    x.followUp = day
    delete x.at
    if (plan.k !== 'again') delete x.meet
    if (plan.k === 'check') { if (PRONOUN.test(plan.who)) delete x.waitingOn; else x.waitingOn = plan.who; if (plan.question) x.check = plan.question; else delete x.check }
    else if (plan.k === 'answer') { if (plan.who && !PRONOUN.test(plan.who)) x.waitingOn = plan.who; else delete x.waitingOn; delete x.check }
    else if (plan.k === 'fix') { delete x.waitingOn; delete x.check }
    else x.followUps = (x.followUps || 0) + 1
    ;(x.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(st.role), text: `${word} · back ${day}` })
  }, word, { tone: 'wait', sub })
}
/** (Dec 3) went to see it: what's next — it's done, or it moves on in its own kind: tell or ask someone, a crew to book,
 *  something to order, a problem. It stays on Today (its words can be changed in its window) */
function wentThen(id: string, next: Cat | 'done') {
  const st = useStore.getState()
  if (next === 'done') { st.completeTask(id, 'Been there'); return }
  st.commit((x) => {
    const y = x.tasks.find((z) => z.id === id)
    if (!y) return
    y.cat = next
    if (next === 'problem') y.tone = 'bad'
    y.due = 'Today'
    ;(y.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(x.role), text: `Been there · next: ${CAT_ONE[next]}` })
  }, `Been there · next: ${CAT_ONE[next]}`, { sub: 'Still on your Today.' })
}
const SEE_NEXT: [Cat | 'done', string, string][] = [['done', 'All good. Done', 'Nothing more to do'], ['tell', 'Tell or ask someone', 'The GC, a crew, the client'], ['crew', 'Book a crew', 'Someone has to come do it'], ['material', 'Order something', 'Something has to come'], ['problem', 'It’s a problem', 'Something’s wrong']]
function SeeButton({ t, row, tile, onDone }: { t: Task; row?: boolean; tile?: boolean; onDone?: () => void }) {
  return (
    <Menu align={tile ? 'start' : 'end'} width={280} trigger={row ? <Button size="sm" className={TBTN} data-row-act="next-see">Been there</Button> : <WinTile main menu icon={<Check />} data-task-next="see">Been there</WinTile>}>
      <MenuLabel>What’s next?</MenuLabel>
      {SEE_NEXT.map(([k, label, hint]) => <MenuItem key={k} hint={hint} onSelect={() => { wentThen(t.id, k); onDone?.() }} data-see-next={k}>{label}</MenuItem>)}
    </Menu>
  )
}
/** its button when something comes after it (Told Philip, Asked, Being fixed): when to check — and, last, that
 *  nothing's left (No need to check · Got the answer). On a line (small) or at the bottom of its window */
function NextButton({ t, plan, row, tile, onCalendar, onDone }: { t: Task; plan: NextPlan; row?: boolean; /** (Dec 1) the main tile under a window's name */ tile?: boolean; onCalendar: () => void; onDone?: () => void }) {
  if (plan.k === 'see') return <SeeButton t={t} row={row} tile={tile} onDone={onDone} />
  const word = planWord(plan)
  const last = plan.k === 'check' ? { label: 'No need to check. Done', onSelect: () => { useStore.getState().completeTask(t.id, word); onDone?.() } }
    : plan.k === 'answer' && !tile ? { label: 'Got the answer. Done', onSelect: () => { useStore.getState().completeTask(t.id); onDone?.() } } : undefined
  /* a problem: meeting on site is a way it goes on too (in a window it's a tile of its own) */
  const also = plan.k === 'fix' && !tile ? { label: 'Meet on site…', icon: <CalendarPlus className="h-4 w-4" />, onSelect: () => meetAbout(t), attr: 'data-meet-site' } : undefined
  return (
    <BackMenu label={planAsk(plan)} last={last} also={also} onPick={(iso) => { nextThen(t.id, plan as Exclude<NextPlan, { k: 'see' }>, iso); onDone?.() }} onCalendar={onCalendar} align={tile ? 'start' : 'end'}
      trigger={row
        ? <Button size="sm" className={TBTN} data-row-act={`next-${plan.k}`}>{word}</Button>
        : tile ? <WinTile main menu icon={plan.k === 'fix' ? <Hourglass /> : <Check />} data-task-next={plan.k}>{word}</WinTile>
          : <Button variant="primary" className="max-sm:flex-1" icon={plan.k === 'fix' ? <Hourglass /> : <Check />} data-task-next={plan.k}>{word}<ChevronDown className="-mr-1 h-4 w-4 opacity-80" /></Button>} />
  )
}

/** (Dec 1) one more touch-up on this same list, typed right on it: Enter adds it (and the next one can be typed) — the
 *  same person and day as the others. Its photo: on its line's ··· once it's there */
function AddTouchup({ taskId }: { taskId: string }) {
  const [on, setOn] = React.useState(false)
  const [text, setText] = React.useState('')
  const add = () => { const v = text.trim(); if (!v) return; addTouchups(taskId, [v], { quiet: true }); setText('') }
  if (!on) return (
    <button type="button" onClick={() => setOn(true)} className="flex min-h-11 w-full items-center gap-2.5 border-t border-line-2 px-6 text-left text-[0.875rem] font-medium text-muted transition hover:bg-wash hover:text-brand-700 max-sm:px-4 sm:min-h-9" data-touchup-add>
      <Plus className="h-4 w-4" />Add a touch-up
    </button>
  )
  return (
    <div className="flex min-h-11 items-center gap-2.5 border-t border-line-2 px-6 py-1 max-sm:px-4 sm:min-h-9 sm:py-0.5" data-touchup-adding>
      <span className="h-5 w-5 shrink-0 rounded-full border-[0.09375rem] border-[#cfc9be]" aria-hidden />
      <input autoFocus value={text} onChange={(e) => setText(e.target.value)} aria-label="A touch-up" placeholder="Master bath. Caulk around the tub"
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add() } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setText(''); setOn(false) } }}
        onBlur={() => { add(); setOn(false) }}
        className="h-10 min-w-0 flex-1 bg-transparent text-[0.9375rem] text-ink outline-none placeholder:text-faint sm:h-8" data-touchup-input />
      {text.trim() && <Button size="sm" variant="primary" onMouseDown={(e) => e.preventDefault()} onClick={add} data-touchup-save>Add</Button>}
    </div>
  )
}
/** followed up, still waiting: off the list again until the day picked */
function followedUp(id: string, iso: string) {
  const day = pickedLabel(iso)
  useStore.getState().commit((st) => {
    const x = st.tasks.find((y) => y.id === id)
    if (!x) return
    x.followUp = day
    x.followUps = (x.followUps || 0) + 1
    delete x.at
    ;(x.log ||= []).push({ date: NOW, who: meOf(st.role), text: `Still waiting · back ${day}` })
  }, 'Still waiting', { tone: 'wait', sub: `It comes back on your Today ${/^tomorrow$/i.test(day) ? 'tomorrow' : 'on ' + day}.` })
}

/** words only, for telling two sayings are the same ("Floor to high" · "floor to high.") */
const plainWords = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
/** couldn't reach them: a line in its history, and it's back on the list tomorrow — the pop-up says so */
function noAnswer(id: string) {
  useStore.getState().commit((st) => {
    const x = st.tasks.find((y) => y.id === id)
    if (!x) return
    x.due = 'Tomorrow'
    ;(x.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(st.role), text: 'No answer · back tomorrow' })
  }, 'No answer. It’s back tomorrow', { sub: 'On your Today tomorrow, to try again.' })
}

/** a thin line where "now" falls among today's times */
function NowLine({ min }: { min: number }) {
  return (
    <div className={cn('relative flex items-center gap-2 border-t border-line-2 py-1', PX)} aria-label="Now">
      <span className="text-[0.6875rem] font-semibold text-brand-600 tnum">Now {timeLabel(min - (min % 5))}</span>
      <span className="h-px flex-1 bg-brand-200" />
    </div>
  )
}

/* ================= one task: what it is, who has it, the one thing to do ================= */
/** where a task came from: what in the flow made it, or who asked for it — and when */
export function taskOrigin(t: Task): string {
  const first = (t.log || [])[0]
  const said = first?.text ? ` · ${first.text.charAt(0).toLowerCase()}${first.text.slice(1)}` : ''
  if (first?.who === 'system') return `Created by Tile OS · ${first.date}${said}`
  if (t.by && PEOPLE[t.by]) return `Asked by ${PEOPLE[t.by].short}${first ? ` · ${first.date}` : ''}`
  if (first && PEOPLE[first.who as PersonKey]) return `Added by ${PEOPLE[first.who as PersonKey].short} · ${first.date}`
  return ''
}
/** someone else's task: remind them — it pops up on their screen — and, when it's late, it counts as checking in. For
 *  whoever reminded, it's off their Today now and back tomorrow if it still isn't done: nothing left to stare at, nothing
 *  lost */
/** a reminder for a line that has none of its own (the crew list, the daily updates, the pickup list…): to its person's
 *  phone (with notifications on) and their Messages; tapped, it opens that thing */
/* ---------------- (Dec 9) urgent, for an every-day line on someone's Today ----------------
 * The crew list, the daily updates, visiting the jobs, installer pay aren't to-dos of their own — they come back every
 * day — so they had no Urgent. Now the admin, looking at someone's list, taps one: Remind them, or Urgent — on top of
 * their Today, in bold, for that day (sent or done, it's off their Today anyway). They get a note either way */
/** the every-day lines that can be made urgent for someone */
const EVERYDAY = new Set(['crew', 'daily', 'dailies', 'rounds', 'pay', 'bill', 'trips'])
/** which line it is, the same every day it's there: a daily update is "the daily updates", whichever day or project */
export const hotId = (x: Pick<PlateItem, 'kind' | 'key'>) => (x.kind === 'daily' || x.kind === 'dailies' ? 'daily' : ['crew', 'rounds', 'pay', 'bill'].includes(x.kind) ? x.kind : x.key)
export const isHot = (s: Pick<Store, 'rules'>, who: string | null | undefined, id: string) => !!who && s.rules.hot?.[`${who}|${id}`]?.on === TODAY
export function setHot(who: PersonKey, id: string, what: string, on: boolean, open?: { t: string; [k: string]: any }, jobId?: string) {
  const st = useStore.getState()
  const me = meOf(st.role)
  const name = PEOPLE[who]?.short || 'them'
  st.commit((x) => {
    /* what's from more than a week ago goes */
    const m = Object.fromEntries(Object.entries(x.rules.hot || {}).filter(([, v]) => v.on >= addDays(TODAY, -7)))
    if (on) m[`${who}|${id}`] = { by: me, on: TODAY }
    else delete m[`${who}|${id}`]
    x.rules.hot = m
    if (on && who !== me) x.notices.unshift({ id: 'nu' + Date.now().toString(36), jobId, text: `${PEOPLE[me]?.short || 'Someone'} made it urgent: ${what}`, when: 'Just now', kind: 'field', unread: true, open, for: [who] })
  }, on ? 'Urgent' : 'Not urgent', { sub: on ? `On top of ${name}’s Today, in bold, today. ${name} got a note.` : `Back with the others on ${name}’s Today.`, undo: false })
}
/** the line's item, for its row: which every-day line it is */
const PlateHere = React.createContext<PlateItem | null>(null)
/** (Dec 9) an every-day line on someone else's Today: Remind them, make it urgent, or open it */
export function TheirLineModal({ who, id, what, kind, when, late, sub, open, jobId, level }: { who: PersonKey; id: string; what: string; kind?: string; when?: string; late?: boolean; /** what it's about, in a few words (which projects) */ sub?: string; open?: { t: string; [k: string]: any }; jobId?: string; level: number }) {
  const s = useStore()
  const on = isHot(s, who, id)
  const name = PEOPLE[who]?.short || 'them'
  return (
    <Modal
      level={level}
      size="md"
      side
      onClose={s.close}
      header={
        <WinHead
          kind={{ icon: <ListTodo />, label: kind || 'Every day' }}
          place={jobId && s.jobs[jobId] ? s.jobs[jobId].name : 'Company'}
          title={what}
          sub={sub || undefined}
          who={who}
          whoText={PEOPLE[who]?.short || who}
          state={when || undefined}
          tone={late ? 'late' : undefined}
          urgent={{ on, toggle: () => setHot(who, id, what, !on, open, jobId) }}
          attrs={{ 'data-their-line': id }}
          actions={<>
            <WinTile main icon={<BellRing />} onClick={() => { remindLine(who, what, open, jobId); s.close() }} data-their-remind>Remind {name}</WinTile>
            {open && <WinTile icon={<ArrowRight />} onClick={() => s.swap(open as Parameters<typeof s.swap>[0])} data-their-open>Open it</WinTile>}
          </>}
        />
      }
    >{null}</Modal>
  )
}
export function remindLine(person: PersonKey, what: string, open?: { t: string; [k: string]: any }, jobId?: string) {
  const st = useStore.getState()
  const me = meOf(st.role)
  st.commit((x) => {
    x.notices.unshift({ id: 'nm' + Date.now().toString(36), jobId, text: `${PEOPLE[me]?.short || 'Someone'} reminded you: ${what}`, when: 'Just now', kind: 'field', unread: true, open, for: [person] })
  }, `Reminder sent to ${PEOPLE[person]?.short || 'them'}`, { sub: 'It’s in their Messages, and on their phone when notifications are on.', undo: false })
}
function remindTask(t: Task) {
  const st = useStore.getState()
  const me = meOf(st.role)
  const late = taskBucket(t) === 'overdue' || (t.state === 'waiting' && (isoFromLabel(t.followUp) || '9') < TODAY)
  const mine = t.owner === me
  st.commit((x) => {
    const y = x.tasks.find((z) => z.id === t.id)
    if (!y) return
    y.nudge = { by: me, at: Date.now().toString(36), day: TODAY }
    if (late) y.checkIn = { by: me, day: TODAY }
    if (!mine) y.quiet = { ...(y.quiet || {}), [me]: TOMORROW }
    ;(y.log ||= []).push({ date: NOW, who: me, text: `Reminded ${PEOPLE[y.owner]?.short || ''}` })
  }, `Reminder sent to ${PEOPLE[t.owner]?.short || 'them'}`, { sub: mine ? 'It pops up on their screen, and it’s on their Today.' : 'It pops up on their screen. It’s off your Today. Back tomorrow if it isn’t done.', undo: false })
}
/** off my Today for now: I reminded its person — it's back tomorrow if it isn't done */
export const quietForMe = (t: Task, me: PersonKey | null) => !!me && (t.quiet?.[me] || '') > TODAY
/** (Dec 7) a to-do's touch-ups in order: to fix, then fixed and to check, then checked */
const TOUCH_ORDER: Record<string, number> = { verify: 1, verified: 2 }

/* ================= one task: the same window as a step — what it is, whose it is, when =================
 * On top (the same as every window): the project, the task, whose it is and when. Under it what it's about and the
 * newest note — every note one tap away. No sentences explaining how it works. At the bottom: yours — Done (or its own
 * button), Not today, Waiting on someone; someone else's — Remind them, Watch it (you hear when it moves, and if it
 * isn't done on its day it's on your Today), and the admin can take it over. Changing the task itself is in ··· : its
 * person moves its day; the admin also hands it to someone else, sets who follows it and puts it on everyone's Today. */
export function TaskModal({ id, level, ordered, follow, cal, reply, inbox }: { id: string; level: number; /** (Dec 7) opened from what someone wrote (the Inbox): the box says "Write back to …" */ reply?: string; /** (Dec 7) opened from this update in the Inbox: Archive beside ··· */ inbox?: string; /** (was: opened from its line's Called button — a call is done in one tap now) */ call?: boolean; /** opened from its line's button (Ordered): who brings it and when it should be there — then it waits for it */ ordered?: boolean; /** opened from its line's button (Follow up): what they said, and when it's back */ follow?: boolean
  /** (Dec 1) opened from its line's Another day…: the month, to pick the day it comes back on */ cal?: CalFor }) {
  const s = useStore()
  const t = s.tasks.find((x) => x.id === id)
  const t0 = useStore.getState().tasks.find((x) => x.id === id)
  const [waitOpen, setWaitOpen] = React.useState(!!follow && !t0?.coming)
  /* Ordered: how it gets there, and the day (opened from its line's button: open already) */
  const [orderOpen, setOrderOpen] = React.useState(!!ordered)
  /* ordered and on its way, not here on its day: the new day */
  const [notYetOpen, setNotYetOpen] = React.useState(false)
  /* its person opened it: seen (the list stops saying New / Not seen yet) */
  React.useEffect(() => { markTaskSeen([id]) }, [id])
  /* (Dec 9) one of the three to start with on Today: it says so on top, and why */
  const firstMark = useFirsts((x) => x.map[id])
  /* a change from ··· opens in place of the task, with Back to it */
  const [panel, setPanel] = React.useState<null | 'share' | 'answer' | 'wait' | 'history' | 'who' | 'watch' | 'ordered'>(cal ? 'wait' : null)
  /* (Dec 1) the month, for what: waiting on someone, told someone (check they did it), asked, being fixed, not yet */
  const [calFor, setCalFor] = React.useState<CalFor>(cal || 'wait')
  const [laterOpen, setLaterOpen] = React.useState(false)
  const openCal = (k: CalFor) => { setCalFor(k); setPanel('wait') }
  /* once what it was opened for is done — finished, waiting on someone, set aside, moved to another day, handed to
     someone else — the window closes by itself (the pop-up says what happened). Taking it over keeps it open: it's
     yours to do now */
  const snap = (x?: Task) => (x ? { st: x.state, owner: x.owner, due: x.due || '' } : null)
  const first = React.useRef(snap(t))
  const top = s.modals.length - 1 === level
  React.useEffect(() => {
    const a = first.current
    const b2 = snap(t)
    if (!a || !top) return
    const handedOn = !!b2 && b2.owner !== a.owner && b2.owner !== meOf(s.role)
    if (b2 && b2.st === a.st && b2.due === a.due && !handedOn) { if (b2.owner !== a.owner) first.current = b2; return }
    const tm = setTimeout(() => useStore.getState().closeLevel(level), 400)
    return () => clearTimeout(tm)
  }, [t?.state, t?.owner, t?.due, top])
  const [addDetails, setAddDetails] = React.useState(false)
  const [showWatch, setShowWatch] = React.useState(false)
  /* Put on hold (in ···): its Status line shows, asking until when */
  const [askHold, setAskHold] = React.useState(false)
  /* (Dec 10) ··· → Add a photo or video */
  const photoIn = React.useRef<HTMLInputElement>(null)
  if (!t) return null
  /* (Dec 1) what it's about, when it only says its name again ("Floor to high" under "Floor to high"): not said twice */
  const detail = t.detail && plainWords(t.detail) !== plainWords(t.title) ? t.detail : ''
  /* (Dec 7) under its name only when it says something new */
  const detailShown = detail && saysMore(detail, t.title) ? detail : ''
  const job = s.jobs[t.jobId]
  const me = meOf(s.role)
  const theirs = t.owner !== me && !isMine(t, s.role)
  const admin = s.role === 'owner' || s.role === 'pm'
  const canDate = t.state === 'now' && (!theirs || admin)
  const from = taskOrigin(t)
  const hasAction = !!t.action && t.state !== 'done' && t.action.kind !== 'open-job'
  const b = taskBucket(t)
  const log = t.log || []
  const owner = PEOPLE[t.owner]?.short || 'They'
  /* what people wrote — not what the app did */
  const notesOnly = log.filter(isNote)
  const when =
    /* (Dec 1) on the When line: just the day — Today, Tomorrow, Dec 4 — late says so */
    /* (Dec 16) waiting on its house: when you're there, or the day of a meeting there */
    t.state === 'now' && t.goOver ? { text: `Go over on site${job ? ` · at ${job.name}` : ''}`, cls: 'text-ink-2' }
    : t.state === 'now' ? { text: b === 'overdue' ? (/late/i.test(t.due || '') ? t.due! : `Was due ${t.due}`) : b === 'today' ? 'Today' : t.due ? t.due : 'No date', cls: b === 'overdue' ? 'text-bad-700' : b === 'today' ? 'text-warn-700' : 'text-ink-2' }
      : t.state === 'waiting' ? { text: `${waitWords(t)} · back ${t.followUp}`, cls: 'text-warn-700' }
        : t.state === 'later' ? { text: t.hold ? holdWords(t.laterUntil) : `Set aside · back ${t.laterUntil}`, cls: holdUp(t) ? 'text-warn-700' : 'text-ink-2' }
          : { text: `Done${t.doneAt ? ` ${t.doneAt}` : ''}`, cls: 'text-[#2c8a5b]' }
  /* everything you can do is right there: who, when, watching on top; its words tapped to change them; the bin to
     delete it; the buttons at the bottom. ··· keeps only the two rare ones */
  /* (Dec 18, Jacob: "who does it, when, watching, urgent, write a note, 3 dots on top, million options. It can't be
     that way.") On the window: its words, Done, Later, its day, a note. Who does it shows only when it isn't just
     yours; who's watching only when someone is; urgent only when it is. The rest is in ··· */
  const justMine = t.owner === meOf(s.role) && !t.also?.length && t.state !== 'done'
  const watchers0 = followersOf(t)
  const items: React.ReactNode[] = [
    justMine && (!theirs || admin) && <MenuItem key="who" icon={<UserRound className="h-4 w-4" />} onSelect={() => setPanel('who')} data-task-who-menu>Who does it</MenuItem>,
    t.state !== 'done' && !watchers0.length && <MenuItem key="watch" icon={<Eye className="h-4 w-4" />} onSelect={() => setPanel('watch')} data-task-watch-menu>Watching</MenuItem>,
    /* who's watching and its status: lines only when they say something — added from here */
    /* (Dec 1) its buttons say what comes next by themselves; waiting on someone for anything else is here */
    t.state === 'now' && (!theirs || admin) && !isRequest(t) && !s.punch.some((p) => p.taskId === t.id) && <MenuItem key="wait" icon={<Hourglass className="h-4 w-4" />} hint="Off your list till the day it comes back" onSelect={() => openCal('wait')} data-task-wait-menu>Waiting on someone</MenuItem>,
    t.state === 'now' && (!theirs || admin) && <MenuItem key="hold" icon={<CirclePause className="h-4 w-4" />} onSelect={() => setAskHold(true)} data-put-hold>Put on hold</MenuItem>,
    /* (Dec 1) meet about it (on site, at the office): the meeting form, this project and its words filled in — it waits
       till that day */
    t.state !== 'done' && !!job && (!theirs || admin) && <MenuItem key="meet" icon={<CalendarPlus className="h-4 w-4" />} hint="It comes back the day of the meeting" onSelect={() => meetAbout(t)} data-task-meet>Set up a meeting</MenuItem>,
    /* (Dec 16) no meeting yet: it waits on its house — back when you're there, or the day of a meeting there */
    t.state === 'now' && !!job && (!theirs || admin) && <MenuItem key="goover" icon={<MapPin className="h-4 w-4" />} checked={!!t.goOver} hint={t.goOver ? 'Tap to put it back on Today' : 'Off Today. Back when you’re there, or the day of a meeting there'} onSelect={() => setGoOver(t.id, !t.goOver)} data-task-goover>Go over on site</MenuItem>,
    /* details: none shown until there are some — added from here */
    canEditTask(t, meOf(s.role), s.role === 'owner' || s.role === 'pm') && !detail && !s.punch.some((p) => p.taskId === t.id) && t.state !== 'done' && <MenuItem key="details" icon={<PencilLine className="h-4 w-4" />} onSelect={() => setAddDetails(true)} data-add-details>Add details</MenuItem>,
    /* two can have it — whoever gets to it first */
    /* the admin shares it right in Who ("More than one can do it"); whoever has it, here */
    !admin && !justMine && (t.owner === me || !!t.also?.includes(me)) && t.state !== 'done' && <MenuItem key="share" icon={<Users className="h-4 w-4" />} onSelect={() => setPanel('share')}>Share it. Whoever gets to it first</MenuItem>,
    admin && t.state !== 'done' && <MenuItem key="all" icon={<Megaphone className="h-4 w-4" />} checked={!!t.everyone} onSelect={() => setEveryone(t.id, !t.everyone)}>On everyone’s Today</MenuItem>,
    /* made as the GC's, but it's ours to do (a call to make): a to-do for its person, today */
    isGcWait(t) && (!theirs || admin) && <MenuItem key="ours" icon={<ListTodo className="h-4 w-4" />} hint="A call or something we do. On their Today, today" onSelect={() => gcToTodo(t.id)} data-gc-to-todo>It’s ours to do, not the GC’s</MenuItem>,
    /* (Dec 10) a picture on it — the same as a touch-up's ··· (it can be dragged onto the window, or pasted, too) */
    t.state !== 'done' && s.role !== 'client' && <MenuItem key="photo" icon={<Camera className="h-4 w-4" />} onSelect={() => photoIn.current?.click()} data-task-photo-menu>Add a photo or video</MenuItem>,
    /* (Dec 1) everything that happened to it — here, not a line under the notes */
    log.length > 1 && <MenuItem key="history" icon={<History className="h-4 w-4" />} onSelect={() => setPanel('history')} data-task-history>History</MenuItem>,
  ].filter(Boolean)
  const people = insidePeople(s).length ? insidePeople(s) : ASSIGNABLE
  /* a task someone added by hand: its words change right here, and the bin takes it off (Undo in the pop-up) */
  const editable = canEditTask(t, me, admin)
  const removable = canRemoveTask(t, me, admin)

  const canMove = !theirs || admin
  /* waiting on the GC: the day it's needed by, tapped to change; what's wrong in red */
  const gcw = isGcWait(t) ? gcState(t) : undefined
  const start = gcw ? startOf(s, job) : undefined
  /* the same lines as every window: When (its day), Status (where it stands — waiting, set aside, done) */
  const followDay = t.state !== 'waiting' ? ''
    /* ordered, on its way: the day it should be there */
    : t.coming ? `Should be there ${followDue(t) ? ((isoFromLabel(t.followUp) || TODAY) < TODAY ? t.followUp : 'today') : /^tomorrow$/i.test(t.followUp || '') ? 'tomorrow' : t.followUp || ''}`
      : `${waitKindOf(t) === 'wait' || waitKindOf(t) === 'answer' ? 'Follow up' : 'Check'} ${followDue(t) ? (t.at ? `at ${t.at}` : 'today') : /^tomorrow$/i.test(t.followUp || '') ? `tomorrow${t.at ? ` at ${t.at}` : ''}` : t.followUp || ''}`
  /* (Dec 2) waiting on the GC: When is the day to tell or remind him — the same day its line on Today says (missed: in
     red). The day he has to have it done by is the line under it, Needed by */
  const gw = gcw ? gcWhen(t) : undefined
  const needIn = gcw && t.needBy ? daysBetween(TODAY, t.needBy) : undefined
  const whenWords = gw ? (gw.late ? `Was due ${md(gw.late)}` : gw.text) : t.state === 'now' ? when.text : t.state === 'waiting' ? followDay : t.state === 'later' ? (t.hold ? (t.laterUntil ? holdWords(t.laterUntil).replace(/^On hold until/, 'Until') : 'No day') : `Back ${t.laterUntil}`) : ''
  /* something to bring: who asked for it (and when) is where it stands — On the way once it is */
  const asked = isRequest(t) && t.state === 'now' ? (t.req?.trip === 'onway' ? 'On the way' : t.by ? `Asked by ${t.by === me ? 'you' : PEOPLE[t.by]?.short || 'someone'}${log[0]?.date ? (log[0].date === NOW ? ' today' : ` ${log[0].date}`) : ''}` : undefined) : undefined
  /* where it stands, picked right here: To do · On hold · Done (waiting on someone: its button at the bottom) */
  const statusPick = !gcw && !asked && canMove && t.state !== 'done' && (!(t.state === 'now' && !t.hold) || askHold) ? <TaskStatusPick t={t} ask={askHold && t.state === 'now' && !t.hold} onAsked={() => setAskHold(false)} /> : undefined
  const status = gcw ? <span data-gc-sofar><b className="font-medium">Waiting on the GC</b> · {gcSoFar(t, false)}</span>
    : asked ? <span data-task-asked>{asked}</span>
      : statusPick ? undefined
        : t.state === 'waiting' ? waitWords(t) : t.state === 'later' ? (t.hold ? 'On hold' : 'Set aside') : t.state === 'done' ? when.text : undefined
  /* what it's about — under its name; a request's "who asked" is its Status, not said twice. Touch-ups: their own
     checklist instead (the same as the project's), not a paragraph. (Dec 7) What's left on top, what's checked at the
     bottom — the same order as the project's list: to fix, fixed and to check, checked */
  const touch = s.punch.filter((p) => p.taskId === t.id).map((p, i) => ({ p, i })).sort((a, b) => (TOUCH_ORDER[a.p.status] || 0) - (TOUCH_ORDER[b.p.status] || 0) || a.i - b.i).map((x) => x.p)
  /* to-dos about these touch-ups said in words (same project, same person): here, on top — they're not lines of their own */
  const strays = touch.length ? strayTouchups(s, t) : []
  /* every touch-up the same person's, on the same day: said once (the lines don't each repeat it) */
  const openTouch = touch.filter((p) => p.status !== 'verified')
  const punchDueWords = (p: typeof openTouch[number]) => { const d = punchDue(p); return d ? d.text : '' }
  const sameWho = openTouch.length > 1 && openTouch.every((p) => p.owner && p.owner === openTouch[0].owner)
  const sameDay = openTouch.length > 1 && openTouch.every((p) => (p.due || '') === (openTouch[0].due || ''))
  /* the touch-ups' next step — this window's main button (anyone who can change them; not the crew, not the client) */
  const tnWin = touch.length && job && t.state !== 'done' && !['crew', 'client', 'accounting'].includes(s.role) ? touchNext(s, job) : null
  const touchStep = tnWin && tnWin.step !== 'add' && tnWin.open.some((p) => p.taskId === t.id) ? tnWin : null
  const about = touch.length ? '' : (isRequest(t) ? (detail || '').replace(/(^|\s*·\s*)[^·]*\basked for it\s*$/i, '') : detail || '').trim()
  /* (Dec 18) no chain of steps after its button any more (Told → when to check, Ordered → how it comes → Came in?):
     Done is done. Waiting on someone is still in ··· when it's needed */
  const wk = t.state === 'waiting' ? waitKindOf(t) : undefined
  const due0 = isoFromLabel(t.due)
  /* (Dec 1) what can be done next: big tiles right under its name, the main one first (blue) — two or three, never a row
     of small buttons at the bottom. Something opened in its place (a month, its history): none — the round button on
     top goes back */
  const T = WinTile
  const poRef = poOfTask(t)
  const linkedPo = poRef?.t === 'po' ? s.pos.find((x) => x.id === poRef.id && !/cancelled/i.test(x.note)) : undefined
  /* not today: tomorrow, one tap (its day can be anything on When) — a to-do on today or late, not a problem */
  /* (Dec 8) not now: later — in an hour, two or three, tomorrow, another day */
  const tomorrowTile = t.state === 'now' && !isRequest(t) && !touch.length && (!due0 || due0 <= TODAY)
    ? <BackMenu key="later" label="Back on your Today" open={laterOpen} onOpenChange={setLaterOpen} trigger={<T icon={<Clock3 />} menu data-task-tomorrow data-task-later>Later</T>} hours={(n) => { backIn(t.id, n); s.close() }} onPick={(iso) => { s.setTaskDue(t.id, pickedLabel(iso)); s.close() }} onCalendar={() => openCal('move')} /> : null
  const orderWin = t.state === 'now' && t.act === 'order' && handMade(t) && !touch.length && canOrder(s.role)
  /* (Dec 21) yours and due, but Today is full: next on Today. It says when it comes on, and Do it today puts it there */
  const nextAt = !theirs && t.state === 'now' && !touch.length ? upNextOf(s, s.role, null, 'all').findIndex((l) => l.k === 'plate' && [l.x.t?.id, ...(l.x.ts || []).map((y) => y.id)].includes(t.id)) : -1
  /* (Dec 21, Jacob: "these two things… should be combined… the system should be smart") the AI read it as the same
     work as another open one: put them together, one tap */
  const twin = t.ai?.same && t.state !== 'done' && !panel ? s.tasks.find((x) => x.id === t.ai!.same && x.state !== 'done') : undefined
  const twinNotice = twin ? { text: `Same as “${cleanTitle(twin.short || twin.title, job)}”`, action: { label: 'Merge', onClick: () => { void putTogether(t.id, twin.id) }, attr: 'data-task-merge' } } : undefined
  /* (Dec 21, Jacob: "it gotta show somewhere when it was created, the time and the day… super simple") */
  const madeLog = (t.log || []).find((l) => /^Created/.test(l.text))
  const madeIso = madeLog ? isoFromLabel(madeLog.date) : undefined
  const created = madeLog ? `Created ${madeIso ? dayShort(madeIso) : madeLog.date}${madeLog.time ? ` at ${madeLog.time}` : ''}${PEOPLE[madeLog.who as PersonKey] ? ` by ${madeLog.who === me ? 'you' : PEOPLE[madeLog.who as PersonKey].short}` : ''}` : undefined
  const notice = nextAt >= 0 && !panel ? { text: `Today is full. It moves onto Today when you finish ${nextAt + 1} more.`, action: { label: 'Do it today', onClick: () => { s.setTaskDue(t.id, 'Today'); s.close() }, attr: 'data-task-do-today' } } : undefined
  /* (Dec 21, Jacob: "a question for the designer… just a quick phone call or a message") something to ask someone:
     WhatsApp first, the message written for them (Call is on top, by their name) */
  /* (a heads-up for the GC has its own words ready, WhatsApp and Copy, in its window) */
  const askPlace = t.state === 'now' && !theirs && !gcw && !touch.length && !hasAction && !/^Tell the GC:/i.test(t.title) && catOf(t) === 'tell' ? taskPlace(s, t, t.owner || me) : undefined
  const askTile = askPlace?.talk ? <T main icon={<MessageCircle />} onClick={() => openWhatsAppTo(phoneOf(s, askPlace.talk!), asksMessage(s, [t], askPlace.talk))} title={asksMessage(s, [t], askPlace.talk)} data-task-whatsapp>WhatsApp</T> : null
  /* (Dec 21, 21:28, Jacob: "the options… based on the task… based off the description") the buttons by what it really
     takes: a site visit — Done, or a Problem found; someone else doing it — Done, Remind them; booking a crew —
     Schedule; a question — WhatsApp (above); an order — Order, Ordered already (below); anything else — Done */
  const kindNow = t.state === 'now' && !theirs && !gcw && !touch.length && !hasAction && !isRequest(t) ? catOf(t) : undefined
  /* (Dec 25, Jacob: "you have a checkbox, and then I don't know. It looks different") no checkbox anywhere: Done is a
     button with the word on it, in the same place as every window's main button */
  const circle = false
  const problemTile = kindNow === 'see' ? <T icon={<TriangleAlert />} onClick={() => setTaskCat(t.id, 'problem')} title="Something’s wrong: red until it’s fixed" data-task-problem>Problem</T> : null
  const remindAt = kindNow === 'follow' ? taskPlace(s, t, t.owner || me) : undefined
  const remindWords = remindAt?.talk ? asksMessage(s, [{ ...t, ai: { ...(t.ai || {}), say: `Any update on “${cleanTitle(t.short || t.title, job)}”?` } }], remindAt.talk) : ''
  const remindTile = remindAt?.talk ? <T icon={<BellRing />} onClick={() => openWhatsAppTo(phoneOf(s, remindAt.talk!), remindWords)} title={remindWords} data-task-remind-them>Remind</T> : null
  const crewTile = kindNow === 'crew' && job ? <T main icon={<CalendarDays />} onClick={() => s.open({ t: 'assign', jobId: job.id })} data-task-schedule>Schedule</T> : null
  const mainTile = hasAction ? (
    <T main icon={<ArrowRight />} onClick={() => runTaskAction(t)} data-task-action>{t.action!.label}</T>
  ) : isRequest(t) && t.owner === meOf(s.role) ? <TripButtons t={t} size="tile" onDone={() => s.close()} />
    /* (Dec 18) a real order of tile or materials (the AI read it so): Order — the PO for its project; sent, it's done.
       Done is beside it (ordered some other way) */
    : orderWin ? <T main icon={<FileText />} onClick={() => s.open({ t: 'newpo', jobId: t.jobId && s.jobs[t.jobId] ? t.jobId : undefined, fromTask: t.id })} data-task-order>Order</T>
    /* anything else: Done — one tap, it's done (the word, never a checkbox: Dec 25) */
    : <T main={!askTile && !crewTile} icon={isRequest(t) ? <Truck /> : <Check />} onClick={() => { s.completeTask(t.id); s.close() }} data-task-done>{isRequest(t) ? 'Dropped off' : 'Done'}</T>
  const tiles: React.ReactNode = panel ? undefined : t.state === 'done' ? (
    (!theirs || admin) ? <T icon={<RotateCcw />} onClick={() => s.reopenTask(t.id)} data-reopen-task>Reopen</T> : undefined
  ) : touchStep ? (
    /* touch-ups: their next step — pick who does them, book the return visit, or (he's been) all checked in one tap.
       Each one done, the next shows by itself (more touch-ups are added right on the list) */
    touchStep.step === 'who' ? (
      <WhoMenu pick={{ people: Array.from(new Set([...CREWS.filter((c) => !isOff(s, 'crew', c)), ...fieldPeople(s, job)])), me, current: undefined, onPick: (k) => setPunchOwner(touch.filter((p) => !p.owner && p.status !== 'verified').map((p) => p.id), k) }}
        trigger={<T main icon={<UserRound />} menu data-touchups-pick-who data-touch-step="who">{touchStep.button}</T>} />
    ) : touchStep.step === 'book' ? (
      <T main icon={<CalendarDays />} onClick={() => s.open({ t: 'assign', jobId: t.jobId, crew: touchStep.crew, start: touchStep.iso })} data-touch-step="book">{touchStep.button}</T>
    ) : (
      <T main icon={<Check />} onClick={() => { checkAllPunch(touch.map((p) => p.id)); s.close() }} data-touch-step={touchStep.step}>{touchStep.button}</T>
    )
  ) : theirs ? (
    <T main icon={<BellRing />} onClick={() => { remindTask(t); s.close() }} data-remind-task>Remind {owner}</T>
  ) : gcw ? (
    <>
      <T main icon={<Send />} onClick={() => { openWhatsApp(gcMessage(s, t)); askedGc(t.id); s.close() }} data-gc-send>{askLabel(t)}</T>
      <T icon={<MessageSquareReply />} onClick={() => setPanel('answer')} data-gc-answered>They answered</T>
    </>
  ) : t.state === 'waiting' && t.coming ? (
    /* ordered, on its way: did it come? (on its day, Not yet gives it a new day) */
    <>
      <T main icon={<PackageCheck />} onClick={() => { cameIn(t.id); s.close() }} data-came-in>It came</T>
      {followDue(t) && (
        <Pop open={notYetOpen} onOpenChange={setNotYetOpen} side="bottom" align="end" width={360} trigger={<T icon={<Hourglass />} menu data-not-yet>Not yet</T>}>
          <NotYetPanel t={t} onDone={() => { setNotYetOpen(false); s.close() }} />
        </Pop>
      )}
    </>
  ) : (
    <>
      {askTile}
      {crewTile}
      {mainTile}
      {problemTile}
      {remindTile}
      {t.state === 'waiting' && linkedPo && canEmailFollow() ? (
        /* waiting on the store for a PO: follow up by email, right here — on the order's own email */
        <POFollowUp po={linkedPo} tile onSent={() => s.closeLevel(level)} />
      ) : t.state === 'waiting' && (wk === 'check' || wk === 'fix') ? (
        /* (Dec 1) back on its day to check (did Philip do it, is it fixed): not yet — when to check again, one tap */
        <BackMenu label={planAsk({ k: 'again' })} open={waitOpen} onOpenChange={setWaitOpen} trigger={<T icon={<Hourglass />} menu data-not-yet-check>Not yet</T>} hours={(n) => { backIn(t.id, n, 'Not yet'); s.close() }} onPick={(iso) => { nextThen(t.id, { k: 'again' }, iso); s.close() }} onCalendar={() => openCal('again')} />
      ) : t.state === 'waiting' ? (
        /* back on its day, still not done: when it comes back again — one tap, nothing to type */
        <BackMenu label="Still waiting. It comes back" open={waitOpen} onOpenChange={setWaitOpen} trigger={<T icon={<Hourglass />} menu data-followed-up>Still waiting</T>} hours={(n) => { backIn(t.id, n, 'Still waiting'); s.close() }} onPick={(iso) => { followedUp(t.id, iso); s.close() }} onCalendar={() => openCal('still')} />
      ) : t.state !== 'now' ? (
        <T icon={<RotateCcw />} onClick={() => s.reopenTask(t.id)} data-back-on-list>Back on my list</T>
      ) : orderWin ? (
        /* (Dec 21) ordered some other way: when it's coming (the installer is told) */
        <T icon={<PackageCheck />} onClick={() => setPanel('ordered')} title="Ordered already, some other way: when it’s coming" data-task-ordered>Ordered</T>
      ) : null}
      {tomorrowTile}
    </>
  )

  /* (Dec 23) one line under its title at most: what the AI wrote; not read yet: where it is, else the first words of its
     details (whole words) */
  const oneLine = t.gist || (t.where && t.where.trim() !== job?.name && !touch.length ? t.where.trim() : '') || (about && saysMore(about, t.title) ? fitLine(about, 90) : '')
  const header = (
    <WinHead
      kind={taskKind(t)}
      place={job ? job.name : 'Company'}
      onPlace={job ? () => s.open({ t: 'job', id: job.id }) : undefined}
      /* (Dec 23, Jacob: "you have to read too much words… the system should rewrite the message… in short… the same
         thing double… too many sections") its title as the AI wrote it, in a few clear words — and one line under it at
         most: what else it takes. Not read yet: where it is, else the first words of its details. The words as they
         were typed are there to change (tap them) */
      title={waitTitle(t) || (touchStep?.task?.id === t.id ? touchStep.what : cleanTitle(t.head || t.title, job))}
      sub={oneLine ? <span data-task-detail>{oneLine}</span> : undefined}
      byline={bylineOf(t, me)}
      edit={editable && !touch.length ? { title: waitTitle(t) || t.title, sub: detailShown, shownTitle: !waitTitle(t) && t.head ? cleanTitle(t.head, job) : undefined, shownSub: oneLine && oneLine !== detailShown ? oneLine : undefined, onTitle: (v) => editTask(t.id, waitTitle(t) ? { check: v } : { title: v }), onSub: (v) => editTask(t.id, { detail: v }), subOpen: addDetails, onSubDone: () => setAddDetails(false) } : undefined}
      remove={removable ? () => askDelete('Delete this to-do?', () => { removeTask(t.id); s.closeLevel(level) }, t.title) : undefined}
      /* who does it: just their circle — more than one can do it, each one's circle (the name shows when you point at
         it, and is said to a screen reader) — the same circles as everywhere, no names written out */
      /* (Dec 18) only when it isn't just yours: whose it is (just yours: ··· → Who does it) */
      who={justMine || t.also?.length ? undefined : t.owner}
      whoText={justMine ? undefined : t.also?.length
        ? <span className="inline-flex flex-wrap items-center gap-1.5" data-task-owner>{[t.owner, ...t.also].map((p) => <Avatar key={p} who={p} size={24} />)}<span className="sr-only">{[t.owner, ...t.also].map((p) => (p === me ? 'You' : PEOPLE[p]?.short || p)).join(' or ')}</span></span>
        : <span className="sr-only" data-task-owner>{t.owner === me ? 'You' : owner}</span>}
      whoLabel={t.state === 'done' ? 'Who did it' : 'Who does it'}
      /* who's watching: anyone can watch it; who does it (and the admin) adds others */
      watch={t.state !== 'done' && watchers0.length ? { people, me, current: followersOf(t), onToggle: (p) => toggleFollow(t.id, p, true), anyone: !theirs || admin, doers: [t.owner, ...(t.also || [])] } : undefined}
      state={whenWords ? <span data-task-when>{whenWords}</span> : undefined}
      tone={gw ? (gw.tone === 'bad' ? 'late' : gw.tone) : t.state === 'now' ? (b === 'overdue' ? 'late' : b === 'today' ? 'warn' : undefined) : (t.state === 'waiting' && followDue(t)) || holdUp(t) ? 'warn' : undefined}
      status={status}
      statusPick={statusPick}
      statusIcon={asked ? <Truck /> : gcw ? <HardHat /> : undefined}
      statusTone={gcw ? (t.promised && t.promised < TODAY ? 'late' : undefined) : t.state === 'waiting' ? 'warn' : t.state === 'done' ? 'ok' : asked && t.req?.trip === 'onway' ? 'ok' : 'quiet'}
      extra={!gcw && t.repeat ? `${REPEAT_LABEL[t.repeat]}${t.repeatAt ? ` at ${t.repeatAt}` : ''}` : undefined}
      /* waiting on the GC: what's wrong, in one sentence on top ("The GC wasn't told yet. It was due Nov 24.") */
      stateLabel={gcw ? (toldGc(t) ? 'Remind the GC' : 'Tell the GC') : undefined}
      problem={gcw ? (gcProblem(t) ? <span data-gc-flag>{gcProblem(t)}</span> : undefined) : t.blocks && t.state !== 'done' ? `Holds up ${t.blocks.charAt(0).toLowerCase() + t.blocks.slice(1)}` : undefined}
      /* (Dec 23) Next is said on Today's list — not again in its window */
      notice={twinNotice || notice}
      created={panel ? undefined : created}
      moreItems={items}
      /* (Dec 3) urgent — the one way to put it on top of Today (in bold); its kind over its name, tapped to move it */
      /* (Dec 21, 23:05, Jacob: "Where's the urgent button? Did you remove it?") a switch on every to-do you can
         change, under When — one tap: on top of Today, in bold */
      urgent={t.state !== 'done' && canMove ? { on: !!t.urgent, toggle: () => setTaskUrgent(t.id, !t.urgent) } : undefined}
      cat={(() => { const pl = taskPlace(s, t, t.owner || me); const pr = catOf(t) === 'problem'; return { label: `${pr ? 'Problem · ' : ''}${placeWords(s, pl)}`, current: partPickOf(catOf(t), pl), options: partOptions(t.jobId), onPick: canMove && t.state !== 'done' && !gcw && !touch.length && !isRequest(t) ? (k: string) => setTaskCat(t.id, PART_CAT[k]) : undefined } })()}
      /* (Dec 7) who or where it's about, on top: the person and Call, the place and Directions. (Dec 22) Its job in the
         strip on top (with Directions): the band under it says its kind — and the person, when it's someone to ask */
      band={(() => { const b0 = bandOf(s, taskPlace(s, t, t.owner || me), job, catOf(t) === 'problem'); return job && (b0.tone !== 'talk') ? { ...b0, name: undefined, face: undefined, action: undefined, hasPlace: true } : b0 })()}
      strip={job ? <JobStrip job={job} onOpen={() => s.open({ t: 'job', id: job.id })} /> : undefined}
      /* (Dec 23, Jacob: "too many sections… when you open up a task, also this, also that") what else is open at its
         project isn't in its window: the project (on top) has it */
      /* (Dec 7) opened from the Inbox: Archive, right here (the Inbox puts it away and opens the next) */
      topActions={inbox ? <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('tileos-inbox-archive', { detail: inbox }))} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-wash px-3.5 text-[0.875rem] font-semibold text-ink transition hover:bg-wash-2 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:text-ink-2" data-task-archive><Archive />Archive</button> : undefined}
      attrs={theirs && t.state !== 'done' ? { 'data-theirs-task': '' } : undefined}
      actions={tiles}
      /* (Dec 24) your own to-do: the circle before its name finishes it (Done, one tap) */

      onBack={panel ? () => setPanel(null) : undefined}
      /* the admin gives it to someone else — or takes it over — right here; its day moves the same way. (Dec 7) Whoever
         it's for hands it on the same way: one window, the same on everyone's screen */
      whoPick={!justMine && canMove && t.state !== 'done' ? { people, me, current: t.owner, onPick: (p) => s.reassignTask(t.id, p), also: t.also, onAlso: (p) => toggleAlso(t.id, p, true) } : undefined}
      /* waiting on the GC: the day he's told or reminded, under it the day he has to have it done by — each tapped to
         move it */
      afterWhen={gcw ? (() => {
        const row = (tap: boolean) => <WinRow k="needby" label="Needed by" tap={tap} tone={needIn !== undefined && needIn <= 2 ? 'late' : undefined} aria-label={tap ? 'Needed by · change it' : undefined} title="The day the GC has to have it done by" value={<span data-gc-needby={t.needBy || ''}>{t.needBy ? `${dayShort(t.needBy)}${needIn !== undefined && needIn <= 2 ? ` · ${needIn < 0 ? 'past' : needIn === 0 ? 'today' : `${needIn} ${needIn === 1 ? 'day' : 'days'} left`}` : ''}` : 'No day yet'}</span>} />
        return canMove
          ? <WhenPop pick={{ title: 'Needed by', value: t.needBy ? labelFromIso(t.needBy) : undefined, presets: Array.from(new Set([...(start && start >= TODAY ? [labelFromIso(start)] : []), 'Next Mon', 'In 2 weeks'])), onPick: (d) => setNeedBy(t.id, isoFromLabel(d)) }} trigger={row(true)} />
          : row(false)
      })() : undefined}
      whenPick={gcw && canMove ? { title: 'Remind the GC on', value: t.followUp, presets: ['Tomorrow', 'Next Mon', 'In 2 weeks'], onPick: (d) => setFollowUp(t.id, d) }
        : canDate ? { value: t.due, onPick: (d) => s.setTaskDue(t.id, d), time: t.at, onTime: (v) => setTaskTime(t.id, v), onClear: t.due || t.at ? () => clearTaskWhen(t.id) : undefined }
          : t.state === 'waiting' && canMove ? { title: 'Follow up on', value: t.followUp, presets: ['Tomorrow', 'Wed', 'Thu', 'Fri', 'Next Mon'], onPick: (d) => setFollowUp(t.id, d) }
            : t.state === 'later' && canMove && !t.hold ? { title: 'Back on', value: t.laterUntil, onPick: (d) => s.laterTask(t.id, d) }
              : t.state === 'later' && canMove && t.hold ? { title: 'On hold until', value: t.laterUntil, presets: HOLD_DAYS, onPick: (d) => s.holdTask(t.id, d), onClear: t.laterUntil ? () => s.holdTask(t.id) : undefined } : undefined}
    />
  )

  /* (Dec 1) on the light gray sheet: what opens in its place (a month, its history) and the lists sit on white */
  const PANEL = 'rounded-[1.125rem] bg-pure px-4 py-4 shadow-[0_1px_2px_rgba(35,30,20,.05),0_0_0_1px_rgba(35,30,20,.045)]'
  const body = panel === 'answer' ? (
    <div className={PANEL}><GcAnswer t={t} onDone={() => s.close()} onBack={() => setPanel(null)} /></div>
  ) : panel === 'wait' ? (
    /* the day it comes back, on the month: for what it was opened for */
    <div className={PANEL}>
      <BackPanel title={calFor === 'move' ? 'Back on your Today' : calFor === 'wait' ? (t.state === 'waiting' ? 'Still waiting. It comes back' : 'It comes back to you') : calFor === 'still' ? 'Still waiting. It comes back' : planAsk({ k: 'again' })}
        onPick={(iso) => {
          setPanel(null)
          if (calFor === 'move') s.setTaskDue(t.id, pickedLabel(iso))
          else if (calFor === 'again') nextThen(t.id, { k: 'again' }, iso)
          else if (calFor === 'check' || calFor === 'answer' || calFor === 'fix') nextThen(t.id, { k: 'again' }, iso)
          else if (t.state === 'waiting') followedUp(t.id, iso)
          else s.waitTask(t.id, '', pickedLabel(iso))
          s.close()
        }} />
    </div>
  ) : panel === 'ordered' ? (
    <div className={PANEL}><ComingPanel t={t} onDone={() => s.close()} onBack={() => setPanel(null)} /></div>
  ) : panel === 'history' ? (
    <div className={PANEL}><TaskHistory t={t} me={me} /></div>
  ) : panel === 'who' ? (
    /* (Dec 18) ··· → Who does it: hand it to someone (it leaves your Today), or someone else can do it too */
    <div className={PANEL} data-task-panel="who">
      <div className="text-[0.9375rem] font-semibold text-ink">Who does it</div>
      <div className="mb-3 mt-0.5 text-[0.8125rem] text-muted">Tap someone to give it to them. It goes on their Today.</div>
      <div className="flex flex-wrap gap-1.5">
        {[...people].sort((a, b) => Number(b === me) - Number(a === me)).map((p) => <Chip key={p} on={t.owner === p} onClick={() => { if (p !== t.owner) s.reassignTask(t.id, p); else setPanel(null) }} className="h-9 px-3" icon={<Avatar who={p} size={20} />} data-who-chip={p}>{p === me ? 'Me' : PEOPLE[p]?.short || p}</Chip>)}
      </div>
      <div className="mb-2 mt-4 text-[0.8125rem] font-medium text-ink-2">Someone else can do it too</div>
      <div className="flex flex-wrap gap-1.5">
        {people.filter((p) => p !== t.owner).map((p) => <Chip key={p} on={(t.also || []).includes(p)} onClick={() => toggleAlso(t.id, p)} className="h-9 px-3" icon={<Avatar who={p} size={20} />} data-also-chip={p}>{p === me ? 'Me' : PEOPLE[p]?.short || p}</Chip>)}
      </div>
    </div>
  ) : panel === 'watch' ? (
    /* (Dec 18) ··· → Watching: who hears when it moves */
    <div className={PANEL} data-task-panel="watch">
      <div className="text-[0.9375rem] font-semibold text-ink">Watching</div>
      <div className="mb-3 mt-0.5 text-[0.8125rem] text-muted">They hear when it moves, and see it if it isn’t done on its day.</div>
      <div className="flex flex-wrap gap-1.5">
        {people.filter((p) => p !== t.owner && !(t.also || []).includes(p)).sort((a, b) => Number(b === me) - Number(a === me)).map((p) => <Chip key={p} on={followersOf(t).includes(p)} onClick={() => toggleFollow(t.id, p, true)} className="h-9 px-3" icon={<Avatar who={p} size={20} />} data-watch-chip={p}>{p === me ? 'Me' : PEOPLE[p]?.short || p}</Chip>)}
      </div>
    </div>
  ) : panel === 'share' ? (
    <div className={PANEL} data-task-panel="share">
      <div className="text-[0.9375rem] font-semibold text-ink">Who else can do it</div>
      <div className="mb-3 mt-0.5 text-[0.8125rem] text-muted">It’s on their Today too. Whoever does it first closes it for both.</div>
      <div className="flex flex-wrap gap-1.5">
        {people.filter((p) => p !== t.owner).sort((a, b) => Number(b === me) - Number(a === me)).map((p) => <Chip key={p} on={(t.also || []).includes(p)} onClick={() => toggleAlso(t.id, p)} className="h-9 px-3" icon={<Avatar who={p} size={20} />}>{p === me ? 'Me' : PEOPLE[p]?.short || p}</Chip>)}
      </div>
    </div>
  ) : (
    <div className="flex flex-col gap-[1.375rem] sm:gap-3.5 empty:hidden" data-task-body>
      {/* (Dec 8, 18:33) nobody at a job going on: the words for the GC (on top) ready to send — his WhatsApp group, or copy.
          (Dec 14) A floor done, to cover: the same */}
      {/^Tell the GC: (no crew at |cover the floor in )/.test(t.title) && t.state !== 'done' && !!t.detail && (
        <div className="flex flex-wrap gap-2" data-gc-tell>
          <Button size="sm" icon={<MessageSquare className="h-3.5 w-3.5" />} onClick={() => openWhatsApp(t.detail || '')} data-gc-tell-wa>Send on WhatsApp</Button>
          <Button size="sm" onClick={() => void copyText(t.detail || '')} data-gc-tell-copy>Copy the words</Button>
        </div>
      )}
      {t.state === 'done' && t.result && <p className="flex items-start gap-2.5 rounded-[1.125rem] bg-pure px-4 py-3 text-[0.9375rem] leading-relaxed text-ink shadow-[0_1px_2px_rgba(35,30,20,.05),0_0_0_1px_rgba(35,30,20,.045)]" data-task-result><Check className="mt-1 h-4 w-4 shrink-0 text-[#2c8a5b]" />{t.result}</p>}
      {gcw && !theirs && <GcMessageBox t={t} />}
      {/* a to-do about a PO shows the PO itself: what was ordered, from whom — and Open the PO */}
      {poOfTask(t) && <div data-task-po><LinkedPO t={t} /></div>}
      {/* a to-do about them, said in words: on top, ticked off right here */}
      {strays.length > 0 && (
        <div className={WIN_LIST_CARD} data-task-strays>
          {strays.map((x) => <StrayLine key={x.id} t={x} />)}
        </div>
      )}
      {/* touch-ups: the checklist itself, on white — tick them right here, change their words, add photos */}
      {touch.length > 0 && (
        <div data-task-touchups>
          {(sameWho || sameDay) && <div className="flex items-center gap-2 px-3.5 pb-2 text-[0.8125rem] font-semibold text-[#8b867d]" data-touchups-same>{sameWho && <><Avatar who={openTouch[0].owner!} size={18} /><span className="text-ink-2">{openTouch[0].owner === me ? 'You' : PEOPLE[openTouch[0].owner!]?.short} fixes {openTouch.length === 1 ? 'it' : 'them'}</span></>}{sameWho && sameDay && openTouch[0].due && <span aria-hidden>·</span>}{sameDay && openTouch[0].due && <span>{punchDueWords(openTouch[0])}</span>}</div>}
          <div className={WIN_LIST_CARD}>
            {touch.map((p) => <TouchupLine key={p.id} p={p} win same={sameWho && sameDay ? { who: true, day: true } : sameWho ? { who: true } : sameDay ? { day: true } : undefined} />)}
            {t.state !== 'done' && !['crew', 'client', 'accounting'].includes(s.role) && <AddTouchup taskId={t.id} />}
          </div>
        </div>
      )}
      {/* (Dec 10) its pictures — tap one, it opens big */}
      <TaskPhotos t={t} canAdd={t.state !== 'done' && s.role !== 'client'} />
      {/* only what people wrote — what the app did (Created, Reminded, Moved…) isn't a note — newest first, right here.
          None yet: just "Add a note" (the box opens when it's tapped). The same on a step */}
      {/* (Dec 7) a chat: what people wrote, and what happened to it in small gray lines — the box to write one at the
          bottom of the window ("Write back to Yaakov" when it's opened from what he wrote) */}
      {/* (Dec 8) only what people wrote — not every move (moved, set for, logged): those are under ··· → History */}
      <Notes kind="task" me={me} notes={notesOnly} owner={t.owner} toNewest={!!reply} placeholder={reply ? `Write back to ${PEOPLE[reply as PersonKey]?.short || reply}` : undefined} onAdd={t.state !== 'done' ? (x) => s.noteTask(t.id, x) : undefined} onEdit={(l, x) => editTaskNote(t.id, l, x)} onDelete={(l) => deleteTaskNote(t.id, l)} />
    </div>
  )

  return (
    /* the same size as every window that opens from a list — a task, a step, waiting on the GC */
    <Modal level={level} size="md" side onClose={s.close} header={header} title={t.title}>
      <input ref={photoIn} type="file" accept="image/*,video/*" multiple className="hidden" aria-label="Pictures for the to-do" onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; void addTaskMedia(t.id, t.jobId, l) }} data-task-photo-input />
      {/* (Dec 10) a picture dragged onto it, or pasted while writing in it: on the to-do */}
      <TaskDropZone t={t} on={t.state !== 'done' && s.role !== 'client'}>{body}</TaskDropZone>
    </Modal>
  )
}

/** where a to-do stands, picked right on its Status line: To do, On hold, Done. On hold asks until when — that day it's
 *  back on Today, to check in (or no day: until it's taken off hold). Waiting on someone is its button at the bottom */
export const HOLD_DAYS = ['Tomorrow', 'Next Mon', 'In 2 weeks']
function TaskStatusPick({ t, ask, onAsked }: { t: Task; /** opened from Put on hold (···): straight to until when */ ask?: boolean; onAsked?: () => void }) {
  const s = useStore()
  const [open, setOpen] = React.useState(!!ask)
  const [until, setUntil] = React.useState(!!ask)
  const word = t.state === 'waiting' ? waitWords(t) : t.state === 'later' ? (t.hold ? 'On hold' : `Set aside · back ${t.laterUntil}`) : 'To do'
  const hold = (d?: string) => { setOpen(false); s.holdTask(t.id, d); onAsked?.() }
  const item = (on: boolean, label: React.ReactNode, onClick: () => void, attrs: Record<string, string>) => (
    <button type="button" role="menuitemradio" aria-checked={on} onClick={onClick} className="flex h-10 w-full items-center gap-2 rounded-lg px-2.5 text-left text-[0.9375rem] text-ink transition hover:bg-wash" {...attrs}>
      <span className="min-w-0 flex-1">{label}</span>{on && <Check className="h-4 w-4 shrink-0 text-brand-600" strokeWidth={2.5} />}
    </button>
  )
  return (
    <Pop open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setUntil(false); onAsked?.() } }} align="end" width={until ? 332 : 240} className="p-0" sheet={until}
      trigger={<WinRow k="status" color={ROW_COLOR.status} label="Status" tone={t.state === 'waiting' ? 'warn' : undefined} tap title="Where it stands" data-task-status-pick={t.hold ? 'hold' : t.state}
        icon={t.state === 'waiting' ? <Hourglass /> : t.hold ? <CirclePause /> : t.state === 'later' ? <Clock3 /> : <CircleDot />} value={<span data-win-status>{word}</span>} />}>
      {!until ? (
        <div className="flex flex-col p-1.5" role="menu">
          {item(t.state === 'now', 'To do', () => { setOpen(false); if (t.state !== 'now') s.reopenTask(t.id) }, { 'data-status-now': '' })}
          {item(t.state === 'later' && !!t.hold, <>On hold<span className="text-muted"> · until when?</span></>, () => setUntil(true), { 'data-status-hold': '' })}
          {item(false, 'Done', () => { setOpen(false); s.completeTask(t.id) }, { 'data-status-done': '' })}
        </div>
      ) : (
        /* until when: that day it's back on Today to check in */
        <div data-hold-until>
          <div className="px-4 pb-1 pt-3.5 text-[0.875rem] font-semibold text-ink">On hold until</div>
          <div className="flex flex-wrap gap-1.5 px-4 pb-3 pt-1.5" data-when-presets>
            {HOLD_DAYS.map((p) => <button key={p} type="button" onClick={() => hold(p)} className="inline-flex h-8 items-center rounded-lg bg-wash px-3 text-[0.8125rem] font-medium text-ink-2 transition-colors hover:bg-wash-2" data-hold-preset={p}>{p}</button>)}
          </div>
          <div className="border-t border-line-2"><MonthCal value={isoFromLabel(t.laterUntil)} onPick={(iso) => hold(pickedLabel(iso))} className="px-3 pb-3 pt-2.5" /></div>
          <div className="flex items-center gap-3 border-t border-line-2 px-4 py-2.5">
            <span className="min-w-0 flex-1 text-[0.8125rem] text-muted">That day it’s back on your Today.</span>
            <button type="button" onClick={() => hold()} className="shrink-0 rounded-full px-2 py-1 text-[0.8125rem] font-semibold text-muted transition hover:bg-wash hover:text-ink" data-hold-nodate>No day</button>
          </div>
        </div>
      )}
    </Pop>
  )
}

/** the record of a task: "Created Nov 14 by Yakov" — tap it, and everything that happened to it, newest first */
/** (Dec 1) who it's from, quietly under its name — "From Yakov · Nov 30" — when someone else made it (your own: nothing) */
export function bylineOf(t: Task, me: PersonKey): string | undefined {
  const first = (t.log || [])[0]
  if (!first) return undefined
  const by = t.by && PEOPLE[t.by] ? t.by : (first.who as PersonKey)
  if (!by || by === me || !PEOPLE[by]) return undefined
  return `From ${PEOPLE[by].short}, ${first.date}`
}
/** everything that happened to it, newest first (··· → History, Back to it) */
function TaskHistory({ t, me }: { t: Task; me: PersonKey }) {
  const log = t.log || []
  const who = (w: string) => (w === 'system' ? 'Tile OS' : w === me ? 'You' : PEOPLE[w as PersonKey]?.short || w)
  return (
    <div data-task-panel="history">
      <div className="text-[0.9375rem] font-semibold text-ink">History</div>
      <ol className="mt-3 flex flex-col" data-record-list>
        {[...log].reverse().map((l, i) => (
          /* (Dec 8) what happened, said plainly ("You moved it to Dec 9") — the window itself shows only the notes */
          <li key={i} className="flex gap-3 border-b border-line-2 py-2.5 last:border-b-0" data-history-line={isNote(l) ? 'note' : 'event'}>
            {PEOPLE[l.who as PersonKey] ? <Avatar who={l.who as PersonKey} size={24} /> : <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-wash-2 text-muted"><History className="h-3.5 w-3.5" /></span>}
            <span className="min-w-0 flex-1 text-[0.875rem] leading-snug text-ink">
              <span data-history-words>{isNote(l) ? l.text : eventWords(l, me, t.owner)}</span>
              <span className="mt-0.5 block text-[0.78125rem] text-muted">{isNote(l) ? `${who(l.who)} · ` : ''}{l.date}{l.time ? `, ${l.time}` : ''}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/* ================= a new task: type it, pick who and when, done ================= */
const WHEN: [string, string][] = [['Today', 'Today'], ['Tomorrow', 'Tomorrow'], ['Fri', 'Friday'], ['Next Mon', 'Next Monday'], ['In 2 weeks', 'In 2 weeks']]
export const DAY_WORDS: [RegExp, string][] = [[/\btoday\b|\btonight\b/, 'Today'], [/\btomorrow\b/, 'Tomorrow'], [/\bnext week\b/, 'Next Mon'], [/\bmon(day)?\b/, 'Mon'], [/\btue(s|sday)?\b/, 'Tue'], [/\bwed(nesday)?\b/, 'Wed'], [/\bthu(rs|rsday)?\b/, 'Thu'], [/\bfri(day)?\b/, 'Fri']]
/** what kind of task, from the words in it — nobody has to pick */
export function guessType(title: string): TaskType {
  const w = title.toLowerCase()
  if (/\b(pay|paid|invoice|deposit|bill|check|retainage|money)\b/.test(w)) return 'Money'
  if (/\b(order|tile|thinset|grout|deliver|delivery|material|materials|po|mesh|membrane|boxes)\b/.test(w)) return 'Materials'
  if (/\b(estimate|price|pricing|quote|takeoff|bid|proposal)\b/.test(w)) return 'Pricing'
  if (/\b(schedule|book|start date|reschedule|calendar)\b/.test(w)) return 'Schedule'
  if (/\b(change|revision|extra)\b/.test(w)) return 'Changes'
  if (/\b(site|crew|install|punch|touch-?ups?|walkthrough|measure)\b/.test(w)) return 'Field'
  return 'Setup'
}
/** the tasks a tile company makes over and over — they show under the box as you type (or under "Common"). Picking one
 *  only fills in the words: who does it and when stay what you set. Each one shows only to the jobs it fits. */
const COMMON_TASKS: { t: string; for: Role[] }[] = [
  { t: 'Call the GC for the client PO', for: ['owner', 'pm', 'office'] },
  { t: 'Get the tile delivery date from the store', for: ['owner', 'pm', 'office', 'materials'] },
  { t: 'Confirm the installer for the start date', for: ['owner', 'pm', 'office'] },
  { t: 'Ask the designer for the grout color', for: ['owner', 'pm', 'office', 'estimator'] },
  { t: 'Follow up on the change order with the GC', for: ['owner', 'pm', 'office', 'estimator'] },
  { t: 'Order the materials', for: ['owner', 'pm', 'office', 'materials'] },
  { t: 'Check the floor levels on site', for: ['owner', 'pm', 'office', 'site'] },
  { t: 'Walk the job with the installer', for: ['owner', 'pm', 'site'] },
  { t: 'Count the tile boxes when they come', for: ['owner', 'pm', 'site', 'materials'] },
  { t: 'Check the drains are set before tile', for: ['owner', 'pm', 'site'] },
  { t: 'Take progress photos', for: ['owner', 'pm', 'site'] },
  { t: 'Punch walk with the GC', for: ['owner', 'pm', 'site'] },
  { t: 'Make sure the floors are protected', for: ['site'] },
  { t: 'Do the takeoff from the plans', for: ['owner', 'pm', 'office', 'takeoff', 'estimator'] },
  { t: 'Price the change order', for: ['owner', 'pm', 'office', 'estimator'] },
  { t: 'Ask the GC for the finish schedule', for: ['owner', 'pm', 'office', 'takeoff', 'estimator'] },
  { t: 'Send the deposit invoice', for: ['owner', 'office', 'accounting'] },
  { t: 'Call the client about the open invoice', for: ['owner', 'office', 'accounting'] },
]
/** a day typed in the words ("thursday") — its name in the When box */
const DAY_NAME: Record<string, string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', 'Next Mon': 'Next Monday' }
/* A new task, the quickest way there is: type what needs to be done — that's it. Under it, small chips that already
 * say the usual answers: the project (picked by itself when the words name one), who (you — or whoever the words
 * name: "Yaakov measure the backsplash"), when (today — or the day the words say: "tomorrow", "Fri"), and Urgent. Change
 * a chip only when it's wrong; Enter adds it. Whoever gives a task to someone else watches it by itself (Watching): if
 * it isn't done on its day, it's on their Today too. More than one person can have it (More than one person, under who):
 * whoever does it first closes it for all of them. */
/** a person named in what was typed — "Yaakov measure…" → Yaakov (a whole word, first name or full name) */
/* "Yaakov", "Yakov" — the same name spelled two ways: doubled letters count once */
const oneEach = (t: string) => words(t).replace(/([a-z])\1+/g, '$1')
export function personIn(text: string, people: PersonKey[], /** (Dec 23) the one talking: a name that's theirs and, spelled a little differently, someone else's ("Yaakov", "Yakov") is the someone else — nobody gives themselves a to-do by name */ me?: PersonKey): PersonKey | undefined {
  const t = oneEach(text)
  const names = (p: PersonKey) => [PEOPLE[p]?.short, PEOPLE[p]?.name].filter((x): x is string => !!x && x.trim().length >= 3)
  /* the name they go by, or their whole name — "Back office" is a name only as both words */
  const said = (p: PersonKey) => names(p).some((x) => t.includes(` ${oneEach(x).trim()} `))
  const found = people.find(said)
  /* (a letter said twice is one: "Yaakov" and "Yakov" read the same) */
  if (!me || found !== me) return found
  return people.find((p) => p !== me && said(p)) || found
}
/* a time said in the words: "at 5", "at 4:30pm", "5pm", "by 3 PM" — "at 5" alone (or before today / tomorrow…) is the
   afternoon, as everywhere; a number that's part of an address ("at 119 Park") is not a time */
const TIME_SAID = /\b(?:at|@|by)\s*(\d{1,2}(?::\d{2})?)\s*(am|pm|a\.m\.|p\.m\.)(?![a-z])|\b(\d{1,2}(?::\d{2})?)\s*(am|pm|a\.m\.|p\.m\.)(?![a-z])|\b(?:at|@)\s*(\d{1,2}(?::\d{2})?)(?=\s*$|\s*[,.;!?)]|\s+(?:today|tomorrow|tonight|this|on|in|for|and|o'?clock)\b)/i
export function timeSaid(v: string): string | undefined {
  const m = v.match(TIME_SAID)
  if (!m) return undefined
  const num = m[1] || m[3] || m[5]
  const ap = (m[2] || m[4] || '').replace(/\./g, '')
  const min = parseTime(`${num}${ap ? ' ' + ap : ''}`)
  return min == null ? undefined : clock(min)
}
export function NewTaskModal({ level, jobId, fromMsg }: { level: number; jobId?: string; /** made from this message on the project: it starts filled in */ fromMsg?: string }) {
  const s = useStore()
  const me = meOf(s.role)
  const msg = fromMsg && jobId ? s.messages[jobId]?.find((x) => x.id === fromMsg) : undefined
  const [title, setTitle] = React.useState(() => (msg ? (msg.text.length > 70 ? msg.text.slice(0, 68).trimEnd() + '…' : msg.text) : ''))
  const [job, setJob] = React.useState<string>(jobId || '')
  /* who does it — one person, or more (whoever gets to it first): the first is the task's owner */
  const [owners, setOwners] = React.useState<PersonKey[]>([me])
  const [several, setSeveral] = React.useState(false)
  const owner = owners[0] || me
  const shared = owners.length > 1
  const [due, setDue] = React.useState('Today')
  /* who's watching — they see it and hear when it moves; given to someone else, you watch it too */
  const [watchers, setWatchers] = React.useState<PersonKey[]>([])
  const [urgent, setUrgent] = React.useState(false)
  /* (Dec 3) its kind — what its words say, until it's picked by hand */
  const [catPicked, setCatPicked] = React.useState<Cat | ''>('')
  const [picked, setPicked] = React.useState(false)
  const [repeat, setRepeat] = React.useState<'' | NonNullable<Task['repeat']>>('')
  /* (Dec 10) its pictures: Add photo, dragged onto the form, or pasted while typing */
  const [files, setFiles] = React.useState<File[]>([])
  const drop = useDrop((f) => setFiles((x) => [...x, ...f]), { paste: true })
  const [at, setAt] = React.useState('4 PM')
  /* its time of day (a one-time to-do): any time, unless it's picked or said ("call the GC at 5") */
  const [time, setTime] = React.useState('')
  const [timePicked, setTimePicked] = React.useState(false)
  const projects = Object.values(s.jobs).filter((j) => !['request', 'estimating', 'proposal', 'followup'].includes(j.stage) || j.id === jobId)
  const [jobPicked, setJobPicked] = React.useState(!!jobId)
  const [heard, setHeard] = React.useState('')
  /* who, from the words — until someone's picked by hand */
  const [whoPicked, setWhoPicked] = React.useState(false)
  const [heardWho, setHeardWho] = React.useState(false)
  const people = insidePeople(s)
  const team = people.length ? people : ASSIGNABLE
  const common = COMMON_TASKS.filter((x) => x.for.includes(s.role)).map((x) => x.t)
  /* "call the GC tomorrow" sets the day, "828 Clyde — …" the project, "Yaakov …" who — by themselves, until you pick */
  const onTitle = (v: string) => {
    setTitle(v)
    if (!jobPicked) {
      const p = projectIn(v, Object.values(s.jobs))
      if (p) { setJob(p.id); setHeard(p.name) } else if (heard) { setJob(''); setHeard('') }
    }
    if (!whoPicked && !several) {
      const p = personIn(v, team.filter((x) => x !== me))
      if (p) { setOwners([p]); setHeardWho(true) } else if (heardWho) { setOwners([me]); setHeardWho(false) }
    }
    if (!timePicked) setTime(timeSaid(v) || '')
    if (picked || repeat) return
    const hit = DAY_WORDS.find(([re]) => re.test(v.toLowerCase()))
    if (hit) setDue(hit[1])
  }
  /* the project: picked, heard in the words, or "for the company" picked on purpose — never left out */
  const projectOk = !!job || jobPicked
  /* (Dec 10) a project at its touch-ups has one list: work for it ("Tile the basement, main foyer column") goes on the
     touch-ups — not a to-do. A call, a meeting, a problem, an order… stay to-dos (or pick another part, below) */
  /* (only yours, or an installer's: given to someone of ours — the site manager — it's a to-do on his list) */
  const toTouch = !!title.trim() && !!job && atTouchups(s.jobs[job]) && !repeat && !urgent && owners.length === 1 && (owners[0] === me || !!PEOPLE[owners[0]]?.crew) && isTouchWork(s, { id: 'draft', jobId: job, title: title.trim(), owner: owners[0] || me, state: 'now', tone: catPicked === 'problem' ? 'bad' : 'info', type: guessType(title), for: [], log: [], ...(catPicked ? { cat: catPicked } : {}) } as unknown as Task)
  const touchWho = toTouch ? (PEOPLE[owners[0]]?.crew ? owners[0] : touchDoer(s, job)) : undefined
  const add = () => {
    if (!title.trim() || !projectOk) return
    const j = s.jobs[job]
    const clean = (j && heard ? withoutProject(title.trim(), j) : title.trim()) || title.trim()
    if (toTouch) {
      const pid = addAsTouchup(job, clean, touchWho)
      void addPunchMedia(pid, job, files)
      s.close()
      return
    }
    /* every login it's on — each person's own */
    const fors = Array.from(new Set(owners.flatMap((p) => { const r = s.team.find((m) => m.key === p)?.role; return r ? [r] : ROLE_OF[p] || ['owner'] }))) as Role[]
    /* given to someone else: you follow it — you hear when it's done */
    /* (Dec 3) urgent is urgent — not a problem (it used to come out red, as a problem); a problem is a kind, picked */
    s.addTask({ jobId: job, title: clean, type: guessType(title), owner, also: shared ? owners.slice(1) : undefined, due: repeat ? 'Today' : due, ...(!repeat && time ? { at: time } : {}),
      /* (Dec 21) the day it's made for: that day it's on Today for sure, even when Today is full */
      ...(!repeat && isoFromLabel(due) ? { picked: isoFromLabel(due) } : {}), for: fors, state: 'now', tone: catPicked === 'problem' ? 'bad' : 'info', urgent: urgent || undefined, ...(catPicked ? { cat: catPicked } : {}), repeat: repeat || undefined, repeatAt: repeat ? at : undefined, where: repeat ? `${REPEAT_LABEL[repeat]} at ${at}` : msg ? 'From a message' : undefined, detail: msg ? `From ${PEOPLE[msg.who]?.name || 'someone'} in the project messages, ${msg.date} ${msg.time}: “${msg.text}”` : undefined, followers: (() => { const f = Array.from(new Set([...(!owners.includes(me) ? [me] : []), ...watchers])).filter((p) => !owners.includes(p)); return f.length ? f : undefined })() })
    if (msg && jobId) markMessageTask(jobId, msg.id)
    /* its pictures go on it once they're kept (the new to-do is the first on the list) */
    const nid = useStore.getState().tasks[0]?.id
    if (files.length && nid) void addTaskMedia(nid, job, files)
    s.close()
    /* set for a time, and it's mine: the phone can say so at that time (once in a while, when it's off) */
    if (!repeat && time && owners.includes(me)) void offerNotify(time)
  }
  /* who: you first, as "Me"; everyone else by their whole name (two can share a first name) */
  const whoOptions = [me, ...team.filter((p) => p !== me)].map((p) => ({ key: p as string, label: p === me ? 'Me' : PEOPLE[p]?.name || p, hint: p === me ? undefined : PEOPLE[p]?.roleLabel, lead: <Avatar who={p} size={20} /> }))
  /* the whole name, as on the list — two people can share a first name (two Yaakovs) */
  const nameOf = (p: PersonKey) => (p === me ? 'Me' : PEOPLE[p]?.name || p)
  /* you first, always — "Me and Yaakov", never "Yaakov and Me" */
  const shownOwners = owners.includes(me) ? [me, ...owners.filter((p) => p !== me)] : owners
  const whoWord = shownOwners.map(nameOf).join(' and ')
  /* when: a day, or every day / week / month (then the time beside it) */
  const days: [string, string][] = [...WHEN, ...(WHEN.some(([k]) => k === due) ? [] : [[due, DAY_NAME[due] || due] as [string, string]])]
  const whenOptions = [...days.map(([k, l]) => ({ key: k, label: l })), ...(Object.keys(REPEAT_LABEL) as NonNullable<Task['repeat']>[]).map((r) => ({ key: 'r:' + r, label: REPEAT_LABEL[r], hint: 'Comes back by itself' }))]
  const whenValue = repeat ? 'r:' + repeat : due
  const whenWord = repeat ? REPEAT_LABEL[repeat] : WHEN.find(([k]) => k === due)?.[1] || DAY_NAME[due] || due
  const pickWhen = (k: string) => { if (k.startsWith('r:')) setRepeat(k.slice(2) as NonNullable<Task['repeat']>); else { setRepeat(''); setDue(k); setPicked(true) } }
  /* (Nov 28) two answers and nothing else to fill: the project, and what needs to be done. Who does it and when are
     filled in for you (you, today — or what the words say: "Yakov tomorrow at 10") in one quiet line under them, each a
     tap to change. Who's watching is added in the to-do itself, if ever */
  const others = shownOwners.filter((p) => p !== me)
  const whoPill = (
    <button type="button" aria-label="Who does it" className={PILL} data-task-who-pill>
      {/* people are their circles — "Me" says itself */}
      <span className="flex shrink-0 -space-x-1">{shownOwners.slice(0, 3).map((p) => <Avatar key={p} who={p} size={22} ring />)}</span>
      {owners.includes(me) && <span>{others.length ? 'Me +' + others.length : 'Me'}</span>}
      <span className="sr-only">{whoWord}</span>
    </button>
  )
  const pill = (icon: React.ReactNode, words: string, attrs: Record<string, string> = {}, label?: string) => (
    <button type="button" aria-label={label} className={PILL} {...attrs}>{icon}<span className="min-w-0 break-words">{words}</span></button>
  )
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="New to-do"
      header={<FormHead k="task" title="To-do" />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={<>
        {/* (Dec 10) a picture on it — or drag it onto the form, or paste it */}
        <PhotoButton photos={files} onAdd={(l) => setFiles((x) => [...x, ...l])} video />
        {/* urgent: on top of their Today, in red — the same button as the other forms' Add photo */}
        {!toTouch && (
          <button type="button" onClick={() => setUrgent(!urgent)} aria-pressed={urgent} data-task-urgent title="On top of their Today, in red, until it’s done" className={cn(SIDE_BTN, urgent && '!border-bad-200 !bg-bad-50 !text-bad-700 [&>svg]:!text-bad-600')}>
            <Flag />Urgent
          </button>
        )}
        <Button variant="primary" className="ml-auto max-sm:flex-1" disabled={!title.trim() || !projectOk} title={!projectOk ? 'Pick the project first' : undefined} onClick={add} data-task-add>{toTouch ? 'Add to the touch-ups' : repeat ? 'Add repeating to-do' : 'Add to-do'}</Button>
      </>}
    >
      {msg && (
        <div className="mb-3 flex min-w-0 items-start gap-2.5 rounded-xl bg-wash px-3 py-2.5 text-[0.8125rem]" data-from-msg>
          <Avatar who={msg.who} size={24} />
          <span className="min-w-0 leading-snug"><b className="font-semibold text-ink">{PEOPLE[msg.who]?.name || 'Someone'}</b> <span className="text-muted">· {msg.time}</span><span className="mt-0.5 block text-ink-2">{msg.text}</span></span>
        </div>
      )}
      <div className="relative flex flex-col" data-task-chips {...drop.props}>
        <DropHint on={drop.over} />
        {/* the project first, the same as every form: every to-do is on one — or, picked on purpose, for the company */}
        <FormRow label="Project">
          <ProjectField value={job} onChange={(k) => { setJob(k); setJobPicked(true); setHeard('') }} keep={(j) => projects.includes(j)} company none={jobPicked && !job} />
        </FormRow>
        <FormRow label="What needs to be done?">
          <SuggestInput value={title} onChange={onTitle} onEnter={add} suggestions={common} label="What needs to be done?" placeholder="Call the GC about the drain" listLabel="The usual ones. Tap to pick" className="[&_input]:h-10 [&_input]:text-[0.875rem] max-sm:[&_input]:h-12 max-sm:[&_input]:text-[1rem]" />
          {/* its pictures, each with its ✕ */}
          <PickedThumbs files={files} onRemove={(i) => setFiles((x) => x.filter((_, k) => k !== i))} className="mt-2" />
          {/* (Dec 10) at the project's touch-ups: it goes on that list — who does the others does it */}
          {toTouch && (
            <span className="mt-1.5 flex items-start gap-1.5 text-[0.8125rem] leading-snug text-muted" data-task-to-touchups>
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
              <span><b className="font-semibold text-ink-2">{s.jobs[job]?.name}</b> is at its touch-ups: this goes on its touch-up list{touchWho ? ` (${PEOPLE[touchWho]?.short} does it)` : ''}.</span>
            </span>
          )}
          {/* (Dec 3) the part of Today it goes under, from its words as they're typed ("Tell Philip…" → Talk to · Philip,
              "Go measure…" → Go to · its address) — a tap to put it under another */}
          {(() => {
            const o0 = (owners[0] || me) as PersonKey
            const draft = { id: 'draft', jobId: job || '', title: title.trim(), owner: o0, state: 'now', tone: catPicked === 'problem' ? 'bad' : 'info', type: guessType(title), for: [], log: [], ...(catPicked ? { cat: catPicked } : {}) } as unknown as Task
            const pl = taskPlace(s, draft, o0)
            const pick = partPickOf(catPicked || undefined, pl)
            return (
              <span className="mt-1.5 block" data-task-cat={pick} data-task-part={pl.part}>
                <SearchSelect label="Goes under" value={pick} options={partOptions(job)} onChange={(k) => setCatPicked(PART_CAT[k])} search={false} width={300}
                  trigger={<button type="button" aria-label="Goes under" className="inline-flex min-h-7 items-center gap-1.5 rounded-md px-1 text-left text-[0.8125rem] text-muted transition hover:bg-wash hover:text-ink"><ListTodo className="h-3.5 w-3.5 shrink-0" /><span>Goes under <b className="font-semibold text-ink-2" data-task-goes>{placeWords(s, pl)}</b>{catPicked === 'problem' && <span className="font-medium text-bad-600"> · Problem</span>}</span><ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" /></button>} />
              </span>
            )
          })()}
        </FormRow>
        {/* filled in for you: who does it, the day, the time — one line, each a tap to change (a touch-up: the list's) */}
        {!toTouch && <FormDetails>
          <span data-task-who={owners.join(',')}>
            <WhoMenu
              pick={{
                people: team, me, current: owner, also: owners.slice(1),
                onPick: (p) => { setWhoPicked(true); setOwners((os) => [p, ...os.slice(1).filter((x) => x !== p)]) },
                onAlso: (p) => { setWhoPicked(true); setOwners((os) => (os.includes(p) ? os.filter((x) => x !== p) : [...os, p])) },
              }}
              trigger={whoPill}
            />
          </span>
          <span data-task-when={whenValue}>
            <SearchSelect label="When" value={whenValue} options={whenOptions} onChange={pickWhen} search={false} width={280} trigger={pill(<CalendarDays />, whenWord, {}, 'When')} />
          </span>
          {!repeat && <SearchSelect label="Time" value={time} near={timeFromNow(TIMES)} options={[{ key: '', label: 'Any time' }, ...TIMES.map((x) => ({ key: x, label: x }))]} onChange={(v) => { setTime(v); setTimePicked(true) }} search={false} width={200} trigger={pill(<Clock3 />, time ? `at ${time}` : 'Any time', { 'data-task-time': time }, 'Time')} />}
          {repeat && <SearchSelect label="At" value={at} options={['8 AM', 'Noon', '4 PM', '6 PM'].map((x) => ({ key: x, label: `at ${x}` }))} onChange={setAt} search={false} width={160} trigger={pill(<Clock3 />, `at ${at}`, {}, 'At')} />}
        </FormDetails>}
      </div>
    </Modal>
  )
}

/** the crew list pops up by itself for the site manager in the evening, the next work day's (the first time he opens
 *  the app or comes back to it, from its time). Once (Later: it waits at the top of his Today) — before the day's other
 *  pop-up. Never in the morning: that morning the list is emailed again by itself */
export function CrewWatcher() {
  React.useEffect(() => {
    let quiet = false
    try { quiet = !!navigator.webdriver && !localStorage.getItem('tileos-crew-test') } catch { /* fine */ }
    if (quiet) return
    const check = () => {
      const s = useStore.getState()
      if (s.role !== 'site' || windowsOver(s.modals) || !crewReportOn(s) || !crewEvening()) return
      const day = crewDay()
      if (crewSentFor(s, day) || !crewsOn(s, day).length) return
      const key = `tileos-crew-asked:${REAL.email || 'preview'}:${meOf('site')}`
      const slot = `${day}:${day === TODAY_ISO ? 'am' : 'pm'}`
      try { if (localStorage.getItem(key) === slot) return; localStorage.setItem(key, slot) } catch { return }
      s.open({ t: 'crewreport', auto: true, day })
    }
    const t = setTimeout(check, 1200)
    const off = useStore.subscribe((st, prev) => { if (st.role !== prev.role) setTimeout(check, 800) })
    /* back in the app (or left open past 3): the evening one comes up then too */
    const back = () => { if (document.visibilityState === 'visible') setTimeout(check, 800) }
    document.addEventListener('visibilitychange', back)
    const every = setInterval(check, 10 * 60 * 1000)
    return () => { clearTimeout(t); off(); document.removeEventListener('visibilitychange', back); clearInterval(every) }
  }, [])
  return null
}

/* ================= the morning crew report (site manager → the office) =================
 * First thing every work day it pops up on the site manager's phone: every project that should have a crew today,
 * with the installer and how many people were there last time filled in. He changes what's different — fewer people,
 * nobody there (0), a crew somewhere else (Another project) — and taps Send. It goes to the office. */
/** a job's touch-ups on the crew list: each one still open — a tap on its circle: fixed (to be checked); a line to add one */
function CrewTouchups({ jobId }: { jobId: string }) {
  const s = useStore()
  const open = s.punch.filter((p) => p.jobId === jobId && (p.status === 'open' || p.status === 'working'))
  const [text, setText] = React.useState('')
  const [adding, setAdding] = React.useState(false)
  const add = () => { const t = text.trim(); if (!t) return; addPunch(jobId, t.replace(/^./, (c) => c.toUpperCase()), ''); setText('') }
  return (
    <div className="mt-1.5 flex flex-col" data-crew-touchups={jobId}>
      {open.map((p) => (
        <div key={p.id} className="flex min-h-8 items-center gap-2.5" data-crew-touchup={p.id}>
          <button type="button" onClick={() => setPunch(p.id, 'verify')} aria-label={`Fixed · ${p.text}`} title="Fixed. The site manager checks it" className="inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#cfc8bc] text-transparent transition hover:border-ok-600 hover:text-ok-600" data-crew-touchup-fixed><Check className="h-3 w-3" strokeWidth={3} /></button>
          <FitLine text={p.where && p.where !== 'To place' ? `${p.text} · ${p.where}` : p.text} className="min-w-0 flex-1 text-[0.875rem] text-ink-2" data-crew-touchup-words />
        </div>
      ))}
      {adding ? (
        <form onSubmit={(e) => { e.preventDefault(); add() }} className="mt-1 flex items-center gap-2" data-crew-touchup-add-form>
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onBlur={() => { if (!text.trim()) setAdding(false) }} placeholder="What to touch up" aria-label="Add a touch-up" className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 text-[0.875rem] text-ink outline-none focus:border-brand-300 focus:ring-2 focus:ring-brand-100" data-crew-touchup-input />
          <button type="submit" disabled={!text.trim()} className="h-9 shrink-0 rounded-lg bg-brand-600 px-3 text-[0.8125rem] font-semibold text-white disabled:opacity-40" data-crew-touchup-save>Add</button>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="mt-0.5 inline-flex h-8 items-center gap-1.5 self-start text-[0.8125rem] font-semibold text-brand-700" data-crew-touchup-add><Plus className="h-3.5 w-3.5" />Add a touch-up</button>
      )}
    </div>
  )
}

export function CrewReportModal({ taskId, level, day: day0 }: { taskId?: string; level: number; day?: string }) {
  const s = useStore()
  const small = useSmall()
  /* who gets it: the people it's emailed to (Settings → Automations → Crew list) — only those with an email, the same
     ones the email counts — else it stays in the app, for the office */
  const meK = meOf(s.role)
  const mailed = s.rules.crewMail?.off ? [] : crewMailPeople(s).filter((p) => !!s.team.find((m) => m.key === p)?.email).sort((a, b) => (a === meK ? -1 : b === meK ? 1 : 0))
  const nm = (p: PersonKey) => (p === meK ? 'you' : PEOPLE[p]?.short || p)
  const goesTo = mailed.length > 3 ? `It’s emailed to ${mailed.slice(0, 2).map(nm).join(', ')} and ${mailed.length - 2} more`
    : mailed.length ? `It’s emailed to ${mailed.length === 1 ? nm(mailed[0]) : `${mailed.slice(0, -1).map(nm).join(', ')} and ${nm(mailed[mailed.length - 1])}`}`
    : `It goes to ${PEOPLE[meOf('owner')]?.short || 'the office'}`
  /* the day it's for: the one it was opened for, else today's until 3 and the next work day's after */
  const [day] = React.useState(() => day0 || crewDay())
  const today = day === TODAY_ISO
  /* filled in: what was sent for that day already, else the last number sent for each job — 0 when it isn't known */
  const [rows, setRows] = React.useState(() => crewLines(s, day)
    /* by crew, the same order as the email: each crew's jobs together */
    .sort((a, b) => (PEOPLE[a.crew]?.name || '~').localeCompare(PEOPLE[b.crew]?.name || '~') || (s.jobs[a.jobId]?.name || '').localeCompare(s.jobs[b.jobId]?.name || '')))
  const [adding, setAdding] = React.useState(false)
  const [addJob, setAddJob] = React.useState('')
  /* before it goes: the email itself, as everyone will get it — Back to change a number, Send */
  const [look, setLook] = React.useState(false)
  const mail = look ? crewMailWords(s, rows, day) : null
  const people = rows.reduce((n, r) => n + r.workers, 0)
  const on = rows.filter((r) => r.workers > 0).length
  const set = (i: number, p: Partial<(typeof rows)[number]>) => setRows((x) => x.map((r, k) => (k === i ? { ...r, ...p } : r)))
  const crews = CREWS.filter((c) => PEOPLE[c])
  const add = (jobId: string) => addMany([jobId])
  /* (Dec 24, Jacob: "make it the same way… the daily update progress, it's easy to add more jobs") one job, or a whole
     group of them, from the list under it */
  const addMany = (ids: string[]) => {
    setRows((x) => [...x, ...ids.filter((id) => s.jobs[id] && !x.some((r) => r.jobId === id)).map((jobId) => {
      const j = s.jobs[jobId]
      const inst = s.prep[jobId]?.installer
      return { jobId, crew: (((inst && inst !== 'tbd' ? inst : undefined) || j.crew || crews[0]) as PersonKey), workers: crewStart(s, jobId, day), note: '', why: undefined }
    })])
    setAdding(false); setAddJob('')
  }
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={`Where the crews are ${crewWhen(day)}`}
      inlineClose
      header={<ListHead kind={{ icon: <HardHat />, label: 'Crew list' }} title={`Where the crews are ${crewWhen(day)}`} sub={`How many people on each project. ${goesTo}.`} who={meOf(s.role)} me={meOf(s.role)} when={dayShort(day)} attrs={{ 'data-crew-head': '' }} />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={
        <>
          <span className="text-[0.84375rem] text-muted max-sm:hidden">{on} {on === 1 ? 'project' : 'projects'} · {people} {people === 1 ? 'person' : 'people'}</span>
          {look
            ? <Button className="ml-auto" variant="ghost" icon={<ChevronLeft className="h-4 w-4" />} onClick={() => setLook(false)} data-crew-back>Back</Button>
            : <Button className="ml-auto max-sm:hidden" variant="ghost" onClick={s.close}>Later</Button>}
          {look
            ? <Button variant="primary" className={cn(small && 'h-12 flex-1 text-[1rem]')} disabled={!rows.length} icon={<Send className="h-4 w-4" />} onClick={() => { sendCrewReport(taskId, rows, day); s.close() }} data-crew-send>Send it</Button>
            : <Button variant="primary" className={cn(small && 'h-12 flex-1 text-[1rem]')} disabled={!rows.length} onClick={() => setLook(true)} data-crew-preview>{small ? `See it · ${people} ${people === 1 ? 'person' : 'people'}` : 'See it before it goes'}</Button>}
        </>
      }
    >
      {look && mail ? (
        <div className="-mx-6 -my-5 max-sm:-mx-4" data-crew-look>
          <div className="border-b border-line-2 bg-wash px-6 py-2.5 text-[0.8125rem] text-muted max-sm:px-4">{crewMailTo(s).length ? <>Emailed to {crewMailTo(s).length} {crewMailTo(s).length === 1 ? 'person' : 'people'} · </> : null}<b className="font-semibold text-ink">{mail.subject}</b></div>
          <div className="[&_img]:max-w-[110px]" data-crew-mail dangerouslySetInnerHTML={{ __html: mail.html.split(`${PUBLISHED}/`).join('/') }} />
        </div>
      ) : (
      <div className="-mx-6 -my-5 max-sm:-mx-4" data-crew-report>
        {rows.map((r, i) => {
          const j = s.jobs[r.jobId]
          return (
            /* on the window's own lines: the crew's circle under the marks above, the project under their names */
            <div key={r.jobId} className={cn(WIN_ROW, 'py-2.5')} data-crew-job={r.jobId}>
              <div className={cn(WIN_ROW_GRID, small && 'grid-cols-[1rem_minmax(0,1fr)]')}>
              <span className="justify-self-center"><Avatar who={r.crew} size={22} /></span>
              <div className="min-w-0">
                <div className="break-words text-[0.9375rem] font-semibold leading-snug text-ink">{j?.name}</div>
                {/* 0: what it'll say (nobody there), quiet — it's where every job starts until a number is put in */}
                {/* (Dec 8) who's there can be changed right here (touch-ups by someone else): tap the name */}
                <div className="text-[0.8125rem] text-muted">
                  <Menu align="start" width={240} trigger={<button type="button" className="inline-flex items-center gap-0.5 rounded-sm font-medium text-ink-2 underline-offset-[0.1875rem] hover:text-ink hover:underline" aria-label={`Who’s there · ${j?.name || ''}`} data-crew-who={r.jobId}>{PEOPLE[r.crew]?.name || 'No installer yet'}<ChevronDown className="h-3.5 w-3.5 opacity-60" /></button>}>
                    <MenuLabel>Who’s there</MenuLabel>
                    {crews.map((c) => <MenuItem key={c} icon={<Avatar who={c} size={20} />} checked={c === r.crew} onSelect={() => set(i, { crew: c })} data-crew-pick={c}>{PEOPLE[c].name}</MenuItem>)}
                  </Menu>
                  {r.workers === 0 ? <span data-crew-nobody> · {j?.hold ? 'On hold' : today ? 'Nobody there today' : 'Nobody there'}</span> : null}
                  {/* (Dec 8, 18:33) a job going on with nobody there: why — the GC hears it from us (on everyone's Today) */}
                  {r.workers === 0 && goingOn(j) && (
                    <><br /><Menu align="start" width={260} trigger={<button type="button" className={cn('inline-flex items-center gap-0.5 rounded-sm font-medium underline-offset-[0.1875rem] hover:underline', r.why ? 'text-ink-2' : 'text-warn-700')} aria-label={`Why nobody’s there · ${j?.name || ''}`} data-crew-why={r.jobId}>{NO_CREW_WHY.find((w) => w.k === r.why)?.l || 'Why? The GC gets told'}<ChevronDown className="h-3.5 w-3.5 opacity-60" /></button>}>
                      <MenuLabel>Why nobody’s there</MenuLabel>
                      {NO_CREW_WHY.map((w) => <MenuItem key={w.k} checked={r.why === w.k} onSelect={() => set(i, { why: w.k })} data-crew-why-pick={w.k}>{w.l}</MenuItem>)}
                    </Menu></>
                  )}
                </div>
                {r.note && <div className="break-words text-[0.78125rem] leading-snug text-muted" data-crew-note>{r.note}</div>}
              </div>
              <div className={cn(small && 'col-start-2 mt-2 w-full')}><Stepper big={small} value={r.workers} onChange={(n) => set(i, { workers: n })} min={0} max={30} suffix={small ? (r.workers === 1 ? 'person' : 'people') : undefined} /></div>
              {/* (Dec 24, Jacob: "all the outstanding things… he should have an option to edit it instead of having to go
                  into each project") its touch-ups, the same as on the list that goes out: fixed in one tap, one added —
                  the whole width under the project and its number */}
              <div className={cn('col-start-2 min-w-0', !small && 'col-span-2')}><CrewTouchups jobId={r.jobId} /></div>
              </div>
            </div>
          )
        })}
        {!rows.length && !adding && <div className="px-6 py-8 text-center text-[0.875rem] text-muted max-sm:px-4">No project has a crew {today ? 'today' : crewWhen(day) === 'tomorrow' ? 'tomorrow' : `on ${crewWhen(day)}`}.</div>}
        {/* (Dec 24) a crew on a project that isn't here: the other jobs, by where they're at — + Add, or Add all */}
        <OtherJobs on={rows.map((r) => s.jobs[r.jobId]).filter(Boolean)} add={addMany} />
      </div>
      )}
    </Modal>
  )
}
