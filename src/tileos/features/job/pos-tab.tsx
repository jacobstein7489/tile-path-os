/* Materials — everything that has to come to the job, and whether it's here:
 *   Tile — every tile: its picture, its grout, where it goes; how much we need, what's ordered, what's here — and the
 *          one thing to do (the GC ordered it, it came in, settle a short count). A search box on top.
 *   Our materials — what we buy for the job: thinset, grout, boards, membranes, metal edges (Schluter) — worked out
 *          from the setup and the square feet, with their POs and deliveries.
 * The installer's PO isn't a material: it's on getting ready (the Installer part) and on People, with him. */
import * as React from 'react'
import { Package } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney, type Job } from '@/tileos/data/model'
import { tilesOf } from '@/tileos/data/jobs'
import { TileOrders, MaterialsNeed } from './takeoff'
import { tileStatus } from './scope-tab'
import { takeoff } from '../takeoff'
import { Button, BAR_MAIN } from '@/tileos/components/ui/core'
import { ShoppingCart } from 'lucide-react'
import { Section, Empty, Word } from './kit'
import { stepsFor, isGettingReady } from '../steps'

/** where a materials PO is, in plain words */
const poWord = (step: number, eta?: string) =>
  step <= 0 ? 'Draft, not sent' : step === 1 ? 'Waiting to confirm' : step === 2 ? (eta ? `Coming ${eta}` : 'Confirmed') : step === 3 ? 'Delivered' : step === 4 ? 'Delivered · bill came in' : 'Paid'
const COLS = 'grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_6.5rem_15rem_2rem] items-center gap-x-6 max-lg:grid-cols-[minmax(0,1fr)_6rem_13rem_2rem] max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:gap-x-3'
/** two simple tabs — the tile, and what we buy (thinset, grout, boards, metal edges) — one at a time, no long scroll.
 *  Each says in a few words where it's at */
