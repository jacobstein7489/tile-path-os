/* (Dec 28, 19:19, Jacob: "at the bottom… usually says send to David, I changed it… It comes up as a huge list. Very nasty…
 * We should be able to do WhatsApp as well. It should be very simple with a nice link, easy, user-friendly") The one
 * question before an installer's PO goes: who approves it first, on WhatsApp or by email, and what he gets, shown. His
 * number and his email are here to see, put in once and kept */
import * as React from 'react'
import { ChevronDown, Send } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { useStore, meOf } from '@/tileos/store'
import { Button, TextInput } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { SearchSelect } from '@/tileos/components/ui/select'
import { fmtMoney, PEOPLE, type PersonKey } from '@/tileos/data/model'
import type { IPOLine } from '@/tileos/data/field'
import { Switch } from './automations'
import { checkerOf, checkOn, setCheck } from './pocheck'
import { installerEmails } from './mailout'
import { phoneOf } from './ordered'
import { phoneShown } from './wachat'
import { PhoneInput, isEmail, isPhone } from './reach'

type Way = 'wa' | 'mail'
export function SendPo({ level, jobId, crew, lines, sold, id, title, change, onSend, onClose }: {
  level: number; jobId: string; crew: PersonKey; lines: IPOLine[]
  /** what the customer pays (whoever approves it sees how much of that this is) */ sold?: number
  id?: string
  /** "Send this PO?" */ title: string
  /** he has the PO: this is a change to it */ change?: boolean
  onSend: () => void; onClose: () => void
}) {
  const s = useStore()
  const job = s.jobs[jobId], he = PEOPLE[crew].short
  const first = checkOn(s), c = checkerOf(s), who = first ? c.name : he
  const total = lines.reduce((n, l) => n + l.amount, 0)
  const rules = (first ? s.rules.poCheck : s.rules.poWay) || {}
  const at: Record<Way, string> = first ? { wa: c.phone || '', mail: c.email || '' } : { wa: phoneOf(s, crew) || '', mail: installerEmails(s, crew)[0] || '' }
  const on: Record<Way, boolean> = { wa: !rules.noWa || !!rules.noMail, mail: !rules.noMail || !!rules.noWa }
  const turn = (w: Way) => {
    const next = { ...on, [w]: !on[w] }
    /* one of them is always on */
    if (!next.wa && !next.mail) next[w === 'wa' ? 'mail' : 'wa'] = true
    const o = { noWa: !next.wa || undefined, noMail: !next.mail || undefined }
    if (first) setCheck(o); else s.commit((st) => { st.rules.poWay = o }, undefined, { undo: false })
  }
  const keep = (w: Way, v: string) => {
    if (first) { setCheck(w === 'wa' ? { phone: v } : { email: v }); return }
    s.commit((st) => {
      const m = st.team.find((x) => x.key === crew)
      if (m) { if (w === 'wa') m.phone = v; else m.email = v } else st.team.push({ key: crew, first: PEOPLE[crew].name, role: 'crew', status: 'active', ...(w === 'wa' ? { phone: v } : { email: v }) })
    }, undefined, { undo: false })
  }
  /* a number or an email typed here is kept when it's sent */
  const [typed, setTyped] = React.useState<Partial<Record<Way, string>>>({})
  React.useEffect(() => setTyped({}), [who])
  const say: Record<Way, string> = { wa: typed.wa ?? at.wa, mail: typed.mail ?? at.mail }
  const good: Record<Way, boolean> = { wa: isPhone(say.wa), mail: isEmail(say.mail) }
  const ways = (['wa', 'mail'] as Way[]).filter((w) => on[w])
  const ready = ways.some((w) => good[w]) && ways.every((w) => good[w] || !say[w].trim())
  const send = () => { ways.forEach((w) => { if (good[w] && say[w].trim() !== at[w]) keep(w, say[w].trim()) }); onSend() }
  const people = s.team.filter((m) => m.role !== 'crew' && m.status !== 'off').map((m) => ({ key: m.key as string, label: `${m.first} ${m.last || ''}`.trim() }))
  const curKey = c.key || people.find((p) => p.label.toLowerCase() === c.name.toLowerCase())?.key || 'typed'
  const [see, setSee] = React.useState(false)
  return (
    <Modal level={level} size="sm" onClose={onClose} title={title} inlineClose fit footer={
      <div className="flex w-full items-center justify-end gap-2 max-sm:[&>*]:flex-1">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="primary" icon={<Send />} disabled={!ready} onClick={send} data-sendpo-go>Send to {who}</Button>
      </div>
    }>
      <div data-send-po>
        <div className="font-display text-[2.25rem] font-bold leading-none tracking-[-0.025em] tnum text-ink" data-sendpo-total>{fmtMoney(total)}</div>
        <div className="mt-2 break-words text-[1rem] leading-snug text-ink-2">{he} · {job?.name || 'A job'}</div>
        <div className="mt-5 overflow-hidden rounded-[1rem] border border-line bg-white">
          <div className="flex min-h-[4.25rem] items-center gap-4 px-4 py-3" data-check-first={first ? '1' : '0'}>
            <span className="min-w-0 flex-1">
              <span className="block text-[1rem] font-medium leading-snug text-ink">{c.name} approves it first</span>
              <span className="mt-0.5 block text-[0.875rem] leading-snug text-muted">
                {first ? <>Then it goes to {he} by itself. </> : <>Off. It goes right to {he}. </>}
                {first && <SearchSelect label="Who approves it" value={curKey} search={people.length > 6} width={300} searchPlaceholder="Type a name" options={curKey === 'typed' ? [{ key: 'typed', label: c.name }, ...people] : people}
                  onChange={(k) => { const m = s.team.find((x) => x.key === k); if (m && k !== curKey) setCheck({ name: m.first, key: m.key as PersonKey, phone: undefined, email: undefined }) }}
                  onCreate={(t) => setCheck({ name: t.trim(), key: undefined, phone: undefined, email: undefined })} addLabel="Someone else" createLabel={(t) => t}
                  trigger={<button type="button" className="font-medium text-brand-700 hover:underline" data-check-change>Change who</button>} />}
              </span>
            </span>
            <Switch on={first} onClick={() => setCheck({ on: !first })} label={`${c.name} approves it first`} />
          </div>
          <WayRow key={`wa|${who}`} way="wa" label="WhatsApp" who={who} value={at.wa} typed={typed.wa} on={on.wa} onTurn={() => turn('wa')} onType={(v) => setTyped((m) => ({ ...m, wa: v }))} />
          <WayRow key={`mail|${who}`} way="mail" label="Email" who={who} value={at.mail} typed={typed.mail} on={on.mail} onTurn={() => turn('mail')} onType={(v) => setTyped((m) => ({ ...m, mail: v }))} />
        </div>
        {!ways.some((w) => say[w].trim()) && <p className="mb-0 mt-3 text-[0.9375rem] leading-snug text-muted" data-sendpo-say>Put in {who}’s number or email once. It’s saved for next time.</p>}
        <button type="button" onClick={() => setSee(!see)} aria-expanded={see} className="mt-3 inline-flex min-h-10 items-center gap-1.5 text-[0.9375rem] font-semibold text-brand-700 hover:underline" data-sendpo-see>See what {who} gets<ChevronDown className={cn('h-4 w-4 transition-transform', see && 'rotate-180')} /></button>
        {see && <WhatHeGets level={level} jobId={jobId} crew={crew} lines={lines} sold={sold} id={id} change={change} first={first ? c.name : ''} />}
      </div>
    </Modal>
  )
}
/** one way to reach him: on or off, and where. None yet: it's typed right here, once */
function WayRow({ way, label, who, value, typed, on, onTurn, onType }: { way: Way; label: string; who: string; value: string; typed?: string; on: boolean; onTurn: () => void; onType: (v: string) => void }) {
  const open = on && (typed !== undefined || !value)
  return (
    <div className="border-t border-line-2 px-4 py-3" data-sendpo-way={way} data-on={on ? '1' : '0'}>
      <div className="flex min-h-[2.75rem] items-center gap-4">
        <span className="min-w-0 flex-1">
          <span className={cn('block text-[1rem] font-medium leading-snug', on ? 'text-ink' : 'text-muted')}>{label}</span>
          {!open && value && <span className="mt-0.5 block break-words text-[0.875rem] leading-snug text-muted">{way === 'wa' ? phoneShown(value) : value}{on && <button type="button" onClick={() => onType(way === 'wa' ? phoneShown(value) : value)} className="ml-2.5 font-medium text-brand-700 hover:underline" data-sendpo-edit>Change</button>}</span>}
        </span>
        <Switch on={on} onClick={onTurn} label={label} />
      </div>
      {open && (
        <div className="mt-1 pb-1">
          {way === 'wa' ? <PhoneInput value={typed ?? ''} onChange={onType} label={`${who}’s WhatsApp number`} />
            : <TextInput type="email" inputMode="email" autoComplete="off" value={typed ?? ''} onChange={(e) => onType(e.target.value)} placeholder="name@example.com" aria-label={`${who}’s email`} />}
        </div>
      )}
    </div>
  )
}
/** the very page the link opens, on a phone's width */
function WhatHeGets({ jobId, crew, lines, sold, id, change, first }: { level: number; jobId: string; crew: PersonKey; lines: IPOLine[]; sold?: number; id?: string; change?: boolean; first: string }) {
  const s = useStore()
  const [html, setHtml] = React.useState('')
  const job = s.jobs[jobId], he = PEOPLE[crew].short, from = PEOPLE[meOf(s.role)]?.short || 'the office'
  const total = lines.reduce((n, l) => n + l.amount, 0), sig = JSON.stringify([first, lines.map((l) => [l.item, l.qty, l.amount, l.room])])
  React.useEffect(() => {
    let live = true
    void import('@/lib/popage').then((m) => {
      if (!live) return
      const p = { job: job?.name || 'A job', address: job?.address && !/to confirm/i.test(job.address) ? job.address : undefined, id: id || 'PO', rooms: [] }
      setHtml((first ? m.renderCheck({ ...p, name: first, to: he, from, lines, sold: sold || undefined, change }) : m.renderPO({ ...p, name: he, rev: 1, lines: m.hisLines(lines), total })).replace(/<script>[\s\S]*?<\/script>/, ''))
    })
    return () => { live = false }
  }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="mx-auto mt-2 w-full max-w-[24.5rem] overflow-hidden rounded-[1.75rem] border-[0.375rem] border-[#2b2a27] bg-white">{html ? <iframe title={`What ${first || he} gets`} sandbox="" srcDoc={html} className="block h-[34rem] w-full border-0" data-sendpo-page /> : <div className="h-[34rem]" />}</div>
}
