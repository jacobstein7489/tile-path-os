/* (Dec 15, Jacob: "build a leads module… the map is not capturing my current location, it's showing business all over the
 * United States… a huge list underneath") Leads — under Sales, beside Estimates and Commissions: the map of where we
 * work, opening where you are.
 *   On it: the new houses being built near us (the state's permit list: a permit, no certificate yet), the estimates
 *   waiting for a yes, our jobs, the ones we didn't get — each its color, each on or off from the boxes on top.
 *   Only our area: where we work is where Tile OS's projects are (their addresses are Google's); an address from
 *   QuickBooks is looked up only inside it — one with no town that matched a street in another state stays off.
 *   Tap a pin: what it is, Directions; a new house: Start an estimate, its address filled in.
 *   Drive by these: what's on the screen, nearest the middle first, in Google Maps.
 *   A computer: the list of what's on the screen beside the map. A phone: the map, the whole screen. */
import * as React from 'react'
import { Clock, FileText, Home, MapPin, Navigation, X, XCircle } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { Page, Bubbles } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { SlippyMap, type MapHandle } from '@/tileos/components/ui/map'
import { findPlacesMany, forgetPlaces, placeOf, inOrder, mapsRoute, miles, whereAmI, type Pt } from '@/tileos/lib/route'
import { useSales } from './reportsales'
import { money } from './reportsdata'
import { ourSpots, ptOf, middleOf, useNewHouses, loadNewHouses, readNewHouses, houseSpots, townsOf, KIND_COLOR, KIND_WORD, type Spot, type SpotKind } from './reportmap'
import { useSalesRead, WhyNote, dayWord } from './profit'

/** farther than this from where we work (miles): not ours to show (Tile OS's own projects always are) */
const FAR = 75
/** the box an address is looked for in, around where we work (about 60 miles each way) */
const boxAround = (h: Pt) => ({ s: h.lat - 0.9, n: h.lat + 0.9, w: h.lng - 1.15, e: h.lng + 1.15 })
/** where we work when Tile OS has no project with an address yet, and the phone won't say: central New Jersey */
const NJ: Pt = { lat: 40.06, lng: -74.4 }
/** ten at a time, the way Google Maps takes them */
const DRIVE_MAX = 10
const isPt = (p: Pt | null | undefined): p is Pt => !!p

/** the map takes the rest of the screen (a phone: above its bar at the bottom) */
function useMapFill<T extends HTMLElement>() {
  const ref = React.useRef<T>(null)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const set = () => {
      const top = el.getBoundingClientRect().top + window.scrollY
      const phone = window.innerWidth < 768
      const h = Math.max(360, window.innerHeight - top - (phone ? 96 : 28))
      el.style.height = h + 'px'
      /* a computer: the page's own space at its foot doesn't make it scroll */
      const over = document.documentElement.scrollHeight - window.innerHeight
      if (!phone && over > 0 && h - over >= 360) el.style.height = h - over + 'px'
    }
    set()
    const t = setTimeout(set, 150)
    window.addEventListener('resize', set)
    return () => { clearTimeout(t); window.removeEventListener('resize', set) }
  }, [])
  return ref
}

