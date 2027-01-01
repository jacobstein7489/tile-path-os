/* (Dec 25, Jacob: "I want all estimates to come into the system from QuickBooks… Should mirror QuickBooks.") Once
 * QuickBooks is connected, estimates are QuickBooks' own, read by themselves: each one's number, its customer, its date,
 * what it comes to, and where it stands there in QuickBooks' own words (Pending, Accepted, Closed, Rejected). Read when a
 * page opens and every few minutes after; nothing typed in by hand, nothing in QuickBooks changes.
 * (Dec 25, 13:28: "where are the estimates?… duplicate of everything… as you open it up, it looks terrible… once you go
 * into the job, you don't have the estimate") one estimate opens the same way from everywhere — the Estimates page, a
 * project's facts, its Billing — like the estimate in QuickBooks: whose, its number, its date, where it stands, its
 * lines, its total. */
import * as React from 'react'
import { ExternalLink, ChevronLeft, Building2, FolderPlus, FilePen, Ruler, Send, Clock } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { fmtMoney, type Job } from '@/tileos/data/model'
import { Modal, Menu, MenuItem } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { md } from '@/tileos/lib/today'
import { qbEstimatesAll, qbEstimatesCached, qbEstimatesKept, estStanding, matchScore, surelyFor, fitOf, type QbEst, QB_EST_CHANGED, QB_EST_MARKED } from './qbscope'
import type { QbEstLine } from '@/lib/quickbooks'
import { headParts, isDash, isHeading, WHOLE } from '@/lib/estheads'
import { onlySays } from '@/lib/memo'
import { qbLive } from './qbsync'
import { EstShell, EstWork, type Sum, type WorkRoom } from './estlook'
import { useSales, placesOf, standOf, standKey } from './reportsales'
import { EstStatus, moveEst } from './qbwon'
import { blankPO, TRY } from './poest'
import { PayLine, TryButton, useEstPay } from './estpay'

export type QbCat = 'sent' | 'approved' | 'lost'
/** where it stands in QuickBooks, in the Estimates page's boxes: Pending approval, Approved (Accepted or Closed), Lost */
export const qbCat = (e: Pick<QbEst, 'status'>): QbCat => { const st = estStanding(e); return st === 'approved' ? 'approved' : st === 'rejected' ? 'lost' : 'sent' }
/** QuickBooks' own word for where it stands: Pending, Accepted, Closed, Rejected */
export const qbWord = (e: Pick<QbEst, 'status'>) => {
  const st = (e.status || '').trim().toLowerCase()
  if (!st) return 'Pending'
  return st === 'converted' ? 'Closed' : st[0].toUpperCase() + st.slice(1)
}
/** "Acme Builders:12 Maple Place Lot 1.04" → its job, "12 Maple Place Lot 1.04"; and whose it is, "Acme Builders" */
export const qbName = (e: Pick<QbEst, 'customer'>) => { const p = e.customer.split(':').map((x) => x.trim()).filter(Boolean); return { name: p[p.length - 1] || e.customer, of: p.length > 1 ? p[0] : '' } }
/** the project it's for (its name or address on it). `own`: only when the job on it is that project's name — not just the
 *  customer over it ("Millennium:Millennium Fireplace" isn't surely Millennium's) */
export function qbJobOf(s: Pick<Store, 'jobs'>, e: QbEst, own = false): Job | undefined {
  let best: { j: Job; n: number } | undefined
  for (const j of Object.values(s.jobs)) { if (!surelyFor(j, e, s.jobs)) continue; const f = fitOf(j, e); if (own && f < 2) continue; const n = f * 100 + matchScore(j, e); if (!best || n > best.n) best = { j, n } }
  return best?.j
}
/** a project's estimates in QuickBooks (surely its: its name or its address on them), the newest first */
export const qbOfJob = (job: Pick<Job, 'name' | 'address' | 'client'>, list: QbEst[]) =>
  list.filter((e) => surelyFor(job, e)).sort((a, b) => b.date.localeCompare(a.date) || Number(b.id) - Number(a.id))
