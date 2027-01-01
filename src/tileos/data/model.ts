/* Core types and constants for Cobblestone Tile OS (mockup data layer).
 * The same shapes map onto Supabase tables when this moves into the real app. */

export type Role = 'owner' | 'pm' | 'office' | 'takeoff' | 'estimator' | 'sales' | 'site' | 'materials' | 'accounting' | 'crew' | 'client'

export type Stage =
  | 'request' | 'estimating' | 'proposal' | 'followup'
  | 'awarded' | 'setup' | 'verification' | 'ready'
  | 'scheduled' | 'installation'
  | 'punch' | 'closeout' | 'complete'

export type Phase = 'pricing' | 'ready' | 'installing' | 'closing'

export type Tone = 'bad' | 'warn' | 'ok' | 'info' | 'neutral' | 'vio'

export const PHASES: { key: Phase; label: string; stages: Stage[]; hint: string }[] = [
  { key: 'pricing', label: 'Pricing', stages: ['request', 'estimating', 'proposal', 'followup'], hint: 'Request → Estimating → Proposal → Follow-up' },
  { key: 'ready', label: 'Getting ready', stages: ['awarded', 'setup', 'verification', 'ready'], hint: 'Awarded → Setup → Verification → Ready' },
  { key: 'installing', label: 'Installing', stages: ['scheduled', 'installation'], hint: 'Scheduled → Installation' },
  { key: 'closing', label: 'Closing out', stages: ['punch', 'closeout', 'complete'], hint: 'Punch → Closeout → Complete' },
]

/** still being priced — an estimate, not a project yet */
export const PRICING_STAGES: string[] = ['request', 'estimating', 'proposal', 'followup']
export const STAGE_LABEL: Record<Stage, string> = {
  request: 'New request', estimating: 'Estimating', proposal: 'Pending approval', followup: 'Pending approval',
  awarded: 'Won', setup: 'Setup', verification: 'Site check', ready: 'Ready to start',
  scheduled: 'Ready to start', installation: 'In progress',
  punch: 'Touch-ups', closeout: 'Completed', complete: 'Completed',
}
export const phaseOf = (s: Stage): Phase => PHASES.find((p) => p.stages.includes(s))!.key

/* ---------------- people ---------------- */
export type PersonKey =
  | 'ys' | 'office' | 'takeoff' | 'estimator' | 'materials' | 'accounting'
  | 'walter' | 'leo' | 'alex' | 'philip' | 'caesar' | 'giovanni' | 'jose'
  | 'yakov'
  | 'gcpp'
  | 'system'

export interface Person {
  key: PersonKey
  name: string
  short: string
  initials: string
  /** tailwind classes for the avatar */
  bg: string
  fg: string
  crew?: boolean
  roleLabel?: string
}

