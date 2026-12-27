/* Billing — money coming in: deposits, progress bills, change orders, final bills and retainage.
 * Bills are made here and go out from QuickBooks. Every row opens its record. */
import * as React from 'react'
import { Send, Hourglass, CalendarClock, CircleCheckBig, Building2, Layers, TrendingUp } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { QbHeaderStatus } from './qbui'
import { Page, Filter, ClearFilters, Table, Th, Tr, Td, Bubbles, HEAD_ROW, STICKY_HEAD, ROW_H } from '@/tileos/components/ui/page'
import { useSort, sortRows, SortHead, type SortCol } from '@/tileos/components/ui/sort'
import { cn } from '@/tileos/lib/utils'
import { fmtMoney } from '@/tileos/data/model'
import { MONEY_KIND_LABEL, type MoneyItem, type MoneyKind } from '@/tileos/data/work'
import { billingOf, billWhere } from './job/money-tab'
import { EstTag } from './qbestlist'
import { ProgressToolbar, ProgressList } from './progress-page'
import { billsToMake, billTotal, LAST_WEEK } from './progressbill'

type BTab = 'progress' | 'todo' | 'waiting' | 'upcoming' | 'paid' | 'jobs'
/** the same columns as Purchase orders and Estimates: what, who, number, date, where it stands, how much */
const BILL_ROW = 'md:grid md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,1fr)_4rem_9rem_8.25rem_6.5rem] md:items-center md:gap-x-5'

