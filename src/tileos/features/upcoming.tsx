/* Game plan — Cobblestone's upcoming-job sheet, inside the software. Same columns as the sheet, but the
 * checklist fills itself from what really happened: pick the installer and his PO is drafted, approve it and it
 * goes out, he accepts and "Installer confirmed" turns Yes. Tile selection, materials and the deposit come from
 * the project, the POs and billing. Click any cell to do that step. Start moves the project down to In progress. */
import { draftWords } from './postand'
import * as React from 'react'
import { type Store } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, CREWS, fmtMoney, type Job, type PersonKey } from '@/tileos/data/model'
import type { Prep } from '@/tileos/data/upcoming'
import { materialStatus } from './takeoff'
import { TODAY } from '@/tileos/lib/today'

const UPCOMING = ['awarded', 'setup', 'verification', 'ready', 'scheduled']

/* ---------------- who's free, from the schedule ---------------- */
const nextWorkday = (iso: string) => {
  const d = new Date(iso + 'T12:00:00')
  do d.setDate(d.getDate() + 1)
  while (d.getDay() === 0 || d.getDay() === 6)
  return d.toISOString().slice(0, 10)
}
export function crewFree(s: Store) {
  return CREWS.map((crew) => {
    const last = s.bookings.filter((b) => b.crew === crew).map((b) => b.end).sort().pop()
    return { crew, iso: !last || last < TODAY ? TODAY : nextWorkday(last) }
  }).sort((a, b) => a.iso.localeCompare(b.iso))
}

/* ---------------- the checklist before the crew starts, read from the system ----------------
 * Tile picked → tile on site → our materials → installer PO → deposit. Each step shows a short
 * status under its circle, and clicking it always takes you to the place where that step gets done. */
