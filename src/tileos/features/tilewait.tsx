/* (Dec 9, 21:39) Tile — everything we're waiting for, on every job, in one place: each tile not on site yet (short,
 * reordered, ordered and coming, part here, not ordered yet), the revised quantities that went back on a job's tile
 * paperwork (waiting for the new paperwork), and the pieces a visit is waiting for. Job by job, the most pressing
 * first. Tap a line: the job's Tile & materials (Tile came in, Order more tile — what to do is there). */
import * as React from 'react'
import { PackageSearch, AlertTriangle, Truck, PackageX, FileText, Layers } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Page, Bubbles, EmptyState } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { tilesOf, tileOf } from '@/tileos/data/jobs'
import { dayShort } from '@/tileos/lib/today'
import type { Job } from '@/tileos/data/model'
import { tileStatus } from './job/scope-tab'

export type WaitKind = 'short' | 'coming' | 'notordered' | 'paperwork' | 'piece'
export type WaitLine = { key: string; kind: WaitKind; what: string; status: string; tone: 'bad' | 'warn' | 'info' | 'muted'; open: { t: string; [k: string]: unknown } }
export type WaitJob = { job: Job; start?: string; lines: WaitLine[] }

const ACTIVE = (j: Job) => !['request', 'estimating', 'proposal', 'followup', 'lost', 'closeout', 'complete'].includes(j.stage)
const RANK: Record<WaitKind, number> = { short: 0, piece: 1, paperwork: 2, notordered: 3, coming: 4 }

/** every job's waiting-for, the most pressing job first */
export function waitingFor(s: Store): WaitJob[] {
  const out: WaitJob[] = []
  for (const job of Object.values(s.jobs).filter(ACTIVE)) {
    const lines: WaitLine[] = []
    const mats = { t: 'job', id: job.id, tab: 'materials' }
    const tags = Array.from(new Set([...tilesOf(job.id).map((t) => t.tag), ...s.checks.filter((c) => c.jobId === job.id).map((c) => c.tag)]))
    for (const tag of tags) {
      const st = tileStatus(s, job.id, tag)
      if (st.tone === 'ok' || /Not on a wall|No square feet|Trim\. By the piece/.test(st.label)) continue
      const t = tileOf(job.id, tag)
      const what = t ? `${tag} ${t.name}` : tag
      const kind: WaitKind = st.tone === 'bad' && !/^Reordered/.test(st.label) ? 'short' : /^Not ordered/.test(st.label) ? 'notordered' : 'coming'
      lines.push({ key: `t:${tag}`, kind, what, status: st.label, tone: kind === 'short' ? 'bad' : kind === 'notordered' ? 'warn' : 'info', open: mats })
    }
    /* the revised quantities went back on its paperwork: waiting for the new paperwork */
    const q = s.stepRecs[job.id]?.qty?.qty as undefined | { at: string; to?: string }
    if (q && !s.stepRecs[job.id]?.qty?.done) lines.push({ key: 'paperwork', kind: 'paperwork', what: `Their new tile paperwork${q.to ? ` · ${q.to}` : ''}`, status: `Revised sent ${q.at}`, tone: 'warn', open: { t: 'step', jobId: job.id, k: 'qty' } })
    /* a piece a visit is waiting for */
    s.tasks.filter((t) => t.jobId === job.id && t.state !== 'done' && t.tone === 'bad' && /^Waiting for /i.test(t.title)).forEach((t) => {
      lines.push({ key: `p:${t.id}`, kind: 'piece', what: t.title.replace(/^Waiting for /i, '').replace(/^./, (c) => c.toUpperCase()), status: t.where ? `${t.where} · since ${t.log?.[0]?.date || 'today'}` : `Since ${t.log?.[0]?.date || 'today'}`, tone: 'bad', open: { t: 'task', id: t.id } })
    })
    if (!lines.length) continue
    lines.sort((a, b) => RANK[a.kind] - RANK[b.kind] || a.what.localeCompare(b.what, undefined, { numeric: true }))
    out.push({ job, start: s.prep[job.id]?.targetISO, lines })
  }
  const worst = (w: WaitJob) => Math.min(...w.lines.map((l) => RANK[l.kind]))
  return out.sort((a, b) => worst(a) - worst(b) || (a.start || '9999').localeCompare(b.start || '9999') || a.job.name.localeCompare(b.job.name, undefined, { numeric: true }))
}

