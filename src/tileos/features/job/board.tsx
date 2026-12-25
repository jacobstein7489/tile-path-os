/* The project — one window that fills the screen, the same shape as the estimate:
 *   on top (in the header) the line, like the estimate's path — Approved · Getting ready · Crew scheduled · Installing ·
 *     Touch-ups · Closed;
 *   under it the project's parts, one tab at a time: To do (getting ready, part by part) · Scope of work (room by room:
 *     its details, its tiles with their pictures, every layout a tap away — with its change orders) · Tile & materials
 *     (each tile once, our materials and metal edges — what's ordered and here) · Billing · People (the installer and
 *     his PO too) · Documents.
 * A room, the conversation, a file open in the same window, with Back on top. On a phone, one side at a time. */
import * as React from 'react'
import { PrintSheetsButton } from '../roomsheets'
import { ChevronRight } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { SegmentTabs } from '@/tileos/components/ui/core'
import { TileImg, GroutDot } from '@/tileos/components/ui/swatch'
import { cn } from '@/tileos/lib/utils'
import { useMedia } from '@/tileos/lib/phone'
import { setInsideHost, touchedInside } from '@/tileos/lib/dock'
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
import { OverviewTab } from './overview-tab'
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


/** a part's name, on a phone's ‹ Overview bar */
const TAB_NAME: Partial<Record<BoardTab, string>> = { stands: 'To do', progress: 'Progress', photos: 'Photos', scope: 'Scope of work', materials: 'Tile & materials', billing: 'Billing', people: 'People', files: 'Documents' }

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
export type BoardTab = 'overview' | 'stands' | 'progress' | 'photos' | 'materials' | 'billing' | 'layouts' | JobTab
const LINK_TAB: Record<string, BoardTab> = {
  overview: 'overview', todo: 'stands', stands: 'stands',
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
  /* (Dec 25) a project opens on its Overview — everything at a glance; a link to one of its steps opens To do */
  const t = (tab && LINK_TAB[tab]) || (tab ? 'stands' : 'overview')
  return t === 'billing' && !seesMoney(role) ? 'stands' : t
}

export function ProjectBoard({ job, open, setOpen, view, setView, onStep, tab, setTab, flow }: {
  job: Job
  /** the track (and its step) open on Where it stands */
  open: OpenTrack
  setOpen: (o: OpenTrack) => void
  view: BoardView
  setView: (v: BoardView) => void
  /** open a step on its track (a missing paper on the job side → the step that gets it) */
  onStep?: (k: string) => void
  tab: BoardTab
  setTab: (t: BoardTab) => void
  /** (Dec 25) the project as a page: its tabs and what's in them flow down the page (it scrolls like any page, the tabs
   *  stay in sight on top) — not a box with its own scroll inside the page */
  flow?: boolean
}) {
  const s = useStore()
  const top = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { top.current?.scrollTo?.({ top: 0 }) }, [view, tab])
  if (view) {
    const full = FULL.includes(view.t)
    if (flow) return <div className={cn('min-w-0 overflow-hidden rounded-2xl bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_1px_2px_rgba(0,0,0,0.04)]', full && 'flex h-[calc(100dvh-12rem)] min-h-[28rem] flex-col')} data-board-main><InPlace job={job} view={view} back={() => setView(null)} setView={setView} /></div>
    return <div className={cn('h-full min-h-0 min-w-0 bg-wash', full ? 'flex flex-col max-lg:h-[78dvh]' : 'scroll-soft overflow-y-auto')} data-board-main><InPlace job={job} view={view} back={() => setView(null)} setView={setView} /></div>
  }
  const money = seesMoney(s.role)
  /* how far it is and the daily updates, day by day — once it's on site (or has an update) */
  const progress = hasProgress(s, job)
  /* the layouts are on the scope of work now (its Layouts button) */
  const at: BoardTab = (tab === 'billing' && !money) || (tab === 'progress' && !progress) ? 'stands' : tab === 'layouts' ? 'scope' : tab
  const pick = (t: BoardTab) => { setTab(t); if (t !== 'stands') setOpen(null) }
  const sheet = (body: React.ReactNode) => <div data-side="job" className={flow ? 'w-full pb-8 pt-1' : 'w-full px-5 pb-8 pt-4 max-sm:px-3'}>{body}</div>
  return (
    <div className={flow ? 'flex min-w-0 flex-col' : 'flex h-full min-h-0 flex-col'}>
      {/* the project's parts — plain words, no counts on them. (Dec 10) one soft track, the one you're on lifted. (Dec 25)
          As a page: they stay in sight on top while the page scrolls */}
      {/* (Dec 25, Jacob: "instead of having like a drop down or like a flow") a phone, as a page: no rows of tabs — the
          Overview is the way in (each card opens its part) and the part fills the screen, its name big on top; the bar
          above says ‹ the project, back to the Overview */}
      {flow && at !== 'overview' && <h2 className="font-display mb-3 mt-2 text-[1.75rem] font-bold leading-9 tracking-[-0.02em] text-ink sm:hidden" data-board-part={at}>{TAB_NAME[at] || ''}</h2>}
      <div className={flow ? 'sticky top-[var(--app-top,0px)] z-[12] -mx-2 bg-canvas/90 px-2 py-3 backdrop-blur-xl backdrop-saturate-150 max-sm:hidden' : 'shrink-0 border-b border-line bg-white px-5 pb-2.5 pt-0.5 max-sm:px-3.5'} data-board-tabs>
      <SegmentTabs<BoardTab>
        value={at}
        onChange={pick}
        items={[
          /* (Dec 25) everything at a glance — what a project opens on */
          { key: 'overview', label: 'Overview' },
          /* what's left on the project — the stage is the bar on top, the rooms are in the scope of work */
          { key: 'stands', label: 'To do', short: 'To do' },
          /* how far it is, room by room, and the daily updates day by day */
          ...(progress ? [{ key: 'progress' as BoardTab, label: 'Progress' }] : []),
          /* (Dec 7) every photo and video on the project, by day and by room */
          { key: 'photos', label: 'Photos' },
          /* the scope, its tiles and its layouts — one page, room by room, like Cobblestone's own scope of work */
          { key: 'scope', label: 'Scope of work', short: 'Scope' },
          /* what has to come to the job: each tile once, and our materials — ordered, here */
          { key: 'materials', label: 'Tile & materials', short: 'Materials' },
          ...(money ? [{ key: 'billing' as BoardTab, label: 'Billing' }] : []),
          { key: 'people', label: 'People' },
          { key: 'files', label: 'Documents', short: 'Docs' },
        ]}
      />
      </div>
      {/* every tab scrolls the same way, in the same place — the window doesn't change size from one to the next. (Dec 3)
          Each tab the window's whole width: no empty sides */}
      {at === 'stands' ? (
        /* (Dec 10) a computer: what's opened from the To do list opens beside it, in the project — the same as Today */
        <StandsSplit top={top} flow={flow}>
          <div data-side="stands" className={flow ? 'w-full pb-8 pt-1' : 'w-full px-5 pb-8 pt-4 max-sm:px-3'}><Stands job={job} open={open} setOpen={setOpen} onStep={onStep || (() => {})} setView={setView} /></div>
        </StandsSplit>
      ) : (
      <div ref={top} data-board-tab={at} className={flow ? 'min-w-0' : 'scroll-soft min-h-0 flex-1 overflow-y-auto bg-wash'}>
        {at === 'overview' ? sheet(<OverviewTab job={job} onTab={pick} />)
          : at === 'progress' ? sheet(<ProgressTab job={job} open={setView} />)
          : at === 'photos' ? sheet(<PhotosTab job={job} />)
          : at === 'materials' ? sheet(<MaterialsTab job={job} onScope={() => setTab('scope')} />)
            : at === 'billing' ? sheet(<MoneyTab job={job} />)
              : <div data-side="job" className="w-full"><JobPart job={job} tab={at} open={setView} onStep={onStep} /></div>}
      </div>
      )}
    </div>
  )
}

