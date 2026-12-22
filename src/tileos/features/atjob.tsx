/* (Dec 15) At a job (Jacob: "when you get to a job, I guess you should filter out all the tasks related to the job, so
 * you don't have to look through it… you're on the job, you see what you need to take care of"). A phone opening Today
 * (or coming back to it) at one of our projects: Today is just that project's things, and says so on top — Show
 * everything puts the whole list back (and it stays back while you're there). Gone from there: everything again.
 * Where each project is: its address from Google (Set up projects → Addresses), else where the map found it on this
 * phone. The app knows where you are only while it's open — a pop-up the moment you pull up needs a real app */
import * as React from 'react'
import { create } from 'zustand'
import { useStore, type Store } from '@/tileos/store'
import { miles, placeOf, findPlaces, type Pt } from '@/tileos/lib/route'
import { showPop } from '@/tileos/lib/pop'
import type { Job, Role } from '@/tileos/data/model'
import { spotOf } from './pin'

/** close enough to be there: about 200 yards — more when the phone isn't sure where it is (a quarter mile at most) */
const NEAR = 0.12
/** the people who go to the jobs */
const GOES: Role[] = ['owner', 'pm', 'site', 'crew', 'estimator']
export type Here = Pt & { acc: number }
/** where the phone is now, and how sure it is (meters) — none: no answer, or not allowed */
export function hereNow(): Promise<Here | null> {
  return new Promise((resolve) => {
    try {
      if (!navigator.geolocation) return resolve(null)
      navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy || 9999 }), () => resolve(null), { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 })
    } catch { resolve(null) }
  })
}
/** where a project is: its Google address's spot, else where the map found its address on this phone */
export const whereJob = (j: Job): Pt | null => spotOf(j) || placeOf(j.address || '') || null
/** the project you're at — the nearest within reach (not finished, not lost) */
export function jobHere(s: Pick<Store, 'jobs'>, h: Here): Job | null {
  const reach = Math.max(NEAR, Math.min(h.acc, 400) / 1609)
  let best: { j: Job; d: number } | null = null
  for (const j of Object.values(s.jobs)) {
    if (['complete', 'closeout'].includes(j.stage) || j.lostReason) continue
    const p = whereJob(j)
    if (!p) continue
    const d = miles(h, p)
    if (d <= reach && (!best || d < best.d)) best = { j, d }
  }
  return best?.j || null
}
/** the project you're at now, by itself — null: none */
export const useAtJob = create<{ id: string | null; set: (id: string | null) => void }>((set) => ({ id: null, set: (id) => set({ id }) }))

/** (Dec 22) the projects' addresses found on the map once a session — so any project can be the one you're at, not
 *  only the ones with their Google address set (Google first; kept on this phone) */
let looked = false
async function findOurPlaces(near: Pt) {
  if (looked) return
  looked = true
  const open = Object.values(useStore.getState().jobs).filter((j) => !['complete', 'closeout'].includes(j.stage) && !j.lostReason && !whereJob(j) && (j.address || '').trim())
  if (open.length) await findPlaces(open.slice(0, 40).map((j) => j.address!), () => {}, undefined, near).catch(() => {})
}
/** said no to sharing where the phone is: never asked again */
async function refused(): Promise<boolean> {
  try { return (await (navigator as any).permissions?.query({ name: 'geolocation' }))?.state === 'denied' } catch { return false }
}
/** Today on a phone: when it opens, comes back on screen, and every few minutes while it's open — got to a project:
 *  just its things; left it: everything again. Picked something else yourself, or Show everything: left alone while
 *  you're there */
export function useAtJobCheck(role: Role, getJob: () => string, setJob: (j: string) => void) {
  const on = GOES.includes(role) && typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches
  React.useEffect(() => {
    if (!on) return
    let live = true
    let last = 0
    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 45_000) return
      last = Date.now()
      if (await refused()) return
      const h = await hereNow()
      /* no answer, or too unsure to tell one job from the next */
      if (!live || !h || h.acc > 800) return
      await findOurPlaces(h)
      if (!live) return
      const j = jobHere(useStore.getState(), h)
      const at = useAtJob.getState()
      if (j) {
        if (at.id === j.id) return
        at.set(j.id)
        setJob(j.id)
        /* (Dec 22, Jacob: "when going next to a job, it should pop up only related tasks") said in the middle */
        showPop({ title: `You’re at ${j.name}`, sub: 'Today shows just this job’s to-dos. Show everything puts the rest back.', tone: 'ok' })
      } else if (at.id) {
        if (getJob() === at.id) setJob('all')
        at.set(null)
      }
    }
    void check()
    const back = () => { if (document.visibilityState === 'visible') void check() }
    document.addEventListener('visibilitychange', back)
    const t = setInterval(() => void check(), 3 * 60_000)
    return () => { live = false; document.removeEventListener('visibilitychange', back); clearInterval(t) }
  }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** on top of Today while it's the project you're at: where you are, and the way back to everything */
export function AtJobLine({ job, onAll, className }: { job: string; onAll: () => void; className?: string }) {
  const at = useAtJob((x) => x.id)
  const j = useStore((s) => (at ? s.jobs[at] : undefined))
  if (!at || !j || job !== at) return null
  return (
    <div className={className} data-at-job={j.id}>
      {/* a phone: the words on one line, the buttons under them (never squeezed into a narrow column) */}
      <div className="flex min-w-0 items-center gap-3 rounded-[0.75rem] border border-brand-100 bg-brand-50/60 px-3.5 py-2.5 max-sm:flex-wrap max-sm:gap-y-2 max-sm:py-3">
        <span className="min-w-0 flex-1 text-[0.9375rem] leading-snug text-ink-2 max-sm:basis-full"><span className="font-semibold text-ink">You’re at {j.name}.</span> Just its to-dos.</span>
        {/* (Dec 22) there to see it: its update (photos, videos, where each area is up to) — touch-ups on one in touch-ups */}
        {['installation', 'punch'].includes(j.stage) && <button type="button" onClick={() => useStore.getState().open(j.stage === 'punch' ? { t: 'touchups', jobId: j.id } : { t: 'daily', jobId: j.id })} className="shrink-0 rounded-full bg-pure px-3 py-1.5 text-[0.875rem] font-semibold text-ink shadow-[0_1px_2px_rgba(28,27,24,.08),0_0_0_1px_rgba(28,27,24,.06)]" data-at-job-update>{j.stage === 'punch' ? 'Touch-ups' : 'Update'}</button>}
        <button type="button" onClick={onAll} className="shrink-0 text-[0.875rem] font-semibold text-brand-700 hover:underline" data-at-job-all>Show everything</button>
      </div>
    </div>
  )
}
