/* (Dec 15) Every project's address from Google Maps (Jacob: "set up all the jobs with the actual Google Maps address…
 * in the setup for all the jobs that are missing"). From Set up projects: each project whose spot isn't known yet — the
 * going ones, then the estimates out — with what Google makes of the address it has. Right: Use it (one tap, it's off
 * the list). Wrong, or none: tap the project, type it and pick Google's. Where it is then goes with the project: the
 * map on Leads, the day's route, and Today at the job */
import * as React from 'react'
import { Check, MapPin } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { Group } from '@/tileos/components/ui/page'
import { Modal } from '@/tileos/components/ui/overlay'
import type { Job, Stage } from '@/tileos/data/model'
import { isPinText, type Pin, type Pt } from '@/lib/mappin'
import { googleMatch, hasSpot, putGooglePlace, spotOf } from './pin'

const PRICING: Stage[] = ['request', 'estimating', 'proposal', 'followup']
const going = (j: Job) => !PRICING.includes(j.stage) && !['closeout', 'complete'].includes(j.stage)
const out = (j: Job) => PRICING.includes(j.stage) && !j.lostReason
/** the projects whose address isn't on Google Maps yet: the going ones, then the estimates out */
export function noSpotList(s: Pick<Store, 'jobs'>): { going: Job[]; out: Job[] } {
  const all = Object.values(s.jobs).filter((j) => !hasSpot(j)).sort((a, b) => a.name.localeCompare(b.name))
  return { going: all.filter(going), out: all.filter(out) }
}
export const noSpotN = (s: Pick<Store, 'jobs'>) => { const l = noSpotList(s); return l.going.length + l.out.length }
/** the middle of where our projects are: Google's guess for an address leans there */
function middle(s: Pick<Store, 'jobs'>): Pt | null {
  const pts = Object.values(s.jobs).map(spotOf).filter((p): p is Pt => !!p)
  if (!pts.length) return null
  const mid = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)]
  return { lat: mid(pts.map((p) => p.lat)), lng: mid(pts.map((p) => p.lng)) }
}
type Found = { address: string; pin: Pin } | null | 'asking'

export function AddressesModal({ level }: { level: number }) {
  const s = useStore()
  /* the list as it was when it opened: one confirmed leaves it, the rest stay put */
  const [ids] = React.useState(() => { const l = noSpotList(useStore.getState()); return { going: l.going.map((j) => j.id), out: l.out.map((j) => j.id) } })
  const [found, setFound] = React.useState<Record<string, Found>>({})
  const left = (k: string) => { const j = s.jobs[k]; return !!j && !hasSpot(j) }
  const goingJobs = ids.going.filter(left).map((k) => s.jobs[k])
  const outJobs = ids.out.filter(left).map((k) => s.jobs[k])
  const textOf = (j: Job) => (j.address || '').trim()
  /* what Google makes of each address — a few at a time, the list's order */
  React.useEffect(() => {
    let live = true
    const near = middle(useStore.getState())
    const queue = [...ids.going, ...ids.out].filter((k) => { const j = useStore.getState().jobs[k]; return j && !hasSpot(j) && textOf(j).length >= 6 && !isPinText(textOf(j)) })
    const run = async () => {
      while (live && queue.length) {
        const k = queue.shift()!
        const j = useStore.getState().jobs[k]
        if (!j) continue
        setFound((f) => ({ ...f, [k]: 'asking' }))
        const m = await googleMatch(textOf(j), near)
        if (live) setFound((f) => ({ ...f, [k]: m }))
      }
    }
    void Promise.all([run(), run(), run()])
    return () => { live = false }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const total = ids.going.length + ids.out.length
  const leftN = goingJobs.length + outJobs.length
  const row = (j: Job) => {
    const f = found[j.id]
    const has = textOf(j)
    return (
      <div key={j.id} className="flex min-h-[3.75rem] items-center gap-3 border-t border-line-2 px-6 py-2.5 max-sm:px-4" data-addr-row={j.id}>
        <button type="button" onClick={() => s.open({ t: 'editproject', id: j.id })} className="min-w-0 flex-1 text-left" data-addr-open>
          <span className="block truncate text-[0.9375rem] font-semibold text-ink">{j.name}</span>
          {/* what it has now; what Google makes of it */}
          {!has ? <span className="block text-[0.8125rem] font-medium text-warn-700">No address yet</span>
            : f && f !== 'asking' ? <span className="block break-words text-[0.8125rem] text-ink-2" data-addr-match={f.address}><span className="text-muted">Google Maps: </span>{f.address}</span>
            : f === null ? <span className="block break-words text-[0.8125rem] text-warn-700" data-addr-match="none">Google Maps doesn’t know “{has}”</span>
            : <span className="block break-words text-[0.8125rem] text-muted">{has}</span>}
        </button>
        {f && f !== 'asking'
          ? <Button size="sm" variant="primary" icon={<Check />} onClick={() => putGooglePlace(j.id, f.address, f.pin)} data-addr-use>Use it</Button>
          : <Button size="sm" onClick={() => s.open({ t: 'editproject', id: j.id })} data-addr-type>{has ? 'Type it' : 'Add it'}</Button>}
      </div>
    )
  }
  return (
    <Modal
      level={level}
      size="md"
      tall
      onClose={s.close}
      title="Addresses on Google Maps"
      sub={leftN ? `${total - leftN} of ${total} done. Right one: Use it. Wrong or none: tap the project, type it, pick Google’s` : 'Every project is on Google Maps'}
      footer={<Button className="ml-auto max-sm:flex-1" variant={leftN ? 'secondary' : 'primary'} onClick={s.close} data-addr-close>Done</Button>}
      bodyClass="p-0"
    >
      <div data-addr-list>
        {goingJobs.length > 0 && <section><Group label="Going" count={goingJobs.length} />{goingJobs.map(row)}</section>}
        {outJobs.length > 0 && <section><Group label="Estimates out" count={outJobs.length} />{outJobs.map(row)}</section>}
        {!leftN && (
          <div className="flex flex-col items-center px-6 py-10 text-center" data-addr-done>
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-ok-600 text-white"><Check className="h-5 w-5" strokeWidth={3} /></span>
            <div className="mt-3 text-[1rem] font-semibold text-ink">Every project is on Google Maps</div>
            <div className="mt-1 max-w-xs text-[0.875rem] text-muted">The map, the day’s route and Today at the job all go right to them.</div>
          </div>
        )}
      </div>
    </Modal>
  )
}

/** Set up projects' button: how many aren't on Google Maps yet */
export function AddressesButton() {
  const s = useStore()
  const n = noSpotN(s)
  if (!n) return null
  return <Button icon={<MapPin />} onClick={() => s.open({ t: 'addresses' })} data-setup-addresses={n}>Addresses · {n}</Button>
}
