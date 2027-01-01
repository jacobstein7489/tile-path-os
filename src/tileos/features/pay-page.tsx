/* Installer pay. (Dec 31, 16:57, Jacob: "every week, instead of the accounting has to send them a WhatsApp and they have to reply how much they billed…
 * check off items… Yaakov is going to see it… and then it moves to Hodi to approve") Pick the week: every installer's bill in it, what he sent, what's
 * approved, whose turn it is. This week, whoever is working and didn't send one is on it too, with one tap to ask him */
import * as React from 'react'
import { HandCoins, Check, ChevronRight, ChevronLeft, ChevronDown, CalendarDays, Eye, Plus } from 'lucide-react'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button, BAR_MAIN } from '@/tileos/components/ui/core'
import { Modal, Pop } from '@/tileos/components/ui/overlay'
import { ListHead } from './winhead'
import { EstTag } from './qbestlist'
import { Page, PX, STICKY_HEAD, HEAD_ROW, EVEN, evenVars } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney } from '@/tileos/data/model'
import { md, TODAY } from '@/tileos/lib/today'
import { dayHere } from '@/lib/wajob'
import { billAsked, billSum } from '@/lib/crewbill'
import { sumOf } from '@/lib/poline'
import { AskBill } from './crewbill-ui'
import { billIsIn } from './qbbill'
import { billCash, billJobs, billStands, billTurn, billWeeks, BILL_TAG, crewWeek, jobsSaid, noBillYet, paidBill, THIS, type CrewWeek } from './crewbills'

type Tone = 'info' | 'warn' | 'bad' | 'ok' | 'neutral'
type WeekTile = { key: string; label: string; tag?: string; tone: Tone; status: string; amount?: number }
const TONE_TXT: Record<Tone, string> = { info: 'text-brand-700', warn: 'text-warn-700', bad: 'text-bad-700', ok: 'text-ok-700', neutral: 'text-muted' }
const TONE_DOT: Record<Tone, string> = { info: 'bg-brand-500', warn: 'bg-warn-500', bad: 'bg-bad-500', ok: 'bg-ok-500', neutral: 'bg-faint' }

/** every week with a bill, this one and the last, oldest first */
export function payWeekTiles(s: Store): WeekTile[] {
  return billWeeks(s).reverse().map((w): WeekTile => {
    const open = w.bills.filter((b) => b.state === 'sent' || b.state === 'checked').length, all = w.bills.length, paid = all > 0 && w.bills.every((b) => b.state === 'paid')
    return { key: w.key, label: w.label, tag: w.tag, tone: open ? 'warn' : !all ? 'neutral' : 'ok', status: open ? `${open} to approve` : !all ? 'No bills' : paid ? 'Paid' : 'Approved', amount: all ? sumOf(w.bills.map((b) => ({ amount: billSum(b) }))) : undefined }
  })
}

