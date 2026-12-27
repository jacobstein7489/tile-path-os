/* The getting-ready checklist — one list per project, every step with the person who has it.
 *
 * Built-in steps read themselves from what really happened: the paperwork uploaded and matched, its quantities, the
 * meeting on the calendar, heights measured, the installer's PO and his yes, our materials ordered and delivered, the
 * store's tile delivery, the deposit. Your own steps (Settings → Checklists, or "Add a step" on one project) are
 * checked off by whoever has them.
 *
 * A step opens when the steps it waits for are done — and then it's on its owner's Today. That's the hand-off:
 * nobody has to tell the next person; the list moves by itself. Anything we're waiting on (the store, the installer,
 * a delivery) comes back on that person's Today on the day it's due: "did it come?" */
import { useStore, meOf, newTask, NOW, clockNow, type Store } from '@/tileos/store'
import { PEOPLE, fmtMoney, type Job, type PersonKey, type Role } from '@/tileos/data/model'
import { shortNow, type Task } from '@/tileos/data/work'
import { hasTile, sfFor, takesTile, type Room } from '@/tileos/data/jobs'
import { teamOf, EST_TEAM0 } from '@/tileos/data/estimates'
import { TODAY, addDays, isoFromLabel, labelFromIso, md } from '@/tileos/lib/today'
import { settingStatus } from './setting'
import { materialStatus } from './takeoff'
import { installerOf } from './upcoming'
import { matBy, runTaskAction } from './flows'
import { companyTeam } from './estflow'
import { REAL } from '@/tileos/lib/save'
import { askOf, can, draftWords } from './postand'
import { siteSpotHolder } from '@/tileos/lib/twins'

/* ---------------- who a step really goes to ----------------
 * The real app starts with login spots for each part of the work ("Estimator", "Accounting"…) that a person takes
 * when they join. A spot nobody has taken isn't a person — a step that still points at one goes to whoever does that
 * part: from who does what, else whoever has that kind of login, else the admin. (The sample's spots are its people.) */
const SPOT: Record<string, string> = { office: 'Back office', takeoff: 'Takeoff estimator', estimator: 'Estimator', materials: 'Materials', accounting: 'Accounting', yakov: 'Yakov' }
export function emptySpot(s: Pick<Store, 'team'>, key?: string) {
  if (!key || !SPOT[key]) return false
  const m = s.team.find((y) => y.key === key)
  return !m || (!m.uid && !m.email && !m.last && (m.first || '').trim() === SPOT[key])
}
/** `avoid`: people already on another part of the same thing (the estimate's takeoff) — passed over when the spot has
 *  someone else ("Estimator" with Mordcha and Malisa both estimators, Malisa doing the takeoff → Mordcha) */
export function realOwner(s: Pick<Store, 'team' | 'rules'>, key: PersonKey, avoid: PersonKey[] = []): PersonKey {
  if (!REAL.cloud || !emptySpot(s, key)) return key
  const t = companyTeam(s)
  const person = (k?: string) => (k && !emptySpot(s, k) && s.team.some((m) => m.key === k && m.status !== 'off') ? (k as PersonKey) : undefined)
  const holder = (r: string) => {
    const all = s.team.filter((m) => m.role === r && m.status !== 'off' && !emptySpot(s, m.key)).map((m) => m.key as PersonKey)
    return all.find((k) => !avoid.includes(k)) || all[0]
  }
  const order: Record<string, (PersonKey | undefined)[]> = {
    takeoff: [person(t.takeoff), holder('takeoff'), holder('estimator')],
    estimator: [person(t.review), holder('estimator')],
    office: [holder('office'), person(t.follow)],
    materials: [person(matBy(s as Store)), holder('site')],
    accounting: [holder('accounting')],
    /* the site manager's place from the clean start, never taken: the company's site manager */
    yakov: [(siteSpotHolder(s.team) || undefined) as PersonKey | undefined, holder('site')],
  }
  return (order[key] || []).find(Boolean) || holder('owner') || key
}

/** a project's site manager — a real person (the untaken built-in place is the company's own site manager) */
export const siteOf = (s: Pick<Store, 'team' | 'rules'>, job?: { site?: string }): PersonKey => realOwner(s, ((job?.site || 'yakov') as PersonKey))

const S = () => useStore.getState()

export type StepState = 'done' | 'now' | 'wait' | 'later' | 'bad' | 'na'
export interface StepDef { key: string; label: string; short: string; owner: PersonKey | 'matBy'; after?: string[]; custom?: boolean; phase?: string
  /** where a question added on one project sits on its checklist: 'design', 'tile', 'site', 'installer', 'materials' */
  group?: string
  /** the company turned it off in Settings: not on any project (its steps after it don't wait for it) */
  off?: boolean
  /** the company gave it its own name in Settings — that name is used everywhere */
  named?: boolean
  /** the company moved it (Who does what: Move up / down): what it waits for is theirs, not the usual */
  ownAfter?: boolean }
export interface StepRec {
  done?: string; by?: PersonKey; owner?: PersonKey; due?: string; na?: boolean; note?: string
  /** (Dec 8) floors too far out, sent to the office (ISO) — it waits for the GC to fix them, then they're measured again */
  sentOn?: string
  /** the time of day it got done ("3:42 PM") */
  doneTime?: string
  /** the site check, one answer per thing looked at: yes, no (with what's wrong) or not needed here */
  checks?: Record<string, SiteAnswer>
  /** answered "No" on the project's checklist — something's wrong, and what */
  no?: { note?: string; by: PersonKey; at: string }
  /** revised quantities sent back on the paperwork — waiting for the new one */
  qty?: { at: string; to: string; text: string }
  /** (Dec 24) our quantities sent to the tile store: each wall and floor with its square feet (the extra for cuts in) */
  sent?: { at: string; to: string; areas: { room: string; surface: string; sf: number }[] }
  /** waiting on someone outside (the store, the installer…) — back on the owner's Today on that day */
  wait?: { on: string; back: string; at: string }
  /** what changed from the estimate, found at the meeting or on the site walk */
  changes?: { what: string; where?: string; note?: string }[]
  /** it was late and its owner moved it to this day ("Tomorrow" on the late list) */
  moved?: string
  /** someone reminded the owner it's late — it pops up on the owner's screen */
  nudge?: { by: PersonKey; at: string; day: string }
  /** the day it was set for when it got done (ISO) — on time or late, for the team report */
  dueWas?: string
  /** how many times it was moved to a later day after it was already late */
  rolls?: number
  /** the day it was set for before it was first moved after going late (ISO) — lateness counts from here */
  lateFrom?: string
  /** the admin checked in on it when it was late past the company's line */
  checkIn?: { by: PersonKey; day: string; note?: string }
  /** what people wrote on it — the same notes a task has */
  notes?: { date: string; who: PersonKey; text: string; time?: string }[]
  /** who's watching it — they see it and hear when it moves; it waits under their Waiting on others until it's done */
  followers?: PersonKey[]
  /** who starred it — on top of their own list, in Starred */
  stars?: PersonKey[]
}
/** one answer on the site check: yes, no (with what's wrong), not needed — or, for what's looked at room by room, the
 *  rooms where it's missing ("drains: 2 of 3 here"). What's wrong goes to be fixed; once it's fixed it comes back to
 *  the site manager to check again on site. */
export interface SiteAnswer { ok: boolean; note?: string; na?: boolean; by?: PersonKey; at?: string
  /** looked at room by room: the rooms where it's missing (the rest have it) */
  rooms?: string[]
  /** the day someone said it's fixed — the site manager checks it again */
  fixed?: string; fixedBy?: PersonKey }
/* what the site manager looks at on the site check — each one a question: Yes, No (what's wrong), or N/A. Some are
 * looked at room by room: "Some" says which rooms miss it. */
/** a problem with the tile itself (broken, wrong or short — said with its tag, "T-04: 6 boxes missing"): only these
 *  hold up Receive the tile. A setting-materials problem (cement, sand) is the materials' own, not the tile's */
export const isTileProblem = (t: { tone?: string; type?: string; state?: string; where?: string; title: string }) => t.tone === 'bad' && t.type === 'Materials' && t.state !== 'done' && /^T-?\d+\b/i.test((t.where || t.title).trim())
export const SITE_CHECKS: { k: string; label: string; q: string; sub: string; byRoom?: 'shower' | 'all'; no: string }[] = [
  { k: 'power', label: 'Power on site', q: 'Power on site?', sub: 'An outlet for the saw and the mixer', no: 'No power on site' },
  { k: 'water', label: 'Water on site', q: 'Water on site?', sub: 'Running water to mix and clean up', no: 'No water on site' },
  { k: 'drains', label: 'Shower drains on site', q: 'Shower drains on site?', sub: 'Every shower’s drain is here. The right one', byRoom: 'shower', no: 'Drain missing' },
  { k: 'led', label: 'LED tracks on site', q: 'LED tracks on site?', sub: 'The channels that go in the tile, if the designer wants them', byRoom: 'all', no: 'LED track missing' },
  { k: 'windows', label: 'Windows ready', q: 'Windows ready?', sub: 'Sills and openings framed, so we can tile around them', byRoom: 'all', no: 'Window not ready' },
  /* (Dec 7) whether it's where it should be, not just roughed in */
  { k: 'plumbing', label: 'Plumbing in the right location', q: 'Plumbing in the right location?', sub: 'Valves, drains, the tub and the shower heads where they should be', byRoom: 'all', no: 'Plumbing not in the right location' },
  { k: 'electric', label: 'Electric in the right location', q: 'Electric in the right location?', sub: 'Boxes, switches and lights where they should be in the tile', byRoom: 'all', no: 'Electric not in the right location' },
  { k: 'ready', label: 'Site ready for us', q: 'Site ready for us?', sub: 'Boards up, floors clean, nothing in our way', no: 'Site not ready for us' },
]
/** the rooms a site question is looked at in — a shower's drain only where there's a shower */
export function siteRooms(rooms: Room[], k: string): string[] {
  const c = SITE_CHECKS.find((x) => x.k === k)
  if (!c?.byRoom) return []
  return rooms.filter((r) => c.byRoom === 'all' || /shower/i.test(r.name) || r.surfaces.some((x) => /shower/i.test(x.name))).map((r) => r.name)
}
/** the questions this project's site check asks — no drains on a job without a shower */
export const siteQuestions = (rooms: Room[]) => SITE_CHECKS.filter((c) => c.byRoom !== 'shower' || siteRooms(rooms, c.k).length > 0)
/** what's wrong, said plainly: "Drain missing — Kids Bath", "No water on site — the GC says Friday" */
export function siteProblem(k: string, c: SiteAnswer): string {
  const def = SITE_CHECKS.find((x) => x.k === k)
  const what = k === 'walls' ? 'Wall heights' : def?.no || def?.label || k
  return `${what}${c.rooms?.length ? ` · ${c.rooms.join(', ')}` : ''}${c.note ? ` · ${c.note}` : ''}`
}
const wrongOf = (rec?: StepRec) => Object.entries(rec?.checks || {}).filter(([, c]) => !c.ok && !c.na)
export interface StepAction { label: string; run?: () => void; pick?: 'delivery' | 'checkin' | 'check' }
export interface StepView {
  key: string
  label: string
  short: string
  owner: PersonKey
  state: StepState
  note?: string
  /** ISO day it's due (deliveries, or a date someone set) */
  due?: string
  custom?: boolean
  /** added just for this project */
  only?: boolean
  after: string[]
  /** the first earlier step it's waiting for */
  waitsFor?: string
  /** who has that earlier step */
  waitsOn?: PersonKey
  /** that earlier step's key — to go straight to it */
  waitsKey?: string
  action?: StepAction
  taskId?: string
  doneOn?: string
  doneBy?: PersonKey
  /** the time of day it got done, when it's known ("3:42 PM") */
  doneTime?: string
  /** shown as part of another step (Enter tile & grout is part of Enter paperwork) — open that one instead */
  into?: string
  phase: string
  /** answered "No" on the checklist */
  no?: { note?: string; by: PersonKey; at: string }
  /** the company named it in Settings */
  named?: boolean
  /** a question added on one project: the part of the checklist it's in */
  group?: string
  /** the real app: nobody has this part's login yet ("Estimator") — the step went to whoever covers it (the admin) */
  cover?: string
}

