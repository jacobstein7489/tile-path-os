/* One frame for everything you add from + New — the same as "Site issue or question":
 *   on top, the kind's icon in its color, the project (or "New") and what it is;
 *   then the questions as rows — the question on the left, the answer on the right (stacked on a phone), each answer a
 *   box you type in or a dropdown; the project is typed, never a wall of every project;
 *   at the bottom, a photo button where it fits, and the one button that saves it. */
import * as React from 'react'
import * as PO from '@radix-ui/react-popover'
import { flushSync } from 'react-dom'
import { Building2, Camera, Check, ChevronDown, ChevronRight, Play, Search, UserPlus, X } from 'lucide-react'
import { useFileUrl } from '@/tileos/lib/dropfiles'
import { mediaWords } from '@/tileos/lib/files'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, WIN_TITLE } from '@/tileos/components/ui/core'
import { SearchSelect } from '@/tileos/components/ui/select'
import { cn } from '@/tileos/lib/utils'
import { TILE_CHIP, TILE_CHIP_TAP } from '@/tileos/components/ui/chip'
import { useSmall } from '@/tileos/lib/phone'
import { PEOPLE, STAGE_LABEL, type Job, type PersonKey } from '@/tileos/data/model'
import { addDays, dayShort, dow, TODAY, labelFromIso } from '@/tileos/lib/today'
import { KIND, PART_TINT } from './newpicker'
import { insidePeople } from './steps-ui'
import { CUSTOMERS } from '@/tileos/data/jobs'
import { isOff } from './active'
import { scrollHere, Modal } from '@/tileos/components/ui/overlay'

/** the top of the form: what it is, and the project it's for under it — (Dec 25, Jacob: "too many colors") the same as
 *  every window's top: no colored icon, no small word over the name */
export function FormHead({ k, kicker, title, right }: { k: string; kicker?: React.ReactNode; title?: React.ReactNode; right?: React.ReactNode }) {
  const kind = KIND[k]
  const name = title ?? kind?.l
  return (
    /* (Nov 27) on a phone the close button sits on this line too (the same as every window), not on a row of its own */
    <div className="px-6 pb-1 pt-5 pr-16 max-sm:px-4 max-sm:pr-16 max-sm:pt-3.5 [[data-stacked]_&]:pt-1.5 [[data-stacked]_&]:!pr-6 max-sm:[[data-stacked]_&]:!pr-4" data-form-head={k}>
      <div className="flex items-center gap-3">
        <div className="min-w-0">
          {/* (Dec 25) the same size as every window's name */}
          <h2 className={cn(WIN_TITLE, 'break-words')}>{typeof name === 'string' ? name.charAt(0).toUpperCase() + name.slice(1) : name}</h2>
          {kicker && <div className="mt-0.5 break-words text-[0.875rem] text-muted" data-form-for>{kicker}</div>}
        </div>
        {right && <span className="ml-auto shrink-0">{right}</span>}
      </div>
    </div>
  )
}

/** (Nov 27) every answer on every form is the same box: the same height, edge, corners and letters — 40px on a
 *  computer, 48px on a phone. A picked person or project sits in it the same way everywhere */
export const FIELD_BOX = 'flex h-10 w-full min-w-0 items-center gap-2.5 rounded-[0.625rem] border border-line bg-white px-3 text-left text-[0.875rem] text-ink transition hover:border-[#cdc7bc] focus-visible:border-brand-300 focus-visible:outline-none max-sm:h-12 max-sm:rounded-xl max-sm:px-3.5 max-sm:text-[1rem] [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-faint max-sm:[&>svg]:h-5 max-sm:[&>svg]:w-5'

/** (Nov 28) the rest of a form is filled in for you (who does it, when): one quiet line of small parts under the
 *  answers, each one tap to change — never another row of questions */
export const PILL = cn(TILE_CHIP, TILE_CHIP_TAP)
export function FormDetails({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-2 pt-1', className)} data-form-details>{children}</div>
}

/** a window whose top is a form's head: its close button on the head's line on a phone */
;(FormHead as unknown as { inlineClose: boolean }).inlineClose = true

/** one question of the form: the question over its answer — no lines between them, the same on a computer and a phone */
export function FormRow({ label, children, hint, className }: { label: string; children: React.ReactNode; hint?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('py-2.5 first:pt-0 max-sm:py-2', className)} data-form-row>
      <div className="mb-1.5 text-[0.84375rem] font-semibold text-ink-2 max-sm:text-[0.875rem]">{label}</div>
      <div className="min-w-0">
        {children}
        {hint && <div className="mt-1.5 text-[0.78125rem] text-muted">{hint}</div>}
      </div>
    </div>
  )
}

