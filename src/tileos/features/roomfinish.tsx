/* (Dec 7) How a room finishes — the few questions every room's scope answers, the same for every room:
 *   the floor's finished height   ¾″ is standard (nothing said: ¾″)
 *   at the door                    a saddle, or flush with the wood floor
 *   the door jambs                 standard, or extended
 *   the shower curb (a shower)     a standard saddle, a custom stone, or tiled. A custom stone needs its measurements:
 *                                  a to-do for the site manager, closed by itself once they're in
 * Said in one plain line under the room's walls and floors (tap it to change it), on the room sheet hung in the room,
 * and on the printed scope of work. */
import * as React from 'react'
import { useStore, addHist, newTask, closeTasks, meOf, NOW, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button, TextInput } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import type { Room, RoomFinish } from '@/tileos/data/jobs'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { takesTile, siteOf, scopeLock } from './steps'

export const STD_HEIGHT = '¾″'
export const FLOOR_HEIGHTS = ['½″', '¾″', '1″', '1¼″', '1½″']
type Door = NonNullable<RoomFinish['door']>
type Jambs = NonNullable<RoomFinish['jambs']>
type Curb = NonNullable<RoomFinish['curb']>
export const DOORS: { key: Door; label: string }[] = [{ key: 'saddle', label: 'Saddle' }, { key: 'flush', label: 'Flush with the wood' }]
export const JAMBS: { key: Jambs; label: string }[] = [{ key: 'standard', label: 'Standard' }, { key: 'extended', label: 'Extended' }]
export const CURBS: { key: Curb; label: string }[] = [{ key: 'saddle', label: 'Standard saddle' }, { key: 'stone', label: 'Custom stone' }, { key: 'tiled', label: 'Tiled' }]

/** a room with a tiled floor (not just the shower's): its height, the door and the jambs are asked */
export const floorTiled = (r: Room) => r.surfaces.some((x) => /floor/i.test(x.name) && !/shower/i.test(x.name) && takesTile(x.name))
/** a room with a shower: the curb is asked */
export const hasShower = (r: Room) => /shower/i.test(r.name) || r.surfaces.some((x) => /shower|curb/i.test(x.name))
/** does the room get these questions at all */
export const asksFinish = (r: Room) => floorTiled(r) || hasShower(r)

/** at the door: what's set — or what its floor's edge already says ("Flush to hallway wood", "Marble saddle at the door") */
export function doorOf(r: Room): RoomFinish['door'] {
  if (r.finish?.door) return r.finish.door
  const e = r.surfaces.filter((x) => /floor/i.test(x.name) && !/shower/i.test(x.name)).map((x) => x.edge || '').join(' ')
  return /flush/i.test(e) ? 'flush' : /saddle|threshold/i.test(e) ? 'saddle' : undefined
}
/** the shower curb: what's set — or tiled, when the scope has a curb with its tile on it */
export function curbOf(r: Room): RoomFinish['curb'] {
  if (r.finish?.curb) return r.finish.curb
  return r.surfaces.some((x) => /curb/i.test(x.name) && x.tile) ? 'tiled' : undefined
}

/** the room's finish in plain words, each its own — "Floor finished at ¾″", "Saddle at the door", "Door jambs extended",
 *  "Shower curb: custom stone, we measure it". What isn't said isn't shown, but the floor's height: ¾″ unless it says */
export function finishWords(r: Room): string[] {
  const f = r.finish || {}
  const out: string[] = []
  const door = doorOf(r), curb = curbOf(r)
  if (floorTiled(r)) {
    out.push(`Floor finished at ${f.height || STD_HEIGHT}`)
    if (door) out.push(door === 'saddle' ? 'Saddle at the door' : 'Flush with the wood at the door')
    if (f.jambs) out.push(`Door jambs ${f.jambs}`)
  }
  if (hasShower(r) && curb) out.push(curb === 'stone' ? `Shower curb: custom stone${f.curbSize ? `, ${f.curbSize}` : ', we measure it'}` : `Shower curb: ${curb === 'saddle' ? 'standard saddle' : 'tiled'}`)
  return out
}
/** what's still to be said about it — "saddle or flush", "the door jambs", "the shower curb" */
export function finishLeft(r: Room): string[] {
  const f = r.finish || {}
  return [floorTiled(r) && !doorOf(r) ? 'saddle or flush' : '', floorTiled(r) && !f.jambs ? 'the door jambs' : '', hasShower(r) && !curbOf(r) ? 'the shower curb' : ''].filter(Boolean)
}

