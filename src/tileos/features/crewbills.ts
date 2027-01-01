/* (Dec 31, 16:57, Jacob: "I want them to check off items, which the items is going to be essentially their PO. Yaakov is going to see it, review it.
 * He can put in comments, reject, approve. And then it moves to Hodi to approve") The installers' bills, in the office: who sent one, whose turn
 * it is, and what each of them does with it. What a bill is, and what it comes to: lib/crewbill, the same as on his page */
import { useStore, addHist, meOf, type Store } from '@/tileos/store'
import { PEOPLE, CREWS, fmtMoney, type Job, type PersonKey } from '@/tileos/data/model'
import type { IPO } from '@/tileos/data/field'
import { addDaysIso } from '@/tileos/data/calendar'
import { TODAY } from '@/tileos/lib/today'
import { REAL } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { billSum, byJob, leftOf, lineFor, mondayOf, newBillId, openPos, weekSaid, type BillLine, type CrewBill, type Left, type PoRow } from '@/lib/crewbill'
import { autoWho } from './autowho'
import { qbLive } from './qbsync'

type Look = Pick<Store, 'bills' | 'ipos' | 'jobs' | 'team' | 'rules' | 'bookings'>
const S = () => useStore.getState()
const short = (k?: string) => (k && PEOPLE[k as PersonKey]?.short) || 'The office'
const cents = (n: number) => fmtMoney(n, { cents: Math.round(n * 100) % 100 !== 0 })
export { cents as billCash }

/* ---------------- whose turn it is ---------------- */
const holder = (s: Pick<Store, 'team'>, role: string) => s.team.find((m) => m.role === role && m.status !== 'off' && (m.email || m.uid || m.last))?.key as PersonKey | undefined ?? s.team.find((m) => m.role === role && m.status !== 'off')?.key as PersonKey | undefined
/** looks it over first: whoever was picked (Settings, Automations), else the site manager */
export const billChecker = (s: Pick<Store, 'team' | 'rules'>): PersonKey => autoWho(s, 'bill-check') || holder(s, 'site') || meOf('owner')
/** approves it for payment: whoever was picked, else whoever does the books */
export const billPayer = (s: Pick<Store, 'team' | 'rules'>): PersonKey => autoWho(s, 'pay-review') || holder(s, 'accounting') || meOf('owner')
/** asks them for it each week: whoever approves it, or whoever was picked */
export const billAsker = (s: Pick<Store, 'team' | 'rules'>): PersonKey => autoWho(s, 'bill-ask') || billPayer(s)
export const billTurn = (s: Pick<Store, 'team' | 'rules'>, b: CrewBill): PersonKey | undefined => (b.state === 'sent' ? billChecker(s) : b.state === 'checked' ? billPayer(s) : undefined)
/** the ones waiting for him */
export const billsFor = (s: Look, me: PersonKey): CrewBill[] => s.bills.filter((b) => !b.before && billTurn(s, b) === me).sort((a, b) => a.at.localeCompare(b.at))
export const billsWaiting = (s: Look): CrewBill[] => s.bills.filter((b) => !b.before && (b.state === 'sent' || b.state === 'checked'))

