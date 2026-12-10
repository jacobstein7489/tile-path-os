/* (Dec 10) Over the installer budget. What we pay the installer on a project (his PO, sent or accepted, with the changes
 * he was given) against what the customer pays (the estimate they said yes to and their change orders). Over the line
 * in Settings → Rules → Installer budget (half, unless it's changed): Accounting gets a to-do, the numbers in it and his
 * PO one tap away. Once for each share: the same share again says nothing; higher, the to-do says the new share. */
import { useStore, newTask, NOW, type Store } from '@/tileos/store'
import { fmtMoney, PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { IPO } from '@/tileos/data/field'
import { soldOf, ipoTotal, LABOR_LINE } from './poratio'

export type Over = { jobId: string; pct: number; line: number; cost: number; sold: number; ipo: string; crew?: PersonKey }
/** each project over the installer budget — the furthest over first */
export function overBudget(s: Store): Over[] {
  const line = s.rules?.laborPct || LABOR_LINE
  const by = new Map<string, IPO[]>()
  s.ipos.filter((p) => p.status === 'Sent' || p.status === 'Accepted').forEach((p) => by.set(p.jobId, [...(by.get(p.jobId) || []), p]))
  const out: Over[] = []
  by.forEach((ps, jobId) => {
    const j = s.jobs[jobId]
    if (!j || j.stage === 'complete') return
    const { sold } = soldOf(s, jobId)
    if (!sold) return
    const cost = ps.reduce((n, p) => n + ipoTotal(p), 0)
    const pct = Math.round((cost / sold) * 100)
    const last = ps[ps.length - 1]
    if (pct > line) out.push({ jobId, pct, line, cost, sold, ipo: last.id, crew: last.crew })
  })
  return out.sort((a, b) => b.pct - a.pct)
}

/** whoever does the books — the to-do is theirs */
const booksBy = (s: Pick<Store, 'team'>): PersonKey => (s.team.find((m) => m.role === 'accounting' && m.status === 'active')?.key || 'accounting') as PersonKey
const words = (o: Over) => ({
  title: `Installer over budget · ${o.pct}% of the price`,
  where: `${o.crew ? `${PEOPLE[o.crew]?.short || 'His'}’s` : 'The installer’s'} PO ${fmtMoney(o.cost)} of ${fmtMoney(o.sold)} · the budget is ${o.line}%`,
})

/** tell Accounting about a project newly over the line (or further over than they were told) */
export function budgetCheck() {
  const s = useStore.getState()
  const over = overBudget(s)
  const kind = (o: Over) => 'budget:' + o.jobId
  const todo = over.filter((o) => {
    const open = s.tasks.find((t) => t.state !== 'done' && t.action?.kind === kind(o))
    return open ? !open.title.includes(`${o.pct}%`) : (s.jobs[o.jobId]?.budgetSeen || 0) < o.pct
  })
  if (!todo.length) return
  s.commit((st) => {
    todo.forEach((o) => {
      const j = st.jobs[o.jobId]
      if (!j) return
      j.budgetSeen = o.pct
      const w = words(o)
      const open = st.tasks.find((t) => t.state !== 'done' && t.action?.kind === kind(o))
      if (open) {
        /* still open: it says the share it's at now */
        open.title = w.title
        open.where = w.where
        open.log.push({ date: NOW, who: 'system', text: `Now ${o.pct}% of the price` })
        return
      }
      newTask(st, { jobId: o.jobId, title: w.title, where: w.where, type: 'Money', owner: booksBy(st), for: ['accounting'], state: 'now', due: 'Today', tone: 'warn', action: { label: 'See his PO', kind: kind(o) } })
    })
  }, undefined, { undo: false })
}

let watching = false
/** when the app opens, and whenever a PO, a change order, an estimate or the budget changes */
export function watchBudget() {
  if (watching) return
  watching = true
  let t: ReturnType<typeof setTimeout> | null = setTimeout(() => { t = null; budgetCheck() }, 4000)
  useStore.subscribe((st, prev) => {
    if ((st.ipos !== prev.ipos || st.money !== prev.money || st.estimates !== prev.estimates || st.rules !== prev.rules) && !t) t = setTimeout(() => { t = null; budgetCheck() }, 1500)
  })
}
