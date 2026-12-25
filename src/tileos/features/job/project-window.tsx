/* The project window — the header on top (the project, the client and the address, the installer; then where it's up
 * to in a word and the one date that matters: "Getting ready — Starts Mon, Nov 23 · 15 days · 1 problem"), then the
 * project's parts one tab at a time (job/board): Where it stands · Scope of work · Layouts · Materials · Billing ·
 * People · Documents. The window is the same size on every tab — nothing grows or shrinks as you go. */
import * as React from 'react'
import { Copy, CalendarDays, Printer, HardHat, Play, ClipboardList, Receipt, ArrowRight, MoreHorizontal, Pencil, Trash2, MessageCircle, Lock, ListChecks, Building2, MapPin, Palette, UserRound, MapPinned, ChevronLeft } from 'lucide-react'
import { useStore, historyOf, meOf, addHist, type Store } from '@/tileos/store'
import { SearchSelect } from '@/tileos/components/ui/select'
import { sellsTile } from '@/tileos/data/directory'
import { DesignerPick } from './details'
import { FitLine } from '@/tileos/components/ui/fit'
import { backFromProject, openedFromOverview } from './back'
import { NAV } from '@/tileos/components/shell/shell'
import { Button, Avatar, WIN_TITLE, CloseButton } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuSep, Pop } from '@/tileos/components/ui/overlay'
import { addToRounds } from '../rounds'
import { Status } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { EstimatePaper } from '../estpaper'
import { printNode } from '@/tileos/lib/print'
import { PEOPLE, fmtMoney, type Job, type PersonKey, type Tone } from '@/tileos/data/model'
import { tileOf, floorsOf, roomPct } from '@/tileos/data/jobs'
import { designerOf, NO_DESIGNER } from '@/tileos/data/directory'
import { IN_FIELD_STAGES } from '../steps'
import { readyForCrew, startProject } from '../flows'
import { installerOf } from '../upcoming'
import { MoneyTab } from './money-tab'
import { FilesTab, HistoryTab } from './files'
import { MaterialsTab } from './pos-tab'
import { PricingWorkspace } from '../pricing'
import { ScopeTab } from './scope-tab'
import { projectStatus } from '../statuses'
import { todoOf } from '../stepwin'
import { nextOn, WhatsOpen, AddToProject } from './plan'
import { ProjectBoard, RoomBody, viewFromTab, tabFromLink, trackOfStep, type BoardView, type BoardTab } from './board'
import { type OpenTrack } from './standing'
import { tracksFor, phaseOf, bookingOf, problemsOf, lineOf, TRACKS, type TrackKey, type LineStep } from '../tracks'
import { pictureOf } from '../progressbill'
import { ScopeDoc, scopeRev } from './scopedoc'
import { md, dayShort, daysBetween, TODAY, isoFromLabel } from '@/tileos/lib/today'
import { typeOf, howFar, whenOf } from '../projectlist'
import { seesMoney } from './board'
import { GcLine } from '../gcwait'
import { mapsTo } from '@/tileos/lib/route'
import { directionsTo } from '../pin'
import { tileStoreOf } from '../tiles'
import { supplierNamed } from '../mailout'
import { StageLine } from './stageline'

export { floorsOf }
export type PTab = 'ready' | 'install' | 'punch' | 'money'

/** where the project is — the section it opens on */
export function sectionOf(job: Job): PTab {
  if (['installation'].includes(job.stage)) return 'install'
  if (job.stage === 'punch') return 'punch'
  if (['closeout', 'complete'].includes(job.stage)) return 'money'
  return 'ready'
}

/** a link that names a track ("installer", "orders"…) opens that track on the step it's on */
const TAB_TRACK: Record<string, TrackKey> = { estimate: 'estimate', installer: 'installer', paperwork: 'tile', tile: 'tile', site: 'site', design: 'scope', delivery: 'delivery' }
function openFromTab(job: Job | undefined, tab?: string): OpenTrack {
  if (!job || !tab) return null
  const s = useStore.getState()
  if (tab.startsWith('step:')) return trackOfStep(s, job, tab.slice(5))
  const k = TAB_TRACK[tab]
  if (!k || !['awarded', 'setup', 'verification', 'ready', 'scheduled'].includes(job.stage)) return null
  const t = tracksFor(s, job).find((x) => x.key === k)
  return t && t.state !== 'done' && t.lead ? { track: k, step: t.lead.key } : null
}

