/* Estimates — where every project starts. Six words for where one stands: New request · Estimating · Pending approval ·
 * Revision needed · Approved · Lost. Inside "Estimating" it goes Takeoff → Office review → Final review, then to the
 * client. Whose turn it is lives on the estimate, so nobody's tasks change hands; review notes are pinned to the room
 * they're about and go back as a checklist. Approved, it becomes a project.
 * The list is plain: the job's name, who has it and what they do next, the date, the amount — the group it's under
 * already says where it stands. */
import { askDelete } from '@/tileos/components/ui/sure'
import { smp, REAL } from '@/tileos/lib/save'
import * as React from 'react'
import { useShallow } from 'zustand/react/shallow'
import { PageMore } from '@/tileos/components/ui/pagemore'
import { Mail, Percent, Plus, Trash2, Send, Check, X, Inbox, FileText, ChevronDown, FileClock, FileCheck2, FileX2, CalendarDays, Building2, UserRound, Ruler, ClipboardCheck, BadgeCheck, Undo2, MessageSquarePlus, Sparkles, StickyNote, ArrowRight, Upload, Printer, MoreHorizontal, Layers, Receipt, Users, History, GitCompareArrows, Loader2, ChevronRight, RefreshCw } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { useWinRate } from './winrate'
import { Button, Avatar, TextInput, Chip, Field, Segmented, WIN_TITLE, CloseButton } from '@/tileos/components/ui/core'
import { RevisionsPanel, diffRevs, type LineDiff } from './revisions'
import { Modal, Menu, MenuItem, MenuLabel, MenuSep, Pop, Tip, DatePresets } from '@/tileos/components/ui/overlay'
import { Page, Filter, ClearFilters, Group, Row, Col, Meta, IconTile, EmptyState, Status, Bubbles, STICKY_HEAD, HEAD_ROW, ROW_H, StatusBand, BC, Pager, usePageSize, type CircleState, type BubbleColor } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney, PRICING_STAGES, roleDef, type Job, type PersonKey, type Tone } from '@/tileos/data/model'
import { CUSTOMERS, tileOf, tileLine } from '@/tileos/data/jobs'
import { EST_STATUS, EST_STEP, STEP_ORDER, curRev, revTotal, estAmount, teamOf, bucketOf, turnOf, holderOf, insideOf, openNotes, type Estimate, type EstLine, type EstBucket, type EstNote, type EstTeam } from '@/tileos/data/estimates'
import { FLOORS, sortAreas, guessSurfaces, isOutside } from '@/tileos/data/areas'
import { qbLive, qbWords } from './qbsync'
import { EstWriteModal } from './estwrite'
import { useQbEstimates, qbCat, qbDay, EstTag, QbEstWindow, type TagCat, type QbList, type StandCat } from './qbestlist'
import { useSales, loadSales, readSales, bidsOf, placesOf, WAIT_DAYS, type Sales, type Bid } from './reportsales'
import { surelyFor, qbEstimatesCached, type QbEst } from './qbscope'
import { printNode } from '@/tileos/lib/print'
import { EstimatePaper, paperGroups, paperText } from './estpaper'
import { DocPanel, PanelBar } from './docview'
import { TeamSlots, SurfaceAdd } from './estnew'
import { ITEM_TYPE_LABEL } from '@/tileos/data/items'
import { estEditLines, newLine, estSend, estRevise, estLost, estFollowUp } from './flows2'
import { TODAY, md, isoFromLabel, labelFromIso, addDays } from '@/tileos/lib/today'
import { useSort, sortRows, SortHead, SortMenu, type Sort, type SortCol } from '@/tileos/components/ui/sort'
import { peopleOn, turnOn, namesOf, stepLabel, estSteps, stepAfter, setEstimatePeople } from './estpeople'
import { setEstimateDue, estStartTakeoff, estHandOff, estGoesOut, estSendBack, estAddNote, estToggleNote, estRemoveNote, aiDraftFor, applyAiDraft, plansUploaded, docUploaded, estAddArea, estAddSurface, estSetArea, estRemoveArea, setEstTeam, companyAreas, companySurfaces, addCompanyArea, surfaceOf, EST_PEOPLE, sameJobCandidates, moveEstimateTo, TEAM_KEYS, TEAM_LABEL } from './estflow'
import { insidePeople } from './steps-ui'
import { EstAsk } from './estreq'
import { SearchSelect } from '@/tileos/components/ui/select'
import { jobMoney } from './job/money-tab'
import { ActivityRow } from './activity'

const OPEN_B: EstBucket[] = ['request', 'takeoff', 'review', 'final', 'sent']
const ownerish = (s: Store) => s.role === 'owner' || s.role === 'pm'
const B_TONE: Record<EstBucket, Tone> = { request: 'neutral', takeoff: 'info', review: 'vio', final: 'warn', sent: 'info', approved: 'ok', lost: 'neutral' }
const B_ICON: Record<EstBucket, React.ReactNode> = { request: <Inbox />, takeoff: <Ruler />, review: <ClipboardCheck />, final: <BadgeCheck />, sent: <FileClock />, approved: <FileCheck2 />, lost: <FileX2 /> }

