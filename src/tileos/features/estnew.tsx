/* Pricing a new project: the project and its plans — it goes straight to the takeoff person's Today; every step after
 * that hands it to the next person. (The area picker below is what the estimate window uses to add rooms.) */
import * as React from 'react'
import { Building2, Check, ChevronDown, Plus, UserPlus, X, Users, ArrowRight, Upload, FileText, Paperclip, Ruler } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Button, Avatar, TextInput, TextArea, Chip, Segmented } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem, MenuLabel, MenuSep, Pop, DatePresets } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { CUSTOMERS } from '@/tileos/data/jobs'
import { FLOORS, uniqueArea, sortAreas, guessSurfaces, isOutside, type SurfaceDef } from '@/tileos/data/areas'
import type { EstTeam } from '@/tileos/data/estimates'
import { TODAY, addDays, md, workday, dow, dayShort } from '@/tileos/lib/today'
import { companyTeam, companyAreas, companySurfaces, surfaceOf, newEstimate, projectLike, addCompanyArea, TEAM_KEYS, TEAM_LABEL, EST_PEOPLE } from './estflow'
import { isOff } from './active'
import { insidePeople } from './steps-ui'
import { estSteps, EST_FOLLOW, companyPeople, namesOf } from './estpeople'
import { FormHead, FormRow, ClientField, FIELD_BOX } from './formkit'
import { SearchSelect } from '@/tileos/components/ui/select'
import { AddressInput } from '@/tileos/components/ui/address'
import { placeFrom, placeText, streetName, type Pin } from '@/lib/mappin'
import { fixPin } from './pin'
import { askDelete } from '@/tileos/components/ui/sure'
import { useSales, loadSales } from './reportsales'

export type PickedArea = { name: string; floor?: string; surfaces: string[] }

/** who does each step, in order — tap one to put someone else on it for this estimate. A step with two people (from
 *  Settings → Who does what) shows both; the company's own steps are in their place. */
export function TeamSlots({ team, onChange, now, compact }: { team: EstTeam; onChange?: (k: keyof EstTeam, p: PersonKey) => void; now?: keyof EstTeam | null; compact?: boolean }) {
  const st = useStore()
  const people = insidePeople(st)
  const base = companyTeam(st)
  const order = [...estSteps(st), EST_FOLLOW]
  return (
    <div className={cn('grid gap-2', compact ? 'grid-cols-1' : 'grid-cols-4 max-md:grid-cols-2')}>
      {order.map((d, i) => {
        const k = d.key as keyof EstTeam
        const built = (TEAM_KEYS as string[]).includes(d.key)
        const list = built && team[k] !== base[k] ? [team[k]] : companyPeople(st, d.key)
        const on = now === d.key
        const body = (
          <span className={cn('flex w-full items-center gap-2.5 rounded-[0.6875rem] border px-2.5 py-2 text-left transition', on ? 'border-brand-300 bg-brand-50' : 'border-line bg-white', onChange && built && 'hover:border-[#c6bfb4]')}>
            <span className="flex shrink-0 -space-x-1.5">{list.slice(0, 2).map((p) => <Avatar key={p} who={p} size={28} ring={list.length > 1} />)}</span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[0.71875rem] font-semibold text-muted">{i + 1}. {d.label}{on && <span className="ml-1.5 text-brand-700">· now</span>}</span>
              <span className="block truncate text-[0.84375rem] font-semibold text-ink">{namesOf(list, null, list.length === 1)}</span>
            </span>
          </span>
        )
        if (!onChange || !built) return <div key={d.key}>{body}</div>
        return (
          <Menu key={d.key} align="start" width={260} trigger={<button type="button" aria-label={`${d.label} · ${namesOf(list, null, true)}`} className="block w-full">{body}</button>}>
            <MenuLabel>{d.label} · on this estimate</MenuLabel>
            {(people.length ? people : EST_PEOPLE).map((x) => <MenuItem key={x} icon={<Avatar who={x} size={20} />} checked={list.length === 1 && x === list[0]} hint={PEOPLE[x]?.roleLabel} onSelect={() => onChange(k, x)}>{PEOPLE[x]?.name}</MenuItem>)}
          </Menu>
        )
      })}
    </div>
  )
}