/** the window's state: the track (and step) open on the left, and what's open in place */
function useProjectState(job: Job | undefined, initial?: string) {
  const [open, setOpen] = React.useState<OpenTrack>(() => openFromTab(job, initial))
  const [view, setView] = React.useState<BoardView>(() => (initial?.startsWith('step:') ? null : viewFromTab(initial)))
  /* it opens on Where it stands — or on the part a link names (its tiles, people, documents) */
  const [tab, setTab] = React.useState<BoardTab>(() => tabFromLink(initial))
  /* "Your turn", Today, a missing paper: its track opens on that step */
  const onStep = (k: string) => {
    if (!job) return
    const o = (TRACKS.some((t) => t.key === k) ? openFromTab(job, Object.keys(TAB_TRACK).find((x) => TAB_TRACK[x] === k)) : null) || trackOfStep(useStore.getState(), job, k)
    if (!o) return
    setView(null)
    setTab('stands')
    setOpen(o)
  }
  return { open, setOpen, view, setView, onStep, tab, setTab }
}

/* ================= the window ================= */
export function ProjectWindow({ id, tab: initial, level }: { id: string; tab?: string; level: number }) {
  const job = useStore((s) => s.jobs[id])
  /* (Dec 10) closed: with what's open beside its To do (it's part of the project's window) */
  const close = React.useCallback(() => {
    const st = useStore.getState()
    const k = st.modals.map((m) => m.t === 'job' && m.id === id).lastIndexOf(true)
    if (k >= 0 && st.modals.slice(k + 1).every((m) => m.inside)) useStore.setState({ modals: st.modals.slice(0, k) } as any)
    else st.close()
  }, [id])
  const pricing = job && ['request', 'estimating', 'proposal', 'followup'].includes(job.stage)
  const st = useProjectState(job, initial)
  if (!job) return null
  if (pricing) {
    return (
      <Modal level={level} size="xl" tall onClose={close} title={job.name} inlineClose closeInHead={!level} header={<ProjectHeader job={job} mode="modal" pricing onClose={!level ? close : undefined} />} bodyClass="p-0">
        <div className="p-6"><PricingWorkspace job={job} /></div>
      </Modal>
    )
  }
  return (
    <Modal level={level} size="full" tall onClose={close} title={job.name} inlineClose closeInHead={!level} header={<ProjectHeader job={job} mode="modal" onClose={!level ? close : undefined} onChat={() => st.setView({ t: 'chat' })} onMoney={() => { st.setView(null); st.setTab('billing') }} onTab={(t) => { st.setView(null); st.setTab(t) }} />} bodyClass="p-0 overflow-hidden">
      <ProjectBoard job={job} open={st.open} setOpen={st.setOpen} view={st.view} setView={st.setView} onStep={st.onStep} tab={st.tab} setTab={st.setTab} />
    </Modal>
  )
}

/** the same project as a page (Open full page) */
/** (Dec 23, Jacob: "Once you go to open project, how do you go back? There's no way to go back to the list") a project
 *  page: back to where you came from — the Projects list as it was (this project picked), Today, the schedule, another
 *  project */
