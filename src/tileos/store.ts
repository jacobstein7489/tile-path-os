import { create } from 'zustand'
import { SHORTAGES0, type Shortage } from '@/tileos/data/shortages'
import { MESSAGES0, SEEN0, type ChatMsg, type Msg } from '@/tileos/data/messages'
import { EVENTS0, type CalEvent } from '@/tileos/data/calendar'
import { MAT_RULES0, type MatRules } from '@/tileos/data/takeoff'
import { immer } from 'zustand/middleware/immer'
import { undone } from '@/tileos/lib/undo'
import { showPop, type FlowStep } from '@/tileos/lib/pop'
import type { Job, Role, PersonKey, Customer, SalesPerson } from '@/tileos/data/model'
import { PEOPLE, fmtMoney, TEAM0, ROLES, ACCESS, applyTeam, moveLogins, pagesOf, type Member } from '@/tileos/data/model'
import { JOBS0, PRICING0, ROOMS, LOST0, CUSTOMERS, CUSTOMERS0, TILES, JOB_TILES, GROUTS, historyFor, roomPct, jobPct, hasSF, type Pricing, type Room, type HistEntry, type Tile, type Grout, type FileRec } from '@/tileos/data/jobs'
import { DIARY0, IPOS0, type DiaryEntry, type IPO } from '@/tileos/data/field'
import { sampleBills } from './data/bills'
import { PREP0, NOTES0, type Prep, type Note } from '@/tileos/data/upcoming'
import { ITEMS0, RETIRED_MATS, SADDLES, CATALOG_DEC24, type Item } from '@/tileos/data/items'
import { QB_ITEMS, QB_SURFACE_ITEMS } from '@/tileos/data/qbitems'
import { PRICING_ESTIMATES, approvedEstimates, type Estimate } from '@/tileos/data/estimates'
import { DESIGNERS0, SUPPLIERS0, type Designer, type SupplierInfo } from '@/tileos/data/directory'
import {
  TASKS0, MONEY0, POS0, OURMATS, TILECHECKS, BOOKINGS0, READY0, NOTICES0, PUNCH0, BILLING, straightTo,
  type PunchItem, type Task, type MoneyItem, type PO, type OurMat, type TileCheck, type Booking, type ReadyItem, type Notice, type LogLine,
} from '@/tileos/data/work'
import { nextRef, nextPO } from '@/tileos/lib/utils'
import { NOW as NOW_T, TODAY as TODAY_T, shiftDeep, shiftText, isoFromLabel, keptLabel, addDays, md, daysBetween, dow, workday } from '@/tileos/lib/today'
import { sampleHistory } from '@/tileos/data/history'
import { dockHost, fromTheList, DOCKS } from '@/tileos/lib/dock'
import { mergeTwins as mergeSameTodos, ungluedTitle } from '@/tileos/lib/sametodo'
import type { StepDef, StepRec } from '@/tileos/features/steps'
import type { EstTeam } from '@/tileos/data/estimates'
import type { AreaPreset, SurfaceDef } from '@/tileos/data/areas'

export type Page = 'today' | 'setup' | 'inbox' | 'upcoming' | 'tile' | 'tasks' | 'projects' | 'clients' | 'schedule' | 'money' | 'flow' | 'settings' | 'job' | 'crew' | 'estimates' | 'pos' | 'items' | 'designers' | 'subs' | 'suppliers' | 'directory' | 'pay' | 'team' | 'commissions' | 'reports' | 'profit' | 'leads'
export interface Route { page: Page; id?: string; tab?: string; q?: Record<string, string> }
export type Modal = { t: string; [k: string]: any }

export interface Rules {
  /** (Dec 27) where each customer's estimates were emailed last, by its name: there to start with next time */
  estTo?: Record<string, string>
  /** (Dec 24) WhatsApp's automatic messages (lib/waforms): each one on or off — off till turned on, and only once Meta
   *  approved it */
  wa?: import('@/lib/waforms').WaAuto
  /** (Dec 22) Leads: how many to reach each week (0: no goal) — (Dec 23) before the three goals below */
  leadGoal?: number
  /** (Dec 23, Jacob's "3 calls a week new / 1 visit a week existing/new / 3 follow ups") each person's goals a week */
  leadGoals?: Partial<Record<string, { calls: number; visits: number; follows: number }>>
  /** (Dec 23, Jacob: "the map… is disgusting") a clean map: CARTO's, with the company's key (it comes by email) */
  mapKey?: string
  /** commissions: the company's rate (%) on what's invoiced (4 unless it's changed), and its salespeople */
  commission?: { rate?: number; people?: SalesPerson[] }
  depositRule: 'warn' | 'block'
  depositPct: number
  retainage: number
  reminderDays: number
  /** (Jan 1) when each installer was sent his own page */
  pageSent?: Record<string, string>
  /** (Dec 28) the reports each login sees, once one was ticked by hand (data/model reportsOf) */
  reportsFor?: Partial<Record<Role, string[]>>
  /** the pages a login was given later and the admin unticked for it (model.ts pagesOf) */
  pagesOff?: Partial<Record<Role, string[]>>
  /** the admin checks in when something is this many work days late (2 unless he changes it) */
  checkInDays?: number
  waste: { floors: number; walls: number; mosaic: number; large: number }
  billingDay: number
  /** how the deposit comes off the progress bills: counted as billed first, a share of each bill, or at the end */
  depositOff?: 'first' | 'share' | 'final'
  /** coverage numbers for the material takeoff */
  mat: MatRules
  /** who orders our materials and handles deliveries — the site manager, unless the admin changes it */
  matBy?: PersonKey
  /** the company's getting-ready checklist (Settings → Checklist); empty = the standard one */
  steps?: StepDef[]
  /** which version of the checklist the saved list was made with (2 = the paperwork split into getting and entering it) */
  stepsV?: number
  /** when the admin set who does what (the window that asks once) */
  whoSet?: string
  /** which version of who-does-what he saved (3 = the steps that had nobody got someone) */
  whoV?: number
  /** automations the admin turned off (Settings → Automations) */
  autoOff?: string[]
  /** an every-day to-do someone skipped for a day ("rounds:ys" → that day): off their Today until the next one */
  skipped?: Record<string, string>
  /** (Dec 29) the jobs someone's going to that day: the ones added, and the ones that would be there and he isn't going to */
  rounds?: Record<string, { day: string; add: string[]; skip: string[] }>
  /** (Dec 9) an every-day line the admin marked urgent for someone ("yakov|crew" → by whom, that day): on top of their
   *  Today, in bold, that day — till it's done */
  hot?: Record<string, { by: string; on: string }>
  /** the crew list for the next work day: from this hour (18 = 6 PM) on the site manager's Today */
  crewAt?: number
  /** an estimate that went out: the follow-up comes this many days later (3 unless he changes it) */
  followDays?: number
  /** each part's steps in the company's order (Who does what: Move up / down) */
  stepOrder?: Record<string, string[]>
  /** who an automation goes to, when the admin picked someone (Settings → Automations): the crew list, the daily
   *  updates, Visit the jobs, installer pay, billing, invoice reminders */
  autoWho?: Record<string, PersonKey>
  /** (Dec 30, 20:51) another number is connected to Tile OS on purpose, one that can be lost: it sends on WhatsApp by itself. Not set, the way
   *  it is: WhatsApp goes by hand, from whoever sends it (lib/wahand) */
  waSoft?: boolean
  /** (Dec 31) the messages Meta approves: off, and nothing here turns them on (lib/wahand) */
  waForms?: boolean
  /** (Dec 27) who gets what on the office's WhatsApp (Settings, WhatsApp): the job, the bills, the prices (none picked: the usual one) */
  waWho?: import('@/lib/wasort').WaWho
  /** (Dec 30) who of us gets what's written on his jobs on his own WhatsApp, and answers from there (Settings, WhatsApp) */
  waTeam?: Partial<Record<PersonKey, boolean>>
  /** (Dec 30) the mailboxes emails about jobs come in from (Settings, Email), by address: switched on, and when; whose each one is */
  mailIn?: { on?: Record<string, string>; whose?: Record<string, PersonKey> }
  /** (Dec 27) the day's updates in one email, by themselves in the evening: to these people (none set: the owners) and any other address, and the hour at the latest (none set: 7 PM). Off: autoOff 'day-mail' */
  dayMail?: { to?: PersonKey[]; extra?: string[]; at?: number }
  /** the crew list, emailed when it's sent: to these people (none set: everyone on the team but estimating), or off */
  crewMail?: { off?: boolean; to?: PersonKey[]; /** (Dec 8) more addresses — anyone's, not only the team's */ extra?: string[] }
  /** (Dec 15) each day's crew list as it was sent (the last two weeks): that morning's email is the same, word for word,
   *  and Schedule → Crews shows it */
  crewSent?: Record<string, import('./lib/crewmail').CrewSent>
  /** (Dec 8) the standard saddles were put on the items (once: taken off after, they stay off) */
  saddlesIn?: boolean
  /** who does each estimate step by default — new estimates start with these people */
  estTeam?: EstTeam
  /** who does each estimate step, one or more people (the first leads) — the standard steps and the company's own;
   *  when a step isn't here, estTeam has its one person */
  estPeople?: Record<string, PersonKey[]>
  /** the company's own estimate steps, each after the step it follows (Settings → Who does what) */
  estSteps?: { key: string; label: string; after?: string; what?: string; off?: boolean }[]
  /** the areas a new estimate offers (empty = the standard list) and surfaces the company added */
  areas?: AreaPreset[]
  surfaces?: SurfaceDef[]
  /** which item each surface brings onto an estimate, when it isn't the standard one — set by the QuickBooks import */
  surfaceItems?: Record<string, string>
  /** grout colors the company added to the standard list */
  grouts?: Record<string, Grout>
  /** each installer's own prices for the work (his page → Prices): installer → item → his rate. An item he has no
   *  price for is paid at the item's standard rate (Items). His PO is drafted with these. */
  crewRates?: Record<string, Record<string, number>>
  /** (Dec 31) where each of them is from: his last PO, typed in, or QuickBooks (features/hisprice) */
  crewRatesFrom?: Record<string, Record<string, { by: 'po' | 'hand' | 'qb'; po?: string; on?: string; sure?: boolean; was?: number; but?: string[] }>>
  /** (Dec 31) the day every PO's lines were brought to the cent (features/qbpo toCents) */
  poCents?: string
  /** (Dec 31) the day prices nobody was ever paid (the middle of two others) were put right */
  crewMiddleAt?: string
  /** (Dec 31) the installers' bills: the day they come in (0 Sunday to 6; Thursday when nobody picked), and when each one was asked for his last */
  billDay?: number; billAsked?: Record<string, string>
  /** (Dec 28) the day QuickBooks last filled in what was missing in them */
  crewRatesAt?: string
  /** (Dec 29) and the day the drafts took his prices as they are now */
  crewDraftsAt?: string
  /** (Dec 25) work installers aren't paid for (an item, or a line's words): never on a PO. (Dec 31) 'free': on it, with no pay. false: paid
   *  like the rest, whatever is usual (lib/unpaid) */
  noPay?: Record<string, boolean | 'free'>
  /** (Dec 26) who looks over an installer's PO before it goes, and whether the next one goes to him first */
  poCheck?: { on?: boolean; /** picked in the window that shows what goes out (Dec 29) */ picked?: boolean; key?: PersonKey; name?: string; phone?: string; email?: string; /** (Dec 28) not on WhatsApp, not by email (both, unless it says) */ noWa?: boolean; noMail?: boolean }
  /** (Dec 29) the day's jobs, sent together at the end of the day: to whom (nobody put in: David, the way his POs reach him), how,
   *  and whether each contractor gets his own job too */
  dayTo?: { key?: PersonKey; name?: string; phone?: string; email?: string; noWa?: boolean; noMail?: boolean; theirs?: boolean }
  /** (Dec 29) the last day that went, by hand: the evening's own email stays home */
  daySent?: { day: string; at: string; to: string; by: string[] }
  /** (Dec 28) how an installer's PO goes to him: both, unless one is off */
  poWay?: { noWa?: boolean; noMail?: boolean }
  /** (Dec 10) each installer's papers on file — insurance, workers' comp, W-9 — with the day each runs out */
  subPapers?: Record<string, import('./data/directory').SubPaper[]>
  /** what we pay the installer should stay under this share of the estimate — the line on the PO meter (50 = half) */
  laborPct?: number
  /** each installer's usual share of a job, read from QuickBooks: what we paid him for a project ÷ what its customer pays
   *  (the middle one of his projects) — and when it was read */
  crewPct?: Record<string, number>
  qbRatesAt?: string
  /** QuickBooks vendors matched to installers by hand: vendor id → installer ('' = not one of ours) */
  qbVendors?: Record<string, string>
  /** which QuickBooks product or service each kind of bill goes on (Settings → Connections) — none picked: QuickBooks'
   *  own "Services" */
  qbItems?: Partial<Record<'deposit' | 'progress' | 'final' | 'retainage' | 'change', { id: string; name: string }>>
  /** the emails Tile OS sends: who each kind comes from, and who's copied on every one (Settings → Email) */
  /** (Dec 28) the words of each email, and what's the same on all of them (Settings → Email, lib/mailwords) */
  mailWords?: Partial<Record<import('@/tileos/lib/mailwords').MailKey, import('@/tileos/lib/mailwords').MailWords>>
  mailLook?: import('@/tileos/lib/mailwords').MailLookRules
  email?: { estimates?: string; invoices?: string; other?: string; /** copied on every email */ cc?: string[]; /** copied on that kind only */ ccEstimates?: string[]; ccInvoices?: string[]; ccOther?: string[] }
}