/** the parts of getting a project ready, in the order they read on the project */
/** the lanes of the flow: one line each on the project. A lane with more than one step (the installer: his PO, show
 *  him the job, his yes) reads like progress — the line says which step it's on, and the dots say how far. */
export const PHASES: { key: string; label: string }[] = [
  { key: 'estimate', label: 'Estimate' },
  { key: 'paper', label: 'Tile paperwork' },
  { key: 'setup', label: 'Underlayment' },
  { key: 'meet', label: 'Design meeting' },
  { key: 'grout', label: 'Tile and grout' },
  { key: 'layouts', label: 'Layouts' },
  { key: 'level', label: 'Floor levels' },
  { key: 'site', label: 'Site check' },
  { key: 'installer', label: 'The installer' },
  { key: 'store', label: 'Tile from the store' },
  { key: 'materials', label: 'Our materials' },
  { key: 'money', label: 'Deposit' },
  { key: 'own', label: 'Your own steps' },
]

/* the company's checklist, in the order Cobblestone works once a project is won: the estimate in (what we're tiling —
 * the rooms, walls and floors come from it), the tile paperwork (what tile goes where: someone gets it from the store,
 * it's uploaded and matched, the quantities check themselves), the meeting, the site check (levels and all), the
 * installer and his PO (made from the estimate), our setting materials, and the tile delivery — received and counted.
 * The meeting, the scope after it, the layouts and showing the installer the job are checked off (or set on the
 * calendar); the rest read themselves from what happened. */
export const STEP_DEFAULTS: StepDef[] = [
  { key: 'estimate', phase: 'estimate', label: 'The estimate in. What we’re tiling, room by room', short: 'Add the estimate', owner: 'estimator' },
  { key: 'getpaper', phase: 'paper', label: 'Get the tile paperwork from the store', short: 'Get paperwork', owner: 'estimator' },
  { key: 'rooms', phase: 'paper', label: 'Enter the tile paperwork. Every tile on its walls and floors, with its picture and grout', short: 'Enter paperwork', owner: 'takeoff', after: ['getpaper', 'estimate'] },
  { key: 'qty', phase: 'paper', label: 'Quantities on the paperwork are enough', short: 'Check quantities', owner: 'takeoff', after: ['rooms'] },
  { key: 'setup', phase: 'setup', label: 'Underlayment decided for every room', short: 'Decide underlayment', owner: 'yakov', after: ['estimate'] },
  { key: 'design', phase: 'meet', label: 'Design meeting', short: 'Design meeting', owner: 'office', after: ['rooms'], custom: true },
  { key: 'change', phase: 'meet', label: 'The scope confirmed after the meeting. The same as the estimate, or what changed', short: 'Confirm scope', owner: 'yakov', after: ['design'], custom: true },
  { key: 'tile', phase: 'grout', label: 'Tile and grout entered. A picture and the grout for every tile', short: 'Enter tile & grout', owner: 'estimator', after: ['rooms'] },
  { key: 'layouts', phase: 'layouts', label: 'Layouts drawn', short: 'Set layouts', owner: 'office', after: ['design'], custom: true },
  { key: 'level', phase: 'level', label: 'Floor levels. The high and the low point of every floor', short: 'Floor levels', owner: 'yakov', after: ['estimate'] },
  { key: 'heights', phase: 'site', label: 'Site checked. Power, water, drains, plumbing and electric in the right location, the site ready for us', short: 'Site check', owner: 'yakov', after: ['estimate'] },
  { key: 'fixes', phase: 'site', label: 'What the site check found. Fixed, and checked again on site', short: 'Fix problems', owner: 'ys' },
  { key: 'sheets', phase: 'site', label: 'Room sheets printed and up. Every room’s tiles, grout and layouts', short: 'Hang room sheets', owner: 'yakov', after: ['heights', 'tile', 'layouts'], custom: true },
  { key: 'installer', phase: 'installer', label: 'Installer picked. His PO sent', short: 'Pick installer & send PO', owner: 'ys', after: ['estimate'] },
  { key: 'walk', phase: 'installer', label: 'Walk-through with the installer', short: 'Walk-through', owner: 'yakov', after: ['installer'], custom: true },
  { key: 'confirmed', phase: 'installer', label: 'Installer accepted the PO and the dates. After the walk-through', short: 'Installer accepts', owner: 'ys', after: ['installer'] },
  { key: 'order', phase: 'store', label: 'Tile delivery date from the store', short: 'Get delivery date', owner: 'office', after: ['getpaper'] },
  { key: 'delivered', phase: 'store', label: 'Tile delivered and counted', short: 'Receive tile', owner: 'yakov', after: ['order'] },
  { key: 'materials', phase: 'materials', label: 'Our materials ordered', short: 'Order materials', owner: 'matBy', after: ['setup', 'heights'] },
  { key: 'matin', phase: 'materials', label: 'Our materials delivered', short: 'Receive materials', owner: 'matBy', after: ['materials'] },
  { key: 'deposit', phase: 'money', label: 'Deposit invoiced and paid', short: 'Deposit', owner: 'accounting' },
]
/** the built-in steps before the paperwork was split (a company's saved list from then still has these) */
const OLD_KEYS = new Set(['rooms', 'tile', 'design', 'installer', 'setup', 'order', 'deposit', 'heights', 'materials', 'delivered', 'walk'])
const OURS = new Set(STEP_DEFAULTS.map((d) => d.key))
export const BUILT_IN = new Set(STEP_DEFAULTS.filter((d) => !d.custom).map((d) => d.key))

/** what Go through projects says on a step done before the project was in Tile OS */
export const BEFORE_TILE_OS = 'Done before Tile OS'
/** a step done outside this list — nobody did it here, so it isn't shown as done, and doesn't count */
export const NOT_TRACKED = 'Not tracked. From before Tile OS'
/** the steps that follow a part's main one, or only happen when something was found: "done already" on a part never
 *  ticks them — the part is done without them */
export const FOLLOW_UPS = new Set(['change', 'layouts', 'walk', 'sheets', 'fixes'])

export const READY_STAGES = ['awarded', 'setup', 'verification', 'ready', 'scheduled']
/** the job has started — on site, touch-ups, closing out, done */
export const IN_FIELD_STAGES = ['installation', 'punch', 'closeout', 'complete']
export const isGettingReady = (j: Job) => j.kind !== 'repair' && READY_STAGES.includes(j.stage)
/** the company's checklist: ours, in our order, with whoever the company put on each step — plus its own steps.
 *  A list saved before the paperwork was split gets the new steps, and keeps only the people the company really changed. */
const OLD_OWNER: Record<string, string> = { rooms: 'estimator', tile: 'estimator', design: 'office', installer: 'ys', setup: 'office', order: 'office', deposit: 'accounting', heights: 'yakov', materials: 'matBy', delivered: 'yakov', walk: 'yakov' }
export const STEPS_V = 6
/** built-in steps added after a version — a company list saved before that gets them */
const ADDED: Record<number, string[]> = { 3: ['level'], 4: ['fixes'], 5: ['sheets'], 6: ['estimate'] }
/** a step whose person changed in a version: a list saved before it, still on the old person, gets the new one */
const MOVED: Record<number, Record<string, [string, string]>> = { 4: { change: ['office', 'yakov'] } }
const addedAfter = (v: number) => new Set(Object.entries(ADDED).filter(([n]) => Number(n) > v).flatMap(([, keys]) => keys))
/* names a step had before it was renamed — a company list saved with the old name gets the new one */
const RENAMED = new Set(['Estimate still right after the meeting', 'Estimate check', 'Grout and a picture for every tile', 'Grout and pictures', 'What was decided at the meeting · confirmed', 'Confirm what was decided',
  /* the clearer names (Oct 26): what a saved list still calls them gets the new name */
  'Send installer PO', 'Get the paperwork', 'Enter the paperwork', 'Quantities', 'Underlayment', 'Confirm the scope', 'Tile and grout', 'Layouts', 'Floor heights', 'Fixes', 'Installer PO', 'Show him the job', 'Installer confirmed', 'Tile delivery date', 'Tile delivered', 'Materials delivered',
  'Floor heights. The high and the low point of every floor', 'Site checked. Wall heights, water, electrical, plumbing', 'Job shown to the installer', 'Installer confirmed. He took the PO and the dates',
  /* (Dec 7) the site check says the heights first */
  'Site checked. Power, water, drains, the rough-in, the site ready for us',
  /* (Dec 7, later) no wall heights on the site check; the plumbing and the electric in the right location */
  'Site checked. The heights, power, water, drains, the rough-in, the site ready for us'])
export function companySteps(s: Pick<Store, 'rules'>): StepDef[] {
  const saved = s.rules.steps
  if (!saved?.length) return STEP_DEFAULTS
  const v = s.rules.stepsV || 1
  const fresh = v >= 2
  const had = new Set(saved.map((d) => d.key))
  const extra = addedAfter(v)
  const ours = STEP_DEFAULTS.filter((d) => had.has(d.key) || extra.has(d.key) || (!fresh && !OLD_KEYS.has(d.key))).map((d) => {
    const x = saved.find((y) => y.key === d.key)
    if (!x) return d
    const moved = Object.entries(MOVED).find(([n, m]) => Number(n) > v && m[d.key]?.[0] === x.owner)
    /* the company's own order (moved up or down): what it waits for is theirs */
    const own = (y: StepDef): StepDef => (x.ownAfter ? { ...y, after: x.after ? [...x.after] : undefined, ownAfter: true } : y)
    /* the company's own name and on/off (Settings) stay as they set them */
    if (x.named) return own({ ...d, owner: moved ? d.owner : x.owner, label: x.label || d.label, short: x.short || d.short, named: true, ...(x.off ? { off: true } : {}) })
    if (fresh) return own({ ...d, owner: moved ? d.owner : x.owner, label: x.label && !RENAMED.has(x.label) ? x.label : d.label, short: x.short && !RENAMED.has(x.short) ? x.short : d.short, ...(x.off ? { off: true } : {}) })
    return own(x.owner !== OLD_OWNER[d.key] ? { ...d, owner: x.owner } : d)
  })
  const own = saved.filter((d) => !OURS.has(d.key)).map((d) => ({ ...d, custom: true, phase: d.phase || 'own' }))
  return [...ours, ...own]
}
/** save the company's list — always the whole list, marked with this version */
function saveSteps(st: Store, list: StepDef[]) {
  st.rules.steps = list.map((d) => ({ ...d }))
  st.rules.stepsV = STEPS_V
}
/** the company's people on every step at once (the Who does what window) — inside a commit */
export function setCompanyOwners(st: Store, owners: Record<string, PersonKey | 'matBy'>) {
  saveSteps(st, companySteps(st).map((d) => (owners[d.key] ? { ...d, owner: owners[d.key] } : d)))
}
/** the scope — rooms, square feet, which tile goes where — belongs to whoever enters the tile paperwork. Until that's
 *  done anyone can fill it in; once it's done it's locked: only its owner changes it (the admin can hand it to someone
 *  else, from Who does what or the step). */
export function scopeLock(s: Store, jobId: string): { owner: PersonKey; done: boolean; canEdit: boolean } {
  const j = s.jobs[jobId]
  const def = companySteps(s).find((d) => d.key === 'rooms')
  const rec = s.stepRecs[jobId]?.rooms
  const owner = realOwner(s, (rec?.owner || (def ? (def.owner === 'matBy' ? matBy(s) : def.owner) : 'takeoff')) as PersonKey)
  const me = meOf(s.role)
  /* the site manager, the books, the crew and the client see the scope — they don't change it */
  if (['site', 'accounting', 'crew', 'client', 'materials'].includes(s.role)) return { owner, done: !!rec?.done, canEdit: false }
  if (!j || ['request', 'estimating', 'proposal', 'followup'].includes(j.stage)) return { owner, done: false, canEdit: true }
  const tiled = (s.rooms[jobId] || []).flatMap((r) => r.surfaces).filter((x) => takesTile(x.name))
  const done = !!rec?.done || !['awarded', 'setup'].includes(j.stage) || (tiled.length > 0 && tiled.every((x) => x.tile))
  /* the admin can always change it */
  return { owner, done, canEdit: !done || me === owner || s.role === 'owner' }
}
/** a wall or floor that gets tile (it lives with the rooms' data now — the same one everywhere) */
export { takesTile }
const defsFor = (s: Store, jobId: string): (StepDef & { only?: boolean })[] => [...companySteps(s), ...(s.jobSteps[jobId] || []).map((d) => ({ ...d, only: true }))]