export const PEOPLE: Record<PersonKey, Person> = {
  ys: { key: 'ys', name: 'Yaakov Stein', short: 'Yaakov', initials: 'YS', bg: 'bg-[#dde5f9]', fg: 'text-[#1f42ad]', roleLabel: 'Owner · COO' },
  yakov: { key: 'yakov', name: 'Yakov', short: 'Yakov', initials: 'YK', bg: 'bg-[#d8edf5]', fg: 'text-[#0b5f80]', roleLabel: 'Site manager' },
  office: { key: 'office', name: 'Back office', short: 'Office', initials: 'BO', bg: 'bg-wash-2', fg: 'text-[#46505f]', roleLabel: 'Back office' },
  takeoff: { key: 'takeoff', name: 'Takeoff estimator', short: 'Takeoff', initials: 'TK', bg: 'bg-[#d6efea]', fg: 'text-[#0d6b61]', roleLabel: 'Takeoff estimator' },
  estimator: { key: 'estimator', name: 'Estimator', short: 'Estimator', initials: 'ES', bg: 'bg-[#e8e3f9]', fg: 'text-[#5536ad]', roleLabel: 'Estimator · office' },
  materials: { key: 'materials', name: 'Materials', short: 'Materials', initials: 'MA', bg: 'bg-[#f9e8d6]', fg: 'text-[#8c4609]', roleLabel: 'Materials' },
  accounting: { key: 'accounting', name: 'Accounting', short: 'Accounting', initials: 'AC', bg: 'bg-[#d8efe2]', fg: 'text-[#1b6a40]', roleLabel: 'Accounting' },
  gcpp: { key: 'gcpp', name: 'GC super (Park Place)', short: 'GC super', initials: 'GS', bg: 'bg-wash-2', fg: 'text-[#3e4757]', roleLabel: 'GC · Client' },
  walter: { key: 'walter', name: 'Walter', short: 'Walter', initials: 'W', bg: 'bg-[#e2efd9]', fg: 'text-[#3d6a1d]', crew: true },
  leo: { key: 'leo', name: 'Leo', short: 'Leo', initials: 'L', bg: 'bg-[#ebe4fa]', fg: 'text-[#5a3eae]', crew: true },
  alex: { key: 'alex', name: 'Alex', short: 'Alex', initials: 'A', bg: 'bg-[#d9eff0]', fg: 'text-[#11666a]', crew: true },
  philip: { key: 'philip', name: 'Philip', short: 'Philip', initials: 'P', bg: 'bg-[#fbe6d6]', fg: 'text-[#9c470d]', crew: true },
  caesar: { key: 'caesar', name: 'Caesar', short: 'Caesar', initials: 'C', bg: 'bg-[#f9e0e4]', fg: 'text-[#a12841]', crew: true },
  giovanni: { key: 'giovanni', name: 'Giovanni', short: 'Giovanni', initials: 'G', bg: 'bg-wash-2', fg: 'text-[#36507a]', crew: true },
  jose: { key: 'jose', name: 'Jose (Jersey)', short: 'Jose', initials: 'J', bg: 'bg-[#efe6da]', fg: 'text-[#74532c]', crew: true },
  system: { key: 'system', name: 'Tile OS', short: 'Tile OS', initials: 'OS', bg: 'bg-ink', fg: 'text-white' },
}
/** a person by key — or nothing, when there's nobody: an installer not picked yet ('', 'tbd'), someone not on the team */
export const personOf = (k?: string | null): Person | undefined => (k ? (PEOPLE as Record<string, Person | undefined>)[k] : undefined)
/** "Leo’s crew", or "No installer yet" */
export const crewWords = (k?: string | null) => { const p = personOf(k); return p ? `${p.short}’s crew` : 'No installer yet' }
/** who gets the game plan */
/** who changes a job: its details, who's on it, its dates. (Jan 1, 11:41, Jacob: "you gotta give to Yakov more access") the site manager too */
export const runsJobs = (r: Role) => ['owner', 'pm', 'office', 'estimator', 'site'].includes(r)
export const seesUpcoming = (r: Role) => ['owner', 'pm', 'office', 'site', 'materials'].includes(r)
export const CREWS: PersonKey[] = ['walter', 'leo', 'alex', 'philip', 'caesar', 'giovanni', 'jose']

/* soft block colors for each crew on the schedule (same family as the avatar) */
export const CREW_BLOCK: Record<string, { bg: string; bar: string; text: string }> = {
  walter: { bg: '#EEF7E9', bar: '#5B9A34', text: '#2F5716' },
  leo: { bg: '#F3EEFC', bar: '#7D57C9', text: '#4B2E8A' },
  alex: { bg: '#E8F6F6', bar: '#1A9090', text: '#0B5858' },
  philip: { bg: '#FEF2E7', bar: '#D66A16', text: '#8A3F07' },
  caesar: { bg: '#FDEDEF', bar: '#C83A52', text: '#7F1A2C' },
  giovanni: { bg: '#EBF0F7', bar: '#4A6A96', text: '#26405F' },
  jose: { bg: '#F5F1EA', bar: '#8A6D45', text: '#5A4426' },
}

export interface RoleDef {
  key: Role
  label: string
  person: PersonKey
  greetName: string
  sees: string
  nav: string[]
}