/** (Dec 10) the project's To do on a computer: its list, and what's opened from it beside it — the to-do's own window,
 *  in the project (not over it in the middle of the screen). Closed (its ✕, Done): the list takes the whole width. A
 *  phone: over it, as always */
function StandsSplit({ top, children, flow }: { top: React.RefObject<HTMLDivElement | null>; children: React.ReactNode; flow?: boolean }) {
  const wide = useMedia('(min-width: 1024px)')
  const open = useStore((x) => x.modals.some((m) => m.inside))
  const host = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    if (!wide) return
    setInsideHost(host.current)
    return () => {
      setInsideHost(null)
      /* another tab, the project closed: what was open beside the list goes with it */
      const st = useStore.getState()
      if (st.modals.some((m) => m.inside)) useStore.setState({ modals: st.modals.filter((m) => !m.inside) } as any)
    }
  }, [wide])
  if (flow) return (
    /* (Dec 25) as a page: the list flows down the page; what's opened from it stays in sight beside it */
    <div className="flex min-w-0 items-start gap-4" data-board-split={open ? 'two' : 'one'}>
      <div ref={top} data-board-tab="stands" className="min-w-0 flex-1" onClickCapture={wide ? touchedInside : undefined}>{children}</div>
      {wide && (
        <aside className={cn('sticky top-[calc(var(--app-top,0px)+4.25rem)] h-[calc(100dvh-var(--app-top,0px)-5.5rem)] min-h-[24rem] w-[min(46%,40rem)] shrink-0 flex-col pb-4 pt-1', open ? 'flex' : 'hidden')} data-board-side>
          <div ref={host} className="flex min-h-0 flex-1 flex-col" data-dock="project" />
        </aside>
      )}
    </div>
  )
  return (
    <div className="flex min-h-0 flex-1 bg-wash" data-board-split={open ? 'two' : 'one'}>
      <div ref={top} data-board-tab="stands" className="scroll-soft min-h-0 min-w-0 flex-1 overflow-y-auto" onClickCapture={wide ? touchedInside : undefined}>{children}</div>
      {wide && (
        <aside className={cn('min-h-0 w-[min(46%,40rem)] shrink-0 flex-col py-4 pr-5', open ? 'flex' : 'hidden')} data-board-side>
          <div ref={host} className="flex min-h-0 flex-1 flex-col" data-dock="project" />
        </aside>
      )}
    </div>
  )
}
