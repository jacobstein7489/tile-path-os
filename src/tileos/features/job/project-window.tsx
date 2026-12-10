/* The project window — the header on top (the project, the client and the address, the installer; then where it's up
 * to in a word and the one date that matters: "Getting ready — Starts Mon, Nov 23 · 15 days · 1 problem"), then the
 * project's parts one tab at a time (job/board): Where it stands · Scope of work · Layouts · Materials · Billing ·
 * People · Documents. The window is the same size on every tab — nothing grows or shrinks as you go. */
import * as React from 'react'
import { CalendarDays, Printer, HardHat, Play, ClipboardList, Receipt, ArrowRight, MoreHorizontal, Pencil, Trash2, MessageCircle, Lock, ListChecks, Building2, MapPin, Palette, UserRound } from 'lucide-react'
import { useStore, historyOf, meOf, type Store } from '@/tileos/store'
import { Button, Avatar, WIN_TITLE, CloseButton } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuSep, Pop } from '@/tileos/components/ui/overlay'
import { Status } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { EstimatePaper } from '../estpaper'
import { printNode } from '@/tileos/lib/print'
import { PEOPLE, fmtMoney, type Job, type PersonKey, type Tone } from '@/tileos/data/model'
import { tileOf, floorsOf, roomPct } from '@/tileos/data/jobs'
import { designerOf } from '@/tileos/data/directory'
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
  const close = useStore((s) => s.close)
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
    <Modal level={level} size="full" tall onClose={close} title={job.name} inlineClose closeInHead={!level} header={<ProjectHeader job={job} mode="modal" onClose={!level ? close : undefined} onChat={() => st.setView({ t: 'chat' })} onMoney={() => { st.setView(null); st.setTab('billing') }} />} bodyClass="p-0 overflow-hidden">
      <ProjectBoard job={job} open={st.open} setOpen={st.setOpen} view={st.view} setView={st.setView} onStep={st.onStep} tab={st.tab} setTab={st.setTab} />
    </Modal>
  )
}