export const ROLES: RoleDef[] = [
  { key: 'owner', label: 'Admin · Owner', person: 'ys', greetName: 'Yanky', sees: 'Everything, and controls who sees what', nav: ['today', 'estimates', 'projects', 'upcoming', 'tile', 'pos', 'pay', 'money', 'items', 'clients', 'designers', 'subs', 'suppliers'] },
  { key: 'pm', label: 'Project manager', person: 'ys', greetName: 'Yanky', sees: 'Projects, readiness, changes, schedule', nav: ['today', 'estimates', 'projects', 'upcoming', 'tile', 'pos', 'items', 'clients', 'designers', 'subs', 'suppliers', 'profit'] },
  { key: 'office', label: 'Office', person: 'office', greetName: 'team', sees: 'Requests, follow-ups, project setup, documents, materials and deliveries', nav: ['today', 'estimates', 'projects', 'upcoming', 'tile', 'pos', 'items', 'clients', 'designers', 'subs', 'suppliers'] },
  { key: 'takeoff', label: 'Takeoff estimator', person: 'takeoff', greetName: 'team', sees: 'The first pass on every estimate. Quantities from the plans', nav: ['today', 'estimates', 'items'] },
  { key: 'estimator', label: 'Estimator', person: 'estimator', greetName: 'team', sees: 'Takeoffs from the plans, reviews, revisions and changes', nav: ['today', 'estimates', 'projects', 'items', 'clients', 'designers'] },
  /* (Dec 22, Jacob: "I want to give someone access, like hire someone to lead. Sales manager. I see we don't have that
     option") leads, estimates and the clients — no projects' money, no pay */
  { key: 'sales', label: 'Sales manager', person: 'office', greetName: 'team', sees: 'Leads, estimates and following up with clients', nav: ['today', 'leads', 'estimates', 'clients', 'designers'] },
  { key: 'site', label: 'Site manager', person: 'yakov', greetName: 'Yakov', sees: 'The jobs, the crews, the schedule and the people on them', nav: ['today', 'projects', 'upcoming', 'tile', 'pos', 'clients', 'designers', 'subs', 'suppliers', 'profit'] },
  { key: 'materials', label: 'Materials', person: 'materials', greetName: 'team', sees: 'Tile quantities, deliveries, our POs', nav: ['today', 'projects', 'upcoming', 'tile', 'pos', 'items', 'suppliers'] },
  { key: 'accounting', label: 'Accounting', person: 'accounting', greetName: 'team', sees: 'Billing, purchase orders and installer pay', nav: ['money', 'today', 'pos', 'pay'] },
  { key: 'client', label: 'GC · Client', person: 'gcpp', greetName: 'there', sees: 'No sign-in. A link to their own page: their projects, what needs their OK, their invoices', nav: ['portal'] },
  { key: 'crew', label: 'Crew · foreman', person: 'philip', greetName: 'Philip', sees: 'Where to work and what not to start. On his phone', nav: [] },
]
/** the login types people get: five inside, plus the installers' phones and the GC's portal.
 *  Project manager folds into Admin, Takeoff into Estimator, Materials into Office — their work follows. */
export const LOGIN_TYPES: Role[] = ['owner', 'office', 'estimator', 'sales', 'site', 'accounting', 'crew', 'client']
const MERGED: Partial<Record<Role, Role>> = { pm: 'owner', takeoff: 'estimator', materials: 'office' }
/** the login type a role's work shows up for */
export const loginOf = (r: Role): Role => MERGED[r] || r
/** team members on a login type that's been folded in move over (not Project manager — that would make them an admin) */
export function moveLogins(team: Member[]) {
  team.forEach((m) => { if (m.role === 'takeoff' || m.role === 'materials') m.role = loginOf(m.role) })
}
/** Leads: whoever sees estimates and the money, and a sales manager */
export const seesLeads = (nav: string[]) => nav.includes('leads') || (nav.includes('money') && nav.includes('estimates'))
/* (Jan 1, 11:41, Jacob: "you gotta give to Yakov more access. I see he's pretty limited… he can't add an installer") each login's
   list of pages was kept the first time the app ran: what a login gets since then is added to it, till the admin unticks one
   (rules.pagesOff: never in the list itself, which an older version of the app would put in its menu) */
