/* A selector you type into: tap it, start typing a project or a name, pick it. For long lists (projects,
 * clients, items) instead of a wall of options. */
import * as React from 'react'
import * as PO from '@radix-ui/react-popover'
import { scrollHere } from './overlay'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'

export type SelectOption = { key: string; label: string; hint?: string; group?: string; lead?: React.ReactNode; /** one of the things the line over it is made of: set in under it */ under?: boolean }

export function SearchSelect({
  value, options, onChange, placeholder = 'Pick one', searchPlaceholder = 'Type to search…', className, width = 360, autoOpen, emptyLabel, icon, search, label, onCreate, createLabel, footer, addLabel, plain, trigger, near,
}: {
  value: string
  /** nothing picked yet: the list opens at this one (a list of times: the next one from now) */
  near?: string
  options: SelectOption[]
  onChange: (key: string) => void
  placeholder?: string
  searchPlaceholder?: string
  className?: string
  width?: number
  autoOpen?: boolean
  /** an extra first option, like "None — company task" */
  emptyLabel?: string
  icon?: React.ReactNode
  /** show the search box — on by default for long lists, off for short ones */
  search?: boolean
  /** the field's name, read by screen readers */
  label?: string
  /** typed something that isn't on the list: add it ("Add “Acme GC” as a new client") */
  onCreate?: (text: string) => void
  createLabel?: (text: string) => string
  /** one more thing at the bottom of the list, always there — "Add a new tile" */
  footer?: { label: string; onClick: () => void }
  /** (Dec 24, Jacob: "anytime where you could put in the information, you should have an option to add") with
   *  onCreate: a line always at the foot — "Add a new designer" — that turns into a box for the name, right here */
  addLabel?: string
  /** the closed field shows just the name, not its hint — for small rounded pickers */
  plain?: boolean
  /** a button of your own instead of the field ("+ Item") — the same searchable list opens from it */
  trigger?: React.ReactNode
}) {
  const searchable = search ?? options.length > 8
  const [open, setOpen] = React.useState(!!autoOpen)
  const [q, setQ] = React.useState('')
  const [hi, setHi] = React.useState(0)
  /* adding a new one, its name typed right in the list */
  const [adding, setAdding] = React.useState<string | null>(null)
  const addNew = () => { const v = (adding || '').trim(); if (!v || !onCreate) return; onCreate(v); setAdding(null); setOpen(false); setQ('') }
  const cur = options.find((o) => o.key === value)
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const shown = (emptyLabel ? [{ key: '', label: emptyLabel }, ...options] : options).filter((o) => !words.length || words.every((w) => `${o.label} ${o.hint || ''}`.toLowerCase().includes(w)))
  const pick = (k: string) => { onChange(k); setOpen(false); setQ('') }
  const canCreate = !!onCreate && q.trim().length > 1 && !options.some((o) => o.label.toLowerCase() === q.trim().toLowerCase())
  React.useEffect(() => setHi(0), [q])
  const listRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!open) return
    const i = shown.findIndex((o) => o.key === value)
    const j = !value && near ? shown.findIndex((o) => o.key === near) : -1
    if (j >= 0) setHi(j)
    else if (i >= 0) setHi(i)
    const t = window.setTimeout(() => {
      const list = listRef.current
      if (!list) return
      /* nothing picked yet: the one it's near first in sight (the ones before it above) */
      const at = j >= 0 ? list.querySelectorAll<HTMLElement>('[role="option"]')[j] : null
      if (at) list.scrollTop += at.getBoundingClientRect().top - list.getBoundingClientRect().top - 4
      else list.querySelector<HTMLElement>('[data-on="true"]')?.scrollIntoView({ block: 'center' })
    }, 10)
    return () => window.clearTimeout(t)
  }, [open])
  return (
    <PO.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setQ(''); setAdding(null) } }}>
      <PO.Trigger asChild>
        {/* (Nov 27) the same box as every answer on a form: 40px on a computer, 48px on a phone */}
        {trigger || <button type="button" aria-label={label} className={cn('flex h-10 w-full items-center gap-2 rounded-[0.625rem] border border-line bg-white px-3 text-left text-[0.875rem] transition hover:border-[#cdc7bc]', !/(^|\s)h-/.test(className || '') && 'max-sm:h-12 max-sm:gap-2.5 max-sm:rounded-xl max-sm:px-3.5 max-sm:text-[1rem]', open && 'border-brand-300 ring-[0.1875rem] ring-brand-50', className)}>
          {icon && <span className="inline-flex shrink-0 text-faint [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
          {cur?.lead && <span className="inline-flex shrink-0">{cur.lead}</span>}
          <span className={cn('min-w-0 flex-1 truncate', !cur && !(emptyLabel && value === '') && 'text-faint')}>
            {cur ? <>{cur.label}{cur.hint && !plain && <span className="ml-2 text-[0.78125rem] text-muted max-sm:hidden">{cur.hint}</span>}</> : emptyLabel && value === '' ? emptyLabel : placeholder}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-faint" />
        </button>}
      </PO.Trigger>
      <PO.Portal>
        <PO.Content
          {...scrollHere}
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-[320] overflow-hidden rounded-[0.75rem] border border-line bg-white shadow-pop outline-none animate-pop-in"
          style={{ width: typeof width === 'number' ? `${width / 16}rem` : width, maxWidth: 'calc(100vw - 24px)' }}
          onOpenAutoFocus={(e) => { e.preventDefault(); const el = e.currentTarget as HTMLElement; (el.querySelector('input') || el.querySelector<HTMLElement>('[data-on="true"]') || el.querySelector<HTMLElement>('button'))?.focus() }}
          onKeyDown={searchable ? undefined : (e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(shown.length - 1, h + 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)) }
            if (e.key === 'Enter' && shown[hi]) { e.preventDefault(); pick(shown[hi].key) }
          }}
        >
          {searchable && <label className="flex h-11 items-center gap-2.5 border-b border-line-2 px-3">
            <Search className="h-4 w-4 shrink-0 text-faint" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(shown.length - 1, h + 1)) }
                if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)) }
                if (e.key === 'Enter' && shown[hi]) { e.preventDefault(); pick(shown[hi].key) }
              }}
              placeholder={searchPlaceholder}
              className="h-full flex-1 bg-transparent text-[0.875rem] text-ink placeholder:text-faint focus:outline-none"
            />
          </label>}
          <div ref={listRef} role="listbox" aria-label={label} className="scroll-soft max-h-[min(20rem,50vh)] overflow-y-auto overscroll-contain p-1">
            {shown.map((o, i) => (
              <button
                key={o.key || '_none'}
                type="button"
                role="option"
                aria-selected={o.key === value}
                data-on={o.key === value}
                onMouseEnter={() => setHi(i)}
                onClick={() => pick(o.key)}
                className={cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[0.875rem]', o.under && !words.length && 'relative py-1.5 pl-8 before:absolute before:inset-y-0 before:left-4 before:w-px before:bg-line', i === hi ? 'bg-wash-2 text-ink' : 'text-ink-2')} data-under={o.under ? '' : undefined}
              >
                {o.lead && <span className="inline-flex shrink-0">{o.lead}</span>}
                <span className="min-w-0 flex-1">
                  <span className="block break-words leading-snug">{o.label}</span>
                  {o.hint && <span className="block break-words text-[0.78125rem] leading-snug text-muted">{o.hint}</span>}
                </span>
                {o.key === value && <Check className="h-4 w-4 shrink-0 text-brand-600" strokeWidth={2.5} />}
              </button>
            ))}
            {canCreate && (
              <button type="button" onClick={() => { onCreate!(q.trim()); setOpen(false); setQ('') }} className="flex w-full items-center gap-2.5 rounded-md border-t border-line-2 px-2.5 py-2.5 text-left text-[0.875rem] font-semibold text-brand-700 hover:bg-brand-50">
                <span className="text-[1rem] leading-none">+</span>{createLabel ? createLabel(q.trim()) : `Add “${q.trim()}”`}
              </button>
            )}
            {!shown.length && !canCreate && <div className="px-3 py-6 text-center text-[0.84375rem] text-muted">{q ? <>Nothing matches “{q}”.</> : 'Nothing here yet.'}</div>}
            {addLabel && onCreate && !canCreate && (adding === null ? (
              <button type="button" onClick={() => setAdding(q.trim())} className="sticky bottom-0 mt-1 flex w-full items-center gap-2.5 rounded-md border-t border-line-2 bg-white px-2.5 py-2.5 text-left text-[0.875rem] font-semibold text-brand-700 hover:bg-brand-50" data-select-add>
                <span className="text-[1rem] leading-none">+</span>{addLabel}
              </button>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); addNew() }} className="sticky bottom-0 mt-1 flex items-center gap-2 border-t border-line-2 bg-white px-1.5 pb-0.5 pt-2" data-select-add-form>
                <input autoFocus value={adding} onChange={(e) => setAdding(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); addNew() } if (e.key === 'Escape') setAdding(null) }} placeholder="The name" aria-label={addLabel}
                  className="h-9 min-w-0 flex-1 rounded-md border border-brand-300 bg-white px-2.5 text-[0.875rem] text-ink outline-none ring-2 ring-brand-100" data-select-add-input />
                <button type="submit" disabled={!adding.trim()} className="h-9 shrink-0 rounded-md bg-brand-600 px-3 text-[0.875rem] font-semibold text-white transition hover:bg-brand-700 disabled:opacity-40" data-select-add-save>Add</button>
              </form>
            ))}
            {footer && (
              /* (Dec 13) always in sight, however long the list: at its foot */
              <button type="button" onClick={() => { setOpen(false); setQ(''); footer.onClick() }} className="sticky bottom-0 mt-1 flex w-full items-center gap-2.5 rounded-md border-t border-line-2 bg-white px-2.5 py-2.5 text-left text-[0.875rem] font-semibold text-brand-700 hover:bg-brand-50" data-select-footer>
                <span className="text-[1rem] leading-none">+</span>{footer.label}
              </button>
            )}
          </div>
        </PO.Content>
      </PO.Portal>
    </PO.Root>
  )
}

