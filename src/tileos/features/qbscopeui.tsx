/* (Dec 7) The scope of work from QuickBooks, on the screens: a project's estimates there (the surest first) — pick one
 * and its rooms, walls, floors and square feet go in — and, on Set up projects, every project's at once. Not connected
 * yet: it says where to connect it */
import * as React from 'react'
import { BookOpen, Check, ChevronRight } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { showPop } from '@/tileos/lib/pop'
import { cn } from '@/tileos/lib/utils'
import { qbEstimatesAll, estimatesFor, estStanding, scopeFromQb, qbScopeReady, needsScope, type QbEst } from './qbscope'
import { autoScopes, useAutoScope } from './qbauto'

const money = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`
const dayOf = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return isNaN(+d) ? iso : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }
/** what an estimate is about, in a few of its own words: its first lines */
const gist = (e: QbEst) => e.lines.map((l) => l.desc || l.item || '').filter(Boolean).slice(0, 3).join(' · ')

/** the button on a project's empty Scope of work (the real app, QuickBooks there) */
export function QbScopeButton({ jobId, size }: { jobId: string; size?: 'sm' }) {
  const s = useStore()
  if (!qbScopeReady()) return null
  return <Button size={size} icon={<BookOpen />} onClick={() => s.open({ t: 'qbscope', jobId })} data-qbscope-open>From QuickBooks</Button>
}

/** a project's estimates in QuickBooks: tap one, its scope goes in */
export function QbScopeModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const [st, setSt] = React.useState<{ k: 'loading' } | { k: 'bad'; why: string } | { k: 'ok'; list: QbEst[] }>({ k: 'loading' })
  const [all, setAll] = React.useState(false)
  const [q, setQ] = React.useState('')
  React.useEffect(() => { void qbEstimatesAll().then((r) => setSt(r.ok ? { k: 'ok', list: r.list } : { k: 'bad', why: r.why })) }, [])
  if (!job) return null
  const found = st.k === 'ok' ? estimatesFor(job, st.list) : []
  const mine = found.map((x) => x.e)
  /* (Dec 9) a word only where it matters: the homeowner's upgrades, and one not accepted yet in QuickBooks */
  const tagOf = (e: QbEst) => { const f = found.find((x) => x.e === e); return [f?.upgrades ? 'Upgrades' : '', /^pending$/i.test(e.status || '') ? 'Pending' : ''].filter(Boolean).join(' · ') }
  const words = q.trim().toLowerCase()
  const others = st.k === 'ok' && (all || !mine.length) ? st.list.filter((e) => !mine.includes(e) && estStanding(e) !== 'rejected' && (!words || `${e.customer} ${e.doc || ''} ${gist(e)}`.toLowerCase().includes(words))).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40) : []
  const use = (e: QbEst) => {
    s.close()
    void scopeFromQb(jobId, e).then((ok) => { if (!ok) showPop({ title: 'Nothing went in', tone: 'warn', sub: 'That estimate has no rooms or walls and floors to read.' }) })
  }
  const row = (e: QbEst, sure?: boolean) => (
    <button key={e.id} type="button" onClick={() => use(e)} className="flex w-full min-w-0 items-start gap-3 border-t border-line-2 px-4 py-3 text-left transition first:border-t-0 hover:bg-wash/60" data-qbscope-est={e.id}>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[0.9375rem] font-semibold text-ink">{e.doc ? `#${e.doc} · ` : ''}{e.customer}</span>
        <span className="block break-words text-[0.8125rem] text-muted">{tagOf(e) && <span className="font-medium text-ink-2" data-qbscope-tag>{tagOf(e)} · </span>}{dayOf(e.date)} · {money(e.total)}{gist(e) ? ` · ${gist(e)}` : ''}</span>
      </span>
      {sure && <span className="shrink-0 pt-0.5 text-[0.8125rem] font-medium text-[#2c8a5b]" data-qbscope-sure><Check className="mr-1 inline h-3.5 w-3.5" strokeWidth={3} />This project</span>}
      <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-faint" />
    </button>
  )
  return (
    <Modal level={level} size="md" onClose={s.close} title="The scope from QuickBooks" sub={`${job.name} · pick its estimate. Its rooms, walls, floors and square feet go in`}>
      <div className="flex flex-col gap-4" data-qbscope>
        {st.k === 'loading' && <div className="px-1 py-6 text-center text-[0.9375rem] text-muted">Getting the estimates from QuickBooks…</div>}
        {st.k === 'bad' && (
          <div className="rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-ink-2" data-qbscope-bad>
            {st.why === 'notconnected' || st.why === 'reconnect' || st.why === 'nokeys' ? 'QuickBooks isn’t connected yet. Settings → QuickBooks → Connect QuickBooks.' : 'Couldn’t get the estimates from QuickBooks just now. Try again in a minute.'}
          </div>
        )}
        {st.k === 'ok' && mine.length > 0 && (
          <section>
            <div className="pb-1.5 text-[0.875rem] font-semibold text-ink-2">{mine.length === 1 ? 'Its estimate' : 'Its estimates'}</div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">{mine.map((e, i) => row(e, i === 0))}</div>
          </section>
        )}
        {st.k === 'ok' && !mine.length && <div className="px-1 text-[0.9375rem] text-muted" data-qbscope-none>No estimate in QuickBooks says {job.name}. Pick it from the others.</div>}
        {st.k === 'ok' && mine.length > 0 && !all && <button type="button" onClick={() => setAll(true)} className="self-start text-[0.875rem] font-semibold text-brand-700 hover:underline" data-qbscope-all>Not one of these? See the others</button>}
        {others.length > 0 || (st.k === 'ok' && (all || !mine.length)) ? (
          <section>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the estimates (customer, number)" aria-label="Search the estimates" className="mb-2 h-10 w-full rounded-[0.625rem] border border-line bg-white px-3 text-[0.9375rem] text-ink outline-none placeholder:text-faint focus:border-brand-300" data-qbscope-search />
            <div className={cn('overflow-hidden rounded-xl border border-line bg-white', !others.length && 'hidden')}>{others.map((e) => row(e))}</div>
          </section>
        ) : null}
      </div>
    </Modal>
  )
}

