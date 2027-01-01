/* (Dec 28, 19:19, Jacob, with two pictures: "this screen can use some help. I don't like the format… you don't know which one
 * you selected… it's like white, you don't see the areas properly… see the estimate and see the PO and have a bulk option…
 * make sure it's beautiful, nicely put together") An installer's PO, being made and out, in one kind of window: the job and
 * who gets it on Cobblestone's green, the work beside it area by area. What's typed is kept by itself, his prices too.
 * (Jan 1, 11:48, Jacob: "needs to be a little cleaner. Too much going on. On the edit view, on the preview") Each thing is there once, and only
 * what's needed now: the installers are a list while one is picked, and after that a tap on his name; his pay is big on the green; what's
 * used now and then (bulk edit, a discount, the estimate on every line) is under ···; the button at the bottom is what's next */
import * as React from 'react'
import { AlignLeft, BadgePercent, Building2, Check, ChevronDown, Clock, Eye, EyeOff, FilePen, FileText, MoreHorizontal, Save, Send, SlidersHorizontal, Trash2, XCircle, Download } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { SearchSelect } from '@/tileos/components/ui/select'
import { Menu, MenuItem, MenuLabel, MenuSep } from '@/tileos/components/ui/overlay'
import { askDelete, askSure } from '@/tileos/components/ui/sure'
import { cn, peekPO } from '@/tileos/lib/utils'
import { showPop } from '@/tileos/lib/pop'
import { shiftText, TODAY, addDays, md } from '@/tileos/lib/today'
import { dayHere } from '@/lib/wajob'
import { REAL } from '@/tileos/lib/save'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import type { Ask, IPO, IPOLine } from '@/tileos/data/field'
import { ActivityRow } from './activity'
import { answerIPO, sendDraftIPO, bookInstaller, leftLines, addLines, livePOs, setIPOLines, deleteIPO, dropDraft, changeDraft, crewRate } from './flows2'
import { installerEmails } from './mailout'
import { moveEst, whose } from './qbwon'
import { phoneOf } from './ordered'
import { PhoneInput, isPhone } from './reach'
import { isGoing, NO_VENDOR, OFFLINE, pickVendor, pushIPO, vendorChoices } from './qbpo'
import { useQb } from './qbsync'
import { crewFree } from './upcoming'
import { billCash, billedOn, BILL_TAG, hisPos } from './crewbills'
import { weekSaid } from '@/lib/crewbill'
import { SumBar } from './greenwin'
import { ipoTotal, poRatio, soldOf, LABOR_LINE } from './poratio'
import { poFromEstimates, jobEsts, freeEsts, sameWork, blankPO, outOfRooms, withFloors, withFree, isFree, payKey, standIn, TRY } from './poest'
import { noPriceYet } from '@/lib/unpaid'
import { asItWas, besideEst, byPct, keyed, linesWith, changed, editsFrom, noEdits, keepWork, wasOf, workKey, draftOf, type Edits, type Row as WorkRow } from './podraft'
import { useQbEstimates, qbJobOf, qbName, qbWhat, EstTag } from './qbestlist'
import { qbEstimatesCached, pendingFor, estStanding, type QbEst } from './qbscope'
import { askOf, can, ipoStatus, linesOf, oneStand } from './postand'
import { poStarts } from './postarts'
import { sendToCheck, checkFromMine, checkMsg, deliverCheck, withHim, sentBack, looksItOver } from './pocheck'
import { askInstallers, deliverAsk, giveJob, closeAsk } from './poask'
import { crewHas, fillCrewPrices, keepPays, unlearn } from './crewprices'
import { stoneOf, type BulkDone, type BulkHow, type BulkWhat } from './pobulk'
import { BulkBar, CrewPick, GreenTabs, KeptBar, MissingPrices, PayFoot, PoAreas, PoShell, PoSum, Said, type CrewRow, type Kept, type Typed } from './poview'
import { SeePo, SendAsk, SendPo } from './sendpo'
import { poGot, poStuck } from './waline'
import { SendButton, useHand, useReady, type OwnMsg } from './ownwa'
import { CheckerSaid } from './pochanges'
import { PoTalk, talks } from './potalkui'
import type { Gone, TalkDone, TalkOn } from './potalk'
import { leastFor, pctOff, type Cut } from './trycut'
import { TryCut, useTry } from './trycutui'
import { byRate, inCents, sumOf } from '@/lib/poline'
import { savePoPdf } from './popaper'
import { ratesOn, whereFrom } from './hisprice'

/* a phone's two buttons at the foot: side by side when they fit (what's next is the wide one), else each the whole line */
const ALSO = 'max-sm:grow'
const NEXT = 'max-sm:grow-[999]'
/* …and when there are two of them on it, no little pictures: the words are what fits */
const FOOT = 'max-sm:px-3.5 max-sm:[&_svg]:hidden'
const DELETE = 'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg pr-3 text-[0.9375rem] font-semibold text-bad-600 hover:underline'
/** one line on top of a PO: something to put right, and the button that does it */
const WARN_ROW = 'mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[0.875rem] bg-warn-50 px-4 py-3 text-[0.9375rem] leading-snug text-ink'
const QUIET = 'shrink-0 text-[0.9375rem] font-medium text-brand-700 hover:underline'
const sameName = (a?: string, b?: string) => !!a && !!b && a.toLowerCase().replace(/[^a-z0-9]+/g, '') === b.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** shown or not, the way it was left on this device: the customer's price on every line, beside his (Jan 1: an area's is always there; each
 *  line's, once it's asked for) · (Dec 30, 20:34) all of the estimate's memo, not only what matters in it */