/** (Dec 8) something deleted — what it was, who deleted it and when, and all of it, to put back */
export type Trashed = { id: string; kind: 'task' | 'ipo' | 'lead'; title: string; jobId?: string; by: PersonKey; /** when (ISO) */ at: string; data: any }
/** deleted lately: this one first, nothing older than 30 days */
export function toTrash(s: Data, x: Omit<Trashed, 'at' | 'id'> & { id: string }) {
  const keep = Date.now() - 30 * 86400000
  s.trash = [{ ...x, id: `${x.kind}:${x.id}`, at: new Date().toISOString() }, ...(s.trash || []).filter((y) => y.id !== `${x.kind}:${x.id}` && Date.parse(y.at) > keep)]
}
export interface Data {
  jobs: Record<string, Job>
  /** the clients — GCs, developers, owners */
  clients: Record<string, Customer>
  /** each project's tiles, by the tag on the finish schedule: picture, size, grout, who orders it */
  tiles: Record<string, Record<string, Tile>>
  tasks: Task[]
  money: MoneyItem[]
  pos: PO[]
  mats: OurMat[]
  checks: TileCheck[]
  bookings: Booking[]
  ready: ReadyItem[]
  pricing: Record<string, Pricing>
  hist: Record<string, HistEntry[]>
  rooms: Record<string, Room[]>
  notices: Notice[]
  lost: { name: string; client: string; reason: string; date: string }[]
  punch: PunchItem[]
  diary: Record<string, DiaryEntry[]>
  ipos: IPO[]
  prep: Record<string, Prep>
  notes: Record<string, Note[]>
  items: Item[]
  estimates: Estimate[]
  designers: Designer[]
  /** who we buy from */
  suppliers: SupplierInfo[]
  rules: Rules
  /** meetings and walkthroughs, with a day and a time */
  events: CalEvent[]
  /** who signs in, and what each login sees */
  team: Member[]
  access: Record<Role, string[]>
  shortages: Shortage[]
  /** (Dec 8) what was deleted lately (a to-do, an installer's PO) — kept 30 days, to be put back */
  trash: Trashed[]
  /** a job's conversation as it was kept until Dec 29 (read with the new ones: features/jobchat) */
  messages: Record<string, Msg[]>
  /** (Dec 29) every job's chat, a row for each message */
  chat: ChatMsg[]
  /** installer pay by week: approved, or questioned */
  pay: Record<string, { status: 'approved' | 'paid' | 'asked'; amount: number; date: string; note?: string }>
  /** files kept with the projects — the tile paperwork, plans, photos */
  files: FileRec[]
  /** each project's checklist: what was checked off by hand, owners changed, dates set */
  stepRecs: Record<string, Record<string, StepRec>>
  /** steps added to just one project */
  jobSteps: Record<string, StepDef[]>
  /** clients, designers, installers and suppliers marked inactive — 'client:parkplace', 'crew:caesar' */
  inactive: string[]
  /** the inbox, per person: "<conversation>|<person>" → how many messages they've seen, whether they put it away
   *  (at which count — a new message brings it back) or marked it unread */
  seen: Record<string, { n: number; away?: number; unread?: boolean }>
  /** (Dec 1) what someone put off their own Today without doing it — "<person>|step:<project>:<step>",
   *  "<person>|ci:<thing>" → the day. It stays on the project; it's only off that person's list */
  ignored: Record<string, { day: string; /** (Dec 23) when (ms) — a list looked over: what's given after it is new */ at?: number }>
  /** (Dec 15, Jacob: "I want to see yesterday's, the day before — every day where we had people — and modify it") each
   *  day's crew list as it was sent (or fixed after), by its day: who was where, how many people. Kept for good */
  crewDays: Record<string, import('./lib/crewmail').CrewSent>
  /** (Dec 22) Leads: who to reach, who was reached and what they said */
  leads: import('./data/leads').Lead[]
  /** (Dec 26) jobs put to a few installers: who can do it (features/poask) */
  asks: import('./data/field').Ask[]
  /** (Dec 31) what the installers billed, the lines of their POs they checked off (lib/crewbill) */
  bills: import('@/lib/crewbill').CrewBill[]
  /** (Dec 25, Jacob: "QuickBooks doesn't know whether it's pending approval or still revision needed… I gotta be able to
   *  move things") where a job in QuickBooks really stands, set here, by its QuickBooks customer — until QuickBooks has
   *  news (a newer estimate for it, or that one accepted or turned down there) */
  qbStand: Record<string, QbStand>
  /** (Dec 27) an estimate in QuickBooks being changed here, by its id there: what's written so far, until it's put back
   *  there (features/estwrite) */
  estDrafts: Record<string, EstDraft>
  /** (Dec 31) an estimate in QuickBooks, by its id: each time it was changed, by whom, and what (the newest first) */
  estLog: Record<string, import('@/lib/estdiff').EstChange[]>
}
export type EstDraft = { lines: import('./features/estlist').WLine[]; /** the version of it this was started on */ sync: string; by: PersonKey; at: string }
export type QbStand = {
  cat: 'sent' | 'revision' | 'approved' | 'lost'
  by: PersonKey
  /** the day it was set */
  on: string
  /** QuickBooks' newest estimate for the job then, and where it stood there */
  newest: string
  was: string
}