/** pick surfaces for an area — tick as many as you need; it stays open until Done. Without onRemove the ones
 *  already there stay ticked (the estimate window adds lines; removing is done on the line itself). */
export function SurfaceAdd({ have, onAdd, onRemove, label = 'Surfaces', only, title = 'Tick every surface it has', nameOf, open: openIn, onOpenChange, bare }: { have: string[]; onAdd: (key: string) => void; onRemove?: (key: string) => void; label?: string; /** just some of the company's surfaces (the scope: only the walls and floors) */ only?: (d: SurfaceDef) => boolean; title?: string; /** what each is called there (the scope: Floor, Walls, Niche) */ nameOf?: (key: string, label: string) => string; /** opened from somewhere else (the room's line on the scope) */ open?: boolean; onOpenChange?: (open: boolean) => void; /** just the checklist — its button is somewhere else */ bare?: boolean }) {
  const s = useStore()
  const [open0, setOpen0] = React.useState(false)
  const open = openIn ?? open0
  const setOpen = (o: boolean) => { setOpen0(o); onOpenChange?.(o) }
  const [t, setT] = React.useState('')
  const all = companySurfaces(s).filter((d) => !only || only(d))
  const own = have.filter((k) => !all.some((x) => x.key === k))
  const add = () => { if (!t.trim()) return; onAdd(t.trim()); setT('') }
  /* the checklist opens right under the room — one scroll for the whole window, nothing floating on top */
  return (
    <>
      {!bare && <button type="button" aria-label={label === 'Surfaces' ? 'Pick surfaces' : label} aria-expanded={open} data-surface-add onClick={() => setOpen(!open)} className={cn('inline-flex h-7 items-center gap-1 rounded-full border border-dashed px-2.5 text-[0.78125rem] font-semibold transition', open ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-[#c6bfb4] text-muted hover:border-brand-300 hover:text-brand-700')}><Plus className="h-3.5 w-3.5" />{label}</button>}
      {open && (
        <div className="order-last mt-1 basis-full rounded-xl border border-brand-100 bg-white p-3 shadow-xs">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[0.8125rem] font-semibold text-ink">{title}</span>
            <span className="text-[0.75rem] text-muted">{have.length} picked</span>
          </div>
          <div role="group" aria-label="Surfaces" className="mt-2 grid grid-cols-4 gap-x-1 max-lg:grid-cols-3 max-sm:grid-cols-2">
            {[...all.map((x) => ({ key: x.key, label: nameOf ? nameOf(x.key, x.label) : x.label })), ...own.map((k) => ({ key: k, label: nameOf ? nameOf(k, surfaceOf(s, k).label) : surfaceOf(s, k).label }))].map((x) => {
              const on = have.includes(x.key)
              const locked = on && !onRemove
              return (
                <button key={x.key} type="button" role="checkbox" aria-checked={on} disabled={locked} onClick={() => (on ? onRemove?.(x.key) : onAdd(x.key))} className="flex min-w-0 items-center gap-2 rounded-md px-2 py-[0.4375rem] text-left text-[0.8125rem] text-ink-2 transition hover:bg-wash-2 disabled:cursor-default disabled:hover:bg-transparent">
                  <span className={cn('inline-flex h-[1.0625rem] w-[1.0625rem] shrink-0 items-center justify-center rounded-[0.3125rem] border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9ced6] bg-white', locked && 'opacity-60')}>{on && <Check className="h-3 w-3" strokeWidth={3.2} />}</span>
                  <span className={cn('truncate', on && 'font-semibold text-ink')}>{x.label}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-2.5 flex items-center gap-2 border-t border-line-2 pt-2.5">
            <form className="flex min-w-0 flex-1 gap-2" onSubmit={(e) => { e.preventDefault(); add() }}>
              <TextInput value={t} onChange={(e) => setT(e.target.value)} placeholder="Your own · e.g. Fireplace surround" aria-label="Your own surface" className="h-8 max-w-[18rem] text-[0.8125rem]" />
              <Button size="sm" type="submit" disabled={!t.trim()}>Add</Button>
            </form>
            <Button size="sm" variant="primary" onClick={() => setOpen(false)}>Done</Button>
          </div>
        </div>
      )}
    </>
  )
}

const baseName = (n: string) => n.replace(/ #\d+$/, '')
/** pick the floor, then the rooms on it from the list (type to find one — a new one is kept for next time), then
 *  tick each room's surfaces. The list below always reads in order: by floor, then the way the company's list reads. */
export function AreaBuilder({ areas, onChange }: { areas: PickedArea[]; onChange: (a: PickedArea[]) => void }) {
  const s = useStore()
  const presets = companyAreas(s)
  const [floor, setFloor] = React.useState('1st floor')
  const fl = floor || undefined
  const put = (list: PickedArea[]) => onChange(sortAreas(list, presets.map((p) => p.name)))
  const add = (name: string, surfaces: string[]) => put([...areas, { name: uniqueArea(name, areas.map((a) => a.name)), floor: isOutside(name) ? 'Outside' : fl, surfaces }])
  const set = (a0: PickedArea, p: Partial<PickedArea>) => put(areas.map((a) => (a === a0 ? { ...a, ...p } : a)))
  const groups = Array.from(new Set(areas.map((a) => a.floor || ''))).map((f) => ({ floor: f, list: areas.filter((a) => (a.floor || '') === f) }))
  return (
    <div>
      <div className="grid grid-cols-[11rem_minmax(0,22rem)] gap-2 max-sm:grid-cols-1" data-area-builder>
        <SearchSelect label="Floor" value={floor} onChange={setFloor} emptyLabel="No floor" options={FLOORS.map((f) => ({ key: f, label: f }))} search={false} width={220} plain />
        <SearchSelect
          label="Area"
          value=""
          onChange={(n) => { const p = presets.find((x) => x.name === n); if (p) add(p.name, [...p.surfaces]) }}
          placeholder="Pick or type an area…"
          options={presets.map((p) => ({ key: p.name, label: p.name, hint: `Comes with: ${p.surfaces.map((k) => surfaceOf(s, k).label.toLowerCase()).join(', ')}` }))}
          search
          searchPlaceholder="Type an area · Kitchen, Mikvah…"
          width={380}
          onCreate={(n) => { const keys = guessSurfaces(n, presets); addCompanyArea(n, keys); add(n, keys) }}
          createLabel={(t) => `Add “${t}”. Kept for next time`}
        />
      </div>
      {areas.length > 0 ? (
        <div className="mt-4 overflow-hidden rounded-[0.75rem] border border-line">
          {groups.map((g) => (
            <div key={g.floor || 'none'}>
              <div className="border-b border-line-2 bg-wash px-3 py-1.5 text-[0.71875rem] font-semibold text-muted">{g.floor || 'No floor'}</div>
              {g.list.map((a) => (
                <div key={a.name + (a.floor || '')} className="flex items-start gap-3 border-b border-line-2 px-3 py-2.5 last:border-b-0">
                  <div className="w-[10.625rem] shrink-0 pt-0.5 max-sm:w-[7.5rem]">
                    <div className="truncate text-[0.875rem] font-semibold text-ink">{a.name}</div>
                    <div className="mt-0.5 flex items-center gap-2 text-[0.75rem]">
                      <Menu align="start" width={200} trigger={<button type="button" className="font-semibold text-muted hover:text-ink">Move</button>}>
                        <MenuLabel>Which floor</MenuLabel>
                        {FLOORS.map((f) => <MenuItem key={f} checked={a.floor === f} onSelect={() => set(a, { floor: f })}>{f}</MenuItem>)}
                        <MenuItem checked={!a.floor} onSelect={() => set(a, { floor: undefined })}>No floor</MenuItem>
                      </Menu>
                      <button type="button" aria-label={`Another ${baseName(a.name)}`} onClick={() => put([...areas, { name: uniqueArea(baseName(a.name), areas.map((x) => x.name)), floor: a.floor, surfaces: [...a.surfaces] }])} className="font-semibold text-muted hover:text-ink">+ Another</button>
                    </div>
                  </div>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    {a.surfaces.map((k) => (
                      <span key={k} className="inline-flex h-7 items-center gap-1 rounded-full bg-wash-2 pl-2.5 pr-1 text-[0.78125rem] font-medium text-ink-2">
                        {surfaceOf(s, k).label}
                        <button type="button" aria-label={`Remove ${surfaceOf(s, k).label}`} onClick={() => set(a, { surfaces: a.surfaces.filter((x) => x !== k) })} className="inline-flex h-5 w-5 items-center justify-center rounded-full text-faint hover:bg-white hover:text-bad-600"><X className="h-3 w-3" /></button>
                      </span>
                    ))}
                    <SurfaceAdd have={a.surfaces} onAdd={(k) => set(a, { surfaces: [...a.surfaces, k] })} onRemove={(k) => set(a, { surfaces: a.surfaces.filter((x) => x !== k) })} />
                  </div>
                  <button type="button" aria-label={`Delete ${a.name}`} onClick={() => askDelete(`Delete ${a.name}?`, () => put(areas.filter((x) => x !== a)))} className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-faint hover:bg-bad-50 hover:text-bad-600"><X className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-[0.75rem] border border-dashed border-line px-4 py-5 text-center text-[0.84375rem] text-muted">Pick a floor, then an area from the list. Each comes with its usual surfaces (a bathroom brings its niche, waterproofing, saddle and metals). Delete what it doesn’t have.</div>
      )}
    </div>
  )
}

/* Price a new project: the project, the client, the bid date — and the plans. That's all it takes: it goes straight to
 * whoever does the takeoff (Malisa, unless Settings says otherwise), with the plans on the project, and lands on her
 * Today. She builds the rooms and the takeoff from the plans — nobody has to set up the estimate first. */
/** one New project: priced first (the usual way), or won already — the same window, the same few boxes; switching keeps what's typed */
export function NewProjectKind({ value, onChange }: { value: 'price' | 'won'; onChange: (v: 'price' | 'won') => void }) {
  return <Segmented value={value} onChange={onChange} className="mb-4 grid w-full grid-cols-2 [&>button]:justify-center" items={[{ key: 'price', label: 'Price it' }, { key: 'won', label: 'Won already' }]} />
}

/** (Dec 23) a lead that wanted a price: its estimate — the lead goes where the estimate goes from now on */
function linkLead(id: string, jobId: string) {
  useStore.getState().commit((st) => {
    const l = (st.leads || []).find((x) => x.id === id)
    if (!l) return
    l.jobId = jobId
    l.step = 'price'
    l.log.push({ date: TODAY, who: meOf(st.role), what: 'Estimate started' })
    if (l.taskId) { const t = st.tasks.find((x) => x.id === l.taskId); if (t && t.state !== 'done') t.state = 'done' }
    l.taskId = undefined
    l.next = undefined
  }, undefined, { undo: false })
}
const WROTE = 'tileos-est-mine'
export function NewEstimateModal({ level, name: name0, address: address0, est, lead }: { level: number; name?: string; address?: string; /** (Dec 14) opened from Estimates: it says estimate */ est?: boolean; /** (Dec 23) started from a lead: the lead follows this estimate */ lead?: string }) {
  const s = useStore()
  const [name, setName] = React.useState(name0 || '')
  const [address, setAddress] = React.useState(address0 || '')
  /* (Dec 15) picked from Google's: where it is */
  const [spot, setSpot] = React.useState<Pin | null>(null)
  const [cq, setCq] = React.useState('')
  const [client, setClient] = React.useState<{ id: string; name: string } | null>(null)
  /* an estimate is due right away unless you say otherwise */
  const [due, setDue] = React.useState(md(TODAY))
  const [scope, setScope] = React.useState('')
  const [docs, setDocs] = React.useState<string[]>([])
  const [files, setFiles] = React.useState<File[]>([])
  const [over, setOver] = React.useState(false)
  /* (Dec 25, 15:54, Jacob: "start creating estimates in Tile OS") written by whoever starts it: straight to it. Whoever did
     it last time is picked */
  const [team, setTeam] = React.useState<EstTeam>(() => { const c = companyTeam(s); let mine = false; try { mine = localStorage.getItem(WROTE) === '1' } catch { /* not kept */ } return mine ? { ...c, takeoff: meOf(s.role) } : c })
  const [who, setWho] = React.useState(false)
  /* nothing to measure — measured already, or it's simple: it goes straight to pricing */
  const [noTakeoff, setNoTakeoff] = React.useState(false)
  /* the rooms are the takeoff person's job — but if you already know them, you can put them in */
  const [areas, setAreas] = React.useState<PickedArea[]>([])
  const [rooms, setRooms] = React.useState(false)
  const [onJob, setOnJob] = React.useState<string | null>(null)
  const onJobOk = !!onJob
  const input = React.useRef<HTMLInputElement>(null)
  /* (Dec 9, 22:47) no name typed: the street ("114 Park Place") — the short one, the way every list says it */
  const finalName = name.trim() || streetName(address)
  const ok = !!finalName && !!(client || cq.trim() || onJobOk)
  const me = meOf(s.role)
  const people = insidePeople(s)
  const addFiles = (l: File[]) => { const ok2 = l.filter((f) => /pdf|image/.test(f.type) || /\.(pdf|jpe?g|png|webp|heic|dwg)$/i.test(f.name)); if (!ok2.length) return; setFiles((p) => [...p, ...ok2]); setDocs((d) => (d.includes('Plans') ? d : [...d, 'Plans'])) }
  const shownDocs = Array.from(new Set([...(files.length ? ['Plans'] : []), ...docs]))
  /* the same job twice? a project we already have with this name or street — price it there */
  const like = projectLike(s, finalName, placeFrom(address).address)
  const on = onJob ? s.jobs[onJob] : undefined
  const place = placeFrom(address)
  /* he writes it himself: straight to it, no date asked and nobody told */
  const mine = !noTakeoff && team.takeoff === me && ['owner', 'pm', 'office', 'estimator'].includes(s.role)
  const inQb = useSales((x) => x.sales?.customers)
  React.useEffect(() => { void loadSales() }, [])
  const also = React.useMemo(() => (inQb || []).filter((c) => !c.parentId && !/\(deleted\)/i.test(c.name)).map((c) => c.name), [inQb])
  const create = () => { const r = newEstimate({ name: on ? on.name : finalName, address: on ? on.address : place.address, ...(on ? {} : place.pin ? { pin: place.pin } : spot ? { pin: spot } : {}), clientId: on ? on.clientId : client && !client.id.startsWith('new') ? client.id : 'new', client: on ? on.client : client?.name || cq.trim(), due: mine ? '' : due, scope: scope.trim() || 'Scope to confirm from the plans', docs: shownDocs, team, areas, files, onJob: on?.id, noTakeoff, mine }); try { localStorage.setItem(WROTE, mine ? '1' : '0') } catch { /* not kept */ } if (r && !on && place.pin) void fixPin(r.jobId); if (r && lead) linkLead(lead, r.jobId) }
  const tk = PEOPLE[team.takeoff]
  /* the bid is due today unless you say otherwise — the next two weeks of work days */
  const dueOpts = Array.from({ length: 21 }, (_, i) => addDays(TODAY, i)).filter((d, i) => i === 0 || (dow(d) !== 0 && dow(d) !== 6)).slice(0, 11).map((d) => ({ key: md(d), label: `${d === TODAY ? 'Due today · ' : 'Due '}${dayShort(d)}` }))
  if (!dueOpts.some((o) => o.key === due)) dueOpts.unshift({ key: due, label: `Due ${due}` })
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={est ? 'New estimate' : 'New project'}
      header={<FormHead k="newreq" title={est ? 'New estimate' : undefined} />}
      bodyClass="px-6 py-5 max-sm:px-4"
      footer={<Button variant="primary" className="ml-auto max-sm:flex-1" disabled={!ok} onClick={create} data-create-project>{mine ? 'Write it' : est ? 'Start the estimate' : 'Create project'}</Button>}
    >
      <NewProjectKind value="price" onChange={(v) => { if (v === 'won') s.swap({ t: 'newproject', name, address }) }} />
      <FormRow label="Project">
        {/* (Dec 25) one under the other — each one whole, nothing cut off (this window is narrow) */}
        <div className="grid grid-cols-1 gap-2">
          <TextInput data-autofocus aria-label="Project name" value={name} onChange={(e) => setName(e.target.value)} placeholder={streetName(address) || 'Name · e.g. Leeds Residence'} className="h-10" />
          <AddressInput aria-label="Address" value={address} onChange={setAddress} spot={spot} onSpot={setSpot} placeholder="Address, or a Google Maps link" className="h-10" />
        </div>
        {(on || like) && (
          <div data-same-job className={cn('mt-2 flex flex-wrap items-center gap-3 rounded-[0.625rem] border px-3 py-2', on ? 'border-ok-200 bg-ok-50/60' : 'border-brand-100 bg-brand-50/50')}>
            <Building2 className={cn('h-4 w-4 shrink-0', on ? 'text-ok-600' : 'text-brand-600')} />
            <span className="min-w-0 flex-1 text-[0.8125rem] leading-snug text-ink">
              {on ? <>Priced on <b className="font-semibold">{on.name}</b> · the same job. It says {on.name} everywhere.</> : <><b className="font-semibold">{like!.name}</b> is a project already{like!.address ? ` (${like!.address})` : ''}. Is this estimate for it?</>}
            </span>
            {on ? <Button size="sm" variant="ghost" onClick={() => setOnJob(null)}>No. A new one</Button> : <Button size="sm" onClick={() => { setOnJob(like!.id); setName(like!.name); setAddress(placeText(like!)) }}>Yes. Price it on {like!.name}</Button>}
          </div>
        )}
      </FormRow>
      {!on && (
        <FormRow label="Client or GC">
          <ClientField value={client} onChange={(c) => { setClient(c); if (!c) setCq('') }} also={also} />
        </FormRow>
      )}
      {/* who does it — himself, or the takeoff from the plans — and by when */}
      <FormRow label="Who does it">
        <div className="grid grid-cols-1 gap-2" data-measure>
          <Menu align="start" width={280} trigger={<button type="button" aria-label="Who does the takeoff" className={FIELD_BOX} data-measure-who={noTakeoff ? 'none' : team.takeoff}>{noTakeoff ? <Ruler className="h-4 w-4 shrink-0 text-faint" /> : <Avatar who={team.takeoff} size={22} plain />}<span className="min-w-0 flex-1 break-words">{noTakeoff ? 'No measuring. Straight to pricing' : team.takeoff === me ? 'Me' : tk.name}</span><ChevronDown className="h-4 w-4 shrink-0 text-faint" /></button>}>
            <MenuLabel>Who does it</MenuLabel>
            {/* you first — then the rest */}
            {[me, ...(people.length ? people : EST_PEOPLE).filter((x) => x !== me)].map((x) => <MenuItem key={x} icon={<Avatar who={x} size={20} plain />} checked={!noTakeoff && x === team.takeoff} hint={x === me ? undefined : PEOPLE[x]?.roleLabel} onSelect={() => { setNoTakeoff(false); setTeam({ ...team, takeoff: x }) }}>{x === me ? 'Me' : PEOPLE[x]?.name}</MenuItem>)}
            <MenuSep />
            <MenuItem icon={<Ruler className="h-4 w-4" />} checked={noTakeoff} hint="Measured already, or nothing to measure" onSelect={() => setNoTakeoff(true)} data-no-takeoff>No measuring</MenuItem>
          </Menu>
          {!mine && <SearchSelect label="Bid due" value={due} onChange={setDue} search={false} width={260} options={dueOpts} plain />}
        </div>
      </FormRow>
      {/* plans, if there are any — one small button; what's added shows under it */}
      <input ref={input} type="file" multiple accept="application/pdf,image/*,.dwg" className="hidden" aria-label="Upload the plans" onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; addFiles(l) }} />
      <div
        className={cn('-mx-1 rounded-[0.625rem] px-1 pt-1 transition', over && 'bg-brand-50/60')}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false) }}
        onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(Array.from(e.dataTransfer.files || [])) }}
      >
        <Button variant="ghost" icon={<Paperclip />} onClick={() => input.current?.click()} data-add-plans>{files.length ? 'Add more plans' : 'Add plans'}</Button>
        {files.length > 0 && (
          <div className="mt-1 flex flex-col gap-1">
            {files.map((f, i) => (
              <div key={i} className="flex items-center gap-2.5 rounded-lg bg-wash px-3 py-1 text-[0.8125rem]">
                <FileText className="h-4 w-4 shrink-0 text-muted" />
                <span className="min-w-0 flex-1 truncate font-medium text-ink">{f.name}</span>
                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((p) => p.filter((_, k) => k !== i))} className="inline-flex h-6 w-6 items-center justify-center rounded-md text-faint hover:bg-white hover:text-bad-600"><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
