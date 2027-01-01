/* (Dec 31, 16:57, Jacob: "Yaakov is going to see it, review it. He can put in comments, reject, approve. And then it moves to Hodi to approve, like such a
 * flow") An installer's bill in its window: whose it is, his PO's money on the green, beside it every line he checked off. A line is approved unless it's
 * unticked; tapped, it's for less, or has a few words he reads. One main button: on to whoever approves it, approved, paid. The same window for
 * Yakov, for Hudy, and for the admin.
 * And the office's own way in: put one in for him (he said it on WhatsApp), or what was billed before this was here */
import * as React from 'react'
import { Check, Undo2, Reply, ChevronDown, Clock, Copy, Eye, Mail, Send, Trash2, HandCoins, MessageCircle, MoreHorizontal, BookCheck } from 'lucide-react'
import { useStore, meOf } from '@/tileos/store'
import { Avatar, Button, SegmentTabs, TextInput } from '@/tileos/components/ui/core'
import { Menu, MenuItem } from '@/tileos/components/ui/overlay'
import { askDelete } from '@/tileos/components/ui/sure'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { md, TODAY } from '@/tileos/lib/today'
import { dayHere } from '@/lib/wajob'
import { PEOPLE, CREWS, fmtMoney, type PersonKey } from '@/tileos/data/model'
import { addDaysIso } from '@/tileos/data/calendar'
import { payFor, sumOf } from '@/lib/poline'
import { areaParts, byFloor, underFloor } from '@/lib/estheads'
import { billAsked, billSum, byJob, muchSaid, nowOf, payOf, PARTS, weekSaid, type BillLine, type CrewBill, type Left } from '@/lib/crewbill'
import { EstTag } from './qbestlist'
import { Say, SumBar, SumRow, WorkCard } from './greenwin'
import { noLink } from './pocheck'
import { PoShell } from './poview'
import { phoneOf } from './ordered'
import { SendButton, type OwnMsg } from './ownwa'
import { Gets, still, type Seen } from './sendpo'
import { useWorkPage } from './hispage'
import { weekPay } from './pay'
import { PayDays } from './paydays'
import { isOff } from './active'
import { allSubs } from '@/tileos/data/directory'
import { copyText } from '@/tileos/lib/share'
import { showPop } from '@/tileos/lib/pop'
import { crewPageMail, emailWork, mailLive } from './mailout'
import { addBill, askWords, pageSays, pageWords, backWords, billCash, billChecker, billPayer, billStands, billTurn, BILL_TAG, deleteBill, hisPos, markBill, okBill, paidBill, passBill, returnBill, THIS, unpassBill, type HisPo } from './crewbills'
import { billGoing, billIsIn, billsGoIn, billsLive, pickBillVendor, pushBill } from './qbbill'
import { NO_VENDOR, OFFLINE, vendorChoices } from './qbpo'
import { SearchSelect } from '@/tileos/components/ui/select'

const pctOf = (n: number, of: number) => (n / (of || 1)) * 100
const short = (k?: string) => (k && PEOPLE[k as PersonKey]?.short) || 'The office'
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const when = (iso: string) => `${md(dayHere(iso) || TODAY)}, ${clock(iso)}`
/** his page for his bills: always the same link */
export function useBillLink(crew?: string): string | undefined {
  const [got, setGot] = React.useState<{ crew: string; url: string }>()
  /* (the links go to the published site: not there yet, there's no link, and pressing says why) */
  React.useEffect(() => { let on = true; if (crew && REAL.billLink) void Promise.all([REAL.billLink(crew), REAL.pagesLive?.() ?? true]).then(([url, live]) => { if (on && url && live) setGot({ crew, url }) }); return () => { on = false } }, [crew])
  return got?.crew === crew ? got?.url : undefined
}
/** his own page, on the side that says what's left for him: always the same link */
function useHisLink(crew?: string): string | undefined {
  const [got, setGot] = React.useState<{ crew: string; url: string }>()
  React.useEffect(() => { let on = true; if (crew && REAL.listLink) void Promise.all([REAL.listLink(crew), REAL.pagesLive?.() ?? true]).then(([url, live]) => { if (on && url && live) setGot({ crew, url }) }); return () => { on = false } }, [crew])
  return got?.crew === crew ? got?.url : undefined
}
/** the button that asks him for this week's bill: his WhatsApp opens with it written, his page in it */
export function AskBill({ crew, className, size }: { crew: PersonKey; className?: string; size?: 'line' }) {
  const s = useStore(), link = useBillLink(crew), phone = phoneOf(s, crew)
  const msg: OwnMsg | undefined = link && phone ? { name: short(crew), phone, text: askWords(crew, link), mark: { t: 'bill', crew } } : undefined
  /* no number for him: his page asks for it */
  return <SendButton msg={msg} alone variant={size === 'line' ? 'secondary' : 'primary'} go={() => (phone ? void noLink() : s.open({ t: 'sub', id: crew }))} icon={phone ? <MessageCircle /> : undefined} className={className} data-ask-bill={crew}>{phone ? 'Ask him' : 'Add number'}</SendButton>
}