/* Pick several: people for a meeting, who else is coming. The chosen ones show in the field; tap to change. */
export type MultiOption = SelectOption & { lead?: React.ReactNode }
export function MultiSelect({ values, options, onChange, placeholder = 'Pick', className, width = 340, icon, label, summary, autoOpen, trigger, searchPlaceholder = 'Type a name…' }: {
  values: string[]
  options: MultiOption[]
  onChange: (keys: string[]) => void
  placeholder?: string
  className?: string
  width?: number
  icon?: React.ReactNode
  label?: string
  /** what the closed field says, e.g. "You and Yakov" */
  summary?: (picked: MultiOption[]) => React.ReactNode
  /** open as soon as it shows (switched to from a one-pick box) */
  autoOpen?: boolean
  /** a button of your own instead of the field (a small chip) — the same list opens from it */
  trigger?: React.ReactNode
  searchPlaceholder?: string
}) {
  const [open, setOpen] = React.useState(!!autoOpen)
  const [q, setQ] = React.useState('')
  const searchable = options.length > 8
  const picked = options.filter((o) => values.includes(o.key))
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const shown = options.filter((o) => !words.length || words.every((w) => `${o.group || ''} ${o.label} ${o.hint || ''}`.toLowerCase().includes(w)))
  const toggle = (k: string) => onChange(values.includes(k) ? values.filter((x) => x !== k) : [...values, k])
  return (
    <PO.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) setQ('') }}>
      <PO.Trigger asChild>
        {trigger || <button type="button" aria-label={label} className={cn('flex min-h-10 w-full items-center gap-2 rounded-[0.625rem] border border-line bg-white px-3 py-1.5 text-left text-[0.875rem] transition hover:border-[#cdc7bc] max-sm:min-h-12 max-sm:gap-2.5 max-sm:rounded-xl max-sm:px-3.5 max-sm:text-[1rem]', open && 'border-brand-300 ring-[0.1875rem] ring-brand-50', className)}>
          {icon && <span className="inline-flex shrink-0 text-faint [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
          {/* what's picked, whole — a long list takes a second line rather than being cut off */}
          <span className={cn('min-w-0 flex-1 whitespace-normal break-words text-left leading-snug', !picked.length && 'text-faint')}>{picked.length ? (summary ? summary(picked) : picked.map((o) => o.label).join(', ')) : placeholder}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-faint" />
        </button>}
      </PO.Trigger>
      <PO.Portal>
        <PO.Content {...scrollHere} align="start" sideOffset={6} collisionPadding={12} className="z-[320] overflow-hidden rounded-[0.75rem] border border-line bg-white shadow-pop outline-none animate-pop-in" style={{ width: typeof width === 'number' ? `${width / 16}rem` : width, maxWidth: 'calc(100vw - 24px)' }} onOpenAutoFocus={(e) => { e.preventDefault(); const el = e.currentTarget as HTMLElement; (el.querySelector('input') || el.querySelector<HTMLElement>('button'))?.focus() }}>
          {searchable && (
            <label className="flex h-11 items-center gap-2.5 border-b border-line-2 px-3">
              <Search className="h-4 w-4 shrink-0 text-faint" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className="h-full flex-1 bg-transparent text-[0.875rem] text-ink placeholder:text-faint focus:outline-none" />
            </label>
          )}
          <div role="listbox" aria-multiselectable aria-label={label} className="scroll-soft max-h-[min(21.25rem,52vh)] overflow-y-auto overscroll-contain p-1">
            {shown.map((o, i) => {
              const on = values.includes(o.key)
              /* a list by area: each room's name once, over its walls and floors */
              const head = o.group && o.group !== shown[i - 1]?.group ? <div key={'g:' + o.group} className="px-2.5 pb-1 pt-2.5 text-[0.8125rem] font-semibold text-muted first:pt-1" data-option-group>{o.group}</div> : null
              return (
                <React.Fragment key={o.key}>
                {head}
                <button type="button" role="option" aria-selected={on} onClick={() => toggle(o.key)} className={cn('flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[0.875rem] text-ink-2 hover:bg-wash-2', o.group && 'pl-4')}>
                  <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-[0.3125rem] border', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9ced6] bg-white')}>{on && <Check className="h-3 w-3" strokeWidth={3.2} />}</span>
                  {o.lead}
                  <span className="min-w-0 flex-1">
                    <span className={cn('block break-words leading-snug', on && 'font-semibold text-ink')}>{o.label}</span>
                    {o.hint && <span className="block break-words text-[0.78125rem] leading-snug text-muted">{o.hint}</span>}
                  </span>
                </button>
                </React.Fragment>
              )
            })}
          </div>
          <div className="flex items-center justify-between border-t border-line-2 px-3 py-2">
            <span className="text-[0.78125rem] text-muted">{values.length ? `${values.length} picked` : 'None picked'}</span>
            <button type="button" onClick={() => setOpen(false)} className="h-8 rounded-lg bg-brand-600 px-3 text-[0.8125rem] font-semibold text-white hover:bg-brand-700">Done</button>
          </div>
        </PO.Content>
      </PO.Portal>
    </PO.Root>
  )
}