type MatPart = 'tile' | 'ours'
function MatTabs({ job, part, setPart }: { job: Job; part: MatPart; setPart: (p: MatPart) => void }) {
  const s = useStore()
  const tags = Array.from(new Set([...tilesOf(job.id).map((t) => t.tag), ...s.checks.filter((c) => c.jobId === job.id).map((c) => c.tag)]))
  const tiles = tags.map((tag) => tileStatus(s, job.id, tag)).filter((x) => !/Not on a wall|No square feet/.test(x.label))
  const t = takeoff(s, job.id)
  const tileHere = tiles.filter((x) => x.tone === 'ok').length
  const tileShort = tiles.filter((x) => x.tone === 'bad').length
  const matOrder = t.lines.filter((l) => l.toOrder > 0).length
  const matHere = t.lines.filter((l) => l.toOrder <= 0 && l.onSite >= l.need).length
  const tileWords = !tiles.length ? '' : tileShort ? `${tileShort} short` : `${tileHere} of ${tiles.length} here`
  /* (Dec 25, Jacob: "going into tile material to order… should be on to do") ordering is a to-do (Order materials), once
     it can be ordered: until the underlayment and the site check are done, no "to order" here either — one story */
  const mstep = isGettingReady(job) ? stepsFor(s, job).find((x) => x.key === 'materials') : undefined
  const notYet = !!mstep && mstep.state !== 'done' && !!mstep.waitsFor
  const ourWords = !t.lines.length || notYet ? '' : matOrder ? `${matOrder} to order` : `${matHere} of ${t.lines.length} here`
  /* a phone: the short name and its count on one line — one slim switch, like a computer's */
  const tab = (k: MatPart, label: string, short: string, words: string, bad?: boolean) => (
    <button key={k} type="button" role="tab" aria-selected={part === k} onClick={() => setPart(k)} data-mat-tab={k} className={cn('inline-flex h-full min-w-0 flex-1 items-center justify-center gap-2 rounded-[0.4375rem] px-3 text-[0.84375rem] font-semibold transition max-sm:gap-1.5 max-sm:px-2 sm:flex-none sm:px-3.5', part === k ? 'bg-white text-ink shadow-[0_0.0625rem_0.125rem_rgba(17,19,24,.12)]' : 'text-muted hover:text-ink-2')}>
      <span className="max-w-full truncate"><span className="max-sm:hidden">{label}</span><span className="sm:hidden">{short}</span></span>
      {words && <span className={cn('max-w-full shrink-0 truncate text-[0.75rem] font-medium tnum', bad ? 'text-bad-600' : 'text-muted')}>{words}</span>}
    </button>
  )
  return (
    <div role="tablist" className="flex h-9 w-full items-center gap-1 rounded-[0.625rem] border border-line bg-wash-2 p-[0.1875rem] max-md:h-11 sm:w-auto" data-mat-tabs>
      {/* plain names: the tile (the client's, from the store), and what we order ourselves — floor prep, waterproofing,
          thinset and grout, the metal edges */}
      {tab('tile', 'Tile', 'Tile', tileWords, tileShort > 0)}
      {tab('ours', 'Materials', 'Materials', ourWords)}
    </div>
  )
}
export function MaterialsTab({ job, onScope }: { job: Job; onScope: () => void }) {
  const s = useStore()
  const [part, setPart] = React.useState<MatPart>('tile')
  if (s.role === 'site') return <DeliveriesTab job={job} onScope={onScope} part={part} setPart={setPart} />
  const pos = s.pos.filter((p) => p.jobId === job.id)
  return (
    <div className="flex flex-col" data-materials data-mat-part={part}>
      {/* the switch on the left of the slim bar, the list's buttons on the right — the same bar as the scope's; it
          scrolls away, the column names stay */}
      {part === 'tile' ? <TileOrders job={job} onScope={onScope} lead={<MatTabs job={job} part={part} setPart={setPart} />} /> : <MaterialsNeed job={job} onScope={onScope} lead={<MatTabs job={job} part={part} setPart={setPart} />} orders={
        pos.length ? pos.map((p) => (
          <PORow
            key={p.id}
            onClick={() => s.open({ t: 'po', id: p.id })}
            icon={<Package />}
            title={`${p.id} · ${p.supplier}`}
            sub={p.what}
            amount={p.amount}
            status={<Word tone={/cancelled/i.test(p.note) ? undefined : p.late ? 'bad' : p.step >= 3 ? 'ok' : undefined}>{/cancelled/i.test(p.note) ? 'Cancelled' : p.late ? `Late · ${p.eta}` : poWord(p.step, p.eta)}</Word>}
          />
        )) : undefined
      } />}
    </div>
  )
}
/* the one line on top, the same as Billing's: everything that has to come to the job — how much of it is here, what's
 * coming, what's still to order — on a slim bar, and the one thing to do */