function BackLink({ job }: { job: Job }) {
  const s = useStore()
  const b = backFromProject(s, job.id, (p) => NAV[p]?.label)
  /* (a phone, a tablet: the bar on top is the way back — not said twice) */
  return (
    <button type="button" onClick={() => s.go(b.to)} className="-ml-1.5 mb-1 inline-flex h-8 items-center gap-0.5 rounded-full pl-1 pr-3 text-[0.875rem] font-semibold text-muted transition hover:bg-wash-2 hover:text-ink max-lg:hidden" data-project-back={b.to.page}>
      <ChevronLeft className="h-[1.125rem] w-[1.125rem]" />{b.label}
    </button>
  )
}
export function ProjectPage({ job, tab: initial }: { job: Job; tab?: string }) {
  const go = useStore((x) => x.go)
  const st = useProjectState(job, initial)
  const pricing = ['request', 'estimating', 'proposal', 'followup'].includes(job.stage)
  /* (Dec 25) the part that's open is in the page's address (#/job/118/materials): Back — a phone's own too — goes to
     the part before (the Overview), a link opens its part, even with the page already open */
  const overviewY = React.useRef(0)
  React.useEffect(() => {
    const t = tabFromLink(initial)
    if (t === st.tab && !initial?.startsWith('step:')) return
    st.setView(initial?.startsWith('step:') ? null : viewFromTab(initial))
    st.setTab(t)
    st.setOpen(openFromTab(job, initial))
    /* back on the Overview: where it was scrolled to (once it's there again) */
    if (t === 'overview') restoreY.current = overviewY.current
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])
  const restoreY = React.useRef<number | null>(null)
  React.useEffect(() => {
    if (st.tab !== 'overview' || restoreY.current == null) return
    const y = restoreY.current
    restoreY.current = null
    window.scrollTo(0, y)
  }, [st.tab])
  React.useEffect(() => () => openedFromOverview(null), [])
  const toTab = (t: BoardTab) => {
    if (st.tab === 'overview' && t !== 'overview') { overviewY.current = window.scrollY; openedFromOverview(job.id) } else openedFromOverview(null)
    st.setView(null)
    st.setTab(t)
    if (t !== 'stands') st.setOpen(null)
    go({ page: 'job', id: job.id, ...(t === 'overview' ? {} : { tab: t }) })
  }
  /* a step to do (the header's "Waiting on…", a missing paper): To do, that step open */
  const onStep = (k: string) => {
    if (st.tab === 'overview') { overviewY.current = window.scrollY; openedFromOverview(job.id) }
    st.onStep(k)
    go({ page: 'job', id: job.id, tab: 'stands' })
  }
  /* a phone: a part fills the screen — its name big on top, the bar's ‹ back to the Overview (the project's top is the
     Overview's) */
  const part = !pricing && st.tab !== 'overview' && !st.view
  return (
    /* (Dec 25, Jacob: "the project page still looks the same") a page like any other: its name big on top, its facts and
       where it is, its tabs — and what's in them flows down the page in white cards (no box with its own scroll) */
    <div className="min-w-0" data-project-page>
      <div className={cn(part && 'max-sm:hidden')}>
        <ProjectHeader job={job} mode="page" pricing={pricing} onChat={() => st.setView({ t: 'chat' })} onMoney={() => toTab('billing')} onTab={toTab} />
      </div>
      {pricing ? <div className="mt-4 rounded-2xl bg-white p-6 shadow-[0_0_0_1px_rgba(0,0,0,0.05)]"><PricingWorkspace job={job} /></div> : (
        <ProjectBoard job={job} open={st.open} setOpen={st.setOpen} view={st.view} setView={st.setView} onStep={onStep} tab={st.tab} setTab={toTab} flow />
      )}
    </div>
  )
}

/* ---------------- header ---------------- */
/** where the project stands, in one plain bubble (red only when it's on hold) — the same words as the Projects list */
function headStatus(s: Store, job: Job): { tone: Tone; label: string; onClick?: () => void } {
  const st = projectStatus(s, job)
  if (st.key === 'hold') return { tone: 'bad', label: `On hold · ${(job.hold?.reason || '').replace(/^Waiting for /, 'waiting for ')}`, onClick: job.hold?.shortage ? () => s.open({ t: 'short', id: job.hold!.shortage! }) : undefined }
  return { tone: st.tone, label: st.label }
}

/** the address, only what it says beyond the project's name: "110 Park Pl" named "110 Park PL" says nothing more (not
 *  shown twice); "110 Park Pl, Lakewood NJ" says "Lakewood NJ" */