export function BillingPage() {
  const s = useStore()
  /* the week's progress comes first when there's something to bill — it's the billing person's weekly job */
  const [tab, setTab] = React.useState<BTab>(() => (s.route.tab === 'progress' || billsToMake(s).length ? 'progress' : 'todo'))
  const [week, setWeek] = React.useState(LAST_WEEK.key)
  React.useEffect(() => { if (s.route.tab === 'progress') { setTab('progress'); setWeek(LAST_WEEK.key) } }, [s.route])
  const toMake = billsToMake(s)
  const [kind, setKind] = React.useState('all')
  const [job, setJob] = React.useState('all')
  const [q, setQ] = React.useState('')
  const scoped = s.money.filter((m) => (kind === 'all' || m.kind === kind) && (job === 'all' || m.jobId === job) && (!q || `${m.title} ${s.jobs[m.jobId]?.name} ${m.ref || ''}`.toLowerCase().includes(q.toLowerCase())))
  const by = (st: MoneyItem['state']) => scoped.filter((m) => m.state === st)
  const open = (l: MoneyItem[]) => l.reduce((n, m) => n + (m.amount ? m.amount - (m.paid || 0) : 0), 0)
  const so = useSort('billing')
  const list = sortRows(tab === 'jobs' || tab === 'progress' ? [] : by(tab), so.sort, {
    ref: (m) => m.ref, what: (m) => m.title, project: (m) => s.jobs[m.jobId]?.name, client: (m) => s.jobs[m.jobId]?.client, amount: (m) => m.amount || undefined, status: (m) => billWhere(m).word, when: (m) => m.due || m.date,
  })
  const th = (k: string, kind?: SortCol['kind']) => ({ k, sort: so.sort, onSort: so.toggle, kind })
  const jobs = Array.from(new Set(s.money.map((m) => m.jobId))).filter((id) => s.jobs[id])
  const sub: Record<BTab, string> = {
    progress: 'What got installed each week, and what to bill for it',
    todo: `${fmtMoney(open(by('todo')))} ready to bill`,
    waiting: `${fmtMoney(open(by('waiting')))} we’re waiting on`,
    upcoming: 'Opens by itself when the work or approval is in',
    paid: `${fmtMoney(by('paid').reduce((n, m) => n + (m.amount || 0), 0))} received`,
    jobs: 'Installed against billed and paid, per project',
  }
  return (
    <Page
      title="Billing"
      /* a line for every box — the page doesn't jump when you switch */
      sub={sub[tab]}
      /* (Dec 14) QuickBooks as it really is: connected, when it last looked — tap to look now (nothing in the sample) */
      actions={<QbHeaderStatus />}
      top={
        <Bubbles
          arrows
          soft
          items={[
            { key: 'progress', label: 'Progress to bill', count: toMake.length, sub: toMake.length ? fmtMoney(toMake.reduce((n, r) => n + billTotal(r), 0)) : undefined, icon: <TrendingUp />, color: 'teal', on: tab === 'progress', onClick: () => setTab('progress') },
            { key: 'upcoming', label: 'Coming up', count: by('upcoming').length, icon: <CalendarClock />, color: 'slate', on: tab === 'upcoming', onClick: () => setTab('upcoming') },
            { key: 'todo', label: 'To invoice', count: by('todo').length, sub: fmtMoney(open(by('todo'))), icon: <Send />, color: 'amber', on: tab === 'todo', onClick: () => setTab('todo') },
            { key: 'waiting', label: 'Not paid yet', count: by('waiting').length, sub: fmtMoney(open(by('waiting'))), icon: <Hourglass />, color: 'blue', on: tab === 'waiting', onClick: () => setTab('waiting') },
            { key: 'paid', label: 'Paid', count: by('paid').length, icon: <CircleCheckBig />, color: 'green', on: tab === 'paid', onClick: () => setTab('paid') },
            { key: 'jobs', label: 'By project', count: Object.values(s.jobs).filter((j) => billingOf(j).contract > 0).length, icon: <Building2 />, color: 'violet', on: tab === 'jobs', onClick: () => setTab('jobs'), gapBefore: true },
          ]}
        />
      }
      toolbar={
        /* (Dec 10) By project on a phone: its name only, which a phone doesn't show — so no empty line over the list */
        tab === 'progress' ? <ProgressToolbar week={week} onWeek={setWeek} /> : tab === 'jobs' ? <span className="bar-title text-[0.9375rem] font-semibold text-ink" data-bar-phone-empty>Installed, billed and paid · per project</span> : (
          <>
            <span className="bar-title mr-2 text-[0.9375rem] font-semibold text-ink">{{ progress: '', todo: 'To invoice', waiting: 'Not paid yet', upcoming: 'Coming up', paid: 'Paid', jobs: '' }[tab]} <span className="ml-1 text-[0.8125rem] font-semibold text-faint">{list.length}</span></span>
            <Filter icon={<Layers />} label="Type" value={kind} options={(Object.keys(MONEY_KIND_LABEL) as MoneyKind[]).map((k) => ({ key: k, label: MONEY_KIND_LABEL[k] }))} onChange={setKind} />
            <Filter icon={<Building2 />} label="Project" value={job} options={jobs.map((id) => ({ key: id, label: s.jobs[id].name }))} onChange={setJob} width={260} />
            <ClearFilters show={kind !== 'all' || job !== 'all' || !!q} onClear={() => { setKind('all'); setJob('all'); setQ('') }} />
          </>
        )
      }
      /* a phone: the search on top finds a bill by its number too */
      find={tab === 'progress' || tab === 'jobs' ? undefined : { value: q, onChange: setQ, placeholder: 'Search billing' }}
    >
      {tab === 'progress' ? (
        <ProgressList week={week} />
      ) : tab !== 'jobs' ? (
        <div data-billing-list>
          <div className={cn(HEAD_ROW, 'px-5', BILL_ROW, STICKY_HEAD, 'max-md:hidden')}>
            <span><SortHead {...th('project')}>Job</SortHead></span>
            <span><SortHead {...th('what')}>For</SortHead></span>
            <span><SortHead {...th('client')}>Client</SortHead></span>
            <span><SortHead {...th('ref')}>No.</SortHead></span>
            <span><SortHead {...th('when')}>Date</SortHead></span>
            <span><SortHead {...th('status')}>Status</SortHead></span>
            <span className="text-right"><SortHead {...th('amount', 'num')} right>Amount</SortHead></span>
          </div>
          {list.map((m) => {
            const j = s.jobs[m.jobId]
            const w = billWhere(m)
            const left = m.amount && m.paid && m.state !== 'paid' ? m.amount - m.paid : 0
            const when = m.state === 'paid' ? m.date : m.due
            const late = m.state !== 'paid' && m.dueTone === 'bad'
            const money = m.amount ? fmtMoney(left || m.amount) : ''
            return (
              <button key={m.id} type="button" onClick={() => s.open({ t: 'money', id: m.id })} className={cn(ROW_H, 'block w-full border-t border-line-2 px-5 py-2 text-left transition-colors row-hover first:border-t-0 focus-visible:outline-none max-md:px-4 max-md:py-3', BILL_ROW)} data-bill-row={m.id}>
                <span className="min-w-0 break-words text-[0.9375rem] font-medium leading-5 text-ink max-md:hidden">{j?.name}</span>
                <span className="min-w-0 break-words text-[0.875rem] leading-5 text-ink-2 max-md:hidden">{m.title}</span>
                <span className="min-w-0 break-words text-[0.875rem] leading-5 text-ink-2 max-md:hidden">{j?.client}</span>
                <span className="whitespace-nowrap text-[0.875rem] tnum text-muted max-md:hidden">{m.ref || '–'}</span>
                <span className={cn('min-w-0 break-words text-[0.875rem] max-md:hidden', late ? 'font-medium text-bad-600' : 'text-muted')}>{when || '–'}</span>
                <span className="max-md:hidden"><EstTag cat={w.cat} word={w.word} /></span>
                <span className="text-right text-[0.9375rem] font-medium tnum text-ink max-md:hidden">{money || '–'}{left ? <span className="block text-[0.8125rem] font-normal text-muted">of {fmtMoney(m.amount!)}</span> : null}</span>
                <span className="hidden max-md:block">
                  <span className="flex items-start gap-2.5"><span className="min-w-0 flex-1 break-words text-[0.9375rem] font-medium leading-[1.375rem] text-ink">{j?.name}</span>{money && <span className="shrink-0 text-[0.9375rem] font-medium leading-[1.375rem] tnum text-ink">{money}</span>}</span>
                  <span className="mt-1 flex items-center gap-2 text-[0.8125rem] leading-[1.125rem]"><span className="min-w-0 flex-1 break-words text-muted">{[m.title, when].filter(Boolean).join(' · ')}</span><EstTag cat={w.cat} word={w.word} /></span>
                </span>
              </button>
            )
          })}
          {!list.length && <div className="px-5 py-10 text-center text-[0.9375rem] text-muted">{tab === 'todo' ? 'Nothing to invoice. Every bill is out.' : tab === 'waiting' ? 'Nobody owes us anything right now.' : 'Nothing here.'}</div>}
        </div>
      ) : (
        <ByProject />
      )}
    </Page>
  )
}