interface UI {
  role: Role
  route: Route
  modals: Modal[]
  past: Past[]
  paletteOpen: boolean
}

interface Actions {
  setRole: (r: Role) => void
  go: (r: Route) => void
  open: (m: Modal) => void
  close: () => void
  /** close one window by its place in the stack (it finished what it was opened for) — the ones above it stay */
  closeLevel: (i: number) => void
  closeAll: () => void
  swap: (m: Modal) => void
  setPalette: (v: boolean) => void
  undo: () => void
  /** swap in a whole set of data — a saved test, a fresh start or the sample — without an undo step */
  replaceData: (d: Data) => void
  commit: (fn: (s: Store) => void, msg?: string, opts?: { /** false: nothing to take back. A function: how this one is */ undo?: boolean | (() => void); sub?: string; flow?: FlowStep[]; to?: { who: PersonKey; what: string }[]; close?: boolean; tone?: 'ok' | 'warn' | 'done' | 'wait'; /** it's on its way out: what came of it is said after */ going?: boolean }) => void
  log: (jobId: string, e: Omit<HistEntry, 'date'> & { date?: string }) => void
  /* tasks */
  completeTask: (id: string, result?: string) => void
  waitTask: (id: string, on: string, back: string) => void
  laterTask: (id: string, until: string) => void
  /** on hold: off Today — until the day it says (that day it's back on Today, to check in), or until it's taken off hold */
  holdTask: (id: string, until?: string) => void
  reopenTask: (id: string) => void
  reassignTask: (id: string, owner: PersonKey) => void
  setTaskDue: (id: string, due: string) => void
  noteTask: (id: string, text: string, as?: PersonKey) => void
  addTask: (t: Partial<Task> & { jobId: string; title: string }) => void
}

export type Store = Data & UI & Actions

/** (Dec 4) everyone watching a to-do: whoever asked to, and whoever gave it or asked for it (unless they stopped) —
 *  never whoever does it */
export const watchingOf = (t: Pick<Task, 'followers' | 'givenBy' | 'by' | 'owner' | 'also' | 'unwatched'>): PersonKey[] =>
  Array.from(new Set([...(t.followers || []), t.givenBy, t.by].filter((p): p is PersonKey => !!p && p !== ('system' as PersonKey)))).filter((p) => p !== t.owner && !t.also?.includes(p) && !t.unwatched?.includes(p))
/** (Dec 1) everyone on a to-do: whose it is, who shares or watches it, who asked for it, gave it or made it */
export function involvedIn(t: Pick<Task, 'owner' | 'also' | 'followers' | 'by' | 'givenBy' | 'log' | 'unwatched'>): PersonKey[] {
  return Array.from(new Set([t.owner, ...(t.also || []), ...(t.followers || []), t.by, t.givenBy, t.log?.[0]?.who].filter((p): p is PersonKey => !!p && p !== ('system' as PersonKey) && (p === t.owner || !t.unwatched?.includes(p)))))
}
/** the next check with the GC after hearing from him: the day he said, else three work days on — every work day in
 *  the last week before it's needed (the same as gcwait's nextAsk) */
function nextGcAsk(t: Pick<Task, 'needBy' | 'promised'>, from = TODAY_T): string {
  if (t.promised && t.promised > from) return t.promised
  const n = t.needBy ? daysBetween(from, t.needBy) : undefined
  let d = from
  for (let k = 0; k < (n === undefined ? 2 : n > 7 ? 3 : 1);) { d = addDays(d, 1); if (dow(d) !== 0 && dow(d) !== 6) k++ }
  if (t.needBy && n !== undefined && n > 7) { const wk = workday(addDays(t.needBy, -7)); if (wk > from && wk < d) return wk }
  return d
}

const ME: Record<Role, PersonKey> = {
  owner: 'ys', pm: 'ys', site: 'yakov', office: 'office', takeoff: 'takeoff', estimator: 'estimator', sales: 'office', materials: 'materials', accounting: 'accounting', crew: 'philip', client: 'gcpp',
}
export const meOf = (r: Role) => ME[r]

export function homeOf(r: Role): Route {
  if (r === 'accounting') return { page: 'money' }
  if (r === 'crew') return { page: 'crew' }
  return { page: 'today' }
}

