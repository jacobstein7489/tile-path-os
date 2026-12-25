/* (Dec 25, Jacob: "I want all estimates to come into the system from QuickBooks… Should mirror QuickBooks.") Once
 * QuickBooks is connected, estimates are QuickBooks' own, read by themselves: each one's number, its customer, its date,
 * what it comes to, and where it stands there in QuickBooks' own words (Pending, Accepted, Closed, Rejected). Read when a
 * page opens and every few minutes after; nothing typed in by hand, nothing in QuickBooks changes.
 * (Dec 25, 13:28: "where are the estimates?… duplicate of everything… as you open it up, it looks terrible… once you go
 * into the job, you don't have the estimate") one estimate opens the same way from everywhere — the Estimates page, a
 * project's facts, its Billing — like the estimate in QuickBooks: whose, its number, its date, where it stands, its
 * lines, its total. */
import * as React from 'react'
import { ExternalLink, FileClock, FileCheck2, FileX2, ChevronLeft, Undo2, Check } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { fmtMoney, type Job } from '@/tileos/data/model'
import { Modal, Menu, MenuItem, MenuLabel } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { BC, type BubbleColor } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { md, addDays, TODAY } from '@/tileos/lib/today'
import { qbEstimatesAll, qbEstimatesCached, qbEstimatesKept, estStanding, matchScore, type QbEst, QB_EST_CHANGED } from './qbscope'
import type { QbEstLine } from '@/lib/quickbooks'
import { qbLive } from './qbsync'
import { useSales, placesOf, standOf, standKey } from './reportsales'

export type QbCat = 'sent' | 'approved' | 'lost'
/** where it stands in QuickBooks, in the Estimates page's boxes: Pending approval, Approved (Accepted or Closed), Lost */
export const qbCat = (e: Pick<QbEst, 'status'>): QbCat => { const st = estStanding(e); return st === 'approved' ? 'approved' : st === 'rejected' ? 'lost' : 'sent' }
/** QuickBooks' own word for where it stands: Pending, Accepted, Closed, Rejected */
export const qbWord = (e: Pick<QbEst, 'status'>) => {
  const st = (e.status || '').trim().toLowerCase()
  if (!st) return 'Pending'
  return st === 'converted' ? 'Closed' : st[0].toUpperCase() + st.slice(1)
}
/** each box's little icon and color — the same on a line, in a window and on the box */
export const QB_MARK: Record<QbCat, { icon: React.ReactNode; color: BubbleColor }> = {
  sent: { icon: <FileClock />, color: 'cyan' },
  approved: { icon: <FileCheck2 />, color: 'green' },
  lost: { icon: <FileX2 />, color: 'slate' },
}
/** the last twelve months: where QuickBooks' own list of estimates starts */
export const qbInYear = (e: Pick<QbEst, 'date'>, today = TODAY) => e.date >= addDays(today, -365)
/** "Baron Builders:110 Park Place Lot 1.04" → its job, "110 Park Place Lot 1.04"; and whose it is, "Baron Builders" */
export const qbName = (e: Pick<QbEst, 'customer'>) => { const p = e.customer.split(':').map((x) => x.trim()).filter(Boolean); return { name: p[p.length - 1] || e.customer, of: p.length > 1 ? p[0] : '' } }
/** the project it's for, when it's surely that one (its name or address on it) */
export function qbJobOf(s: Pick<Store, 'jobs'>, e: QbEst): Job | undefined {
  let best: { j: Job; n: number } | undefined
  for (const j of Object.values(s.jobs)) { const n = matchScore(j, e); if (n >= 10 && (!best || n > best.n)) best = { j, n } }
  return best?.j
}
/** a project's estimates in QuickBooks (surely its: its name or its address on them), the newest first */
export const qbOfJob = (job: Pick<Job, 'name' | 'address' | 'client'>, list: QbEst[]) =>
  list.filter((e) => matchScore(job, e) >= 10).sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id))