/* the six statuses everyone sees */
export type EstCat = 'request' | 'estimating' | 'revision' | 'sent' | 'approved' | 'lost'
const OPEN_C: EstCat[] = ['request', 'estimating', 'revision', 'sent']
/** (Dec 25) the ones QuickBooks keeps once QuickBooks is connected: out to the client, and how they ended */
const QB_C: EstCat[] = ['sent', 'approved', 'lost']
export const catOf = (e: Estimate): EstCat => e.status
export const CAT: Record<EstCat, { label: string; tone: Tone; icon: React.ReactNode }> = {
  request: { label: 'New request', tone: 'neutral', icon: <Inbox /> },
  estimating: { label: 'Estimating', tone: 'info', icon: <Ruler /> },
  revision: { label: 'Revision needed', tone: 'warn', icon: <Undo2 /> },
  sent: { label: 'Pending approval', tone: 'vio', icon: <FileClock /> },
  approved: { label: 'Approved', tone: 'ok', icon: <FileCheck2 /> },
  lost: { label: 'Lost', tone: 'neutral', icon: <FileX2 /> },
}
/** where an estimate stands, in words — "Estimating · Office review", "Pending approval" (the same as its header) */
export const estLabel = (e: Estimate): { label: string; tone: Tone } => {
  const inside = insideOf(e)
  return { label: `${CAT[catOf(e)].label}${inside ? ` · ${stepLabel(useStore.getState(), bucketOf(e))}` : ''}`, tone: CAT[catOf(e)].tone }
}
const STEP_RANK = (e: Estimate) => estSteps(useStore.getState()).findIndex((x) => x.key === bucketOf(e))
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`

function nextOf(s: Store, e: Estimate): { text: string; tone?: 'bad' | 'warn' } {
  const p = s.pricing[e.jobId]
  const missing = p?.docs.filter((d) => d.status === 'missing').map((d) => d.name.toLowerCase()) || []
  const b = bucketOf(e)
  const notes = openNotes(e).length
  if (b === 'request') return missing.length ? { text: `Waiting for the ${missing.join(' and ')}`, tone: 'warn' } : { text: 'Plans are in. Send it to the takeoff' }
  if (b === 'takeoff') {
    if (e.backTo) return { text: `Fix ${plural(notes, 'note')} · back to ${namesOf(peopleOn(s, e, e.backTo))}`, tone: 'warn' }
    if (p?.takeoff?.question) return { text: `Waiting on the ${p.takeoff.question.waitingOn.toLowerCase()}`, tone: 'warn' }
    if (e.status === 'revision') return { text: 'Make the client’s changes', tone: 'warn' }
    return { text: curRev(e).lines.length ? (notes ? `${plural(notes, 'thing')} to check` : 'Finish the takeoff') : 'Do the takeoff' }
  }
  if (b === 'review') return { text: 'Review the takeoff' }
  if (b === 'final') return { text: 'Approve and send' }
  if (insideOf(e)) return { text: stepLabel(s, b) }
  if (b === 'sent') return { text: `Follow up ${e.followUp || 'Thu'}`, tone: e.followUp === 'Today' ? 'warn' : undefined }
  if (b === 'approved') return { text: 'It’s a project' }
  return { text: '' }
}
const whenOf = (e: Estimate) => {
  const sent = [...e.revs].reverse().find((r) => r.sentOn)
  if (e.status === 'approved') return `Approved ${e.approvedOn}`
  if (e.status === 'sent' && sent) return `Sent ${sent.sentOn}`
  if (e.status === 'lost') return 'Lost'
  return e.due ? `Due ${e.due}` : ''
}

/** its date, to sort by: approved, sent or due — as a day */
const dateKeyOf = (e: Estimate) => {
  const sent = [...e.revs].reverse().find((r) => r.sentOn)
  const l = e.status === 'approved' ? e.approvedOn : e.status === 'sent' && sent ? sent.sentOn : e.due
  return l ? isoFromLabel(l) || '' : ''
}
/** each group's color: the same as its box on top (New request violet, Estimating blue, Pending approval cyan, Revision
 *  needed amber) */
const EST_COLOR: Record<string, BubbleColor> = { request: 'violet', estimating: 'blue', sent: 'cyan', revision: 'amber', approved: 'green', lost: 'red' }
const EST_SORT: SortCol[] = [{ k: 'name', label: 'Estimate' }, { k: 'who', label: 'Who' }, { k: 'date', label: 'Date', kind: 'date' }, { k: 'amount', label: 'Amount', kind: 'num' }]

type EstView = 'open' | EstCat
/* (Dec 25, 13:28, Jacob: "where are the estimates?… duplicate of everything… it should come in nicely, like in
   QuickBooks") QuickBooks connected: QuickBooks' own list. Not connected: Tile OS's own, as before */
export function EstimatesPage() {
  const qb = useQbEstimates()
  return qb.state === 'ok' || qb.state === 'loading' ? <QbEstimatesPage qb={qb} /> : <OwnEstimatesPage qb={qb} />
}

/* ================= QuickBooks connected: Estimates is QuickBooks' list =================
 * Every estimate once, the way QuickBooks lists them — the last twelve months (where QuickBooks' own list starts), the
 * newest first: Job · Customer · No. · Date · Status · Amount, its status in QuickBooks' own words (Pending, Accepted,
 * Closed, Rejected). Tile OS's own only while QuickBooks has nothing for it: a request still being priced (on top, with
 * whose turn it is), or one on its way to QuickBooks — or QuickBooks didn't take it (in red). One brought in from Asana
 * is never listed beside QuickBooks' for the same job. One list, no sections: the boxes on top filter, and each line
 * starts with its box's little icon (the same as Projects). */
type QLine = {
  key: string
  cat: EstCat
  name: string
  of: string
  no: string
  /** its day, to put it in order (a request: the day it's due) */
  day: string
  dayText: string
  late?: boolean
  amount: number
  status: string
  bad?: boolean
  who?: PersonKey[]
  /** a request still being priced: on top */
  top?: boolean
  /** its newest estimate's number, for the same day: the higher first */
  rank?: number
  /** over a year old: only when it's looked for */
  old?: boolean
  /** a job in QuickBooks with no estimate: its customer there */
  none?: string
  /** a job in QuickBooks: its estimates, the newest first */
  bid?: Bid
  ours?: Estimate
  /** a job in QuickBooks: where it stands, to move it (its customer, its newest estimate, QuickBooks' word, Tile OS's) */
  stand?: { cid: string; newest: { id: string; status?: string }; qb: StandCat; own?: StandCat }
}
type QView = 'all' | EstCat
/** Job · Customer (the builder it's under) · No. · Date · Status · Amount — (Dec 25, 14:11, Jacob: "everything needs to
 *  be straight. There's no in and out") each in its own straight column; a screen under 1280 wide, without the customer (the
 *  job keeps one line). (Dec 26, 22:20: "you see the spacing in between? Just want to make sure it's supposed to be that
 *  way") the room left over is shared by every column, not piled up after the job and the customer */
const QL_GRID = 'md:grid md:grid-cols-[minmax(0,2.2fr)_minmax(6.5rem,1fr)_minmax(8.5rem,1.1fr)_minmax(8.25rem,1.1fr)_minmax(5.5rem,0.8fr)] md:items-center md:gap-x-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_minmax(6.5rem,0.9fr)_minmax(8.5rem,1.1fr)_minmax(8.25rem,1.1fr)_minmax(5.5rem,0.8fr)]'
const QL_SORT: SortCol[] = [{ k: 'name', label: 'Job' }, { k: 'of', label: 'Customer' }, { k: 'no', label: 'No.' }, { k: 'day', label: 'Date', kind: 'date' }, { k: 'status', label: 'Status' }, { k: 'amount', label: 'Amount', kind: 'num' }]
const PRICING_C: EstCat[] = ['request', 'estimating', 'revision']

/** (Dec 26, Jacob: "the estimates page is very slow") only what the page shows from is watched: a window opening over it
 *  doesn't draw the whole list again */
const QbEstimatesPage = React.memo(function QbEstimatesPage({ qb }: { qb: QbList }) {
  const s = useStore(useShallow((x) => ({ estimates: x.estimates, jobs: x.jobs, pricing: x.pricing, team: x.team, rules: x.rules, qbStand: x.qbStand, role: x.role, route: x.route, open: x.open })))
  const winRate = useWinRate()
  const winRateLabel = winRate != null ? `Win rate · ${winRate}%` : 'Win rate'
  const q0 = s.route.q?.status as string | undefined
  const [view, setView] = React.useState<QView>(q0 && q0 in CAT ? (q0 as EstCat) : 'all')
  const [client, setClient] = React.useState('all')
  const [q, setQ] = React.useState('')
  /* the page of the list (how many, picked at its foot) */
  const [at, setAt] = React.useState(0)
  const [size, setSize] = usePageSize()
  const sorter = useSort('estimates-qb')
  const me = meOf(s.role)
  /* QuickBooks' estimates with their customers (the builder a job is under) and its invoices (a job invoiced after its
     estimate was won) — the same read as Reports' win rate; until that's in, the estimates alone */
  const { sales } = useSales()
  React.useEffect(() => { void loadSales().then(() => { const sa = useSales.getState().sales; if (!sa || Date.now() - sa.at > 10 * 60e3) void readSales() }) }, [])
  const lines = React.useMemo(() => {
    const pool: QbEst[] = qb.list.length ? qb.list : (sales?.estimates || []).map((x) => ({ ...x, lines: [] }))
    const qbIds = new Set(pool.map((x) => x.id))
    const forJob = new Map<string, QbEst[]>()
    const qbFor = (j: Job) => { let m = forJob.get(j.id); if (!m) { m = pool.filter((x) => surelyFor(j, x)); forJob.set(j.id, m) } return m }
    /* the day its current version started (a request, a revision) — not known for one brought in from Asana */
    const begun = (e: Estimate) => (e.log.some((x) => /^Brought in/i.test(x.text)) ? '' : isoFromLabel(curRev(e)?.date) || '')
    /* QuickBooks already has it: an estimate for its job, made on or after the day it started */
    const covered = (e: Estimate) => { const j = s.jobs[e.jobId]; const m = j ? qbFor(j) : []; if (!m.length) return false; const b = begun(e); return !b || m.some((x) => x.date >= b) }
    const sentDay = (e: Estimate) => isoFromLabel([...e.revs].reverse().find((r) => r.sentOn)?.sentOn) || ''
    const ours = s.estimates.filter((e) => s.jobs[e.jobId]).filter((e) => {
      const c = catOf(e)
      /* in QuickBooks already: its line there says it */
      if (e.qb?.id && qbIds.has(e.qb.id)) return false
      if (PRICING_C.includes(c)) return !covered(e)
      /* out: only while QuickBooks doesn't have it — put in since it was last read, sent today on its way, or refused */
      if (e.qb?.id) return !qbIds.has(e.qb.id)
      if (e.qb?.error) return true
      return sentDay(e) === TODAY && !covered(e)
    })
    const out: QLine[] = ours.map((e) => {
      const j = s.jobs[e.jobId]
      const c = catOf(e)
      const pricing = PRICING_C.includes(c)
      const bad = !pricing && !!e.qb?.error && !e.qb?.id
      const due = e.due ? isoFromLabel(e.due.replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\s+/i, '')) || '' : ''
      const sd = sentDay(e)
      return {
        key: 't' + e.id, cat: c, name: j.name, of: CUSTOMERS[j.clientId]?.name || j.client, no: '',
        day: pricing ? due : sd, dayText: pricing ? (due ? `Due ${qbDay(due)}` : e.due ? `Due ${e.due}` : '') : qbDay(sd), late: pricing && !!due && due <= TODAY,
        amount: insideOf(e) ? revTotal(curRev(e)) : estAmount(e),
        status: bad ? 'Not in QuickBooks' : pricing ? CAT[c].label : c === 'sent' ? 'Pending' : CAT[c].label,
        bad, who: pricing ? turnOn(useStore.getState(), e) : undefined, top: pricing, ours: e,
      }
    })
    /* (Dec 25, 13:42, Jacob's screen: "1001 1st Avenue" three times, "100 Airport road" twice) one line per job — its
       estimates in QuickBooks (revisions, options) are one bid, the same as the win rate: won (approved in QuickBooks,
       or the job invoiced after it), lost (turned down), or waiting — no answer for six months: not chased */
    /* where each stands: from the estimates themselves, the freshest read */
    const src: Sales = sales ? { ...sales, ...(qb.list.length ? { estimates: qb.list } : {}) } : { since: '', invoices: [], payments: [], estimates: pool, customers: [], at: 0 }
    const yearAgo = addDays(TODAY, -365)
    const waitFrom = addDays(TODAY, -WAIT_DAYS)
    bidsOf(s, src, { qbOnly: true }).forEach((b) => {
      if (!b.docs.length) return
      const newest = b.docs[0]
      /* (Dec 25) moved here (a revision asked for, a yes on the phone): it stands there until QuickBooks has news */
      const own = b.own
      const stale = !own && b.standing === 'open' && b.last < waitFrom
      const cat: EstCat = own ? (own === 'sent' ? 'sent' : own) : b.standing === 'won' ? 'approved' : b.standing === 'lost' || stale ? 'lost' : 'sent'
      const nq = qbCat(newest)
      out.push({
        key: 'q' + b.key.replace(/^q/, ''), cat, name: b.job, of: b.builder !== b.job ? b.builder : '',
        no: b.docs.length > 1 ? `${b.docs.length} estimates` : newest.doc ? `#${newest.doc}` : '',
        old: b.last < yearAgo, day: b.last, dayText: qbDay(b.last), amount: b.amount, rank: Number(newest.doc) || 0,
        status: own === 'revision' ? 'Revision needed' : cat === 'approved' ? 'Approved' : cat === 'lost' ? (stale ? 'No answer' : 'Lost') : 'Pending', bid: b,
        /* only one still pending can be moved, and only to Revision needed: the rest is QuickBooks' to say */
        ...(b.standing === 'open' && nq === 'sent' ? { stand: { cid: b.key.replace(/^q/, ''), newest, qb: 'sent' as StandCat, own } } : {}),
      })
    })
    /* (Dec 26, Jacob: "Blue River… I don't see 49. I'm not sure why") a job in QuickBooks with no estimate on it: not on
       the list, but found when its name or its builder is looked for — so it's never just missing */
    if (sales) {
      const pl = placesOf(sales)
      const has = new Set(pool.map((x) => x.customerId))
      sales.customers.forEach((c) => {
        if (!c.parentId || has.has(c.id) || pl.hasJobs(c.id) || /\(deleted\)/i.test(c.name)) return
        const of = pl.builder(c.id, c.name)
        out.push({ key: 'n' + c.id, cat: 'sent', name: c.name, of: of !== c.name ? of : '', no: '', day: '', dayText: '', amount: 0, status: 'No estimate', none: c.id })
      })
    }
    /* the requests still being priced on top (the soonest due first), then the newest first */
    return out.sort((a, b) => (a.top === b.top ? 0 : a.top ? -1 : 1) || (a.top ? (a.day || '9999').localeCompare(b.day || '9999') : b.day.localeCompare(a.day) || (b.rank || 0) - (a.rank || 0) || a.name.localeCompare(b.name)))
  }, [qb.list, sales, s.estimates, s.jobs, s.pricing, s.team, s.rules, s.qbStand])
  const counted = React.useMemo(() => lines.filter((l) => !l.old && !l.none), [lines])
  const n = (c: EstCat) => counted.filter((l) => l.cat === c).length
  const pick = (v: QView) => () => { setView(view === v ? 'all' : v); setAt(0) }
  /* looking for something: everything counts — lost, older than a year, a job with no estimate (each says so) */
  const looking = client !== 'all' || !!q.trim()
  const customers = Array.from(new Set(lines.map((l) => l.of).filter(Boolean))).sort((a, b) => a.localeCompare(b)).map((x) => ({ key: x, label: x }))
  const shown = sortRows(
    lines.filter((l) => (view === 'all' ? looking || (l.cat !== 'lost' && !l.old && !l.none) : l.cat === view && !l.none && (looking || !l.old)) && (client === 'all' || l.of === client) && (!q.trim() || `${l.name} ${l.of} ${l.no} ${(l.bid?.docs || []).map((d) => `#${d.doc || ''}`).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()))),
    sorter.sort,
    { name: (l) => l.name, of: (l) => l.of, no: (l) => Number(l.no.replace(/\D/g, '')) || undefined, day: (l) => l.day || undefined, status: (l) => l.status, amount: (l) => l.amount || undefined },
  )
  const pages = Math.max(0, Math.ceil(shown.length / size) - 1)
  const on = Math.min(at, pages)
  /* a job: one estimate opens on itself; more than one, on the list of them (each by itself) */
  const open = React.useCallback((l: QLine) => {
    const s = useStore.getState()
    if (l.none) { s.open({ t: 'qbnone', id: l.none, name: l.name, of: l.of }); return }
    if (l.bid) { const b = l.bid; const first = (b.standing === 'won' && b.docs.find((d) => qbCat(d) === 'approved')) || b.docs[0]; s.open({ t: 'qbest', id: first.id, ids: b.docs.map((d) => d.id), all: b.docs.length > 1 }) }
    else if (l.ours) s.open({ t: 'estimate', id: l.ours.id })
  }, [])
  return (
    <Page
      title="Estimates"
      actions={<>
        <Button variant="primary" icon={<Plus />} onClick={() => s.open({ t: 'newreq', est: true })} data-new-estimate>New estimate</Button>
        <PageMore label="More for estimates" items={[roleDef(s.role).nav.includes('money') && { label: winRateLabel, hint: 'Quoted and won, by builder', icon: <Percent className="h-4 w-4" />, onSelect: () => s.open({ t: 'winrate' }), mark: 'data-win-rate-open' }, { label: 'Read QuickBooks again', hint: 'It reads by itself every few minutes', icon: <RefreshCw className="h-4 w-4" />, onSelect: qb.refresh, mark: 'data-qb-est-refresh' }]} />
      </>}
      top={
        <Bubbles
          arrows
          row
          soft
          items={[
            /* (Dec 25, Jacob: "We lost this, so why should it be here?") lost ones are only under Lost */
            { key: 'all', label: 'Active', count: counted.filter((l) => l.cat !== 'lost').length, icon: <Layers />, color: 'indigo', on: view === 'all', onClick: () => { setView('all'); setAt(0) } },
            { key: 'request', label: CAT.request.label, count: n('request'), icon: CAT.request.icon, color: EST_COLOR.request, on: view === 'request', onClick: pick('request'), gapBefore: true },
            { key: 'estimating', label: CAT.estimating.label, count: n('estimating'), icon: CAT.estimating.icon, color: EST_COLOR.estimating, on: view === 'estimating', onClick: pick('estimating') },
            { key: 'sent', label: CAT.sent.label, count: n('sent'), icon: CAT.sent.icon, color: EST_COLOR.sent, on: view === 'sent', onClick: pick('sent') },
            { key: 'revision', label: CAT.revision.label, count: n('revision'), icon: CAT.revision.icon, color: EST_COLOR.revision, on: view === 'revision', onClick: pick('revision') },
            { key: 'approved', label: CAT.approved.label, count: n('approved'), icon: CAT.approved.icon, color: EST_COLOR.approved, on: view === 'approved', onClick: pick('approved'), gapBefore: true },
            { key: 'lost', label: CAT.lost.label, count: n('lost'), icon: CAT.lost.icon, color: EST_COLOR.lost, on: view === 'lost', onClick: pick('lost'), plainBefore: true },
          ]}
        />
      }
      toolbar={
        <>
          <Filter icon={<Building2 />} label="Customer" value={client} options={customers} onChange={(v) => { setClient(v); setAt(0) }} width={300} />
          <ClearFilters show={client !== 'all' || !!q} onClear={() => { setClient('all'); setQ(''); setAt(0) }} />
        </>
      }
      find={{ value: q, onChange: (v) => { setQ(v); setAt(0) }, placeholder: 'Search estimates' }}
      sort={<SortMenu sort={sorter.sort} set={sorter.set} cols={QL_SORT} />}
    >
      <div data-qb-list data-paged>
        {shown.length > 0 && (
          <div className={cn(HEAD_ROW, 'px-5', QL_GRID, STICKY_HEAD, 'max-md:hidden')} data-list-head>
            <span><SortHead k="name" sort={sorter.sort} onSort={sorter.toggle}>Job</SortHead></span>
            <span className="max-xl:hidden"><SortHead k="of" sort={sorter.sort} onSort={sorter.toggle}>Customer</SortHead></span>
            <span><SortHead k="no" sort={sorter.sort} onSort={sorter.toggle} kind="num">No.</SortHead></span>
            <span><SortHead k="day" sort={sorter.sort} onSort={sorter.toggle} kind="date">Date</SortHead></span>
            <span><SortHead k="status" sort={sorter.sort} onSort={sorter.toggle}>Status</SortHead></span>
            <span className="text-right"><SortHead k="amount" sort={sorter.sort} onSort={sorter.toggle} right kind="num">Amount</SortHead></span>
          </div>
        )}
        {qb.state === 'loading' && !qb.list.length && <div className="border-b border-line-2 px-5 py-3 text-[0.875rem] text-muted max-md:px-4" data-qb-reading>Reading QuickBooks</div>}
        {shown.slice(on * size, (on + 1) * size).map((l) => <QLineRow key={l.key} l={l} me={me} onOpen={open} />)}
        <Pager at={on} total={shown.length} onAt={setAt} size={size} onSize={setSize} />
        {!shown.length && qb.state === 'ok' && (lines.length
          ? <EmptyState title="No estimates here" sub="Try another filter." />
          : <EmptyState icon={<FileText />} title="No estimates in QuickBooks yet" sub="Estimates from the last 12 months show here by themselves." />)}
      </div>
    </Page>
  )
})

/** one estimate: its box's little icon, the job, whose, its number, its day, where it stands, what it comes to. A
 *  phone: the job and the amount, then whose · its number · its day, and where it stands */
/** a line's tag: the same word and color as in the estimate and on the project */
const tagOfLine = (l: QLine): TagCat => (l.none || l.status === 'No answer' ? 'quiet' : l.bad ? 'bad' : l.cat)
const QLineRow = React.memo(function QLineRow({ l, me, onOpen }: { l: QLine; me: PersonKey; onOpen: (l: QLine) => void }) {
  /* whose turn it is: inside. On the list every line reads the same */
  const money = l.amount ? fmtMoney(l.amount) : ''
  const word = <span className="inline-flex" data-ql-status><EstTag cat={tagOfLine(l)} word={l.status} /></span>
  const no = l.no || '–'
  /* (Dec 26, 18:23, Jacob: "an address that has two estimates… what happens if you change it? Which one's gonna
     update?") the list only says where the job stands: it's changed inside, on the estimate itself */
  const status = word
  return (
    <div role="button" tabIndex={0} onClick={(ev) => { if (!(ev.target as HTMLElement).closest('[data-stand-cell]')) onOpen(l) }} onKeyDown={(ev) => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) onOpen(l) }} className={cn(ROW_H, 'block w-full cursor-pointer border-t border-line-2 px-5 py-2 text-left transition-colors row-hover first:border-t-0 focus-visible:outline-none max-md:px-4 max-md:py-3', QL_GRID)} data-ql={l.key} data-ql-cat={l.cat} data-ql-from={l.bid ? 'qb' : 'tileos'} title={l.who?.length ? `${CAT[l.cat].label} · ${namesOf(l.who, me)}` : undefined}>
      <span className="flex min-w-0 items-center gap-2.5 max-md:hidden"><span className="min-w-0 break-words text-[0.9375rem] font-medium leading-5 text-ink" data-ql-name>{l.name}</span></span>
      <span className="min-w-0 break-words text-[0.875rem] leading-5 text-ink-2 max-xl:hidden" data-ql-of>{l.of}</span>
      <span className="text-[0.875rem] tnum text-muted max-md:hidden" data-ql-no>{no}</span>
      <span className={cn('whitespace-nowrap text-[0.875rem] max-md:hidden', l.late ? 'font-medium text-warn-700' : 'text-muted')} data-ql-day>{l.dayText}</span>
      <span className="flex min-w-0 items-center gap-2 text-[0.875rem] max-md:hidden">{status}</span>
      <span className="text-right text-[0.9375rem] font-medium tnum text-ink max-md:hidden" data-ql-amount>{money}</span>
      <span className="hidden min-w-0 max-md:block">
        <span className="flex min-w-0 items-start gap-2.5"><span className="min-w-0 flex-1 break-words text-[0.9375rem] font-medium leading-[1.375rem] text-ink">{l.name}</span><span className="shrink-0 text-[0.9375rem] font-medium leading-[1.375rem] tnum text-ink">{money}</span></span>
        <span className="mt-0.5 flex min-w-0 items-center gap-2 text-[0.8125rem] leading-[1.125rem]"><span className="min-w-0 flex-1 break-words text-muted">{[l.of, l.no, l.dayText].filter(Boolean).join(' · ')}</span><span className="shrink-0">{status}</span></span>
      </span>
    </div>
  )
})