const ORDER = ['installation', 'punch', 'ready', 'scheduled', 'verification', 'setup', 'awarded', 'closeout', 'request', 'estimating', 'proposal', 'followup', 'complete']
/** the projects worth picking — the ones on the go first */
export function projectsFor(s: Pick<Store, 'jobs'>, keep?: (j: Job) => boolean) {
  return Object.values(s.jobs).filter((j) => j.stage !== 'complete' && (!keep || keep(j))).sort((a, b) => ORDER.indexOf(a.stage) - ORDER.indexOf(b.stage) || a.name.localeCompare(b.name))
}

/** the project, typed: start typing a name, an address or a client and pick it — no list of every project; the few on
 *  the go show only when you click into it. On a phone (picks): one box, like any other — tap it and one small window
 *  lists the projects on the go (yours first, nothing typed, no keyboard); tap one and the window closes by itself */
export function ProjectField({ value, onChange, keep, placeholder = 'Type the project', autoFocus, invalid, picks = true, company, none }: {
  value: string
  onChange: (id: string) => void
  keep?: (j: Job) => boolean
  placeholder?: string
  autoFocus?: boolean
  invalid?: boolean
  /** on a phone, one box that opens the list in its own small window — off where the project is only if you like */
  picks?: boolean
  /** (Nov 27) "No project. For the company" is one of the picks (a to-do, a meeting) — picked on purpose, never left out */
  company?: boolean
  /** the company is what's picked */
  none?: boolean
}) {
  const s = useStore()
  const [q, setQ] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const [hi, setHi] = React.useState(0)
  const small = useSmall()
  const input = React.useRef<HTMLInputElement>(null)
  const cur = value ? s.jobs[value] : undefined
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const all = projectsFor(s, keep)
  /* nothing typed yet: the few on the go; typed: whatever matches */
  const shown = (words.length ? all.filter((j) => words.every((w) => `${j.name} ${j.address} ${j.client}`.toLowerCase().includes(w))) : all).slice(0, words.length ? 8 : 5)
  /* the company: the last pick on the list, while nothing is typed */
  const withCompany = !!company && !words.length
  React.useEffect(() => setHi(0), [q])
  const pick = (id: string) => { onChange(id); setQ(''); setOpen(false) }
  const tap = small && picks
  const [sheet, setSheet] = React.useState(false)
  const picked = cur ? (
    <span className="min-w-0 flex-1 truncate"><b className="font-semibold text-ink">{cur.name}</b><span className="ml-2 text-[0.78125rem] text-muted max-sm:text-[0.8125rem]">{cur.client}</span></span>
  ) : none ? <span className="min-w-0 flex-1 truncate text-ink">No project. For the company</span> : null
  if (tap) {
    const me = meOf(s.role)
    const mine = (j: Job) => j.site === me || j.pm === me || j.crew === me || j.estimator === me
    return (
      <>
        <button type="button" onClick={() => setSheet(true)} data-project-open data-project-field={cur?.id || (none ? 'company' : undefined)}
          className={cn(FIELD_BOX, 'active:bg-wash', invalid && '!border-bad-300')}>
          <Building2 />
          {picked || <span className="min-w-0 flex-1 truncate text-faint">Pick the project</span>}
          <ChevronDown />
        </button>
        {sheet && <ProjectSheet list={[...all.filter(mine), ...all.filter((j) => !mine(j))]} value={value} company={company} onPick={(id) => { setSheet(false); onChange(id) }} onClose={() => setSheet(false)} />}
      </>
    )
  }
  if (picked && !open) {
    return (
      <div className={cn(FIELD_BOX, 'pr-1.5 hover:border-line max-sm:pr-1.5', invalid && '!border-bad-300')} data-project-field={cur?.id || 'company'}>
        <Building2 />
        {picked}
        <button type="button" onClick={() => { setOpen(true); setTimeout(() => input.current?.focus(), 10) }} className="shrink-0 rounded-md px-2 py-1 text-[0.8125rem] font-semibold text-brand-700 hover:bg-brand-50 max-sm:text-[0.9375rem]" data-project-change>Change</button>
      </div>
    )
  }
  return (
    <PO.Root open={open && (shown.length > 0 || words.length > 0 || withCompany)} onOpenChange={(o) => { if (!o) setOpen(false) }}>
      <PO.Anchor asChild>
        <label className={cn(FIELD_BOX, 'focus-within:border-brand-300 focus-within:ring-[0.1875rem] focus-within:ring-brand-50', invalid && '!border-bad-300')}>
          <Search />
          <input
            ref={input}
            aria-label="Project"
            autoFocus={autoFocus}
            value={q}
            onClick={() => setOpen(true)}
            onChange={(e) => { setQ(e.target.value); setOpen(true) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) { setOpen(true); return } setHi((h) => Math.min(shown.length - (withCompany ? 0 : 1), h + 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)) }
              if (e.key === 'Enter' && shown[hi]) { e.preventDefault(); pick(shown[hi].id) }
              else if (e.key === 'Enter' && withCompany && hi === shown.length) { e.preventDefault(); pick('') }
              if (e.key === 'Escape' && (cur || none)) { e.preventDefault(); setOpen(false); setQ('') }
            }}
            placeholder={placeholder}
            className="h-full min-w-0 flex-1 bg-transparent text-[0.875rem] text-ink placeholder:text-faint focus:outline-none max-sm:text-[1rem]"
          />
          {(cur || none) && <button type="button" aria-label="Keep the project" onClick={() => { setOpen(false); setQ('') }} className="text-faint hover:text-ink"><X className="h-4 w-4" /></button>}
        </label>
      </PO.Anchor>
      <PO.Portal>
        <PO.Content {...scrollHere} align="start" sideOffset={6} collisionPadding={12} onOpenAutoFocus={(e) => e.preventDefault()} onInteractOutside={(e) => { if (input.current?.contains(e.target as Node)) e.preventDefault() }}
          className="z-[320] w-[var(--radix-popover-trigger-width)] min-w-[18rem] overflow-hidden rounded-[0.75rem] border border-line bg-white p-1 shadow-pop outline-none animate-pop-in" role="listbox" aria-label="Projects">
          {!words.length && <div className="px-2.5 pb-1 pt-1.5 text-[0.8125rem] font-semibold text-muted">On the go, or type to find another</div>}
          {shown.map((j, i) => (
            <button key={j.id} type="button" role="option" aria-selected={j.id === value} onMouseEnter={() => setHi(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(j.id)} className={cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left', i === hi ? 'bg-wash-2' : '')}>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.875rem] font-semibold text-ink">{j.name}</span>
                <span className="block truncate text-[0.75rem] text-muted">{[j.client, j.address, STAGE_LABEL[j.stage]].filter(Boolean).join(' · ')}</span>
              </span>
              {j.id === value && <Check className="h-4 w-4 shrink-0 text-brand-600" strokeWidth={2.5} />}
            </button>
          ))}
          {words.length > 0 && !shown.length && <div className="px-3 py-5 text-center text-[0.84375rem] text-muted">No project like “{q}”.</div>}
          {/* the company, picked on purpose */}
          {withCompany && (
            <button type="button" role="option" aria-selected={!!none} onMouseEnter={() => setHi(shown.length)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick('')} data-project-pick="" className={cn('mt-1 flex w-full items-center gap-2.5 rounded-md border-t border-line-2 px-2.5 py-2 text-left', hi === shown.length ? 'bg-wash-2' : '')}>
              <span className="min-w-0 flex-1 truncate text-[0.875rem] text-ink-2">No project. For the company</span>
              {none && <Check className="h-4 w-4 shrink-0 text-brand-600" strokeWidth={2.5} />}
            </button>
          )}
        </PO.Content>
      </PO.Portal>
    </PO.Root>
  )
}