function MaterialsStrip({ job }: { job: Job }) {
  const s = useStore()
  const tags = Array.from(new Set([...tilesOf(job.id).map((t) => t.tag), ...s.checks.filter((c) => c.jobId === job.id).map((c) => c.tag)]))
  const tiles = tags.map((tag) => tileStatus(s, job.id, tag)).filter((x) => !/Not on a wall|No square feet/.test(x.label))
  const t = takeoff(s, job.id)
  const tileHere = tiles.filter((x) => x.tone === 'ok').length
  const tileOrder = tiles.filter((x) => /Not ordered/.test(x.label)).length
  const tileShort = tiles.filter((x) => x.tone === 'bad').length
  const matHere = t.lines.filter((l) => l.toOrder <= 0 && l.onSite >= l.need).length
  const matOrder = t.lines.filter((l) => l.toOrder > 0).length
  const total = tiles.length + t.lines.length
  const here = tileHere + matHere
  if (!total) return null
  const coming = total - here - tileOrder - tileShort - matOrder
  const pct = Math.round((here / total) * 100)
  /* "to order" is ours (the button orders it); tile the GC or the owner hasn't ordered yet is said on its own */
  const bits = [coming > 0 ? `${coming} coming` : '', matOrder > 0 ? `${matOrder} to order` : '', tileOrder > 0 ? `${tileOrder} tile not ordered yet` : '', tileShort > 0 ? `${tileShort} short` : ''].filter(Boolean)
  return (
    <section className="rounded-[0.875rem] border border-line bg-white px-5 py-4 max-sm:px-4" data-materials-strip>
      <div className="flex min-w-0 flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <div className="text-[1rem] text-ink-2"><b className="text-[1.125rem] font-semibold tnum text-ink">{here} of {total}</b> on site{bits.length ? <><span className="text-faint"> · </span><span className={tileShort ? 'text-ink' : undefined}>{bits.join(' · ')}</span></> : <span className="text-[#248a3d]"> · everything is here</span>}</div>
          <div className="mt-2 h-1.5 max-w-[32rem] overflow-hidden rounded-full bg-wash-3" title={`${pct}% on site`}><div className="h-full rounded-full bg-[#248a3d]" style={{ width: `${Math.max(here ? 3 : 0, pct)}%` }} /></div>
          <div className="mt-1.5 text-[0.75rem] text-muted">Tile {tileHere} of {tiles.length} here · our materials {matHere} of {t.lines.length} here</div>
        </div>
        {matOrder > 0 && <Button variant="primary" className={cn(BAR_MAIN, 'max-sm:w-full')} icon={<ShoppingCart />} onClick={() => s.open({ t: 'newpo', jobId: job.id, fromTakeoff: true })}>Order what’s missing · {matOrder}</Button>}
      </div>
    </section>
  )
}

/** the window with the same (from a link that asks for the orders) */
export const POsTab = MaterialsTab
/** one PO on a project, one line: which order · what's on it · how much · where it's at */
function PORow({ onClick, title, sub, amount, status }: { onClick: () => void; icon?: React.ReactNode; title: string; sub: React.ReactNode; amount?: number; status: React.ReactNode }) {
  return (
    <button onClick={onClick} data-po-row className={cn(COLS, 'min-h-12 w-full border-t border-line-2 px-5 py-2 text-left transition-colors row-hover max-sm:px-4')}>
      <span className="flex min-w-0 items-center gap-3">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-wash-2 text-muted"><Package className="h-3.5 w-3.5" /></span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[0.875rem] text-ink">{title}</span>
          <span className="hidden truncate text-[0.75rem] text-muted max-lg:block">{sub}{amount != null ? ` · ${fmtMoney(amount)}` : ''}</span>
        </span>
      </span>
      <span className="min-w-0 truncate text-[0.8125rem] text-muted max-lg:hidden">{sub}</span>
      <span className="text-right text-[0.8125rem] tnum text-ink-2 max-lg:hidden">{amount != null ? fmtMoney(amount) : ''}</span>
      <span className="justify-self-end text-right">{status}</span>
      <span className="max-sm:hidden" />
    </button>
  )
}

/** the site manager's version: what's coming and what's here — no prices, no POs to make, no installer PO */
function DeliveriesTab({ job, onScope, part, setPart }: { job: Job; onScope: () => void; part: MatPart; setPart: (p: MatPart) => void }) {
  const s = useStore()
  const pos = s.pos.filter((p) => p.jobId === job.id && !/cancelled/i.test(p.note))
  const coming = pos.filter((p) => p.step < 3)
  const late = coming.filter((p) => p.late).length
  const tags = Array.from(new Set([...tilesOf(job.id).map((t) => t.tag), ...s.checks.filter((c) => c.jobId === job.id).map((c) => c.tag)]))
  const sts = tags.map((tag) => tileStatus(s, job.id, tag))
  const here = sts.filter((x) => x.label === 'On site').length
  const short = sts.filter((x) => x.tone === 'bad').length
  return (
    <div className="flex flex-col gap-4">
      <Section title="On the way" count={coming.length} right={late ? <span className="font-semibold text-bad-600">{late} late</span> : tags.length ? `Tile: ${here} of ${tags.length} here${short ? ` · ${short} short` : ''}` : undefined}>
        {coming.map((p) => (
          <PORow key={p.id} onClick={() => s.open({ t: 'po', id: p.id })} title={p.what} sub={p.supplier} status={<Word tone={p.late ? 'bad' : undefined}>{p.late ? `Late · ${p.eta}` : poWord(p.step, p.eta)}</Word>} />
        ))}
        {!coming.length && <Empty>Nothing on the way to this project.</Empty>}
      </Section>
      <div data-materials data-mat-part={part}>
        {part === 'tile' ? <TileOrders job={job} onScope={onScope} simple lead={<MatTabs job={job} part={part} setPart={setPart} />} /> : <MaterialsNeed job={job} onScope={onScope} simple lead={<MatTabs job={job} part={part} setPart={setPart} />} />}
      </div>
    </div>
  )
}
