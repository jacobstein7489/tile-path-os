/* Setup: what each surface is set on (the underlayment). Pick it once — the system works out every material from
 * the square feet, and the order goes to whoever orders materials (the site manager, unless Settings says otherwise). */
import { smp } from '@/tileos/lib/save'
import * as React from 'react'
import { Send, Layers, ChevronDown } from 'lucide-react'
import { useStore, addHist, newTask, closeTasks, meOf, type Store } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { Modal, Menu, MenuItem } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import { type Room } from '@/tileos/data/jobs'
import { METHODS, type MethodKey } from '@/tileos/data/takeoff'
import { methodOf, takeoff, qtyLabel, kindOf } from './takeoff'
import { ItemThumb } from './items'
import { matBy, matFor } from './flows'

const S = () => useStore.getState()
export type Choice = Record<string, MethodKey>
const keyOf = (room: string, surface: string) => `${room}|${surface}`
/** every wall and floor with its square feet: how it's set now (what was picked, or what the system suggests) */
export function choiceOf(rooms: Room[]): Choice {
  const c: Choice = {}
  rooms.forEach((r) => r.surfaces.forEach((x) => { c[keyOf(r.name, x.name)] = methodOf(r.name, x).key }))
  return c
}
/** a room's name the way it reads — "POWDER ROOM #1" → "Powder Room #1" (a name already in mixed case stays) */
const nice = (n: string) => (/[a-z]/.test(n) ? n : n.toLowerCase().replace(/(^|[\s/(-])([a-z])/g, (_, a: string, c: string) => a + c.toUpperCase()))
const FLOOR_PICKS: MethodKey[] = ['mud', 'slu', 'membrane', 'slab']

/** (Dec 24, Jacob: "you have to go through each and everything. I want to be able to go through the whole thing… And
 *  by the way, underlayment I need only for floors… the walls we need thinset usually. And waterproofing for… wet
 *  walls") every floor's underlayment — all the floors at once, or one by one — and which walls are wet: they get
 *  waterproofing (every wall gets thinset). A shower floor is the mud pan */
export function SetupPicker({ jobId, choice, setChoice }: { jobId: string; choice: Choice; setChoice: (c: Choice) => void }) {
  const s = useStore()
  const flat = (s.rooms[jobId] || []).flatMap((r) => r.surfaces.filter((x) => x.sf).map((x) => ({ room: r.name, x, k: keyOf(r.name, x.name), kind: kindOf(x) })))
  const floors = flat.filter((f) => f.kind === 'floor')
  const pans = flat.filter((f) => f.kind === 'shower-floor')
  const walls = flat.filter((f) => f.kind === 'wall')
  const setAll = (m: MethodKey) => { const c = { ...choice }; floors.forEach((f) => { c[f.k] = m }); setChoice(c) }
  const allIs = (m: MethodKey) => floors.length > 0 && floors.every((f) => choice[f.k] === m)
  const row = 'flex min-h-[3.25rem] w-full items-center gap-3 border-t border-line-2 px-4 py-2 text-left first:border-t-0'
  const where = (f: (typeof flat)[number]) => (
    <span className="min-w-0 flex-1">
      <span className="block break-words text-[0.9375rem] leading-5 text-ink">{nice(f.room)}</span>
      <span className="block text-[0.8125rem] leading-5 text-muted">{f.x.name} · {(f.x.sf || 0).toLocaleString('en-US')} SF</span>
    </span>
  )
  if (!flat.length) return <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[0.9375rem] text-muted">The walls and floors need square feet first.</div>
  return (
    <div className="flex flex-col gap-6" data-setup>
      {floors.length + pans.length > 0 && (
        <section data-setup-floors>
          <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <h3 className="text-[1rem] font-semibold text-ink">Floors</h3>
            {floors.length > 1 && (
              <div className="ml-auto flex flex-wrap items-center gap-1.5" data-setup-all>
                <span className="mr-1 text-[0.8125rem] text-muted">All floors</span>
                {FLOOR_PICKS.map((m) => (
                  <button key={m} type="button" onClick={() => setAll(m)} aria-pressed={allIs(m)} title={METHODS[m].layers}
                    className={cn('h-8 rounded-full border px-3 text-[0.8125rem] font-medium transition', allIs(m) ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line bg-white text-ink-2 hover:bg-wash')} data-setup-all-pick={m}>{METHODS[m].short}</button>
                ))}
              </div>
            )}
          </div>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            {floors.map((f) => (
              <div key={f.k} className={row} data-setup-floor={f.k}>
                {where(f)}
                <Menu align="end" width={280} trigger={<button type="button" className="inline-flex h-9 min-w-[9.5rem] shrink-0 items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 text-[0.875rem] font-medium text-ink transition hover:bg-wash" data-setup-pick={f.k}>{METHODS[choice[f.k]]?.short || 'Pick'}<ChevronDown className="h-4 w-4 text-faint" /></button>}>
                  {FLOOR_PICKS.map((m) => <MenuItem key={m} checked={choice[f.k] === m} hint={METHODS[m].layers} onSelect={() => setChoice({ ...choice, [f.k]: m })}>{METHODS[m].label}</MenuItem>)}
                </Menu>
              </div>
            ))}
            {pans.map((f) => (
              <div key={f.k} className={row} data-setup-pan={f.k}>
                {where(f)}
                <span className="shrink-0 text-[0.875rem] text-ink-2">Mud pan</span>
              </div>
            ))}
          </div>
        </section>
      )}
      {walls.length > 0 && (
        <section data-setup-walls>
          <div className="mb-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="text-[1rem] font-semibold text-ink">Walls</h3>
            <span className="text-[0.8125rem] text-muted">Thinset on every wall. A wet wall gets waterproofing too.</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            {walls.map((f) => {
              const wet = choice[f.k] === 'wpwall'
              return (
                <button key={f.k} type="button" role="switch" aria-checked={wet} onClick={() => setChoice({ ...choice, [f.k]: wet ? 'drywall' : 'wpwall' })} className={cn(row, 'transition-colors hover:bg-black/[.02]')} data-setup-wall={f.k} data-wet={wet ? '1' : '0'}>
                  {where(f)}
                  <span className={cn('shrink-0 text-[0.875rem]', wet ? 'font-medium text-ink' : 'text-faint')}>Wet wall</span>
                  <span className={cn('relative inline-flex h-7 w-[2.875rem] shrink-0 rounded-full transition-colors', wet ? 'bg-brand-600' : 'bg-[#dcd5c9]')} aria-hidden><span className={cn('absolute top-[0.1875rem] h-[1.375rem] w-[1.375rem] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,.2)] transition-all', wet ? 'left-[1.3125rem]' : 'left-[0.1875rem]')} /></span>
                </button>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}

/** save the underlayment for every surface, and hand the calculated order to whoever orders materials */
export function confirmSetting(jobId: string, choice: Choice) {
  const st0 = S()
  const job = st0.jobs[jobId]
  const who = matBy(st0)
  const patched = patchRooms(st0.rooms[jobId] || [], choice)
  const t = takeoff({ ...st0, rooms: { ...st0.rooms, [jobId]: patched } }, jobId)
  const toOrder = t.lines.filter((l) => l.toOrder > 0)
  const total = toOrder.reduce((n, l) => n + l.toOrder * (st0.items.find((i) => i.id === l.itemId)?.cost || 0), 0)
  st0.commit(
    (s) => {
      ;(s.rooms[jobId] || []).forEach((r) => r.surfaces.forEach((x) => { const c = choice[keyOf(r.name, x.name)]; if (c) x.method = c }))
      addHist(s, jobId, { who: meOf(s.role), kind: 'setup', title: 'Underlayment set for every surface', detail: `${toOrder.length} materials worked out from the scope` })
      closeTasks(s, s.tasks.filter((x) => x.jobId === jobId && /^Plan (?:setting|the) materials/.test(x.title)).map((x) => x.id), 'Replaced by the calculated order')
      if (toOrder.length && !s.tasks.some((x) => x.jobId === jobId && x.action?.kind === 'order:' + jobId && x.state !== 'done'))
        newTask(s, { jobId, title: `Order the materials · ${job.name}`, detail: `${toOrder.length} materials worked out from the scope and the underlayment. Check the quantities and send the PO.`, type: 'Materials', owner: matBy(s), for: matFor(s), state: 'now', due: 'Today', tone: 'info', where: `${toOrder.length} items · about ${fmtMoney(total)}`, action: { label: 'Review the order', kind: 'order:' + jobId } })
    },
    toOrder.length ? `Materials worked out · ${toOrder.length} to order` : 'Underlayment saved. Nothing more to order',
    {
      close: true,
      sub: toOrder.length ? `About ${fmtMoney(total)}${smp(' · sample prices')}. ${PEOPLE[who].short} checks it and sends the PO.` : 'Everything the scope needs is already ordered.',
      flow: toOrder.length ? [{ who: meOf(st0.role), label: 'Setup', state: 'done' }, { who, label: 'Orders it', state: 'now' }, { label: 'Supplier delivers', state: 'next' }, { who, label: 'Receives', state: 'next' }] : undefined,
    },
  )
}
function patchRooms(rooms: Room[], choice: Choice): Room[] {
  return rooms.map((r) => ({ ...r, surfaces: r.surfaces.map((x) => (choice[keyOf(r.name, x.name)] ? { ...x, method: choice[keyOf(r.name, x.name)] } : x)) }))
}
/** how many surfaces have their underlayment confirmed (not just suggested) */
export function settingStatus(s: Pick<Store, 'rooms'>, jobId: string) {
  const flat = (s.rooms[jobId] || []).flatMap((r) => r.surfaces.filter((x) => x.sf).map((x) => ({ room: r.name, x })))
  const set = flat.filter((f) => !methodOf(f.room, f.x).auto).length
  return { set, total: flat.length }
}

export function SettingModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const rooms = s.rooms[jobId] || []
  const [choice, setChoice] = React.useState<Choice>(() => choiceOf(rooms))
  if (!job) return null
  const patched = patchRooms(rooms, choice)
  const t = takeoff({ ...s, rooms: { ...s.rooms, [jobId]: patched } }, jobId)
  const need = t.lines.filter((l) => l.need > 0)
  const toOrder = t.lines.filter((l) => l.toOrder > 0)
  const total = toOrder.reduce((n, l) => n + l.toOrder * (s.items.find((i) => i.id === l.itemId)?.cost || 0), 0)
  const who = matBy(s)
  return (
    <Modal
      level={level}
      size="xl"
      tall
      onClose={s.close}
      title="How the floors and walls are set"
      sub={job.name}
      bodyClass="p-0"
      footer={
        <>
          <span className="text-[0.875rem] text-muted">{toOrder.length ? <>{toOrder.length} to order · about <b className="font-semibold text-ink">{fmtMoney(total)}</b>{smp(' · sample prices')}</> : 'Nothing new to order'}</span>
          <Button className="ml-auto" variant="primary" icon={<Send />} onClick={() => confirmSetting(jobId, choice)} data-setup-save>{toOrder.length ? `Save · ${PEOPLE[who].short} orders it` : 'Save'}</Button>
        </>
      }
    >
      <div className="grid min-h-full grid-cols-[minmax(0,1fr)_22.5rem] max-lg:grid-cols-1">
        <div className="min-w-0 border-r border-line px-6 py-5 max-lg:border-r-0 max-sm:px-4">
          <SetupPicker jobId={jobId} choice={choice} setChoice={setChoice} />
        </div>
        <aside className="bg-wash px-5 py-5 max-sm:px-4">
          <div className="flex items-center gap-2 text-[0.9375rem] font-semibold text-ink"><Layers className="h-4 w-4 text-muted" />What it takes</div>
          <div className="mb-3 text-[0.8125rem] text-muted">{t.sf.toLocaleString('en-US')} SF in all. It changes as you pick</div>
          <div className="flex flex-col gap-1.5">
            {need.map((l) => {
              const it = s.items.find((i) => i.id === l.itemId)
              return (
                <button key={l.itemId} onClick={() => s.open({ t: 'item', id: l.itemId })} className="flex items-center gap-3 rounded-xl border border-line bg-white px-2.5 py-2 text-left hover:border-brand-200">
                  <ItemThumb item={it} size={36} />
                  <span className="min-w-0 flex-1 break-words text-[0.875rem] text-ink">{it?.name || l.itemId}</span>
                  <span className="shrink-0 text-right leading-tight">
                    <span className="block text-[0.875rem] font-semibold tnum text-ink">{qtyLabel(l.need, it?.unit || '')}</span>
                    {l.have > 0 && <span className="block text-[0.75rem] text-ok-700">{l.toOrder ? `${l.have} ordered` : 'Ordered'}</span>}
                  </span>
                </button>
              )
            })}
            {!need.length && <div className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-[0.875rem] text-muted">The walls and floors need square feet first.</div>}
          </div>
        </aside>
      </div>
    </Modal>
  )
}
export type { PersonKey }
