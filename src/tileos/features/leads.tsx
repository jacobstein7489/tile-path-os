/* (Dec 15, Jacob: "build a leads module… the map is not capturing my current location, it's showing business all over the
 * United States… a huge list underneath") Leads — under Sales, beside Estimates and Commissions: the map of where we
 * work, opening where you are.
 *   (Dec 15, 22:33: "a little confusing… you uncheck certain things… certain things turn brown… some have numbers, some
 *   have just dots… the list on the side… a my location, or maybe a search") One kind at a time, picked on top like
 *   every page's boxes: the new houses being built near us (the state's permit list: a permit, no certificate yet), the
 *   estimates waiting for a yes, our jobs, the ones we didn't get — its pins its own color. (Dec 16) Every place its own
 *   dot, never a number; a few in the very same spot: one dot, its card steps through them. No list beside it. Search: one of ours or a new house by its street, or any address on
 *   Google Maps. Where I am: the blue button.
 *   Only our area: where we work is where Tile OS's projects are (their addresses are Google's); an address from
 *   QuickBooks is looked up only inside it — one with no town that matched a street in another state stays off.
 *   Tap a pin: what it is, Directions; a new house: Start an estimate, its address filled in.
 *   Drive by these: what's on the screen, nearest the middle first, in Google Maps. */
import * as React from 'react'
import { PageMore } from '@/tileos/components/ui/pagemore'
import { ChevronLeft, ChevronRight, LocateFixed, MapPin, Navigation, Search, X } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button, Segmented } from '@/tileos/components/ui/core'
import { ClearFilters, Filter, Page } from '@/tileos/components/ui/page'
import { REAL } from '@/tileos/lib/save'
import { SlippyMap, type MapHandle } from '@/tileos/components/ui/map'
import { useAddressHits } from '@/tileos/components/ui/address'
import { findPlacesMany, forgetPlaces, placeOf, inOrder, mapsRoute, miles, whereAmI, type Pt } from '@/tileos/lib/route'
import { useSales } from './reportsales'
import { money } from './reportsdata'
import { ourSpots, ptOf, middleOf, useNewHouses, loadNewHouses, readNewHouses, houseSpots, townsOf, townOf, KIND_COLOR, KIND_WORD, type Spot, type SpotKind } from './reportmap'
import { useSalesRead, WhyNote, dayWord } from './profit'
import { googleMatch } from './pin'
import { LeadsListPane, LeadPipeline, LeadGoalsBar } from './leadlist'
import { insidePeople } from './steps-ui'
import { PEOPLE } from '@/tileos/data/model'
import { projStepLabel, type LeadStep } from '@/tileos/data/leads'
import type { Store } from '@/tileos/store'
import { useSmall } from '@/tileos/lib/phone'
import { List as ListIcon, Target, Upload, Plus, UserPlus, UserRound, Users } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'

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

/** (Dec 23, Jacob: "you tap on map, it replaces the whole thing, and then you have a list… not so easy. Did you build
 *  out the whole CRM part… for the whole cycle") one page: the cycle on top (a box a step), this week's goals, and the
 *  leads. (Dec 31: "it's not that premium, easy") Laid out like Estimates: the list has the whole width, one line each,
 *  its columns straight; the map is one tap away under the same top and gets the whole width too. The last one picked stays */
