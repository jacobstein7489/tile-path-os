/* (Dec 14, Jacob: "reports — financial, sales, pipeline, profit margins… a full suite") Reports → Profit: what each
 * project made. What it comes to, what was invoiced (QuickBooks), what it cost (every bill and check in QuickBooks
 * that says it's for that job: the installers', the materials', the rest), the margin, and the installers' share of
 * it (the company's rule: about half). Where QuickBooks and Tile OS don't agree, the line says so. Tap a project: its
 * costs, bill by bill. Whoever sees Billing sees it. */
import * as React from 'react'
import { Building2, CircleDollarSign, HardHat, RefreshCw, TriangleAlert, Wallet } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { Page, Table, Th, Tr, Td, EmptyRow, Bubbles, GroupRow } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { useBooks, readBooks, jobsMoney, money, COST_WORD, type JobMoney, type CostKind } from './reportsdata'

const WHY: Record<string, string> = {
  notconnected: 'QuickBooks isn’t connected. Settings → QuickBooks → Connect QuickBooks.',
  reconnect: 'QuickBooks needs connecting again. Settings → QuickBooks.',
  nokeys: 'QuickBooks isn’t connected. Settings → QuickBooks → Connect QuickBooks.',
  offline: 'Couldn’t reach QuickBooks just now. Try again in a minute.',
}
const clock = (at: number) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const pctWord = (n: number | null) => (n == null ? '' : `${n}%`)
/** the installers' share over the rule (about half, give or take a little): red */
const OVER = 55