/* ---------------- weeks, and who's in them ---------------- */
export const THIS = () => mondayOf(TODAY)
export const weekName = (key: string) => weekSaid(key)
export type BillWeek = { key: string; label: string; tag?: string; bills: CrewBill[] }
/** this week, last week, and every one before that has a bill: the newest first */
export function billWeeks(s: Pick<Store, 'bills'>): BillWeek[] {
  const now = THIS(), last = addDaysIso(now, -7), keys = Array.from(new Set([now, last, ...s.bills.filter((b) => !b.before).map((b) => b.week)])).sort().reverse()
  return keys.map((key) => ({ key, label: weekSaid(key), ...(key === now ? { tag: 'This week' } : key === last ? { tag: 'Last week' } : {}), bills: s.bills.filter((b) => !b.before && b.week === key) }))
}
const ON = ['installation', 'punch', 'closeout']
/** he's working there, or was: the job's going on, or his days on it began */
const begun = (s: Look, j: Job | undefined, crew: PersonKey) => !!j && (ON.includes(j.stage) || s.bookings.some((b) => b.jobId === j.id && b.crew === crew && b.start <= TODAY))
export type HisPo = { p: IPO; job?: Job; left: Left[]; /** all of it, what's billed, what's left */ total: number; did: number; rest: number }
export function hisPos(s: Look, crew: PersonKey, skip?: string): HisPo[] {
  return openPos(s.ipos as unknown as PoRow[], crew).map((x) => {
    const left = leftOf(x, s.bills, skip), total = left.reduce((n, l) => n + l.pay, 0), did = left.reduce((n, l) => n + l.did, 0)
    return { p: x as unknown as IPO, job: s.jobs[x.jobId], left, total, did, rest: left.reduce((n, l) => n + l.amount, 0) }
  })
}
export type CrewWeek = { crew: PersonKey; bill?: CrewBill; /** (no bill yet) his jobs with something left to bill */ pos: HisPo[]; asked?: string }
/** a week's list: his bill, or (this week) that there's none yet from someone who's working */
export function crewWeek(s: Look, week: string): CrewWeek[] {
  const out: CrewWeek[] = [], bills = s.bills.filter((b) => !b.before && b.week === week).sort((a, b) => a.at.localeCompare(b.at))
  const all = Array.from(new Set([...CREWS, ...s.ipos.map((p) => p.crew)]))
  all.forEach((crew) => {
    const his = bills.filter((b) => b.crew === crew);
    his.forEach((bill) => out.push({ crew, bill, pos: [] }))
    if (his.length || week !== THIS()) return
    const pos = hisPos(s, crew).filter((x) => x.rest > 0 && begun(s, x.job, crew))
    if (pos.length) out.push({ crew, pos, asked: s.rules.billAsked?.[crew] && mondayOf(s.rules.billAsked[crew].slice(0, 10)) === week ? s.rules.billAsked[crew] : undefined })
  })
  return out
}
/** (this week) who's working and didn't send one */
export const noBillYet = (s: Look) => crewWeek(s, THIS()).filter((x) => !x.bill)
/** the day the bills come in: Thursday, or the one that was picked */
export const billDay = (s: Pick<Store, 'rules'>) => s.rules.billDay ?? 4
export const billsAsked = (s: Pick<Store, 'rules'>) => !(s.rules.autoOff || []).includes('bill-ask')
/** time to ask for them: from that day on, till the week is over, while someone who's working didn't send his and wasn't asked */
export function billsToAsk(s: Look): CrewWeek[] {
  const day = new Date(`${TODAY}T12:00:00`).getDay()
  if (!billsAsked(s) || (day || 7) < (billDay(s) || 7)) return []
  return noBillYet(s).filter((x) => !x.asked)
}

/* ---------------- what's said about one ---------------- */
export const BILL_TAG: Record<CrewBill['state'], { word: string; cat: 'sent' | 'bad' | 'estimating' | 'quiet' | 'revision' | 'approved' }> = {
  sent: { word: 'To check', cat: 'estimating' }, back: { word: 'Sent back', cat: 'revision' }, checked: { word: 'To approve', cat: 'sent' }, approved: { word: 'Approved', cat: 'approved' }, paid: { word: 'Paid', cat: 'approved' },
}
/** whose it is now, in words: "Yakov checks it" */
export function billStands(s: Pick<Store, 'team' | 'rules' | 'role'>, b: CrewBill): string {
  const me = meOf(s.role), t = billTurn(s, b), who = t === me ? 'You' : short(t)
  if (b.state === 'sent') return `${who} check${t === me ? '' : 's'} it`
  if (b.state === 'checked') return `${who} approve${t === me ? '' : 's'} it`
  if (b.state === 'back') return `${short(b.crew)} fixes it`
  return BILL_TAG[b.state].word
}
export const billJobs = (s: Pick<Store, 'jobs'>, b: Pick<CrewBill, 'lines'>): string[] => byJob(b.lines).map((g) => s.jobs[g.jobId]?.name).filter((x): x is string => !!x)
export const jobsSaid = (names: string[]) => (names.length > 2 ? `${names.length} jobs` : names.join(', '))

