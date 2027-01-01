/* The project's window. The same from everywhere: the job on the green, its parts beside it (job/board). */
import { pageOfJob } from '../clientlink'
import { unreadOf, whoSaid } from '../jobchat'
import * as React from 'react'
import { ChevronDown, ChevronLeft, Copy, MapPinned, MessageCircle, MoreHorizontal, Pencil, Plus, Printer, Trash2, Eye } from 'lucide-react'
import { useStore, historyOf, meOf, type Store } from '@/tileos/store'
import { Button, Avatar, WIN_TITLE, CloseButton } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuSep, WinCtx } from '@/tileos/components/ui/overlay'
import { Stone } from '@/tileos/components/ui/stone'
import { addToRounds } from '../rounds'
import { cn } from '@/tileos/lib/utils'
import { printNode } from '@/tileos/lib/print'
import { PEOPLE, fmtMoney, roleDef, runsJobs, type Job, type PersonKey } from '@/tileos/data/model'
import { useQbEstimates, qbOfJob, qbCat } from '../qbestlist'
import { floorsOf, roomPct } from '@/tileos/data/jobs'
import { IN_FIELD_STAGES } from '../steps'
import { installerOf } from '../upcoming'
import { FilesTab, HistoryTab } from './files'
import { PricingWorkspace } from '../pricing'
import { ScopeTab } from './scope-tab'
import { projectStatus } from '../statuses'
import { ProjectBoard, RoomBody, partAt, partsOf, viewFromTab, tabFromLink, trackOfStep, seesMoney, type BoardView, type BoardTab, type Part } from './board'
import { type OpenTrack } from './standing'
import { tracksFor, bookingOf, TRACKS, type TrackKey } from '../tracks'
import { ScopeDoc, scopeRev } from './scopedoc'
import { md, isoFromLabel } from '@/tileos/lib/today'
import { mapsTo } from '@/tileos/lib/route'
import { directionsTo } from '../pin'
import { StageNow } from './stageline'
import { PartHead } from './kit'
import { DesignerPick, StorePick } from './details'
import { WhoCard } from './whocard'
import { FitLine } from '@/tileos/components/ui/fit'
import { designerOf } from '@/tileos/data/directory'
import { tileStoreOf } from '../tiles'
import { ipoStatus } from '../postand'
import { ipoTotal, soldOf } from '../poratio'
import { withHim } from '../pocheck'
import { qbScopeReady } from '../qbscope'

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
/* (Dec 29, 9:42, Jacob: "the whole project page, when you open it up, it doesn't match the whole thing from top to bottom.
   The bars, the top bar, all the options there") One window, from everywhere, drawn like an opened estimate or a PO: the job on
   Cobblestone's green, where it is in one line, and its parts as one menu; beside it, the part you're on, with nothing over it
   but its name. A phone: the same green on top, the parts in one line under the name */
export function ProjectWindow({ id, tab: initial, level }: { id: string; tab?: string; level: number }) {
  const s = useStore()
  const job = s.jobs[id]
  const st = useProjectState(job, initial)
  if (!job) return null
  const pricing = ['request', 'estimating', 'proposal', 'followup'].includes(job.stage)
  const parts = pricing ? [] : partsOf(s, job)
  const at = partAt(parts, st.tab)
  const pick = (t: BoardTab) => { st.setView(null); if (t !== 'stands') st.setOpen(null); st.setTab(t) }
  const cur = parts.find((p) => p.key === at)
  /* the line on top: the part that's open puts its own count and buttons there (kit, PaperBar) */
  const [head, setHead] = React.useState<HTMLElement | null>(null)
  /* (Dec 29) its chat, beside the green like its other parts (a phone: the whole screen) */
  const chat = st.view?.t === 'chat'
  return (
    <Modal level={level} size="full" tall onClose={s.close} title={job.name} ownHead asideClass="w-[20rem] max-lg:hidden"
      aside={<Side job={job} parts={parts} at={at} onPick={pick} chatOn={chat} onChat={() => st.setView(chat ? null : { t: 'chat' })} />}
      header={
        <>
          <Top job={job} parts={parts} at={at} onPick={pick} />
          <div className="flex min-h-[4.5rem] items-center gap-4 px-7 max-lg:hidden" data-stands-head>
            <h2 className={cn(WIN_TITLE, 'shrink-0')} data-part-title>{chat ? 'Chat' : cur?.label || headStatus(s, job).label}</h2>
            {chat && <span className="min-w-0 text-[0.9375rem] text-muted" data-chat-people>{whoSaid(s, job.id)}</span>}
            <div ref={setHead} className="flex min-w-0 flex-1 items-center" data-part-tools />
            <CloseButton onClick={s.close} />
          </div>
        </>
      }
      bodyClass="overflow-hidden"
    >
      {pricing ? <div className="scroll-soft h-full overflow-y-auto px-7 pb-7 max-sm:p-4"><PricingWorkspace job={job} /></div>
        : <PartHead.Provider value={head}><ProjectBoard job={job} open={st.open} setOpen={st.setOpen} view={st.view} setView={st.setView} onStep={st.onStep} tab={at} setTab={st.setTab} /></PartHead.Provider>}
    </Modal>
  )
}