/** the open task that is this step, if someone already has one */
/* (Dec 22, Jacob: "It's very slow") every project's every step asked for its to-do by going through all the to-dos —
   the slowest thing on Today and Projects by far. Now the open to-dos are looked up by their step, the list made once
   for each version of the to-dos (a change makes a new list; inside a change being made, it still goes through them) */
const BY_STEP = new WeakMap<Task[], Map<string, Task>>()
export function taskForStep(s: Pick<Store, 'tasks'>, jobId: string, key: string): Task | undefined {
  const all = s.tasks
  if (!Object.isFrozen(all)) return all.find((t) => t.step === `${jobId}:${key}` && (t.state === 'now' || t.state === 'waiting'))
  let ix = BY_STEP.get(all)
  if (!ix) {
    ix = new Map()
    for (const t of all) if (t.step && (t.state === 'now' || t.state === 'waiting') && !ix.has(t.step)) ix.set(t.step, t)
    BY_STEP.set(all, ix)
  }
  return ix.get(`${jobId}:${key}`)
}

/** one tile: how much the paperwork has against what its walls and floors need, with the extra for cuts */
export function paperQty(s: Store, jobId: string, t: { tag: string; paper?: { qty: number; unit: 'SF' | 'boxes' }; boxSF?: number }) {
  const on = (s.rooms[jobId] || []).flatMap((r) => r.surfaces).filter((x) => hasTile(x, t.tag))
  const isWallName = (n: string) => !/floor|hearth|step|landing|threshold|saddle/i.test(n)
  const needSF = Math.ceil(on.reduce((n, x) => n + sfFor(jobId, x, t.tag) * (1 + ((isWallName(x.name) ? s.rules.waste?.walls : s.rules.waste?.floors) ?? 10) / 100), 0))
  const unit = t.paper?.unit || 'SF'
  const sf = Math.round(on.reduce((n, x) => n + sfFor(jobId, x, t.tag), 0))
  const need = !on.length || !sf ? undefined : unit === 'boxes' ? (t.boxSF ? Math.ceil(needSF / t.boxSF) : undefined) : needSF
  const have = t.paper?.qty
  return { tag: t.tag, on: on.length, need, have, unit, short: have != null && need != null ? Math.max(0, need - have) : 0 }
}