/** its own page in QuickBooks */
export const qbLink = (e: Pick<QbEst, 'id'>) => `https://app.qbo.intuit.com/app/estimate?txnId=${encodeURIComponent(e.id)}`
/** a day: "Nov 18" — another year: "Nov 18, 2025" */
export const qbDay = (iso: string) => (!iso ? '' : iso.slice(0, 4) === TODAY.slice(0, 4) ? md(iso) : `${md(iso)}, ${iso.slice(0, 4)}`)
/** its little icon, in its color */
export function QbMark({ cat, className }: { cat: QbCat; className?: string }) {
  return <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center [&_svg]:h-4 [&_svg]:w-4', className)} style={{ color: BC[QB_MARK[cat].color].solid }} aria-hidden data-qb-mark={cat}>{QB_MARK[cat].icon}</span>
}

export type QbList = { state: 'off' | 'loading' | 'ok' | 'error'; list: QbEst[]; why?: string; detail?: string; refresh: () => void }
/* the last answer, so a page opened again starts where it was (no flash of the other list) */
let lastState: QbList['state'] = 'off'
/** QuickBooks' estimates, read when a page opens (kept ten minutes for every page that asks) and again every five
 *  minutes while it's open, and right after one goes in from Tile OS. Not connected: 'off' */
export function useQbEstimates(): QbList {
  const [st, setSt] = React.useState<Omit<QbList, 'refresh'>>(() => {
    const fresh = qbEstimatesCached()
    if (fresh) return { state: 'ok', list: fresh }
    return { state: REAL.qb?.estimates && (qbLive() || lastState !== 'off') ? 'loading' : 'off', list: [] }
  })
  const load = React.useCallback((force: boolean) => {
    if (!REAL.qb?.estimates) return false
    setSt((x) => (x.state === 'ok' ? x : { ...x, state: 'loading' }))
    void qbEstimatesAll(force).then((r) => {
      const next: Omit<QbList, 'refresh'> = r.ok ? { state: 'ok', list: r.list } : { state: r.why === 'notconnected' || r.why === 'nokeys' ? 'off' : 'error', list: [], why: r.why, detail: r.detail }
      lastState = next.state
      /* a read again that didn't come through keeps what was read before (never a page that flips over a blip) */
      setSt((x) => (!r.ok && next.state === 'error' && x.state === 'ok' && x.list.length ? x : next))
    })
    return true
  }, [])
  React.useEffect(() => {
    /* what this device read last, right away — QuickBooks' answer takes its place the moment it's in */
    let gone = false
    void qbEstimatesKept().then((l) => { if (!gone && l && REAL.qb?.estimates) setSt((x) => (x.state === 'ok' && x.list.length ? x : { state: 'ok', list: l })) })
    /* the real app connects a moment after it opens: wait for it (half a minute at most) */
    let tries = 0
    let wait: ReturnType<typeof setInterval> | null = null
    if (!load(false)) wait = setInterval(() => { if (load(false) || ++tries > 15) { clearInterval(wait!); wait = null } }, 2000)
    const again = setInterval(() => load(true), 5 * 60e3)
    const changed = () => { load(true) }
    window.addEventListener(QB_EST_CHANGED, changed)
    return () => { gone = true; if (wait) clearInterval(wait); clearInterval(again); window.removeEventListener(QB_EST_CHANGED, changed) }
  }, [load])
  return { ...st, refresh: () => { load(true) } }
}

/** money the way QuickBooks writes it, cents and all — less than nothing with its minus first: "-$340.00" */
const money = (n: number) => (n < 0 ? `-${fmtMoney(-n, { cents: true })}` : fmtMoney(n, { cents: true }))
/** a room's name as a heading: "LAUNDRY ROOM" → "Laundry room" (written in capitals: in sentence case) */
const roomName = (t: string) => { const x = t.trim().replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, ''); return x === x.toUpperCase() ? x.charAt(0) + x.slice(1).toLowerCase() : x }
/** (Dec 25, Jacob's 1764 Kathleen: "LAUNDRY ROOM · - · 1") a room's name written as a line — QuickBooks' "-" item, or
 *  a line in capitals with no price — is the band over the lines under it, not a line with a dash and a 1 */