function OwnEstimatesPage({ qb }: { qb: QbList }) {
  const s = useStore()
  /* (Dec 24) the win rate, in the page's ··· — its number in its words */
  const winRate = useWinRate()
  const winRateLabel = winRate != null ? `Win rate · ${winRate}%` : 'Win rate'
  const q0 = s.route.q?.status as string | undefined
  const [view, setView] = React.useState<EstView>((q0 as EstView) || 'open')
  const [client, setClient] = React.useState('all')
  const [who, setWho] = React.useState('all')
  const [q, setQ] = React.useState('')
  const list = s.estimates.filter((e) => s.jobs[e.jobId])
  const turn = (e: Estimate) => turnOn(s, e)
  const match = (e: Estimate) => {
    const j = s.jobs[e.jobId]
    return (client === 'all' || j.clientId === client) && (who === 'all' || turn(e).includes(who as PersonKey)) && (!q || `${e.id} ${j.name} ${j.client}`.toLowerCase().includes(q.toLowerCase()))
  }
  const of = (c: EstCat) => list.filter((e) => catOf(e) === c)
  const open = list.filter((e) => OPEN_C.includes(catOf(e)) && match(e))
  const shown = view === 'open' ? open : list.filter((e) => catOf(e) === view && match(e)).sort((a, b) => b.id.localeCompare(a.id))
  const lostOld = view === 'lost' ? s.lost.filter((l) => !shown.some((e) => s.jobs[e.jobId]?.name === l.name) && (!q || l.name.toLowerCase().includes(q.toLowerCase()))) : []
  const pipeline = of('sent').reduce((n, e) => n + estAmount(e), 0)
  const clients = Array.from(new Set(list.map((e) => s.jobs[e.jobId].clientId))).map((id) => ({ key: id, label: CUSTOMERS[id]?.name || s.jobs[list.find((e) => s.jobs[e.jobId].clientId === id)!.jobId].client }))
  const pick = (v: EstView) => () => setView(view === v ? 'open' : v)
  const me = meOf(s.role)
  /* sorted by a column (tap its name; a phone: Sort) — inside each group */
  const sorter = useSort('estimates')
  const sortBy = (rows: Estimate[]) => sortRows(rows, sorter.sort, { name: (e) => s.jobs[e.jobId]?.name, who: (e) => namesOf(turnOn(s, e), me), date: dateKeyOf, amount: (e) => (insideOf(e) ? revTotal(curRev(e)) : estAmount(e)) || undefined })
  const mine = of('estimating').concat(of('revision')).filter((e) => turnOn(s, e).includes(me)).length
  return (
    <Page
      title="Estimates"
      /* (Dec 14, Jacob: "I don't see an option to start an estimate") the same window as New project — priced first */
      actions={<>
        {/* (Dec 15) how often we win: quoted and won, by builder, what's waiting — QuickBooks' last 12 months (whoever sees
            the money) */}
        <Button variant="primary" icon={<Plus />} onClick={() => s.open({ t: 'newreq', est: true })} data-new-estimate>New estimate</Button>
        {/* (Dec 24) the win rate: in Reports, and one tap away here */}
        <PageMore label="More for estimates" items={[roleDef(s.role).nav.includes('money') && { label: winRateLabel, hint: 'Quoted and won, by builder', icon: <Percent className="h-4 w-4" />, onSelect: () => s.open({ t: 'winrate' }), mark: 'data-win-rate-open' }]} />
      </>}
      top={
        /* the same as Projects: All open first, picked when the page opens — then each step, then how they ended */
        <Bubbles
          arrows
          row
          soft
          items={[
            { key: 'open', label: 'All open', count: list.filter((e) => OPEN_C.includes(catOf(e))).length, icon: <Layers />, color: 'indigo', on: view === 'open', onClick: () => setView('open') },
            { key: 'request', label: CAT.request.label, count: of('request').length, icon: CAT.request.icon, color: 'violet', on: view === 'request', onClick: pick('request'), gapBefore: true },
            { key: 'estimating', label: CAT.estimating.label, count: of('estimating').length, icon: CAT.estimating.icon, color: 'blue', on: view === 'estimating', onClick: pick('estimating') },
            { key: 'sent', label: CAT.sent.label, count: of('sent').length, icon: CAT.sent.icon, color: 'cyan', on: view === 'sent', onClick: pick('sent') },
            { key: 'revision', label: CAT.revision.label, count: of('revision').length, icon: CAT.revision.icon, color: 'amber', on: view === 'revision', onClick: pick('revision') },
            { key: 'approved', label: CAT.approved.label, count: of('approved').length, icon: CAT.approved.icon, color: 'green', on: view === 'approved', onClick: pick('approved'), gapBefore: true },
            { key: 'lost', label: CAT.lost.label, count: of('lost').length + s.lost.length, icon: CAT.lost.icon, color: 'slate', on: view === 'lost', onClick: pick('lost'), plainBefore: true },
          ]}
        />
      }
      toolbar={
        <>
          {/* the bubble on top says which ones these are — All open takes you back */}
          <Filter icon={<Building2 />} label="Client" value={client} options={clients} onChange={setClient} width={280} />
          <Filter icon={<UserRound />} label="Who" value={who} options={(insidePeople(s).length ? insidePeople(s) : EST_PEOPLE).map((p) => ({ key: p, label: PEOPLE[p]?.name || p, hint: PEOPLE[p]?.roleLabel }))} onChange={setWho} />
          <ClearFilters show={client !== 'all' || who !== 'all' || !!q} onClear={() => { setClient('all'); setWho('all'); setQ('') }} />
        </>
      }
      /* on a phone the search on top finds an estimate — the filters and Sort fit on one line (the same as Projects) */
      find={{ value: q, onChange: setQ, placeholder: 'Search estimates' }}
      sort={<SortMenu sort={sorter.sort} set={sorter.set} cols={EST_SORT} />}
    >
      {/* (Dec 8) a wide screen: the name, whose turn, the date and the amount spread evenly over the line — the name on
          the left edge, the amount on the right one, no big empty gap anywhere */}
      <div style={{ '--list': 'minmax(0,1.6fr) minmax(0,1fr) 6.5rem', '--list-lg': 'minmax(0,1.5fr) minmax(0,1fr) minmax(0,0.8fr) minmax(0,0.6fr)' } as React.CSSProperties} data-even-list>
        {/* (Dec 25) QuickBooks is connected but didn't answer: said, with why — so nobody wonders where its estimates went */}
        {qb.state === 'error' && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line-2 bg-[#fdf5f4] px-5 py-3 text-[0.875rem] max-md:px-4" data-qb-trouble={qb.why || ''}>
            <span className="min-w-0 flex-1 text-ink-2"><b className="font-semibold text-bad-600">QuickBooks didn’t answer.</b> {qbWords({ why: qb.why || 'error', detail: qb.detail })}. These are Tile OS’s own estimates.</span>
            <Button size="sm" onClick={qb.refresh} data-qb-try>Try again</Button>
          </div>
        )}
        {(shown.length > 0 || lostOld.length > 0) && <EstHead sort={sorter.sort} onSort={sorter.toggle} />}
        {view === 'open' &&
          (['request', 'estimating', 'sent', 'revision'] as EstCat[]).map((k) => {
            const rows = sortBy(open.filter((e) => catOf(e) === k).sort((a, b) => STEP_RANK(a) - STEP_RANK(b)))
            if (!rows.length) return null
            return (
              <section key={k} data-est-group={k}>
                <StatusBand color={EST_COLOR[k]} icon={CAT[k].icon} label={CAT[k].label} count={rows.length} attrs={{ 'data-group-tone': CAT[k].tone, 'data-group-head': k }} />
                {rows.map((e) => <EstRow key={e.id} e={e} />)}
              </section>
            )
          })}
        {view !== 'open' && sortBy(shown).map((e) => <EstRow key={e.id} e={e} />)}
        {lostOld.map((l) => (
          <div key={l.name} title={l.reason} data-subrow className={cn(ROW_H, 'border-t border-line-2 py-1.5 pl-5 pr-5 opacity-70 max-md:px-4', EST_COLS)}>
            <div className="min-w-0 truncate text-[0.90625rem] font-medium text-ink">{l.name}</div>
            <div className="min-w-0 truncate text-[0.8125rem] text-muted max-md:mt-0.5">{l.reason}</div>
            <div className="text-[0.8125rem] text-muted max-lg:hidden">Lost {l.date}</div>
            <div className="text-right text-faint max-md:hidden"></div>
          </div>
        ))}
        {!shown.length && !lostOld.length && (list.length
          ? <EmptyState title="No estimates here" sub="Try another filter." />
          : <EmptyState icon={<FileText />} title="No estimates yet" sub="Upload the plans. It goes straight to whoever does the takeoff, and the estimate is built from there." action={<Button variant="primary" icon={<Plus />} onClick={() => s.open({ t: 'newreq', est: true })}>New estimate</Button>} />)}
      </div>
    </Page>
  )
}

/* One line per estimate, four things, no lines between them: Estimate · Whose turn · Date · Amount. No status column
   and no "next" — the group it's under says where it is, and whose turn it is says who moves it (what they do is
   inside, and when you point at the row). On a phone: the name and the amount, then whose turn and the date. */
/** Estimate · Whose turn · Date · Amount — the four share the width evenly (on a smaller screen, without the date) */
const EST_COLS = 'grid items-center gap-x-6 max-md:block'
/** on a wide screen: Estimate · Whose turn · Date · Amount, each with its room and the rest shared evenly */
function EstHead({ sort, onSort }: { sort: Sort; onSort: (k: string) => void }) {
  return (
    <div className={cn(HEAD_ROW, 'px-5', EST_COLS, STICKY_HEAD, 'max-md:hidden')} data-list-head data-subrow>
      <span><SortHead k="name" sort={sort} onSort={onSort}>Estimate</SortHead></span>
      {/* the same word as Today: who does the next thing on it */}
      <span><SortHead k="who" sort={sort} onSort={onSort}>Who</SortHead></span>
      <span className="max-lg:hidden"><SortHead k="date" sort={sort} onSort={onSort} kind="date">Date</SortHead></span>
      <span className="text-right"><SortHead k="amount" sort={sort} onSort={onSort} right kind="num">Amount</SortHead></span>
    </div>
  )
}


function EstRow({ e }: { e: Estimate }) {
  const s = useStore()
  const j = s.jobs[e.jobId]
  const b = bucketOf(e)
  /* inside the company the number that matters is the one being checked */
  const amt = insideOf(e) ? revTotal(curRev(e)) : estAmount(e)
  const nx = nextOf(s, e)
  const c = catOf(e)
  const turns = turnOn(s, e)
  const turn = turns[0]
  const me = meOf(s.role)
  /* (Dec 25) out, but QuickBooks didn't take it: the line says so, in red */
  const qbBad = !!e.qb?.error && !e.qb?.id && QB_C.includes(c)
  const date = qbBad ? 'Not in QuickBooks' : whenOf(e)
  const late = !qbBad && /Today|late/.test(date)
  /* whose turn, by name — two people on a step: both */
  const who = turn ? (
    <span className="flex min-w-0 items-center gap-2" data-turn={turns.join(',')}>
      <span className="flex shrink-0 -space-x-1.5">{turns.slice(0, 2).map((p) => <Avatar key={p} who={p} size={20} ring={turns.length > 1} />)}</span>
      <span className={cn('min-w-0 break-words text-[0.8125rem] leading-tight', turns.includes(me) ? 'font-medium text-ink' : 'text-ink-2')}>{namesOf(turns, me)}</span>
    </span>
  ) : <span className="text-[0.8125rem] text-faint"></span>
  const money = <span className={cn('text-[0.8125rem] tnum', amt ? 'font-medium text-ink' : 'text-faint')}>{amt ? fmtMoney(amt) : ''}</span>
  return (
    <div
      role="button"
      tabIndex={0}
      data-est={e.id}
      data-subrow
      title={`${nx.text} · ${j.client}`}
      onClick={() => s.open({ t: 'estimate', id: e.id })}
      onKeyDown={(ev) => { if (ev.key === 'Enter') s.open({ t: 'estimate', id: e.id }) }}
      className={cn(ROW_H, 'cursor-pointer border-t border-line-2 py-1.5 pl-5 pr-5 transition-colors row-hover focus-visible:outline-none max-md:px-4 max-md:py-2.5', EST_COLS, c === 'lost' && 'opacity-70')}
    >
      <span className="min-w-0 break-words text-[0.9375rem] text-ink max-md:hidden">{j.name}</span>
      <span className="min-w-0 max-md:hidden">{who}</span>
      <span className={cn('truncate text-[0.8125rem] max-lg:hidden', qbBad ? 'font-medium text-bad-600' : late ? 'font-medium text-warn-700' : 'text-muted')} data-est-date data-qb-bad={qbBad || undefined}>{date}</span>
      <span className="text-right max-md:hidden">{money}</span>
      {/* a phone: two short lines */}
      <div className="hidden min-w-0 max-md:block">
        <div className="flex min-w-0 items-start gap-3"><span className="min-w-0 flex-1 break-words text-[0.9375rem] text-ink">{j.name}</span><span className="shrink-0">{amt ? money : null}</span></div>
        <div className="mt-1 flex min-w-0 items-center gap-2">{turn && <span className="min-w-0">{who}</span>}<span className={cn('ml-auto shrink-0 text-[0.75rem]', qbBad ? 'font-medium text-bad-600' : late ? 'font-medium text-warn-700' : 'text-muted')}>{date}</span></div>
      </div>
    </div>
  )
}

/* ================= one estimate ================= */
/* the estimate's documents, the client's copy, every revision, who does what and what happened open in the window
 * itself, with "Back to the estimate" on top — never a window on a window */
type EstPanel = null | { t: 'doc'; doc: string } | { t: 'paper'; prices?: boolean } | { t: 'revs' } | { t: 'log' } | { t: 'same' }
const GREEN = '#2c4a3e'
const GRAY = '#eeece7'
/** scope · qty · unit · rate · amount · (remove) — the same columns on the green bands, the rooms and every line */
const SHEET_GRID = 'grid grid-cols-[minmax(0,1fr)_5.25rem_2.75rem_6.25rem_6.75rem_2.25rem] items-center'

/** the estimate's documents — plans, spec book, finish schedule — in one slim line over the estimate: each one here
 *  (tap it and it opens right in the window) or missing (tap it and add the file). The client is in the header; who
 *  does each step is set once, in Settings → Who does what. */
function EstDocs({ e, onDoc }: { e: Estimate; onDoc: (doc: string) => void }) {
  const s = useStore()
  const docs = s.pricing[e.jobId]?.docs || []
  const add = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState<string | null>(null)
  const target = React.useRef('')
  const upload = async (doc: string, fl: File[]) => {
    if (!fl.length || !doc) return
    setBusy(doc)
    await docUploaded(e.jobId, doc, fl)
    setBusy(null)
    onDoc(doc)
  }
  if (!docs.length) return null
  const chip = 'inline-flex h-8 max-w-full items-center gap-1.5 rounded-[0.5625rem] border px-2.5 text-[0.8125rem] font-semibold transition'
  return (
    <div className="mb-3 flex flex-wrap items-center gap-1.5" data-est-docs aria-label="Documents">
      <input ref={add} type="file" accept=".pdf,image/*" className="hidden" aria-label="Upload a document" onChange={(x) => { const f = Array.from(x.target.files || []); x.target.value = ''; void upload(target.current, f) }} />
      {docs.map((d) =>
        d.status === 'missing' ? (
          <button key={d.name} data-doc={d.name} onClick={() => { target.current = d.name; add.current?.click() }} title={`${d.name} · missing. Add it.`} className={cn(chip, 'border-dashed border-warn-300 bg-[#fffaf0] text-warn-700 hover:bg-warn-50')}>
            {busy === d.name ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}<span className="truncate">{d.name} · missing</span>
          </button>
        ) : (
          <button key={d.name} data-doc={d.name} onClick={() => onDoc(d.name)} title={`Open the ${d.name.toLowerCase()}${d.note ? ` · ${d.note}` : ''}`} className={cn(chip, 'border-line bg-white text-ink hover:border-[#cfc8bc]')}>
            <FileText className="h-3.5 w-3.5 text-brand-600" /><span className="truncate">{d.name}</span><Check className="h-3.5 w-3.5 text-ok-600" strokeWidth={3} />
          </button>
        ),
      )}
    </div>
  )
}

