/* The project's parts, one at a time, the whole width of the window: To do · Progress · Photos · Scope of work (room by
 * room: its details, its tiles with their pictures, every layout a tap away) · Tile and materials · Billing · People (the
 * installer and his PO too) · Documents. The menu to them is on the window's green (job/project-window). A room, the
 * conversation, a file open in the same place, with Back on top. */
import * as React from 'react'
import { PrintSheetsButton } from '../roomsheets'
import { Camera, ChartNoAxesColumnIncreasing, ChevronRight, ClipboardList, Folder, ListTodo, Package, ReceiptText, Users } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { TileImg, GroutDot } from '@/tileos/components/ui/swatch'
import { cn } from '@/tileos/lib/utils'
import { type Job } from '@/tileos/data/model'
import { tilesOf, GROUTS, roomPct } from '@/tileos/data/jobs'
import { surfacePct } from '@/tileos/data/jobs'
import { Thread, ConvoHead } from '../messages'
import { RoomDiary } from '../field'
import { DocPanel, PanelBar } from '../docview'
import { FilesTab, HistoryTab } from './files'
import { ScopeTab } from './scope-tab'
import { MaterialsTab } from './pos-tab'
import { MoneyTab } from './money-tab'
import { Stands, type OpenTrack } from './standing'
import { LayoutsBoard } from '../layout'
import { JobPart, type JobTab } from './details'
import { IN_FIELD_STAGES, stepsFor, takesTile } from '../steps'
import { lineWord } from '../progress'
import { ProgBar, PROG_WORD } from './kit'
import { tracksFor } from '../tracks'
import { ProgressTab, hasProgress } from './progress-tab'
import { PhotosTab } from './photos-tab'

/** something opened on the project: a room, the conversation, a file, the money… */
export type BoardView = null | { t: 'room'; name: string; tab?: RoomTab; /** a wall or floor to open right away */ surface?: string } | { t: 'chat' } | { t: 'file'; id: string } | { t: 'doc'; doc: string } | { t: 'files' } | { t: 'scope' } | { t: 'log' } | { t: 'orders' } | { t: 'money' } | { t: 'layouts' }

/** a link that opens something on the project right away (what happened, every wall and floor) */
export const viewFromTab = (tab?: string): BoardView => (tab === 'history' || tab === 'log' ? { t: 'log' } : null)

/** the track a step is on, opened on that step — for "Your turn", Today and a missing paper on the job side */
export function trackOfStep(s: Store, job: Job, k: string): OpenTrack {
  const t = tracksFor(s, job, stepsFor(s, job)).find((x) => x.steps.some((v) => v.key === k))
  return t ? { track: t.key, step: k } : null
}

/** what a room shows when it's open: its walls and floors, the crew's daily log for it, its photos */
export type RoomTab = 'surfaces' | 'log' | 'photos'
/** (Dec 3) one room, on one page — no tabs to work out: its walls and floors first (each with its tile and how far it is;
 *  tap one for its window), then day by day what the crew did in it, with the photos of each day */