/** on the green: whose, one at a time */
function WhoList({ list, on, onPick }: { list: { crew: PersonKey; words: string }[]; on?: PersonKey; onPick: (c: PersonKey) => void }) {
  return (
    <div role="radiogroup" aria-label="Whose" className="flex flex-col gap-1">
      {list.map((y) => (
        <button key={y.crew} type="button" role="radio" aria-checked={y.crew === on} onClick={() => onPick(y.crew)} data-bill-who={y.crew}
          className={cn('flex w-full items-center gap-3 rounded-[0.875rem] px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60', y.crew === on ? 'on-paper bg-[#f7f4ed] shadow-[0_0.375rem_1.25rem_-0.5rem_rgba(0,0,0,.35)]' : 'hover:bg-white/[.07]')}>
          <span className="on-paper inline-flex shrink-0"><Avatar who={y.crew} size={30} /></span>
          <span className="min-w-0 flex-1"><span className="block break-words text-[0.9375rem] font-semibold leading-snug text-ink">{PEOPLE[y.crew].name}</span><span className="block text-[0.8125rem] leading-snug text-muted">{y.words}</span></span>
        </button>
      ))}
    </div>
  )
}
/** under his name: how much is left for him to bill, what's left to fix */
const whoSaid = (s: ReturnType<typeof useStore.getState>, c: PersonKey) => { const rest = hisPos(s, c).reduce((n, x) => n + x.rest, 0), n = s.punch.filter((p) => p.owner === c && ['open', 'working'].includes(p.status)).length; return [rest ? `${billCash(rest)} left to bill` : '', n ? `${n} to fix` : ''].filter(Boolean).join(', ') || 'Nothing left' }
/* ================= what he gets ================= */
/** his page both ways: what's left for him, and his bill */
type Side = 'work' | Exclude<Seen, 'mail'>
function useHisPages(crew: PersonKey, bills: boolean, seen: Side) {
  const s = useStore(), he = short(crew), his = s.bills.filter((b) => b.crew === crew && !b.before), on = his.filter((b) => b.state === 'sent' || b.state === 'back').sort((a, b) => b.at.localeCompare(a.at))[0], pos = hisPos(s, crew, on?.id)
  const [draw, setDraw] = React.useState<typeof import('@/lib/billpage').renderBills>()
  React.useEffect(() => { let live = true; void import('@/lib/billpage').then((m) => { if (live) setDraw(() => m.renderBills) }); return () => { live = false } }, [])
  const w = useWorkPage(s, crew, he, bills)
  return seen === 'work' ? still(w.html) : draw ? still(draw({
    tabs: { work: '#', bill: '#' }, left: w.work.left, name: he, week: weekSaid(THIS()), checker: short(billChecker(s)), jobs: pos.map((x) => ({ po: x.p.id, jobId: x.p.jobId, name: x.job?.name || 'His job', link: '#', total: x.total, left: x.left })),
    wait: s.ipos.filter((p) => p.crew === crew && p.status === 'Sent').map((p) => ({ name: s.jobs[p.jobId]?.name || 'His job' })), open: on,
    past: his.filter((b) => b !== on).sort((a, b) => b.at.localeCompare(a.at)).map((b) => ({ ...b, said: weekSaid(b.week) })), nameOf: Object.fromEntries(s.ipos.filter((p) => p.crew === crew).map((p) => [p.jobId, s.jobs[p.jobId]?.name || 'His job'])),
  })) : ''
}
const TABS_PAGE = 'max-sm:!flex max-sm:[&>button]:flex-1'
/** (Jan 1, 12:33, Jacob: "I gotta set them up with their login so they can see all their billing, their POs, their tasks") every installer and his own
 *  page: who has it, who opened it. One press sends it to him, and the next one who doesn't have it is up */
export function HisPagesModal({ crew: crew0, level }: { crew?: PersonKey; level: number }) {
  const s = useStore(), [all] = React.useState(() => { const on = allSubs().map((x) => x.crew as PersonKey).filter((c) => PEOPLE[c] && !isOff(s, 'crew', c)), busy = (c: PersonKey) => s.ipos.some((p) => p.crew === c && p.status !== 'Rejected') || s.bookings.some((b) => b.crew === c && b.end >= TODAY); return [...on.filter(busy), ...on.filter((c) => !busy(c))] })
  const sentAt = (c: PersonKey) => s.rules.pageSent?.[c], mem = (c: PersonKey) => s.team.find((m) => m.key === c), emailOf = (c: PersonKey) => { const e = (mem(c)?.email || '').trim(); return /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(e) ? e : '' }
  const reach = (c: PersonKey) => !!phoneOf(s, c) || !!emailOf(c), [crew, setCrew] = React.useState<PersonKey>(crew0 || all.find((c) => !sentAt(c) && reach(c)) || all[0])
  const he = short(crew), link = useHisLink(crew), phone = phoneOf(s, crew), email = emailOf(crew), bills = s.ipos.some((p) => p.crew === crew && ['Accepted', 'Sent'].includes(p.status)), waits = s.ipos.some((p) => p.crew === crew && p.status === 'Sent')
  const [look, setLook] = React.useState<Side>('work'), seen: Side = look === 'page' && !bills ? 'work' : look, html = useHisPages(crew, bills, seen), [busy, setBusy] = React.useState(false)
  const url = link || 'https://cobblestone.lovable.app/l/his.page', words = pageWords(crew, url, waits), msg: OwnMsg | undefined = link && phone ? { name: he, phone, text: words, mark: { t: 'page', crew } } : undefined
  const left = all.filter((c) => !sentAt(c)).length
  const said = (c: PersonKey) => { const at = sentAt(c), m = mem(c)?.opened; return m ? `Opened ${md(dayHere(m) || TODAY)}` : at ? `Sent ${md(dayHere(at) || TODAY)}, not opened yet` : reach(c) ? 'Not sent yet' : 'No number yet' }
  /* (not in the same breath as the press: his chat opens with the link that's there then) */
  const next = () => window.setTimeout(() => { const t = useStore.getState(), c = all.find((x) => x !== crew && !t.rules.pageSent?.[x] && (phoneOf(t, x) || emailOf(x))); if (c) setCrew(c) }, 900)
  const mail = async () => {
    if (!email || busy) return
    if (REAL.cloud && !link) return void noLink()
    setBusy(true); const ok = await emailWork([email], crewPageMail(s, { first: he, say: pageSays(waits), link: url })); setBusy(false)
    if (!ok) { showPop({ title: 'The email didn’t go', sub: mailLive() ? 'Try again in a minute.' : 'Email isn’t set up yet: Settings, Email.', tone: 'warn' }); return }
    s.commit((st) => { st.rules.pageSent = { ...(st.rules.pageSent || {}), [crew]: new Date().toISOString() } }, `Emailed to ${he}`, { undo: false }); next()
  }
  const list = <WhoList list={all.map((c) => ({ crew: c, words: said(c) }))} on={crew} onPick={setCrew} />
  return (
    <PoShell level={level} size="est" onClose={s.close} name="Installers’ pages" sub={left ? `${left} to send. There’s no password: the link is theirs alone` : 'Everyone has his. Always the same link'} title={`What ${he} sees`} always side={list} top={list}
      tools={<SegmentTabs value={seen} onChange={setLook} items={[{ key: 'work', label: 'His work' }, ...(bills ? [{ key: 'page' as const, label: 'His bill' }] : []), { key: 'wa', label: 'WhatsApp' }]} className={TABS_PAGE} />}
      footer={
        <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap" data-his-pages={crew}>
          {link && <Button variant="ghost" icon={<Copy />} onClick={() => void copyText(link)} className="mr-auto max-sm:hidden" data-his-copy>Copy the link</Button>}
          {email && <Button variant={phone ? 'secondary' : 'primary'} icon={<Mail />} disabled={busy} onClick={() => void mail()} className="max-sm:flex-1" data-his-mail>{busy ? 'Sending' : phone ? 'Email it' : `Email it to ${he}`}</Button>}
          {phone ? <span className="contents" onClickCapture={msg ? next : undefined}><SendButton msg={msg} alone go={() => void noLink()} icon={<Send />} className="max-sm:flex-1" data-his-send>{sentAt(crew) ? `Send to ${he} again` : `Send to ${he}`}</SendButton></span>
            : <Button variant={email ? 'secondary' : 'primary'} onClick={() => s.open({ t: 'installerform', id: crew })} className="max-sm:flex-1" data-his-number>Add his number</Button>}
        </div>
      }>
      <Gets seen={seen === 'wa' ? 'wa' : 'page'} name={he} html={html} goes={{ text: words, form: 'po', mail: { subject: '', html: '' } }} phone={phone || ''} full={PEOPLE[crew]?.name || he} project="His page" />
    </PoShell>
  )
}
/** (the way he likes to look before anything goes: "I want to see what it looks like on his end") his own page as it is now, and the message that asks him
 *  for the bill */