export function addressBeyond(name: string, address?: string): string {
  const a = (address || '').trim()
  if (!a) return ''
  const norm = (t: string) => t.toLowerCase().replace(/[.,#]/g, ' ').replace(/\bplace\b/g, 'pl').replace(/\bstreet\b/g, 'st').replace(/\bavenue\b/g, 'ave').replace(/\broad\b/g, 'rd').replace(/\bdrive\b/g, 'dr').replace(/\s+/g, ' ').trim()
  const n = norm(name)
  const parts = a.split(/,\s*/)
  /* its first part (the street) is the name: what's after it */
  if (n && norm(parts[0]) === n) return parts.slice(1).join(', ')
  if (n && norm(a) === n) return ''
  return a
}
/** (Dec 25) a project's dates in words: its days ("Nov 30 – Dec 11"), or the day it starts, or the day it ends */
export function datesOf(s: Store, job: Job): string {
  const b = bookingOf(s, job)
  const startIso = b?.start || s.prep[job.id]?.targetISO
  const endIso = (job.dates?.finish && isoFromLabel(job.dates.finish)) || b?.end
  const st = startIso ? md(startIso) : job.dates?.start ? job.dates.start.replace(/^[A-Z][a-z]{2},\s*/, '') : ''
  const en = endIso ? md(endIso) : job.dates?.finish || ''
  if (st && en) return `${st} – ${en}`
  if (st) return `Starts ${st}`
  if (en) return `Ends ${en}`
  return ''
}
/* (Dec 25) a phone: one row each, its name in a column on the left and the value beside it (the iPhone's own way) —
   so a long address has the width it needs, never two lines in half the screen */
const FACT_NAME = 'block text-[0.75rem] leading-4 text-muted max-sm:text-[0.8125rem] max-sm:leading-6'
const FACT_VAL = 'mt-0.5 inline-flex min-w-0 max-w-full items-center gap-1.5 whitespace-nowrap text-left text-[0.9375rem] leading-6 text-ink max-sm:mt-0'
const FACT_TAP = 'rounded-md transition-colors hover:text-brand-700'
/** (Dec 25) the four facts under a project's name, each with its name: Customer · Address · Installer · Dates */
function ProjectFacts({ job, pricing }: { job: Job; pricing?: boolean }) {
  const s = useStore()
  const crew = (installerOf(s, job) || job.crew) as PersonKey | undefined
  const canPeople = !['client', 'crew'].includes(s.role)
  const closed = ['closeout', 'complete'].includes(job.stage)
  const where = job.address || (job.pin ? 'Google Maps pin' : '')
  const dates = pricing ? '' : datesOf(s, job)
  return (
    <dl className="mt-3 flex min-w-0 flex-wrap gap-x-10 gap-y-3 max-sm:grid max-sm:grid-cols-[4.75rem_minmax(0,1fr)] max-sm:items-baseline max-sm:gap-x-3 max-sm:gap-y-1.5 [&>div]:min-w-0 max-sm:[&>div]:contents" data-project-meta data-project-facts>
      <div className="min-w-0">
        <dt className={FACT_NAME}>Customer</dt>
        <dd className="m-0 min-w-0"><button type="button" onClick={() => s.open({ t: 'customer', id: job.clientId })} className={cn(FACT_VAL, FACT_TAP, 'whitespace-normal break-words')} title="The customer" data-project-client>{job.client}</button></dd>
      </div>
      {where && (
        <div className="min-w-0">
          <dt className={FACT_NAME}>Address</dt>
          <dd className="m-0 min-w-0"><a href={job.address ? mapsTo(job.address) : directionsTo(job)} target="_blank" rel="noopener noreferrer" className={cn(FACT_VAL, FACT_TAP, 'whitespace-normal break-words')} title="Open in Google Maps" data-project-map>{where}</a></dd>
        </div>
      )}
      {!pricing && (
        <div className="min-w-0">
          <dt className={FACT_NAME}>Installer</dt>
          <dd className="m-0 min-w-0">
            {crew && PEOPLE[crew]
              ? <button type="button" onClick={() => s.open({ t: 'installerwin', jobId: job.id })} className={cn(FACT_VAL, FACT_TAP)} title="The installer" data-project-installer={crew}><Avatar who={crew} size={20} />{PEOPLE[crew].short}</button>
              : !closed && canPeople
                ? <button type="button" onClick={() => s.open({ t: 'installerwin', jobId: job.id })} className={cn(FACT_VAL, FACT_TAP, 'text-muted')} title="Pick the installer" data-project-installer="none">Not picked</button>
                : <span className={cn(FACT_VAL, 'text-muted')} data-project-installer="none">Not picked</span>}
          </dd>
        </div>
      )}
      {!pricing && (
        <div className="min-w-0">
          <dt className={FACT_NAME}>Dates</dt>
          <dd className="m-0 min-w-0"><span className={cn(FACT_VAL, !dates && 'text-muted')} data-project-dates>{dates || 'No dates yet'}</span></dd>
        </div>
      )}
    </dl>
  )
}
/** (Dec 24) the line under the project's name: each part a tap, on one line of its own (never cut, never two lines) */
const META = 'inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md text-[0.9375rem] text-ink-2 transition-colors hover:text-brand-700 max-sm:text-[0.875rem]'
const META_ICON = 'h-4 w-4 shrink-0 text-faint'

/** the header, the same as an estimate's: the name, the client and the address, the installer; on the right the
 *  conversation, + Add and ···. Under it where it's up to, in words. No money up here — it's in Billing. */
export function ProjectHeader({ job, mode, pricing, onChat, onMoney, onClose, onTab }: { job: Job; mode: 'modal' | 'page'; pricing?: boolean; onChat?: () => void; /** the contract opens the Billing tab */ onMoney?: () => void; /** (Dec 4) a computer: its ✕ in line with Messages, + Add and ··· — the same height, the same row */ onClose?: () => void; /** (Dec 10) a stage opened on the line: one of the project's tabs (Progress, Billing, To do) */ onTab?: (t: BoardTab) => void }) {
  const s = useStore()
  const role = s.role
  const status = headStatus(s, job)
  const me = meOf(role)
  const msgs = s.messages[job.id] || []
  const unread = msgs.slice(s.seen?.[`${job.id}|${me}`]?.n || 0).filter((m) => m.who !== me).length
  const canEdit = ['owner', 'pm', 'office', 'estimator'].includes(role)
  /* ··· holds only what changes the project itself — everything else is on the project, one tap away. The office
     says where it's up to straight out: the client, where it stands, who's on it — no going through its steps */
  const setsWhere = ['owner', 'pm', 'office'].includes(role)
  const more = (canEdit || ['owner', 'pm'].includes(role)) ? (
    <Menu align="end" width={280} trigger={<Button size="sm" aria-label="More for this project" icon={<MoreHorizontal />} className="max-sm:h-9 max-sm:w-9 max-sm:rounded-full max-sm:border-transparent max-sm:bg-wash-2 max-sm:px-0 max-sm:shadow-none md:h-9 md:w-9 md:rounded-full md:px-0" />}>
      {/* (Dec 24, 22:05, Jacob: "change the project details, update where it's up to… why can't we have edit?") one Edit:
          its details, and where it's up to, in one window */}
      {(canEdit || setsWhere) && <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => s.open({ t: 'editproject', id: job.id })} data-project-edit>Edit project</MenuItem>}
      {/* (Dec 22, Jacob: "how do I add it to my list to go visit?") a stop on today's route */}
      {['owner', 'pm', 'site'].includes(role) && <MenuItem icon={<MapPinned className="h-4 w-4" />} onSelect={() => addToRounds(me, job.id)} data-project-visit-today>Visit today</MenuItem>}
      {/* (Dec 24, Jacob: "I want to duplicate the project") the same client, designer, tile store and scope of work */}
      {canEdit && <MenuItem icon={<Copy className="h-4 w-4" />} onSelect={() => s.open({ t: 'dupproject', id: job.id })} data-project-duplicate>Duplicate this project</MenuItem>}
      {/* the same project twice (an estimate brought in, and the project): one of them, joined into the other */}
      {['owner', 'pm'].includes(role) && <><MenuSep /><MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => s.open({ t: 'delete', kind: 'job', id: job.id })}>Delete this project…</MenuItem></>}
    </Menu>
  ) : null
  /* (Dec 9, 22:47) no address yet, a Google Maps pin: it says so, and opens it */
  const meta = [job.client, addressBeyond(job.name, job.address) || (!job.address && job.pin ? 'Google Maps pin' : '')]
  const statusChip = status.onClick
    ? <button onClick={status.onClick} className="min-w-0"><Status tone={status.tone} plain={status.tone !== 'bad'}>{status.label}</Status></button>
    : <Status tone={status.tone} plain={status.tone !== 'bad'} className="min-w-0">{status.label}</Status>
  const hold = !pricing && job.hold
  return (
    <div className={cn('relative', mode === 'page' ? 'pb-1 pt-0' : 'bg-white px-5 pb-3 pt-3 max-sm:px-4 max-sm:pt-3')} data-stands-head>
      {mode === 'page' && <BackLink job={job} />}
      {/* the name — on the right the conversation, + Add (the same window as + New) and ···. Room on its right for the
          window's own ✕ (a phone's is on this line); everything under it goes the whole width */}
      <div className={cn('flex min-w-0 items-center gap-2.5', mode === 'modal' && !onClose && 'pr-10 max-sm:pr-0')}>
        <h2 className={cn(mode === 'page' ? 'font-display text-[2rem] font-bold leading-[1.06] tracking-[-0.025em] text-ink max-sm:text-[1.375rem] max-sm:leading-[1.15]' : WIN_TITLE, 'min-w-0 break-words')} {...(mode === 'page' ? { 'data-page-title': '' } : {})}>{job.name}</h2>
        {pricing && <span className="min-w-0 shrink-0 max-sm:hidden">{statusChip}</span>}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {!pricing && (
            <Button size="sm" icon={<MessageCircle />} onClick={() => s.open({ t: 'chat', jobId: job.id })} aria-label={`Messages${unread ? ` · ${unread} new` : ''}`} className="relative max-sm:h-9 max-sm:w-9 max-sm:rounded-full max-sm:border-transparent max-sm:bg-wash-2 max-sm:px-0 max-sm:px-0 max-sm:shadow-none max-sm:[&>span]:hidden md:h-9 md:rounded-full md:px-3.5" data-project-messages>
              <span>Messages</span>
              {unread > 0 && <span className="absolute -right-1.5 -top-1.5 inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-brand-600 px-1 text-[0.6875rem] font-bold text-white ring-2 ring-white">{unread}</span>}
            </Button>
          )}
          {!pricing && !['accounting', 'client'].includes(role) && <AddToProject job={job} />}
          {!pricing && more}
          {/* (Dec 4) its ✕: the last one on the row, the same height as the rest (a phone has its own, on the same line) */}
          {onClose && <CloseButton onClick={onClose} className="max-sm:hidden" />}
        </span>
      </div>
      {pricing && <div className="mt-1.5 sm:hidden">{statusChip}</div>}
      {hold && <div className="mt-2 font-medium text-bad-600" data-on-hold>{statusChip}</div>}
      {/* (Dec 25, Jacob: "who the installer is… are you kidding me?") under the name, four facts, each with its name over
          it — Customer, Address, Installer, Dates — so nothing is a guess. Each one a tap: the customer, Google Maps,
          the installer, the days */}
      <ProjectFacts job={job} pricing={pricing} />
      {/* where it is, like a parcel's tracking — six stages, each one a tap: what's in it */}
      {!pricing && <StageLine job={job} onTab={onTab} />}
      {/* what it waits on from the GC — always in sight, until it's done */}
      {!pricing && <GcLine job={job} />}
    </div>
  )
}

