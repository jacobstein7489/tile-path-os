/* One part of getting a project ready — the paperwork, the design meeting, the site, the installer, the deliveries —
 * in one window that never changes size, looking just like the part does on the project: its steps as circles on top,
 * like the estimate's path (✓ done, the one it's on, what comes after, whose each one is), and under them the one step
 * you picked with only what it needs — what it is, whose turn, when, the one or two things that finish it. Today, a
 * task or a link opens it; tap another circle and that step shows instead. */
import { askDelete } from '@/tileos/components/ui/sure'
import { draftWords } from './postand'
import { checkOn } from './pocheck'
import * as React from 'react'
import { createPortal } from 'react-dom'
import type { Task } from '@/tileos/data/work'
import type { IPO } from '@/tileos/data/field'
import { Check, ChevronLeft, ChevronRight, ChevronDown, CalendarDays, Plus, Camera, Mail, Copy, Send, Truck, Package, PackageCheck, PackageX, Ruler, Zap, Droplets, Wrench, HardHat, Plug, X, Sparkles, Clock3, Upload, FileText, Hourglass, Users, Lock, MoreHorizontal, Grid2x2, BellRing, UserRound, ListChecks, History, EyeOff, Sun } from 'lucide-react'
import { useStore, meOf, addHist, type Store } from '@/tileos/store'
import { ignoreThings, stepIgnore } from './ignore'
import { Button, Avatar, TextInput, TextArea, Field } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuLabel, MenuSep, Pop, DatePresets, Tip } from '@/tileos/components/ui/overlay'
import { Status, Path, Circles, type CircleState, type CircleStep } from '@/tileos/components/ui/page'
import { MultiSelect } from '@/tileos/components/ui/select'
import { TileImg, GroutDot } from '@/tileos/components/ui/swatch'
import { cn } from '@/tileos/lib/utils'
import { toast } from '@/tileos/lib/pop'
import { keepFiles, showFile, sizeLabel } from '@/tileos/lib/files'
import { PEOPLE, fmtMoney, type Job, type PersonKey, type Tone } from '@/tileos/data/model'
import { GROUTS, JOINTS, byTag, tilesOf, hasTile, sfFor, type Tile, type Surface } from '@/tileos/data/jobs'
import { METHODS, type MethodKey } from '@/tileos/data/takeoff'
import { timeLabel } from '@/tileos/data/calendar'
import { TODAY, labelFromIso, isoFromLabel } from '@/tileos/lib/today'
import { mailLive, emailText, emailQuantities, supplierEmails, type QtyLine } from './mailout'
import { realOwner, stepsFor, stepCounts, markStep, reopenStep, skipStep, setStepOwner, setStepDue, noteStep, removeJobStep, toggleStepFollow, markTileOrdered, checkInTile, sendRevisedQty, markQtySent, setSiteAnswer, finishSiteCheck, siteFloorsLeft, siteFixed, siteRecheck, siteRooms, siteQuestions, siteProblem, waitOnStep, stopWaiting, tileNotYet, materialsCame, materialsLate, estimatorFor, takesTile, scopeLock, SITE_CHECKS, PHASES, BEFORE_TILE_OS, isTileProblem, type StepView, setFloorLevel, fracIn, floorRooms, isFloor, sendFloorProblems, setLaser, LASER_AT, LEVEL_OK, LEVEL_PREP } from './steps'
import { insidePeople, StepIcon } from './steps-ui'
import { starredBy, toggleStepStar } from './star'
import { patchTile, setTileOn, readPhoto, refKey, tileStoreOf } from './tiles'
import { methodOf, suggestMethod, methodsFor, takeoff, materialStatus, qtyLabel, GROUPS, type Group } from './takeoff'
import { confirmSetting, SetupPicker, choiceOf, type Choice } from './setting'
import { isWall } from './heights'
import { floorTiled, doorOf, STD_HEIGHT } from './roomfinish'
import { installerOf, crewFree } from './upcoming'
import { pencilInstaller, putOnNoPO, sendDraftIPO, setSurfaceTile, answerIPO } from './flows2'
import { recordPayment, matBy, acceptIPO } from './flows'
import { addEvent, removeEvent, moveEvent } from './calendar'
import { isOff } from './active'
import { poRatio, crewQuotes, bestQuote, soldOf, LABOR_LINE, type Ratio } from './poratio'
import { freeEsts } from './poest'
import { PaperRead, useReadBusy, usePaperReview } from './paperread'
import { AddRoomButton } from './roomedit'
import { ScopeStart } from './job/scope-tab'
import { LayoutsList, fillSuggestions } from './layout'
import { PrintSheetsButton, sheetRooms, sheetRows } from './roomsheets'
import { NoNote, SitePick, type SiteVal } from './answer'
import { HeightsInline } from './heights'
import { SiteChangeForm } from './field'
import { trackOf, tracksFor, TRACKS, stepShort, softWrap } from './tracks'
import { WinHead, TILE_KIDS, type WinTone } from './winhead'
import { Notes } from './notes'
import { useFirsts } from './firsts'

/* ---------------- words ---------------- */
/** what the step is, said plainly — the title of its window */
export const TITLE: Record<string, string> = {
  estimate: 'Add the estimate. What we’re tiling',
  getpaper: 'Get the tile paperwork from the store',
  rooms: 'Enter the tile paperwork',
  qty: 'Check the quantities on the paperwork',
  design: 'Design meeting',
  change: 'Confirm the scope after the meeting',
  tile: 'Pick the tile and grout. A picture and the grout for every tile',
  layouts: 'Set the layouts',
  heights: 'Site check · on site',
  level: 'Floor levels. The high and low point of every floor',
  fixes: 'Fix what the site check found',
  sheets: 'Hang the room sheets',
  setup: 'Decide the underlayment. What every floor and wall is set on',
  installer: 'Pick the installer. Send his PO',
  walk: 'Walk-through with the installer',
  confirmed: 'The installer accepts the PO',
  materials: 'Order our materials',
  matin: 'Receive our materials',
  order: 'Get the tile delivery date',
  delivered: 'Receive the tile · count it',
  deposit: 'Deposit',
}
/** what to do, said the way you'd say it — the line on Today and on the project */
export const TODO: Record<string, string> = {
  estimate: 'Add the estimate',
  /* (Dec 18) each one fits one line on a phone, beside its button ("if a task has more than one line, it's over") */
  getpaper: 'Get the tile paperwork',
  rooms: 'Enter the tile paperwork',
  qty: 'Check the quantities',
  design: 'Set up the design meeting',
  change: 'Confirm the scope',
  tile: 'Pick the tile and grout',
  layouts: 'Set the layouts',
  heights: 'Site check',
  fixes: 'Get the fixes done',
  sheets: 'Hang the room sheets',
  level: 'Measure the floors',
  setup: 'Decide the underlayment',
  installer: 'Pick the installer',
  walk: 'Installer walk-through',
  confirmed: 'Get the installer’s OK',
  materials: 'Order our materials',
  matin: 'Did our materials come?',
  order: 'Get the delivery date',
  delivered: 'Receive the tile',
  deposit: 'Invoice the deposit',
}
/** one line under the title: what this step is for */
export const WHAT: Record<string, string> = {
  estimate: 'Upload it and its rooms, walls and floors fill in by themselves, so the system knows what we’re tiling. The installer’s PO and our materials are made from it.',
  getpaper: 'Ask the tile store for the paperwork. What they’re sending, how much of each. Upload it here when it comes.',
  rooms: 'Upload it and AI reads it: every tile matched to the walls and floors from the estimate. Fix what it got wrong, pick what it couldn’t.',
  qty: 'Is there enough of every tile, with the extra for cuts? Short. Send them the right quantities, and it waits for the new paperwork.',
  design: 'With the designer or the client. Tile, layout, grout, patterns. Everyone who needs to be there gets it on their calendar.',
  change: 'After the design meeting: is it the same as the estimate? Say so in one tap. Something changed. A border, LED channels, a pattern, taller walls · each change becomes a change order: the estimator prices it, the client OKs it, and the tile and the installer’s PO follow.',
  tile: 'A grout and a picture for every tile. The installer’s sheet shows them.',
  layouts: 'The system suggests each one from the tile. The pattern, and where to start so there are no thin cuts. Tap one to see it drawn, change it or send it to the designer.',
  heights: 'On site, before we order: the whole site, then room by room. Some rooms miss something (2 of 3 drains)? Tap Some and pick them. Each one goes to be fixed and comes back to you to check again.',
  fixes: 'What the site check found. Get each one fixed (the GC, the plumber…), once it is, it goes back to the site manager to look at again on site.',
  sheets: 'One page for each room. Its tiles, the grout, what every wall and floor is set on, and its layout drawn to scale. Print them and hang one in each room before the crew starts.',
  level: 'Every floor we tile: the high point and the low point off one laser line. The system says flat, self-leveler, or the GC’s to fix. A mud bed levels itself.',
  setup: 'What every floor and wall is set on. Underlayment, membrane, mud. Our materials are worked out from it.',
  installer: 'Pick who installs it and send him his PO. The meter shows it against the estimate.',
  walk: 'Walk the job with the installer before he starts. Not every job needs it.',
  confirmed: 'He accepts the PO and the dates. Until he does, it comes back on the list to call him.',
  materials: 'Floor prep, waterproofing, thinset and grout, worked out from the square feet.',
  matin: 'On the day it’s due, it’s on the list of whoever ordered it: did it come?',
  order: 'Find out when the store delivers the tile, and who checks it in.',
  delivered: 'Count the boxes when it comes.',
  deposit: 'Send the invoice from here, or pick the one you made in QuickBooks. A missing deposit is a warning, not a stop.',
}
export const todoOf = (v: StepView) =>
  v.key === 'fixes' && v.state === 'now' ? 'Check the fixes again'
  : v.key === 'qty' && v.state === 'wait' ? 'New tile paperwork in?'
  : v.key === 'deposit' && v.state === 'wait' ? 'Deposit payment'
    : v.key === 'qty' && v.state === 'bad' ? 'Send the new quantities'
      : v.key === 'confirmed' && v.state !== 'later' && v.due && v.due <= TODAY ? 'Did the installer say yes?'
        : v.state === 'now' && v.due && v.due <= TODAY && /^Asked /.test(v.note || '') ? `Follow up · ${v.short.toLowerCase()}`
          : v.named ? v.label : TODO[v.key] || v.label

export function openStep(jobId: string, k: string) { useStore.getState().open({ t: 'step', jobId, k }) }

/** where a step stands, in words */
function stateWords(v: StepView, me: PersonKey): { text: string; tone: Tone } {
  if (v.state === 'done') return { text: `Done${v.doneOn ? ` ${v.doneOn}` : ''}${v.doneBy ? ` · ${PEOPLE[v.doneBy]?.short}` : ''}`, tone: 'ok' }
  if (v.state === 'na') return { text: 'Not needed on this project', tone: 'neutral' }
  if (v.state === 'later') return { text: 'Not yet', tone: 'neutral' }
  if (v.state === 'wait') return { text: 'Waiting', tone: 'warn' }
  if (v.state === 'bad') return { text: 'Problem', tone: 'bad' }
  return { text: v.owner === me ? 'Your turn' : `${PEOPLE[v.owner]?.short || 'Their'}’s turn`, tone: 'info' }
}
/** when an open step is due — only a day the flow set (a delivery, a follow-up, a day someone was given) */
function dueWords(v: StepView): { text: string; late: boolean } | null {
  if (!v.due || v.state === 'done' || v.state === 'na' || v.state === 'later') return null
  const d = labelFromIso(v.due)
  if (v.due < TODAY) return { text: `was due ${d}`, late: true }
  return { text: v.due === TODAY ? 'due today' : d === 'Tomorrow' ? 'due tomorrow' : `due ${d}`, late: false }
}

/** someone else's step: remind them — it pops up on their screen (and when it's late, it counts as checking in) */
export function remindStep(job: Job, v: StepView) {
  const st = useStore.getState()
  const me = meOf(st.role)
  st.commit((x) => {
    const r = ((x.stepRecs[job.id] ||= {})[v.key] ||= {}) as any
    r.nudge = { by: me, at: Date.now().toString(36), day: TODAY }
    if (v.due && v.due < TODAY) r.checkIn = { by: me, day: TODAY }
    addHist(x, job.id, { who: me, kind: 'setup', title: `${v.short}: reminded ${PEOPLE[v.owner]?.short || ''}` })
    /* and to their phone (with notifications on) and their Messages: tapped, the step */
    if (v.owner && v.owner !== me) x.notices.unshift({ id: 'nm' + Date.now().toString(36), jobId: job.id, text: `${PEOPLE[me]?.short || 'Someone'} reminded you: ${v.short} · ${job.name}`, when: 'Just now', kind: 'field', unread: true, open: { t: 'step', jobId: job.id, k: v.key }, for: [v.owner] })
  }, `Reminder sent to ${PEOPLE[v.owner]?.short || 'them'}`, { sub: 'It pops up on their screen, and it’s on their Today.', undo: false })
}

/* ================= the window ================= */
/** where a step is shown: its own window (close = close it) or inline on the project page (close = fold it) */
const StepHost = React.createContext<{ close: () => void } | null>(null)
export const useStepHost = () => React.useContext(StepHost)

/** who may do what with a step: its person does it — even before the steps it usually comes after are done (it's done
 *  right where it's opened, never sent somewhere else first). Who has each step comes from Who does what — the admin can
 *  take one over, or give it to someone else on one project. */
function stepRights(s: Store, v: StepView) {
  const me = meOf(s.role)
  const mine = v.owner === me
  const admin = s.role === 'owner' || s.role === 'pm'
  const locked = v.state === 'later'
  return { me, mine, admin, locked, viewOnly: !mine }
}
/** what's happened with a step, from the project's history — newest first */
const HIST_OF: Record<string, RegExp> = {
  order: /^Tile ordered by the store|^Followed up on the tile/i, delivered: /^Tile delivered/i, heights: /^Site check/i, fixes: /^Fixed:/i,
  matin: /^Our materials delivered/i, qty: /^Revised quantities/i, change: /change(s)? from the estimate/i, level: /^Floor (heights|levels)/i,
}
function stepHistory(s: Store, job: Job, v: StepView) {
  const own = (t: string) => t.toLowerCase().startsWith(`${v.short.toLowerCase()}:`) || !!HIST_OF[v.key]?.test(t)
  return (s.hist[job.id] || []).filter((e: any) => typeof e.title === 'string' && own(e.title)).slice(0, 5) as { date: string; who: PersonKey | string; title: string; detail?: string }[]
}

/** a step's record: when it came on the list — the step before it got done — or when it got done, and by whom */
function StepRecord({ job, v, me }: { job: Job; v: StepView; me: PersonKey }) {
  const s = useStore()
  const recs = s.stepRecs[job.id] || {}
  const who = (p?: PersonKey) => (!p ? '' : p === me ? 'you' : PEOPLE[p]?.short || p)
  const at = (k: string) => { const t = recs[k]?.doneTime || stepsFor(s, job).find((x) => x.key === k)?.doneTime; return t ? `, ${t}` : '' }
  let text = ''
  if (v.state === 'done' && v.doneOn && v.note !== BEFORE_TILE_OS) text = `Done ${v.doneOn}${at(v.key)}${v.doneBy ? ` by ${who(v.doneBy)}` : ''}`
  else if (v.state !== 'done' && v.state !== 'na') {
    const prev = stepsFor(s, job).filter((x) => v.after.includes(x.key) && x.state === 'done' && x.doneOn && x.note !== BEFORE_TILE_OS)
      .sort((a, b) => (isoFromLabel(b.doneOn!) || '').localeCompare(isoFromLabel(a.doneOn!) || ''))[0]
    if (prev) text = `On the list since ${prev.doneOn}${at(prev.key)}`
  }
  if (!text) return null
  return <div className="flex items-center justify-center gap-1.5 text-[0.8125rem] text-faint" data-step-record><History className="h-3.5 w-3.5 shrink-0" /><span className="min-w-0">{text}</span></div>
}

/** what's happening with a step — the same block on top of every step: done (when, who), your turn, someone else's
 *  turn, waiting on someone outside, a problem, or not yet (what it waits for). When it's due, and what it's for. */
function StepStatus({ job, v, me, mine, admin, onSite, take, goTo }: { job: Job; v: StepView; me: PersonKey; mine: boolean; admin: boolean; onSite: boolean; take: string; goTo?: (k: string) => void }) {
  const name = PEOPLE[v.owner]?.short || 'someone else'
  const due = dueWords(v)
  const open = v.state !== 'done' && v.state !== 'na'
  const what = v.note && (v.state === 'now' || v.state === 'wait' || v.state === 'bad') ? v.note : open ? WHAT[v.key] : undefined
  const look = v.state === 'done' ? { box: 'border-[#d5e7da] bg-[#f9f6f1]', head: 'text-[#22573c]' }
    : v.state === 'bad' ? { box: 'border-bad-100 bg-bad-50/60', head: 'text-bad-700' }
      : v.state === 'wait' ? { box: 'border-[#f0dfbd] bg-[#fdf8ee]', head: 'text-warn-700' }
        : v.state === 'now' && mine ? { box: 'border-brand-100 bg-brand-50/60', head: 'text-brand-800' }
          : v.state === 'later' ? { box: 'border-dashed border-[#d6cfc3] bg-wash', head: 'text-ink-2' }
            : { box: 'border-line bg-wash', head: 'text-ink' }
  const head = v.state === 'done' ? (v.note === BEFORE_TILE_OS ? BEFORE_TILE_OS : `Done${v.doneOn ? ` ${v.doneOn}` : ''}${v.doneBy ? ` · ${v.doneBy === me ? 'you' : PEOPLE[v.doneBy]?.short}` : ''}`)
    : v.state === 'na' ? 'Not needed on this project'
      : v.state === 'later' ? 'Not yet'
        : v.state === 'wait' ? 'Waiting'
          : v.state === 'bad' ? 'A problem'
            : mine ? 'Your turn' : `${name}’s turn`
  /* nobody has this part's login yet: it's yours until someone does — said, so it doesn't look like someone else's */
  const cover = mine && open && v.cover ? `Yours for now · no ${v.cover.toLowerCase()} on the team yet. ` : ''
  /* the installer's PO is made from the estimate: it can't be done before it — said plainly, the estimate right under it */
  const sub = v.state === 'later' && v.key === 'installer' && v.waitsKey === 'estimate'
    ? `His PO is made from the estimate. What we’re tiling, room by room. ${mine ? 'Add the estimate first, right here:' : `Then it’s ${name}’s.`}`
    : v.state === 'later'
    ? (mine ? `It usually comes after ${v.waitsFor || 'the step before'}. You can do it now, right here.` : `It usually comes after ${v.waitsFor || 'the step before'}. Then it’s ${name}’s.`)
    : what || cover ? `${cover}${what || ''}${!mine && open && onSite && v.state === 'now' ? ' · on site' : ''}` : undefined
  return (
    <div className={cn('flex min-w-0 items-start gap-3 rounded-xl border px-3.5 py-3', look.box)} data-step-status data-step-state={v.state} {...(v.state === 'later' ? { 'data-locked': '' } : {})} {...(!mine && open && v.state !== 'later' ? { 'data-not-mine': '' } : {})} {...(cover ? { 'data-covering': v.cover } : {})}>
      {v.state === 'now' && !mine ? <Avatar who={v.owner} size={30} plain /> : <StepIcon state={v.state} size={30} />}
      <div className="flex min-w-0 flex-1 flex-wrap items-start gap-x-3 gap-y-2">
        <div className="min-w-[min(100%,13rem)] flex-1">
          <div className={cn('text-[0.90625rem] font-semibold leading-snug', look.head)}>
            {head}
            {due && <span className={cn('font-medium', due.late ? 'text-bad-600' : 'text-ink-2')}> · {due.text}</span>}
          </div>
          {sub && <div className="mt-0.5 text-[0.84375rem] leading-snug text-ink-2">{sub}</div>}
        </div>
        {!mine && open && v.state !== 'later' && <span className="flex flex-wrap items-center gap-1.5"><Button size="sm" onClick={() => remindStep(job, v)} data-remind-step>Remind {PEOPLE[v.owner]?.short || 'them'}</Button>{admin && <Button size="sm" onClick={() => setStepOwner(job.id, take, me)} data-take-step>Take it over</Button>}</span>}
        {/* not started, someone else's: the admin can take it and do it now — here */}
        {!mine && v.state === 'later' && admin && <Button size="sm" className="shrink-0" onClick={() => setStepOwner(job.id, take, me)} data-take-later>Take it over</Button>}
      </div>
      {admin && <StepMore job={job} v={v} />}
    </div>
  )
}

/* ================= a finished step: what came of it =================
 * A finished step stays on its part's line with a ✓ — it's the record of who did it and when — and opening it shows
 * what it produced, each thing one tap from where it lives: the paperwork itself, what was entered, the numbers checked,
 * the delivery date, what came in, the installer and his PO, our POs, the layouts, the site check's answers. */
/** (Dec 24, direction A) in the step's own window its work is already on a white card: what came of it is that card's
 *  lines — a small name over them, a hairline between — not a box in a box */