export function ReportsPage() {
  const s = useStore()
  const { books, reading, why } = useBooks()
  const [view, setView] = React.useState<'all' | 'low' | 'installer' | 'diff'>('all')
  const [q, setQ] = React.useState('')
  const live = !!REAL.qb?.bills
  /* read when the page opens (QuickBooks connected), unless it was read in the last hour */
  React.useEffect(() => { if (live && (!books || Date.now() - books.at > 60 * 60_000)) void readBooks() }, [live]) // eslint-disable-line react-hooks/exhaustive-deps
  const { rows, loose } = jobsMoney(s, books)
  const name = (r: JobMoney) => s.jobs[r.jobId]?.name || ''
  /* what it made is known for the ones linked to QuickBooks; the rest: what Tile OS billed, under them */
  const linked = rows.filter((r) => r.linked)
  const unlinked = rows.filter((r) => !r.linked)
  const low = linked.filter((r) => (r.margin ?? 0) < 0)
  const over = linked.filter((r) => (r.installerPct || 0) > OVER)
  const diffs = linked.filter((r) => r.diff)
  const found = (r: JobMoney) => !q.trim() || `${name(r)} ${s.jobs[r.jobId]?.client || ''}`.toLowerCase().includes(q.trim().toLowerCase())
  const shown = (view === 'low' ? low : view === 'installer' ? over : view === 'diff' ? diffs : linked).filter(found).sort((a, b) => (a.marginPct ?? 999) - (b.marginPct ?? 999))
  const rest = view === 'all' ? unlinked.filter(found).sort((a, b) => b.billedHere - a.billedHere) : []
  const base = linked.reduce((n, r) => n + (r.invoiced ?? r.billedHere), 0)
  const cost = linked.reduce((n, r) => n + r.cost.total, 0)
  const made = base - cost
  const pick = (k: typeof view) => () => setView(view === k ? 'all' : k)
  return (
    <Page
      title="Reports"
      sub={books ? `Profit by project · from QuickBooks, read ${clock(books.at)}` : 'Profit by project'}
      find={{ value: q, onChange: setQ, placeholder: 'Search projects' }}
      actions={live ? <Button icon={<RefreshCw className={cn(reading && 'animate-spin')} />} onClick={() => void readBooks()} disabled={reading} data-books-read>{reading ? 'Reading QuickBooks…' : 'Read QuickBooks again'}</Button> : undefined}
      top={
        <Bubbles
          items={[
            { key: 'all', label: 'Made so far', count: books ? `${money(made)}${base > 0 ? ` · ${Math.round((made / base) * 100)}%` : ''}` : '—', icon: <CircleDollarSign />, color: 'green', on: view === 'all', onClick: () => setView('all') },
            { key: 'low', label: 'Losing money', count: low.length, icon: <TriangleAlert />, color: 'red', on: view === 'low', onClick: pick('low'), gapBefore: true },
            { key: 'installer', label: `Installers over ${OVER}%`, count: over.length, icon: <HardHat />, color: 'amber', on: view === 'installer', onClick: pick('installer') },
            { key: 'diff', label: 'QuickBooks differs', count: diffs.length, icon: <Building2 />, color: 'slate', on: view === 'diff', onClick: pick('diff') },
          ]}
        />
      }
    >
      {(why || (!live && !books)) && (
        <div className="mb-3 rounded-xl bg-wash px-4 py-3 text-[0.9375rem] text-ink-2" data-books-why={why || 'notconnected'}>{WHY[why || 'notconnected'] || 'QuickBooks said no. Try again in a minute.'}{!books && ' Till then, Tile OS’s own numbers.'}</div>
      )}
      <Table minWidth={980}>
        <thead>
          <tr>
            {/* a phone: the project and what it made — the rest in its window */}
            <Th className="xl:w-[18rem]">Project</Th>
            <Th w="8.5rem" right className="max-md:hidden">Comes to</Th>
            <Th w="8.5rem" right className="max-md:hidden">Invoiced</Th>
            <Th w="8.5rem" right className="max-lg:hidden">Installers</Th>
            <Th w="8.5rem" right className="max-lg:hidden">Materials</Th>
            <Th w="8rem" right className="max-md:hidden">Cost</Th>
            <Th right className="w-[9rem] max-md:w-[7rem]">Made</Th>
          </tr>
        </thead>
        <tbody>
          {reading && !books && <GroupRow label="Reading QuickBooks…" colSpan={7} phoneSpan={2} />}
          {[...shown, ...rest].map((r, i) => (
            <React.Fragment key={r.jobId}>
            {i === shown.length && <GroupRow label={books ? 'Not linked to QuickBooks · what Tile OS billed' : 'What Tile OS billed'} count={rest.length} colSpan={7} phoneSpan={2} />}
            <Tr onClick={() => s.open({ t: 'jobprofit', jobId: r.jobId })}>
              <Td>
                <div className="break-words text-[0.9375rem] text-ink" data-profit-row={r.jobId}>{name(r)}</div>
                <div className={cn('break-words text-[0.8125rem]', r.diff ? 'text-bad-600' : 'text-muted')} data-profit-sub>{r.diff || s.jobs[r.jobId]?.client}</div>
              </Td>
              <Td right className="tnum max-md:hidden">{r.worth ? money(r.worth) : ''}</Td>
              <Td right className="tnum max-md:hidden">{money(r.invoiced ?? r.billedHere)}{r.invoiced == null && <span className="block text-[0.6875rem] leading-none text-faint">in Tile OS</span>}</Td>
              <Td right className={cn('tnum max-lg:hidden', (r.installerPct || 0) > OVER && 'font-semibold text-bad-600')}>{r.cost.installer ? money(r.cost.installer) : ''}{r.installerPct != null && <span className="block text-[0.6875rem] leading-none text-faint" data-profit-installer-pct>{r.installerPct}%</span>}</Td>
              <Td right className="tnum max-lg:hidden">{r.cost.materials ? money(r.cost.materials) : ''}</Td>
              <Td right className="tnum max-md:hidden">{r.cost.total ? money(r.cost.total) : ''}</Td>
              <Td right className={cn('tnum font-semibold', (r.margin ?? 0) < 0 ? 'text-bad-600' : 'text-ink')}>{r.margin != null ? <span data-profit-made={r.margin}>{money(r.margin)}<span className="block text-[0.6875rem] font-normal leading-none text-faint">{pctWord(r.marginPct)}</span></span> : <span className="font-normal text-faint">—</span>}</Td>
            </Tr>
            </React.Fragment>
          ))}
          {!shown.length && !rest.length && !reading && (
            <EmptyRow colSpan={7} phoneSpan={2} title={rows.length ? 'Nothing here' : 'No project with money on it yet'} sub={rows.length ? 'Try another one on top.' : live ? 'Once projects are billed, or QuickBooks has bills for them, they show here.' : 'Connect QuickBooks to see what each project cost.'} />
          )}
          {books && loose.total > 0 && view === 'all' && !q.trim() && (
            <Tr onClick={() => s.open({ t: 'jobprofit', jobId: '' })}>
              <Td><div className="text-[0.9375rem] text-ink-2" data-profit-loose>Not on a project</div><div className="text-[0.8125rem] text-muted">Bills and checks that don’t say which job</div></Td>
              <Td right className="max-md:hidden" />
              <Td right className="max-md:hidden" />
              <Td right className="tnum max-lg:hidden">{loose.installer ? money(loose.installer) : ''}</Td>
              <Td right className="tnum max-lg:hidden">{loose.materials ? money(loose.materials) : ''}</Td>
              <Td right className="tnum max-md:hidden">{money(loose.total)}</Td>
              <Td right className="tnum text-muted">{money(-loose.total)}</Td>
            </Tr>
          )}
        </tbody>
      </Table>
    </Page>
  )
}

