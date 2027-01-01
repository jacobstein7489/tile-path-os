/* (Dec 31, 22:24, Jacob: "I think we should automate it no?") An installer's bill that's approved goes into QuickBooks by itself, on his PO there
 * (lib/qbbill). It's paid there, and that comes back here by itself: the bill is paid, and his page says so.
 * One that didn't get in goes again by itself (the app opened, every ten minutes). One that needs somebody is a line on Today, and the
 * bill says what to do. Taken back before it's paid, it's out of QuickBooks too */
import { useStore, newTask, closeTasks, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { TODAY } from '@/tileos/lib/today'
import { PEOPLE, crewInfo, type PersonKey } from '@/tileos/data/model'
import { dayHere } from '@/lib/wajob'
import { billSum, linesOfPo, muchSaid, nowOf, weekSaid, type CrewBill, type PoRow } from '@/lib/crewbill'
import { cash } from '@/lib/poline'
import type { BillIn } from '@/lib/quickbooks'
import { qbLive, qbWords } from './qbsync'
import { approvedFor, qbEstimatesKept, type QbEst } from './qbscope'
import { installerEmails } from './mailout'
import { NO_VENDOR, OFFLINE, poOf, pushIPO, setVendorChoices, vendorOfCrew, waitsForQb } from './qbpo'

const S = () => useStore.getState()
/** who can put one in: whoever works with the money */
const CAN = ['owner', 'pm', 'office', 'accounting']
/** (Settings, Automations) they go in by themselves */
export const billsGoIn = (s: Pick<Store, 'rules'>) => !(s.rules.autoOff || []).includes('bill-qb')
/** it's there, and nobody deleted it */
export const billIsIn = (b: Pick<CrewBill, 'qb'>) => !!b.qb?.id && !b.qb.gone
/** QuickBooks is connected, and this version of it takes bills */
export const billsLive = () => !!REAL.qb?.bill && qbLive()
/* what QuickBooks has isn't something Undo takes back */
const quiet = (id: string, f: (b: CrewBill, s: Store) => void) => useStore.setState((s: any) => { const b = s.bills.find((x: CrewBill) => x.id === id); if (b) f(b, s) })
const log = (b: CrewBill, text: string) => { b.log = [...(b.log || []), { at: new Date().toISOString(), who: 'system', text }] }

/** the bill as QuickBooks gets it: what's approved of each line, on the line of his PO it's for */
export function billOf(s: Store, b: CrewBill, ests: QbEst[]): BillIn {
  const crew = b.crew as PersonKey, pos = new Map<string, { all: ReturnType<typeof linesOfPo>; d: ReturnType<typeof poOf>; id?: string }>()
  b.lines.forEach((l) => { const p = l.po && !pos.has(l.po) ? s.ipos.find((x) => x.id === l.po) : undefined; if (p) pos.set(p.id, { all: linesOfPo(p as unknown as PoRow).filter((x) => x.amount), d: poOf(s, p, ests), ...(p.qb?.id ? { id: p.qb.id } : {}) }) })
  const jobOf = (id?: string) => { const j = id ? s.jobs[id] : undefined; return j ? approvedFor(j, ests)[0]?.customerId || j.qb?.contract || undefined : undefined }
  const lines = b.lines.filter((l) => !l.no && nowOf(l).amount > 0).map((l): BillIn['lines'][number] => {
    const x = nowOf(l), p = l.po ? pos.get(l.po) : undefined, at = p ? p.all.findIndex((y) => y.key === l.id.split('|')[1]) : -1, on = at >= 0 ? p!.d.lines[at] : undefined, job = p?.d.customerId || jobOf(l.jobId)
    return {
      amount: x.amount, ...(l.of && x.n ? { n: x.n } : {}), ...(l.rate ? { rate: l.rate } : {}), description: [l.room, l.item, l.of || l.pct ? muchSaid(l) : 'Not on his PO'].filter(Boolean).join(' · '),
      ...(on?.itemName ? { itemName: on.itemName } : {}), ...(job ? { customerId: job } : {}), ...(on && p!.id ? { po: { id: p!.id, words: on.description, at, pay: on.amount } } : {}),
    }
  })
  const [, mm, dd] = b.week.split('-'), nth = /\.(\d+)$/.exec(b.id)?.[1], phone = s.team.find((m) => m.key === crew)?.phone || crewInfo[crew]?.phone, mail = installerEmails(s, crew)[0]
  return {
    qbId: b.qb?.gone ? undefined : b.qb?.id, key: b.qb?.key || '', word: b.id, vendorId: vendorOfCrew(s, crew), vendorName: PEOPLE[crew]?.name || '', ...(phone ? { vendorPhone: phone } : {}), ...(mail ? { vendorEmail: mail } : {}),
    date: dayHere(b.at) || TODAY, doc: `${(PEOPLE[crew]?.short || 'Installer').slice(0, 10)} ${mm}-${dd}-${b.week.slice(2, 4)}${nth ? `-${nth}` : ''}`, note: weekSaid(b.week), lines,
    taken: s.bills.filter((y) => y.id !== b.id && y.qb?.id).map((y) => y.qb!.id!),
  }
}

type How = { /** somebody pressed it: say it's in */ say?: boolean; /** by itself, again: nothing pops up */ again?: boolean; /** he isn't there: make him a vendor */ add?: boolean }
const busy = new Map<string, Promise<boolean>>()
/** it's on its way there right now */
export const billGoing = (id: string) => busy.has(id)
/** put it in, or change the one there. One at a time for a bill */
export function pushBill(id: string, o: How = {}): Promise<boolean> {
  const was = busy.get(id), run = (was ? was.catch(() => false) : Promise.resolve(false)).then(() => put(id, o))
  busy.set(id, run)
  void run.finally(() => { if (busy.get(id) === run) busy.delete(id) })
  return run
}
const TODO = (id: string) => `qbbill-${id}`
const tried = new Map<string, number>()
async function put(id: string, o: How): Promise<boolean> {
  const b0 = S().bills.find((x) => x.id === id)
  if (!REAL.qb?.bill || !b0 || b0.before || !['approved', 'paid'].includes(b0.state) || !CAN.includes(S().role)) return false
  /* its own word there: asked twice after a dropped connection, it's made once. After a no, a new one. Kept before anything else, so one that
     can't go now goes by itself later */
  if (!b0.qb?.key || b0.qb.gone || (!b0.qb.id && b0.qb.error && b0.qb.error !== OFFLINE)) quiet(id, (b) => { b.qb = { ...(b.qb?.gone ? {} : b.qb || {}), key: `${id.slice(0, 24)}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` } })
  if (!qbLive()) return false
  tried.set(id, Date.now())
  /* his POs go first, so the bill is on them */
  for (const po of new Set(b0.lines.map((l) => l.po).filter((x): x is string => !!x))) { const p = S().ipos.find((x) => x.id === po); if (p && waitsForQb(p)) await pushIPO(p.id, { again: true }) }
  const ests = (await qbEstimatesKept()) || [], s = S(), b = s.bills.find((x) => x.id === id)
  if (!b || !['approved', 'paid'].includes(b.state)) return false
  const d = billOf(s, b, ests), crew = b.crew as PersonKey, he = PEOPLE[crew]?.short || 'The installer'
  if (!d.lines.length) return false
  const r = await REAL.qb.bill({ ...d, ...(o.add ? { newVendor: true } : {}) }).catch(() => ({ ok: false as const, why: 'offline', detail: undefined, vendors: undefined }))
  if (!r.ok) {
    if (r.vendors) setVendorChoices(r.vendors)
    const ask = r.why === 'novendor', why = ask ? `Who is ${he} in QuickBooks?` : qbWords(r).replace(/[.\s]+$/, ''), off = why === OFFLINE
    quiet(id, (x, st) => {
      x.qb = { ...x.qb!, error: ask ? NO_VENDOR : why }
      /* it goes again by itself when there's internet. Anything else needs somebody: on Today till it's in */
      if (off) return
      const title = ask ? `Pick ${he} in QuickBooks, for his bill` : `${he}’s bill isn’t in QuickBooks`, t = st.tasks.find((y) => y.id === TODO(id))
      if (t && t.state !== 'done') { t.title = title; t.where = ask ? cash(billSum(b)) : why; return }
      if (t) st.tasks = st.tasks.filter((y) => y.id !== TODO(id))
      newTask(st, { id: TODO(id), jobId: b.lines.find((l) => l.jobId)?.jobId || null, title, type: 'Money', owner: s.team.find((m) => m.role === 'accounting' && m.status !== 'off')?.key as PersonKey || 'ys', for: ['owner', 'accounting'], state: 'now', due: 'Today', dueTone: 'warn', tone: 'warn', where: ask ? cash(billSum(b)) : why, action: { label: 'Open', kind: 'crewbill:' + id } } as Parameters<typeof newTask>[1])
    })
    if (!o.again && !off) showPop({ title: `${he}’s bill isn’t in QuickBooks yet`, sub: ask ? `Who is ${he} there? Open the bill and pick him, once.` : `${why}.`, tone: 'warn' })
    else if (o.say) showPop({ title: `${he}’s bill isn’t in QuickBooks yet`, sub: `${why}.`, tone: 'warn' })
    return false
  }
  /* taken back while it was on its way: out again */
  if (!S().bills.some((x) => x.id === id && ['approved', 'paid'].includes(x.state))) { if (!r.linked) void dropFrom({ id: r.id, word: id }, he); return false }
  const fresh = !b.qb?.id || !!b.qb.gone
  quiet(id, (x, st) => {
    if (vendorOfCrew(st, crew) !== r.vendorId) st.rules.qbVendors = { ...(st.rules.qbVendors || {}), [r.vendorId]: crew }
    closeTasks(st, [TODO(id)], 'In QuickBooks')
    x.qb = { key: x.qb?.key, id: r.id, ...(r.doc ? { doc: r.doc } : {}), ...(r.linked ? { hand: true } : {}), ...(r.onPo ? { onPo: true } : {}) }
    log(x, r.linked ? `It was in QuickBooks already${r.doc ? ` as ${r.doc}` : ''}. That one is its copy` : `${fresh ? 'In QuickBooks' : 'Updated in QuickBooks'}${r.onPo ? ', on his PO' : ''}${r.nojob ? '. The job isn’t there any more, so it’s on no job' : ''}`)
    if (r.paid && x.state === 'approved') { x.state = 'paid'; x.paid = { by: 'system', at: new Date().toISOString() }; log(x, 'Paid in QuickBooks') }
  })
  if (o.say) showPop({ title: `${he}’s bill is in QuickBooks` })
  return true
}
/** he's picked, or he's added there: kept for everything of his, and this one goes in */
export function pickBillVendor(id: string, vendorId: string): Promise<boolean> {
  const crew = S().bills.find((b) => b.id === id)?.crew as PersonKey | undefined
  if (!crew) return Promise.resolve(false)
  if (vendorId === 'new') return pushBill(id, { say: true, add: true })
  S().commit((st) => { st.rules.qbVendors = { ...Object.fromEntries(Object.entries(st.rules.qbVendors || {}).filter(([, k]) => k !== crew)), [vendorId]: crew } }, undefined, { undo: false })
  return pushBill(id, { say: true })
}

/* ---------------- taken back ---------------- */
const WHY_STAYS: Record<string, string> = { paid: 'Something is paid on it there, so it stays', byhand: 'It was put in there by hand, so it stays' }
async function dropFrom(d: { id: string; word: string }, he: string) {
  const r = await REAL.qb!.dropBill!(d).catch(() => ({ ok: false as const, why: 'offline' }))
  if (!r.ok) showPop({ title: `${he}’s bill is still in QuickBooks`, sub: `${WHY_STAYS[r.why] || `${qbWords(r).replace(/[.\s]+$/, '')}. Take it out there`}.`, tone: 'warn' })
}
/** its approval is undone, or it's deleted: out of QuickBooks too (one put in there by hand stays) */
export function takeOut(b: CrewBill) {
  if (!b.qb?.id || b.qb.gone || b.qb.hand || !REAL.qb?.dropBill || !qbLive()) return
  void dropFrom({ id: b.qb.id, word: b.id }, PEOPLE[b.crew as PersonKey]?.short || 'The installer')
}

/* ---------------- by themselves ---------------- */
/** approved, and not in there: it goes (again). One that waits for somebody to pick who he is: once when the app opens */
const toGo = (s: Store, b: CrewBill) => !b.before && (b.state === 'approved' || (b.state === 'paid' && !!b.qb?.key)) && !b.qb?.gone && (!b.qb?.id || !!b.qb.error) && (billsGoIn(s) || !!b.qb?.error)
/** what's paid there is paid here: the ones that wait, and the ones it paid lately (a payment taken off there is taken off here) */
const LATELY = 30 * 864e5
export async function syncBills(o: { now?: boolean } = {}): Promise<void> {
  if (!billsLive() || !CAN.includes(S().role)) return
  const wait = o.now ? 20_000 : 9 * 60_000
  for (const b of S().bills.filter((x) => toGo(S(), x) && (x.qb?.error !== NO_VENDOR || !tried.has(x.id)) && Date.now() - (tried.get(x.id) || 0) > wait).slice(0, 12)) await pushBill(b.id, { again: true })
  if (!REAL.qb?.billsAt) return
  const mine = S().bills.filter((b) => billIsIn(b) && !busy.has(b.id) && (b.state === 'approved' || (b.state === 'paid' && b.paid?.by === 'system' && Date.now() - Date.parse(b.paid.at) < LATELY)))
  if (!mine.length) return
  const r = await REAL.qb.billsAt(mine.map((b) => b.qb!.id!)).catch(() => ({ ok: false as const }))
  if (!r.ok) return
  r.bills.forEach((at) => {
    const b = mine.find((x) => x.qb!.id === at.id)
    if (!b) return
    const sum = billSum(b), paid = at.total > 0 && at.balance < 0.005, other = !at.gone && Math.abs(at.total - sum) > 0.005 ? at.total : undefined
    if (!at.gone && b.state === 'approved' && !paid && b.qb!.total === other) return
    if (!at.gone && b.state === 'paid' && paid) return
    quiet(b.id, (x) => {
      if (!x.qb || x.qb.id !== at.id) return
      if (at.gone) { if (x.state === 'approved') { x.qb.gone = true; log(x, 'It was deleted in QuickBooks') } return }
      if (other) x.qb.total = other; else delete x.qb.total
      if (paid && x.state === 'approved') { x.state = 'paid'; x.paid = { by: 'system', at: at.paidOn && at.paidOn !== TODAY ? `${at.paidOn}T17:00:00.000Z` : new Date().toISOString() }; log(x, `Paid in QuickBooks, ${cash(at.total)}`) }
      else if (!paid && x.state === 'paid') { x.state = 'approved'; delete x.paid; log(x, 'The payment was taken off in QuickBooks') }
    })
  })
}