const canPut = (s: Store) => ['owner', 'pm', 'office', 'accounting', 'site'].includes(s.role)
export function PayPage() {
  const s = useStore(), tiles = payWeekTiles(s)
  /* it opens where there's something to do: the oldest week with a bill waiting, else this one */
  const [sel, setSel] = React.useState(() => tiles.find((t) => t.tone === 'warn')?.key || THIS())
  const w = tiles.find((t) => t.key === sel) || tiles[tiles.length - 1], rows = crewWeek(s, w.key), bills = rows.flatMap((r) => (r.bill ? [r.bill] : [])), /* (one in QuickBooks is paid there, and marked here by itself) */ toPay = bills.filter((b) => b.state === 'approved' && !billIsIn(b))
  return (
    <Page
      title="Installer pay"
      actions={canPut(s) ? <><Button icon={<Eye />} onClick={() => s.open({ t: 'billpage', crew: rows.find((r) => !r.bill)?.crew })} className="max-sm:flex-1" data-bills-see>What he sees</Button><Button icon={<Plus />} onClick={() => s.open({ t: 'crewbillnew' })} className="max-sm:flex-1" data-billnew-open>Put in a bill</Button></> : undefined}
      toolbar={
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
          <WeekPicker weeks={tiles} value={w.key} onChange={setSel} />
          <span className="ml-auto flex items-center gap-3 text-[0.875rem] text-muted max-md:ml-0 max-md:flex-1">
            <span className="whitespace-nowrap">{bills.length} {bills.length === 1 ? 'bill' : 'bills'}{bills.length > 0 && <>, <b className="font-semibold tnum text-ink max-md:text-[0.9375rem]">{billCash(sumOf(bills.map((b) => ({ amount: billSum(b) }))))}</b></>}</span>
            {toPay.length > 0 && ['owner', 'accounting'].includes(s.role) && <Button variant="primary" icon={<Check />} className={cn(BAR_MAIN, 'max-md:ml-auto')} onClick={() => paidBill(toPay.map((b) => b.id))} data-pay-all>{toPay.length > 1 ? `Mark ${toPay.length} paid` : 'Mark it paid'}</Button>}
          </span>
        </div>
      }
    >
      <div style={WIDE}>
        <div className={cn(HEAD_ROW, 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_7.5rem_7.5rem_8.25rem] gap-x-6 max-lg:hidden', EVEN, PX, STICKY_HEAD)}>
          <span>Installer</span><span>Jobs</span><span className="text-right">He sent</span><span className="text-right">To pay</span><span>Status</span>
        </div>
        {rows.map((r) => <PayRow key={r.bill?.id || r.crew} r={r} />)}
        {!rows.length && <div className={cn('py-10 text-center text-[0.9375rem] text-muted', PX)}>{w.key === THIS() ? 'Nobody has work to bill this week.' : 'No bills that week.'}</div>}
      </div>
    </Page>
  )
}
/** on a wide screen: each column its room, the rest shared evenly */
const WIDE = evenVars([12, 16, 7.5, 7.5, 8.25], { fixedLast: true })
const askedAt = (iso: string) => { const d = dayHere(iso); return d === TODAY ? 'Asked today' : `Asked ${md(d || TODAY)}` }
function PayRow({ r }: { r: CrewWeek }) {
  const s = useStore(), b = r.bill, sent = b ? billAsked(b) : 0, sum = b ? billSum(b) : 0
  const jobs = b ? jobsSaid(billJobs(s, b)) : jobsSaid(r.pos.map((x) => x.job?.name || '').filter(Boolean)), left = sumOf(r.pos.map((x) => ({ amount: x.rest })))
  const open = () => (b ? s.open({ t: 'crewbill', id: b.id }) : s.open({ t: 'crewbillnew', crew: r.crew }))
  /* someone else's turn: whose ("Yakov checks it"), when it fits the tag */
  const his = b && billTurn(s, b) && billTurn(s, b) !== meOf(s.role) ? billStands(s, b) : ''
  const tag = b ? <EstTag cat={BILL_TAG[b.state].cat} word={his && his.length < 18 ? his : BILL_TAG[b.state].word} /> : null
  return (
    <div role="button" aria-label={`${PEOPLE[r.crew].name}. ${b ? 'Open his bill' : 'Put in his bill'}`} tabIndex={0} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open() }} data-pay-row={r.crew} data-pay-state={b?.state || 'none'}
      className={cn('grid min-h-[3.25rem] cursor-pointer grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_7.5rem_7.5rem_8.25rem] items-center gap-3 border-t border-line-2 bg-white py-2 transition-colors first:border-t-0 row-hover max-lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-6 xl:grid-cols-[var(--cols-xl)]', PX)}>
      <span className="flex min-w-0 items-center gap-2.5">
        <Avatar who={r.crew} size={28} />
        <span className="min-w-0"><span className="block break-words text-[0.9375rem] text-ink">{PEOPLE[r.crew].name}</span><span className="block break-words text-[0.8125rem] leading-snug text-muted lg:hidden">{b ? jobs : `${billCash(left)} left to bill`}</span></span>
      </span>
      <span className="min-w-0 break-words text-[0.875rem] leading-snug text-ink-2 max-lg:hidden">{jobs}{!b && <span className="text-muted">, {billCash(left)} left to bill</span>}</span>
      <span className="text-right text-[0.9375rem] tnum text-ink-2 max-lg:hidden">{b ? billCash(sent) : ''}</span>
      <span className="text-right text-[0.9375rem] font-medium tnum text-ink max-lg:hidden">{b ? billCash(sum) : ''}</span>
      {b ? <span className="flex justify-end lg:justify-start"><span className="flex flex-col items-end gap-1 lg:hidden"><span className="text-[0.9375rem] font-medium tnum text-ink">{billCash(sum)}</span>{tag}</span><span className="max-lg:hidden">{tag}</span></span>
        : <span className="flex flex-col items-end gap-1 lg:items-stretch" onClick={(e) => e.stopPropagation()}><AskBill crew={r.crew} size="line" className="h-9 max-sm:h-10" />{r.asked && <span className="text-center text-[0.8125rem] text-muted" data-asked>{askedAt(r.asked)}</span>}</span>}
    </div>
  )
}

