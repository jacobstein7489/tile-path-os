/* Settings — the admin's room: the team and their logins, what each login sees, and the rules the system runs on. */
import { askDelete } from '@/tileos/components/ui/sure'
import * as React from 'react'
import { useNotifyState, type NotifyState } from '@/tileos/lib/notify'
import { ArrowUp, ArrowDown, Percent, Upload, ShieldCheck, Users, HardHat, Plug, CheckCircle2, Mail, MessageCircle, FolderOpen, BookOpen, UserPlus, Calculator, RotateCcw, Pencil, Check, Smartphone, LogIn, Calendar, Eye, EyeOff, ListChecks, Plus, Trash2, CornerDownRight, Layers, X, FlaskConical, ChevronRight, ChevronDown, MoreHorizontal, Send, Copy, Link2, Map as MapIcon } from 'lucide-react'
import { salesPeople, rateOf, pct } from './commissions'
import { toast } from '@/tileos/lib/pop'
import { useStore, signInAs, type Rules } from '@/tileos/store'
import { CardHeader, Button, Segmented, Chip, Avatar, Pill, Stepper as NumStepper, IconCircle, TextInput, TextArea, Field, UnderlineTabs, BAR_MAIN } from '@/tileos/components/ui/core'
import { LABOR_LINE } from './poratio'
import { DEPOSIT_WAY, type DepositWay } from './progressbill'
import { Modal, Menu, MenuItem, MenuLabel, MenuCheck, MenuSep } from '@/tileos/components/ui/overlay'
import { Page, Card, HEAD_ROW } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { ROLES, PEOPLE, CREWS, ACCESS_PAGES, LOGIN_TYPES, untakenSpot, type Role, type PersonKey } from '@/tileos/data/model'
import { MAT_RULES0, MAT_RULE_ROWS } from '@/tileos/data/takeoff'
import { picksOf, ROLE, ROLE_LABEL, type MatRole } from './takeoff'
import { poApprovers } from './flows'
import { CUSTOMERS } from '@/tileos/data/jobs'
import { addMember, updateMember, setAccess, resetAccess, removeMember } from './team'
import { companySteps, addCompanyStep, removeCompanyStep, setCompanyStepOwner, setCompanyStepOff, renameCompanyStep, moveCompanyStep, BUILT_IN, type StepDef } from './steps'
import { TRACKS, STEP_SHORT, partOrder } from './tracks'
import { insidePeople } from './steps-ui'
import { STATUS_BOOK } from './statuses'
import { companyTeam, companyAreas, surfaceOf, setCompanyTeam, addCompanyArea, removeCompanyArea, setCompanyAreaSurfaces, addCompanySurface, removeCompanySurface, TEAM_KEYS, TEAM_LABEL } from './estflow'
import type { EstTeam } from '@/tileos/data/estimates'
import { TeamSlots, SurfaceAdd } from './estnew'
import { AutomationsTab } from './automations'
import { estSteps, EST_FOLLOW, companyPeople, peopleOn, setCompanyPeople, addCompanyEstStep, renameCompanyEstStep, removeCompanyEstStep, namesOf } from './estpeople'
import { realOwner } from './steps'
import { catchUpList, allOpenList } from './catchup'
import { WHAT as STEP_WHAT } from './stepwin'
import { TestDataTab } from './testdata'
import { PracticeTab } from './practice'
import { REAL, type WaitingPerson, appUrl, lookAtSample } from '@/tileos/lib/save'
import { SearchSelect, MultiSelect } from '@/tileos/components/ui/select'
import { WhatsAppCard } from './wasetup'
import { QbConnectCard, EmailCard } from './qbui'
import { MailWordsCard } from './mailwords'
import { TODAY } from '@/tileos/lib/today'
import { BUILT } from '@/tileos/lib/version'
import { lastOpened } from '@/tileos/lib/opentime'
import { robotTime } from '@/tileos/lib/robottime'

type Tab = 'team' | 'access' | 'checklist' | 'estimates' | 'autos' | 'statuses' | 'rules' | 'numbers' | 'commission' | 'connections' | 'email' | 'bringin' | 'practice' | 'testdata' | 'startover' | 'device'
const LOGINS = ROLES.filter((r) => r.key !== 'crew' && LOGIN_TYPES.includes(r.key))
const INSIDE = LOGINS.filter((r) => r.key !== 'client')
const short = (r: Role) => ROLES.find((x) => x.key === r)!.label.split(' · ')[0]

/* one thing at a time: a plain list of the parts on the left (on a phone, across the top), the part you picked on the
 * right — its name, one line, and the part itself. The one-time tools are last, under Tools. */
type Section = 'team' | 'access' | 'checklist' | 'estimates' | 'autos' | 'rules' | 'numbers' | 'commission' | 'connections' | 'email' | 'bringin' | 'setuptool' | 'practice' | 'startover' | 'device'
const SECTION_OF: Record<Tab, Section> = { team: 'team', access: 'access', checklist: 'checklist', statuses: 'checklist', estimates: 'estimates', autos: 'autos', rules: 'rules', numbers: 'numbers', commission: 'commission', connections: 'connections', email: 'email', bringin: 'bringin', practice: 'practice', testdata: 'practice', startover: 'startover', device: 'device' }
const SECTIONS: { group: string; items: { key: Section; label: string; about: string; icon: React.ElementType }[] }[] = [
  { group: 'People', items: [
    { key: 'team', label: 'Team', about: 'Everyone signs in with their own email and sees only their part.', icon: Users },
    { key: 'access', label: 'What each login sees', about: 'The pages each type of login opens.', icon: Eye },
  ] },
  { group: 'The work', items: [
    { key: 'checklist', label: 'Who does what', about: 'Who does each step. When the step before it is done, it lands on their Today.', icon: ListChecks },
    { key: 'estimates', label: 'Rooms and surfaces', about: 'The rooms a new estimate or scope offers, and what each comes with.', icon: Layers },
    { key: 'autos', label: 'Automations', about: 'What lands on someone’s Today by itself.', icon: CornerDownRight },
  ] },
  { group: 'Company', items: [
    { key: 'rules', label: 'Company rules', about: 'Change a rule once. Every project follows it.', icon: ShieldCheck },
    { key: 'numbers', label: 'Material numbers', about: 'What each material covers. Every material list is worked out from these.', icon: Calculator },
    { key: 'commission', label: 'Commission', about: 'The rate and the salespeople. Only the owner sees this.', icon: Percent },
    { key: 'email', label: 'Email', about: 'Who each email comes from, who gets a copy, and what it says.', icon: Mail },
    { key: 'connections', label: 'QuickBooks, WhatsApp and maps', about: 'Invoices, estimates and payments go to QuickBooks by themselves. WhatsApp messages land in the Inbox. A clean map for Leads.', icon: Plug },
  ] },
  /* one company, its own real work: no practice projects, no samples, and nothing that wipes everything out */
  { group: 'Tools', items: [
    { key: 'bringin', label: 'Bring in projects', about: 'The projects from before Tile OS: bring them in from their estimates, then go through them.', icon: Upload },
    /* (Dec 25) moved here from the menu: a one-time tool, not a page for every day */
    { key: 'setuptool', label: 'Set up projects', about: 'Go through every open project once: its customer, address, where it’s up to, installer, site manager and dates.', icon: ListChecks },
    { key: 'device', label: 'This device', about: 'Notifications here, the app’s version, and how fast it opens and answers on this device.', icon: Smartphone },
  ] },
]
const SHOWN = new Set(SECTIONS.flatMap((g) => g.items.map((x) => x.key)))
/** a link to a part that isn't there any more (practice, start over) opens Team */
const sectionOf = (t?: string): Section => { const k = SECTION_OF[t as Tab]; return k && SHOWN.has(k) ? k : 'team' }