/** inside a save: a custom stone curb to measure goes on the site manager's list — closed once its measurements are in,
 *  gone if it isn't a custom stone any more. Says whether one was just made */
export function curbTodo(st: Store, jobId: string, roomName: string, f: RoomFinish, site: PersonKey): boolean {
  const kind = `curb:${roomName}`
  const open = st.tasks.filter((t) => t.jobId === jobId && t.action?.kind === kind && t.state !== 'done')
  if (f.curb === 'stone' && !f.curbSize) {
    if (open.length) return false
    newTask(st, {
      jobId, title: `Measure the ${roomName} shower curb for its stone`, type: 'Field', owner: site, for: ['site'], state: 'now', due: 'This week', tone: 'info', where: roomName,
      detail: 'The shower curb is a custom stone. Measure it on site, its length and its width, and put the measurements in. They go to whoever cuts the stone.',
      action: { label: 'Put in the measurements', kind },
      log: [{ date: NOW, who: meOf(st.role), text: 'Created. The curb is a custom stone' }],
    })
    return true
  }
  if (open.length && f.curb === 'stone' && f.curbSize) closeTasks(st, open.map((t) => t.id), `Measured · ${f.curbSize}`)
  /* not a custom stone any more: nothing to measure */
  else if (open.length && f.curb !== 'stone') st.tasks = st.tasks.filter((t) => !open.includes(t))
  return false
}

/** save how a room finishes. A custom stone curb: measuring it is on the site manager's list — closed once its
 *  measurements are in, gone if it isn't a custom stone any more */
export function setRoomFinish(jobId: string, roomName: string, patch: Partial<RoomFinish>) {
  const s = useStore.getState()
  const job = s.jobs[jobId]
  const r0 = s.rooms[jobId]?.find((x) => x.name === roomName)
  if (!job || !r0) return
  const before = r0.finish || {}
  const next: RoomFinish = { ...before, ...patch }
  ;(Object.keys(next) as (keyof RoomFinish)[]).forEach((k) => { if (!next[k]) delete next[k] })
  if (next.curb !== 'stone') delete next.curbSize
  if (JSON.stringify(next) === JSON.stringify(before)) { s.close(); return }
  const kind = `curb:${roomName}`
  const site = siteOf(s, job)
  const newStone = next.curb === 'stone' && !next.curbSize && !s.tasks.some((t) => t.jobId === jobId && t.action?.kind === kind && t.state !== 'done')
  s.commit((st) => {
    const r = st.rooms[jobId]?.find((x) => x.name === roomName)
    if (!r) return
    if (Object.keys(next).length) r.finish = next
    else delete r.finish
    curbTodo(st, jobId, roomName, next, site)
    addHist(st, jobId, { who: meOf(st.role), kind: 'setup', title: `${roomName} · how it finishes`, detail: finishWords(r).join(' · ') })
  }, `${roomName} saved`, newStone
    ? { sub: `Measuring the curb for its stone is on ${site === meOf(s.role) ? 'your' : `${PEOPLE[site]?.short || 'the site manager'}’s`} list.`, to: site !== meOf(s.role) ? [{ who: site, what: `Measure the ${roomName} curb` }] : undefined, close: true }
    : { close: true })
}

/** (Dec 16, Jacob: "how it finishes… a little messy… sections for each thing") how a room finishes, each in its own
 *  place: the floor's height, at the door, the door jambs, the shower curb — what isn't said yet, "To decide" */