function ByProject() {
  const s = useStore()
  const so = useSort('billing-projects')
  const rows = sortRows(Object.values(s.jobs).filter((j) => billingOf(j).contract > 0), so.sort, {
    name: (j) => j.name, contract: (j) => billingOf(j).contract + billingOf(j).changes, installed: (j) => billingOf(j).installedPct, billed: (j) => billingOf(j).billedPct, paid: (j) => billingOf(j).paidPct, retainage: (j) => billingOf(j).retainage || undefined, tobill: (j) => billingOf(j).toBill || undefined,
  })
  const th = (k: string, kind?: SortCol['kind']) => ({ k, on: so.sort, onSort: so.toggle, kind })
  return (
    <Table minWidth={860}>
      <thead>
        <tr>
          <Th className="xl:w-[14rem]" sort={th('name')}>Project</Th>
          <Th w="8.5rem" right className="max-md:hidden" sort={th('contract', 'num')}>Contract</Th>
          <Th w="7.5rem" right className="max-md:hidden" sort={th('installed', 'num')}>Installed</Th>
          <Th w="6.75rem" right className="max-md:hidden" sort={th('billed', 'num')}>Billed</Th>
          <Th w="6.75rem" right className="max-lg:hidden" sort={th('paid', 'num')}>Paid</Th>
          <Th w="8rem" right className="max-lg:hidden" sort={th('retainage', 'num')}>Retainage</Th>
          <Th w="7.5rem" right className="max-md:hidden" sort={th('tobill', 'num')}>To bill</Th>
          <Th w="10rem" className="max-lg:hidden">Status</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((j) => {
          const b = billingOf(j)
          return (
            <Tr key={j.id} onClick={() => s.open({ t: 'job', id: j.id, tab: 'money' })}>
              <Td>
                <div className="break-words text-[0.875rem] font-medium text-ink">{j.name}</div>
                <div className="break-words text-[0.78125rem] text-muted">{j.client}<span className="md:hidden"> · {b.installedPct}% in · {b.billedPct}% billed</span></div>
              </Td>
              <Td right className="tnum text-ink max-md:hidden">{fmtMoney(b.contract + b.changes)}</Td>
              <Td right className="tnum max-md:hidden">{b.installedPct}%</Td>
              <Td right className="tnum max-md:hidden">{b.billedPct}%</Td>
              <Td right className="tnum max-lg:hidden">{b.paidPct}%</Td>
              <Td right className="tnum text-muted max-lg:hidden">{b.retainage ? fmtMoney(b.retainage) : ''}</Td>
              <Td right className="tnum max-md:hidden">{b.toBill > 0 ? fmtMoney(b.toBill) : '–'}</Td>
              <Td className="max-lg:hidden"><EstTag cat={b.toBill > 0 ? 'revision' : 'approved'} word={b.toBill > 0 ? 'To bill' : 'Up to date'} /></Td>
            </Tr>
          )
        })}
      </tbody>
    </Table>
  )
}