export const isRoomLine = (l: QbEstLine) => !l.amount && !l.rate && !!(l.desc || '').trim() && ((!!l.item && /^[\s\-–—.]+$/.test(l.item)) || (!l.item && /[A-Z]/.test(l.desc) && l.desc === l.desc.toUpperCase()))
/** what an estimate is for, in a few words: its rooms ("Laundry room · Master shower"), else its first lines */
export function qbWhat(x: Pick<QbEst, 'lines'>): string {
  const ls = x.lines.filter((l) => l.amount || l.desc)
  const rooms = Array.from(new Set([...ls.filter(isRoomLine).map((l) => roomName(l.desc)), ...ls.map((l) => (l.group || '').trim()).filter(Boolean)]))
  if (rooms.length) return rooms.slice(0, 4).join(' · ') + (rooms.length > 4 ? ` · ${rooms.length - 4} more` : '')
  const first = ls.filter((l) => !isRoomLine(l)).map((l) => (l.desc || l.item || '').split('\n')[0].trim()).filter(Boolean)
  return first.slice(0, 2).join(' · ') + (first.length > 2 ? ` · ${first.length - 2} more lines` : '')
}
/** where a job can stand: QuickBooks' Pending, Accepted, Rejected say three of them; a revision asked for only Tile OS
 *  knows */
export type StandCat = 'sent' | 'revision' | 'approved' | 'lost'
export const STAND_WORD: Record<StandCat, string> = { sent: 'Pending approval', revision: 'Revision needed', approved: 'Approved', lost: 'Lost' }
const STAND_MARK: Record<StandCat, { icon: React.ReactNode; color: BubbleColor }> = { sent: QB_MARK.sent, revision: { icon: <Undo2 />, color: 'amber' }, approved: QB_MARK.approved, lost: QB_MARK.lost }
/** set where a QuickBooks job stands — or, picked the same as QuickBooks says, go back to QuickBooks' word */
export function setStand(cid: string, cat: StandCat | null, newest: Pick<QbEst, 'id' | 'status'>, job: string) {
  const s = useStore.getState()
  const me = meOf(s.role)
  s.commit((st) => {
    st.qbStand = st.qbStand || {}
    if (!cat) delete st.qbStand[cid]
    else st.qbStand[cid] = { cat, by: me, on: TODAY, newest: newest.id, was: newest.status || '' }
  }, cat ? `${job}: ${STAND_WORD[cat]}` : `${job}: as QuickBooks says`, { undo: true })
}
/** (Dec 25, 14:52, Jacob: "90 Bayard is under pending… technically there's still revision needed… I gotta be able to
 *  move things") where the job stands, one tap to move it: Pending approval, Revision needed, Approved, Lost — what
 *  QuickBooks says, marked, and back to it in one tap. It holds until QuickBooks has news */
