import * as React from 'react'
import markUrl from '@/tileos/assets/mark.svg'
import * as Dialog from '@radix-ui/react-dialog'
import { Command } from 'cmdk'

import { RotateCw, Inbox, MessageCircle, CircleCheck, Building2, Building, Boxes, CalendarDays, Workflow, Settings, Bell, Plus, Search, ChevronsUpDown, Table2, PackageCheck, PenTool, Truck, Ellipsis, Smartphone, Repeat, FileText, Package, HardHat, Receipt, ArrowRight, CornerDownLeft, CalendarCheck, ChevronDown, ContactRound, LayoutList, HandCoins, ListTodo, Sparkles, Wrench, MessageCircleQuestion, ArrowLeftRight, PackageX, CalendarPlus, ClipboardList, Wallet, X, LogOut, ListChecks, PackageSearch, ChevronLeft } from 'lucide-react'
import { REAL, awayFromMe, backToMe, leaveSample } from '@/tileos/lib/save'
import { BUILT } from '@/tileos/lib/version'
import { updateReady, watchUpdateReady, updateNow, freshStart } from '@/tileos/lib/device'
import { toast } from '@/tileos/lib/pop'
import { useNotifyState } from '@/tileos/lib/notify'
import { notifyHint } from '@/tileos/features/notify'
import { Helper } from '@/tileos/features/helper'
import { AskIcon } from '@/tileos/features/askbutton'
import { useStore, meOf, type Page, homeOf } from '@/tileos/store'
import { backFromProject, backToOverview } from '@/tileos/features/job/back'
import { todayCount } from '@/tileos/features/mytasks'
import { payOpen } from '@/tileos/features/pay'
import { inboxUnread } from '@/tileos/features/inbox'
import { billsToMake, billingOn } from '@/tileos/features/progressbill'
import { cn } from '@/tileos/lib/utils'
import { TOPBAR_MAX } from '@/tileos/components/ui/page'
import { Avatar, Kbd, Button, Count } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuSep, MenuLabel, Pop } from '@/tileos/components/ui/overlay'
import { Eraser, Users, Gauge, Undo2, Percent, UserPen, BellRing, ChartColumn, MapPinned } from 'lucide-react'
import { reportOn } from '@/tileos/features/teamreport'
import { setupOn, setupLeft } from '@/tileos/features/setup'
import { Swatch } from '@/tileos/components/ui/swatch'
import { roleDef, PEOPLE, STAGE_LABEL, PRICING_STAGES, fmtMoney } from '@/tileos/data/model'
import { CUSTOMERS } from '@/tileos/data/jobs'

/* Plain word matching (every word you type must appear) — no fuzzy letter-skipping, so results never look random. */
const paletteFilter = (value: string, search: string) => {
  const v = value.toLowerCase()
  const words = search.toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 1
  if (!words.every((w) => v.includes(w))) return 0
  return v.startsWith(words[0]) ? 1 : v.includes(' ' + words[0]) ? 0.9 : 0.7
}

export function Logo({ size = 34, dark }: { size?: number; /** on the dark green (the side menu, a phone's top bar): the stone in paper white */ dark?: boolean }) {
  /* Cobblestone's stone */
  return <img src={markUrl} width={size} height={size} alt="" aria-hidden style={{ width: size, height: size, objectFit: 'contain', filter: dark ? 'brightness(0) invert(0.95) sepia(0.08)' : undefined }} />
}

/** + New: one window of colored tiles — start something, or log something that happened */
export function NewMenu({ trigger }: { trigger: React.ReactElement; align?: 'start' | 'end' }) {
  const open = useStore((s) => s.open)
  return React.cloneElement(trigger as React.ReactElement<{ onClick?: () => void }>, { onClick: () => open({ t: 'new' }) })
}

export const NAV: Record<string, { label: string; icon: React.ElementType; /** (Dec 10) its name in a phone's bar on top, when the whole one doesn't fit there */ phone?: string }> = {
  today: { label: 'Today', icon: CalendarCheck },
  setup: { label: 'Set up projects', icon: ListChecks },
  tasks: { label: 'Today', icon: CalendarCheck },
  inbox: { label: 'Inbox', icon: MessageCircle },
  projects: { label: 'Projects', icon: Building2 },
  upcoming: { label: 'Schedule', icon: CalendarDays },
  /* (Dec 9) what we're waiting for, on every job */
  tile: { label: 'Tile', icon: PackageSearch },
  schedule: { label: 'Schedule', icon: CalendarDays },
  estimates: { label: 'Estimates', icon: FileText },
  pos: { label: 'Purchase orders', icon: PackageCheck, phone: 'POs' },
  pay: { label: 'Installer pay', icon: HandCoins },
  money: { label: 'Billing', icon: Receipt },
  commissions: { label: 'Commissions', icon: Percent },
  /* (Dec 15, Jacob: "the modules were splitting things up not properly") Leads (the map) with Estimates and
     Commissions, under Sales; Profit (what each project made, billed and paid, who owes us) under Money */
  leads: { label: 'Leads', icon: MapPinned },
  /* (Dec 24, Jacob: "why profit? call it reports… team reports should go in there") one page, its reports in it */
  profit: { label: 'Reports', icon: ChartColumn },
  reports: { label: 'Reports', icon: ChartColumn },
  items: { label: 'Items', icon: Boxes },
  directory: { label: 'Clients', icon: ContactRound },
  clients: { label: 'Clients', icon: Building },
  designers: { label: 'Designers', icon: PenTool },
  subs: { label: 'Installers', icon: HardHat },
  suppliers: { label: 'Suppliers', icon: Truck },
  team: { label: 'Team report', icon: Gauge },
  /* clients, designers, installers and suppliers: one entry — its page has the four on top */
  contacts: { label: 'Contacts', icon: ContactRound },
}
/** what a role sees in the menu, in menu order */
export function navKeys(nav: string[]) {
  /* the inbox comes with Today — every login that has a Today has an inbox */
  /* (Dec 15) whoever has Billing has Profit beside it, and Leads and Commissions beside Estimates (no Estimates: with
     Profit) */
  const money = nav.includes('money')
  const est = nav.includes('estimates')
  /* (Dec 24) Commissions and the team report are reports now: in Reports, not menu entries of their own */
  return nav.filter((k) => k !== 'directory').flatMap((k) => (k === 'today' ? ['today', 'inbox']
    : k === 'estimates' ? (money ? ['estimates', 'leads'] : ['estimates'])
    : k === 'money' ? ['money', 'profit']
    : [k]))
}
/* the menu, short: the day on top, then the work, the money, the people — a thin line between them, no names over
   them (the words say it). The four lists of people outside the company are one entry, Contacts */
