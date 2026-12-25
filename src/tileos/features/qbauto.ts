/* (Dec 9) The scope of work from QuickBooks, by itself — nothing downloaded, nothing uploaded. Once QuickBooks is
 * connected, the admin's app reads every project's estimates there into its scope — rooms, walls, floors, square feet
 * — in the background, one project at a time: a little after it opens, and every hour while it's open. (14:13) All of
 * a project's approved estimates: the contract and every extra since (change orders, an area added, the homeowner's
 * upgrades), put together — never a declined one, never one still waiting for a yes. One approved later goes on top of
 * the rooms there. Every project in Tile OS, whatever its stage. A project opened with no scope yet is read right then.
 * Only estimates surely the project's (its name or its address on them); others can be picked by hand (From
 * QuickBooks, on its Scope of work). The tiles still come from the tile paperwork */
import { create } from 'zustand'
import { useStore } from '@/tileos/store'
import { showPop } from '@/tileos/lib/pop'
import { qbEstimatesAll, approvedFor, pendingFor, qbToRead, needsScope, scopeFromQbAll, qbScopeReady } from './qbscope'

/** the run going on now: how far it got, the project it's on */
export const useAutoScope = create<{ running: boolean; done: number; at: number; total: number; name: string
  /** (Dec 9) a project being looked for in QuickBooks right now — and one QuickBooks has no estimate for (its Scope of
   *  work says so, plainly) */
  looking: Record<string, boolean>; none: Record<string, boolean>; /** its estimates there all still waiting for a yes */ waiting: Record<string, boolean> }>(() => ({ running: false, done: 0, at: 0, total: 0, name: '', looking: {}, none: {}, waiting: {} }))
const mark = (k: 'looking' | 'none' | 'waiting', jobId: string, on: boolean) => useAutoScope.setState((x) => ({ [k]: { ...x[k], [jobId]: on } }))
/* the projects being read right now (the run, or one opened): never twice at once */
const busy = new Set<string>()
/* one this device tried and couldn't read: not again for half a day. (14:13: a new list — every project tried again,
   all its estimates this time) */
const TRIED = 'tileos-qbscope-tried2'
const triedAt = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(TRIED) || '{}') || {} } catch { return {} } }
const markTried = (id: string) => { try { const m = triedAt(); m[id] = Date.now(); localStorage.setItem(TRIED, JSON.stringify(m)) } catch { /* this visit only */ } }
const triedLately = (id: string) => Date.now() - (triedAt()[id] || 0) < 12 * 3600_000
const admin = () => ['owner', 'pm'].includes(useStore.getState().role)

/** one project: its approved estimates in QuickBooks not in its scope yet, read into it (all of them when it has no scope;
 *  a new one on top of the rooms there). True: something went in */
export async function scopeFor(jobId: string, o: { quiet?: boolean; again?: boolean } = {}): Promise<boolean> {
  if (busy.has(jobId) || !qbScopeReady()) return false
  const s = useStore.getState()
  const job = s.jobs[jobId]
  if (!job || (!o.again && triedLately(jobId))) return false
  busy.add(jobId)
  mark('looking', jobId, true)
  try {
    const r = await qbEstimatesAll()
    if (!r.ok) return false
    const appr = approvedFor(job, r.list)
    mark('none', jobId, !appr.length)
    mark('waiting', jobId, !appr.length && pendingFor(job, r.list).length > 0)
    const { todo, had } = qbToRead(useStore.getState(), job, appr)
    if (!todo.length) return false
    const ok = await scopeFromQbAll(jobId, todo, { quiet: o.quiet, had, total: appr.reduce((a, e) => a + (e.total || 0), 0) })
    /* nothing read (the AI didn't answer): not again for a while */
    if (!(useStore.getState().jobs[jobId]?.qb?.read || []).some((id) => todo.some((e) => e.id === id))) markTried(jobId)
    return ok
  } finally {
    busy.delete(jobId)
    mark('looking', jobId, false)
  }
}

/** every project in Tile OS with approved estimates in QuickBooks not in its scope yet, one after the other. How many got
 *  something, and the ones waiting for a scope with no estimate of their own there */
export async function autoScopes(o: { say?: boolean; again?: boolean } = {}): Promise<{ done: number; tried: number; missing: string[] } | { ok: false; why: string }> {
  if (useAutoScope.getState().running) return { done: 0, tried: 0, missing: [] }
  const r = await qbEstimatesAll(true)
  if (!r.ok) return { ok: false, why: r.why }
  const s = useStore.getState()
  const plan = Object.values(s.jobs).map((j) => { const appr = approvedFor(j, r.list); return { j, any: appr.length > 0, n: qbToRead(s, j, appr).todo.length } })
  const todo = plan.filter((x) => x.n > 0 && (o.again || !triedLately(x.j.id)))
  let done = 0
  useAutoScope.setState({ running: true, done: 0, at: 0, total: todo.length, name: '' })
  try {
    for (let i = 0; i < todo.length; i++) {
      useAutoScope.setState({ at: i, name: todo[i].j.name })
      /* one after the other, quietly: one pop-up at the end says how many */
      if (await scopeFor(todo[i].j.id, { quiet: true, again: o.again })) { done++; useAutoScope.setState({ done }) }
    }
  } finally {
    useAutoScope.setState({ running: false, name: '' })
  }
  if (!o.say && done) showPop({ title: `The scope of work is in for ${done} ${done === 1 ? 'project' : 'projects'}`, sub: 'From their estimates in QuickBooks. Open one to see it.' })
  return { done, tried: todo.length, missing: plan.filter((x) => !x.any && needsScope(s)(x.j)).map((x) => x.j.name) }
}

/* the background: a little after the app opens, then every hour — the admin's app, QuickBooks connected */
let timer: ReturnType<typeof setInterval> | null = null
let first: ReturnType<typeof setTimeout> | null = null
let news: ReturnType<typeof setInterval> | null = null
export function startAutoScopes() {
  stopAutoScopes()
  if (typeof window === 'undefined' || !qbScopeReady()) return
  const go = () => { if (admin() && document.visibilityState === 'visible') void autoScopes() }
  first = setTimeout(go, Number((globalThis as { __autoScopeMs?: number }).__autoScopeMs) || 20_000)
  timer = setInterval(go, 60 * 60_000)
  /* (Dec 25) and every ten minutes, what changed in QuickBooks (qbnews) */
  news = setInterval(() => { if (document.visibilityState === 'visible' && ['owner', 'pm', 'office', 'estimator'].includes(useStore.getState().role)) void qbEstimatesAll(true) }, 10 * 60_000)
}
export function stopAutoScopes() {
  if (first) clearTimeout(first)
  if (timer) clearInterval(timer)
  if (news) clearInterval(news)
  news = null
  first = null
  timer = null
}
