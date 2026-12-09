/* (Dec 9) The scope of work from QuickBooks, by itself — nothing downloaded, nothing uploaded. Once QuickBooks is
 * connected, the admin's app reads each project's estimate there (the approved one, never a rejected one; the
 * contract's, not the homeowner's upgrades) into its scope — rooms, walls, floors, square feet — in the background,
 * one project at a time: a little after it opens, and every hour while it's open. A project opened with no scope yet
 * is read right then. Only an estimate that's surely the project's (its name or its address on it); the others wait
 * to be picked by hand (From QuickBooks, on its Scope of work). The tiles still come from the tile paperwork */
import { create } from 'zustand'
import { useStore } from '@/tileos/store'
import { showPop } from '@/tileos/lib/pop'
import type { Job } from '@/tileos/data/model'
import { qbEstimatesAll, estimatesFor, needsScope, scopeFromQb, qbScopeReady, type QbEst } from './qbscope'

/** the run going on now: how far it got, the project it's on */
export const useAutoScope = create<{ running: boolean; done: number; at: number; total: number; name: string
  /** (Dec 9) a project being looked for in QuickBooks right now — and one QuickBooks has no estimate for (its Scope of
   *  work says so, plainly) */
  looking: Record<string, boolean>; none: Record<string, boolean> }>(() => ({ running: false, done: 0, at: 0, total: 0, name: '', looking: {}, none: {} }))
const mark = (k: 'looking' | 'none', jobId: string, on: boolean) => useAutoScope.setState((x) => ({ [k]: { ...x[k], [jobId]: on } }))
/* the projects being read right now (the run, or one opened): never twice at once */
const busy = new Set<string>()
/* one this device tried and couldn't read: not again for half a day (its estimate may say nothing to read) */
const TRIED = 'tileos-qbscope-tried'
const triedAt = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(TRIED) || '{}') || {} } catch { return {} } }
const markTried = (id: string) => { try { const m = triedAt(); m[id] = Date.now(); localStorage.setItem(TRIED, JSON.stringify(m)) } catch { /* this visit only */ } }
const triedLately = (id: string) => Date.now() - (triedAt()[id] || 0) < 12 * 3600_000
const admin = () => ['owner', 'pm'].includes(useStore.getState().role)

/** its estimate in QuickBooks, when it's surely this project's: its name or address on it — the contract's, approved first */
export function sureEstimate(job: Pick<Job, 'name' | 'address' | 'client'>, list: QbEst[]): QbEst | undefined {
  const best = estimatesFor(job, list)[0]
  return best && best.score >= 10 ? best.e : undefined
}

/** one project: its scope from its estimate in QuickBooks, when it has none and the estimate is surely its. True: in */
export async function scopeFor(jobId: string, o: { quiet?: boolean; again?: boolean } = {}): Promise<boolean> {
  if (busy.has(jobId) || !qbScopeReady()) return false
  const s = useStore.getState()
  const job = s.jobs[jobId]
  if (!job || (s.rooms[jobId] || []).length || (!o.again && triedLately(jobId))) return false
  busy.add(jobId)
  mark('looking', jobId, true)
  try {
    const r = await qbEstimatesAll()
    if (!r.ok) return false
    const e = sureEstimate(job, r.list)
    mark('none', jobId, !e)
    if (!e) return false
    markTried(jobId)
    return await scopeFromQb(jobId, e, { quiet: o.quiet })
  } finally {
    busy.delete(jobId)
    mark('looking', jobId, false)
  }
}

/** every project with no scope yet whose estimate is surely in QuickBooks, one after the other. How many went in, and
 *  the ones with no estimate of their own there */
export async function autoScopes(o: { say?: boolean; again?: boolean } = {}): Promise<{ done: number; tried: number; missing: string[] } | { ok: false; why: string }> {
  if (useAutoScope.getState().running) return { done: 0, tried: 0, missing: [] }
  const r = await qbEstimatesAll(true)
  if (!r.ok) return { ok: false, why: r.why }
  const s = useStore.getState()
  const jobs = Object.values(s.jobs).filter(needsScope(s))
  const plan = jobs.map((j) => ({ j, e: sureEstimate(j, r.list) }))
  const todo = plan.filter((x) => x.e && (o.again || !triedLately(x.j.id)))
  let done = 0
  useAutoScope.setState({ running: true, done: 0, at: 0, total: todo.length, name: '' })
  try {
    for (let i = 0; i < todo.length; i++) {
      useAutoScope.setState({ at: i, name: todo[i].j.name })
      if (await scopeFor(todo[i].j.id, { quiet: !o.say, again: o.again })) { done++; useAutoScope.setState({ done }) }
    }
  } finally {
    useAutoScope.setState({ running: false, name: '' })
  }
  if (!o.say && done) showPop({ title: `The scope of work is in for ${done} ${done === 1 ? 'project' : 'projects'}`, sub: 'From their estimates in QuickBooks. Open one to see it.' })
  return { done, tried: todo.length, missing: plan.filter((x) => !x.e).map((x) => x.j.name) }
}

/* the background: a little after the app opens, then every hour — the admin's app, QuickBooks connected */
let timer: ReturnType<typeof setInterval> | null = null
let first: ReturnType<typeof setTimeout> | null = null
export function startAutoScopes() {
  stopAutoScopes()
  if (typeof window === 'undefined' || !qbScopeReady()) return
  const go = () => { if (admin() && document.visibilityState === 'visible') void autoScopes() }
  first = setTimeout(go, Number((globalThis as { __autoScopeMs?: number }).__autoScopeMs) || 20_000)
  timer = setInterval(go, 60 * 60_000)
}
export function stopAutoScopes() {
  if (first) clearTimeout(first)
  if (timer) clearInterval(timer)
  first = null
  timer = null
}
