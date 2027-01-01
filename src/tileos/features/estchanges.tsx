/* (Dec 25, 16:56, Jacob: "if anything gets touched or updated, everybody knows and sees it") What was changed in an estimate: each time, the newest
 * first, who did it (here, or in QuickBooks itself), its total before and now, and the lines that changed. Opened from the update that says
 * it was changed, from the project's history, and from the estimate. Someone who doesn't see prices sees what and how much of it, no money */
import { useStore } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { md, TODAY } from '@/tileos/lib/today'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { dayHere } from '@/lib/wajob'
import { cash } from '@/lib/poline'
import type { EstMove } from '@/lib/estdiff'
import { EstShell } from './estlook'
import { qbName } from './qbestlist'
import { qbEstimatesCached } from './qbscope'

const PRICES = ['owner', 'pm', 'office', 'takeoff', 'estimator', 'sales', 'accounting']
const when = (iso: string) => { const d = dayHere(iso); return `${!d || d === TODAY ? 'Today' : md(d)}, ${new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` }
/** without the money in it: "120 SF × $18" is "120 SF" */
const bare = (t?: string) => (t || '').replace(/\s*×?\s*\$[\d,.]+/g, '').trim()
function Move({ m, prices }: { m: EstMove; prices: boolean }) {
  const from = prices ? m.from : bare(m.from), to = prices ? m.to : bare(m.to), d = Math.round((m.now - m.was) * 100) / 100
  const says = m.kind === 'new' ? ['New', to].filter(Boolean).join(', ') : m.kind === 'gone' ? ['Taken off', from].filter(Boolean).join(', ') : from && to && from !== to ? `${from} → ${to}` : 'Changed'
  return (
    <div className="flex items-start justify-between gap-5 border-t border-line-2 px-4 py-3 first:border-t-0 max-sm:px-3.5" data-est-move={m.kind}>
      <span className="min-w-0 break-words text-[0.9375rem] leading-snug text-ink"><span className="font-medium">{m.what}</span>{m.room && <span className="text-muted">, {m.room}</span>}<span className="mt-0.5 block text-[0.875rem] tnum text-muted">{says}</span></span>
      {prices && !!d && <span className={cn('shrink-0 text-[0.9375rem] font-medium tnum', d > 0 ? 'text-ok-700' : 'text-bad-600')}>{d > 0 ? '+' : '−'}{cash(Math.abs(d))}</span>}
    </div>
  )
}
export function EstLogModal({ id, level }: { id: string; level: number }) {
  const s = useStore(), list = s.estLog?.[id] || [], e = qbEstimatesCached()?.find((x) => x.id === id), nm = e ? qbName(e) : { name: 'Estimate', of: '' }, prices = PRICES.includes(s.role), under = s.modals[level - 1]
  const who = (k: string) => (k === 'system' ? 'In QuickBooks' : PEOPLE[k as PersonKey]?.short || 'The office')
  return (
    <EstShell level={level} onClose={s.close} title="What changed" sub={e?.doc ? `Estimate #${e.doc}` : undefined} name={nm.name} of={nm.of !== nm.name ? nm.of : ''} facts={['What changed', e?.doc ? `#${e.doc}` : ''].filter(Boolean).join(' · ')} sums={e && prices ? [{ label: 'Total', text: cash(e.total) }] : []}
      footer={<div className="flex w-full justify-end gap-2.5"><Button onClick={s.close} className="max-sm:flex-1">Close</Button>{prices && !(under?.t === 'qbest' && under.id === id) && <Button variant="primary" onClick={() => s.swap({ t: 'qbest', id })} className="max-sm:flex-1" data-est-changes-open>Open estimate</Button>}</div>}>
      <div className="flex flex-col gap-4" data-est-changes={id}>
        {!list.length && <p className="m-0 text-[0.9375rem] text-muted">Nothing was changed since Tile OS keeps track of it.</p>}
        {list.map((c, i) => (
          <section key={c.at + i} className="overflow-hidden rounded-[0.875rem] border border-line bg-pure" data-est-change>
            <div className="flex items-baseline justify-between gap-4 bg-[#ebf2ed] px-4 py-2.5 text-[0.9375rem] leading-snug max-sm:px-3.5"><span className="min-w-0 text-forest-800"><b className="font-semibold">{who(c.who)}</b><span className="text-forest-500 max-sm:block max-sm:text-[0.875rem]"><span className="max-sm:hidden">, </span>{when(c.at)}</span></span>{prices && <span className="shrink-0 font-semibold tnum text-forest-800">{Math.abs(c.was - c.now) < 0.01 ? cash(c.now) : <>{cash(c.was)} → {cash(c.now)}</>}</span>}</div>
            {c.moves.map((m, k) => <Move key={k} m={m} prices={prices} />)}
          </section>
        ))}
      </div>
    </EstShell>
  )
}
