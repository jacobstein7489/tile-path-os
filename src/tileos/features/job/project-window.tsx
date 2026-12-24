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
import { backFromProject } from './back'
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
import { md, dayShort, daysBetween, TODAY } from '@/tileos/lib/today'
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
  const st = useProjectState(job, initial)
  const pricing = ['request', 'estimating', 'proposal', 'followup'].includes(job.stage)
  return (
    /* (Dec 23, v20) its own paper box on the stone, its name big at the top of it */
    <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white shadow-card" data-project-page>
      <ProjectHeader job={job} mode="page" pricing={pricing} onChat={() => st.setView({ t: 'chat' })} onMoney={() => { st.setView(null); st.setTab('billing') }} onTab={(t) => { st.setView(null); st.setTab(t) }} />
      {pricing ? <div className="p-6"><PricingWorkspace job={job} /></div> : (
        <>
          <div className="h-[min(48rem,calc(100dvh-14rem))] min-h-[24rem]"><ProjectBoard job={job} open={st.open} setOpen={st.setOpen} view={st.view} setView={st.setView} onStep={st.onStep} tab={st.tab} setTab={st.setTab} /></div>
        </>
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
/** (Dec 10) a thing about the project, clear: its name small in gray, it under ("Tile store" / "Infinity Tiles") — a
 *  tap opens it. Not there yet: "Not picked yet", in gray (a tap picks it, for whoever can) */
const FACT = 'group/fact flex min-w-0 flex-col text-left'
const FACT_NAME = 'block text-[0.75rem] leading-4 text-muted'
const FACT_VAL = 'mt-0.5 block min-w-0 break-words text-[0.875rem] font-medium leading-5 text-ink max-sm:text-[0.8125rem] max-sm:leading-[1.125rem]'
const FACT_NONE = 'mt-0.5 block text-[0.875rem] leading-5 text-faint max-sm:text-[0.8125rem] max-sm:leading-[1.125rem]'
function Fact({ name, value, none = 'Not picked yet', onClick, href, mark, title }: { name: string; value?: React.ReactNode; none?: string; onClick?: () => void; href?: string; mark: string; title?: string }) {
  const tap = !!(onClick || href)
  /* (Dec 24, Jacob: "if there's an address, make sure it's on one line") one line, whole words */
  const inner = <><span className={FACT_NAME}>{name}</span>{value ? (typeof value === 'string' ? <FitLine text={value} className={cn(FACT_VAL, 'max-w-[18rem]', tap && 'transition-colors group-hover/fact:text-brand-700')} /> : <span className={cn(FACT_VAL, tap && 'transition-colors group-hover/fact:text-brand-700')}>{value}</span>) : <span className={cn(FACT_NONE, tap && 'transition-colors group-hover/fact:text-brand-700')}>{none}</span>}</>
  const at = { [mark]: '', title }
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className={FACT} {...at}>{inner}</a>
  if (onClick) return <button type="button" onClick={onClick} className={FACT} {...at}>{inner}</button>
  return <div className={FACT} {...at}>{inner}</div>
}

/** (Dec 24) the job's tile store, picked right on its line: from the stores, or a new one typed in */
function StorePick({ job, trigger }: { job: Job; trigger: React.ReactNode }) {
  const s = useStore()
  const active = s.suppliers.filter((x) => !s.inactive.includes('supplier:' + x.name))
  const stores = Array.from(new Set([...active.filter((x) => sellsTile(x)), ...active.filter((x) => !sellsTile(x))].map((x) => x.name)))
  const set = (name: string) => {
    const n = name.trim()
    if (!n) return
    s.commit((st) => {
      const x = st.jobs[job.id]
      if (!x) return
      x.tileStore = n
      addHist(st, job.id, { who: meOf(st.role), kind: 'material', title: `Tile from ${n}` })
    }, `Tile from ${n}`)
  }
  return (
    <SearchSelect label="Tile store" value="" trigger={trigger} width={320} search options={stores.map((v) => ({ key: v, label: v }))} onChange={set}
      searchPlaceholder="Type a store" onCreate={set} createLabel={(t) => `Use “${t}”`} addLabel="Add a new tile store" />
  )
}

/** the header, the same as an estimate's: the name, the client and the address, the installer; on the right the
 *  conversation, + Add and ···. Under it where it's up to, in words. No money up here — it's in Billing. */
export function ProjectHeader({ job, mode, pricing, onChat, onMoney, onClose, onTab }: { job: Job; mode: 'modal' | 'page'; pricing?: boolean; onChat?: () => void; /** the contract opens the Billing tab */ onMoney?: () => void; /** (Dec 4) a computer: its ✕ in line with Messages, + Add and ··· — the same height, the same row */ onClose?: () => void; /** (Dec 10) a stage opened on the line: one of the project's tabs (Progress, Billing, To do) */ onTab?: (t: BoardTab) => void }) {
  const s = useStore()
  const role = s.role
  const status = headStatus(s, job)
  const crew = installerOf(s, job) || (job.crew as PersonKey | undefined)
  const me = meOf(role)
  const msgs = s.messages[job.id] || []
  const unread = msgs.slice(s.seen?.[`${job.id}|${me}`]?.n || 0).filter((m) => m.who !== me).length
  const canEdit = ['owner', 'pm', 'office', 'estimator'].includes(role)
  /* ··· holds only what changes the project itself — everything else is on the project, one tap away. The office
     says where it's up to straight out: the client, where it stands, who's on it — no going through its steps */
  const setsWhere = ['owner', 'pm', 'office'].includes(role)
  const more = (canEdit || ['owner', 'pm'].includes(role)) ? (
    <Menu align="end" width={280} trigger={<Button size="sm" aria-label="More for this project" icon={<MoreHorizontal />} className="max-sm:h-9 max-sm:w-9 max-sm:rounded-full max-sm:border-transparent max-sm:bg-wash-2 max-sm:px-0 max-sm:shadow-none md:h-9 md:w-9 md:rounded-full md:px-0" />}>
      {setsWhere && <MenuItem icon={<ListChecks className="h-4 w-4" />} onSelect={() => s.open({ t: 'catchup', id: job.id })}>Update where it’s up to</MenuItem>}
      {/* (Dec 22, Jacob: "how do I add it to my list to go visit?") a stop on today's route */}
      {['owner', 'pm', 'site'].includes(role) && <MenuItem icon={<MapPinned className="h-4 w-4" />} onSelect={() => addToRounds(me, job.id)} data-project-visit-today>Visit today</MenuItem>}
      {canEdit && <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => s.open({ t: 'editproject', id: job.id })}>Change the project’s details</MenuItem>}
      {/* (Dec 24, Jacob: "I want to duplicate the project") the same client, designer, tile store and scope of work */}
      {canEdit && <MenuItem icon={<Copy className="h-4 w-4" />} onSelect={() => s.open({ t: 'dupproject', id: job.id })} data-project-duplicate>Duplicate this project</MenuItem>}
      {/* the same project twice (an estimate brought in, and the project): one of them, joined into the other */}
      {['owner', 'pm'].includes(role) && <><MenuSep /><MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => s.open({ t: 'delete', kind: 'job', id: job.id })}>Delete this project…</MenuItem></>}
    </Menu>
  ) : null
  /* (Dec 9, 22:47) no address yet, a Google Maps pin: it says so, and opens it */
  const meta = [job.client, addressBeyond(job.name, job.address) || (!job.address && job.pin ? 'Google Maps pin' : '')]
  const designer = designerOf(s.designers, job)
  /* the job's own person (and the designer): a tap opens them, to change them or take them off */
  const canPeople = !['client', 'crew'].includes(role)
  const statusChip = status.onClick
    ? <button onClick={status.onClick} className="min-w-0"><Status tone={status.tone} plain={status.tone !== 'bad'}>{status.label}</Status></button>
    : <Status tone={status.tone} plain={status.tone !== 'bad'} className="min-w-0">{status.label}</Status>
  const hold = !pricing && job.hold
  /* (Dec 9, 23:39) the tile store and the designer, always said — not there yet: "Not picked yet" (a tap picks it) */
  const store = tileStoreOf(s, job.id)
  const storeInfo = store ? supplierNamed(s.suppliers, store) : undefined
  const pick = canEdit ? () => s.open({ t: 'editproject', id: job.id }) : undefined
  const contact = job.contacts?.[0]
  return (
    <div className={cn('relative bg-white px-5 pb-3 pt-3 max-sm:px-4 max-sm:pt-3', mode === 'page' && 'lg:px-6 lg:pt-3')} data-stands-head>
      {mode === 'page' && <BackLink job={job} />}
      {/* the name — on the right the conversation, + Add (the same window as + New) and ···. Room on its right for the
          window's own ✕ (a phone's is on this line); everything under it goes the whole width */}
      <div className={cn('flex min-w-0 items-center gap-2.5', mode === 'modal' && !onClose && 'pr-10 max-sm:pr-0')}>
        <h2 className={cn(mode === 'page' ? 'font-display text-[2rem] font-bold leading-[1.06] tracking-[-0.025em] text-ink max-sm:text-[1.5rem]' : WIN_TITLE, 'min-w-0 break-words')} {...(mode === 'page' ? { 'data-page-title': '' } : {})}>{job.name}</h2>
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
      {/* (Dec 10) who it's for, who to call, where, who installs it, where the tile comes from, the designer — each one
          clear: its name small and gray, it under. A tap on one opens it. Nothing cut off: a long one wraps */}
      <div className="mt-2.5 grid min-w-0 grid-cols-3 gap-x-3 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-9 sm:gap-y-2.5" data-project-meta>
        <Fact name="Client" value={meta[0]} onClick={() => s.open({ t: 'customer', id: job.clientId })} mark="data-project-client" title="The client" />
        {/* this job's own person to call (the homeowner on a "Private customer" job) — a tap calls them on a phone */}
        {contact && (
          <div className={FACT} data-job-contact>
            <span className={FACT_NAME}>{contact.role?.trim() || 'Contact'}</span>
            <span className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-2">
              {canPeople
                ? <button type="button" onClick={() => s.open({ t: 'jobcontact', jobId: job.id, index: 0 })} className="min-w-0 break-words text-left text-[0.875rem] font-medium leading-5 text-ink hover:text-brand-700 max-sm:text-[0.8125rem]" title="Change or take off" data-job-contact-open>{contact.name}</button>
                : <span className="min-w-0 break-words text-[0.875rem] font-medium leading-5 text-ink max-sm:text-[0.8125rem]">{contact.name}</span>}
              {contact.phone && contact.phone.replace(/\D/g, '') !== contact.name.replace(/\D/g, '') && <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className="shrink-0 text-[0.8125rem] tnum text-brand-700 hover:underline">{contact.phone}</a>}
            </span>
          </div>
        )}
        {/* (Dec 8) tap it: Google Maps, there */}
        {meta[1] && <Fact name="Address" value={meta[1]} href={job.address ? mapsTo(job.address) : job.pin ? directionsTo(job) : mapsTo(meta[1])} mark="data-project-map" title="Open in Google Maps" />}
        {!pricing && (crew || !['closeout', 'complete'].includes(job.stage)) && <Fact name="Installer" value={crew ? PEOPLE[crew].short : undefined} onClick={crew || canPeople ? () => s.open({ t: 'installerwin', jobId: job.id }) : undefined} mark="data-project-installer" title="The installer" />}
        {/* (Dec 24, Jacob: "if I'm by the job and I'm trying to add a new designer, I shouldn't have to go to contacts and
            add and come back") not picked yet: picked right here — from the list, or a new one typed in */}
        {!pricing && (store || !canEdit
          ? <Fact name="Tile store" value={store || undefined} onClick={store ? (storeInfo ? () => s.open({ t: 'supplier', id: storeInfo.name }) : canEdit ? () => s.open({ t: 'supplierform', name: store }) : undefined) : pick} mark="data-project-store" title="Where the tile comes from" />
          : <StorePick job={job} trigger={<button type="button" className={FACT} data-project-store title="Where the tile comes from"><span className={FACT_NAME}>Tile store</span><span className={cn(FACT_NONE, 'transition-colors group-hover/fact:text-brand-700')}>Not picked yet</span></button>} />)}
        {(designer || !pricing) && (designer || !canEdit
          ? <Fact name="Designer" value={designer?.name} none={job.designerId === NO_DESIGNER ? 'None' : 'Not picked yet'} onClick={designer ? () => s.open({ t: 'designer', id: designer.id }) : pick} mark="data-project-designer" title="The designer" />
          : <DesignerPick job={job} trigger={<button type="button" className={FACT} data-project-designer title="The designer"><span className={FACT_NAME}>Designer</span><span className={cn(FACT_NONE, 'transition-colors group-hover/fact:text-brand-700')}>{job.designerId === NO_DESIGNER ? 'None' : 'Not picked yet'}</span></button>} />)}
      </div>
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
