/* (Dec 26, 18:23, Jacob: "Millennium Fireplace. I need to make a PO. What do I need to do?") New PO → Installer: which job? One
 * box to type in, over every open project and every job with an estimate in QuickBooks. A project: straight to Pick the
 * installer, its PO filled in. A job that isn't a project yet: We got it first (Accepted in QuickBooks, the project made) */
import * as React from 'react'
import { Search } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { TODAY, addDays } from '@/tileos/lib/today'
import { fmtMoney, PEOPLE } from '@/tileos/data/model'
import type { QbEst } from './qbscope'
import { useQbEstimates, qbCat, qbName, qbDay, qbJobOf, EstTag, type TagCat } from './qbestlist'
import { useSales, placesOf } from './reportsales'

type JobLine = { key: string; name: string; of: string; sub: string; cat: TagCat; word?: string; go: () => void; rank: string }
export function PoJobModal({ level }: { level: number }) {
  const s = useStore()
  const qb = useQbEstimates()
  const sales = useSales((x) => x.sales)
  const [q, setQ] = React.useState('')
  const lines = React.useMemo(() => {
    const jobs = Object.values(s.jobs).filter((j) => !['closeout', 'complete', 'lost'].includes(j.stage))
    const pl = sales ? placesOf(sales) : null
    const out: JobLine[] = []
    /* QuickBooks' estimates that aren't a project here: one line per job, the last year's */
    const by = new Map<string, QbEst[]>()
    qb.list.forEach((e) => { if (e.date < addDays(TODAY, -365) || qbCat(e) === 'lost') return; const k = pl?.hasJobs(e.customerId) ? e.id : e.customerId; const l = by.get(k); if (l) l.push(e); else by.set(k, [e]) })
    by.forEach((list, k) => {
      if (list.some((e) => qbJobOf(s, e, true))) return
      const yes = list.filter((e) => qbCat(e) === 'approved')
      const use = yes.length ? yes : list
      const e = [...use].sort((a, b) => b.date.localeCompare(a.date))[0]
      const nm = pl ? { name: pl.job(e.customerId, e.customer), of: pl.builder(e.customerId, e.customer) } : qbName(e)
      out.push({ key: 'q' + k, name: nm.name, of: nm.of !== nm.name ? nm.of : '', sub: `${fmtMoney(use.reduce((n, x) => n + x.total, 0))} · ${qbDay(e.date)}`, cat: yes.length ? 'approved' : 'sent', rank: e.date, go: () => s.swap({ t: 'qbwon', ids: use.map((x) => x.id), job: nm.name, client: nm.of }) })
    })
    jobs.forEach((j) => {
      const po = [...s.ipos].reverse().find((p) => p.jobId === j.id && p.status !== 'Rejected')
      const pricing = ['request', 'estimating', 'proposal', 'followup'].includes(j.stage)
      /* being priced: not ours yet */
      if (pricing) return
      out.push({ key: j.id, name: j.name, of: j.client !== j.name ? j.client : '', sub: po ? `${po.id} · ${PEOPLE[po.crew].short}` : '', cat: po ? (po.status === 'Accepted' ? 'approved' : po.status === 'Draft' ? 'quiet' : 'sent') : 'quiet', word: po ? (po.status === 'Accepted' ? 'Accepted' : po.status) : 'No PO yet', rank: po ? '0' : '9', go: () => s.swap(po?.status === 'Draft' ? { t: 'ipo', id: po.id } : { t: 'book', jobId: j.id }) })
    })
    return out.sort((a, b) => b.rank.localeCompare(a.rank) || a.name.localeCompare(b.name))
  }, [s.jobs, s.ipos, qb.list, sales]) // eslint-disable-line react-hooks/exhaustive-deps
  const t = q.trim().toLowerCase()
  const shown = lines.filter((l) => !t || `${l.name} ${l.of}`.toLowerCase().includes(t))
  return (
    <Modal level={level} size="md" onClose={s.close} title="Which job is it for?" inlineClose>
      <label className="flex h-11 items-center gap-2.5 rounded-[0.75rem] border border-line bg-white px-3.5 focus-within:border-brand-600">
        <Search className="h-4 w-4 shrink-0 text-faint" aria-hidden />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type the job or the client" aria-label="Type the job or the client" className="min-w-0 flex-1 bg-transparent text-[1rem] text-ink outline-none" data-pojob-find />
      </label>
      <div className="mt-3 h-[22rem] overflow-y-auto rounded-[0.875rem] border border-line bg-white" data-pojob-list>
        {shown.slice(0, 40).map((l) => (
          <button key={l.key} type="button" onClick={l.go} className="flex min-h-14 w-full items-center gap-4 border-t border-line-2 px-4 py-2 text-left transition-colors first:border-t-0 hover:bg-wash" data-pojob={l.key}>
            <span className="min-w-0 flex-1"><span className="block break-words text-[0.9375rem] font-medium text-ink">{l.name}</span><span className="block break-words text-[0.8125rem] text-muted">{[l.of, l.sub].filter(Boolean).join(' · ') || '\u00a0'}</span></span>
            <EstTag cat={l.cat} word={l.word} />
          </button>
        ))}
        {!shown.length && <div className="px-4 py-10 text-center text-[0.9375rem] text-muted">{qb.state === 'loading' ? 'Reading QuickBooks' : 'No job by that name here or in QuickBooks.'}</div>}
      </div>
    </Modal>
  )
}