/** Set up projects: every project with no scope yet, from its estimate in QuickBooks — one after the other */
export function QbScopesButton() {
  const s = useStore()
  const [busy, setBusy] = React.useState('')
  /* (Dec 9) it goes by itself in the background too (qbauto): while it does, this says how far it got */
  const run = useAutoScope()
  if (!qbScopeReady()) return null
  const none = Object.values(s.jobs).filter(needsScope(s)).length
  if (!none && !run.running) return null
  const go = async () => {
    setBusy('Getting the estimates…')
    const r = await autoScopes({ say: true, again: true })
    setBusy('')
    if ('ok' in r) { showPop({ title: 'QuickBooks isn’t connected yet', tone: 'warn', sub: 'Settings → QuickBooks → Connect QuickBooks.' }); return }
    showPop({ title: r.done ? `The scope is in for ${r.done} ${r.done === 1 ? 'project' : 'projects'}` : 'No scope went in', tone: r.done ? 'done' : 'warn', sub: r.missing.length ? `${r.missing.length === 1 ? `${r.missing[0]} has` : `${r.missing.length} projects have`} no estimate in QuickBooks with their name. Open one's Scope of work, From QuickBooks, and pick its estimate.` : undefined })
  }
  const words = run.running ? (run.total ? `Reading ${Math.min(run.at + 1, run.total)} of ${run.total}${run.name ? ` · ${run.name}` : ''}` : 'Getting the estimates…') : busy || `Scopes from QuickBooks · ${none}`
  return <Button icon={<BookOpen />} disabled={!!busy || run.running} onClick={() => void go()} data-qbscopes data-qbscopes-running={run.running ? '1' : undefined}>{words}</Button>
}