type CellState = 'yes' | 'no' | 'wait' | 'part' | 'na' | 'bad'
export interface Cell { state: CellState; label: string; hint: string; run?: () => void; disabled?: string }
export type CellKey = 'picked' | 'onsite' | 'material' | 'po' | 'deposit'
export const CELLS: { key: CellKey; head: [string, string]; full: string; w: number; short: string }[] = [
  { key: 'picked', head: ['Tile', 'picked'], full: 'Tile picked for every surface', w: 76, short: 'Tile picked' },
  { key: 'onsite', head: ['Tile', 'on site'], full: 'Finish tile delivered to site', w: 76, short: 'Tile on site' },
  { key: 'material', head: ['Our', 'materials'], full: 'Our materials and metal edges', w: 76, short: 'Our materials' },
  { key: 'po', head: ['Installer', 'PO'], full: 'Installer PO sent and accepted', w: 76, short: 'Installer PO' },
  { key: 'deposit', head: ['Deposit', 'paid'], full: 'Deposit paid', w: 76, short: 'Deposit paid' },
]
export function installerOf(s: Store, j: Job): PersonKey | undefined {
  const p = s.prep[j.id]?.installer
  if (p && p !== 'tbd') return p
  return (s.bookings.find((b) => b.jobId === j.id)?.crew as PersonKey) || undefined
}
export function planCells(s: Store, j: Job): Record<CellKey, Cell> {
  const crew = installerOf(s, j)
  const ipo = [...s.ipos].reverse().find((p) => p.jobId === j.id && !p.extra)
  const openIPO = () => ipo && s.open({ t: 'ipo', id: ipo.id })
  const book = () => s.open({ t: 'book', jobId: j.id, crew })
  /* tile picked: every surface has its tile */
  const surfaces = (s.rooms[j.id] || []).flatMap((r) => r.surfaces)
  const picked = surfaces.filter((x) => x.tile).length
  const openScope = () => s.open({ t: 'job', id: j.id, tab: 'scope' })
  const tilesPicked: Cell = !surfaces.length
    ? { state: 'no', label: 'No rooms', hint: 'Build the rooms and surfaces first', run: openScope }
    : picked < surfaces.length
      ? { state: 'part', label: `${picked} of ${surfaces.length}`, hint: `${surfaces.length - picked} surfaces still need a tile`, run: openScope }
      : { state: 'yes', label: 'All picked', hint: 'Every surface has its tile', run: openScope }
  /* tile on site: from the tile checks (ordered vs our takeoff vs delivered), else what the office marked */
  const checks = s.checks.filter((c) => c.jobId === j.id)
  const short = checks.find((c) => c.ordered < Math.ceil(c.measured * (1 + c.wastePct / 100)) && !c.note)
  const openOrders = () => s.open({ t: 'job', id: j.id, tab: 'orders' })
  const got = checks.reduce((n, c) => n + Math.min(1, c.received / Math.max(1, c.ordered)), 0)
  const onsite: Cell = short
    ? { state: 'bad', label: `${Math.ceil(short.measured * (1 + short.wastePct / 100)) - short.ordered} ${short.unit} short`, hint: `${short.tag}: the store’s order doesn’t cover the walls and floors`, run: () => s.open({ t: 'qty', jobId: j.id, tag: short.tag }) }
    : checks.length
      ? got >= checks.length
        ? { state: 'yes', label: 'On site', hint: 'All finish tile delivered', run: openOrders }
        : checks.some((c) => c.received > 0)
          ? { state: 'part', label: 'Part here', hint: checks.filter((c) => c.received < c.ordered).map((c) => `${c.tag} ${c.received} of ${c.ordered} ${c.unit}`).join(' · '), run: openOrders }
          : { state: 'wait', label: checks[0].eta ? `Due ${checks[0].eta}` : 'Ordered', hint: 'Ordered by the GC, not delivered yet', run: openOrders }
      : s.prep[j.id]?.tile === 'yes'
        ? { state: 'yes', label: 'On site', hint: 'Finish tile delivered', run: openOrders }
        : s.prep[j.id]?.tile === 'part'
          ? { state: 'part', label: 'Part here', hint: 'Some of the tile is on site', run: openOrders }
          : { state: 'no', label: 'Not yet', hint: 'Finish tile not delivered yet', run: openOrders }
  /* our materials — worked out from the scope, against what's ordered and on site */
  const ms = materialStatus(s, j.id)
  const material: Cell = { state: ms.state, label: ms.label, hint: ms.hint, run: ms.go === 'order' ? () => s.open({ t: 'newpo', jobId: j.id, fromTakeoff: true }) : ms.go === 'scope' ? openScope : openOrders }
  /* the installer's PO */
  const po: Cell = !ipo
    ? { state: 'no', label: crew ? 'Not sent' : 'No installer', hint: crew ? `Send ${PEOPLE[crew].name} his PO` : 'Pick the installer and send him the PO', run: book }
    : ipo.status === 'Draft'
      ? { state: 'part', label: 'Draft', hint: `${ipo.id}: ${draftWords(ipo)}`, run: openIPO }
      : ipo.status === 'Sent'
        ? { state: 'wait', label: 'Sent', hint: `${ipo.id} sent ${ipo.date} · waiting for ${PEOPLE[ipo.crew].name} to accept`, run: openIPO }
        : ipo.status === 'Rejected'
          ? { state: 'bad', label: 'Declined', hint: `${PEOPLE[ipo.crew].name} turned it down${ipo.reason ? ' · ' + ipo.reason.toLowerCase() : ''}`, run: book }
          : { state: 'yes', label: 'Accepted', hint: `${PEOPLE[ipo.crew].name} accepted ${ipo.id} on ${ipo.date}`, run: openIPO }
  /* the deposit */
  const dep = s.money.find((m) => m.jobId === j.id && m.kind === 'deposit')
  const openDep = () => dep && s.open({ t: 'money', id: dep.id })
  const deposit: Cell = !dep
    ? { state: 'na', label: 'None', hint: 'No deposit on this project' }
    : dep.state === 'paid'
      ? { state: 'yes', label: 'Paid', hint: `${fmtMoney(dep.amount || 0)} · ${dep.date || 'received'}`, run: openDep }
      : dep.paid
        ? { state: 'part', label: 'Part paid', hint: `${fmtMoney(dep.paid)} received, ${fmtMoney((dep.amount || 0) - dep.paid)} still open`, run: openDep }
        : dep.step >= 1
          ? { state: 'wait', label: `Invoiced`, hint: `Invoice ${dep.ref || ''} sent. Waiting for payment`, run: openDep }
          : { state: 'no', label: 'To invoice', hint: 'Send the deposit invoice', run: openDep }
  return { picked: tilesPicked, onsite, material, po, deposit }
}