export function finishFacts(r: Room): { k: string; label: string; text: string; todo?: boolean }[] {
  const f = r.finish || {}
  const door = doorOf(r), curb = curbOf(r)
  const out: { k: string; label: string; text: string; todo?: boolean }[] = []
  if (floorTiled(r)) {
    out.push({ k: 'height', label: 'Floor height', text: f.height || STD_HEIGHT })
    out.push(door ? { k: 'door', label: 'At the door', text: door === 'saddle' ? 'Saddle' : 'Flush with the wood' } : { k: 'door', label: 'At the door', text: 'To decide', todo: true })
    out.push(f.jambs ? { k: 'jambs', label: 'Door jambs', text: f.jambs === 'extended' ? 'Extended' : 'Standard' } : { k: 'jambs', label: 'Door jambs', text: 'To decide', todo: true })
  }
  if (hasShower(r)) out.push(curb ? { k: 'curb', label: 'Shower curb', text: curb === 'stone' ? `Custom stone${f.curbSize ? `, ${f.curbSize}` : ', to measure'}` : curb === 'saddle' ? 'Standard saddle' : 'Tiled' } : { k: 'curb', label: 'Shower curb', text: 'To decide', todo: true })
  return out
}
/** the room's finish, right under its name when it's open: each thing in its own place (a computer: across, lined up
 *  with its walls and floors; a phone: two to a row) — tap it to change it. What isn't said yet only shows to whoever
 *  can say it */
export function RoomFacts({ jobId, room, canEdit }: { jobId: string; room: Room; canEdit: boolean }) {
  const s = useStore()
  if (!asksFinish(room)) return null
  const facts = finishFacts(room).filter((f) => !f.todo || canEdit)
  if (!facts.length) return null
  const cells = facts.map((f) => (
    <span key={f.k} className="min-w-0" data-room-fact={f.k}>
      <span className="block text-[0.75rem] leading-snug text-muted">{f.label}</span>
      <span className={cn('block break-words text-[0.875rem] leading-snug', f.todo ? 'text-faint' : 'text-ink')} {...(f.todo ? { 'data-room-finish-left': f.k, title: 'To decide' } : {})}>{f.todo ? '—' : f.text}</span>
    </span>
  ))
  const cls = 'grid w-full min-w-0 grid-cols-2 gap-x-4 gap-y-2 border-t border-line-2 px-5 py-2.5 text-left first:border-t-0 max-sm:px-3 sm:grid-cols-4 lg:pl-[4.75rem] lg:pr-[4.25rem]'
  return canEdit
    ? <button type="button" onClick={() => s.open({ t: 'roomfinish', jobId, room: room.name })} className={cn(cls, 'transition row-hover')} data-room-finish={room.name} aria-label={`How ${room.name} finishes`}><span className="contents" data-room-finish-words>{cells}</span></button>
    : <div className={cls} data-room-finish={room.name}><span className="contents" data-room-finish-words>{cells}</span></div>
}

/** the room's finish, one line under its walls and floors — tap it to change it */
export function RoomFinishLine({ jobId, room, canEdit }: { jobId: string; room: Room; canEdit: boolean }) {
  const s = useStore()
  if (!asksFinish(room)) return null
  const words = finishWords(room)
  const left = canEdit ? finishLeft(room) : []
  if (!words.length && !left.length) return null
  return (
    <button type="button" onClick={() => s.open({ t: 'roomfinish', jobId, room: room.name })} className="flex w-full min-w-0 items-start gap-x-3 border-t border-line-2 py-3 pl-4 pr-3 text-left transition row-hover max-sm:pl-3" data-room-finish={room.name}>
      {/* the same place as a wall or floor's picture, so the words line up with theirs */}
      <span className="w-11 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[0.9375rem] font-semibold leading-snug text-ink">How it finishes</span>
        <span className="block break-words text-[0.875rem] leading-snug text-ink-2" data-room-finish-words>
          {words.length ? words.join(' · ') : <span className="text-muted">Nothing said yet</span>}
          {/* (Dec 24, Jacob: "too much wording") what's left to decide: a small amber dot, its words when pointed at */}
          {left.length > 0 && <span className="ml-2 inline-block h-1.5 w-1.5 rounded-full bg-warn-500 align-middle" title={`To decide: ${left.join(', ')}`} aria-label={`To decide: ${left.join(', ')}`} data-room-finish-left={left.join(',')} />}
        </span>
      </span>
    </button>
  )
}