/** the same project as a page (Open full page) */
export function ProjectPage({ job, tab: initial }: { job: Job; tab?: string }) {
  const st = useProjectState(job, initial)
  const pricing = ['request', 'estimating', 'proposal', 'followup'].includes(job.stage)
  return (
    <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white shadow-card">
      <ProjectHeader job={job} mode="page" pricing={pricing} onChat={() => st.setView({ t: 'chat' })} onMoney={() => { st.setView(null); st.setTab('billing') }} />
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

/** where the project is, in a few words: the stage, the one thing that matters now (the day it starts, how far the
 *  installing is, the touch-ups left, the money at the end) and under it how far off that is */
function standsOf(s: Store, job: Job): { kicker: string; big: string; meta: string; late?: boolean; hold?: boolean } {
  const t = typeOf(job)
  const b = bookingOf(s, job)
  const cap = (x: string) => x.replace(/^./, (c) => c.toUpperCase())
  if (t === 'hold') return { kicker: 'On hold', big: job.hold?.shortage ? 'Waiting for the tile' : job.hold?.reason ? cap(job.hold.reason) : 'On hold', meta: '', hold: true }
  if (t === 'coming') {
    const iso = b?.start || s.prep[job.id]?.targetISO
    if (!iso) return { kicker: 'Getting ready', big: 'No start date yet', meta: '' }
    const n = daysBetween(TODAY, iso)
    const away = n > 1 ? `${n} days` : n === 1 ? 'Tomorrow' : n === 0 ? 'Today' : `${-n} ${n === -1 ? 'day' : 'days'} late`
    return { kicker: b ? 'Crew booked' : 'Getting ready', big: `Starts ${dayShort(iso)}`, meta: away, late: n < 0 && !b }
  }
  if (t === 'progress') {
    const end = b?.end
    return { kicker: 'Installing', big: `${job.pct ?? 0}% installed`, meta: end ? (end < TODAY ? `Was to end ${dayShort(end)}` : `Ends ${dayShort(end)}`) : job.dates?.finish ? `Ends ${job.dates.finish}` : '', late: !!end && end < TODAY }
  }
  if (t === 'touchups' || t === 'repairs') {
    const big = t === 'repairs' && !s.punch.some((p) => p.jobId === job.id) ? job.scope || 'Repair' : howFar(s, job).text
    return { kicker: t === 'repairs' ? 'Repair' : 'Touch-ups', big: cap(big), meta: whenOf(s, job).text }
  }
  const pic = pictureOf(s, job.id)
  return { kicker: 'Finished', big: pic.paidPct >= 100 ? 'Paid and closed' : pic.billedPct >= 100 ? 'Waiting to be paid' : 'Bill the rest', meta: seesMoney(s.role) ? `${pic.billedPct}% billed · ${pic.paidPct}% paid` : '' }
}

/** where the project is, like a parcel's tracking: Approved · Getting ready · Crew scheduled · Installing · Touch-ups ·
 *  Closed — one bar each: green when it's done, blue for the one going on (as far as it's got), gray after. Under
 *  the one going on, where it's at — its problems in red words (the bar stays blue). On a phone: the bars, and the one going on in words under them */
function StageBar({ job, onChange }: { job: Job; /** tap it: Where it's up to (its status, on hold…) */ onChange?: () => void }) {
  const s = useStore()
  const line = lineOf(s, job, tracksFor(s, job))
  const n = problemsOf(s, job).length
  const at = line.findIndex((x) => x.state === 'now' || x.state === 'bad')
  const cur = at >= 0 ? line[at] : undefined
  const frac = /(\d+) of (\d+) done/.exec(line.find((x) => x.key === 'ready')?.sub || '')
  const fill = (x: LineStep) => (x.state === 'done' ? 100 : x.state === 'later' ? 0 : x.key === 'install' ? x.link ?? 0 : x.key === 'ready' && frac && +frac[2] ? Math.round((+frac[1] / +frac[2]) * 100) : 50)
  /* where the one going on is at — the problems counted the same as everywhere else, in red */
  const sub = (x: LineStep) => {
    const words = (x.sub || '').split(' · ').filter((w) => !/problem/.test(w))
    return <>{words.map((w, i) => <React.Fragment key={i}>{i > 0 && ' · '}<span className={cn('whitespace-nowrap', /^Was to end/.test(w) && 'font-medium text-warn-700')}>{w}</span></React.Fragment>)}{n > 0 && <>{words.length ? ' · ' : ''}<b className="whitespace-nowrap font-medium text-bad-600" data-stands-problems={n}>{n} {n === 1 ? 'problem' : 'problems'}</b></>}</>
  }
  /* the day the one going on was reached: installing, the day it started */
  const since = (x: LineStep) => (x.date ? <span data-stage-date>{x.key === 'install' ? 'Started ' : 'Since '}{x.date} · </span> : null)
  /* slim: a thin bar for each stage, and its name with its day on one line under it — the one going on in bold with
     how far it's got. Half the height it was, so the project itself has the room */
  return (
    <div className={cn('mt-2.5', onChange && '-mx-1.5 cursor-pointer rounded-lg px-1.5 pb-1 pt-0.5 transition hover:bg-wash')} data-project-line
      {...(onChange ? { role: 'button', tabIndex: 0, title: 'Change where it’s up to', 'aria-label': 'Where it’s up to · change it', onClick: onChange, onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onChange() } }, 'data-stage-change': '' } : {})}>
      <ol className="grid grid-cols-6 gap-1.5" aria-label="Where the project is">
        {line.map((x, i) => {
          const on = i === at
          return (
            <li key={x.key} data-line={x.key} data-state={x.state} aria-current={on ? 'step' : undefined} className="min-w-0">
              <span className="block h-1 overflow-hidden rounded-full bg-wash-2">
                {/* green when it's done, blue as far as it's got — a problem is said in red under it, not by the bar */}
                <span className={cn('block h-full rounded-full', x.state === 'done' ? 'bg-[#3d9a6a]' : 'bg-brand-500')} style={{ width: `${Math.max(fill(x), on ? 8 : 0)}%` }} />
              </span>
              <span className={cn('mt-1 flex min-w-0 items-baseline gap-1.5 text-[0.75rem] leading-tight max-sm:hidden', on ? 'flex-wrap gap-y-0.5 text-ink' : x.state === 'done' ? 'text-ink-2' : 'text-faint')}>
                <span className={cn('shrink-0', on && 'font-semibold')} data-stage-word={on ? '' : undefined}>{x.label}</span>
                {/* its day — and, for the one going on, how far it's got */}
                {/* the one going on: said whole (it goes on to a second line rather than end in "…") */}
                {on ? <span className="min-w-0 text-muted" data-stage-sub>{since(x)}{sub(x)}</span>
                  : x.date ? <span className="min-w-0 truncate tnum text-faint" data-stage-date>{x.date}</span> : null}
              </span>
            </li>
          )
        })}
      </ol>
      {cur && <div className="mt-1 text-[0.8125rem] leading-snug text-muted sm:hidden"><b className="font-semibold text-ink">{cur.label}</b> · {since(cur)}{sub(cur)}</div>}
    </div>
  )
}