/* ---------------- what's done with it ---------------- */
const find = (s: Store, id: string) => s.bills.find((b) => b.id === id)
const stamp = (s: Store) => ({ by: meOf(s.role) as string, at: new Date().toISOString() })
const note = (b: CrewBill, who: string, text: string) => { b.log = [...(b.log || []), { at: new Date().toISOString(), who, text }] }
/** in the Inbox and on the phone of whoever it's for now */
function toNext(s: Store, b: CrewBill, text: string, who: PersonKey) {
  if (who === meOf(s.role)) return
  s.notices.unshift({ id: `cb${Date.now()}`, jobId: byJob(b.lines)[0]?.jobId || undefined, text, when: 'Just now', kind: 'money', unread: true, by: meOf(s.role), for: [who], open: { t: 'crewbill', id: b.id } })
}
/** one line, looked over: not approved, for less, and why */
export function markBill(id: string, line: string, set: Partial<Pick<BillLine, 'no' | 'now' | 'nowN' | 'say'>>) {
  S().commit((s) => {
    const l = find(s, id)?.lines.find((x) => x.id === line)
    if (!l) return
    Object.assign(l, set)
    ;(['no', 'now', 'nowN', 'say'] as const).forEach((k) => { if (l[k] === undefined || l[k] === '' || l[k] === false) delete l[k] })
    /* the same as he sent it: nothing to say */
    if (l.nowN === l.n && l.now === l.amount) { delete l.nowN; delete l.now }
  }, undefined, { undo: false })
}
/** looked over: on to whoever approves it. The one who looks it over approves too: it's approved */
export function passBill(id: string) {
  const s0 = S(), b0 = find(s0, id)
  if (!b0) return
  const payer = billPayer(s0), me = meOf(s0.role), sum = cents(billSum(b0)), he = short(b0.crew)
  if (payer === me) { okBill(id); return }
  s0.commit((s) => {
    const b = find(s, id)!
    b.state = 'checked'; b.checked = stamp(s); note(b, me, `Checked it, ${sum}`)
    toNext(s, b, `New from ${short(me)}: ${he}’s bill to approve, ${sum}`, payer)
  }, `${he}’s bill went to ${short(payer)}`, { close: true, sub: `${sum}, to approve.` })
}
/** approved: it's owed to him */
export function okBill(id: string) {
  const s0 = S(), b0 = find(s0, id)
  if (!b0) return
  const me = meOf(s0.role), sum = cents(billSum(b0)), he = short(b0.crew), goes = qbGoes(s0)
  s0.commit((s) => {
    const b = find(s, id)!
    if (!b.checked) b.checked = stamp(s)
    b.state = 'approved'; b.approved = stamp(s); note(b, me, `Approved ${sum}`)
    byJob(b.lines).filter((g) => s.jobs[g.jobId]).forEach((g) => { const part = billSum({ lines: g.lines }); if (part) addHist(s, g.jobId, { who: me, kind: 'money', title: `${he}’s bill approved, ${cents(part)}`, detail: g.lines.filter((l) => !l.no).map((l) => l.item).join(', '), ref: { t: 'crewbill', id } }) })
  }, goes ? undefined : `${he}’s bill is approved`, { close: true, ...(goes ? { undo: false } : { sub: `${sum}, to pay.` }) })
  if (!goes) return
  /* (Dec 31, 22:24) and into QuickBooks by itself (features/qbbill). Undone: out of there too */
  void import('./qbbill').then((m) => m.pushBill(id))
  showPop({ title: `${he}’s bill is approved`, sub: `${sum}. It’s going into QuickBooks.`, undo: () => unpassBill(id) })
}
/** approved ones go into QuickBooks by themselves: it's connected, it's on (Settings, Automations), and whoever approves may */
const qbGoes = (s: Store) => !!REAL.qb?.bill && qbLive() && !(s.rules.autoOff || []).includes('bill-qb') && ['owner', 'pm', 'office', 'accounting'].includes(s.role)
export function paidBill(ids: string[]) {
  const s0 = S(), list = ids.map((id) => find(s0, id)).filter((b): b is CrewBill => b?.state === 'approved')
  if (!list.length) return
  s0.commit((s) => list.forEach((x) => { const b = find(s, x.id)!; b.state = 'paid'; b.paid = stamp(s); note(b, meOf(s.role), `Paid ${cents(billSum(b))}`) }), list.length === 1 ? `${short(list[0].crew)} is paid, ${cents(billSum(list[0]))}` : `${list.length} bills are paid`)
}
/** back to him, with why: his page has it open again */
export function returnBill(id: string, say: string) {
  const b0 = find(S(), id)
  if (!b0) return
  S().commit((s) => { const b = find(s, id)!; b.state = 'back'; b.back = { ...stamp(s), say: say.trim() }; delete b.checked; note(b, meOf(s.role), `Sent back${say.trim() ? `: ${say.trim()}` : ''}`) }, `${short(b0.crew)}’s bill went back to him`, { close: true, sub: 'His page says why. He fixes it and sends it again.' })
}
/** a step back, when it was pressed by mistake */
export function unpassBill(id: string) {
  const b0 = find(S(), id), was = b0 && JSON.parse(JSON.stringify(b0)) as CrewBill, out = was?.state === 'approved' && !!was.qb?.id && !was.qb.hand
  S().commit((s) => {
    const b = find(s, id)
    if (!b) return
    if (b.state === 'approved') delete b.qb
    if (b.state === 'paid') { b.state = 'approved'; delete b.paid } else if (b.state === 'approved') { b.state = 'checked'; delete b.approved } else if (b.state === 'checked') { b.state = 'sent'; delete b.checked }
    note(b, meOf(s.role), `Back to ${BILL_TAG[b.state].word.toLowerCase()}`)
  }, 'Undone', out ? { undo: false, sub: 'It’s out of QuickBooks too.' } : undefined)
  if (was && out) void import('./qbbill').then((m) => m.takeOut(was))
}
/** (asked first, always: crewbill-ui) one in QuickBooks that isn't paid comes out of there too */
export function deleteBill(id: string) {
  const b0 = find(S(), id), was = b0 && JSON.parse(JSON.stringify(b0)) as CrewBill, out = was?.state === 'approved' && !!was.qb?.id && !was.qb.hand
  S().commit((s) => { s.bills = s.bills.filter((b) => b.id !== id) }, 'Bill deleted', { close: true, ...(out ? { undo: false, sub: 'It’s out of QuickBooks too.' } : {}) })
  if (was && out) void import('./qbbill').then((m) => m.takeOut(was))
}