export function LeadsPage() {
  const s = useStore()
  const { sales, why } = useSales()
  const live = !!REAL.qb?.sales
  useSalesRead(live)
  const nh = useNewHouses()
  React.useEffect(() => { void loadNewHouses() }, [])
  const map = React.useRef<MapHandle>(null)
  const fill = useMapFill<HTMLDivElement>()
  /* where you are: asked once (the phone asks you to allow it) */
  const [me, setMe] = React.useState<Pt | null>(null)
  const [on, setOn] = React.useState<Set<SpotKind>>(() => new Set<SpotKind>(['new', 'open', 'won']))
  const [picked, setPicked] = React.useState<string | null>(null)
  const [, bump] = React.useState(0)
  const spots = React.useMemo(() => ourSpots(s, sales), [s.jobs, s.estimates, sales]) // eslint-disable-line react-hooks/exhaustive-deps
  /* where we work: the middle of Tile OS's projects; else where you are; else central New Jersey */
  const home = middleOf(spots.filter((x) => x.jobId).map(ptOf).filter(isPt)) || me || NJ
  const homeKey = `${home.lat.toFixed(2)},${home.lng.toFixed(2)}`
  /* found once each (kept on this device): Tile OS's projects first — they say where we work — then QuickBooks'
     addresses, only inside our area. One found far away before this: looked up again, inside it */
  const forgot = React.useRef(new Set<string>())
  React.useEffect(() => {
    const far = spots.filter((x) => !x.pin && !x.jobId && !forgot.current.has(x.address) && (() => { const p = placeOf(x.address); return !!p && miles(home, p) > FAR })()).map((x) => x.address)
    if (!far.length) return
    far.forEach((a) => forgot.current.add(a))
    forgetPlaces(far)
    bump((n) => n + 1)
  }, [homeKey, spots]) // eslint-disable-line react-hooks/exhaustive-deps
  const pending = spots.filter((x) => !x.pin && placeOf(x.address) === undefined)
  /* asked again only when the places change (QuickBooks read again, a project added) or where we work moves — not each
     time some are found (that cut off the question still out, and asked it again) */
  React.useEffect(() => {
    if (!pending.length) return
    const ac = new AbortController()
    void (async () => {
      const ours = pending.filter((x) => x.jobId).map((x) => x.address)
      if (ours.length) await findPlacesMany(ours, () => bump((n) => n + 1), ac.signal, me || home)
      if (ac.signal.aborted) return
      const h = middleOf(spots.filter((x) => x.jobId).map(ptOf).filter(isPt)) || me || NJ
      const rest = spots.filter((x) => !x.jobId && !x.pin && placeOf(x.address) === undefined).map((x) => x.address)
      if (rest.length) await findPlacesMany(rest, () => bump((n) => n + 1), ac.signal, h, boxAround(h))
      if (!ac.signal.aborted) bump((n) => n + 1)
    })()
    return () => ac.abort()
  }, [spots, homeKey]) // eslint-disable-line react-hooks/exhaustive-deps
  /* each place where it is — in our area */
  const placed = new Map<string, Pt>()
  spots.forEach((x) => { const p = ptOf(x); if (p && (x.jobId || miles(home, p) <= FAR)) placed.set(x.key, p) })
  const houses = houseSpots(nh.houses, home)
  houses.forEach((x) => placed.set(x.key, x.pin!))
  const all = [...spots, ...houses].filter((x) => placed.has(x.key))
  /* the new houses: the state's list for the towns we work in (the ten with the most of ours), once a day */
  const ourTowns = townsOf(spots.filter((x) => placed.has(x.key)), placed).slice(0, 10).map((t) => t.town)
  const townsKey = ourTowns.join('|')
  /* (once QuickBooks' jobs are in: the towns are ours, not just Tile OS's) */
  const settled = !pending.length && (!!sales || !live || !!why)
  React.useEffect(() => { if (on.has('new') && ourTowns.length && settled) void loadNewHouses().then(() => readNewHouses(ourTowns)) }, [townsKey, on.has('new'), settled]) // eslint-disable-line react-hooks/exhaustive-deps
  /* where you are: asked when the page opens; the map goes there when it's in our area */
  const located = React.useRef(false)
  const locate = (go = true) => {
    void whereAmI().then((p) => {
      if (!p) return
      setMe(p)
      if (go && (miles(p, home) <= FAR || !spots.some((x) => x.jobId))) map.current?.show({ ...p, z: 12 })
    })
  }
  React.useEffect(() => { if (!located.current) { located.current = true; locate() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (k: SpotKind) => {
    const next = new Set(on)
    if (next.has(k)) { if (next.size > 1) next.delete(k) } else next.add(k)
    setOn(next)
    setPicked(null)
  }
  /* (Dec 15) it opens where you are (in our area) — not on all the pins once they're found */
  const meView = me && (miles(me, home) <= FAR || !spots.some((x) => x.jobId)) ? { ...me, z: 12 } : null
  const shown = all.filter((x) => on.has(x.kind))
  const dots = shown.map((x) => ({ id: x.key, ...placed.get(x.key)!, color: KIND_COLOR[x.kind], title: `${x.name} · ${KIND_WORD[x.kind]}` }))
  const pick = picked ? all.find((x) => x.key === picked) : undefined
  /* what's on the screen now, nearest its middle first */
  const [inView, setInView] = React.useState<Spot[]>([])
  const onView = () => {
    const b = map.current?.bounds()
    if (!b) return
    const mid = { lat: (b.n + b.s) / 2, lng: (b.e + b.w) / 2 }
    const list = shown.filter((x) => { const p = placed.get(x.key)!; return p.lat <= b.n && p.lat >= b.s && p.lng >= b.w && p.lng <= b.e })
    setInView(list.sort((a, c) => miles(mid, placed.get(a.key)!) - miles(mid, placed.get(c.key)!)))
  }
  const shownKey = shown.map((x) => x.key).join()
  React.useEffect(() => { onView() }, [shownKey]) // eslint-disable-line react-hooks/exhaustive-deps
  /* moving: the list follows a moment after it stops (not every frame of a drag) */
  const told = React.useRef(onView)
  told.current = onView
  const viewT = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const onViewSoon = () => { if (viewT.current) clearTimeout(viewT.current); viewT.current = setTimeout(() => told.current(), 140) }
  React.useEffect(() => () => { if (viewT.current) clearTimeout(viewT.current) }, [])
  const spotAt = (x: Spot) => { const p = placed.get(x.key)!; return `${p.lat.toFixed(6)},${p.lng.toFixed(6)}` }
  const where = (x: Spot) => ((x.kind === 'new' && (!x.house?.street || x.house.near)) || !x.address.includes(',') ? spotAt(x) : x.address)
  const drive = () => {
    const stops = inOrder(inView.slice(0, DRIVE_MAX).map((x) => ({ id: x.key, x, pt: placed.get(x.key)! })), me)
    window.open(mapsRoute(stops.map((st) => where(st.x))), '_blank', 'noopener')
  }
  const openIt = (x: Spot) => {
    if (x.kind === 'new') { s.open({ t: 'newreq', est: true, address: x.address }); return }
    if (x.estimateId) s.open({ t: 'estimate', id: x.estimateId })
    else if (x.jobId) s.open({ t: 'job', id: x.jobId })
    else s.open({ t: 'builderreport', builder: x.builder })
  }
  const goTo = (x: Spot) => { setPicked(x.key); const p = placed.get(x.key)!; map.current?.show({ ...p, z: 15.5 }) }
  const count = (k: SpotKind) => all.filter((x) => x.kind === k).length
  const status = pending.length ? `Finding ${pending.length} ${pending.length === 1 ? 'address' : 'addresses'}…`
    : !on.has('new') ? ''
    : nh.reading ? 'Reading the state’s permit list…'
    : nh.why === 'notlive' ? 'New houses come from the state’s permit list in the real app.'
    : nh.why ? 'The state’s permit list didn’t answer just now. Try again later.'
    /* the state has them, the parcel map couldn't place them: said, not a quiet zero */
    : nh.at && (nh.found || 0) > 0 && !houses.length ? `The state lists ${nh.found} new ${nh.found === 1 ? 'house' : 'houses'} in these towns, but they couldn’t be put on the map.`
    : nh.missed ? 'Some lots couldn’t be found on the state’s map.' : ''
  const row = (x: Spot) => [x.kind === 'new' ? x.town : x.builder, x.kind === 'new' ? `permit ${dayWord(x.date || '')}` : KIND_WORD[x.kind]].filter(Boolean).join(' · ')
  return (
    <Page
      title="Leads"
      sub="New houses being built near us, and our jobs"
      bare
      className="pb-0 max-lg:pb-0"
      top={
        <Bubbles
          items={[
            { key: 'new', label: 'Being built', count: nh.at || houses.length ? count('new') : '—', icon: <Home />, color: 'teal', on: on.has('new'), onClick: () => flip('new') },
            { key: 'open', label: 'Waiting for a yes', count: count('open'), icon: <Clock />, color: 'amber', on: on.has('open'), onClick: () => flip('open') },
            { key: 'won', label: 'Ours', count: count('won'), icon: <MapPin />, color: 'blue', on: on.has('won'), onClick: () => flip('won') },
            { key: 'lost', label: 'Didn’t get', count: count('lost'), icon: <XCircle />, color: 'slate', on: on.has('lost'), onClick: () => flip('lost') },
          ]}
        />
      }
    >
      {why && !sales && <WhyNote why={why} have={false} own="Till then, Tile OS’s own projects." />}
      <div ref={fill} className="flex min-h-0 gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_21rem]" data-leads>
        <section className="relative min-h-0 flex-1 overflow-hidden rounded-[1rem] border border-[#ebe6dd] bg-pure shadow-card" data-map-box>
          <SlippyMap ref={map} dots={dots} picked={picked} onPick={setPicked} me={me} onLocate={() => locate(true)} start={meView} fitKey={`${placed.size > 0 ? 1 : 0}`} onView={onViewSoon} className="h-full">
            {status && <span className="rounded-lg bg-white/90 px-2.5 py-1 text-[0.75rem] text-muted shadow-[0_1px_4px_-2px_rgba(35,34,30,.3)]" data-map-status title={nh.detail || ''}>{status}</span>}
          </SlippyMap>
          {/* a phone: Drive by these at the bottom of the map */}
          {!!inView.length && !pick && (
            <button type="button" onClick={drive} className="absolute bottom-3 left-3 z-[6] inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 text-[0.875rem] font-semibold text-ink shadow-[0_2px_8px_-4px_rgba(35,34,30,.3)] hover:bg-wash xl:hidden" data-map-drive={Math.min(inView.length, DRIVE_MAX)}>
              <Navigation className="h-4 w-4 text-brand-600" />Drive by {Math.min(inView.length, DRIVE_MAX) === 1 ? 'this one' : `these ${Math.min(inView.length, DRIVE_MAX)}`}
            </button>
          )}
          {pick && (
            <div className="absolute inset-x-3 bottom-3 z-[6] rounded-2xl border border-line bg-white p-4 shadow-[0_12px_32px_-16px_rgba(35,34,30,.45)] md:right-auto md:w-[24rem]" data-map-card={pick.kind}>
              <button type="button" aria-label="Close" onClick={() => setPicked(null)} className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-wash"><X className="h-4 w-4" /></button>
              <div className="pr-8">
                <div className="break-words text-[1rem] font-semibold leading-snug text-ink">{pick.name}</div>
                <div className="mt-0.5 break-words text-[0.8125rem] text-muted">
                  {pick.house ? [pick.town, `Block ${pick.house.block} Lot ${pick.house.lot}${pick.house.near ? ' · around here' : ''}`].join(' · ') : [pick.builder, pick.town].filter(Boolean).join(' · ')}
                </div>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-line-2 pt-3 text-[0.875rem]">
                <span className="inline-flex items-center gap-1.5 text-ink-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[pick.kind] }} />{KIND_WORD[pick.kind]}{pick.date ? <span className="text-muted"> · {pick.kind === 'new' ? 'permit' : pick.kind === 'won' && pick.key.startsWith('i') ? 'billed' : 'sent'} {dayWord(pick.date)}</span> : null}</span>
                {!!pick.amount && <span className="tnum font-semibold text-ink">{money(pick.amount)}</span>}
              </div>
              {pick.house?.sqft || pick.house?.units ? <div className="mt-1 text-[0.8125rem] text-muted">{[pick.house.sqft ? `${pick.house.sqft.toLocaleString('en-US')} sq ft` : '', pick.house.units && pick.house.units > 1 ? `${pick.house.units} homes` : ''].filter(Boolean).join(' · ')}{pick.amount ? ' · the cost the builder gave the town' : ''}</div> : null}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="outline" icon={<Navigation />} onClick={() => window.open(mapsRoute([where(pick)]), '_blank', 'noopener')} data-map-directions>Directions</Button>
                <Button icon={pick.kind === 'new' ? <FileText /> : undefined} onClick={() => openIt(pick)} data-map-open>{pick.kind === 'new' ? 'Start an estimate' : 'Open'}</Button>
              </div>
            </div>
          )}
        </section>
        {/* a computer: what's on the screen, beside the map — tap one to go to it */}
        <aside className="flex min-h-0 flex-col overflow-hidden rounded-[1rem] border border-[#ebe6dd] bg-pure shadow-card max-xl:hidden" data-leads-list>
          <header className="flex h-[3.25rem] shrink-0 items-center gap-2 border-b border-line-2 px-4">
            <h2 className="text-[0.9375rem] font-semibold text-ink">On the map</h2>
            <span className="text-[0.8125rem] font-medium tnum text-faint">{inView.length}</span>
            {!!inView.length && (
              <Button size="sm" className="ml-auto" icon={<Navigation />} onClick={drive} data-map-drive={Math.min(inView.length, DRIVE_MAX)}>Drive by {Math.min(inView.length, DRIVE_MAX)}</Button>
            )}
          </header>
          <div className="min-h-0 flex-1 overflow-auto">
            {inView.slice(0, 80).map((x) => (
              <button key={x.key} type="button" onClick={() => goTo(x)} className={cn('flex min-h-[3.25rem] w-full min-w-0 items-center gap-3 border-b border-line-2 px-4 py-2 text-left transition row-hover', picked === x.key && 'bg-wash')} data-leads-row={x.key}>
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: KIND_COLOR[x.kind] }} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[0.875rem] font-semibold leading-snug text-ink">{x.name}</span>
                  <span className="block break-words text-[0.75rem] text-muted">{row(x)}</span>
                </span>
                {!!x.amount && <span className="shrink-0 text-[0.8125rem] tnum text-ink-2">{money(x.amount)}</span>}
              </button>
            ))}
            {!inView.length && <div className="px-4 py-6 text-[0.84375rem] text-muted">{placed.size ? 'Nothing here. Move the map, or turn one on at the top.' : pending.length ? 'Finding the addresses…' : 'No address yet. Projects set up with their address show here.'}</div>}
          </div>
        </aside>
      </div>
    </Page>
  )
}