type Raw = { state: StepState; note?: string; due?: string; action?: StepAction; /** who has it now, when that isn't the step's own person */ owner?: PersonKey; /** done: the day (and time, and who) it happened, when the thing itself says so — a PO sent, his yes */ on?: string; onTime?: string; by?: PersonKey }
function builtIn(s: Store, j: Job, key: string, rec: StepRec): Raw | null {
  const rooms = s.rooms[j.id] || []
  const flat = rooms.flatMap((r) => r.surfaces)
  const openJob = (tab: string) => () => s.open({ t: 'job', id: j.id, tab })
  switch (key) {
    case 'estimate': {
      /* what we're tiling: the rooms, walls and floors come from the estimate — in once the rooms are */
      const sf = flat.reduce((n, x) => n + (x.sf || 0), 0)
      if (rooms.length) return { state: 'done', note: `${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'}${sf ? ` · ${sf.toLocaleString('en-US')} SF` : ''}` }
      if (rec.done) return { state: 'done', note: rec.note || 'In' }
      if (!['awarded', 'setup'].includes(j.stage)) return { state: 'done', note: 'In before this list' }
      return { state: 'now', note: 'Add it. The rooms, walls and floors come from it', action: { label: 'Add the estimate' } }
    }
    case 'getpaper': {
      const files = s.files.filter((f) => f.jobId === j.id && f.kind === 'paperwork')
      const last = files[files.length - 1]
      if (rec.done) return { state: 'done', note: rec.note || 'Got it' }
      if (last) return { state: 'done', note: `${last.name} · uploaded ${last.at}` }
      if (Object.values(s.tiles[j.id] || {}).some((t) => t.paper)) return { state: 'done', note: 'Entered from the paperwork' }
      const tiled = flat.filter((x) => takesTile(x.name))
      if (tiled.length && tiled.every((x) => x.tile)) return { state: 'done', note: 'In. Every wall and floor has its tile' }
      if (!['awarded', 'setup'].includes(j.stage)) return { state: 'done', note: 'In before this list' }
      return { state: 'now', note: 'Ask the tile store for it, then upload it here', action: { label: 'Upload it' } }
    }
    case 'rooms': {
      if (!rooms.length) return { state: 'now', note: 'After the estimate is in. The tile goes on its walls and floors', action: { label: 'Add the estimate' } }
      const tiled = flat.filter((x) => takesTile(x.name))
      const picked = tiled.filter((x) => x.tile).length
      if (rec.done) return { state: 'done', note: rec.note || 'Every tile is matched to its walls and floors' }
      if (!['awarded', 'setup'].includes(j.stage)) return { state: 'done', note: `${rooms.length} rooms · ${flat.length} surfaces` }
      if (tiled.length && picked === tiled.length) return { state: 'done', note: 'Every wall and floor has its tile' }
      return { state: 'now', note: picked ? `${picked} of ${tiled.length} walls and floors have their tile` : 'Upload it · AI matches every tile to the walls and floors', action: { label: 'Enter it' } }
    }
    case 'qty': {
      if (rec.done) return { state: 'done', note: rec.note || 'Checked' }
      if (!['awarded', 'setup'].includes(j.stage)) return { state: 'done', note: 'Checked before this list' }
      const rows = Object.values(s.tiles[j.id] || {}).map((t) => paperQty(s, j.id, t)).filter((r) => r.on > 0)
      if (!rows.length) return { state: 'now', note: 'After the tile is matched to the walls and floors' }
      const sent = rec.qty || s.stepRecs[j.id]?.rooms?.qty
      const short = rows.filter((r) => r.short > 0)
      const blank = rows.filter((r) => r.have == null)
      if (sent && (short.length || blank.length)) {
        const back = addDays(isoFromLabel(sent.at) || TODAY, 2)
        return { state: 'wait', due: back, note: `Revised quantities sent ${sent.at}. Waiting for the new paperwork`, action: { label: 'Check it' } }
      }
      if (short.length) return { state: 'bad', note: short.map((r) => `${r.tag} is ${r.short.toLocaleString('en-US')} ${r.unit === 'boxes' ? 'boxes' : 'SF'} short`).join(' · '), action: { label: 'Send revised quantities' } }
      if (blank.length) return { state: 'now', note: `How much does the paperwork have of ${blank.slice(0, 3).map((r) => r.tag).join(', ')}${blank.length > 3 ? '…' : ''}?`, action: { label: 'Check it' } }
      return { state: 'done', note: 'Enough of every tile, with the extra for cuts' }
    }
    case 'tile': {
      const tiles = Object.values(s.tiles[j.id] || {}).filter((t) => flat.some((x) => hasTile(x, t.tag)))
      if (!tiles.length) return { state: 'now', note: 'After the paperwork is entered' }
      if (!['awarded', 'setup'].includes(j.stage)) return { state: 'done', note: 'Entered before this list' }
      const noGrout = tiles.filter((t) => !t.grout).length
      const noPic = tiles.filter((t) => !t.photo && !t.swatch).length
      if (!noGrout && !noPic) return { state: 'done', note: 'Every tile has its grout and a picture' }
      return { state: 'now', note: [noGrout ? `${noGrout} tile${noGrout === 1 ? '' : 's'} need${noGrout === 1 ? 's' : ''} a grout` : '', noPic ? `${noPic} need${noPic === 1 ? 's' : ''} a picture` : ''].filter(Boolean).join(' · '), action: { label: 'Enter them' } }
    }
    case 'setup': {
      const st = settingStatus(s, j.id)
      if (!st.total) return { state: 'now', note: 'Add the square feet first', action: { label: 'Open scope', run: openJob('scope') } }
      /* projects past setup had theirs decided before this list existed */
      if (['verification', 'ready', 'scheduled'].includes(j.stage) && st.set < st.total) return { state: 'done', note: 'Decided at setup. Open the scope to see it' }
      return st.set === st.total ? { state: 'done', note: 'Decided for every surface. Materials follow it' } : { state: 'now', note: `${st.set} of ${st.total} surfaces decided · suggestions ready`, action: { label: 'Decide the setup', run: () => s.open({ t: 'setting', jobId: j.id }) } }
    }
    case 'order': {
      const checks = s.checks.filter((c) => c.jobId === j.id)
      const short = checks.find((c) => shortNow(s.rooms[j.id], j.id, c) > 0 && !c.note)
      if (short) return { state: 'bad', note: `${short.tag}: the store ordered ${shortNow(s.rooms[j.id], j.id, short)} ${short.unit} less than we need`, action: { label: 'Settle it', run: () => s.open({ t: 'qty', jobId: j.id, tag: short.tag }) } }
      if (checks.length) {
        const eta = checks.find((c) => c.eta && c.received < c.ordered)?.eta
        return { state: 'done', note: `Ordered from ${checks[0].supplier}${eta ? ` · delivery ${eta}` : ''}` }
      }
      if (rec.done) return { state: 'done', note: rec.note || 'Ordered' }
      const p = s.prep[j.id]?.tile
      if (p === 'yes' || p === 'part') return { state: 'done', note: 'Ordered by the store' }
      return { state: 'now', note: 'Find out when it’s being delivered', action: { label: 'Mark ordered', pick: 'delivery' } }
    }
    case 'heights': {
      const answers = rec.checks || {}
      const qs = siteQuestions(rooms)
      const asked = qs.filter((c) => answers[c.k]).length
      const wrong = wrongOf(rec)
      if (rec.done) return { state: 'done', note: rec.note || 'Checked on site' }
      /* (Dec 7) the floors measured are part of it (when the same person has both) */
      const floors = siteFloorsLeft(s, j)
      const fl = floors ? `${floors} floor${floors === 1 ? '' : 's'} to measure` : ''
      /* (Dec 7) everything looked at: its person finishes it (its button) — then what's wrong comes back to them */
      /* (Dec 8) floors not measured yet don't hold it: finished, they stay on as Floor levels */
      if (asked === qs.length) return { state: 'now', note: `Everything answered${wrong.length ? ` · ${wrong.length} to take care of` : ''}${fl ? ` · ${fl}` : ''}. Finish it`, action: { label: 'Finish the site check', run: () => finishSiteCheck(j.id) } }
      /* projects past the site check had theirs taken before this list existed */
      if (['ready', 'scheduled'].includes(j.stage) && !Object.keys(answers).length && !s.tasks.some((t) => t.step === `${j.id}:heights` && t.state !== 'done')) return { state: 'done', note: 'Checked at the site visit' }
      return { state: 'now', note: asked ? `${asked} of ${qs.length} answered${wrong.length ? ` · ${wrong.length} to fix` : ''}${fl ? ` · ${fl}` : ''}` : `${fl ? 'The floor levels, ' : ''}${fl ? 'power' : 'Power'}, water, drains, LED tracks, windows, the plumbing and the electric, the site ready for us`, action: { label: 'Do the site check' } }
    }
    case 'fixes': {
      /* what the site check found: someone gets each one fixed — then it's back on the site manager's list to look again */
      const wrong = wrongOf(s.stepRecs[j.id]?.heights)
      if (!wrong.length) return rec.done ? { state: 'done', note: rec.note || 'Fixed, and checked again on site' } : { state: 'na', note: 'Nothing to fix' }
      const siteRec = s.stepRecs[j.id]?.heights
      const siteDef = companySteps(s).find((d) => d.key === 'heights')
      const site = (siteRec?.owner || (siteDef && siteDef.owner !== 'matBy' ? siteDef.owner : 'yakov')) as PersonKey
      /* (Dec 7) while the site check is being filled out, nothing yet — finished, what's wrong comes back to whoever did
         it, to take care of and follow up on (on a project already past it, as it was) */
      if (!siteRec?.done && !['ready', 'scheduled', ...IN_FIELD_STAGES].includes(j.stage)) return { state: 'later', note: 'Once the site check is finished' }
      const open = wrong.filter(([, c]) => !c.fixed)
      if (open.length) return { state: 'bad', owner: (rec.owner as PersonKey) || site, note: open.map(([k, c]) => siteProblem(k, c)).join(' · '), action: { label: 'Fixed. Check it again' } }
      return { state: 'now', owner: site, note: `Check again on site: ${wrong.map(([k, c]) => siteProblem(k, c)).join(' · ')}`, action: { label: 'Check it again' } }
    }
    case 'level': {
      const fl = floorRooms(rooms)
      if (rec.done) return { state: 'done', note: rec.note || 'Measured' }
      /* no estimate in yet: the floors come from it — part of the site check all the same */
      if (!rooms.length) return { state: 'now', note: 'The floors come from the estimate. The high and the low point of each' }
      if (!fl.length) return { state: 'na', note: 'No floors on this project' }
      const toDo = fl.filter((f) => !f.mud)
      if (!toDo.length) return { state: 'done', note: 'Mud beds. They level themselves' }
      const measured = toDo.filter((f) => f.word)
      const bad = measured.filter((f) => f.word!.tone === 'bad')
      const prep = measured.filter((f) => f.word!.tone === 'warn')
      /* (Dec 8) sent to the office: it waits for the GC to fix them — off Today, back in 3 days to measure again (it used
         to stay red on Today with the same button, as if it hadn't gone) */
      if (bad.length && rec.sentOn) return { state: 'wait', due: addDays(rec.sentOn, 3), note: `Sent to the office ${labelFromIso(rec.sentOn)} · ${bad.map((f) => f.room.name).join(', ')} for the GC to fix. Measure again once it’s fixed`, action: { label: 'Measure again' } }
      if (bad.length) return { state: 'bad', note: bad.map((f) => `${f.room.name} is ${fracIn(f.word!.diff)} out. The GC has to fix it`).join(' · '), action: { label: 'Tell the office', run: () => sendFloorProblems(j.id) } }
      /* projects past the site check had their floors looked at before this step existed */
      if (['ready', 'scheduled'].includes(j.stage) && !measured.length) return { state: 'done', note: 'Looked at on the site visit' }
      if (measured.length < toDo.length) return { state: 'now', note: measured.length ? `${measured.length} of ${toDo.length} floors measured` : `${toDo.length} floor${toDo.length === 1 ? '' : 's'} to measure. The high and the low point of each`, action: { label: 'Enter the high and low' } }
      return { state: 'done', note: prep.length ? `${prep.map((f) => f.room.name).join(', ')} get${prep.length === 1 ? 's' : ''} self-leveler first. The materials follow` : 'Every floor is flat enough to tile' }
    }
    case 'materials': {
      const ms = materialStatus(s, j.id)
      if (ms.state === 'yes') return { state: 'done', note: 'Everything the setup needs is on site' }
      if (ms.state === 'wait') return { state: 'done', note: `Ordered · ${ms.hint.replace(/(?: —|\.| ·) on the way$/i, '')}` }
      if (rec.done) return { state: 'done', note: rec.note || 'Ordered' }
      if (ms.go === 'scope') return { state: 'now', note: ms.hint, action: { label: 'Open scope', run: openJob('scope') } }
      return { state: 'now', note: `${ms.label}. Worked out from the setup and square feet`, action: { label: 'Order materials', run: () => s.open({ t: 'newpo', jobId: j.id, fromTakeoff: true }) } }
    }
    case 'matin': {
      const open = s.pos.filter((p) => p.jobId === j.id && p.step >= 1 && p.step < 3)
      if (rec.done) return { state: 'done', note: rec.note || 'On site' }
      if (open.length) {
        const dueOf = (p: (typeof open)[number]) => isoFromLabel((p.eta || '').replace(/^(Was|Asked for|Due)\s+/i, '')) || undefined
        const first = open.map((p) => ({ p, iso: dueOf(p) })).sort((x, y) => (x.iso || '9999').localeCompare(y.iso || '9999'))[0]
        const what = `${first.p.id} from ${first.p.supplier}`
        if (first.iso && first.iso > TODAY) return { state: 'wait', due: first.iso, note: `${what} · coming ${labelFromIso(first.iso)}${open.length > 1 ? ` · ${open.length - 1} more on the way` : ''}`, action: { label: 'It came' } }
        if (first.iso) return { state: 'now', due: first.iso, note: first.iso < TODAY ? `${what} was due ${labelFromIso(first.iso)}. Did it come?` : `${what} is due today. Did it come?`, action: { label: 'It came' } }
        return { state: 'wait', note: `${what}. No delivery date yet`, action: { label: 'It came' } }
      }
      const ms = materialStatus(s, j.id)
      if (ms.state === 'yes') return { state: 'done', note: 'Everything the setup needs is on site' }
      return { state: 'now', note: 'After the order goes out' }
    }
    case 'delivered': {
      /* tile that came broken, wrong or short (logged as a problem) — it isn't delivered until those are sorted */
      const probs = s.tasks.filter((t) => t.jobId === j.id && isTileProblem(t))
      if (probs.length) return { state: 'bad', note: probs.length === 1 ? probs[0].title : `${probs.length} problems · ${probs.map((t) => t.title.replace(/^(T-\d+): \d+ boxes? (came )?/, '$1 ')).join(' · ')}`, action: { label: probs.length === 1 ? 'Open it' : 'Open the first', run: () => s.open({ t: 'task', id: probs[0].id }) } }
      const checks = s.checks.filter((c) => c.jobId === j.id)
      if (checks.length) {
        if (checks.every((c) => c.received >= c.ordered)) return { state: 'done', note: 'All of it is on site' }
        const run = () => s.open({ t: 'receivetile', jobId: j.id })
        const open = checks.filter((c) => c.received < c.ordered)
        /* when the rest comes: the store's day on it, or the day saved for it */
        const eta = isoFromLabel(open.find((c) => c.eta)?.eta) || rec.due
        /* (Dec 7) part of it is here: what's here of each, and the rest on its day — waiting, not a problem. No day for
           the rest, or it passed: it's up again (did it come?) */
        if (checks.some((c) => c.received > 0)) {
          const have = open.map((c) => `${c.tag} ${c.received} of ${c.ordered} ${c.unit}`).join(' · ')
          if (eta && eta > TODAY) return { state: 'wait', due: eta, note: `Part of it is here · ${have} · the rest ${labelFromIso(eta).replace(/^(Today|Tomorrow)$/, (w) => w.toLowerCase())}`, action: { label: 'Check it in', run } }
          return { state: 'now', due: eta || TODAY, note: `Part of it is here · ${have}${eta && eta < TODAY ? ` · the rest was due ${labelFromIso(eta)}` : ''}`, action: { label: 'Check it in', run } }
        }
        if (eta && eta > TODAY) return { state: 'wait', due: eta, note: `Delivery ${labelFromIso(eta)} · ${checks[0].supplier}`, action: { label: 'Check it in', run } }
        return { state: 'now', due: eta || TODAY, note: eta && eta < TODAY ? `Was due ${labelFromIso(eta)}. Did it come?` : 'Being delivered today', action: { label: 'Check it in', run } }
      }
      const p = s.prep[j.id]?.tile
      if (rec.done || p === 'yes') return { state: 'done', note: rec.note || 'On site' }
      if (p === 'part') return { state: 'bad', note: 'Part of it is here', action: { label: 'Report what’s short', run: () => s.open({ t: 'record', jobId: j.id, type: 'shortage' }) } }
      if (rec.due) {
        const d = rec.due
        return d > TODAY
          ? { state: 'wait', due: d, note: `Delivery ${labelFromIso(d)}`, action: { label: 'Check it in', pick: 'checkin' } }
          : { state: 'now', due: d, note: d < TODAY ? `Was due ${labelFromIso(d)}. Did it come?` : 'Being delivered today', action: { label: 'Check it in', pick: 'checkin' } }
      }
      return { state: 'now', note: 'No delivery date yet' }
    }
    case 'installer': {
      const crew = installerOf(s, j)
      const ipo = [...s.ipos].reverse().find((p) => p.jobId === j.id && !p.extra)
      if (ipo?.status === 'Accepted' || ipo?.status === 'Sent') {
        /* the day it went out — when the next step ("Did he say yes?") came on the list */
        const sent = [...ipo.log].reverse().find((l) => /sent/i.test(l.text))
        return { state: 'done', note: `${ipo.id} sent to ${PEOPLE[ipo.crew].name}`, on: sent?.date || (ipo.status === 'Sent' ? ipo.date : undefined), onTime: sent?.time, by: sent?.who as PersonKey | undefined }
      }
      /* on the job without a PO — unless a PO with prices was drafted since */
      if (rec.done && crew && !(ipo?.status === 'Draft' && ipo.lines.some((l) => (l.amount || 0) > 0))) return { state: 'done', note: rec.note || `${PEOPLE[crew].name} · no PO` }
      if (ipo?.status === 'Draft' && ipo.check && ipo.check.ok !== true) return { state: ipo.check.ok === undefined ? 'wait' : 'now', note: `${PEOPLE[ipo.crew].short}’s PO: ${draftWords(ipo)}`, action: { label: 'Open the PO', run: () => s.open({ t: 'ipo', id: ipo.id }) } }
      const ask = askOf(s, j.id)
      if (ask && !ipo) { const yes = ask.list.filter(can).map((o) => PEOPLE[o.crew].short); return { state: yes.length ? 'now' : 'wait', note: yes.length ? `${yes.join(', ')} can do it. Pick one` : `Asked ${ask.list.map((o) => PEOPLE[o.crew].short).join(', ')}. No yes yet`, action: { label: yes.length ? 'Pick one' : 'See who can', run: () => s.open({ t: 'book', jobId: j.id }) } } }
      if (ipo?.status === 'Draft') return { state: 'now', note: `${ipo.id} for ${PEOPLE[ipo.crew].short}. Saved, not sent yet`, action: { label: 'Send his PO', run: () => s.open({ t: 'ipo', id: ipo.id }) } }
      if (ipo?.status === 'Rejected') return { state: 'bad', note: `${PEOPLE[ipo.crew].short} turned it down. Pick someone else`, action: { label: 'Pick an installer' } }
      if (!['awarded', 'setup', 'verification'].includes(j.stage) && crew) return { state: 'done', note: `${PEOPLE[crew].name} has it` }
      return { state: 'now', note: crew ? `${PEOPLE[crew].short} is penciled in. His PO isn’t out` : 'Nobody picked yet', action: { label: crew ? 'Send his PO' : 'Pick an installer' } }
    }
    case 'confirmed': {
      const ipo = [...s.ipos].reverse().find((p) => p.jobId === j.id && !p.extra)
      if (ipo?.status === 'Accepted') return { state: 'done', note: `${PEOPLE[ipo.crew].name} took ${ipo.id}${ipo.date ? ` · ${ipo.date}` : ''}`, on: ipo.date }
      if (rec.done) return { state: 'done', note: rec.note || 'Confirmed' }
      if (ipo?.status === 'Sent') {
        const sent = [...ipo.log].reverse().find((l) => /sent/i.test(l.text))?.date || ipo.date
        const back = addDays(isoFromLabel(sent) || TODAY, 2)
        return { state: 'wait', due: back, note: `${ipo.id} sent ${sent} · waiting for ${PEOPLE[ipo.crew].short} to say yes`, action: { label: 'He said yes' } }
      }
      if (ipo?.status === 'Rejected') return { state: 'bad', note: `${PEOPLE[ipo.crew].short} turned it down` }
      if (!['awarded', 'setup', 'verification'].includes(j.stage) && installerOf(s, j)) return { state: 'done', note: 'Confirmed before this list' }
      return { state: 'now', note: 'After his PO goes out' }
    }
    case 'deposit': {
      const dep = s.money.find((m) => m.jobId === j.id && m.kind === 'deposit')
      if (!dep) return { state: 'na', note: 'No deposit on this project' }
      const open = () => s.open({ t: 'money', id: dep.id })
      if (dep.state === 'paid') return { state: 'done', note: `Paid${dep.date ? ' ' + dep.date : ''}` }
      if (dep.paid) return { state: 'wait', note: `${fmtMoney((dep.amount || 0) - dep.paid)} still open`, action: { label: 'Record payment', run: open } }
      if (dep.step >= 1) return { state: 'wait', note: `Invoice ${dep.ref || ''} sent, not paid yet`, action: { label: 'Record payment', run: open } }
      return { state: 'now', note: 'Not invoiced yet. A warning, not a stop', action: { label: 'Create invoice', run: open } }
    }
  }
  return null
}