const GIVEN: Partial<Record<Role, string[]>> = { site: ['pos', 'clients', 'designers', 'suppliers'] }
/** the pages a login has: the ones kept for it and the ones it was given since */
export function pagesOf(role: Role, kept?: string[], off?: Partial<Record<Role, string[]>>): string[] {
  const list = kept || ROLES.find((r) => r.key === role)?.nav || []
  const more = (GIVEN[role] || []).filter((k) => !list.includes(k) && !off?.[role]?.includes(k))
  return more.length ? [...list, ...more] : list
}
/** what each login sees — the admin changes it in Settings; this map follows the store */
export const ACCESS: Record<Role, string[]> = Object.fromEntries(ROLES.map((r) => [r.key, [...r.nav]])) as Record<Role, string[]>
export const roleDef = (r: Role) => {
  const d = ROLES.find((x) => x.key === r)!
  return { ...d, nav: ACCESS[r] || d.nav }
}
/** the pages a login can be given, in menu order */
export const ACCESS_PAGES: { key: string; label: string; group: string }[] = [
  { key: 'today', label: 'Today', group: '' },
  { key: 'projects', label: 'Projects', group: 'Work' },
  { key: 'upcoming', label: 'Schedule', group: 'Work' },
  { key: 'tile', label: 'Tile', group: 'Work' },
  { key: 'pos', label: 'Purchase orders', group: 'Work' },
  { key: 'leads', label: 'Leads', group: 'Sales' },
  { key: 'estimates', label: 'Estimates', group: 'Sales' },
  { key: 'money', label: 'Billing', group: 'Money' },
  { key: 'pay', label: 'Installer pay', group: 'Money' },
  { key: 'clients', label: 'Clients', group: 'Company' },
  { key: 'designers', label: 'Designers', group: 'Company' },
  { key: 'subs', label: 'Installers', group: 'Company' },
  { key: 'suppliers', label: 'Suppliers', group: 'Company' },
  { key: 'items', label: 'Items', group: 'Company' },
  /* (Dec 28, Jacob: "what each login sees… accounting, the commission") each report is its own tick */
  { key: 'r-profit', label: 'Profit by project', group: 'Reports' },
  { key: 'r-billed', label: 'Invoiced and paid', group: 'Reports' },
  { key: 'r-owed', label: 'Who owes us', group: 'Reports' },
  { key: 'r-winrate', label: 'Win rate', group: 'Reports' },
  { key: 'r-commissions', label: 'Commissions', group: 'Reports' },
  { key: 'r-crews', label: 'Where the crews are', group: 'Reports' },
  { key: 'r-open', label: 'Outstanding by job', group: 'Reports' },
]
const ALL_REPORTS = ACCESS_PAGES.filter((x) => x.key.startsWith('r-')).map((x) => x.key)
/** the reports a login starts with, till someone ticks one: the books see the money, whoever runs the jobs sees the crews */
const FIRST_REPORTS: Partial<Record<Role, string[]>> = { owner: ALL_REPORTS, accounting: ALL_REPORTS.filter((k) => k !== 'r-crews' && k !== 'r-open'), pm: ['r-open', 'r-crews'], office: ['r-open'], site: ['r-open', 'r-crews'] }
/* (Dec 31) Outstanding by job came after the ticks were kept: whoever has the crews' report has it too, till it's unticked ("-r-open") */
const withNew = (l: string[]) => (l.includes('r-crews') && !l.includes('r-open') && !l.includes('-r-open') ? [...l, 'r-open'] : l)
/** the reports a login sees. A custom login: the ones picked for it. The rest: what's ticked in Settings (the company rules
 *  keep it: rules.reportsFor, never the list of pages, which an older version of the app would try to put in its menu) */
