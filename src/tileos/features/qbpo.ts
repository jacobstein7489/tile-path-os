/* (Dec 25, 16:56, Jacob: "the source of truth should be here… but essentially we still need to rely on QuickBooks because
 * we're not an accounting software") an installer's PO is made here, once. The moment it goes to him, its copy goes into
 * QuickBooks by itself: his vendor, the job, each line at his price. A revision changes the one there; turned down or
 * deleted here, it's closed there. Didn't go in: the PO says so, with why, and Try again */
import { useStore, type Store } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import { NOW } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { IPO } from '@/tileos/data/field'
import type { PoIn } from '@/lib/quickbooks'
import { qbLive, qbWords } from './qbsync'
import { qbEstimatesKept, approvedFor, type QbEst } from './qbscope'

/* what QuickBooks has isn't something Undo takes back */
const quiet = (id: string, f: (p: IPO) => void) => useStore.setState((s: any) => { const p = s.ipos.find((x: IPO) => x.id === id); if (p) f(p) })
/** the installer's vendor in QuickBooks, as matched before */
export const vendorOfCrew = (s: Pick<Store, 'rules'>, crew: PersonKey) => Object.entries(s.rules.qbVendors || {}).find(([, k]) => k === crew)?.[0]
/** who he could be there, when nobody has his name (asked once, on the PO) */
export let vendorChoices: { id: string; name: string }[] = []

/** the PO as QuickBooks gets it */
export function poOf(s: Store, p: IPO, ests: QbEst[]): PoIn {
  const job = s.jobs[p.jobId]
  /* filed there under the job of the estimate it's made from */
  const appr = job ? approvedFor(job, ests) : []
  const est = (p.ests && appr.find((e) => p.ests!.includes(e.id))) || appr[0]
  const lines = [
    ...p.lines.map((l) => ({ amount: l.amount, n: l.n, itemName: s.items.find((i) => i.id === l.itemId)?.qb || undefined, description: [l.room, l.item, l.note, l.qty].filter(Boolean).join(' · ') })),
    ...p.changes.filter((c) => c.status !== 'pending').map((c) => ({ amount: c.amount, n: undefined, itemName: undefined, description: [c.co, c.text, c.qty].filter(Boolean).join(' · ') })),
  ].filter((l) => l.amount)
  const shut = p.status === 'Rejected'
  return {
    qbId: p.qb?.id, key: p.qb?.key || '', vendorId: vendorOfCrew(s, p.crew), vendorName: PEOPLE[p.crew]?.name || '', customerId: est?.customerId || job?.qb?.contract || undefined,
    lines, docNumber: p.id, note: [`From Tile OS · ${p.id}${p.rev ? ` revision ${p.rev}` : ''}`, job?.name, shut ? 'Turned down' : ''].filter(Boolean).join(' · '),
    ...(shut ? { status: 'Closed' as const } : p.qb?.closed ? { status: 'Open' as const } : {}),
  }
}

const busy = new Map<string, Promise<boolean>>()
/** put it in QuickBooks, or change the one there. One at a time for a PO: a change made meanwhile goes right after */
export function pushIPO(id: string, o: { say?: boolean } = {}): Promise<boolean> {
  const was = busy.get(id)
  const run = (was ? was.catch(() => false) : Promise.resolve(false)).then(() => put(id, o))
  busy.set(id, run)
  void run.finally(() => { if (busy.get(id) === run) busy.delete(id) })
  return run
}
async function put(id: string, o: { say?: boolean }): Promise<boolean> {
  if (!REAL.qb?.po || !qbLive()) return false
  const p0 = useStore.getState().ipos.find((x) => x.id === id)
  /* a draft isn't anything yet; one turned down that never got there doesn't have to */
  if (!p0 || p0.status === 'Draft' || (p0.status === 'Rejected' && !p0.qb?.id)) return false
  if (!p0.qb?.key) quiet(id, (p) => { p.qb = { ...(p.qb || {}), key: `${id}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}` } })
  const ests = (await qbEstimatesKept()) || []
  const s = useStore.getState()
  const p = s.ipos.find((x) => x.id === id)
  if (!p) return false
  const d = poOf(s, p, ests)
  if (!d.lines.length) return false
  const r = await REAL.qb.po(d).catch(() => ({ ok: false as const, why: 'offline', detail: undefined, vendors: undefined }))
  const who = PEOPLE[p.crew]?.short || 'The installer'
  if (!r.ok) {
    if (r.vendors) vendorChoices = r.vendors
    const why = r.why === 'novendor' ? `Which vendor is ${who} in QuickBooks?` : qbWords(r)
    quiet(id, (x) => { x.qb = { ...x.qb!, error: r.why === 'novendor' ? 'novendor' : why } })
    showPop({ title: `${id} isn’t in QuickBooks yet`, sub: r.why === 'novendor' ? `${why} Open the PO and pick him, once.` : `${why}. Open the PO to try again.`, tone: 'warn' })
    return false
  }
  const fresh = !p.qb?.id
  useStore.setState((st: any) => {
    if (vendorOfCrew(st, p.crew) !== r.vendorId) st.rules.qbVendors = { ...(st.rules.qbVendors || {}), [r.vendorId]: p.crew }
    const x = st.ipos.find((y: IPO) => y.id === id)
    if (!x) return
    x.qb = { ...x.qb, id: r.id, doc: r.doc, error: undefined, closed: p.status === 'Rejected' || undefined }
    x.log.push({ date: NOW, who: 'system', text: p.status === 'Rejected' ? 'Closed in QuickBooks' : fresh ? `In QuickBooks as ${r.doc || 'a new PO'}` : 'Updated in QuickBooks' })
  })
  if (o.say) showPop({ title: `${id} is in QuickBooks` })
  return true
}
/** deleted here: closed there (QuickBooks keeps it, marked closed) */
export function closeIPO(p: IPO) {
  if (!p.qb?.id || !REAL.qb?.po || !qbLive()) return
  const d = poOf(useStore.getState(), { ...p, status: 'Rejected' }, [])
  if (!d.lines.length) return
  void REAL.qb.po({ ...d, note: `From Tile OS · ${p.id} · Deleted there` }).then((r) => { if (!r.ok) showPop({ title: `${p.id} is still open in QuickBooks`, sub: `${qbWords(r)}. Close it there.`, tone: 'warn' }) }).catch(() => showPop({ title: `${p.id} is still open in QuickBooks`, sub: 'Couldn’t reach it. Close it there.', tone: 'warn' }))
}