/** one line of the flow: a lane and where it is — the step it's on, how many of its steps are done */
export interface LaneView { key: string; label: string; steps: StepView[]; at: StepView; state: StepState; done: number; total: number }
const laneOrder = (phase: string) => { const i = PHASES.findIndex((p) => p.key === phase); return i < 0 ? PHASES.length : i }
/** the steps grouped into lanes, in the flow's order — a company's own step is a lane of its own */
export function lanesFor(steps: StepView[]): LaneView[] {
  const groups: { key: string; label: string; phase: string; steps: StepView[] }[] = []
  steps.forEach((v) => {
    const own = v.phase === 'own' || !PHASES.some((p) => p.key === v.phase)
    const key = own ? 'own:' + v.key : v.phase
    let g = groups.find((x) => x.key === key)
    if (!g) { g = { key, label: own ? v.short : PHASES.find((p) => p.key === v.phase)!.label, phase: own ? 'own' : v.phase, steps: [] }; groups.push(g) }
    g.steps.push(v)
  })
  groups.sort((a, b) => laneOrder(a.phase) - laneOrder(b.phase) || steps.indexOf(a.steps[0]) - steps.indexOf(b.steps[0]))
  return groups.map((g) => {
    const list = g.steps
    const at = list.find((v) => v.state === 'bad') || list.find((v) => v.state === 'now') || list.find((v) => v.state === 'wait') || list.find((v) => v.state === 'later') || list[list.length - 1]
    const done = list.filter((v) => v.state === 'done' || v.state === 'na').length
    const state: StepState = list.some((v) => v.state === 'bad') ? 'bad' : list.some((v) => v.state === 'now') ? 'now' : list.some((v) => v.state === 'wait') ? 'wait' : done === list.length ? 'done' : 'later'
    return { key: g.key, label: g.label, steps: list, at, state, done, total: list.length }
  })
}

/** the step that has to happen before this one on its track — when this one is done, that one is too */
const BEFORE: Record<string, string[]> = { rooms: ['getpaper'], qty: ['rooms'], delivered: ['order'], confirmed: ['installer'], change: ['design'], matin: ['materials'] }
const BEFORE_NOTE: Record<string, string> = {
  getpaper: 'Got it. The paperwork is entered',
  rooms: 'Entered. The quantities are checked',
  order: 'The tile came',
  installer: 'His PO went out. He accepted it',
  design: 'Met. The scope is confirmed',
  materials: 'Ordered · they came',
}

/** every step of one project, in order, with who has it and where it stands */
export function stepsFor(s: Store, j: Job): StepView[] {
  const recs = s.stepRecs[j.id] || {}
  const list: StepView[] = defsFor(s, j.id).map((d) => {
    const rec = recs[d.key] || {}
    const task = taskForStep(s, j.id, d.key)
    let raw: Raw | null = BUILT_IN.has(d.key) && !d.only ? builtIn(s, j, d.key, rec) : null
    if (!raw) {
      /* the design meeting and the walkthrough: set on the calendar from here, done once they've happened */
      const ev = d.key === 'design' ? s.events.find((x) => x.jobId === j.id && /design/i.test(x.title)) : d.key === 'walk' ? s.events.find((x) => x.jobId === j.id && x.kind === 'walkthrough' && /installer|crew/i.test(`${x.title} ${x.with || ''}`)) : undefined
      if (!rec.done && !rec.na && ev) raw = ev.date < TODAY ? { state: 'done', note: `${ev.kind === 'walkthrough' ? 'Walked through' : 'Met'} ${labelFromIso(ev.date)}` } : { state: 'wait', due: ev.date, note: `Set for ${labelFromIso(ev.date)}` }
      else if (!rec.done && !rec.na && (d.key === 'design' || d.key === 'walk')) raw = { state: 'now', due: rec.due, note: d.key === 'design' ? 'With the designer or the client. Tile, layout, grout' : 'Show him the job before he starts', action: { label: d.key === 'design' ? 'Set the meeting' : 'Set the walkthrough', run: () => s.open({ t: 'record', type: 'meeting', jobId: j.id, title: d.key === 'design' ? 'Design meeting' : 'Walkthrough with the installer', meetKind: d.key === 'walk' ? 'walkthrough' : 'meeting' }) } }
    }
    /* the scope after the meeting, the layouts, the room sheets: a project that was past setup before this list had them
       outside it — not tracked here (not "done": nobody did them here) */
    if (!raw && !rec.done && !rec.na && (d.key === 'change' || d.key === 'layouts' || d.key === 'sheets') && !d.only && !['awarded', 'setup', 'verification'].includes(j.stage)) raw = { state: 'na', note: NOT_TRACKED }
    /* the room sheets: one page a room — print them, hang one in each before the crew starts */
    if (!raw && !rec.done && !rec.na && d.key === 'sheets' && !d.only) {
      const n = (s.rooms[j.id] || []).filter((r) => r.surfaces.some((x) => x.tile && takesTile(x.name))).length
      raw = { state: 'now', due: rec.due, note: n ? `${n} room${n === 1 ? '' : 's'}. Print them and hang one in each` : 'One page for each room, once the tile is in', action: { label: 'Print the room sheets' } }
    }
    if (!raw && !rec.done && !rec.na && d.key === 'change' && !d.only) {
      const cos = s.money.filter((m) => m.jobId === j.id && m.kind === 'change' && m.meta?.meeting).length
      raw = { state: 'now', due: rec.due, note: cos ? `${cos} change${cos === 1 ? '' : 's'} so far. Say when that’s everything` : 'The same as the estimate, or what changed (each change becomes a change order)', action: { label: 'Confirm it' } }
    }
    if (!raw && !rec.done && !rec.na && d.key === 'layouts' && !d.only) {
      /* how many walls and floors have their layout — the system suggests the rest */
      const tiled = (s.rooms[j.id] || []).flatMap((r) => r.surfaces).filter((x) => x.tile && takesTile(x.name))
      const set = tiled.filter((x) => x.layout).length
      raw = { state: 'now', due: rec.due, note: tiled.length ? `${set} of ${tiled.length} walls and floors set · the rest suggested` : 'The layouts for what was picked at the meeting', action: { label: 'Set the layouts' } }
    }
    if (!raw) {
      raw = rec.done
        ? { state: 'done', note: rec.note }
        : rec.na
          ? { state: 'na', note: 'Not needed on this project' }
          : { state: 'now', due: rec.due, note: rec.note || (d.key === 'rough' ? 'Boxes, valves and drains where the layout needs them' : d.only ? 'Added for this project' : 'Your own step. Check it off when it’s done'), action: { label: d.key === 'rough' ? 'Checked, all good' : 'Mark done', pick: 'check' } }
    }
    /* "done already" on Go through projects used to tick every step of a part — the follow-ups nobody did (the scope
       after the meeting, the layouts, the walk-through, the room sheets) and Fix problems with nothing found: those
       aren't tracked, not done */
    if (raw.state === 'done' && rec.done && rec.note === BEFORE_TILE_OS && FOLLOW_UPS.has(d.key)) raw = { state: 'na', note: NOT_TRACKED }
    if (rec.na && raw.state !== 'done') raw = { state: 'na', note: rec.note === BEFORE_TILE_OS ? NOT_TRACKED : 'Not needed on this project' }
    if (d.off && raw.state !== 'done') raw = { state: 'na', note: 'Turned off in Settings, not on our projects' }
    /* waiting on someone outside: off the list until the day it's due back — then "did it come?" */
    if (rec.wait && raw.state !== 'done' && raw.state !== 'na') {
      const back = rec.wait.back
      raw = back > TODAY
        ? { ...raw, state: 'wait', due: back, note: `Waiting on ${rec.wait.on} · back ${labelFromIso(back)}` }
        : { ...raw, state: 'now', due: back, note: `Asked ${rec.wait.on} ${rec.wait.at}. Did it come through?` }
    }
    /* late, and its owner moved it to a later day: due that day */
    if (rec.moved && (raw.state === 'now' || raw.state === 'bad') && (raw.due || rec.due || '') < rec.moved) raw = { ...raw, due: rec.moved }
    /* the job has started: what wasn't checked off was done before the start — only what's really still open (tile
       short, materials on the way, the deposit) stays open */
    if (IN_FIELD_STAGES.includes(j.stage) && (raw.state === 'now' || raw.state === 'later') && d.key !== 'deposit' && !rec.no) raw = { state: 'done', note: 'Done before the start' }
    /* answered by hand on the project's checklist: No is a problem, with what's wrong; Yes is done — unless what really
       happened says there's a problem (that has to be fixed, not answered away) */
    if (rec.no && !rec.na) raw = { ...raw, state: 'bad', note: rec.no.note ? `No · ${rec.no.note}` : `No · ${PEOPLE[rec.no.by]?.short || 'someone'} said it isn’t` }
    else if (rec.done && !['done', 'bad', 'na'].includes(raw.state)) raw = { state: 'done', note: rec.note || 'Done' }
    const asked = (raw.owner || task?.owner || rec.owner || (d.owner === 'matBy' ? matBy(s) : d.owner)) as PersonKey
    const owner = realOwner(s, asked)
    const view: StepView = {
      key: d.key, label: d.label, short: d.short, owner, state: raw.state, note: raw.note, due: raw.due || rec.due, custom: !BUILT_IN.has(d.key) || d.only, only: d.only,
      after: d.after || [], action: raw.action, taskId: task?.id, doneOn: rec.done || (raw.state === 'done' ? raw.on : undefined), doneBy: rec.by || (raw.state === 'done' ? raw.by : undefined), doneTime: rec.doneTime || (raw.state === 'done' ? raw.onTime : undefined), phase: d.only ? 'own' : d.phase || 'own',
      no: rec.no && !rec.na ? rec.no : undefined, group: d.group, named: d.named,
      cover: owner !== asked && emptySpot(s, asked) ? SPOT[asked] : undefined,
    }
    /* a task already open for this step: its button and its words win */
    if (task && view.state !== 'done') {
      if (task.action && task.action.kind !== 'open-job') view.action = { label: task.action.label, run: () => runTaskAction(task) }
      if (task.state === 'waiting') { view.state = 'wait'; view.note = `Waiting on ${task.waitingOn} · back ${task.followUp}` }
    }
    return view
  })
  /* the flow can't have a done step after an open one: the paperwork entered means we got it, the tile came means the
     delivery date was known, he accepted the PO means it went out. The one before is done too — and off its list. */
  for (let changed = true; changed;) {
    changed = false
    list.forEach((v) => {
      if (v.state !== 'done') return
      ;(BEFORE[v.key] || []).forEach((k) => {
        const x = list.find((y) => y.key === k)
        if (!x || x.state === 'done' || x.state === 'na') return
        x.state = 'done'
        x.note = BEFORE_NOTE[k] || `Done · ${v.short.toLowerCase()} is done`
        x.action = undefined
        x.doneOn ||= v.doneOn
        changed = true
      })
    })
  }
  /* Enter the paperwork and Enter tile & grout are one step to the people doing it — the AI enters both at once: the
     paperwork is in when every wall and floor has its tile and every tile has its picture and grout. The tile & grout
     step stays underneath (its own checks, its own records) and shows as part of Enter paperwork */
  const paper = list.find((v) => v.key === 'rooms')
  const tg = list.find((v) => v.key === 'tile')
  if (paper && tg && !tg.only && !paper.only && tg.state !== 'na') {
    if (paper.state === 'done' && tg.state !== 'done') Object.assign(paper, { state: tg.state === 'later' ? 'now' : tg.state, note: tg.note, owner: tg.owner, action: tg.action, due: tg.due || paper.due, taskId: tg.taskId || paper.taskId, doneOn: undefined, doneBy: undefined, no: tg.no })
    tg.state = 'na'
    tg.note = 'Part of entering the paperwork'
    tg.action = undefined
    tg.into = 'rooms'
  }
  /* a step that waits for an earlier one isn't anyone's turn yet (one that's part of another waits on that one) */
  const doneish = (k: string): boolean => { const x = list.find((y) => y.key === k); if (x?.into && x.into !== k) return doneish(x.into); return !x || x.state === 'done' || x.state === 'na' }
  list.forEach((v) => {
    if (v.state !== 'now') return
    const first = v.after.find((k) => !doneish(k))
    if (first) { const x = list.find((y) => y.key === first); v.state = 'later'; v.waitsFor = x?.short; v.waitsOn = x?.owner; v.waitsKey = x?.key }
  })
  return list
}

