/* (Dec 26, 22:20, Jacob: "it kind of copies QuickBooks… I wanted to make it even nicer. The actual, like the way Estimate
 * looks") An opened estimate, in Cobblestone's own hand. On the left, in its green, with its stone cut off by the edge: whose
 * job, how much, where it stands — always in sight. On the right only the work: floor by floor, room by room, each room's
 * total beside its name, no bands and no boxes. A phone: the green is the top of the page */
import * as React from 'react'
import { cn } from '@/tileos/lib/utils'
import { Modal } from '@/tileos/components/ui/overlay'
import { WIN_TITLE } from '@/tileos/components/ui/core'
import { DocLogo, MARK } from './docpaper'

const WHITE = '[&_path]:!fill-[#f6f3ec]'
/** Cobblestone's stone, large and faint, cut off by the corner */
const Stone = ({ className }: { className: string }) => <span aria-hidden className={cn('pointer-events-none absolute block opacity-[.075]', WHITE, className)} dangerouslySetInnerHTML={{ __html: MARK }} />
export type Sum = { label: string; text: React.ReactNode }

/** the left side (a computer) */
export function EstSide({ name, of, sums, tag }: { name: string; of?: string; /** what it comes to; a job with a few: what's approved, what's pending */ sums: Sum[]; tag?: React.ReactNode }) {
  return (
    <div className="relative flex h-full flex-col bg-forest-700 px-7 pb-7 pt-7 text-[#f6f3ec]">
      <Stone className="-bottom-[9%] -left-24 aspect-[125/131] h-[58%]" />
      <span className={cn('relative -ml-0.5 block', WHITE)}><DocLogo height={27} /></span>
      <div className="relative mt-12">
        <div className="break-words font-display text-[1.75rem] font-bold leading-[1.12] tracking-[-0.02em]" data-est-name>{name}</div>
        {of && <div className="mt-2 text-[0.9375rem] text-forest-200">{of}</div>}
      </div>
      <div className="relative mt-auto flex flex-col gap-4 pt-10">
        {sums.map((x) => (
          <div key={x.label}>
            <div className="text-[0.8125rem] text-forest-200">{x.label}</div>
            <div className={cn('mt-1 font-display font-bold leading-none tracking-[-0.02em] tnum', sums.length > 1 ? 'text-[1.5rem]' : 'text-[2.25rem]')} data-qb-est-total>{x.text}</div>
          </div>
        ))}
        {tag && <div className="mt-1">{tag}</div>}
      </div>
    </div>
  )
}
/** the same, as the top of the page (a phone) */
export function EstTop({ name, sub, sums, tag, back }: { name: string; sub: string; sums: Sum[]; tag?: React.ReactNode; back?: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden bg-forest-700 px-4 pb-5 pt-4 text-[#f6f3ec]">
      <Stone className="-bottom-24 -right-20 h-72 w-72" />
      <div className="relative pr-12">
        {back}
        <div className="break-words font-display text-[1.5rem] font-bold leading-[1.15] tracking-[-0.02em]">{name}</div>
        <div className="mt-1 text-[0.875rem] text-forest-200" data-qb-est-facts>{sub}</div>
      </div>
      <div className="relative mt-5 flex items-end justify-between gap-4">
        <div className="flex gap-6">{sums.map((x) => <div key={x.label}><div className="text-[0.8125rem] text-forest-200">{x.label}</div><div className={cn('mt-1 font-display font-bold leading-none tracking-[-0.02em] tnum', sums.length > 1 ? 'text-[1.25rem]' : 'text-[1.875rem]')}>{x.text}</div></div>)}</div>
        {tag}
      </div>
    </div>
  )
}

export type WorkRoom = { /** a floor starts here: its heading as it's written ("U/S") */ floor?: string; name: string; /** what comes after the room's name on its heading: his measurements */ more?: string; lines: { text: string; qty: string; rate?: string; amount?: string }[]; total?: string }
const ROW = 'grid grid-cols-[minmax(0,1fr)_4.75rem_5rem_6rem] gap-x-4 max-sm:grid-cols-[minmax(0,1fr)_auto]'
/** the work on it, in the estimate's own order and words: a floor, a room and its lines, the next room */
export function EstWork({ rooms }: { rooms: WorkRoom[] }) {
  const priced = rooms.some((r) => r.lines.some((l) => l.rate))
  return (
    <div data-est-work>
      <div className={cn(ROW, 'border-b border-forest-200 pb-2 text-[0.8125rem] font-medium text-muted max-sm:hidden')}><span>Description</span><span className="text-right">Qty</span><span className="text-right">{priced ? 'Price' : ''}</span><span className="text-right">Amount</span></div>
      {rooms.map((r, i) => (
        <section key={i} data-qb-est-section={r.name || r.floor || ''}>
          {r.floor && <h3 className={cn('m-0 border-b border-forest-200 pb-2 font-display text-[1.125rem] font-bold tracking-[-0.01em] text-forest-700', i > 0 ? 'mt-7' : 'mt-4 max-sm:mt-0')} data-qb-est-floor>{r.floor}</h3>}
          {(r.name || r.lines.length > 0) && (
            <div className={cn('py-4', !r.floor && i > 0 && 'border-t border-line', i === 0 && !r.floor && 'max-sm:pt-0')}>
              {r.name && (
                <div className="flex items-baseline justify-between gap-4" data-qb-est-room>
                  <span className="min-w-0 break-words text-[1rem] leading-[1.4rem]"><b className="font-semibold text-ink">{r.name}</b>{r.more && <span className="text-[0.9375rem] text-muted"> {r.more}</span>}</span>
                  {r.total && <span className="shrink-0 text-right text-[1rem] font-semibold tnum text-ink">{r.total}</span>}
                </div>
              )}
              <div className={cn(r.name && 'mt-1.5')}>
                {r.lines.map((l, k) => (
                  <div key={k} className={cn(ROW, 'py-[0.3125rem] text-[0.9375rem] leading-[1.375rem] text-ink-2')} data-qb-est-line>
                    <span className="min-w-0 whitespace-pre-line break-words">{l.text}{(l.qty || l.rate) && l.amount && <span className="block text-[0.8125rem] tnum text-muted sm:hidden">{[l.qty, l.rate].filter(Boolean).join(' × ')}</span>}</span>
                    <span className="text-right tnum text-muted max-sm:hidden">{l.amount || l.rate ? l.qty : ''}</span>
                    <span className="text-right tnum text-muted max-sm:hidden">{l.rate}</span>
                    <span className="text-right tnum">{l.amount}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ))}
    </div>
  )
}

/** the window they're all in: an estimate, a job's few, a job with none yet */
export function EstShell({ level, onClose, title, sub, facts, name, of, sums, tag, back, footer, children }: {
  level: number; onClose: () => void
  /** over the work: "Estimate #2048" — and its day under it */
  title: string; sub?: React.ReactNode
  /** a phone: what's under the job's name, in one line */
  facts: string
  name: string; of?: string; sums: Sum[]; tag?: React.ReactNode
  /** back to the job's list of them (`dark`: on the green) */
  back?: (dark?: boolean) => React.ReactNode
  footer?: React.ReactNode; children: React.ReactNode
}) {
  return (
    <Modal
      level={level}
      size="est"
      onClose={onClose}
      title={title}
      aside={<EstSide name={name} of={of} sums={sums} tag={tag} />}
      header={
        <>
          <div className="px-8 pb-2 pt-6 max-sm:hidden">
            {back?.()}
            <div className={cn(WIN_TITLE, 'pr-12')}>{title}</div>
            {sub && <div className="mt-1 text-[0.875rem] text-muted">{sub}</div>}
          </div>
          <div className="sm:hidden"><EstTop name={name} sub={facts} sums={sums} tag={tag} back={back?.(true)} /></div>
        </>
      }
      bodyClass="px-8 pb-6 pt-3 max-sm:px-4 max-sm:pt-4"
      footer={footer}
      footerClass="px-8 max-sm:px-4"
      inlineClose
      fit
    >
      {children}
    </Modal>
  )
}
