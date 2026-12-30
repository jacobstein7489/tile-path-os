/* (Dec 28, 19:19, Jacob, with two pictures: "this screen can use some help. I don't like the format… you don't know which one
 * you selected… it's like white, you don't see the areas properly… see the estimate and see the PO and have a bulk option…
 * make sure it's beautiful, nicely put together") An installer's PO, being made and out, in one kind of window: the job and
 * who gets it on Cobblestone's green, the work beside it area by area. What's typed is kept by itself, his prices too */
import * as React from 'react'
import { Building2, Check, ChevronDown, Clock, Eye, FilePen, Send, SlidersHorizontal, Trash2, XCircle } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { SearchSelect } from '@/tileos/components/ui/select'
import { Menu, MenuItem, MenuLabel, MenuSep } from '@/tileos/components/ui/overlay'
import { askDelete, askSure } from '@/tileos/components/ui/sure'
import { cn } from '@/tileos/lib/utils'
import { showPop } from '@/tileos/lib/pop'
import { shiftText, TODAY, addDays, md } from '@/tileos/lib/today'
import { dayHere } from '@/lib/wajob'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import type { Ask, IPO, IPOLine } from '@/tileos/data/field'
import { Switch } from './automations'
import { ActivityRow } from './activity'
import { answerIPO, sendDraftIPO, bookInstaller, leftLines, addLines, livePOs, setIPOLines, deleteIPO, dropDraft, changeDraft, crewRate } from './flows2'
import { installerEmails } from './mailout'
import { moveEst } from './qbwon'
import { phoneOf } from './ordered'
import { PhoneInput, isPhone } from './reach'
import { pushIPO, vendorChoices } from './qbpo'
import { useQb } from './qbsync'
import { crewFree } from './upcoming'
import { PAY_WEEKS, PAID_EARLIER, payRow } from './pay'
import { PAY_TAG } from './pay-page'
import { ipoTotal, poRatio, soldOf, LABOR_LINE } from './poratio'
import { poFromEstimates, jobEsts, freeEsts, sameWork, blankPO, withFloors } from './poest'
import { asItWas, besideOf, keyed, linesWith, changed, editsFrom, noEdits, keepWork, wasOf, workKey, draftOf, type Edits, type Row as WorkRow } from './podraft'
import { useQbEstimates, qbName, qbWhat, EstTag } from './qbestlist'
import { qbEstimatesCached, pendingFor, estStanding, type QbEst } from './qbscope'
import { askOf, can, ipoStatus, linesOf, oneStand } from './postand'
import { poStarts } from './postarts'
import { sendToCheck, checkFromMine, deliverCheck, withHim, sentBack, looksItOver } from './pocheck'
import { askInstallers, deliverAsk, giveJob, closeAsk } from './poask'
import { crewHas, fillCrewPrices, keepCrewRates } from './crewprices'
import type { BulkDone, BulkHow, BulkWhat } from './pobulk'
import { BulkBar, CrewPick, GreenTabs, KeptBar, MissingPrices, PoAreas, PoShell, PoSum, type CrewRow, type Kept, type Typed } from './poview'
import { SeePo, SendAsk, SendPo } from './sendpo'
import { poGot, poStuck } from './waline'

/** what he changed, "$6 → $5.50" never split over two lines */
const together = (l: string[]) => l.map((x) => x.replace(/ → /g, '\u00a0→\u00a0')).join('. ')
/* a phone's two buttons at the foot: side by side when they fit (what's next is the wide one), else each the whole line */
const ALSO = 'max-sm:grow'
const NEXT = 'max-sm:grow-[999]'
const DELETE = 'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg pr-3 text-[0.9375rem] font-semibold text-bad-600 hover:underline'
/** one line on top of a PO: something to put right, and the button that does it */
const WARN_ROW = 'mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[0.875rem] bg-warn-50 px-4 py-3 text-[0.9375rem] leading-snug text-ink'
const QUIET = 'shrink-0 text-[0.9375rem] font-medium text-brand-700 hover:underline'
const sameName = (a?: string, b?: string) => !!a && !!b && a.toLowerCase().replace(/[^a-z0-9]+/g, '') === b.toLowerCase().replace(/[^a-z0-9]+/g, '')

/** the customer's prices beside his: the way it was left on this device */
const BESIDE = 'tileos-po-estimate'
function useBeside(): [boolean, () => void] {
  const [on, setOn] = React.useState(() => { try { return localStorage.getItem(BESIDE) !== '0' } catch { return true } })
  return [on, () => { try { localStorage.setItem(BESIDE, on ? '0' : '1') } catch { /* only for now, then */ } setOn(!on) }]
}
const SeeEstimate = ({ on, onFlip }: { on: boolean; onFlip: () => void }) => (
  <span className="mr-2 inline-flex min-h-10 items-center gap-2.5 whitespace-nowrap text-[0.9375rem] text-ink-2 max-md:mr-auto" data-po-beside={on ? '1' : '0'}><Switch on={on} onClick={onFlip} label="Show the estimate" /><span className="max-md:hidden">Show the estimate</span><span className="md:hidden">Estimate</span></span>
)
/* (a phone: the words alone, so the three fit on one line) */
const TOOL = 'max-sm:px-3.5 max-sm:[&_svg]:hidden rounded-full max-md:rounded-full'
const ManyButton = ({ on, onClick }: { on: boolean; onClick: () => void }) => <Button icon={<SlidersHorizontal />} className={TOOL} aria-pressed={on} onClick={onClick} data-po-bulk-open>Bulk edit</Button>
/** (Dec 29, 10:16, Jacob: "you should have like preview. You should see what it's going to look like before you send it") */
const PreviewButton = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => <Button icon={<Eye />} className={TOOL} disabled={disabled} onClick={onClick} data-po-preview>Preview</Button>

/* ---------------- what's typed is kept ---------------- */
/** (Dec 28, 19:19, Jacob: "The rates and stuff, once I put it in, it should be saved, right?") a rate typed on his PO: work he
 *  had no price for, it's his price now, and it says so; one he had, it asks. Many at once: with a way back */