export function BillPageModal({ crew: crew0, side, level }: { crew?: PersonKey; /** opened on his work */ side?: Side; level: number }) {
  const s = useStore(), has = (c: PersonKey) => s.ipos.some((p) => p.crew === c && ['Accepted', 'Sent'].includes(p.status)), on1 = (c: PersonKey) => hisPos(s, c).length || s.punch.some((p) => p.owner === c && ['open', 'working'].includes(p.status))
  const all = Array.from(new Set([...(crew0 ? [crew0] : []), ...CREWS, ...s.ipos.map((p) => p.crew)])).filter((c) => PEOPLE[c] && (c === crew0 || (!isOff(s, 'crew', c) && on1(c))))
  const [crew, setCrew] = React.useState<PersonKey>(crew0 || all[0]), he = short(crew), link = useBillLink(crew), [look, setSeen] = React.useState<Side>(side || 'page'), bills = has(crew), seen: Side = bills ? look : 'work'
  const html = useHisPages(crew, bills, seen)
  const url = link || 'https://cobblestone.lovable.app/p/b.his'
  return (
    <PoShell level={level} size="est" onClose={s.close} name={PEOPLE[crew]?.name || he} sub="Always the same link, every week" title={`What ${he} sees`} always tools={bills ? <SegmentTabs value={seen} onChange={setSeen} items={[{ key: 'work', label: 'His work' }, { key: 'page', label: 'His bill' }, { key: 'wa', label: 'WhatsApp' }]} className={TABS_PAGE} /> : undefined}
      side={<WhoList list={all.map((c) => ({ crew: c, words: whoSaid(s, c) }))} on={crew} onPick={setCrew} />}
      footer={<div className="flex w-full items-center justify-end gap-2.5"><Button onClick={s.close} className="max-sm:flex-1">Close</Button>{bills && <AskBill crew={crew} className="max-sm:flex-1" />}</div>}>
      <Gets seen={seen === 'work' ? 'page' : seen} name={he} html={html} goes={{ text: askWords(crew, url), form: 'po', mail: { subject: '', html: '' } }} phone={phoneOf(s, crew) || ''} full={PEOPLE[crew]?.name || he} project="His bill" />
    </PoShell>
  )
}