export function SettingsPage() {
  const s = useStore()
  const [tab, setTab] = React.useState<Section>(() => sectionOf(s.route.tab as string))
  /* a link to one part of Settings (Who does what, from a step's ···) opens it even when Settings is already open */
  React.useEffect(() => { if (s.route.tab) setTab(sectionOf(s.route.tab as string)) }, [s.route.tab])
  const cur = SECTIONS.flatMap((g) => g.items).find((x) => x.key === tab)!
  /* the one button each part has, next to its name */
  const action = tab === 'team' ? <Button variant="primary" className={BAR_MAIN} icon={<UserPlus className="h-4 w-4" />} onClick={() => s.open({ t: 'addperson' })}>Add a person</Button>
    : tab === 'autos' ? <Button variant="primary" className={BAR_MAIN} icon={<Plus />} onClick={() => s.open({ t: 'newauto' })}>New reminder</Button>
    : tab === 'numbers' ? <Button className={BAR_MAIN} icon={<RotateCcw className="h-4 w-4" />} onClick={() => s.commit((st) => { st.rules.mat = { ...MAT_RULES0 } }, 'Material numbers back to standard', { undo: false })}>Standard numbers</Button>
    : null
  return (
    <Page title="Settings" bare>
      <div className="grid grid-cols-[14rem_minmax(0,1fr)] items-start gap-8 max-lg:grid-cols-1 max-lg:gap-4" data-settings>
        <nav aria-label="Settings" className="sticky top-[calc(var(--app-top,0px)+var(--head,0px)+0.5rem)] flex flex-col gap-5 max-lg:top-[var(--app-top,0px)] max-lg:z-[14] max-lg:-mx-1 max-lg:flex-row max-lg:gap-1.5 max-lg:overflow-x-auto max-lg:bg-canvas max-lg:px-1 max-lg:py-2 max-lg:[scrollbar-width:none]">
          {SECTIONS.map((g) => (
            <div key={g.group} className={cn('flex flex-col max-lg:contents', g.group === 'Tools' && 'border-t border-line pt-4')}>
              <div className="px-3 pb-1.5 text-[0.8125rem] font-semibold text-muted max-lg:hidden">{g.group}</div>
              {g.items.map((it) => {
                const on = tab === it.key
                return (
                  <button key={it.key} onClick={() => setTab(it.key)} aria-current={on ? 'page' : undefined} data-section={it.key} className={cn('flex h-9 min-w-0 items-center gap-2.5 rounded-lg px-3 text-left text-[0.875rem] transition max-lg:h-8 max-lg:shrink-0 max-lg:rounded-full max-lg:border', on ? 'bg-white font-semibold text-ink shadow-card max-lg:border-brand-300 max-lg:bg-brand-50 max-lg:shadow-none' : 'font-medium text-ink-2 hover:bg-white/60 max-lg:border-line max-lg:bg-white')}>
                    <it.icon className={cn('h-4 w-4 shrink-0 max-lg:hidden', on ? 'text-brand-600' : 'text-faint')} />
                    <span className="truncate">{it.label}</span>
                  </button>
                )
              })}
            </div>
          ))}
        </nav>
        <div className="min-w-0" data-settings-section={tab}>
          <div className="mb-4 flex items-end gap-3 max-lg:mb-3 lg:sticky lg:top-[calc(var(--app-top,0px)+var(--head,0px))] lg:z-[14] lg:-mt-2 lg:bg-canvas lg:pb-3 lg:pt-2" data-settings-head>
            <div className="min-w-0 flex-1">
              <h2 className="text-[1.25rem] font-semibold leading-tight tracking-[-0.01em] text-ink">{cur.label}</h2>
              <div className="mt-1 text-[0.84375rem] leading-snug text-muted">{cur.about}</div>
            </div>
            {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
          </div>
          {tab === 'team' && <TeamTab />}
          {tab === 'access' && <AccessTab />}
          {tab === 'checklist' && <ChecklistTab />}
          {tab === 'estimates' && <EstimateDefaults />}
          {tab === 'autos' && <AutomationsTab />}
          {tab === 'rules' && <RulesTab />}
          {tab === 'numbers' && <NumbersTab />}
          {tab === 'commission' && <CommissionTab />}
          {tab === 'connections' && <div className="flex flex-col gap-4"><ConnectionsTab /><WhatsAppCard /></div>}
          {tab === 'email' && <EmailTab />}
          {tab === 'practice' && <div className="flex flex-col gap-6"><PracticeTab />{!REAL.cloud && !REAL.sampleView && <div id="settings-testdata"><TestDataTab /></div>}</div>}
          {tab === 'bringin' && <BringInTab />}
          {tab === 'setuptool' && (
            <div className="flex flex-col gap-3" data-settings-setup>
              <p className="text-[0.9375rem] leading-snug text-ink-2">Every open project, with what’s still missing on it. Tap one to fill it in, in one window.</p>
              <span><Button variant="primary" className={BAR_MAIN} icon={<ListChecks />} onClick={() => s.go({ page: 'setup' })} data-open-setup>Open Set up projects</Button></span>
            </div>
          )}
          {tab === 'startover' && <StartOverCard />}
          {tab === 'device' && <DeviceTab />}
        </div>
      </div>
    </Page>
  )
}

/** this device: the version it runs, how long the app took to open here, and the robot's speed — what used to sit at the
 *  bottom of the account menu (only the version stays there) */
const NOTIFY_WORDS: Record<NotifyState, string> = {
  on: 'On for this device', off: 'Off', homescreen: 'An iPhone gets them from the Home Screen icon', blocked: 'Turned off in this device’s settings',
  old: 'This iPhone needs iOS 16.4 or newer', unsupported: 'This browser can’t get them', preview: 'In the published app',
}
function DeviceTab() {
  const s = useStore()
  const notify = useNotifyState()
  const opened = lastOpened()
  const robot = robotTime()
  const row = 'flex min-h-[3.25rem] items-center gap-4 border-t border-line-2 px-5 py-2.5 first:border-t-0 max-sm:px-4'
  const line = (label: string, v: string, key: string) => (
    <div className={row} data-device={key}>
      <div className="w-[8.5rem] shrink-0 text-[0.875rem] font-medium text-ink max-sm:w-[6.5rem]">{label}</div>
      <div className="min-w-0 flex-1 text-[0.84375rem] leading-snug text-ink-2">{v}</div>
    </div>
  )
  return (
    <Card>
      <div className={row} data-device="notify">
        <div className="w-[8.5rem] shrink-0 text-[0.875rem] font-medium text-ink max-sm:w-[6.5rem]">Notifications</div>
        <div className="min-w-0 flex-1 text-[0.84375rem] leading-snug text-ink-2">{notify ? NOTIFY_WORDS[notify] : ''}</div>
        <Button size="sm" variant={notify === 'off' ? 'primary' : undefined} onClick={() => s.open({ t: 'notify' })} data-device-notify>{notify === 'off' ? 'Turn on' : 'Open'}</Button>
      </div>
      {line('Version', BUILT || 'This preview', 'version')}
      {line('Opening the app', opened ? opened.replace(/^Opened in /, '') : 'Not timed on this device yet', 'opened')}
      {line('The robot', robot ? robot.replace(/^Robot: /, '') : 'Not used on this device yet', 'robot')}
    </Card>
  )
}

/** the commission rate and the salespeople: two lines, each opens its window */
function CommissionTab() {
  const s = useStore()
  const people = salesPeople(s)
  const row = 'flex min-h-[3.5rem] items-center gap-4 border-t border-line-2 px-5 py-3 first:border-t-0'
  return (
    <Card>
      <div className={row} data-commission-rate>
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] font-medium text-ink">Rate</div>
          <div className="text-[0.8125rem] text-muted">Of what’s invoiced on a project. A client’s two salespeople split it.</div>
        </div>
        <span className="text-[1rem] font-semibold tnum text-ink">{pct(rateOf(s))}</span>
        <Button size="sm" onClick={() => s.open({ t: 'commrate' })}>Change</Button>
      </div>
      <div className={row} data-commission-people>
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] font-medium text-ink">Salespeople</div>
          <div className="truncate text-[0.8125rem] text-muted">{people.length ? people.map((p) => p.name).join(', ') : 'None yet'}</div>
        </div>
        <Button size="sm" onClick={() => s.open({ t: 'salespeople' })}>{people.length ? 'Open' : 'Add one'}</Button>
      </div>
    </Card>
  )
}

/** the sample projects: a whole made-up company to try everything on — nothing saved, the company's own work untouched */
function SampleCard() {
  return (
    <Card>
      <div className="flex items-start gap-4 p-5" data-sample-card>
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-wash-2 text-ink-2"><FlaskConical className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] font-semibold text-ink">Sample projects</div>
          <div className="mt-0.5 max-w-[44rem] text-[0.84375rem] leading-snug text-muted">A whole made-up company. Every kind of project and estimate, at every point · to try anything. Nothing there is saved, nothing goes out, and your own projects aren’t touched. “Back to my projects” on top brings you back.</div>
          <Button className="mt-4" variant="primary" icon={<FlaskConical />} onClick={lookAtSample}>Open the sample projects</Button>
        </div>
      </div>
    </Card>
  )
}

