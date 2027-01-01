/* A change order in its window, drawn the way a PO is: the job's money on the green, what changes beside it. (Dec 31) It really goes now: the
 * price is put in, and the client gets his own page (lib/clientpage) with it on top, to approve or say not yet; his answer comes back here
 * by itself. He said it on the phone: put in by hand, by whom and how */
import * as React from 'react'
import { Check, Clock, Eye, Plus, Send } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button, Chip, TextInput } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { PEOPLE, fmtMoney } from '@/tileos/data/model'
import { tileOf } from '@/tileos/data/jobs'
import { coWhat } from '@/tileos/lib/clientview'
import { addToBill, approveChange, sendCO } from './flows'
import { Say, SumRow, WorkCard } from './greenwin'
import { EstTag, type TagCat } from './qbestlist'
import { noLink } from './pocheck'
import { PoShell } from './poview'
import { SendButton } from './ownwa'
import { emailWork, pageMail } from './mailout'
import { pageMsg, pageName, pageOfJob, pagePeople, usePageLink, type Whose } from './clientlink'

const num = (v: string) => Math.round((Number(v.replace(/[^\d.]/g, '')) || 0) * 100) / 100
const HOW = ['On the phone', 'By email', 'Signed'] as const
export function ChangeOrderModal({ id, level }: { id: string; level: number }) {
  const s = useStore(), m = s.money.find((x) => x.id === id), job = s.jobs[m?.jobId || ''], w = pageOfJob(s, job), link = usePageLink(w)
  const [amt, setAmt] = React.useState(() => String(m?.amount || m?.meta?.estimate || '')), [by, setBy] = React.useState<string>(), [how, setHow] = React.useState<(typeof HOW)[number]>(HOW[0]), [past, setPast] = React.useState(false), [edit, setEdit] = React.useState(false)
  if (!m?.meta || !job) return null
  const x = m.meta, { no, what } = coWhat(m), yes = m.step >= 0, out = !yes && !!x.sent, said = out && m.said && !m.said.ok ? m.said : undefined, pricing = !yes && (!out || edit), price = num(amt)
  const who = w ? pageName(s, 'client' in w ? w : { client: job.clientId }) : job.client, them = 'client' in (w || {}) ? who : 'the client', to = w ? pagePeople(s, w as Whose)[0] : undefined
  const tag: [TagCat, string] = yes ? (m.step > 0 || m.state === 'paid' ? ['done', 'On the bill'] : ['approved', 'Approved']) : said ? ['revision', 'Not yet'] : out ? ['sent', 'With them'] : ['estimating', 'To price']
  const ipo = s.ipos.find((p) => p.jobId === m.jobId && !p.extra), tile = tileOf(m.jobId, x.tileTag), others = s.money.filter((y) => y.jobId === m.jobId && y.kind === 'change' && y.id !== m.id && y.step >= 0).reduce((n, y) => n + (y.amount || 0), 0)
  const can = ['owner', 'pm', 'office', 'estimator', 'accounting'].includes(s.role), first = m.log[0]
  const words = `${no} for ${job.name}`, msg = w && to && link ? pageMsg(s, w, to, link, words) : undefined
  /* priced, and on its way: on WhatsApp his chat opens with it; no phone: it's emailed */
  const send = () => {
    if (w && REAL.cloud && !link) return void noLink()
    if (pricing) sendCO(id, price, { to: to?.name })
    setEdit(false)
    if (w && to && !to.phone && to.email && link) void emailWork([to.email], pageMail(s, { name: who, first: to.name.split(/\s+/)[0], link, asks: 1, one: words, sum: price || m.amount || 0 }))
  }
  const then = [
    { t: 'The bill', d: `${fmtMoney(pricing ? price : m.amount || 0)} goes on the next bill` },
    { t: 'The crew', d: `${x.label}: ${x.to}` },
    ...(x.doIPO && ipo ? [{ t: `${PEOPLE[ipo.crew].short}’s PO`, d: `${x.ipoQty || 'The change'} is added, for him to accept` }] : []),
    ...(x.doTile && x.tileSF > 0 ? [{ t: 'The tile', d: `About ${x.tileSF} SF more ${x.tileTag}. ${tile?.suppliedBy === 'GC' ? `${who} orders it` : 'We order it'}` }] : []),
  ]
  const sums = (
    <dl className="m-0 flex flex-col gap-2" data-co-sums>
      {!!job.contract && <SumRow k="The contract" v={fmtMoney(job.contract)} />}
      {others > 0 && <SumRow k="Changes approved" v={fmtMoney(others)} />}
      <SumRow k="This change" v={pricing ? (price ? fmtMoney(price) : 'No price yet') : fmtMoney(m.amount || 0)} strong top={!!job.contract || others > 0} />
    </dl>
  )
  const last = [...m.log].reverse().find((l) => /^(?:Priced|Sent)/.test(l.text))
  const footer = by !== undefined ? (
    <form className="flex w-full flex-col gap-3" onSubmit={(e) => e.preventDefault()} data-co-yes>
      <span className="flex flex-wrap items-center gap-2.5">
      <TextInput autoFocus value={by} onChange={(e) => setBy(e.target.value)} placeholder="Who approved it?" aria-label="Who approved it" maxLength={60} className="min-w-[11rem] flex-1 max-sm:basis-full" />
      <span className="flex flex-wrap gap-2 max-sm:w-full">{HOW.map((h) => <Chip key={h} on={how === h} onClick={() => setHow(h)} className="h-10 px-3.5 text-[0.9375rem] max-sm:flex-1">{h}</Chip>)}</span>
      </span>
      <span className="flex justify-end gap-2.5">
        <Button type="button" onClick={() => setBy(undefined)} className="max-sm:flex-1">Cancel</Button>
        <Button variant="primary" icon={<Check />} disabled={!by.trim()} onClick={() => { approveChange(id, { by: by.trim(), how }); setBy(undefined) }} className="max-sm:flex-1" data-co-yes-go>It’s approved</Button>
      </span>
    </form>
  ) : (
    <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
      <span className={cn('mr-auto min-w-0 text-[0.9375rem] leading-snug max-sm:w-full empty:hidden', yes ? 'font-medium text-ok-700' : 'text-muted')} data-co-says>{yes ? m.note.split('. ')[0].replace(/\s*\((.*)\)$/, ', $1') : pricing ? (to || !price ? '' : `${who} has no phone or email yet`) : said ? '' : last ? `${last.text.replace(/^Priced at \$[\d,.]+, s/, 'S')}, ${last.date}` : ''}</span>
      {can && yes && m.step === 0 && m.state === 'todo' && <Button variant="primary" icon={<Plus />} onClick={() => addToBill(id)} className="max-sm:flex-1" data-co-bill>Put it on the next bill</Button>}
      {can && !yes && !pricing && <><Button onClick={() => setBy('')} className="max-sm:flex-1" data-co-said>They said yes</Button>{said ? <Button variant="primary" onClick={() => setEdit(true)} className="max-sm:flex-1" data-co-change>Change the price</Button> : to?.phone ? <SendButton msg={msg} alone go={() => void noLink()} icon={<Send />} className="max-sm:flex-1" data-co-again>Send it again</SendButton> : to?.email ? <Button variant="primary" icon={<Send />} onClick={send} className="max-sm:flex-1" data-co-again>Send it again</Button> : null}</>}
      {can && pricing && <>{edit && <Button onClick={() => setEdit(false)} className="max-sm:flex-1">Cancel</Button>}{to || !w ? <SendButton msg={to?.phone ? msg : undefined} go={send} disabled={!price} icon={<Send />} className="max-sm:flex-1" data-co-send>{price ? `Send it, ${fmtMoney(price)}` : 'Send it'}</SendButton> : <Button variant="primary" onClick={() => s.open('client' in w ? { t: 'newclient', id: w.client } : { t: 'jobcontact', jobId: job.id })} className="max-sm:flex-1" data-co-who>Add their phone</Button>}</>}
    </div>
  )
  return (
    <PoShell level={level} size="est" onClose={s.close} name={job.name} sub={no} title={what} tag={<EstTag cat={tag[0]} word={tag[1]} />} line={`${/^Measured|^Heights/i.test(first?.text || '') ? 'Measured on site' : x.meeting ? `Decided at the design meeting by the ${x.by.toLowerCase()}` : `Asked on site by the ${x.by.toLowerCase()}`}, ${first?.date || ''}`}
      side={<div className="px-3 pt-2">{sums}</div>} sum={pricing ? (price ? fmtMoney(price) : 'No price yet') : fmtMoney(m.amount || 0)} sumOf="This change"
      tools={w && can ? <Button icon={<Eye />} onClick={() => s.open({ t: 'clientpage', ...w })} className="max-sm:hidden" data-co-see>What they see</Button> : undefined} footer={footer}>
      <div data-co={yes ? 'yes' : said ? 'no' : out ? 'out' : 'price'}>
        {said && <Say tone="warn" mark="said">{who} said not yet{said.why ? `: “${said.why}”` : ''}</Say>}
        <div className="flex flex-col gap-3">
          <WorkCard name="What changes" data-co-change-card="1">
            {[['Was', x.from], ['Now', x.to]].map(([k, v]) => <div key={k} className="flex gap-4 border-t border-line-2 px-4 py-3 text-[0.9375rem] leading-snug first:border-t-0"><span className="w-12 shrink-0 text-muted">{k}</span><span className={cn('min-w-0 flex-1 break-words', k === 'Now' ? 'font-semibold text-ink' : 'text-ink-2')}>{v}</span></div>)}
            {pricing && can && (
              <label className="flex items-center gap-4 border-t border-line-2 px-4 py-3 text-[0.9375rem]" data-co-price><span className="min-w-0 flex-1 text-ink">The price for {them}{x.estimate && !m.amount ? <span className="block text-[0.875rem] text-muted">About {fmtMoney(x.estimate)} at our prices</span> : null}</span><span className="flex items-center gap-2 text-ink-2">$<TextInput inputMode="decimal" value={amt} onFocus={(e) => e.target.select()} onChange={(e) => setAmt(e.target.value)} aria-label="The price" className="w-[7.5rem] text-right tnum" /></span></label>
            )}
          </WorkCard>
          <WorkCard name={yes ? 'What followed' : 'Once it’s approved'} data-co-then="1">
            {then.map((r) => <div key={r.t} className="flex gap-4 border-t border-line-2 px-4 py-3 text-[0.9375rem] leading-snug first:border-t-0"><span className="w-[6.5rem] shrink-0 text-muted">{r.t}</span><span className="min-w-0 flex-1 break-words text-ink">{r.d}</span></div>)}
          </WorkCard>
        </div>
        <div className="mt-5" data-co-log>
          <button type="button" onClick={() => setPast(!past)} aria-expanded={past} className="inline-flex min-h-[2.5rem] items-center gap-2 rounded-md text-[0.9375rem] font-medium text-ink-2 hover:text-ink"><Clock className="h-4 w-4 text-faint" />History</button>
          {past && [...m.log].reverse().map((l, i) => <div key={i} className="mt-1.5 text-[0.9375rem] leading-snug text-ink-2"><span className="text-muted">{l.date}{l.who !== 'system' ? `, ${PEOPLE[l.who]?.short}` : ''}:</span> {l.text}</div>)}
        </div>
      </div>
    </PoShell>
  )
}