export function reportsOf(role: Role, picked?: string[], own?: string[]): string[] {
  if (own?.length) return own.some((k) => k.startsWith('r-')) ? withNew(own).filter((k) => ALL_REPORTS.includes(k)) : own.includes('money') ? FIRST_REPORTS[role] || [] : []
  if (role === 'owner') return ALL_REPORTS
  return picked ? withNew(picked).filter((k) => ALL_REPORTS.includes(k)) : FIRST_REPORTS[role] || []
}
/** the people who sign in — the admin adds them, names them and picks their login */
/** another way to reach someone — a cell besides the office line, a billing email — with what it's for */
export interface Reach { kind: 'phone' | 'email'; value: string; label?: string }
export interface Member { key: PersonKey; first: string; /** (Jan 1) an installer: when he last opened his own page (lib/list.server) */ opened?: string; /** (Dec 22) a custom login: its own name ("Bookkeeper") and the pages it sees — the login type underneath decides what it may change */ title?: string; pages?: string[]; last?: string; email?: string; phone?: string; /** more phones and emails */ more?: Reach[]; role: Role; status: 'active' | 'invited' | 'off'; /** GC · Client logins: whose projects they see */ clientId?: string; /** the real app: the sign-in this person uses */ uid?: string; /** installers: what they do and where they work */ trade?: string; region?: string; /** the day the admin sent them the invite */ invited?: string }
export const TEAM0: Member[] = [
  { key: 'ys', first: 'Yaakov', last: 'Stein', role: 'owner', status: 'active' },
  { key: 'yakov', first: 'Yakov', role: 'site', status: 'active' },
  { key: 'office', first: 'Back office', role: 'office', status: 'active' },
  { key: 'takeoff', first: 'Takeoff estimator', role: 'estimator', status: 'active' },
  { key: 'estimator', first: 'Estimator', role: 'estimator', status: 'active' },
  { key: 'materials', first: 'Materials', role: 'office', status: 'active' },
  { key: 'accounting', first: 'Accounting', role: 'accounting', status: 'active' },
  { key: 'gcpp', first: 'GC super', last: '(Park Place)', role: 'client', status: 'active', clientId: 'parkplace' },
]
/** (Dec 22) a built-in login spot from the very first start that nobody ever took ("Back office", "Materials"): not a
 *  person — the real app drops it from the team (lib/cloud noSpots) and never lists it */