function parseHash(): Route {
  const h = (typeof location !== 'undefined' ? location.hash : '').replace(/^#\/?/, '')
  const [page, id, tab] = h.split('/')
  const pages: Page[] = ['today', 'upcoming', 'tasks', 'projects', 'clients', 'schedule', 'money', 'flow', 'settings', 'job', 'crew', 'estimates', 'pos', 'items', 'designers', 'subs', 'suppliers', 'directory', 'pay', 'team', 'commissions', 'reports', 'profit', 'leads']
  /* (an old link to a project: over Projects, see openLink) */
  if (page === 'job') return { page: 'projects' }
  if (pages.includes(page as Page)) return { page: page as Page, id, tab }
  return { page: 'today' }
}
/** a link straight to a project ('#/job/118/progress'): its window */
function openLink(): Modal[] {
  const [page, id, tab] = (typeof location !== 'undefined' ? location.hash : '').replace(/^#\/?/, '').split('/')
  return page === 'job' && id ? [{ t: 'job', id, tab }] : []
}
export function routeToHash(r: Route) {
  return '#/' + [r.page, r.id, r.tab].filter(Boolean).join('/')
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x))

export function initialData(): Data {
  const jobs = clone(JOBS0)
  const rooms = clone(ROOMS)
  /* progress is computed from the surfaces wherever the plan has square feet */
  Object.entries(rooms).forEach(([id, rs]) => {
    if (!hasSF(rs)) return
    rs.forEach((r) => (r.pct = roomPct(r)))
    if (jobs[id]) jobs[id].pct = jobPct(rs)
  })
  /* the site manager's own work belongs to him */
  const tasks = clone(TASKS0).map((t) => (t.owner === 'ys' && t.for.length === 1 && t.for[0] === 'site' ? { ...t, owner: 'yakov' as const } : t))
  /* Mark Drive's wall tile isn't picked yet, so its tile selection is still open */
  rooms.mdrive?.forEach((r) => r.surfaces.forEach((x) => { if (x.reason === 'Wall tile not confirmed') x.tile = '' }))
  const contracts: Record<string, number> = {}
  Object.entries(BILLING).forEach(([id, b]) => (contracts[id] = b.contract))
  /* what QuickBooks shows billed and paid before Tile OS — the part the sample's bills here don't cover */
  Object.entries(BILLING).forEach(([id, b]) => {
    const j = jobs[id]
    if (!j) return
    const total = b.contract + b.changes
    const sent = MONEY0.filter((m) => m.jobId === id && ['deposit', 'progress', 'final'].includes(m.kind) && (m.state === 'waiting' || m.state === 'paid') && m.amount)
    const billed = sent.reduce((n, m) => n + (m.amount || 0), 0)
    const paid = sent.reduce((n, m) => n + (m.state === 'paid' ? m.amount || 0 : m.paid || 0), 0)
    const changes = MONEY0.filter((m) => m.jobId === id && m.kind === 'change' && m.step >= 0 && m.amount).reduce((n, m) => n + (m.amount || 0), 0)
    const r = (n: number) => (n < total * 0.015 ? 0 : Math.round(n / 10) * 10)
    j.before = { billed: r((total * b.billedPct) / 100 - billed), paid: r((total * b.paidPct) / 100 - paid), retainage: b.retainage, changes: Math.max(0, b.changes - changes) }
  })
  const d = shiftDeep({
    jobs,
    clients: clone(CUSTOMERS0),
    tiles: {},
    tasks,
    money: clone(MONEY0),
    pos: clone(POS0),
    mats: clone(OURMATS),
    checks: clone(TILECHECKS),
    bookings: clone(BOOKINGS0),
    ready: clone(READY0),
    pricing: clone(PRICING0),
    hist: {
      /* Green Tree, this week */
      green: [
        { date: 'Oct 1', who: 'office', kind: 'material', title: 'Best Tile: the missing T-04 comes Thursday', detail: '6 boxes' },
        { date: 'Sep 30', who: 'yakov', kind: 'material', title: 'Tile delivered · with problems', detail: 'T-05 3 boxes broken · T-07 4 boxes wrong (honed, not polished) · T-04 6 boxes missing' },
        { date: 'Sep 30', who: 'yakov', kind: 'question', title: 'Site check. The water isn’t on yet', detail: 'The GC says Friday. Heights, electrical and plumbing are fine.' },
        { date: 'Sep 30', who: 'yakov', kind: 'material', title: 'Materials ordered from Infinity', detail: 'Thinset, grout, membrane · delivery Monday' },
        { date: 'Sep 29', who: 'ys', kind: 'decision', title: 'Design walkthrough with the designer', detail: 'Grout warm gray · feature wall centered on the doors · niches move 6″ left' },
      ],
    },
    rooms,
    notices: clone(NOTICES0),
    lost: clone(LOST0),
    punch: clone(PUNCH0),
    diary: clone(DIARY0),
    ipos: clone(IPOS0),
    prep: clone(PREP0),
    notes: clone(NOTES0),
    items: clone(ITEMS0),
    estimates: [...clone(PRICING_ESTIMATES), ...approvedEstimates(contracts, rooms)],
    designers: clone(DESIGNERS0),
    suppliers: clone(SUPPLIERS0),
    rules: { depositRule: 'warn', depositPct: 20, retainage: 10, reminderDays: 3, waste: { floors: 10, walls: 12, mosaic: 15, large: 10 }, billingDay: 25, mat: { ...MAT_RULES0 }, matBy: 'yakov' },
    events: clone(EVENTS0),
    pay: { 'philip:2026-09-14': { status: 'paid', amount: 3027, date: 'Sep 21' } },
    team: clone(TEAM0),
    shortages: clone(SHORTAGES0),
    trash: [],
    messages: clone(MESSAGES0),
    chat: [],
    access: Object.fromEntries(ROLES.map((r) => [r.key, [...r.nav]])) as Record<Role, string[]>,
    /* the rough-ins were looked at during the site visits of the projects that are already ready */
    stepRecs: {
      ...Object.fromEntries(['530', 'mdrive', 'wilk', 'green'].map((id) => [id, { rough: { done: 'Sep 24', by: 'yakov' } }])),
      /* Green Tree: the site check found the water isn't on yet */
      green: { rough: { done: 'Sep 24', by: 'yakov' }, design: { done: 'Sep 29', by: 'ys', note: 'Walked it with the designer Sep 29' }, heights: { checks: { heights: { ok: true }, electric: { ok: true }, plumbing: { ok: true }, water: { ok: false, note: 'The GC says Friday' }, ready: { ok: true } } } },
    } as Record<string, Record<string, StepRec>>,
    jobSteps: {},
    files: [],
    inactive: [],
    seen: clone(SEEN0),
    ignored: {},
    crewDays: {},
    leads: [],
    asks: [],
    bills: [],
    qbStand: {},
    estDrafts: {},
    estLog: {},
  } as Data)
  ensureTiles(d)
  /* the last four weeks of finished work — so the team report has something to show (sample only) */
  d.tasks.push(...sampleHistory(TODAY_T))
  /* (made for today already: not moved with the sample's days) */
  d.bills = sampleBills()
  /* 115 Park's tile paperwork is in: the store is sending enough of every tile (with the extra for cuts) */
  Object.values(d.tiles['115'] || {}).forEach((t) => {
    const on = (d.rooms['115'] || []).flatMap((r) => r.surfaces).filter((x) => x.tile === t.tag)
    const need = on.reduce((n, x) => n + (x.sf || 0) * (/floor/i.test(x.name) ? 1.1 : 1.12), 0)
    t.paper = { qty: Math.ceil(need / 10) * 10 + 10, unit: 'SF' }
  })
  return d
}
/** every tile tag a project uses has its tile record — the sample's tiles fill in any that are missing
 *  (a real project's tiles are added on its Scope tab, so nothing is filled in for them) */
export function ensureTiles(d: Pick<Data, 'tiles' | 'rooms' | 'checks' | 'shortages' | 'estimates'>) {
  if (!d.tiles) (d as any).tiles = {}
  const need = (jobId?: string, tag?: string) => {
    if (!jobId || !tag || !TILES[tag] || d.tiles[jobId]?.[tag]) return
    if (!d.tiles[jobId]) d.tiles[jobId] = {}
    const on = (d.rooms[jobId] || []).flatMap((r) => r.surfaces).find((x) => x.tile === tag && x.grout)
    d.tiles[jobId][tag] = { ...TILES[tag], ...(on ? { grout: on.grout, joint: on.joint } : {}) }
  }
  Object.entries(d.rooms || {}).forEach(([j, rs]) => rs.forEach((r) => r.surfaces.forEach((x) => need(j, x.tile))))
  ;(d.checks || []).forEach((c) => need(c.jobId, c.tag))
  ;(d.shortages || []).forEach((x) => need(x.jobId, x.tag))
  ;(d.estimates || []).forEach((e) => e.revs.forEach((r) => r.lines.forEach((l) => need(e.jobId, l.tile))))
}
const MD_RE = /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}$/
/** "Tomorrow", "Thu", "Next Mon" → "Oct 15": once it's saved, a date stays that date (tomorrow becomes today, then late) */
export function pinDate(label?: string) {
  if (!label || MD_RE.test(label) || /, \d{4}$/.test(label) || /this week/i.test(label)) return label
  const iso = isoFromLabel(label)
  /* (Nov 27) a day in the new year keeps its year: "In 2 weeks" on Dec 22 is Jan 5, 2027, never a January gone by */
  return iso ? keptLabel(iso) : label
}
function pinDates(s: Data) {
  s.tasks.forEach((t) => {
    if (t.state === 'done') {
      /* the day it was done, kept as a date (Just now / 9:12 AM don't say which day) — the last dated line on it, or today */
      if (!t.doneOn) {
        const d = MD_RE.test(t.doneAt || '') ? isoFromLabel(t.doneAt) : [...(t.log || [])].reverse().map((l) => (MD_RE.test(l.date) ? isoFromLabel(l.date) : undefined)).find(Boolean)
        t.doneOn = d || TODAY_T
      }
      return
    }
    const a = pinDate(t.due); if (a !== t.due) t.due = a
    const b = pinDate(t.followUp); if (b !== t.followUp) t.followUp = b
    const c = pinDate(t.laterUntil); if (c !== t.laterUntil) t.laterUntil = c
  })
  Object.values(s.jobs).forEach((j) => { if (j.next?.due) { const d = pinDate(j.next.due); if (d !== j.next.due) j.next.due = d } })
  /* a touch-up's day too: "Today" when it was logged is that date from then on (so it goes late like everything else) */
  s.punch.forEach((p) => { if (p.due && p.status !== 'verified') { const d = pinDate(p.due); if (d && d !== p.due) p.due = d } })
}
/** (Dec 3) one way to put something on top: Urgent. A to-do someone starred (before stars were folded in) is urgent —
 *  the same place on top of Today, now in bold. Done once, when the data comes in */
function starsToUrgent(s: Data) {
  s.tasks.forEach((t) => {
    if (!t.stars?.length) return
    if (t.state !== 'done') t.urgent = true
    delete t.stars
  })
}
/** (Dec 7) a project being installed: how far it is comes from its scope (every wall and floor, by its square feet) once
 *  the scope has them — never a number typed in before the scope was in */
function syncPct(s: Data) {
  for (const [id, rs] of Object.entries(s.rooms || {})) {
    const j = s.jobs[id]
    /* (Dec 22, Jacob: "4 Cedar says 0 installed… I selected already that I tiled certain areas") a project's % is its
       walls and floors, with or without their square feet (each without its square feet counts the same) */
    if (!j || !['installation', 'punch'].includes(j.stage) || !rs || !rs.some((r) => r.surfaces.length)) continue
    setPctFromRooms(j, rs)
  }
}
/** (Dec 7) the same to-do twice is one (lib/sametodo): looked over when the data comes in and each time a to-do is
 *  made. What was merged, to say so */
function sameTodos(s: Data): { keep: string; gone: string; title: string }[] {
  /* (Dec 8) words glued together when it was written: apart (it says so in its history) */
  for (const t of s.tasks) {
    if (t.state === 'done' || t.step) continue
    const fixed = ungluedTitle(t.title)
    if (!fixed) continue
    const said = `Fixed the words · it said “${t.title}”`
    if (!(t.log || []).some((l) => l.text === said)) (t.log ||= []).push({ date: NOW_T, who: 'system', text: said } as any)
    t.title = fixed
  }
  const touch = new Set(s.punch.map((p) => p.taskId).filter(Boolean) as string[])
  const r = mergeSameTodos(s.tasks, { now: NOW_T, isoOf: (l) => (l ? isoFromLabel(l) || undefined : undefined), skip: touch })
  if (!r.merged.length) return []
  s.tasks = r.tasks
  r.merged.forEach((m) => {
    const t = s.tasks.find((x) => x.id === m.keep)
    if (t?.jobId) (s.hist[t.jobId] ||= []).unshift({ date: NOW_T, who: 'system', kind: 'field', title: 'Two to-dos were the same: one now', detail: `“${m.title}” went into “${t.title}”` } as any)
  })
  return r.merged
}
/** (Dec 16, Jacob's screenshots: four "Notify GC no crew tomorrow" from Dec 14 still on Yakov's Today two days later) a
 *  heads-up about a day with no crew is no use once that day is over: it closes by itself, and its history says so. The
 *  day it's about is the one its words name (today, tomorrow, a weekday), counted from the day it was due, else made */
const NO_CREW = /\bno crew\b|\bnobody (at|on site|there)\b|\bno one (at|on site|there)\b/i
/** …only a heads-up to someone outside (tell, notify, let know… the GC, the client): a problem about a crew not showing
 *  up stays open */
