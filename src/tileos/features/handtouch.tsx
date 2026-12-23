/* (Dec 8) Touch-ups from a few projects, to one person — Philip for what's left on three houses, or a repair man brought
 * in for the Park Place houses. Pick who (or add someone new), tick the projects (each one: all its touch-ups still to
 * fix) or single touch-ups, give them to him: his list opens, to send him on WhatsApp — he says when each will be done */
import * as React from 'react'
import { Check, ChevronDown, Minus } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Avatar, Button, SearchField } from '@/tileos/components/ui/core'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { CREWS, PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import type { PunchItem } from '@/tileos/data/work'
import { isOff } from './active'
import { handTouchups } from './flows'
import { installerOf } from './upcoming'

/** the projects with touch-ups still to fix (not fixed yet, not checked), each with them — by name */
export function openTouchups(s: Store): { job: Job; items: PunchItem[] }[] {
  const by = new Map<string, PunchItem[]>()
  s.punch.forEach((p) => { if ((p.status === 'open' || p.status === 'working') && s.jobs[p.jobId]) by.set(p.jobId, [...(by.get(p.jobId) || []), p]) })
  return [...by].map(([id, items]) => ({ job: s.jobs[id], items })).sort((a, b) => a.job.name.localeCompare(b.job.name, undefined, { numeric: true }))
}

/** a tick box: all of it, some of it (a dash), none */
function Box({ on, part }: { on: boolean; part?: boolean }) {
  return (
    <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-[0.3125rem] border-[1.5px] text-white', on || part ? 'border-brand-600 bg-brand-600' : 'border-[#c9c2b7] bg-white')} aria-hidden>
      {on ? <Check className="h-3 w-3" strokeWidth={3} /> : part ? <Minus className="h-3 w-3" strokeWidth={3} /> : null}
    </span>
  )
}

export function HandTouchupsModal({ who: who0, back, level }: { who?: PersonKey; /** opened from his list: given, back to it */ back?: boolean; level: number }) {
  const s = useStore()
  const people = CREWS.filter((c) => !isOff(s, 'crew', c))
  const [who, setWho] = React.useState<PersonKey | undefined>(who0)
  const [q, setQ] = React.useState('')
  const [ticked, setTicked] = React.useState<string[]>([])
  const [shown, setShown] = React.useState<string[]>([])
  /* someone new, added from here (a repair man): he's the one picked */
  const known = React.useRef<string[] | null>(null)
  React.useEffect(() => {
    if (!known.current) return
    const fresh = people.find((p) => !known.current!.includes(p))
    if (fresh) { setWho(fresh); known.current = null }
  })
  const addNew = () => { known.current = [...people]; s.open({ t: 'installerform' }) }
  const all = openTouchups(s)
  const words = q.trim().toLowerCase()
  /* (Dec 10) with him picked: his projects first (he's their installer, or some of their touch-ups are his) */
  const his = (g: { job: Job; items: PunchItem[] }) => !!who && (g.items.some((p) => p.owner === who) || installerOf(s, g.job) === who || g.job.crew === who)
  const groups = (words ? all.filter((g) => `${g.job.name} ${g.job.client} ${g.job.address}`.toLowerCase().includes(words)) : all).map((g, i) => ({ g, i })).sort((a, b) => Number(his(b.g)) - Number(his(a.g)) || a.i - b.i).map((x) => x.g)
  const has = (id: string) => ticked.includes(id)
  const flip = (ids: string[], on: boolean) => setTicked((t) => (on ? Array.from(new Set([...t, ...ids])) : t.filter((x) => !ids.includes(x))))
  const inView = groups.flatMap((g) => g.items.map((p) => p.id))
  const allOn = inView.length > 0 && inView.every(has)
  const n = ticked.filter((id) => all.some((g) => g.items.some((p) => p.id === id))).length
  const name = who ? PEOPLE[who]?.short || 'him' : ''
  const give = () => {
    if (!who || !n) return
    handTouchups(ticked, who)
    /* his list: what's open for him now, with these on it — to send him */
    if (back) s.close()
    else s.swap({ t: 'sendlist', who })
  }
  return (
    <Modal level={level} size="md" onClose={s.close} title="Give touch-ups to someone" sub="Pick who, then the touch-ups. Then send him the list: he says when each will be done"
      footer={<>
        {n > 0 && <span className="text-[0.875rem] text-muted tnum" data-hand-count>{n} picked</span>}
        <Button className="ml-auto" variant="primary" disabled={!who || !n} onClick={give} data-hand-give>{!n ? 'Pick the touch-ups' : !who ? `Pick who gets ${n === 1 ? 'it' : 'them'}` : `Give ${n} to ${name}`}</Button>
      </>}>
      <div className="flex flex-col gap-5" data-hand>
        <section>
          <div className="pb-2 text-[0.9375rem] font-semibold text-ink">Who does them</div>
          {/* (Dec 10, Jacob: "not a lot of buttons — I should be able to select") one box: tap it, pick him; someone who
              isn't on the list yet at the bottom of it (added as an installer: his phone, for WhatsApp) */}
          <div className="max-w-[22rem]" data-hand-who-pick data-hand-who-on={who || ''}>
            <SearchSelect label="Who does them" value={who || ''} placeholder="Pick who" search searchPlaceholder="Type a name" width={320}
              options={people.map((k) => ({ key: k, label: PEOPLE[k]?.name || k, hint: 'Installer', lead: <Avatar who={k} size={22} /> }))}
              onChange={(k) => setWho(k as PersonKey)} footer={{ label: 'Someone new', onClick: addNew }} />
          </div>
        </section>
        <section>
          <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 pb-2">
            <span className="text-[0.9375rem] font-semibold text-ink">Touch-ups to fix</span>
            <span className="text-[0.875rem] text-muted tnum">{inView.length} on {groups.length} {groups.length === 1 ? 'project' : 'projects'}</span>
            {groups.length > 1 && <button type="button" onClick={() => flip(inView, !allOn)} className="ml-auto inline-flex h-9 items-center rounded-lg px-2 text-[0.875rem] font-semibold text-brand-700 transition hover:bg-brand-50" data-hand-all>{allOn ? 'None of these' : 'All of these'}</button>}
          </div>
          {all.length > 4 && <SearchField value={q} onChange={setQ} placeholder="Find a project · e.g. Park Place" className="mb-2.5 h-10" />}
          {groups.length ? (
            <div className="overflow-hidden rounded-xl border border-line bg-pure">
              {groups.map((g) => {
                const ids = g.items.map((p) => p.id)
                const on = ids.every(has)
                const part = !on && ids.some(has)
                const open = shown.includes(g.job.id)
                const owners = Array.from(new Set(g.items.map((p) => p.owner).filter(Boolean))) as PersonKey[]
                return (
                  <div key={g.job.id} className="border-t border-line-2 first:border-t-0" data-hand-job={g.job.id}>
                    <div className="flex min-h-[3.25rem] items-center">
                      {/* the project: all its touch-ups still to fix */}
                      <button type="button" role="checkbox" aria-checked={on ? true : part ? 'mixed' : false} onClick={() => flip(ids, !on)} className="flex min-w-0 flex-1 items-center gap-3 self-stretch py-2 pl-4 pr-2 text-left transition hover:bg-wash/60" data-hand-tick-job>
                        <Box on={on} part={part} />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-[0.9375rem] font-medium leading-snug text-ink">{g.job.name}</span>
                          <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[0.8125rem] text-muted">
                            <span className="tnum">{g.items.length} to fix</span><span aria-hidden>·</span>
                            {owners.length ? <span className="inline-flex items-center gap-1">{owners.map((o) => <Avatar key={o} who={o} size={18} />)}</span> : <span>Nobody’s yet</span>}
                          </span>
                        </span>
                      </button>
                      {/* or some of them */}
                      <button type="button" onClick={() => setShown((x) => (open ? x.filter((y) => y !== g.job.id) : [...x, g.job.id]))} aria-expanded={open} aria-label={`${open ? 'Hide' : 'Show'} the touch-ups at ${g.job.name}`} className="mr-2 inline-flex h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[0.8125rem] font-medium text-muted transition hover:bg-wash-2 hover:text-ink" data-hand-show>
                        {open ? 'Hide' : 'Show'}<ChevronDown className={cn('h-4 w-4 transition-transform', open && 'rotate-180')} />
                      </button>
                    </div>
                    {open && g.items.map((p) => (
                      <button key={p.id} type="button" role="checkbox" aria-checked={has(p.id)} onClick={() => flip([p.id], !has(p.id))} className="flex min-h-[2.75rem] w-full items-center gap-3 border-t border-line-2 py-2 pl-11 pr-4 text-left transition hover:bg-wash/60" data-hand-tick={p.id}>
                        <Box on={has(p.id)} />
                        <span className="min-w-0 flex-1 break-words text-[0.875rem] leading-snug text-ink">{p.text}{p.where && p.where !== 'To place' ? <span className="text-muted"> · {p.where}</span> : null}</span>
                        {p.owner && <Avatar who={p.owner} size={20} />}
                      </button>
                    ))}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-muted" data-hand-none>{all.length ? `No project matches “${q.trim()}”.` : 'No touch-ups to fix right now.'}</div>
          )}
        </section>
      </div>
    </Modal>
  )
}