/** the week, from a dropdown: newest first, this week on top — arrows step one week */
export function WeekPicker({ weeks, value, onChange }: { weeks: Pick<WeekTile, 'key' | 'label' | 'tag' | 'tone' | 'status' | 'amount'>[]; value: string; onChange: (k: string) => void }) {
  const [open, setOpen] = React.useState(false)
  const i = weeks.findIndex((x) => x.key === value)
  const cur = weeks[i]
  const list = [...weeks].reverse()
  const listRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }), 20)
    return () => window.clearTimeout(t)
  }, [open])
  const step = (d: number) => { const j = i + d; if (j >= 0 && j < weeks.length) onChange(weeks[j].key) }
  return (
    /* (Dec 10) a phone: the whole line, as tall as the filters */
    <div className="flex items-center gap-1 max-md:w-full">
      <button aria-label="Week before" disabled={i <= 0} onClick={() => step(-1)} className="inline-flex h-9 w-8 items-center justify-center rounded-lg text-ink-2 hover:bg-wash disabled:opacity-30 max-md:h-10"><ChevronLeft className="h-4 w-4" /></button>
      <Pop
        open={open}
        onOpenChange={setOpen}
        width={340}
        trigger={
          <button aria-label="Pick a week" className="inline-flex h-9 min-w-[14.375rem] items-center gap-2 rounded-[0.625rem] border border-line bg-white pl-3 pr-2.5 text-left text-[0.875rem] shadow-xs transition hover:border-[#cdc7bc] max-md:h-auto max-md:min-h-10 max-md:min-w-0 max-md:flex-1 max-md:border-[#d9d3c9] max-md:py-1.5">
            {/* (a phone: no mark — the week's whole name has the room, on one line) */}
            <CalendarDays className="h-4 w-4 shrink-0 text-faint max-sm:hidden" />
            {/* a narrow phone: it wraps, never cut with "…" */}
            <span className="min-w-0 flex-1 truncate font-semibold text-ink max-md:whitespace-normal max-md:leading-snug">{cur.label}{cur.tag ? <span className="font-normal text-muted"> · {cur.tag}</span> : null}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-faint" />
          </button>
        }
      >
        <div ref={listRef} role="listbox" aria-label="Weeks" className="scroll-soft -m-4 max-h-[min(22.5rem,60vh)] overflow-y-auto p-1.5">
          {list.map((x) => {
            const on = x.key === value
            return (
              <button key={x.key} role="option" aria-selected={on} onClick={() => { onChange(x.key); setOpen(false) }} className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors', on ? 'bg-brand-50' : 'hover:bg-wash')}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[0.875rem] font-semibold text-ink">{x.label}{x.tag && <span className="font-normal text-muted"> · {x.tag}</span>}</span>
                  <span className={cn('mt-0.5 flex items-center gap-1.5 text-[0.78125rem] font-medium', TONE_TXT[x.tone])}><span className={cn('h-1.5 w-1.5 rounded-full', TONE_DOT[x.tone])} />{x.status}</span>
                </span>
                {x.amount != null && <span className="shrink-0 text-[0.875rem] font-semibold tnum text-ink">{fmtMoney(x.amount)}</span>}
                {on ? <Check className="h-4 w-4 shrink-0 text-brand-600" strokeWidth={2.5} /> : <span className="w-4 shrink-0" />}
              </button>
            )
          })}
        </div>
      </Pop>
      <button aria-label="Week after" disabled={i >= weeks.length - 1} onClick={() => step(1)} className="inline-flex h-9 w-8 items-center justify-center rounded-lg text-ink-2 hover:bg-wash disabled:opacity-30 max-md:h-10"><ChevronRight className="h-4 w-4" /></button>
    </div>
  )
}

/* ================= this week's bills, asked for (from Today) ================= */
/** whoever is working and didn't send one: one tap each, his WhatsApp opens with it written */
export function PayWeekModal({ level }: { level: number }) {
  const s = useStore(), list = noBillYet(s)
  return (
    <Modal level={level} size="md" onClose={s.close} title="This week’s bills" inlineClose header={<ListHead kind={{ icon: <HandCoins />, label: 'Installer pay' }} title={list.length ? `Ask for this week’s ${list.length === 1 ? 'bill' : `${list.length} bills`}` : 'Everybody sent his bill'} sub="His WhatsApp opens with it written. He checks off his work on his page." />}
      footer={<div className="flex w-full items-center justify-end gap-2.5">{list[0] && <Button icon={<Eye />} onClick={() => s.open({ t: 'billpage', crew: list[0].crew })} className="max-sm:flex-1" data-bills-see>What he sees</Button>}<Button onClick={() => { s.closeAll(); s.go({ page: 'pay' }) }} className="max-sm:flex-1">All the bills</Button></div>}>
      <div className="-mx-6 -my-5 max-sm:-mx-4" data-bills-ask={list.length}>
        {list.map((r) => (
          <div key={r.crew} className="flex items-center gap-3 border-t border-line-2 px-6 py-3 first:border-t-0 max-sm:px-4" data-bills-ask-row={r.crew}>
            <Avatar who={r.crew} size={30} />
            <span className="min-w-0 flex-1"><span className="block break-words text-[0.9375rem] font-medium leading-snug text-ink">{PEOPLE[r.crew].name}</span><span className="block break-words text-[0.8125rem] leading-snug text-muted">{r.asked ? askedAt(r.asked) : jobsSaid(r.pos.map((x) => x.job?.name || '').filter(Boolean))}</span></span>
            <AskBill crew={r.crew} size={r.asked ? 'line' : undefined} />
          </div>
        ))}
        {!list.length && <div className="px-6 py-8 text-center text-[0.9375rem] text-muted">Nothing to ask for.</div>}
      </div>
    </Modal>
  )
}