/** its own page in QuickBooks */
export const qbLink = (e: Pick<QbEst, 'id'>) => `https://app.qbo.intuit.com/app/estimate?txnId=${encodeURIComponent(e.id)}`
/** (Dec 26, 22:20, Jacob: "you can have December 24, you don't know which year") a day, always with its year: "Dec 24, 2026" */
export const qbDay = (iso: string) => (iso ? `${md(iso)}, ${iso.slice(0, 4)}` : '')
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
    /* a status just changed here: shown right away */
    const marked = () => { const l = qbEstimatesCached(); if (l) setSt((x) => (x.state === 'ok' ? { ...x, list: l } : x)) }
    window.addEventListener(QB_EST_CHANGED, changed)
    window.addEventListener(QB_EST_MARKED, marked)
    return () => { gone = true; if (wait) clearInterval(wait); clearInterval(again); window.removeEventListener(QB_EST_CHANGED, changed); window.removeEventListener(QB_EST_MARKED, marked) }
  }, [load])
  return { ...st, refresh: () => { load(true) } }
}

/** money the way QuickBooks writes it, cents and all — less than nothing with its minus first: "-$340.00" */
const money = (n: number) => (n < 0 ? `-${fmtMoney(-n, { cents: true })}` : fmtMoney(n, { cents: true }))
/** a heading, in the estimate's own words, without the dash some start with */
const headSaid = (t: string) => t.trim().replace(/\s+/g, ' ').replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '')
/** (Dec 25, Jacob's 12 Elm St: "LAUNDRY ROOM · - · 1") a room's name written as a line — QuickBooks' "-" item, or
 *  a line in capitals with no price — is the band over the lines under it, not a line with a dash and a 1.
 *  (Dec 28) Which ones are: lib/estheads */
export const isRoomLine = (l: QbEstLine) => isHeading(l)
/** what an estimate is for, in a few words: its rooms ("Powder room, Laundry room and 2 more"), else its floors, else its
 *  first lines */
export function qbWhat(x: Pick<QbEst, 'lines'>): string {
  const once = (l: string[]) => Array.from(new Set(l.filter(Boolean)))
  const rooms = qbRooms(x)
  const names = once(rooms.map((r) => (r.name && r.name !== WHOLE ? calm(headParts(r.name).name) : '')))
  const all = names.length ? names : once(rooms.map((r) => r.floor || '')).length ? once(rooms.map((r) => r.floor || '')) : once(x.lines.filter((l) => l.amount || l.desc).map((l) => calm((l.desc || l.item || '').split('\n')[0].trim())))
  return all.slice(0, 3).join(', ') + (all.length > 3 ? ` and ${all.length - 3} more` : '')
}
/** where a job can stand: QuickBooks' Pending, Accepted, Rejected say three of them; a revision asked for only Tile OS
 *  knows */
export type StandCat = 'sent' | 'revision' | 'approved' | 'lost'
/** where one estimate is, in one word and its own soft color — the word says it, not a little icon to guess at */
export type TagCat = StandCat | 'request' | 'estimating' | 'quiet' | 'bad' | 'repair' | 'done'
export const TAG: Record<TagCat, { word: string; bg: string; fg: string }> = {
  sent: { word: 'Pending', bg: '#e6f3f8', fg: '#176b87' },
  revision: { word: 'Revision needed', bg: '#fbf2e2', fg: '#94590a' },
  approved: { word: 'Approved', bg: '#e4f2ea', fg: '#1d7043' },
  lost: { word: 'Lost', bg: '#fbeae8', fg: '#b02a1e' },
  request: { word: 'New request', bg: '#f1eefb', fg: '#5a45b5' },
  estimating: { word: 'Estimating', bg: '#eaf0fc', fg: '#2650cf' },
  /* nothing to say yes or no to: no answer in six months, no estimate made */
  quiet: { word: 'No answer', bg: '#eeeae3', fg: '#5d594f' },
  bad: { word: 'Not in QuickBooks', bg: '#fbeae8', fg: '#b02a1e' },
  /* a project's own two: a repair, and one that's finished */
  repair: { word: 'Repair', bg: '#fbecf1', fg: '#a02c50' },
  done: { word: 'Completed', bg: '#e7f4f2', fg: '#176b61' },
}
/** (Dec 26, 18:23, Jacob: "one is bigger, one is smaller. I don't care if the words are big or small. Everything needs to be
 *  consistent") the same word in the same color everywhere, and every one the same size, whatever the word */