export function StandPick({ cid, job, newest, qb, own, children, align = 'start' }: { cid: string; job: string; newest: Pick<QbEst, 'id' | 'status'>; /** where QuickBooks puts it */ qb: StandCat; own?: StandCat; children: React.ReactElement; align?: 'start' | 'end' }) {
  const s = useStore()
  /* (Dec 25, 15:09, Jacob: "Approved. I don't think you should allow this") Approved and Lost are QuickBooks' to say;
     here only what QuickBooks has no word for: still pending, but a revision is needed */
  if (qb !== 'sent' || !['owner', 'pm', 'office', 'estimator'].includes(s.role)) return children
  const now = own || qb
  return (
    <Menu align={align} width={290} trigger={children}>
      <MenuLabel>Where it stands</MenuLabel>
      {(['sent', 'revision'] as StandCat[]).map((c) => (
        <MenuItem key={c} icon={<span className="inline-flex h-4 w-4 items-center justify-center [&_svg]:h-4 [&_svg]:w-4" style={{ color: BC[STAND_MARK[c].color].solid }}>{STAND_MARK[c].icon}</span>} checked={now === c} hint={c === qb ? 'What QuickBooks says' : undefined} onSelect={() => setStand(cid, c === qb ? null : c, newest, job)} data-stand-option={c}>{STAND_WORD[c]}</MenuItem>
      ))}
    </Menu>
  )
}
/** its little icon, in its color, for where a job stands */
export function StandMark({ cat }: { cat: StandCat }) {
  return <span className="inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center [&_svg]:h-4 [&_svg]:w-4" style={{ color: BC[STAND_MARK[cat].color].solid }} aria-hidden data-stand-mark={cat}>{STAND_MARK[cat].icon}</span>
}
/** where one estimate is, in one word and its own soft color — the word says it, not a little icon to guess at */
const TAG: Record<StandCat, { word: string; bg: string; fg: string }> = {
  sent: { word: 'Pending', bg: '#e6f3f8', fg: '#176b87' },
  revision: { word: 'Revision needed', bg: '#fbf2e2', fg: '#94590a' },
  approved: { word: 'Approved', bg: '#e4f2ea', fg: '#1d7043' },
  lost: { word: 'Lost', bg: '#eeeae3', fg: '#5d594f' },
}
function EstTag({ cat }: { cat: StandCat }) {
  return <span className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[0.8125rem] font-semibold" style={{ background: TAG[cat].bg, color: TAG[cat].fg }} data-est-tag={cat}>{TAG[cat].word}</span>
}
/** money without empty cents: $4,600 — and $4,600.50 when there are some */
const cash = (n: number) => (Math.abs(n * 100 - Math.round(n) * 100) < 0.5 ? (n < 0 ? `-${fmtMoney(-n)}` : fmtMoney(n)) : money(n))
/** an estimate's lines, by room: a room's name (or QuickBooks' group) heads the lines under it */
/** (Dec 25, 15:30, Jacob: "should we split it up by floor, like the scope of work?") a room's name that's a floor
 *  ("1ST FLOOR", "Basement"), or starts with one ("2nd floor - hall bath"): the floor, and the room left over */
const FLOOR_RE = /^((?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|main|ground|lower|upper|attic|top)\s+(?:floor|level)|basement|attic|outside|exterior)\b[\s:,\-–—|]*(.*)$/i
export function floorIn(name: string): { floor: string; room: string } | null {
  const m = FLOOR_RE.exec(name.trim())
  if (!m) return null
  const up = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
  return { floor: up(m[1].toLowerCase()), room: up(m[2].trim()) }
}
export function qbRooms(x: Pick<QbEst, 'lines'>): { name: string; floor?: string; lines: QbEstLine[] }[] {
  const out: { name: string; group?: string; floor?: string; lines: QbEstLine[] }[] = []
  let floor: string | undefined
  for (const l of x.lines.filter((y) => y.amount || y.desc)) {
    if (isRoomLine(l)) {
      const f = floorIn(roomName(l.desc))
      if (f) floor = f.floor
      out.push({ name: f ? f.room : roomName(l.desc), floor, lines: [] })
      continue
    }
    const last = out[out.length - 1]
    if (l.group ? last?.group !== l.group : !last || last.group) out.push({ name: l.group || '', group: l.group, floor, lines: [l] })
    else last.lines.push(l)
  }
  /* a floor's own heading with nothing right under it: the floor alone says it */
  return out.filter((r) => r.name || r.lines.length)
}
/* the facts on top, each with its name over it — the same as a project's (Customer, Address, Installer, Dates) */
/** the company's green: the same as our own estimate and scope of work */
const GREEN = '#2c4a3e'
const ALL_GRID = 'grid grid-cols-[5rem_6rem_minmax(0,1fr)_9rem_7rem] items-center gap-x-4 px-5'
function TopFact({ name, children }: { name: string; children: React.ReactNode }) {
  return <div className="min-w-0"><dt className="text-[0.75rem] leading-4 text-white/75">{name}</dt><dd className="m-0 mt-0.5 break-words text-[0.9375rem] font-medium leading-6">{children}</dd></div>
}