const VIEW_KEY = 'tileos-leads-view'
export function LeadsPage() {
  const s = useStore()
  const small = useSmall()
  const [step, setStep] = React.useState<LeadStep | 'open'>('open')
  const [who, setWho] = React.useState('all')
  const [q, setQ] = React.useState('')
  const [view, setView] = React.useState<'list' | 'map'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'map' ? 'map' : 'list' } catch { return 'list' } })
  const pick = (v: 'list' | 'map') => { setView(v); try { localStorage.setItem(VIEW_KEY, v) } catch { /* private window */ } }
  const map = view === 'map', any = (s.leads || []).length > 0
  /* a phone: just their icons, so the search is on the same line */
  const views = <Segmented value={view} onChange={pick} className="shrink-0 max-md:h-11 max-md:[&>button]:px-3.5" items={([['list', 'List', ListIcon], ['map', 'Map', MapPin]] as const).map(([key, label, Icon]) => ({ key, label: <span className={small ? 'sr-only' : undefined}>{label}</span>, icon: <Icon className="h-4 w-4 max-md:h-5 max-md:w-5" /> }))} />
  /* (only the people who have one: with one person there's nothing to pick) */
  const owners = insidePeople(s).filter((p) => (s.leads || []).some((l) => l.owner === p))
  return (
    <Page
      title="Leads"
      bare={map}
      className={map ? (small ? 'pb-0 max-lg:pb-0' : 'pb-6 max-lg:pb-6') : undefined}
      actions={<>
        {!small && any && <LeadGoalsBar className="mr-4" />}
        <Button variant="primary" icon={<Plus />} onClick={() => s.open({ t: 'leadnew' })} data-leads-add>Add a lead</Button>
        <PageMore label="More for leads" items={[
          { label: 'Bring in leads', hint: 'A file, a list or a picture', icon: <Upload className="h-4 w-4" />, onSelect: () => s.open({ t: 'leadimport' }), mark: 'data-leads-import' },
          { label: 'Our clients', hint: 'To reach them again', icon: <Users className="h-4 w-4" />, onSelect: () => s.open({ t: 'leadimport', clients: true }) },
          { label: 'Your goals', hint: 'Calls, visits and follow-ups a week', icon: <Target className="h-4 w-4" />, onSelect: () => s.open({ t: 'leadgoal' }) },
        ]} />
      </>}
      /* a phone on the map: the map gets the screen (the steps are the list's) */
      top={(small && map) || !any ? undefined : <div className="flex flex-col gap-3">{small && <LeadGoalsBar />}<LeadPipeline step={step} setStep={(k) => { setStep(k); if (map) pick('list') }} /></div>}
      toolbar={any ? <>
        {views}
        {owners.length > 1 && <Filter icon={<UserRound />} label="Who" value={who} options={owners.map((p) => ({ key: p, label: PEOPLE[p]?.name || p }))} onChange={setWho} />}
        <ClearFilters show={who !== 'all' || !!q} onClear={() => { setWho('all'); setQ('') }} />
      </> : undefined}
      find={any ? { value: q, onChange: setQ, placeholder: 'Search leads', phone: true, inline: true } : undefined}
    >
      {map ? <LeadsMapPane views={views} /> : <LeadsListPane step={step} q={q} who={who} />}
    </Page>
  )
}
/** (Dec 23, Jacob: "which project you drive around… which project belongs to who") the leads' projects, each a pin —
 *  whose it is and where it's up to on its card */
function leadSpots(s: Pick<Store, 'leads'>): Spot[] {
  return (s.leads || []).filter((l) => l.step !== 'no').flatMap((l) => (l.projects || []).filter((p) => p.step !== 'no').map((p): Spot => ({
    key: `lp:${l.id}:${p.id}`, kind: 'lead', name: p.name || p.address.split(',')[0], builder: l.company || l.name, town: townOf(p.address), address: p.address, pin: p.pin, leadId: l.id, projId: p.id, leadStep: projStepLabel(p.step),
  })))
}
/** the map: the leads' projects, the new houses being built, the estimates waiting, ours, the ones we didn't get — one
 *  kind at a time */