const SPOT_NAMES: Record<string, string> = { office: 'Back office', takeoff: 'Takeoff estimator', estimator: 'Estimator', materials: 'Materials', accounting: 'Accounting', gcpp: 'GC super' }
export const untakenSpot = (m: Pick<Member, 'key' | 'uid' | 'email' | 'first'>) => !!SPOT_NAMES[m.key] && !m.uid && !(m.email || '').trim() && (m.first || '').trim() === SPOT_NAMES[m.key]
const AV: [string, string][] = [['bg-[#dde5f9]', 'text-[#1f42ad]'], ['bg-[#d6efea]', 'text-[#0d6b61]'], ['bg-[#e8e3f9]', 'text-[#5536ad]'], ['bg-[#f9e0ee]', 'text-[#9b1f63]'], ['bg-[#f9e8d6]', 'text-[#8c4609]'], ['bg-[#d8efe2]', 'text-[#1b6a40]'], ['bg-wash-2', 'text-[#46505f]'], ['bg-[#d8edf5]', 'text-[#0b5f80]']]
/* installers added on the Installers page are team members with the installer role — they join the crews */
const BASE_CREWS = [...CREWS]
const CREW_COLORS: { bg: string; bar: string; text: string; av: [string, string] }[] = [
  { bg: '#EAF4FB', bar: '#2F7FB8', text: '#174A70', av: ['bg-[#dcecf7]', 'text-[#174a70]'] },
  { bg: '#FBF0F7', bar: '#B44B8C', text: '#6E1F50', av: ['bg-[#f7e1ef]', 'text-[#6e1f50]'] },
  { bg: '#F1F5E8', bar: '#6F8F2A', text: '#3E5212', av: ['bg-[#e6eed4]', 'text-[#3e5212]'] },
  { bg: '#FFF4E5', bar: '#C77C12', text: '#734504', av: ['bg-[#fbe9cc]', 'text-[#734504]'] },
  { bg: '#EEF0FB', bar: '#5B63C9', text: '#2F3584', av: ['bg-[#e2e4f8]', 'text-[#2f3584]'] },
]
export const crewInfo: Record<string, { trade: string; region?: string; phone?: string; email?: string; more?: Reach[] }> = {}
function applyCrews(team: Member[]) {
  /* a standing crew whose details were changed on the Installers page: his phone, email, trade and area */
  team.filter((m) => m.role === 'crew' && BASE_CREWS.includes(m.key)).forEach((m) => { crewInfo[m.key] = { trade: m.trade || 'Tile installation', region: m.region, phone: m.phone, email: m.email, more: m.more } })
  const added = team.filter((m) => m.role === 'crew' && m.status !== 'off' && !BASE_CREWS.includes(m.key))
  const keep = new Set([...BASE_CREWS, ...added.map((m) => m.key)])
  for (let i = CREWS.length - 1; i >= 0; i--) if (!keep.has(CREWS[i])) CREWS.splice(i, 1)
  added.forEach((m, i) => {
    if (!CREWS.includes(m.key)) CREWS.push(m.key)
    const c = CREW_COLORS[i % CREW_COLORS.length]
    if (!CREW_BLOCK[m.key]) CREW_BLOCK[m.key] = { bg: c.bg, bar: c.bar, text: c.text }
    crewInfo[m.key] = { trade: m.trade || 'Tile installation', region: m.region, phone: m.phone, email: m.email, more: m.more }
    const p = PEOPLE[m.key]
    if (p) { p.crew = true; p.roleLabel = 'Installer'; p.bg = c.av[0]; p.fg = c.av[1] }
  })
}
/** keep every name on screen in step with the team list */
export function applyTeam(team: Member[]) {
  applyTeamNames(team)
  applyCrews(team)
}
/** login spots named for the work, not a person — they keep their whole name */
const ROLE_NAMES = new Set(['Back office', 'Takeoff estimator', 'Estimator', 'Materials', 'Accounting', 'New person', 'Tile OS'])
function applyTeamNames(team: Member[]) {
  team.forEach((m, i) => {
    const name = [m.first, m.last].filter(Boolean).join(' ').trim() || 'New person'
    const words = name.split(' ').filter(Boolean)
    /* initials from letters only — "Manuel (helper)" is MH, not "M(" */
    const lw = name.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean)
    const initials = (lw.length > 1 ? lw[0][0] + lw[1][0] : (lw[0] || name).slice(0, 2)).toUpperCase()
    const cur = PEOPLE[m.key]
    /* a person goes by their first name ("Mordcha", even when the whole name was typed as the first); a role-type
     * login nobody has taken yet ("Back office") keeps its whole name */
    const short = m.last ? m.first : ROLE_NAMES.has(name) ? name : words[0]
    PEOPLE[m.key] = { ...(cur || { key: m.key, bg: AV[i % AV.length][0], fg: AV[i % AV.length][1] }), key: m.key, name, short, initials, roleLabel: ROLES.find((r) => r.key === m.role)?.label.split(' · ')[0] }
  })
}

/* ---------------- jobs ---------------- */
export type SwatchKey =
  | 'blueprint' | 'grigio' | 'hex' | 'toscana' | 'subway' | 'bianco' | 'pearl' | 'calacatta'
  | 'terrazzo' | 'zellige' | 'travertine' | 'herringbone' | 'cement' | 'blackhex' | 'sage' | 'slate'

export type BuildingKind = 'brownstone' | 'townhouse' | 'tower' | 'midrise' | 'house' | 'estate' | 'retail' | 'lobby' | 'walkup'

export interface Issue { tone: Tone; text: string }