const HEADS_UP = /\b(tell|notify|let\b[\w\s]*\bknow|inform|heads[- ]?up|update)\b/i
const TO_THEM = /\b(gc|g\.c\.|contractor|builder|super|client|customer|homeowner|owner)\b/i
const WEEKDAY_RE = /\b(sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)\b/
const WEEKDAY_OF: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
export function noCrewDay(t: Pick<Task, 'title' | 'due' | 'log'>): string | undefined {
  if (!NO_CREW.test(t.title) || !HEADS_UP.test(t.title) || !TO_THEM.test(t.title)) return undefined
  const made = t.log?.[0]?.date && MD_RE.test(t.log[0].date) ? isoFromLabel(t.log[0].date) : undefined
  const base = isoFromLabel(t.due || '') || made
  if (!base) return undefined
  const w = t.title.toLowerCase()
  if (/\b(tomorrow|tmrw|tom)\b/.test(w)) return addDays(base, 1)
  const m = w.match(WEEKDAY_RE)
  if (m) { const want = WEEKDAY_OF[m[1].slice(0, 3)]; let d = base; for (let i = 0; i < 7 && dow(d) !== want; i++) d = addDays(d, 1); return d }
  return base
}
function closeStaleNoCrew(s: Data) {
  s.tasks.forEach((t) => {
    if (t.state === 'done' || t.repeat || t.step) return
    const day = noCrewDay(t)
    if (!day || day >= TODAY_T) return
    t.state = 'done'
    t.doneOn = day
    t.doneAt = md(day)
    t.result = 'Not needed: that day is over'
    ;(t.log ||= []).push({ date: md(TODAY_T), who: 'system', text: 'Closed by itself · that day is over' } as any)
  })
}
/** (Dec 8) the standard saddles (Standard and Hollywood, the usual sizes) on the company's items — once: what's taken
 *  off or changed after that stays the company's own */
function addSaddles(s: Data) {
  if (!s.items?.length || s.items.some((i) => /^m-saddle-(std|hw)-/.test(i.id)) || s.rules?.saddlesIn) return
  s.items = [...s.items, ...SADDLES.filter((x) => !s.items.some((i) => i.id === x.id))]
  if (s.rules) s.rules.saddlesIn = true
}
/** (Dec 24, Jacob's catalog: "Laticrete 253 White and Grey, 254 White, Hydro Ban XP and 9235…") the materials
 *  Cobblestone buys, on the company's items — once: one taken off after stays off; the 254 white gets its name */
function addCatalog24(s: Data) {
  if (!s.items?.length || (s.rules as any)?.catalog24) return
  const off = new Set((s.inactive || []).filter((k) => k.startsWith('item:')).map((k) => k.slice(5)))
  s.items = [...s.items, ...ITEMS0.filter((x) => CATALOG_DEC24.includes(x.id) && !off.has(x.id) && !s.items.some((i) => i.id === x.id))]
  const named = (id: string, was: string, now: string) => { const x = s.items.find((i) => i.id === id); if (x && x.name === was) x.name = now }
  named('m-white', 'White thinset for glass and marble · 50 lb', 'Laticrete 254 · white · 50 lb')
  named('m-membrane', 'Uncoupling membrane · roll', 'DITRA · roll')
  named('m-wp', 'Waterproofing · pail', 'Hydro Ban · 5 gal')
  if (s.rules) (s.rules as any).catalog24 = true
}
/** fixes the data gets once it's in, registered by the parts that know how (so the store needs no import of them) */
export const LOAD_HEALS: ((s: Data) => void)[] = []
/** (Dec 24, Jacob: "switch it to 17 square feet per sheet. Because it's not 18, it's due to waste") the lath's number,
 *  once: 18 (the old standard) becomes 17. A number the company set itself stays */
function lathAt17(s: Data) {
  if (!s.rules?.mat || (s.rules as any).lath17) return
  if (s.rules.mat.mesh === 18) s.rules.mat.mesh = 17
  ;(s.rules as any).lath17 = true
}
/** the prefab shower pieces (niches, benches, curbs, trays, drains) were never bought: off the items, unless something uses one */
function retireMats(s: Data) {
  if (!s.items?.some((i) => RETIRED_MATS.includes(i.id))) return
  let used = ''
  try { used = JSON.stringify([s.mats, s.pos, s.ipos, s.estimates]) } catch { return }
  s.items = s.items.filter((i) => !RETIRED_MATS.includes(i.id) || used.includes(JSON.stringify(i.id)))
}
/** touch-ups saved before their days were kept as dates: "Today", "Tomorrow", "Fri" meant the day they were logged (and
 *  on from it) — worked out from that day (the first line of their to-do), not from today. One logged "Today" three
 *  days ago is three days late, not due today. Done once, when the data comes in */
function healPunchDays(s: Data) {
  const DOWS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
  s.punch.forEach((p) => {
    if (!p.due || p.status === 'verified' || MD_RE.test(p.due) || /^\d{4}-/.test(p.due) || /\d{4}$/.test(p.due)) return
    const t = p.taskId ? s.tasks.find((x) => x.id === p.taskId) : undefined
    const from = t?.log?.[0]?.date && MD_RE.test(t.log[0].date) ? isoFromLabel(t.log[0].date) : undefined
    if (!from || from > TODAY_T) { const d = pinDate(p.due); if (d) p.due = d; return }
    const l = p.due.trim().toLowerCase()
    const wd = DOWS.findIndex((k) => l.startsWith(k))
    const next = (day: number, start: string) => { let d = start; while (new Date(d + 'T12:00:00').getDay() !== day) d = addDays(d, 1); return d }
    const meant = l === 'today' || l === 'now' ? from : l === 'tomorrow' ? addDays(from, 1) : l === 'next mon' || l === 'next week' ? next(1, addDays(from, 1)) : l === 'in 2 weeks' ? addDays(from, 14) : wd >= 0 && l.length <= 9 ? next(wd, from) : undefined
    const d = meant ? keptLabel(meant) : pinDate(p.due)
    if (d) p.due = d
  })
}
export const DATA_KEYS: (keyof Data)[] = ['jobs', 'clients', 'tiles', 'tasks', 'money', 'pos', 'mats', 'checks', 'bookings', 'ready', 'pricing', 'hist', 'rooms', 'notices', 'lost', 'punch', 'diary', 'ipos', 'prep', 'notes', 'items', 'estimates', 'designers', 'suppliers', 'rules', 'events', 'pay', 'team', 'access', 'shortages', 'trash', 'messages', 'chat', 'files', 'stepRecs', 'jobSteps', 'inactive', 'seen', 'ignored', 'crewDays', 'leads', 'asks', 'bills', 'qbStand', 'estDrafts', 'estLog']
/** a clean start for testing: no projects, estimates, tasks or clients — the team, logins, items and settings stay */
export function freshData(keep: Data): Data {
  const d = initialData()
  const out: any = {}
  DATA_KEYS.forEach((k) => (out[k] = Array.isArray((d as any)[k]) ? [] : typeof (d as any)[k] === 'object' && (d as any)[k] !== null ? {} : (d as any)[k]))
  out.lost = []
  /* the company's own QuickBooks items, and the setting materials the takeoff orders from */
  const hasQB = keep.items.some((i) => i.id.startsWith('qb-'))
  out.items = hasQB ? clone(keep.items) : [...clone(QB_ITEMS), ...clone(ITEMS0.filter((i) => i.type === 'material'))]
  out.rules = clone(keep.rules)
  if (!hasQB) out.rules.surfaceItems = { ...QB_SURFACE_ITEMS }
  out.team = clone(keep.team)
  out.suppliers = clone(keep.suppliers?.length ? keep.suppliers : SUPPLIERS0)
  out.access = clone(keep.access)
  out.inactive = []
  out.pay = {}
  return out as Data
}
export const pickData = (s: Data): Data => {
  const d: any = {}
  DATA_KEYS.forEach((k) => (d[k] = (s as any)[k]))
  return d
}
const pick = (s: Store): Data => {
  const d: any = {}
  DATA_KEYS.forEach((k) => (d[k] = (s as any)[k]))
  return d
}

/** a change that can be taken back: everything the way it was before it, and right after it */
type Past = { was: Data; now: Data }
function takeBack(m: Past) {
  const s = useStore.getState()
  if (!s.past.includes(m)) return
  useStore.setState({ past: s.past.filter((x) => x !== m), ...Object.fromEntries(DATA_KEYS.map((k) => [k, undone(m.was[k], m.now[k], (s as any)[k])])) } as any)
  showPop({ title: 'Undone. Back to how it was' })
}
export const NOW = NOW_T
let tid = 100
/** in the real app every device adds its own short tag to new ids, so two people never make the same one */
export const ID = { sfx: '' }
/** new task numbers carry on after the ones already saved */
export const seedTasks = (n: number) => { if (n >= tid) tid = n + 1 }

/** the real app (sign-in, the company's database) never holds the sample, not even for a moment: everything in it
 *  comes from the database. Its first page sets this flag before any of the app's code loads. */
export const REAL_APP = typeof globalThis !== 'undefined' && !!(globalThis as any).__TILEOS_REAL__
/** what the app holds before anything is opened: the sample in the preview, a clean start in the real app */
const startData = (): Data => (REAL_APP ? freshData(initialData()) : initialData())