export function EstTag({ cat, word, right }: { cat: TagCat; word?: string; /** a small arrow: it can be changed */ right?: React.ReactNode }) {
  return <span className="inline-flex h-7 w-[8.25rem] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full text-[0.8125rem] font-medium" style={{ background: TAG[cat].bg, color: TAG[cat].fg }} data-est-tag={cat}>{word || TAG[cat].word}{right}</span>
}
/** money without empty cents: $4,600 — and $4,600.50 when there are some */
const cash = (n: number) => (Math.abs(n * 100 - Math.round(n) * 100) < 0.5 ? (n < 0 ? `-${fmtMoney(-n)}` : fmtMoney(n)) : money(n))
/** an estimate's lines, by room: a room's name (or QuickBooks' group) heads the lines under it */
/** (Dec 25, 15:30, Jacob: "should we split it up by floor, like the scope of work?") a room's name that's a floor
 *  ("1ST FLOOR", "Basement"), or starts with one ("2nd floor - hall bath"): the floor, and the room left over */
const FLOOR_RE = /^((?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|main|ground|lower|upper|attic|top)\s+(?:floor|level|flr?\.?)|basement|bsmt\.?|attic|outside|exterior|upstairs|downstairs|u\/s|d\/s)(?=$|[\s:,\-–—|(])[\s:,\-–—|]*(.*)$/i
/* (Dec 28, 20:56, Jacob: "what does US mean?") the estimator's short ones, in whole words — where they're ours to say (a
   PO's areas). The estimate itself says what he wrote: "U/S" */
const FLOOR_WORDS: Record<string, string> = { 'u/s': 'Upstairs', 'd/s': 'Downstairs', bsmt: 'Basement', 'bsmt.': 'Basement' }
export function floorIn(name: string): { floor: string; room: string } | null {
  const m = FLOOR_RE.exec(name.trim())
  if (!m) return null
  /* (Dec 28) "Basement bathroom", "Outside steps": that's the room's own name, not a floor with rooms under it */
  if (m[2].trim() && /^(basement|bsmt\.?|attic|outside|exterior|upstairs|downstairs|u\/s|d\/s)\s+[a-z0-9(]/i.test(name.trim())) return null
  const up = (t: string) => t.charAt(0).toUpperCase() + t.slice(1), said = m[1].toLowerCase()
  return { floor: FLOOR_WORDS[said] || up(said.replace(/\bflr?\.?$/, 'floor')), room: up(m[2].trim()) }
}
/** a blank line over it ends what's over that, once there's work there (a heading, then a blank: the heading is still for what's under it) */
const ends = (l: QbEstLine, over: QbEstLine[]) => !!l.apart && over.some((y) => y.amount || (y.item && !isDash(y.item)))
export function qbRooms(x: Pick<QbEst, 'lines'>): { /** the room, in the estimate's own words */ name: string; floor?: string; lines: QbEstLine[] }[] {
  const out: { name: string; group?: string; floor?: string; lines: QbEstLine[] }[] = []
  let floor: string | undefined
  for (const l of x.lines.filter((y) => y.amount || y.desc)) {
    if (isRoomLine(l)) {
      /* (Dec 30) "MARBLE" right under a room's name: about the room, not a room of its own */
      const up = out[out.length - 1]
      if (up?.name && !up.lines.some((y) => y.amount || (y.item && !isDash(y.item))) && onlySays(l.desc)) { up.lines.push(l); continue }
      const said = headSaid(l.desc), f = floorIn(said)
      if (f) floor = f.floor
      out.push({ name: f ? f.room : said, floor, lines: [] })
      continue
    }
    const last = out[out.length - 1]
    if (l.group ? last?.group !== l.group : !last || last.group) out.push({ name: l.group || '', group: l.group, floor, lines: [l] })
    /* (Dec 31) a blank line over it, and no heading: the room over it is done. It's for the whole job */
    else if (ends(l, last.lines)) out.push({ name: WHOLE, floor: undefined, lines: [l] })
    else last.lines.push(l)
  }
  /* a floor's own heading with nothing right under it: the floor alone says it */
  return out.filter((r) => r.name || r.lines.length)
}
/** (Dec 28, 20:56, Jacob: "make sure it copies exactly from the estimate") an estimate to read: every floor, every room and
 *  every line in its order and in its own words, each room by itself with what it comes to */
export function qbWork(x: Pick<QbEst, 'lines'>, unitOf: (item?: string) => string = () => ''): WorkRoom[] {
  const qtyOf = (l: QbEstLine) => { const u = unitOf(l.item); return l.qty ? `${l.qty.toLocaleString('en-US')}${l.qty !== 1 && u && u !== 'LS' && u !== 'EA' ? ` ${u}` : ''}` : '' }
  const out: (WorkRoom & { group?: string; sum: number; priced: number })[] = []
  const open = (o: Partial<WorkRoom> & { group?: string }) => { out.push({ name: '', lines: [], sum: 0, priced: 0, ...o }) }
  for (const l of x.lines.filter((y) => y.amount || y.desc || y.item)) {
    if (isRoomLine(l)) {
      const said = headSaid(l.desc), f = floorIn(said)
      if (f && !f.room) open({ floor: said })
      else { const h = headParts(said), last = out[out.length - 1]; if (last && !last.name && !last.lines.length && !last.group) { last.name = h.name; last.more = h.more } else open(h) }
      continue
    }
    const last = out[out.length - 1]
    if (l.group ? last?.group !== l.group : !last || last.group) open({ name: l.group || '', group: l.group })
    else if (l.apart && last.lines.length) open({ whole: true })
    const r = out[out.length - 1]
    r.lines.push({ text: (l.desc || l.item || '').trim(), qty: qtyOf(l), rate: l.rate ? cash(l.rate) : undefined, amount: l.amount ? cash(l.amount) : undefined })
    if (l.amount) { r.sum += l.amount; r.priced++ }
  }
  return out.map((r) => ({ ...r, total: r.priced > 1 ? cash(r.sum) : undefined }))
}
const ALL_GRID = 'grid grid-cols-[6.5rem_minmax(0,1fr)_8.25rem_6rem] items-center gap-x-6 py-3 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-start max-sm:gap-y-2'
/* a phone's two buttons at the foot: what's next is the wide one */
const NEXT = 'max-sm:grow-[999]'
const LINK_BTN = 'inline-flex h-10 items-center justify-center gap-2 rounded-[0.625rem] bg-brand-600 px-4 text-[0.875rem] font-semibold text-white transition-colors hover:bg-brand-700'
/** words all in capitals, calmer: "TILE TUB PLATFORM AND FACE" → "Tile tub platform and face" */
export const calm = (t: string) => (/[A-Z]{3}/.test(t) && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t)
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
  React.useEffect(() => {
    void qbEstimatesAll(false).then((r) => setAll((x) => (r.ok ? r.list : x || null)))
    /* its status, changed here: the window stays and says it */
    const marked = () => setAll((x) => qbEstimatesCached() || x)
    window.addEventListener(QB_EST_MARKED, marked)
    return () => window.removeEventListener(QB_EST_MARKED, marked)
  }, [])
  const e = all === undefined ? undefined : all?.find((x) => x.id === cur) || null
  const sib = (ids || []).map((x) => all?.find((y) => y.id === x)).filter((x): x is QbEst => !!x)
  const many = sib.length > 1
  const showList = listing && many
  /* whose it is and the job, the way QuickBooks files them (the customer it's under is the builder) */
  const sales = useSales((x) => x.sales)
  const pl = sales ? placesOf(sales) : null
  const nm = e ? (pl ? { name: pl.job(e.customerId, e.customer), of: pl.builder(e.customerId, e.customer) } : qbName(e)) : { name: 'Estimate', of: '' }
  const job = e ? qbJobOf(s, e) : undefined
  /* this estimate's own word: QuickBooks' — and Revision needed, set here */
  const tagOf = (x: QbEst): StandCat => (standOf(s, standKey(pl, x.customerId, x.id), x) ? 'revision' : qbCat(x))
  const now = e ? tagOf(e) : 'sent'
  const ours = s.estimates.find((x) => x.qb?.id === cur)
  /* a job's estimates: what's approved in all, and what's still waiting */
  const sumOf = (c: QbCat) => sib.filter((x) => qbCat(x) === c).reduce((n, x) => n + x.total, 0)
  /* (Dec 26, 22:20, Jacob: "It asked me right away to make a PO… I want to come back") one button, what's next for this one: a
     yes, the revision, its PO (made from this estimate alone) — or the PO it has. Where it stands is changed on its tag */
  const [busy, setBusy] = React.useState(false)
  const move = (then?: 'po' | 'job') => { if (!e || busy) return; setBusy(true); void moveEst(e, 'approved', { now, then }).finally(() => setBusy(false)) }
  const own = e ? qbJobOf(s, e, true) : undefined
  const makes = ['owner', 'pm', 'office'].includes(s.role)
  const po = e && own ? [...s.ipos].reverse().find((p) => p.jobId === own.id && !blankPO(p) && (p.ests ? p.ests.includes(e.id) : true)) : undefined
  /* (Dec 25, 15:54, Jacob: "edit or revise it here") changed right here, in the same window. Halfway through already: on with
     it. Made here and not sent yet: that's what's next */
  const pay = useEstPay(e, own)
  const canWrite = !!e && ['owner', 'pm', 'office', 'estimator'].includes(s.role) && !!REAL.qb?.openEstimate && !/^(closed|converted)$/i.test(e.status || '')
  const half = !!e && !!s.estDrafts?.[e.id]
  const write = () => { if (e) s.swap({ t: 'estwrite', qb: e.id, ids }) }
  const mail = () => { if (e) s.open({ t: 'estmail', id: e.id }) }
  const unsent = now === 'sent' && !!ours?.qb?.id && !ours.qb.emailed
  /* opened from its PO: that one is right under it, to go back to */
  const over = ['book', 'ipo'].includes(s.modals[level - 1]?.t || '')
  const toPo = (w: { t: string; [k: string]: unknown }) => (over ? s.close() : s.open(w))
  const next = !e || !(makes || (canWrite && (half || now === 'revision'))) ? null
    : canWrite && half ? <Button variant="primary" onClick={write} className={NEXT} data-qb-est-write>Continue editing</Button>
    : canWrite && makes && unsent ? <Button variant="primary" onClick={mail} className={NEXT} data-qb-est-send>Send</Button>
    : now === 'sent' ? <Button variant="primary" disabled={busy} onClick={() => move()} className={NEXT} data-qb-est-won>{busy ? 'Saving' : 'Mark approved'}</Button>
      : now === 'revision' ? (canWrite ? <Button variant="primary" onClick={write} className={NEXT} data-qb-est-write>Revise</Button> : <a href={qbLink(e)} target="_blank" rel="noopener noreferrer" className={cn(LINK_BTN, NEXT)}><ExternalLink className="h-4 w-4" />Revise in QuickBooks</a>)
        : now !== 'approved' ? null
          : po ? <Button variant="primary" onClick={() => toPo({ t: 'ipo', id: po.id })} className={NEXT} data-qb-est-po={po.id}>Open PO</Button>
            : <Button variant="primary" disabled={busy} onClick={() => (own || over ? toPo({ t: 'book', jobId: own?.id, ests: [e.id] }) : move('po'))} className={NEXT} data-qb-est-makepo>Create PO</Button>
  /* (Dec 30, 18:47, Jacob: "someone asks for a discount… is it possible or not?") its PO, with the discount to type in. Invoiced or lost:
     nothing to take off any more */
  const live = po && po.status !== 'Rejected' ? po : undefined
  const tries = !!e && makes && !over && now !== 'lost' && e.total > 0 && !/^(closed|converted)$/i.test(e.status || '')
  const tryCut = () => { if (e) s.open(live ? { t: 'ipo', id: live.id, cut: true } : { t: 'book', jobId: own?.id || TRY + e.id, ests: [e.id], cut: true }) }
  const more = e && !showList && (pay || tries) ? <div className="flex flex-col gap-3">{pay && <PayLine pay={pay} />}{tries && <TryButton onClick={tryCut} />}</div> : undefined
  const toJob = (id: string) => { s.closeAll(); s.go({ page: 'job', id }) }
  /* how many, with the item's unit: "111 SF" */
  /* a job's estimates: what's approved in all, and what's still waiting */
  const sums: Sum[] = !e ? [] : showList
    ? [['Approved', sumOf('approved')], ['Pending', sumOf('sent')], ['Lost', sumOf('approved') + sumOf('sent') ? 0 : sumOf('lost')]].flatMap(([label, n]) => (n ? [{ label: label as string, text: cash(n as number) }] : []))
    : [{ label: 'Total', text: cash(e.total) }]
  const tagNow = e && !showList ? <span data-qb-est-state={now}><EstStatus e={e} now={now} align="start" /></span> : undefined
  const back = many && !showList ? (dark?: boolean) => (
    <button type="button" onClick={() => setListing(true)} className={cn('mb-1.5 inline-flex items-center gap-1 rounded-md text-[0.875rem] font-medium transition-colors', dark ? 'text-forest-200 hover:text-white' : 'text-muted hover:text-brand-700')} data-qb-est-back>
      <ChevronLeft className="-ml-1 h-4 w-4" aria-hidden />All {sib.length} estimates
    </button>
  ) : undefined
  const work = e ? qbWork(e, (it) => s.items.find((i) => i.qb === it || i.name === it)?.unit || '') : []
  const title = showList ? `${sib.length} estimates` : `Estimate${e?.doc ? ` #${e.doc}` : ''}`
  if (!e) return (
    <Modal level={level} size="sm" onClose={s.close} title={nm.name} inlineClose fit>
      <div className="pb-4 text-[0.9375rem] text-muted" data-qb-est={cur}>{e === undefined ? 'Reading it from QuickBooks' : 'QuickBooks didn’t give this estimate back. It may have been deleted there.'}</div>
    </Modal>
  )
  return (
    <EstShell
      level={level}
      onClose={s.close}
      title={title}
      sub={showList ? undefined : qbDay(e.date)}
      facts={[nm.of !== nm.name ? nm.of : '', showList ? `${sib.length} estimates` : e.doc ? `#${e.doc}` : '', showList ? '' : qbDay(e.date)].filter(Boolean).join(' · ')}
      name={nm.name}
      of={nm.of !== nm.name ? nm.of : ''}
      sums={sums}
      tag={tagNow}
      more={more}
      back={back}
      footer={showList ? (job ? <div className="flex w-full justify-end"><Button onClick={() => toJob(job.id)} className="max-sm:w-full" data-qb-est-job>Open project</Button></div> : undefined) : e ? (
        <div className="flex w-full items-center justify-end gap-2">
          <Menu align="end" width={240} trigger={<Button className="max-sm:grow" data-qb-est-more>More</Button>}>
            {canWrite && !half && now !== 'revision' && <MenuItem icon={<FilePen className="h-4 w-4" />} onSelect={write} data-qb-est-write>Edit</MenuItem>}
            {canWrite && makes && !half && !unsent && now !== 'lost' && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={mail} data-qb-est-send>Send</MenuItem>}
            {job && <MenuItem icon={<Building2 className="h-4 w-4" />} onSelect={() => toJob(job.id)} data-qb-est-job>Open project</MenuItem>}
            {!own && now === 'approved' && makes && <MenuItem icon={<FolderPlus className="h-4 w-4" />} onSelect={() => move('job')} data-qb-est-start>Add to Projects</MenuItem>}
            {ours && <MenuItem icon={<Ruler className="h-4 w-4" />} onSelect={() => s.open({ t: 'estimate', id: ours.id, desk: true })} data-qb-est-ours>Open takeoff</MenuItem>}
            {!!s.estLog?.[e.id]?.length && <MenuItem icon={<Clock className="h-4 w-4" />} onSelect={() => s.open({ t: 'estlog', id: e.id })} data-qb-est-changes>What changed</MenuItem>}
            <MenuItem icon={<ExternalLink className="h-4 w-4" />} onSelect={() => window.open(qbLink(e), '_blank', 'noopener')} data-qb-est-open>Open in QuickBooks</MenuItem>
          </Menu>
          {next}
        </div>
      ) : undefined}
    >
      <div className="flex flex-col gap-5 pb-4 pt-1" data-qb-est={cur}>
        {showList && (
          <>
            <div className="border-t border-forest-200 max-sm:-mt-2 max-sm:border-t-0" data-qb-est-list>
              {sib.map((x) => {
                const go = () => { setCur(x.id); setListing(false) }
                return (
                  <div key={x.id} className="border-b border-line py-1.5 last:border-b-0">
                    <div role="button" tabIndex={0} onClick={go} onKeyDown={(ev) => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) go() }} className={cn(ALL_GRID, 'cursor-pointer rounded-[0.625rem] text-left outline-none transition-colors hover:bg-wash focus-visible:bg-wash sm:-mx-4 sm:px-4')} data-qb-est-item={x.id}>
                      <span className="min-w-0">
                        <span className="block text-[1rem] font-semibold tnum text-ink">{x.doc ? `#${x.doc}` : 'No number'}</span>
                        <span className="block whitespace-nowrap text-[0.8125rem] text-muted">{qbDay(x.date)}</span>
                      </span>
                      <span className="min-w-0 break-words text-[0.9375rem] leading-[1.375rem] text-ink-2 max-sm:col-span-2 max-sm:row-start-2 max-sm:text-[0.875rem]" data-qb-est-what>{qbWhat(x)}</span>
                      <span className="max-sm:hidden"><EstStatus e={x} now={tagOf(x)} align="start" /></span>
                      <span className="text-right text-[1rem] font-semibold tnum text-ink">{cash(x.total)}<span className="mt-1.5 block sm:hidden"><EstStatus e={x} now={tagOf(x)} /></span></span>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
        {!showList && (
          <>
            <div data-qb-est-lines>
              {work.length ? <EstWork rooms={work} /> : <div className="py-8 text-[0.9375rem] text-muted">No lines on it in QuickBooks.</div>}
              {/* a phone: the green top scrolls away, so it's said at the end too */}
              <div className="mt-3 flex items-center justify-between px-3 text-[1.0625rem] font-semibold text-ink sm:hidden"><span>Total</span><span className="tnum">{cash(e.total)}</span></div>
            </div>
            {e.memo && <p className="m-0 whitespace-pre-line break-words text-[0.9375rem] text-ink-2" data-qb-est-memo>{e.memo}</p>}
          </>
        )}
      </div>
    </EstShell>
  )
}
