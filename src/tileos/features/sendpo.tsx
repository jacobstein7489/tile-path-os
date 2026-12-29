/* (Dec 28, 19:19, Jacob: "It should be very simple with a nice link, easy, user-friendly") The one window before an installer's
 * PO goes out. (Dec 29, 10:16, Jacob: "What's going to happen when you press send? … You should have like preview. You should
 * see what it's going to look like before you send it") On the green: who gets it first and how it reaches him, his number and
 * his email put in once and kept. Beside it: what he gets, for real: the page his link opens, the WhatsApp message, the
 * email. Nothing goes out before its Send */
import * as React from 'react'
import { Check, Send } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { useSmall } from '@/tileos/lib/phone'
import { useStore, meOf, type Store } from '@/tileos/store'
import { Avatar, Button, SegmentTabs, TextInput } from '@/tileos/components/ui/core'
import { SearchSelect } from '@/tileos/components/ui/select'
import { fmtMoney, PEOPLE, type Job, type PersonKey } from '@/tileos/data/model'
import type { IPO, IPOLine } from '@/tileos/data/field'
import { formOf, formWords } from '@/lib/waforms'
import { peekPO } from '@/tileos/lib/utils'
import { Switch } from './automations'
import { checkerOf, checkFacts, looksItOver, setCheck, withHim } from './pocheck'
import { installerEmails } from './mailout'
import { MailPreview } from './mailwords'
import { MARK } from './docpaper'
import { askGoes, checkGoes, poGoes, type Goes } from './pomail'
import { ipoTotal } from './poratio'
import { phoneOf } from './ordered'
import { canWrite, officePhone, phoneShown } from './wachat'
import { loadForms, useWaForms } from './waforms-ui'
import { PhoneInput, isEmail, isPhone } from './reach'
import { PoShell } from './poview'

type Way = 'wa' | 'mail'
type Seen = 'page' | Way
const cash = (ls: IPOLine[]) => fmtMoney(ls.reduce((n, l) => n + l.amount, 0))
const where = (job?: Job) => ({ job: job?.name || 'A job', address: job?.address && !/to confirm/i.test(job.address) ? job.address : undefined, rooms: [] })
/** the link as it looks on WhatsApp (the real one is made when it goes) */
const linkOf = (id: string) => `https://cobblestone.lovable.app/p/${id}`