export type Row = { j: Job; p: Prep; group: 'coming' | 'progress'; pending?: string }
export function rowsOf(s: Store): Row[] {
  /* won, not started: from the client's yes until the crew starts. Started projects live in Projects. */
  const won = Object.values(s.jobs).filter((j) => j.kind !== 'repair' && UPCOMING.includes(j.stage))
  const rows: Row[] = won.map((j) => ({ j, p: s.prep[j.id] || {}, group: 'coming' }))
  const rank = (r: Row) => (r.p.targetISO ? 0 : 1)
  return rows.sort((a, b) => rank(a) - rank(b) || (a.p.targetISO || '').localeCompare(b.p.targetISO || '') || a.j.name.localeCompare(b.j.name))
}

/** text you click and type right in the row; Enter saves, Esc cancels */
export function EditText({ value, placeholder, onSave, strong, display, disabled, icon, inline, grow, faintEmpty }: { value: string; placeholder: string; onSave: (v: string) => void; strong?: boolean; display?: React.ReactNode; disabled?: boolean; icon?: React.ReactNode; muted?: boolean; clamp?: 1 | 2; inline?: boolean; grow?: boolean; faintEmpty?: boolean }) {
  const [editing, setEditing] = React.useState(false)
  const [v, setV] = React.useState(value)
  const done = () => {
    setEditing(false)
    if (v.trim() !== value.trim()) onSave(v.trim())
  }
  if (!editing)
    return (
      <button
        disabled={disabled}
        onClick={(e) => { e.stopPropagation(); setV(value); setEditing(true) }}
        title={disabled ? undefined : value ? `${value}\n\nClick to edit` : 'Click to add'}
        className={cn(
          'flex min-w-0 items-center gap-1.5 rounded-md px-1.5 py-[0.1875rem] text-left text-[0.8125rem] leading-[1.125rem] transition enabled:hover:bg-wash-2 disabled:cursor-default [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0',
          inline ? (grow ? 'min-w-[5rem] flex-1 text-muted' : 'max-w-[62%] shrink-0') : '-ml-1.5 w-[calc(100%+0.375rem)]',
          strong && value ? 'text-[0.84375rem] font-semibold text-ink-2' : 'text-muted', !value && 'text-faint', (grow || faintEmpty) && !value && 'opacity-0 group-hover/row:opacity-100 focus:opacity-100',
        )}
      >
        {icon && <span className="inline-flex text-faint">{icon}</span>}
        {display ?? <span className={cn(strong ? 'line-clamp-2' : 'truncate')}>{value || placeholder}</span>}
      </button>
    )
  return (
    <textarea
      autoFocus
      rows={1}
      value={v}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setV(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); (e.target as HTMLTextAreaElement).blur() }
        if (e.key === 'Escape') { setV(value); setEditing(false) }
      }}
      className="mt-0.5 block w-full resize-none rounded-md border border-brand-300 bg-white px-1.5 py-0.5 text-[0.78125rem] leading-[1.125rem] text-ink outline-none ring-[0.1875rem] ring-brand-50"
    />
  )
}