export interface Job {
  id: string
  name: string
  client: string
  clientId: string
  address: string
  /** (Dec 9, 22:47) no address yet (new construction): a Google Maps link — and where it is, once known. Directions and
   *  the day's route go right to it */
  pin?: import('@/lib/mappin').Pin
  /** (Dec 10) the installer's share of the price Accounting was last told about (over the budget): told again only if it climbs higher */
  budgetSeen?: number
  stage: Stage
  status: Tone
  headline: string
  issues: Issue[]
  next: { text: string; owner: PersonKey; due?: string; dueTone?: Tone }
  pct?: number
  /** (Dec 23) its % came from its walls and floors ticked off (not typed in) */
  pctFrom?: 'rooms'
  crew?: PersonKey
  workers?: number
  pm?: PersonKey
  site?: PersonKey
  estimator?: PersonKey | null
  keyDate: { label: string; value: string; tone?: Tone }
  dates?: { start?: string; finish?: string; awarded?: string }
  swatch: SwatchKey
  building: BuildingKind
  scope?: string
  readiness?: 'ready' | 'partial' | 'not'
  contract?: number
  /** the client's PO / subcontract number, once it's in */
  clientPO?: string
  /** this job's own people — the homeowner, the designer, the super — with their phone: a client like "NJ Private
   *  Customer" is many homeowners, so each job keeps who to call */
  contacts?: JobContact[]
  /** (Dec 27) who on the contractor's side hears about this job (its updates, an answer on WhatsApp): a phone's ten digits,
   *  or an email, each. None picked yet: the job's own people */
  loop?: string[]
  /** (Dec 27) its daily updates go on to them too: as it was left the last time */
  shareOn?: boolean
  /** the designer on this job, picked on the project's details (none: the one who works with its client · "none": no
   *  designer on it) */
  designerId?: string
  /** the store this job's tile comes from — set once (the first tile PO, the paperwork, or by hand) and every tile PO
   *  and "Order more tile" goes there */
  tileStore?: string
  lostReason?: string
  /** install work, or a repair job */
  kind?: 'install' | 'repair'
  stageDates?: Record<string, string>
  /** stopped while something is missing (tile, the GC, the site) — the project shows On hold */
  hold?: { reason: string; since: string; by: PersonKey; shortage?: string; /** on hold until this day ("Nov 30") — that day it's on Today to check in */ until?: string; /** (Dec 15) put on hold by the crew list (nobody there): it stays on the crew list, and people there put it back on */ crew?: boolean }
  /** the morning crew report: who was on site, how many people, the day it was said */
  onSite?: { day: string; crew: string; workers: number; by: string; /** (Dec 4) the day it was sent and the time */ on?: string; time?: string }
  /** the crew list sent the night before for the next work day — that day's crew, until that morning's says otherwise */
  crewPlan?: { day: string; crew: string; workers: number; by: string; /** (Dec 4) the day it was sent and the time */ on?: string; time?: string }
  /** (Dec 8) the day its installer was picked (ISO) — a crew sent on the crew list after that is who's there from then on */
  crewSetOn?: string
  /** (Dec 8) who looks after its touch-ups — books the return visit, checks them — when someone picked who (their
   *  window's Who does it). Not picked: the admin books, the site manager checks */
  touchWho?: string
  /** the admin's rounds: the last day someone went by, and whether a video went out from it */
  visit?: { day: string; by: string; video?: boolean; /** (Dec 4) the time it was ticked off */ time?: string }
  /** (Dec 9) the visit's email to the job's people: the day, the time, how many it went to */
  visitSent?: { day: string; time: string; n: number }
  /** brought in (from Asana, or from its estimate) and gone through since — where it stands, the installer, the site
   *  manager, how far, the dates: the day it was brought up to date */
  caughtUp?: string
  /** (Dec 21, Jacob: "certain jobs, I don't need the estimate. I don't need anything… the address is important") this
   *  job needs only its address: nothing else is asked for it on Set up projects (no estimate, papers, prices…) */
  addressOnly?: boolean
  /** (Dec 21, 23:05, Jacob: "You gotta be able to ignore certain projects") nothing to set up on this one: off Set up
   *  projects (under Ignored there, to bring back) */
  noSetup?: boolean
  /** (Dec 29) nobody's there that day: off its updates */
  off?: { day: string; by: string }
  /** (Dec 29) where it was up to before its first update here: how far each wall and floor was. Done before, so it's on no
   *  bill and nobody's pay */
  start?: { day: string; at: Record<string, number> }
  /** billed and paid before Tile OS (from QuickBooks) — the progress bills pick up from there */
  before?: {
    billed: number; paid: number; retainage?: number; changes?: number
    /** (Dec 14) read from QuickBooks (not typed in): read again while nothing's billed from Tile OS yet */
    fromQb?: boolean
    /** (Dec 14) the homeowner's upgrades, billed on their own customer in QuickBooks — not in the contract's billed above
     *  (the contract's progress bills never take them off) */
    upgrades?: { approved: number; billed: number; paid: number }
  }
  /** (Dec 9) who pays it in QuickBooks: the contract's customer, and the homeowner's upgrades (a customer of its own,
   *  "Smith 12 Maple Place Lot 1.04") — kept when it's brought in from QuickBooks */
  qb?: { contract?: string; upgrades?: string; homeowner?: string; /** (Dec 9) its estimates in QuickBooks read into its scope (their ids) — a new one approved later is read on top */ read?: string[]; /** (Dec 25) its estimates there, approved here: its own for sure, whatever name they're under */ ids?: string[]
    /** (Dec 26) the estimate whose yes made it a project, and what it was before (a yes taken back puts it back) */ got?: { est: string; made?: boolean; was?: Partial<Job> }
    /** (Dec 26, 22:41) its PO is to make (on the list with nobody picked); the estimates whose PO was taken off the list; and
     *  what was changed on the lines before anyone was picked, by estimate */
    po?: boolean; noPo?: string[]; work?: Record<string, { off: string[]; set: Record<string, { item?: string; n?: number }>; add: { k: string; item: string; n?: number; unit?: string; itemId?: string; room?: string; note?: string }[] }> }
  /** (Dec 31) its own page (a private customer's project): who got the link, when */
  linked?: { to: string; at: string }
  /** who sold it, for this project: each salesperson, their rate (%) and what they've been paid — set from the
   *  client's salespeople the first time one of them is paid on it (until then the project goes by the client's) */
  sales?: SaleShare[]
}
/** someone to call about one job: the homeowner, the designer, the super */
export interface JobContact { name: string; role?: string; phone?: string; email?: string }
/** a salesperson's part of a project: their rate on what's invoiced, and the payments to them */
export interface SaleShare { who: string; rate: number; paid?: { amount: number; date: string; iso?: string; note?: string; by?: PersonKey }[] }
/** someone who sells for the company (they may or may not sign in) */
export interface SalesPerson { id: string; name: string; email?: string; phone?: string }

