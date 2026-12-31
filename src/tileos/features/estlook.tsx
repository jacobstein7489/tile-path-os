/* (Dec 26, 22:20, Jacob: "it kind of copies QuickBooks… I wanted to make it even nicer. The actual, like the way Estimate
 * looks") An opened estimate, in Cobblestone's own hand. On the left, in its green, with its stone cut off by the edge: whose
 * job, how much, where it stands — always in sight. On the right only the work: floor by floor, room by room, each room's
 * total beside its name, no bands and no boxes. A phone: the green is the top of the page */
import * as React from 'react'
import { cn } from '@/tileos/lib/utils'
import { Modal } from '@/tileos/components/ui/overlay'
import { WIN_TITLE } from '@/tileos/components/ui/core'
import { fmtMoney } from '@/tileos/data/model'
import { DocLogo, MARK } from './docpaper'

const WHITE = '[&_path]:!fill-[#f6f3ec]'
/** Cobblestone's stone, large and faint, cut off by the corner */
const Stone = ({ className }: { className: string }) => <span aria-hidden className={cn('pointer-events-none absolute block opacity-[.075]', WHITE, className)} dangerouslySetInnerHTML={{ __html: MARK }} />
export type Sum = { label: string; text: React.ReactNode }

/** the left side (a computer) */
export function EstSide({ name, of, sums, tag, more }: { name: string; of?: string; /** what it comes to; a job with a few: what's approved, what's pending */ sums: Sum[]; tag?: React.ReactNode; /** what its PO comes to, and what can be tried with it (the office) */ more?: React.ReactNode }) {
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
        {more && <div className="mt-1">{more}</div>}
      </div>
    </div>
  )
}
/** the same, as the top of the page (a phone) */
export function EstTop({ name, sub, sums, tag, back, more }: { name: string; sub: string; sums: Sum[]; tag?: React.ReactNode; back?: React.ReactNode; more?: React.ReactNode }) {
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
      {more && <div className="relative mt-4">{more}</div>}
    </div>
  )
}

export type WorkRoom = { /** (Dec 31) for the whole job: a sheet of its own, with no name (the estimate gives it none) */ whole?: boolean; /** a floor starts here: its heading as it's written ("U/S") */ floor?: string; name: string; /** what comes after the room's name on its heading: his measurements */ more?: string; lines: { text: string; qty: string; rate?: string; amount?: string }[]; /** said when there's more than one line with a price */ total?: string; sum?: number }
const ROW = 'grid grid-cols-[minmax(0,1fr)_4.75rem_5rem_5.75rem] gap-x-4 px-4 max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:px-3'
/** the work on it, in the estimate's own order and words. (Dec 30, 18:55, Jacob: "make the estimate nice also") The same sheet as its
 *  PO: a floor's heading with what it comes to, one sheet under it, a room's name on a light band, a hairline between two lines, every
 *  number under its column */
export function EstWork({ rooms }: { rooms: WorkRoom[] }) {
  const priced = rooms.some((r) => r.lines.some((l) => l.rate))
  const floors: { floor?: string; rooms: WorkRoom[] }[] = []
  rooms.forEach((r) => { if (r.floor || r.whole || !floors.length) floors.push({ floor: r.floor, rooms: [] }); if (r.name || r.lines.length) floors[floors.length - 1].rooms.push(r) })
  return (
    <div data-est-work>
      <div className={cn(ROW, 'min-h-9 items-center border-x border-transparent text-[0.8125rem] font-medium text-muted max-sm:hidden')}><span>Description</span><span className="text-right">Qty</span><span className="text-right">{priced ? 'Price' : ''}</span><span className="text-right">Amount</span></div>
      {floors.map((f, i) => {
        const sum = f.rooms.reduce((n, r) => n + (r.sum || 0), 0)
        return (
          <React.Fragment key={i}>
            {f.floor && <h3 className={cn('m-0 mb-2 flex items-baseline justify-between gap-4 border-x border-transparent px-4 font-display text-[1.125rem] font-bold tracking-[-0.01em] text-forest-700 max-sm:px-3', i > 0 ? 'mt-6' : 'mt-2 max-sm:mt-0')} data-qb-est-floor={f.floor}><span className="min-w-0 break-words">{f.floor}</span>{sum > 0 && <span className="shrink-0 text-[1rem] tnum tracking-normal" data-qb-est-floor-sum>{fmtMoney(Math.round(sum))}</span>}</h3>}
            {f.rooms.length > 0 && (
              <div className={cn('overflow-hidden rounded-[0.75rem] border border-line bg-pure', i > 0 && !f.floor && 'mt-4')}>
                {f.rooms.map((r, n) => (
                  <section key={n} className={cn(n > 0 && 'border-t border-line')} data-qb-est-section={r.name || r.floor || ''}>
                    {r.name && (
                      <div className="flex min-h-10 items-center justify-between gap-4 bg-[#ebf2ed] px-4 py-1.5 max-sm:px-3" data-qb-est-room>
                        <span className="min-w-0 break-words text-[0.9375rem] leading-snug text-forest-800"><b className="font-semibold">{r.name}</b>{r.more && <span className="text-[0.8125rem] text-forest-500"> {r.more}</span>}</span>
                        {r.total && <span className="shrink-0 text-right text-[0.9375rem] font-semibold tnum text-forest-800">{r.total}</span>}
                      </div>
                    )}
                    {r.lines.map((l, k) => (
                      <div key={k} className={cn(ROW, 'min-h-10 py-[0.5625rem] text-[0.9375rem] leading-[1.375rem]', k > 0 && 'border-t border-line-2')} data-qb-est-line>
                        <span className="min-w-0 whitespace-pre-line break-words text-ink">{l.text}{(l.qty || l.rate) && l.amount && <span className="block text-[0.8125rem] tnum text-muted sm:hidden">{[l.qty, l.rate].filter(Boolean).join(' × ')}</span>}</span>
                        <span className="text-right tnum text-ink-2 max-sm:hidden">{l.amount || l.rate ? l.qty : ''}</span>
                        <span className="text-right tnum text-ink-2 max-sm:hidden">{l.rate}</span>
                        <span className="text-right font-medium tnum text-ink">{l.amount}</span>
                      </div>
                    ))}
                  </section>
                ))}
              </div>
            )}
          </React.Fragment>
        )
      })}
    </div>
  )
}

/** the window they're all in: an estimate, a job's few, a job with none yet */
export function EstShell({ level, onClose, title, sub, facts, name, of, sums, tag, back, more, footer, children }: {
  level: number; onClose: () => void
  /** over the work: "Estimate #2048" — and its day under it */
  title: string; sub?: React.ReactNode
  /** a phone: what's under the job's name, in one line */
  facts: string
  name: string; of?: string; sums: Sum[]; tag?: React.ReactNode; more?: React.ReactNode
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
      aside={<EstSide name={name} of={of} sums={sums} tag={tag} more={more} />}
      header={
        <>
          <div className="px-7 pb-2 pt-6 max-sm:hidden">
            {back?.()}
            <div className={cn(WIN_TITLE, 'pr-12')}>{title}</div>
            {sub && <div className="mt-1 text-[0.875rem] text-muted">{sub}</div>}
          </div>
          <div className="sm:hidden"><EstTop name={name} sub={facts} sums={sums} tag={tag} back={back?.(true)} more={more} /></div>
        </>
      }
      bodyClass="px-7 pb-6 pt-3 max-sm:px-4 max-sm:pt-4"
      footer={footer}
      footerClass="px-7 max-sm:px-4"
      inlineClose
      fit
    >
      {children}
    </Modal>
  )
}
