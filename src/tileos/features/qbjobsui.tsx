/* (Dec 9) Projects from QuickBooks, on the screens: the button (Set up projects, and Settings → QuickBooks) and the
 * window — QuickBooks' jobs by address, the contract and the homeowner's upgrades together, what's approved and
 * invoiced. The ones going are ticked; finished ones and estimates not won wait under their own names. Bring in: each
 * a project to set up. The ones here already keep their QuickBooks customers */
import * as React from 'react'
import { Check, ChevronDown, Download } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { showPop } from '@/tileos/lib/pop'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { loadQbJobs, bringQbJobs, qbJobsToBring, qbJobWords, qbBillWords, type QbJob } from './qbjobs'

export const qbJobsReady = () => !!REAL.qb?.jobs

/** the button: from Set up projects, or Settings → QuickBooks */
export function QbJobsButton({ size, variant }: { size?: 'sm'; variant?: 'primary' | 'secondary' }) {
  const s = useStore()
  if (!qbJobsReady()) return null
  return <Button size={size} variant={variant} icon={<Download />} onClick={() => s.open({ t: 'qbjobs' })} data-qbjobs-open>Projects from QuickBooks</Button>
}

type Part = { key: 'going' | 'here' | 'done' | 'notwon'; label: string; rows: QbJob[] }