/* (Nov 27) the phone's back (an Android's swipe from the edge, a browser's Back): with a window open it closes that
   window — one at a time — instead of leaving the page. While any window is open, one history entry of ours sits on
   top; Back takes it off and closes the top window (another one under it: the entry goes back on). Closed any other
   way, the entry goes too. A page change while one is open takes the entry's place */
let winEntry = false
let navigating = false
/** how far down each page was when it was left — the way back puts it there again */
const scrollOf: Record<string, number> = {}
export const scrollWas = (page: string) => scrollOf[page] || 0
/* our own Backs (a window closed another way) arrive later, each as a popstate we don't act on. Until they have, the
   history is left alone: putting our entry back, a page change — they wait for them and happen then (done at once,
   a window closed and the next one opened in the same moment, then closed, went one entry too far: off the app) */
let backs = 0
let lastBack = 0
let waiting: (() => void)[] = []
const settled = (f: () => void) => { if (backs > 0) waiting.push(f); else f() }
const flush = () => { const fs = waiting; waiting = []; fs.forEach((f) => f()) }
const ourBack = () => {
  backs++
  lastBack = Date.now()
  history.back()
  /* never stuck: a Back that hasn't arrived in 2 seconds isn't coming */
  setTimeout(() => { if (backs > 0 && Date.now() - lastBack >= 1900) { backs = 0; flush() } }, 2000)
}
/* (never location.hash = …: that fires a Back of its own, right then, and Back closes windows) */
const toPage = (h: string) => settled(() => {
  if (winEntry) { winEntry = false; history.replaceState(null, '', h) }
  else if (location.hash !== h) history.pushState(null, '', h)
})
/** (Dec 7) the windows over the page — not one docked beside its list (Back doesn't close that one: it's the page) */
const overPage = (l: Modal[]) => l.filter((m) => !m.dock).length
/** a window is open and our entry isn't on top: it goes on */
const putEntry = () => settled(() => {
  if (winEntry || !overPage(useStore.getState().modals)) return
  history.pushState({ tileosWin: 1 }, '', location.href)
  winEntry = true
})

/** (Dec 29, 18:54) a phone: the to-do open right in its list (features/here), while he's in it. It's what closes when it's done, never the
 *  window its list is in */
export const lineOpen: { fold?: () => void; /** the windows open under it */ under: number } = { under: 0 }