/** "Revision 2 ▾" — every revision, and all of them side by side */
function RevPick({ e, shown, onPick, onCompare }: { e: Estimate; shown: Estimate['revs'][number]; onPick: (n: number) => void; onCompare: () => void }) {
  const cur = curRev(e)
  return (
    <Menu
      align="start"
      width={330}
      trigger={
        <button aria-label="Pick a revision" className={cn('inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[0.8125rem] font-semibold transition hover:bg-wash', shown === cur ? 'text-ink-2' : 'bg-warn-50 text-warn-700')}>
          Revision {shown.n}{shown === cur ? '' : ' · older'}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </button>
      }
    >
      <MenuLabel>{e.revs.length} revisions</MenuLabel>
      {[...e.revs].reverse().map((r) => (
        <MenuItem key={r.n} checked={shown.n === r.n} hint={`${r.status === 'draft' ? 'Being priced' : r.status === 'approved' ? 'Approved' : r.status === 'sent' ? `Sent ${r.sentOn}` : `Sent ${r.sentOn || r.date} · replaced`} · ${fmtMoney(revTotal(r))}`} onSelect={() => onPick(r.n)}>
          Revision {r.n}{r.what ? ` · ${r.what}` : ''}
        </MenuItem>
      ))}
      <MenuSep />
      <MenuItem icon={<GitCompareArrows className="h-4 w-4" />} onSelect={onCompare}>Every revision, side by side</MenuItem>
    </Menu>
  )
}