/** a phone: the projects on the go in one small window — a list, yours first; a box on top finds one by name, address
 *  or client (it takes the keyboard only when you tap it). Tap a project: it's picked and the window closes. */
/** a small pick, as a chip — the project, who, when on a new task: one tap opens its list */
export const PICK_CHIP = cn(TILE_CHIP, TILE_CHIP_TAP)

/** the project as one chip: tap it, pick one — on a computer a list you can type into, on a phone its own small window
 *  (yours first, no keyboard). "No project" is a company task */
export function ProjectChip({ value, onChange, keep, placeholder = 'Project', warn, box, row }: { value: string; onChange: (id: string) => void; keep?: (j: Job) => boolean; placeholder?: string; /** it needs one — asked, in the app's one blue */ warn?: boolean; /** a line of a list (its classes): the words and the small arrow */ row?: string; /** (Nov 27) a form's box, the same as every other answer — not a small chip */ box?: boolean }) {
  const s = useStore()
  const small = useSmall()
  const [sheet, setSheet] = React.useState(false)
  const cur = value ? s.jobs[value] : undefined
  const me = meOf(s.role)
  const all = projectsFor(s, keep)
  const mine = (j: Job) => j.site === me || j.pm === me || j.crew === me || j.estimator === me
  const list = [...all.filter(mine), ...all.filter((j) => !mine(j))]
  if (cur && !list.includes(cur)) list.unshift(cur)
  const chip = (onClick?: () => void) => row ? (
    <button type="button" onClick={onClick} className={row} data-project-chip={cur?.id || ''}><span className="min-w-0 flex-1 break-words">{cur ? cur.name : placeholder}</span><ChevronDown className="h-4 w-4 shrink-0 text-faint" /></button>
  ) : box ? (
    <button type="button" onClick={onClick} aria-label="Project" className={FIELD_BOX} data-project-chip={cur?.id || ''} data-project-ask={!cur && warn ? '' : undefined}>
      <Building2 />
      {cur ? <span className="min-w-0 flex-1 truncate"><b className="font-semibold text-ink">{cur.name}</b><span className="ml-2 text-[0.78125rem] text-muted max-sm:text-[0.8125rem]">{cur.client}</span></span>
        : <span className={cn('min-w-0 flex-1 truncate', warn ? 'text-faint' : 'text-ink')}>{placeholder}</span>}
      <ChevronDown />
    </button>
  ) : (
    <button type="button" onClick={onClick} aria-label="Project" className={cn(PICK_CHIP, cur && 'text-ink', !cur && warn && '!border-brand-300 !bg-brand-50 !text-brand-700')} data-project-chip={cur?.id || ''} data-project-ask={!cur && warn ? '' : undefined}>
      <Building2 /><span className={cn('min-w-0 truncate', !cur && warn && 'font-semibold text-brand-700')}>{cur ? cur.name : placeholder}</span><ChevronDown className="!h-3.5 !w-3.5 !text-faint" />
    </button>
  )
  if (small) return <>{chip(() => setSheet(true))}{sheet && <ProjectSheet list={list} value={value} company onPick={(id) => { setSheet(false); onChange(id) }} onClose={() => setSheet(false)} />}</>
  return <SearchSelect label="Project" value={value} onChange={onChange} options={list.map((j) => ({ key: j.id, label: j.name, hint: j.client }))} emptyLabel="No project. For the company" search searchPlaceholder="Type a project" width={340} trigger={chip()} />
}