/** the office puts one in for him (he said it on WhatsApp), or what was billed before this was here */
export function addBill(crew: PersonKey, picks: { l: Left; much: number }[], extras: { item: string; amount: number; jobId?: string }[], o: { before?: boolean; note?: string } = {}): string | undefined {
  const s0 = S(), me = meOf(s0.role), week = THIS(), lines: BillLine[] = picks.map((x) => lineFor(x.l, x.much)).filter((x): x is BillLine => !!x)
  extras.forEach((x, i) => { if (x.item.trim() && x.amount > 0) lines.push({ id: `x${i + 1}`, ...(x.jobId ? { jobId: x.jobId } : {}), item: x.item.trim(), amount: Math.round(x.amount * 100) / 100, extra: true }) })
  if (!lines.length) return undefined
  const at = new Date().toISOString(), id = o.before ? `${crew}.before.${Date.now().toString(36)}` : newBillId(crew, week, s0.bills)
  const bill: CrewBill = { id, crew, week, at, by: me, lines, state: o.before ? 'paid' : 'sent', ...(o.before ? { before: true } : {}), ...(o.note?.trim() ? { note: o.note.trim() } : {}), log: [{ at, who: me, text: o.before ? `Billed before, ${cents(billSum({ lines }))}` : `Put in ${short(crew)}’s bill, ${cents(billSum({ lines }))}` }] }
  s0.commit((s) => { s.bills.push(bill); if (!o.before) toNext(s, bill, `New from ${short(me)}: ${short(crew)}’s bill to check, ${cents(billSum(bill))}`, billChecker(s)) }, o.before ? 'Marked as billed before' : `${short(crew)}’s bill is in`, { close: true, sub: o.before ? `${cents(billSum(bill))} of his work isn’t on his list anymore.` : undefined })
  return id
}

/* ---------------- on one PO ---------------- */
/** what's billed on it so far, each bill's part of it, and what's left */
export function billedOn(s: Pick<Store, 'bills'>, p: Pick<IPO, 'id' | 'crew'>): { b: CrewBill; amount: number }[] {
  return s.bills.filter((b) => b.crew === p.crew && b.state !== 'back').map((b) => ({ b, amount: billSum({ lines: b.lines.filter((l) => l.po === p.id) }) })).filter((x) => x.amount > 0).sort((a, b) => b.b.at.localeCompare(a.b.at))
}
/** (Jan 1, 12:33, Jacob: "I gotta set them up with their login so they can see all their billing, their POs, their tasks") his own page, sent to him the
 *  first time. There's no password: the link is his alone */
export const pageSays = (waits: boolean) => `This is your own page with Cobblestone: your jobs, what’s left to fix, your POs and your bills.${waits ? ' There’s a PO on it waiting for your answer.' : ''} It’s always the same link, so keep it.`
export const pageWords = (crew: PersonKey, link: string, waits: boolean) => `Hi ${short(crew)}. ${pageSays(waits)}\n${link}`
/** the words that ask him for it, with his page */
export const askWords = (crew: PersonKey, link: string) => `Hi ${short(crew)}, what did you finish this week? Check it off on your page and send us your bill.\n${link}`
export const backWords = (crew: PersonKey, say: string, link: string) => `Hi ${short(crew)}, your bill needs a fix${say.trim() ? `: ${say.trim().replace(/[.\s]+$/, '')}` : ''}. Please fix it here and send it again.\n${link}`