/* (Dec 24, Jacob: "the sidebar, all in the order, what should be first, what should be next") by how often it's used:
   the day, the work, the sales, the money — then the reports, the items and the people we work with */
/* (Dec 25, the audit) four groups, each with its small gray name: the work, the sales (a lead becomes an estimate), the
   money, the company — its people, its items and its reports (Reports isn't only money: where the crews are, who's on
   time). Set up projects is a one-time tool: under Settings → Tools */
const GROUPS: { label: string; keys: string[] }[] = [
  { label: '', keys: ['today', 'inbox'] },
  { label: 'Work', keys: ['projects', 'upcoming', 'tile', 'pos'] },
  { label: 'Sales', keys: ['leads', 'estimates'] },
  { label: 'Money', keys: ['money', 'pay'] },
  { label: 'Company', keys: ['contacts', 'items', 'profit'] },
]
/** the four lists behind Contacts, in their order */
export const CONTACT_PAGES = ['clients', 'designers', 'subs', 'suppliers']
/** the menu's entries for what a login may see: the four lists as one (Contacts), where it has any */
export const menuKeys = (keys: string[]) => { const out = keys.filter((k) => !CONTACT_PAGES.includes(k)); return keys.some((k) => CONTACT_PAGES.includes(k)) ? [...out, 'contacts'] : out }
/** where an entry goes: Contacts → the first of its lists this login has */
export const menuPage = (k: string, keys: string[]) => (k === 'contacts' ? CONTACT_PAGES.find((x) => keys.includes(x)) || 'clients' : k)
/** what a login has in the menu — and the team report for the admin, on his own view */
function useNav(): string[] {
  const role = useStore((s) => s.role)
  const report = useStore((s) => reportOn(s))
  /* for now: Set up projects, for the admin, while any open project isn't set up */
  const setup = useStore((s) => setupOn(s))
  /* (Dec 22) a custom login (its own name and pages, Settings → Team): the pages picked for it */
  const own = useStore((s) => (REAL.me ? s.team.find((m) => m.key === REAL.me)?.pages : undefined))
  const nav0 = own?.length ? own : roleDef(role).nav
  const nav = setup ? ['setup', ...nav0] : nav0
  /* (Dec 24) the team report is in Reports: whoever has it and not Billing still gets Reports for it */
  return report && !nav.includes('money') && !nav.includes('profit') ? [...nav, 'profit'] : nav
}
export const activeNav = (page: string) => (page === 'job' ? 'projects' : page === 'tasks' ? 'today' : page === 'directory' || CONTACT_PAGES.includes(page) ? 'contacts' : page === 'schedule' ? 'upcoming' : page)

function useBadges() {
  const s = useStore()
  const role = s.role
  /* the same number Today shows under "To do today" — due today or late */
  const todayN = todayCount(s, role)
  const moneyTodo = s.money.filter((m) => m.state === 'todo').length + (role === 'accounting' && billingOn(s) ? billsToMake(s).length : 0)
  const payOpenN = ['owner', 'accounting'].includes(role) ? payOpen(s).length : 0
  const inboxN = inboxUnread(s)
  const setupN = role === 'owner' || role === 'pm' ? setupLeft(s) : 0
  return (k: string) => (k === 'today' ? todayN : k === 'inbox' ? inboxN : k === 'money' && role === 'accounting' ? moneyTodo : k === 'pay' ? payOpenN : k === 'setup' ? setupN : 0)
}

/** the number on the app's icon (an installed app on a phone or a desktop): what's new in the inbox plus what's due today */
export function AppBadge() {
  const badge = useBadges()
  const n = badge('inbox') + badge('today')
  React.useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    try { if (n > 0) void nav.setAppBadge?.(n); else void nav.clearAppBadge?.() } catch { /* not supported */ }
  }, [n])
  return null
}