function useKept(crew: PersonKey | undefined) {
  const s = useStore()
  const [k, setK] = React.useState<(Kept & { back?: () => void }) | null>(null)
  const nameOf = (id: string, l?: IPOLine) => s.items.find((i) => i.id === id)?.name || l?.item || 'this'
  const own = (c: PersonKey, id: string) => useStore.getState().rules.crewRates?.[c]?.[id]
  const save = (itemId: string, name: string, rate: number, did?: Pick<Kept, 'did'> & { back?: () => void }) => {
    if (!crew) return
    keepCrewRates(crew, [{ itemId, rate }])
    setK({ crew, saved: [{ itemId, name, rate }], ask: [], ...did, back: () => { did?.back?.(); keepCrewRates(crew, [{ itemId }]) } })
  }
  const learn = (l: IPOLine | undefined, what: Typed['what']) => {
    if (!crew || !l?.itemId || !l.rate || !l.n || what === 'qty') return
    /* his pay typed in: a price only when it comes out even */
    if (what === 'pay' && Math.abs(l.rate * l.n - l.amount) > 0.005) return
    const itemId = l.itemId, name = nameOf(itemId, l), rate = l.rate, had = crewHas(useStore.getState(), crew, itemId)
    if (!had) return save(itemId, name, rate)
    if (what !== 'rate') return
    const ask = [...(k?.crew === crew ? k.ask : []).filter((x) => x.itemId !== itemId), ...(Math.abs(had - rate) < 0.005 ? [] : [{ itemId, name, rate, was: had }])]
    setK(ask.length ? { crew, saved: [], ask } : null)
  }
  /** many at once: what it did, and the rate it set for each kind of work */
  const many = (d: BulkDone, how: BulkHow, back: () => void) => {
    if (!crew) return
    const n = d.hit.length, diff = d.after - d.before
    const did = `${n} ${n === 1 ? 'line' : 'lines'} changed${diff ? `, ${fmtMoney(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'}` : ''}.`
    const kinds = new Map<string, { itemId: string; name: string; rate: number; was: number }>()
    if (how === 'rate') d.hit.forEach((i) => { const l = d.rows[i]; if (l.itemId && l.rate) kinds.set(l.itemId, { itemId: l.itemId, name: nameOf(l.itemId, l), rate: l.rate, was: crewHas(useStore.getState(), crew, l.itemId) }) })
    const list = [...kinds.values()], fresh = list.filter((x) => !x.was)
    if (fresh.length) keepCrewRates(crew, fresh)
    setK({ crew, did, saved: [], ask: list.filter((x) => x.was && Math.abs(x.was - x.rate) > 0.005), back: () => { back(); if (fresh.length) keepCrewRates(crew, fresh.map((x) => ({ itemId: x.itemId }))) } })
  }
  const bar = k && k.crew === crew ? (
    <KeptBar k={k} onClose={() => setK(null)} onUndo={() => { k.back?.(); setK(null) }}
      onSave={() => { const was = k.ask.map((x) => ({ itemId: x.itemId, rate: own(k.crew, x.itemId) })); keepCrewRates(k.crew, k.ask); setK({ crew: k.crew, saved: k.ask, ask: [], back: () => keepCrewRates(k.crew, was) }) }} />
  ) : null
  return { learn, save, many, bar, clear: () => setK(null) }
}

/* ================= book the installer: pick him, look over his PO, send it ================= */
/* (Dec 25, 15:51, Jacob: "I can see right away the prices, and I can select, okay, I want this guy, and boom, it goes
 * out, right? But not always I want to go with the cheapest") every installer with his price and when he's free, the PO of
 * the one picked beside them, Send. Nothing is picked for you */
/** one installer PO that isn't out yet: the work, every line of the estimate to look over, and who gets it. Opened from an
 *  estimate, a project, the PO list — or a draft saved for someone, to go on with */
export function BookInstallerModal({ jobId, crew: first, instead, ests: from, level }: { jobId: string; crew?: PersonKey; /** the draft it goes on with, or the one turned down it takes the place of */ instead?: string; /** the estimates it's made from (none said: the newest with no PO yet) */ ests?: string[]; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const qb = useQbEstimates()
  /* (Dec 26, 22:41, Jacob: "who decided it goes for Leo?") nobody, until he's tapped here */
  const [crew, setCrew] = React.useState<PersonKey | undefined>(first)
  const [num, setNum] = React.useState('')
  /* saved for someone, not sent: the same PO, gone on with */
  const draft = draftOf(s, instead)
  /* (Dec 26, 22:20, Jacob: "I need only the fireplace, the estimate from the whole thing") the PO is made from one estimate:
     the one it was opened on, the draft's (all of them, on one from before), else the newest with no PO yet. Another one, or
     all of them, is picked under the job's name */
  const appr = jobEsts(s, jobId)
  const [sel, setSel] = React.useState<string[] | undefined>(from)
  const [start] = React.useState(() => s.ipos.find((p) => p.id === instead)?.ests || s.asks?.find((a) => a.jobId === jobId && !a.given)?.ests)
  const has = (l?: string[]) => (l?.some((id) => appr.some((e) => e.id === id)) ? l : undefined)
  const on = has(sel) || has(start) || (!appr.length ? undefined : draft && !draft.ests ? appr.map((e) => e.id) : [(freeEsts(s, jobId)[0] || appr[appr.length - 1]).id])
  /* (Dec 26, 21:00, Jacob: "what if I want to send a PO to a few people? And I'll see who accepts it") one installer: his PO.
     A few: each is asked if he can do it, at his prices. Asked already: their answers, and the job is given to one */
  const ask = askOf(s, jobId, on)
  const [few, setFew] = React.useState(false)
  const [picks, setPicks] = React.useState<PersonKey[]>([])
  const [said, setSaid] = React.useState<Record<string, IPOLine[]>>({})
  const way: 'one' | 'few' | 'answers' = few ? 'few' : ask ? 'answers' : 'one'
  /* (Dec 28) his prices QuickBooks has and Tile OS hasn't: in, once a day */
  React.useEffect(() => { void fillCrewPrices() }, [])
  const [beside, flip] = useBeside()
  const [bulk, setBulk] = React.useState<BulkWhat | null>(null)
  const [look, setLook] = React.useState<BulkDone | null>(null)
  /* (Dec 29, 9:30, Jacob: "I wanna send this PO to David, but I don't see the option") both ways to send are right there */
  const [sending, setSending] = React.useState<'him' | 'check' | 'ask' | 'see' | null>(null)
  const [find, setFind] = React.useState(0)
  /* the work, before anyone's prices, and what was changed on it: the same whoever gets it, and kept on the job as it is */
  const reading = !!job && qb.state === 'loading' && !qbEstimatesCached()
  const rateOf = (c?: PersonKey) => (id: string) => (c ? crewRate(s, c, id) : 0)
  const baseOf = (c?: PersonKey) => keyed(leftLines(s, jobId, c || null, on))
  const key = workKey(on)
  const [ed, setEd] = React.useState<{ key: string; e: Edits } | null>(null)
  /* (its prices come in a moment after it opens, from QuickBooks: the draft as it is then, till something's typed) */
  const fresh = ed || !draft ? '' : draft.lines.map((l) => l.rate || 0).join()
  const seed = React.useMemo(() => (!job || reading ? noEdits() : draft && !sel ? editsFrom(draft.lines, baseOf(draft.crew), draft.crew) : noEdits(job.qb?.work?.[key])), [reading, key, instead, sel, fresh]) // eslint-disable-line react-hooks/exhaustive-deps
  const e = ed?.key === key ? ed.e : seed
  const free = crewFree(s)
  const { sold } = job ? soldOf(s, jobId, on) : { sold: 0 }
  const limit = s.rules.laborPct || LABOR_LINE
  const est = !job || reading ? null : poFromEstimates(s, jobId, rateOf(crew), undefined, on)
  /* a PO is out for this already: this one is for what isn't on it yet. The same installer has one PO on a job: more work
     goes on it */
  const out = livePOs(s, jobId).filter((p) => p.id !== instead)
  const live = out.filter((p) => sameWork(p.ests, on))
  const his = out.find((p) => p.crew === crew)
  const one = (c?: PersonKey) => (way === 'answers' ? ask!.list.find((o) => o.crew === c) : undefined)
  const rowsFor = (c?: PersonKey): WorkRow[] => withFloors(c && one(c) ? keyed(said[c] || linesOf(one(c)!)) : linesWith(baseOf(c), e, c, rateOf(c)), est?.lines)
  const linesFor = (c: PersonKey): IPOLine[] => rowsFor(c).map(({ k: _k, ...l }) => l)
  const quotes = (job ? free : []).filter((f) => (way === 'answers' ? !!one(f.crew) : way === 'few' ? !ask?.list.some((o) => o.crew === f.crew) : true)).map((f) => {
    const ls = rowsFor(f.crew)
    const sum = ls.reduce((n, l) => n + l.amount, 0)
    const pct = sold && sum && !live.length ? Math.round((sum / sold) * 100) : undefined
    const o = one(f.crew)
    return { crew: f.crew, total: sum, miss: ls.filter((l) => !l.amount).length, pct, over: pct != null && pct > limit, o, rank: !o ? 0 : can(o) ? 0 : o.answer ? 2 : 1 }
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
  const kept = useKept(picked)
  /* a price saved: the draft's other lines of that work have it too */
  const sig = (ls: IPOLine[]) => JSON.stringify(ls.map((l) => [l.item, l.n || 0, l.rate || 0, l.amount]))
  const now = draft && picked === draft.crew && way === 'one' && ed?.key === key ? sig(lines) : ''
  React.useEffect(() => { if (now && draft && picked && sig(draft.lines) !== now) changeDraft(draft.id, picked, lines, on) }, [now]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!job) return null
  const total = lines.reduce((n, l) => n + l.amount, 0)
  const empty = lines.filter((l) => !l.amount).length
  const all = total + live.reduce((n, p) => n + ipoTotal(p), 0)
  const pct = sold ? Math.round(((look ? all - total + look.after : all) / sold) * 100) : undefined
  /* the ones asked: his number is on his page; not there yet, it's asked here once, and kept */
  const asking = way === 'few' && !!crew && !phoneOf(s, crew)
  /* the job's estimate is still pending: no yes yet, and nothing to make the PO from */
  const waits = !est && qbEstimatesCached() ? pendingFor(job, qbEstimatesCached()!) : []
  /* its estimate goes by another name in QuickBooks: picked here once, it's this job's from then on */
  const year = est || reading || waits.length ? [] : (qbEstimatesCached() || []).filter((x) => x.date >= addDays(TODAY, -365) && estStanding(x) !== 'rejected')
    .map((x) => ({ x, own: x.customer.split(':').some((p) => sameName(p, job.client)) })).sort((a, b) => Number(b.own) - Number(a.own) || b.x.date.localeCompare(a.x.date))
    .map(({ x }) => ({ key: x.id, label: [x.doc ? `#${x.doc}` : '', qbName(x).name].filter(Boolean).join(' · '), hint: fmtMoney(x.total) }))
  const tie = (id: string) => { if (id) s.commit((st) => { const j = st.jobs[jobId]; j.qb = { ...(j.qb || {}), ids: Array.from(new Set([...(j.qb?.ids || []), id])) } }, 'Its estimate is on the job') }
  const keepNum = () => { if (crew && asking && isPhone(num)) s.commit((st) => { const m = st.team.find((x) => x.key === crew); if (m) m.phone = num.trim(); else st.team.push({ key: crew, first: PEOPLE[crew].name, phone: num.trim(), role: 'crew', status: 'active' }) }, undefined, { undo: false }) }
  /* it goes to whoever approves it first: a draft with him (or, for the PO he has already, the change) */
  const send = (go: boolean, first1 = false) => {
    if (!crew) return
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
  const noPrice = picks.find((c) => { const ls = linesFor(c); return !ls.length || ls.some((l) => !l.amount || !l.item.trim()) })
  const askThem = () => { keepNum(); askInstallers(jobId, picks.map((c) => ({ crew: c, lines: linesFor(c) })), on) }
  const shutMany = () => { setBulk(null); setLook(null) }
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
    else s.commit((st) => keepWork(st, jobId, on, { ...next, add: next.add.filter((a) => a.item.trim() || a.n) }), undefined, { undo: false })
  }
  const bare = (ls: IPOLine[]) => ls.map(({ k: _k, ...l }: IPOLine & { k?: string }) => l)
  const change = (ls: IPOLine[], did?: Typed) => {
    if (way === 'answers') { if (crew) setSaid((m) => ({ ...m, [crew]: bare(ls) })) } else keep(changed(e, rows, ls, picked))
    if (did) kept.learn(ls[did.i], did.what)
  }
  const apply = (d: BulkDone, how: BulkHow) => {
    const was = e, wasSaid = said
    change(d.rows); shutMany()
    kept.many(d, how, () => { if (way === 'answers') setSaid(wasSaid); else keep(was) })
  }
  /* what isn't on it: deleted here, or never paid for */
  const every = baseOf(picked)
  /* what was changed on it, line by line, and all of it back at once */
  const plain = new Map(every.map((l) => [l.k, l]))
  const was = way === 'one' && picked ? (l: IPOLine & { k?: string }) => wasOf(l.k ? plain.get(l.k) : undefined, l) : undefined
  const moved = was ? rows.filter((l) => was(l)).length : 0
  const putBack = () => askSure(moved === 1 ? 'Put this line back?' : `Put these ${moved} lines back?`, () => { keep(asItWas(e, every, picked!)); kept.clear() }, 'Back to the estimate’s quantities and his usual prices.', moved === 1 ? 'Put it back' : 'Put them back')
  const gone = way === 'answers' ? [] : e.off.flatMap((k) => { const l = every.find((x) => x.k === k); return l && !e.add.some((a) => a.k.startsWith('s') && a.itemId === l.itemId) ? [l] : [] })
  const never = (k: string, yes: boolean, name: string) => s.commit((st) => { st.rules.noPay = { ...(st.rules.noPay || {}), [k]: yes } }, yes ? `${name}: never on a PO` : `${name}: back on POs`)
  const freeWord = (iso: string) => (iso === TODAY ? 'Free now' : `Free ${new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`)
  /* (Dec 26, 22:41, Jacob: "I want to remove it. I can't. Why can't I?") on the list, not out: it can be deleted */
  const listed = !!draft || (way === 'one' && !live.length && poStarts(s).some((x) => x.key === jobId || x.key === `${jobId}|${on?.[0]}`))
  const remove = (more: string) => listed && <button type="button" onClick={() => askDelete('Delete this PO?', () => dropDraft(jobId, on, draft?.id), draft && picked ? `${PEOPLE[picked].short}, ${fmtMoney(total)}. You can make it again from the project.` : 'You can make it again from the project.')} className={cn(DELETE, more)} data-book-delete><Trash2 className="h-4 w-4" />Delete</button>
  const back = draft ? sentBack(draft) : false
  /* who had it last (a person: what Tile OS did with it is in its history) */
  const from1 = [...(draft?.log || [])].reverse().find((l) => l.who !== 'system' && !!PEOPLE[l.who as PersonKey])

  /* ---- the green side ---- */
  const crews: CrewRow[] = quotes.map((q) => {
    const iso = free.find((x) => x.crew === q.crew)!.iso
    return {
      crew: q.crew, on: way === 'few' ? picks.includes(q.crew) : picked === q.crew, shown: picked === q.crew,
      sub: q.o ? (q.o.answer?.say === 'price' ? `Was ${fmtMoney(q.o.lines.reduce((n, l) => n + l.amount, 0))}` : '') : freeWord(iso),
      under: q.o ? <span className="mt-1 block" data-ask-stand={oneStand(q.o).label}><EstTag cat={oneStand(q.o).cat} word={oneStand(q.o).label} /></span> : undefined,
      right: q.o ? (q.o.answer?.say === 'no' ? undefined : <span className="text-[1rem] font-semibold tnum text-ink">{fmtMoney(q.total)}</span>)
        : short(q) ? <span className="text-[0.875rem] text-muted" data-book-short={short(q)}>{short(q) === 2 ? 'No prices' : `${q.miss - least} missing`}</span>
          : <><span className="block text-[1rem] font-semibold tnum leading-tight text-ink">{fmtMoney(q.total)}</span>{q.pct != null && <span className={cn('block text-[0.8125rem] tnum leading-snug', q.over ? 'font-semibold text-bad-600' : 'text-muted')}>{q.pct}%</span>}</>,
    }
  })
  const firstShort = quotes.findIndex((q) => short(q) > 0)
  const caption = way !== 'answers' && firstShort > 0 ? { before: quotes[firstShort].crew, text: 'Prices missing' } : undefined
  const tabs = (!live.length || !!ask) && (
    <GreenTabs<'one' | 'few'> value={few ? 'few' : 'one'} onChange={(k) => { setFew(k === 'few'); setPicks([]); show(undefined) }}
      items={ask ? [{ key: 'one', label: 'Answers' }, { key: 'few', label: 'Ask more' }] : [{ key: 'one', label: 'One installer' }, { key: 'few', label: 'Ask a few' }]} />
  )
  const nobody = !quotes.length && <div className="px-3 py-5 text-[0.9375rem] text-muted">Everyone is asked already.</div>
  /* a phone: the one picked alone, the others a tap away */
  const his1 = way !== 'few' && picked ? crews.filter((r) => r.crew === picked).map((r) => ({ ...r, right: <span className="text-[0.9375rem] font-semibold text-brand-700">Change</span> })) : null
  const whichEst = appr.length > 1 ? <EstPick ests={appr} on={on || []} has={(id) => { const p = out.find((x) => x.ests?.includes(id)); return p ? `${PEOPLE[p.crew].short} has it` : '' }} onPick={(ids) => { setSel(ids); setFew(false); setPicks([]); shutMany(); kept.clear() }} />
    : appr.length === 1 ? `Estimate${appr[0].doc ? ` #${appr[0].doc}` : ''}, ${fmtMoney(appr[0].total)}` : sold ? `Estimate, ${fmtMoney(sold)}` : undefined
  const pays = !!picked && (way === 'one' || way === 'few' || !!o1)
  const b1 = besideOf(est, sold)
  const shown = look?.rows || rows
  const title = way === 'answers' ? (picked ? PEOPLE[picked].name : 'Who gets the job?') : way === 'few' ? (picked ? `What ${PEOPLE[picked].short} is asked` : 'Pick who to ask') : picked ? PEOPLE[picked].name : 'Pick the installer'
  const label = way === 'answers' ? `Give it to ${picked ? PEOPLE[picked].short : ''}` : his ? `Add to ${picked ? PEOPLE[picked].short : 'his'}’s PO` : `Send to ${picked ? PEOPLE[picked].short : 'him'}`
  const david = looksItOver(s)
  const share = pct != null && total ? { pct, sold, over: pct > limit, limit, with: live.map((p) => PEOPLE[p.crew].short).join(' and ') } : undefined

  return (
    <>
      <PoShell level={level} size="xl" onClose={s.close} name={job.name} sub={whichEst} title={title}
        side={<>{tabs && <div className="px-3 pb-2">{tabs}</div>}<div data-book-list={way}><CrewPick rows={crews} many={way === 'few'} onTap={tap} caption={caption} />{nobody}</div></>}
        top={<>{!his1 && tabs && <div className="px-3 pb-2">{tabs}</div>}<CrewPick rows={his1 || crews} many={way === 'few'} onTap={tap} caption={his1 ? undefined : caption} />{nobody}</>}
        sum={picked && way !== 'few' ? fmtMoney(look ? look.after : total) : undefined} note={pct != null && total ? `${pct}% of the ${fmtMoney(sold)} estimate` : undefined}
        tag={draft && (way === 'one') && (!picked || picked === draft.crew) ? <span data-book-saved={draft.id}><EstTag cat={ipoStatus(draft).cat} word={ipoStatus(draft).label} /></span> : undefined}
        line={draft ? [draft.id, from1 ? `Saved by ${PEOPLE[from1.who as PersonKey].short}, ${from1.date}` : draft.date].filter(Boolean).join(' · ') : !picked && way !== 'answers' && !reading ? 'Look over the work. His pay shows once he’s picked.' : pays && way === 'one' ? 'New PO, not sent yet' : undefined}
        tools={pays && rows.length > 0 ? <>{b1 && <SeeEstimate on={beside} onFlip={flip} />}<ManyButton on={!!bulk} onClick={() => { if (bulk) shutMany(); else { kept.clear(); setBulk('floors') } }} /><PreviewButton disabled={!!look} onClick={() => setSending(way === 'few' ? 'ask' : 'see')} /></> : undefined}
        pin={picked && lines.length > 0 ? <PoSum total={look ? look.after : total} share={share} est={beside && b1 ? b1.all : undefined} edit kept={kept.bar} /> : undefined}
        footer={way === 'few' ? (
          <div className="flex w-full items-center gap-3 max-sm:flex-wrap">
            <span className="mr-auto min-w-0 text-[0.9375rem] text-muted max-sm:w-full" data-ask-say>{noPrice ? <span className="font-medium text-warn-700">{PEOPLE[noPrice].short} has a line with no price yet</span> : noWay ? <span className="font-medium text-warn-700">{PEOPLE[noWay].short} has no number yet</span> : 'Nobody has the job until you give it.'}</span>
            <Button variant="primary" icon={<Send />} disabled={!picks.length || !!noWay || !!noPrice} onClick={() => setSending('ask')} className={NEXT} data-ask-send>{picks.length > 1 ? `Ask ${picks.length} installers` : picks.length ? `Ask ${PEOPLE[picks[0]].short}` : 'Pick who to ask'}</Button>
          </div>
        ) : picked ? (
          <div className="flex w-full items-center gap-2.5 max-sm:flex-wrap">
            {/* a phone: it's under the lines, so the foot stays small */}
            {remove('max-sm:hidden')}
            <span className={cn('mr-auto min-w-0 text-[0.9375rem] text-muted', empty || (draft && !his) ? 'max-sm:w-full' : 'max-sm:hidden')} data-book-say>{empty ? <span className="font-medium text-warn-700">{empty} {empty === 1 ? 'line has' : 'lines have'} no price yet <button type="button" onClick={() => setFind(find + 1)} className="ml-1 font-semibold text-brand-700 hover:underline" data-book-find>Show me</button></span> : draft && !his ? <span className="inline-flex items-center gap-1.5" data-book-kept><Check className="h-4 w-4 text-forest-600" strokeWidth={2.6} />Saved</span> : null}</span>
            {way === 'answers' ? <AskMore ask={ask!} /> : !his && draft?.crew !== picked && <Button onClick={() => send(false)} disabled={!lines.length || !!look} className={ALSO} data-book-draft><span className="max-sm:hidden">Save as a draft</span><span className="sm:hidden">Save draft</span></Button>}
            {david && <Button icon={<Send />} disabled={!lines.length || lines.some((l) => !l.item.trim()) || !!look} onClick={() => setSending('check')} className={ALSO} data-book-check>Send to {david}</Button>}
            <Button variant="primary" icon={<Send />} disabled={!lines.length || empty > 0 || lines.some((l) => !l.item.trim()) || !!look} onClick={() => setSending('him')} className={NEXT} data-book-send>{label} · {fmtMoney(total)}</Button>
          </div>
        ) : way === 'answers' ? <div className="flex w-full justify-end"><AskMore ask={ask!} /></div> : (
          <div className="flex min-h-10 w-full items-center gap-3">{remove('')}<span className="ml-auto text-right text-[0.9375rem] text-muted" data-book-hint>Pick an installer to see his price</span></div>
        )}
      >
        {back && (
          <div className={WARN_ROW} data-check-back>
            <span className="min-w-0 flex-1"><b className="font-semibold">{draft!.check!.who} sent it back.</b>{draft!.check!.note ? ` ${draft!.check!.note}` : ''}{draft!.check!.changed?.length ? <span className="mt-0.5 block text-ink-2">He changed {together(draft!.check!.changed)}</span> : null}</span>
          </div>
        )}
        {waits.length > 0 && (
          <div className={WARN_ROW} data-book-pending>
            <span className="min-w-0 flex-1">{waits.length === 1 ? `Estimate${waits[0].doc ? ` #${waits[0].doc}` : ''} is still pending.` : 'Its estimates are still pending.'}</span>
            <Button onClick={() => (waits.length === 1 ? void moveEst(waits[0], 'approved', { now: 'sent' }) : s.open({ t: 'qbest', id: waits[0].id, ids: waits.map((x) => x.id), all: true }))} data-book-got>{waits.length === 1 ? 'Mark approved' : 'See them'}</Button>
          </div>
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
            {picked && way !== 'answers' && !bulk && <MissingPrices who={PEOPLE[picked].short} rows={rows} items={s.items} onSave={kept.save} />}
            {moved > 0 && !bulk && (
              <div className="mb-1 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-4 text-[0.9375rem] leading-snug text-ink-2 max-md:px-1" data-po-moved={moved}>
                <span>{moved} {moved === 1 ? 'line' : 'lines'} changed. Only you see what it was.</span>
                <button type="button" onClick={putBack} className={QUIET} data-po-putback>{moved === 1 ? 'Put it back' : 'Put them back'}</button>
              </div>
            )}
            <PoAreas key={`${picked || 'work'}|${key}`} was={was} lines={shown} prices={!!picked} beside={beside ? b1 : undefined} hot={look?.hit} locked={!!look} onChange={change} onBulk={(room) => { setLook(null); kept.clear(); setBulk(`room:${room}`) }} find={find}
              none={live.length ? 'Everything on the estimate is on a PO already. More work? Add a line.' : est ? 'No lines on it. Add one.' : 'No lines yet. They come from the approved estimate. Or add a line.'} />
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
            {picked && way === 'one' && <div className="mt-5 px-4 sm:hidden">{remove('')}</div>}
          </div>
        )}
      </PoShell>
      {(sending === 'him' || sending === 'check' || sending === 'see') && picked && <SendPo look={sending === 'see'} level={level + 1} jobId={jobId} crew={picked} lines={his && way === 'one' ? addLines(his.lines, lines) : lines} ests={on} id={his?.id || draft?.id} rev={his && way === 'one' ? (his.rev || 1) + 1 : undefined} change={!!his && way === 'one'} give={way === 'answers'}
        start={sending === 'see' ? 'him' : sending} bare={empty} onSend={(first1) => { setSending(null); send(true, first1) }} onClose={() => setSending(null)} />}
      {sending === 'ask' && picks.length > 0 && <SendAsk level={level + 1} jobId={jobId} list={picks.map((c) => ({ crew: c, lines: linesFor(c) }))} at={picked} stop={noPrice ? `${PEOPLE[noPrice].short} has a line with no price yet` : noWay ? `${PEOPLE[noWay].short} has no number yet` : ''} onSend={() => { setSending(null); askThem() }} onClose={() => setSending(null)} />}
    </>
  )
}

/** which of the job's estimates the PO is made from: the one it's on, and the others (or all of them) a tap away */
function EstPick({ ests, on, has, onPick }: { ests: QbEst[]; on: string[]; /** who has it already */ has: (id: string) => string; onPick: (ids: string[]) => void }) {
  const list = [...ests].reverse()
  const sum = ests.reduce((n, e) => n + e.total, 0)
  const all = on.length >= ests.length
  const cur = list.find((e) => on.includes(e.id))
  return (
    <span className="block" data-book-est={all ? 'all' : on.join()}>
      <SearchSelect label="Estimate" value={all ? 'all' : on[0]} onChange={(k) => onPick(k === 'all' ? ests.map((e) => e.id) : [k])} width={420} search={false}
        options={[...list.map((e) => ({ key: e.id, label: [e.doc ? `#${e.doc}` : '', qbWhat(e)].filter(Boolean).join('  '), hint: [fmtMoney(e.total), has(e.id)].filter(Boolean).join(', ') })), { key: 'all', label: ests.length === 2 ? 'Both of them' : `All ${ests.length} of them`, hint: fmtMoney(sum) }]}
        trigger={
          <button type="button" className="-ml-3 flex w-[calc(100%+1.5rem)] items-center gap-2.5 rounded-[0.75rem] bg-wash px-3 py-2 text-left transition-colors hover:bg-wash-2" aria-label="Another estimate" data-book-est-pick>
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block break-words font-medium text-ink">{all ? (ests.length === 2 ? 'Both estimates' : `All ${ests.length} estimates`) : `Estimate${cur?.doc ? ` #${cur.doc}` : ''}`}, {fmtMoney(all ? sum : cur?.total || 0)}</span>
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
export function IPOModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const qb = useQb()
  const p = s.ipos.find((x) => x.id === id)
  /* changing a PO he already has: the lines are worked on here, then go to him as a new revision */
  const [draft, setDraft] = React.useState<IPOLine[] | null>(null)
  const [past, setPast] = React.useState(false)
  const [beside, flip] = useBeside()
  const [bulk, setBulk] = React.useState<BulkWhat | null>(null)
  const [look, setLook] = React.useState<BulkDone | null>(null)
  const [sending, setSending] = React.useState<'him' | 'check' | 'look' | 'see' | null>(null)
  const [find, setFind] = React.useState(0)
  const kept = useKept(p?.crew)
  if (!p) return null
  /* (Dec 26, 22:41) not sent and not with David: the window it's made in, to go on with it */
  if (p.status === 'Draft' && !withHim(p)) return <BookInstallerModal key={p.id} jobId={p.jobId} crew={blankPO(p) ? undefined : p.crew} instead={p.id} level={level} />
  const job = s.jobs[p.jobId]
  /* (Dec 26, 21:00) looked over before it goes: with David now, or back from him with a note */
  const david = looksItOver(s), has = withHim(p), back = sentBack(p)
  /* the one it's waiting for is looking at it */
  const me = meOf(s.role), mine = has && (p.check!.key === me || p.check!.who.toLowerCase() === (PEOPLE[me]?.short || '').toLowerCase() || p.check!.who.toLowerCase() === (PEOPLE[me]?.name || '').toLowerCase())
  /* a change he's asked to approve: that's what's shown */
  const est = poFromEstimates(s, p.jobId, () => 0, undefined, p.ests)
  const lines = withFloors(draft || (has && p.check?.lines) || p.lines, est?.lines)
  const ratio = poRatio(s, { jobId: p.jobId, lines, changes: p.changes, ests: p.ests })
  const made = jobEsts(s, p.jobId).filter((e) => p.ests?.includes(e.id) && e.doc).map((e) => `#${e.doc}`)
  const total = ratio.total
  const who = PEOPLE[p.crew].short
  const x = ipoStatus(p)
  const again = () => void import('./posend').then((m) => m.deliverIPO(p.id)), fromMine = () => void import('./posend').then((m) => m.poFromMine(p.id))
  /* a second installer on the job: the share is of all of them together */
  const others = p.status === 'Rejected' ? [] : livePOs(s, p.jobId).filter((y) => y.id !== p.id && sameWork(y.ests, p.ests))
  const pct = ratio.sold ? Math.round(((total + others.reduce((n, y) => n + ipoTotal(y), 0)) / ratio.sold) * 100) : 0
  const share = ratio.sold && total ? `${pct}% of the ${fmtMoney(ratio.sold)} estimate${others.length ? `, with ${others.map((y) => PEOPLE[y.crew].short).join(' and ')}` : ''}` : ''
  const over = ratio.sold > 0 && pct > ratio.line
  /* a change being tried on many lines: what's been added since (change orders) stays on top of it */
  const shown = look ? look.after + total - lines.reduce((n, l) => n + (l.amount || 0), 0) : total
  const now = ratio.sold ? Math.round(((shown + others.reduce((n, y) => n + ipoTotal(y), 0)) / ratio.sold) * 100) : 0
  const share1 = ratio.sold && total ? { pct: now, sold: ratio.sold, over: now > ratio.line, limit: ratio.line, with: others.map((y) => PEOPLE[y.crew].short).join(' and ') } : undefined
  const empty = lines.filter((l) => !l.amount).length
  const qbBad = p.status !== 'Draft' && p.status !== 'Rejected' && (!!p.qb?.error || (qb.connected && !p.qb?.id))
  const rows = keyed(lines)
  const b1 = besideOf(est, ratio.sold)
  const start = (ls: IPOLine[]) => setDraft(withFloors(ls, est?.lines).map((l) => ({ ...l })))
  const shutMany = () => { setBulk(null); setLook(null) }
  const stop = () => { setDraft(null); shutMany(); kept.clear() }
  const change = (ls: IPOLine[], did?: Typed) => { setDraft(ls.map(({ k: _k, ...l }: IPOLine & { k?: string }) => l)); if (did) kept.learn(ls[did.i], did.what) }
  const noCheck = () => s.commit((st) => { const y = st.ipos.find((z) => z.id === p.id); if (y) delete y.check }, undefined, { undo: false })
  /* sent on from here: a draft goes to him, a change is his PO's next revision */
  const sendOn = () => { const c = p.check?.lines, e1 = p.check?.ests; noCheck(); if (c) setIPOLines(p.id, c, { revise: true, ests: e1 }); else sendDraftIPO(p.id) }
  const go = (first: boolean) => { if (!draft) return; if (first) sendToCheck(p.id, draft); else setIPOLines(p.id, draft, { revise: true }); stop() }
  const main = draft
    ? <>
      {david && <Button icon={<Send />} disabled={!lines.length || lines.some((l) => !l.item.trim()) || !!look} onClick={() => setSending('check')} className={ALSO} data-ipo-check>Send to {david}</Button>}
      <Button variant="primary" icon={<Send />} disabled={!lines.length || empty > 0 || lines.some((l) => !l.item.trim()) || !!look} onClick={() => setSending('him')} className={NEXT} data-ipo-send-change>Send to {who} · {fmtMoney(total)}</Button>
    </>
    : has ? (mine ? <Button variant="primary" icon={<Send />} onClick={sendOn} className={NEXT} data-ipo-approve>Approve and send to {who}</Button> : <Button onClick={sendOn} className={NEXT} data-ipo-nowait>Send without waiting</Button>)
      : p.status === 'Sent' ? (
        <Menu align="end" width={250} trigger={<Button variant="primary" iconRight={<ChevronDown className="h-4 w-4" />} className={NEXT} data-ipo-answer>Record his answer</Button>}>
          <MenuItem icon={<Check className="h-4 w-4" />} onSelect={() => answerIPO(p.id, true)} data-ipo-yes>He accepted</MenuItem>
          <MenuSep />
          <MenuLabel>He said no</MenuLabel>
          {['Booked on another job', 'Price too low', 'Too far', 'Something else'].map((r) => <MenuItem key={r} onSelect={() => answerIPO(p.id, false, r === 'Something else' ? undefined : r)} data-ipo-why={r}>{r}</MenuItem>)}
        </Menu>
      ) : p.status === 'Rejected' ? <Button variant="primary" onClick={() => s.swap({ t: 'book', jobId: p.jobId, instead: p.id, ests: p.ests })} className={NEXT}>Pick another installer</Button> : null
  const tag = <span data-ipo-status><EstTag cat={x.cat} word={x.label} /></span>
  const del = () => askDelete(`Delete ${p.id}?`, () => deleteIPO(p.id), `${who}’s PO, ${fmtMoney(ipoTotal(p))}`)
  const facts = [`${p.id}${p.rev && p.rev > 1 ? `, revision ${p.rev}` : ''}`, has && x.label !== 'Not sent yet' ? `Sent ${md(dayHere(p.check!.at))}` : p.date, (has || p.status === 'Sent') && poStuck(s, p.id, has ? 'check' : 'po') !== 'yes' ? poGot(s, p.id, has ? 'check' : 'po') : '', p.status === 'Rejected' ? p.reason : ''].filter(Boolean).join(' · ')
  return (
    <>
      <PoShell level={level} size="est" onClose={s.close} name={job?.name || 'Company'} sub={made.length ? `Estimate ${made.join(' and ')}${ratio.sold ? `, ${fmtMoney(ratio.sold)}` : ''}` : job?.address && job.address !== job.name ? job.address : undefined}
        sideFoot={<>
          <div className="text-[0.9375rem] text-muted">{who}’s pay</div>
          <div className="mt-1 font-display text-[2.25rem] font-bold leading-none tracking-[-0.02em] tnum text-ink" data-ipo-pay>{fmtMoney(shown)}</div>
          {share && <div className={cn('mt-2.5 text-[0.9375rem] leading-snug', over ? 'font-semibold text-bad-600' : 'text-muted')} data-ipo-share>{share}</div>}
        </>}
        sum={fmtMoney(shown)} sumOf={`${who}’s pay`} note={share}
        title={PEOPLE[p.crew].name} tag={tag}
        line={<>{facts}{p.qb?.id && !p.qb.error && <span data-ipo-qb-in> · <IPOQb p={p} /></span>}</>}
        tools={<>{b1 && <SeeEstimate on={beside} onFlip={flip} />}{draft && <ManyButton on={!!bulk} onClick={() => { if (bulk) shutMany(); else { kept.clear(); setBulk('floors') } }} />}<PreviewButton disabled={!!look} onClick={() => setSending(draft ? 'see' : 'look')} /></>}
        pin={lines.length > 0 || p.changes.length > 0 ? <PoSum total={shown} share={share1} est={beside && b1 ? b1.all : undefined} edit={!!draft} kept={draft ? kept.bar : undefined} /> : undefined}
        footer={
          <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
            {p.status === 'Rejected' && <button type="button" onClick={del} className={DELETE} data-ipo-off><Trash2 className="h-4 w-4" />Delete</button>}
            <span className="mr-auto min-w-0 text-[0.9375rem] text-muted max-sm:w-full max-sm:empty:hidden" data-ipo-say>{empty && draft ? <span className="font-medium text-warn-700">{empty} {empty === 1 ? 'line has' : 'lines have'} no price yet <button type="button" onClick={() => setFind(find + 1)} className="ml-1 font-semibold text-brand-700 hover:underline">Show me</button></span> : null}</span>
            {draft ? <Button onClick={stop} className={ALSO} data-ipo-stop>Cancel</Button> : (
              <Menu align="end" width={260} trigger={<Button className={ALSO} data-ipo-more>More</Button>}>
                {has && <MenuItem icon={<FilePen className="h-4 w-4" />} onSelect={() => { const ls = p.check?.lines; noCheck(); if (ls) start(ls) }} data-ipo-takeback>Change it</MenuItem>}
                {has && !mine && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={() => void checkFromMine(p.id)} data-ipo-mine>Send from my WhatsApp</MenuItem>}
                {has && !p.check?.missed && !p.check?.own && !mine && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={() => void deliverCheck(p.id)}>Send it to {p.check!.who} again</MenuItem>}
                {(p.status === 'Sent' || p.status === 'Accepted') && !has && <MenuItem icon={<FilePen className="h-4 w-4" />} onSelect={() => start(p.lines)} data-ipo-change>Change it</MenuItem>}
                {p.status === 'Sent' && !has && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={fromMine} data-ipo-mine>Send from my WhatsApp</MenuItem>}
                {p.status === 'Sent' && !p.missed && !p.own && <MenuItem icon={<Send className="h-4 w-4" />} onSelect={again}>Send it again</MenuItem>}
                {job && <MenuItem icon={<Building2 className="h-4 w-4" />} onSelect={() => { s.closeAll(); s.go({ page: 'job', id: p.jobId }) }}>Open project</MenuItem>}
                <MenuItem icon={<Clock className="h-4 w-4" />} onSelect={() => setPast(!past)} data-ipo-past>{past ? 'Hide the history' : 'History'}</MenuItem>
                <MenuSep />
                <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={del} data-ipo-delete>Delete</MenuItem>
              </Menu>
            )}
            {main}
          </div>
        }
      >
        <div data-ipo-win={p.id}>
          {has && !mine && !!poStuck(s, p.id, 'check') && <NotThere who={p.check!.who} on={p.check!} sure={poStuck(s, p.id, 'check') === 'yes'} go={() => void checkFromMine(p.id)} />}
          {has && p.check?.lines && !draft && <div className={WARN_ROW} data-check-change><span className="min-w-0 flex-1">{who} has this PO. This is the change to it: {fmtMoney(ipoTotal(p))} → {fmtMoney(ipoTotal({ ...p, lines: p.check.lines }))}.</span></div>}
          {back && !draft && (
            <div className={WARN_ROW} data-check-back>
              <span className="min-w-0 flex-1"><b className="font-semibold">{p.check!.who} sent {p.check!.lines ? 'the change' : 'it'} back.</b>{p.check!.note ? ` ${p.check!.note}` : ''}{p.check!.changed?.length ? <span className="mt-0.5 block text-ink-2">He changed {together(p.check!.changed)}</span> : null}</span>
              {p.check!.lines && <Button onClick={() => start(p.check!.lines!)}>Open the change</Button>}
            </div>
          )}
          {p.check?.ok && !!p.check.changed?.length && p.status === 'Sent' && <div className="mb-4 rounded-[0.875rem] bg-wash px-4 py-3 text-[0.9375rem] text-ink" data-check-changed>{p.check.who} changed: {together(p.check.changed)}</div>}
          {p.status === 'Sent' && !has && poStuck(s, p.id, 'po') === 'yes' && <NotThere who={who} on={p} sure go={fromMine} />}
          {qbBad && <div className={WARN_ROW} data-ipo-qb-warn><IPOQb p={p} /></div>}
          {draft && bulk && <BulkBar key={bulk} rows={rows} start={bulk} onShow={setLook} onApply={(d, how) => { const was = draft; change(d.rows); shutMany(); kept.many(d, how, () => setDraft(was)) }} onClose={shutMany} />}
          <PoAreas key={draft ? 'edit' : 'read'} lines={look?.rows || rows} changes={p.changes} beside={beside ? b1 : undefined} hot={look?.hit} locked={!!look} onChange={draft ? change : undefined} onBulk={(room) => { setLook(null); setBulk(`room:${room}`) }} find={find} folded={!draft && new Set(lines.map((l) => l.room || '')).size > 4} />
          <IPOPay p={p} total={total} />
          {past && <IPOHistory p={p} />}
        </div>
      </PoShell>
      {(sending === 'him' || sending === 'check' || sending === 'see') && draft && <SendPo look={sending === 'see'} level={level + 1} jobId={p.jobId} crew={p.crew} lines={draft} ests={p.ests} id={p.id} rev={(p.rev || 1) + 1} change start={sending === 'see' ? 'him' : sending} bare={empty} onSend={(first) => { setSending(null); go(first) }} onClose={() => setSending(null)} />}
      {sending === 'look' && <SeePo level={level + 1} p={p} onClose={() => setSending(null)} />}
    </>
  )
}

/** (Dec 29, 13:07, Jacob: "David said he didn't get a PO") it didn't get to him on WhatsApp: said plainly, with the way that does */
function NotThere({ who, on, sure, go }: { who: string; on: { by?: string[]; missed?: string }; /** WhatsApp said no, or it waits. Else: no word from it yet */ sure: boolean; go: () => void }) {
  const mail = on.by?.includes('email')
  return <div className={WARN_ROW} data-not-there><span className="min-w-0 flex-1 max-sm:basis-full"><b className="font-semibold">{sure ? `${who} doesn’t have it on WhatsApp yet.` : `${who} hasn’t opened it yet.`}</b>{mail ? ' It’s in his email.' : on.missed ? ` ${on.missed.replace(/^WhatsApp: /, '').replace(/^./, (x) => x.toUpperCase()).replace(/\.$/, '')}.` : ''}</span><Button variant="primary" className="rounded-full max-md:rounded-full max-sm:w-full" onClick={go} data-not-there-go>Send from my WhatsApp</Button></div>
}
/** its copy in QuickBooks: there, with its number — or not yet, why, and what to do about it */
function IPOQb({ p }: { p: IPO }) {
  const s = useStore()
  const [busy, setBusy] = React.useState(false)
  const again = () => { setBusy(true); void pushIPO(p.id, { say: true }).finally(() => setBusy(false)) }
  if (p.qb?.id && !p.qb.error) return <a href={`https://app.qbo.intuit.com/app/purchaseorder?txnId=${encodeURIComponent(p.qb.id)}`} target="_blank" rel="noopener noreferrer" className="text-[0.9375rem] text-ink underline-offset-2 hover:underline" data-ipo-qb="in">{p.qb.closed ? 'Closed in QuickBooks' : 'In QuickBooks'}</a>
  if (p.qb?.error === 'novendor') return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-2" data-ipo-qb="who">
      {vendorChoices.length
        ? <span className="min-w-[14rem] flex-1"><SearchSelect label={`Which vendor is ${PEOPLE[p.crew].short}?`} value="" onChange={(v) => { if (!v) return; s.commit((st) => { st.rules.qbVendors = { ...(st.rules.qbVendors || {}), [v]: p.crew } }, undefined, { undo: false }); again() }} options={vendorChoices.map((v) => ({ key: v.id, label: v.name }))} placeholder={`Which vendor is ${PEOPLE[p.crew].short}?`} /></span>
        : <Button size="sm" disabled={busy} onClick={again}>{busy ? 'Looking' : `Pick ${PEOPLE[p.crew].short} in QuickBooks`}</Button>}
    </span>
  )
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.9375rem]" data-ipo-qb="out">
      <span className={p.qb?.error ? 'font-medium text-warn-700' : 'text-muted'}>{busy ? 'Going into QuickBooks' : p.qb?.error ? `Not in QuickBooks yet. ${p.qb.error}` : 'Not in QuickBooks yet'}</span>
      {!busy && p.status !== 'Rejected' && <Button onClick={again} data-ipo-qb-again>{p.qb?.error ? 'Try again' : 'Put it in'}</Button>}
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

/** what we've paid him on this PO, week by week, from the daily updates */
function IPOPay({ p, total }: { p: IPO; total: number }) {
  const s = useStore()
  if (p.status !== 'Accepted' || !['owner', 'accounting', 'pm'].includes(s.role)) return null
  const weeks = PAY_WEEKS.map((w) => {
    const r = payRow(s, p.crew, w)
    const amount = r ? r.calc.lines.filter((l) => l.jobId === p.jobId).reduce((n, l) => n + (l.amount || 0), 0) : 0
    return { w, r, amount }
  }).filter((x) => x.amount > 0)
  const earlier = PAID_EARLIER[p.id] || 0
  if (!weeks.length && !earlier) return null
  const paid = earlier + weeks.filter((x) => x.r && ['approved', 'paid'].includes(x.r.state)).reduce((n, x) => n + x.amount, 0)
  return (
    <div className="mt-6">
      <div className="flex items-baseline justify-between">
        <span className="text-[0.8125rem] font-medium text-muted">Weekly pay · from the daily updates</span>
        <span className="text-[0.8125rem] tnum text-muted">Paid <b className="font-semibold text-ink">{fmtMoney(paid)}</b> of {fmtMoney(total)}</span>
      </div>
      <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-wash-2"><span className="bg-ok-500" style={{ width: `${Math.min(100, (paid / total) * 100)}%` }} /></div>
      <div className="mt-2 flex flex-col">
        {earlier > 0 && (
          <div className="flex items-center gap-3 border-b border-line-2 py-2.5 text-[0.875rem]">
            <span className="flex-1 text-ink">{shiftText('Before Sep 14')} <span className="text-muted">· in QuickBooks</span></span>
            <EstTag cat="approved" word="Paid" />
            <span className="w-[5.625rem] text-right font-semibold tnum text-ink">{fmtMoney(earlier)}</span>
          </div>
        )}
        {weeks.map(({ w, r, amount }) => (
          <button key={w.key} onClick={() => s.open({ t: 'pay', crew: p.crew, week: w.key })} className="flex items-center gap-3 border-b border-line-2 py-2.5 text-left text-[0.875rem] last:border-0 row-hover">
            <span className="flex-1 text-ink">Week of {w.label}</span>
            {r && <EstTag cat={PAY_TAG[r.state].cat} word={PAY_TAG[r.state].word} />}
            <span className="w-[5.625rem] text-right font-semibold tnum text-ink">{fmtMoney(amount)}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