export const useStore = create<Store>()(
  immer((set, get) => ({
    ...startData(),
    role: 'owner',
    route: parseHash(),
    modals: openLink(),
    past: [],
    paletteOpen: false,

    setRole: (r) => {
      navigating = true
      set((s) => {
        s.role = r
        s.modals = []
        s.route = homeOf(r)
      })
      navigating = false
      if (typeof window !== 'undefined') toPage(routeToHash(homeOf(r)))
      window.scrollTo(0, 0)
    },
    go: (r) => {
      /* (Dec 29) a project opens the same way from everywhere: its window, over the page you're on */
      if (r.page === 'job') { if (r.id) set((s) => { s.modals = [{ t: 'job', id: r.id, tab: r.tab }] }); return }
      const was = get().route
      if (was && (was.page !== r.page || was.id !== r.id)) scrollOf[was.page] = window.scrollY
      navigating = true
      set((s) => {
        s.route = r
        s.modals = []
      })
      navigating = false
      toPage(routeToHash(r))
      window.scrollTo(0, 0)
    },
    open: (m) =>
      set((s) => {
        if (m.t === 'task') m = straightTo(s.tasks.find((t) => t.id === m.id)) || m
        /* (Dec 7) opened from a list that has its window beside it (a computer's Today, the Inbox): it goes there, in
           place of the one there — nothing over the page */
        if (DOCKS.has(m.t) && dockHost() && fromTheList() && s.modals.every((x) => x.dock)) { s.modals = [{ ...m, dock: true }]; return }
        s.modals.push(m)
      }),
    close: () => {
      if (lineOpen.fold && get().modals.length === lineOpen.under) { lineOpen.fold(); return }
      set((s) => {
        s.modals.pop()
      })
    },
    closeLevel: (i) =>
      set((s) => {
        if (i >= 0 && i < s.modals.length) s.modals.splice(i, 1)
      }),
    closeAll: () =>
      set((s) => {
        s.modals = []
      }),
    swap: (m) =>
      set((s) => {
        /* one beside its list stays there (a to-do that turns into its step's window) */
        const top = s.modals.pop()
        s.modals.push(top?.dock ? { ...m, dock: true } : m)
      }),
    setPalette: (v) =>
      set((s) => {
        s.paletteOpen = v
      }),
    undo: () => { const last = get().past[get().past.length - 1]; if (last) takeBack(last) },
    replaceData: (d) => {
      set((s) => {
        let base: Data | undefined
        DATA_KEYS.forEach((k) => ((s as any)[k] = (d as any)[k] ?? (k === 'tiles' ? {} : ((base ||= startData()) as any)[k])))
        ensureTiles(s)
        healPunchDays(s)
        retireMats(s)
        addSaddles(s)
        lathAt17(s)
        addCatalog24(s)
        LOAD_HEALS.forEach((f) => { try { f(s) } catch { /* a fix that can't run leaves the data as it was */ } })
        syncPct(s)
        starsToUrgent(s)
        sameTodos(s)
        closeStaleNoCrew(s)
        moveLogins(s.team)
        s.tasks = s.tasks.filter((x) => !(x.state === 'later' && x.laterUntil === 'When setup is ready' && /^Review the .+ setup$/.test(x.title)))
        s.past = []
        s.modals = []
      })
    },
    commit: (fn, msg, opts = {}) => {
      const snap = pick(get()), mark: Past = { was: snap, now: snap }
      const n0 = snap.tasks?.length ?? 0
      let same: { keep: string; gone: string; title: string }[] = []
      set((s) => {
        fn(s as Store)
        ensureTiles(s)
        pinDates(s)
        syncPct(s)
        /* (Dec 7) a to-do just made that's on the list already: one */
        if (s.tasks.length > n0) same = sameTodos(s)
      })
      /* (Dec 29) one that can't be taken back (it came in by itself) isn't on the list: Undo took that one back in its place */
      if (opts.undo !== false) { mark.now = pick(get()); set({ past: [...get().past.slice(-24), mark] } as any) }
      if (same.length) {
        const keep = get().tasks.find((t) => t.id === same[0].keep)
        showPop({ title: 'It was on the list already', sub: `It went into “${keep?.title || 'the one there'}”, with its notes.`, tone: 'ok', undo: () => takeBack(mark) })
        if (opts.close) { const m = get().modals; if (m.length && m[m.length - 1].t !== 'job') set({ modals: m.slice(0, -1) } as any) }
        return
      }
      /* hand-offs close their window; the pop-up in the middle says where it went. The project's own window stays:
         a step answered right on the project is done there, and the project is still what you're looking at */
      if (opts.close) { const m = get().modals; if (m.length && m[m.length - 1].t !== 'job') set({ modals: m.slice(0, -1) } as any) }
      if (msg) showPop({ title: msg, sub: opts.sub, flow: opts.flow, to: opts.to, tone: opts.tone, going: opts.going, undo: opts.undo === false ? undefined : typeof opts.undo === 'function' ? opts.undo : () => takeBack(mark) })
    },
    log: (jobId, e) =>
      set((s) => {
        if (!s.hist[jobId]) s.hist[jobId] = []
        s.hist[jobId].unshift({ date: e.date || NOW, ...e } as HistEntry)
      }),

    completeTask: (id, result) =>
      get().commit((s) => {
        const t = s.tasks.find((x) => x.id === id)
        if (!t) return
        t.state = 'done'
        t.doneAt = 'Just now'
        t.doneOn = TODAY_T
        if (result) t.result = result
        ;(t.log ||= []).push({ date: NOW, time: clockNow(), who: meOf(s.role), text: result ? `Done · ${result}` : 'Marked done' })
        if (t.jobId) addHist(s, t.jobId, { who: meOf(s.role), kind: kindOfTask(t.type), title: `Done · ${t.title}`, detail: result })
        /* a request from the site: whoever asked hears it's there, in their inbox */
        const hear = Array.from(new Set([t.owner, ...(t.also || []), ...watchingOf(t)].filter((p): p is PersonKey => !!p && p !== meOf(s.role))))
        if (hear.length) s.notices.unshift({ id: 'nt' + Date.now(), jobId: t.jobId, text: isRequest(t) ? `Dropped off · ${t.req?.what || t.title.replace(/^(Get to the site|Short on site) · /, '')}${s.jobs[t.jobId] ? ` at ${s.jobs[t.jobId].name}` : ''} · ${PEOPLE[meOf(s.role)]?.short || 'someone'}` : `Done · ${t.title}${result ? ` · “${result}”` : ''} · ${PEOPLE[meOf(s.role)]?.short || 'someone'}`, when: 'Just now', kind: isRequest(t) ? 'material' : 'field', unread: true, open: { t: 'task', id: t.id }, for: hear })
        if (t.repeat) repeatTask(s, t)
      }, get().tasks.find((x) => x.id === id)?.repeat ? 'Done. The next one is on tomorrow’s list' : isRequest(get().tasks.find((x) => x.id === id)) ? 'Dropped off!' : 'Done!', { tone: 'done', sub: get().tasks.find((x) => x.id === id)?.title }),
    waitTask: (id, on, back) =>
      get().commit((s) => {
        const t = s.tasks.find((x) => x.id === id)
        if (!t) return
        t.state = 'waiting'
        /* (Dec 1) waiting on someone doesn't ask who — only when it comes back */
        if (on) t.waitingOn = on
        else delete t.waitingOn
        delete t.check
        delete t.meet
        t.followUp = back
        ;(t.log ||= []).push({ date: NOW, who: meOf(s.role), text: on ? `Waiting on ${on} · back ${back}` : `Waiting · back ${back}` })
      }, on ? `Waiting on ${on}` : 'Off your list', { tone: 'wait', sub: `It comes back on your Today ${back.toLowerCase().startsWith('tomorrow') || back === 'Today' ? back.toLowerCase() : 'on ' + back}.` }),
    laterTask: (id, until) =>
      get().commit((s) => {
        const t = s.tasks.find((x) => x.id === id)
        if (!t) return
        const was = isoFromLabel(t.due)
        if (t.state === 'now' && was && was < TODAY_T) { t.rolls = (t.rolls || 0) + 1; t.lateFrom ||= was }
        t.state = 'later'
        t.laterUntil = until
        delete t.hold
        ;(t.log ||= []).push({ date: NOW, who: meOf(s.role), text: `Moved to later · back ${until}` })
      }, `Out of the way until ${until}`),
    holdTask: (id, until) =>
      get().commit((s) => {
        const t = s.tasks.find((x) => x.id === id)
        if (!t) return
        t.state = 'later'
        t.hold = true
        if (until) t.laterUntil = until
        else delete t.laterUntil
        ;(t.log ||= []).push({ date: NOW, who: meOf(s.role), text: until ? `On hold until ${until}` : 'On hold' })
      }, until ? `On hold until ${until === 'Tomorrow' ? 'tomorrow' : until}` : 'On hold', { sub: until ? 'That day it’s back on your Today, to check in.' : 'Off Today until it’s taken off hold.' }),
    reopenTask: (id) =>
      get().commit((s) => {
        const t = s.tasks.find((x) => x.id === id)
        if (!t) return
        t.state = 'now'
        t.waitingOn = undefined
        t.followUp = undefined
        delete t.check
        delete t.meet
        t.laterUntil = undefined
        delete t.hold
        t.doneOn = undefined
        ;(t.log ||= []).push({ date: NOW, who: meOf(s.role), text: 'Back to needs action' })
      }, 'Back in needs action'),
    reassignTask: (id, owner) =>
      get().commit((s) => {
        const t = s.tasks.find((x) => x.id === id)
        if (!t) return
        t.owner = owner
        /* handed on: theirs from now — "Not seen yet" until they open it (taking it over yourself: nothing to see) */
        if (owner !== meOf(s.role)) { t.given = new Date().toISOString(); t.givenBy = meOf(s.role) } else { delete t.given; delete t.givenBy }
        /* they do it now — not one of the others on it, and not watching it */
        if (t.also?.includes(owner)) { t.also = t.also.filter((p) => p !== owner); if (!t.also.length) delete t.also }
        if (t.followers?.includes(owner)) { t.followers = t.followers.filter((p) => p !== owner); if (!t.followers.length) delete t.followers }
        ;(t.log ||= []).push({ date: NOW, who: meOf(s.role), text: `Handed to ${PEOPLE[owner].name}` })
        /* (Dec 1) the one it's handed to hears — on their phone, and under the bell */
        if (owner !== meOf(s.role) && t.state !== 'done') s.notices.unshift({ id: 'ng' + Date.now(), jobId: t.jobId || undefined, text: `New from ${PEOPLE[meOf(s.role)]?.short || 'the office'}: ${t.title}`, when: 'Just now', kind: 'field', unread: true, open: { t: 'task', id }, for: [owner] })
      }, `Handed to ${PEOPLE[owner].name}`),
    setTaskDue: (id, due) =>
      get().commit((s) => {
        const t = s.tasks.find((x) => x.id === id)
        if (!t) return
        /* moved after it was already late: counted (the team report shows how often) */
        const was = isoFromLabel(t.due)
        if (t.state === 'now' && was && was < TODAY_T) { t.rolls = (t.rolls || 0) + 1; t.lateFrom ||= was }
        t.due = due
        t.dueTone = due === 'Today' ? 'warn' : 'neutral'
        /* (Dec 21) a day picked by hand: that day it's on Today for sure, even when Today is full */
        const iso = isoFromLabel(due)
        if (iso) t.picked = iso
        else delete t.picked
        ;(t.log ||= []).push({ date: NOW, who: meOf(s.role), text: `Due ${due}` })
      }, isoFromLabel(due) === TODAY_T ? 'On your Today' : `Due ${due}`, isoFromLabel(due) && isoFromLabel(due)! > TODAY_T ? { sub: 'That day it’s on your Today.' } : undefined),
    noteTask: (id, text, as) =>
      get().commit((s) => {
        const t = s.tasks.find((x) => x.id === id)
        if (!t) return
        const me = meOf(s.role)
        /* a note is always yours — nobody writes one in someone else's name */
        const at = new Date().toISOString()
        ;(t.log ||= []).push({ date: NOW, time: clockNow(), who: me, text, note: true, at })
        /* writing on it is reading it: seen by its writer from now */
        t.seen = { ...(t.seen || {}), [me]: at }
        /* (Dec 1) waiting on the GC, and its own person writes what's going on: they've been in touch with him — it
           isn't "not told yet" any more, and the next check comes on its usual day */
        if (t.state === 'waiting' && /^(the )?gc$/i.test((t.waitingOn || '').trim()) && (t.owner === me || t.also?.includes(me))) {
          t.followUps = (t.followUps || 0) + 1
          t.followUp = md(nextGcAsk(t))
        }
        /* everyone else on it hears: whose it is, who shares or watches it, who asked for it or gave it — on the line
           ("Note from Yaakov", blue, until they open it), in New for you, and on their phone */
        const others = involvedIn(t).filter((p) => p !== me)
        if (others.length) s.notices.unshift({ id: 'nn' + Date.now(), jobId: t.jobId || undefined, text: `Note from ${PEOPLE[me]?.short || 'someone'}: ${t.short || t.title} · ${text}`, when: 'Just now', kind: 'field', unread: true, open: { t: 'task', id }, for: others })
      }, 'Note added', { undo: false }),
    addTask: (p) => {
      const me = meOf(get().role)
      const other = !!p.owner && p.owner !== me
      get().commit((s) => {
        const id = 'n' + tid++ + ID.sfx
        s.tasks.unshift({
          id, type: 'Setup', owner: meOf(s.role), for: [s.role], state: 'now', tone: 'info', log: [{ date: NOW, time: clockNow(), who: meOf(s.role), text: p.urgent ? 'Created · urgent' : 'Created' }], ...p,
          /* made for someone else: theirs from now, given by me — "Not seen yet" until they open it */
          ...(other ? { given: new Date().toISOString(), givenBy: me } : {}),
        } as Task)
        if (s.tasks[0].log?.[0] && !s.tasks[0].log[0].time) s.tasks[0].log[0] = { ...s.tasks[0].log[0], time: clockNow() }
        /* urgent, for someone else: it pops up for them too, and opens the task */
        if (p.urgent && other) s.notices.unshift({ id: 'nu' + Date.now(), jobId: p.jobId || undefined, text: `Urgent from ${PEOPLE[me]?.short || 'the office'}: ${p.title}`, when: 'Just now', kind: 'field', unread: true, open: { t: 'task', id }, for: [p.owner as PersonKey] })
        /* (Dec 1) given to someone else (not urgent): they hear too — on their phone, and under the bell */
        else if (other) s.notices.unshift({ id: 'ng' + Date.now(), jobId: p.jobId || undefined, text: `New from ${PEOPLE[me]?.short || 'the office'}: ${p.title}`, when: 'Just now', kind: 'field', unread: true, open: { t: 'task', id }, for: [p.owner as PersonKey, ...((p.also || []) as PersonKey[]).filter((x) => x !== me)] })
      }, p.urgent ? 'Urgent. On top of the list' : other ? `On ${PEOPLE[p.owner as PersonKey]?.short || 'their'}’s list` : 'Task added', p.urgent && other ? { to: [{ who: p.owner as PersonKey, what: p.title }], sub: `On top of ${PEOPLE[p.owner as PersonKey]?.short || 'their'}’s Today, in red, until it’s done.` } : other && (p.by === me || (p.followers || []).includes(me)) ? { sub: 'You’re watching it: you hear when it moves, and if it isn’t done on its day, it’s on your Today.' } : undefined)
    },
  })),
)