export function Sidebar() {
  const role = useStore((s) => s.role)
  const route = useStore((s) => s.route)
  const go = useStore((s) => s.go)
  const keys0 = navKeys(useNav())
  const keysFor = menuKeys(keys0)
  const badge = useBadges()
  const active = activeNav(route.page)

  /* (Dec 23, v19) on the stone, beside the page: ink words; the one you're on a white tile with its mark in cobalt;
     what's under the pointer lifts a little toward white. (Dec 8) Tried in Cobblestone green: the light menu stays */
  const Item = ({ k, label, icon: Icon, n }: { k: string; label: string; icon: React.ElementType; n?: number }) => {
    const on = active === k
    return (
      <button
        onClick={() => go({ page: menuPage(k, keys0) as Page })}
        aria-current={on ? 'page' : undefined}
        data-menu-item={k}
        className={cn(
          /* easy to read and to hit: a bit bigger than the page's small print (a short screen keeps them snug) */
          'group flex h-9 w-full shrink-0 items-center gap-2.5 rounded-[0.5rem] px-2.5 text-[0.9375rem] transition-colors [@media(max-height:47.5rem)]:h-8 [@media(max-height:47.5rem)]:text-[0.875rem]',
          /* (Dec 25) the Mac's own sidebar: the one you're on a soft gray pill, its icon blue */
          on ? 'bg-black/[0.07] font-semibold text-ink' : 'font-medium text-ink-2 hover:bg-black/[0.04] hover:text-ink',
        )}
      >
                <Icon className={cn('h-[1.125rem] w-[1.125rem] shrink-0', on ? 'text-brand-600' : 'text-muted group-hover:text-ink-2')} strokeWidth={1.9} />
        <span className="flex-1 truncate text-left">{label}</span>
        {/* how many: what's due today in a small blue pill, what's new in the inbox in red; the rest a plain number */}
        {!!n && (k === 'inbox' || k === 'today'
          ? <span className={cn('inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-bold tnum leading-none text-white', 'bg-brand-600')} data-menu-count>{n}</span>
          : <span className={cn('text-[0.78125rem] font-semibold tnum', on ? 'text-ink' : 'text-muted')}>{n}</span>)}
      </button>
    )
  }

  const setPalette = useStore((s) => s.setPalette)
  useStore((s) => s.team)
  const me = meOf(role)
  return (
    /* (Dec 23, v19) the menu on the stone, no line of its own; on top + New and the search (there's no bar over the page
       any more — the page starts at the top), at the bottom the helper and you */
    <aside className="fixed inset-y-0 left-0 z-30 flex w-[var(--menu-w)] flex-col border-r border-line bg-side max-lg:hidden" data-side-menu>
      <button onClick={() => go(homeOf(role))} className="flex shrink-0 items-center gap-2.5 px-4 pb-3.5 pt-4 text-left">
        <Logo size={28} />
        <span className="min-w-0 leading-[1.1]">
          <span className="font-display block truncate text-[1rem] font-bold tracking-[-0.01em] text-ink">Cobblestone</span>
          <span className="mt-0.5 block truncate text-[0.75rem] font-medium text-muted">Tile OS</span>
        </span>
      </button>
      <div className="flex shrink-0 flex-col gap-2 px-3">
        <NewMenu
          trigger={
            <button aria-label="New" className="flex h-10 w-full items-center justify-center gap-2 rounded-[0.625rem] bg-brand-600 px-3 text-[0.9375rem] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(0,113,227,.28)] transition-colors hover:bg-brand-700">
              <Plus className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.4} />
              New
            </button>
          }
        />
        <button onClick={() => setPalette(true)} data-side-search className="flex h-9 w-full items-center gap-2 rounded-[0.625rem] bg-white px-2.5 text-[0.875rem] text-faint shadow-[0_0_0_1px_rgba(0,0,0,.07)] transition hover:text-muted">
          <Search className="h-4 w-4" />
          <span className="flex-1 truncate text-left">Search</span>
          <Kbd>⌘K</Kbd>
        </button>
      </div>
      <nav className="scroll-soft mt-3.5 flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3" aria-label="Main">
        {GROUPS.map((g) => {
          const keys = g.keys.filter((k) => keysFor.includes(k))
          if (!keys.length) return null
          return (
            <div key={g.label || 'top'} className={cn(g.label && 'mt-4 [@media(max-height:47.5rem)]:mt-2.5')} role="group" aria-label={g.label || undefined} data-nav-group={g.label || 'top'}>
              {g.label && <div className="px-2.5 pb-1 text-[0.75rem] font-semibold text-muted" data-nav-group-name>{g.label}</div>}
              <div className="flex flex-col gap-[0.1875rem]">
                {keys.map((k) => <Item key={k} k={k} label={NAV[k].label} icon={NAV[k].icon} n={badge(k)} />)}
              </div>
            </div>
          )
        })}
      </nav>
      <div className="flex shrink-0 flex-col gap-1 border-t border-line px-3 pb-3 pt-2.5">
        <AskIcon row />
        <Menu
          align="start"
          width={270}
          trigger={
            <button data-account-menu className="flex h-12 w-full items-center gap-2.5 rounded-[0.625rem] px-2 text-left transition hover:bg-white">
              <Avatar who={me} size={30} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block truncate text-[0.875rem] font-semibold text-ink">{PEOPLE[me].name}</span>
                <span className="block truncate text-[0.75rem] text-muted">{roleDef(role).label}</span>
              </span>
              <ChevronsUpDown className="h-4 w-4 shrink-0 text-faint" />
            </button>
          }
        >
          <UserMenuItems />
        </Menu>
      </div>
    </aside>
  )
}

