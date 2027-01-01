/* (Dec 31) What a builder sees on his own page (lib/clientpage draws it): worked out in one place for the page his link opens (made on the
 * server, lib/client.server) and for the same page shown in the office before it goes. Plain data in, plain data out.
 * Only what's his: his projects once they're won, the updates that were sent to him, the change orders and estimates that were sent and wait
 * for his yes, the contract's invoices. Never the homeowner's own (her upgrades are billed to her), never ours */
import type { ClientAsk, ClientBill, ClientJob, ClientStand, ClientUpdate, ClientView } from '@/lib/clientpage'
import type { DiaryEntry } from '@/tileos/data/field'
import type { MoneyItem } from '@/tileos/data/work'
import type { Job } from '@/tileos/data/model'
import { roomStage } from './roomstage'
import { sayDay } from './updatewords'

/** an estimate in QuickBooks that was emailed to him and nobody answered, and an invoice there */
export type HisEst = { id: string; doc?: string; date: string; customer: string; customerId: string; total: number }
export type HisInv = { id: string; doc?: string; customer: string; customerId: string; date: string; due?: string; total: number; balance: number }
type Room = { name: string; floor?: string; surfaces: { name: string; state?: string; pct?: number; tiledOn?: unknown; groutedOn?: unknown; later?: unknown }[] }
export type ClientIn = {
  name: string; /** one project's own page (a homeowner's) */ one?: boolean; /** "2026-12-31", where the jobs are */ today: string;
  jobs: Pick<Job, 'id' | 'name' | 'address' | 'stage' | 'hold' | 'qb'>[]; rooms: Record<string, Room[] | undefined>; diary: Record<string, DiaryEntry[] | undefined>;
  /** the day his crew is booked to start: only once it's booked, not what we hope for */ starts: Record<string, string | undefined>; money: MoneyItem[];
  /** from QuickBooks. Not connected: nothing, and his bills are the ones here */ qb?: { ests: HisEst[]; invs: HisInv[] };
  /** QuickBooks didn't answer just now */ later?: boolean;
  /** what he said to an estimate, by its id */ said?: Record<string, { why: string } | undefined>;
  /** the page of a day's update, and an estimate on paper */ link?: (jobId: string, day: string) => string | undefined; see?: (est: string) => string | undefined;
  office?: string;
}
const PRICING = ['request', 'estimating', 'proposal', 'followup', 'lost'], OVER = ['closeout', 'complete']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const md = (iso: string) => `${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`
const ISO = /^\d{4}-\d\d-\d\d/
/** "Dec 28", on an update: which one (the last one that was) */
export function dayOf(label: string, today: string): string | undefined {
  const m = /^([A-Z][a-z]{2}) (\d{1,2})$/.exec((label || '').trim()), at = m ? MON.indexOf(m[1]) : -1
  if (!m || at < 0) return undefined
  const of = (y: number) => `${y}-${String(at + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`, y = +today.slice(0, 4)
  return of(y) <= today ? of(y) : of(y - 1)
}
const dayWords = (iso: string) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${iso}T12:00:00Z`))
const up1 = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const last = (c: string) => c.split(':').map((x) => x.trim()).filter(Boolean).pop() || c
const plainAddr = (a?: string) => { const t = (a || '').trim(); return t && !/to confirm/i.test(t) ? t : undefined }
/** what it says beyond the project's own name: "48 Harbor Lane" is at "Toms River, NJ 08753" */
const beyond = (name: string, a: string) => { const n = name.trim().toLowerCase(); return a.toLowerCase() === n ? '' : a.toLowerCase().startsWith(n) && /^[\s,]/.test(a.slice(n.length)) ? a.slice(n.length).replace(/^[\s,]+/, '') : a }

/** a change order that was sent to him and waits for his yes */
export const coWaits = (m: Pick<MoneyItem, 'kind' | 'step' | 'state' | 'amount' | 'meta'>) => m.kind === 'change' && m.step < 0 && m.state === 'upcoming' && !!m.meta?.sent && !!m.amount
/** what it's for, without its number: "Boys bath walls" */
export function coWhat(m: Pick<MoneyItem, 'title' | 'meta'>): { no: string; what: string } {
  const [no, ...rest] = m.title.split(' · '), x = m.meta
  return { no: no.trim(), what: up1((x ? `${x.room} ${(x.surface || '').toLowerCase()}` : rest.join(', ')).trim()) || 'Extra work' }
}
/** whose customer it is in QuickBooks: the project it's for */
const jobOfCust = (jobs: ClientIn['jobs'], id: string) => { const l = jobs.filter((j) => j.qb?.contract && j.qb.contract === id); return l.length === 1 ? l[0] : undefined }

export function clientView(o: ClientIn): ClientView {
  const his = o.jobs.filter((j) => !PRICING.includes(j.stage)), going = his.filter((j) => !OVER.includes(j.stage)), byId = new Map(his.map((j) => [j.id, j]))
  const standOf = (j: ClientIn['jobs'][number]): ClientStand => (j.hold ? 'hold' : j.stage === 'punch' ? 'touch' : j.stage === 'installation' ? 'on' : 'soon')
  const updates = (j: ClientIn['jobs'][number]): ClientUpdate[] => {
    const days = new Map<string, DiaryEntry[]>()
    ;(o.diary[j.id] || []).filter((e) => e.shared?.to?.length).forEach((e) => { const d = dayOf(e.date, o.today); if (d) days.set(d, [...(days.get(d) || []), e]) })
    return [...days.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 30).flatMap(([d, es]) => {
      const say = sayDay(es, o.rooms[j.id] || []), words = (say.words || say.done.join(' ')).trim(), film = say.media.some((m) => m.kind === 'video'), pics = say.media.some((m) => m.kind !== 'video')
      if (!words && !say.media.length) return []
      const link = o.link?.(j.id, d)
      return [{ day: dayWords(d), words, ...(link ? { link, see: film ? 'Watch the video' : pics ? 'See the photos' : 'Open the update' } : {}) }]
    })
  }
  const rank: Record<ClientStand, number> = { on: 0, touch: 1, hold: 2, soon: 3 }
  const jobs = going.map((j): ClientJob => {
    const stand = standOf(j), start = o.starts[j.id], soon = stand === 'soon' && start && ISO.test(start) && start > o.today ? start : undefined, address = plainAddr(j.address)
    return {
      id: j.id, name: j.name, ...(address ? { address, place: beyond(j.name, address) } : {}), stand, ...(soon ? { when: `Starts ${md(soon)}` } : {}),
      rooms: (o.rooms[j.id] || []).filter((r) => r.surfaces?.length).map((r) => ({ name: [r.floor, r.name].filter(Boolean).join(', '), stage: roomStage(r) })), updates: updates(j),
    }
  }).sort((a, b) => rank[a.stand] - rank[b.stand] || a.name.localeCompare(b.name))
  const many = his.length > 1
  const cos = o.money.filter((m) => byId.has(m.jobId) && coWaits(m) && !m.said?.ok).map((m): ClientAsk => {
    const w = coWhat(m), x = m.meta
    return { k: 'co', id: m.id, ...w, ...(many ? { job: byId.get(m.jobId)!.name } : {}), ...(x?.to ? { from: x.from, to: x.to } : {}), amount: m.amount!, ...(m.said && !m.said.ok ? { said: m.said.why || 'Not yet' } : {}) }
  })
  const ests = (o.qb?.ests || []).map((e): ClientAsk => {
    const j = jobOfCust(o.jobs, e.customerId), said = o.said?.[e.id], see = o.see?.(e.id)
    return { k: 'est', id: e.id, no: e.doc || e.id, what: j?.name || last(e.customer), amount: e.total, ...(ISO.test(e.date) ? { day: md(e.date) } : {}), ...(see ? { see } : {}), ...(said ? { said: said.why || 'Not yet' } : {}) }
  })
  /* to pay, the oldest first; paid, the newest first */
  const pays = new Map(o.money.filter((m) => m.qb?.id && m.qb.link && /^https:\/\//.test(m.qb.link)).map((m) => [m.qb!.id!, m.qb!.link!]))
  const bills: (ClientBill & { at: string })[] = o.qb
    ? o.qb.invs.map((i) => { const job = jobOfCust(o.jobs, i.customerId)?.name || last(i.customer), pay = pays.get(i.id); return { no: i.doc || i.id, job, total: i.total, left: i.balance, at: i.date, ...(ISO.test(i.date) ? { day: md(i.date) } : {}), ...(i.due && ISO.test(i.due) ? { due: md(i.due), late: i.due < o.today } : {}), ...(pay ? { pay } : {}) } })
    : o.money.filter((m) => byId.has(m.jobId) && m.kind !== 'custpo' && !!m.ref && !!m.amount && (m.state === 'waiting' || m.state === 'paid')).map((m) => {
      const due = /^Due ([A-Z][a-z]{2} \d{1,2})$/.exec(m.due || '')?.[1], pay = m.qb?.link
      return { no: m.ref!.replace(/^#/, ''), job: byId.get(m.jobId)!.name, total: m.amount!, left: m.state === 'paid' ? 0 : Math.max(0, m.amount! - (m.paid || 0)), at: '', ...(m.state === 'paid' && m.date ? { day: `Paid ${m.date}` } : {}), ...(due ? { due } : {}), ...(pay && /^https:\/\//.test(pay) ? { pay } : {}) }
    })
  const line = ({ at: _at, ...b }: ClientBill & { at: string }): ClientBill => b
  return {
    name: o.name, ...(o.one ? { one: true } : {}), asks: [...cos, ...ests], jobs, done: his.filter((j) => OVER.includes(j.stage)).map((j) => j.name).sort((a, b) => a.localeCompare(b)).slice(0, 60),
    bills: bills.filter((b) => b.left >= 0.01).sort((a, b) => a.at.localeCompare(b.at)).map(line), paid: bills.filter((b) => b.left < 0.01 && b.total > 0).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 24).map(line),
    ...(o.later ? { later: true } : {}), ...(o.office ? { office: o.office } : {}),
  }
}