export function RoomBody({ job, name, tab: tab0, surface }: { job: Job; name: string; tab?: RoomTab; surface?: string }) {
  const s = useStore()
  const r = (s.rooms[job.id] || []).find((x) => x.name === name)
  const days = React.useRef<HTMLDivElement>(null)
  /* opened for its log or its photos: straight to the days */
  React.useEffect(() => { if (tab0 === 'log' || tab0 === 'photos') days.current?.scrollIntoView({ block: 'start' }) }, [tab0])
  if (!r) return null
  const inField = IN_FIELD_STAGES.includes(job.stage)
  return (
    <div data-panel="room" data-room-open={r.name} className="flex min-h-[22rem] flex-col gap-5 px-5 py-4 max-sm:px-3">
      <section>
        <div className="mb-2 flex items-baseline gap-2"><h4 className="text-[1rem] font-semibold text-ink">Walls and floors</h4><span className="text-[0.8125rem] tnum text-muted">{r.surfaces.length}</span></div>
        <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white">
          {r.surfaces.map((x) => {
            const tile = tilesOf(job.id).find((t) => t.tag === x.tile)
            const g = x.grout || tile?.grout
            const stopped = ['blocked', 'waitmat', 'hold', 'unknown'].includes(x.state)
            const word = stopped ? 'Stopped' : inField ? lineWord(x, takesTile(x.name)) || 'Not started' : ''
            return (
              <button key={x.name} type="button" data-surface={x.name} onClick={() => s.open({ t: 'surface', jobId: job.id, room: r.name, surface: x.name })} className={cn('flex w-full min-w-0 items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left transition first:border-t-0 row-hover', surface === x.name && 'bg-wash')}>
                <TileImg tile={tile} size={34} radius={8} />
                <span className="min-w-0 flex-1">
                  {/* its name and its tile; under it its square feet and its grout (stopped: why, in red) */}
                  <span className="block break-words text-[0.90625rem] font-semibold leading-snug text-ink">{x.name}<span className="font-normal text-muted"> · {tile ? `${x.tile} ${tile.name}` : x.tile || 'no tile yet'}</span></span>
                  <span className="block break-words text-[0.8125rem] leading-snug text-muted">{stopped && x.reason ? <span className="font-medium text-bad-600">{x.reason} · </span> : null}{x.sf ? `${x.sf} SF` : ''}{g ? <>{x.sf ? ' · ' : ''}<GroutDot grout={g} size={10} className="mr-1 align-[-0.0625rem]" />{GROUTS[g]?.name || g}</> : ''}</span>
                </span>
                {word && (
                  <span className="flex shrink-0 items-center gap-2.5">
                    {!stopped && word !== 'Later' && <ProgBar pct={surfacePct(x)} className="w-14 max-sm:hidden" />}
                    <span className={cn(PROG_WORD, 'whitespace-nowrap', stopped ? 'font-medium text-bad-600' : word === 'Not started' || word === 'Later' ? 'font-normal text-muted' : '')}>{word}</span>
                  </span>
                )}
                <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
              </button>
            )
          })}
          {!r.surfaces.length && <div className="px-5 py-3 text-[0.875rem] text-muted">No walls or floors in this room yet.</div>}
        </div>
        {r.surfaces.some((x) => x.tile) && <div className="mt-2 flex justify-end"><PrintSheetsButton job={job} room={r.name} size="sm" variant="ghost" /></div>}
      </section>
      <section ref={days} data-room-days><RoomDiary job={job} room={r} log /></section>
    </div>
  )
}
function RoomOpen({ job, name, tab, surface, back }: { job: Job; name: string; tab?: RoomTab; surface?: string; back: () => void }) {
  const s = useStore()
  const r = (s.rooms[job.id] || []).find((x) => x.name === name)
  if (!r) return null
  const inField = IN_FIELD_STAGES.includes(job.stage)
  const p = roomPct(r)
  return (
    <div>
      <PanelBar title={r.name} sub={inField ? `${p}% installed · ${r.surfaces.filter((x) => x.state === 'done').length} of ${r.surfaces.length} done` : `${r.surfaces.length} ${r.surfaces.length === 1 ? 'wall or floor' : 'walls and floors'}`} onBack={back} back="Back to the project" />
      <RoomBody job={job} name={name} tab={tab} surface={surface} />
    </div>
  )
}


/* ---------------- something opened on the project, with Back on top ---------------- */
const FULL: string[] = ['chat', 'file', 'doc']
function InPlace({ job, view, back, setView }: { job: Job; view: NonNullable<BoardView>; back: () => void; setView: (v: BoardView) => void }) {
  const backLabel = 'Back to the project'
  const page = (title: string, body: React.ReactNode, sub?: string) => (
    <div data-panel={view.t}>
      <PanelBar title={title} sub={sub} onBack={back} back={backLabel} />
      <div className="px-5 py-4 max-sm:px-3">{body}</div>
    </div>
  )
  switch (view.t) {
    case 'room': return <RoomOpen key={`${view.name}|${view.surface || ''}`} job={job} name={view.name} tab={view.tab} surface={view.surface} back={back} />
    case 'chat': return (
      <div className="flex h-full min-h-0 flex-col" data-panel="chat">
        <ConvoHead jobId={job.id} onBack={back} backLabel={backLabel} />
        <div className="min-h-0 flex-1"><Thread jobId={job.id} outside={useStore.getState().role === 'client'} /></div>
      </div>
    )
    case 'file': return <DocPanel jobId={job.id} fileId={view.id} onBack={back} back={backLabel} />
    case 'doc': return <DocPanel jobId={job.id} doc={view.doc} onBack={back} back={backLabel} />
    case 'files': return page('Files and photos', <FilesTab job={job} />)
    case 'scope': return page('Scope of work', <ScopeTab job={job} />, 'every wall and floor. Its tile, grout and layout')
    case 'log': return page('What happened', <HistoryTab job={job} />)
    case 'orders': return page('Tile & materials', <MaterialsTab job={job} onScope={() => setView({ t: 'scope' })} />)
    case 'money': return page('Billing', <MoneyTab job={job} />, 'alongside the job the whole time. Billed, paid, the changes')
    /* on a phone the layouts open from the scope of work, with Back on top — no extra tab to slide to */
    case 'layouts': return page('Layouts', <LayoutsBoard job={job} />, 'every wall and floor, drawn to scale')
  }
}