/** desktop: search across everything, notifications and who you are, above every page */
export function DesktopTopBar() {
  /* (Dec 23, v19) gone: the search and you are in the side menu, so the page starts at the very top */
  return null
}
function OldDesktopTopBar() {
  const role = useStore((s) => s.role)
  /* a name changed (yours, from the menu) shows right away */
  useStore((s) => s.team)
  const setPalette = useStore((s) => s.setPalette)
  const me = meOf(role)
  return (
    <header className="sticky top-0 z-20 h-14 bg-canvas px-7 max-xl:px-6 max-lg:hidden">
      {/* the same width as the page under it, so the search and your name line up with the page's edges */}
      <div className={cn('mx-auto flex h-full w-full items-center gap-4', TOPBAR_MAX)} data-top-bar>
        <button onClick={() => setPalette(true)} className="flex h-9 w-[25rem] max-w-[48%] items-center gap-2.5 rounded-[0.5625rem] border border-line bg-white px-3 text-[0.84375rem] text-faint shadow-xs transition hover:border-[#c7c7cb] hover:text-muted">
          <Search className="h-4 w-4" />
          <span className="flex-1 truncate text-left">Search projects, tasks, POs…</span>
          <Kbd>⌘K</Kbd>
        </button>
        <div className="ml-auto flex items-center gap-3">
          <Menu
            align="end"
            width={270}
            trigger={
              <button data-account-menu className="flex items-center gap-2.5 rounded-[0.625rem] border border-line bg-white py-[0.1875rem] pl-[0.1875rem] pr-2.5 shadow-xs transition hover:border-[#c7c7cb]">
                <Avatar who={me} size={28} />
                <span className="min-w-0 text-left leading-tight">
                  <span className="block truncate text-[0.84375rem] font-semibold text-ink">{PEOPLE[me].name}</span>
                  <span className="block truncate text-[0.75rem] text-muted">{roleDef(role).label}</span>
                </span>
                <ChevronDown className="h-4 w-4 text-faint" />
              </button>
            }
          >
            <UserMenuItems />
          </Menu>
        </div>
      </div>
    </header>
  )
}

function UserMenuItems({ withPages }: { withPages?: boolean }) {
  const role = useStore((s) => s.role)
  const go = useStore((s) => s.go)
  const open = useStore((s) => s.open)
  const away = useStore((s) => awayFromMe(s))
  const nav = useNav()
  const notify = useNotifyState()
  return (
    <>
      {/* your own name, the way the team sees it — not while looking at someone else's login */}
      {!away && <MenuItem icon={<UserPen className="h-4 w-4" />} onSelect={() => open({ t: 'myname' })} data-my-name>Your name</MenuItem>}
      {/* what's due, on this phone even with the app closed */}
      {!away && <MenuItem icon={notify === 'on' ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />} onSelect={() => open({ t: 'notify' })} hint={notifyHint(notify)} data-notify-menu={notify || ''}>Notifications</MenuItem>}
      {role === 'owner' && <MenuItem icon={<Settings className="h-4 w-4" />} onSelect={() => go({ page: 'settings', tab: 'team' } as any)} hint="The team, the steps, the rules">Settings</MenuItem>}
      {REAL.admin && <MenuItem icon={<Repeat className="h-4 w-4" />} onSelect={() => open({ t: 'roles' })} hint="Try any login type">See what each login sees</MenuItem>}
      {away && <MenuItem icon={<Repeat className="h-4 w-4" />} onSelect={backToMe} hint="Your own login">Back to me</MenuItem>}
      <MenuSep />
      {withPages &&
        phoneNav(nav, role).more.map((k) => {
          const Icon = NAV[k].icon
          return (
            <MenuItem key={k} icon={<Icon className="h-4 w-4" />} onSelect={() => go({ page: menuPage(k, navKeys(nav)) as Page })}>
              {NAV[k].label}
            </MenuItem>
          )
        })}
      {role === 'owner' && !REAL.cloud && !REAL.sampleView && <MenuItem icon={<Eraser className="h-4 w-4" />} onSelect={() => go({ page: 'settings', tab: 'testdata' } as any)} hint="Start fresh, or bring the sample back">Test data</MenuItem>}
      {REAL.sampleView && <MenuItem icon={<Undo2 className="h-4 w-4" />} onSelect={leaveSample} hint="Leave the sample projects">Back to my projects</MenuItem>}
      {REAL.signOut && <><MenuSep /><MenuItem icon={<LogOut className="h-4 w-4" />} onSelect={REAL.signOut} hint={REAL.email}>Sign out</MenuItem></>}
      {/* just the version — tap it to check for a newer one (how fast it opened and the robot's times are in Settings →
          This device) */}
      {/* (Dec 7) said plainly: get the latest — a newer one opens right away */}
      {/* (Dec 9) always a clean start from the server (what clearing the browser's data did, without signing out) */}
      {BUILT && <MenuItem icon={<RotateCw className="h-4 w-4" />} onSelect={() => { void freshStart().then((r) => { if (r === 'error') toast('Couldn’t reach the server · no signal?') }) }} hint={`Version ${BUILT}`} data-version>Get the latest version</MenuItem>}
    </>
  )
}