function Chips<K extends string>({ list, value, onPick, label, disabled }: { list: { key: K; label: string }[]; value?: K; onPick: (k?: K) => void; label: string; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {list.map((o) => {
        const on = value === o.key
        return <button key={o.key} type="button" role="radio" aria-checked={on} disabled={disabled} onClick={() => onPick(on ? undefined : o.key)} data-finish-pick={`${label}:${o.key}`} className={cn('inline-flex min-h-9 items-center rounded-full border px-4 text-[0.84375rem] font-medium transition disabled:opacity-60', on ? 'border-brand-500 bg-brand-50 font-semibold text-brand-700' : 'border-line bg-white text-ink-2 enabled:hover:border-[#c9c1b4]')}>{o.label}</button>
      })}
    </div>
  )
}
function Row({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.25rem_minmax(0,1fr)] items-start gap-x-5 gap-y-1.5 border-t border-line-2 py-3.5 first:border-t-0 first:pt-1 max-sm:grid-cols-1">
      <div className="pt-2 text-[0.84375rem] font-semibold text-ink-2 max-sm:pt-0">{label}</div>
      <div className="min-w-0">{children}{hint && <div className="mt-1.5 text-[0.78125rem] text-muted">{hint}</div>}</div>
    </div>
  )
}

/** how a room finishes — the floor's height, the door, the jambs, the shower curb: taps, then Save */
export function RoomFinishModal({ jobId, room: roomName, level }: { jobId: string; room: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const room = s.rooms[jobId]?.find((x) => x.name === roomName)
  const f0 = room?.finish || {}
  const [height, setHeight] = React.useState(f0.height || '')
  const [door, setDoor] = React.useState<Door | undefined>(() => (room ? doorOf(room) : undefined))
  const [jambs, setJambs] = React.useState<Jambs | undefined>(f0.jambs)
  const [curb, setCurb] = React.useState<Curb | undefined>(() => (room ? curbOf(room) : undefined))
  const [size, setSize] = React.useState(f0.curbSize || '')
  if (!job || !room) return null
  const lock = scopeLock(s, jobId)
  /* the site manager measures the curb — he puts its measurements in, even where the scope is locked for him */
  const canMeasure = lock.canEdit || ['owner', 'pm', 'site'].includes(s.role)
  const site = siteOf(s, job)
  const heights = height && !FLOOR_HEIGHTS.includes(height) ? [...FLOOR_HEIGHTS, height] : FLOOR_HEIGHTS
  const save = () => setRoomFinish(jobId, roomName, { height: height || undefined, door, jambs, curb, curbSize: curb === 'stone' ? size.trim() || undefined : undefined })
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={roomName}
      sub="How it finishes"
      footer={
        <>
          <div className="ml-auto" aria-hidden />
          <Button variant="ghost" onClick={s.close}>Cancel</Button>
          <Button variant="primary" onClick={save} disabled={!canMeasure} data-finish-save>Save</Button>
        </>
      }
    >
      <div data-finish-form={roomName}>
        {floorTiled(room) && (
          <>
            <Row label="Floor finished at">
              <Chips label="height" list={heights.map((h) => ({ key: h, label: h === STD_HEIGHT ? `${h} · standard` : h }))} value={height || STD_HEIGHT} onPick={(k) => setHeight(k || STD_HEIGHT)} disabled={!lock.canEdit} />
            </Row>
            <Row label="At the door">
              <Chips label="door" list={DOORS} value={door} onPick={(k) => setDoor(k as Door | undefined)} disabled={!lock.canEdit} />
            </Row>
            <Row label="Door jambs">
              <Chips label="jambs" list={JAMBS} value={jambs} onPick={(k) => setJambs(k as Jambs | undefined)} disabled={!lock.canEdit} />
            </Row>
          </>
        )}
        {hasShower(room) && (
          <Row label="Shower curb" hint={curb === 'stone' && !size.trim() ? `Measuring it is on ${site === meOf(s.role) ? 'your' : `${PEOPLE[site]?.short || 'the site manager'}’s`} list until its measurements are in` : undefined}>
            <Chips label="curb" list={CURBS} value={curb} onPick={(k) => setCurb(k as Curb | undefined)} disabled={!lock.canEdit} />
            {curb === 'stone' && (
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <TextInput aria-label="The curb’s measurements" value={size} onChange={(e) => setSize(e.target.value)} placeholder="Its measurements · e.g. 36 × 4½″" className="h-10 w-[16rem] max-sm:w-full" disabled={!canMeasure} data-finish-curb-size />
              </div>
            )}
          </Row>
        )}
      </div>
    </Modal>
  )
}