function LeadsMapPane({ views }: { views?: React.ReactNode }) {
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
  /* (Dec 15) one kind at a time — the new houses first */
  /* (Dec 23) the leads' projects first, when there are any */
  const [kind, setKind] = React.useState<SpotKind>(() => ((useStore.getState().leads || []).some((l) => (l.projects || []).length) ? 'lead' : 'new'))
  const [picked, setPicked] = React.useState<string | null>(null)
  const [, bump] = React.useState(0)
  const spots = React.useMemo(() => [...ourSpots(s, sales), ...leadSpots(s)], [s.jobs, s.estimates, sales, s.leads]) // eslint-disable-line react-hooks/exhaustive-deps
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
  /* the new houses: the state's list for the towns we work in (the ten with the most of ours), once a day — read
     whatever's picked on top, so its count is there */
  const ourTowns = townsOf(spots.filter((x) => placed.has(x.key)), placed).slice(0, 10).map((t) => t.town)
  const townsKey = ourTowns.join('|')
  /* (once QuickBooks' jobs are in: the towns are ours, not just Tile OS's) */
  const settled = !pending.length && (!!sales || !live || !!why)
  React.useEffect(() => { if (ourTowns.length && settled) void loadNewHouses().then(() => readNewHouses(ourTowns)) }, [townsKey, settled]) // eslint-disable-line react-hooks/exhaustive-deps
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
  const pickKind = (k: SpotKind) => { setKind(k); setPicked(null) }
  /* (Dec 15) it opens where you are (in our area) — not on all the pins once they're found */
  const meView = me && (miles(me, home) <= FAR || !spots.some((x) => x.jobId)) ? { ...me, z: 12 } : null
  /* (Dec 23) where you are came after the map was up: it goes there once (unless something's picked) */
  React.useEffect(() => { if (meView && !picked) map.current?.show(meView) }, [!!meView]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = all.filter((x) => x.kind === kind)
  const dots = shown.map((x) => ({ id: x.key, ...placed.get(x.key)!, color: KIND_COLOR[x.kind], title: `${x.name} · ${KIND_WORD[x.kind]}` }))
  const pick = picked ? all.find((x) => x.key === picked) : undefined
  /* (Dec 16) places in the very same spot (lots on one block, homes on one lot): one dot — its card steps through them */
  const pickAt = pick ? placed.get(pick.key) : undefined
  const sameSpot = pick && pickAt ? all.filter((x) => x.kind === pick.kind && (() => { const p = placed.get(x.key)!; return Math.abs(p.lat - pickAt.lat) < 1e-5 && Math.abs(p.lng - pickAt.lng) < 1e-5 })()) : []
  const sameAt = pick ? sameSpot.findIndex((x) => x.key === pick.key) : -1
  const stepSame = (d: number) => { const n = sameSpot.length; if (n > 1) setPicked(sameSpot[(sameAt + d + n) % n].key) }
  /* what's on the screen now, nearest its middle first — Drive by these */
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
  /* moving: it follows a moment after it stops (not every frame of a drag) */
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
    if (x.kind === 'lead' && x.leadId) { s.open({ t: 'lead', id: x.leadId }); return }
    if (x.kind === 'new') { s.open({ t: 'newreq', est: true, address: x.address }); return }
    if (x.estimateId) s.open({ t: 'estimate', id: x.estimateId })
    else if (x.jobId) s.open({ t: 'job', id: x.jobId })
    else s.open({ t: 'builderreport', builder: x.builder })
  }
  /* (Dec 15) search: ours and the new houses by street, project, town or builder — or any address, on Google Maps */
  const [q, setQ] = React.useState('')
  const [qOpen, setQOpen] = React.useState(false)
  const [found, setFound] = React.useState<{ address: string; pt: Pt } | null>(null)
  const [noFind, setNoFind] = React.useState('')
  const qBox = React.useRef<HTMLInputElement>(null)
  const ql = q.trim().toLowerCase()
  const hits = ql.length >= 2 ? all.filter((x) => [x.name, x.address, x.town, x.builder].some((t) => (t || '').toLowerCase().includes(ql))).slice(0, 6) : []
  /* (Dec 31, Jacob: "it should pop up from the real maps") Google's own addresses as it's typed, under ours */
  const [streets, setStreets] = useAddressHits(q, () => /\d|\s/.test(q.trim()))
  /* found: the keyboard goes away (on a phone it would cover its card) */
  const goTo = (x: Spot) => { qBox.current?.blur(); setKind(x.kind); setFound(null); setPicked(x.key); setQ(''); setQOpen(false); const p = placed.get(x.key)!; map.current?.show({ ...p, z: 16 }) }
  const onGoogle = async (picked?: string) => {
    const text = picked || q.trim()
    if (text.length < 6) return
    qBox.current?.blur()
    setQOpen(false)
    const m = await googleMatch(text, home)
    if (!m) { setNoFind(text); return }
    setNoFind('')
    setPicked(null)
    setStreets([])
    setFound({ address: m.address, pt: { lat: m.pin.lat!, lng: m.pin.lng! } })
    setQ('')
    map.current?.show({ lat: m.pin.lat!, lng: m.pin.lng!, z: 17 })
  }
  const count = (k: SpotKind) => all.filter((x) => x.kind === k).length
  const status = pending.length ? `Finding ${pending.length} ${pending.length === 1 ? 'address' : 'addresses'}…`
    : kind !== 'new' ? ''
    : nh.reading ? 'Reading the state’s permit list…'
    : nh.why === 'notlive' ? 'New houses come from the state’s permit list in the real app.'
    : nh.why ? 'The state’s permit list didn’t answer just now. Try again later.'
    /* the state has them, the parcel map couldn't place them: said, not a quiet zero */
    : nh.at && (nh.found || 0) > 0 && !houses.length ? `The state lists ${nh.found} new ${nh.found === 1 ? 'house' : 'houses'} in these towns, but they couldn’t be put on the map.`
    : nh.missed ? 'Some lots couldn’t be found on the state’s map.' : ''
  const driveN = Math.min(inView.length, DRIVE_MAX)
  return (
    <div className="flex min-w-0 flex-col gap-2" data-leads-map-pane>
      {/* List or Map, then what the pins are: one line (a phone slides the pins' names) */}
      <div className="flex items-center gap-2">
      {views && <div className="shrink-0 md:mr-1">{views}</div>}
      <div className="no-scrollbar flex min-w-0 gap-1.5 overflow-x-auto" role="tablist" data-leads-kinds>
        {([['lead', 'Leads', count('lead')], ['new', 'Being built', nh.at || houses.length ? count('new') : '—'], ['open', 'Waiting for a yes', count('open')], ['won', 'Ours', count('won')], ['lost', 'Didn’t get', count('lost')]] as const).map(([k, label, n]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => pickKind(k as SpotKind)} className={cn('inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[0.84375rem] font-semibold transition-colors', kind === k ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-2 hover:border-[#d1cbc0] hover:text-ink')} data-leads-kind={k}>{label}<span className={cn('text-[0.78125rem] font-semibold tnum', kind === k ? 'text-brand-600' : 'text-faint')}>{n}</span></button>
        ))}
      </div>
      </div>
      {why && !sales && <WhyNote why={why} have={false} own="Till then, Tile OS’s own projects." />}
      <div ref={fill} className="flex min-h-0" data-leads={kind}>
        <section className="relative min-h-0 flex-1 overflow-hidden rounded-[1rem] border border-[#ebe6dd] bg-pure shadow-card" data-map-box>
          <SlippyMap ref={map} cartoKey={s.rules.mapKey} dots={dots} picked={picked} onPick={(id) => { setFound(null); setPicked(id) }} me={me} start={meView} fitKey={`${placed.size > 0 ? 1 : 0}`} onView={onViewSoon} className="h-full">
            {/* search: one of ours, a new house — or any address on Google Maps */}
            <div className="relative w-[min(22rem,calc(100vw-6.5rem))] max-md:w-[calc(100vw-6.75rem)]" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} data-leads-search>
              <div className="flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-3 shadow-[0_2px_8px_-4px_rgba(35,34,30,.3)]">
                <Search className="h-4 w-4 shrink-0 text-muted" />
                <input ref={qBox} value={q} onChange={(e) => { setQ(e.target.value); setQOpen(true); setNoFind('') }} onFocus={() => setQOpen(true)} onBlur={() => setTimeout(() => setQOpen(false), 150)} onKeyDown={(e) => { if (e.key === 'Enter') { if (hits[0]) goTo(hits[0]); else void onGoogle(streets[0]?.text) } if (e.key === 'Escape') { setQ(''); setQOpen(false) } }} placeholder="Find an address" aria-label="Find an address" className="min-w-0 flex-1 select-text bg-transparent text-[1rem] text-ink outline-none placeholder:text-faint" data-leads-q />
                {q && <button type="button" aria-label="Clear" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(''); setNoFind('') }} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted hover:bg-wash"><X className="h-4 w-4" /></button>}
              </div>
              {qOpen && ql.length >= 2 && (
                <div className="absolute inset-x-0 top-12 overflow-hidden rounded-xl border border-line bg-white shadow-[0_12px_32px_-16px_rgba(35,34,30,.45)]" data-leads-hits>
                  {hits.map((x) => (
                    <button key={x.key} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => goTo(x)} className="flex w-full min-w-0 items-center gap-2.5 border-b border-line-2 px-3 py-2.5 text-left last:border-b-0 hover:bg-wash" data-leads-hit={x.key}>
                      <span className="flex w-4 shrink-0 justify-center"><span className="h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[x.kind] }} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-[0.875rem] font-semibold leading-snug text-ink">{x.name}</span>
                        <span className="block break-words text-[0.75rem] text-muted">{[KIND_WORD[x.kind], x.kind === 'new' ? x.town : x.builder].filter(Boolean).join(' · ')}</span>
                      </span>
                    </button>
                  ))}
                  {streets.slice(0, hits.length > 2 ? 3 : 5).map((h) => (
                    <button key={h.id || h.text} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => void onGoogle(h.text)} className="flex w-full min-w-0 items-start gap-2.5 border-b border-line-2 px-3 py-2.5 text-left last:border-b-0 hover:bg-wash" data-leads-street>
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-[0.875rem] font-medium leading-snug text-ink">{h.main}</span>
                        {h.sub && <span className="block break-words text-[0.75rem] text-muted">{h.sub}</span>}
                      </span>
                    </button>
                  ))}
                  {!streets.length && q.trim().length >= 6 && (
                    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => void onGoogle()} className="flex w-full min-w-0 items-center gap-2.5 px-3 py-2.5 text-left hover:bg-wash" data-leads-google>
                      <MapPin className="h-4 w-4 shrink-0 text-brand-600" />
                      <span className="min-w-0 flex-1 break-words text-[0.875rem] text-ink-2">Find “{q.trim()}” on Google Maps</span>
                    </button>
                  )}
                </div>
              )}
              {noFind && <div className="mt-1.5 rounded-lg bg-white/95 px-2.5 py-1.5 text-[0.8125rem] text-ink-2 shadow-[0_1px_4px_-2px_rgba(35,34,30,.3)]" data-leads-nofind>Google Maps doesn’t know “{noFind}”.</div>}
              {status && <div className="mt-1.5 w-fit rounded-lg bg-white/90 px-2.5 py-1 text-[0.75rem] text-muted shadow-[0_1px_4px_-2px_rgba(35,34,30,.3)]" data-map-status title={nh.detail || ''}>{status}</div>}
            </div>
          </SlippyMap>
          {/* (Dec 15) where I am: a button you can't miss, bottom right — like any map */}
          {!pick && !found && (
            <button type="button" onClick={() => locate(true)} aria-label="Where I am" className="absolute bottom-7 right-3 z-[6] flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white text-[#1a73e8] shadow-[0_2px_8px_-4px_rgba(35,34,30,.35)] hover:bg-wash" data-map-locate>
              <LocateFixed className="h-5 w-5" />
            </button>
          )}
          {/* Drive by these: what's on the screen */}
          {!!driveN && !pick && !found && (
            <button type="button" onClick={drive} className="absolute bottom-3 left-3 z-[6] inline-flex h-11 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 text-[0.875rem] font-semibold text-ink shadow-[0_2px_8px_-4px_rgba(35,34,30,.3)] hover:bg-wash" data-map-drive={driveN}>
              <Navigation className="h-4 w-4 text-brand-600" />Drive by {driveN === 1 ? 'this one' : `these ${driveN}`}
            </button>
          )}
          {/* an address found on Google Maps: where it is — directions, or an estimate */}
          {found && !pick && (
            <div className="absolute inset-x-3 bottom-3 z-[6] rounded-2xl border border-line bg-white p-4 shadow-[0_12px_32px_-16px_rgba(35,34,30,.45)] md:right-auto md:w-[24rem]" data-map-card="found">
              <button type="button" aria-label="Close" onClick={() => setFound(null)} className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-wash"><X className="h-4 w-4" /></button>
              <div className="pr-8">
                <div className="break-words text-[1rem] font-semibold leading-snug text-ink">{found.address.split(',')[0]}</div>
                <div className="mt-0.5 break-words text-[0.8125rem] text-muted">{found.address.split(',').slice(1).join(',').trim()}</div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="outline" icon={<Navigation />} onClick={() => window.open(mapsRoute([found.address]), '_blank', 'noopener')} data-map-directions>Directions</Button>
                <Button onClick={() => s.open({ t: 'newreq', est: true, address: found.address })} className="max-sm:px-2" data-map-open>Start an estimate</Button>
                {/* (Dec 23) a project seen driving by: whose it is */}
                <Button icon={<UserPlus />} onClick={() => s.open({ t: 'leadpick', address: found.address, pin: found.pt })} className="col-span-2" data-map-to-lead>Add to a lead</Button>
              </div>
            </div>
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
              {sameSpot.length > 1 && (
                <div className="mt-2.5 flex items-center justify-between rounded-lg bg-wash px-1 text-[0.8125rem] text-ink-2" data-map-same={sameSpot.length}>
                  <button type="button" aria-label="The one before" onClick={() => stepSame(-1)} className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-white" data-map-same-prev><ChevronLeft className="h-4 w-4" /></button>
                  <span className="tnum">{sameAt + 1} of {sameSpot.length} in this spot</span>
                  <button type="button" aria-label="The next one" onClick={() => stepSame(1)} className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-white" data-map-same-next><ChevronRight className="h-4 w-4" /></button>
                </div>
              )}
              <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-line-2 pt-3 text-[0.875rem]">
                <span className="inline-flex items-center gap-1.5 text-ink-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: KIND_COLOR[pick.kind] }} />{pick.kind === 'lead' ? pick.leadStep : KIND_WORD[pick.kind]}{pick.date ? <span className="text-muted"> · {pick.kind === 'new' ? 'permit' : pick.kind === 'won' && pick.key.startsWith('i') ? 'billed' : 'sent'} {dayWord(pick.date)}</span> : null}</span>
                {!!pick.amount && <span className="tnum font-semibold text-ink">{money(pick.amount)}</span>}
              </div>
              {pick.house?.sqft || pick.house?.units ? <div className="mt-1 text-[0.8125rem] text-muted">{[pick.house.sqft ? `${pick.house.sqft.toLocaleString('en-US')} sq ft` : '', pick.house.units && pick.house.units > 1 ? `${pick.house.units} homes` : ''].filter(Boolean).join(' · ')}{pick.amount ? ' · the cost the builder gave the town' : ''}</div> : null}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Button variant="outline" icon={<Navigation />} onClick={() => window.open(mapsRoute([where(pick)]), '_blank', 'noopener')} data-map-directions>Directions</Button>
                <Button onClick={() => openIt(pick)} className="max-sm:px-2" data-map-open>{pick.kind === 'new' ? 'Start an estimate' : pick.kind === 'lead' ? 'Open the lead' : 'Open'}</Button>
                {/* (Dec 23) a new house being built: whose project it is */}
                {pick.kind === 'new' && <Button icon={<UserPlus />} onClick={() => s.open({ t: 'leadpick', address: where(pick).includes(',') ? pick.address : `${pick.name}, ${pick.town}`, pin: placed.get(pick.key) })} className="col-span-2" data-map-to-lead>Add to a lead</Button>}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