/* the projects picked lately on this phone — the short list starts with them */
const RECENT = 'tileos-recent-projects'
const recentIds = (): string[] => { try { const v = JSON.parse(localStorage.getItem(RECENT) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [] } catch { return [] } }
const rememberPick = (id: string) => { try { localStorage.setItem(RECENT, JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, 12))) } catch { /* fine */ } }
/** how many a phone's list shows before you type: the ones you'll want — the rest are a few letters away */
const SHORT = 6

/** a phone: picking the project — a short list (the one picked now, the ones picked lately, yours), one line each; a box
 *  on top finds any of them by name, address or client */
function ProjectSheet({ list, value, onPick, onClose, company }: { list: Job[]; value: string; onPick: (id: string) => void; onClose: () => void; /** "No project. For the company" is a pick too */ company?: boolean }) {
  const [q, setQ] = React.useState('')
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const short = React.useMemo(() => {
    if (list.length <= SHORT + 2) return list
    const byId = new Map(list.map((j) => [j.id, j]))
    const first = [value, ...recentIds()].map((id) => byId.get(id)).filter((j): j is Job => !!j)
    return Array.from(new Set([...first, ...list])).slice(0, SHORT)
  }, [list, value])
  const shown = words.length ? list.filter((j) => words.every((w) => `${j.name} ${j.address} ${j.client}`.toLowerCase().includes(w))).slice(0, 8) : short
  const pick = (id: string) => { rememberPick(id); onPick(id) }
  return (
    <Modal level={9} size="sm" onClose={onClose} title="Pick the project" bodyClass="p-0">
      <div data-project-sheet>
        {list.length > SHORT + 2 && (
          <div className="px-4 pb-3 pt-1">
            <label className="flex h-11 min-w-0 items-center gap-2.5 rounded-xl border border-line bg-white px-3 focus-within:border-brand-300">
              <Search className="h-4 w-4 shrink-0 text-faint" />
              <input aria-label="Find a project" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Find any of the ${list.length}`} className="h-full min-w-0 flex-1 bg-transparent text-[1rem] text-ink placeholder:text-faint focus:outline-none" />
              {q && <button type="button" aria-label="Clear" onClick={() => setQ('')} className="text-faint"><X className="h-4 w-4" /></button>}
            </label>
          </div>
        )}
        {shown.map((j) => (
          <button key={j.id} type="button" onClick={() => pick(j.id)} aria-pressed={j.id === value} data-project-pick={j.id}
            className="flex min-h-[3.25rem] w-full min-w-0 items-center gap-3 border-t border-line-2 px-4 py-2 text-left active:bg-wash">
            <span className="min-w-0 flex-1 truncate text-[1rem] text-ink">{j.name}</span>
            {j.id === value && <Check className="h-5 w-5 shrink-0 text-brand-600" strokeWidth={2.5} />}
          </button>
        ))}
        {!shown.length && <div className="border-t border-line-2 px-4 py-6 text-center text-[0.9375rem] text-muted">No project like “{q}”.</div>}
        {/* the same as the computer's list: no project — it's for the company (where that's a pick) */}
        {company && !words.length && (
          <button type="button" onClick={() => onPick('')} data-project-pick="" className="flex min-h-[3.25rem] w-full min-w-0 items-center gap-3 border-t border-line-2 px-4 py-2 text-left text-muted active:bg-wash">
            <span className="min-w-0 flex-1 truncate text-[1rem]">No project. For the company</span>
          </button>
        )}
      </div>
    </Modal>
  )
}

/** the client, typed: the ones that match show as you type — or add the name as a new client */
export function ClientField({ value, onChange, placeholder = 'Type the client or GC, or a new name', autoFocus, also }: {
  value: { id: string; name: string } | null
  /** (Dec 27) QuickBooks' own customers: found by name too, so nobody there is typed in a second way */
  also?: string[]
  onChange: (c: { id: string; name: string } | null) => void
  placeholder?: string
  autoFocus?: boolean
}) {
  const s = useStore()
  const [q, setQ] = React.useState('')
  const [open, setOpen] = React.useState(false)
  const [hi, setHi] = React.useState(0)
  const input = React.useRef<HTMLInputElement>(null)
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const all = Object.values(CUSTOMERS).filter((c) => !isOff(s, 'client', c.id))
  const shown = words.length ? all.filter((c) => words.every((w) => `${c.name} ${c.kind || ''}`.toLowerCase().includes(w))).slice(0, 6) : []
  const there = words.length && also ? also.filter((n) => words.every((w) => n.toLowerCase().includes(w)) && !all.some((c) => c.name.toLowerCase() === n.toLowerCase())).slice(0, 6 - Math.min(5, shown.length)) : []
  const canAdd = q.trim().length > 1 && ![...all.map((c) => c.name), ...there].some((n) => n.toLowerCase() === q.trim().toLowerCase())
  const opts = [...shown.map((c) => ({ id: c.id, name: c.name, hint: c.kind })), ...there.map((name) => ({ id: 'new:qb', name, hint: 'QuickBooks' })), ...(canAdd ? [{ id: 'new', name: q.trim(), hint: 'new' }] : [])]
  React.useEffect(() => setHi(0), [q])
  const pick = (c: { id: string; name: string }) => { onChange({ id: c.id, name: c.name }); setQ(''); setOpen(false) }
  if (value && !open) {
    return (
      <div className="flex h-10 min-w-0 items-center gap-2.5 rounded-[0.625rem] border border-line bg-white pl-3 pr-1.5" data-client-field={value.id}>
        <Building2 className="h-4 w-4 shrink-0 text-faint" />
        <span className="min-w-0 flex-1 truncate text-[0.875rem]"><b className="font-semibold text-ink">{value.name}</b>{value.id === 'new' && <span className="ml-2 text-[0.78125rem] text-muted">new client</span>}</span>
        <button type="button" onClick={() => { onChange(null); setOpen(true); setTimeout(() => input.current?.focus(), 10) }} className="shrink-0 rounded-md px-2 py-1 text-[0.8125rem] font-semibold text-brand-700 hover:bg-brand-50">Change</button>
      </div>
    )
  }
  return (
    <PO.Root open={open && opts.length > 0} onOpenChange={(o) => { if (!o) setOpen(false) }}>
      <PO.Anchor asChild>
        <label className="flex h-10 min-w-0 items-center gap-2.5 rounded-[0.625rem] border border-line bg-white px-3 transition focus-within:border-brand-300 focus-within:ring-[0.1875rem] focus-within:ring-brand-50">
          <Search className="h-4 w-4 shrink-0 text-faint" />
          <input
            ref={input}
            aria-label="Client"
            autoFocus={autoFocus}
            value={q}
            onChange={(e) => { setQ(e.target.value); setOpen(true) }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(opts.length - 1, h + 1)) }
              if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)) }
              if (e.key === 'Enter' && opts[hi]) { e.preventDefault(); pick(opts[hi]) }
            }}
            placeholder={placeholder}
            className="h-full min-w-0 flex-1 bg-transparent text-[0.875rem] text-ink placeholder:text-faint focus:outline-none"
          />
        </label>
      </PO.Anchor>
      <PO.Portal>
        <PO.Content {...scrollHere} align="start" sideOffset={6} collisionPadding={12} onOpenAutoFocus={(e) => e.preventDefault()} onInteractOutside={(e) => { if (input.current?.contains(e.target as Node)) e.preventDefault() }}
          className="z-[320] w-[var(--radix-popover-trigger-width)] min-w-[16rem] overflow-hidden rounded-[0.75rem] border border-line bg-white p-1 shadow-pop outline-none animate-pop-in" role="listbox" aria-label="Clients">
          {opts.map((c, i) => (
            <button key={c.id + c.name} type="button" role="option" aria-selected={i === hi} onMouseEnter={() => setHi(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)} className={cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left', i === hi ? 'bg-wash-2' : '')}>
              {c.id === 'new' ? <UserPlus className="h-4 w-4 shrink-0 text-brand-600" /> : <Building2 className="h-4 w-4 shrink-0 text-faint" />}
              <span className="min-w-0 flex-1 truncate text-[0.875rem] font-semibold text-ink">{c.id === 'new' ? `Add “${c.name}”` : c.name}</span>
              <span className="shrink-0 text-[0.75rem] text-muted">{c.id === 'new' ? 'as a new client' : c.hint}</span>
            </button>
          ))}
        </PO.Content>
      </PO.Portal>
    </PO.Root>
  )
}

/** who, and when — two dropdowns side by side (the same as "Waiting on: who · back when") */
const workDaysAhead = (n: number) => Array.from({ length: 14 }, (_, i) => addDays(TODAY, i)).filter((d) => dow(d) !== 6 && dow(d) !== 0).slice(0, n)
/** "By Mon, Oct 19" — today and tomorrow say just that */
export const byDay = (label: string, prefix = 'By') => (/^(Today|Tomorrow)/.test(label) ? label : `${prefix} ${label}`)
export const DAY_OPTIONS = () => workDaysAhead(10).map((d) => ({ key: labelFromIso(d), label: d === TODAY ? `Today · ${dayShort(d)}` : labelFromIso(d) === 'Tomorrow' ? `Tomorrow · ${dayShort(d)}` : dayShort(d) }))
export function WhoWhen({ who, onWho, when, onWhen, whoLabel = 'Who', whenLabel = 'When', whenPrefix = 'By', people }: {
  who: PersonKey
  onWho: (p: PersonKey) => void
  when: string
  onWhen: (d: string) => void
  whoLabel?: string
  whenLabel?: string
  whenPrefix?: string
  people?: PersonKey[]
}) {
  const s = useStore()
  const list = people || insidePeople(s)
  const days = DAY_OPTIONS()
  if (!days.some((d) => d.key === when)) days.unshift({ key: when, label: when })
  return (
    <div className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
      <SearchSelect label={whoLabel} value={who} onChange={(k) => onWho(k as PersonKey)} search={list.length > 8} width={300} options={list.map((p) => ({ key: p, label: PEOPLE[p]?.name || p, hint: PEOPLE[p]?.roleLabel, lead: <Avatar who={p} size={22} /> }))} plain />
      <SearchSelect label={whenLabel} value={when} onChange={onWhen} search={false} width={260} options={days.map((d) => ({ ...d, label: byDay(d.label, whenPrefix) }))} plain />
    </div>
  )
}

/** (Nov 27) the button beside a form's main one (Add photo, Urgent): the same on every form */
export const SIDE_BTN = 'inline-flex h-9 items-center gap-2 rounded-[0.5625rem] border border-[#d9d3c9] bg-white px-3.5 text-[0.84375rem] font-semibold text-ink-2 shadow-xs transition hover:border-[#c9c2b7] hover:bg-wash hover:text-ink [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0'
/** a photo or two with it — the same button on every form ("Add photo"; videos too where they fit) */
/** (Dec 10) the pictures picked for something not made yet (a to-do, a touch-up): small, each with its ✕ to take it off —
 *  so you see what's going on it */
export function PickedThumbs({ files, onRemove, size = 44, className }: { files: File[]; onRemove: (i: number) => void; size?: number; className?: string }) {
  if (!files.length) return null
  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)} data-picked-thumbs={files.length}>
      {files.map((f, i) => <PickedThumb key={i + f.name + f.size} f={f} size={size} onRemove={() => onRemove(i)} />)}
    </div>
  )
}
function PickedThumb({ f, size, onRemove }: { f: File; size: number; onRemove: () => void }) {
  const url = useFileUrl(f)
  return (
    <span className="relative inline-flex shrink-0 overflow-hidden rounded-lg border border-line-2 bg-wash-2" style={{ width: size, height: size }} title={f.name} data-picked-thumb>
      {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full w-full items-center justify-center bg-ink text-white">{/^video\//.test(f.type) ? <Play className="h-4 w-4" /> : <Camera className="h-4 w-4" />}</span>}
      {url && /^video\//.test(f.type) && <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-white" data-picked-video><Play className="h-4 w-4" /></span>}
      <button type="button" onClick={onRemove} aria-label={`Take off ${f.name}`} className="absolute right-0.5 top-0.5 inline-flex h-[1.125rem] w-[1.125rem] items-center justify-center rounded-full bg-black/55 text-white transition hover:bg-black/75" data-picked-remove><X className="h-3 w-3" strokeWidth={2.5} /></button>
    </span>
  )
}
/** (Dec 10) over a place while a picture is dragged onto it: "Drop it here" — the place shows it takes it */
export function DropHint({ on, words = 'Drop the pictures here', className }: { on: boolean; words?: string; className?: string }) {
  if (!on) return null
  return (
    <div className={cn('pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[inherit] border-2 border-dashed border-brand-400 bg-brand-50/85 text-[0.9375rem] font-semibold text-brand-700', className)} data-drop-hint>
      <span className="inline-flex items-center gap-2"><Camera className="h-5 w-5" />{words}</span>
    </div>
  )
}
export function PhotoButton({ photos, onAdd, label, video }: { photos: File[]; onAdd: (f: File[]) => void; label?: string; /** a video is fine too */ video?: boolean; /** (gone: one size everywhere) */ big?: boolean }) {
  const ref = React.useRef<HTMLInputElement>(null)
  /* (Dec 13) a video is said as a video */
  const n = photos.length
  const said = mediaWords(photos)
  return (
    <>
      <input ref={ref} type="file" accept={video ? 'image/*,video/*' : 'image/*'} multiple className="hidden" aria-label={video ? 'Photos and videos' : 'Photos'} onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; if (l.length) onAdd(l) }} />
      <button type="button" onClick={() => ref.current?.click()} data-photo-button className={SIDE_BTN}>
        <Camera />{n ? said : label || (video ? 'Add photo or video' : 'Add photo')}
      </button>
    </>
  )
}