/* ================= the team ================= */
type Standing = { invited?: string; signedIn?: string; confirmed?: string; made?: string }
const Standings = React.createContext<Record<string, Standing> | null>(null)
const dayOf = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '')
function TeamTab() {
  const s = useStore()
  /* the real app: when each invite went out, and who has signed in since */
  const [standings, setStandings] = React.useState<Record<string, Standing> | null>(null)
  const emails = s.team.map((m) => (m.email || '').trim().toLowerCase()).filter(Boolean).join(',')
  React.useEffect(() => {
    if (!REAL.inviteStatus || !emails) return
    let live = true
    REAL.inviteStatus(emails.split(',')).then((r) => { if (live) setStandings(r) }).catch(() => { if (live) setStandings({}) })
    return () => { live = false }
  }, [emails])
  return (
    <Standings.Provider value={standings}>
    <div className="flex flex-col gap-4">
      {REAL.people && REAL.admin && <WaitingToJoin />}
      <Card pad={false}>
        <div>
          {/* (Dec 22) only people: the built-in spots nobody took ("Back office", "Materials") aren't shown — or kept */}
          {s.team.filter((m) => m.role !== 'crew' && !(REAL.cloud && untakenSpot(m))).map((m) => <MemberRow key={m.key} k={m.key} />)}
        </div>
      </Card>
      <button onClick={() => s.go({ page: 'subs' })} className="flex items-center gap-3 rounded-[0.875rem] border border-line bg-white px-5 py-3 text-left text-[0.84375rem] text-muted transition hover:border-[#d1cbc0] hover:text-ink">
        <HardHat className="h-4 w-4 shrink-0 text-faint" /><span className="min-w-0 flex-1">The installers and their crews are on their own page · <b className="font-semibold text-ink-2">Installers</b></span><ChevronRight className="h-4 w-4 shrink-0 text-faint" />
      </button>
    </div>
    </Standings.Provider>
  )
}
/** do emails from the app land at all? the admin sends one to himself (a password link he can ignore) */
function EmailCheck() {
  const [busy, setBusy] = React.useState(false)
  const [said, setSaid] = React.useState('')
  const send = async () => {
    setBusy(true); setSaid('')
    try {
      const to = await REAL.testEmail!()
      setSaid(`Sent to ${to}. A password link you can ignore. Not there in a minute? Check spam. Never comes? Emails aren’t set up yet: in Lovable, More → Cloud → Emails.`)
    } catch (e: any) { setSaid(e?.message || 'Couldn’t send it') } finally { setBusy(false) }
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[0.875rem] border border-line bg-white px-5 py-3 text-[0.84375rem] text-muted">
      <Mail className="h-4 w-4 shrink-0 text-faint" />
      <span className="min-w-0 flex-1">{said || 'Invites not landing? See if any email from the app reaches you.'}</span>
      <Button size="sm" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send a test email to me'}</Button>
    </div>
  )
}
/** people who signed up and wait for the admin — let each in with the login type that decides what they see */
function WaitingToJoin() {
  const s = useStore()
  const [list, setList] = React.useState<WaitingPerson[] | null>(null)
  const [busy, setBusy] = React.useState('')
  const [problem, setProblem] = React.useState('')
  const load = React.useCallback(() => {
    setProblem('')
    REAL.people!.waiting().then(setList).catch((e) => { setList([]); setProblem(e?.message || 'Couldn’t load the sign-ups') })
  }, [])
  React.useEffect(() => { load() }, [load])
  if (!list || (!list.length && !problem)) return null
  const letIn = async (p: WaitingPerson, role: Role) => {
    setBusy(p.uid)
    try {
      /* someone already on the team list with the same email becomes this login — or the empty spot for that job
         (the "Back office" or "Accounting" on a fresh team), so the tasks already there are theirs */
      const same = s.team.find((m) => m.uid === p.uid) || s.team.find((m) => !!m.email && m.email.toLowerCase() === p.email.toLowerCase()) || s.team.find((m) => !m.uid && !m.email && m.role === role && m.status !== 'off')
      await REAL.people!.letIn(p, role, same?.key)
      setList((xs) => (xs || []).filter((x) => x.uid !== p.uid))
      toast(`${p.name} can sign in now`, { description: `As ${short(role)}. They see what that login sees.` })
    } catch (e: any) {
      setProblem(e?.message || 'That didn’t work · try again')
    } finally {
      setBusy('')
    }
  }
  return (
    <Card pad={false} className="col-span-full border-warn-100">
      <CardHeader icon={<IconCircle tone="warn" size={34}><UserPlus className="h-4 w-4" /></IconCircle>} title={`Waiting to join · ${list.length}`} sub="They signed up and can’t see anything yet. Let each one in with the login type that decides what they see." action={<Button size="sm" variant="ghost" icon={<RotateCcw className="h-4 w-4" />} onClick={load}>Check again</Button>} />
      <div className="border-t border-line-2">
        {list.map((p) => (
          <div key={p.uid} className="flex items-center gap-3 border-b border-line-2 px-6 py-2.5 last:border-0 max-sm:flex-wrap max-sm:px-4">
            <span className="inline-flex h-[2.125rem] w-[2.125rem] shrink-0 items-center justify-center rounded-full bg-warn-50 text-[0.8125rem] font-semibold text-warn-700">{(p.name || '?').trim().charAt(0).toUpperCase()}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.875rem] font-semibold text-ink">{p.name}</span>
              <span className="block truncate text-[0.78125rem] text-muted">{p.email}{p.since ? ` · signed up ${new Date(p.since).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}</span>
            </span>
            {(() => {
              const inv = s.team.find((m) => !m.uid && m.email && m.email.toLowerCase() === p.email.toLowerCase())
              return inv ? (
                <>
                  <Button size="sm" variant="primary" icon={<Check className="h-4 w-4" />} disabled={busy === p.uid} onClick={() => void letIn(p, inv.role)}>{busy === p.uid ? 'Letting in…' : `Let in as ${short(inv.role)}`}</Button>
                  <Menu align="end" width={300} trigger={<Button size="sm" variant="ghost" aria-label="Let in as something else">Other</Button>}>
                    <MenuLabel>Login type. Decides what they see</MenuLabel>
                    {INSIDE.filter((r) => r.key !== 'owner').map((r) => <MenuItem key={r.key} hint={r.sees} onSelect={() => void letIn(p, r.key)}>{short(r.key)}</MenuItem>)}
                  </Menu>
                </>
              ) : (
                <Menu align="end" width={300} trigger={<Button size="sm" variant="primary" icon={<Check className="h-4 w-4" />} disabled={busy === p.uid}>{busy === p.uid ? 'Letting in…' : 'Let in as…'}</Button>}>
                  <MenuLabel>Login type. Decides what they see</MenuLabel>
                  {INSIDE.filter((r) => r.key !== 'owner').map((r) => <MenuItem key={r.key} hint={r.sees} onSelect={() => void letIn(p, r.key)}>{short(r.key)}</MenuItem>)}
                </Menu>
              )
            })()}
          </div>
        ))}
        {problem && <div className="px-6 py-2.5 text-[0.8125rem] font-medium text-bad-700 max-sm:px-4">{problem}</div>}
      </div>
    </Card>
  )
}
function MemberRow({ k }: { k: PersonKey }) {
  const s = useStore()
  const m = s.team.find((x) => x.key === k)!
  const standings = React.useContext(Standings)
  const st = standings?.[(m.email || '').trim().toLowerCase()]
  /* in the real app: the invite went out (the account exists) but they haven't signed in yet */
  const sentNotIn = !m.uid && !!st && !st.signedIn
  const inAt = m.uid ? st?.signedIn : undefined
  const admin = m.role === 'owner'
  const extra = (m.more || []).length + (m.phone ? 1 : 0)
  const edit = () => s.open({ t: 'member', key: k })
  return (
    <div className={cn('flex items-center gap-3 border-b border-line-2 px-6 py-2.5 last:border-0 max-sm:gap-2.5 max-sm:px-4', m.status === 'off' && 'opacity-50')} data-member={k}>
      <Avatar who={k} size={34} />
      <button onClick={edit} className="group min-w-0 flex-1 text-left">
        {/* (Dec 24, Jacob: "never cut") whole words: a long name or email goes on to a second line, never "…" */}
        <span className="flex min-w-0 items-center gap-2 text-[0.875rem] font-semibold text-ink"><span className="min-w-0 break-words">{PEOPLE[k].name}</span><Pencil className="h-3.5 w-3.5 shrink-0 text-faint opacity-0 transition group-hover:opacity-100" /></span>
        <span className="block min-w-0 break-words text-[0.78125rem] text-muted">{m.email || 'No email yet'}{extra ? ` · +${extra} ${extra === 1 ? 'phone or email' : 'phones and emails'}` : ''}{sentNotIn ? <span className="text-warn-700"> · invite went out {dayOf(st!.invited || st!.made) || m.invited} · not opened yet</span> : inAt ? ` · last signed in ${dayOf(inAt)}` : m.uid ? '' : m.invited && standings && !st ? <span className="text-warn-700"> · invited {m.invited} · no account yet, send it again</span> : ''}</span>
      </button>
      {(
        <>
          {admin ? (
            <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-brand-50 px-2.5 text-[0.8125rem] font-semibold text-brand-700"><ShieldCheck className="h-4 w-4" />Admin</span>
          ) : (
            <Menu align="end" width={300} trigger={<button className="inline-flex h-8 max-w-[9.375rem] shrink-0 items-center gap-1.5 truncate rounded-lg border border-line px-2.5 text-[0.8125rem] font-semibold text-ink-2 hover:bg-wash max-sm:max-w-[6.5rem] max-sm:px-2 max-sm:text-[0.75rem]">{m.title || short(m.role)}</button>}>
              <MenuLabel>Login type. Decides what they see</MenuLabel>
              {LOGINS.filter((r) => r.key !== 'owner').map((r) => <MenuItem key={r.key} checked={!m.title && m.role === r.key} hint={r.sees} onSelect={() => updateMember(k, { role: r.key, title: undefined, pages: undefined }, `${PEOPLE[k].name} is now ${short(r.key)}`)}>{short(r.key)}</MenuItem>)}
              {m.title && <MenuItem checked hint={`Sees: ${ACCESS_PAGES.filter((pg) => (m.pages || []).includes(pg.key)).map((pg) => pg.label).join(', ')}`}>{m.title}</MenuItem>}
            </Menu>
          )}
          {!admin && !m.uid && m.role !== 'client'
            ? <Button size="sm" variant={m.invited ? 'ghost' : undefined} icon={<Send className="h-4 w-4" />} aria-label={m.invited ? (sentNotIn ? 'Invite again' : 'Invited') : 'Invite'} onClick={() => s.open({ t: 'invite', key: k })}><span className="max-sm:hidden">{m.invited ? (sentNotIn ? 'Invite again' : 'Invited') : 'Invite'}</span></Button>
            : <span className="w-[4.75rem] text-right max-sm:hidden"><Pill tone="ok" size="sm">{m.uid ? 'Joined' : 'Active'}</Pill></span>}
          <Menu align="end" width={220} trigger={<button aria-label={`More for ${PEOPLE[k].name}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-wash-2">⋯</button>}>
            <MenuItem icon={<LogIn className="h-4 w-4" />} onSelect={() => signInAs(k)}>See what they see</MenuItem>
            {!admin && !m.uid && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={() => s.open({ t: 'invite', key: k })}>{m.invited ? 'Invite again' : 'Invite them'}</MenuItem>}
            <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={edit}>Change the details</MenuItem>
            {/* never yourself — your own login would stop working */}
            {!admin && k !== REAL.me && <MenuItem danger onSelect={() => askDelete(`Remove ${PEOPLE[k].name} from the team?`, () => removeMember(k), 'Their login stops working. Their open to-dos come to you.', 'Remove')} hint="Their login stops working">Remove from the team</MenuItem>}
          </Menu>
        </>
      )}
    </div>
  )
}

/** invite someone to sign in: their email and what they'll see, and a message with the link — sent from your own email
 *  or phone. They make their own password when they sign up; you let them in with one tap (Waiting to join). */
const APP_LINK = () => appUrl()
export function InviteModal({ k, level }: { k: PersonKey; level: number }) {
  const s = useStore()
  const m = s.team.find((x) => x.key === k)
  const [email, setEmail] = React.useState(m?.email || '')
  const [role, setRole] = React.useState<Role>(m?.role || 'office')
  const me = PEOPLE[REAL.me || 'ys']?.short || 'Yaakov'
  const msg0 = (e: string) => [`Hi ${m?.first || ''},`, '', 'You’re invited to Cobblestone Tile OS. It’s where we run our projects.', '', `1. Open ${APP_LINK()}`, `2. Sign up with this email: ${e || 'your email'}`, '3. Make your own password', '', 'I’ll let you in right away.', '', `· ${me}`].join('\n')
  const [msg, setMsg] = React.useState(() => msg0(m?.email || ''))
  const [touched, setTouched] = React.useState(false)
  const [sending, setSending] = React.useState(false)
  const [failed, setFailed] = React.useState('')
  const [sent, setSent] = React.useState<SentResult | null>(null)
  if (!m) return null
  const ok = /\S+@\S+\.\S+/.test(email)
  const mark = () => updateMember(k, { email: email.trim(), role, status: 'invited', invited: TODAY }, `${m.first} is invited`)
  /* the real app sends the email itself and says what happened; the preview hands you the message to send */
  const send = async () => {
    if (!REAL.invite || sending) return
    setSending(true); setFailed(''); setSent(null)
    try {
      const r = await REAL.invite({ email: email.trim(), name: `${m.first} ${m.last || ''}`.trim(), role })
      mark()
      setSent(r)
    } catch (e: any) { setFailed(e?.message || 'Couldn’t send it') } finally { setSending(false) }
  }
  const subject = 'You’re invited to Cobblestone Tile OS'
  const copy = async () => { try { await navigator.clipboard.writeText(msg) } catch { /* no clipboard */ } mark(); toast('Copied. Paste it in a text or an email', { description: `When ${m.first} signs up, let them in from Settings → Team.` }) }
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={`Invite ${PEOPLE[k]?.name || m.first}`}
      sub={REAL.invite ? 'They get an invite email from Cobblestone. They tap it, pick a password, and they’re in.' : 'They make their own password when they sign up. You let them in with one tap.'}
      footer={REAL.invite ? (
        <>
          {failed && <span className="text-[0.8125rem] font-medium text-bad-600">{failed}</span>}
          {sent ? <Button className="ml-auto" variant="primary" icon={<Check />} onClick={s.close}>Done</Button> : <Button className="ml-auto" variant="primary" icon={<Send />} disabled={!ok || sending} onClick={send}>{sending ? 'Sending…' : m.invited ? 'Send it again' : 'Send the invite'}</Button>}
        </>
      ) : (
        <>
          <Button variant="ghost" disabled={!ok} onClick={copy}>Copy</Button>
          {m.phone && <Button disabled={!ok} onClick={() => { mark(); window.open(`sms:${m.phone}?&body=${encodeURIComponent(msg)}`) }}>Text it</Button>}
          <Button className="ml-auto" variant="primary" icon={<Send />} disabled={!ok} onClick={() => { mark(); window.open(`mailto:${email.trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg)}`); s.close() }}>Email the invite</Button>
        </>
      )}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_13rem] gap-3 max-sm:grid-cols-1">
        <Field label="Their email. They sign up with it"><TextInput data-autofocus aria-label="Their email" value={email} onChange={(e) => { setEmail(e.target.value); if (!touched) setMsg(msg0(e.target.value.trim())) }} placeholder="name@cobblestonenj.com" className="h-10" /></Field>
        <Field label="What they’ll see">
          <Menu align="end" width={300} trigger={<button className="flex h-10 w-full items-center justify-between rounded-[0.625rem] border border-line bg-white px-3 text-[0.875rem] text-ink hover:border-[#cdc7bc]">{short(role)}<ChevronRight className="h-4 w-4 rotate-90 text-faint" /></button>}>
            <MenuLabel>Login type. Decides what they see</MenuLabel>
            {INSIDE.filter((r) => r.key !== 'owner').map((r) => <MenuItem key={r.key} checked={role === r.key} hint={r.sees} onSelect={() => setRole(r.key)}>{short(r.key)}</MenuItem>)}
          </Menu>
        </Field>
      </div>
      {!REAL.invite && <Field label="The message" className="mt-3"><TextArea rows={9} aria-label="The message" value={msg} onChange={(e) => { setMsg(e.target.value); setTouched(true) }} /></Field>}
      {sent && <SentPane r={sent} email={email.trim()} first={m.first} role={role} />}
      {REAL.invite && <InviteLinkBox email={email} name={`${m.first} ${m.last || ''}`.trim()} role={role} phone={m.phone} first={m.first} ok={ok} onGot={mark} />}
    </Modal>
  )
}

/** what happened when the invite was sent — said plainly, with what to do if it doesn't land */
type SentResult = { what: 'sent' | 'resent' | 'already'; at?: string }
const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '')
function SentPane({ r, email, first, role }: { r: SentResult; email: string; first: string; role: Role }) {
  if (r.what === 'already') return <div className="mt-4 rounded-xl border border-ok-100 bg-ok-50 px-4 py-3 text-[0.875rem] text-ink"><b className="font-semibold">{first} already signs in</b> · they’re in as {short(role)}. Nothing to send.</div>
  return (
    <div className="mt-4 rounded-xl border border-ok-100 bg-ok-50 px-4 py-3 text-[0.875rem] leading-snug text-ink">
      <div className="font-semibold">Sent{r.at ? ` at ${clock(r.at)}` : ''} to {email}</div>
      <div className="mt-1 text-ink-2">{r.what === 'resent' ? `${first} was on the team before. The old login is closed and a fresh invite went out. ` : ''}{first} gets “You’re invited to Tile OS”, taps the link, picks a password, and is in as {short(role)}. Not there in a minute? Check Spam, or text the link below.</div>
    </div>
  )
}