export function stepCounts(steps: StepView[]) {
  const counted = steps.filter((x) => x.state !== 'na')
  return { done: counted.filter((x) => x.state === 'done').length, total: counted.length, bad: counted.filter((x) => x.state === 'bad').length }
}

/** where each step of a project would be due: its own date, else before the start */
export function stepDueIso(s: Store, j: Job, v: StepView): string | undefined {
  return v.due || s.prep[j.id]?.targetISO
}

/** what's on someone's plate from the checklists: the steps that are their turn now */
export function stepTodos(s: Store, who: PersonKey | 'all'): { job: Job; step: StepView }[] {
  const out: { job: Job; step: StepView }[] = []
  /* a single task can cover one kind of step everywhere ("6 projects ready — book them" covers every installer step) */
  const covered = new Set(s.tasks.filter((t) => t.state === 'now' && t.step?.startsWith('*:')).map((t) => `${t.owner}:${t.step!.slice(2)}`))
  Object.values(s.jobs).filter(isGettingReady).forEach((j) => {
    const vs = stepsFor(s, j)
    const site = vs.find((x) => x.key === 'heights')
    vs.forEach((v) => {
      if (v.taskId) return
      if (!(v.state === 'now' || v.state === 'bad' || (v.state === 'wait' && v.due && v.due <= TODAY))) return
      if (who !== 'all' && v.owner !== who) return
      /* (Dec 7) measuring the floors is part of the site check: one line on Today while the site check is still open */
      if (v.key === 'level' && v.state === 'now' && site && site.owner === v.owner && ['now', 'bad', 'wait', 'later'].includes(site.state)) return
      if (covered.has(`${v.owner}:${v.key}`)) return
      out.push({ job: j, step: v })
    })
  })
  return out
}

/* ================= moves ================= */
const me = () => meOf(S().role)
/** the steps that open when this one is done, and who gets them */
function nextUp(s: Store, j: Job, key: string): { who: PersonKey; what: string }[] {
  const before = stepsFor(s, j)
  return before
    .filter((v) => v.state === 'later' && v.after.includes(key) && v.after.every((k) => k === key || ['done', 'na'].includes(before.find((y) => y.key === k)?.state || 'done')))
    .map((v) => ({ who: v.owner, what: `${v.short} · ${j.name}` }))
}

/** check off a step you own (your own steps, or one done outside the system) */
export function markStep(jobId: string, key: string, note?: string, o: { close?: boolean; /** (Dec 7) its own pop-up words */ msg?: string; sub?: string } = {}) {
  const s = S()
  const j = s.jobs[jobId]
  const def = defsFor(s, jobId).find((d) => d.key === key)
  if (!j || !def) return
  const to = nextUp(s, j, key)
  /* the day it was set for, kept with it — done on its day or late, for the team report */
  const dueWas = stepsFor(s, j).find((x) => x.key === key)?.due
  s.commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {})[key] ||= {})
    r.done = NOW
    r.doneTime = clockNow()
    r.by = me()
    if (dueWas) r.dueWas = dueWas
    if (note) r.note = note
    delete r.qty
    delete r.no
    delete r.na
    /* the step's own task is done too */
    st.tasks.forEach((x) => { if (x.step === `${jobId}:${key}` && x.state !== 'done') { x.state = 'done'; x.doneAt = 'Just now'; x.log.push({ date: NOW, who: me(), text: 'Done' }) } })
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'field', title: `${def.short}: done`, detail: note } as any)
  }, o.msg || `${def.short} · done!`, { tone: 'done', sub: o.sub || (to.length ? 'The next steps are on their lists now.' : 'The project shows it done.'), to: to.length ? to : undefined, close: !!o.close })
}

/** the paperwork's quantities are off: they went back with the right numbers — the step waits for the new paperwork */
export function sendRevisedQty(jobId: string, o: { to: string; text: string }) {
  const s = S()
  const j = s.jobs[jobId]
  if (!j) return
  const owner = stepsFor(s, j).find((v) => v.key === 'qty')?.owner || me()
  s.commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {}).qty ||= {})
    r.qty = { at: NOW, to: o.to, text: o.text }
    delete r.done
    st.prep[jobId] = { ...(st.prep[jobId] || {}), paperwork: 'qty' }
    st.tasks.forEach((x) => { if ((x.step === `${jobId}:rooms` || x.step === `${jobId}:qty`) && x.state === 'now') { x.state = 'waiting'; x.waitingOn = o.to || 'the client'; x.followUp = labelFromIso(addDays(TODAY, 2)); x.log.push({ date: NOW, who: me(), text: 'Revised quantities sent' }) } })
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'material', title: 'Revised quantities sent on the tile paperwork', detail: `${o.to ? `To ${o.to} · ` : ''}${o.text.split('\n').filter((l) => /^[-•]/.test(l.trim())).join(' ').slice(0, 220)}` } as any)
  }, 'Revised quantities sent', { tone: 'wait', sub: `It waits for the new paperwork · back on ${PEOPLE[owner]?.short || 'your'}’s list in 2 days if it doesn’t come.`, close: true })
}

/** (Dec 24) our quantities went to the tile store: kept on the paperwork step (what, when, to whom) — and the step waits
 *  on the store for its paperwork, back on the list in two days if it hasn't come */
export function markQtySent(jobId: string, o: { to: string; store?: string; areas: { room: string; surface: string; withExtra: number }[] }) {
  const s = S()
  const j = s.jobs[jobId]
  if (!j) return
  const who = o.store || o.to || 'the tile store'
  const total = o.areas.reduce((n, a) => n + a.withExtra, 0)
  const open = stepsFor(s, j).find((v) => v.key === 'getpaper')?.state !== 'done'
  s.commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {}).getpaper ||= {})
    /* the day itself ("Nov 25"), not "Today" — it's read again on other days */
    r.sent = { at: md(TODAY), to: who, areas: o.areas.map((a) => ({ room: a.room, surface: a.surface, sf: a.withExtra })) }
    if (open) r.wait = { on: who, back: addDays(TODAY, 2), at: NOW }
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'material', title: `Our tile quantities sent to ${who}`, detail: `${o.areas.length} ${o.areas.length === 1 ? 'wall or floor' : 'walls and floors'} · ${total.toLocaleString('en-US')} SF with the extra for cuts` } as any)
  }, `Sent to ${who}`, { sub: open ? `Waiting on their paperwork · back on the list ${labelFromIso(addDays(TODAY, 2))} if it hasn’t come. It’s read and checked against our numbers.` : 'When their paperwork comes, drop it in. It’s read and checked against our numbers.' })
}

/** waiting on someone outside — the step comes back on its owner's Today that day */
export function waitOnStep(jobId: string, key: string, on: string, back: string, note?: string) {
  const s = S()
  const iso = isoFromLabel(back) || addDays(TODAY, 2)
  const v = s.jobs[jobId] ? stepsFor(s, s.jobs[jobId]).find((x) => x.key === key) : undefined
  /* it was already waiting: this is a follow-up — done for today, not done */
  const again = !!s.stepRecs[jobId]?.[key]?.wait
  s.commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {})[key] ||= {})
    r.wait = { on, back: iso, at: NOW }
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'field', title: again ? `${v?.short || 'Step'}: followed up, still waiting on ${on}` : `${v?.short || 'Step'}: waiting on ${on}`, detail: `${note ? `${note} · ` : ''}Back ${labelFromIso(iso)}` } as any)
  }, again ? `Followed up · back ${labelFromIso(iso)}` : `Waiting on ${on}`, { tone: 'wait', sub: `Off ${v && v.owner !== me() ? `${PEOPLE[v.owner]?.short}’s` : 'your'} list until ${labelFromIso(iso) === 'Tomorrow' ? 'tomorrow' : labelFromIso(iso)}. It comes back then if it hasn’t come.`, close: true })
}
/** the tile didn't come on its day: followed up with the store — the new day it's coming. Off the list until then. */
export function tileNotYet(jobId: string, when: string, note?: string) {
  const iso = isoFromLabel(when) || addDays(TODAY, 1)
  const s = S()
  const j = s.jobs[jobId]
  const v = j ? stepsFor(s, j).find((x) => x.key === 'delivered') : undefined
  s.commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {}).delivered ||= {})
    r.due = iso
    st.checks.forEach((c) => { if (c.jobId === jobId && c.received < c.ordered) c.eta = labelFromIso(iso) })
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'material', title: 'Followed up on the tile, not here yet', detail: `${note ? `${note} · ` : ''}Now ${labelFromIso(iso)}` } as any)
  }, `Followed up. The tile is coming ${labelFromIso(iso) === 'Tomorrow' ? 'tomorrow' : labelFromIso(iso)}`, { tone: 'wait', sub: `Off ${v && v.owner !== me() ? `${PEOPLE[v.owner]?.short}’s` : 'your'} list until then. It comes back that day to check it in.` })
}
export function stopWaiting(jobId: string, key: string) {
  S().commit((st) => { const r = st.stepRecs[jobId]?.[key]; if (r) delete r.wait }, 'Not waiting any more')
}
/** our materials came — every open order for the project is on site */
export function materialsCame(jobId: string) {
  const s = S()
  const j = s.jobs[jobId]
  const open = s.pos.filter((p) => p.jobId === jobId && p.step >= 1 && p.step < 3)
  const to = j ? nextUp(s, j, 'matin') : []
  s.commit((st) => {
    st.pos.forEach((p) => {
      if (p.jobId !== jobId || p.step < 1 || p.step >= 3) return
      p.step = 3
      p.late = false
      p.note = 'Delivered'
      p.log.push({ date: NOW, who: me(), text: 'Delivered to site, all of it' })
      st.mats.forEach((m) => { if (m.po === p.id) m.status = 'delivered' })
    })
    const r = ((st.stepRecs[jobId] ||= {}).matin ||= {})
    r.done = NOW
    r.doneTime = clockNow()
    r.by = me()
    r.note = open.length ? `${open.map((p) => p.id).join(', ')} on site · ${NOW}` : `On site · ${NOW}`
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'material', title: 'Our materials delivered', detail: open.map((p) => `${p.id} · ${p.supplier}`).join(' · ') || undefined } as any)
  }, 'Materials on site', { sub: 'Checked in on the project.', to: to.length ? to : undefined, close: true })
}
/** not here yet: the new day it's coming — it comes back on Today then */
export function materialsLate(jobId: string, when: string) {
  const iso = isoFromLabel(when) || addDays(TODAY, 1)
  S().commit((st) => {
    st.pos.forEach((p) => {
      if (p.jobId !== jobId || p.step < 1 || p.step >= 3) return
      p.eta = labelFromIso(iso)
      p.log.push({ date: NOW, who: me(), text: `Not here yet · now ${labelFromIso(iso)}` })
    })
  }, `Coming ${labelFromIso(iso)}`, { tone: 'wait', sub: 'It comes back on your Today that day.', close: true })
}