/** a new version is out and the app didn't move to it on its own (you were using it): one tap moves to it — it only
 *  shows then, under the bar on top */
export function UpdatePill() {
  const on = React.useSyncExternalStore(watchUpdateReady, updateReady, () => false)
  const [going, setGoing] = React.useState(false)
  if (!on) return null
  return (
    <button type="button" onClick={() => { setGoing(true); void updateNow() }} disabled={going} data-update-pill
      className="fixed left-1/2 top-[calc(env(safe-area-inset-top,0px)+4.25rem)] z-[45] inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-brand-600 px-4 py-2.5 text-[0.9375rem] font-semibold text-white shadow-[0_0.5rem_1.5rem_-0.5rem_rgba(0,113,227,.6)] lg:top-4">
      <RotateCw className={going ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
      {going ? 'Updating…' : 'New version. Tap to update'}
    </button>
  )
}

/* Phones and tablets: four pages sit in a bar at the bottom; everything else is under More. */
const PHONE_ORDER = ['today', 'inbox', 'projects', 'estimates', 'upcoming', 'money', 'pos', 'items', 'contacts']
/** the phone's bar: two on each side of the + — the fifth is More when there's more than four */
export function phoneNav(navIn: string[], role?: string) {
  /* the site manager's phone: his day, messages, projects and the schedule — nothing else (no installers list) */
  const nav = menuKeys(navKeys(navIn).filter((k) => role !== 'site' || !['subs', 'clients', 'designers', 'suppliers', 'directory'].includes(k)))
  const order = PHONE_ORDER.filter((k) => nav.includes(k))
  const rest = nav.filter((k) => !order.includes(k))
  const all = [...order, ...rest]
  const bar = all.length <= 4 ? all : all.slice(0, 3)
  return { bar, more: all.filter((k) => !bar.includes(k)) }
}
/** + New on the phone: a round button in the middle of the tab bar */
function PhonePlus() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <NewMenu trigger={<button aria-label="New" data-phone-plus className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.16),0_0.375rem_1rem_rgba(0,113,227,.38)] transition active:scale-95"><Plus className="h-6 w-6" strokeWidth={2.4} /></button>} />
    </div>
  )
}
export function BottomNav() {
  const role = useStore((s) => s.role)
  const route = useStore((s) => s.route)
  const go = useStore((s) => s.go)
  const badge = useBadges()
  const active = activeNav(route.page)
  const nav0 = useNav()
  const keys0 = navKeys(nav0)
  const { bar, more } = phoneNav(nav0, role)
  const moreOn = more.includes(active)
  /* (Dec 7) where you are: a soft bubble behind its tab, like an iPhone's — it slides over to the tab you tap */
  const row = React.useRef<HTMLDivElement>(null)
  const [bub, setBub] = React.useState<{ x: number; w: number; moved: boolean } | null>(null)
  React.useLayoutEffect(() => {
    const place = () => {
      const r = row.current
      const el = r?.querySelector<HTMLElement>('[data-phone-tab][aria-current="page"], [data-phone-more][data-on]')
      if (!r || !el) { setBub(null); return }
      const a = r.getBoundingClientRect(), b = el.getBoundingClientRect()
      setBub((o) => ({ x: Math.round(b.left - a.left), w: Math.round(b.width), moved: !!o }))
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [active, bar.join(), moreOn])
  return (
    /* (Dec 23, v19) the bar floats: a white tile with round corners a little above the bottom edge, the list going under it */
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] lg:hidden" aria-label="Main" data-phone-tabs>
      <div ref={row} className="pointer-events-auto relative mx-auto flex h-[3.875rem] max-w-[35rem] items-stretch rounded-[1.375rem] bg-white/95 px-1.5 shadow-[0_0_0_1px_rgba(0,0,0,.07),0_12px_30px_-14px_rgba(0,0,0,.4)] backdrop-blur-xl backdrop-saturate-150">
        {bub && <span aria-hidden className={cn('pointer-events-none absolute bottom-[0.3125rem] top-[0.3125rem] left-0 rounded-[1.125rem] bg-brand-50 shadow-[inset_0_0_0_1px_rgba(0,113,227,.08)]', bub.moved && 'transition-[transform,width] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]')} style={{ transform: `translateX(${bub.x + 4}px)`, width: Math.max(0, bub.w - 8) }} data-phone-bubble />}
        {bar.map((k, i) => {
          const on = active === k
          const Icon = NAV[k].icon
          const n = badge(k)
          return (
            <React.Fragment key={k}>
              {/* + New in the very middle, where the thumb is */}
              {i === 2 && <PhonePlus />}
              <button onClick={() => go({ page: menuPage(k, keys0) as Page })} aria-current={on ? 'page' : undefined} className={cn('relative z-[1] flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[0.71875rem] font-semibold transition-colors', on ? 'text-brand-600' : 'text-muted')} data-phone-tab={k}>
                {/* where you are: its icon and its name in blue, on the bubble */}
                <span className="relative">
                  <Icon className="h-[1.375rem] w-[1.375rem]" strokeWidth={on ? 2.1 : 1.7} />
                  {!!n && <span className={cn('absolute -right-2.5 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[0.625rem] font-semibold text-white ring-2 ring-white', 'bg-brand-600')} data-phone-count>{n}</span>}
                </span>
                <span className="max-w-full truncate">{NAV[k].label}</span>
              </button>
            </React.Fragment>
          )
        })}
        {bar.length <= 2 && <PhonePlus />}
        {more.length > 0 && <Menu
          align="end"
          width={240}
          trigger={
            <button className={cn('relative z-[1] flex flex-1 flex-col items-center justify-center gap-1 text-[0.71875rem] font-semibold transition-colors', moreOn ? 'text-brand-600' : 'text-muted')} data-phone-more {...(moreOn ? { 'data-on': '' } : {})}>
              <Ellipsis className="h-[1.3125rem] w-[1.3125rem]" strokeWidth={moreOn ? 2 : 1.7} />
              More
            </button>
          }
        >
          {more.map((k) => {
            const Icon = NAV[k].icon
            return (
              <MenuItem key={k} icon={<Icon className="h-4 w-4" />} onSelect={() => go({ page: menuPage(k, keys0) as Page })} checked={active === k}>
                {NAV[k].label}
              </MenuItem>
            )
          })}
          {role === 'owner' && <><MenuSep /><MenuItem icon={<Settings className="h-4 w-4" />} onSelect={() => go({ page: 'settings' })}>Settings</MenuItem></>}
        </Menu>}
      </div>
    </nav>
  )
}

/* Phones and tablets only: the sidebar's top row (logo, search, record, account). */
export function TopBar() {
  const role = useStore((s) => s.role)
  useStore((s) => s.team)
  const route = useStore((s) => s.route)
  const go = useStore((s) => s.go)
  const open = useStore((s) => s.open)
  const setPalette = useStore((s) => s.setPalette)
  const nav = NAV[activeNav(route.page)]
  const title = nav?.phone || nav?.label || ({ flow: 'How it works', settings: 'Settings' } as Record<string, string>)[route.page] || 'Cobblestone'
  return (
    /* (Dec 23, v19) the page's name big on the left, on the stone; the helper and you on the right (no round button
       floating over the list any more) */
    <header className="sticky top-[env(safe-area-inset-top,0)] z-20 flex h-14 items-center gap-2 border-b border-line bg-canvas/92 px-4 backdrop-blur-xl backdrop-saturate-150 lg:hidden" data-phone-top>
      {/* (Dec 10) a small phone: a hair smaller, so the name is whole ("Set up projects") */}
      {/* (Dec 23, Jacob: "how do you go back?") a project's page: the bar is the way back — "‹ Projects" */}
      {route.page === 'job' && route.id
        ? <PhoneBack jobId={route.id} />
        : <button onClick={() => go(homeOf(role))} aria-label="Home" className="font-display min-w-0 flex-1 truncate text-left text-[1.3125rem] font-bold tracking-[-0.015em] text-ink max-[24rem]:text-[1.1875rem]" data-phone-title>{title}</button>}
      {/* Today has its search in the line with All jobs and Mine (it finds everything else too) — not up here as well. The
          Inbox has its own, right under this bar; (Dec 15) Leads, on its map: one search box on the screen, never two */}
      {!['today', 'tasks', 'inbox', 'leads'].includes(route.page) && (
                <button onClick={() => setPalette(true)} aria-label="Search" data-phone-search className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-ink-2 shadow-[0_0_0_1px_rgba(0,0,0,.08)]">
          <Search className="h-[1.125rem] w-[1.125rem]" />
        </button>
      )}
      <AskIcon />
      <Menu
        align="end"
        width={260}
        trigger={
          <button aria-label="Account" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full">
            <Avatar who={meOf(role)} size={30} />
          </button>
        }
      >
        <div className="flex items-center gap-2.5 px-2.5 pb-2 pt-1.5">
          <Avatar who={meOf(role)} size={30} />
          <div className="min-w-0">
            <div className="truncate text-[0.875rem] font-medium text-ink">{PEOPLE[meOf(role)].name}</div>
            <div className="truncate text-[0.78125rem] text-muted">{roleDef(role).label}</div>
          </div>
        </div>
        <MenuSep />
        <UserMenuItems />
      </Menu>
    </header>
  )
}

export function CommandPalette() {
  const openP = useStore((s) => s.paletteOpen)
  const setPalette = useStore((s) => s.setPalette)
  const jobs = useStore((s) => s.jobs)
  const tasks = useStore((s) => s.tasks)
  const role = useStore((s) => s.role)
  const open = useStore((s) => s.open)
  const go = useStore((s) => s.go)
  const money = useStore((s) => s.money)
  const pos = useStore((s) => s.pos)
  const ipos = useStore((s) => s.ipos)

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette(!useStore.getState().paletteOpen)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPalette])

  const run = (fn: () => void) => {
    setPalette(false)
    setTimeout(fn, 10)
  }
  const [q, setQ] = React.useState('')
  React.useEffect(() => { if (!openP) setQ('') }, [openP])
  const ask = q.trim()
  const item = 'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[0.90625rem] text-ink outline-none'
  return (
    <Dialog.Root open={openP} onOpenChange={setPalette}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] animate-overlay-in bg-[rgba(13,22,40,.32)] backdrop-blur-[0.125rem]" />
        <div className="pointer-events-none fixed inset-0 z-[91] flex items-start justify-center pt-[11vh]">
          <Dialog.Content aria-describedby={undefined} className="pointer-events-auto w-[min(43.75rem,94vw)] overflow-hidden rounded-2xl bg-white shadow-modal outline-none animate-modal-in">
            <Dialog.Title className="sr-only">Search</Dialog.Title>
            <Command label="Search everything" loop filter={paletteFilter}>
              <div className="flex h-16 items-center gap-3 border-b border-line-2 px-5">
                <Search className="h-5 w-5 text-faint" />
                <Command.Input value={q} onValueChange={setQ} autoFocus enterKeyHint="search" placeholder="Search, or ask a question…" className="h-full flex-1 bg-transparent text-[1.03125rem] text-ink placeholder:text-faint focus:outline-none" />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="scroll-soft max-h-[min(28.75rem,60vh)] overflow-y-auto p-2">
                {ask.length < 3 && <Command.Empty className="px-4 py-10 text-center text-[0.90625rem] text-muted">Nothing matches that.</Command.Empty>}
                {ask.length >= 3 && (
                  <Command.Group heading="Ask Tile OS" forceMount>
                    <Command.Item forceMount value={`ask ${ask}`} onSelect={() => run(() => open({ t: 'capture', ask }))} className={item} data-palette-ask>
                      <span className="inline-flex h-[2.125rem] w-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-brand-50"><Helper size={26} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">“{ask}”</span>
                        <span className="block truncate text-[0.78125rem] text-muted">The robot answers it</span>
                      </span>
                      <CornerDownLeft className="h-4 w-4 text-faint" />
                    </Command.Item>
                  </Command.Group>
                )}
                {/* the projects, then the estimates still being priced — each under its own heading, so an estimate is
                    never mistaken for a second copy of a project */}
                <Command.Group heading="Projects">
                  {Object.values(jobs).filter((j) => !PRICING_STAGES.includes(j.stage)).map((j) => (
                    <Command.Item key={j.id} value={`${j.name} ${j.client} ${j.address} project job`} onSelect={() => run(() => open({ t: 'job', id: j.id, tab: role === 'accounting' ? 'money' : undefined }))} className={item}>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{j.name}</span>
                        <span className="block truncate text-[0.78125rem] text-muted">{j.client} · {j.address}</span>
                      </span>
                      <span className="text-[0.78125rem] font-semibold text-muted">{STAGE_LABEL[j.stage]}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
                {role !== 'accounting' && (
                  <Command.Group heading="Estimates">
                    {Object.values(jobs).filter((j) => PRICING_STAGES.includes(j.stage)).map((j) => (
                      <Command.Item key={j.id} value={`${j.name} ${j.client} ${j.address} estimate`} onSelect={() => run(() => open({ t: 'job', id: j.id }))} className={item} data-palette-estimate={j.id}>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{j.name}</span>
                          <span className="block truncate text-[0.78125rem] text-muted">{j.client} · {j.address}</span>
                        </span>
                        <span className="text-[0.78125rem] font-semibold text-muted">{STAGE_LABEL[j.stage]}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                {role !== 'accounting' && (
                  <Command.Group heading="Clients">
                    {Object.values(CUSTOMERS).map((c) => (
                      <Command.Item key={c.id} value={`${c.name} ${c.kind} client`} onSelect={() => run(() => open({ t: 'customer', id: c.id }))} className={item}>
                        <span className="inline-flex h-[2.125rem] w-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-wash-2 text-muted"><Building2 className="h-4 w-4" /></span>
                        <span className="flex-1 truncate font-semibold">{c.name}</span>
                        <span className="text-[0.78125rem] text-muted">{c.kind}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                {/* (Dec 10) a bill or a PO by its number, its project or who it's to — a phone's lists have no search
                    box of their own (one search on the screen), so this one finds them. Only once something's typed: the
                    list under the box stays short */}
                {ask.length >= 2 && roleDef(role).nav.includes('money') && (
                  <Command.Group heading="Bills">
                    {money.map((m) => (
                      <Command.Item key={m.id} value={`${m.ref || ''} ${jobs[m.jobId]?.name || ''} ${m.title} ${jobs[m.jobId]?.client || ''} bill invoice`} onSelect={() => run(() => open({ t: 'money', id: m.id }))} className={item} data-palette-bill={m.id}>
                        <span className="inline-flex h-[2.125rem] w-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-wash-2 text-muted"><Receipt className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{jobs[m.jobId]?.name}{m.ref ? <span className="font-normal text-muted"> · {m.ref}</span> : null}</span>
                          <span className="block truncate text-[0.78125rem] text-muted">{m.title}</span>
                        </span>
                        {m.amount ? <span className="text-[0.78125rem] font-semibold tnum text-muted">{fmtMoney(m.amount)}</span> : null}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                {ask.length >= 2 && roleDef(role).nav.includes('pos') && (
                  <Command.Group heading="POs">
                    {pos.map((p) => (
                      <Command.Item key={p.id} value={`${p.id} ${p.supplier} ${p.what} ${jobs[p.jobId]?.name || ''} po purchase order`} onSelect={() => run(() => open({ t: 'po', id: p.id }))} className={item} data-palette-po={p.id}>
                        <span className="inline-flex h-[2.125rem] w-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-wash-2 text-muted"><Package className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{p.id}<span className="font-normal text-muted"> · {p.supplier}</span></span>
                          <span className="block truncate text-[0.78125rem] text-muted">{jobs[p.jobId]?.name} · {p.what}</span>
                        </span>
                      </Command.Item>
                    ))}
                    {ipos.map((p) => (
                      <Command.Item key={p.id} value={`${p.id} ${PEOPLE[p.crew]?.name || ''} ${jobs[p.jobId]?.name || ''} installer po purchase order`} onSelect={() => run(() => open({ t: 'ipo', id: p.id }))} className={item} data-palette-po={p.id}>
                        <span className="inline-flex h-[2.125rem] w-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-wash-2 text-muted"><HardHat className="h-4 w-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{p.id}<span className="font-normal text-muted"> · {PEOPLE[p.crew]?.name}</span></span>
                          <span className="block truncate text-[0.78125rem] text-muted">{jobs[p.jobId]?.name} · installer PO</span>
                        </span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                <Command.Group heading="Tasks">
                  {tasks.filter((t) => t.state !== 'done' && (role === 'owner' || t.for.includes(role))).map((t) => (
                    <Command.Item key={t.id} value={`${t.title} ${jobs[t.jobId]?.name} task`} onSelect={() => run(() => open({ t: 'task', id: t.id }))} className={item}>
                      <span className="inline-flex h-[2.125rem] w-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-brand-50 text-brand-600"><CircleCheck className="h-4 w-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{t.title}</span>
                        <span className="block truncate text-[0.78125rem] text-muted">{jobs[t.jobId]?.name}</span>
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
                <Command.Group heading="Actions">
                  {[
                    { l: 'Log what happened', k: 'record log update event site issue', f: () => open({ t: 'new' }) },
                    ...(role !== 'accounting' ? [{ l: 'New project', k: 'new project create job won price request bid estimate', f: () => open({ t: 'newreq' }) }, { l: 'Touch-ups or punch list', k: 'punch touch up list repair', f: () => open({ t: 'punchnew' }) }] : []),
                    /* (Dec 8) a few projects' touch-ups to one person (a repair man for some houses), then his list to send */
                    ...(['owner', 'pm', 'office', 'site'].includes(role) ? [{ l: 'Give touch-ups to someone', k: 'punch touch up repairs give assign send installer repair man houses', f: () => open({ t: 'handtouch' }) }] : []),
                    { l: 'Go to Billing', k: 'billing money invoice payment deposit', f: () => go({ page: 'money' }) },
                    ...(role !== 'accounting' ? [{ l: 'Go to the Schedule', k: 'game plan schedule crew calendar month', f: () => go({ page: 'upcoming' }) }] : []),
                    { l: 'How the whole process works', k: 'how it works process map flow', f: () => go({ page: 'flow' }) },
                    { l: 'Switch login (demo)', k: 'switch login role demo', f: () => open({ t: 'roles' }) },
                  ].map((a) => (
                    <Command.Item key={a.l} value={a.l + ' ' + a.k} onSelect={() => run(a.f)} className={item}>
                      <span className="inline-flex h-[2.125rem] w-[2.125rem] items-center justify-center rounded-[0.5625rem] bg-wash-2 text-ink-2"><ArrowRight className="h-4 w-4" /></span>
                      <span className="flex-1 font-semibold">{a.l}</span>
                      <CornerDownLeft className="h-4 w-4 text-faint" />
                    </Command.Item>
                  ))}
                </Command.Group>
              </Command.List>
            </Command>
          </Dialog.Content>
        </div>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** (Dec 23) a phone's bar on a project's page: back to where you came from — (Dec 25) in one of its parts (To do, Tile &
 *  materials…), back to the project's Overview, "‹ 118 Park" */
function PhoneBack({ jobId }: { jobId: string }) {
  const s = useStore()
  const b = backFromProject(s, jobId, (p) => NAV[p]?.label)
  const job = s.jobs[jobId]
  const part = !!s.route.tab && s.route.tab !== 'overview' && !!job && !['request', 'estimating', 'proposal', 'followup'].includes(job.stage)
  const cls = 'font-display -ml-1.5 inline-flex min-w-0 flex-1 items-center gap-0.5 text-left text-[1.3125rem] font-bold tracking-[-0.015em] text-ink max-[24rem]:text-[1.1875rem]'
  return (
    <>
      {part && (
        <button type="button" onClick={() => backToOverview(jobId, s.go)} aria-label={`Back to ${job.name}`} className={cn(cls, 'sm:hidden')} data-phone-part-back>
          <ChevronLeft className="h-6 w-6 shrink-0 text-ink-2" strokeWidth={2.4} />
          <span className="min-w-0 truncate">{job.name}</span>
        </button>
      )}
      <button type="button" onClick={() => s.go(b.to)} aria-label={`Back to ${b.label}`} className={cn(cls, part && 'max-sm:hidden')} data-phone-title data-phone-back={b.to.page}>
        <ChevronLeft className="h-6 w-6 shrink-0 text-ink-2" strokeWidth={2.4} />
        <span className="min-w-0 truncate">{b.label}</span>
      </button>
    </>
  )
}