/** when the email doesn't land (spam, a typo, the mail service): a one-time link the admin texts them — it signs
 *  them in and asks for a password. The real app only; the admin only. */
function InviteLinkBox({ email, name, role, phone, first, ok, onGot }: { email: string; name: string; role: Role; phone?: string; first: string; ok: boolean; onGot?: () => void }) {
  const [link, setLink] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [err, setErr] = React.useState('')
  if (!REAL.inviteLink) return null
  const get = async () => {
    setBusy(true); setErr('')
    try { setLink(await REAL.inviteLink!({ email: email.trim(), name, role })); onGot?.() } catch (e: any) { setErr(e?.message || 'Couldn’t make the link') } finally { setBusy(false) }
  }
  const text = `Hi ${first}, here’s your link to Cobblestone Tile OS. Open it, pick a password, and you’re in: ${link}`
  const copy = async () => { try { await navigator.clipboard.writeText(link) } catch { /* no clipboard */ } toast('Link copied. Paste it in a text', { description: 'It works once. They open it, pick a password, and they’re in.' }) }
  return (
    <div className="mt-3 rounded-xl border border-line bg-wash px-4 py-3">
      {!link ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="text-[0.84375rem] text-ink-2">Email not landing? Text them a link instead.</span>
          <Button size="sm" icon={<Link2 />} disabled={!ok || busy} onClick={get}>{busy ? 'Making the link…' : 'Get a link to text'}</Button>
        </div>
      ) : (
        <>
          <div className="text-[0.8125rem] font-semibold text-ink">Their link. It works once, asks for a password, and replaces the one in the email</div>
          <input readOnly aria-label="Invite link" value={link} onFocus={(e) => e.target.select()} className="mt-1.5 h-9 w-full rounded-lg border border-line bg-white px-2.5 text-[0.8125rem] text-ink-2 outline-none" />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" icon={<Copy />} onClick={copy}>Copy</Button>
            {phone && <Button size="sm" icon={<Smartphone />} onClick={() => window.open(`sms:${phone}?&body=${encodeURIComponent(text)}`)}>Text it to {phone}</Button>}
          </div>
        </>
      )}
      {err && <div className="mt-2 text-[0.8125rem] font-medium text-bad-600">{err}</div>}
    </div>
  )
}