export function EstimateModal({ id, desk: atDesk, level }: { id: string; /** straight to the measuring desk */ desk?: boolean; level: number }) {
  const s = useStore()
  const e = s.estimates.find((x) => x.id === id)
  const [revN, setRevN] = React.useState<number | null>(null)
  const [panel, setPanel] = React.useState<EstPanel>(null)
  const paperRef = React.useRef<HTMLDivElement>(null)
  const [noteAt, setNoteAt] = React.useState<string | null>(null)
  const [desk0, setDesk0] = React.useState(!!atDesk)
  const [takeoffBy, setTakeoffBy] = React.useState<PersonKey>(() => { const x = s.estimates.find((y) => y.id === id); return (x && peopleOn(s, x, 'takeoff')[0]) || 'takeoff' })
  if (!e) return null
  const j = s.jobs[e.jobId]
  if (!j) return null
  const cur = curRev(e)
  const shown = e.revs.find((r) => r.n === (revN ?? cur.n)) || cur
  const editable = shown === cur && cur.status === 'draft' && ['request', 'estimating', 'revision'].includes(e.status)
  const itemOf = (l: EstLine) => s.items.find((i) => i.id === l.itemId)
  const sum = (t: string) => shown.lines.filter((l) => (itemOf(l)?.type || 'other') === t).reduce((n, l) => n + l.qty * l.rate, 0)
  const total = revTotal(shown)
  const sent = [...e.revs].reverse().find((r) => r.sentOn)
  const st = e.status
  const b = bucketOf(e)
  /* who's on each step — real people, one or more */
  const on = (k: string) => peopleOn(s, e, k)
  const turns = turnOn(s, e)
  const turn = turns[0] || null
  const inside = insideOf(e)
  const notes = (e.notes || []).filter((n) => n.rev === shown.n)
  const open = openNotes(e)
  /* reading the plans is shown in the preview; the real app doesn't offer it until it's real */
  const ai = REAL.cloud ? undefined : aiDraftFor(e.jobId)
  const canNote = shown === cur && inside
  const me = meOf(s.role)
  /* everyone acts for themselves; the owner can act for anyone */
  const canAct = ownerish(s) || (b === 'request' ? s.role === 'office' : turns.includes(me))
  const back = () => setPanel(null)
  /* (Dec 27) in QuickBooks: it opens the way every estimate there does */
  if (!desk0 && st === 'sent' && e.qb?.id && qbEstimatesCached()?.some((x) => x.id === e.qb!.id)) return <QbEstWindow id={e.qb.id} level={level} />
  /* nothing measured yet: what's here and what's next, not an empty desk */
  if (!desk0 && !e.revs.some((r) => r.lines.length) && ['request', 'takeoff'].includes(b) && ['request', 'estimating'].includes(st)) return <EstAsk e={e} level={level} onDesk={(p) => { if (!p) { s.swap({ t: 'estwrite', est: e.id }); return } setDesk0(true); setPanel(typeof p === 'string' ? { t: p } : { t: 'doc', doc: p.doc }) }} />
  /* (Dec 27) being priced: written in the same window every estimate opens in (features/estwrite). This desk, with its
     review notes and what changed since the last revision, is one tap from there */
  if (!desk0 && ['request', 'estimating', 'revision'].includes(st)) return <EstWriteModal est={e.id} level={level} />

  /* the path: the request, every step inside the company (the company's own too), sent, approved */
  const steps = estSteps(s)
  const order: string[] = ['request', ...steps.map((x) => x.key), 'sent', 'approved']
  const at = b === 'lost' ? order.length - 1 : order.indexOf(b) >= 0 ? order.indexOf(b) : order.indexOf('final')
  const state = (i: number) => (i < at ? 'done' : i === at ? (b === 'lost' ? 'blocked' : 'current') : 'future') as 'done' | 'current' | 'future' | 'blocked'
  /* when each step was done — from the estimate's own log (the last time, if it went round again) */
  const lastLog = (re: RegExp) => [...e.log].reverse().find((l) => re.test(l.text))
  const DONE_RE: Record<string, RegExp> = { takeoff: /Ready for review|^Takeoff done/, review: /^Office review done/, final: /^Final review done/, sent: /^Revision \d+ sent|^Sent/, approved: /^Approved/ }
  steps.filter((x) => x.custom).forEach((x) => { DONE_RE[x.key] = new RegExp('^' + x.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' done') })
  const doneLog = (k: string) => (k === 'request' ? e.log[0] : DONE_RE[k] ? lastLog(DONE_RE[k]) : undefined)
  const doneOn: Record<string, string | undefined> = {
    request: e.log[0]?.date,
    ...Object.fromEntries(steps.map((x) => [x.key, doneLog(x.key)?.date])),
    final: doneLog('final')?.date || sent?.sentOn,
    sent: sent?.sentOn,
    approved: e.approvedOn,
  }
  /* whose each step is — the one who did it (from the estimate's own log), else whoever has that step: their
     initials on the path */
  const person = (w?: string) => (w && w !== 'system' && PEOPLE[w as PersonKey] ? (w as PersonKey) : undefined)
  const has: Record<string, PersonKey | undefined> = { request: person(e.log[0]?.who) || on('follow')[0], ...Object.fromEntries(steps.map((x) => [x.key, on(x.key)[0]])), sent: on('follow')[0], approved: undefined }
  const whoOf = (k: string, done: boolean) => (done && person(doneLog(k)?.who)) || has[k]
  const path = [
    { key: 'request', label: 'Request' },
    ...steps.map((x) => ({ key: x.key, label: x.key === 'takeoff' && cur.n > 1 && inside ? `Takeoff · Rev ${cur.n}` : x.label })),
    { key: 'sent', label: 'Sent · follow-up' },
    { key: 'approved', label: b === 'lost' ? 'Lost' : 'Approved' },
  ].map((p, i) => {
    const s0 = state(i)
    const cs: CircleState = s0 === 'done' ? 'done' : s0 === 'current' ? 'now' : s0 === 'blocked' ? 'bad' : 'later'
    const date = s0 === 'done' ? doneOn[p.key] : s0 === 'current' && e.since && p.key !== 'sent' ? `since ${e.since}` : s0 === 'current' && p.key === 'sent' ? sent?.sentOn : st === 'approved' && p.key === 'approved' ? e.approvedOn : undefined
    const sub = s0 === 'done' ? (date ? date.replace(/^Done\s*/, '') : 'Done') : date
    return { key: p.key, label: p.label, state: cs, sub, center: String(i + 1), who: whoOf(p.key, s0 === 'done') }
  })

  /* (Dec 25, 14:30, Jacob: "I don't like the way it looks. The whole top… can we make something nicer here?") the top
     the same way everywhere — a project's, QuickBooks' estimate: its name, then its facts, each with its name over it:
     Customer · Address · Status · With · Due · Amount. No bar across: where it is, one tap on Status opens its steps (who
     did each, and when). Its number is in ··· */
  const statusWord = st === 'request' ? CAT.request.label : inside ? `${st === 'revision' ? 'Revision · ' : ''}${stepLabel(s, b)}` : CAT[catOf(e)].label
  const canPick = inside && !!turn && ['owner', 'pm', 'office'].includes(s.role)
  const withWho = (inside || st === 'request') && turns.length ? (
    <span className="inline-flex min-w-0 items-center gap-1.5"><span className="flex shrink-0 -space-x-1.5">{turns.slice(0, 2).map((p) => <Avatar key={p} who={p} size={20} ring={turns.length > 1} />)}</span><span className="min-w-0 truncate">{namesOf(turns, null, true)}</span></span>
  ) : null
  const header = (
    <div className="border-b border-line pb-4 pt-3" data-est-top>
      {/* (Jacob: "everything needs to be straight") the name and the facts start where the estimate under them starts */}
      <div className={cn('mx-auto w-full max-w-[72rem] px-6 max-sm:px-4 max-sm:pr-14', level ? 'pr-14' : undefined)}>
      <div className="flex min-w-0 items-center gap-2.5">
        <h2 className={cn(WIN_TITLE, 'min-w-0 break-words')}>{j.name}</h2>
        {e.revs.length > 1 && <RevPick e={e} shown={shown} onPick={(n) => { setRevN(n === cur.n ? null : n); setPanel(null) }} onCompare={() => setPanel({ t: 'revs' })} />}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {shown.lines.length > 0 && <Button size="sm" icon={<FileText />} aria-pressed={panel?.t === 'paper'} onClick={() => setPanel(panel?.t === 'paper' ? null : { t: 'paper' })} className="md:h-9 md:rounded-full md:px-3.5"><span className="max-sm:hidden">Scope of work</span></Button>}
          {['owner', 'pm', 'office', 'estimator'].includes(s.role) && (
            <Menu align="end" width={250} trigger={<Button size="sm" aria-label="More for this estimate" icon={<MoreHorizontal />} className="md:h-9 md:w-9 md:rounded-full md:px-0" />}>
              <MenuLabel>Estimate {e.id}</MenuLabel>
              <MenuItem icon={<History className="h-4 w-4" />} onSelect={() => setPanel({ t: 'log' })}>What happened</MenuItem>
              {/* the client said yes before it went through every step here (or while it's being revised): make it a project */}
              {['estimating', 'revision'].includes(st) && ['owner', 'pm', 'office'].includes(s.role) && <MenuItem icon={<Check className="h-4 w-4 text-ok-600" />} hint="It becomes a project. Pick the revision they approved" onSelect={() => s.open({ t: 'award', jobId: e.jobId })}>The client approved it</MenuItem>}
              {st === 'approved' && <MenuItem icon={<Receipt className="h-4 w-4" />} onSelect={() => s.swap({ t: 'job', id: e.jobId, tab: 'money' })}>Billed and paid</MenuItem>}
              {PRICING_STAGES.includes(j.stage) && ['owner', 'pm', 'office'].includes(s.role) && <MenuItem icon={<Building2 className="h-4 w-4" />} hint="Same job, two names? Put it on the project" onSelect={() => setPanel({ t: 'same' })}>It’s for a project we have…</MenuItem>}
              <MenuSep />
              <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => s.open({ t: 'delete', kind: 'estimate', id: e.id })}>Delete estimate</MenuItem>
            </Menu>
          )}
          {/* (Dec 4) its ✕: the last one on the row, the same height as the rest (a phone has its own on top) */}
          {!level && <CloseButton onClick={s.close} className="max-sm:hidden" />}
        </span>
      </div>
      <dl className={EST_FACTS} data-est-facts>
        <div>
          <dt className={FACT_NAME}>Customer</dt>
          <dd className="m-0 min-w-0"><button type="button" onClick={() => s.open({ t: 'customer', id: j.clientId })} className={cn(FACT_VAL, 'whitespace-normal break-words transition-colors hover:text-brand-700')} data-est-client>{j.client}</button></dd>
        </div>
        {!!j.address && !j.address.toLowerCase().startsWith(j.name.toLowerCase()) && (
          <div>
            <dt className={FACT_NAME}>Address</dt>
            <dd className="m-0 min-w-0"><span className={cn(FACT_VAL, 'whitespace-normal break-words')}>{j.address}</span></dd>
          </div>
        )}
        <div>
          <dt className={FACT_NAME}>Status</dt>
          <dd className="m-0 min-w-0">
            <EstPath steps={path} trigger={
              <button type="button" className={cn(FACT_VAL, 'rounded-md transition-colors hover:text-brand-700')} aria-label={`${statusWord} · see every step`} data-est-status={b}>
                <span className="inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center [&_svg]:h-4 [&_svg]:w-4" style={{ color: BC[EST_COLOR[catOf(e)]].solid }} aria-hidden>{CAT[catOf(e)].icon}</span>
                <span data-est-now>{statusWord}</span>
                <ChevronDown className="h-3.5 w-3.5 text-faint" />
              </button>
            } />
          </dd>
        </div>
        {withWho && (
          <div>
            <dt className={FACT_NAME}>With</dt>
            <dd className="m-0 min-w-0">
              {canPick ? (
                <Menu align="start" width={280} trigger={<button type="button" className={cn(FACT_VAL, 'rounded-md transition-colors hover:text-brand-700')} aria-label="Who's on it now · change it" data-est-who={turn}>{withWho}<ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" /></button>}>
                  <MenuLabel>{stepLabel(s, b)} · who does it</MenuLabel>
                  {[me, ...insidePeople(s).filter((p) => p !== me)].map((p) => <MenuItem key={p} icon={<Avatar who={p} size={20} plain />} checked={turns.includes(p)} hint={p === me ? undefined : PEOPLE[p]?.roleLabel} onSelect={() => setEstimatePeople(e.id, b, [p])} data-est-who-option={p}>{p === me ? 'Me' : PEOPLE[p]?.name}</MenuItem>)}
                  {b === 'takeoff' && <><MenuSep /><MenuItem icon={<Ruler className="h-4 w-4" />} hint="Measured already, or nothing to measure" onSelect={() => estHandOff(e.id)} data-est-skip-takeoff>No measuring. On to pricing</MenuItem></>}
                </Menu>
              ) : <span className={FACT_VAL} data-est-who={turn || ''}>{withWho}</span>}
            </dd>
          </div>
        )}
        {st === 'sent' && on('follow').length > 0 && <div><dt className={FACT_NAME}>Follow-up</dt><dd className="m-0 min-w-0"><span className={FACT_VAL}>{namesOf(on('follow'), null, true)} · {e.followUp || 'Thu'}</span></dd></div>}
        {['request', 'estimating', 'revision'].includes(st) && (
          <div>
            <dt className={FACT_NAME}>Due</dt>
            <dd className="m-0 min-w-0"><span className={FACT_VAL}><DueEdit id={e.id} due={e.due} /></span></dd>
          </div>
        )}
        {st === 'sent' && sent && <div><dt className={FACT_NAME}>Sent</dt><dd className="m-0 min-w-0"><span className={FACT_VAL}>{sent.sentOn}</span></dd></div>}
        {st === 'approved' && e.approvedOn && <div><dt className={FACT_NAME}>Approved</dt><dd className="m-0 min-w-0"><span className={FACT_VAL}>{e.approvedOn}</span></dd></div>}
        {shown.lines.length > 0 && <div><dt className={FACT_NAME}>Amount</dt><dd className="m-0 min-w-0"><span className={cn(FACT_VAL, 'gap-1.5')} data-est-amount><b className="font-semibold tnum">{fmtMoney(total)}</b>{shown.status === 'draft' ? <span className="text-muted">draft</span> : null}</span></dd></div>}
      </dl>
      </div>
    </div>
  )

  const waitText = turn ? `With ${namesOf(turns, null, true)}${e.since ? ` · since ${e.since}` : ''}` : ''
  const noteCount = open.length
  const footer = (
    <>
      {st === 'request' && (
        <>
          <span className="text-[0.84375rem] text-muted max-sm:hidden">Takeoff by</span>
          <Menu align="start" width={260} trigger={<Button icon={<Avatar who={takeoffBy} size={18} />}>{PEOPLE[takeoffBy].name}</Button>}>
            <MenuLabel>Who does the takeoff?</MenuLabel>
            {insidePeople(s).map((p) => <MenuItem key={p} icon={<Avatar who={p} size={20} />} checked={takeoffBy === p} hint={PEOPLE[p]?.roleLabel} onSelect={() => setTakeoffBy(p)}>{PEOPLE[p]?.name}</MenuItem>)}
          </Menu>
          {ai && <Button className="ml-auto" icon={<Sparkles />} onClick={() => s.open({ t: 'aiplans', estId: e.id })}>Draft it from the plans</Button>}
          <Button className={cn(!ai && 'ml-auto')} variant="primary" icon={<ArrowRight />} onClick={() => estStartTakeoff(e.id, takeoffBy)}>Start the takeoff</Button>
        </>
      )}
      {inside && !canAct && <span className="inline-flex items-center gap-2 text-[0.84375rem] text-muted">{turn && <Avatar who={turn} size={22} />}{waitText}</span>}
      {b === 'takeoff' && canAct && (
        <>
          <span className="inline-flex min-w-0 items-center gap-2 text-[0.84375rem] text-muted">
            <Avatar who={on('takeoff')[0] || me} size={22} />
            {noteCount ? <span className="font-medium text-warn-700">{plural(noteCount, 'note')} to check off</span> : cur.lines.length ? `${cur.lines.length} lines · ${fmtMoney(revTotal(cur))}` : 'Add the rooms and lines from your items.'}
          </span>
          <Tip label={!cur.lines.length ? 'Add the lines first' : noteCount ? 'Check off every note first' : `Goes to ${namesOf(on(e.backTo || stepAfter(s, 'takeoff') || 'review'), null, true)}`}>
            <span className="ml-auto">
              <Button variant="primary" icon={<Send />} disabled={!cur.lines.length || noteCount > 0} onClick={() => estHandOff(e.id)}>{e.backTo ? `Fixed · back to ${namesOf(on(e.backTo))}` : (stepAfter(s, 'takeoff') || 'review') === 'review' ? 'Ready for review' : `Done · to ${namesOf(on(stepAfter(s, 'takeoff')!))}`}</Button>
            </span>
          </Tip>
        </>
      )}
      {inside && b !== 'takeoff' && canAct && (
        <>
          {canNote && noteAt !== '' && <Button icon={<MessageSquarePlus />} onClick={() => setNoteAt('')} className="text-warn-700">Add a note</Button>}
          <span className="inline-flex min-w-0 items-center gap-2 text-[0.84375rem] text-muted max-md:hidden">{noteCount ? `${plural(noteCount, 'note')} for ${namesOf(on('takeoff'))}` : b === 'final' ? 'Last look before it goes out' : b === 'review' ? 'or on a room' : steps.find((x) => x.key === b)?.what || ''}</span>
          <Tip label={noteCount ? `Goes back to ${namesOf(on('takeoff'), null, true)} with the notes` : 'Add a note to a room first'}>
            <span className="ml-auto"><Button icon={<Undo2 />} disabled={!noteCount} onClick={() => estSendBack(e.id)}>Send back{noteCount ? ` · ${plural(noteCount, 'note')}` : ''}</Button></span>
          </Tip>
          {b !== 'final' ? (
            <Button variant="primary" icon={<Check />} disabled={noteCount > 0} onClick={() => estHandOff(e.id)}>{b === 'review' ? 'Looks good' : 'Done'} · to {namesOf(on(stepAfter(s, b) || 'final'))}</Button>
          ) : (
            <Button variant="primary" icon={<Send />} disabled={noteCount > 0} onClick={() => s.open({ t: 'estsend', id: e.id })}>Preview and send</Button>
          )}
        </>
      )}
      {st === 'sent' && (
        <>
          <Button variant="ghost" icon={<FileText />} onClick={() => s.open({ t: 'estsend', id: e.id, sent: true })}>What they got</Button>
          <span className="ml-auto text-[0.84375rem] text-muted max-md:hidden">{namesOf(on('follow'))} {on('follow').length > 1 ? 'follow' : 'follows'} up {e.followUp || 'Thu'}</span>
          <Menu align="end" width={300} trigger={<Button variant="primary" iconRight={<ChevronDown />} className="max-md:ml-auto">What did the client say?</Button>}>
            <MenuItem icon={<Check className="h-4 w-4 text-ok-600" />} hint="It becomes a project. Scope, deposit, getting ready" onSelect={() => s.open({ t: 'award', jobId: e.jobId })}>Approved</MenuItem>
            <MenuItem icon={<Undo2 className="h-4 w-4 text-warn-600" />} hint="List what they asked for. A new revision" onSelect={() => s.open({ t: 'estchanges', id: e.id })}>They want changes</MenuItem>
            <MenuItem icon={<CalendarDays className="h-4 w-4 text-brand-600" />} hint="Called, emailed, and when to try again" onSelect={() => s.open({ t: 'estfollow', id: e.id })}>Still deciding · log a follow-up</MenuItem>
            <MenuSep />
            <MenuItem icon={<X className="h-4 w-4 text-bad-600" />} hint="Kept for the record, with the reason" onSelect={() => s.open({ t: 'estlost', id: e.id })}>Not going ahead</MenuItem>
          </Menu>
        </>
      )}
      {/* (Dec 25, Jacob: "create the estimate… create the invoice") approved: its deposit invoice, one tap from here
          (QuickBooks gets it when it's sent) — and its project */}
      {st === 'approved' && (() => {
        const dep = s.money.find((m) => m.jobId === e.jobId && m.kind === 'deposit')
        const bills = !['site', 'crew', 'client'].includes(s.role)
        const toMake = !!dep && dep.step === 0 && dep.state !== 'paid' && bills
        const depWords = !dep ? '' : dep.state === 'paid' ? 'Deposit paid' : dep.step >= 1 ? `Deposit invoiced${dep.ref ? ` ${dep.ref}` : ''}, not paid yet` : `Deposit ${fmtMoney(dep.amount || 0)} to invoice`
        return (
          <>
            <span className="min-w-0 text-[0.84375rem] text-muted max-sm:hidden" data-est-deposit>{depWords || `Approved ${e.approvedOn}. Its rooms are in the project’s scope.`}</span>
            <Button className="ml-auto" variant={toMake ? undefined : 'primary'} onClick={() => { s.close(); s.open({ t: 'job', id: e.jobId }) }} data-est-open-project>Open project</Button>
            {toMake && <Button variant="primary" icon={<Receipt />} onClick={() => s.open({ t: 'money', id: dep!.id })} data-est-invoice>Make the deposit invoice</Button>}
            {!!dep && dep.step >= 1 && dep.state !== 'paid' && bills && <Button onClick={() => s.open({ t: 'money', id: dep.id })} data-est-invoice-open>The invoice</Button>}
          </>
        )
      })()}
      {st === 'lost' && <span className="text-[0.84375rem] text-muted">Marked lost and kept here for the record.</span>}
    </>
  )

  const general = notes.filter((n) => !n.area)
  /* on a revision: what changed from the one before — added, changed (with the old numbers) and removed lines */
  const prevRev = shown.n > 1 ? e.revs.find((r) => r.n === shown.n - 1) : undefined
  const diffs = prevRev ? diffRevs(s.items, prevRev, shown) : []
  const diffOf = (l: EstLine) => diffs.find((d) => d.b?.id === l.id && d.kind !== 'same')
  const removedIn = (a: string) => diffs.filter((d) => d.kind === 'removed' && d.area === a)
  const changes = diffs.filter((d) => d.kind !== 'same')
  /* the rooms laid out like the paper: by floor, each room in its band */
  const groups = paperGroups(shown)
  const goneAreas = Array.from(new Set(diffs.filter((d) => d.kind === 'removed' && !groups.some((g) => g.areas.some((a) => a.name === d.area))).map((d) => d.area)))
  /* square feet per room, to check the takeoff at a glance */
  const sfOf = (a: string) => shown.lines.filter((l) => l.area === a && (itemOf(l)?.unit || '').toUpperCase() === 'SF').reduce((n, l) => n + l.qty, 0)

  const room = (a: string, note: string | undefined, ls: EstLine[]) => {
    const gone = removedIn(a)
    const sf = sfOf(a)
    const pinned = notes.filter((n) => n.area === a)
    return (
      <div key={a} data-area={a} className="group/room">
        <div className={cn(SHEET_GRID, 'group/area px-5 py-1.5 max-sm:flex max-sm:gap-2 max-sm:px-3')} style={{ background: GRAY }}>
          <span className="col-span-4 flex min-w-0 items-center gap-2 max-sm:flex-1">
            <span className={cn('truncate text-[0.875rem] font-semibold', !ls.length && gone.length ? 'text-bad-700 line-through' : 'text-ink')}>{a}</span>
            {sf > 0 && <span className="shrink-0 text-[0.78125rem] font-medium tnum text-muted">{sf.toLocaleString('en-US')} SF</span>}
            {note && <span className="min-w-0 truncate text-[0.78125rem] text-muted">| {note}</span>}
            {canNote && <button onClick={() => setNoteAt(a)} aria-label={`Add a note on ${a}`} className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[0.75rem] font-semibold text-warn-700 opacity-80 transition hover:bg-warn-50 hover:opacity-100 sm:opacity-0 sm:group-hover/area:opacity-100"><MessageSquarePlus className="h-3.5 w-3.5" />Note</button>}
          </span>
          <span className="text-right text-[0.875rem] font-semibold tnum text-ink">{fmtMoney(ls.reduce((n, l) => n + l.qty * l.rate, 0))}</span>
          <span className="flex justify-end">{editable && <AreaMenu e={e} area={a} />}</span>
        </div>
        {pinned.map((n) => <NoteRow key={n.id} e={e} n={n} />)}
        {noteAt === a && <AddNote e={e} area={a} onDone={() => setNoteAt(null)} />}
        {ls.map((l) => <LineRow key={l.id} e={e} l={l} editable={editable} diff={diffOf(l)} />)}
        {gone.map((d) => <RemovedRow key={d.key} d={d} />)}
        {!ls.length && !gone.length && <div className="px-5 py-2 text-[0.8125rem] text-muted max-sm:px-3">No tile here yet{editable ? '. Add a surface' : ''}</div>}
        {editable && (
          <div className="flex flex-wrap items-center gap-1.5 px-5 pb-2 pt-1 max-sm:px-3" data-add-row>
            <SurfaceAdd have={companySurfaces(s).filter((x) => ls.some((l) => l.surface === x.label)).map((x) => x.key)} onAdd={(k) => estAddSurface(e.id, a, k)} />
            <ItemPicker label="Item" onPick={(it) => estEditLines(e.id, (L) => [...L, newLine(a, it.id, it.unit === 'LS' ? 1 : 100, it.price)])} />
          </div>
        )}
      </div>
    )
  }

  /* the estimate itself, laid out like the scope of work: green bands, grey rooms, plain lines — the numbers you can change look like numbers */
  const sheet = (
    <div className="overflow-clip rounded-[0.875rem] border border-[#e4ded3] bg-white shadow-card" data-sheet>
      {groups.map((g) => (
        <section key={g.floor}>
          <div className={cn(SHEET_GRID, 'sticky top-0 z-[5] px-5 py-1.5 text-[0.75rem] font-semibold tracking-[0.01em] text-white max-sm:flex max-sm:justify-between max-sm:px-3')} style={{ background: GREEN }}>
            <span className="truncate">{g.floor}</span>
            <span className="text-right max-sm:hidden">Qty</span>
            <span className="pl-2 max-sm:hidden">Unit</span>
            <span className="text-right max-sm:hidden">Rate</span>
            <span className="text-right">Amount</span>
            <span className="max-sm:hidden" />
          </div>
          {g.areas.map((a) => room(a.name, a.note, a.lines))}
        </section>
      ))}
      {goneAreas.map((a) => room(a, undefined, []))}
      {!groups.length && !goneAreas.length && <div className="px-5 py-8 text-center text-[0.875rem] text-muted">No rooms yet. Add the first one below.</div>}
      {shown.lines.length > 0 && (
        <div className="border-t border-[#ebe6dd] px-5 pb-5 pt-3 max-sm:px-3">
          <dl className="ml-auto w-full max-w-[19rem] text-[0.84375rem]">
            {(['labor', 'material', 'other'] as const).map((t) => sum(t) ? (
              <div key={t} className="flex justify-between py-0.5 text-ink-2"><dt>{t === 'other' ? 'Other' : ITEM_TYPE_LABEL[t]}</dt><dd className="tnum">{fmtMoney(sum(t))}</dd></div>
            ) : null)}
          </dl>
          <div className="ml-auto mt-2 flex w-full max-w-[19rem] items-center justify-between rounded-md px-3 py-2 text-[0.9375rem] font-semibold text-white" style={{ background: GREEN }}><span>Total</span><span className="tnum">{fmtMoney(total)}</span></div>
        </div>
      )}
    </div>
  )

  const desk = (
    <div className="min-h-full bg-wash-2" data-desk>
      <div className="mx-auto w-full max-w-[72rem] px-6 pb-8 pt-3 max-sm:px-2 max-sm:pt-2">
        <EstDocs e={e} onDoc={(doc) => setPanel({ t: 'doc', doc })} />
        {/* review notes: how many are checked off, and a note for the whole estimate */}
        {notes.length > 0 && (
          <div className="mb-2 flex flex-wrap items-center justify-end gap-3">
            <span className="inline-flex items-center gap-1.5 text-[0.8125rem] text-ink-2"><StickyNote className="h-4 w-4 text-warn-600" /><b className="font-semibold text-ink">{notes.filter((n) => n.done).length} of {notes.length}</b> notes checked off</span>
          </div>
        )}
        {shown !== cur && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-warn-100 bg-warn-50 px-3.5 py-2.5 text-[0.8125rem] text-warn-800">
            <span>You’re looking at revision {shown.n}{shown.what ? ` · ${shown.what}` : ''}. It’s kept as it was.</span>
            <button onClick={() => setRevN(null)} className="ml-auto font-semibold text-brand-700 hover:underline">Back to revision {cur.n}</button>
          </div>
        )}
        {ai && shown === cur && (st === 'request' || editable) && !shown.lines.some((l) => l.qty > 1) && <AiCard e={e} filled={shown.lines.length > 0} />}
        {prevRev && (
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-line bg-white px-3.5 py-2.5 text-[0.8125rem] text-ink-2">
            <span className="font-semibold text-ink">{changes.length ? `What changed from revision ${prevRev.n}` : `Same lines as revision ${prevRev.n}`}</span>
            {changes.length > 0 && (
              <>
                {(['added', 'changed', 'removed'] as const).map((k) => {
                  const n = changes.filter((d) => d.kind === k).length
                  return n ? <span key={k} className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.75rem] font-semibold', k === 'added' ? 'bg-ok-50 text-ok-700' : k === 'changed' ? 'bg-warn-50 text-warn-700' : 'bg-bad-50 text-bad-700')}>{n} {k}</span> : null
                })}
                <span className={cn('ml-auto font-semibold tnum', revTotal(shown) - revTotal(prevRev) < 0 ? 'text-bad-600' : 'text-ok-700')}>{revTotal(shown) - revTotal(prevRev) < 0 ? '−' : '+'}{fmtMoney(Math.abs(revTotal(shown) - revTotal(prevRev)))}</span>
              </>
            )}
          </div>
        )}
        {(general.length > 0 || (canNote && noteAt === '')) && (
          <div className="mb-3 overflow-hidden rounded-xl border border-line bg-white">
            {general.map((n) => <NoteRow key={n.id} e={e} n={n} />)}
            {noteAt === '' && <AddNote e={e} onDone={() => setNoteAt(null)} />}
          </div>
        )}
        {!shown.lines.length && !editable && <div className="rounded-xl bg-white py-10 text-center text-[0.875rem] text-muted">No lines on this revision.</div>}
        {(shown.lines.length > 0 || (editable && !(ai && st === 'request'))) && sheet}
        {editable && <AreaAdder e={e} />}
      </div>
    </div>
  )

  const body =
    panel?.t === 'doc' ? (
      <DocPanel jobId={e.jobId} doc={panel.doc} onBack={back} back="Back to the estimate" />
    ) : panel?.t === 'paper' ? (
      <div className="min-h-full bg-wash-2" data-panel="paper">
        <PanelBar
          title={panel.prices ? 'The estimate the client gets' : 'Scope of work'}
          sub={panel.prices ? 'with prices, ready to print or save as PDF' : 'what we install, room by room · no prices'}
          onBack={back}
          back="Back to the estimate"
          right={
            <>
              <Segmented value={panel.prices ? 'p' : 's'} onChange={(v) => setPanel({ t: 'paper', prices: v === 'p' })} items={[{ key: 's', label: 'Scope of work' }, { key: 'p', label: 'With prices' }]} className="max-sm:hidden" />
              <Button size="sm" variant="primary" icon={<Printer />} onClick={() => printNode(paperRef.current)}>Print or PDF</Button>
            </>
          }
        />
        {/* phones: the switch under the bar */}
        <div className="px-3 pt-3 sm:hidden"><Segmented value={panel.prices ? 'p' : 's'} onChange={(v) => setPanel({ t: 'paper', prices: v === 'p' })} items={[{ key: 's', label: 'Scope of work' }, { key: 'p', label: 'With prices' }]} className="w-full [&>button]:flex-1" /></div>
        <div className="px-6 py-6 max-sm:px-2"><EstimatePaper e={e} rev={shown} prices={!!panel.prices} innerRef={paperRef} /></div>
      </div>
    ) : panel?.t === 'revs' ? (
      <div className="min-h-full" data-panel="revs">
        <PanelBar title="Every revision" sub={`${e.revs.length} so far`} onBack={back} back="Back to the estimate" />
        <div className="mx-auto max-w-[52rem] px-6 py-5 max-sm:px-3"><RevisionsPanel e={e} onShow={(n) => { setRevN(n === cur.n ? null : n); setPanel(null) }} /></div>
      </div>

    ) : panel?.t === 'same' ? (
      <div className="min-h-full" data-panel="same">
        <PanelBar title="Which project is it for?" sub={`${e.id} was made as “${j.name}”`} onBack={back} back="Back to the estimate" />
        <div className="mx-auto max-w-[40rem] px-6 py-5 max-sm:px-3"><SameJob e={e} onDone={() => setPanel(null)} /></div>
      </div>
    ) : panel?.t === 'log' ? (
      <div className="min-h-full" data-panel="log">
        <PanelBar title="What happened" sub={plural(e.log.length, 'thing')} onBack={back} back="Back to the estimate" />
        <div className="mx-auto max-w-[46rem] px-4 py-3">
          {[...e.log].reverse().map((l, i) => <ActivityRow key={i} jobId={e.jobId} e={{ date: l.date, who: l.who, kind: 'pricing', title: l.text, ref: { t: 'estimate', id: e.id } }} />)}
        </div>
      </div>
    ) : (
      desk
    )

  return (
    <Modal level={level} size="full" tall onClose={s.close} title={`${e.id} · ${j.name}`} header={header} footer={footer} bodyClass="p-0 lg:overflow-hidden" closeInHead={!level}>
      <div className="scroll-soft h-full min-h-0 lg:overflow-y-auto" data-est-body>{body}</div>
    </Modal>
  )
}