/* ---------- helpers used inside commits ---------- */
/** the time of day now, the way people say it: "3:42 PM" — on a task's first line, so its record says when */
export const clockNow = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
export function addHist(s: Data, jobId: string, e: Omit<HistEntry, 'date'> & { date?: string }) {
  if (!s.hist[jobId]) s.hist[jobId] = []
  s.hist[jobId].unshift({ date: e.date || NOW, ...e } as HistEntry)
}
export function kindOfTask(type: string): HistEntry['kind'] {
  return ({ Pricing: 'pricing', Setup: 'setup', Materials: 'material', Field: 'field', Changes: 'change', Schedule: 'schedule', Money: 'money' } as any)[type] || 'system'
}
/** a request from the site — something to bring over there; it's "Dropped off", not "Done" */
export const isRequest = (t?: Task) => !!t && (!!t.req || (t.type === 'Materials' && /^(Get to the site|Short on site) · /.test(t.title)))
export function newTask(s: Data, p: Partial<Task> & { jobId: string; title: string }) {
  const t: Task = { id: 'n' + tid++ + ID.sfx, type: 'Setup', owner: 'ys', for: ['owner'], state: 'now', tone: 'info', log: [{ date: NOW, time: clockNow(), who: 'system', text: 'Created' }], ...p } as Task
  /* its first line says what time it was made, whatever made it */
  if (t.log?.[0] && !t.log[0].time) t.log[0] = { ...t.log[0], time: clockNow() }
  /* made by someone for someone else (a request, a hand-off): given — "Not seen yet" until they open it */
  /* (Dec 23) made through Ask Tile OS: whoever asked for it (by) gave it — "New" for them, the same as a hand-off */
  const by = t.log?.[0]?.who && t.log[0].who !== 'system' ? t.log[0].who : t.by
  if (by && by !== 'system' && by !== t.owner && !t.given) { t.given = new Date().toISOString(); t.givenBy = by as PersonKey }
  s.tasks.unshift(t)
  return t
}
/** a recurring task: when one is done, the next one is created */
export function repeatTask(s: Data, t: Task) {
  const next = t.repeat === 'weekly' ? 'Next Mon' : t.repeat === 'monthly' ? 'Oct 28' : 'Tomorrow'
  s.tasks.push({ ...JSON.parse(JSON.stringify(t)), id: 'n' + tid++ + ID.sfx, state: 'now', due: next, dueTone: 'neutral', doneAt: undefined, result: undefined, log: [{ date: NOW, time: clockNow(), who: 'system', text: `Repeats. Created when the last one was done` }] })
}
export function closeTasks(s: Data, ids: string[], text = 'Done') {
  s.tasks.forEach((t) => {
    if (ids.includes(t.id) && t.state !== 'done') {
      t.state = 'done'
      t.doneAt = 'Just now'
      t.doneOn = TODAY_T
      ;(t.log ||= []).push({ date: NOW, who: 'system', text })
    }
  })
}
export function setIssues(s: Data, jobId: string, fn: (issues: Job['issues']) => Job['issues']) {
  const j = s.jobs[jobId]
  if (!j) return
  j.issues = fn(j.issues)
  const worst = j.issues.find((i) => i.tone === 'bad') || j.issues.find((i) => i.tone === 'warn') || j.issues[0]
  j.status = worst ? (worst.tone === 'info' ? 'ok' : worst.tone) : 'ok'
  j.headline = worst ? worst.text : 'Nothing holding it up'
}
export const L = (who: PersonKey, text: string): LogLine => ({ date: NOW, time: clockNow(), who, text })
/* recompute room and project progress after surfaces change */
export function recalc(s: Data, jobId: string, _touched?: string[]) {
  const rs = s.rooms[jobId]
  if (!rs) return
  rs.forEach((r) => { r.pct = roomPct(r) })
  /* (Dec 22) with or without square feet: the walls and floors say how far it is (Progress's bars and its % agree) */
  if (s.jobs[jobId] && rs.some((r) => r.surfaces.length)) setPctFromRooms(s.jobs[jobId], rs)
}
/** (Dec 23) a project's % from its walls and floors — except walls and floors without their square feet with nothing
 *  ticked off yet: then the % typed in (the catch-up form) stays, until the first one is ticked off */
function setPctFromRooms(j: Job, rs: Room[]) {
  const p = jobPct(rs)
  if (!hasSF(rs) && p === 0 && j.pctFrom !== 'rooms') return
  if (j.pct !== p) j.pct = p
  if (j.pctFrom !== 'rooms') j.pctFrom = 'rooms'
}
export { nextRef, nextPO, fmtMoney }
export function historyOf(s: Data, id: string): HistEntry[] {
  const job = s.jobs[id]
  if (!job) return []
  const p = s.pricing[id]
  if (p && ['request', 'estimating', 'proposal', 'followup'].includes(job.stage)) {
    const base: HistEntry[] = []
    ;[...p.fu].reverse().forEach((f) => base.push({ date: f.date, who: f.by, kind: 'pricing', title: `${f.how} · ${f.outcome.toLowerCase()}`, detail: f.note }))
    ;[...p.revs].reverse().forEach((r) => r.date && r.date !== '—' && base.push({ date: r.date, who: 'office', kind: 'pricing', title: `${r.r} sent${r.amount ? ' · $' + r.amount.toLocaleString('en-US') : ''}`, detail: r.what }))
    if (p.takeoff && p.takeoff.pct > 0) base.push({ date: 'Sep 16', who: p.estimator || 'estimator', kind: 'pricing', title: 'Estimating started' })
    base.push({ date: p.docs[0]?.note.match(/[A-Z][a-z]{2} \d+/)?.[0] || shiftText('Sep 25'), who: 'office', kind: 'pricing', title: 'Price request received', detail: p.docs.filter((d) => d.status === 'in').map((d) => d.name).join(', ') + ' in' })
    return [...(s.hist[id] || []), ...base]
  }
  return [...(s.hist[id] || []), ...historyFor(id, job)]
}
/* names and what each login sees follow the store — rename someone or change a login and every screen follows */
const syncTeam = (st: { team?: Member[]; access?: Record<Role, string[]>; rules?: Rules }) => {
  if (st.team) applyTeam(st.team)
  if (st.access) Object.entries(st.access).forEach(([k, v]) => { ACCESS[k as Role] = pagesOf(k as Role, v, st.rules?.pagesOff) })
}
/* CUSTOMERS (read all over) follows the clients in the store */
let lastClients: Record<string, Customer> | undefined
const syncClients = (st: { clients?: Record<string, Customer> }) => {
  if (!st.clients || st.clients === lastClients) return
  lastClients = st.clients
  Object.keys(CUSTOMERS).forEach((k) => { if (!st.clients![k]) delete CUSTOMERS[k] })
  Object.entries(st.clients).forEach(([k, v]) => { CUSTOMERS[k] = v })
}
/* JOB_TILES (looked up all over) follows the projects' tiles; custom grout colors join the standard list */
let lastTiles: Data['tiles'] | undefined
const syncTiles = (st: { tiles?: Data['tiles']; rules?: Rules }) => {
  if (st.rules?.grouts) Object.entries(st.rules.grouts).forEach(([k, v]) => { if (!GROUTS[k]) GROUTS[k] = v })
  if (!st.tiles || st.tiles === lastTiles) return
  lastTiles = st.tiles
  Object.keys(JOB_TILES).forEach((k) => { if (!st.tiles![k]) delete JOB_TILES[k] })
  Object.entries(st.tiles).forEach(([k, v]) => { JOB_TILES[k] = v })
}
syncTeam(useStore.getState())
syncClients(useStore.getState())
syncTiles(useStore.getState())
useStore.subscribe(syncTeam)
useStore.subscribe(syncClients)
useStore.subscribe(syncTiles)
/** sign in as someone: their login decides what they see */
export const ME_OF = ME
export function signInAs(key: PersonKey) {
  const m = useStore.getState().team.find((x) => x.key === key)
  if (!m) return
  ME[m.role] = key
  useStore.getState().setRole(m.role)
}

if (typeof window !== 'undefined') {
  /* a window opened (none was): our entry on top. The last one closed any other way than Back: the entry goes */
  useStore.subscribe((s, prev) => {
    if (navigating) return
    if (!overPage(prev.modals) && overPage(s.modals)) putEntry()
    else if (overPage(prev.modals) && !overPage(s.modals) && winEntry) { winEntry = false; ourBack() }
  })
  window.addEventListener('popstate', () => {
    /* one of our own Backs: nothing to do — then whatever waited for it */
    if (backs > 0) {
      backs--
      if (!backs) flush()
      return
    }
    const s = useStore.getState()
    /* Back with a window open: the top window closes (more under it: our entry goes back on, for the next Back) */
    if (winEntry && overPage(s.modals)) {
      winEntry = false
      /* the top window over the page closes — one docked beside its list stays */
      const at = s.modals.map((m) => !m.dock).lastIndexOf(true)
      useStore.setState({ modals: s.modals.filter((_, i) => i !== at) } as any)
      if (overPage(s.modals) > 1) putEntry()
      return
    }
    winEntry = false
    useStore.setState({ route: parseHash(), modals: [] } as any)
  })
}

/** (Dec 21, Jacob's Today: four "Tell the GC: no crew today" from Dec 18 still up three days later) the heads-ups whose
 *  day is over close for good: a commit, so it's saved and gone on every phone — on top of opening, each time the
 *  newest comes down from the database (that copy never went through the opening's clean-up) and every few minutes,
 *  for a day that ends while the app is open */
export function closeStaleNow() {
  const st = useStore.getState()
  const over = (t: Task) => t.state !== 'done' && !t.repeat && !t.step && (noCrewDay(t) || '9999-12-31') < TODAY_T
  if (!st.tasks.some(over)) return
  st.commit((s) => { closeStaleNoCrew(s as unknown as Data) })
}