/** the money, in its own window (from the board's Billed and paid) */
export function MoneyWinModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  if (!job) return null
  return <Modal level={level} size="xl" tall onClose={s.close} title="Billed and paid" sub={job.name} bodyClass="bg-canvas p-5 max-sm:p-3"><MoneyTab job={job} /></Modal>
}

/** everything open on the project in its own window — Mine · Everyone · Done */
export function WhatsOpenModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  if (!job) return null
  return <Modal level={level} size="lg" tall onClose={s.close} title="Open on this project" sub={job.name} bodyClass="bg-canvas p-4 max-sm:p-2"><WhatsOpen job={job} setTab={() => s.close()} /></Modal>
}
/** the scope of work and all the orders, each in its own window (from the ··· menu) */
export function ScopeWinModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  if (!job) return null
  return <Modal level={level} size="xl" tall onClose={s.close} title="Scope of work" sub={job.name} bodyClass="bg-canvas p-5 max-sm:p-3"><ScopeTab job={job} /></Modal>
}
export function OrdersWinModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  if (!job) return null
  return <Modal level={level} size="xl" tall onClose={s.close} title="Materials" sub={job.name} bodyClass="bg-canvas p-5 max-sm:p-3"><MaterialsTab job={job} onScope={() => { s.close(); s.open({ t: 'scopewin', jobId }) }} /></Modal>
}

