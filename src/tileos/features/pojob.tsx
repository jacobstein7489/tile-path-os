/* (Dec 26, 18:23, Jacob: "Millennium Fireplace. I need to make a PO. What do I need to do?") New PO → Installer: which job? One
 * box to type in, over every open project and every job with an estimate in QuickBooks. (22:20: "You want to convert the
 * estimate into a PO, not the whole job") a job with more than one estimate: each its own line. Tapped: Pick the installer,
 * the PO filled in from that one. (Dec 30, 18:47: "sometimes you want to see an estimate… right now it's not pulling the
 * items") Still pending: it opens the same, to look at, and it's approved from there */
import * as React from 'react'
import { Search } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { TODAY, addDays } from '@/tileos/lib/today'
import { fmtMoney, PEOPLE, PRICING_STAGES } from '@/tileos/data/model'
import type { QbEst } from './qbscope'
import { useQbEstimates, qbCat, qbName, qbWhat, qbJobOf, EstTag, type TagCat } from './qbestlist'
import { moveEst } from './qbwon'
import { jobEsts, sameWork, blankPO, TRY } from './poest'
import { useSales, placesOf } from './reportsales'
import { seesMoney } from './job/board'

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
    const about = (e: QbEst) => [e.doc ? `#${e.doc}` : '', qbWhat(e), seesMoney(s.role) ? fmtMoney(e.total) : ''].filter(Boolean).join(' · ')
    const old = addDays(TODAY, -365)
    /* waiting for a yes: all of them; when one's approved already, only what came after it (an extra) */
    const waiting = (list: QbEst[], yes: QbEst[]) => { const last = yes.map((e) => e.date).sort().pop() || ''; return list.filter((e) => qbCat(e) === 'sent' && e.date >= old && (!last || e.date > last)) }
    /* QuickBooks' estimates that aren't a project here, the last year's: the approved ones — none yet, the ones pending */
    const by = new Map<string, QbEst[]>(), its = new Map<string, QbEst[]>()
    qb.list.forEach((e) => { if (e.date < old || qbCat(e) === 'lost') return; const k = pl?.hasJobs(e.customerId) ? e.id : e.customerId; const l = by.get(k); if (l) l.push(e); else by.set(k, [e]) })
    by.forEach((list) => {
      /* a project's own (each asked once: there are hundreds of both) */
      let had = false
      list.forEach((e) => { const j = qbJobOf(s, e, true); if (!j) return; had = true; const l = its.get(j.id); if (l) l.push(e); else its.set(j.id, [e]) })
      if (had) return
      const yes = list.filter((e) => qbCat(e) === 'approved')
      ;[...yes, ...waiting(list, yes)].forEach((e) => {
        const won = yes.includes(e)
        const nm = pl ? { name: pl.job(e.customerId, e.customer), of: pl.builder(e.customerId, e.customer) } : qbName(e)
        out.push({ key: 'q' + e.id, name: nm.name, of: nm.of !== nm.name ? nm.of : '', sub: about(e), cat: won ? 'approved' : 'sent', rank: e.date, go: () => (won ? void moveEst(e, 'approved', { now: 'approved', then: 'po' }) : s.swap({ t: 'book', jobId: TRY + e.id, ests: [e.id] })) })
      })
    })
    jobs.forEach((j) => {
      /* being priced: not ours yet. Its estimates can be looked at */
      const early = PRICING_STAGES.includes(j.stage), ests = early ? [] : jobEsts(s, j.id), open = waiting(its.get(j.id) || [], ests)
      open.forEach((e) => out.push({ key: `${j.id}|${e.id}`, name: j.name, of: j.client !== j.name ? j.client : '', sub: about(e), cat: 'sent', rank: e.date, go: () => { const po = s.ipos.find((p) => p.jobId === j.id && p.status === 'Draft' && p.ests?.includes(e.id)); s.swap(po ? { t: 'ipo', id: po.id } : { t: 'book', jobId: j.id, ests: [e.id] }) } }))
      if (early || (open.length && !ests.length && !s.ipos.some((p) => p.jobId === j.id && !blankPO(p)))) return
      const line = (e?: QbEst) => {
        const po = [...s.ipos].reverse().find((p) => p.jobId === j.id && p.status !== 'Rejected' && !blankPO(p) && (!e || sameWork(p.ests, [e.id])))
        out.push({ key: e ? `${j.id}|${e.id}` : j.id, name: j.name, of: j.client !== j.name ? j.client : '', sub: [e ? about(e) : '', po ? `${po.id} · ${PEOPLE[po.crew].short}` : ''].filter(Boolean).join(' · '), cat: po ? (po.status === 'Accepted' ? 'approved' : po.status === 'Draft' ? 'quiet' : 'sent') : 'quiet', word: po ? (po.status === 'Accepted' ? 'Accepted' : po.status) : 'No PO yet', rank: po ? '0' : `9${e?.date || ''}`, go: () => s.swap(po?.status === 'Draft' ? { t: 'ipo', id: po.id } : { t: 'book', jobId: j.id, ests: e ? [e.id] : undefined }) })
      }
      if (ests.length > 1) [...ests].reverse().forEach(line); else line()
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