const BESIDE = 'tileos-po-each', MEMO = 'tileos-po-memo'
function useLeft(key: string, start: boolean): [boolean, () => void] {
  const [on, setOn] = React.useState(() => { try { const v = localStorage.getItem(key); return v ? v === '1' : start } catch { return start } })
  return [on, () => { try { localStorage.setItem(key, on ? '0' : '1') } catch { /* only for now, then */ } setOn(!on) }]
}
const useEach = () => useLeft(BESIDE, false)
const useMemoWhole = () => useLeft(MEMO, false)
/* his window's tools: quiet, one height, level with its name (a phone: at the end of where it stands) */
const TOOL = 'h-9 min-h-9 rounded-full px-3.5 text-[0.875rem] max-lg:h-10 max-lg:min-h-10 max-lg:px-5 max-lg:text-[0.9375rem] max-md:h-10 max-md:min-h-10 max-md:rounded-full max-sm:[&_svg]:hidden'
/** the rest that can be done, in one place on both windows: what changes it, what can be seen, what it's from, and (`children`) its own */
function MoreTools({ onBulk, onTry, on, onFlip, memo, onMemo, est, lead, children, mark }: { onBulk?: () => void; /** a discount tried on its estimate */ onTry?: () => void; /** the estimate's price is on every line */ on?: boolean; onFlip?: () => void; /** all of its memo is */ memo?: boolean; /** (none of its lines has one: not offered) */ onMemo?: () => void; /** opens it */ est?: () => void; /** first */ lead?: React.ReactNode; children?: React.ReactNode; mark?: Record<`data-${string}`, string> }) {
  const see = est || onFlip || onMemo
  return (
    <Menu align="end" width={270} trigger={<button type="button" aria-label="More" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-wash-2 text-ink-2 outline-none transition-colors hover:bg-wash-3 focus-visible:ring-2 focus-visible:ring-brand-100 max-lg:h-10 max-lg:w-10" data-po-more data-po-beside={on == null ? undefined : on ? '1' : '0'} {...mark}><MoreHorizontal className="h-4 w-4" /></button>}>
      {lead}
      {onBulk && <MenuItem icon={<SlidersHorizontal className="h-4 w-4" />} onSelect={onBulk} data-po-bulk-open>Bulk edit</MenuItem>}
      {onTry && <MenuItem icon={<BadgePercent className="h-4 w-4" />} onSelect={onTry} data-cut-open>Try a discount</MenuItem>}
      {(lead || onBulk || onTry) && see && <MenuSep />}
      {est && <MenuItem icon={<FileText className="h-4 w-4" />} onSelect={est} data-po-est>Open the estimate</MenuItem>}
      {onFlip && <MenuItem icon={on ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />} onSelect={onFlip} data-po-beside-flip>{on ? 'Hide the estimate on each line' : 'Show the estimate on each line'}</MenuItem>}
      {onMemo && <MenuItem icon={<AlignLeft className="h-4 w-4" />} onSelect={onMemo} data-po-memo-flip={memo ? '1' : '0'}>{memo ? 'Show only what matters in the memo' : 'Show the whole memo'}</MenuItem>}
      {children}
    </Menu>
  )
}
/** (Dec 29, 10:16, Jacob: "you should have like preview. You should see what it's going to look like before you send it") */
const PreviewButton = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => <Button icon={<Eye />} className={TOOL} disabled={disabled} onClick={onClick} data-po-preview>Preview</Button>

/* ---------------- what's typed is kept ---------------- */
/** (Dec 28, 19:19, Jacob: "The rates and stuff, once I put it in, it should be saved, right?" · Dec 31, 16:57: "Why didn't the prices
 *  save? It doesn't make sense") a rate on his PO is his price from now on, and it says so, with "Only this PO" beside it. One room
 *  paid another way than the rest (or work that has no pay): that's asked. `pin`: this PO keeps what it shows when his price goes back */
function useKept(crew: PersonKey | undefined, o: { /** its number, or the one it will have */ po?: string; pin?: (items: string[]) => void } = {}) {
  const s = useStore()
  const [k, setK] = React.useState<(Kept & { back?: () => void; /** his prices the way they were */ unsave?: () => void }) | null>(null)
  const nameOf = (id: string, l?: IPOLine) => s.items.find((i) => i.id === id)?.name || l?.item || 'this'
  const mine = k?.crew === crew ? k : null
  /* what puts each saved price back, once: from the bar, or (the changes thrown away) all of them */
  const saves = React.useRef<(() => void)[]>([])
  const putBack = (f: () => void) => { let did = false; const one = () => { if (did) return; did = true; f() }; saves.current.push(one); return one }
  /** saved, with what was saved here before it */
  const keepAll = (list: Kept['saved'], more: { did?: string; back?: () => void; ask?: Kept['ask'] } = {}) => {
    if (!crew) return
    const undo = list.length ? putBack(keepPays(crew, list, o.po)) : undefined, was = mine
    const saved = [...(was?.saved || []).filter((x) => !list.some((y) => y.itemId === x.itemId)), ...list]
    setK({ crew, ...more, saved, ask: more.ask || (was?.ask || []).filter((x) => !list.some((y) => y.itemId === x.itemId)), unsave: () => { undo?.(); was?.unsave?.() } })
  }
  /** from now on: his price for it, or (rate 0) no pay for it on any PO */
  const save = (itemId: string, name: string, rate: number) => keepAll([{ itemId, name, rate }])
  /** typed once over the lines, for all of that work he had no price for (or no pay for it) */
  const saveNew = (itemId: string, name: string, rate: number) => { if (crew) setK({ crew, fresh: true, saved: [{ itemId, name, rate }], ask: [], unsave: putBack(keepPays(crew, [{ itemId, rate }], rate ? o.po : undefined)) }) }
  const near = (a: number, b: number) => Math.abs(a - b) < 0.005
  const learn = (l: IPOLine | undefined, what: Typed['what'], ls: IPOLine[]) => {
    if (!crew || !l?.itemId || what === 'qty') return
    const st = useStore.getState(), itemId = l.itemId, name = nameOf(itemId, l), rate = l.rate || 0, had = crewHas(st, crew, itemId), never = isFree(st, itemId)
    const put = (x?: Kept['ask'][number]) => { const ask = [...(mine?.ask || []).filter((y) => y.itemId !== itemId), ...(x ? [x] : [])]; setK(ask.length || mine?.saved.length ? { crew, saved: mine?.saved || [], unsave: mine?.unsave, ask } : null) }
    /* (Dec 31) no pay for it, on this PO: on every one? */
    if (l.free && !l.amount) return put(never ? undefined : { itemId, name, rate: 0, was: had })
    /* his pay typed in: a price only when it comes out even. Marble is paid more, by itself */
    if (!rate || !l.n || stoneOf(l) || (what === 'pay' && !byRate(l))) return
    if (never) return put({ itemId, name, rate, was: 0 })
    if (what === 'pay' && had) return
    if (near(had, rate)) return put()
    if (!had || near(ratesOn(ls).get(itemId) || 0, rate)) return save(itemId, name, rate)
    put({ itemId, name, rate, was: had })
  }
  /* which of them are his price now, and which are asked: a price most of that work has on this PO is his */
  const sorted = (list: { itemId: string; name: string; rate: number; always?: boolean }[], rows: IPOLine[]) => {
    const st = useStore.getState(), most = ratesOn(rows)
    const all = list.map((x) => ({ ...x, was: crewHas(st, crew!, x.itemId), never: isFree(st, x.itemId) })).filter((x) => (x.rate ? x.never || !near(x.was, x.rate) : !x.never || x.always))
    const now = all.filter((x) => x.always || (!x.never && x.rate > 0 && (!x.was || near(most.get(x.itemId) || 0, x.rate))))
    return { now: now.map(({ itemId, name, rate }) => ({ itemId, name, rate })), ask: all.filter((x) => !now.includes(x)).map((x) => ({ itemId: x.itemId, name: x.name, rate: x.rate, was: x.never ? 0 : x.was })) }
  }
  /** many at once: what it did, and the rate it set for each kind of work */
  const many = (d: BulkDone, how: BulkHow, back: () => void) => {
    if (!crew) return
    const n = d.hit.length, diff = Math.round((d.after - d.before) * 100) / 100
    const did = `${n} ${n === 1 ? 'line' : 'lines'} changed${diff ? `, ${fmtMoney(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'}` : ''}.`
    const kinds = new Map<string, { itemId: string; name: string; rate: number }>()
    if (how === 'rate') d.hit.forEach((i) => { const l = d.rows[i]; if (l.itemId && l.rate && !stoneOf(l)) kinds.set(l.itemId, { itemId: l.itemId, name: nameOf(l.itemId, l), rate: l.rate }) })
    const { now, ask } = sorted([...kinds.values()], d.rows)
    keepAll(now, { did, back, ask })
  }
  /** (Dec 31) said to it: what it did, and the prices that were said */
  const talked = (d: TalkDone, back: () => void) => {
    if (!crew) return
    const { now, ask } = sorted(d.rates, d.rows)
    keepAll(now, { did: d.did, back, ask })
  }
  const undoAll = () => { k?.back?.(); k?.unsave?.(); setK(null) }
  const bar = mine ? (
    <KeptBar k={mine} onClose={() => setK(null)} onUndo={mine.back || mine.fresh ? undoAll : undefined}
      onOnce={() => { o.pin?.(mine.saved.map((x) => x.itemId)); mine.unsave?.(); setK(mine.did || mine.ask.length ? { ...mine, saved: [], unsave: undefined } : null) }}
      onSave={() => { const undo = putBack(keepPays(mine.crew, mine.ask, o.po)), was = mine.unsave; setK({ ...mine, saved: [...mine.saved, ...mine.ask], ask: [], unsave: () => { undo(); was?.() } }) }} />
  ) : null
  return { learn, saveNew, many, talked, bar, /** what was done last can be undone */ undo: mine && (mine.back || mine.unsave) ? undoAll : undefined, hide: () => setK(null), clear: () => { saves.current = []; setK(null) }, /** the changes aren't kept: neither are the prices */ drop: () => { [...saves.current].reverse().forEach((f) => f()); saves.current = []; setK(null) } }
}

/* ================= book the installer: pick him, look over his PO, send it ================= */
/* (Dec 25, 15:51, Jacob: "I can see right away the prices, and I can select, okay, I want this guy, and boom, it goes
 * out, right? But not always I want to go with the cheapest") every installer with his price and when he's free, the PO of
 * the one picked beside them, Send. Nothing is picked for you */
/** one installer PO that isn't out yet: the work, every line of the estimate to look over, and who gets it. Opened from an
 *  estimate, a project, the PO list — or a draft saved for someone, to go on with */
export function BookInstallerModal({ jobId: asked, crew: first, instead: given, ests: from, cut, level }: { /** its project; `try:` and an estimate's id: one with no project yet */ jobId: string; crew?: PersonKey; /** the draft it goes on with, or the one turned down it takes the place of */ instead?: string; /** the estimates it's made from (none said: the newest with no PO yet) */ ests?: string[]; /** opened to try a discount */ cut?: boolean; level: number }) {
  const s0 = useStore()
  const qb = useQbEstimates()
  /* (Dec 30, 18:47, Jacob: "sometimes you want to see an estimate, okay? Right now it's not pulling the items") an estimate that's still
     pending opens the same: its lines, each installer's price, how much of it that is. One with no project yet is only looked at; it's
     approved right here, and the same window goes on with its project */
  const tryId = asked.startsWith(TRY) ? asked.slice(TRY.length) : ''
  const alone = tryId ? qb.list.find((x) => x.id === tryId) : undefined
  const real = alone ? qbJobOf(s0, alone, true)?.id : undefined
  const only = !!tryId && !real
  const { s, jobId } = React.useMemo(() => (alone && only ? standIn(s0, alone, whose(alone)) : { s: s0, jobId: real || asked }), [s0, alone, only, real, asked])
  const job = s.jobs[jobId]
  /* (Dec 29, 13:07, Jacob: "I exited and it didn't save") saved by itself on the way out: this is its draft */
  const [made, setMade] = React.useState('')
  const instead = made || given
  /* (Dec 26, 22:41, Jacob: "who decided it goes for Leo?") nobody, until he's tapped here */
  const [crew, setCrew] = React.useState<PersonKey | undefined>(first)
  const [num, setNum] = React.useState('')
  /* saved for someone, not sent: the same PO, gone on with */
  const draft = draftOf(s, instead)
  /* (Dec 26, 22:20, Jacob: "I need only the fireplace, the estimate from the whole thing") the PO is made from one estimate:
     the one it was opened on, the draft's (all of them, on one from before), else the newest with no PO yet. Another one, or
     all of them, is picked under the job's name */
  const appr = jobEsts(s, jobId), list = qbEstimatesCached()
  /* the ones still waiting for a yes: they're there to look at, after the approved ones */
  const waits = React.useMemo(() => (job && list ? pendingFor(job, list).sort((a, b) => a.date.localeCompare(b.date) || Number(a.id) - Number(b.id)) : []), [job, list])
  const every1 = [...waits, ...appr]
  const [sel, setSel] = React.useState<string[] | undefined>(from)
  const [start] = React.useState(() => s.ipos.find((p) => p.id === instead)?.ests || s.asks?.find((a) => a.jobId === jobId && !a.given)?.ests)
  const has = (l?: string[]) => (l?.some((id) => every1.some((e) => e.id === id)) ? l : undefined)
  const on = has(sel) || has(start) || (!every1.length ? undefined : draft && !draft.ests && appr.length ? appr.map((e) => e.id) : [(freeEsts(s, jobId)[0] || appr[appr.length - 1] || waits[waits.length - 1]).id])
  const yet = waits.filter((e) => on?.includes(e.id)), wait = yet.length > 0
  /* (Dec 26, 21:00, Jacob: "what if I want to send a PO to a few people? And I'll see who accepts it") one installer: his PO.
     A few: each is asked if he can do it, at his prices. Asked already: their answers, and the job is given to one */
  const ask = askOf(s, jobId, on)
  const [few, setFew] = React.useState(false)
  const [picks, setPicks] = React.useState<PersonKey[]>([])
  const [said, setSaid] = React.useState<Record<string, IPOLine[]>>({})
  const way: 'one' | 'few' | 'answers' = few && !wait ? 'few' : ask ? 'answers' : 'one'
  /* (Dec 28) his prices QuickBooks has and Tile OS hasn't: in, once a day */
  React.useEffect(() => { void fillCrewPrices() }, [])
  const [each, flip] = useEach(), [memo, flipMemo] = useMemoWhole()
  /* (Jan 1) the installers are listed while one is picked. Opened for someone already: his name, and the list is a tap on it */
  const [listing, setListing] = React.useState(!first), [bare0, setBare0] = React.useState(false)
  const [bulk, setBulk] = React.useState<BulkWhat | null>(null)
  const [look, setLook] = React.useState<BulkDone | null>(null)
  /* (Dec 29, 9:30, Jacob: "I wanna send this PO to David, but I don't see the option") both ways to send are right there */
  const [sending, setSending] = React.useState<'him' | 'check' | 'ask' | 'see' | null>(null)
  const [find, setFind] = React.useState(0)
  /* the work, before anyone's prices, and what was changed on it: the same whoever gets it, and kept on the job as it is */
  const reading = !!job && qb.state === 'loading' && !qbEstimatesCached()
  const rateOf = (c?: PersonKey) => (id: string) => (c ? crewRate(s, c, id) : 0)
  const baseOf = (c?: PersonKey) => keyed(leftLines(s, jobId, c || null, on))
  const est0 = () => poFromEstimates(s, jobId, () => 0, undefined, on)?.lines
  const key = workKey(on)
  const [ed, setEd] = React.useState<{ key: string; e: Edits } | null>(null)
  /* (its prices come in a moment after it opens, from QuickBooks: the draft as it is then, till something's typed) */
  const fresh = ed || !draft ? '' : draft.lines.map((l) => l.rate || 0).join()
  const seed = React.useMemo(() => (!job || reading ? noEdits() : draft && !sel ? editsFrom(outOfRooms(draft.lines, est0()), baseOf(draft.crew), draft.crew) : noEdits(job.qb?.work?.[key])), [reading, key, instead, sel, fresh]) // eslint-disable-line react-hooks/exhaustive-deps
  const e = ed?.key === key ? ed.e : seed
  const free = crewFree(s)
  const { sold } = job ? soldOf(s, jobId, on) : { sold: 0 }
  const limit = s.rules.laborPct || LABOR_LINE
  const est = !job || reading ? null : poFromEstimates(s, jobId, rateOf(crew), undefined, on)
  /* (Dec 30, 18:47) a discount being tried: every percent here is of what the estimate comes to with it */
  const tr = useTry(key, est, sold, cut)
  /* a PO is out for this already: this one is for what isn't on it yet. The same installer has one PO on a job: more work
     goes on it */
  const out = livePOs(s, jobId).filter((p) => p.id !== instead)
  const live = out.filter((p) => sameWork(p.ests, on))
  const his = out.find((p) => p.crew === crew)
  const one = (c?: PersonKey) => (way === 'answers' ? ask!.list.find((o) => o.crew === c) : undefined)
  const rowsFor = (c?: PersonKey): WorkRow[] => withFree(s, withFloors(c && one(c) ? keyed(said[c] || linesOf(one(c)!)) : linesWith(baseOf(c), e, c, rateOf(c)), est?.lines))
  const linesFor = (c: PersonKey): IPOLine[] => rowsFor(c).map(({ k: _k, ...l }) => l)
  const quotes = (job ? free : []).filter((f) => (way === 'answers' ? !!one(f.crew) : way === 'few' ? !ask?.list.some((o) => o.crew === f.crew) : true)).map((f) => {
    const ls = rowsFor(f.crew)
    const sum = sumOf(ls)
    const pct = tr.sold && sum && !live.length ? Math.round((sum / tr.sold) * 100) : undefined
    const o = one(f.crew)
    return { crew: f.crew, total: sum, miss: ls.filter(noPriceYet).length, pct, over: pct != null && pct > limit, o, rank: !o ? 0 : can(o) ? 0 : o.answer ? 2 : 1 }
  })
  /* (Dec 26, 22:20, Jacob: "it should go in the order based on the cheapest, no? I see it's just mixed up") the lowest first. One
     with a price that isn't in has no total to compare: he says how many are missing, after the ones who have it (a price
     nobody has isn't held against anyone: it's asked on the PO) */
  const least = Math.min(...quotes.filter((q) => q.total).map((q) => q.miss))
  const short = (q: (typeof quotes)[number]) => (!q.total ? 2 : !q.o && q.miss > least ? 1 : 0)
  quotes.sort((a, b) => a.rank - b.rank || short(a) - short(b) || a.total - b.total)
  const picked = crew && quotes.some((q) => q.crew === crew) ? crew : undefined
  const rows = !job || (way === 'answers' && !picked) ? [] : rowsFor(picked)
  const lines = picked ? linesFor(picked) : []
  const kept = useKept(picked, { po: draft?.id || peekPO(), pin: (ids) => { if (way === 'answers' || !picked) return; const his = { ...(e.price[picked] || {}) }; rows.forEach((l) => { if (l.itemId && ids.includes(l.itemId) && l.rate && !his[l.k]) his[l.k] = { rate: l.rate, ...(byRate(l) ? {} : { pay: l.amount }) } }); keep({ ...e, price: { ...e.price, [picked]: his } }) } })
  /* a price saved: the draft's other lines of that work have it too */
  const sig = (ls: IPOLine[]) => JSON.stringify(ls.map((l) => [l.item, l.n || 0, l.rate || 0, l.amount, !!l.free]))
  const [busy, setBusy] = React.useState(false)
  const now = draft && picked === draft.crew && way === 'one' && ed?.key === key ? sig(lines) : ''
  React.useEffect(() => { if (now && draft && picked && sig(draft.lines) !== now) changeDraft(draft.id, picked, lines, on) }, [now]) // eslint-disable-line react-hooks/exhaustive-deps
  /* approved here, and it's a project now: what was changed while it was only looked at is kept on it */
  React.useEffect(() => { if (real && ed) s0.commit((st) => keepWork(st, real, on, ed.e), undefined, { undo: false }) }, [real]) // eslint-disable-line react-hooks/exhaustive-deps
  /* (Dec 29, 13:07, Jacob: "I exited and it didn't save… It needs to be 100% perfect") what was changed for the one picked, and saved for
     nobody yet: closed, or the phone put down, it's his draft */
  const touched = React.useRef(false)
  const edited = !!picked && (e.off.length > 0 || e.add.length > 0 || Object.keys(e.set).length > 0 || Object.keys(e.price[picked] || {}).length > 0)
  const save = React.useRef<() => string>(() => '')
  save.current = () => {
    if (!touched.current || !edited || !picked || way !== 'one' || draft || his || wait || only || !lines.length) return ''
    touched.current = false
    return bookInstaller(jobId, picked, { send: false, lines, instead, ests: on, quiet: true })
  }
  React.useEffect(() => {
    const away = () => { if (document.visibilityState !== 'hidden') return; const id = save.current(); if (id) setMade(id) }
    document.addEventListener('visibilitychange', away)
    return () => {
      document.removeEventListener('visibilitychange', away)
      const go = save.current
      /* once the window is gone */
      window.setTimeout(() => { const id = go(), p = id ? useStore.getState().ipos.find((x) => x.id === id) : undefined; if (p) showPop({ title: `Saved as a draft for ${PEOPLE[p.crew].short}`, open: () => useStore.getState().open({ t: 'ipo', id }) }) }, 0)
    }
  }, [])
  if (!job) return null
  const total = sumOf(lines)
  const empty = lines.filter(noPriceYet).length
  const all = total + live.reduce((n, p) => n + ipoTotal(p), 0)
  const pct = tr.sold ? Math.round(((look ? all - total + look.after : all) / tr.sold) * 100) : undefined
  /* the ones asked: his number is on his page; not there yet, it's asked here once, and kept */
  const asking = way === 'few' && !!crew && !phoneOf(s, crew)
  /* its estimate goes by another name in QuickBooks: picked here once, it's this job's from then on */
  const year = est || reading || waits.length ? [] : (qbEstimatesCached() || []).filter((x) => x.date >= addDays(TODAY, -365) && estStanding(x) !== 'rejected')
    .map((x) => ({ x, own: x.customer.split(':').some((p) => sameName(p, job.client)) })).sort((a, b) => Number(b.own) - Number(a.own) || b.x.date.localeCompare(a.x.date))
    .map(({ x }) => ({ key: x.id, label: [x.doc ? `#${x.doc}` : '', qbName(x).name].filter(Boolean).join(' · '), hint: fmtMoney(x.total) }))
  const tie = (id: string) => { if (id) s.commit((st) => { const j = st.jobs[jobId]; j.qb = { ...(j.qb || {}), ids: Array.from(new Set([...(j.qb?.ids || []), id])) } }, 'Its estimate is on the job') }
  const keepNum = () => { if (crew && asking && isPhone(num)) s.commit((st) => { const m = st.team.find((x) => x.key === crew); if (m) m.phone = num.trim(); else st.team.push({ key: crew, first: PEOPLE[crew].name, phone: num.trim(), role: 'crew', status: 'active' }) }, undefined, { undo: false }) }
  /* it goes to whoever approves it first: a draft with him (or, for the PO he has already, the change) */
  const send = (go: boolean, first1 = false) => {
    if (!crew) return
    touched.current = false
    if (go && way === 'answers') return giveJob(ask!.id, crew, lines, { check: first1 })
    if (draft && !(go && his)) {
      changeDraft(draft.id, crew, lines, on)
      if (go) (first1 ? sendToCheck : sendDraftIPO)(draft.id)
      else { showPop({ title: `Saved for ${PEOPLE[crew].name}` }); s.close() }
      return
    }
    if (go && first1) { if (his) return sendToCheck(his.id, addLines(his.lines, lines), on); const id = bookInstaller(jobId, crew, { send: false, lines, instead, quiet: true, ests: on }); if (id) sendToCheck(id); return }
    if (bookInstaller(jobId, crew, { send: go, lines, instead, ests: on })) s.close()
  }
  /* the ones to ask: what's missing on one of them is said by name */
  const noWay = picks.find((c) => !phoneOf(s, c) && !installerEmails(s, c).length && !(c === crew && isPhone(num)))
  const noPrice = picks.find((c) => { const ls = linesFor(c); return !ls.length || ls.some((l) => noPriceYet(l) || !l.item.trim()) })
  const askThem = () => { keepNum(); askInstallers(jobId, picks.map((c) => ({ crew: c, lines: linesFor(c) })), on) }
  const shutMany = () => { setBulk(null); setLook(null) }
  const flipMany = () => { if (bulk) shutMany(); else { kept.hide(); setBulk('floors') } }
  const show = (c: PersonKey | undefined) => { keepNum(); setNum(''); setCrew(c); shutMany(); kept.clear() }
  const tap = (c: PersonKey) => {
    if (way !== 'few') return show(crew === c ? undefined : c)
    if (!picks.includes(c)) { setPicks([...picks, c]); show(c) } else if (crew !== c) show(c); else { setPicks(picks.filter((x) => x !== c)); show(undefined) }
  }
  const o1 = one(crew)
  /* changed: kept right away, on the draft, or on the job while it's nobody's */
  const keep = (next: Edits) => {
    setEd({ key, e: next })
    if (draft) changeDraft(draft.id, draft.crew, linesWith(baseOf(draft.crew), next, draft.crew, rateOf(draft.crew)).map(({ k: _k, ...l }) => l), on)
    else if (!only) s.commit((st) => keepWork(st, jobId, on, { ...next, add: next.add.filter((a) => a.item.trim() || a.n) }), undefined, { undo: false })
  }
  const bare = (ls: IPOLine[]) => ls.map(({ k: _k, ...l }: IPOLine & { k?: string }) => l)
  const change = (ls: IPOLine[], did?: Typed) => {
    touched.current = true
    if (way === 'answers') { if (crew) setSaid((m) => ({ ...m, [crew]: bare(ls) })) } else keep(changed(e, rows, ls, picked))
    if (did) kept.learn(ls[did.i], did.what, ls)
  }
  const apply = (d: BulkDone, how: BulkHow) => {
    const was = e, wasSaid = said
    change(d.rows); shutMany()
    kept.many(d, how, () => { if (way === 'answers') setSaid(wasSaid); else keep(was) })
  }
  /* it's for someone else than the draft's, or it's nobody's yet: it can be saved for him */
  const saves = way === 'one' && !!picked && !his && !wait && draft?.crew !== picked && lines.length > 0
  /* what isn't on it: deleted here, or never paid for */
  const every = baseOf(picked)
  /* what was changed on it, line by line, and all of it back at once */
  /* (a price this PO made his: what it was before it) */
  const me1 = draft?.id || peekPO(), priceWas = (id?: string) => { const f = id && picked ? s.rules.crewRatesFrom?.[picked]?.[id] : undefined; return f?.po === me1 ? f.was : undefined }
  const plain = new Map(every.map((l) => { const w = priceWas(l.itemId); return [l.k, w ? { ...l, rate: w } : l] }))
  const was = way === 'one' && picked ? (l: IPOLine & { k?: string }) => wasOf(l.k ? plain.get(l.k) : undefined, l) : undefined
  const moved = was ? rows.filter((l) => was(l)).length : 0
  const sfOf = (ls: IPOLine[]) => ls.reduce((n, l) => n + (/\bSF\b/i.test(l.qty) ? l.n || 0 : 0), 0), onIt = rows.filter((l) => plain.has(l.k)), lessSf = moved ? byPct(sfOf(onIt.map((l) => plain.get(l.k)!)), sfOf(onIt)) : ''
  const putBack = () => askSure(moved === 1 ? 'Put this line back?' : `Put these ${moved} lines back?`, () => { unlearn(picked!, me1); keep(asItWas(e, every, picked!)); kept.clear() }, 'Back to the estimate’s quantities and his usual prices.', moved === 1 ? 'Put it back' : 'Put them back')
  const gone = way === 'answers' ? [] : e.off.flatMap((k) => { const l = every.find((x) => x.k === k); return l && !e.add.some((a) => a.k.startsWith('s') && a.itemId === l.itemId) ? [l] : [] })
  /* (Dec 31, 12:10, Jacob: "we should have an AI that you can talk to, like do this, do that, and it adjusts") the PO the way it's told what to
     change on it, and what it did, put on it: the lines, what's off or back on it, what's never paid for */
  const outOf: Gone[] = [...gone.map((l) => ({ k: l.k, item: l.item, room: l.room, row: l })), ...(way !== 'answers' ? est?.off || [] : []).map((o) => ({ rule: o.key, item: o.name }))]
  const heard: TalkOn = { who: picked ? PEOPLE[picked].short : '', job: job.name, checker: looksItOver(s), rows, gone: outOf, sold: tr.sold || undefined, limit, items: s.items.filter((i) => i.type === 'labor'), rate: rateOf(picked) }
  const talkDone = (d: TalkDone) => {
    const was = e, wasSaid = said, wasPay = s.rules.noPay
    touched.current = true
    if (d.rules.length) s.commit((st) => { st.rules.noPay = { ...(st.rules.noPay || {}), ...Object.fromEntries(d.rules.map((x) => [x.key, x.to])) } }, undefined, { undo: false })
    const off = new Set(d.rules.filter((x) => x.to).map((x) => x.key))
    if (way === 'answers') { if (crew) setSaid((m) => ({ ...m, [crew]: bare(d.rows) })) } else {
      const e1 = d.back.length ? { ...e, off: e.off.filter((k) => !d.back.includes(k)) } : e
      /* (what's never paid for isn't "taken off here": it isn't on any PO) */
      const had = (d.back.length ? withFree(s, withFloors(linesWith(every, e1, picked, rateOf(picked)), est?.lines)) : rows).filter((l) => !off.has(payKey(l)) || d.rows.some((y) => y.k === l.k))
      const next = changed(e1, had, d.rows, picked)
      keep({ ...next, add: next.add.filter((a) => !off.has(payKey(a))) })
    }
    kept.talked(d, () => { if (d.rules.length) s.commit((st) => { st.rules.noPay = wasPay }, undefined, { undo: false }); if (way === 'answers') setSaid(wasSaid); else keep(was) })
  }
  const never = (k: string, yes: boolean, name: string) => s.commit((st) => { st.rules.noPay = { ...(st.rules.noPay || {}), [k]: yes } }, yes ? `${name}: never on a PO` : `${name}: back on POs`)
  const freeWord = (iso: string) => (iso === TODAY ? 'Free now' : `Free ${new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`)
  /* (Dec 26, 22:41, Jacob: "I want to remove it. I can't. Why can't I?") on the list, not out: it can be deleted */
  const listed = !!draft || (way === 'one' && !live.length && poStarts(s).some((x) => x.key === jobId || x.key === `${jobId}|${on?.[0]}`))
  const remove = () => askDelete('Delete this PO?', () => { touched.current = false; dropDraft(jobId, on, draft?.id) }, draft && picked ? `${PEOPLE[picked].short}, ${fmtMoney(total)}. You can make it again from the project.` : 'You can make it again from the project.')
  const back = draft ? sentBack(draft) : false

  /* ---- the green side ---- */
  const crews: CrewRow[] = quotes.map((q) => {
    const iso = free.find((x) => x.crew === q.crew)!.iso
    return {
      crew: q.crew, on: way === 'few' ? picks.includes(q.crew) : picked === q.crew, shown: picked === q.crew,
      sub: q.o ? (q.o.answer?.say === 'price' ? `Was ${fmtMoney(sumOf(q.o.lines))}` : '') : freeWord(iso),
      under: q.o ? <span className="mt-1 block" data-ask-stand={oneStand(q.o).label}><EstTag cat={oneStand(q.o).cat} word={oneStand(q.o).label} /></span> : undefined,
      right: q.o ? (q.o.answer?.say === 'no' ? undefined : <span className="text-[1rem] font-semibold tnum text-ink">{fmtMoney(q.total)}</span>)
        : short(q) ? <span className="text-[0.875rem] text-muted" data-book-short={short(q)}>{short(q) === 2 ? 'No prices' : `${q.miss - least} missing`}</span>
          : <><span className="block text-[1rem] font-semibold tnum leading-tight text-ink">{fmtMoney(q.total)}</span>{q.pct != null && (q.over || picked === q.crew) && <span className={cn('block text-[0.8125rem] tnum leading-snug', q.over ? 'font-semibold text-bad-600' : 'text-muted')}>{q.pct}%</span>}</>,
    }
  })
  /* (Jan 1) the ones who can't be priced yet: one line, tapped to see them */
  const firstShort = way !== 'answers' ? quotes.findIndex((q) => short(q) > 0) : -1, openBare = bare0 || (firstShort >= 0 && quotes.slice(firstShort).some((q) => q.crew === picked || picks.includes(q.crew)))
  const list1 = firstShort > 0 && !openBare ? crews.slice(0, firstShort) : crews
  const caption = firstShort > 0 && openBare ? { before: quotes[firstShort].crew, text: 'Prices missing' } : undefined
  const moreCrews = firstShort > 0 && !openBare && <button type="button" onClick={() => setBare0(true)} className="mt-1 flex h-10 w-full items-center gap-2 rounded-[0.875rem] px-3 text-left text-[0.9375rem] text-muted outline-none transition-colors hover:bg-white/[.07] hover:text-ink focus-visible:ring-2 focus-visible:ring-white/60" data-book-rest={crews.length - firstShort}>{crews.length - firstShort} with prices missing<ChevronDown className="h-4 w-4" aria-hidden /></button>
  const tabs = (!live.length || !!ask) && !wait && (
    <GreenTabs<'one' | 'few'> value={few ? 'few' : 'one'} onChange={(k) => { setFew(k === 'few'); setPicks([]); show(undefined) }}
      items={ask ? [{ key: 'one', label: 'Answers' }, { key: 'few', label: 'Ask more' }] : [{ key: 'one', label: 'One installer' }, { key: 'few', label: 'Ask a few' }]} />
  )
  const nobody = !quotes.length && <div className="px-3 py-5 text-[0.9375rem] text-muted">Everyone is asked already.</div>
  /* a phone: the one picked alone, the others a tap away */
  const alone1 = way !== 'few' && picked ? crews.filter((r) => r.crew === picked).map((r) => ({ ...r, right: <span className="text-[0.9375rem] font-semibold text-brand-700">Change</span> })) : null
  const see = (id: string) => s.open({ t: 'qbest', id, ids: every1.length > 1 ? [...every1].reverse().map((x) => x.id) : undefined })
  const lone = every1.length === 1 ? every1[0] : undefined
  const whichEst = every1.length > 1 ? <EstPick ests={every1} on={on || []} yes={appr.map((x) => x.id)} has={(id) => { const p = out.find((x) => x.ests?.includes(id)); return p ? `${PEOPLE[p.crew].short} has it` : waits.some((x) => x.id === id) ? 'pending' : '' }} onPick={(ids) => { setSel(ids); setFew(false); setPicks([]); shutMany(); kept.clear() }} />
    : lone ? <button type="button" onClick={() => see(lone.id)} className="rounded text-left underline-offset-[0.1875rem] outline-none transition-colors hover:text-ink hover:underline focus-visible:ring-2 focus-visible:ring-white/60" data-po-est-line>Estimate{lone.doc ? ` #${lone.doc}` : ''}, {fmtMoney(lone.total)}{wait ? ', still pending' : ''}</button>
      : sold ? `Estimate, ${fmtMoney(sold)}` : undefined
  const pays = !!picked && (way === 'one' || way === 'few' || !!o1)
  /* (Dec 31, 16:57, Jacob: "Where are these prices coming from?") */
  const prices = picked && way === 'one' ? whereFrom(s, picked, rows, draft?.id || peekPO()) : ''
  const b1 = tr.beside
  const shown = look?.rows || rows
  /* (Jan 1) one is picked and the list isn't open: the green has the job and his pay, nothing else */
  const folded = way === 'one' && !!picked && !listing
  const title = way === 'answers' ? (picked ? PEOPLE[picked].name : 'Who gets the job?') : way === 'few' ? (picked ? `What ${PEOPLE[picked].short} is asked` : 'Pick who to ask') : picked ? PEOPLE[picked].name : 'Pick the installer'
  const label = way === 'answers' ? `Give it to ${picked ? PEOPLE[picked].short : ''}` : his ? `Add to ${picked ? PEOPLE[picked].short : 'his'}’s PO` : `Send to ${picked ? PEOPLE[picked].short : 'him'}`
  const david = looksItOver(s)
  const share = pct != null && total ? { pct, sold: tr.sold, over: pct > limit, limit, tried: !!tr.done, with: Array.from(new Set(live.map((p) => PEOPLE[p.crew].short))).join(' and ') } : undefined
  /* (Dec 30, 18:47, Jacob: "is it possible or not?") with the discount: the one picked, else who it still works with. And how far down the
     estimate can go before an installer is more than his share of it */
  const at1 = (n: number, of = tr.sold) => (of ? Math.round((n / of) * 100) : 999)
  const full = way === 'one' && !live.length ? quotes.filter((q) => !short(q)) : [], fits = full.filter((q) => at1(q.total) <= limit)
  const named = (l: typeof quotes) => { const ns = l.map((q) => PEOPLE[q.crew].short); return ns.length > 3 ? (ns.length === full.length ? `all ${ns.length} installers` : `${ns.length} of ${full.length} installers`) : ns.length > 1 ? `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}` : ns[0] }
  const can1 = picked ? (total ? { ok: at1(all) <= limit, words: `${at1(all) > limit ? 'Too low.' : empty ? 'Works so far.' : 'Works.'} ${PEOPLE[picked].short} is at ${at1(all)}%.` } : undefined)
    : full.length === 1 ? { ok: !!fits.length, words: `${fits.length ? 'Works.' : 'Too low.'} ${PEOPLE[full[0].crew].short} is at ${at1(full[0].total)}%.` }
      : full.length ? { ok: !!fits.length, words: !fits.length ? `Too low for ${named(full)}.` : `Works with ${named(fits)}.` } : undefined
  const pay1 = picked ? (empty ? 0 : all) : full[0]?.total || 0, who1 = picked ? PEOPLE[picked].short : full[0] ? PEOPLE[full[0].crew].short : '', low = leastFor(pay1, limit)
  const lowest = !low || !sold ? undefined : low < sold ? (picked ? `You can go down to ${fmtMoney(low)}, ${pctOff(sold, low)}% off.` : `You can go down to ${fmtMoney(low)} with ${who1}.`) : `There’s no room: ${who1} is at ${at1(pay1, sold)}% already.`
  const write = on?.length === 1 && !!REAL.qb?.openEstimate && ['owner', 'pm', 'office', 'estimator'].includes(s.role) && !/^(closed|converted)$/i.test(every1.find((x) => x.id === on[0])?.status || '')
  const put = (c: Cut) => s.open({ t: 'estwrite', qb: on![0], cut: c })
  const trying = est && sold > 0 && way === 'one' ? <TryCut tr={tr} verdict={can1} least={lowest} onPut={write && tr.cut ? () => put(tr.cut!) : undefined} /> : undefined
  /* a yes, right here: in QuickBooks too. What it was made from stays as it was looked over */
  const approve = async () => { setBusy(true); for (const x of yet) if (await moveEst(x, 'approved', { now: 'sent' })) break; setBusy(false) }

  return (
    <>
      <PoShell level={level} size="xl" onClose={s.close} name={job.name} sub={whichEst} under={tr.t.open ? trying : undefined} title={title}
        pick={way === 'one' && picked ? { open: listing, onClick: () => setListing(!listing) } : undefined}
        side={folded ? undefined : <>{tabs && <div className="px-3 pb-2">{tabs}</div>}<div data-book-list={way}><CrewPick rows={list1} many={way === 'few'} onTap={tap} caption={caption} />{moreCrews}{nobody}</div></>}
        sideFoot={folded && lines.length > 0 ? <PayFoot who={PEOPLE[picked!].short} total={look ? look.after : total} share={share} cents={inCents(shown)} /> : undefined}
        top={<>{!alone1 && tabs && <div className="px-3 pb-2">{tabs}</div>}<CrewPick rows={alone1 || list1} many={way === 'few'} onTap={tap} caption={alone1 ? undefined : caption} />{!alone1 && moreCrews}{nobody}</>}
        tag={draft && (way === 'one') && (!picked || picked === draft.crew) ? <span data-book-saved={draft.id}><EstTag cat={ipoStatus(draft).cat} word={ipoStatus(draft).label} /></span> : pays && way === 'one' && !wait ? <span data-book-new><EstTag cat="quiet" word="Not sent yet" /></span> : undefined}
        line={draft ? [draft.id, picked === draft.crew ? prices : ''].filter(Boolean).join(' · ') : !picked && way !== 'answers' && !reading ? 'His pay shows once he’s picked' : pays && way === 'one' && !wait ? prices || undefined : undefined}
        toolsWide={!pays || !rows.length}
        tools={reading ? undefined : <>
          {pays && rows.length > 0 && !wait && <PreviewButton disabled={!!look} onClick={() => setSending(way === 'few' ? 'ask' : 'see')} />}
          {(on?.length === 1 || listed || (pays && rows.length > 0)) && (
            <MoreTools onBulk={pays && rows.length > 0 ? flipMany : undefined} onTry={trying && !tr.t.open ? () => tr.set({ open: true }) : undefined} on={pays && b1 ? each : undefined} onFlip={pays && b1 ? flip : undefined} memo={memo} onMemo={rows.some((l) => l.note) ? flipMemo : undefined} est={on?.length === 1 ? () => see(on[0]) : undefined}>
              {saves && <span className="sm:hidden"><MenuItem icon={<Save className="h-4 w-4" />} onSelect={() => send(false)} data-book-draft>Save as a draft</MenuItem></span>}
              {listed && <><MenuSep /><MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={remove} data-book-delete>Delete this PO</MenuItem></>}
            </MoreTools>
          )}
        </>}
        pin={picked && lines.length > 0 ? <PoSum cents={inCents(shown)} total={look ? look.after : total} share={share} kept={<>{kept.bar}{talks() && pays && !bulk && <PoTalk key={`${picked}|${key}|${way}`} on={heard} onDo={talkDone} onUndo={kept.undo} onBulk={flipMany} onShow={(w) => setSending(way === 'few' ? 'ask' : w === 'look' ? 'see' : w === 'check' && david ? 'check' : empty ? 'see' : 'him')} />}</>} /> : undefined} pinPhone={!kept.bar && !(talks() && pays && !bulk)}
        footer={way === 'few' ? (
          <div className="flex w-full items-center gap-3 max-sm:flex-wrap">
            <span className="mr-auto min-w-0 text-[0.9375rem] text-muted max-sm:w-full" data-ask-say>{noPrice ? <span className="font-medium text-warn-700">{PEOPLE[noPrice].short} has a line with no price yet</span> : noWay ? <span className="font-medium text-warn-700">{PEOPLE[noWay].short} has no number yet</span> : 'Nobody has the job until you give it.'}</span>
            <Button variant="primary" icon={<Send />} disabled={!picks.length || !!noWay || !!noPrice} onClick={() => setSending('ask')} className={NEXT} data-ask-send>{picks.length > 1 ? `Ask ${picks.length} installers` : picks.length ? `Ask ${PEOPLE[picks[0]].short}` : 'Pick who to ask'}</Button>
          </div>
        ) : wait ? (
          <div className="flex w-full items-center gap-x-4 gap-y-2.5 max-sm:flex-wrap" data-book-pending>
            <span className="mr-auto min-w-0 text-[0.9375rem] leading-snug text-muted max-sm:w-full">{yet.length === 1 ? 'Its estimate is still pending. The PO can go out once it’s approved.' : 'Its estimates are still pending. The PO can go out once they’re approved.'}</span>
            <Button variant="primary" icon={<Check />} disabled={busy} onClick={() => void approve()} className={NEXT} data-book-got>{busy ? 'Saving' : yet.length === 1 ? 'Mark approved' : 'Mark them approved'}</Button>
          </div>
        ) : picked ? (
          <div className="flex w-full items-center gap-2.5 max-sm:flex-wrap">
            <span className={cn('mr-auto min-w-0 text-[0.9375rem] text-muted', empty ? 'max-sm:w-full' : 'max-sm:hidden')} data-book-say>{empty ? <span className="font-medium text-warn-700">{empty} {empty === 1 ? 'line has' : 'lines have'} no price yet <button type="button" onClick={() => setFind(find + 1)} className="ml-1 font-semibold text-brand-700 hover:underline" data-book-find>Show me</button></span> : saves ? <button type="button" onClick={() => send(false)} disabled={!lines.length || !!look} className={cn(QUIET, 'inline-flex min-h-10 items-center max-sm:hidden')} data-book-draft>Save as a draft</button> : draft && !his ? <span className="inline-flex items-center gap-1.5 max-sm:hidden" data-book-kept><Check className="h-4 w-4 text-forest-600" strokeWidth={2.6} />Saved</span> : null}</span>
            {way === 'answers' && <AskMore ask={ask!} />}
            {david && <Button icon={<Send />} disabled={!lines.length || lines.some((l) => !l.item.trim()) || !!look} onClick={() => setSending('check')} className={cn(ALSO, FOOT)} data-book-check>Send to {david}</Button>}
            <Button variant="primary" icon={<Send />} disabled={!lines.length || empty > 0 || lines.some((l) => !l.item.trim()) || !!look} onClick={() => setSending('him')} className={cn(NEXT, FOOT)} data-book-send>{label}</Button>
          </div>
        ) : way === 'answers' ? <div className="flex w-full justify-end"><AskMore ask={ask!} /></div> : (
          <div className="flex min-h-10 w-full items-center gap-3 text-[0.9375rem] text-muted">
            {listed && <button type="button" onClick={remove} className={cn(DELETE, 'lg:hidden')} data-book-delete><Trash2 className="h-4 w-4" />Delete</button>}
            <span className="ml-auto text-right" data-book-hint>Pick an installer to see his price</span>
          </div>
        )}
      >
        {back && (
          <CheckerSaid data-check-back="" title={`${draft!.check!.who} sent it back.${draft!.check!.changed?.length ? ' His changes are in.' : ''}`} note={draft!.check!.note} changed={draft!.check!.changed} before={draft!.check!.before} lines={draft!.lines} />
        )}
        {!est && !waits.length && !live.length && year.length > 0 && (
          <div className={WARN_ROW} data-book-noest>
            <span className="min-w-0 flex-1">No estimate in QuickBooks has this job’s name.</span>
            <span className="w-64 max-sm:w-full"><SearchSelect label="Pick its estimate" value="" placeholder="Pick its estimate" onChange={tie} options={year} search width={380} className="w-full" /></span>
          </div>
        )}
        {live.map((p) => (
          <div key={p.id} className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[0.875rem] border border-line bg-white px-4 py-3 text-[0.9375rem] text-ink" data-book-live={p.id}>
            <span className="min-w-0 flex-1">{PEOPLE[p.crew].short} has a PO on this job, {fmtMoney(ipoTotal(p))}.</span>
            <Button onClick={() => s.swap({ t: 'ipo', id: p.id })}>Open it</Button>
          </div>
        ))}
        {reading ? <div className="py-12 text-center text-[0.9375rem] text-muted" data-book-reading>Reading the estimate from QuickBooks</div>
          : way === 'answers' && !picked ? <div className="py-8 text-[1rem] leading-relaxed text-ink-2 max-md:py-4">Pick who gets the job. He gets the PO, and the others hear it’s taken.</div> : (
          <div className="min-w-0" data-book-po={picked || 'work'}>
            {o1?.answer && (o1.answer.note || o1.answer.reason) && <div className="mb-4 rounded-[0.875rem] bg-wash px-4 py-3 text-[0.9375rem] text-ink" data-ask-note>{PEOPLE[crew!].short}: {o1.answer.reason || o1.answer.note}</div>}
            {picked && asking && (
              <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[1rem] border border-warn-100 bg-warn-50 px-4 py-3.5" data-book-phone>
                <span className="min-w-0 flex-1 text-[1rem] font-semibold leading-snug text-ink max-sm:basis-full">{PEOPLE[picked].short}’s WhatsApp number<span className="block text-[0.8125rem] font-normal text-muted">Saved for next time</span></span>
                <PhoneInput value={num} onChange={setNum} label={`${PEOPLE[picked].short}’s WhatsApp number`} className="w-[13rem] max-sm:w-full" />
              </div>
            )}
            {bulk && pays && <BulkBar key={`${picked}|${bulk}`} rows={rows} start={bulk} onShow={setLook} onApply={apply} onClose={shutMany} />}
            {picked && way !== 'answers' && !bulk && <MissingPrices who={PEOPLE[picked].short} rows={rows} items={s.items} onSave={kept.saveNew} onFree={(id, name) => kept.saveNew(id, name, 0)} />}
            {/* (David's own list is over it when it's back from him: not said twice) */}
            {moved > 0 && !bulk && !(back && draft?.check?.changed?.length) && (
              <div className="mb-1 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-4 text-[0.9375rem] leading-snug text-ink-2 max-md:px-1" data-po-moved={moved}>
                <span>{moved} {moved === 1 ? 'line' : 'lines'} changed{lessSf && `, ${lessSf} square feet than the estimate`}. Only you see this.</span>
                <button type="button" onClick={putBack} className={QUIET} data-po-putback>{moved === 1 ? 'Put it back' : 'Put them back'}</button>
              </div>
            )}
            {est?.memo && <div className="mb-3 px-4 text-[0.9375rem] leading-snug text-ink-2 max-md:px-1" data-book-memo><span className="text-muted">Memo on the estimate:</span> <Said t={est.memo} /></div>}
            <PoAreas key={`${picked || 'work'}|${key}`} whole={memo} was={was} lines={shown} prices={!!picked} beside={b1} each={each} hot={look?.hit} locked={!!look} onChange={change} onBulk={(room) => { setLook(null); kept.clear(); setBulk(`room:${room}`) }} find={find}
              none={live.length ? 'Everything on the estimate is on a PO already. More work? Add a line.' : est ? 'No lines on it. Add one.' : 'No lines yet. They come from its estimate. Or add a line.'} />
            {(gone.length > 0 || (way !== 'answers' && est && est.off.length > 0)) && (
              <div className="mt-6" data-book-off>
                <div className="mb-1 px-4 text-[0.875rem] font-semibold text-ink">Not on this PO</div>
                {gone.map((l) => (
                  <div key={l.k} className="flex flex-wrap items-center gap-x-5 gap-y-0.5 px-4 py-1.5 text-[0.9375rem]">
                    <span className="min-w-0 flex-1 break-words text-ink-2">{l.room ? `${l.item}, ${l.room}` : l.item}</span>
                    <button type="button" className={QUIET} onClick={() => never(l.itemId || `d:${l.item.toLowerCase().slice(0, 60)}`, true, l.item)} data-book-never>Never pay for this</button>
                    <button type="button" className={QUIET} onClick={() => keep({ ...e, off: e.off.filter((k) => k !== l.k) })} data-book-back>Put it back</button>
                  </div>
                ))}
                {est?.off.map((o) => (
                  <div key={o.key} className="flex flex-wrap items-center gap-x-5 gap-y-0.5 px-4 py-1.5 text-[0.9375rem]">
                    <span className="min-w-0 flex-1 break-words text-ink-2">{o.name}</span>
                    <button type="button" className={QUIET} onClick={() => never(o.key, false, o.name)}>Pay for this</button>
                  </div>
                ))}
              </div>
            )}
            {est && est.look.length > 0 && <div className="mt-4 px-4 text-[0.9375rem] font-medium text-warn-700" data-book-look>The estimate has a discount: {est.look.join(', ').replace(/[.\s]+$/, '')}. Check the lines.</div>}
          </div>
        )}
      </PoShell>
      {(sending === 'him' || sending === 'check' || sending === 'see') && picked && <SendPo look={sending === 'see'} level={level + 1} jobId={jobId} crew={picked} lines={his && way === 'one' ? addLines(his.lines, lines) : lines} ests={on} id={his?.id || draft?.id} rev={his && way === 'one' ? (his.rev || 1) + 1 : undefined} change={!!his && way === 'one'} give={way === 'answers'}
        start={sending === 'see' ? 'him' : sending} bare={empty} onSend={(first1) => { setSending(null); send(true, first1) }} onClose={() => setSending(null)} />}
      {sending === 'ask' && picks.length > 0 && <SendAsk level={level + 1} jobId={jobId} list={picks.map((c) => ({ crew: c, lines: linesFor(c) }))} at={picked} stop={noPrice ? `${PEOPLE[noPrice].short} has a line with no price yet` : noWay ? `${PEOPLE[noWay].short} has no number yet` : ''} onSend={() => { setSending(null); askThem() }} onClose={() => setSending(null)} />}
    </>
  )
}

/** which of the job's estimates the PO is made from: the one it's on, and the others (or all the approved ones) a tap away */
function EstPick({ ests, on, yes, has, onPick }: { ests: QbEst[]; on: string[]; /** the approved ones: they can be on one PO together */ yes: string[]; /** who has it already, or that it's still pending */ has: (id: string) => string; onPick: (ids: string[]) => void }) {
  const list = [...ests].reverse(), them = ests.filter((e) => yes.includes(e.id))
  const sum = them.reduce((n, e) => n + e.total, 0), every = yes.length === ests.length
  const all = on.length > 1
  const cur = list.find((e) => on.includes(e.id))
  return (
    <span className="block" data-book-est={all ? 'all' : on.join()}>
      <SearchSelect label="Estimate" value={all ? 'all' : on[0]} onChange={(k) => onPick(k === 'all' ? yes : [k])} width={420} search={false}
        options={[...list.map((e) => ({ key: e.id, label: [e.doc ? `#${e.doc}` : '', qbWhat(e)].filter(Boolean).join('  '), hint: [fmtMoney(e.total), has(e.id)].filter(Boolean).join(', ') })), ...(yes.length > 1 ? [{ key: 'all', label: !every ? `The ${yes.length} approved ones` : yes.length === 2 ? 'Both of them' : `All ${yes.length} of them`, hint: fmtMoney(sum) }] : [])]}
        trigger={
          <button type="button" className="-ml-3 flex w-[calc(100%+1.5rem)] items-center gap-2.5 rounded-[0.75rem] bg-wash px-3 py-2 text-left transition-colors hover:bg-wash-2" aria-label="Another estimate" data-book-est-pick>
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block break-words font-medium text-ink">{all ? (on.length === 2 ? 'Both estimates' : `All ${on.length} estimates`) : `Estimate${cur?.doc ? ` #${cur.doc}` : ''}`}, {fmtMoney(all ? list.filter((e) => on.includes(e.id)).reduce((n, e) => n + e.total, 0) : cur?.total || 0)}{!all && cur && !yes.includes(cur.id) ? ', still pending' : ''}</span>
              {!all && cur && <span className="block break-words text-[0.8125rem] text-muted">{qbWhat(cur)}</span>}
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden />
          </button>
        } />
    </span>
  )
}

/** the rest about a job put to a few: asked again, or nobody gets it */
function AskMore({ ask }: { ask: Ask }) {
  const quiet = ask.list.filter((o) => !o.answer)
  return (
    <Menu align="end" width={250} trigger={<Button className={ALSO} data-ask-more>More</Button>}>
      {quiet.length > 0 && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={() => { void deliverAsk(ask.id, quiet.map((o) => o.crew)); showPop({ title: `Asked ${quiet.map((o) => PEOPLE[o.crew].short).join(' and ')} again` }) }} data-ask-again>Ask again who didn’t answer</MenuItem>}
      <MenuItem danger icon={<XCircle className="h-4 w-4" />} onSelect={() => askDelete('Close this question?', () => closeAsk(ask.id), 'Nobody gets the job.', 'Close it')} data-ask-close>Nobody gets it, close it</MenuItem>
    </Menu>
  )
}

/* ================= an installer's PO that's out ================= */
/** the same window as where it was made: the job and what he's paid on the green, the work beside it. Its state in the same
 *  tag as everywhere, one button for what's next; the rest under More. Something wrong (it didn't reach him, QuickBooks
 *  doesn't have it) is one line on top with what to do */
export function IPOModal({ id, cut, level }: { id: string; /** opened to try a discount */ cut?: boolean; level: number }) {
  const p = useStore((s) => s.ipos.find((x) => x.id === id))
  if (!p) return null
  /* (Dec 26, 22:41) not sent and not with David: the window it's made in, to go on with it */
  if (p.status === 'Draft' && !withHim(p)) return <BookInstallerModal key={p.id} jobId={p.jobId} crew={blankPO(p) ? undefined : p.crew} instead={p.id} cut={cut} level={level} />
  return <IPOWindow key={p.id} p={p} cut={cut} level={level} />
}
function IPOWindow({ p, cut, level }: { p: IPO; cut?: boolean; level: number }) {
  const s = useStore()
  const qb = useQb()
  /* changing a PO he already has: the lines are worked on here, then go to him as a new revision */
  const [draft, setDraft] = React.useState<IPOLine[] | null>(null)
  const [past, setPast] = React.useState(false)
  const [each, flip] = useEach(), [memo, flipMemo] = useMemoWhole()
  const [bulk, setBulk] = React.useState<BulkWhat | null>(null)
  const [look, setLook] = React.useState<BulkDone | null>(null)
  const [sending, setSending] = React.useState<'him' | 'check' | 'look' | 'see' | null>(null)
  const [find, setFind] = React.useState(0)
  const kept = useKept(p.crew, { po: p.id })
  const job = s.jobs[p.jobId]
  /* (Dec 26, 21:00) looked over before it goes: with David now, or back from him with a note */
  const david = looksItOver(s), has = withHim(p), back = sentBack(p)
  /* the one it's waiting for is looking at it */
  const me = meOf(s.role), mine = has && (p.check!.key === me || p.check!.who.toLowerCase() === (PEOPLE[me]?.short || '').toLowerCase() || p.check!.who.toLowerCase() === (PEOPLE[me]?.name || '').toLowerCase())
  /* a change he's asked to approve: that's what's shown */
  const est = poFromEstimates(s, p.jobId, () => 0, undefined, p.ests)
  const lines = withFloors(draft ? withFree(s, draft) : (has && p.check?.lines) || p.lines, est?.lines)
  const ratio = poRatio(s, { jobId: p.jobId, lines, changes: p.changes, ests: p.ests })
  const from = jobEsts(s, p.jobId).filter((e) => p.ests?.includes(e.id)), made = from.filter((e) => e.doc).map((e) => `#${e.doc}`)
  const see = from.length === 1 ? () => s.open({ t: 'qbest', id: from[0].id }) : undefined
  /* (Dec 30, 18:47) a discount asked for after his PO is out: tried here the same way */
  const tr = useTry(workKey(p.ests), est, ratio.sold, cut)
  const total = ratio.total
  const who = PEOPLE[p.crew].short
  const x = ipoStatus(p)
  /* (Dec 30, 20:53) WhatsApp goes by hand (lib/wahand): what isn't with him yet is one press, his chat opens with it written */
  const hand = useHand(), stuck = has ? (mine ? '' : poStuck(s, p.id, 'check')) : p.status === 'Sent' ? poStuck(s, p.id, 'po') : ''
  const msg = useReady(hand && REAL.cloud && stuck && (has || stuck === 'yes') ? JSON.stringify([has, p.id, p.rev, p.check?.at, ipoTotal(p)]) : '', () => (has ? checkMsg({ id: p.id, jobId: p.jobId, crew: p.crew, lines: p.check?.lines || p.lines }) : import('./posend').then((m) => m.poMsg(p))))
  const again = () => void import('./posend').then((m) => m.deliverIPO(p.id)), fromMine = () => void import('./posend').then((m) => m.poFromMine(p.id))
  /* a second installer on the job: the share is of all of them together */
  const others = p.status === 'Rejected' ? [] : livePOs(s, p.jobId).filter((y) => y.id !== p.id && sameWork(y.ests, p.ests))
  /* each name once; his own second one is said so */
  const withWho = Array.from(new Set(others.map((y) => (y.crew === p.crew ? 'his other PO' : PEOPLE[y.crew].short)))).join(' and ')
  const pct = tr.sold ? Math.round(((total + others.reduce((n, y) => n + ipoTotal(y), 0)) / tr.sold) * 100) : 0
  const share = tr.sold && total ? `${pct}% of the ${fmtMoney(tr.sold)} estimate${tr.done ? ', with the discount' : ''}${withWho ? `, with ${withWho}` : ''}` : ''
  /* a change being tried on many lines: what's been added since (change orders) stays on top of it */
  const shown = look ? look.after + total - sumOf(lines) : total
  const pays = shown + others.reduce((n, y) => n + ipoTotal(y), 0)
  const now = tr.sold ? Math.round((pays / tr.sold) * 100) : 0
  const share1 = tr.sold && total ? { pct: now, sold: tr.sold, over: now > ratio.line, limit: ratio.line, tried: !!tr.done, with: withWho } : undefined
  const empty = lines.filter(noPriceYet).length
  const qbBad = p.status !== 'Draft' && p.status !== 'Rejected' && (!!p.qb?.error || (qb.connected && !p.qb?.id))
  const rows = keyed(lines)
  /* (Dec 31, 17:04) what's more or less on it than the estimate it's from */
  const vs = ['site', 'crew', 'client'].includes(s.role) ? undefined : besideEst(est?.lines, look?.rows ? keyed(look.rows) : rows)
  const b1 = tr.beside, low = leastFor(pays, ratio.line)
  const trying = est && ratio.sold > 0 && total > 0 && p.status !== 'Rejected' ? (
    <TryCut tr={tr} verdict={{ ok: now <= ratio.line, words: `${now <= ratio.line ? 'Works.' : 'Too low.'} ${who} is at ${now}%.` }}
      least={low < ratio.sold ? `You can go down to ${fmtMoney(low)}, ${pctOff(ratio.sold, low)}% off.` : `There’s no room: ${who} is at ${Math.round((pays / ratio.sold) * 100)}% already.`} />
  ) : undefined
  const start = (ls: IPOLine[]) => setDraft(withFloors(ls, est?.lines).map((l) => ({ ...l })))
  const shutMany = () => { setBulk(null); setLook(null) }
  const flipMany = () => { if (bulk) shutMany(); else { kept.hide(); setBulk('floors') } }
  const stop = () => { setDraft(null); shutMany(); kept.clear() }
  const change = (ls: IPOLine[], did?: Typed) => { setDraft(ls.map(({ k: _k, ...l }: IPOLine & { k?: string }) => l)); if (did) kept.learn(ls[did.i], did.what, ls) }
  /* (Dec 31) told what to change, the same as where it's made */
  const heard: TalkOn = { who, job: job?.name || 'the job', checker: david, rows, gone: [], sold: tr.sold || undefined, limit: ratio.line, items: s.items.filter((i) => i.type === 'labor'), rate: (id) => crewRate(s, p.crew, id) }
  const talkDone = (d: TalkDone) => {
    const was = draft, wasPay = s.rules.noPay
    if (d.rules.length) s.commit((st) => { st.rules.noPay = { ...(st.rules.noPay || {}), ...Object.fromEntries(d.rules.map((x) => [x.key, x.to])) } }, undefined, { undo: false })
    change(d.rows)
    kept.talked(d, () => { if (d.rules.length) s.commit((st) => { st.rules.noPay = wasPay }, undefined, { undo: false }); setDraft(was) })
  }
  const noCheck = () => s.commit((st) => { const y = st.ipos.find((z) => z.id === p.id); if (y) delete y.check }, undefined, { undo: false })
  /* sent on from here: a draft goes to him, a change is his PO's next revision */
  const sendOn = () => { const c = p.check?.lines, e1 = p.check?.ests; noCheck(); if (c) setIPOLines(p.id, c, { revise: true, ests: e1 }); else sendDraftIPO(p.id) }
  const go = (first: boolean) => { if (!draft) return; if (first) sendToCheck(p.id, lines); else setIPOLines(p.id, lines, { revise: true }); stop() }
  /* (Dec 30) it isn't with him yet: that's the one thing to do, and it's where the main button always is */
  const toHim = hand && stuck === 'yes' ? <SendButton msg={msg} alone go={has ? () => void checkFromMine(p.id) : fromMine} icon={<Send />} className={NEXT} data-not-there-go>Send to {has ? p.check!.who : who}</SendButton> : null
  const main = draft
    ? <>
      {david && <Button icon={<Send />} disabled={!lines.length || lines.some((l) => !l.item.trim()) || !!look} onClick={() => setSending('check')} className={ALSO} data-ipo-check>Send to {david}</Button>}
      <Button variant="primary" icon={<Send />} disabled={!lines.length || empty > 0 || lines.some((l) => !l.item.trim()) || !!look} onClick={() => setSending('him')} className={NEXT} data-ipo-send-change>Send to {who}</Button>
    </>
    : toHim || (has ? (mine ? <Button variant="primary" icon={<Send />} onClick={sendOn} className={NEXT} data-ipo-approve>Approve and send to {who}</Button> : <Button onClick={sendOn} className={NEXT} data-ipo-nowait>Send without waiting</Button>)
      : p.status === 'Sent' ? (
        <Menu align="end" width={250} trigger={<Button iconRight={<ChevronDown className="h-4 w-4" />} className={NEXT} data-ipo-answer>Record his answer</Button>}>
          <MenuItem icon={<Check className="h-4 w-4" />} onSelect={() => answerIPO(p.id, true)} data-ipo-yes>He accepted</MenuItem>
          <MenuSep />
          <MenuLabel>He said no</MenuLabel>
          {['Booked on another job', 'Price too low', 'Too far', 'Something else'].map((r) => <MenuItem key={r} onSelect={() => answerIPO(p.id, false, r === 'Something else' ? undefined : r)} data-ipo-why={r}>{r}</MenuItem>)}
        </Menu>
      ) : p.status === 'Rejected' ? <>
        {/* (Jan 1, 11:48, Jacob: "so he turned it down. What's next?") somebody else, or him again with something changed (his price) */}
        <Button onClick={() => s.swap({ t: 'book', jobId: p.jobId, crew: p.crew, instead: p.id, ests: p.ests })} className={ALSO} data-ipo-redo>Change it for {who}</Button>
        <Button variant="primary" onClick={() => s.swap({ t: 'book', jobId: p.jobId, instead: p.id, ests: p.ests })} className={NEXT} data-ipo-next>Pick another installer</Button>
      </> : null)
  const tag = <span data-ipo-status><EstTag cat={x.cat} word={x.label} /></span>
  const del = () => askDelete(`Delete ${p.id}?`, () => deleteIPO(p.id), `${who}’s PO, ${fmtMoney(ipoTotal(p))}`)
  const facts = [`${p.id}${p.rev && p.rev > 1 ? `, revision ${p.rev}` : ''}`, has && x.label !== 'Not sent yet' ? `Sent ${md(dayHere(p.check!.at))}` : p.date, (has || p.status === 'Sent') && poStuck(s, p.id, has ? 'check' : 'po') !== 'yes' ? poGot(s, p.id, has ? 'check' : 'po') : ''].filter(Boolean).join(' · ')
  return (
    <>
      <PoShell level={level} size="est" onClose={s.close} name={job?.name || 'Company'} under={tr.t.open ? trying : undefined} sub={see ? <button type="button" onClick={see} className="rounded text-left underline-offset-[0.1875rem] outline-none transition-colors hover:text-ink hover:underline focus-visible:ring-2 focus-visible:ring-white/60" data-po-est-line>Estimate{made.length ? ` ${made[0]}` : ''}{ratio.sold ? `, ${fmtMoney(ratio.sold)}` : ''}</button> : made.length ? `Estimate ${made.join(' and ')}${ratio.sold ? `, ${fmtMoney(ratio.sold)}` : ''}` : job?.address && job.address !== job.name ? job.address : undefined}
        sideFoot={<PayFoot who={who} total={shown} share={share1} />}
        sum={fmtMoney(shown)} sumOf={`${who}’s pay`} note={share}
        title={PEOPLE[p.crew].name} tag={tag}
        line={<>{facts}{p.qb?.id && !p.qb.error && <span data-ipo-qb-in> · <IPOQb p={p} /></span>}</>}
        tools={<><PreviewButton disabled={!!look} onClick={() => setSending(draft ? 'see' : 'look')} />
          <MoreTools mark={{ 'data-ipo-more': '' }} onBulk={draft ? flipMany : undefined} onTry={trying && !tr.t.open ? () => tr.set({ open: true }) : undefined} on={b1 ? each : undefined} onFlip={b1 ? flip : undefined} memo={memo} onMemo={rows.some((l) => l.note) ? flipMemo : undefined} est={see}
            lead={draft ? undefined : (has || p.status === 'Sent' || p.status === 'Accepted') && <>
              {has && <MenuItem icon={<FilePen className="h-4 w-4" />} onSelect={() => { const ls = p.check?.lines; noCheck(); if (ls) start(ls) }} data-ipo-takeback>Change it</MenuItem>}
              {has && !mine && !hand && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={() => void checkFromMine(p.id)} data-ipo-mine>Send from my WhatsApp</MenuItem>}
              {has && toHim && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={sendOn} data-ipo-nowait>Send without waiting for {p.check!.who}</MenuItem>}
              {has && !p.check?.missed && !p.check?.own && !mine && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={() => void deliverCheck(p.id)} data-ipo-again>Send it to {p.check!.who} again</MenuItem>}
              {(p.status === 'Sent' || p.status === 'Accepted') && !has && <MenuItem icon={<FilePen className="h-4 w-4" />} onSelect={() => start(p.lines)} data-ipo-change>Change it</MenuItem>}
              {p.status === 'Sent' && !has && !hand && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={fromMine} data-ipo-mine>Send from my WhatsApp</MenuItem>}
              {p.status === 'Sent' && !has && !p.missed && !p.own && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={again} data-ipo-again>Send it again</MenuItem>}
            </>}>
            <MenuItem icon={<Download className="h-4 w-4" />} onSelect={() => void savePoPdf(p)} data-ipo-pdf>Save as PDF</MenuItem>
            {job && <MenuItem icon={<Building2 className="h-4 w-4" />} onSelect={() => { s.closeAll(); s.go({ page: 'job', id: p.jobId }) }}>Open project</MenuItem>}
            <MenuItem icon={<Clock className="h-4 w-4" />} onSelect={() => setPast(!past)} data-ipo-past>{past ? 'Hide the history' : 'History'}</MenuItem>
            {!draft && <><MenuSep /><MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={del} data-ipo-delete>Delete</MenuItem></>}
          </MoreTools></>}
        pin={draft && (lines.length > 0 || p.changes.length > 0) ? <PoSum cents={inCents(look?.rows || lines)} total={shown} share={share1} kept={<>{kept.bar}{talks() && !bulk && <PoTalk on={heard} onDo={talkDone} onUndo={kept.undo} onBulk={flipMany} onShow={(w) => setSending(w === 'look' || empty ? 'see' : w === 'check' && david ? 'check' : 'him')} />}</>} /> : undefined} pinPhone={!kept.bar && !(talks() && !bulk)}
        footer={draft || main ? (
          <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
            <span className="mr-auto min-w-0 text-[0.9375rem] text-muted max-sm:w-full max-sm:empty:hidden" data-ipo-say>{empty && draft ? <span className="font-medium text-warn-700">{empty} {empty === 1 ? 'line has' : 'lines have'} no price yet <button type="button" onClick={() => setFind(find + 1)} className="ml-1 font-semibold text-brand-700 hover:underline">Show me</button></span> : null}</span>
            {draft && <Button onClick={() => { kept.drop(); stop() }} className={ALSO} data-ipo-stop>Cancel</Button>}
            {main}
          </div>
        ) : undefined}
      >
        <div data-ipo-win={p.id}>
          {/* (Jan 1) he can't: that, and his own words, before anything else */}
          {p.status === 'Rejected' && <div className="mb-3 rounded-[0.875rem] bg-bad-50 px-4 py-3 text-[0.9375rem] leading-snug text-ink" data-ipo-no><b className="font-semibold">{who} can’t take it.</b>{p.reason && p.reason !== 'No reason given' ? ` “${p.reason.replace(/[“”]/g, '')}”` : ' He didn’t say why.'}</div>}
          {has && !!stuck && <NotThere hand={hand} msg={toHim ? undefined : msg} bare={!!toHim} who={p.check!.who} on={p.check!} sure={stuck === 'yes'} go={() => void checkFromMine(p.id)} />}
          {has && p.check?.lines && !draft && <div className={WARN_ROW} data-check-change><span className="min-w-0 flex-1">{who} has this PO. This is the change to it: {fmtMoney(ipoTotal(p))} → {fmtMoney(ipoTotal({ ...p, lines: p.check.lines }))}.</span></div>}
          {back && !draft && (
            <CheckerSaid data-check-back="" title={`${p.check!.who} sent ${p.check!.lines ? 'the change' : 'it'} back.`} note={p.check!.note} changed={p.check!.changed} before={p.check!.before} lines={p.check!.lines || p.lines}>
              {p.check!.lines && <Button onClick={() => start(p.check!.lines!)}>Open the change</Button>}
            </CheckerSaid>
          )}
          {p.check?.ok && !!p.check.changed?.length && p.status === 'Sent' && <CheckerSaid ok data-check-changed="" title={`${p.check.who} approved it with changes.`} changed={p.check.changed} before={p.check.before} lines={p.lines} />}
          {!has && stuck === 'yes' && <NotThere hand={hand} bare={!!toHim} who={who} on={p} sure go={fromMine} by={p.check?.ok && p.own ? p.check.who : undefined} />}
          {qbBad && <div className={WARN_ROW} data-ipo-qb-warn><IPOQb p={p} /></div>}
          {draft && bulk && <BulkBar key={bulk} rows={rows} start={bulk} onShow={setLook} onApply={(d, how) => { const was = draft; change(d.rows); shutMany(); kept.many(d, how, () => setDraft(was)) }} onClose={shutMany} />}
          {vs?.words && !bulk && <p className="mb-1 px-4 text-[0.9375rem] leading-snug text-ink-2 max-md:px-1" data-po-vs>{vs.words}. Only the office sees this.</p>}
          <PoAreas key={draft ? 'edit' : 'read'} whole={memo} was={vs?.of} lines={look?.rows || rows} changes={p.changes} beside={b1} each={each} hot={look?.hit} locked={!!look} onChange={draft ? change : undefined} onBulk={(room) => { setLook(null); setBulk(`room:${room}`) }} find={find} folded={!draft && new Set(lines.map((l) => l.room || '')).size > 4} />
          <IPOPay p={p} />
          {past && <IPOHistory p={p} />}
        </div>
      </PoShell>
      {(sending === 'him' || sending === 'check' || sending === 'see') && draft && <SendPo look={sending === 'see'} level={level + 1} jobId={p.jobId} crew={p.crew} lines={lines} ests={p.ests} id={p.id} rev={(p.rev || 1) + 1} change start={sending === 'see' ? 'him' : sending} bare={empty} onSend={(first) => { setSending(null); go(first) }} onClose={() => setSending(null)} />}
      {sending === 'look' && <SeePo level={level + 1} p={p} onClose={() => setSending(null)} />}
    </>
  )
}

/** (Dec 29, 13:07, Jacob: "David said he didn't get a PO") it isn't with him yet: said plainly, with the one press that does it */
function NotThere({ who, on, sure, go, hand, msg, by, bare }: { /** its button is the window's own, at the bottom */ bare?: boolean; who: string; on: { by?: string[]; missed?: string }; /** WhatsApp said no, or it waits. Else: no word from it yet */ sure: boolean; go: () => void; /** WhatsApp goes by hand */ hand: boolean; msg?: OwnMsg; /** who approved it just now */ by?: string }) {
  const mail = on.by?.includes('email'), why = on.missed ? `${on.missed.replace(/^WhatsApp: /, '').replace(/^./, (x) => x.toUpperCase()).replace(/\.$/, '')}.` : ''
  const [say, more] = !hand ? [sure ? `${who} doesn’t have it on WhatsApp yet.` : `${who} hasn’t opened it yet.`, mail ? 'It’s in his email.' : why]
    : by ? [`${by} approved it.`, mail ? `It’s in ${who}’s email. Send it on WhatsApp too.` : `Now send it to ${who}.`]
      : !sure ? [`${who} hasn’t opened it yet.`, mail ? 'It’s in his email too.' : '']
        : mail ? [`It’s only in ${who}’s email.`, 'Send it on WhatsApp too.'] : [`${who} doesn’t have it yet.`, why]
  return <div className={WARN_ROW} data-not-there><span className="min-w-0 flex-1 max-sm:basis-full"><b className="font-semibold">{say}</b>{more && ` ${more}`}</span>{!bare && <SendButton msg={msg} alone go={go} className="rounded-full max-md:rounded-full max-sm:w-full" data-not-there-go>{hand ? 'Send it again' : 'Send from my WhatsApp'}</SendButton>}</div>
}
/** its copy in QuickBooks: there (a tap opens it there), or not yet, why, and the one thing to do about it */
function IPOQb({ p }: { p: IPO }) {
  const [busy, setBusy] = React.useState(false), who = PEOPLE[p.crew].short, ask = p.qb?.error === NO_VENDOR, going = busy || isGoing(p.id)
  const go = (f: Promise<boolean>) => { setBusy(true); void f.finally(() => setBusy(false)) }
  /* who he could be there is read again when the app was opened since */
  React.useEffect(() => { if (ask && !vendorChoices.length) go(pushIPO(p.id, { again: true })) }, [ask, p.id])
  if (p.qb?.id && !p.qb.error) return <a href={`https://app.qbo.intuit.com/app/purchaseorder?txnId=${encodeURIComponent(p.qb.id)}`} target="_blank" rel="noopener noreferrer" className="text-[0.9375rem] text-ink underline-offset-2 hover:underline" data-ipo-qb="in">{p.qb.closed ? 'Closed in QuickBooks' : 'In QuickBooks'}</a>
  if (ask) return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2" data-ipo-qb="who">
      <span className="font-medium">Who is {who} in QuickBooks?</span>
      {going || !vendorChoices.length ? <span className="text-muted">{going ? 'One moment' : ''}</span>
        : <span className="min-w-[15rem] max-w-[24rem] flex-1 max-sm:basis-full"><SearchSelect label={`Who is ${who} in QuickBooks?`} value="" onChange={(v) => { if (v) go(pickVendor(p.id, v)) }} options={vendorChoices.map((v) => ({ key: v.id, label: v.name }))} placeholder="Pick him, once" search footer={{ label: `He isn’t there. Add ${who}`, onClick: () => go(pickVendor(p.id, 'new')) }} /></span>}
    </span>
  )
  const why = p.qb?.error === OFFLINE ? 'It goes in by itself when there’s internet.' : p.qb?.error ? `${p.qb.error.replace(/[.\s]+$/, '')}.` : ''
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2" data-ipo-qb="out">
      <span className="min-w-0 flex-1 max-sm:basis-full">{going ? 'Going into QuickBooks' : <><b className="font-semibold">Not in QuickBooks yet.</b> {why}</>}</span>
      {!going && p.status !== 'Rejected' && <Button onClick={() => go(pushIPO(p.id, { say: true }))} className="rounded-full" data-ipo-qb-again>{p.qb?.key ? 'Try again' : 'Put it in'}</Button>}
    </span>
  )
}
/** (Dec 8) what happened with it, newest first — the last few, the rest a tap away */
function IPOHistory({ p }: { p: IPO }) {
  const [all, setAll] = React.useState(false)
  const log = [...p.log].reverse()
  if (!log.length) return null
  const shown = all ? log : log.slice(0, 3)
  return (
    <div className="mt-6" data-ipo-history={log.length}>
      <div className="text-[0.8125rem] font-medium text-muted">History</div>
      <div className="-mx-2 mt-1">{shown.map((l, i) => <ActivityRow key={i} compact jobId={p.jobId} e={{ date: l.date, who: l.who, kind: 'schedule', title: l.text, ref: { t: 'ipo', id: p.id } }} />)}</div>
      {log.length > shown.length && <button type="button" onClick={() => setAll(true)} className="mt-1 text-[0.8125rem] font-semibold text-brand-700 hover:underline" data-ipo-history-all>Show all {log.length}</button>}
    </div>
  )
}

/** (Dec 31) what he billed on this PO so far, each bill's part of it, and what's left */
function IPOPay({ p }: { p: IPO }) {
  const s = useStore()
  if (p.status !== 'Accepted' || !['owner', 'accounting', 'pm', 'site'].includes(s.role)) return null
  const list = billedOn(s, p), x = hisPos(s, p.crew).find((y) => y.p.id === p.id)
  if (!x) return null
  return (
    <div className="mt-6" data-ipo-bills={list.length}>
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-[0.9375rem] font-semibold text-ink">Billed so far</span>
        <span className="text-[0.875rem] tnum text-muted"><b className="font-semibold text-ink">{billCash(x.did)}</b> of {billCash(x.total)}</span>
      </div>
      <SumBar className="mt-2.5" parts={[{ pct: x.total ? (x.did / x.total) * 100 : 0, color: '#7fae95' }]} />
      <div className="mt-2 flex flex-col">
        {list.map(({ b, amount }) => (
          <button key={b.id} type="button" onClick={() => s.open({ t: 'crewbill', id: b.id })} className="flex min-h-[2.75rem] items-center gap-3 border-b border-line-2 py-2 text-left text-[0.9375rem] row-hover" data-ipo-bill={b.id}>
            <span className="min-w-0 flex-1 text-ink">{b.before ? 'Billed before' : weekSaid(b.week)}{!b.before && <span className={cn('ml-2.5 text-[0.875rem]', b.state === 'approved' || b.state === 'paid' ? 'text-ok-700' : 'text-warn-700')}>{BILL_TAG[b.state].word}</span>}</span>
            <span className="shrink-0 text-right font-medium tnum text-ink">{billCash(amount)}</span>
          </button>
        ))}
        {x.rest > 0 && <button type="button" onClick={() => s.open({ t: 'crewbillnew', crew: p.crew, before: !list.length })} className="min-h-[2.75rem] self-start text-[0.9375rem] font-semibold text-brand-700 hover:underline" data-ipo-bill-new>{list.length ? 'Put in a bill' : 'Billed some of it already?'}</button>}
      </div>
    </div>
  )
}