/* ================= his PO: to whoever approves it first, or right to him ================= */
export function SendPo({ level, jobId, crew, lines, ests, id: known, rev, change, give, start, bare = 0, onSend, onClose }: {
  level: number; jobId: string; crew: PersonKey; lines: IPOLine[]
  /** the estimates it's made from (whoever approves it sees what the customer pays beside it) */ ests?: string[]
  id?: string; /** the revision this will be */ rev?: number
  /** he has the PO: this is a change to it */ change?: boolean; /** the job was put to a few: this gives it to him */ give?: boolean
  /** who it opens on */ start: 'check' | 'him'
  /** lines with no pay yet: it can go to whoever approves it, not to the installer */ bare?: number
  onSend: (first: boolean) => void; onClose: () => void
}) {
  const s = useStore()
  const job = s.jobs[jobId], he = PEOPLE[crew].short, c = checkerOf(s), david = looksItOver(s)
  const [to, setTo] = React.useState(david ? start : 'him')
  const first = to === 'check', who = first ? c.name : he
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
  const flip = (k: 'check' | 'him') => { setTo(k); setTyped({}) }
  const say: Record<Way, string> = { wa: typed.wa ?? at.wa, mail: typed.mail ?? at.mail }
  const good: Record<Way, boolean> = { wa: isPhone(say.wa), mail: isEmail(say.mail) }
  const ways = (['wa', 'mail'] as Way[]).filter((w) => on[w])
  const ready = ways.some((w) => good[w]) && ways.every((w) => good[w] || !say[w].trim()) && (first || !bare)
  const send = () => { ways.forEach((w) => { if (good[w] && say[w].trim() !== at[w]) keep(w, say[w].trim()) }); onSend(first) }
  const people = s.team.filter((m) => m.role !== 'crew' && m.status !== 'off').map((m) => ({ key: m.key as string, label: `${m.first} ${m.last || ''}`.trim() }))
  const curKey = c.key || people.find((p) => p.label.toLowerCase() === c.name.toLowerCase())?.key || 'typed'
  /* what goes out, word for word, and the page it opens */
  const id = known || peekPO(), from = PEOPLE[meOf(s.role)]?.short || 'the office', total = lines.reduce((n, l) => n + l.amount, 0)
  const goes = first ? checkGoes(s, { id, jobId, crew, lines, who: c.name }, linkOf(id)) : poGoes(s, { id, jobId, crew, rev, lines, changes: [] }, linkOf(id))
  const html = usePage(JSON.stringify([to, c.name, lines]), (m) => (first ? m.renderCheck({ ...where(job), id, name: c.name, to: he, from, lines, ...checkFacts(s, { jobId, lines, ests, id: known }), change }) : m.renderPO({ ...where(job), id, name: he, rev: rev || 1, lines: m.hisLines(lines), total })))
  const [seen, setSeen] = React.useState<Seen>('page')
  const both = (
    <div role="radiogroup" aria-label="Who gets it" className="flex flex-col gap-1.5" data-send-po={to}>
      {([...(david ? ['check' as const] : []), 'him' as const]).map((k) => {
        const mine = k === to, words = k === 'check' ? <>He can change it and approve it. Then it goes to {he} by itself.</> : <>He accepts it, or says why not.</>
        return (
          <div key={k} className={cn('overflow-hidden rounded-[0.875rem] transition-colors', mine ? 'on-paper bg-[#f7f4ed] shadow-[0_0.375rem_1.25rem_-0.5rem_rgba(0,0,0,.35)]' : 'hover:bg-white/[.07]')} data-send-to={k}>
            <button type="button" role="radio" aria-checked={mine} onClick={() => flip(k)} className="flex w-full items-start gap-3 rounded-[0.875rem] px-3.5 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-white/60">
              {david && <Mark on={mine} />}
              <span className="min-w-0 flex-1">
                <span className="block text-[1rem] font-semibold leading-[1.375rem] text-ink">{k === 'check' ? `${c.name} first` : david ? `Right to ${he}` : he}</span>
                <span className="mt-0.5 block text-[0.875rem] leading-snug text-muted">{words}</span>
              </span>
            </button>
            {mine && (
              <div className="px-3.5 pb-1.5">
                <WayRow key={`wa|${who}`} way="wa" label="WhatsApp" who={who} value={at.wa} typed={typed.wa} on={on.wa} onTurn={() => turn('wa')} onType={(v) => setTyped((m) => ({ ...m, wa: v }))} />
                <WayRow key={`mail|${who}`} way="mail" label="Email" who={who} value={at.mail} typed={typed.mail} on={on.mail} onTurn={() => turn('mail')} onType={(v) => setTyped((m) => ({ ...m, mail: v }))} />
                {!ways.some((w) => say[w].trim()) && <p className="mb-0 mt-1 pb-2 text-[0.875rem] leading-snug text-muted" data-sendpo-say>Put in his number or his email. It’s saved for next time.</p>}
                {k === 'check' && (
                  <div className="border-t border-line-2 py-1">
                    <SearchSelect label="Who approves it" value={curKey} search={people.length > 6} width={300} searchPlaceholder="Type a name" options={curKey === 'typed' ? [{ key: 'typed', label: c.name }, ...people] : people}
                      onChange={(p) => { const m = s.team.find((x) => x.key === p); if (m && p !== curKey) { setCheck({ name: m.first, key: m.key as PersonKey, phone: undefined, email: undefined }); setTyped({}) } }}
                      onCreate={(x) => { setCheck({ name: x.trim(), key: undefined, phone: undefined, email: undefined }); setTyped({}) }} addLabel="Someone else" createLabel={(x) => x}
                      trigger={<button type="button" className="min-h-10 text-[0.9375rem] font-semibold text-brand-700 hover:underline" data-check-change>Someone else approves it</button>} />
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
  const name = first ? c.name : he
  return (
    <PoShell level={level} size="est" sideWide onClose={onClose} name={job?.name || 'A job'} sub={<span data-sendpo-total>{he}, {cash(lines)}</span>}
      side={both} top={both} title={`What ${name} gets`} tools={<Tabs value={seen} onChange={setSeen} on={on} />} always
      footer={
        <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
          {!first && bare > 0 && <span className="mr-auto min-w-0 text-[0.9375rem] font-medium text-warn-700 max-sm:w-full" data-sendpo-bare>{bare} {bare === 1 ? 'line has' : 'lines have'} no price yet</span>}
          <Button onClick={onClose} className="max-sm:flex-1">Cancel</Button>
          <Button variant="primary" icon={<Send />} disabled={!ready} onClick={send} className="max-sm:flex-1" data-sendpo-go>{give && !first ? `Give it to ${he}` : `Send to ${name}`}</Button>
        </div>
      }>
      <Gets seen={seen} name={name} html={html} goes={goes} phone={good.wa ? say.wa : at.wa} full={first ? c.name : PEOPLE[crew].name} project={job?.name || 'a job'} />
    </PoShell>
  )
}

/* ================= a few are asked if they can do it: each one's page ================= */
export function SendAsk({ level, jobId, list, at: at0, stop, onSend, onClose }: { level: number; jobId: string; list: { crew: PersonKey; lines: IPOLine[] }[]; /** whose is open */ at?: PersonKey; /** why it can't go yet */ stop?: string; onSend: () => void; onClose: () => void }) {
  const s = useStore(), job = s.jobs[jobId]
  const [at, setAt] = React.useState<PersonKey>(at0 || list[0].crew)
  const [seen, setSeen] = React.useState<Seen>('page')
  const one = list.find((x) => x.crew === at) || list[0], he = PEOPLE[one.crew].short
  const html = usePage(JSON.stringify([one.crew, one.lines]), (m) => m.renderAsk({ ...where(job), name: he, lines: one.lines }))
  const how = (c: PersonKey) => [phoneOf(s, c) ? 'WhatsApp' : '', installerEmails(s, c).length ? 'email' : ''].filter(Boolean).join(' and ')
  const rows = (
    <div role="radiogroup" aria-label="Who is asked" className="flex flex-col gap-1" data-send-ask={list.length}>
      {list.map((x) => (
        <button key={x.crew} type="button" role="radio" aria-checked={x.crew === one.crew} onClick={() => setAt(x.crew)} data-ask-see={x.crew}
          className={cn('flex w-full items-center gap-3 rounded-[0.875rem] px-3 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60', x.crew === one.crew ? 'on-paper bg-[#f7f4ed] shadow-[0_0.375rem_1.25rem_-0.5rem_rgba(0,0,0,.35)]' : 'hover:bg-white/[.07]')}>
          <span className="on-paper inline-flex shrink-0"><Avatar who={x.crew} size={30} /></span>
          <span className="min-w-0 flex-1"><span className="block break-words text-[0.9375rem] font-semibold leading-snug text-ink">{PEOPLE[x.crew].name}</span><span className="block text-[0.8125rem] leading-snug text-muted">{how(x.crew).replace(/^./, (y) => y.toUpperCase())}</span></span>
          <span className="shrink-0 text-[1rem] font-semibold tnum text-ink">{cash(x.lines)}</span>
        </button>
      ))}
    </div>
  )
  return (
    <PoShell level={level} size="est" sideWide onClose={onClose} name={job?.name || 'A job'} sub="Nobody has the job until you give it."
      side={rows} top={rows} title={`What ${he} gets`} tools={<Tabs value={seen} onChange={setSeen} on={{ wa: !!phoneOf(s, one.crew), mail: !!installerEmails(s, one.crew).length }} />} always
      footer={
        <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">{stop && <span className="mr-auto min-w-0 text-[0.9375rem] font-medium text-warn-700 max-sm:w-full">{stop}</span>}<Button onClick={onClose} className="max-sm:flex-1">Cancel</Button><Button variant="primary" icon={<Send />} disabled={!!stop} onClick={onSend} className="max-sm:flex-1" data-sendask-go>{list.length > 1 ? `Ask ${list.length} installers` : `Ask ${he}`}</Button></div>
      }>
      <Gets seen={seen} name={he} html={html} goes={askGoes(s, { jobId, crew: one.crew, lines: one.lines }, linkOf('PO'))} phone={phoneOf(s, one.crew) || ''} full={PEOPLE[one.crew].name} project={job?.name || 'a job'} />
    </PoShell>
  )
}

/* ================= a PO that's out: what he has ================= */
export function SeePo({ level, p, onClose }: { level: number; p: IPO; onClose: () => void }) {
  const s = useStore(), job = s.jobs[p.jobId], he = PEOPLE[p.crew].short
  /* with the one who approves it: his page. Else the installer's, with his answer on it */
  const c = withHim(p) ? p.check! : undefined, lines = c?.lines || p.lines, name = c ? c.who : he
  const all = c ? lines.reduce((n, l) => n + l.amount, 0) : ipoTotal(p)
  const said = p.status === 'Accepted' || p.status === 'Rejected' ? { ok: p.status === 'Accepted', day: p.date, ...(p.reason ? { reason: p.reason } : {}) } : undefined
  const html = usePage(JSON.stringify([lines, p.status, p.rev, name]), (m) => (c ? m.renderCheck({ ...where(job), id: p.id, name, to: he, from: c.from || 'the office', lines, sold: c.sold, est: c.est, limit: c.limit, also: c.also, change: !!c.lines })
    : m.renderPO({ ...where(job), id: p.id, name: he, rev: p.rev || 1, lines: m.hisLines(m.withChanges(p)), total: all, ...(said ? { answer: said } : {}) })))
  const [seen, setSeen] = React.useState<Seen>('page')
  return (
    <PoShell level={level} size="est" onClose={onClose} name={job?.name || 'A job'} sub={`${p.id}, ${fmtMoney(all)}`} title={`What ${name} has`} tools={<Tabs value={seen} onChange={setSeen} on={{ wa: true, mail: true }} />} always
      footer={<div className="flex w-full justify-end"><Button onClick={onClose} className="max-sm:w-full">Close</Button></div>}>
      <Gets seen={seen} name={name} html={html} goes={c ? checkGoes(s, { id: p.id, jobId: p.jobId, crew: p.crew, lines, who: name }, linkOf(p.id)) : poGoes(s, p, linkOf(p.id))} phone={(c ? checkerOf(s).phone : phoneOf(s, p.crew)) || ''} full={c ? name : PEOPLE[p.crew].name} project={job?.name || 'a job'} />
    </PoShell>
  )
}

/* ---------------- who, and how it reaches him ---------------- */
const Mark = ({ on }: { on: boolean }) => <span className={cn('mt-px inline-flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center rounded-full', on ? 'bg-forest-600 text-white' : 'border-[1.5px] border-white/40')} aria-hidden>{on && <Check className="h-3.5 w-3.5" strokeWidth={3.2} />}</span>
/** one way to reach him: on or off, and where. None yet: it's typed right here, once */
function WayRow({ way, label, who, value, typed, on, onTurn, onType }: { way: Way; label: string; who: string; value: string; typed?: string; on: boolean; onTurn: () => void; onType: (v: string) => void }) {
  const open = on && (typed !== undefined || !value)
  return (
    <div className="border-t border-line-2 py-2.5" data-sendpo-way={way} data-on={on ? '1' : '0'}>
      <div className="flex items-center gap-3">
        <span className={cn('min-w-0 flex-1 text-[0.9375rem] font-medium leading-snug', on ? 'text-ink' : 'text-muted')}>{label}</span>
        <Switch on={on} onClick={onTurn} label={label} />
      </div>
      {!open && value && (
        <div className="mt-0.5 flex items-baseline gap-3 text-[0.875rem] leading-snug text-muted">
          <span className="min-w-0 flex-1 break-words">{way === 'wa' ? phoneShown(value) : value}</span>
          {on && <button type="button" onClick={() => onType(way === 'wa' ? phoneShown(value) : value)} className="shrink-0 font-medium text-brand-700 hover:underline" data-sendpo-edit>Change</button>}
        </div>
      )}
      {open && (
        <div className="mt-2 pb-1">
          {way === 'wa' ? <PhoneInput value={typed ?? ''} onChange={onType} label={`${who}’s WhatsApp number`} />
            : <TextInput type="email" inputMode="email" autoComplete="off" value={typed ?? ''} onChange={(e) => onType(e.target.value)} placeholder="name@example.com" aria-label={`${who}’s email`} className="w-full" />}
        </div>
      )}
    </div>
  )
}

/* ---------------- what he gets ---------------- */
function Tabs({ value, onChange, on }: { value: Seen; onChange: (k: Seen) => void; on: Record<Way, boolean> }) {
  const items = ([['page', 'His page'], ['wa', 'WhatsApp'], ['mail', 'Email']] as [Seen, string][]).filter(([k]) => k === 'page' || on[k]).map(([key, label]) => ({ key, label }))
  React.useEffect(() => { if (!items.some((x) => x.key === value)) onChange('page') })
  return <SegmentTabs value={value} onChange={onChange} items={items} className="max-sm:!flex max-sm:[&>button]:flex-1" />
}
type Pages = typeof import('@/lib/popage') & typeof import('@/lib/checkpage')
/** the page's own code comes when it's looked at (it lives with the pages, not with the app) */
function usePage(key: string, draw: (m: Pages) => string): string {
  const [m, setM] = React.useState<Pages | null>(null)
  React.useEffect(() => { let on = true; void Promise.all([import('@/lib/popage'), import('@/lib/checkpage')]).then(([a, b]) => { if (on) setM(() => ({ ...a, ...b })) }); return () => { on = false } }, [])
  /* to look at: nothing on it can be pressed, but an area opens */
  return React.useMemo(() => (m ? draw(m).replace(/<script>[\s\S]*?<\/script>/g, '').replace('</head>', '<style>a,button,input,textarea,label{pointer-events:none}@media(max-width:340px){html{zoom:.8}}</style></head>') : ''), [m, key]) // eslint-disable-line react-hooks/exhaustive-deps
}
function Gets({ seen, name, html, goes, phone, full, project }: { seen: Seen; name: string; html: string; goes: Goes; phone: string; full: string; project: string }) {
  return (
    <div className="flex min-h-full justify-center rounded-[1rem] bg-canvas px-4 py-5 max-sm:-mx-1 max-sm:p-0 max-sm:bg-transparent" data-gets={seen}>
      {seen === 'page' ? <PageShown html={html} title={`What ${name} gets`} /> : seen === 'wa' ? <Chat goes={goes} phone={phone} full={full} project={project} /> : <MailPreview subject={goes.mail.subject} html={goes.mail.html} className="h-fit w-full max-w-[37.5rem]" />}
    </div>
  )
}
/** the very page his link opens. A computer: his phone, drawn a little smaller. A phone: all of it */
function PageShown({ html, title }: { html: string; title: string }) {
  const small = useSmall()
  const ref = React.useRef<HTMLIFrameElement>(null)
  const [h, setH] = React.useState(480)
  const watch = () => {
    const d = ref.current?.contentDocument
    if (!d?.body) return
    const fit = () => setH(Math.max(240, Math.ceil(d.body.getBoundingClientRect().height)))
    fit()
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(d.body)
  }
  return (
    <div className="h-[calc(92vh-15.5rem)] min-h-[25rem] w-[20.75rem] overflow-hidden rounded-[1.75rem] border-[0.375rem] border-[#2b2a27] bg-white max-sm:h-auto max-sm:min-h-0 max-sm:w-full max-sm:rounded-[1.25rem] max-sm:border max-sm:border-line">
      {html && <iframe ref={ref} onLoad={watch} title={title} sandbox="allow-same-origin" srcDoc={html} className="block h-full w-full border-0" style={small ? { height: h } : undefined} data-sendpo-page />}
    </div>
  )
}
/** the message on WhatsApp. More than a day since he wrote to the office: WhatsApp takes only an approved message, or asks him
 *  to answer first */
function Chat({ goes, phone, full, project }: { goes: Goes; phone: string; full: string; project: string }) {
  const s = useStore() as Store, us = officePhone(s)
  const forms = useWaForms((x) => x.forms)
  React.useEffect(() => { void loadForms() }, [])
  const f = formOf(goes.form)!, ok = !forms || forms.find((x) => x.key === goes.form)?.status === 'approved'
  const as = canWrite(s, phone) ? 'words' : ok ? 'form' : 'reply', blanks = [full.split(/\s+/)[0] || 'there', project]
  return (
    <div className="flex h-fit w-full max-w-[24.5rem] flex-col gap-2 overflow-hidden rounded-[1.25rem] border border-line bg-[#ece5da] pb-5" data-wa-as={as}>
      <div className="mb-2 flex items-center gap-2.5 bg-pure px-4 py-3">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forest-700 [&_path]:!fill-[#f6f3ec] [&_svg]:h-5 [&_svg]:w-5" dangerouslySetInnerHTML={{ __html: MARK }} />
        <span className="min-w-0 text-[0.9375rem] font-semibold leading-snug text-ink">Cobblestone{us && <span className="block text-[0.8125rem] font-normal text-muted" data-wa-from>{phoneShown(us)}</span>}</span>
      </div>
      {as === 'words' ? <Bubble text={goes.text} /> : as === 'form' ? <Bubble text={formWords(f, blanks)} button={f.button?.text} /> : (
        <>
          <Bubble text={formWords(formOf('reply')!, blanks)} />
          <p className="m-0 px-5 py-1.5 text-center text-[0.875rem] leading-snug text-ink-2" data-wa-first>He hasn’t written to the office today, so WhatsApp asks him to answer first. This comes the moment he does.</p>
          <Bubble text={goes.text} faint />
        </>
      )}
    </div>
  )
}
function Bubble({ text, button, faint }: { text: string; button?: string; faint?: boolean }) {
  const parts = text.split(/(https?:\/\/\S+)/)
  return (
    <div className={cn('mx-4 max-w-[19rem] self-start overflow-hidden rounded-[0.875rem] rounded-tl-[0.25rem] bg-[#ffffff] text-[0.9375rem] leading-[1.4] text-ink shadow-[0_1px_1px_rgba(31,30,27,.08)]', faint && 'opacity-60')} data-wa-bubble>
      <p className="m-0 break-words px-3.5 py-2.5">{parts.map((x, i) => (i % 2 ? <span key={i} className="text-brand-700 underline">{x}</span> : <React.Fragment key={i}>{x}</React.Fragment>))}</p>
      {button && <div className="border-t border-line-2 px-3.5 py-2.5 text-center font-semibold text-brand-700">{button}</div>}
    </div>
  )
}