/** what usually changes once we see the site or meet the designer — tap one, or say it */
export const CHANGE_KINDS = ['LED channel or track', 'A pattern · herringbone, chevron…', 'Bigger or different tile', 'An extra niche or bench', 'An accent wall', 'Taller walls · more square feet', 'Heated floor', 'Something else']
/** whoever reviews the estimate for this project (the office estimator) */
export function estimatorFor(s: Store, jobId: string): PersonKey {
  const est = s.estimates.find((e) => e.jobId === jobId)
  /* a real person — the "Estimator" spot nobody took goes to whoever reviews estimates */
  return realOwner(s, est ? teamOf(est).review : ({ ...EST_TEAM0, ...(s.rules.estTeam || {}) }).review, est ? [realOwner(s, teamOf(est).takeoff)] : [])
}
/** what changed from the estimate at the meeting or on the site walk — it goes to the estimator to update the estimate */
export function logChanges(jobId: string, items: { what: string; where?: string; note?: string }[]) {
  const s = S()
  const j = s.jobs[jobId]
  if (!j || !items.length) return
  const est = s.estimates.find((e) => e.jobId === jobId)
  const who = estimatorFor(s, jobId)
  const role = (s.team.find((m) => m.key === who)?.role || 'estimator') as Role
  const lines = items.map((c) => `${c.what}${c.where ? ` · ${c.where}` : ''}${c.note ? ` (${c.note})` : ''}`)
  const n = items.length
  s.commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {}).change ||= {})
    r.changes = items
    r.done = NOW
    r.doneTime = clockNow()
    r.by = me()
    r.note = `${n} change${n === 1 ? '' : 's'} · sent to ${PEOPLE[who]?.short} to update the estimate`
    newTask(st, { jobId, title: `Update the estimate · ${j.name}`, detail: lines.join('\n'), type: 'Pricing', owner: who, for: [role], state: 'now', due: 'Today', tone: 'warn', where: `From the meeting: ${lines.join(' · ').slice(0, 140)}`, action: est ? { label: 'Open the estimate', kind: 'estchange:' + est.id } : { label: 'Open', kind: 'open-job' }, log: [{ date: NOW, who: me(), text: `Changed from the estimate: ${lines.join(' · ')}` }] })
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'change', title: `${n} change${n === 1 ? '' : 's'} from the estimate`, detail: lines.join(' · ') } as any)
  }, 'Sent to update the estimate', { sub: lines.join(' · '), to: [{ who, what: `Update the estimate · ${j.name}` }], close: true })
}

/** problems found on the site check go to the office as a task, with what's wrong */
export function sendSiteProblems(jobId: string) {
  const s = S()
  const j = s.jobs[jobId]
  const bad = Object.entries(s.stepRecs[jobId]?.heights?.checks || {}).filter(([, c]) => !c.ok)
  if (!j || !bad.length) return
  const text = bad.map(([k, c]) => `${SITE_CHECKS.find((x) => x.k === k)?.label || k}${c.note ? ` · ${c.note}` : ''}`).join(' · ')
  s.commit((st) => {
    newTask(st, { jobId, title: `Site check at ${j.name}: ${bad.length === 1 ? 'a problem to fix' : `${bad.length} problems to fix`}`, detail: text, type: 'Setup', owner: 'ys', for: ['owner', 'office'], state: 'now', due: 'Today', tone: 'warn', where: 'Site check', log: [{ date: NOW, who: me(), text: `Found on the site check: ${text}` }] })
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'field', title: 'Site check · problems found', detail: text } as any)
  }, 'Sent to the office', { sub: text, to: [{ who: 'ys', what: `Site check · ${j.name}` }], close: true })
}

/** one answer on the site check: yes, no (with what's wrong), N/A — or null to take the answer back */
export function setSiteCheck(jobId: string, k: string, ok: boolean | null, note?: string, na?: boolean) {
  setSiteAnswer(jobId, k, ok === null ? null : { ok, note, na })
}
/** one answer on the site check, room by room when it's looked at that way. What's wrong is on the fixes right away
 *  (the office's to get it fixed); a Yes on something that was fixed closes it — the last one closes the fixes. */
export function setSiteAnswer(jobId: string, k: string, a: { ok: boolean; note?: string; na?: boolean; rooms?: string[] } | null) {
  const before = S()
  const j = before.jobs[jobId]
  const had = wrongOf(before.stepRecs[jobId]?.heights).length
  S().commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {}).heights ||= {})
    const c = (r.checks ||= {})
    if (a === null) delete c[k]
    else c[k] = { ok: a.ok, ...(a.note ? { note: a.note } : {}), ...(a.na ? { na: true } : {}), ...(!a.ok && !a.na && a.rooms?.length ? { rooms: a.rooms } : {}), by: me(), at: NOW }
    const now = wrongOf(r).length
    const fx = ((st.stepRecs[jobId] ||= {}).fixes ||= {})
    /* the last thing wrong is fine now: the fixes are done */
    if (had && !now && !fx.done) { fx.done = NOW; fx.by = me(); fx.note = 'Fixed, and checked again on site' }
    if (now) delete fx.done
    if (a && !a.ok && !a.na) (st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'field', title: `Site check: ${siteProblem(k, c[k])}` } as any)
  })
  /* (Dec 7) everything looked at: its person finishes it with its button (finishSiteCheck) — not by itself */
  void j
}
/** (Dec 7) the site check finished (its button): done, and what's wrong comes back to whoever did it, on their Today
 *  (Fix problems), to take care of and follow up on */
export function finishSiteCheck(jobId: string) {
  const s = S()
  const j = s.jobs[jobId]
  if (!j) return
  const n = wrongOf(s.stepRecs[jobId]?.heights).length
  const site = stepsFor(s, j).find((x) => x.key === 'heights')?.owner
  const who = ((s.stepRecs[jobId]?.fixes?.owner as PersonKey) || site || me()) as PersonKey
  const whose = who === me() ? 'your' : `${PEOPLE[who]?.short || 'their'}’s`
  markStep(jobId, 'heights', n ? `Checked on site · ${n} to take care of` : 'Everything checked on site', {
    close: true,
    msg: 'Site check done',
    sub: n ? `${n === 1 ? 'One thing' : `${n} things`} to take care of. On ${whose} Today, under Fix problems.` : 'Everything’s good on site.',
  })
}
/** it's fixed (the GC put the drain in): back on the site manager's list to look at it again on site */
export function siteFixed(jobId: string, k: string) {
  const s = S()
  const c = s.stepRecs[jobId]?.heights?.checks?.[k]
  if (!c) return
  const j = s.jobs[jobId]
  const site = j ? stepsFor(s, j).find((x) => x.key === 'heights')?.owner : undefined
  s.commit((st) => {
    const x = st.stepRecs[jobId]?.heights?.checks?.[k]
    if (!x) return
    x.fixed = NOW
    x.fixedBy = me()
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'field', title: `Fixed: ${siteProblem(k, x)}`, detail: 'Back to the site manager to check on site' } as any)
  }, 'Marked fixed', { sub: 'It’s on the site manager’s list to check again on site.', to: site ? [{ who: site, what: `Check again: ${siteProblem(k, c)}` }] : undefined })
}
/** looked at again on site: it's fine now — or still not (back to be fixed) */
export function siteRecheck(jobId: string, k: string, ok: boolean, note?: string) {
  const c = S().stepRecs[jobId]?.heights?.checks?.[k]
  if (!c) return
  if (ok) return setSiteAnswer(jobId, k, { ok: true })
  setSiteAnswer(jobId, k, { ok: false, note: note || c.note, rooms: c.rooms })
}
export function reopenStep(jobId: string, key: string) {
  S().commit((st) => { const r = st.stepRecs[jobId]?.[key]; if (r) { delete r.done; delete r.by } }, 'Back on the list')
}
export function skipStep(jobId: string, key: string, na: boolean) {
  S().commit((st) => { const r = ((st.stepRecs[jobId] ||= {})[key] ||= {}); if (na) { r.na = true; delete r.no } else delete r.na }, na ? 'Not needed on this project' : 'Back on the list')
}
/** answered "No" on the checklist — something's wrong, and what. It shows red on the project and on its owner's Today
 *  until someone answers Yes (or N/A). null takes the No back. */
export function sayNo(jobId: string, key: string, note: string | null) {
  const s = S()
  const j = s.jobs[jobId]
  const def = defsFor(s, jobId).find((d) => d.key === key)
  if (!j || !def) return
  s.commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {})[key] ||= {})
    if (note === null) { delete r.no; return }
    r.no = { ...(note.trim() ? { note: note.trim() } : {}), by: me(), at: NOW }
    delete r.done
    delete r.by
    delete r.na
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'field', title: `${def.short}: no`, detail: note.trim() || undefined } as any)
  })
}
export function setStepOwner(jobId: string, key: string, owner: PersonKey) {
  const s = S()
  const t = taskForStep(s, jobId, key)
  s.commit((st) => {
    ;((st.stepRecs[jobId] ||= {})[key] ||= {}).owner = owner
    if (t) { const x = st.tasks.find((y) => y.id === t.id); if (x) x.owner = owner }
  }, `${PEOPLE[owner].name} has it now`, { to: [{ who: owner, what: defsFor(s, jobId).find((d) => d.key === key)?.short || 'Step' }] })
}
/** a note on a step — always the writer's own, like a task's */
export function noteStep(jobId: string, key: string, text: string) {
  S().commit((st) => { (((st.stepRecs[jobId] ||= {})[key] ||= {}).notes ||= []).push({ date: NOW, time: clockNow(), who: me(), text }) }, 'Note added', { undo: false })
}
/** who's watching a step — the same as on a task: ticked in its window's Watching line (the line says it — no pop-up) */
export function toggleStepFollow(jobId: string, key: string, who: PersonKey) {
  S().commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {})[key] ||= {})
    const cur = r.followers || []
    r.followers = cur.includes(who) ? cur.filter((p) => p !== who) : [...cur, who]
  }, undefined, { undo: false })
}
export function setStepDue(jobId: string, key: string, label: string) {
  const iso = isoFromLabel(label)
  S().commit((st) => { ((st.stepRecs[jobId] ||= {})[key] ||= {}).due = iso }, `Due ${labelFromIso(iso)}`)
}

/** the store ordered the tile: when is it coming. Whoever receives the tile (Who does what) has it on that day. */
export function markTileOrdered(jobId: string, when: string, o: { quiet?: boolean } = {}) {
  const s = S()
  const j = s.jobs[jobId]
  const iso = isoFromLabel(when) || addDays(TODAY, 3)
  const receiver = j ? stepsFor(s, j).find((v) => v.key === 'delivered')?.owner : undefined
  const day = labelFromIso(iso) === 'Today' ? 'today' : labelFromIso(iso)
  s.commit((st) => {
    const r = (st.stepRecs[jobId] ||= {})
    r.order = { ...(r.order || {}), done: NOW, by: me(), note: `Ordered · delivery ${labelFromIso(iso)}` }
    r.delivered = { ...(r.delivered || {}), due: iso }
    if (st.prep[jobId]) st.prep[jobId].tile = 'no'
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'material', title: 'Tile ordered by the store', detail: `Delivery ${labelFromIso(iso)}${receiver ? ` · ${PEOPLE[receiver].name} checks it in` : ''}` } as any)
  }, o.quiet ? undefined : 'Delivery date saved', o.quiet ? { undo: false } : { sub: receiver ? `It’s on ${receiver === me() ? 'your' : `${PEOPLE[receiver].short}’s`} list ${day === 'today' ? 'today' : `on ${day}`} to check it in.` : undefined, to: receiver && receiver !== me() ? [{ who: receiver, what: `Check in the tile at ${j?.name} · ${labelFromIso(iso)}` }] : undefined })
}
/** the tile came: all of it, or report what's short. All of what the paperwork has is here — and if the paperwork
 *  itself was short of what the rooms need (nobody revised it, or it came before anyone checked), that's said right
 *  away, with Order more tile ready on the Today of whoever orders the tile */
export function checkInTile(jobId: string) {
  const s = S()
  const j = s.jobs[jobId]
  const to = j ? nextUp(s, j, 'delivered') : []
  /* what's short, worked out first — so the pop-up can say it */
  const short = Object.values(s.tiles[jobId] || {}).map((t) => ({ t, q: paperQty(s, jobId, t) })).filter((x) => x.q.short > 0 && x.q.need != null).map((x) => `${x.t.tag} is ${x.q.short} ${x.q.unit} short`)
  s.commit((st) => {
    const r = ((st.stepRecs[jobId] ||= {}).delivered ||= {})
    r.done = NOW
    r.doneTime = clockNow()
    r.by = me()
    r.note = `All here · checked in ${NOW}`
    if (st.prep[jobId]) st.prep[jobId].tile = 'yes'
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'material', title: 'Tile delivered, all of it', detail: 'Counted on site' } as any)
    const def = companySteps(st).find((d) => d.key === 'order')?.owner
    const orderer = realOwner(st, (def && def !== 'matBy' && PEOPLE[def as PersonKey] ? def : 'office') as PersonKey)
    Object.values(st.tiles[jobId] || {}).forEach((t) => {
      const q = paperQty(st, jobId, t)
      if (!q.short || q.need == null) return
      if (st.tasks.some((x) => x.jobId === jobId && x.state !== 'done' && (x.action?.kind || '').startsWith(`moretile:${t.tag}:`))) return
      newTask(st, {
        jobId, title: `${t.tag} is ${q.short} ${q.unit} short of what the rooms need`, type: 'Materials', owner: orderer, for: ['office', 'owner', 'pm', 'materials'] as Role[],
        state: 'now', due: 'Today', tone: 'bad', urgent: true, where: `${t.tag} · ${t.name}`,
        detail: `The walls and floors it goes on need ${q.need} ${q.unit}, with the extra for cuts. The paperwork had ${q.have} ${q.unit}, and that’s what came.`,
        action: { label: 'Order more tile', kind: `moretile:${t.tag}:${q.short}` },
        log: [{ date: NOW, who: 'system', text: 'Checked when the tile came in' }],
      })
    })
  }, short.length ? 'Tile checked in, but some is short' : 'Tile checked in, all of it', { sub: short.length ? `${short.join(' · ')} of what the rooms need. Order more tile is on the Today of whoever orders the tile.` : 'The project shows it on site.', to: to.length ? to : undefined })
}