/* ---------------- the green: whose it is, where it is, its parts ---------------- */
const ACT = 'inline-flex h-10 items-center justify-center gap-2 rounded-full bg-white/[.12] px-4 text-[0.875rem] font-semibold text-ink transition-colors hover:bg-white/20 [&_svg]:h-4 [&_svg]:w-4'
const DOT = 'relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[.12] text-ink transition-colors hover:bg-white/20 [&>svg]:h-[1.125rem] [&>svg]:w-[1.125rem]'
type SideProps = { job: Job; parts: Part[]; at: BoardTab; onPick: (t: BoardTab) => void; chatOn?: boolean; onChat?: () => void }
/** what can be done with the whole job: add something to it, its messages, and the rest under ··· */
function useActs(job: Job) {
  const s = useStore(), role = s.role, me = meOf(role)
  const pricing = ['request', 'estimating', 'proposal', 'followup'].includes(job.stage)
  const unread = unreadOf(s, job.id)
  const canEdit = runsJobs(role)
  return {
    unread, chat: pricing ? undefined : () => s.open({ t: 'chat', jobId: job.id }),
    add: pricing || ['accounting', 'client', 'crew'].includes(role) ? undefined : () => s.open({ t: 'new', jobId: job.id }),
    more: canEdit ? (trigger: React.ReactNode) => (
      <Menu align="end" width={260} trigger={trigger}>
        {/* (Dec 24, 22:05, Jacob: "why can't we have edit?") one Edit: its details, and where it's up to, in one window */}
        {canEdit && <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => s.open({ t: 'editproject', id: job.id })} data-project-edit>Edit project</MenuItem>}
        {/* (Dec 22, Jacob: "how do I add it to my list to go visit?") a stop on today's route */}
        {['owner', 'pm', 'site'].includes(role) && <MenuItem icon={<MapPinned className="h-4 w-4" />} onSelect={() => addToRounds(me, job.id)} data-project-visit-today>Visit today</MenuItem>}
        {/* (Dec 31) the builder's own page, or this project's (a private customer's) */}
        {canEdit && seesMoney(role) && !pricing && pageOfJob(s, job) && <MenuItem icon={<Eye className="h-4 w-4" />} onSelect={() => s.open({ t: 'clientpage', ...pageOfJob(s, job)! })} data-project-theirs>What {'client' in pageOfJob(s, job)! ? s.clients[job.clientId]?.name || 'the client' : 'the client'} sees</MenuItem>}
        {/* (Dec 24, Jacob: "I want to duplicate the project") the same client, designer, tile store and scope of work */}
        {canEdit && <MenuItem icon={<Copy className="h-4 w-4" />} onSelect={() => s.open({ t: 'dupproject', id: job.id })} data-project-duplicate>Duplicate</MenuItem>}
        {['owner', 'pm'].includes(role) && <><MenuSep /><MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => s.open({ t: 'delete', kind: 'job', id: job.id })}>Delete</MenuItem></>}
      </Menu>
    ) : undefined,
  }
}
const Unread = ({ n }: { n: number }) => (n ? <span className="inline-flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-[#f7f4ed] px-1 text-[0.6875rem] font-bold text-forest-800" data-project-unread>{n}</span> : null)
/** its address, once: what it says beyond the job's name; a tap opens Google Maps */
function Where({ job, className }: { job: Job; className?: string }) {
  const words = addressBeyond(job.name, job.address) || (!job.address && job.pin ? 'Google Maps pin' : '')
  return words ? <a href={job.address ? mapsTo(job.address) : directionsTo(job)} target="_blank" rel="noopener noreferrer" className={cn('block break-words text-[0.9375rem] leading-snug text-muted hover:text-ink hover:underline', className)} title="Open in Google Maps" data-project-map>{words}</a> : null
}
function Side({ job, parts, at, onPick, chatOn, onChat }: SideProps) {
  const win = React.useContext(WinCtx), a = useActs(job)
  return (
    <div className="on-green relative flex h-full flex-col overflow-hidden bg-forest-700" data-project-side>
      <Stone className="-bottom-[12%] -left-24 aspect-[125/131] h-[46%]" />
      <div className="relative shrink-0 px-6 pt-6">
        {win?.back && <button type="button" onClick={win.close} className="-ml-1.5 mb-2 inline-flex h-8 items-center gap-0.5 rounded-full pl-1 pr-3 text-[0.875rem] font-semibold text-ink-2 hover:bg-white/10 hover:text-ink" data-back><ChevronLeft className="h-[1.125rem] w-[1.125rem]" />Back</button>}
        <div className="break-words font-display text-[1.5rem] font-bold leading-[1.15] tracking-[-0.02em] text-ink" data-win-job>{job.name}</div>
        <Where job={job} className="mt-1.5" />
        <div className="mt-4 flex items-center gap-2">
          {a.add && <button type="button" onClick={a.add} className={cn(ACT, 'flex-1 px-3')} data-project-add><Plus />Add</button>}
          {a.chat && <button type="button" onClick={onChat || a.chat} aria-pressed={!!chatOn} className={cn(ACT, 'flex-1 px-3', chatOn && 'on-paper bg-[#f7f4ed] text-ink hover:bg-[#f7f4ed]')} data-project-messages><MessageCircle />Chat{!chatOn && <Unread n={a.unread} />}</button>}
          {a.more?.(<button type="button" aria-label="More for this project" className={DOT} data-project-more><MoreHorizontal /></button>)}
        </div>
      </div>
      <div className="scroll-green relative mt-4 min-h-0 flex-1 overflow-y-auto">
        {parts.length > 0 && <div className="px-6 pb-3"><StageNow job={job} onTab={onPick} /></div>}
        <nav role="tablist" aria-orientation="vertical" className="flex flex-col gap-0.5 px-3" data-board-tabs>
          {parts.map((p) => {
            const on = p.key === at && !chatOn, Icon = p.icon
            return (
              <button key={p.key} type="button" role="tab" aria-selected={on} data-tab={p.key} onClick={() => onPick(p.key)}
                className={cn('flex min-h-[2.25rem] w-full items-center gap-3 rounded-[0.75rem] px-3 text-left text-[0.9375rem] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60', on ? 'on-paper bg-[#f7f4ed] font-semibold text-ink' : 'font-medium text-ink-2 hover:bg-white/[.07] hover:text-ink')}>
                <Icon className={cn('h-[1.125rem] w-[1.125rem] shrink-0', !on && 'opacity-70')} strokeWidth={1.8} />{p.label}
              </button>
            )
          })}
        </nav>
        <Facts job={job} pricing={!parts.length} onTab={onPick} className="px-6 pb-4 pt-3.5" />
      </div>
    </div>
  )
}
/** a phone, a tablet: the same, on top */
function Top({ job, parts, at, onPick }: SideProps) {
  const win = React.useContext(WinCtx), a = useActs(job)
  const [more, setMore] = React.useState(false)
  /* four in the line, whole words; the rest under More, which says the one you're on */
  const first = parts.length > 5 ? parts.slice(0, 4) : parts, rest = parts.slice(first.length), other = rest.find((p) => p.key === at)
  const tab = (on: boolean) => cn('relative inline-flex h-11 min-w-0 items-center gap-1 whitespace-nowrap text-[0.9375rem] font-semibold transition-colors', on ? 'text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-[0.1875rem] after:rounded-t-full after:bg-[#f7f4ed]' : 'text-muted')
  return (
    <div className="on-green relative overflow-hidden bg-forest-700 pt-[max(0.75rem,env(safe-area-inset-top,0px))] lg:hidden" data-project-top>
      <Stone className="-right-20 -top-10 h-64 w-64" />
      <div className="relative flex items-center gap-2 px-3">
        <button type="button" onClick={() => (win?.slide ? win.slide() : win?.close())} aria-label={win?.back ? 'Back' : 'Close'} className={cn(DOT, 'bg-transparent')} {...(win?.back ? { 'data-back': '' } : { 'data-close': '' })} data-page-back><ChevronLeft className="!h-6 !w-6" /></button>
        <div className="min-w-0 flex-1 break-words font-display text-[1.25rem] font-bold leading-[1.15] tracking-[-0.02em] text-ink" data-win-job>{job.name}</div>
        {a.chat && <button type="button" onClick={a.chat} aria-label={`Messages${a.unread ? `, ${a.unread} new` : ''}`} className={DOT} data-project-messages><MessageCircle />{a.unread > 0 && <span className="absolute -right-0.5 -top-0.5"><Unread n={a.unread} /></span>}</button>}
        {a.add && <button type="button" onClick={a.add} aria-label="Add to this project" className={DOT} data-project-add><Plus /></button>}
        {a.more?.(<button type="button" aria-label="More for this project" className={DOT} data-project-more><MoreHorizontal /></button>)}
      </div>
      <div className="relative mt-1 flex min-h-7 items-center gap-3 px-5">
        <Where job={job} className="min-w-0 flex-1" />
        <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="ml-auto inline-flex min-h-9 shrink-0 items-center gap-1 text-[0.9375rem] font-semibold text-ink" data-project-details>Details<ChevronDown className={cn('h-4 w-4 transition-transform', more && 'rotate-180')} /></button>
      </div>
      {more && <Facts job={job} pricing={!parts.length} onTab={onPick} className="relative px-5 pb-1 pt-1.5" />}
      {parts.length > 0 && <div className="relative px-5 pt-3"><StageNow job={job} onTab={onPick} /></div>}
      {parts.length > 0 ? (
        <div role="tablist" className="relative mt-1.5 flex justify-between gap-3 px-5 sm:justify-start sm:gap-8" data-board-tabs>
          {first.map((p) => <button key={p.key} type="button" role="tab" aria-selected={p.key === at} data-tab={p.key} onClick={() => onPick(p.key)} className={tab(p.key === at)}>{p.short}</button>)}
          {rest.length > 0 && (
            <Menu align="end" width={240} trigger={<button type="button" role="tab" aria-selected={!!other} className={tab(!!other)} data-tab-more>{other?.short || 'More'}<ChevronDown className="h-4 w-4" /></button>}>
              {rest.map((p) => { const Icon = p.icon; return <MenuItem key={p.key} icon={<Icon className="h-4 w-4" />} checked={p.key === at} onSelect={() => onPick(p.key)} data-tab={p.key}>{p.label}</MenuItem> })}
            </Menu>
          )}
        </div>
      ) : <div className="h-4" />}
    </div>
  )
}