/* ---------------- areas: floor, the note on the paper, remove ---------------- */
function AreaMenu({ e, area }: { e: Estimate; area: string }) {
  const meta = curRev(e).areas?.find((x) => x.name === area)
  const [open, setOpen] = React.useState(false)
  const [note, setNote] = React.useState(meta?.note || '')
  React.useEffect(() => { if (open) setNote(meta?.note || '') }, [open])
  return (
    <Pop open={open} onOpenChange={setOpen} width={310} trigger={<button type="button" aria-label={`${area}. Floor and details`} className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint transition hover:bg-wash-2 hover:text-ink"><MoreHorizontal className="h-4 w-4" /></button>}>
      <div className="text-[0.78125rem] font-semibold text-muted">Floor</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {['', ...FLOORS].map((f) => <button key={f || 'none'} type="button" onClick={() => estSetArea(e.id, area, { floor: f || null })} className={cn('inline-flex h-7 items-center rounded-full border px-2.5 text-[0.78125rem] font-semibold', (meta?.floor || '') === f ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink-2 hover:border-[#c6bfb4]')}>{f || 'No floor'}</button>)}
      </div>
      <div className="mt-3 text-[0.78125rem] font-semibold text-muted">Next to the room on the paper</div>
      <form className="mt-1.5 flex gap-2" onSubmit={(x) => { x.preventDefault(); estSetArea(e.id, area, { note }); setOpen(false) }}>
        <TextInput value={note} onChange={(x) => setNote(x.target.value)} placeholder="e.g. 9.25′ ceiling; fully tiled" className="h-8 text-[0.8125rem]" />
        <Button size="sm" type="submit">Save</Button>
      </form>
      <button type="button" onClick={() => { setOpen(false); askDelete(`Delete ${area}?`, () => estRemoveArea(e.id, area), 'With its lines') }} className="mt-3 inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-bad-600 hover:text-bad-700"><Trash2 className="h-3.5 w-3.5" />Delete {area}</button>
    </Pop>
  )
}
function AreaAdder({ e }: { e: Estimate }) {
  const s = useStore()
  const presets = companyAreas(s)
  /* the floor the last room went on — the next one usually goes there too */
  const meta = curRev(e).areas || []
  const [floor, setFloor] = React.useState<string>(() => meta[meta.length - 1]?.floor || '')
  /* an area that's outside (front steps, a porch) goes under Outside */
  const fl = (name: string) => (isOutside(name) ? 'Outside' : floor || undefined)
  const add = (name: string) => { const p = presets.find((x) => x.name === name); if (p) estAddArea(e.id, p.name, p.surfaces, fl(p.name)) }
  /* a new one: it goes on this estimate, and on the company's list for the next one */
  const addOwn = (name: string) => { const keys = guessSurfaces(name, presets); addCompanyArea(name, keys); estAddArea(e.id, name, keys, fl(name)) }
  return (
    <div className="mt-4 rounded-[0.875rem] border border-dashed border-[#d6cfc3] bg-white/70 px-4 py-3" data-area-adder>
      <div className="mb-2 flex flex-wrap items-center gap-x-2 text-[0.8125rem] font-semibold text-ink"><Layers className="h-4 w-4 text-muted" />Add an area<span className="font-normal text-muted">· it comes with its usual surfaces</span></div>
      <div className="grid grid-cols-[11rem_minmax(0,22rem)] gap-2 max-sm:grid-cols-1">
        <SearchSelect label="Floor" value={floor} onChange={setFloor} emptyLabel="No floor" options={FLOORS.map((f) => ({ key: f, label: f }))} search={false} width={220} plain />
        <SearchSelect
          label="Area"
          value=""
          onChange={add}
          placeholder="Pick or type an area…"
          options={presets.map((p) => ({ key: p.name, label: p.name, hint: `Comes with: ${p.surfaces.map((k) => surfaceOf(s, k).label.toLowerCase()).join(', ')}` }))}
          search
          searchPlaceholder="Type an area · Kitchen, Mikvah…"
          width={380}
          onCreate={addOwn}
          createLabel={(t) => `Add “${t}”. Kept for next time`}
        />
      </div>
    </div>
  )
}

/* ---------------- review notes ---------------- */
function NoteRow({ e, n }: { e: Estimate; n: EstNote }) {
  const s = useStore()
  const isAi = n.step === 'ai'
  const mine = n.by === meOf(s.role)
  return (
    <div className={cn('flex items-start gap-2.5 border-b border-line-2 px-5 py-2 max-sm:px-3', n.done ? 'bg-white' : isAi ? 'bg-vio-50/70' : 'bg-warn-50/80')}>
      <button
        aria-label={n.done ? 'Mark not done' : 'Check it off'}
        onClick={() => estToggleNote(e.id, n.id)}
        className={cn('mt-[0.0625rem] inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-[0.3125rem] border-2 transition', n.done ? 'border-ok-500 bg-ok-500 text-white' : 'border-[#c9c2b7] bg-white text-transparent hover:border-ok-500 hover:text-ok-500')}
      >
        <Check className="h-3 w-3" strokeWidth={3.4} />
      </button>
      {isAi ? <Sparkles className="mt-[0.125rem] h-3.5 w-3.5 shrink-0 text-vio-600" /> : <StickyNote className="mt-[0.125rem] h-3.5 w-3.5 shrink-0 text-warn-600" />}
      <span className="min-w-0 flex-1 text-[0.84375rem] leading-snug">
        <span className={cn(n.done ? 'text-muted line-through' : 'text-ink')}>{n.text}</span>
        <span className="ml-2 whitespace-nowrap text-[0.75rem] text-muted">{isAi ? 'From the plans · check it' : `${PEOPLE[n.by].short} · ${n.date}`}</span>
      </span>
      {mine && !isAi && !n.done && (
        <button aria-label="Delete the note" onClick={() => askDelete('Delete this note?', () => estRemoveNote(e.id, n.id), n.text)} className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-faint hover:bg-bad-50 hover:text-bad-600"><X className="h-3.5 w-3.5" /></button>
      )}
    </div>
  )
}
function AddNote({ e, area, onDone }: { e: Estimate; area?: string; onDone: () => void }) {
  const [t, setT] = React.useState('')
  return (
    <form
      onSubmit={(x) => {
        x.preventDefault()
        if (!t.trim()) return
        estAddNote(e.id, { area, text: t.trim() })
        setT('')
        onDone()
      }}
      className="flex items-center gap-2 border-b border-line-2 bg-warn-50/60 px-5 py-2 max-sm:px-3"
    >
      <StickyNote className="h-4 w-4 shrink-0 text-warn-600" />
      <TextInput autoFocus value={t} onChange={(x) => setT(x.target.value)} placeholder={area ? `Note on ${area} · e.g. add the niche` : 'A note for the takeoff'} className="h-8 flex-1 bg-white" />
      <Button size="sm" variant="primary" type="submit" disabled={!t.trim()}>Add</Button>
      <Button size="sm" variant="ghost" type="button" onClick={onDone}>Cancel</Button>
    </form>
  )
}

/* ---------------- AI: start from the plans ---------------- */
function AiCard({ e, filled }: { e: Estimate; filled?: boolean }) {
  const s = useStore()
  const docs = s.pricing[e.jobId]?.docs || []
  const file = React.useRef<HTMLInputElement>(null)
  const hasPlans = docs.some((d) => d.name === 'Plans' && d.status === 'in')
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-vio-100 bg-gradient-to-r from-[#f6f4ff] to-white px-3.5 py-2.5">
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-vio-600 ring-1 ring-vio-100"><Sparkles className="h-4 w-4" /></span>
      {/* the documents themselves are on the right, with the job — here only what AI does with the plans */}
      <div className="min-w-0 flex-1">
        <div className="text-[0.875rem] font-semibold text-ink">{filled ? 'Fill in the square feet from the plans' : 'Draft the takeoff from the plans'}</div>
        <div className="mt-0.5 text-[0.78125rem] text-muted">{hasPlans ? 'AI reads them and fills in the rooms and square feet. You check every number.' : 'Upload the plans and AI drafts the rooms and square feet.'}</div>
      </div>
      <span className="flex shrink-0 items-center gap-3 max-sm:w-full max-sm:justify-end">
        <button onClick={() => file.current?.click()} className={cn(hasPlans ? 'text-[0.8125rem] font-semibold text-brand-600 hover:text-brand-700' : 'inline-flex h-9 items-center gap-2 rounded-lg bg-brand-600 px-3.5 text-[0.8125rem] font-semibold text-white hover:bg-brand-700')}>
          {hasPlans ? 'Newer plans' : <><Upload className="h-4 w-4" />Upload the plans</>}
        </button>
        {hasPlans && <Button size="sm" variant="primary" icon={<Sparkles />} onClick={() => s.open({ t: 'aiplans', estId: e.id })}>Read the plans</Button>}
        <input ref={file} type="file" accept=".pdf,image/*" className="hidden" onChange={(x) => { const f = x.target.files?.[0]; if (!f) return; plansUploaded(e.jobId, f.name); setTimeout(() => s.open({ t: 'aiplans', estId: e.id }), 80); x.target.value = '' }} />
      </span>
    </div>
  )
}

export function AiPlansModal({ estId, level }: { estId: string; level: number }) {
  const s = useStore()
  const e = s.estimates.find((x) => x.id === estId)
  const [phase, setPhase] = React.useState(0)
  React.useEffect(() => {
    if (phase >= 4) return
    const t = setTimeout(() => setPhase((p) => p + 1), phase === 0 ? 450 : 700)
    return () => clearTimeout(t)
  }, [phase])
  if (!e) return null
  const j = s.jobs[e.jobId]
  const d = aiDraftFor(e.jobId)
  if (!j || !d) return null
  const rooms = Array.from(new Set(d.rows.map((r) => r.room)))
  const floor = d.rows.filter((r) => /floor/i.test(r.surface) && r.unit === 'SF').reduce((n, r) => n + r.qty, 0)
  const wall = d.rows.filter((r) => !/floor|waterproof/i.test(r.surface) && r.unit === 'SF').reduce((n, r) => n + r.qty, 0)
  const flags = d.rows.filter((r) => r.flag).length + (d.general?.length || 0)
  const price = (id: string) => s.items.find((i) => i.id === id)?.price || 0
  const total = d.rows.reduce((n, r) => n + r.qty * price(r.itemId), 0) + d.extra.reduce((n, x) => n + x.qty * price(x.itemId), 0)
  const steps = [
    { label: 'Reading the plans', sub: d.found[0] },
    { label: 'Reading the finish schedule', sub: d.found[1] },
    { label: 'Reading the spec book', sub: d.found[2] },
    { label: 'Measuring every room', sub: `${rooms.length} rooms · ${d.rows.length} surfaces · ${floor.toLocaleString('en-US')} SF of floor · ${wall.toLocaleString('en-US')} SF of wall` },
  ]
  const ready = phase >= 4
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title={ready ? 'Draft takeoff' : 'Reading the plans'}
      sub={`${j.name} · ${d.sheets.join(' · ')}`}
      footer={
        ready ? (
          <>
            <span className="text-[0.84375rem] text-muted">Priced from your items · <b className="font-semibold text-ink">{fmtMoney(total)}</b>{smp(' · sample amounts')}</span>
            <Button className="ml-auto" variant="ghost" onClick={s.close}>Not now</Button>
            <Button variant="primary" icon={<Check />} onClick={() => { applyAiDraft(e.id); s.close() }}>Use this draft</Button>
          </>
        ) : (
          <span className="text-[0.84375rem] text-muted">Reading {d.sheets[0].toLowerCase()}…</span>
        )
      }
    >
      {!ready ? (
        <ol className="flex flex-col gap-1">
          {steps.map((x, i) => (
            <li key={x.label} className={cn('flex items-start gap-3.5 rounded-xl px-3 py-3 transition', i === phase && 'bg-vio-50')}>
              <span className={cn('mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full', i < phase ? 'bg-ok-500 text-white' : i === phase ? 'bg-white text-vio-600 ring-2 ring-vio-500' : 'bg-wash-2 text-faint')}>
                {i < phase ? <Check className="h-4 w-4" strokeWidth={3} /> : i === phase ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-vio-500 border-t-transparent" /> : <span className="text-[0.75rem] font-bold">{i + 1}</span>}
              </span>
              <span className="min-w-0">
                <span className={cn('block text-[0.9375rem] font-semibold', i <= phase ? 'text-ink' : 'text-muted')}>{x.label}</span>
                {i < phase && <span className="mt-0.5 block text-[0.84375rem] text-muted">{x.sub}</span>}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <div>
          <div className="flex flex-wrap gap-2">
            {[`${rooms.length} rooms`, `${d.rows.length} surfaces`, `${floor.toLocaleString('en-US')} SF floor`, `${wall.toLocaleString('en-US')} SF wall`].map((c) => <span key={c} className="rounded-full bg-wash-2 px-3 py-1 text-[0.8125rem] font-semibold text-ink-2">{c}</span>)}
            {flags > 0 && <span className="inline-flex items-center gap-1.5 rounded-full bg-warn-50 px-3 py-1 text-[0.8125rem] font-semibold text-warn-700"><Sparkles className="h-3.5 w-3.5" />{plural(flags, 'thing')} to check</span>}
          </div>
          {d.general?.map((g) => <div key={g} className="mt-3 rounded-xl border border-warn-100 bg-warn-50 px-4 py-2.5 text-[0.84375rem] text-ink-2">{g}</div>)}
          <div className="mt-4 overflow-hidden rounded-xl border border-line">
            {rooms.map((room, ri) => (
              <section key={room} className={cn(ri > 0 && 'border-t border-line')}>
                <div className="bg-wash-2 px-4 py-2 text-[0.78125rem] font-semibold text-ink">{room}{d.rows.find((r) => r.room === room)?.option ? <span className="ml-2 normal-case tracking-normal text-warn-700">· option</span> : null}</div>
                {d.rows.filter((r) => r.room === room).map((r) => {
                  const t = tileOf(e.jobId, r.tile)
                  return (
                    <div key={r.surface} className="border-t border-line-2 px-4 py-2 first:border-t-0">
                      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_5.625rem_3.75rem] items-center gap-3 text-[0.875rem] max-sm:grid-cols-[minmax(0,1fr)_5rem]">
                        <span className="truncate text-ink">{r.surface}</span>
                        <span className="truncate text-[0.8125rem] text-muted max-sm:hidden">{t ? `${t.tag} · ${t.name} ${t.size}` : 'Tile open'}</span>
                        <span className="text-right font-semibold tnum text-ink">{r.qty.toLocaleString('en-US')} {r.unit}</span>
                        <span className="text-right text-[0.78125rem] text-faint max-sm:hidden">{r.sheet}</span>
                      </div>
                      {r.flag && <div className="mt-1 flex items-start gap-1.5 text-[0.78125rem] font-medium text-warn-700"><Sparkles className="mt-[0.125rem] h-3 w-3 shrink-0" />{r.flag}</div>}
                    </div>
                  )
                })}
              </section>
            ))}
          </div>
          <div className="mt-3 text-[0.8125rem] text-muted">
            Also: {d.extra.map((x) => { const it = s.items.find((i) => i.id === x.itemId); return `${x.desc || it?.name}${x.qty > 1 ? ` · ${x.qty.toLocaleString('en-US')} ${it?.unit}` : ''}` }).join(' · ')}
          </div>
        </div>
      )}
    </Modal>
  )
}

/** the bid's due date — tap it to move it */
/* (Dec 25) an estimate's top, the same as a project's: its facts with their names (a phone: one row each, the name in a
   column on the left) */
const EST_FACTS = 'mt-2.5 flex min-w-0 flex-wrap gap-x-8 gap-y-2 max-sm:grid max-sm:grid-cols-[4.75rem_minmax(0,1fr)] max-sm:items-baseline max-sm:gap-x-3 max-sm:gap-y-1.5 [&>div]:min-w-0 max-sm:[&>div]:contents'
const FACT_NAME = 'block text-[0.75rem] leading-4 text-muted max-sm:text-[0.8125rem] max-sm:leading-6'
const FACT_VAL = 'mt-0.5 inline-flex min-w-0 max-w-full items-center gap-1.5 whitespace-nowrap text-left text-[0.9375rem] leading-6 text-ink max-sm:mt-0'
type BarStep = { key: string; label: string; state: CircleState; sub?: string; who?: PersonKey }
/** where an estimate is: one thin bar a step (green: done; blue: the one it's at; red: lost), and that step in words
 *  under it — who has it and since when. Each step's name, who and when on a hover */
/** (Dec 25) where the estimate is, every step, one tap away from its Status: done (with the day and who did it), the
 *  one it's on, what's left — a short list, not a bar across the window */
function EstPath({ steps, trigger }: { steps: BarStep[]; trigger: React.ReactElement }) {
  const [open, setOpen] = React.useState(false)
  return (
    <Pop open={open} onOpenChange={setOpen} align="start" width={340} trigger={trigger}>
      <div className="p-1.5" data-est-path>
        <div className="px-2.5 pb-1 pt-1.5 text-[0.75rem] font-semibold text-muted">Every step</div>
        <ol className="m-0 list-none p-0">
          {steps.map((x) => (
            <li key={x.key} className="flex min-h-10 items-center gap-3 rounded-lg px-2.5 py-1.5" data-est-step={x.key} data-state={x.state} aria-current={x.state === 'now' || x.state === 'bad' ? 'step' : undefined}>
              <span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full', x.state === 'done' ? 'bg-[#e6f3ec] text-[#23854f]' : x.state === 'now' ? 'bg-brand-50 text-brand-700' : x.state === 'bad' ? 'bg-[#fbecea] text-bad-600' : 'bg-wash-2 text-faint')} aria-hidden>
                {x.state === 'done' ? <Check className="h-3 w-3" strokeWidth={3} /> : <span className="h-1.5 w-1.5 rounded-full bg-current" />}
              </span>
              <span className={cn('min-w-0 flex-1 break-words text-[0.9375rem]', x.state === 'later' ? 'text-muted' : 'text-ink', (x.state === 'now' || x.state === 'bad') && 'font-semibold')}>{x.label}</span>
              {x.who && x.state !== 'later' ? <Avatar who={x.who} size={20} /> : null}
              <span className="w-[5.5rem] shrink-0 text-right text-[0.8125rem] text-muted">{x.sub || ''}</span>
            </li>
          ))}
        </ol>
      </div>
    </Pop>
  )
}

function EstBar({ steps, now, words }: { steps: BarStep[]; /** where it is, in words (its status) */ now?: string; words?: React.ReactNode }) {
  const cur = steps.find((x) => x.state === 'now' || x.state === 'bad') || steps[steps.length - 1]
  /* approved is the end of the road: done, all of it green */
  const done = (x: BarStep) => x.state === 'done' || (x.key === 'approved' && x.state === 'now')
  const tip = (x: BarStep) => [x.label, x.who ? PEOPLE[x.who]?.short : '', x.sub].filter(Boolean).join(' · ')
  return (
    <div className="mt-3" data-est-bar>
      <ol className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }} aria-label="Where the estimate is">
        {steps.map((x) => (
          <li key={x.key} className="min-w-0 py-1.5" title={tip(x)} aria-label={tip(x)} aria-current={x === cur ? 'step' : undefined} data-est-step={x.key} data-state={x.state}>
            <span className="block h-1.5 overflow-hidden rounded-full bg-wash-2">
              <span className={cn('block h-full rounded-full', done(x) ? 'bg-[#3d9a6a]' : x.state === 'bad' ? 'bg-bad-500' : 'bg-brand-500')} style={{ width: done(x) || x.state === 'bad' ? '100%' : x.state === 'now' ? '45%' : '0%' }} />
            </span>
          </li>
        ))}
      </ol>
      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.875rem] leading-snug text-muted max-sm:text-[0.8125rem] [&>*+*]:before:mr-1.5 [&>*+*]:before:content-['·']" data-est-now>
        <b className="font-semibold text-ink">{now || cur.label}</b>
        {words}
      </div>
    </div>
  )
}

function DueEdit({ id, due }: { id: string; due?: string }) {
  const [open, setOpen] = React.useState(false)
  const late = !!due && (isoFromLabel(due) || '9') < TODAY
  return (
    <Pop open={open} onOpenChange={setOpen} align="start" width={380} trigger={
      <button className={cn('inline-flex items-center gap-1 rounded-md font-medium hover:text-brand-700', late ? 'text-bad-600' : 'text-ink-2')} aria-label="Change the due date">
        {due ? (labelFromIso(isoFromLabel(due) || '') || due) : 'Set a date'}<ChevronDown className="h-3.5 w-3.5 text-faint" />
      </button>
    }>
      <div className="text-[0.875rem] font-semibold text-ink">When is the bid due?</div>
      <div className="mt-3"><DatePresets value={due} onPick={(d) => { setEstimateDue(id, d); setOpen(false) }} presets={['Today', 'Tomorrow', 'Fri', 'Next Mon']} /></div>
    </Pop>
  )
}


/** a line that was on the revision before and isn't on this one */
function RemovedRow({ d }: { d: LineDiff }) {
  const a = d.a!
  return (
    <div className="border-b border-[#f1ede6] bg-bad-50/40 px-5 py-1.5 max-sm:px-3">
      <div className={cn(SHEET_GRID, 'max-sm:flex max-sm:items-center max-sm:justify-between')}>
        <div className="min-w-0 pr-3">
          <div className="flex items-center gap-2"><span className="truncate text-[0.875rem] text-bad-700 line-through">{d.name}</span><span className="shrink-0 rounded-full bg-bad-50 px-1.5 text-[0.6875rem] font-semibold text-bad-700 ring-1 ring-bad-100">Removed</span></div>
        </div>
        <span className="pr-1.5 text-right text-[0.875rem] tnum text-bad-600 line-through max-sm:hidden">{a.qty.toLocaleString('en-US')}</span>
        <span className="pl-2 text-[0.8125rem] text-muted max-sm:hidden">{d.unit}</span>
        <span className="pr-1.5 text-right text-[0.875rem] tnum text-bad-600 line-through max-sm:hidden">{fmtMoney(a.rate, { cents: a.rate % 1 !== 0 })}</span>
        <span className="text-right text-[0.875rem] tnum text-bad-600 line-through">{fmtMoney(a.qty * a.rate)}</span>
        <span className="max-sm:hidden" />
      </div>
    </div>
  )
}

/** one line of the estimate — the words the client reads, the item it's priced with beside them, then the numbers */
function LineRow({ e, l, editable, diff }: { e: Estimate; l: EstLine; editable: boolean; diff?: LineDiff }) {
  const s = useStore()
  const it = s.items.find((i) => i.id === l.itemId)
  const was = diff?.kind === 'changed' ? diff.a : undefined
  const set = (p: Partial<EstLine>) => estEditLines(e.id, (L) => L.map((x) => (x.id === l.id ? { ...x, ...p } : x)))
  const remove = editable && (
    <button aria-label="Delete line" onClick={() => askDelete('Delete this line?', () => estEditLines(e.id, (L) => L.filter((x) => x.id !== l.id)), paperText(l, it?.name, e.jobId))} className="inline-flex h-7 w-7 items-center justify-center justify-self-end rounded-md text-faint transition hover:bg-bad-50 hover:text-bad-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100">
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  )
  const main = paperText(l, it?.name, e.jobId)
  const sub = it && it.name !== main ? it.name : it && it.type === 'material' && it.vendor ? it.vendor : ''
  const name = (
    <div className="min-w-0 pr-3">
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="min-w-0 shrink-0 truncate text-[0.875rem] text-ink max-w-[72%]">{main}</span>
        {sub && <span className="min-w-0 truncate text-[0.75rem] text-faint max-sm:hidden">{sub}</span>}
        {diff?.kind === 'added' && <span className="shrink-0 self-center rounded-full bg-ok-50 px-1.5 text-[0.6875rem] font-semibold text-ok-700 ring-1 ring-ok-100">New</span>}
        {was && <span className="shrink-0 self-center rounded-full bg-warn-50 px-1.5 text-[0.6875rem] font-semibold text-warn-700 ring-1 ring-warn-100">Changed</span>}
      </div>
      {was && <div className="truncate text-[0.75rem] font-medium text-warn-700">was {[was.qty !== l.qty ? `${was.qty.toLocaleString('en-US')} ${it?.unit || ''}`.trim() : '', was.rate !== l.rate ? `${fmtMoney(was.rate, { cents: was.rate % 1 !== 0 })}${was.qty !== 1 || was.qty !== l.qty ? (it?.unit && it.unit !== 'LS' ? `/${it.unit}` : '') : ''}` : '', was.qty !== 1 ? `= ${fmtMoney(was.qty * was.rate)}` : ''].filter(Boolean).join(' · ')}</div>}
    </div>
  )
  const unit = it?.unit === 'LS' ? 'EA' : it?.unit
  return (
    <div className={cn('group border-b border-[#f1ede6] px-5 py-px last:border-b-0 max-sm:px-3 max-sm:py-2', diff?.kind === 'added' && 'bg-ok-50/40', was && 'bg-warn-50/40')} data-line={l.id}>
      {/* laptops: one row, the columns of the green band */}
      <div className={cn(SHEET_GRID, 'max-sm:hidden')}>
        {name}
        <span className="text-right">{editable ? <NumIn value={l.qty} onChange={(n) => set({ qty: n })} label={`Quantity · ${it?.name}`} /> : <span className="pr-1.5 text-[0.875rem] tnum text-ink-2">{l.qty.toLocaleString('en-US')}</span>}</span>
        <span className="pl-2 text-[0.8125rem] text-muted">{unit}</span>
        <span className="text-right">{editable ? <NumIn value={l.rate} onChange={(n) => set({ rate: n })} label={`Rate · ${it?.name}`} money /> : <span className="pr-1.5 text-[0.875rem] tnum text-ink-2">{fmtMoney(l.rate, { cents: l.rate % 1 !== 0 })}</span>}</span>
        <span className="text-right text-[0.875rem] font-medium tnum text-ink">{fmtMoney(l.qty * l.rate)}</span>
        {remove || <span />}
      </div>
      {/* phones: the words and the amount, then quantity × rate */}
      <div className="sm:hidden">
        <div className="flex items-start justify-between gap-3">
          {name}
          <span className="shrink-0 text-[0.875rem] font-medium tnum text-ink">{fmtMoney(l.qty * l.rate)}</span>
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[0.8125rem] text-muted">
          {editable ? <NumIn value={l.qty} onChange={(n) => set({ qty: n })} label={`Quantity · ${it?.name}`} /> : <span className="tnum">{l.qty.toLocaleString('en-US')}</span>}
          <span>{unit} ×</span>
          {editable ? <NumIn value={l.rate} onChange={(n) => set({ rate: n })} label={`Rate · ${it?.name}`} money /> : <span className="tnum">{fmtMoney(l.rate, { cents: l.rate % 1 !== 0 })}</span>}
          <span className="ml-auto">{remove}</span>
        </div>
      </div>
    </div>
  )
}

/** a number you can change that reads like a number — no box until you point at it */
function NumIn({ value, onChange, label, money }: { value: number; onChange: (n: number) => void; label: string; money?: boolean }) {
  const [v, setV] = React.useState(String(value))
  const [on, setOn] = React.useState(false)
  const cancel = React.useRef(false)
  const shown = on ? v : money ? fmtMoney(value, { cents: value % 1 !== 0 }) : value.toLocaleString('en-US')
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      value={shown}
      onFocus={(x) => { cancel.current = false; setV(String(value)); setOn(true); const el = x.currentTarget; requestAnimationFrame(() => el.select()) }}
      onChange={(x) => setV(x.target.value)}
      onBlur={() => { setOn(false); if (cancel.current) return; const n = Number(v.replace(/[^0-9.]/g, '')); if (v.trim() !== '' && !isNaN(n) && n !== value) onChange(n) }}
      onKeyDown={(x) => { if (x.key === 'Enter') (x.target as HTMLInputElement).blur(); if (x.key === 'Escape') { cancel.current = true; (x.target as HTMLInputElement).blur() } }}
      className="h-7 w-full max-w-[5.75rem] rounded-md border border-transparent bg-transparent px-1.5 text-right text-[0.875rem] tnum text-ink transition hover:border-[#e2dcd2] hover:bg-wash focus:border-brand-300 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-100 max-sm:w-[4.75rem] max-sm:border-[#e2dcd2] max-sm:bg-wash"
    />
  )
}

/** pick one of our QuickBooks items: type to find it; not on the list — add it as a new item (its price goes on the
 *  line, and it's on Items for next time) */
export function ItemPicker({ onPick, label = 'Add item', types }: { onPick: (it: Store['items'][number]) => void; label?: string; types?: ('labor' | 'material' | 'other')[] }) {
  const s = useStore()
  const groups = (['labor', 'material', 'other'] as const).filter((t) => !types || types.includes(t))
  const options = groups.flatMap((t) => s.items.filter((i) => i.type === t && i.id !== 'o-room').map((i) => ({ key: i.id, label: i.name, hint: `${t === 'other' ? 'Other' : ITEM_TYPE_LABEL[t]} · ${i.price ? `${fmtMoney(i.price, { cents: i.price % 1 !== 0 })} / ${i.unit}` : `priced on the line · ${i.unit}`}${i.vendor ? ' · ' + i.vendor : ''}` })))
  const create = (name: string) => {
    const type = types?.length === 1 ? types[0] : /install|labor|setting|demo|prep|grouting|waterproofing|leveling/i.test(name) ? 'labor' : 'material'
    const it = { id: 'n' + Date.now().toString(36), name, type, unit: type === 'labor' || /tile|stone|marble|mosaic/i.test(name) ? 'SF' : 'EA', price: 0, cost: 0, qb: name } as Store['items'][number]
    s.commit((st) => { st.items.push(it) }, `${name}. A new item`, { sub: 'Put its price on the line. It’s on Items now, for next time.' })
    onPick(it)
  }
  return (
    <SearchSelect
      label={label}
      value=""
      onChange={(k) => { const it = useStore.getState().items.find((x) => x.id === k); if (it) onPick(it) }}
      options={options}
      search
      searchPlaceholder="Search the items…"
      width={400}
      onCreate={create}
      createLabel={(t) => `Add “${t}” as a new item`}
      trigger={<button type="button" aria-label={label} data-item-picker className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-[0.84375rem] font-medium text-brand-700 hover:bg-brand-50"><Plus className="h-4 w-4" />{label}</button>}
    />
  )
}

function FollowUpForm({ onSave }: { onSave: (o: { how: string; outcome: string; next: string }) => void }) {
  const [how, setHow] = React.useState('Called')
  const [outcome, setOutcome] = React.useState('Still reviewing')
  const [next, setNext] = React.useState('Thu')
  return (
    <div className="flex flex-col gap-4">
      <Field label="How">
        <div className="flex flex-wrap gap-1.5">{['Called', 'Emailed', 'Texted', 'Met'].map((x) => <Chip key={x} on={how === x} onClick={() => setHow(x)} className="h-8 px-2.5 text-[0.84375rem]">{x}</Chip>)}</div>
      </Field>
      <Field label="What they said">
        <div className="flex flex-wrap gap-1.5">{['Still reviewing', 'No answer', 'Comparing prices', 'Waiting on their client'].map((x) => <Chip key={x} on={outcome === x} onClick={() => setOutcome(x)} className="h-8 px-2.5 text-[0.84375rem]">{x}</Chip>)}</div>
      </Field>
      <Field label="Follow up again">
        <DatePresets value={next} onPick={setNext} presets={['Tomorrow', 'Thu', 'Fri', 'Next Mon']} />
      </Field>
      <div className="flex justify-end"><Button size="sm" variant="primary" onClick={() => onSave({ how, outcome, next })}>Save follow-up</Button></div>
    </div>
  )
}

/* ---------------- what goes to the client: the estimate exactly as they get it ---------------- */
export function EstSendModal({ id, sent, level }: { id: string; sent?: boolean; level: number }) {
  const s = useStore()
  const e = s.estimates.find((x) => x.id === id)
  const ref = React.useRef<HTMLDivElement>(null)
  if (!e) return null
  const j = s.jobs[e.jobId]
  const rev = sent ? [...e.revs].reverse().find((r) => r.sentOn) || curRev(e) : curRev(e)
  const c = j ? s.clients[j.clientId] : undefined
  const to = c?.contacts?.find((x) => x.email)?.email || c?.email || ''
  const blocked = openNotes(e).length > 0
  return (
    <Modal
      level={level}
      size="xl"
      tall
      onClose={s.close}
      title={sent ? `What ${j?.client || 'the client'} got` : `Send ${e.id} to ${j?.client || 'the client'}`}
      sub={sent ? `Revision ${rev.n}${rev.sentOn ? ` · sent ${rev.sentOn}` : ''}` : REAL.cloud ? (qbLive() ? `“Approve and send” puts it in QuickBooks and emails it${to ? ` to ${to}` : ''} with QuickBooks’ PDF, then the follow-up starts.` : `QuickBooks isn’t connected, so Tile OS can’t email it: Download PDF and send it to ${to || 'them'}. “Approve and send” marks it sent and starts the follow-up.`) : 'This is exactly what they get. Check it, then send it'}
      bodyClass="p-0"
      footer={
        <>
          <Button variant="ghost" icon={<Printer />} onClick={() => printNode(ref.current)}>Download PDF</Button>
          {sent ? (
            <Button className="ml-auto" onClick={s.close}>Close</Button>
          ) : (
            <>
              <Button className="ml-auto" variant="ghost" onClick={s.close}>Not yet</Button>
              <Tip label={blocked ? 'Check off every note first' : 'It goes out, and the follow-up starts'}>
                <span><Button variant="primary" icon={<Send />} disabled={blocked} onClick={() => { s.close(); estGoesOut(e.id) }}>Approve and send</Button></span>
              </Tip>
            </>
          )}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-b border-line bg-white px-6 py-3 text-[0.84375rem] max-sm:px-4">
        <span><span className="text-muted">To </span><b className="font-semibold text-ink">{j?.client}</b>{to ? <span className="text-muted"> · {to}</span> : ''}</span>
        <span><span className="text-muted">Subject </span><span className="text-ink">Estimate {e.id} · {j?.name}{rev.n > 1 ? ` · revision ${rev.n}` : ''}</span></span>
        <span className="inline-flex items-center gap-1.5 text-ink-2"><FileText className="h-4 w-4 text-muted" />{e.id}{rev.n > 1 ? `-R${rev.n}` : ''}.pdf</span>
      </div>
      <div className="bg-wash px-6 py-5 max-sm:px-2">
        <EstimatePaper e={e} rev={rev} innerRef={ref} />
      </div>
    </Modal>
  )
}

/* ---------------- the client wants changes — as many as they asked for ---------------- */
export function EstChangesModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const e = s.estimates.find((x) => x.id === id)
  const [rows, setRows] = React.useState<{ text: string; area: string }[]>([{ text: '', area: '' }])
  const [asked, setAsked] = React.useState('Email')
  if (!e) return null
  const cur = curRev(e)
  const areas = Array.from(new Set([...(cur.areas || []).map((a) => a.name), ...cur.lines.map((l) => l.area)]))
  const list = rows.filter((r) => r.text.trim())
  const set = (i: number, p: Partial<{ text: string; area: string }>) => setRows((xs) => xs.map((x, k) => (k === i ? { ...x, ...p } : x)))
  const more = (after: number) => { setRows((xs) => [...xs.slice(0, after + 1), { text: '', area: '' }, ...xs.slice(after + 1)]); setTimeout(() => document.getElementById(`chg-${after + 1}`)?.focus(), 30) }
  const go = () => {
    estRevise(e.id, list.length === 1 ? list[0].text.trim() : `${list.length} changes`, { changes: list.map((r) => ({ text: r.text.trim(), area: r.area || undefined })), asked: `Asked by ${asked.toLowerCase()}` })
    s.close()
  }
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="What do they want changed?"
      sub={`One line for each thing they asked · revision ${cur.n + 1} starts with all of them, and each one is checked off as it’s done`}
      footer={
        <>
          <div className="ml-auto" aria-hidden />
          <Button variant="primary" disabled={!list.length} onClick={go}>Start revision {cur.n + 1}{list.length > 1 ? ` · ${list.length} changes` : ''}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-5 shrink-0 text-right text-[0.8125rem] font-semibold tnum text-faint">{i + 1}</span>
            <TextInput
              id={`chg-${i}`}
              data-autofocus={i === 0 || undefined}
              value={r.text}
              onChange={(x) => set(i, { text: x.target.value })}
              onKeyDown={(x) => { if (x.key === 'Enter') { x.preventDefault(); if (r.text.trim()) more(i) } }}
              placeholder={i === 0 ? 'e.g. Take the basement bath out' : 'Another change'}
              aria-label={`Change ${i + 1}`}
              className="h-10 min-w-0 flex-1"
            />
            <Menu align="end" width={240} trigger={<button type="button" className="inline-flex h-10 max-w-[10rem] shrink-0 items-center gap-1 truncate rounded-lg border border-line px-2.5 text-[0.8125rem] font-medium text-ink-2 hover:bg-wash">{r.area || 'Whole estimate'}<ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" /></button>}>
              <MenuLabel>Which room</MenuLabel>
              <MenuItem checked={!r.area} onSelect={() => set(i, { area: '' })}>Whole estimate</MenuItem>
              {areas.map((a) => <MenuItem key={a} checked={r.area === a} onSelect={() => set(i, { area: a })}>{a}</MenuItem>)}
            </Menu>
            {rows.length > 1 && <button type="button" aria-label={`Delete change ${i + 1}`} onClick={() => { const off = () => setRows((xs) => xs.filter((_, k) => k !== i)); if (r.text.trim()) askDelete('Delete this change?', off, r.text); else off() }} className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-faint hover:bg-bad-50 hover:text-bad-600"><X className="h-4 w-4" /></button>}
          </div>
        ))}
        <button type="button" onClick={() => more(rows.length - 1)} className="ml-7 mt-1 self-start text-[0.8125rem] font-semibold text-brand-600 hover:underline">+ Add another change</button>
      </div>
      <Field label="How did they ask?" className="mt-5">
        <div className="flex flex-wrap gap-1.5">{['Email', 'Phone', 'In person', 'Text'].map((x) => <Chip key={x} on={asked === x} onClick={() => setAsked(x)} className="h-8 px-2.5 text-[0.84375rem]">{x}</Chip>)}</div>
      </Field>
    </Modal>
  )
}

export function EstFollowModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  return (
    <Modal level={level} size="sm" onClose={s.close} title="Log a follow-up" sub="What happened, and when to try again">
      <FollowUpForm onSave={(o) => { estFollowUp(id, o); s.close() }} />
    </Modal>
  )
}

export function EstLostModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  return (
    <Modal level={level} size="sm" onClose={s.close} title="Not going ahead" sub="Why? It’s kept for the record.">
      <div className="flex flex-col gap-1.5">
        {['Went with another installer', 'Price too high', 'Project cancelled', 'No answer'].map((r) => (
          <button key={r} onClick={() => { estLost(id, r); s.closeAll() }} className="rounded-lg border border-line px-3 py-2.5 text-left text-[0.875rem] font-medium text-ink-2 transition hover:border-bad-200 hover:bg-bad-50/50 hover:text-bad-700">{r}</button>
        ))}
      </div>
    </Modal>
  )
}

/** the same job made twice — an estimate on its own, and the project: pick the project, and the estimate goes on it */
function SameJob({ e, onDone }: { e: Estimate; onDone: () => void }) {
  const s = useStore()
  const [q, setQ] = React.useState('')
  const [pick, setPick] = React.useState<string | null>(null)
  const list = sameJobCandidates(s, e.jobId, q).slice(0, 8)
  const to = pick ? s.jobs[pick] : undefined
  const from = s.jobs[e.jobId]
  return (
    <div>
      <p className="text-[0.875rem] leading-snug text-ink-2">Pick the project. The estimate goes on it. Its tasks, files and messages too · and it says the project’s name everywhere: on Today, in the inbox, on the estimate.</p>
      <TextInput className="mt-4" aria-label="Find the project" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Find the project" />
      <div className="mt-3 overflow-hidden rounded-xl border border-line bg-white">
        {list.map(({ j, score }) => (
          <button key={j.id} data-same={j.id} onClick={() => setPick(j.id)} className={cn('flex w-full items-center gap-3 border-t border-line-2 px-4 py-2.5 text-left transition first:border-t-0 row-hover', pick === j.id && 'bg-brand-50/60')}>
            <span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2', pick === j.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white')}>{pick === j.id && <Check className="h-3 w-3" strokeWidth={3} />}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.90625rem] font-semibold text-ink">{j.name}{score >= 2 && <span className="ml-2 rounded-full bg-ok-50 px-1.5 py-px text-[0.6875rem] font-semibold text-ok-700">Looks like the one</span>}</span>
              <span className="block truncate text-[0.78125rem] text-muted">{[j.client, j.address].filter(Boolean).join(' · ')}</span>
            </span>
          </button>
        ))}
        {!list.length && <div className="px-4 py-6 text-center text-[0.84375rem] text-muted">No project like that.</div>}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
        <Button variant="primary" icon={<ArrowRight />} disabled={!to} onClick={() => { if (to) { moveEstimateTo(e.id, to.id); onDone() } }}>{to ? `Put it on ${to.name}` : 'Pick the project'}</Button>
      </div>
      {from && <p className="mt-3 text-[0.78125rem] text-muted">“{from.name}” goes away. It was the same job.</p>}
    </div>
  )
}

/** (Dec 15) the win rate, one tap: its window (on the button, what was read last) */
function WinRateButton() {
  const s = useStore()
  const rate = useWinRate()
  return <Button icon={<Percent />} onClick={() => s.open({ t: 'winrate' })} data-win-rate-open>{rate != null ? `Win rate · ${rate}%` : 'Win rate'}</Button>
}