/* ---------------- your own steps ---------------- */
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) + '-' + Date.now().toString(36).slice(-4)
export function addJobStep(jobId: string, label: string, owner: PersonKey, after?: string, group?: string) {
  const key = slug(label)
  S().commit((st) => {
    ;(st.jobSteps[jobId] ||= []).push({ key, label, short: label.replace(/\?$/, '').split(/\s+/).slice(0, 3).join(' '), owner, after: after ? [after] : [], custom: true, ...(group ? { group } : {}) })
  }, group ? 'Question added' : 'Step added', { sub: 'Only on this project.', to: [{ who: owner, what: label }] })
}
export function removeJobStep(jobId: string, key: string) {
  S().commit((st) => { st.jobSteps[jobId] = (st.jobSteps[jobId] || []).filter((d) => d.key !== key) }, 'Step removed')
}
export function addCompanyStep(label: string, owner: PersonKey, after?: string, group?: string) {
  const key = slug(label)
  S().commit((st) => {
    saveSteps(st, [...companySteps(st), { key, label, short: label, owner, after: after ? [after] : ['rooms'], custom: true, phase: 'own', ...(group ? { group } : {}), named: true }])
  }, 'Added to every project’s checklist', { to: [{ who: owner, what: label }] })
}
/** turn a step off for every project — or back on */
export function setCompanyStepOff(key: string, off: boolean) {
  S().commit((st) => { saveSteps(st, companySteps(st).map((d) => (d.key === key ? { ...d, off: off || undefined } : d))) }, off ? 'Turned off. It’s not on any project now' : 'Back on every project')
}
export function removeCompanyStep(key: string) {
  S().commit((st) => { saveSteps(st, companySteps(st).filter((d) => d.key !== key)) }, 'Removed from the checklist')
}
export function setCompanyStepOwner(key: string, owner: PersonKey | 'matBy') {
  S().commit((st) => { saveSteps(st, companySteps(st).map((d) => (d.key === key ? { ...d, owner } : d))) }, 'Saved. Every project follows it')
}
/** move a step up (or down) in its part — Who does what. The flow moves with it: the step it passes now waits for it,
 *  and it waits for what that one waited for (Confirm the scope moved above the Design meeting: the scope is confirmed
 *  first, then the meeting). The part's order is kept as the company set it */
export function moveCompanyStep(part: string, keys: string[], key: string, dir: -1 | 1) {
  const i = keys.indexOf(key)
  const j = i + dir
  if (i < 0 || j < 0 || j >= keys.length) return
  /* x goes up, above p */
  const x = dir === -1 ? key : keys[j]
  const p = dir === -1 ? keys[j] : key
  const name = companySteps(S()).find((d) => d.key === key)
  S().commit((st) => {
    const list = companySteps(st).map((d) => ({ ...d, after: d.after ? [...d.after] : undefined }))
    const X = list.find((d) => d.key === x)
    const P = list.find((d) => d.key === p)
    if (!X || !P) return
    const pa = P.after || []
    if ((X.after || []).includes(p)) X.after = Array.from(new Set([...(X.after || []).filter((k) => k !== p), ...pa]))
    /* everything x waits for, all the way back — p waits for x only if that doesn't make a circle */
    const reach = (k: string, seen = new Set<string>()): Set<string> => { (list.find((d) => d.key === k)?.after || []).forEach((a) => { if (!seen.has(a)) { seen.add(a); reach(a, seen) } }); return seen }
    if (!reach(x).has(p)) P.after = Array.from(new Set([...pa, x]))
    X.ownAfter = true
    P.ownAfter = true
    const order = [...keys]
    order[i] = keys[j]
    order[j] = key
    st.rules.stepOrder = { ...(st.rules.stepOrder || {}), [part]: order }
    saveSteps(st, list)
  }, `${name?.short || 'The step'} moved ${dir === -1 ? 'up' : 'down'}`, { sub: 'Every project follows the new order.' })
}
/** the company's own name for a step — on the project, on Today, everywhere */
export function renameCompanyStep(key: string, name: string) {
  const n = name.trim()
  if (!n) return
  S().commit((st) => { saveSteps(st, companySteps(st).map((d) => (d.key === key ? { ...d, label: n, short: n, named: true } : d))) }, 'Renamed. Every project shows the new name')
}

/* ---------------- floors: the high and the low point, and what that means ---------------- */
/** how far off a floor can be and still take tile straight: up to ¼″ is fine; up to ¾″ wants self-leveler;
 *  more than that is the GC's to fix before we start */
export const LEVEL_OK = 0.25
export const LEVEL_PREP = 0.75
export type LevelWord = { tone: 'ok' | 'warn' | 'bad'; label: string; diff: number }
export function levelWord(r: { level?: { high: number; low: number } }): LevelWord | null {
  if (!r.level) return null
  const diff = Math.round(Math.abs(r.level.high - r.level.low) * 1000) / 1000
  if (diff <= LEVEL_OK) return { tone: 'ok', label: 'Flat. Good to tile', diff }
  if (diff <= LEVEL_PREP) return { tone: 'warn', label: `${fracIn(diff)} out · self-leveler first`, diff }
  return { tone: 'bad', label: `${fracIn(diff)} out. The GC has to fix it`, diff }
}
/** a floor that gets tile (not a shower floor — that's a mud pan, sloped on purpose) */
export const isFloor = (name: string) => /floor/i.test(name) && !/shower/i.test(name)
export type FloorRoom = { room: Room; mud: boolean; word: LevelWord | null }
/** (Dec 7) the floors still to measure as part of the site check — when one person has both (the floor levels are done
 *  on the same visit): how many. Someone else's floors, or the floors' step done: none */
export function siteFloorsLeft(s: Pick<Store, 'stepRecs' | 'rooms' | 'rules'>, j: Job): number {
  const recs = s.stepRecs[j.id] || {}
  if (recs.level?.done || recs.level?.na) return 0
  const def = (k: string) => companySteps(s).find((d) => d.key === k)?.owner
  if ((recs.level?.owner || def('level')) !== (recs.heights?.owner || def('heights'))) return 0
  return floorRooms(s.rooms[j.id] || []).filter((f) => !f.mud && !f.word).length
}
/** the rooms with a floor to measure — a floor on a mud bed levels itself, so it only needs a look */
export function floorRooms(rooms: Room[]): FloorRoom[] {
  return rooms
    .filter((r) => r.surfaces.some((x) => isFloor(x.name)))
    .map((r) => ({ room: r, mud: r.surfaces.filter((x) => isFloor(x.name)).every((x) => x.method === 'mud'), word: levelWord(r) }))
}
/** inches as a tile man says them: 0.75 → ¾″, 1.25 → 1¼″ */
export function fracIn(n: number) {
  const whole = Math.floor(n), rest = n - whole
  const f = rest >= 0.875 ? '⅞' : rest >= 0.75 ? '¾' : rest >= 0.625 ? '⅝' : rest >= 0.5 ? '½' : rest >= 0.375 ? '⅜' : rest >= 0.25 ? '¼' : rest >= 0.125 ? '⅛' : ''
  return `${whole || (f ? '' : '0')}${f}″`
}
const FRAC: Record<string, string> = { '⅛': '1/8', '¼': '1/4', '⅜': '3/8', '½': '1/2', '⅝': '5/8', '¾': '3/4', '⅞': '7/8' }
/** inches as typed on a phone: 36 3/4, 36¾, 36.75, 3/4, 1-1/4 — all the same number */
export function parseIn(text: string): number | null {
  const t = text.trim().replace(/[″"”]/g, '').replace(/[⅛¼⅜½⅝¾⅞]/g, (c) => ' ' + FRAC[c]).trim()
  const m = t.match(/^(\d+(?:\.\d+)?)?\s*(?:[- ]\s*)?(?:(\d+)\s*\/\s*(\d+))?$/)
  if (!m || (!m[1] && !m[2])) return null
  const whole = m[1] ? Number(m[1]) : 0
  const frac = m[2] && m[3] && Number(m[3]) ? Number(m[2]) / Number(m[3]) : 0
  return Math.round((whole + frac) * 1000) / 1000
}
/** write the high and low point of a room's floor; a floor that needs leveler is set on self-leveler */
export function setFloorLevel(jobId: string, room: string, high: number, low: number) {
  S().commit((st) => {
    const r = st.rooms[jobId]?.find((x) => x.name === room)
    if (!r) return
    r.level = { high, low, date: TODAY }
    const w = levelWord(r)
    if (w?.tone === 'warn') r.surfaces.filter((sf) => isFloor(sf.name)).forEach((sf) => { if (!sf.method || sf.method === 'slab') sf.method = 'slu' })
    const rec = (st.stepRecs[jobId] ||= {}).level
    if (rec?.done) { delete rec.done; delete rec.by }
    /* measured again: what's sent before is old news (still out: it goes to the office again) */
    if (rec?.sentOn) delete rec.sentOn
    /* no pop-up for each number — the row says what it means (flat, self-leveler, the GC's) right away */
  }, undefined, { undo: false })
}
/** the height the laser line is set at, off the floor at the door — the same on every floor so the numbers compare */
export const LASER_AT = 48
/** where the laser line was set on this project (and how high) — so anyone can check the numbers again */
export function setLaser(jobId: string, where: string, at?: number) {
  const s = S()
  const was = s.prep[jobId]?.laser
  const h = at ?? was?.at
  if ((was?.where || '') === where.trim() && was?.at === h) return
  s.commit((st) => {
    const p = (st.prep[jobId] ||= {})
    if (where.trim() || h) p.laser = { where: where.trim(), date: TODAY, by: me(), ...(h ? { at: h } : {}) }
    else delete p.laser
  }, undefined, { undo: false })
}
/** a floor is too far out for us: the office hears it, with the numbers, to take up with the GC */
export function sendFloorProblems(jobId: string) {
  const s = S()
  const j = s.jobs[jobId]
  const bad = floorRooms(s.rooms[jobId] || []).filter((f) => f.word?.tone === 'bad')
  if (!j || !bad.length) return
  const text = bad.map((f) => `${f.room.name}: high ${fracIn(f.room.level!.high)}, low ${fracIn(f.room.level!.low)} · ${fracIn(f.word!.diff)} out`).join(' · ')
  s.commit((st) => {
    newTask(st, { jobId, title: `${j.name}: ${bad.length === 1 ? `the ${bad[0].room.name} floor is` : `${bad.length} floors are`} too far out. The GC has to fix ${bad.length === 1 ? 'it' : 'them'}`, detail: text, type: 'Setup', owner: 'ys', for: ['owner', 'office'], state: 'now', due: 'Today', tone: 'warn', where: 'Floor levels', log: [{ date: NOW, who: me(), text: `Measured on site: ${text}` }] })
    ;(st.hist[jobId] ||= []).unshift({ date: NOW, who: me(), kind: 'field', title: 'Floor levels. A floor the GC has to fix', detail: text } as any)
    ;((st.stepRecs[jobId] ||= {}).level ||= {}).sentOn = TODAY
  }, 'Sent to the office', { sub: text, to: [{ who: 'ys', what: `Floor levels · ${j.name}` }], close: true })
}