/** the one date that matters, in a few words: "Starts Mon, Nov 30 · 21 days", "Ends Nov 20" */
function keyDate(s: Store, job: Job): { text: string; late?: boolean } | null {
  const w = standsOf(s, job)
  if (w.hold) return null
  if (/^(Starts|No start)/.test(w.big)) return { text: [w.big, w.meta].filter(Boolean).join(' · '), late: w.late }
  return w.meta && !/billed|paid/.test(w.meta) ? { text: w.meta, late: w.late } : null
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
const META = 'inline-flex min-w-0 max-w-full items-center gap-1.5'
const META_ICON = 'h-3.5 w-3.5 shrink-0 text-faint'
/** a thing about the project on its top line: its name in gray, then it ("Client Baron Builders") */
const FACT = 'inline-flex min-w-0 max-w-full items-baseline gap-1.5 text-left'
const FACT_NAME = 'shrink-0 text-muted'
const FACT_VAL = 'min-w-0 break-words font-medium text-ink'

/** the header, the same as an estimate's: the name, the client and the address, the installer; on the right the
 *  conversation, + Add and ···. Under it where it's up to, in words. No money up here — it's in Billing. */
export function ProjectHeader({ job, mode, pricing, onChat, onMoney, onClose }: { job: Job; mode: 'modal' | 'page'; pricing?: boolean; onChat?: () => void; /** the contract opens the Billing tab */ onMoney?: () => void; /** (Dec 4) a computer: its ✕ in line with Messages, + Add and ··· — the same height, the same row */ onClose?: () => void }) {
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
      {canEdit && <MenuItem icon={<Pencil className="h-4 w-4" />} onSelect={() => s.open({ t: 'editproject', id: job.id })}>Change the project’s details</MenuItem>}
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
  /* the one date that matters — installing, it's on the stage line (Started · Ends), not twice */
  const date = !pricing && job.stage !== 'installation' ? keyDate(s, job) : null
  const hold = !pricing && job.hold
  return (
    <div className={cn('relative bg-white px-5 pb-3 pt-3 max-sm:px-4 max-sm:pt-3', mode === 'modal' && (onClose ? 'max-sm:pr-14' : 'pr-14 max-sm:pr-14'))} data-stands-head>
      {/* the name — on the right the conversation, + Add (the same window as + New) and ··· */}
      <div className="flex min-w-0 items-center gap-2.5">
        <h2 className={cn(WIN_TITLE, 'min-w-0 break-words')}>{job.name}</h2>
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
      {/* who it's for, who to call, where, who installs it, the designer, the date that matters — each said with its name
          in gray before it ("Client Baron Builders · Installer Leo · Designer Chaya Stein"), so you see who is who; a tap
          on one opens it. Nothing cut off: a long one goes on to the next line */}
      {pricing && <div className="mt-1.5 sm:hidden">{statusChip}</div>}
      <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1 text-[0.8125rem] max-sm:gap-x-4" data-project-meta>
        {hold && <span className="font-medium text-bad-600" data-on-hold>{statusChip}</span>}
        <button onClick={() => s.open({ t: 'customer', id: job.clientId })} className={cn(FACT, 'group/fact')} title="The client" data-project-client><span className={FACT_NAME}>Client</span><span className={cn(FACT_VAL, 'group-hover/fact:text-brand-700')}>{meta[0]}</span></button>
        {/* this job's own person to call (the homeowner on a "Private customer" job) — a tap calls them on a phone */}
        {job.contacts?.[0] && (
          <span className={FACT} data-job-contact>
            <span className={FACT_NAME}>{job.contacts[0].role?.trim() || 'Contact'}</span>
            {canPeople
              ? <button onClick={() => s.open({ t: 'jobcontact', jobId: job.id, index: 0 })} className={cn(FACT_VAL, 'text-left hover:text-brand-700')} title="Change or take off" data-job-contact-open>{job.contacts[0].name}</button>
              : <span className={FACT_VAL}>{job.contacts[0].name}</span>}
            {job.contacts[0].phone && job.contacts[0].phone.replace(/\D/g, '') !== job.contacts[0].name.replace(/\D/g, '') && <a href={`tel:${job.contacts[0].phone.replace(/[^\d+]/g, '')}`} className="shrink-0 tnum text-brand-700 hover:underline">{job.contacts[0].phone}</a>}
          </span>
        )}
        {/* (Dec 8) tap it: Google Maps, there */}
        {meta[1] && <a href={job.address ? mapsTo(job.address) : job.pin ? directionsTo(job) : mapsTo(meta[1])} target="_blank" rel="noopener noreferrer" className={cn(FACT, 'group/fact')} title="Open in Google Maps" data-project-map><span className={FACT_NAME}>Address</span><span className={cn(FACT_VAL, 'underline decoration-[#cfc8bc] underline-offset-[0.1875rem] group-hover/fact:text-brand-700')}>{meta[1]}</span></a>}
        {!pricing && (crew
          ? <button onClick={() => s.open({ t: 'installerwin', jobId: job.id })} className={cn(FACT, 'group/fact')} title="The installer" data-project-installer><span className={FACT_NAME}>Installer</span><span className={cn(FACT_VAL, 'group-hover/fact:text-brand-700')}>{PEOPLE[crew].short}</span></button>
          : !['closeout', 'complete'].includes(job.stage) && <span className={FACT} data-project-installer><span className={FACT_NAME}>Installer</span><span className="text-muted">Not picked yet</span></span>)}
        {designer && <button onClick={() => s.open({ t: 'designer', id: designer.id })} className={cn(FACT, 'group/fact')} title="The designer" data-project-designer><span className={FACT_NAME}>Designer</span><span className={cn(FACT_VAL, 'group-hover/fact:text-brand-700')}>{designer.name}</span></button>}
        {date && <span className={cn(FACT, date.late ? 'font-medium text-warn-700' : 'text-ink-2')} data-key-date>{date.text}</span>}
      </div>
      {/* where it is, like a parcel's tracking — six stages, clean */}
      {!pricing && <StageBar job={job} onChange={setsWhere ? () => s.open({ t: 'catchup', id: job.id }) : undefined} />}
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