/* ================= one bill ================= */
/** his PO's money: billed before, this bill, what's left after it */
function PoMoney({ x, now }: { x: HisPo; now: number }) {
  const s = useStore(), after = Math.max(0, Math.round((x.total - x.did - now) * 100) / 100)
  return (
    <div data-bill-po={x.p.id}>
      <button type="button" onClick={() => s.open({ t: 'ipo', id: x.p.id })} className="flex w-full items-baseline justify-between gap-3 text-left text-[0.9375rem] font-semibold text-ink underline-offset-2 hover:underline"><span className="min-w-0 break-words">{x.job?.name || 'His PO'}</span><span className="shrink-0 font-normal text-muted">{x.p.id}</span></button>
      <SumBar className="mb-3 mt-2.5" parts={[{ pct: pctOf(x.did, x.total), color: '#7fae95' }, { pct: pctOf(now, x.total), color: '#d9b45a' }]} />
      <dl className="m-0 flex flex-col gap-1.5">
        <SumRow k="The PO" v={billCash(x.total)} />
        <SumRow k="Billed before" v={billCash(x.did)} dot="#7fae95" />
        <SumRow k="This bill" v={billCash(now)} dot="#d9b45a" />
        <SumRow k="Left after it" v={billCash(after)} strong />
      </dl>
    </div>
  )
}
/** one line he checked off. can: it's looked over right here */
function BillRow({ b, l, can, open, onOpen }: { b: CrewBill; l: BillLine; can: boolean; open: boolean; onOpen: () => void }) {
  const x = nowOf(l), cut = !!l.no || x.amount !== l.amount, much = muchSaid(l), room = l.room ? areaParts(l.room).name : l.extra ? 'Not on the PO' : ''
  const [n, setN] = React.useState(''), [say, setSay] = React.useState(l.say || '')
  React.useEffect(() => { setN(String(l.of ? l.nowN ?? l.n ?? '' : l.now ?? l.amount)); setSay(l.say || '') }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = () => {
    const v = Math.round((Number(n.replace(/[^\d.]/g, '')) || 0) * 100) / 100
    if (!v) { markBill(b.id, l.id, { no: true, now: undefined, nowN: undefined }); return }
    if (l.of) { const most = l.n || l.of, k = Math.min(v, most); markBill(b.id, l.id, { no: undefined, nowN: k, now: k >= most ? l.amount : l.rate ? Math.min(l.amount, payFor(k, l.rate)) : Math.round((l.amount * k / most) * 100) / 100 }) }
    else markBill(b.id, l.id, { no: undefined, now: Math.min(v, l.amount) })
  }
  const facts = [room, much + (l.rate && much ? ` × ${billCash(l.rate)}` : '')].filter(Boolean).join(' · ')
  return (
    <div className={cn('border-t border-line-2 first:border-t-0', open && 'bg-[#f6f9f7]')} data-bill-line={l.id} data-bill-no={l.no ? '1' : undefined}>
      <div className="flex items-start gap-3 px-4 py-3">
        {can && <button type="button" role="checkbox" aria-checked={!l.no} aria-label={`${l.item}: ${l.no ? 'not approved' : 'approved'}`} onClick={() => { markBill(b.id, l.id, { no: !l.no || undefined }); if (!l.no && !open) onOpen() }}
          className={cn('relative mt-px inline-flex h-[1.4375rem] w-[1.4375rem] shrink-0 items-center justify-center rounded-[0.5rem] border-[1.5px] transition before:absolute before:-inset-2.5', l.no ? 'border-[#c9c1b3] bg-white text-transparent hover:border-forest-500' : 'border-forest-600 bg-forest-600 text-white')} data-bill-tick><Check className="h-3.5 w-3.5" strokeWidth={3.2} /></button>}
        <button type="button" disabled={!can} onClick={onOpen} aria-expanded={can ? open : undefined} className="flex min-w-0 flex-1 items-start gap-4 text-left outline-none disabled:cursor-default" data-bill-open>
          <span className="min-w-0 flex-1">
            <span className={cn('block break-words text-[0.9375rem] font-medium leading-snug', l.no ? 'text-muted' : 'text-ink')}>{l.item}</span>
            {facts && <span className="mt-0.5 block break-words text-[0.875rem] leading-snug text-muted tnum" data-bill-facts>{facts}</span>}
            {!open && (l.no || l.say) && <span className="mt-1 block break-words text-[0.875rem] leading-snug text-bad-700" data-bill-say>{l.no ? `Not approved${l.say ? `: ${l.say}` : ''}` : l.say}</span>}
          </span>
          <span className="shrink-0 text-right text-[0.9375rem] font-medium tnum text-ink" data-bill-amount>{cut && <s className={cn('font-normal text-faint', !l.no && 'mr-1')}>{billCash(l.amount)}</s>}{cut && !l.no && ' '}{l.no ? '' : billCash(x.amount)}</span>
        </button>
      </div>
      {can && open && (
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3 pb-4 pl-[3.1875rem] pr-4 max-sm:pl-4" data-bill-edit>
          <label className={cn('block', l.no && 'opacity-50')}>
            <span className="mb-1 block text-[0.8125rem] text-muted">{l.of ? 'How much is done' : 'For how much'}</span>
            <span className="flex items-center gap-2 text-[0.9375rem] text-ink-2">{!l.of && '$'}<TextInput inputMode="decimal" value={n} onFocus={(e) => e.target.select()} onChange={(e) => setN(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} aria-label={l.of ? 'How much is done' : 'For how much'} className="w-[6rem] text-right tnum" data-bill-much />{l.of ? <span className="whitespace-nowrap">of {(l.n || l.of).toLocaleString('en-US')}{l.unit ? ` ${l.unit}` : ''}</span> : <span className="whitespace-nowrap">of {billCash(l.amount)}</span>}</span>
          </label>
          <label className="block min-w-[14rem] flex-1 max-sm:basis-full">
            <span className="mb-1 block text-[0.8125rem] text-muted">Tell {short(b.crew)} why</span>
            <TextInput value={say} autoFocus={!!l.no} onChange={(e) => setSay(e.target.value)} onBlur={() => markBill(b.id, l.id, { say: say.trim() || undefined })} onKeyDown={(e) => { if (e.key === 'Enter') { (e.target as HTMLInputElement).blur(); onOpen() } }} placeholder="The corner isn’t done" aria-label={`Tell ${short(b.crew)} why`} maxLength={300} data-bill-why />
          </label>
        </div>
      )}
    </div>
  )
}
/** (Dec 31, 22:24) its copy in QuickBooks, when there's something to do about it: who he is there, it isn't in yet and why, it was deleted there. Off in
 *  Settings and never asked for: nothing to say */
function billQbSays(s: Parameters<typeof billsGoIn>[0] & { role: string }, b: CrewBill): 'who' | 'out' | 'gone' | '' {
  if (b.before || !['approved', 'paid'].includes(b.state) || !['owner', 'pm', 'office', 'accounting'].includes(s.role) || !billsLive() || (b.state === 'paid' && !b.qb?.key)) return ''
  if (b.qb?.gone) return 'gone'
  if (b.qb?.error) return b.qb.error === NO_VENDOR ? 'who' : 'out'
  return billIsIn(b) || (!billsGoIn(s) && !b.qb?.key) ? '' : 'out'
}
function BillQb({ b }: { b: CrewBill }) {
  const s = useStore(), [busy, setBusy] = React.useState(false), he = short(b.crew), is = billQbSays(s, b), going = busy || billGoing(b.id), ask = is === 'who'
  const go = (f: Promise<boolean>) => { setBusy(true); void f.finally(() => setBusy(false)) }
  /* who he could be there is read again when the app was opened since */
  React.useEffect(() => { if (ask && !vendorChoices.length) go(pushBill(b.id, { again: true })) }, [ask, b.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!is) return billIsIn(b) && billsLive() && b.qb!.total !== undefined ? <Say tone="warn" mark="qb-other">It comes to {billCash(b.qb!.total)} in QuickBooks now.</Say> : null
  const why = is === 'gone' ? 'It was deleted in QuickBooks.' : b.qb?.error === OFFLINE ? 'It goes in by itself when there’s internet.' : b.qb?.error ? `${b.qb.error.replace(/[.\s]+$/, '')}.` : ''
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[0.875rem] bg-warn-50 px-4 py-3 text-[0.9375rem] leading-snug text-ink" data-bill-qb={ask ? 'who' : going ? 'going' : 'out'}>
      {ask ? <><span className="font-medium max-sm:basis-full">Who is {he} in QuickBooks?</span>
        {going || !vendorChoices.length ? <span className="text-muted">{going ? 'One moment' : ''}</span>
          : <span className="min-w-[15rem] flex-1 max-sm:basis-full"><SearchSelect label={`Who is ${he} in QuickBooks?`} value="" onChange={(v) => { if (v) go(pickBillVendor(b.id, v)) }} options={vendorChoices.map((v) => ({ key: v.id, label: v.name }))} placeholder="Pick him, once" search footer={{ label: `He isn’t there. Add ${he}`, onClick: () => go(pickBillVendor(b.id, 'new')) }} /></span>}</>
        : <><span className="min-w-0 flex-1 max-sm:basis-full">{going ? 'Going into QuickBooks' : <>{is === 'out' && <b className="font-semibold">Not in QuickBooks yet.</b>} {why}</>}</span>
          {!going && <Button onClick={() => go(pushBill(b.id, { say: true }))} className="rounded-full max-sm:w-full" data-bill-qb-go>{is === 'gone' ? 'Put it back' : b.qb?.error ? 'Try again' : 'Put it in'}</Button>}</>}
    </div>
  )
}
/** where it's paid: its own page in QuickBooks */
const openInQb = (b: CrewBill) => { window.open(`https://app.qbo.intuit.com/app/bill?txnId=${encodeURIComponent(b.qb!.id!)}`, '_blank', 'noopener,noreferrer') }
export function CrewBillModal({ id, level }: { id: string; level: number }) {
  const s = useStore(), b = s.bills.find((x) => x.id === id), me = meOf(s.role)
  const [open, setOpen] = React.useState(''), [back, setBack] = React.useState<string>(), [past, setPast] = React.useState(false), [days, setDays] = React.useState(false)
  const link = useBillLink(b?.crew)
  if (!b) return null
  const crew = b.crew as PersonKey, he = short(crew), turn = billTurn(s, b), checker = billChecker(s), payer = billPayer(s)
  const mine = turn === me || ['owner', 'pm'].includes(s.role) || (s.role === 'accounting' && b.state === 'checked'), can = !!turn && mine && !b.before
  const sum = billSum(b), asked = billAsked(b), off = b.lines.filter((l) => l.no).length, pos = hisPos(s, crew, b.id), groups = byJob(b.lines)
  const on = pos.filter((x) => b.lines.some((l) => l.po === x.p.id)), part = (po: string) => billSum({ lines: b.lines.filter((l) => l.po === po) })
  const money = on.map((x) => <PoMoney key={x.p.id} x={x} now={part(x.p.id)} />), tag = BILL_TAG[b.state], phone = phoneOf(s, crew)
  const back1: OwnMsg | undefined = link && phone && back !== undefined ? { name: he, phone, text: backWords(crew, back, link) } : undefined
  /* the daily updates of that week, beside it: what the site manager saw him do */
  const calc = weekPay(s, crew, { key: b.week, label: weekSaid(b.week), dates: [0, 1, 2, 3, 4, 5].map((i) => md(addDaysIso(b.week, i))) })
  const inQb = billIsIn(b) && billsLive() && ['owner', 'pm', 'office', 'accounting'].includes(s.role)
  const next = b.state === 'sent' ? (payer === me || checker === payer ? 'ok' : 'pass') : 'ok'
  /* (who approved it is under its name) where it is now: in QuickBooks, or what's to do about it is over his work */
  const qbSays = billQbSays(s, b), says = back !== undefined ? '' : b.state === 'approved' ? (inQb ? `In QuickBooks${b.qb!.onPo ? ', on his PO' : ''}` : '') : b.state === 'paid' ? (b.before ? 'Billed before' : `Paid ${md(dayHere(b.paid!.at) || TODAY)}${b.paid!.by === 'system' ? ' in QuickBooks' : ''}`) : b.state === 'back' ? `${he} has it to fix` : !can ? billStands(s, b) : off ? `${off} not approved` : ''
  const footer = back !== undefined ? (
    <form className="flex w-full flex-wrap items-center gap-2.5" onSubmit={(e) => e.preventDefault()} data-bill-back>
      <TextInput autoFocus value={back} onChange={(e) => setBack(e.target.value)} placeholder={`What should ${he} fix?`} aria-label={`What should ${he} fix`} maxLength={400} className="min-w-[14rem] flex-1 max-sm:basis-full" />
      <Button type="button" onClick={() => setBack(undefined)} className="max-sm:flex-1">Cancel</Button>
      <SendButton msg={back1} go={() => returnBill(b.id, back)} disabled={!back.trim()} icon={<Reply />} className="max-sm:flex-1" data-bill-back-go>Send it back</SendButton>
    </form>
  ) : (
    <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
      <span className={cn('mr-auto min-w-0 text-[0.9375rem] leading-snug max-sm:w-full empty:hidden', b.state === 'approved' || b.state === 'paid' ? 'font-medium text-ok-700' : 'text-muted')} data-bill-says>{says}</span>
      {can && <Button onClick={() => setBack('')} className="max-sm:flex-1" data-bill-return>Send it back</Button>}
      {can && next === 'pass' && <Button variant="primary" icon={<Check />} disabled={!sum} onClick={() => passBill(b.id)} className="max-sm:flex-1" data-bill-pass>Approve {billCash(sum)}</Button>}
      {can && next === 'ok' && <Button variant="primary" icon={<Check />} disabled={!sum} onClick={() => okBill(b.id)} className="max-sm:flex-1" data-bill-ok>Approve {billCash(sum)}</Button>}
      {b.state === 'approved' && ['owner', 'pm', 'accounting'].includes(s.role) && <><Button icon={<Undo2 />} onClick={() => unpassBill(b.id)} className="max-sm:flex-1" data-bill-undo>Undo</Button>{inQb ? <Button variant="primary" icon={<HandCoins />} onClick={() => openInQb(b)} className="max-sm:flex-1" data-bill-pay-there>Pay it in QuickBooks</Button> : <Button variant={qbSays ? 'secondary' : 'primary'} icon={<HandCoins />} onClick={() => paidBill([b.id])} className="max-sm:flex-1" data-bill-paid>Mark it paid</Button>}</>}
    </div>
  )
  /* under its name: when he sent it, who approved it. A phone, beside where it stands: the last of them */
  const day = (iso: string) => md(dayHere(iso) || TODAY), put = b.by ? `, put in by ${short(b.by)}` : '', then = can && next === 'pass' ? `. Then ${short(payer)} approves it` : '', ok = b.approved && b.state !== 'checked' ? b.approved : undefined
  const facts = b.before ? `Put in ${when(b.at)} by ${short(b.by)}` : `Sent ${when(b.at)}${put}${then}${ok ? `. Approved ${day(ok.at)} by ${short(ok.by)}` : ''}`
  const small = b.before ? `Put in ${day(b.at)} by ${short(b.by)}` : ok ? `${b.state === 'paid' ? 'Approved ' : ''}${day(ok.at)}, by ${short(ok.by)}` : `Sent ${day(b.at)}${put}${then}`
  const more = ['owner', 'pm', 'accounting'].includes(s.role) ? (
    <Menu align="end" width={230} trigger={<button type="button" aria-label="More" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-wash-2 text-ink-2 outline-none transition-colors hover:bg-wash-3 focus-visible:ring-2 focus-visible:ring-brand-100" data-bill-more><MoreHorizontal className="h-4 w-4" /></button>}>
      <MenuItem icon={<Eye className="h-4 w-4" />} onSelect={() => s.open({ t: 'billpage', crew })} data-bill-see>What {he} sees</MenuItem>
      <MenuItem icon={<Clock className="h-4 w-4" />} onSelect={() => setPast(!past)}>{past ? 'Hide the history' : 'History'}</MenuItem>
      {/* they don't go in by themselves (Settings, Automations): this one can */}
      {b.state === 'approved' && !inQb && !qbSays && billsLive() && <MenuItem icon={<BookCheck className="h-4 w-4" />} onSelect={() => void pushBill(b.id, { say: true })} data-bill-put>Put it in QuickBooks</MenuItem>}
      {inQb && b.state === 'approved' && <MenuItem icon={<HandCoins className="h-4 w-4" />} onSelect={() => paidBill([b.id])} data-bill-paid-here>Mark it paid here</MenuItem>}
      <MenuItem danger icon={<Trash2 className="h-4 w-4" />} onSelect={() => askDelete('Delete this bill?', () => deleteBill(b.id), `${he}, ${billCash(sum)}. What’s on it is his to bill again.${!billIsIn(b) ? '' : b.state === 'paid' ? ' It’s paid in QuickBooks. That stays there.' : b.qb?.hand ? ' The one in QuickBooks stays there.' : ' It comes out of QuickBooks too.'}`)} data-bill-delete>Delete</MenuItem>
    </Menu>
  ) : undefined
  return (
    <PoShell level={level} size="est" onClose={s.close} name={PEOPLE[crew]?.name || he} sub={b.before ? 'Billed before' : weekSaid(b.week)} title={b.before ? 'Billed before' : 'His bill'} tag={b.before ? undefined : <EstTag cat={tag.cat} word={tag.word} />}
      line={<><span className="max-lg:hidden">{facts}</span><span className="lg:hidden">{small}</span></>}
      side={<div className="flex flex-col gap-6 px-3 pt-2" data-bill-pos>{money}</div>}
      sideFoot={<><div className="text-[0.9375rem] text-muted">{he}’s bill</div><div className="mt-1 font-display text-[2.25rem] font-bold leading-none tracking-[-0.02em] tnum text-ink" data-bill-sum>{billCash(sum)}</div>{asked !== sum && <div className="mt-2.5 text-[0.9375rem] text-muted" data-bill-asked>He sent {billCash(asked)}</div>}</>}
      sum={billCash(sum)} sumOf={`${he}’s bill`} note={asked !== sum ? `He sent ${billCash(asked)}` : undefined}
      tools={more} toolsWide dots={more}
      footer={footer}>
      <div data-bill-body={b.state}>
        <BillQb b={b} />
        {b.state === 'back' && <Say tone="warn" mark="back">Sent back {when(b.back!.at)}{b.back!.say ? `: “${b.back!.say}”` : ''}</Say>}
        {b.note && <Say mark="note">“{b.note}”</Say>}
        <div className="flex flex-col gap-3">
          {groups.map((g) => (
            <WorkCard key={g.jobId} name={s.jobs[g.jobId]?.name || 'Extra work'} onClick={s.jobs[g.jobId] ? () => s.open({ t: 'job', id: g.jobId }) : undefined} sum={billCash(billSum({ lines: g.lines }))} data-bill-job={g.jobId}>
              {g.lines.map((l) => <BillRow key={l.id} b={b} l={l} can={can} open={open === l.id} onOpen={() => setOpen(open === l.id ? '' : l.id)} />)}
            </WorkCard>
          ))}
        </div>
        {can && <p className="mb-0 mt-3 text-[0.875rem] leading-snug text-muted">Untick what isn’t done. Tap a line to change how much.</p>}
        {inQb && b.state === 'approved' && <p className="mb-0 mt-3 text-[0.875rem] leading-snug text-muted" data-bill-qb-in>Paid in QuickBooks, it’s marked paid here by itself.</p>}
        {calc.lines.length > 0 && !b.before && (
          <div className="mt-5" data-bill-days>
            <button type="button" onClick={() => setDays(!days)} aria-expanded={days} className="flex w-full items-center gap-2 rounded-md py-1.5 text-left text-[0.9375rem] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-forest-300"><span className="min-w-0 flex-1">The daily updates that week show {fmtMoney(calc.total)} of his work</span><ChevronDown className={cn('h-4 w-4 shrink-0 text-faint transition-transform', days && 'rotate-180')} /></button>
            {days && <div className="mt-2"><PayDays row={{ crew, calc }} /></div>}
          </div>
        )}
        {on.length > 0 && <div className="mt-5 flex flex-col gap-5 rounded-[0.875rem] border border-line bg-white px-4 py-4 lg:hidden">{money}</div>}
        {past && <div className="mt-5" data-bill-log><div className="text-[0.8125rem] font-medium text-muted">History</div>{[...(b.log || [])].reverse().map((x, i) => <div key={i} className="mt-1.5 text-[0.875rem] leading-snug text-ink-2"><span className="text-muted">{when(x.at)}</span> {short(x.who)}: {x.text}</div>)}</div>}
      </div>
    </PoShell>
  )
}

/* ================= put one in for him, or what was billed before ================= */
type Pick1 = Record<string, string>
export function BillNewModal({ crew: crew0, before, level }: { crew?: PersonKey; before?: boolean; level: number }) {
  const s = useStore()
  const all = Array.from(new Set([...CREWS, ...s.ipos.map((p) => p.crew)])).filter((c) => PEOPLE[c] && !isOff(s, 'crew', c)).map((c) => ({ crew: c, pos: hisPos(s, c).filter((x) => x.rest > 0) })).filter((x) => x.pos.length)
  const [crew, setCrew] = React.useState<PersonKey | undefined>(crew0 && all.some((x) => x.crew === crew0) ? crew0 : all.length === 1 ? all[0].crew : undefined)
  const [kind, setKind] = React.useState<'week' | 'before'>(before ? 'before' : 'week'), [on, setOn] = React.useState<Pick1>({}), [x, setX] = React.useState({ item: '', pay: '' })
  const at = all.find((y) => y.crew === crew), he = crew ? short(crew) : 'him', left = at?.pos.flatMap((p) => p.left.filter((l) => l.amount > 0)) || []
  const num = (v: string) => Math.round((Number(String(v).replace(/[^\d.]/g, '')) || 0) * 100) / 100, much = (l: Left) => Math.min(l.of ? l.n : l.pct, num(on[l.id]))
  const picks = left.filter((l) => on[l.id] !== undefined && much(l) > 0).map((l) => ({ l, much: much(l) })), extra = x.item.trim() && num(x.pay) ? num(x.pay) : 0, sum = sumOf([...picks.map((p) => ({ amount: payOf(p.l, p.much) })), { amount: extra }])
  const flip = (ls: Left[], to: boolean) => setOn((m) => { const n = { ...m }; ls.forEach((l) => { if (to) n[l.id] ??= String(l.of ? l.n : l.pct); else delete n[l.id] }); return n })
  const go = () => { if (crew) addBill(crew, picks, extra ? [{ item: x.item, amount: extra, jobId: at?.pos[0].p.jobId }] : [], { before: kind === 'before' }) }
  const who = <WhoList list={all.map((y) => ({ crew: y.crew, words: `${billCash(sumOf(y.pos.map((p) => ({ amount: p.rest }))))} left to bill` }))} on={crew} onPick={(c) => { setCrew(c); setOn({}) }} />
  return (
    <PoShell level={level} size="est" onClose={s.close} name="Installer’s bill" sub="Checked off by the office" side={who} top={who} title={crew ? PEOPLE[crew].name : 'Whose bill?'} always
      tools={crew ? <SegmentTabs value={kind} onChange={setKind} items={[{ key: 'week', label: 'This week' }, { key: 'before', label: 'Billed before' }]} className="max-sm:!flex max-sm:[&>button]:flex-1" /> : undefined}
      footer={<div className="flex w-full items-center justify-end gap-2.5"><Button onClick={s.close} className="max-sm:flex-1">Cancel</Button><Button variant="primary" icon={<Check />} disabled={!sum} onClick={go} className="max-sm:flex-1" data-billnew-go>{kind === 'before' ? 'Save' : 'Put in'}{sum ? ` ${billCash(sum)}` : ''}</Button></div>}>
      {!at ? <div className="py-10 text-center text-[0.9375rem] text-muted">{all.length ? 'Pick an installer.' : 'No accepted PO has anything left to bill.'}</div> : (
        <div data-billnew={kind}>
          {kind === 'before' && <Say mark="before">Check off what {he} billed before. It comes off his list, and it isn’t paid again.</Say>}
          <div className="flex flex-col gap-3">
            {at.pos.map((p) => {
              const ls = p.left.filter((l) => l.amount > 0), every = ls.every((l) => on[l.id] !== undefined)
              return (
                <WorkCard key={p.p.id} name={p.job?.name || 'A job'} more={`${p.p.id}, ${billCash(p.rest)} left`} right={<button type="button" onClick={() => flip(ls, !every)} className="shrink-0 rounded-md px-1.5 py-1 text-[0.9375rem] font-semibold text-forest-700 hover:underline" data-billnew-all={p.p.id}>{every ? 'Clear' : 'All of it'}</button>} data-billnew-job={p.p.jobId}>
                  {byFloor(areasOf(ls)).map((f) => f.areas.map((a) => {
                    const r = underFloor(a.room, f.floor), name = [f.floor && f.floor !== 'Other areas' ? f.floor : '', r ? areaParts(r).name : ''].filter(Boolean).join(', ')
                    return (
                      <div key={`${f.floor}|${a.room}`}>
                        {name && <div className="border-t border-line-2 bg-[#f4f7f5] px-4 py-2 text-[0.875rem] font-medium text-forest-700">{name}</div>}
                        {a.ls.map((l) => {
                          const y = on[l.id] !== undefined
                          return (
                            <div key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-2 px-4 py-2.5" data-billnew-line={l.id}>
                              <button type="button" role="checkbox" aria-checked={y} aria-label={l.item} onClick={() => flip([l], !y)} className={cn('relative inline-flex h-[1.4375rem] w-[1.4375rem] shrink-0 items-center justify-center rounded-[0.5rem] border-[1.5px] transition before:absolute before:-inset-2.5', y ? 'border-forest-600 bg-forest-600 text-white' : 'border-[#c9c1b3] bg-white text-transparent hover:border-forest-500')}><Check className="h-3.5 w-3.5" strokeWidth={3.2} /></button>
                              <button type="button" onClick={() => flip([l], !y)} className="min-w-0 flex-1 text-left outline-none"><span className="block break-words text-[0.9375rem] font-medium leading-snug text-ink">{l.item}</span><span className="block text-[0.875rem] leading-snug text-muted tnum">{l.of ? `${l.n.toLocaleString('en-US')}${l.n < l.of ? ` left of ${l.of.toLocaleString('en-US')}` : ''}${l.unit ? ` ${l.unit}` : ''}${l.rate ? ` × ${billCash(l.rate)}` : ''}` : l.pct < 100 ? `${l.pct}% of it left` : ''}</span></button>
                              {y && l.of !== 1 && (l.of ? <span className="flex items-center gap-2 text-[0.875rem] text-muted max-sm:order-last max-sm:basis-full max-sm:pl-[2.1875rem]"><TextInput inputMode="decimal" value={on[l.id]} onFocus={(e) => e.target.select()} onChange={(e) => setOn({ ...on, [l.id]: e.target.value })} aria-label={`How much of ${l.item}`} className="w-[5.5rem] text-right tnum" data-billnew-much={l.id} />{l.unit}</span>
                                : <select value={on[l.id]} onChange={(e) => setOn({ ...on, [l.id]: e.target.value })} aria-label={`How much of ${l.item}`} className="h-10 rounded-[0.625rem] border border-line bg-white px-2.5 text-[0.875rem] text-ink max-sm:order-last max-sm:ml-[2.1875rem] max-sm:h-12">{PARTS.filter(([n]) => n < l.pct || n === 100).map(([n, t]) => <option key={n} value={String(n === 100 ? l.pct : n)}>{n === 100 && l.pct < 100 ? 'The rest of it' : t}</option>)}</select>)}
                              <span className={cn('w-[5.5rem] shrink-0 text-right text-[0.9375rem] tnum', y ? 'font-medium text-ink' : 'text-muted')}>{billCash(y ? payOf(l, much(l)) : l.amount)}</span>
                            </div>
                          )
                        })}
                      </div>
                    )
                  }))}
                </WorkCard>
              )
            })}
          </div>
          {kind === 'week' && (
            <div className="mt-4 flex flex-wrap items-end gap-3" data-billnew-extra>
              <label className="block min-w-[14rem] flex-1 max-sm:basis-full"><span className="mb-1 block text-[0.8125rem] text-muted">Work that isn’t on the PO</span><TextInput value={x.item} onChange={(e) => setX({ ...x, item: e.target.value })} placeholder="What he did" maxLength={200} /></label>
              <label className="block"><span className="mb-1 block text-[0.8125rem] text-muted">How much</span><TextInput inputMode="decimal" value={x.pay} onChange={(e) => setX({ ...x, pay: e.target.value })} placeholder="$" className="w-[7rem] text-right tnum" /></label>
            </div>
          )}
        </div>
      )}
    </PoShell>
  )
}
const areasOf = (ls: Left[]) => { const out: { room: string; floor?: string; ls: Left[] }[] = []; ls.forEach((l) => { const r = (l.room || '').trim(); let a = out.find((x) => x.room.toLowerCase() === r.toLowerCase()); if (!a) out.push((a = { room: r, floor: l.floor, ls: [] })); a.floor ||= l.floor; a.ls.push(l) }); return out }