const FlatResult = React.createContext(false)
function ResultRow({ icon, title, sub, right, tone, onClick }: { icon?: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; tone?: 'bad' | 'ok' | 'warn'; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div'
  const flat = React.useContext(FlatResult)
  return (
    <Tag {...(onClick ? { type: 'button' as const, onClick } : {})} className={cn('flex min-h-[2.75rem] w-full min-w-0 items-center gap-3 border-t border-line-2 py-2 text-left first:border-t-0', flat ? 'rounded-none px-0' : 'px-3.5', onClick && 'row-hover')}>
      {icon && <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-wash-2 text-ink-2 [&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</span>}
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block break-words text-[0.875rem] font-medium text-ink">{title}</span>
        {sub && <span className="mt-0.5 block break-words text-[0.78125rem] text-muted">{sub}</span>}
      </span>
      {right != null && <span className={cn('shrink-0 text-right text-[0.8125rem] tnum', tone === 'bad' ? 'font-semibold text-bad-600' : tone === 'warn' ? 'font-medium text-warn-700' : tone === 'ok' ? 'font-medium text-[#2c8a5b]' : 'text-ink-2')}>{right}</span>}
      {onClick && <ChevronRight className="h-4 w-4 shrink-0 text-faint" />}
    </Tag>
  )
}
function ResultBox({ title, children, empty }: { title: string; children?: React.ReactNode; empty?: string }) {
  const has = React.Children.toArray(children).filter(Boolean).length > 0
  const inWin = !!React.useContext(StepHost)
  if (inWin) return (
    <section className="-my-1" data-step-result>
      <header className="pb-1 text-[0.8125rem] font-semibold text-muted">{title}</header>
      <FlatResult.Provider value>{has ? children : <div className="py-2 text-[0.875rem] text-muted">{empty || 'Nothing kept with it.'}</div>}</FlatResult.Provider>
    </section>
  )
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white" data-step-result>
      <header className="border-b border-line-2 bg-wash px-3.5 py-2 text-[0.75rem] font-semibold text-muted">{title}</header>
      {has ? children : <div className="px-3.5 py-3 text-[0.84375rem] text-muted">{empty || 'Nothing kept with it.'}</div>}
    </section>
  )
}
function StepResult({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const tiles = Object.values(s.tiles[job.id] || {})
  const checks = s.checks.filter((c) => c.jobId === job.id)
  const rec = s.stepRecs[job.id]?.[v.key]
  const scope = () => s.open({ t: 'scopewin', jobId: job.id })
  switch (v.key) {
    case 'estimate': return <Tiling job={job} />
    case 'level': {
      const fl = floorRooms(s.rooms[job.id] || [])
      const measured = fl.filter((f) => f.mud || f.word)
      return (
        <ResultBox title="The floors" empty={rec?.note === BEFORE_TILE_OS ? 'Checked before the project was in Tile OS. No readings kept here.' : 'Marked done. No readings kept with it.'}>
          {measured.map((f) => <ResultRow key={f.room.name} icon={<Ruler />} title={f.room.name} sub={f.mud ? 'Mud bed. It levels itself' : `High ${f.room.level?.high ?? ''} · low ${f.room.level?.low ?? ''}`} right={f.mud ? 'Mud bed' : f.word?.label} tone={f.word?.tone === 'bad' ? 'bad' : f.word?.tone === 'warn' ? 'warn' : 'ok'} />)}
        </ResultBox>
      )
    }
    case 'getpaper': {
      const files = s.files.filter((f) => f.jobId === job.id && f.kind === 'paperwork')
      return (
        <ResultBox title="The paperwork" empty="It was marked as here, but no file was kept with it. Upload it from Documents on the project.">
          {files.map((f) => <ResultRow key={f.id} icon={<FileText />} title={f.name} sub={[PEOPLE[f.by]?.short, f.at].filter(Boolean).join(' · ')} onClick={() => s.open({ t: 'file', id: f.id })} />)}
        </ResultBox>
      )
    }
    case 'rooms':
      return (
        <ResultBox title="What was entered from the paperwork" empty="No tile on the paperwork yet.">
          {/* each tile: how much the paperwork has of it — or, with no amount on it, what its walls and floors need */}
          {tiles.map((t) => { const q = qtyRow(s, job.id, t); return <ResultRow key={t.tag} icon={<Grid2x2 />} title={<><b className="font-semibold">{t.tag}</b> {t.name}</>} sub={[t.size, t.supplier, q.sf ? `${q.sf.toLocaleString('en-US')} SF on the walls and floors` : 'not on a wall or floor yet'].filter(Boolean).join(' · ')} right={t.paper ? `${t.paper.qty.toLocaleString('en-US')} ${unitWord(t.paper.unit === 'boxes' ? 'boxes' : 'SF', t.paper.qty)} on the paperwork` : q.need != null ? `${q.need.toLocaleString('en-US')} ${unitWord(q.unit, q.need)} needed` : 'No amount'} onClick={scope} /> })}
        </ResultBox>
      )
    case 'qty':
      return (
        <ResultBox title="On the paperwork against what we need" empty="No tile to check.">
          {tiles.map((t) => {
            const r = qtyRow(s, job.id, t)
            const word = r.have == null ? 'Not listed' : r.need == null ? `${r.have} ${unitWord(r.unit, r.have)}` : r.short > 0 ? `${r.short} ${unitWord(r.unit, r.short)} short` : 'Enough'
            /* (Dec 24) newer paperwork changed it: what it was */
            const was = t.revs?.length ? t.revs[t.revs.length - 1] : undefined
            return <ResultRow key={t.tag} icon={<Ruler />} title={<><b className="font-semibold">{t.tag}</b> {t.name}</>} sub={r.need != null ? `${r.have != null ? `Has ${r.have} · ` : ''}we need ${r.need} ${unitWord(r.unit, r.need)} with the extra for cuts${was ? ` · revised, was ${was.qty.toLocaleString('en-US')}` : ''}` : undefined} right={word} tone={r.short > 0 ? 'bad' : r.have != null ? 'ok' : undefined} />
          })}
        </ResultBox>
      )
    case 'order':
    case 'delivered':
      return (
        <ResultBox title={v.key === 'order' ? 'The tile order' : 'What came in'} empty="No tile order on this project yet.">
          {s.pos.filter((p) => p.jobId === job.id && p.kind === 'tile' && !/cancelled/i.test(p.note)).map((p) => <ResultRow key={p.id} icon={<Send />} title={`${p.id} · ${p.supplier}`} sub={[p.lines.map((l) => `${l.tag} ${l.qty}`).join(', '), p.storeRef ? `their order ${p.storeRef}` : ''].filter(Boolean).join(' · ')} right={p.step >= 3 ? 'All here' : p.lines.some((l) => (l.got || 0) > 0) ? 'Part came' : p.step === 2 ? `Coming ${p.eta || ''}`.trim() : 'Sent'} tone={p.step >= 3 ? 'ok' : p.lines.some((l) => (l.got || 0) > 0) ? 'warn' : undefined} onClick={() => s.open({ t: 'po', id: p.id })} />)}
          {checks.map((c) => <ResultRow key={c.tag} icon={<Truck />} title={<><b className="font-semibold">{c.tag}</b> {c.where}</>} sub={[c.supplier, c.suppliedBy ? `ordered by ${c.suppliedBy === 'GC' ? 'the GC' : c.suppliedBy.toLowerCase() === 'owner' ? 'the owner' : c.suppliedBy}` : '', c.eta && c.received < c.ordered ? `due ${c.eta}` : ''].filter(Boolean).join(' · ')} right={c.received >= c.ordered && c.ordered > 0 ? `All ${c.ordered} ${c.unit} here` : c.received > 0 ? `${c.received} of ${c.ordered} ${c.unit}` : `${c.ordered} ${c.unit} ordered`} tone={c.received >= c.ordered && c.ordered > 0 ? 'ok' : c.received > 0 ? 'warn' : undefined} />)}
        </ResultBox>
      )
    case 'tile':
      return (
        <ResultBox title="The tile and grout" empty="No tile picked yet.">
          {tiles.map((t) => <ResultRow key={t.tag} icon={<Grid2x2 />} title={<><b className="font-semibold">{t.tag}</b> {t.name}</>} sub={[t.size, t.finish, t.maker].filter(Boolean).join(' · ')} right={t.grout ? `${GROUTS[t.grout]?.name || t.grout} grout` : 'No grout'} tone={t.grout ? undefined : 'warn'} onClick={scope} />)}
        </ResultBox>
      )
    case 'layouts': {
      const all = (s.rooms[job.id] || []).flatMap((r) => r.surfaces.filter((x) => x.tile).map((x) => ({ room: r.name, x })))
      const set = all.filter((a) => a.x.layout).length
      return (
        <ResultBox title="The layouts">
          <ResultRow icon={<Grid2x2 />} title={`${set} of ${all.length} walls and floors have a layout`} sub="Every wall and floor, drawn to scale. Print or send to the designer" onClick={() => s.open({ t: 'layouts', jobId: job.id })} />
        </ResultBox>
      )
    }
    case 'heights': {
      const answers = Object.entries(rec?.checks || {})
      return (
        <ResultBox title="What the site check found" empty="Checked. Nothing kept with it.">
          {answers.map(([k, a]) => {
            const d = SITE_CHECKS.find((x) => x.k === k)
            return <ResultRow key={k} title={d?.label || k} sub={(a as any).note || ((a as any).rooms?.length ? (a as any).rooms.join(', ') : undefined)} right={(a as any).na ? 'Not needed' : (a as any).ok ? 'Yes' : (a as any).fixed ? 'Fixed' : 'No'} tone={(a as any).na ? undefined : (a as any).ok || (a as any).fixed ? 'ok' : 'bad'} />
          })}
        </ResultBox>
      )
    }
    case 'change': {
      const ch = rec?.changes || []
      return (
        <ResultBox title="What changed from the estimate" empty="Nothing changed. The scope is the estimate's.">
          {ch.map((c, i) => <ResultRow key={i} title={c.what} sub={[c.where, c.note].filter(Boolean).join(' · ') || undefined} />)}
        </ResultBox>
      )
    }
    case 'installer':
    case 'confirmed': {
      const ipo = [...s.ipos].reverse().find((x) => x.jobId === job.id && !x.extra)
      const crew = (ipo?.crew || installerOf(s, job)) as PersonKey | undefined
      const amount = ipo ? ipo.lines.reduce((n, l) => n + (l.amount || 0), 0) : 0
      return (
        <ResultBox title="The installer and his PO" empty="No installer on this project yet.">
          {crew && <ResultRow icon={<HardHat />} title={PEOPLE[crew]?.name || crew} sub={ipo ? `${ipo.id}${amount ? ` · ${fmtMoney(amount)}` : ''}` : 'No PO yet'} right={ipo ? (ipo.status === 'Accepted' ? `Accepted ${ipo.date || ''}`.trim() : ipo.status) : undefined} tone={ipo?.status === 'Accepted' ? 'ok' : undefined} onClick={ipo ? () => s.open({ t: 'ipo', id: ipo.id }) : undefined} />}
        </ResultBox>
      )
    }
    case 'materials':
    case 'matin': {
      const pos = s.pos.filter((p) => p.jobId === job.id)
      const word = (p: (typeof pos)[number]) => (/cancelled/i.test(p.note) ? 'Cancelled' : p.step >= 3 ? 'Here' : p.step === 2 ? `Confirmed${p.eta ? ` · ${p.eta}` : ''}` : p.step === 1 ? 'Sent' : 'Draft')
      return (
        <ResultBox title="Our POs" empty="No PO on this project yet.">
          {pos.map((p) => <ResultRow key={p.id} icon={<Truck />} title={`${p.id} · ${p.supplier}`} sub={[p.what, fmtMoney(p.amount)].filter(Boolean).join(' · ')} right={word(p)} tone={p.step >= 3 ? 'ok' : p.late ? 'bad' : undefined} onClick={() => s.open({ t: 'po', id: p.id })} />)}
        </ResultBox>
      )
    }
    case 'design':
    case 'walk': {
      const ev = s.events.filter((e) => e.jobId === job.id && (v.key === 'design' ? e.kind === 'meeting' : e.kind === 'walkthrough'))
      return (
        <ResultBox title={v.key === 'design' ? 'The meeting' : 'The walk-through'} empty={rec?.note === BEFORE_TILE_OS ? 'It happened before the project was in Tile OS.' : rec?.note || 'It happened. No notes kept with it.'}>
          {ev.map((e) => <ResultRow key={e.id} icon={<CalendarDays />} title={e.title} sub={[labelFromIso(e.date), timeLabel(e.start), e.people.map((p) => PEOPLE[p]?.short).filter(Boolean).join(', ')].filter(Boolean).join(' · ')} />)}
          {rec?.note && rec.note !== BEFORE_TILE_OS ? <ResultRow title="Notes" sub={rec.note} /> : null}
        </ResultBox>
      )
    }
  }
  return null
}

/** the step itself, the same way every time: what's happening (the block on top), then the work — yours to do; or,
 *  someone else's, what they do there (read only); nothing yet while it waits for the step before — and what's
 *  happened with it. Once it's done: what came of it, for everyone — its person can still change it. */
function StepPanel({ job, v, roomy, goTo, bare }: { job: Job; v: StepView; roomy?: boolean; goTo?: (k: string) => void; /** in its own window: the top of the window says where it stands — no block for it here */ bare?: boolean }) {
  const s = useStore()
  const { me, mine, admin, locked, viewOnly } = stepRights(s, v)
  const name = PEOPLE[v.owner]?.short || 'someone else'
  /* checking the fixes again is the site manager's — taking it over takes the site check */
  const take = v.key === 'fixes' && v.state === 'now' ? 'heights' : v.key
  const open = v.state !== 'done' && v.state !== 'na'
  const onSite = v.key === 'heights' || v.key === 'level' || v.key === 'delivered' || (v.key === 'fixes' && v.state === 'now')
  const hist = stepHistory(s, job, v)
  const gap = roomy ? 'mt-5' : 'mt-4'
  return (
    <>
      {!bare && <StepStatus job={job} v={v} me={me} mine={mine} admin={admin} onSite={onSite} take={take} goTo={goTo} />}
      {/* done: what came of it, for everyone — its person can open the work again to change something */}
      {v.state === 'done' ? (
        <div className={cn('flex flex-col gap-3', !bare && gap)} data-step-done>
          <StepResult job={job} v={v} />
          {mine && <DoneChange job={job} v={v} />}
        </div>
      ) : mine || (bare && admin && !locked) ? (
        /* yours — or, in a window of the same step on many projects, the admin's to do for whoever has it */
        <fieldset className={cn('m-0 min-w-0 border-0 p-0', !bare && gap)}><Body job={job} v={v} /></fieldset>
      ) : v.state === 'bad' || (bare && !locked) ? (
        <fieldset disabled className={cn('m-0 min-w-0 border-0 p-0', !bare && gap)} {...(v.state === 'bad' ? { 'data-problem-view': '' } : { 'data-view-only': '' })}><Body job={job} v={v} /></fieldset>
      ) : null}
      {/* in its own window only what people wrote shows (the notes) — the app's own log is the project's History */}
      {!bare && hist.length > 0 && (
        <div className={cn('border-t border-line-2 pt-3', gap)} data-step-history>
          <div className="mb-1 text-[0.75rem] font-semibold text-muted">What happened</div>
          <ul className="flex flex-col gap-1">
            {hist.map((e, i) => (
              <li key={i} className="flex min-w-0 gap-2 text-[0.8125rem] leading-snug">
                <span className="w-12 shrink-0 tnum text-muted">{e.date}</span>
                <span className="min-w-0 text-ink-2"><b className="font-semibold text-ink">{PEOPLE[e.who as PersonKey]?.short || 'Tile OS'}</b> · {e.title.toLowerCase().startsWith(`${v.short.toLowerCase()}:`) ? e.title.slice(v.short.length + 1).trim() : e.title}{e.detail ? <span className="text-muted"> · {e.detail}</span> : null}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  )
}

/** a finished step's person: the work stays one tap away, to change something after it's done */
function DoneChange({ job, v }: { job: Job; v: StepView }) {
  const [open, setOpen] = React.useState(false)
  return open ? (
    <fieldset className="m-0 min-w-0 border-0 p-0" data-done-change><Body job={job} v={v} /></fieldset>
  ) : (
    <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1 self-start text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-done-open>Change something here<ChevronDown className="h-3.5 w-3.5" /></button>
  )
}

/** one step, without any window around it — right on the project */
export function StepInline({ job, v, onClose, onGo, bare }: { job: Job; v: StepView; onClose?: () => void; onGo?: (k: string) => void; bare?: boolean }) {
  const host = React.useMemo(() => ({ close: () => onClose?.() }), [onClose])
  return (
    <StepHost.Provider value={host}>
      <div className="min-w-0"><StepPanel job={job} v={v} goTo={onGo} bare={bare} /></div>
    </StepHost.Provider>
  )
}

/** a part's steps, every name in full (on as many lines as it takes — nothing cut off). The ones that follow each other
 *  are joined in one strip with arrows between them (get the paperwork → enter it → the quantities); a step that stands
 *  on its own (the site check, the floor levels) is its own card. ✓ done, the one it's on (blue when it's yours), amber
 *  while it waits on someone outside, red for a problem, grey for what comes after — and under each, where it is.
 *  Tap one to see it. The same on the project and in the step's own window. */
export function PartPath({ job, list, at, onPick, label }: { job: Job; list: StepView[]; at: string; onPick: (k: string) => void; label: string }) {
  const s = useStore()
  const me = meOf(s.role)
  const groups = chainsOf(list)
  const card = (x: StepView) => {
    const w = stepNow(x, me)
    const on = x.key === at
    return (
      <button
        key={x.key}
        role="tab"
        aria-selected={on}
        onClick={() => onPick(x.key)}
        data-step={x.key}
        data-track-step={x.key}
        data-state={x.state}
        {...(on ? { 'data-on': '' } : {})}
        title={w.full}
        className={cn('flex min-w-[8.75rem] flex-1 basis-[9.5rem] flex-col rounded-[0.75rem] border px-3 pb-2.5 pt-2.5 text-left transition max-sm:min-w-[7.5rem] max-sm:basis-[8rem] max-sm:px-2.5', on ? 'border-brand-400 bg-brand-50 ring-1 ring-brand-200' : 'border-line bg-white hover:border-[#d6cfc3]')}
      >
        <span className="flex min-w-0 items-start gap-1.5">
          <span className="mt-px shrink-0"><StepIcon state={x.state} size={15} /></span>
          <span className="min-w-0 text-[0.84375rem] font-semibold leading-snug text-ink max-sm:text-[0.8125rem]" data-step-name>{stepShort(s, job, x)}</span>
        </span>
        <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-wash-3" data-step-bar={w.pct}>
          <span className={cn('block h-full rounded-full', w.bar)} style={{ width: `${w.pct}%` }} />
        </span>
        <span className={cn('mt-1.5 line-clamp-2 text-[0.75rem] leading-snug', w.tone)} data-step-now>{w.text}</span>
      </button>
    )
  }
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap items-stretch gap-2.5" data-step-bars>
      {groups.map((g) => g.length === 1 ? card(g[0]) : (
        <div key={g[0].key} className="flex min-w-0 flex-[1_1_100%] flex-wrap items-stretch gap-y-2 rounded-[0.875rem] bg-wash-2 p-1.5" data-step-chain={g.length}>
          {g.map((x, i) => (
            <React.Fragment key={x.key}>
              {i > 0 && <span className="flex w-5 shrink-0 items-center justify-center text-[#a39b8e]" aria-hidden><ChevronRight className="h-4 w-4" strokeWidth={2.25} /></span>}
              {card(x)}
            </React.Fragment>
          ))}
        </div>
      ))}
    </div>
  )
}
/** which steps follow each other: in the part's order, a step that waits for one already in the strip joins it; one
 *  that doesn't starts its own */
export function chainsOf(list: StepView[]): StepView[][] {
  const out: StepView[][] = []
  list.forEach((v) => {
    const cur = out[out.length - 1]
    if (cur && v.after.some((k) => cur.some((x) => x.key === k))) cur.push(v)
    else out.push([v])
  })
  return out
}
/** where a step is, in a few words that change with it — "Being revised · back Nov 4", "Delivery Nov 5", "Delivered
 *  Oct 30", "3 of 6 matched" — and how full its own bar is */
export function stepNow(x: StepView, me: PersonKey): { text: string; full: string; pct: number; bar: string; tone: string } {
  const day = (iso: string) => (iso === TODAY ? 'today' : labelFromIso(iso))
  const note = (x.note || '').trim()
  const frac = note.match(/(\d+) of (\d+)/)
  const part = frac && Number(frac[2]) ? Math.round((Number(frac[1]) / Number(frac[2])) * 100) : undefined
  const who = x.owner === me ? 'Your turn' : PEOPLE[x.owner]?.short || ''
  const cut = (t: string) => t.replace(/\s*·\s*uploaded\s*/i, ' · ').replace(/^(.{0,60}).*$/s, '$1')
  if (x.state === 'done') {
    const text = x.key === 'getpaper' ? `Got it${x.doneOn ? ` · ${x.doneOn}` : ''}`
      : x.key === 'delivered' ? `Delivered${x.doneOn ? ` ${x.doneOn}` : ''}`
        : x.key === 'order' && /delivery (.+)$/i.test(note) ? `Delivery ${note.match(/delivery (.+)$/i)![1]}`
          : x.key === 'qty' ? 'Enough of every tile'
            : note && note.length <= 40 && !/^done$/i.test(note) ? note
              : `Done${x.doneOn ? ` ${x.doneOn}` : ''}`
    return { text, full: note || text, pct: 100, bar: 'bg-[#2c8a5b]', tone: 'text-[#2c6b4b]' }
  }
  if (x.state === 'bad') return { text: cut(note) || 'A problem', full: note, pct: part ?? 100, bar: 'bg-bad-500', tone: 'font-medium text-bad-700' }
  if (x.state === 'wait') {
    const text = x.key === 'qty' ? `Being revised${x.due ? ` · back ${day(x.due)}` : ''}`
      : x.key === 'delivered' && x.due ? `Coming ${day(x.due)}`
        : x.key === 'order' && x.due ? `Asked · back ${day(x.due)}`
          : cut(note) || `Waiting${x.due ? ` · back ${day(x.due)}` : ''}`
    return { text, full: note || text, pct: part ?? 55, bar: 'bg-warn-500', tone: 'text-warn-700' }
  }
  /* the quantities check themselves once the paperwork is in — nobody's turn until something's short */
  if (x.key === 'qty' && (x.state === 'later' || (x.state === 'now' && /^After the tile/.test(note)))) return { text: 'Checks itself', full: 'Once the paperwork is in, the quantities are checked by themselves against what the estimate needs', pct: 0, bar: '', tone: 'text-muted' }
  if (x.state === 'now') {
    const late = !!x.due && x.due < TODAY
    const text = [who, part != null ? frac![0] : x.key === 'delivered' && x.due ? `coming ${day(x.due)}` : '', late ? 'late' : ''].filter(Boolean).join(' · ')
    return { text, full: note || text, pct: part ?? 8, bar: 'bg-brand-500', tone: late ? 'font-medium text-bad-600' : x.owner === me ? 'font-medium text-brand-700' : 'text-muted' }
  }
  if (x.state === 'na') return { text: 'Not needed', full: 'Not needed on this project', pct: 0, bar: '', tone: 'text-faint' }
  return { text: 'Not yet', full: note || 'Not yet', pct: 0, bar: '', tone: 'text-faint' }
}

/** one step in its own small window (from Today, a task, the project's list, a link): the step and its work — or,
 *  done, what came of it — and nothing else. The part's other steps aren't in it. */
export function StepModal({ jobId, k: k0raw, level }: { jobId: string; k: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const all = job ? stepsFor(s, job) : []
  /* a step that's part of another (Enter tile & grout → Enter paperwork) opens that one */
  const k = all.find((x) => x.key === k0raw)?.into || k0raw
  const v = all.find((x) => x.key === k)
  const body = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { body.current?.scrollTo?.({ top: 0 }) }, [k])
  /* once something happens to it here — done, not needed, waiting on someone, given to someone else — the window closes
     by itself; the pop-up says what happened. Opened to look at one that was already done: it stays. It never moves on
     to another step by itself */
  const me0 = meOf(s.role)
  const opened = React.useRef<{ k: string; state: string; owner?: string } | null>(null)
  if (v && opened.current?.k !== k) opened.current = { k, state: v.state, owner: v.owner }
  const moved = !!v && !!opened.current && opened.current.k === k && (
    (v.state !== opened.current.state && ['done', 'na', 'wait'].includes(v.state)) ||
    (v.owner !== opened.current.owner && v.owner !== me0))
  const top = s.modals.length - 1 === level
  /* the paperwork being read, or what it entered on screen (with Take it back): it stays until that's seen */
  const busy = useReadBusy(jobId)
  /* (Dec 9) one of the three to start with on Today: it says so on top, and why */
  const firstMark = useFirsts((x) => x.map[`s:${jobId}:${k}`])
  React.useEffect(() => {
    if (!top || busy || !moved) return
    const t = setTimeout(() => useStore.getState().closeLevel(level), 450)
    return () => clearTimeout(t)
  }, [moved, top, busy])
  if (!job || !v) return null
  const tk = trackOf(v)
  const part = (tk && TRACKS.find((t) => t.key === tk)?.label) || PHASES.find((p) => p.key === v.phase)?.label || 'Getting ready'
  /* the same words as the line it was opened from — on Today, the project, a check-in */
  const title = todoOf(v)
  const { me, mine, admin } = stepRights(s, v)
  const h = stepHead(v, me, mine)
  const open = v.state !== 'done' && v.state !== 'na'
  const theirs = !mine && open
  /* checking the fixes again is the site manager's — taking it over takes the site check */
  const take = v.key === 'fixes' && v.state === 'now' ? 'heights' : v.key
  const rec = s.stepRecs[jobId]?.[v.key]
  const notes = rec?.notes || []
  /* your own work needs the room; anything else is the same small window as a task */
  const work = mine && open
  /* the same lines as every window: When — its day; Status — where it stands (waiting, not yet, done) */
  const isWhen = v.state === 'now' || v.state === 'bad'
  const dueWord = v.due ? (labelFromIso(v.due) === 'Tomorrow' ? 'tomorrow' : labelFromIso(v.due) === 'Today' ? 'today' : labelFromIso(v.due)) : ''
  const whenWords = isWhen ? h.state : v.state === 'wait' && v.due ? `${['delivered', 'matin'].includes(v.key) ? 'Coming' : ['design', 'walk'].includes(v.key) ? 'Set for' : 'Follow up'} ${dueWord}` : undefined
  const status = isWhen ? undefined : h.state
  /* the window's bottom bar: the step's buttons go there — the same place as every window's */
  const [slot, setSlot] = React.useState<HTMLElement | null>(null)
  return (
    <Modal
      level={level}
      /* the same size as every window that opens from a list — a task, a step, waiting on the GC — and on the right */
      size="md"
      side
      onClose={s.close}
      title={title}
      header={<WinHead kind={{ icon: <ListChecks />, label: `Getting ready · ${part}` }} place={job.name} onPlace={() => s.open({ t: 'job', id: job.id })} title={title} who={h.who} whoText={h.whoText}
        state={whenWords} tone={isWhen ? h.tone : undefined} status={status} statusTone={h.tone} problem={h.problem} first={v.state !== 'done' && v.state !== 'na' ? firstMark : undefined}
        whoLabel={v.state === 'done' ? 'Who did it' : 'Who does it'}
        moreItems={[
          ...(admin ? stepMoreItems(s.stepRecs[job.id]?.[v.key], job, v) : []),
          /* (Dec 1) yours, not done: off your Today without doing it (it stays on the project) */
          ...(v.owner && realOwner(s, v.owner) === meOf(s.role) && v.state !== 'done' && v.state !== 'na' ? [<MenuItem key="ignore" icon={<EyeOff className="h-4 w-4" />} hint="Off your Today. It stays on the project" onSelect={() => { ignoreThings([stepIgnore(job.id, v.key)]); s.closeLevel(level) }} data-step-ignore>Ignore</MenuItem>] : []),
        ]} moreLabel="More for this step"
        /* one added just for this project: the bin takes it off */
        remove={admin && v.only ? () => askDelete('Delete this step?', () => { removeJobStep(job.id, v.key); s.close() }, `${v.short}. Only on this project.`) : undefined}
        /* the admin gives it to someone else — or takes it over — right here; its day moves the same way */
        whoPick={(admin || v.owner === me) && open ? { people: insidePeople(s), me, current: v.owner, onPick: (p) => setStepOwner(job.id, take, p) } : undefined}
        /* (Dec 7) its day moves the same with no day of its own yet (it's due today) */
        whenPick={(admin || mine) && open && isWhen ? { value: v.due ? labelFromIso(v.due) : 'Today', onPick: (d) => setStepDue(job.id, v.key, d) } : undefined}
        /* who's watching — the same as on a task */
        watch={open ? { people: insidePeople(s), me, current: rec?.followers || [], onToggle: (p) => toggleStepFollow(job.id, v.key, p), anyone: mine || admin, doers: v.owner ? [v.owner] : [] } : undefined}
        /* its star — on top of your list */
        star={open ? { on: starredBy(rec?.stars, me), toggle: () => toggleStepStar(job.id, v.key) } : undefined}
        attrs={{ 'data-step-status': '', 'data-step-state': v.state, ...(theirs && v.state !== 'later' ? { 'data-not-mine': '' } : {}), ...(v.state === 'later' ? { 'data-locked': '' } : {}) }} />}
      /* the buttons at the bottom: someone else's — Remind them; yours — the work's own buttons */
      footer={<>
        {theirs && v.state !== 'later' && <Button variant="primary" className="ml-auto max-sm:flex-1" icon={<BellRing />} onClick={() => remindStep(job, v)} data-remind-step>Remind {PEOPLE[v.owner]?.short || 'them'}</Button>}
        <div ref={setSlot} className="contents" data-step-foot />
        {/* (Dec 7) yours, due today or late: off to tomorrow in one tap (the same as a to-do's) */}
        {mine && open && isWhen && (!v.due || v.due <= TODAY) && <Button icon={<Sun />} onClick={() => { setStepDue(job.id, v.key, 'Tomorrow'); s.close() }} data-step-tomorrow>Tomorrow</Button>}
      </>}
    >
      <div ref={body} className="min-w-0" data-step-view={v.key}>
        <div className="flex flex-col gap-[1.375rem] sm:gap-3.5" data-step-open={v.key}>
          {/* (Dec 1) its work on white, under the white list (its buttons are the tiles on top) — nothing to show: nothing */}
          <div className="rounded-[1.125rem] bg-pure px-4 py-4 shadow-[0_1px_2px_rgba(35,30,20,.05),0_0_0_1px_rgba(35,30,20,.045)] has-[>[data-step-work]:empty]:hidden sm:py-3">
            <div className="min-w-0 empty:hidden" data-step-work>
              <FootSlot.Provider value={theirs ? null : slot}>
                <StepHost.Provider value={{ close: s.close }}><StepPanel job={job} v={v} roomy bare goTo={(key) => s.swap({ t: 'step', jobId, k: key })} /></StepHost.Provider>
              </FootSlot.Provider>
            </div>
          </div>
          {/* what people wrote on it, and a box to add one — the same as on a task */}
          <Notes kind="step" me={me} notes={notes} onAdd={open ? (x) => noteStep(job.id, v.key, x) : undefined} />
          {/* when it came on the list (or got done), and by whom — the same quiet line as a task's */}
          <StepRecord job={job} v={v} me={me} />
        </div>
      </div>
    </Modal>
  )
}

/** where a step stands, for the top of its window: whose it is, when — or waiting, done, not yet — and a problem */
function stepHead(v: StepView, me: PersonKey, mine: boolean): { who?: PersonKey; whoText?: string; state?: string; tone?: WinTone; problem?: string } {
  const whose = mine ? 'You' : PEOPLE[v.owner]?.short || 'Someone'
  const due = dueWords(v)
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
  if (v.state === 'done') return { who: v.doneBy, whoText: v.doneBy ? (v.doneBy === me ? 'You' : PEOPLE[v.doneBy]?.short) : undefined, state: v.note === BEFORE_TILE_OS ? BEFORE_TILE_OS : `Done${v.doneOn ? ` ${v.doneOn}` : ''}`, tone: 'ok' }
  if (v.state === 'na') return { state: 'Not needed on this project', tone: 'quiet' }
  if (v.state === 'later') return { who: v.owner, whoText: whose, state: v.key === 'installer' && v.waitsKey === 'estimate' ? 'Not yet. His PO is made from the estimate' : `Not yet · after ${v.waitsFor || 'the step before'}`, tone: 'quiet' }
  if (v.state === 'wait') return { who: v.owner, whoText: whose, state: v.note ? cap(v.note) : 'Waiting', tone: 'warn' }
  const problem = v.state === 'bad' ? cap((v.note || '').split(' · ')[0].replace(/^No(?: —|\.| ·) /, '') || 'A problem') : undefined
  /* (Dec 7) no day of its own: Anytime, the same as its line on Today — tap it to give it one */
  return { who: v.owner, whoText: whose, state: due ? cap(due.text) : 'Anytime', tone: due?.late ? 'late' : undefined, problem }
}

/** the other steps of its part, in order, each in a few words — done (when, who), whose turn, waiting, later. The
 *  path of it, quiet, at the bottom: made → sent → accepted. Tap one to see it */
function LineSteps({ job, v, onPick }: { job: Job; v: StepView; onPick: (k: string) => void }) {
  const s = useStore()
  const me = meOf(s.role)
  const tk = trackOf(v)
  const t = tk ? tracksFor(s, job).find((x) => x.key === tk) : undefined
  const list = t ? t.steps.filter((x) => x.state !== 'na' && !x.into) : []
  if (!t || list.length < 2) return null
  const words = (x: StepView) => x.state === 'done' ? `Done${x.doneOn ? ` ${x.doneOn}` : ''}${x.doneBy ? ` · ${x.doneBy === me ? 'you' : PEOPLE[x.doneBy]?.short || ''}` : ''}`
    : x.state === 'later' ? 'Later' : x.state === 'wait' ? 'Waiting' : x.state === 'bad' ? 'A problem' : x.owner === me ? 'Your turn' : `${PEOPLE[x.owner]?.short || 'Their'}’s turn`
  return (
    <div className="mt-5 border-t border-line-2 pt-3" data-line-steps={t.key}>
      <div className="mb-1 text-[0.75rem] font-semibold text-muted">{t.label}</div>
      <ul className="flex flex-col">
        {list.map((x) => {
          const on = x.key === v.key
          return (
            <li key={x.key}>
              <button type="button" onClick={() => onPick(x.key)} disabled={on} data-line-step={x.key} data-state={x.state} {...(on ? { 'data-on': '' } : {})} className="flex min-h-9 w-full min-w-0 items-baseline gap-3 py-1 text-left text-[0.875rem] disabled:cursor-default">
                <span className={cn('min-w-0 flex-1 break-words', on ? 'font-semibold text-ink' : 'text-ink-2 hover:text-ink')}>{todoOf(x)}</span>
                <span className={cn('shrink-0 text-[0.8125rem]', x.state === 'done' ? 'text-[#2c6b4b]' : x.state === 'bad' ? 'font-medium text-bad-600' : x.state === 'now' && x.owner === me ? 'font-medium text-brand-700' : 'text-muted')}>{words(x)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** what the marks mean — the same everywhere */
export function Legend({ className }: { className?: string }) {
  const items: [StepView['state'], string][] = [['done', 'Done'], ['now', 'To do'], ['wait', 'Waiting'], ['bad', 'Problem'], ['later', 'Not yet']]
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.71875rem] font-medium text-muted', className)}>
      {items.map(([st, l]) => <span key={st} className="inline-flex items-center gap-1.5"><StepIcon state={st} size={14} />{l}</span>)}
    </div>
  )
}

/** the admin's few extra things with a step, in one small menu: not needed here, not done after all, give it to
 *  someone else on this project — and Who does what, where every step's person is set for every project */
/** a step's line: its own ··· with the few rare ones */
function StepMore({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const items = stepMoreItems(s.stepRecs[job.id]?.[v.key], job, v)
  if (!items.length) return null
  return (
    <Menu align="end" width={260} trigger={<button aria-label="More for this step" title="More" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-wash hover:text-ink"><MoreHorizontal className="h-[1.125rem] w-[1.125rem]" /></button>}>
      {items}
    </Menu>
  )
}
/** the step's few rare ones, for its ··· (the window's own ···: with Star it and Delete) */
function stepMoreItems(rec: { done?: unknown; wait?: unknown } | undefined, job: Job, v: StepView): React.ReactNode[] {
  const reopenable = v.custom || ['getpaper', 'rooms', 'qty', 'heights', 'design', 'walk', 'order', 'delivered', 'change', 'layouts', 'matin', 'confirmed'].includes(v.key)
  const items: { label: string; run: () => void; attr?: string }[] = v.state === 'na' ? [{ label: 'Needed after all', run: () => skipStep(job.id, v.key, false) }]
    : v.state === 'done' ? (reopenable && rec?.done ? [{ label: 'Not done after all', run: () => reopenStep(job.id, v.key) }] : [])
      : [
          /* done outside the app, or just done: checked off right here */
          { label: 'Mark it done', run: () => markStep(job.id, v.key), attr: 'data-step-mark' },
          ...(rec?.wait ? [{ label: 'Not waiting any more', run: () => stopWaiting(job.id, v.key) }] : []),
          { label: 'Not needed on this project', run: () => skipStep(job.id, v.key, true), attr: 'data-step-skip' },
        ]
  return items.map((x) => <MenuItem key={x.label} onSelect={x.run} {...(x.attr ? { [x.attr]: '' } : {})}>{x.label}</MenuItem>)
}

/* ---------------- small pieces ---------------- */
/** a row that opens something to look at (a PO, a file, a problem) — it still opens when the step is someone else's
 *  (a step you only see has its buttons off, not its links) */
function OpenRow({ onClick, className, children, ...rest }: React.HTMLAttributes<HTMLDivElement> & { onClick: () => void; title?: string }) {
  return <div role="button" tabIndex={0} {...rest} onClick={onClick} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } }} className={cn('cursor-pointer', className)}>{children}</div>
}
function Block({ title, right, children, className }: { title: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  /* (Dec 24, direction A) in the step's own window its work is on a white card already: the card's lines */
  const inWin = !!React.useContext(StepHost)
  if (inWin) return (
    <section className={cn('-mx-4', className)} data-step-block>
      <header className="flex min-h-7 items-center gap-3 px-4 pb-1">
        <h4 className="text-[0.8125rem] font-semibold text-muted">{title}</h4>
        {right && <span className="ml-auto flex min-w-0 items-center gap-2 text-[0.78125rem] text-muted">{right}</span>}
      </header>
      <div className="border-t border-line-2">{children}</div>
    </section>
  )
  return (
    <section className={cn('overflow-hidden rounded-xl border border-line', className)}>
      <header className="flex min-h-10 items-center gap-3 border-b border-line-2 bg-wash px-4 py-2 sm:min-h-9 sm:py-1.5">
        <h4 className="text-[0.8125rem] font-bold text-ink">{title}</h4>
        {right && <span className="ml-auto flex min-w-0 items-center gap-2 text-[0.78125rem] text-muted">{right}</span>}
      </header>
      <div>{children}</div>
    </section>
  )
}
const Quiet = ({ children }: { children: React.ReactNode }) => <div className="px-4 py-3 text-[0.84375rem] text-muted">{children}</div>
/* the work's buttons — on a phone the same size: two share the row, three or more one under the other. In a step's own
   window they sit in its bottom bar, the same place as every window's buttons */
const ACTS = 'flex flex-wrap items-center justify-end gap-2 max-sm:items-stretch max-sm:[&>button]:h-auto max-sm:[&>button]:min-h-11 max-sm:[&>button]:flex-1 max-sm:[&>button]:basis-0 max-sm:[&>button]:min-w-fit max-sm:[&>button]:whitespace-normal max-sm:[&>button]:py-2 max-sm:[&>button]:text-center max-sm:[&:has(>button:nth-of-type(3))]:flex-col max-sm:[&:has(>button:nth-of-type(3))>button]:basis-auto'
/** the window's bottom bar, when the step is in its own window */
const FootSlot = React.createContext<HTMLElement | null>(null)
const Actions = ({ children }: { children: React.ReactNode }) => {
  const slot = React.useContext(FootSlot)
  /* (Dec 1) in a step's own window: its tiles, under the step's name */
  /* (Dec 21, 22:33) its buttons in the same one row as Tomorrow beside them — the same as every window's */
  if (slot) return createPortal(<div className={cn(TILE_KIDS, 'contents')} data-step-actions>{children}</div>, slot)
  return <div className={cn(ACTS, 'mt-5')} data-step-actions>{children}</div>
}
const Good = ({ children }: { children: React.ReactNode }) => <div className="mt-4 flex items-center gap-2 rounded-xl bg-ok-50 px-4 py-3 text-[0.875rem] font-medium text-ok-700"><Check className="h-4 w-4" />{children}</div>

/** waiting on someone outside — who, and the day it comes back */
function WaitFor({ job, k, who, label = 'Asked them · waiting' }: { job: Job; k: string; who: string; label?: string }) {
  const s = useStore()
  const was = s.stepRecs[job.id]?.[k]?.wait
  const [open, setOpen] = React.useState(false)
  const [on, setOn] = React.useState(was?.on || who)
  const [back, setBack] = React.useState('Tomorrow')
  const [note, setNote] = React.useState('')
  return (
    <Pop open={open} onOpenChange={setOpen} align="end" width={360} trigger={<Button variant="ghost" icon={<Hourglass />} data-wait-for>{was ? 'Followed up, still waiting' : label}</Button>}>
      <div className="text-[0.875rem] font-semibold text-ink">Waiting on</div>
      <TextInput className="mt-2" value={on} onChange={(e) => setOn(e.target.value)} placeholder="The tile store, the GC…" />
      {was && <><div className="mt-3 text-[0.875rem] font-semibold text-ink">What they said</div><TextInput className="mt-2" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. it ships Wednesday" /></>}
      <div className="mt-3 text-[0.875rem] font-semibold text-ink">Back on the list</div>
      <div className="mt-2"><DatePresets value={back} onPick={setBack} presets={['Tomorrow', 'Wed', 'Thu', 'Fri', 'Next Mon']} /></div>
      <div className="mt-2 text-[0.75rem] text-muted">It’s off the list until then, not done. It comes back that day if it hasn’t come.</div>
      <div className="mt-3 flex justify-end"><Button variant="primary" disabled={!on.trim()} onClick={() => { waitOnStep(job.id, k, on.trim(), back, note.trim() || undefined); setOpen(false) }}>Save</Button></div>
    </Pop>
  )
}
/** the tile didn't come on its day: followed up with the store — when it's coming now, and what they said */
function TileNotYet({ job }: { job: Job }) {
  const [open, setOpen] = React.useState(false)
  const [when, setWhen] = React.useState('Tomorrow')
  const [note, setNote] = React.useState('')
  return (
    <Pop open={open} onOpenChange={setOpen} align="end" width={360} trigger={<Button icon={<Hourglass />} data-tile-not-yet>Not here yet · followed up</Button>}>
      <div className="text-[0.875rem] font-semibold text-ink">What the store said</div>
      <TextInput className="mt-2" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. on the truck Thursday" />
      <div className="mt-3 text-[0.875rem] font-semibold text-ink">When it’s coming now</div>
      <div className="mt-2"><DatePresets value={when} onPick={setWhen} presets={['Tomorrow', 'Wed', 'Thu', 'Fri', 'Next Mon']} /></div>
      <div className="mt-2 text-[0.75rem] text-muted">It’s off the list until that day, then it’s back, to check it in.</div>
      <div className="mt-3 flex justify-end"><Button variant="primary" onClick={() => { tileNotYet(job.id, when, note.trim() || undefined); setOpen(false) }}>Save</Button></div>
    </Pop>
  )
}

function Body({ job, v }: { job: Job; v: StepView }) {
  switch (v.key) {
    case 'estimate': return <EstimateStep job={job} />
    case 'getpaper': return <GetPaper job={job} v={v} />
    case 'rooms': return <EnterPaper job={job} v={v} />
    /* tile & grout is part of entering the paperwork now — the same rows have the picture and the grout */
    case 'qty': return <Quantities job={job} v={v} />
    case 'tile': return <Selections job={job} />
    case 'design':
    case 'walk': return <Meeting job={job} v={v} />
    case 'change': return <EstimateCheck job={job} v={v} />
    case 'installer': return <Installer job={job} />
    case 'confirmed': return <Confirmed job={job} v={v} />
    case 'setup': return <Setup job={job} v={v} />
    case 'order': return <Order job={job} v={v} />
    case 'deposit': return <Deposit job={job} />
    case 'heights': return <SiteCheck job={job} v={v} />
    case 'fixes': return <SiteFixes job={job} v={v} />
    case 'level': return <FloorLevels job={job} v={v} />
    case 'materials': return <Materials job={job} v={v} />
    case 'matin': return <MaterialsIn job={job} v={v} />
    case 'delivered': return <Delivered job={job} v={v} />
    case 'layouts': if (!v.only) return <Layouts job={job} v={v} />
      break
    case 'sheets': if (!v.only) return <Sheets job={job} v={v} />
  }
  return <Custom job={job} v={v} />
}

/* ================= the estimate: what we're tiling ================= */
/** no rooms yet: add the estimate right here (it's read, and the rooms, walls and floors fill in) — or a room at a
 *  time. Once it's in: what we're tiling, one tap from the scope of work */
function EstimateStep({ job }: { job: Job }) {
  const s = useStore()
  if (!(s.rooms[job.id] || []).length) return <ScopeStart job={job} bare />
  return <Tiling job={job} />
}
function Tiling({ job }: { job: Job }) {
  const s = useStore()
  const rooms = s.rooms[job.id] || []
  const sf = rooms.reduce((n, r) => n + r.surfaces.reduce((m, x) => m + (x.sf || 0), 0), 0)
  const files = s.files.filter((f) => f.jobId === job.id && /estimate/i.test(`${f.doc || ''} ${f.name}`))
  return (
    <ResultBox title="What we’re tiling" empty="No rooms on it yet.">
      {rooms.length > 0 && <ResultRow icon={<Ruler />} title={`${rooms.length} ${rooms.length === 1 ? 'room' : 'rooms'}${sf ? ` · ${sf.toLocaleString('en-US')} SF` : ''}`} sub={rooms.map((r) => r.name).join(', ')} onClick={() => s.open({ t: 'scopewin', jobId: job.id })} />}
      {files.map((f) => <ResultRow key={f.id} icon={<FileText />} title={f.name} sub={[PEOPLE[f.by]?.short, f.at].filter(Boolean).join(' · ')} onClick={() => void showFile(f, files)} />)}
    </ResultBox>
  )
}

/* ================= the tile paperwork: get it, enter it, check the quantities ================= */
type Flat = { room: string; x: Surface }
const flatOf = (s: Pick<Store, 'rooms'>, jobId: string): Flat[] => (s.rooms[jobId] || []).flatMap((r) => r.surfaces.map((x) => ({ room: r.name, x })))
const wasteOf = (s: Store, x: Surface) => (isWall(x.name) ? s.rules.waste?.walls : s.rules.waste?.floors) ?? 10
export type QtyRow = { t: Tile; on: Flat[]; sf: number; unit: 'SF' | 'boxes'; need?: number; have?: number; short: number }
/** one tile: how much the paperwork has against what its walls and floors need (with the extra for cuts) */
export function qtyRow(s: Store, jobId: string, t: Tile): QtyRow {
  const on = flatOf(s, jobId).filter((f) => hasTile(f.x, t.tag))
  const sf = Math.round(on.reduce((n, f) => n + sfFor(jobId, f.x, t.tag), 0))
  const needSF = Math.ceil(on.reduce((n, f) => n + sfFor(jobId, f.x, t.tag) * (1 + wasteOf(s, f.x) / 100), 0))
  const unit = t.paper?.unit || 'SF'
  const need = !on.length || !sf ? undefined : unit === 'boxes' ? (t.boxSF ? Math.ceil(needSF / t.boxSF) : undefined) : needSF
  const have = t.paper?.qty
  const short = have != null && need != null ? Math.max(0, need - have) : 0
  return { t, on, sf, unit, need, have, short }
}
const unitWord = (u: 'SF' | 'boxes', n?: number) => (u === 'boxes' ? (n === 1 ? 'box' : 'boxes') : 'SF')
/** (Dec 24) our quantities, for the tile store: each wall and floor that gets tile — its room, its tile when it has one
 *  already, its square feet, and with the extra for cuts (the company's own, Settings) */
export function ourAreas(s: Store, jobId: string): QtyLine[] {
  const tiles = s.tiles[jobId] || {}
  return (s.rooms[jobId] || []).flatMap((r) => r.surfaces.filter((x) => takesTile(x.name) && (x.sf || 0) > 0).map((x) => {
    const t = x.tile ? tiles[x.tile] : undefined
    return { room: r.name, surface: x.name, ...(x.tile ? { tile: t ? `${t.tag} ${t.name}`.trim() : x.tile } : {}), sf: Math.round(x.sf || 0), withExtra: Math.ceil((x.sf || 0) * (1 + wasteOf(s, x) / 100)) }
  }))
}

/** (Dec 24, Jacob: "the tile store… waits for our quantities… with the click of a button") our numbers, to the store:
 *  each tile, how much — then one button. It goes from Tile OS with the spreadsheet attached; each tile remembers what
 *  we sent, and their paperwork is checked against it when it comes */
function SendOurQty({ job }: { job: Job }) {
  const s = useStore()
  const lines = ourAreas(s, job.id)
  const store = tileStoreOf(s, job.id)
  const emails = store ? supplierEmails(s, store) : []
  const sent = s.stepRecs[job.id]?.getpaper?.sent
  const me = PEOPLE[meOf(s.role)]
  const [open, setOpen] = React.useState(false)
  const [to, setTo] = React.useState(emails.join(', '))
  const [text, setText] = React.useState(() => ['Hi,', '', `Here are our tile quantities for ${job.name}${job.address && job.address !== job.name ? ` (${job.address})` : ''}, wall by wall and floor by floor. They include the extra for cuts. The spreadsheet is attached.`, '', 'Please send us your paperwork when it’s ready.', '', 'Thanks,', me?.name || 'Cobblestone'].join('\n'))
  const [busy, setBusy] = React.useState(false)
  const direct = mailLive()
  if (!lines.length) return null
  const total = lines.reduce((n, l) => n + l.withExtra, 0)
  const done = () => { markQtySent(job.id, { to: to.trim(), store: store || undefined, areas: lines }); setOpen(false) }
  const send = async () => {
    if (busy) return
    setBusy(true)
    try {
      const r = await emailQuantities(job.id, { to, message: text, lines })
      if (!r.ok) { toast.error(r.why); return }
      done()
    } finally { setBusy(false) }
  }
  const copy = async () => {
    const table = [...lines.map((l) => `${l.room} · ${l.surface}${l.tile ? ` (${l.tile})` : ''}: ${l.withExtra.toLocaleString('en-US')} SF`), `Total: ${total.toLocaleString('en-US')} SF`].join('\n')
    try { await navigator.clipboard.writeText(`${text}\n\n${table}`); toast('Copied. Paste it into your email') } catch { toast('Couldn’t copy. Select the text and copy it') }
  }
  return (
    <Block title="Our quantities" right={sent ? `Sent to ${sent.to} ${sent.at}` : 'with the extra for cuts'}>
      <div data-our-qty>
        {lines.map((l) => (
          <div key={`${l.room}|${l.surface}`} className="flex min-w-0 items-center gap-3 border-t border-line-2 px-4 py-2.5 first:border-t-0" data-our-qty-line={`${l.room} · ${l.surface}`}>
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block break-words text-[0.875rem] font-medium text-ink">{l.room} · {l.surface}</span>
              {l.tile && <span className="block break-words text-[0.78125rem] text-muted">{l.tile}</span>}
            </span>
            <span className="shrink-0 text-right text-[0.875rem] font-semibold tnum text-ink">{l.withExtra.toLocaleString('en-US')} SF</span>
          </div>
        ))}
        <div className="flex items-center gap-3 border-t border-line-2 px-4 py-2.5 text-[0.875rem]" data-our-qty-total>
          <span className="flex-1 font-semibold text-ink">Total</span>
          <span className="shrink-0 font-semibold tnum text-ink">{total.toLocaleString('en-US')} SF</span>
        </div>
      </div>
      {!open ? (
        <div className="flex justify-end border-t border-line-2 px-4 py-3">
          <Button variant={sent ? undefined : 'primary'} icon={<Send />} onClick={() => setOpen(true)} data-our-qty-open>{sent ? 'Send them again' : store ? `Send to ${store}` : 'Send to the tile store'}</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 border-t border-line-2 px-4 py-3" data-our-qty-send>
          <Field label="To"><TextInput value={to} onChange={(e) => setTo(e.target.value)} placeholder={store ? `${store}’s email` : 'The tile store’s email'} data-our-qty-to /></Field>
          <Field label="Message"><TextArea rows={7} value={text} onChange={(e) => setText(e.target.value)} /></Field>
          <div className="text-[0.8125rem] text-muted">The table goes in the email, and the spreadsheet with it.</div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <span className="ml-auto" />
            <Button icon={<Copy />} onClick={copy}>Copy</Button>
            {direct
              ? <Button variant="primary" icon={<Send />} disabled={busy || !/@/.test(to)} onClick={send} data-our-qty-go>{busy ? 'Sending…' : 'Send'}</Button>
              : <Button variant="primary" icon={<Check />} onClick={done} data-our-qty-mark>Mark it sent</Button>}
          </div>
        </div>
      )}
    </Block>
  )
}
const PAPER_OK = (f: File) => /pdf|image/.test(f.type) || /\.(pdf|jpe?g|png|webp|heic)$/i.test(f.name)

/** 1 · someone gets the paperwork from the store and puts it here */
function GetPaper({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const input = React.useRef<HTMLInputElement>(null)
  const [over, setOver] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const kept = s.files.filter((f) => f.jobId === job.id && f.kind === 'paperwork')
  const up = async (list: File[]) => {
    const files = list.filter(PAPER_OK)
    if (!files.length) { toast('Pick a PDF or photos of the paperwork'); return }
    setBusy(true)
    try { await keepFiles(job.id, files, 'paperwork') } finally { setBusy(false) }
  }
  /* whoever enters the paperwork: upload it here and it's read and entered right away — tiles, walls and floors. (Dec 24)
     The store waits for our numbers: they go first, in one go */
  if (scopeLock(s, job.id).canEdit) return (
    <div className="flex flex-col gap-4">
      {!kept.length && <SendOurQty job={job} />}
      <PaperRead job={job} />
      {v.state !== 'done' && !kept.length && (
        <Actions>
          <WaitFor job={job} k="getpaper" who="The tile store" label="Asked the store · waiting" />
          <Button variant="ghost" icon={<Check />} onClick={() => markStep(job.id, 'getpaper', 'Got it · on paper', { close: true })}>Got it on paper</Button>
        </Actions>
      )}
    </div>
  )
  return (
    <div className="flex flex-col gap-4">
      {kept.length > 0 && (
        <Block title="The paperwork" right={`${kept.length} file${kept.length === 1 ? '' : 's'}`}>
          {kept.map((f) => (
            <OpenRow key={f.id} onClick={() => void showFile(f, kept)} className="flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left first:border-t-0 hover:bg-wash/60">
              <FileText className="h-4 w-4 shrink-0 text-faint" />
              <span className="min-w-0 flex-1 break-words text-[0.875rem] font-semibold text-ink">{f.name}</span>
              <span className="shrink-0 text-[0.78125rem] text-muted">{f.at} · {sizeLabel(f.size)}</span>
            </OpenRow>
          ))}
        </Block>
      )}
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void up(Array.from(e.dataTransfer.files || [])) }}
        className={cn('flex items-center gap-4 rounded-xl border-2 border-dashed px-4 py-4 transition max-sm:flex-wrap', over ? 'border-brand-400 bg-brand-50/60' : 'border-[#d8d2c8] bg-wash')}
      >
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-brand-600 shadow-xs"><Upload className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.90625rem] font-semibold text-ink">{kept.length ? 'Newer paperwork? Upload it too' : 'Upload the paperwork when it comes'}</span>
          <span className="block text-[0.8125rem] text-muted">PDF or photos</span>
        </span>
        <Button size="sm" variant="primary" icon={<Upload />} disabled={busy} onClick={() => input.current?.click()}>{busy ? 'Uploading…' : 'Upload'}</Button>
        <input ref={input} type="file" multiple accept="application/pdf,image/*" className="hidden" onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; void up(l) }} />
      </div>
      {v.state !== 'done' && (
        <Actions>
          <WaitFor job={job} k="getpaper" who="The tile store" label="Asked the store · waiting" />
          <Button variant="ghost" icon={<Check />} onClick={() => markStep(job.id, 'getpaper', 'Got it · on paper', { close: true })}>Got it on paper</Button>
        </Actions>
      )}
    </div>
  )
}

/** 2 · the paperwork goes in: AI reads it, every tile matched to our walls and floors — and what isn't */
function EnterPaper({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const checking = usePaperReview(job.id)
  const rooms = s.rooms[job.id] || []
  if (!rooms.length) return (
    <div className="flex flex-col gap-4">
      <Block title="Scope of work" right={<AddRoomButton jobId={job.id} have={[]} />}><Quiet>No rooms yet. They come from the estimate. Add them here, one room at a time.</Quiet></Block>
    </div>
  )
  const tiles = Object.values(s.tiles[job.id] || {}).sort(byTag)
  const flat = flatOf(s, job.id)
  const tiled = flat.filter((f) => takesTile(f.x.name))
  const missing = tiled.filter((f) => !f.x.tile)
  const lock = scopeLock(s, job.id)
  const loose = tiles.filter((t) => !flat.some((f) => hasTile(f.x, t.tag)))
  const totalSF = rooms.reduce((n, r) => n + r.surfaces.reduce((m, x) => m + (x.sf || 0), 0), 0)
  return (
    <div className="flex flex-col gap-4">
      {lock.canEdit ? <PaperRead job={job} /> : <div className="flex items-center gap-2.5 rounded-xl bg-wash px-4 py-3 text-[0.84375rem] text-ink-2"><Lock className="h-4 w-4 shrink-0" />Only {PEOPLE[lock.owner]?.short} enters the paperwork and changes the scope.</div>}
      {/* what the paperwork entered is being checked above — one list at a time */}
      {!checking && <>
      <Block title="Tile on the paperwork" right={lock.canEdit ? <Button size="xs" icon={<Plus />} onClick={() => s.open({ t: 'tile', jobId: job.id })}>Add a tile</Button> : undefined}>
        {!tiles.length && <Quiet>{lock.canEdit ? 'None yet. Upload the paperwork above, or add each tile by hand: its tag, its name, where it goes.' : `None yet · ${PEOPLE[lock.owner]?.short} enters them from the paperwork.`}</Quiet>}
        {tiles.map((t) => <TileWhere key={t.tag} job={job} t={t} loose={loose.includes(t)} locked={!lock.canEdit} />)}
      </Block>
      {missing.length > 0 && (
        <Block title={<span className="text-warn-800">Not matched yet · no tile</span>} right={`${missing.length} of ${tiled.length}`}>
          {missing.map((f) => (
            <div key={f.room + '|' + f.x.name} className="flex items-center gap-3 border-t border-line-2 px-4 py-2 first:border-t-0">
              <span className="min-w-0 flex-1 break-words text-[0.84375rem] text-ink"><b className="font-semibold">{f.room}</b> · {f.x.name}{f.x.sf ? <span className="text-muted"> · {f.x.sf} SF</span> : null}</span>
              {lock.canEdit && <Menu align="end" width={280} trigger={<Button size="sm">Pick a tile<ChevronDown className="h-3.5 w-3.5" /></Button>}>
                <MenuLabel>{f.room} · {f.x.name}</MenuLabel>
                {tiles.map((t) => <MenuItem key={t.tag} icon={<TileImg tile={t} size={20} radius={4} />} onSelect={() => setSurfaceTile(job.id, f.room, f.x.name, t.tag)}>{t.tag} {t.name}</MenuItem>)}
                <MenuItem icon={<Plus className="h-4 w-4" />} onSelect={() => s.open({ t: 'tile', jobId: job.id, room: f.room, surface: f.x.name })}>A new tile…</MenuItem>
              </Menu>}
            </div>
          ))}
        </Block>
      )}
      {!missing.length && tiled.length > 0 && tiles.length > 0 && <Good>{tiles.every((t) => t.grout && (t.photo || t.swatch)) ? 'Every wall and floor has its tile, and every tile its picture and grout.' : 'Every wall and floor has its tile.'}</Good>}
      {!missing.length && tiles.some((t) => !t.grout || !(t.photo || t.swatch)) && <div className="text-[0.84375rem] font-medium text-warn-700" data-paper-left>{(() => { const n = tiles.filter((t) => !t.grout || !(t.photo || t.swatch)).length; return `${n} ${n === 1 ? 'tile needs' : 'tiles need'} a picture or the grout. Tap the picture or Pick the grout.` })()}</div>}
      <div className="text-[0.8125rem] text-muted">{rooms.length} {rooms.length === 1 ? 'room' : 'rooms'} · {totalSF.toLocaleString('en-US')} SF. The rooms, walls and square feet are on <b className="font-semibold text-ink-2">Scope of work</b>.</div>
      {v.state !== 'done' && tiles.length > 0 && missing.length > 0 && (
        <Actions><Button icon={<Check />} onClick={() => markStep(job.id, 'rooms', `Entered · ${missing.length} without a tile on this paperwork`, { close: true })}>Entered. The rest isn’t on this paperwork</Button></Actions>
      )}
      </>}
    </div>
  )
}
/** one tile from the paperwork: its picture (tap to add one), what it is, which walls and floors it goes on, and its
 *  grout — everything entering the paperwork asks, on one line */
function TileWhere({ job, t, loose, locked }: { job: Job; t: Tile; loose?: boolean; locked?: boolean }) {
  const s = useStore()
  const flat = flatOf(s, job.id)
  const opts = flat.filter((f) => takesTile(f.x.name) || hasTile(f.x, t.tag)).map((f) => ({ key: refKey({ room: f.room, surface: f.x.name }), label: `${f.room} · ${f.x.name}`, hint: f.x.tile && !hasTile(f.x, t.tag) ? `Has ${f.x.tile} now` : f.x.sf ? `${f.x.sf} SF` : undefined }))
  const vals = flat.filter((f) => hasTile(f.x, t.tag)).map((f) => refKey({ room: f.room, surface: f.x.name }))
  const ref = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState(false)
  const pick = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try { patchTile(job.id, t.tag, await readPhoto(f), `${t.tag} picture saved`) } catch (e: any) { toast(e?.message || 'Couldn’t read that picture') }
    setBusy(false)
  }
  const g = t.grout ? GROUTS[t.grout] : undefined
  const pic = !!(t.photo || t.swatch)
  /* stacked, so nothing gets squeezed in a narrow window: what it is (whole, never cut off), where it goes, its grout */
  return (
    <div className="flex items-start gap-3 border-t border-line-2 px-4 py-3 first:border-t-0" data-paper-tile={t.tag}>
      {locked ? <TileImg tile={t} size={40} radius={8} /> : (
        <button type="button" onClick={() => ref.current?.click()} className="group shrink-0" aria-label={pic ? `Change the picture of ${t.tag}` : `Add a picture of ${t.tag}`} title={busy ? 'Saving the picture…' : pic ? 'Change the picture' : 'Add a picture'} data-tile-pic={pic ? 'yes' : 'no'}>
          {pic ? <TileImg tile={t} size={40} radius={8} /> : <span className="inline-flex h-10 w-10 items-center justify-center rounded-[0.5rem] border border-dashed border-warn-300 bg-warn-50/50 text-warn-700 transition group-hover:border-brand-300 group-hover:text-brand-600"><Camera className="h-4 w-4" /></span>}
          <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
        </button>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1.5" data-paper-tile-body>
        <OpenRow onClick={() => s.open({ t: 'tile', jobId: job.id, tag: t.tag })} className="block max-w-full break-words text-left text-[0.875rem] font-semibold leading-snug text-ink hover:text-brand-700" data-paper-tile-name>{t.tag} {t.name}{t.size ? <span className="font-normal text-muted"> · {t.size}</span> : null}{t.paper ? <span className="font-normal text-muted"> · {t.paper.qty.toLocaleString('en-US')} {unitWord(t.paper.unit, t.paper.qty)} on the paperwork</span> : null}</OpenRow>
        {locked ? <div className="break-words text-[0.8125rem] text-muted">{vals.length ? opts.filter((o) => vals.includes(o.key)).map((o) => o.label).join(', ') : 'Not on a wall or floor'}</div> : <MultiSelect values={vals} options={opts} label={`Where ${t.tag} goes`} placeholder="Where does it go?" width={360} className={cn('min-h-9 py-1 text-[0.8125rem]', loose && 'border-warn-300 bg-warn-50/50')} onChange={(keys) => setTileOn(job.id, t.tag, keys.map((k) => { const [room, surface] = k.split('|'); return { room, surface } }))} summary={(p) => (p.length > 2 ? `${p[0].label} and ${p.length - 1} more` : p.map((o) => o.label).join(', '))} />}
        {(!locked || loose) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {!locked && <>
              <Menu align="start" width={240} trigger={<button className="inline-flex h-9 items-center gap-2 rounded-[0.5625rem] border border-line bg-white px-2.5 text-[0.8125rem] font-medium text-ink-2 hover:bg-wash" data-tile-grout={t.grout || 'none'}>{g ? <><GroutDot grout={t.grout} />{g.name}</> : <span className="font-semibold text-warn-700">Pick the grout</span>}<ChevronDown className="h-3.5 w-3.5 text-faint" /></button>}>
                <MenuLabel>Grout for {t.tag}</MenuLabel>
                {Object.entries(GROUTS).map(([k, gg]) => <MenuItem key={k} icon={<GroutDot grout={k} />} checked={t.grout === k} onSelect={() => patchTile(job.id, t.tag, { grout: k }, `${t.tag} · ${gg.name} grout`)}>{gg.name}</MenuItem>)}
              </Menu>
              <Menu align="start" width={180} trigger={<button className="inline-flex h-9 items-center gap-1 rounded-[0.5625rem] border border-line bg-white px-2.5 text-[0.8125rem] font-medium text-ink-2 hover:bg-wash">{t.joint || 'Joint'}<ChevronDown className="h-3.5 w-3.5 text-faint" /></button>}>
                <MenuLabel>Grout joint</MenuLabel>
                {JOINTS.map((j) => <MenuItem key={j} checked={t.joint === j} onSelect={() => patchTile(job.id, t.tag, { joint: j })}>{j}</MenuItem>)}
              </Menu>
            </>}
            {loose && <Status tone="warn">Not on a wall or floor</Status>}
          </div>
        )}
      </div>
    </div>
  )
}

/** 3 · is there enough of every tile — short goes back to them with the right numbers */
function Quantities({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const [sending, setSending] = React.useState(false)
  const tiles = Object.values(s.tiles[job.id] || {}).sort(byTag)
  const rows = tiles.map((t) => qtyRow(s, job.id, t)).filter((r) => r.on.length)
  const short = rows.filter((r) => r.short > 0)
  const sent = s.stepRecs[job.id]?.qty?.qty || s.stepRecs[job.id]?.rooms?.qty
  /* no tile entered from the paperwork yet: it goes in right here — no going back a step */
  if (!rows.length) return (
    <div className="flex flex-col gap-4">
      {scopeLock(s, job.id).canEdit && <SendOurQty job={job} />}
      {scopeLock(s, job.id).canEdit && <PaperRead job={job} />}
      <Block title="Each tile"><Quiet>No tile from the paperwork on the walls and floors yet{scopeLock(s, job.id).canEdit ? '. Upload it above and AI reads it' : ''}. Then each tile shows what the paperwork has against what we need.</Quiet></Block>
    </div>
  )
  return (
    <div className="flex flex-col gap-4">
      {sent && v.state !== 'done' && <div className="rounded-xl bg-warn-50 px-4 py-3 text-[0.84375rem] text-warn-800">Revised quantities went to {sent.to} {sent.at}. When the new paperwork comes, drop it here. It reads the new numbers and checks itself.</div>}
      {sent && v.state !== 'done' && <PaperRead job={job} />}
      <Block title="What the paperwork has · what we need" right="with the extra for cuts">
        {rows.map((r) => <TileQty key={r.t.tag} job={job} r={r} />)}
      </Block>
      {v.state === 'done' && <Good>{v.note || 'Enough of every tile'}</Good>}
      {v.state !== 'done' && !sending && short.length > 0 && (
        <Actions>
          <span className="mr-auto text-[0.84375rem] font-semibold text-bad-700">{short.length === 1 ? `${short[0].t.tag} is short` : `${short.length} tiles are short`}</span>
          <Button onClick={() => markStep(job.id, 'qty', 'Short. Kept as it is', { close: true })}>Keep it as it is</Button>
          <Button variant="primary" icon={<Send />} onClick={() => setSending(true)}>Send revised quantities</Button>
        </Actions>
      )}
      {sending && <RevisedQty job={job} rows={short.length ? short : rows} onCancel={() => setSending(false)} />}
    </div>
  )
}

function TileQty({ job, r }: { job: Job; r: QtyRow }) {
  const s = useStore()
  const flat = flatOf(s, job.id)
  const opts = flat.map((f) => ({ key: refKey({ room: f.room, surface: f.x.name }), label: `${f.room} · ${f.x.name}`, hint: f.x.tile && f.x.tile !== r.t.tag ? `Has ${f.x.tile} now` : f.x.sf ? `${f.x.sf} SF` : undefined }))
  const vals = r.on.map((f) => refKey({ room: f.room, surface: f.x.name }))
  const [qty, setQty] = React.useState(r.have != null ? String(r.have) : '')
  const [box, setBox] = React.useState(r.t.boxSF ? String(r.t.boxSF) : '')
  React.useEffect(() => setQty(r.have != null ? String(r.have) : ''), [r.have])
  const save = (unit: 'SF' | 'boxes' = r.unit) => {
    const n = Number(qty)
    const paper = qty.trim() && !isNaN(n) ? { qty: n, unit } : undefined
    if (paper?.qty === r.have && unit === r.unit) return
    patchTile(job.id, r.t.tag, { paper: paper || (unit !== r.unit ? { qty: r.have || 0, unit } : undefined) })
  }
  /* (Dec 24) our numbers for its walls and floors went to the store: the day */
  const sentRec = s.stepRecs[job.id]?.getpaper?.sent
  const sentAt = sentRec && r.on.some((f) => sentRec.areas.some((a) => a.room === f.room && a.surface === f.x.name)) ? sentRec.at : ''
  const tone: Tone = !r.on.length ? 'neutral' : r.have == null ? 'neutral' : r.need == null ? 'neutral' : r.short ? 'bad' : 'ok'
  const word = !r.on.length ? 'Where?' : r.have == null ? 'Enter it' : r.need == null ? '' : r.short ? `${r.short.toLocaleString('en-US')} short` : 'Enough'
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_11.5rem_6.5rem_6.25rem] items-center gap-3 border-t border-line-2 px-4 py-3 first:border-t-0 max-md:grid-cols-2 max-md:gap-y-2">
      <div className="flex min-w-0 items-center gap-3 max-md:col-span-2">
        <TileImg tile={r.t} size={40} radius={8} />
        <div className="min-w-0 flex-1">
          <OpenRow onClick={() => s.open({ t: 'tile', jobId: job.id, tag: r.t.tag })} className="block max-w-full break-words text-left text-[0.875rem] font-semibold text-ink hover:text-brand-700">{r.t.tag} {r.t.name}{r.t.size ? <span className="font-normal text-muted"> · {r.t.size}</span> : null}</OpenRow>
          <MultiSelect values={vals} options={opts} label={`Where ${r.t.tag} goes`} placeholder="Where does it go?" width={360} className="mt-1 min-h-8 py-1 text-[0.8125rem]" onChange={(keys) => setTileOn(job.id, r.t.tag, keys.map((k) => { const [room, surface] = k.split('|'); return { room, surface } }))} summary={(p) => (p.length > 2 ? `${p[0].label} and ${p.length - 1} more` : p.map((o) => o.label).join(', '))} />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <TextInput inputMode="decimal" aria-label={`${r.t.tag} on the paperwork`} value={qty} placeholder="" onChange={(e) => setQty(e.target.value.replace(/[^\d.]/g, ''))} onBlur={() => save()} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} className="h-9 w-[4.75rem] text-right tnum" />
        <Menu align="end" width={190} trigger={<button className="inline-flex h-9 items-center gap-1 rounded-[0.5625rem] border border-line bg-white px-2 text-[0.8125rem] font-medium text-ink-2 hover:bg-wash">{unitWord(r.unit)}<ChevronDown className="h-3.5 w-3.5 text-faint" /></button>}>
          <MenuLabel>The paperwork counts it in</MenuLabel>
          <MenuItem checked={r.unit === 'SF'} onSelect={() => save('SF')}>Square feet</MenuItem>
          <MenuItem checked={r.unit === 'boxes'} onSelect={() => save('boxes')}>Boxes</MenuItem>
        </Menu>
        {/* (Dec 24) newer paperwork changed it: what it was — every change, in the tile's history */}
        {r.t.revs?.length ? <span className="basis-full text-[0.75rem] leading-tight text-muted" title={r.t.revs.map((v) => `Was ${v.qty.toLocaleString('en-US')} ${unitWord(v.unit, v.qty)} · changed ${v.at}${v.file ? ` by ${v.file}` : ''}`).join('\n')} data-qty-revised={r.t.tag}>Revised · was {r.t.revs[r.t.revs.length - 1].qty.toLocaleString('en-US')} {unitWord(r.t.revs[r.t.revs.length - 1].unit, r.t.revs[r.t.revs.length - 1].qty)}</span> : null}
      </div>
      <div className="text-right leading-tight max-md:text-left">
        {r.unit === 'boxes' && !r.t.boxSF && r.on.length > 0
          ? <label className="inline-flex items-center gap-1 text-[0.75rem] text-muted"><TextInput inputMode="decimal" aria-label="SF in a box" value={box} placeholder="SF" onChange={(e) => setBox(e.target.value.replace(/[^\d.]/g, ''))} onBlur={() => Number(box) > 0 && patchTile(job.id, r.t.tag, { boxSF: Number(box) })} className="h-8 w-[3.5rem] text-right tnum" />in a box</label>
          : <><span className="block text-[0.84375rem] font-semibold tnum text-ink-2">{r.need != null ? `${r.need.toLocaleString('en-US')} ${unitWord(r.unit, r.need)}` : ''}</span><span className="block text-[0.71875rem] text-faint">{sentAt ? `we need · sent ${sentAt}` : 'we need'}</span></>}
      </div>
      <div className="text-right"><Status tone={tone}>{word}</Status></div>
    </div>
  )
}

/** the revised quantities, written out — copy it, or open it in your email */
function RevisedQty({ job, rows, onCancel }: { job: Job; rows: QtyRow[]; onCancel: () => void }) {
  const s = useStore()
  const client = s.clients[job.clientId]
  const contact = client?.contacts?.find((c) => /design/i.test(c.role)) || client?.contacts?.[0]
  const me = PEOPLE[meOf(s.role)]
  const [to, setTo] = React.useState(contact?.email || client?.email || '')
  const lines = rows.filter((r) => r.on.length && r.need != null && (r.have == null || r.have < r.need)).map((r) => `- ${r.t.tag} ${r.t.name}${r.t.size ? ` (${r.t.size})` : ''}: the paperwork has ${(r.have ?? 0).toLocaleString('en-US')} ${unitWord(r.unit)} · we need ${r.need!.toLocaleString('en-US')} ${unitWord(r.unit, r.need)} for ${r.on.map((f) => `${f.room} ${f.x.name.toLowerCase()}`).join(', ')}`)
  const [text, setText] = React.useState(() => [`Hi${contact?.name ? ` ${contact.name.split(' ')[0]}` : ''},`, '', `We checked the tile paperwork for ${job.name} against our measurements. These quantities need to change:`, '', ...(lines.length ? lines : ['- ']), '', 'The quantities include the usual extra for cuts and breakage. Please send us the updated paperwork.', '', 'Thanks,', me?.name || 'Cobblestone'].join('\n'))
  const href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(`${job.name}. Revised tile quantities`)}&body=${encodeURIComponent(text)}`
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast('Copied. Paste it into your email') } catch { toast('Couldn’t copy. Select the text and copy it') } }
  const sent = () => sendRevisedQty(job.id, { to: to.trim() || contact?.name || client?.name || 'the client', text })
  /* the real app with email set up: it goes from Tile OS (Settings → Email: "Everything else"), not your mail app */
  const [busy, setBusy] = React.useState(false)
  const direct = mailLive()
  const sendNow = async () => {
    if (busy) return
    setBusy(true)
    try {
      const r = await emailText({ to, subject: `${job.name}. Revised tile quantities`, text })
      if (!r.ok) { toast.error(r.why); return }
      sent()
    } finally { setBusy(false) }
  }
  return (
    <section className="rounded-xl border border-brand-200 bg-brand-50/30 p-4 max-sm:p-3">
      <div className="text-[0.90625rem] font-semibold text-ink">Send the revised quantities</div>
      <div className="mt-3 flex flex-col gap-3">
        <Field label="To"><TextInput value={to} onChange={(e) => setTo(e.target.value)} placeholder="Their email" /></Field>
        <Field label="Message"><TextArea rows={9} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <span className="ml-auto" />
        <Button icon={<Copy />} onClick={copy}>Copy</Button>
        {direct ? (
          <Button variant="primary" icon={<Mail className="h-4 w-4" />} disabled={busy || !/@/.test(to)} onClick={sendNow}>{busy ? 'Sending…' : 'Send it'}</Button>
        ) : (
          <>
            <a href={href} target="_blank" rel="noreferrer" onClick={() => setTimeout(sent, 50)} className="inline-flex h-9 items-center gap-2 rounded-[0.5625rem] border border-[#d9d3c9] bg-white px-3.5 text-[0.84375rem] font-semibold text-ink shadow-xs hover:border-brand-300 hover:text-brand-700"><Mail className="h-4 w-4" />Email it</a>
            <Button variant="primary" icon={<Check />} onClick={sent}>Mark it sent</Button>
          </>
        )}
      </div>
    </section>
  )
}

/* ================= grout and a picture for every tile ================= */
function Selections({ job }: { job: Job }) {
  const s = useStore()
  const tiles = Object.values(s.tiles[job.id] || {}).sort(byTag)
  const flat = flatOf(s, job.id)
  return (
    <div className="flex flex-col gap-4">
      <Block title="Each tile" right={tiles.length ? <Button size="xs" icon={<Plus />} onClick={() => s.open({ t: 'tile', jobId: job.id })}>Add a tile</Button> : undefined}>
        {!tiles.length && <div className="flex flex-wrap items-center gap-3 px-4 py-3"><span className="min-w-0 flex-1 text-[0.84375rem] text-muted">No tiles yet. They come in when the tile paperwork is entered.</span><Button size="sm" onClick={() => s.swap({ t: 'step', jobId: job.id, k: 'rooms' })}>Enter the paperwork</Button></div>}
        {tiles.map((t) => <TilePick key={t.tag} job={job} t={t} n={flat.filter((f) => hasTile(f.x, t.tag)).length} />)}
      </Block>
      {tiles.length > 0 && tiles.every((t) => t.grout && (t.photo || t.swatch)) && <Good>Every tile has its grout and a picture.</Good>}
    </div>
  )
}
function TilePick({ job, t, n }: { job: Job; t: Tile; n: number }) {
  const ref = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState(false)
  const pick = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try { patchTile(job.id, t.tag, await readPhoto(f), `${t.tag} picture saved`) } catch (e: any) { toast(e?.message || 'Couldn’t read that picture') }
    setBusy(false)
  }
  const g = t.grout ? GROUTS[t.grout] : undefined
  const pic = !!(t.photo || t.swatch)
  return (
    <div className="flex items-center gap-3 border-t border-line-2 px-4 py-2.5 first:border-t-0 max-sm:flex-wrap">
      <button onClick={() => ref.current?.click()} className="group shrink-0" aria-label={`Picture of ${t.tag}`}>
        {pic ? <TileImg tile={t} size={48} radius={9} /> : <span className="inline-flex h-12 w-12 items-center justify-center rounded-[0.5625rem] border border-dashed border-[#c9ced6] text-faint transition group-hover:border-brand-300 group-hover:text-brand-600"><Camera className="h-5 w-5" /></span>}
        <input ref={ref} type="file" accept="image/*" className="hidden" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = '' }} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="break-words text-[0.875rem] font-semibold text-ink">{t.tag} {t.name}</div>
        <div className="break-words text-[0.78125rem] text-muted">{[t.size, t.finish, t.maker].filter(Boolean).join(' · ') || 'No details yet'} · {n ? `${n} wall${n === 1 ? '' : 's'} or floor${n === 1 ? '' : 's'}` : 'not on a wall or floor yet'}</div>
        {!pic && <button onClick={() => ref.current?.click()} className="text-[0.75rem] font-semibold text-warn-700 hover:underline">{busy ? 'Saving the picture…' : 'Add a picture'}</button>}
      </div>
      <Menu align="end" width={240} trigger={<button className="inline-flex h-9 items-center gap-2 rounded-[0.5625rem] border border-line bg-white px-2.5 text-[0.8125rem] font-medium text-ink-2 hover:bg-wash">{g ? <><GroutDot grout={t.grout} />{g.name}</> : <span className="font-semibold text-warn-700">Pick the grout</span>}<ChevronDown className="h-3.5 w-3.5 text-faint" /></button>}>
        <MenuLabel>Grout for {t.tag}</MenuLabel>
        {Object.entries(GROUTS).map(([k, gg]) => <MenuItem key={k} icon={<GroutDot grout={k} />} checked={t.grout === k} onSelect={() => patchTile(job.id, t.tag, { grout: k }, `${t.tag} · ${gg.name} grout`)}>{gg.name}</MenuItem>)}
      </Menu>
      <Menu align="end" width={180} trigger={<button className="inline-flex h-9 items-center gap-1 rounded-[0.5625rem] border border-line bg-white px-2.5 text-[0.8125rem] font-medium text-ink-2 hover:bg-wash">{t.joint || 'Joint'}<ChevronDown className="h-3.5 w-3.5 text-faint" /></button>}>
        <MenuLabel>Grout joint</MenuLabel>
        {JOINTS.map((j) => <MenuItem key={j} checked={t.joint === j} onSelect={() => patchTile(job.id, t.tag, { joint: j })}>{j}</MenuItem>)}
      </Menu>
    </div>
  )
}

/* ================= the design meeting, showing the installer the job ================= */
const TIMES = Array.from({ length: 23 }, (_, i) => 7 * 60 + i * 30)
/** who's in it from our side — the design meeting goes on the site manager's and the owner's calendars too */
function meetingPeople(s: Store, v: StepView): PersonKey[] {
  const site = s.team.find((m) => m.role === 'site' && m.status !== 'off')?.key as PersonKey | undefined
  const boss = meOf('owner')
  return Array.from(new Set([v.owner, ...(v.key === 'design' ? [site, boss] : [])].filter(Boolean))) as PersonKey[]
}
function Meeting({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const walk = v.key === 'walk'
  const ev = s.events
    .filter((e) => e.jobId === job.id && (walk ? e.kind === 'walkthrough' && /installer|crew/i.test(`${e.title} ${e.with || ''}`) : /design/i.test(e.title)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)
    .pop()
  const crew = installerOf(s, job)
  const [edit, setEdit] = React.useState(!ev)
  const [day, setDay] = React.useState(ev ? labelFromIso(ev.date) : 'Tomorrow')
  const [time, setTime] = React.useState(ev?.start ?? 10 * 60)
  const [withWho, setWith] = React.useState(ev?.with ?? (walk ? (crew ? PEOPLE[crew].name : '') : 'The designer'))
  const [who, setWho] = React.useState<PersonKey[]>(() => ev?.people?.length ? ev.people : meetingPeople(s, v))
  const [notes, setNotes] = React.useState('')
  const done = v.state === 'done'
  const people = insidePeople(s)
  const save = () => {
    const iso = isoFromLabel(day) || TODAY
    if (ev) moveEvent(ev.id, { date: iso, start: time, people: who, with: withWho.trim() || undefined })
    else addEvent({ jobId: job.id, kind: walk ? 'walkthrough' : 'meeting', title: walk ? 'Walkthrough with the installer' : 'Design meeting', date: iso, start: time, dur: 60, people: who.length ? who : [v.owner], with: withWho.trim() || undefined, plan: true } as any)
    setEdit(false)
  }
  if (ev && !edit) {
    const past = ev.date <= TODAY
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 max-sm:flex-wrap">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><CalendarDays className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[0.9375rem] font-semibold text-ink">{labelFromIso(ev.date)} · {timeLabel(ev.start)}</div>
            <div className="break-words text-[0.8125rem] text-muted">{[ev.with ? `With ${ev.with}` : '', ev.people.map((p) => PEOPLE[p]?.short).filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</div>
          </div>
          {!done && (
            <span className="flex shrink-0 gap-1.5">
              <Button size="sm" onClick={() => setEdit(true)}>Move it</Button>
              <Button size="sm" variant="ghost" onClick={() => askDelete('Cancel this meeting?', () => removeEvent(ev.id), ev.title, 'Cancel the meeting', 'Go back')}>Cancel it</Button>
            </span>
          )}
        </div>
        {!done && past && (
          <>
            <Field label={walk ? 'Anything he needs to know (optional)' : 'What was decided (optional)'}>
              <TextArea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={walk ? 'Where to start, what to watch out for' : 'Tile, layout, grout. Anything that changed'} />
            </Field>
            <Actions><Button variant="primary" icon={<Check />} onClick={() => markStep(job.id, v.key, notes.trim() || undefined, { close: !walk ? false : true })}>It happened</Button></Actions>
          </>
        )}
        {!done && !past && <div className="text-[0.84375rem] text-muted">It’s on {ev.people.map((p) => PEOPLE[p]?.short).filter(Boolean).join(', ')}’s calendar and Today that day. After it happens, mark it done here{walk ? '' : ', then say if anything changed from the estimate'}.</div>}
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      <Field label="What day"><DatePresets value={day} onPick={setDay} presets={['Today', 'Tomorrow', 'Wed', 'Thu', 'Fri', 'Next Mon']} /></Field>
      <div className="grid grid-cols-[10rem_minmax(0,1fr)] gap-3 max-sm:grid-cols-1">
        <Field label="What time">
          <Menu align="start" width={180} trigger={<button className="inline-flex h-10 w-full items-center justify-between gap-2 rounded-[0.625rem] border border-line bg-white px-3 text-[0.875rem] font-medium text-ink hover:border-[#cdc7bc]"><span className="inline-flex items-center gap-2"><Clock3 className="h-4 w-4 text-faint" />{timeLabel(time)}</span><ChevronDown className="h-4 w-4 text-faint" /></button>}>
            {TIMES.map((m) => <MenuItem key={m} checked={m === time} onSelect={() => setTime(m)}>{timeLabel(m)}</MenuItem>)}
          </Menu>
        </Field>
        <Field label="With"><TextInput value={withWho} onChange={(e) => setWith(e.target.value)} placeholder={walk ? 'The installer' : 'The designer, the client…'} /></Field>
      </div>
      <Field label="Who from us. It goes on their calendar and Today, and they’re told">
        <MultiSelect
          label="Who from us"
          values={who}
          options={people.map((p) => ({ key: p, label: PEOPLE[p]?.name || p, hint: PEOPLE[p]?.roleLabel }))}
          onChange={(keys) => setWho(keys as PersonKey[])}
          placeholder="Pick who goes"
          width={320}
          icon={<Users />}
          summary={(picked) => (picked.length > 3 ? `${picked.slice(0, 2).map((o) => PEOPLE[o.key as PersonKey]?.short || o.label).join(', ')} and ${picked.length - 2} more` : picked.map((o) => PEOPLE[o.key as PersonKey]?.short || o.label).join(', '))}
        />
      </Field>
      <Actions>
        {ev && <Button variant="ghost" onClick={() => setEdit(false)}>Cancel</Button>}
        {!ev && !done && <Button onClick={() => markStep(job.id, v.key, 'Done outside the calendar', { close: true })}>It already happened</Button>}
        <Button variant="primary" icon={<CalendarDays />} disabled={!who.length} onClick={save}>{ev ? 'Save the new time' : walk ? 'Set the walkthrough' : 'Set the meeting'}</Button>
      </Actions>
    </div>
  )
}

/* ================= after the meeting: confirm the scope — the same, or what changed ================= */
const coWord = (m: { step: number; state: string; meta?: { sent?: boolean } }) => (m.step < 0 ? (m.meta?.sent ? 'Waiting on the client’s OK' : 'Being priced') : m.state === 'paid' ? 'Paid' : m.step >= 1 ? 'Billed' : 'Approved')
function EstimateCheck({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const [adding, setAdding] = React.useState(false)
  const cos = s.money.filter((m) => m.jobId === job.id && m.kind === 'change' && m.meta?.meeting)
  const old = s.stepRecs[job.id]?.change?.changes
  const est = PEOPLE[estimatorFor(s, job.id)]?.short || 'the estimator'
  const crew = installerOf(s, job)
  const list = cos.length > 0 && (
    <Block title="What changed. A change order each" right={`${cos.length}`}>
      {cos.map((m) => (
        <OpenRow key={m.id} data-co={m.id} onClick={() => s.open({ t: 'money', id: m.id })} className="flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left first:border-t-0 hover:bg-wash/60">
          <span className="min-w-0 flex-1"><span className="block break-words text-[0.875rem] font-semibold text-ink">{m.title}</span><span className="block break-words text-[0.78125rem] text-muted">{m.meta ? `${m.meta.from} → ${m.meta.to}` : m.note}</span></span>
          <span className="shrink-0 text-right leading-tight"><span className="block text-[0.8125rem] font-semibold tnum text-ink">{m.amount ? fmtMoney(m.amount) : ''}</span><span className={cn('block text-[0.75rem] font-medium', m.step < 0 ? 'text-warn-700' : 'text-[#2c8a5b]')}>{coWord(m)}</span></span>
        </OpenRow>
      ))}
    </Block>
  )
  if (v.state === 'done')
    return cos.length ? <>{list}</>
      : old?.length ? (
        <Block title="What changed" right={`sent to ${est}`}>
          {old.map((c, n) => <div key={n} className="border-t border-line-2 px-4 py-2.5 text-[0.875rem] text-ink first:border-t-0"><b className="font-semibold">{c.what}</b>{c.where ? <span className="text-muted"> · {c.where}</span> : null}{c.note ? <span className="block text-[0.8125rem] text-muted">{c.note}</span> : null}</div>)}
        </Block>
      ) : <Good>{v.note || 'Same as the estimate · confirmed'}</Good>
  return (
    <div className="flex flex-col gap-4">
      {!adding && !cos.length && (
        <div className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
          <button data-same onClick={() => markStep(job.id, 'change', 'Same as the estimate · confirmed', { close: true })} className="flex items-start gap-3 rounded-xl border border-ok-200 bg-ok-50/60 px-4 py-3.5 text-left transition hover:bg-ok-50">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ok-500 text-white"><Check className="h-4 w-4" strokeWidth={3} /></span>
            <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">Same as the estimate</span><span className="block text-[0.8125rem] leading-snug text-muted">Nothing changed at the meeting. The scope is set</span></span>
          </button>
          <button data-changed onClick={() => setAdding(true)} className="flex items-start gap-3 rounded-xl border border-line bg-white px-4 py-3.5 text-left transition hover:border-[#cdc7bc] hover:bg-wash/40">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#fbf2e1] text-warn-700"><Plus className="h-4 w-4" strokeWidth={3} /></span>
            <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">Something changed</span><span className="block text-[0.8125rem] leading-snug text-muted">Each one a change order · {est} prices it, the client OKs it{crew ? `, ${PEOPLE[crew]?.short}’s PO` : ''} and the tile follow</span></span>
          </button>
        </div>
      )}
      {list}
      {adding && <SiteChangeForm jobId={job.id} by="Designer" meeting onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />}
      {!adding && cos.length > 0 && (
        <Actions>
          <Button icon={<Plus />} onClick={() => setAdding(true)}>Another change</Button>
          <Button variant="primary" icon={<Check />} onClick={() => markStep(job.id, 'change', `${cos.length} change${cos.length === 1 ? '' : 's'} · change order${cos.length === 1 ? '' : 's'} started`, { close: true })}>That’s everything. The scope is set</Button>
        </Actions>
      )}
    </div>
  )
}

/** his answer to his PO — the same three buttons wherever it's asked (this step, and his PO itself): Called him —
 *  waiting · He said no (and why) · He said yes */
export function InstallerAnswer({ ipo, job }: { ipo: IPO; job: Job }) {
  const [noOpen, setNoOpen] = React.useState(false)
  const name = PEOPLE[ipo.crew]?.short || 'him'
  return (
    <>
      <WaitFor job={job} k="confirmed" who={name} label="Called him · waiting" />
      <Pop open={noOpen} onOpenChange={setNoOpen} side="top" align="end" width={300} trigger={<Button icon={<X />} data-ipo-no>He said no</Button>}>
        <div className="text-[0.875rem] font-semibold text-ink">Why did {name} say no?</div>
        <div className="-mx-1 mt-2 flex flex-col">
          {['Booked on another job', 'Price too low', 'Too far', 'Something else'].map((r) => <button key={r} type="button" onClick={() => { setNoOpen(false); answerIPO(ipo.id, false, r === 'Something else' ? undefined : r) }} className="rounded-lg px-2.5 py-2 text-left text-[0.9375rem] text-ink transition hover:bg-wash" data-ipo-no-why={r}>{r}</button>)}
        </div>
      </Pop>
      <Button variant="primary" icon={<Check />} onClick={() => answerIPO(ipo.id, true)} data-ipo-yes>He said yes</Button>
    </>
  )
}

/* ================= his yes ================= */
function Confirmed({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const ipo = [...s.ipos].reverse().find((p) => p.jobId === job.id && !p.extra)
  const b = s.bookings.find((x) => x.jobId === job.id)
  if (!ipo || ipo.status === 'Draft') return v.state === 'done' ? <Good>{v.note || 'Confirmed'}</Good> : <Block title="His yes"><Quiet>After his PO goes out, then it waits for his yes, and comes back on the list to call him.</Quiet></Block>
  if (ipo.status === 'Rejected') return <div className="rounded-xl bg-bad-50 px-4 py-3 text-[0.84375rem] font-medium text-bad-700">{PEOPLE[ipo.crew].short} turned it down{ipo.reason ? ` · ${ipo.reason.toLowerCase()}` : ''}. Pick someone else on “Installer PO”.</div>
  return (
    <div className="flex flex-col gap-4">
      <OpenRow onClick={() => s.open({ t: 'ipo', id: ipo.id })} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-left transition hover:border-[#cdc7bc] hover:bg-wash/50">
        <Avatar who={ipo.crew} size={38} />
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-semibold text-ink">{PEOPLE[ipo.crew].name}</span>
          <span className={cn('block text-[0.8125rem]', ipo.status === 'Accepted' ? 'text-ok-700' : 'text-warn-700')}>{ipo.id} · {ipo.status === 'Accepted' ? `took it ${ipo.date}` : 'sent. Waiting for his yes'}{b ? ` · ${labelFromIso(b.start)} – ${labelFromIso(b.end)}` : ''}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
      </OpenRow>
      {ipo.status === 'Sent' && v.state !== 'done' && (
        <Actions>
          <InstallerAnswer ipo={ipo} job={job} />
        </Actions>
      )}
    </div>
  )
}

/* ================= our materials come ================= */
function MaterialsIn({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const open = s.pos.filter((p) => p.jobId === job.id && p.step >= 1 && p.step < 3)
  const [late, setLate] = React.useState(false)
  const [when, setWhen] = React.useState('Tomorrow')
  if (!open.length) return v.state === 'done' ? <Good>{v.note || 'On site'}</Good> : <Block title="Our orders"><Quiet>After the order goes out. The day it’s due, it’s on the list of whoever ordered it: did it come?</Quiet></Block>
  return (
    <div className="flex flex-col gap-4">
      <Block title="On the way" right={`${open.length} order${open.length === 1 ? '' : 's'}`}>
        {open.map((p) => (
          <OpenRow key={p.id} onClick={() => s.open({ t: 'po', id: p.id })} className="flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left first:border-t-0 hover:bg-wash/60">
            <Truck className="h-4 w-4 shrink-0 text-faint" />
            <span className="min-w-0 flex-1"><span className="block break-words text-[0.875rem] font-semibold text-ink">{p.id} · {p.supplier}</span><span className="block break-words text-[0.78125rem] text-muted">{p.what}</span></span>
            <span className={cn('shrink-0 text-[0.8125rem] font-semibold', p.late ? 'text-bad-600' : 'text-ink-2')}>{p.eta ? `Due ${p.eta.replace(/^Due\s+/i, '')}` : 'No date yet'}</span>
          </OpenRow>
        ))}
      </Block>
      {!late ? (
        <Actions>
          <Button icon={<PackageX />} onClick={() => s.open({ t: 'record', jobId: job.id, type: 'shortage' })}>Short or wrong</Button>
          <Button onClick={() => setLate(true)}>Not here yet</Button>
          <Button variant="primary" icon={<PackageCheck />} onClick={() => materialsCame(job.id)}>It all came</Button>
        </Actions>
      ) : (
        <div className="rounded-xl border border-line p-4">
          <div className="text-[0.875rem] font-semibold text-ink">When is it coming now?</div>
          <div className="mt-2"><DatePresets value={when} onPick={setWhen} presets={['Tomorrow', 'Wed', 'Thu', 'Fri', 'Next Mon']} /></div>
          <div className="mt-3 flex justify-end gap-2"><Button variant="ghost" onClick={() => setLate(false)}>Cancel</Button><Button variant="primary" onClick={() => materialsLate(job.id, when)}>Save</Button></div>
        </div>
      )}
    </div>
  )
}

/* ================= 4 · the installer and his PO, against the estimate ================= */
export function RatioMeter({ r, className }: { r: Ratio; className?: string }) {
  if (!r.sold) return <div className={cn('rounded-xl border border-line px-4 py-3 text-[0.84375rem] text-muted', className)}>No estimate to compare his PO with yet.</div>
  const tone = r.over ? 'bad' : r.pct > r.line - 5 ? 'warn' : 'ok'
  return (
    <div className={cn('rounded-xl border border-line px-4 py-3', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-[0.875rem] text-ink">His PO is <b className={cn('font-bold', tone === 'bad' ? 'text-bad-700' : tone === 'warn' ? 'text-warn-700' : 'text-ok-700')}>{r.pct}%</b> of the estimate</span>
        <span className="text-[0.78125rem] tnum text-muted">{fmtMoney(r.total)} of {fmtMoney(r.sold)} · keep it under {r.line}%</span>
      </div>
      <div className="relative mt-2.5 h-2.5 rounded-full bg-wash-2">
        <div className={cn('h-full rounded-full transition-all', tone === 'bad' ? 'bg-bad-500' : tone === 'warn' ? 'bg-warn-500' : 'bg-ok-500')} style={{ width: `${Math.min(100, Math.max(2, r.pct))}%` }} />
        <Tip label={`The line: ${r.line}% of the estimate`}><span className="absolute -bottom-1 -top-1 w-[0.1875rem] rounded-full bg-ink" style={{ left: `calc(${r.line}% - 0.09375rem)` }} /></Tip>
      </div>
    </div>
  )
}
const freeWord = (iso?: string) => (!iso || iso <= TODAY ? 'Free now' : `Free from ${labelFromIso(iso)}`)
/** who installs it, by price: each installer's PO for this project at his own prices, and its share of what the
 *  customer pays — the lowest first, the lowest within the budget marked; over the budget (Settings → Rules) in red.
 *  When he's free under it (busy past the start says so). (Dec 2) One tap on him: his PO, made at his prices, opens —
 *  look it over and send it (Back to pick someone else) */
function InstallerChoice({ job, onPick, free }: { job: Job; onPick: (p: PersonKey) => void; free: { crew: PersonKey; iso: string }[] }) {
  const s = useStore()
  const quotes = crewQuotes(s, job.id, free.map((f) => f.crew))
  const best = bestQuote(quotes)
  const line = s.rules.laborPct || LABOR_LINE
  const next = freeEsts(s, job.id)[0]
  const { sold } = soldOf(s, job.id, next ? [next.id] : undefined)
  const start = s.prep[job.id]?.targetISO
  return (
    <div className="min-w-0">
      {/* the budget on top, where it's seen first: up to 50% of what the customer pays */}
      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="text-[0.8125rem] font-medium text-ink-2">Who installs it</span>
        {sold > 0 && <span className="text-[0.78125rem] text-muted" data-installer-budget>Budget: up to {line}% of {fmtMoney(sold)} · <b className="font-semibold text-ink-2">{fmtMoney(Math.round((sold * line) / 100))}</b></span>}
      </div>
      <div className="overflow-hidden rounded-xl border border-line bg-white" data-installer-quotes>
        {quotes.map((q) => {
          const f = free.find((x) => x.crew === q.crew)
          const busy = !!f && !!start && f.iso > start
          return (
            <button key={q.crew} type="button" onClick={() => onPick(q.crew)} aria-label={`${PEOPLE[q.crew]?.name || q.crew}: his PO`} className="flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left transition first:border-t-0 hover:bg-wash/60 active:bg-wash" data-installer-quote={q.crew} data-over={q.over ? '1' : undefined}>
              <Avatar who={q.crew} size={30} />
              <span className="min-w-0 flex-1">
                <span className="flex min-w-0 flex-wrap items-center gap-x-2"><span className="break-words text-[0.9375rem] font-semibold text-ink">{PEOPLE[q.crew]?.name || q.crew}</span>{q === best && quotes.length > 1 && <span className="shrink-0 rounded-full bg-wash-2 px-2 py-0.5 text-[0.71875rem] font-semibold text-ink-2" data-installer-best>Lowest</span>}</span>
                <span className="block break-words text-[0.8125rem] leading-snug text-muted"><span>{busy ? `Busy until ${labelFromIso(f!.iso)}` : freeWord(f?.iso)}</span>{q.usual ? ` · his usual ${q.usual}%` : ''}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[0.9375rem] font-semibold tnum text-ink">{q.total ? fmtMoney(q.total) : '–'}</span>
                {q.pct != null && <span className={cn('block text-[0.78125rem] tnum', q.over ? 'font-semibold text-bad-600' : 'text-muted')} data-installer-pct>{q.pct}%{q.over ? ' · over' : ''}</span>}
              </span>
              <ChevronRight className="-mr-1 h-4 w-4 shrink-0 text-[#c5c0b6]" aria-hidden />
            </button>
          )
        })}
      </div>
      {!sold && <div className="mt-1.5 text-[0.78125rem] text-muted">No price to the customer yet, so no %.</div>}
      {/* (Dec 2) the ones with no prices of their own are at the standard prices — said once, under the list, with where
          to set them (not on every line) */}
      {(() => {
        const std = quotes.filter((q) => !q.own && !q.usual)
        if (!std.length) return null
        const names = std.map((q) => PEOPLE[q.crew]?.short || q.crew)
        const who = std.length === quotes.length ? 'Nobody has prices of his own yet, so every price here is the standard one'
          : `${names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`} ${names.length === 1 ? 'has' : 'have'} no prices of ${names.length === 1 ? 'his' : 'their'} own yet, so ${names.length === 1 ? 'his is' : 'theirs is'} the standard price`
        return <p className="mt-2 text-[0.8125rem] leading-snug text-muted" data-installer-std={std.length}>{who}. Each installer’s prices are on his page: Contacts → Installers → his name → Prices.</p>
      })()}
    </div>
  )
}
function Installer({ job }: { job: Job }) {
  const s = useStore()
  const crew = installerOf(s, job)
  const ipo = [...s.ipos].reverse().find((p) => p.jobId === job.id && !p.extra)
  const free = crewFree(s).filter((c) => !isOff(s, 'crew', c.crew))
  const rooms = (s.rooms[job.id] || []).length
  /* (penciled in before the estimate: who it is) */
  const [pick, setPick] = React.useState<PersonKey | undefined>(() => crew)
  const picker = (
    <Field label="Who installs it">
      <Menu align="start" width={330} trigger={
        <button className="flex h-12 w-full items-center gap-3 rounded-[0.625rem] border border-line bg-white px-3 text-left transition hover:border-[#cdc7bc]" aria-label="Pick the installer" data-installer-pick>
          {pick ? <><Avatar who={pick} size={30} /><span className="min-w-0 flex-1 break-words text-[0.9375rem] font-semibold text-ink">{PEOPLE[pick].name} <span className="font-normal text-muted">· {freeWord(free.find((f) => f.crew === pick)?.iso)}</span></span></> : <span className="flex-1 text-[0.9375rem] text-muted">Pick who installs it</span>}
          <ChevronDown className="h-4 w-4 shrink-0 text-faint" />
        </button>
      }>
        <MenuLabel>Who’s free first</MenuLabel>
        {free.map(({ crew: c, iso }) => <MenuItem key={c} icon={<Avatar who={c} size={22} />} checked={pick === c} hint={freeWord(iso)} onSelect={() => setPick(c)}>{PEOPLE[c].name}</MenuItem>)}
      </Menu>
    </Field>
  )
  /* no estimate yet: his PO is made from it — what we're tiling, room by room. Add it right here; he can be penciled
     in meanwhile (a PO drafted before it, with nothing on it, waits for it too) */
  if (!rooms && (!ipo || ipo.status === 'Draft' || ipo.status === 'Rejected')) {
    const who = ipo?.status === 'Draft' ? ipo.crew : crew
    return (
      <div className="flex flex-col gap-4" data-installer-needs-estimate>
        <ScopeStart job={job} bare />
        {who ? (
          <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3" data-installer-penciled={who}>
            <Avatar who={who} size={34} />
            <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">{PEOPLE[who]?.name}</span><span className="block text-[0.8125rem] text-muted">Penciled in. His PO once the estimate is in</span></span>
          </div>
        ) : (
          <>
            {picker}
            <Actions><Button disabled={!pick} onClick={() => pick && pencilInstaller(job.id, pick)} data-pencil-in>Pencil him in</Button></Actions>
          </>
        )}
      </div>
    )
  }
  /* a PO drafted before the estimate was in, with nothing on it: make it again from the estimate */
  if (ipo?.status === 'Draft' && rooms && !ipo.lines.some((l) => (l.amount || 0) > 0)) {
    return (
      <div className="flex flex-col gap-4" data-installer-redo>
        <div className="flex items-center gap-3 rounded-xl border border-line px-4 py-3">
          <Avatar who={ipo.crew} size={34} />
          <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">{PEOPLE[ipo.crew]?.name}</span><span className="block text-[0.8125rem] text-muted">{ipo.id} has nothing on it yet. It was made before the estimate was in</span></span>
        </div>
        <Actions><Button variant="primary" onClick={() => s.open({ t: 'book', jobId: job.id, crew: ipo.crew })} data-installer-from-estimate>Make his PO from the estimate</Button></Actions>
      </div>
    )
  }
  if (ipo && ipo.status !== 'Rejected') {
    const r = poRatio(s, ipo)
    const said = ipo.status === 'Draft' ? draftWords(ipo) : ipo.status === 'Sent' ? 'Sent. Waiting for him to accept' : `Accepted ${ipo.date}`
    return (
      <div className="flex flex-col gap-3">
        <OpenRow onClick={() => s.open({ t: 'ipo', id: ipo.id })} className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-left transition hover:border-[#cdc7bc] hover:bg-wash/50">
          <Avatar who={ipo.crew} size={38} />
          <span className="min-w-0 flex-1">
            <span className="block text-[0.9375rem] font-semibold text-ink">{PEOPLE[ipo.crew].name}</span>
            <span className={cn('block text-[0.8125rem]', ipo.status === 'Accepted' ? 'text-ok-700' : ipo.status === 'Sent' ? 'text-warn-700' : 'text-muted')}>{ipo.id} · {said}</span>
          </span>
          <span className="shrink-0 text-right"><span className="block text-[1.125rem] font-semibold tnum text-ink">{fmtMoney(r.total)}</span><span className="block text-[0.71875rem] text-muted">his PO</span></span>
        </OpenRow>
        <RatioMeter r={r} />
        <Actions>
          <Button onClick={() => s.open({ t: 'ipo', id: ipo.id })}>{ipo.status === 'Accepted' ? 'Open PO' : 'Adjust the PO'}</Button>
          {/* (Dec 26) looked over by David first: sent from its window */}
          {ipo.status === 'Draft' && !ipo.check && !checkOn(s) && <Button variant="primary" icon={<Send />} onClick={() => sendDraftIPO(ipo.id)}>Send it to {PEOPLE[ipo.crew].short}</Button>}
        </Actions>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-4">
      {ipo?.status === 'Rejected' && <div className="text-[0.9375rem] font-medium text-bad-600">{PEOPLE[ipo.crew].short} turned it down{ipo.reason ? ` · ${ipo.reason.toLowerCase()}` : ''}. Pick someone else.</div>}
      {/* the project has its square feet: each installer with his price for it, the lowest first — tap one: his PO */}
      <InstallerChoice job={job} onPick={(c) => s.open({ t: 'book', jobId: job.id, crew: c })} free={free} />
      {/* (rare) a job already going, or done on a handshake: he's on it without a PO here — quiet, under the list */}
      {ipo?.status !== 'Rejected' && (
        <Menu align="start" width={260} trigger={<button type="button" className="self-start text-[0.875rem] font-medium text-muted underline-offset-2 hover:text-ink hover:underline" data-installer-no-po>Already on it without a PO?</button>}>
          <MenuLabel>He’s on it · no PO</MenuLabel>
          {free.map(({ crew: c }) => <MenuItem key={c} icon={<Avatar who={c} size={20} />} onSelect={() => putOnNoPO(job.id, c)} data-no-po-pick={c}>{PEOPLE[c].name}</MenuItem>)}
        </Menu>
      )}
    </div>
  )
}

/* ================= 5 · what every floor and wall is set on ================= */
/* (Dec 24, Jacob: "you have to go through each and everything… underlayment I need only for floors") the same as its
   window: all the floors at once (or one by one), and which walls are wet */
function Setup({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const [choice, setChoice] = React.useState<Choice>(() => choiceOf(s.rooms[job.id] || []))
  const has = (s.rooms[job.id] || []).some((r) => r.surfaces.some((x) => x.sf))
  if (!has) return <Block title="How the floors and walls are set"><Quiet>The rooms need square feet first. The setup and our materials go by them.</Quiet></Block>
  const patched = (s.rooms[job.id] || []).map((r) => ({ ...r, surfaces: r.surfaces.map((x) => (choice[`${r.name}|${x.name}`] ? { ...x, method: choice[`${r.name}|${x.name}`] } : x)) }))
  const t = takeoff({ ...s, rooms: { ...s.rooms, [job.id]: patched } }, job.id)
  const toOrder = t.lines.filter((l) => l.toOrder > 0)
  const total = toOrder.reduce((n, l) => n + l.toOrder * (s.items.find((i) => i.id === l.itemId)?.cost || 0), 0)
  return (
    <div>
      <SetupPicker jobId={job.id} choice={choice} setChoice={setChoice} />
      <div className="mt-4 text-[0.875rem] text-muted">{toOrder.length ? <><b className="font-semibold text-ink">{toOrder.length} materials</b> to order, about {fmtMoney(total)} · {PEOPLE[matBy(s)]?.short} gets the order.</> : 'Nothing new to order.'}</div>
      <Actions><Button variant="primary" icon={<Check />} onClick={() => confirmSetting(job.id, choice)} data-setup-confirm>{v.state === 'done' ? 'Save the changes' : 'Confirm the setup'}</Button></Actions>
    </div>
  )
}

/* ================= 6 · the tile order: when it comes — whoever receives the tile has it that day ================= */
function Order({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const host = useStepHost()
  const me = meOf(s.role)
  const checks = s.checks.filter((c) => c.jobId === job.id)
  const [when, setWhen] = React.useState('Thu')
  const receiver = stepsFor(s, job).find((x) => x.key === 'delivered')?.owner
  /* the tile goes to the store on a PO with its own number — the order, or our call for the client's tile to come */
  const pos = s.pos.filter((p) => p.jobId === job.id && p.kind === 'tile' && !/cancelled/i.test(p.note))
  const poLine = (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line px-4 py-3" data-tile-po-step>
      <span className="min-w-0 flex-1 text-[0.84375rem] text-ink-2">{pos.length ? <>On {pos.map((p, i) => <React.Fragment key={p.id}>{i ? ', ' : ''}<button type="button" onClick={() => s.open({ t: 'po', id: p.id })} className="font-semibold text-brand-700 hover:underline">{p.id}</button></React.Fragment>)} · the store confirms the day on it.</> : 'Send the store a tile PO. It has its own number, and they confirm the delivery day on it.'}</span>
      <Button size="sm" icon={<Send />} onClick={() => s.open({ t: 'newtilepo', jobId: job.id })}>{pos.length ? 'Another tile PO' : 'Tile PO'}</Button>
    </div>
  )
  if (checks.length)
    return (
      <div className="flex flex-col gap-4">
        <Block title="What the store ordered" right={checks[0].supplier}>
          {checks.map((c) => {
            const need = Math.ceil(c.measured * (1 + c.wastePct / 100))
            const short = c.ordered < need && !c.note
            return (
              <div key={c.tag} className="flex items-center gap-3 border-t border-line-2 px-4 py-2.5 first:border-t-0">
                <span className="min-w-0 flex-1"><span className="block text-[0.875rem] font-semibold text-ink">{c.tag} <span className="font-normal text-muted">· {c.where}</span></span><span className="block text-[0.78125rem] text-muted">{c.ordered} {c.unit} ordered · we need {need}{c.eta ? ` · delivery ${c.eta}` : ''}</span></span>
                {short ? <Button size="sm" variant="primary" onClick={() => s.open({ t: 'qty', jobId: job.id, tag: c.tag })}>Settle it</Button> : <Status tone="ok">Enough</Status>}
              </div>
            )
          })}
        </Block>
        {poLine}
      </div>
    )
  if (v.state === 'done') return <Good>{v.note || 'Ordered'}</Good>
  return (
    <div className="flex flex-col gap-4">
      {poLine}
      <Field label="Or, the GC set it up, when is the tile being delivered?"><DatePresets value={when} onPick={setWhen} presets={['Today', 'Tomorrow', 'Wed', 'Thu', 'Fri', 'Next Mon']} /></Field>
      {receiver && (
        <div className="flex items-center gap-2.5 text-[0.84375rem] text-ink-2" data-receiver={receiver}>
          <Avatar who={receiver} size={26} />
          <span>It goes on {receiver === me ? 'your' : <b className="font-semibold text-ink">{PEOPLE[receiver]?.short}’s</b>} list that day, to check it in.</span>
        </div>
      )}
      <Actions>
        {/* it came already: today's the day — checking it in is next, right here */}
        <Button icon={<PackageCheck />} onClick={() => markTileOrdered(job.id, 'Today')} data-tile-here>It’s here already</Button>
        {/* (Dec 7) some of it came: count what's here, tile by tile, and say when the rest comes */}
        <Button icon={<Package />} onClick={() => s.open({ t: 'receivetile', jobId: job.id, part: true })} data-tile-part>Part of it is here</Button>
        <Button variant="primary" icon={<Truck />} onClick={() => { markTileOrdered(job.id, when); (host || s).close() }}>Save the delivery date</Button>
      </Actions>
    </div>
  )
}

/* ================= 7 · the deposit ================= */
function Deposit({ job }: { job: Job }) {
  const s = useStore()
  const dep = s.money.find((m) => m.jobId === job.id && m.kind === 'deposit')
  if (!dep) return <Block title="Deposit"><Quiet>No deposit on this project.</Quiet></Block>
  const left = (dep.amount || 0) - (dep.paid || 0)
  const paid = dep.state === 'paid'
  return (
    <div>
      <OpenRow onClick={() => s.open({ t: 'money', id: dep.id })} className="flex w-full items-center gap-4 rounded-xl border border-line px-4 py-3 text-left transition hover:border-[#cdc7bc] hover:bg-wash/50">
        <span className="min-w-0 flex-1">
          <span className="block text-[1.25rem] font-semibold tnum text-ink">{fmtMoney(dep.amount || 0)}</span>
          <span className="block text-[0.8125rem] text-muted">{paid ? `Paid${dep.date ? ` ${dep.date}` : ''}` : dep.step >= 1 ? `Invoice ${dep.ref || ''} sent · ${fmtMoney(left)} open`.replace('  ', ' ') : 'Not invoiced yet'}</span>
        </span>
        <Status tone={paid ? 'ok' : dep.step >= 1 ? 'warn' : 'neutral'}>{paid ? 'Paid' : dep.step >= 1 ? 'Waiting for payment' : 'To invoice'}</Status>
      </OpenRow>
      {!paid && (
        <Actions>
          {/* (Dec 28) "It's invoiced in QuickBooks" made a new invoice and emailed it. Two buttons that do what they say */}
          {dep.step < 1 ? <><Button onClick={() => s.open({ t: 'sendbill', id: dep.id, way: 'there' })} data-dep-there>Already in QuickBooks</Button><Button variant="primary" onClick={() => s.open({ t: 'sendbill', id: dep.id })} data-dep-send>Send the invoice</Button></> : <Button variant="primary" icon={<Check />} onClick={() => recordPayment(dep.id, left, 'Deposit paid')}>Paid in full</Button>}
        </Actions>
      )}
    </div>
  )
}

/* ================= 8 · the site check — on site, the whole site, then room by room ================= */
const CHECK_ICON: Record<string, React.ElementType> = { power: Plug, walls: Ruler, level: Ruler, electric: Zap, plumbing: Wrench, water: Droplets, drains: Droplets, led: Zap, windows: Grid2x2, ready: HardHat }
/* (Dec 7) a line of the site check: a little tighter on a computer, so all of it fits in the window */
const SITE_LINE = 'border-t border-line-2 px-4 py-3 first:border-t-0 sm:py-1.5'
const SITE_ICON = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[0.625rem] max-sm:hidden @max-lg:hidden sm:h-8 sm:w-8'
function SiteCheck({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const me = meOf(s.role)
  const rooms = s.rooms[job.id] || []
  const rec = s.stepRecs[job.id]?.heights
  const answers = rec?.checks || {}
  const qs = siteQuestions(rooms)
  const whole = qs.filter((c) => !c.byRoom)
  const byRoom = qs.filter((c) => c.byRoom)
  const asked = qs.filter((c) => answers[c.k]).length
  const left = qs.length - asked
  const wrong = Object.entries(answers).filter(([, c]) => !c.ok && !c.na)
  /* (Dec 7) what's wrong comes back to whoever does the site check (or whoever has Fix problems on this project) */
  const fixer = ((s.stepRecs[job.id]?.fixes?.owner as PersonKey) || v.owner) as PersonKey
  const fixerName = fixer === me ? 'your' : `${PEOPLE[fixer]?.short || 'their'}’s`
  /* only the site check's person answers it (anyone else sees it) */
  const can = v.owner === me
  const finished = !!rec?.done || v.state === 'done'
  /* (Dec 7) the floors measured are part of it (when the same person has both) */
  const floorsLeft = siteFloorsLeft(s, job)
  /* Finish pressed with some not done: those are marked, and the first one comes into view */
  const [tried, setTried] = React.useState(false)
  /* (Dec 8) only an unanswered question holds it (N/A is there for what doesn't apply). Floors not measured yet don't:
     it's finished, and they stay on Today as Floor levels until they have their numbers (they used to hold it, and the
     button looked stuck) */
  const finish = () => {
    if (left) {
      setTried(true)
      requestAnimationFrame(() => document.querySelector('[data-site]:not([data-answer-is])')?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
      return
    }
    finishSiteCheck(job.id)
  }
  const notYet = [left ? `${left === 1 ? 'One question' : `${left} questions`}` : ''].filter(Boolean)
  const floorsAfter = floorsLeft ? ` ${floorsLeft === 1 ? 'The floor not measured yet stays' : `The ${floorsLeft} floors not measured yet stay`} on your Today.` : ''
  const n = wrong.length
  return (
    <div className="flex flex-col gap-4 sm:gap-3">
      {finished && (
        <div className={cn('flex items-center gap-2.5 rounded-xl px-4 py-3 text-[0.875rem] font-semibold', n ? 'bg-[#fdf3f1] text-bad-700' : 'bg-ok-50 text-ok-700')} data-site-done>
          {n ? <StepIcon state="bad" size={22} /> : <span className="inline-flex h-[1.375rem] w-[1.375rem] items-center justify-center rounded-full bg-ok-500 text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>}
          {n ? `Site check done · ${n === 1 ? 'one thing' : `${n} things`} to take care of, on ${fixerName} Today (Fix problems)` : 'Site check done. Everything’s good on site'}
        </div>
      )}
      <SiteLevels job={job} />
      {/* (Dec 7) everything looked at, one list: the whole site, then what's looked at room by room ("Some" says which) */}
      <Block title="On site" right={`${asked} of ${qs.length} answered`}>
        {[...whole, ...byRoom].map((c) => <SiteRow key={c.k} job={job} k={c.k} can={can} fixer={fixerName} mark={tried} />)}
      </Block>
      {/* (Dec 7) done with it: one button at the end — then what's wrong comes back to whoever does it, on Today */}
      {can && !finished && (
        <div className="flex flex-col items-stretch gap-2 pt-1 sm:flex-row-reverse sm:items-center sm:gap-4" data-site-finish-box>
          <Button variant="primary" icon={<Check />} onClick={finish} className="h-11 w-full shrink-0 justify-center text-[0.9375rem] sm:h-10 sm:w-auto sm:px-5" data-site-finish>Finish the site check</Button>
          <p className={cn('min-w-0 flex-1 text-center text-[0.8125rem] leading-snug sm:text-left', notYet.length && tried ? 'font-medium text-bad-600' : 'text-muted')} data-site-finish-says>
            {notYet.length ? `${notYet[0]} not answered yet${tried ? '. Pick N/A where a question doesn’t apply' : ''}`
              : n ? `${n === 1 ? 'One thing' : `${n} things`} to take care of. ${n === 1 ? 'It comes' : 'They come'} back to ${fixer === me ? 'you' : PEOPLE[fixer]?.short || 'them'} on Today.${floorsAfter}`
                : `Everything’s good. The next steps go on.${floorsAfter}`}
          </p>
        </div>
      )}
    </div>
  )
}
/** (Dec 7) the floor levels, first on the site check: every floor's high and low point, and how the floors finish (¾″
 *  standard, flush with the wood) — one tap to measure. No wall heights here: how high the tile goes is the scope's */
function SiteLevels({ job, mark }: { job: Job; /** Finish was pressed with floors still to measure */ mark?: boolean }) {
  const s = useStore()
  const floors = floorRooms(s.rooms[job.id] || []).filter((f) => !f.mud)
  const levelled = floors.filter((f) => f.word).length
  const tiled = (s.rooms[job.id] || []).filter(floorTiled)
  const hts = Array.from(new Set(tiled.map((r) => r.finish?.height || STD_HEIGHT)))
  const flush = tiled.filter((r) => doorOf(r) === 'flush').length
  const finish = tiled.length ? `Finished at ${hts.join(' and ')}${flush ? ` · flush with the wood at ${flush === 1 ? 'one door' : `${flush} doors`}` : ''}` : ''
  if (!floors.length) return null
  const done = levelled === floors.length
  return (
    <Block title="Floor levels" right={done ? 'All measured' : `${floors.length - levelled} to measure`}>
      <div className={cn(SITE_LINE, 'flex items-center gap-3 max-sm:flex-wrap', mark && 'bg-bad-50/60')} data-site-height="floors" data-done={done ? '' : undefined}>
        <span className={cn(SITE_ICON, done ? 'bg-ok-50 text-ok-700' : 'bg-wash text-muted')}><Ruler className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-medium text-ink">The high and the low point of every floor</span>
          <span className="block break-words text-[0.8125rem]"><span className={done ? 'text-muted' : 'font-medium text-warn-700'}>{done ? 'Every floor measured' : `${levelled} of ${floors.length} floors measured`}</span>{finish && <span className="text-muted" data-site-height-more> · {finish}</span>}</span>
        </span>
        <Button size="sm" variant={done ? 'ghost' : undefined} onClick={() => s.open({ t: 'step', jobId: job.id, k: 'level' })}>{done ? 'See them' : 'Measure'}</Button>
      </div>
    </Block>
  )
}
/** one thing looked at on site: Yes, Some (which rooms don't have it — "2 of 3 have it"), No (what's wrong) or N/A.
 *  What happens is said right under it: a No or a Some goes on the fix list. (Dec 7) The rooms: "All areas" picks or
 *  clears them all in one tap */
function SiteRow({ job, k, can, fixer, mark }: { job: Job; k: string; can: boolean; fixer: string; /** Finish was pressed with this not answered */ mark?: boolean }) {
  const s = useStore()
  const c = SITE_CHECKS.find((x) => x.k === k)!
  const a = s.stepRecs[job.id]?.heights?.checks?.[k]
  const rooms = siteRooms(s.rooms[job.id] || [], k)
  const byRoom = !!c.byRoom && rooms.length > 1
  const [some, setSome] = React.useState(false)
  const missing = a && !a.ok && !a.na ? a.rooms || [] : []
  const val: SiteVal | undefined = !a ? (some ? 'some' : undefined) : a.na ? 'na' : a.ok ? 'yes' : byRoom && missing.length && missing.length < rooms.length ? 'some' : 'no'
  const Ic = CHECK_ICON[k] || Check
  const pick = (x: SiteVal | null) => {
    if (x === 'some' && val === 'some') return
    setSome(x === 'some')
    if (x === null || x === 'some') { if (a) setSiteAnswer(job.id, k, null); return }
    if (x === 'yes') return setSiteAnswer(job.id, k, { ok: true })
    if (x === 'na') return setSiteAnswer(job.id, k, { ok: true, na: true })
    setSiteAnswer(job.id, k, { ok: false, note: a?.note, rooms: byRoom ? rooms : undefined })
  }
  /* Some: tap the rooms that don't have it — each tap is kept */
  const toggle = (room: string) => {
    const next = missing.includes(room) ? missing.filter((x) => x !== room) : [...missing, room]
    if (!next.length) { setSiteAnswer(job.id, k, null); setSome(true); return }
    setSiteAnswer(job.id, k, { ok: false, note: a?.note, rooms: next })
  }
  /* (Dec 7) every room at once — or, all picked, none */
  const all = missing.length === rooms.length
  const toggleAll = () => {
    if (all) { setSiteAnswer(job.id, k, null); setSome(true); return }
    setSiteAnswer(job.id, k, { ok: false, note: a?.note, rooms })
  }
  const wrong = !!a && !a.ok && !a.na
  /* only what needs saying: which rooms to tap, or what's missing — the answer itself is on the drop-down */
  const words = !a ? (some ? 'Tap the rooms that don’t have it, or All areas' : mark && can ? 'Not answered yet' : '')
    : a.na || a.ok ? ''
      : byRoom ? `Missing: ${all ? 'every room' : missing.join(', ')}` : ''
  const showRooms = byRoom && (val === 'some' || val === 'no')
  const CHIP = 'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[0.8125rem] font-semibold transition'
  return (
    <div className={SITE_LINE} data-site={k} data-answer-is={val}>
      <div className="flex items-center gap-3">
        <span className={cn(SITE_ICON, wrong ? 'bg-bad-50 text-bad-600' : a?.ok && !a.na ? 'bg-ok-50 text-ok-700' : 'bg-wash text-muted')}><Ic className="h-4 w-4" /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[0.9375rem] font-medium text-ink">{c.label}</span>
          {words && <span className={cn('block text-[0.78125rem]', wrong || (!a && mark) ? 'font-medium text-bad-600' : 'font-medium text-warn-700')}>{words}</span>}
        </span>
        <SitePick q={c.q} byRoom={byRoom} value={val} onPick={pick} disabled={!can} className={cn('sm:h-8', !val && mark && can && 'border-bad-300 ring-[0.1875rem] ring-bad-50')} />
      </div>
      {showRooms && (
        <div className="mt-2.5 flex flex-wrap gap-1.5 sm:mt-2 sm:pl-11" data-site-rooms>
          <button type="button" disabled={!can} onClick={toggleAll} aria-pressed={all} className={cn(CHIP, all ? 'border-bad-200 bg-bad-50 text-bad-700' : 'border-line bg-white text-ink enabled:hover:border-[#cdc7bc]')} data-site-all>
            {all && <X className="h-3.5 w-3.5" strokeWidth={3} />}All areas
          </button>
          {rooms.map((r) => {
            const miss = missing.includes(r)
            return (
              <button key={r} type="button" disabled={!can} data-missing={miss || undefined} onClick={() => toggle(r)} aria-pressed={miss} className={cn(CHIP, miss ? 'border-bad-200 bg-bad-50 text-bad-700' : 'border-line bg-white text-ink-2 enabled:hover:border-[#cdc7bc]')}>
                {miss && <X className="h-3.5 w-3.5" strokeWidth={3} />}{r}
              </button>
            )
          })}
        </div>
      )}
      {wrong && (
        <div className="mt-2 flex flex-col gap-1.5 sm:pl-11">
          <NoNote value={a!.note} disabled={!can} placeholder="What’s wrong? (optional)" onSave={(t) => setSiteAnswer(job.id, k, { ok: false, note: t, rooms: a!.rooms })} />
          <span className="text-[0.75rem] font-medium text-bad-600" data-goes-to-fix>{fixer === 'your' ? 'Comes back to you to take care of, once the site check is finished' : `Goes on ${fixer} list to take care of`}</span>
        </div>
      )}
    </div>
  )
}

/* ================= 8a · the fixes: what the site check found, fixed, and looked at again ================= */
function SiteFixes({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const me = meOf(s.role)
  const answers = s.stepRecs[job.id]?.heights?.checks || {}
  const wrong = Object.entries(answers).filter(([, c]) => !c.ok && !c.na)
  const site = stepsFor(s, job).find((x) => x.key === 'heights')?.owner
  if (!wrong.length) return <Good>{v.state === 'done' ? v.note || 'Fixed, and checked again on site' : 'Nothing to fix'}</Good>
  const toFix = wrong.filter(([, c]) => !c.fixed).length
  return (
    <div className="flex flex-col gap-4">
      <Block title="What the site check found" right={[toFix ? `${toFix} to fix` : '', wrong.length - toFix ? `${wrong.length - toFix} to look at again` : ''].filter(Boolean).join(' · ')}>
        {wrong.map(([k, c]) => {
          const Ic = CHECK_ICON[k] || Check
          return (
            <div key={k} data-fix={k} data-fixed={c.fixed ? '' : undefined} className="flex items-center gap-3 border-t border-line-2 px-4 py-3 first:border-t-0 max-sm:flex-wrap">
              <span className={cn('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[0.625rem]', c.fixed ? 'bg-brand-50 text-brand-600' : 'bg-bad-50 text-bad-600')}><Ic className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.875rem] font-semibold text-ink">{siteProblem(k, c)}</span>
                <span className={cn('block text-[0.78125rem]', c.fixed ? 'text-brand-700' : 'text-muted')}>{c.fixed ? `Fixed ${c.fixed}${c.fixedBy ? ` · ${PEOPLE[c.fixedBy]?.short}` : ''} · ${site === me ? 'look at it again on site' : `${PEOPLE[site as PersonKey]?.short || 'the site manager'} looks again on site`}` : `Found ${c.at || ''}${c.by ? ` by ${PEOPLE[c.by]?.short}` : ''} on the site check`}</span>
              </span>
              {c.fixed
                ? <span className="flex shrink-0 gap-1.5 max-sm:ml-auto"><Button size="sm" variant="ghost" onClick={() => siteRecheck(job.id, k, false)}>Still not</Button><Button size="sm" variant="primary" icon={<Check />} onClick={() => siteRecheck(job.id, k, true)}>It’s fixed</Button></span>
                : <Button size="sm" className="shrink-0 max-sm:ml-auto" icon={<Check />} onClick={() => siteFixed(job.id, k)}>Fixed</Button>}
            </div>
          )
        })}
      </Block>
      {toFix > 0 && <Actions><WaitFor job={job} k="fixes" who="The GC" label="Asked the GC · waiting" /></Actions>}
    </div>
  )
}

/* ================= 8b · the floors: the high and the low point of every one ================= */
const FRACS: [string, number][] = [['0', 0], ['⅛', 0.125], ['¼', 0.25], ['⅜', 0.375], ['½', 0.5], ['⅝', 0.625], ['¾', 0.75], ['⅞', 0.875]]
const splitIn = (n?: number) => (n == null ? { whole: '', frac: 0 } : { whole: String(Math.floor(n)), frac: Math.round((n - Math.floor(n)) * 1000) / 1000 })
/** one reading: the tape from the floor up to the laser line — whole inches, and the fraction picked from a list */
function Reading({ label, value, onSave, bad, hint = '48' }: { label: string; value?: number; onSave: (n: number | null) => void; bad?: boolean; hint?: string }) {
  const [whole, setWhole] = React.useState(() => splitIn(value).whole)
  const [frac, setFrac] = React.useState(() => splitIn(value).frac)
  React.useEffect(() => { const v = splitIn(value); setWhole(v.whole); setFrac(v.frac) }, [value])
  const commit = (w: string, f: number) => { const n = w.trim() === '' ? null : Number(w); onSave(n == null || isNaN(n) ? null : Math.round((n + f) * 1000) / 1000) }
  const box = cn('h-9 rounded-lg border bg-white text-[0.9375rem] tnum text-ink outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-100', bad ? 'border-bad-300' : 'border-line')
  return (
    <span className="inline-flex items-center gap-1">
      <input aria-label={label} inputMode="numeric" value={whole} placeholder={hint} onChange={(e) => setWhole(e.target.value.replace(/[^\d]/g, '').slice(0, 3))} onBlur={() => commit(whole, frac)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} className={cn(box, 'w-[3.125rem] px-1.5 text-center')} />
      <span className="relative inline-flex">
        <select aria-label={`${label} · the fraction`} value={String(frac)} onChange={(e) => { const f = Number(e.target.value); setFrac(f); if (whole.trim() !== '') commit(whole, f) }} className={cn(box, 'w-[3.75rem] appearance-none pl-2 pr-6')}>
          {FRACS.map(([t, n]) => <option key={t} value={String(n)}>{t === '0' ? '' : t}</option>)}
        </select>
        <ChevronDown className="pointer-events-none absolute right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
      </span>
    </span>
  )
}
/** every floor we tile, one line each. First how to do it: the laser line at one height (48″ off the floor at the
 *  door), then in every room the tape from the floor up to the line at the highest spot and the lowest spot. The line
 *  says flat, self-leveler, or the GC's to fix. A mud bed levels itself, so it needs no numbers. */
function FloorLevels({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const rooms = floorRooms(s.rooms[job.id] || [])
  const toDo = rooms.filter((f) => !f.mud)
  const measured = toDo.filter((f) => f.word)
  const bad = measured.filter((f) => f.word!.tone === 'bad')
  const laser = s.prep[job.id]?.laser
  const at = laser?.at || LASER_AT
  const [where, setWhere] = React.useState(laser?.where || '')
  const [height, setHeight] = React.useState(String(at))
  const [draft, setDraft] = React.useState<Record<string, number | null>>({})
  const save = (f: typeof rooms[number], k: 'high' | 'low', n: number | null) => {
    const key = `${f.room.name}|${k}`
    const next = { ...draft, [key]: n }
    setDraft(next)
    const high = next[`${f.room.name}|high`] ?? f.room.level?.high ?? null
    const low = next[`${f.room.name}|low`] ?? f.room.level?.low ?? null
    if (high == null || low == null) return
    if (f.room.level && f.room.level.high === high && f.room.level.low === low) return
    setFloorLevel(job.id, f.room.name, high, low)
  }
  const saveHeight = () => { const n = Number(height); if (n > 0 && n !== at) setLaser(job.id, where, n); else setHeight(String(at)) }
  if (!rooms.length) return <div className="rounded-xl bg-wash px-4 py-3 text-[0.84375rem] text-muted">No floors on this project. Nothing to measure.</div>
  const box = 'h-9 rounded-lg border border-line bg-white px-3 text-[0.875rem] text-ink outline-none transition placeholder:text-faint focus:border-brand-500 focus:ring-2 focus:ring-brand-100'
  return (
    <div>
      <div className="rounded-xl border border-line bg-wash px-4 py-3" data-laser>
        <div className="text-[0.875rem] font-semibold text-ink">How to measure</div>
        <ol className="mt-1.5 flex flex-col gap-1 text-[0.84375rem] leading-snug text-ink-2">
          <li className="flex gap-2"><b className="w-4 shrink-0 font-semibold text-ink">1</b><span>Set the laser on its tripod in the middle of the floor. At the door, raise it until the line is <b className="font-semibold text-ink">{at}″ off the floor</b> · mark it on the wall.</span></li>
          <li className="flex gap-2"><b className="w-4 shrink-0 font-semibold text-ink">2</b><span>In every room, look for the highest and the lowest spot. The corners, the middle, along the walls.</span></li>
          <li className="flex gap-2"><b className="w-4 shrink-0 font-semibold text-ink">3</b><span>At each, measure from the floor up to the laser line and type it below. The highest spot has the <b className="font-semibold text-ink">shortest</b> number.</span></li>
        </ol>
        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted">
          <label className="inline-flex items-center gap-1.5">Line at<input aria-label="The laser line, inches off the floor" inputMode="numeric" value={height} onChange={(e) => setHeight(e.target.value.replace(/[^\d]/g, '').slice(0, 3))} onBlur={saveHeight} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} className={cn(box, 'w-[3.5rem] px-1.5 text-center tnum')} />″</label>
          <input aria-label="Where the laser line is set" value={where} onChange={(e) => setWhere(e.target.value)} onBlur={() => setLaser(job.id, where)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} placeholder="Where you marked it (optional) · e.g. the hallway wall by the door" className={cn(box, 'min-w-[12rem] flex-1')} />
        </div>
        {laser?.date && <div className="mt-1.5 text-[0.75rem] text-faint">Noted {labelFromIso(laser.date)}{laser.by ? ` by ${PEOPLE[laser.by as PersonKey]?.short || ''}` : ''}</div>}
      </div>
      <div className="mt-3 overflow-hidden rounded-xl border border-line">
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-x-3 border-b border-line-2 bg-wash px-3 py-1.5 text-[0.75rem] font-semibold text-muted max-sm:hidden @max-md:hidden">
          <span>Floor</span><span className="text-center">Highest spot<span className="block font-normal text-faint">floor → line</span></span><span className="text-center">Lowest spot<span className="block font-normal text-faint">floor → line</span></span>
        </div>
        {rooms.map((f) => {
          const w = f.word
          const method = f.room.surfaces.find((x) => isFloor(x.name))?.method
          return (
            <div key={f.room.name} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1.5 border-b border-line-2 px-3 py-2 last:border-b-0 max-sm:grid-cols-[auto_auto] @max-md:grid-cols-[auto_auto]">
              <span className="min-w-0 max-sm:col-span-2 @max-md:col-span-2">
                <span className="block break-words text-[0.875rem] font-semibold text-ink">{f.room.name}</span>
                <span className={cn('block break-words text-[0.75rem]', f.mud ? 'text-muted' : !w ? 'text-faint' : w.tone === 'ok' ? 'text-ok-700' : w.tone === 'warn' ? 'text-warn-700' : 'font-semibold text-bad-600')}>
                  {f.mud ? 'Mud bed. It levels itself' : w ? w.label : method === 'slu' ? 'Self-leveler planned. Measure it anyway' : 'Not measured yet'}
                </span>
              </span>
              {f.mud
                ? <span className="col-span-2 text-[0.8125rem] text-faint max-sm:col-span-2 max-sm:text-left @max-md:text-left">no numbers needed</span>
                : (['high', 'low'] as const).map((k) => (
                  <span key={k} className="inline-flex flex-col items-start gap-0.5">
                    <span className="text-[0.6875rem] font-semibold text-faint sm:hidden @max-md:block">{k === 'high' ? 'Highest spot' : 'Lowest spot'}</span>
                    <Reading label={`${f.room.name} · ${k === 'high' ? 'highest' : 'lowest'} spot, floor to laser, in inches`} hint={String(at)} value={draft[`${f.room.name}|${k}`] ?? f.room.level?.[k]} bad={w?.tone === 'bad'} onSave={(n) => save(f, k, n)} />
                  </span>
                ))}
            </div>
          )
        })}
      </div>
      <div className="mt-2 text-[0.75rem] leading-snug text-muted">Up to {fracIn(LEVEL_OK)} out is fine. Up to {fracIn(LEVEL_PREP)} gets self-leveler, and the materials follow. More than that, the GC fixes the floor before we start.</div>
      {v.state !== 'done' && (
        <Actions>
          {/* (Dec 8) sent already: said so — not the same button again */}
          {bad.length > 0 && s.stepRecs[job.id]?.level?.sentOn ? <span className="text-[0.8125rem] font-medium text-ok-700" data-floor-sent>Sent to the office {labelFromIso(s.stepRecs[job.id]!.level!.sentOn!)}. Measure again once the GC fixes {bad.length === 1 ? 'it' : 'them'}</span>
            : bad.length > 0 && <Button variant="primary" icon={<Send />} onClick={() => sendFloorProblems(job.id)} data-floor-send>Tell the office · {bad.length === 1 ? `${bad[0].room.name} is ${fracIn(bad[0].word!.diff)} out` : `${bad.length} floors are out`}</Button>}
          {!bad.length && measured.length > 0 && measured.length < toDo.length && <span className="text-[0.8125rem] text-muted">{toDo.length - measured.length} more to measure. It’s done when every floor has its numbers.</span>}
        </Actions>
      )}
    </div>
  )
}
/* ================= 9 · our materials — by what they're for, worked out from the setup and the square feet ================= */
const GROUP_EMPTY: Record<Group, string> = {
  'Floor prep': 'Nothing under the floors. They go on the slab',
  'Waterproofing': 'No wet walls on this job',
  'Thinset and grout': 'No walls or floors with square feet yet',
  'Metal edges': 'No metal edges on this job',
  'Protection': 'No floors to cover',
}
function Materials({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const t = takeoff(s, job.id)
  const ms = materialStatus(s, job.id)
  const toOrder = t.lines.filter((l) => l.toOrder > 0)
  const noSF = t.skipped.filter((k) => /square feet/i.test(k.why))
  const noTile = t.skipped.filter((k) => /after its tile/i.test(k.why))
  const setupOpen = stepsFor(s, job).some((x) => x.key === 'setup' && x.state !== 'done' && x.state !== 'na')
  if (!t.total || !t.counted) return <Block title="Our materials"><Quiet>{ms.hint}</Quiet></Block>
  return (
    <div className="flex flex-col gap-3">
      <Block title="What it takes" right={`${t.sf.toLocaleString('en-US')} SF · ${setupOpen ? 'the setup isn’t decided yet · suggested' : 'from the setup'}`}>
        {GROUPS.map((g) => {
          const lines = t.lines.filter((l) => l.group === g && l.need > 0)
          return (
            <div key={g} className="border-t border-line-2 first:border-t-0" data-mat-group={g}>
              <div className="px-4 pb-1 pt-2.5 text-[0.75rem] font-semibold text-muted">{g}</div>
              {!lines.length && <div className="px-4 pb-2.5 text-[0.8125rem] text-faint">{g === 'Thinset and grout' && !noTile.length ? 'Nothing yet' : GROUP_EMPTY[g]}</div>}
              {lines.map((l) => {
                const it = s.items.find((i) => i.id === l.itemId)
                return (
                  <div key={l.itemId} className="flex items-center gap-3 px-4 py-1.5 last:pb-2.5">
                    <span className="min-w-0 flex-1 break-words text-[0.84375rem] text-ink">{it?.brand ? `${it.brand} ${it.product}` : it?.name || l.itemId}</span>
                    <span className="shrink-0 text-[0.84375rem] font-semibold tnum text-ink">{qtyLabel(l.need, it?.unit || '')}</span>
                    <span className={cn('w-[6.5rem] shrink-0 text-right text-[0.78125rem]', l.toOrder ? 'font-semibold text-warn-700' : 'text-ok-700')}>{l.toOrder ? `${l.toOrder} to order` : l.onSite >= l.need ? 'On site' : 'Ordered'}</span>
                  </div>
                )
              })}
            </div>
          )
        })}
      </Block>
      {(noSF.length > 0 || noTile.length > 0) && (
        <div className="text-[0.78125rem] leading-snug text-muted">
          {noTile.length > 0 && <div>Thinset and grout come in once the tile is picked · {noTile.length} {noTile.length === 1 ? 'wall or floor' : 'walls and floors'} still without one.</div>}
          {noSF.length > 0 && <div>Not counted. No square feet yet: {noSF.slice(0, 3).map((k) => `${k.room} ${k.surface.toLowerCase()}`).join(', ')}{noSF.length > 3 ? ` and ${noSF.length - 3} more` : ''}.</div>}
        </div>
      )}
      {v.state !== 'done' && toOrder.length > 0 && <Actions><Button variant="primary" icon={<Truck />} onClick={() => s.open({ t: 'newpo', jobId: job.id, fromTakeoff: true })}>Order them · {toOrder.length} {toOrder.length === 1 ? 'material' : 'materials'}</Button></Actions>}
    </div>
  )
}

/* ================= 10 · the tile comes ================= */
/** tile that came broken, wrong or short — each one is a problem on someone's desk until it's sorted */
function TileProblems({ job }: { job: Job }) {
  const s = useStore()
  const me = meOf(s.role)
  const probs = s.tasks.filter((t) => t.jobId === job.id && t.tone === 'bad' && t.type === 'Materials' && t.state !== 'done')
  if (!probs.length) return null
  return (
    <Block title={probs.length === 1 ? 'A problem' : `${probs.length} problems`}>
      {probs.map((t) => (
        <OpenRow key={t.id} onClick={() => s.open({ t: 'task', id: t.id })} className="flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left transition first:border-t-0 row-hover">
          <StepIcon state="bad" size={22} />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-[0.875rem] font-semibold text-ink">{t.title}</span>
            <span className="block break-words text-[0.78125rem] text-muted">{[t.owner === me ? 'You' : PEOPLE[t.owner]?.short, t.state === 'waiting' && t.waitingOn ? `waiting on ${t.waitingOn}` : t.due].filter(Boolean).join(' · ')}</span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
        </OpenRow>
      ))}
    </Block>
  )
}

function Delivered({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const host = useStepHost()
  const checks = s.checks.filter((c) => c.jobId === job.id)
  /* a tile with a problem logged against it isn't "all here", even if the count matched */
  const badTags = new Set(s.tasks.filter((t) => t.jobId === job.id && isTileProblem(t)).map((t) => (t.where || t.title).split(/[\s:·]/)[0]))
  if (checks.length) {
    /* one list, each tile once: how much is here, and its problem right on it (tap it to see who has it) — a problem
       on a tile that isn't on this delivery gets its own line in the same list */
    const me = meOf(s.role)
    const probs = s.tasks.filter((t) => t.jobId === job.id && isTileProblem(t))
    const tagOf = (t: Task) => (t.where || t.title).split(/[\s:·]/)[0]
    const shortWords = (t: Task) => t.title.replace(new RegExp(`^${tagOf(t)}\\s*[:·—-]?\\s*`), '')
    const whoOf = (t: Task) => [t.owner === me ? 'You' : PEOPLE[t.owner]?.short, t.state === 'waiting' && t.waitingOn ? `waiting on ${t.waitingOn}` : ''].filter(Boolean).join(' · ')
    const extra = probs.filter((t) => !checks.some((c) => c.tag === tagOf(t)))
    return (
      <div className="space-y-4">
        <Block title="The tile" right={checks[0].supplier}>
          {checks.map((c) => {
            const p = probs.filter((t) => tagOf(t) === c.tag)
            return (
              <div key={c.tag} className="flex items-center gap-3 border-t border-line-2 px-4 py-2.5 first:border-t-0 max-sm:flex-col max-sm:items-start max-sm:gap-1" data-delivery-tile={c.tag}>
                <span className="min-w-0 flex-1 max-sm:w-full">
                  <span className="block break-words text-[0.875rem] font-semibold text-ink">{c.tag} <span className="font-normal text-muted">· {c.where}</span></span>
                  <span className="block break-words text-[0.78125rem] text-muted">{c.received} of {c.ordered} {c.unit} here{c.eta && c.received < c.ordered ? ` · due ${c.eta}` : ''}</span>
                </span>
                {p.length
                  ? <button type="button" onClick={() => s.open({ t: 'task', id: p[0].id })} className="min-w-0 max-w-[55%] shrink text-right leading-tight max-sm:max-w-full max-sm:text-left" title={p.map((t) => t.title).join(' · ')}>
                      <span className="block break-words text-[0.8125rem] font-semibold text-bad-600">{shortWords(p[0])}{p.length > 1 ? ` +${p.length - 1}` : ''}</span>
                      <span className="block break-words text-[0.75rem] text-muted">{whoOf(p[0])}</span>
                    </button>
                  : <Status tone={c.received >= c.ordered ? 'ok' : c.received ? 'bad' : 'neutral'}>{c.received >= c.ordered ? 'All here' : c.received ? 'Part of it' : 'Not yet'}</Status>}
              </div>
            )
          })}
          {extra.map((t) => (
            <button key={t.id} type="button" onClick={() => s.open({ t: 'task', id: t.id })} className="flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left row-hover max-sm:flex-col max-sm:items-start max-sm:gap-1" data-delivery-tile={tagOf(t)}>
              <span className="min-w-0 flex-1 max-sm:w-full"><span className="block break-words text-[0.875rem] font-semibold text-ink">{tagOf(t)}</span><span className="block break-words text-[0.78125rem] text-muted">{whoOf(t)}</span></span>
              <span className="min-w-0 max-w-[55%] break-words text-right text-[0.8125rem] font-semibold text-bad-600 max-sm:max-w-full max-sm:text-left">{shortWords(t)}</span>
            </button>
          ))}
        </Block>
        <Actions>
          <Button icon={<PackageX />} onClick={() => s.open({ t: 'problem', jobId: job.id })}>{probs.length ? 'Another problem' : 'Broken, wrong or missing'}</Button>
          {checks.some((c) => c.received < c.ordered) && v.state !== 'wait' && <TileNotYet job={job} />}
          {checks.some((c) => c.received < c.ordered) && <Button variant="primary" icon={<PackageCheck />} onClick={() => s.open({ t: 'receivetile', jobId: job.id })}>Check it in</Button>}
        </Actions>
      </div>
    )
  }
  if (v.state === 'done') return <Good>{v.note || 'On site'}</Good>
  if (badTags.size) return <div className="space-y-4"><TileProblems job={job} /><Actions><Button icon={<PackageX />} onClick={() => s.open({ t: 'problem', jobId: job.id })}>Another problem</Button></Actions></div>
  return (
    <div>
      <div className="rounded-xl border border-line px-4 py-3 text-[0.875rem] text-ink">{v.due ? <>Delivery <b className="font-semibold">{labelFromIso(v.due)}</b> · count the boxes against the order.</> : 'No delivery date yet. It’s set on the tile order step.'}</div>
      <Actions>
        <Button icon={<PackageX />} onClick={() => s.open({ t: 'problem', jobId: job.id })}>Broken, wrong or missing</Button>
        {v.due && v.state !== 'wait' && <TileNotYet job={job} />}
        {/* the tile on the project is known: count the boxes (it says what that is, and anything short) */}
        {tilesOf(job.id).length
          ? <Button variant="primary" icon={<PackageCheck />} onClick={() => s.open({ t: 'receivetile', jobId: job.id })} data-step-tilein>Check it in</Button>
          : <Button variant="primary" icon={<PackageCheck />} onClick={() => { checkInTile(job.id); (host || s).close() }}>All of it is here</Button>}
      </Actions>
    </div>
  )
}

/* ================= a step of your own ================= */
/* ================= the room sheets: one page a room — print them, hang one in each ================= */
function Sheets({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const rooms = sheetRooms(s, job.id)
  if (!rooms.length) return <p className="text-[0.875rem] text-muted">No tile on any wall or floor yet. The sheets are made from the tile paperwork.</p>
  return (
    <div data-sheets-step>
      <div className="overflow-hidden rounded-xl border border-line">
        {rooms.map((r) => {
          const rows = sheetRows(job.id, r)
          return (
            <div key={r.name} className="flex min-w-0 items-center gap-3 border-t border-line-2 px-4 py-2.5 first:border-t-0" data-sheet-room={r.name}>
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block break-words text-[0.90625rem] font-semibold text-ink">{r.name}</span>
                <span className="block break-words text-[0.78125rem] text-muted">{rows.map((x) => `${x.x.name} · ${x.tile?.tag || x.x.tile}`).join('  ·  ')}</span>
              </span>
              <PrintSheetsButton job={job} room={r.name} size="sm" variant="ghost">Print</PrintSheetsButton>
            </div>
          )
        })}
      </div>
      <Actions>
        <PrintSheetsButton job={job} />
        {v.state !== 'done' && <Button variant="primary" icon={<Check />} onClick={() => markStep(job.id, 'sheets', 'Up in every room', { close: true })}>They’re up in every room</Button>}
      </Actions>
    </div>
  )
}

/* ================= the layouts: every wall and floor — how it's laid, set by someone (nothing filled in by guessing) ================= */
function Layouts({ job, v }: { job: Job; v: StepView }) {
  const s = useStore()
  const missing = (s.rooms[job.id] || []).flatMap((r) => r.surfaces).filter((x) => x.tile && takesTile(x.name) && !x.layout).length
  return (
    <div>
      <LayoutsList job={job} />
      {v.state !== 'done' && missing === 0 && (
        <Actions>
          <Button variant="primary" icon={<Check />} onClick={() => markStep(job.id, 'layouts', undefined, { close: true })}>Layouts are set</Button>
        </Actions>
      )}
    </div>
  )
}

function Custom({ job, v }: { job: Job; v: StepView }) {
  const [note, setNote] = React.useState('')
  if (v.state === 'done') return <Good>{v.note || 'Done'}</Good>
  return (
    <div>
      <Field label="Note (optional)"><TextArea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the next person should know" /></Field>
      <Actions><Button variant="primary" icon={<Check />} onClick={() => markStep(job.id, v.key, note.trim() || undefined, { close: true })}>Done</Button></Actions>
    </div>
  )
}