export function AddPersonModal({ level }: { level: number }) {
  const s = useStore()
  const [first, setFirst] = React.useState('')
  const [last, setLast] = React.useState('')
  const [email, setEmail] = React.useState('')
  const [phone, setPhone] = React.useState('')
  /* (Dec 22, Jacob: "maybe we should have a custom option also when it comes to logins") Custom: its own name and the
     pages it sees — it changes things the way the office does */
  const [pick, setPick] = React.useState<Role | 'custom'>('office')
  const role: Role = pick === 'custom' ? 'office' : pick
  const [title, setTitle] = React.useState('')
  const [pages, setPages] = React.useState<string[]>(['today'])
  const [client, setClient] = React.useState('')
  const ok = first.trim() && /\S+@\S+\.\S+/.test(email) && (role !== 'client' || !!client) && (pick !== 'custom' || (!!title.trim() && pages.length > 0))
  const [busy, setBusy] = React.useState(false)
  const [failed, setFailed] = React.useState('')
  /* the email is someone's on the team already — said, and nothing is added */
  const [taken, setTaken] = React.useState('')
  React.useEffect(() => setTaken(''), [email])
  const [sent, setSent] = React.useState<SentResult | null>(null)
  /* the real app emails the invite right away and says what happened; the preview just adds them to the team */
  const add = async () => {
    if (!ok || busy) return
    /* someone on the team already has this email: not a second place for them */
    const there = s.team.find((m) => (m.email || '').trim().toLowerCase() === email.trim().toLowerCase())
    if (there) { setTaken(`${PEOPLE[there.key]?.name || 'Someone'} already has this email. They’re on the team.`); return }
    setBusy(true); setFailed(''); setTaken('')
    try {
      const r = REAL.invite && role !== 'client' ? await REAL.invite({ email: email.trim(), name: `${first.trim()} ${last.trim()}`.trim(), role }) : null
      addMember({ first: first.trim(), last: last.trim() || undefined, email: email.trim(), phone: phone.trim() || undefined, role, clientId: role === 'client' ? client : undefined, ...(pick === 'custom' ? { title: title.trim(), pages } : {}), ...(r ? { invited: TODAY } : {}) })
      if (r) setSent(r); else s.close()
    } catch (e: any) { setFailed(e?.message || 'Couldn’t send it') } finally { setBusy(false) }
  }
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="Add a person"
      sub="They get an email, pick a password, and see only what their login allows."
      footer={
        <>
          {/* (a phone: the back arrow and the one button; a custom login is seen once it's added) */}
          {pick !== 'custom' && <Button variant="ghost" icon={<Eye />} className="max-sm:hidden" onClick={() => s.setRole(role)}>See what they see</Button>}
          {(taken || failed) && <span className="text-[0.8125rem] font-medium text-bad-600" data-email-taken={taken ? '' : undefined}>{taken || failed}</span>}
          {/* (Dec 25) no Cancel: the ✕ closes it, the same as every window */}
          {sent ? <Button className="ml-auto" variant="primary" icon={<Check />} onClick={s.close}>Done</Button> : <Button className="ml-auto" variant="primary" icon={<Mail />} disabled={!ok || busy} onClick={add}>{busy ? 'Sending…' : REAL.invite ? 'Send the invite' : 'Add them'}</Button>}
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
        <Field label="First name"><TextInput data-autofocus value={first} onChange={(e) => setFirst(e.target.value)} /></Field>
        <Field label="Last name"><TextInput value={last} onChange={(e) => setLast(e.target.value)} /></Field>
        <Field label="Email. They sign in with it"><TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" /></Field>
        <Field label="Phone (optional)"><TextInput value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      </div>
      {/* (Dec 22, Jacob: "add a person GC, and then you have a huge list with a million boxes to select. It makes no
          sense") one dropdown for the login type, what it sees in one line under it; a GC's company: type to find it */}
      <Field label="Login type" className="mt-5">
        <SearchSelect value={pick} onChange={(v) => setPick(v as Role | 'custom')} search={false} width={420} label="Login type"
          options={[...LOGINS.filter((r) => r.key !== 'owner').map((r) => ({ key: r.key, label: short(r.key), hint: r.sees })), { key: 'custom', label: 'Custom', hint: 'Its own name. You pick the pages it sees' }]} />
      </Field>
      {pick === 'client' && (
        <Field label="Which company" className="mt-4">
          <SearchSelect value={client} onChange={setClient} search width={420} label="Which company" placeholder="Type the company’s name" searchPlaceholder="Type the company’s name"
            options={Object.values(CUSTOMERS).map((c) => ({ key: c.id, label: c.name, group: Object.values(s.jobs).some((j) => j.client === c.name) ? 'With projects' : 'Other companies' })).sort((a, b) => (a.group === b.group ? a.label.localeCompare(b.label) : a.group === 'With projects' ? -1 : 1))} />
        </Field>
      )}
      {pick === 'custom' && (
        <>
          <Field label="Its name" className="mt-4"><TextInput value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Like: Bookkeeper, Sales assistant" data-custom-title /></Field>
          <Field label="The pages it sees" className="mt-4">
            <div className="flex flex-wrap gap-1.5" data-custom-pages>
              {ACCESS_PAGES.map((pg) => { const on = pages.includes(pg.key); return <button key={pg.key} type="button" aria-pressed={on} onClick={() => setPages((x) => (on ? x.filter((k) => k !== pg.key) : [...x, pg.key]))} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[0.84375rem] font-semibold transition', on ? 'bg-brand-600 text-white' : 'bg-pure text-ink-2 ring-1 ring-line hover:bg-wash')} data-custom-page={pg.key}>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{pg.label}</button> })}
            </div>
          </Field>
        </>
      )}
      {pick === 'client' ? (
        <div className="mt-4 rounded-xl bg-wash px-3.5 py-3 text-[0.8125rem] text-ink-2">They’ll see only their company’s projects: progress, photos, what needs their OK, their invoices and the messages. Never costs, pay or team-only notes.</div>
      ) : pick !== 'custom' && (
      <div className="mt-4 rounded-xl bg-wash px-3.5 py-3">
        <div className="text-[0.78125rem] font-semibold text-muted">They’ll see</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {ACCESS_PAGES.filter((pg) => (s.access[role] || []).includes(pg.key)).map((pg) => <span key={pg.key} className="inline-flex h-7 items-center rounded-full bg-white px-2.5 text-[0.78125rem] font-semibold text-ink-2 ring-1 ring-line">{pg.label}</span>)}
        </div>
        <div className="mt-2 text-[0.75rem] text-muted">Change it any time under What each login sees.</div>
      </div>
      )}
      {sent && <SentPane r={sent} email={email.trim()} first={first.trim()} role={role} />}
      {(failed || sent) && role !== 'client' && <InviteLinkBox email={email} name={`${first.trim()} ${last.trim()}`.trim()} role={role} phone={phone.trim() || undefined} first={first.trim()} ok={!!ok} onGot={() => { if (!sent) addMember({ first: first.trim(), last: last.trim() || undefined, email: email.trim(), phone: phone.trim() || undefined, role, invited: TODAY }); setFailed('') }} />}
    </Modal>
  )
}

/* ================= who does what: the steps every project goes through, by part ================= */
/* The same things as on a project, in the same order — Estimate, Tile paperwork, Design meeting, Site check, Installer,
 * Setting materials, Tile delivery — each with its steps in order. Every step is someone's: pick who. Rename one (the
 * new name shows everywhere), turn one off (it's off every project), or add your own under the one it belongs to. One
 * place for all of it. */
const PART_GROUP: Record<string, string> = { estimate: 'estimate', scope: 'design', tile: 'tile', site: 'site', installer: 'installer', materials: 'materials', delivery: 'delivery' }
function ChecklistTab() {
  const s = useStore()
  const steps = companySteps(s)
  const parts = [...TRACKS.map((t) => ({ key: t.key as string, label: t.label, list: steps.filter((d) => t.steps.includes(d.key) || (d.group && (PART_GROUP[t.key] === d.group || d.group === t.key))) })),
    { key: 'other', label: 'Your own', list: steps.filter((d) => !TRACKS.some((t) => t.steps.includes(d.key)) && !(d.group && Object.values(PART_GROUP).includes(d.group)) && d.key !== 'deposit') }]
    .map((p) => ({ ...p, list: [...p.list].sort((a, b) => { const o = partOrder(s, p.key, TRACKS.find((x) => x.key === p.key)?.steps || []); return (o.indexOf(a.key) + 1 || 99) - (o.indexOf(b.key) + 1 || 99) }) }))
    .filter((p) => p.key !== 'other' || p.list.length)
  /* the whole flow, top to bottom in its order: each part, each step numbered, what it means under its name, and who
     does it (tap to change). ··· moves a step up or down — the flow follows */
  return (
    <div className="flex max-w-[60rem] flex-col gap-4" data-steps-settings>
      <EstimateSteps />
      {parts.map((p) => <PartSteps key={p.key} part={p.key} label={p.label} list={p.list} all={steps} />)}
    </div>
  )
}

/* ---------------- the flow: every step, in order, on one line that runs from step to step ----------------
 * Each step says what it is, when it starts and what comes after it, and who does it — one person or more (with two,
 * it's on both their Todays and either one does it). */
function FlowRow({ n, last, name, what, starts, then, who, more, off, ...rest }: { n: number; last?: boolean; name: React.ReactNode; what?: string; starts: string; then: string; who?: React.ReactNode; more?: React.ReactNode; off?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  /* one line: its number, its name (what it is and when it starts on hover), who does it, ··· */
  return (
    <div className={cn('grid min-h-[2.875rem] grid-cols-[1.25rem_minmax(0,1fr)_auto_2rem] items-center gap-x-3 border-t border-line-2 px-4 py-2', off && 'bg-wash')} title={[`Starts ${starts}`, `Then ${then}`].join(' · ')} {...rest}>
      <span className={cn('inline-flex h-5 w-5 items-center justify-center rounded-full text-[0.6875rem] font-semibold tnum', off ? 'bg-wash text-faint' : 'bg-[#e9edf9] text-brand-700')}>{n}</span>
      <span className="min-w-0">
        <span className={cn('block break-words text-[0.875rem] font-medium leading-snug', off ? 'text-faint line-through decoration-[#cfc8bc]' : 'text-ink')}>{name}</span>
        {what && <span className="mt-0.5 block break-words text-[0.78125rem] leading-snug text-muted" data-step-what>{what}</span>}
      </span>
      <span className="min-w-0">{who}</span>
      <span className="flex justify-end">{more}</span>
    </div>
  )
}
const firstLine = (t?: string) => (t ? t.split(/(?<=[.!?])\s/)[0] : undefined)

/** who has a step — one person or more; the first one ticked leads */
function PeoplePick({ value, onChange, label }: { value: PersonKey[]; onChange: (p: PersonKey[]) => void; label: string }) {
  const s = useStore()
  const people = insidePeople(s)
  return (
    <Menu align="end" width={270} trigger={
      <button type="button" aria-label={`Who does ${label}`} className="inline-flex min-h-8 w-[13rem] min-w-0 items-center gap-2 rounded-[1rem] border border-line bg-white py-1 pl-1 pr-2.5 text-[0.8125rem] font-medium text-ink hover:border-[#cdc7bc] hover:bg-wash max-sm:w-[10.5rem]" data-people-pick={value.join(',')}>
        <span className="flex shrink-0 -space-x-1.5">{value.slice(0, 3).map((p) => <Avatar key={p} who={p} size={22} ring={value.length > 1} />)}</span>
        <span className="min-w-0 flex-1 break-words text-left leading-tight">{namesOf(value, null, value.length === 1)}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" />
      </button>
    }>
      <MenuLabel>Who does “{label}”. Tick one or more</MenuLabel>
      {people.map((p) => (
        <MenuCheck key={p} checked={value.includes(p)} onChange={(on) => { const next = on ? [...value, p] : value.filter((x) => x !== p); if (next.length) onChange(next) }}>
          <span className="flex min-w-0 items-center gap-2"><Avatar who={p} size={20} /><span className="truncate">{PEOPLE[p]?.name}</span></span>
        </MenuCheck>
      ))}
    </Menu>
  )
}

/** an estimate's steps as a flow: takeoff → office review → your own steps → final review → it goes out → follows up.
 *  Every new estimate goes to these people. Add your own step anywhere before the final review. */
function EstimateSteps() {
  const s = useStore()
  const steps = estSteps(s)
  const [adding, setAdding] = React.useState(false)
  const [name, setName] = React.useState('')
  const [after, setAfter] = React.useState('review')
  const [who, setWho] = React.useState<PersonKey[]>([])
  const [renaming, setRenaming] = React.useState<{ key: string; name: string } | null>(null)
  const all = [...steps, EST_FOLLOW]
  const add = () => { if (!name.trim()) return; addCompanyEstStep(name.trim(), after, who.length ? who : companyPeople(s, 'review')); setName(''); setWho([]); setAdding(false) }
  return (
    <div data-steps-part="estimates">
      <Card pad={false} className="overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-2.5">
          <h3 className="text-[0.96875rem] font-semibold text-ink">Estimates</h3>
          <span className="text-[0.8125rem] tnum text-faint">{all.length}</span>
          {!adding && <button onClick={() => setAdding(true)} className="ml-auto inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-add-step="estimates"><Plus className="h-3.5 w-3.5" />Add step</button>}
        </div>
        {all.map((d, i) => {
          const prev = i > 0 ? all[i - 1] : undefined
          const starts = d.key === 'takeoff' ? 'when the plans come in' : d.key === 'follow' ? 'once it’s sent to the client' : `after ${prev?.label.toLowerCase()}`
          const then = d.key === 'final' ? 'it goes to the client' : d.key === 'follow' ? 'the client answers. A yes makes it a project' : `${all[i + 1]?.label.toLowerCase()}`
          /* real people — a login spot nobody took ("Estimator") shows as whoever has that login */
          const people = peopleOn(s, null, d.key)
          const own = (s.rules.estSteps || []).find((x) => x.key === d.key)
          if (own && renaming?.key === own.key) {
            const done = () => { if (renaming.name.trim() && renaming.name.trim() !== own.label) renameCompanyEstStep(own.key, renaming.name); setRenaming(null) }
            return (
              <div key={d.key} className="flex items-center gap-3 border-b border-line-2 px-5 py-2.5 max-sm:px-4" data-est-step={d.key}>
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#e9edf9] text-[0.71875rem] font-semibold tnum text-brand-700">{i + 1}</span>
                <form className="flex min-w-0 flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); done() }}>
                  <TextInput autoFocus value={renaming.name} onChange={(e) => setRenaming({ key: own.key, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setRenaming(null) }} aria-label={`New name for ${own.label}`} className="min-w-0 flex-1" />
                  <Button type="submit" size="sm" variant="primary" icon={<Check />}>Save</Button>
                </form>
              </div>
            )
          }
          return (
            <FlowRow key={d.key} n={i + 1} last={i === all.length - 1} data-est-step={d.key}
              name={<>{d.label}{d.custom && <span className="ml-2 text-[0.71875rem] font-medium text-brand-600">yours</span>}</>}
              what={d.what} starts={starts} then={then}
              who={<PeoplePick value={people} onChange={(v) => setCompanyPeople(d.key, v)} label={d.label} />}
              more={own ? (
                <Menu align="end" width={220} trigger={<button aria-label={`More for ${d.label}`} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-wash hover:text-ink"><MoreHorizontal className="h-4 w-4" /></button>}>
                  <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => setRenaming({ key: own.key, name: own.label })}>Rename</MenuItem>
                  <MenuSep />
                  <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete(`Delete ${own.label}?`, () => removeCompanyEstStep(own.key), 'From every new estimate')}>Delete</MenuItem>
                </Menu>
              ) : undefined}
            />
          )
        })}
        {adding ? (
          <form className="flex flex-wrap items-center gap-2 border-t border-line-2 bg-wash px-5 py-3 max-sm:px-4" onSubmit={(e) => { e.preventDefault(); add() }} data-add-est-step>
            <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="What has to happen · e.g. Check the supplier’s prices" className="min-w-[14rem] flex-1" />
            <Menu align="start" width={240} trigger={<Button type="button" iconRight={<ChevronDown />}>After {steps.find((x) => x.key === after)?.label.toLowerCase() || 'office review'}</Button>}>
              <MenuLabel>It comes after</MenuLabel>
              {steps.filter((x) => x.key !== 'final').map((x) => <MenuItem key={x.key} checked={after === x.key} onSelect={() => setAfter(x.key)}>{x.label}</MenuItem>)}
            </Menu>
            <PeoplePick value={who.length ? who : companyPeople(s, 'review')} onChange={setWho} label={name || 'the new step'} />
            <Button type="submit" variant="primary" icon={<Plus />} disabled={!name.trim()}>Add</Button>
            <Button type="button" variant="ghost" onClick={() => { setAdding(false); setName('') }}>Cancel</Button>
          </form>
        ) : null}
      </Card>
    </div>
  )
}

function PartSteps({ part, label, list, all }: { part: string; label: string; list: StepDef[]; all: StepDef[] }) {
  const s = useStore()
  const [adding, setAdding] = React.useState(false)
  const [name, setName] = React.useState('')
  const [owner, setOwner] = React.useState<PersonKey>('yakov')
  const on = list.filter((d) => !d.off).length
  const add = () => { if (!name.trim()) return; const last = [...list].reverse().find((d) => !d.off) || list[list.length - 1]; addCompanyStep(name.trim(), owner, last?.key, PART_GROUP[part]); setName(''); setAdding(false) }
  return (
    <div data-steps-part={part}>
    <Card pad={false} className="overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5">
        <h3 className="text-[0.96875rem] font-semibold text-ink">{label}</h3>
        <span className="text-[0.8125rem] tnum text-faint">{on}</span>
        {part !== 'other' && !adding && <button onClick={() => setAdding(true)} className="ml-auto inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-add-step={part}><Plus className="h-3.5 w-3.5" />Add step</button>}
      </div>
      {list.map((d, i) => <StepSetting key={d.key} d={d} n={i + 1} all={all} last={i === list.length - 1} part={part} keys={list.map((x) => x.key)} />)}
      {part !== 'other' && (adding ? (
        <form className="flex flex-wrap items-center gap-2 border-t border-line-2 bg-wash px-5 py-3 max-sm:px-4" onSubmit={(e) => { e.preventDefault(); add() }} data-add-step-form={part}>
          <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="What has to happen · e.g. Drains confirmed with the plumber" className="min-w-[14rem] flex-1" />
          <OwnerPick value={owner} onChange={(p) => setOwner(p as PersonKey)} label={name || 'the new step'} />
          <Button type="submit" variant="primary" icon={<Plus />} disabled={!name.trim()}>Add</Button>
          <Button type="button" variant="ghost" onClick={() => { setAdding(false); setName('') }}>Cancel</Button>
        </form>
      ) : null)}
    </Card>
    </div>
  )
}

/** who has a step — everyone inside with a login (materials can follow the company rule) */
function OwnerPick({ value, onChange, label, matRule }: { value: PersonKey | 'matBy'; onChange: (p: PersonKey | 'matBy') => void; label: string; matRule?: boolean }) {
  const s = useStore()
  const who = value === 'matBy' ? (s.rules.matBy || 'yakov') : realOwner(s, value)
  return (
    <Menu align="end" width={260} trigger={<button type="button" aria-label={`Who does ${label}`} className="inline-flex min-h-8 w-[13rem] min-w-0 items-center gap-2 rounded-[1rem] border border-line bg-white py-1 pl-1 pr-2.5 text-[0.8125rem] font-medium text-ink hover:border-[#cdc7bc] hover:bg-wash max-sm:w-[10.5rem]"><Avatar who={who as PersonKey} size={22} /><span className="min-w-0 flex-1 break-words text-left leading-tight">{value === 'matBy' ? 'Who orders materials' : PEOPLE[who as PersonKey]?.name}</span><ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" /></button>}>
      <MenuLabel>Who has “{label}”</MenuLabel>
      {matRule && <MenuItem checked={value === 'matBy'} onSelect={() => onChange('matBy')} hint="Company rules → who orders our materials">Whoever orders materials</MenuItem>}
      {insidePeople(s).map((p) => <MenuItem key={p} icon={<Avatar who={p} size={20} />} checked={value === p} hint={PEOPLE[p].roleLabel} onSelect={() => onChange(p)}>{PEOPLE[p].name}</MenuItem>)}
    </Menu>
  )
}

/** one step in a part's flow: its number, its name (Rename changes it everywhere), what it is, when it starts and what
 *  comes after it, who has it — and ··· */
function StepSetting({ d, n, all, last, part, keys }: { d: StepDef; n: number; all: StepDef[]; last?: boolean; part: string; keys: string[] }) {
  const [editing, setEditing] = React.useState(false)
  const [name, setName] = React.useState(d.short)
  const nameOf = (x: StepDef) => (x.named ? x.short : STEP_SHORT[x.key] || x.short)
  const shown = nameOf(d)
  const low = (t: string) => t.toLowerCase().replace(/\bpo\b/g, 'PO')
  const after = (d.after || []).map((k) => all.find((x) => x.key === k)).filter(Boolean).map((x) => low(nameOf(x!)))
  const next = all.filter((x) => !x.off && (x.after || []).includes(d.key)).map((x) => low(nameOf(x)))
  const save = () => { if (name.trim() && name.trim() !== shown) renameCompanyStep(d.key, name.trim()); setEditing(false) }
  if (editing) {
    return (
      <div className="flex items-center gap-3 border-b border-line-2 px-5 py-2.5 last:border-b-0 max-sm:px-4" data-step-setting={d.key}>
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#e9edf9] text-[0.71875rem] font-semibold tnum text-brand-700">{n}</span>
        <form className="flex min-w-0 flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); save() }}>
          <TextInput autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setName(shown); setEditing(false) } }} aria-label={`New name for ${shown}`} className="min-w-0 flex-1" />
          <Button type="submit" size="sm" variant="primary" icon={<Check />}>Save</Button>
        </form>
      </div>
    )
  }
  return (
    <FlowRow n={n} last={last} off={d.off} data-step-setting={d.key} data-off={d.off || undefined}
      name={<>{shown}{d.off && <span className="ml-2 text-[0.71875rem] font-medium text-muted">off</span>}</>}
      what={d.off ? 'Not on any project. Turn it back on from ···' : firstLine(STEP_WHAT[d.key])}
      starts={after.length ? `after ${after.join(' and ')}` : 'the day it’s won'}
      then={next.length ? next.join(', ') : 'counts toward booking the crew'}
      who={!d.off ? <OwnerPick value={d.owner} onChange={(p) => setCompanyStepOwner(d.key, p)} label={shown} matRule={d.key === 'materials'} /> : undefined}
      more={
        <Menu align="end" width={240} trigger={<button aria-label={`More for ${shown}`} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-wash hover:text-ink"><MoreHorizontal className="h-4 w-4" /></button>}>
          <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => { setName(shown); setEditing(true) }}>Rename</MenuItem>
          {n > 1 && <MenuItem icon={<ArrowUp className="h-4 w-4" />} hint="It comes before the step above it" onSelect={() => moveCompanyStep(part, keys, d.key, -1)} data-step-up>Move up</MenuItem>}
          {!last && <MenuItem icon={<ArrowDown className="h-4 w-4" />} hint="It comes after the step below it" onSelect={() => moveCompanyStep(part, keys, d.key, 1)} data-step-down>Move down</MenuItem>}
          {d.off
            ? <MenuItem icon={<RotateCcw className="h-4 w-4" />} onSelect={() => setCompanyStepOff(d.key, false)}>Turn back on</MenuItem>
            : <MenuItem icon={<EyeOff className="h-4 w-4" />} hint="Not on any project. The steps after it don’t wait for it" onSelect={() => setCompanyStepOff(d.key, true)}>Turn off</MenuItem>}
          {!BUILT_IN.has(d.key) && d.custom && !STEP_SHORT[d.key] && <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete(`Delete ${d.label}?`, () => removeCompanyStep(d.key), 'From every project’s steps')}>Delete</MenuItem>}
        </Menu>
      }
    />
  )
}

/* ================= estimates: who does each step, and the areas a new estimate offers ================= */
function EstimateDefaults() {
  const s = useStore()
  const team = companyTeam(s)
  const areas = companyAreas(s)
  const own = s.rules.surfaces || []
  const [name, setName] = React.useState('')
  const [surf, setSurf] = React.useState('')
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_21.25rem] items-start gap-4 max-xl:grid-cols-1">
      <Card pad={false} className="overflow-hidden">
        <CardHeader icon={<IconCircle tone="vio" size={34}><Layers className="h-4 w-4" /></IconCircle>} title="Estimates. The areas a new one offers" sub="Tap an area on a new estimate and it comes with these surfaces. Take one off, add your own, or add a whole new area." />
        <div className="border-t border-line-2">
          {areas.map((a) => (
            <div key={a.name} className="flex items-start gap-3 border-b border-line-2 px-5 py-2 last:border-0 max-sm:flex-col max-sm:gap-1.5 max-sm:px-4">
              <span className="w-[11.25rem] shrink-0 pt-1 text-[0.84375rem] font-semibold text-ink">{a.name}{a.custom && <span className="ml-2 align-[0.0625rem] text-[0.71875rem] font-medium text-brand-600">yours</span>}</span>
              <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                {a.surfaces.map((k) => (
                  <span key={k} className="inline-flex h-7 items-center gap-1 rounded-full bg-wash-2 pl-2.5 pr-1 text-[0.78125rem] font-medium text-ink-2">
                    {surfaceOf(s, k).label}
                    <button aria-label={`Delete ${surfaceOf(s, k).label} from ${a.name}`} onClick={() => askDelete(`Delete ${surfaceOf(s, k).label}?`, () => setCompanyAreaSurfaces(a.name, a.surfaces.filter((x) => x !== k)), `From ${a.name}`)} className="inline-flex h-5 w-5 items-center justify-center rounded-full text-faint hover:bg-white hover:text-bad-600"><X className="h-3 w-3" /></button>
                  </span>
                ))}
                <SurfaceAdd have={a.surfaces} onAdd={(k) => setCompanyAreaSurfaces(a.name, [...a.surfaces, k])} />
              </span>
              <button aria-label={`Delete ${a.name}`} onClick={() => askDelete(`Delete ${a.name}?`, () => removeCompanyArea(a.name), 'From the list of rooms')} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-faint hover:bg-bad-50 hover:text-bad-600 max-sm:hidden"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
        <form className="flex gap-2 border-t border-line-2 px-5 py-3 max-sm:px-4" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; addCompanyArea(name.trim(), ['floor']); setName('') }}>
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="New area · e.g. Girls bathroom" className="max-w-[20rem]" />
          <Button type="submit" icon={<Plus />} disabled={!name.trim()}>Add area</Button>
        </form>
      </Card>
      <div className="flex flex-col gap-4">
        <Card pad={false}>
          <CardHeader title="Your own surfaces" sub="On the surface list everywhere. Priced like the closest item, or at $0 for the estimator to price." />
          <div className="flex flex-wrap gap-1.5 border-t border-line-2 px-5 py-3">
            {own.map((x) => (
              <span key={x.key} className="inline-flex h-7 items-center gap-1 rounded-full bg-wash-2 pl-2.5 pr-1 text-[0.78125rem] font-medium text-ink-2">
                {x.label}
                <button aria-label={`Delete ${x.label}`} onClick={() => askDelete(`Delete ${x.label}?`, () => removeCompanySurface(x.key), 'From your surfaces')} className="inline-flex h-5 w-5 items-center justify-center rounded-full text-faint hover:bg-white hover:text-bad-600"><X className="h-3 w-3" /></button>
              </span>
            ))}
            {!own.length && <span className="text-[0.8125rem] text-muted">None yet. The standard list covers floors, walls, niches, saddles, metals, waterproofing and more.</span>}
          </div>
          <form className="flex gap-2 border-t border-line-2 px-5 py-3" onSubmit={(e) => { e.preventDefault(); if (!surf.trim()) return; addCompanySurface(surf.trim()); setSurf('') }}>
            <TextInput value={surf} onChange={(e) => setSurf(e.target.value)} placeholder="e.g. Fireplace surround" />
            <Button type="submit" icon={<Plus />} disabled={!surf.trim()}>Add</Button>
          </form>
        </Card>
      </div>
    </div>
  )
}

/* ================= the statuses: one set of words, every page ================= */
const DOT: Record<string, string> = { blue: '#2650cf', indigo: '#444ce7', violet: '#6938ef', green: '#079455', amber: '#dc6803', red: '#d92d20', rose: '#e31b54', teal: '#0e9384', slate: '#5a6372', orange: '#e04f16', cyan: '#088ab2' }
function StatusesTab() {
  return (
    <div className="grid grid-cols-2 gap-4 max-xl:grid-cols-1">
      {STATUS_BOOK.map((b) => (
        <Card key={b.page} pad={false} className="overflow-hidden">
          <div className="px-5 py-3.5 text-[0.9375rem] font-bold text-ink">{b.page}</div>
          <div className="border-t border-line-2">
            {b.items.map((it, i) => (
              <div key={it.label} className="flex items-start gap-3 border-b border-line-2 px-5 py-2.5 last:border-0">
                <span className="mt-[0.1875rem] inline-flex h-5 min-w-5 items-center justify-center rounded-full text-[0.6875rem] font-bold text-white" style={{ background: DOT[it.color] }}>{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-[0.875rem] font-semibold text-ink">{it.label}</span>
                  <span className="block text-[0.8125rem] leading-snug text-muted">{it.means}</span>
                </span>
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  )
}

/* ================= what each login sees ================= */
function AccessTab() {
  const s = useStore()
  const cols = INSIDE
  return (
    <Card pad={false} className="overflow-hidden">
      <div className="px-6 py-4 max-sm:px-4">
        <div className="text-[1rem] font-bold text-ink">What each login sees</div>
        <div className="text-[0.84375rem] text-muted">Tick a page to give it to that login. It changes right away for everyone with that login.</div>
      </div>
      <div className="scroll-soft overflow-x-auto border-t border-line">
        <table className="w-full min-w-[53.75rem] border-collapse text-[0.84375rem]">
          <thead>
            <tr className="bg-wash">
              <th className="sticky left-0 z-[1] w-[11.875rem] bg-wash px-6 py-3 text-left text-[0.78125rem] font-semibold text-muted">Page</th>
              {cols.map((r) => {
                const n = s.team.filter((m) => m.role === r.key && m.status !== 'off').length
                return (
                  <th key={r.key} className="px-2 py-3 text-center align-bottom">
                    <span className="block text-[0.8125rem] font-bold text-ink">{short(r.key)}</span>
                    <span className="block text-[0.71875rem] font-medium text-muted">{n} {n === 1 ? 'person' : 'people'}</span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {ACCESS_PAGES.map((p, i) => (
              <React.Fragment key={p.key}>
                {p.group && p.group !== ACCESS_PAGES[i - 1]?.group && (
                  <tr><td colSpan={cols.length + 1} className="bg-white px-6 pb-1 pt-4 text-[0.75rem] font-semibold text-faint">{p.group}</td></tr>
                )}
                <tr className="border-t border-line-2">
                  <td className="sticky left-0 z-[1] bg-white px-6 py-2.5 font-medium text-ink">{p.label}</td>
                  {cols.map((r) => {
                    const on = (s.access[r.key] || []).includes(p.key)
                    const locked = r.key === 'owner'
                    return (
                      <td key={r.key} className="px-2 py-2 text-center">
                        <button
                          aria-label={`${short(r.key)} sees ${p.label}`}
                          aria-pressed={on || locked}
                          disabled={locked}
                          onClick={() => setAccess(r.key, p.key, !on)}
                          className={cn('inline-flex h-7 w-7 items-center justify-center rounded-lg border-2 transition', on || locked ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#d9d3c9] bg-white text-transparent hover:border-brand-400', locked && 'cursor-default opacity-60')}
                        >
                          <Check className="h-4 w-4" strokeWidth={3} />
                        </button>
                      </td>
                    )
                  })}
                </tr>
              </React.Fragment>
            ))}
            <tr className="border-t border-line">
              <td className="sticky left-0 bg-white px-6 py-3 text-[0.78125rem] text-muted">Back to standard</td>
              {cols.map((r) => <td key={r.key} className="px-2 py-3 text-center">{r.key !== 'owner' && <button aria-label={`${short(r.key)} back to standard`} onClick={() => resetAccess(r.key)} className="text-brand-600 hover:text-brand-700"><RotateCcw className="mx-auto h-3.5 w-3.5" /></button>}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </Card>
  )
}

/* ================= company rules ================= */
function RulesTab() {
  const s = useStore()
  const r = s.rules
  const set = (fn: (x: typeof r) => void) => s.commit((st) => fn(st.rules), 'Company rule saved', { undo: false })
  return (
    <Card pad={false}>
      <div className="flex flex-col divide-y divide-line-2">
        <Rule title="Who orders our materials" sub="Gets the calculated order when setup is done, sends it, and takes the deliveries.">
          <Segmented value={r.matBy === 'materials' ? 'office' : ((r.matBy || 'yakov') as string)} onChange={(v) => set((x) => (x.matBy = v as PersonKey))} items={[{ key: 'yakov', label: 'Site manager' }, { key: 'office', label: 'Office' }]} />
        </Rule>
        {/* (Dec 24, Jacob: "Require approval before sending an order") */}
        {(() => {
          const a = (r as { poApproval?: { on?: boolean; by?: PersonKey[] } }).poApproval
          const on = a?.on !== false
          const by = poApprovers(s)
          return (
            <Rule title="Orders need approval" sub={on ? `Before an order goes to a supplier, ${by.map((p) => PEOPLE[p]?.short || p).join(' or ')} approves it. Their own orders go right away.` : 'Orders go to the supplier the moment they’re made.'}>
              <div className="flex flex-wrap items-center gap-2" data-po-approval-rule>
                <Segmented value={on ? 'on' : 'off'} onChange={(v) => set((x) => { (x as any).poApproval = { ...((x as any).poApproval || {}), on: v === 'on' } })} items={[{ key: 'on', label: 'On' }, { key: 'off', label: 'Off' }]} />
                {on && <MultiSelect values={by} onChange={(keys) => keys.length && set((x) => { (x as any).poApproval = { ...((x as any).poApproval || {}), on: true, by: keys } })} label="Who approves" options={insidePeople(s).map((p) => ({ key: p, label: PEOPLE[p]?.name || p }))} width={300} />}
              </div>
            </Rule>
          )
        })()}
        <Rule title="Deposit not received before the start" sub="What happens when a crew is booked and the deposit isn’t in.">
          <Segmented value={r.depositRule} onChange={(v) => set((x) => (x.depositRule = v))} items={[{ key: 'warn', label: 'Warn + remind' }, { key: 'block', label: 'Block the start' }]} />
        </Rule>
        <Rule title="Default deposit" sub="Filled in at award; can be changed per project.">
          <div className="flex gap-2">{[0, 10, 20, 30].map((d) => <Chip key={d} on={r.depositPct === d} onClick={() => set((x) => (x.depositPct = d))} className="h-9 px-3">{d ? d + '%' : 'None'}</Chip>)}</div>
        </Rule>
        {/* the most an installer can cost: his PO's share of what the customer pays — the line on every PO's meter,
            and what the installer suggestions are measured against */}
        <Rule title="Installer budget" sub="The most an installer’s PO can be, out of what we charge the customer. Lower is better.">
          <span data-rule-labor><NumStepper value={r.laborPct || LABOR_LINE} onChange={(v) => set((x) => (x.laborPct = v))} min={20} max={80} suffix="%" typed /></span>
        </Rule>
        <Rule title="Retainage" sub="Held on progress bills, released at closeout.">
          <div className="flex gap-2">{[0, 5, 10].map((d) => <Chip key={d} on={r.retainage === d} onClick={() => set((x) => (x.retainage = d))} className="h-9 px-3">{d}%</Chip>)}</div>
        </Rule>
        <Rule stack title="Waste on the quantity check" sub="Added to the walls and floors’ square feet before comparing with the store’s order.">
          <div className="grid grid-cols-2 gap-x-8 gap-y-2.5 max-sm:grid-cols-1">
            {(['floors', 'walls', 'mosaic', 'large'] as const).map((k) => (
              <div key={k} className="flex items-center justify-between gap-3">
                <span className="text-[0.84375rem] capitalize text-ink-2">{k === 'large' ? 'Large format' : k}</span>
                <NumStepper value={r.waste[k]} onChange={(v) => set((x) => (x.waste[k] = v))} min={0} max={30} suffix="%" />
              </div>
            ))}
          </div>
        </Rule>
        <Rule title="Check in when something is late" sub="Set for a day and still not done this many work days later: it lands on your Today as “Check in with …”.">
          <Segmented value={String(r.checkInDays || 2) as '1' | '2' | '3'} onChange={(v) => set((x) => (x.checkInDays = Number(v)))} items={[{ key: '1', label: '1 work day' }, { key: '2', label: '2 work days' }, { key: '3', label: '3 work days' }]} />
        </Rule>
        <Rule title="On-time goal" sub="The team report marks anyone below it. On time = done by the day it was set for.">
          <div className="flex gap-2">{[70, 80, 85, 90, 95].map((d) => <Chip key={d} on={(r.onTimeGoal || 85) === d} onClick={() => set((x) => (x.onTimeGoal = d))} className="h-9 px-3">{d}%</Chip>)}</div>
        </Rule>
        <Rule title="Payment reminders" sub="Sent by themselves until an invoice is paid.">
          <NumStepper value={r.reminderDays} onChange={(v) => set((x) => (x.reminderDays = v))} min={1} max={14} suffix="days" />
        </Rule>
        <Rule title="The deposit comes off" sub={DEPOSIT_WAY[r.depositOff || 'first'].sub + '.'}>
          <Segmented value={r.depositOff || 'first'} onChange={(v) => set((x) => (x.depositOff = v as DepositWay))} items={(Object.keys(DEPOSIT_WAY) as DepositWay[]).map((k) => ({ key: k, label: DEPOSIT_WAY[k].label }))} />
        </Rule>
      </div>
    </Card>
  )
}

function NumbersTab() {
  const s = useStore()
  const r = s.rules
  /* (Dec 24, Jacob: "Laticrete 253 White and Grey… Hydro Ban XP and 9235… STRATA_MAT and DITRA") the product the
     materials are worked out in, for each kind */
  const picks = picksOf(s)
  const pickRow = (k: MatRole) => {
    const opts = s.items.filter((i) => ROLE[i.id] === k && !s.inactive.includes('item:' + i.id))
    return (
      <div key={k} className="grid grid-cols-[9.5rem_minmax(0,1fr)] items-center gap-3 border-b border-line-2 py-2.5 last:border-0 max-sm:grid-cols-1 max-sm:gap-1.5" data-mat-pick={k}>
        <div className="whitespace-nowrap text-[0.84375rem] font-medium leading-snug text-ink">{ROLE_LABEL[k]}</div>
        <SearchSelect value={picks[k]} onChange={(v) => s.commit((st) => { (st.rules as any).matPick = { ...((st.rules as any).matPick || {}), [k]: v } }, `${ROLE_LABEL[k]}: ${s.items.find((i) => i.id === v)?.name || v}`)} width={300} label={ROLE_LABEL[k]} options={opts.map((i) => ({ key: i.id, label: i.name }))} />
      </div>
    )
  }
  return (
    <Card pad={false}>
      <div className="border-b border-line-2 px-6 pb-4 pt-5 max-sm:px-4" data-mat-picks>
        <div className="mb-1 text-[0.75rem] font-semibold text-muted">The products we use</div>
        {(['thinset', 'wp', 'uncoupling'] as MatRole[]).map(pickRow)}
      </div>
      <div className="grid grid-cols-2 gap-x-10 gap-y-5 px-6 pb-6 pt-5 max-md:grid-cols-1 max-sm:px-4">
        {MAT_RULE_ROWS.map((g) => (
          <div key={g.group} className="min-w-0">
            <div className="mb-1 text-[0.75rem] font-semibold text-muted">{g.group}</div>
            {g.rows.map((row) => (
              <div key={row.key} className="flex items-center justify-between gap-3 border-b border-line-2 py-2.5 last:border-0">
                <div className="min-w-0">
                  <div className="text-[0.84375rem] font-medium leading-snug text-ink">{row.label}</div>
                  <div className="text-[0.75rem] text-muted">{row.unit}{(r.mat[row.key] ?? MAT_RULES0[row.key]) !== MAT_RULES0[row.key] ? ` · standard ${MAT_RULES0[row.key]}` : ''}</div>
                </div>
                <DecStepper value={r.mat[row.key] ?? MAT_RULES0[row.key]} step={row.step} min={row.min} max={row.max} onChange={(v) => s.commit((st) => { st.rules.mat[row.key] = v }, undefined, { undo: false })} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Card>
  )
}

function ConnectionsTab() {
  /* the real app: QuickBooks for real — connected or not, and exactly what's missing */
  if (REAL.cloud && REAL.qb) return <div className="flex flex-col gap-4" data-connections><QbConnectCard /><MapKeyCard /></div>
  return (
    <div className="flex flex-col gap-4">
    <Card pad={false} data-connections>
      <div className="flex items-center gap-3 px-5 py-4 max-sm:px-4">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-wash-2 text-ink-2"><BookOpen className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">QuickBooks Online</span><span className="block text-[0.8125rem] text-muted">Invoices, estimates and payments. It connects in the real app.</span></span>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.84375rem] font-semibold text-ok-600"><CheckCircle2 className="h-4 w-4" />Connected</span>
      </div>
    </Card>
    <MapKeyCard />
    </div>
  )
}
/** (Dec 23, Jacob: "the map… is disgusting. It's an ugly looking map") a clean map: CARTO's — free for us, with a key
 *  that comes by email. Pasted here, every map in Tile OS uses it */
function MapKeyCard() {
  const s = useStore()
  const saved = s.rules.mapKey || ''
  const [v, setV] = React.useState(saved)
  React.useEffect(() => setV(saved), [saved])
  const save = () => { const t = v.trim(); if (t === saved) return; s.commit((st) => { st.rules.mapKey = t || undefined }, t ? 'The clean map is on' : 'Back to the plain map', { undo: false }) }
  return (
    <Card pad={false} data-map-key>
      <div className="flex items-center gap-3 px-5 py-4 max-sm:px-4">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-wash-2 text-ink-2"><MapIcon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">A clean map</span><span className="block text-[0.8125rem] text-muted">{saved ? 'On. The maps in Tile OS are CARTO’s.' : 'CARTO’s map, free for us. Its key comes by email from carto.com/basemaps/apikey.'}</span></span>
        {saved && <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.84375rem] font-semibold text-ok-600"><CheckCircle2 className="h-4 w-4" />On</span>}
      </div>
      <div className="flex gap-2 border-t border-line-2 px-5 py-3 max-sm:px-4">
        <TextInput value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save() }} placeholder="Paste the key" aria-label="CARTO key" className="min-w-0 flex-1" data-map-key-input />
        <Button onClick={save} disabled={v.trim() === saved} data-map-key-save>Save</Button>
      </div>
    </Card>
  )
}

/* ================= email: who each kind of email comes from, and who's copied — one small table ================= */
const EMAIL_OK = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.trim())
function setEmailRule(patch: NonNullable<Rules['email']>, msg?: string) {
  useStore.getState().commit((st) => { st.rules.email = { ...(st.rules.email || {}), ...patch } }, msg || 'Saved')
}
type MailKind = 'estimates' | 'invoices' | 'other'
const MAIL_KINDS: { k: MailKind; title: string; sub: string; cc: 'ccEstimates' | 'ccInvoices' | 'ccOther' }[] = [
  { k: 'estimates', title: 'Estimates', sub: 'Estimates and revisions to the client', cc: 'ccEstimates' },
  { k: 'invoices', title: 'Invoices', sub: 'Invoices, progress bills, reminders', cc: 'ccInvoices' },
  { k: 'other', title: 'Everything else', sub: 'POs, tile orders, installer POs', cc: 'ccOther' },
]
/** who a kind of email comes from — replies go back there; empty, it comes from the person who sends it */
function FromCell({ k, title }: { k: MailKind; title: string }) {
  const s = useStore()
  const saved = s.rules.email?.[k] || ''
  const [v, setV] = React.useState(saved)
  React.useEffect(() => setV(saved), [saved])
  const bad = !!v.trim() && !EMAIL_OK(v)
  const save = () => { const t = v.trim(); if (t === saved || bad) return; setEmailRule({ [k]: t || undefined }, t ? `${title} come from ${t}` : k === 'estimates' ? 'Estimates go out from QuickBooks' : `${title}: back to the person who sends them`) }
  /* saved a moment after the last key, too — closing the page right after typing doesn't lose it */
  React.useEffect(() => { const t = v.trim(); if (t === saved || (t && !EMAIL_OK(t))) return; const id = setTimeout(save, 1500); return () => clearTimeout(id) }, [v])
  return (
    <span className="flex w-full flex-col gap-1">
      <TextInput value={v} onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save() }} placeholder={k === 'estimates' ? 'QuickBooks' : 'The person who sends it'} aria-label={`${title} come from`} className={cn('w-full', bad && 'border-bad-300')} data-email-from={k} />
      {bad && <span className="text-[0.75rem] font-medium text-bad-600">That isn’t an email address</span>}
    </span>
  )
}
/** who's copied on a kind of email — one box for each address (the same as a client's emails): type one, Add another
 *  for the next, × takes one off. Saved when you leave a box; one that isn't an email address says so and isn't kept */
function CcCell({ k, title, field }: { k: MailKind; title: string; field: 'ccEstimates' | 'ccInvoices' | 'ccOther' }) {
  const s = useStore()
  const saved = s.rules.email?.[field] || []
  const [list, setList] = React.useState<string[]>(saved.length ? saved : [''])
  React.useEffect(() => setList(saved.length ? saved : ['']), [saved.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps
  const clean = (l: string[]) => Array.from(new Set(l.map((x) => x.trim().toLowerCase()).filter(Boolean)))
  const bad = (x: string) => !!x.trim() && !EMAIL_OK(x.trim().toLowerCase())
  const save = (l: string[] = list) => {
    const c = clean(l)
    if (c.some((x) => !EMAIL_OK(x)) || c.join(',') === saved.join(',')) return
    setEmailRule({ [field]: c.length ? c : undefined }, c.length ? `${title}: ${c.join(', ')} copied` : `${title}: nobody copied`)
  }
  const last = list[list.length - 1] || ''
  return (
    <span className="flex w-full flex-col gap-1.5" data-email-cc={k}>
      {list.map((v, i) => (
        <span key={i} className="flex flex-col gap-1">
          <span className="flex items-center gap-1.5">
            <TextInput type="email" inputMode="email" value={v} onChange={(e) => setList(list.map((x, j) => (j === i ? e.target.value : x)))} onBlur={() => save()} onKeyDown={(e) => { if (e.key === 'Enter') save() }}
              placeholder={i === 0 ? 'name@company.com' : 'Another email'} aria-label={`Copied on ${title.toLowerCase()}${i ? ` · ${i + 1}` : ''}`} className={cn('min-w-0 flex-1', bad(v) && 'border-bad-300')} data-email-cc-box={i} />
            {/* the × keeps its place even when there's nothing to take off, so every box ends at the same edge */}
            {list.length > 1 || v.trim() ? (
              <button type="button" aria-label={`Stop copying ${v || 'this one'}`} onClick={() => { const n = list.filter((_, j) => j !== i); const next = n.length ? n : ['']; setList(next); save(next) }} className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-faint transition hover:bg-bad-50 hover:text-bad-600"><X className="h-4 w-4" /></button>
            ) : <span className="h-9 w-9 shrink-0" aria-hidden />}
          </span>
          {bad(v) && <span className="text-[0.75rem] font-medium text-bad-600">That isn’t an email address</span>}
        </span>
      ))}
      {last.trim() && !bad(last) && <button type="button" onClick={() => setList([...list, ''])} className="inline-flex h-7 items-center gap-1.5 self-start text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-email-cc-add><Plus className="h-3.5 w-3.5" />Add another</button>}
    </span>
  )
}
/* one table, the same lines as every list: the column names on top, a light line between the rows, no lines between
 * the columns. On a phone each kind stacks: its name, then "Comes from", then "Copy (Cc)", each with its small label. */
const MAIL_COLS = 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_minmax(0,1.1fr)] items-start gap-x-6 max-md:grid-cols-1 max-md:gap-y-2.5'
function EmailTab() {
  const s = useStore()
  const every = s.rules.email?.cc || []
  const small = 'text-[0.75rem] font-medium text-faint md:hidden'
  return (
    <div className="flex flex-col gap-4" data-email-settings>
      <EmailCard compact />
      <Card pad={false} className="overflow-hidden">
        <div className={cn(HEAD_ROW, MAIL_COLS, 'items-center px-5 max-md:hidden')}>
          <span>Email</span>
          <span>Comes from</span>
          <span>Copy (Cc)</span>
        </div>
        {MAIL_KINDS.map((m, i) => (
          <div key={m.k} className={cn(MAIL_COLS, 'px-5 py-3 max-sm:px-4 max-md:py-4', i > 0 && 'border-t border-line-2')} data-email-kind={m.k}>
            <span className="min-w-0">
              <span className="block text-[0.875rem] font-semibold text-ink">{m.title}</span>
              <span className="block break-words text-[0.78125rem] text-muted">{m.sub}</span>
            </span>
            <span className="flex min-w-0 flex-col gap-1"><span className={small}>Comes from</span><FromCell k={m.k} title={m.title} /></span>
            <span className="flex min-w-0 flex-col gap-1"><span className={small}>Copy (Cc)</span><CcCell k={m.k} title={m.title} field={m.cc} /></span>
          </div>
        ))}
        {every.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-line-2 px-5 py-2.5 text-[0.8125rem] text-muted max-sm:px-4" data-email-every>
            Copied on every email:
            {every.map((e) => (
              <span key={e} className="inline-flex h-7 items-center gap-1 rounded-full bg-wash-2 pl-2.5 pr-1 font-medium text-ink-2" data-cc={e}>
                {e}
                <button aria-label={`Stop copying ${e}`} onClick={() => setEmailRule({ cc: every.filter((x) => x !== e) }, `${e} isn’t copied any more`)} className="inline-flex h-5 w-5 items-center justify-center rounded-full text-faint hover:bg-white hover:text-bad-600"><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
        )}
      </Card>
      <p className="px-1 text-[0.8125rem] leading-snug text-muted" data-invite-mail>
        Empty: it comes from whoever sends it. Replies go back to the address it comes from, and that address gets its own copy.
      </p>
      <MailWordsCard />
    </div>
  )
}

function Rule({ title, sub, children, stack }: { title: string; sub: string; children: React.ReactNode; stack?: boolean }) {
  if (stack)
    return (
      <div className="px-6 py-4 max-sm:px-4">
        <div className="text-[0.90625rem] font-semibold text-ink">{title}</div>
        <div className="text-[0.8125rem] text-muted">{sub}</div>
        <div className="mt-3">{children}</div>
      </div>
    )
  return (
    <div className="flex items-center justify-between gap-6 px-6 py-4 max-md:flex-col max-md:items-start max-md:gap-3 max-sm:px-4">
      <div className="min-w-0">
        <div className="text-[0.90625rem] font-semibold text-ink">{title}</div>
        <div className="text-[0.8125rem] text-muted">{sub}</div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

function DecStepper({ value, step, min, max, onChange }: { value: number; step: number; min: number; max: number; onChange: (n: number) => void }) {
  const r = (n: number) => Math.round(n * 100) / 100
  return (
    <div className="inline-flex h-9 shrink-0 items-center rounded-lg border border-line bg-white">
      <button aria-label="Less" className="h-full w-9 rounded-l-lg text-[1rem] text-ink-2 hover:bg-wash disabled:opacity-40" disabled={value <= min} onClick={() => onChange(Math.max(min, r(value - step)))}>−</button>
      <span className="min-w-[3rem] text-center text-[0.875rem] font-semibold tnum text-ink">{r(value)}</span>
      <button aria-label="More" className="h-full w-9 rounded-r-lg text-[1rem] text-ink-2 hover:bg-wash disabled:opacity-40" disabled={value >= max} onClick={() => onChange(Math.min(max, r(value + step)))}>+</button>
    </div>
  )
}

/** bringing in the projects that were going before Tile OS, and going through them — one-time work, kept here rather
 *  than on Projects every day */
function BringInTab() {
  const s = useStore()
  const waiting = catchUpList(s).length
  const open = allOpenList(s).length
  const row = (icon: React.ReactNode, title: string, sub: string, button: React.ReactNode, data: string) => (
    <Card>
      <div className="flex items-start gap-4 p-5 max-sm:flex-wrap" data-bring={data}>
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-wash-2 text-ink-2 [&_svg]:h-5 [&_svg]:w-5">{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] font-semibold text-ink">{title}</div>
          <div className="mt-0.5 text-[0.84375rem] leading-snug text-muted">{sub}</div>
        </div>
        <span className="shrink-0 max-sm:w-full max-sm:[&>*]:w-full">{button}</span>
      </div>
    </Card>
  )
  return (
    <div className="flex flex-col gap-4">
      {row(<Upload />, 'Bring in projects', 'The ones already going. From their estimates, a stack at once. Each comes in with its rooms; you set the rest when you go through them.',
        <Button variant="primary" icon={<Upload />} onClick={() => s.open({ t: 'bringin' })} data-open-bringin>Bring in projects</Button>, 'bringin')}
      {row(<ListChecks />, 'Go through projects', waiting ? `${waiting} ${waiting === 1 ? 'project came' : 'projects came'} in without where ${waiting === 1 ? 'it’s' : 'they’re'} up to. One at a time: the client, where it stands, what’s done already, who’s on it.` : `Every open project (${open}), one at a time: the client, where it stands, what’s done already, who’s on it. The ones nobody went through come first.`,
        /* every open project — the ones nobody went through yet on top */
        <Button variant={waiting ? 'primary' : undefined} icon={<ListChecks />} onClick={() => s.open({ t: 'catchup', all: true })} data-open-goall>Go through projects</Button>, 'goall')}
    </div>
  )
}

/** the real app: see the whole app full of sample projects — every page with something on it — then come back */
/** the real app, the admin: everything out, to start the company's data over (the team, items and settings stay) */
function StartOverCard() {
  const s = useStore()
  const n = Object.keys(s.jobs).length + s.estimates.length + Object.keys(s.clients).length
  const admin = REAL.cloud ? !!REAL.admin : s.role === 'owner'
  if (!admin) return <Card><div className="p-5 text-[0.875rem] text-muted">Only the admin can start over.</div></Card>
  return (
    <Card>
      <div className="flex items-start gap-4 p-5">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-wash-2 text-ink-2"><Trash2 className="h-5 w-5" /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] font-semibold text-ink">Start over</div>
          <div className="mt-0.5 text-[0.84375rem] leading-snug text-muted">Delete every project, estimate, client and task · {n ? `${n} in all right now` : 'nothing here yet'}. Your team, logins, items, checklists and settings stay. One project, estimate or client at a time: open it and use its ··· menu.</div>
          <Button className="mt-4" variant="danger" icon={<Trash2 />} disabled={!n} onClick={() => s.open({ t: 'delete', kind: 'all' })}>Start over…</Button>
        </div>
      </div>
    </Card>
  )
}

