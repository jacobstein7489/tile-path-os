/* (Dec 25, 16:56, Jacob: "the source of truth should be here… but essentially we still need to rely on QuickBooks because
 * we're not an accounting software") an installer's PO is made here, once. The moment it goes to him, its copy goes into
 * QuickBooks by itself: his vendor, the job, each line at his price. A revision changes the one there; turned down or
 * deleted here, it's closed there.
 * (Dec 31, 13:34, Jacob: "I just sent the PO… I don't see it created in QuickBooks") One that didn't get in goes again by itself, till it's in.
 * One that needs somebody (which vendor he is, something to fix there) is a line on Today, and the PO says what to do */
import { useStore, newTask, closeTasks, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { NOW, TODAY, isoFromLabel } from '@/tileos/lib/today'
import { PEOPLE, crewInfo, type PersonKey } from '@/tileos/data/model'
import type { IPO } from '@/tileos/data/field'
import type { PoIn } from '@/lib/quickbooks'
import { qbLive, qbWords } from './qbsync'
import { qbEstimatesKept, approvedFor, type QbEst } from './qbscope'
import { installerEmails } from './mailout'
import { byRate, cash, inDollars, payFor } from '@/lib/poline'
import { ipoTotal } from './poratio'
import { outOfRooms, poFromEstimates } from './poest'
import { WHOLE } from '@/lib/estheads'

/* what QuickBooks has isn't something Undo takes back */
const quiet = (id: string, f: (p: IPO) => void) => useStore.setState((s: any) => { const p = s.ipos.find((x: IPO) => x.id === id); if (p) f(p) })
/** the installer's vendor in QuickBooks, as matched before */
export const vendorOfCrew = (s: Pick<Store, 'rules'>, crew: PersonKey) => Object.entries(s.rules.qbVendors || {}).find(([, k]) => k === crew)?.[0]
/** who he could be there, when nobody is him for sure (asked once, on the PO): the likely ones first */
export let vendorChoices: { id: string; name: string }[] = []
export const setVendorChoices = (l: { id: string; name: string }[]) => { vendorChoices = l }
/** kept on a PO that didn't get in: nobody there is him for sure, or it never got to the server. Anything else is QuickBooks' own words */
export const NO_VENDOR = 'novendor', OFFLINE = qbWords({ why: 'offline' })

/** the PO as QuickBooks gets it */
export function poOf(s: Store, p: IPO, ests: QbEst[]): PoIn {
  const job = s.jobs[p.jobId]
  /* filed there under the job of the estimate it's made from */
  const appr = job ? approvedFor(job, ests) : []
  const est = (p.ests && appr.find((e) => p.ests!.includes(e.id))) || appr[0], customerId = est?.customerId || job?.qb?.contract || undefined
  const lines = [
    ...p.lines.map((l) => ({ amount: l.amount, n: l.n, rate: l.rate, itemName: s.items.find((i) => i.id === l.itemId)?.qb || undefined, description: [l.room, l.item, l.note, l.qty].filter(Boolean).join(' · ') })),
    ...p.changes.filter((c) => c.status !== 'pending').map((c) => ({ amount: c.amount, n: undefined, itemName: undefined, description: [c.co, c.text, c.qty].filter(Boolean).join(' · ') })),
  ].filter((l) => l.amount)
  const shut = p.status === 'Rejected', phone = s.team.find((m) => m.key === p.crew)?.phone || crewInfo[p.crew]?.phone, mail = installerEmails(s, p.crew)[0]
  return {
    qbId: p.qb?.id, key: p.qb?.key || '', vendorId: vendorOfCrew(s, p.crew), vendorName: PEOPLE[p.crew]?.name || '', ...(phone ? { vendorPhone: phone } : {}), ...(mail ? { vendorEmail: mail } : {}),
    /* this device hasn't read the estimate yet: the server does */
    ...(customerId ? { customerId } : p.ests?.find((x) => /^\d+$/.test(x)) ? { estId: p.ests.find((x) => /^\d+$/.test(x)) } : {}),
    lines, docNumber: p.id, note: [`From Tile OS · ${p.id}${p.rev ? ` revision ${p.rev}` : ''}`, job?.name, shut ? 'Turned down' : ''].filter(Boolean).join(' · '),
    ...(shut ? { status: 'Closed' as const } : p.qb?.closed ? { status: 'Open' as const } : {}),
  }
}

type How = { /** somebody pressed it: say it's in */ say?: boolean; /** by itself, again: nothing pops up */ again?: boolean; /** he isn't there: make him a vendor */ add?: boolean }
const busy = new Map<string, Promise<boolean>>()
/** put it in QuickBooks, or change the one there. One at a time for a PO: a change made meanwhile goes right after */
export function pushIPO(id: string, o: How = {}): Promise<boolean> {
  const was = busy.get(id)
  const run = (was ? was.catch(() => false) : Promise.resolve(false)).then(() => put(id, o))
  busy.set(id, run)
  void run.finally(() => { if (busy.get(id) === run) busy.delete(id) })
  return run
}
/** it's on its way there right now */
export const isGoing = (id: string) => busy.has(id)
const TODO = (id: string) => `qbpo-${id}`
async function put(id: string, o: How): Promise<boolean> {
  if (!REAL.qb?.po) return false
  const p0 = useStore.getState().ipos.find((x) => x.id === id)
  /* a draft isn't anything yet; one turned down that never got there doesn't have to */
  if (!p0 || p0.status === 'Draft') return false
  if (p0.status === 'Rejected' && !p0.qb?.id) { useStore.setState((s: any) => { closeTasks(s, [TODO(id)], 'He said no') }); return false }
  /* its own word there: asked twice after a dropped connection, it's made once. After a no, a new one: QuickBooks gives the same word the same
     answer. Kept before anything else, so one that can't go now goes by itself later */
  if (!p0.qb?.key || (!p0.qb.id && p0.qb.error && p0.qb.error !== OFFLINE)) quiet(id, (p) => { p.qb = { ...(p.qb || {}), key: `${id}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` } })
  if (!qbLive()) return false
  const ests = (await qbEstimatesKept()) || []
  const s = useStore.getState()
  const p = s.ipos.find((x) => x.id === id)
  if (!p) return false
  const d = poOf(s, p, ests)
  if (!d.lines.length) return false
  tried.set(id, Date.now())
  const r = await REAL.qb.po({ ...d, ...(o.add ? { newVendor: true } : {}) }).catch(() => ({ ok: false as const, why: 'offline', detail: undefined, vendors: undefined }))
  const who = PEOPLE[p.crew]?.short || 'The installer', job = s.jobs[p.jobId]?.name
  if (!r.ok) {
    if (r.vendors) vendorChoices = r.vendors
    const ask = r.why === 'novendor', why = ask ? `Who is ${who} in QuickBooks?` : qbWords(r).replace(/[.\s]+$/, ''), off = why === OFFLINE
    useStore.setState((st: any) => {
      const x = st.ipos.find((y: IPO) => y.id === id)
      if (!x) return
      x.qb = { ...x.qb!, error: ask ? NO_VENDOR : why }
      /* it goes again by itself when there's internet. Anything else needs somebody: on Today till it's in */
      if (off) return
      const title = `${ask ? `Pick ${who} in QuickBooks, for ${id}` : `${id} isn’t in QuickBooks`}${job ? ` · ${job}` : ''}`, t = st.tasks.find((y: { id: string }) => y.id === TODO(id))
      if (t && t.state !== 'done') { t.title = title; t.where = ask ? id : why; return }
      if (t) st.tasks = st.tasks.filter((y: { id: string }) => y.id !== TODO(id))
      newTask(st, { id: TODO(id), jobId: p.jobId, title, type: 'Money', owner: 'ys', for: ['owner', 'pm'], state: 'now', due: 'Today', dueTone: 'warn', tone: 'warn', where: ask ? id : why, action: { label: 'Open PO', kind: 'ipoqb:' + id } })
    })
    if (!o.again && !off) showPop({ title: `${id} isn’t in QuickBooks yet`, sub: ask ? `Who is ${who} there? Open the PO and pick him, once.` : `${why}. It’s on your Today.`, tone: 'warn' })
    else if (o.say) showPop({ title: `${id} isn’t in QuickBooks yet`, sub: `${why}.`, tone: 'warn' })
    return false
  }
  const fresh = !p.qb?.id
  useStore.setState((st: any) => {
    if (vendorOfCrew(st, p.crew) !== r.vendorId) st.rules.qbVendors = { ...(st.rules.qbVendors || {}), [r.vendorId]: p.crew }
    closeTasks(st, [TODO(id)], 'In QuickBooks')
    const x = st.ipos.find((y: IPO) => y.id === id)
    if (!x) return
    x.qb = { ...x.qb, id: r.id, doc: r.doc, error: undefined, closed: p.status === 'Rejected' || undefined, v: PO_V }
    x.log.push({ date: NOW, who: 'system', text: p.status === 'Rejected' ? 'Closed in QuickBooks' : r.linked ? `It was in QuickBooks already${r.doc ? ` as ${r.doc}` : ''}. That one is its copy` : `${fresh ? `In QuickBooks as ${r.doc || 'a new PO'}` : 'Updated in QuickBooks'}${r.nojob ? '. The job isn’t there any more, so it’s on no job' : ''}${howThere(r)}` })
  })
  if (o.say) showPop({ title: `${id} is in QuickBooks` })
  return true
}
/** he's picked, or he's added there: kept for every PO of his, and this one goes in */
export function pickVendor(id: string, vendorId: string): Promise<boolean> {
  const crew = useStore.getState().ipos.find((p) => p.id === id)?.crew
  if (!crew) return Promise.resolve(false)
  if (vendorId === 'new') return pushIPO(id, { say: true, add: true })
  useStore.getState().commit((st) => { st.rules.qbVendors = { ...Object.fromEntries(Object.entries(st.rules.qbVendors || {}).filter(([, k]) => k !== crew)), [vendorId]: crew } }, undefined, { undo: false })
  return pushIPO(id, { say: true }).then((ok) => { if (ok) void retryPOs({ now: true, crew }); return ok })
}

/* ---------------- the ones that didn't get in ---------------- */
const tried = new Map<string, number>()
/** how its lines are written there. 2: to the cent. 3: how many × his rate, always (never one sum on an account) */
const PO_V = 3
/** what was done there so its lines are how many × his rate: a service added, or they couldn't be */
const howThere = (r: { made?: string; sums?: boolean }) => (r.made ? `. QuickBooks had no service an installer’s work can be on, so “${r.made}” was added there` : r.sums ? '. Each line is one sum there: QuickBooks wouldn’t take how many × his rate' : '')
/** (Dec 31) sent since that day and never got as far as having a word of its own: QuickBooks wasn't reached at all when it went out */
const missed = (p: IPO) => !p.qb && (isoFromLabel(p.log.find((l) => /\bsent to /i.test(l.text))?.date) || '') >= '2026-12-31'
/** with him, and not in QuickBooks as it is here (one from before they went in by themselves has no word of its own: it isn't one) */
export const waitsForQb = (p: IPO) => ['Sent', 'Accepted'].includes(p.status) && (p.qb?.key ? !p.qb.id || !!p.qb.error : missed(p))
/** once more, by itself: when the app opens, every ten minutes, and when it's back in view. One that asks who he is: looked for once more when
 *  the app opens (his phone or his email may be here by now), then it waits for the answer */
export async function retryPOs(o: { now?: boolean; crew?: PersonKey } = {}): Promise<void> {
  if (!REAL.qb?.po || !qbLive() || !['owner', 'pm', 'office', 'estimator', 'sales', 'accounting'].includes(useStore.getState().role)) return
  const wait = o.now ? 20_000 : 9 * 60_000
  const list = useStore.getState().ipos.filter((p) => waitsForQb(p) && (o.crew ? p.crew === o.crew : p.qb?.error !== NO_VENDOR || !tried.has(p.id)) && Date.now() - (tried.get(p.id) || 0) > wait)
  toCents()
  for (const p of list.slice(0, 12)) await pushIPO(p.id, { again: true })
  await splitLines()
  await outOfLastRoom()
}
/** (Dec 31) until now a line's pay was in whole dollars, and QuickBooks adds to the cent. The ones there are, once: how many × his rate. A sum
 *  somebody typed in stays that sum */
export function toCents() {
  const s0 = useStore.getState()
  if (s0.rules.poCents || !['owner', 'pm', 'office', 'estimator', 'sales', 'accounting'].includes(s0.role)) return
  s0.commit((s) => {
    s.rules.poCents = TODAY
    s.ipos.forEach((p) => {
      const was = ipoTotal(p), fix = (l: IPO['lines'][number]) => { if (inDollars(l)) l.amount = payFor(l.n, l.rate) }
      p.lines.forEach(fix); p.check?.lines?.forEach(fix)
      if (ipoTotal(p) !== was && ['Sent', 'Accepted'].includes(p.status)) p.log.push({ date: NOW, who: 'system', text: `To the cent now, the way QuickBooks adds it: ${cash(ipoTotal(p))}` })
    })
  }, undefined, { undo: false })
}
/** (Dec 31, 17:04, Jacob: "He put in just 698 instead of splitting it up"; Jan 1, 11:48: "It came in as a lump sum, not divided by the rate") the
 *  ones that went in before with a line's pay as one sum: their lines are written again there, once, as how many × his rate. One that's right
 *  already, or that somebody changed there, closed or billed, is left alone */
const summed = (p: IPO) => ['Sent', 'Accepted'].includes(p.status) && !!p.qb?.id && !p.qb.error && !p.qb.closed && (p.qb.v || 0) < PO_V && p.lines.some(byRate)
async function splitLines() { for (const p of useStore.getState().ipos.filter(summed).slice(0, 8)) await tidy(p.id, 'Its lines in QuickBooks are how many × his rate now') }
async function tidy(id: string, say: string) {
  if (busy.has(id)) return
  const ests = (await qbEstimatesKept()) || [], s = useStore.getState(), p = s.ipos.find((x) => x.id === id)
  if (!p?.qb?.id || p.qb.error || p.qb.closed) return
  const r = await REAL.qb!.po!({ ...poOf(s, p, ests), tidy: true }).catch(() => ({ ok: false as const }))
  if (!r.ok) return
  const left = !!(r as { left?: boolean }).left
  useStore.setState((st: any) => {
    const x: IPO | undefined = st.ipos.find((y: IPO) => y.id === id)
    if (!x) return
    x.qb = { ...x.qb!, v: PO_V }
    if (!left) x.log.push({ date: NOW, who: 'system', text: (r as { sums?: boolean }).sums ? `Its lines were written again in QuickBooks${howThere(r as { sums?: boolean })}` : `${say}${howThere(r as { made?: string })}` })
  })
}
/** (Dec 31, 16:57, Jacob: "we put waterproofing at the bottom, and in here it went into top bathroom 3") the POs there are: what's for the whole
 *  job is out of the last room on them too, on his page and in QuickBooks (features/poest outOfRooms) */
async function outOfLastRoom() {
  const ests = (await qbEstimatesKept()) || []
  if (!ests.some((e) => e.lines.some((l) => l.apart))) return
  const s0 = useStore.getState(), now = (p: IPO, ls: IPO['lines']) => outOfRooms(ls, poFromEstimates(s0, p.jobId, () => 0, ests, p.ests)?.lines)
  const list = s0.ipos.filter((p) => p.status !== 'Rejected' && s0.jobs[p.jobId] && p.lines.some((l) => l.room && l.room !== WHOLE)).map((p) => ({ p, lines: now(p, p.lines), check: p.check?.lines && now(p, p.check.lines) })).filter((x) => x.lines !== x.p.lines || x.check !== x.p.check?.lines)
  if (!list.length) return
  s0.commit((s) => list.forEach((x) => { const p = s.ipos.find((y) => y.id === x.p.id); if (!p) return; p.lines = JSON.parse(JSON.stringify(x.lines)); if (p.check?.lines && x.check) p.check.lines = JSON.parse(JSON.stringify(x.check)) }), undefined, { undo: false })
  for (const x of list.filter((y) => y.p.qb?.id).slice(0, 12)) await tidy(x.p.id, 'What’s for the whole job is out of the last room, in QuickBooks too')
}
/** deleted here: closed there (QuickBooks keeps it, marked closed) */
export function closeIPO(p: IPO) {
  if (!p.qb?.id || !REAL.qb?.po || !qbLive()) return
  const d = poOf(useStore.getState(), { ...p, status: 'Rejected' }, [])
  if (!d.lines.length) return
  void REAL.qb.po({ ...d, note: `From Tile OS · ${p.id} · Deleted there` }).then((r) => { if (!r.ok) showPop({ title: `${p.id} is still open in QuickBooks`, sub: `${qbWords(r)}. Close it there.`, tone: 'warn' }) }).catch(() => showPop({ title: `${p.id} is still open in QuickBooks`, sub: 'Couldn’t reach it. Close it there.', tone: 'warn' }))
}