/** one QuickBooks estimate, read only, the way QuickBooks shows it: whose it is, its number, its date, where it stands,
 *  its lines and its total — QuickBooks' own page and the project it's for one tap away */
export function QbEstWindow({ id, ids, all: startAll, level }: { id: string; /** the job's estimates (the newest first) */ ids?: string[]; /** open on the list of them (from Estimates) */ all?: boolean; level: number }) {
  const s = useStore()
  const [cur, setCur] = React.useState(id)
  /* (Dec 25, 14:49, Jacob: "530 Mark says 2 estimates… you have to toggle between both of them to see what each
     estimate is. Should it open up a little nicer?") a job with more than one: all of them, each by itself, first —
     tap one to see it, and back */
  const [listing, setListing] = React.useState(!!startAll && (ids?.length || 0) > 1)
  const [all, setAll] = React.useState<QbEst[] | null | undefined>(() => qbEstimatesCached() || undefined)
  React.useEffect(() => { void qbEstimatesAll(false).then((r) => setAll((x) => (r.ok ? r.list : x || null))) }, [])
  const e = all === undefined ? undefined : all?.find((x) => x.id === cur) || null
  const sib = (ids || []).map((x) => all?.find((y) => y.id === x)).filter((x): x is QbEst => !!x)
  const many = sib.length > 1
  const showList = listing && many
  /* whose it is and the job, the way QuickBooks files them (the customer it's under is the builder) */
  const sales = useSales((x) => x.sales)
  const pl = sales ? placesOf(sales) : null
  const nm = e ? (pl ? { name: pl.job(e.customerId, e.customer), of: pl.builder(e.customerId, e.customer) } : qbName(e)) : { name: 'Estimate', of: '' }
  const job = e ? qbJobOf(s, e) : undefined
  /* where the job stands: QuickBooks' word for its newest estimate — or where it was moved to here */
  const newest = sib[0] || e || undefined
  const qbStandCat: StandCat = newest ? (qbCat(newest) === 'approved' ? 'approved' : qbCat(newest) === 'lost' ? 'lost' : 'sent') : 'sent'
  const standId = newest ? standKey(pl, newest.customerId, newest.id) : ''
  const own = newest ? standOf(s, standId, newest)?.cat : undefined
  const canMove = qbStandCat === 'sent' && ['owner', 'pm', 'office', 'estimator'].includes(s.role)
  const standNow: StandCat = own || qbStandCat
  /* this estimate's own word: QuickBooks' — and Revision needed, set here, on the newest */
  const tagOf = (x: QbEst): StandCat => (own === 'revision' && x.id === newest?.id ? 'revision' : qbCat(x))
  const ours = s.estimates.find((x) => x.qb?.id === cur)
  const rooms = e ? qbRooms(e) : []
  /* a job's estimates: what's approved in all, and what's still waiting */
  const sumOf = (c: QbCat) => sib.filter((x) => qbCat(x) === c).reduce((n, x) => n + x.total, 0)
  const revise = canMove && e && newest && (showList || e.id === newest.id)
    ? <Button icon={standNow === 'revision' ? <Check /> : <Undo2 />} onClick={() => setStand(standId, standNow === 'revision' ? null : 'revision', newest, nm.name)} className="max-sm:w-full" data-qb-est-revise>{standNow === 'revision' ? 'Revision done' : 'Needs a revision'}</Button>
    : null
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title={nm.name}
      inlineClose
      fit
      footer={showList ? (job || revise ? (
        <div className="flex w-full justify-end gap-2 max-sm:flex-col max-sm:items-stretch">
          {revise}
          {job && <Button onClick={() => { s.closeAll(); s.go({ page: 'job', id: job.id }) }} className="max-sm:w-full" data-qb-est-job>Open the project</Button>}
        </div>
      ) : undefined) : e ? (
        <div className="flex w-full flex-wrap items-center justify-end gap-2 max-sm:flex-col-reverse max-sm:items-stretch">
          {revise}
          {ours && <Button onClick={() => s.open({ t: 'estimate', id: ours.id })} className="max-sm:w-full" data-qb-est-ours>Open in Tile OS</Button>}
          {job && <Button onClick={() => { s.closeAll(); s.go({ page: 'job', id: job.id }) }} className="max-sm:w-full" data-qb-est-job>Open the project</Button>}
          <a href={qbLink(e)} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-brand-600 px-5 text-[0.9375rem] font-semibold text-white transition-colors hover:bg-brand-700 max-sm:w-full" data-qb-est-open><ExternalLink className="h-4 w-4" />Open in QuickBooks</a>
        </div>
      ) : undefined}
    >
      <div className="flex flex-col gap-5 pb-4 pt-1" data-qb-est={cur}>
        {e === undefined && <div className="py-6 text-[0.9375rem] text-muted">Reading it from QuickBooks</div>}
        {e === null && <div className="py-6 text-[0.9375rem] text-muted">QuickBooks didn’t give this estimate back. It may have been deleted there.</div>}
        {e && showList && (
          <>
            {/* the job on top: whose it is, what's approved, what's waiting */}
            <dl className="m-0 flex flex-wrap gap-x-12 gap-y-3 rounded-[0.875rem] px-5 py-4 text-white" style={{ background: GREEN }} data-qb-est-facts>
              {nm.of && nm.of !== nm.name && <TopFact name="Customer">{nm.of}</TopFact>}
              {sumOf('approved') > 0 && <TopFact name="Approved"><span className="tnum">{cash(sumOf('approved'))}</span></TopFact>}
              {sumOf('sent') > 0 && <TopFact name="Pending"><span className="tnum">{cash(sumOf('sent'))}</span></TopFact>}
            </dl>
            <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white" data-qb-est-list>
              <div className={cn(ALL_GRID, 'h-10 bg-wash text-[0.8125rem] font-semibold text-ink-2 max-sm:hidden')}><span>No.</span><span>Date</span><span>What it’s for</span><span>Status</span><span className="text-right">Amount</span></div>
              {sib.map((x) => {
                const t = tagOf(x)
                return (
                  <button key={x.id} type="button" onClick={() => { setCur(x.id); setListing(false) }} className="block w-full border-t border-line-2 text-left transition-colors first:border-t-0 hover:bg-wash" data-qb-est-item={x.id}>
                    <span className={cn(ALL_GRID, 'min-h-14 py-2.5 max-sm:hidden', t === 'lost' && 'opacity-60')}>
                      <span className="text-[0.9375rem] font-semibold tnum text-ink">{x.doc ? `#${x.doc}` : 'No number'}</span>
                      <span className="whitespace-nowrap text-[0.875rem] text-ink-2">{qbDay(x.date)}</span>
                      <span className="min-w-0 break-words text-[0.875rem] leading-5 text-muted" data-qb-est-what>{qbWhat(x)}</span>
                      <span><EstTag cat={t} /></span>
                      <span className="text-right text-[0.9375rem] font-semibold tnum text-ink">{cash(x.total)}</span>
                    </span>
                    <span className={cn('block px-4 py-3 sm:hidden', t === 'lost' && 'opacity-60')}>
                      <span className="flex items-baseline justify-between gap-3 text-[0.9375rem] font-semibold tnum text-ink"><span>{x.doc ? `#${x.doc}` : 'No number'}</span><span>{cash(x.total)}</span></span>
                      <span className="mt-1.5 flex items-center justify-between gap-3 text-[0.8125rem] text-muted"><span>{qbDay(x.date)}</span><EstTag cat={t} /></span>
                      {qbWhat(x) && <span className="mt-1 block break-words text-[0.8125rem] text-muted">{qbWhat(x)}</span>}
                    </span>
                  </button>
                )
              })}
            </div>
          </>
        )}
        {e && !showList && (
          <>
            {many && (
              <button type="button" onClick={() => setListing(true)} className="-mb-2 inline-flex items-center gap-1 self-start rounded-md text-[0.875rem] font-medium text-muted transition-colors hover:text-brand-700" data-qb-est-back>
                <ChevronLeft className="h-4 w-4" aria-hidden />All {sib.length} estimates
              </button>
            )}
            {/* (Dec 25, 15:09, Jacob: "can we make our own redesign… it kind of looks like QuickBooks") the estimate as
                ours: whose, its number, its day and what it comes to on the company's green; then the work, room by room */}
            <div className="flex items-end justify-between gap-6 rounded-[0.875rem] px-5 py-4 text-white max-sm:flex-col max-sm:items-stretch max-sm:gap-3" style={{ background: GREEN }}>
              <dl className="m-0 flex flex-wrap gap-x-10 gap-y-3" data-qb-est-facts>
                {nm.of && nm.of !== nm.name && <TopFact name="Customer">{nm.of}</TopFact>}
                <TopFact name="Estimate"><span className="tnum" data-qb-est-no>{e.doc ? `#${e.doc}` : 'No number'}</span></TopFact>
                <TopFact name="Date">{qbDay(e.date)}</TopFact>
                <div><dt className="sr-only">Status</dt><dd className="m-0 pt-2.5 max-sm:pt-0" data-qb-est-state={tagOf(e)}><EstTag cat={tagOf(e)} /></dd></div>
              </dl>
              <div className="shrink-0 text-right max-sm:text-left">
                <div className="text-[0.75rem] leading-4 text-white/75">Total</div>
                <div className="mt-1 font-display text-[2rem] font-bold leading-none tracking-[-0.02em] tnum" data-qb-est-total>{cash(e.total)}</div>
              </div>
            </div>
            <div className="flex flex-col gap-5" data-qb-est-lines>
              {!rooms.length && <div className="text-[0.9375rem] text-muted">No lines on it in QuickBooks.</div>}
              {rooms.map((r, i) => (
                <section key={i} data-qb-est-section>
                  {r.floor && r.floor !== rooms[i - 1]?.floor && <h2 className="m-0 mb-3 border-b border-line pb-2 font-display text-[1.25rem] font-bold tracking-[-0.01em] text-ink" data-qb-est-floor>{r.floor}</h2>}
                  {r.name && <h3 className="m-0 mb-2 text-[1.0625rem] font-semibold text-ink" data-qb-est-room>{r.name}</h3>}
                  {r.lines.length > 0 && (
                    <div className="overflow-hidden rounded-[0.875rem] border border-line bg-white">
                      {r.lines.map((l, k) => (
                        <div key={k} className="grid grid-cols-[minmax(0,1fr)_7.5rem_6.5rem] items-baseline gap-x-4 border-t border-line-2 px-5 py-3 text-[0.9375rem] first:border-t-0 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:px-4" data-qb-est-line>
                          <span className="min-w-0 whitespace-pre-line break-words leading-[1.375rem] text-ink">{l.desc || l.item}</span>
                          {/* how many, only when it says something (not every line's "1") */}
                          <span className="whitespace-nowrap text-right tnum text-muted max-sm:col-start-1 max-sm:row-start-2 max-sm:text-left max-sm:text-[0.8125rem]">{l.qty && l.qty !== 1 ? (l.rate ? `${l.qty.toLocaleString('en-US')} × ${cash(l.rate)}` : `Qty ${l.qty.toLocaleString('en-US')}`) : ''}</span>
                          <span className="text-right font-medium tnum text-ink max-sm:col-start-2 max-sm:row-start-1">{l.amount ? cash(l.amount) : ''}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              ))}
            </div>
            {e.memo && <p className="m-0 whitespace-pre-line break-words text-[0.9375rem] text-ink-2" data-qb-est-memo>{e.memo}</p>}
          </>
        )}
      </div>
    </Modal>
  )
}