/** files and history, each in its own window */
export function FilesModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  if (!job) return null
  return <Modal level={level} size="lg" tall onClose={s.close} title="Files and photos" sub={job.name}><FilesTab job={job} /></Modal>
}
export function HistoryModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  if (!job) return null
  return <Modal level={level} size="lg" tall onClose={s.close} title="History" sub={`${job.name} · ${historyOf(s, job.id).length} entries`}><HistoryTab job={job} /></Modal>
}

/** one room in its own window — its walls and floors, the daily log, its photos. Close it, you're where you were */
export function RoomModal({ jobId, room, view, surface, level }: { jobId: string; room?: string; view?: any; surface?: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const r = (s.rooms[jobId] || []).find((x) => x.name === room) || (s.rooms[jobId] || [])[0]
  if (!job || !r) return null
  const inField = IN_FIELD_STAGES.includes(job.stage)
  const n = r.surfaces.length
  const sf = r.surfaces.reduce((t, x) => t + (x.sf || 0), 0)
  return (
    <Modal level={level} size="lg" onClose={s.close} title={r.name} sub={[job.name, inField ? `${roomPct(r)}% installed` : `${n} ${n === 1 ? 'wall or floor' : 'walls and floors'}`, sf ? `${sf.toLocaleString('en-US')} SF` : ''].filter(Boolean).join(' · ')} bodyClass="bg-canvas p-0">
      <RoomBody job={job} name={r.name} tab={view === 'log' || view === 'photos' ? view : undefined} surface={surface} />
    </Modal>
  )
}

/* ================= a printable scope of work, in Cobblestone's document style (job/scopedoc) ================= */
export function ScopeDocModal({ jobId, estId, print, level }: { jobId: string; estId?: string; print?: boolean; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const doc = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { if (print) { const t = setTimeout(() => printNode(doc.current, `${s.jobs[jobId]?.name || ''} · Scope of work`), 350); return () => clearTimeout(t) } }, [print])
  const rooms = estId ? [] : s.rooms[jobId] || []
  const est = estId ? s.estimates.find((e) => e.id === estId) : s.estimates.find((e) => e.jobId === jobId && e.status === 'approved')
  if (!job) return null
  const fromEst = !rooms.length && est ? scopeRev(est) : undefined
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title="Scope of work"
      sub={`${job.name}. What we install, room by room`}
      bodyClass="bg-wash px-8 py-6 max-sm:px-3"
      footer={
        <>
          <span className="text-[0.8125rem] text-muted">{fromEst ? `From estimate ${est!.id}, revision ${fromEst.n}` : `From the project’s rooms and surfaces${est ? ` · estimate ${est.id}` : ''}`}</span>
          <Button className="ml-auto" variant="primary" icon={<Printer />} onClick={() => printNode(doc.current, `${job.name} · Scope of work`)}>Print</Button>
        </>
      }
    >
      <ScopeDoc jobId={jobId} estId={estId} innerRef={doc} />
    </Modal>
  )
}