/* ---------------- the body: what's going on now on the left, the job on the right ---------------- */
/** the project's parts, one at a time, each the full width: Where it stands (what's next, getting ready, the open
 *  issues) · Scope of work · Tiles · People · Documents. It opens on Where it stands. */
export type BoardTab = 'stands' | 'progress' | 'photos' | 'materials' | 'billing' | 'layouts' | JobTab
const LINK_TAB: Record<string, BoardTab> = {
  scope: 'scope', rooms: 'scope', walls: 'scope', layouts: 'scope', tiles: 'materials', materials: 'materials', orders: 'materials', pos: 'materials', deliveries: 'materials',
  money: 'billing', billing: 'billing', estimate: 'billing', people: 'people', files: 'files', docs: 'files', documents: 'files',
  /* the daily updates and how far it is */
  progress: 'progress', install: 'progress', diary: 'progress', updates: 'progress', daily: 'progress',
  /* (Dec 7) every photo and video on the project */
  photos: 'photos', media: 'photos', videos: 'photos', pictures: 'photos',
}
/** who sees the money — billing is its own tab, never on top of the work */
export const seesMoney = (role: string) => !['site', 'crew', 'client'].includes(role)
export const tabFromLink = (tab?: string, role: string = useStore.getState().role): BoardTab => {
  const t = (tab && LINK_TAB[tab]) || 'stands'
  return t === 'billing' && !seesMoney(role) ? 'stands' : t
}

export type Part = { key: BoardTab; label: string; /** on a phone */ short: string; icon: React.ElementType }
/** the project's parts for whoever is looking, in their order */
export function partsOf(s: Store, job: Job): Part[] {
  return [
    /* what's left on the project */
    { key: 'stands', label: 'To do', short: 'To do', icon: ListTodo },
    /* how far it is, room by room, and the daily updates day by day: once it's on site (or has an update) */
    ...(hasProgress(s, job) ? [{ key: 'progress' as BoardTab, label: 'Progress', short: 'Progress', icon: ChartNoAxesColumnIncreasing }] : []),
    { key: 'photos', label: 'Photos', short: 'Photos', icon: Camera },
    /* the scope, its tiles and its layouts: one page, room by room, like Cobblestone's own scope of work */
    { key: 'scope', label: 'Scope of work', short: 'Scope', icon: ClipboardList },
    /* what has to come to the job: each tile once, and our materials */
    { key: 'materials', label: 'Tile and materials', short: 'Materials', icon: Package },
    ...(seesMoney(s.role) ? [{ key: 'billing' as BoardTab, label: 'Billing', short: 'Billing', icon: ReceiptText }] : []),
    { key: 'people', label: 'People', short: 'People', icon: Users },
    { key: 'files', label: 'Documents', short: 'Docs', icon: Folder },
  ]
}
/** the one that's open: a link to one this login doesn't have goes to To do (the layouts are in the scope of work) */
export const partAt = (parts: Part[], tab: BoardTab): BoardTab => { const t = tab === 'layouts' ? 'scope' : tab; return parts.some((p) => p.key === t) ? t : 'stands' }

export function ProjectBoard({ job, open, setOpen, view, setView, onStep, tab, setTab }: {
  job: Job
  /** the track (and its step) open on Where it stands */
  open: OpenTrack
  setOpen: (o: OpenTrack) => void
  view: BoardView
  setView: (v: BoardView) => void
  /** open a step on its track (a missing paper on the job side → the step that gets it) */
  onStep?: (k: string) => void
  /** the part that's open (partAt) */
  tab: BoardTab
  setTab: (t: BoardTab) => void
}) {
  const top = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { top.current?.scrollTo?.({ top: 0 }) }, [view, tab])
  if (view) {
    const full = FULL.includes(view.t)
    return <div className={cn('h-full min-h-0 min-w-0 bg-wash', full ? 'flex flex-col' : 'scroll-soft overflow-y-auto')} data-board-main><InPlace job={job} view={view} back={() => setView(null)} setView={setView} /></div>
  }
  return (
    <div ref={top} data-board-tab={tab} className="scroll-soft h-full min-h-0 overflow-y-auto">
      <div data-side="job" className="w-full px-7 pb-[calc(2rem+env(safe-area-inset-bottom,0px))] pt-1 max-sm:px-4 max-sm:pt-4">
        {tab === 'stands' ? <Stands job={job} open={open} setOpen={setOpen} onStep={onStep || (() => {})} setView={setView} />
          : tab === 'progress' ? <ProgressTab job={job} open={setView} />
            : tab === 'photos' ? <PhotosTab job={job} />
              : tab === 'materials' ? <MaterialsTab job={job} onScope={() => setTab('scope')} />
                : tab === 'billing' ? <MoneyTab job={job} />
                  : <JobPart job={job} tab={tab as JobTab} open={setView} onStep={onStep} />}
      </div>
    </div>
  )
}