export function QbJobsModal({ level }: { level: number }) {
  const s = useStore()
  const [st, setSt] = React.useState<{ k: 'loading' } | { k: 'bad'; why: string } | { k: 'ok'; list: QbJob[] }>({ k: 'loading' })
  const [on, setOn] = React.useState<string[]>([])
  const [open, setOpen] = React.useState<string[]>(['going'])
  React.useEffect(() => {
    void loadQbJobs().then((r) => {
      if (!r.ok) { setSt({ k: 'bad', why: r.why }); return }
      setSt({ k: 'ok', list: r.list })
      setOn(qbJobsToBring(r.list))
    })
  }, [])
  const list = st.k === 'ok' ? st.list : []
  const parts: Part[] = ([
    { key: 'going', label: 'Going', rows: list.filter((j) => j.won && !j.finished && !j.match) },
    { key: 'done', label: 'Finished', rows: list.filter((j) => j.won && j.finished && !j.match) },
    { key: 'notwon', label: 'Estimates not won yet', rows: list.filter((j) => !j.won && !j.match) },
    { key: 'here', label: 'In Tile OS already', rows: list.filter((j) => !!j.match) },
  ] as Part[]).filter((p) => p.rows.length)
  const pick = list.filter((j) => on.includes(j.key) && !j.match)
  const here = list.filter((j) => !!j.match)
  const toggle = (k: string) => setOn((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))
  const go = () => {
    const r = bringQbJobs([...pick, ...here])
    s.close()
    if (r.made.length) s.go({ page: 'setup' })
    else showPop({ title: 'Nothing new to bring in', sub: here.length ? `${here.length} ${here.length === 1 ? 'is' : 'are'} in Tile OS already. Their QuickBooks customers are kept on them.` : undefined })
  }
  return (
    <Modal level={level} size="md" onClose={s.close} title="Projects from QuickBooks" sub="Your jobs there, one an address: the contract and the homeowner’s upgrades together">
      <div className="flex flex-col gap-3" data-qbjobs={st.k}>
        {st.k === 'loading' && <div className="px-1 py-6 text-center text-[0.9375rem] text-muted">Reading QuickBooks…</div>}
        {st.k === 'bad' && (
          <div className="rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-ink-2" data-qbjobs-bad={st.why}>
            {st.why === 'notconnected' || st.why === 'reconnect' || st.why === 'nokeys' ? 'QuickBooks isn’t connected yet. Settings → QuickBooks → Connect QuickBooks.' : 'Couldn’t read QuickBooks just now. Try again in a minute.'}
          </div>
        )}
        {st.k === 'ok' && !list.length && <div className="px-1 py-6 text-center text-[0.9375rem] text-muted" data-qbjobs-none>No jobs with an address in QuickBooks.</div>}
        {parts.map((p) => {
          const shut = !open.includes(p.key)
          const keys = p.rows.map((j) => j.key)
          const all = p.key !== 'here' && keys.every((k) => on.includes(k))
          return (
            <section key={p.key} className="overflow-hidden rounded-xl border border-line bg-white" data-qbjobs-part={p.key}>
              <header className="flex min-w-0 items-center gap-3 bg-wash px-3.5 py-2">
                {/* (Dec 9) all at once: only the ones going — finished ones and estimates not won are picked one by one */}
                {p.key === 'going' && <input type="checkbox" checked={all} onChange={() => setOn((x) => (all ? x.filter((k) => !keys.includes(k)) : Array.from(new Set([...x, ...keys]))))} aria-label={`All of ${p.label}`} className="h-4 w-4 shrink-0 accent-[#2650cf]" />}
                <button type="button" onClick={() => setOpen((x) => (shut ? [...x, p.key] : x.filter((y) => y !== p.key)))} aria-expanded={!shut} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                  <span className="text-[0.875rem] font-semibold text-ink">{p.label}</span>
                  <span className="text-[0.8125rem] tnum text-muted">{p.key === 'going' || keys.some((k) => on.includes(k)) ? `${keys.filter((k) => on.includes(k)).length} of ${p.rows.length}` : p.rows.length}</span>
                  <ChevronDown className={cn('ml-auto h-4 w-4 shrink-0 text-faint transition', shut && '-rotate-90')} />
                </button>
              </header>
              {!shut && p.key === 'here' && <div className="border-t border-line-2 px-3.5 py-2 text-[0.8125rem] text-muted">Their QuickBooks customers are kept on them. Nothing else changes.</div>}
              {!shut && p.rows.map((j) => {
                const row = (
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-[0.9375rem] font-semibold leading-snug text-ink" data-qbjob-name>{j.name}</span>
                    <span className="block break-words text-[0.8125rem] leading-snug text-ink-2" data-qbjob-words>{qbJobWords(j)}</span>
                    <span className={cn('block break-words text-[0.8125rem] leading-snug', j.open >= 1 ? 'text-warn-700' : 'text-muted')} data-qbjob-bill>{qbBillWords(j)}</span>
                  </span>
                )
                return p.key === 'here'
                  ? <div key={j.key} className="flex min-w-0 items-start gap-3 border-t border-line-2 px-3.5 py-2.5" data-qbjob={j.key} data-qbjob-match={j.match}>{row}<span className="shrink-0 pt-0.5 text-[0.8125rem] text-muted">{s.jobs[j.match!]?.name}</span></div>
                  : (
                    <label key={j.key} className="flex min-w-0 cursor-pointer items-start gap-3 border-t border-line-2 px-3.5 py-2.5 hover:bg-wash" data-qbjob={j.key}>
                      <input type="checkbox" checked={on.includes(j.key)} onChange={() => toggle(j.key)} className="mt-1 h-4 w-4 shrink-0 accent-[#2650cf]" />
                      {row}
                    </label>
                  )
              })}
            </section>
          )
        })}
        {st.k === 'ok' && list.length > 0 && (
          <div className="sticky bottom-0 -mx-6 -mb-5 flex flex-wrap items-center gap-2 border-t border-line bg-white px-6 py-3 max-sm:-mx-4 max-sm:px-4">
            <span className="min-w-0 flex-1 text-[0.8125rem] text-muted">The ones going come in. Then: Scopes from QuickBooks</span>
            <Button variant="primary" icon={<Check />} disabled={!pick.length && !here.length} onClick={go} data-qbjobs-bring>{pick.length ? `Bring in ${pick.length}` : 'Link them'}</Button>
          </div>
        )}
      </div>
    </Modal>
  )
}

/** Settings → QuickBooks: one row for it, like Installer prices */
export function QbJobsRow() {
  /* (Dec 14) how many are here from QuickBooks already — so it's plain they came in */
  const here = useStore((x) => Object.values(x.jobs).filter((j) => j.qb && (j.qb.contract || j.qb.upgrades)).length)
  if (!qbJobsReady()) return null
  return (
    <div className="mt-1 flex items-center gap-3 rounded-xl border border-line px-4 py-3 max-sm:flex-col max-sm:items-start" data-qb-projects>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.875rem] font-semibold text-ink">Projects</span>
        <span className="block text-[0.8125rem] text-muted" data-qb-projects-here={here}>{here ? `${here} here from QuickBooks already. A new job there shows here to bring in.` : 'Your jobs in QuickBooks, one per address (the contract and the homeowner’s upgrades together)'}</span>
      </span>
      <QbJobsButton size="sm" />
    </div>
  )
}