/** one project's money: what it comes to, invoiced, paid; each cost, bill by bill — the installers', the materials',
 *  the rest. No project (''): the bills and checks that don't say which job */
export function JobProfitModal({ jobId, level }: { jobId: string; level: number }) {
  const s = useStore()
  const { books } = useBooks()
  const { rows, looseLines, loose } = jobsMoney(s, books)
  const r = rows.find((x) => x.jobId === jobId)
  const job = jobId ? s.jobs[jobId] : undefined
  const lines = jobId ? r?.lines || [] : looseLines.sort((a, b) => b.amount - a.amount).slice(0, 200)
  const kinds: CostKind[] = ['installer', 'materials', 'other']
  const line = (label: string, value: string, tone?: string, attr?: string) => (
    <div className="flex items-baseline justify-between gap-4 border-t border-line-2 py-2.5 first:border-t-0" {...(attr ? { [attr]: '' } : {})}>
      <span className="text-[0.9375rem] text-ink-2">{label}</span>
      <span className={cn('tnum text-[0.9375rem] font-semibold', tone || 'text-ink')}>{value}</span>
    </div>
  )
  return (
    <Modal level={level} size="md" onClose={s.close} title={job ? job.name : 'Not on a project'} sub={job ? job.client : 'Bills and checks in QuickBooks that don’t say which job. Put the job on them in QuickBooks and they come to it.'}>
      <div className="flex flex-col gap-4" data-profit-window={jobId || 'loose'}>
        {r && (
          <div className="rounded-xl border border-line bg-white px-4 py-1">
            {r.worth > 0 && line('Comes to', money(r.worth))}
            {line(r.invoiced == null ? 'Billed (Tile OS)' : 'Invoiced in QuickBooks', money(r.invoiced ?? r.billedHere))}
            {r.open != null && r.open >= 1 && line('Still to be paid', money(r.open), 'text-warn-700')}
            {line('Cost so far', money(r.cost.total))}
            {r.margin != null ? line('Made so far', `${money(r.margin)}${r.marginPct != null ? ` · ${r.marginPct}%` : ''}`, r.margin < 0 ? 'text-bad-600' : 'text-[#2c8a5b]', 'data-profit-window-made') : line('Made so far', 'Link it to QuickBooks to see', 'text-muted')}
            {r.installerPct != null && line('Installers’ share', `${r.installerPct}%`, r.installerPct > OVER ? 'text-bad-600' : undefined)}
            {r.pos > 0 && line('Installer POs in QuickBooks', money(r.pos))}
          </div>
        )}
        {r?.diff && <div className="rounded-xl bg-bad-50 px-4 py-3 text-[0.875rem] text-bad-700" data-profit-diff>{r.diff} billed. One of them is missing an invoice, or one went to another customer.</div>}
        {!jobId && line('All of them', money(loose.total))}
        {kinds.map((k) => {
          const ls = lines.filter((l) => l.kind === k)
          if (!ls.length) return null
          return (
            <section key={k} data-profit-kind={k}>
              <div className="flex items-baseline justify-between px-1 pb-1.5 text-[0.8125rem] font-semibold text-muted"><span>{COST_WORD[k]}</span><span className="tnum">{money(ls.reduce((n, l) => n + l.amount, 0))}</span></div>
              <div className="overflow-hidden rounded-xl border border-line bg-white">
                {ls.map((l) => (
                  <div key={l.id} className="flex items-baseline gap-3 border-t border-line-2 px-4 py-2 first:border-t-0" data-profit-line>
                    <span className="min-w-0 flex-1"><span className="block text-[0.875rem] text-ink">{l.vendor}</span><span className="block break-words text-[0.75rem] text-muted">{[l.doc, l.date, l.desc].filter(Boolean).join(' · ')}</span></span>
                    <span className="tnum shrink-0 text-[0.875rem] text-ink">{money(l.amount)}</span>
                  </div>
                ))}
              </div>
            </section>
          )
        })}
        {!lines.length && <div className="rounded-xl bg-wash px-4 py-3 text-[0.875rem] text-muted"><Wallet className="mr-1.5 inline h-4 w-4 align-[-0.15em]" />{books ? 'No bill or check in QuickBooks says it’s for this job.' : 'QuickBooks isn’t read yet.'}</div>}
      </div>
    </Modal>
  )
}