export interface Customer {
  id: string
  name: string
  kind: string
  address: string
  phone: string
  email: string
  notes: string
  contacts: { name: string; role: string; phone: string; email: string; more?: Reach[] }[]
  /** more phones and emails for the client — the office line, a cell, billing */
  more?: Reach[]
  city?: string
  zip?: string
  country?: string
  /** a card on file goes through QuickBooks Payments' secure page — we only ever keep the brand and last 4 */
  card?: { status: 'link-sent' | 'on-file'; brand?: string; last4?: string; sent?: string }
  /** the same client in QuickBooks (set the first time one of their invoices goes there) */
  qbId?: string
  /** who sells to this client, and each one's rate (%) on what's invoiced — one at the company's rate, or a split
   *  (two at 2% each). Every project of the client goes by it. */
  sales?: { who: string; rate: number }[]
  /** (Dec 28) who their invoices go to, the way one was last sent from here: to, and who's copied on their side */
  billMail?: { to: string; cc: string[] }
  /** (Dec 31) his own page (lib/client.server): what he said "not yet" to, an estimate each (its QuickBooks number), and who got the link, when */
  said?: Record<string, { why: string; at: string }>; linked?: { to: string; at: string }
}

export const fmtMoney = (n: number, opts: { cents?: boolean; compact?: boolean } = {}) => {
  if (opts.compact && Math.abs(n) >= 1000) {
    const k = n / 1000
    return '$' + (k >= 100 ? Math.round(k) : Math.round(k * 10) / 10).toLocaleString('en-US') + 'k'
  }
  return '$' + n.toLocaleString('en-US', { minimumFractionDigits: opts.cents ? 2 : 0, maximumFractionDigits: opts.cents ? 2 : 0 })
}