/** where the project stands, in one plain word: the same words as the Projects list */
function headStatus(s: Store, job: Job): { label: string } { return { label: projectStatus(s, job).label } }

/** the address, only what it says beyond the project's name: "12 Maple Pl" named "12 Maple PL" says nothing more (not
 *  shown twice); "12 Maple Pl, Lakewood NJ" says "Lakewood NJ" */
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
/** (Dec 25, Jacob: "who the installer is… are you kidding me?") the facts, each with its name. (Dec 29, 10:16, Jacob: "I like everything is
 *  1 row, nice, clean. It's missing designer. It's missing some important fields there. Display it. If there isn't, then keep it empty,
 *  but display the fields") Every one of them, always, one row each. A tap opens it, or fills it in */
const VAL = 'flex min-h-[1.625rem] w-full min-w-0 items-center gap-1.5 rounded-md text-left text-[0.9375rem] leading-[1.625rem] max-lg:min-h-9 max-lg:text-[1rem] text-ink outline-none enabled:hover:underline focus-visible:ring-2 focus-visible:ring-white/60'
function Facts({ job, pricing, className, onTab }: { job: Job; pricing?: boolean; className?: string; onTab?: (t: BoardTab) => void }) {
  const s = useStore(), role = s.role
  /* (Dec 25, Jacob: "once you go into the job, you don't have the estimate") what's approved in QuickBooks, in all, one
     number; a tap: the estimate, or the list of them */
  const qb = useQbEstimates(), money = roleDef(role).nav.includes('money') || roleDef(role).nav.includes('estimates')
  const mine = money && qb.state === 'ok' ? qbOfJob(job, qb.list) : [], yes = mine.filter((e) => qbCat(e) === 'approved'), est = (!pricing ? yes[0] : undefined) || mine[0]
  const sold = money && !est && !pricing ? soldOf(s, job.id).sold : 0
  const crew = (installerOf(s, job) || job.crew) as PersonKey | undefined
  const over = ['closeout', 'complete'].includes(job.stage), office = runsJobs(role), seesPos = money || roleDef(role).nav.includes('pos')
  const canPick = !['client', 'crew'].includes(role) && !over
  const designer = designerOf(s.designers, job), store = tileStoreOf(s, job.id)
  /* his PO: the ones out, or the one on its way (a draft with something in it) */
  const pos = s.ipos.filter((p) => p.jobId === job.id && p.status !== 'Rejected'), out = pos.filter((p) => p.status !== 'Draft'), draft = pos.find((p) => p.status === 'Draft' && (withHim(p) || ipoTotal(p) > 0)), po = out.length ? out : draft ? [draft] : []
  const book = pricing ? undefined : bookingOf(s, job), dates = pricing ? '' : datesOf(s, job)
  const empty = (can: boolean) => <span className="text-muted" data-fact-empty>{can ? 'Add' : '–'}</span>
  const row = (name: string, value: React.ReactNode) => (
    <div className="contents" data-fact={name}>
      <dt className="text-[0.8125rem] leading-[1.625rem] text-muted max-lg:text-[0.9375rem]">{name}</dt>
      <dd className="m-0 min-w-0">{value}</dd>
    </div>
  )
  const val = (value: React.ReactNode, onClick?: () => void, attrs: Record<string, string> = {}) => <button type="button" disabled={!onClick} onClick={onClick} className={VAL} {...attrs}>{value}</button>
  return (
    <dl className={cn('grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-x-3', className)} data-project-facts>
      {/* (Dec 29, 18:54, Jacob: "if you click on it, should it give you like WhatsApp, call?") a name: how to reach him, and Change */}
      {row('Customer', <WhoCard job={job} kind="customer" trigger={<button type="button" className={VAL} data-project-client=""><FitLine text={job.client} /></button>} />)}
      {row('Designer', designer ? <WhoCard job={job} kind="designer" trigger={<button type="button" className={VAL} data-project-designer={designer.id}><FitLine text={designer.name} /></button>} /> : office ? <DesignerPick job={job} trigger={<button type="button" className={VAL} data-project-designer="none">{empty(true)}</button>} /> : val(empty(false)))}
      {row('Tile store', store ? <WhoCard job={job} kind="store" trigger={<button type="button" className={VAL} data-project-store={store}><FitLine text={store} /></button>} /> : office ? <StorePick job={job} trigger={<button type="button" className={VAL} data-project-store="none">{empty(true)}</button>} /> : val(empty(false)))}
      {money && row('Estimate', est
        ? val(<span className="tnum">{fmtMoney(yes.length ? yes.reduce((n, x) => n + x.total, 0) : est.total)}{mine.length > 1 && <span className="text-muted"> · {mine.length}</span>}</span>, () => s.open({ t: 'qbest', id: est.id, ids: mine.map((x) => x.id), all: mine.length > 1 }), { 'data-project-estimate': est.id })
        : sold ? val(<span className="tnum">{fmtMoney(sold)}</span>, onTab && seesMoney(role) ? () => onTab('billing') : undefined, { 'data-project-estimate': 'sold' })
        : val(empty(office && qbScopeReady()), office && qbScopeReady() ? () => s.open({ t: 'qbscope', jobId: job.id }) : undefined, { 'data-project-estimate': 'none' }))}
      {!pricing && row('Installer', crew && PEOPLE[crew]
        ? <WhoCard job={job} kind="crew" trigger={<button type="button" className={VAL} data-project-installer={crew}><span className="on-paper inline-flex shrink-0"><Avatar who={crew} size={20} /></span><FitLine text={PEOPLE[crew].short} /></button>} />
        : val(empty(canPick), canPick ? () => s.open({ t: 'installerwin', jobId: job.id }) : undefined, { 'data-project-installer': 'none' }))}
      {!pricing && seesPos && row(po.length > 1 ? 'POs' : 'PO', po.length
        ? val(<span className="whitespace-nowrap tnum">{fmtMoney(po.reduce((n, p) => n + ipoTotal(p), 0))}<span className="text-muted"> · {po.length > 1 ? po.length : ipoStatus(po[0]).label}</span></span>, () => s.open({ t: 'ipo', id: po[po.length - 1].id }), { 'data-project-po': po[0].id })
        : val(empty(office && money && !over), office && money && !over ? () => s.open({ t: 'book', jobId: job.id, ...(crew ? { crew } : {}) }) : undefined, { 'data-project-po': 'none' }))}
      {!pricing && row('Dates', val(dates ? <span className="whitespace-nowrap">{dates}</span> : empty(office && !over), book && canPick ? () => s.open({ t: 'booking', id: book.id }) : office && !over ? () => s.open({ t: 'editproject', id: job.id }) : undefined, { 'data-project-dates': '' }))}
    </dl>
  )
}
/** the scope of work and all the orders, each in its own window (from the ··· menu) */
export function ScopeWinModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  if (!job) return null
  return <Modal level={level} size="xl" tall onClose={s.close} title="Scope of work" sub={job.name} bodyClass="bg-canvas p-5 max-sm:p-3"><ScopeTab job={job} /></Modal>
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