const TONE: Record<WaitLine['tone'], string> = { bad: 'font-medium text-bad-600', warn: 'font-medium text-warn-700', info: 'text-ink-2', muted: 'text-muted' }
const FADE = '[mask-image:linear-gradient(90deg,#000_calc(100%-1.25rem),transparent)]'

export function TileWaitPage() {
  const s = useStore()
  const [pick, setPick] = React.useState<'all' | WaitKind>('all')
  const all = waitingFor(s)
  const n = (k: WaitKind) => all.reduce((x, w) => x + w.lines.filter((l) => l.kind === k).length, 0)
  const total = all.reduce((x, w) => x + w.lines.length, 0)
  const shown = all.map((w) => ({ ...w, lines: w.lines.filter((l) => pick === 'all' || l.kind === pick || (pick === 'short' && l.kind === 'piece')) })).filter((w) => w.lines.length)
  const tap = (k: WaitKind) => () => setPick(pick === k ? 'all' : k)
  return (
    <Page
      bare
      title="Tile"
      sub="What we’re waiting for, on every job"
      top={
        <Bubbles
          items={[
            { key: 'all', label: 'All', count: total, icon: <Layers />, color: 'indigo', on: pick === 'all', onClick: () => setPick('all') },
            { key: 'short', label: 'Short', count: n('short') + n('piece'), icon: <AlertTriangle />, color: 'red', on: pick === 'short', onClick: tap('short') },
            { key: 'coming', label: 'Coming', count: n('coming'), icon: <Truck />, color: 'blue', on: pick === 'coming', onClick: tap('coming') },
            { key: 'notordered', label: 'Not ordered', short: 'To order', count: n('notordered'), icon: <PackageX />, color: 'amber', on: pick === 'notordered', onClick: tap('notordered') },
            { key: 'paperwork', label: 'Paperwork', count: n('paperwork'), icon: <FileText />, color: 'violet', on: pick === 'paperwork', onClick: tap('paperwork') },
          ]}
        />
      }
    >
      <div className="flex flex-col gap-3 pb-6" data-tilewait>
        {shown.length ? shown.map((w) => (
          <section key={w.job.id} className="overflow-hidden rounded-[1rem] border border-line bg-pure shadow-[0_1px_2px_rgba(28,27,24,.03)]" data-tilewait-job={w.job.id}>
            <button type="button" onClick={() => s.open({ t: 'job', id: w.job.id, tab: 'materials' })} className="flex w-full min-w-0 items-baseline gap-3 border-b border-line-2 bg-wash px-4 py-2.5 text-left transition hover:bg-wash-2" data-tilewait-head>
              <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold text-ink">{w.job.name}</span>
              {w.start && <span className="shrink-0 text-[0.8125rem] text-muted">Starts {dayShort(w.start)}</span>}
            </button>
            {w.lines.map((l, i) => (
              <button key={l.key} type="button" onClick={() => s.open(l.open as any)} className={cn('grid min-h-12 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2.5 text-left transition hover:bg-wash', i > 0 && 'border-t border-line-2')} data-tilewait-line={l.kind}>
                <span className={cn('min-w-0 overflow-hidden whitespace-nowrap text-[0.9375rem] text-ink', FADE)}>{l.what}</span>
                <span className={cn('whitespace-nowrap text-right text-[0.84375rem] tnum', TONE[l.tone])} data-tilewait-status>{l.status}</span>
              </button>
            ))}
          </section>
        )) : (
          <EmptyState icon={<PackageSearch />} title={pick === 'all' ? 'Nothing we’re waiting for' : 'None of these right now'} sub={pick === 'all' ? 'Every job’s tile is on site, and nothing is short.' : undefined} />
        )}
      </div>
    </Page>
  )
}

/** a short word for Today and the menu: how many lines are short */
export const shortCount = (s: Store) => waitingFor(s).reduce((x, w) => x + w.lines.filter((l) => l.kind === 'short' || l.kind === 'piece').length, 0)
