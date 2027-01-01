/* (Dec 31, 16:57, Jacob: "I want to know if the vendor and the GC's portal is worked out") A builder's own page (lib/clientpage), from the office's
 * side: whose page it is, the page as he sees it, and the link going to one of his people, on WhatsApp or by email. Always the same
 * link, so one he got before is still good. A private customer isn't one person: each project of his has its own page */
import * as React from 'react'
import { ChevronDown, Copy, LogOut, Mail, Send } from 'lucide-react'
import { meOf, useStore, type Store } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { Menu, MenuItem } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { REAL, backToMe } from '@/tileos/lib/save'
import { copyText } from '@/tileos/lib/share'
import { showPop } from '@/tileos/lib/pop'
import { md, TODAY } from '@/tileos/lib/today'
import { clientView, coWaits, coWhat } from '@/tileos/lib/clientview'
import { dayHere } from '@/lib/wajob'
import { clientWords, isMany } from '@/lib/clientwords'
import type { ClientView } from '@/lib/clientpage'
import type { Job } from '@/tileos/data/model'
import { emailWork, mailLive, pageMail } from './mailout'
import { noLink } from './pocheck'
import { PoShell } from './poview'
import { Gets, still, Tabs, type Seen } from './sendpo'
import { SendButton, type OwnMsg } from './ownwa'
import { officePhone, phoneShown } from './wachat'
import { updatePeople } from './updateout'

/** whose page: a builder's, or one project's */
export type Whose = { client: string } | { job: string }
type S0 = Pick<Store, 'jobs' | 'clients'>
/** the page a project is on: its builder's, or its own (a private customer) */
export const pageOfJob = (s: S0, job?: Job): Whose | undefined => (!job ? undefined : s.clients[job.clientId] && !isMany(s.clients[job.clientId].name) ? { client: job.clientId } : { job: job.id })
/** whose it is, by name */
export const pageName = (s: S0, w: Whose) => ('client' in w ? s.clients[w.client]?.name : s.jobs[w.job]?.name) || 'The client'

/** who it can go to: his people (the project's own, when it's one project's page). Whoever pays the bills and the designer aren't first */
export type Reach1 = { id: string; name: string; role?: string; phone?: string; email?: string }
const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10), EMAIL = /^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/
export function pagePeople(s: Store, w: Whose): Reach1[] {
  if ('job' in w) return updatePeople(s, w.job).map(({ id, name, role, phone, email }) => ({ id, name, ...(role ? { role } : {}), ...(phone ? { phone } : {}), ...(email ? { email } : {}) }))
  const c = s.clients[w.client], seen = new Set<string>()
  if (!c) return []
  const at = (m: { kind: string; value: string }[] | undefined, k: string) => m?.find((r) => r.kind === k)?.value
  return [...(c.contacts || []).map((x) => ({ name: x.name || x.role, role: x.name && x.role !== x.name ? x.role : undefined, phone: x.phone || at(x.more, 'phone'), email: x.email || at(x.more, 'email') })), { name: c.name, role: 'The office', phone: c.phone || at(c.more, 'phone'), email: c.email || at(c.more, 'email') }]
    .flatMap((x): Reach1[] => {
      const phone = ten(x.phone).length === 10 ? ten(x.phone) : undefined, email = EMAIL.test((x.email || '').trim()) ? x.email!.trim().toLowerCase() : undefined, keys = [phone, email].filter(Boolean) as string[]
      if (!keys.length || keys.every((k) => seen.has(k))) return []
      keys.forEach((k) => seen.add(k))
      return [{ id: keys[0], name: x.name || keys[0], ...(x.role ? { role: x.role } : {}), ...(phone ? { phone } : {}), ...(email ? { email } : {}) }]
    })
    .sort((a, b) => Number(later(a.role)) - Number(later(b.role)))
}
const later = (r?: string) => /design|bill|account|payable|\bap\b|invoice|financ|book/i.test(r || '')
const firstOf = (p?: Reach1) => { const f = (p?.name || '').split(/\s+/)[0]; return !p || /^(?:the|gc|site|project|owner|office|accounts?|builder|construction|estimating)\b/i.test(p.name) || /\d/.test(f) || p.role === 'The office' ? undefined : f }

/** the page's link, made on the server; the same one every time */
export function usePageLink(w?: Whose): string | undefined {
  const key = w ? JSON.stringify(w) : '', [got, setGot] = React.useState<{ key: string; url: string }>()
  /* (the links go to the published site: not there yet, there's no link, and pressing says why) */
  React.useEffect(() => { let on = true; if (w && REAL.clientLink) void Promise.all([REAL.clientLink(w), REAL.pagesLive?.() ?? true]).then(([url, live]) => { if (on && url && live) setGot({ key, url }) }); return () => { on = false } }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return got?.key === key ? got.url : undefined
}
/** his page worked out here: the sample company (the real one's is made on the server, with what QuickBooks has) */
export function viewHere(s: Store, w: Whose): ClientView {
  const jobs = 'job' in w ? [s.jobs[w.job]].filter(Boolean) : Object.values(s.jobs).filter((j) => j.clientId === w.client), us = ten(officePhone(s)), one = 'job' in w
  const starts = Object.fromEntries(jobs.map((j) => [j.id, s.bookings.filter((b) => b.jobId === j.id && b.start >= TODAY && b.status !== 'hold' && b.status !== 'pending').map((b) => b.start).sort()[0]]))
  return clientView({ name: pageName(s, w), ...(one ? { one } : {}), today: TODAY, jobs, rooms: s.rooms, diary: s.diary, starts, money: s.money, said: s.clients[jobs[0]?.clientId || '']?.said, link: () => '#', see: () => '#', ...(us.length === 10 ? { office: us } : {}) })
}
/** the page as he'd open it now */
export function useHisPage(w: Whose): { html: string; failed?: boolean } {
  const s = useStore(), key = JSON.stringify(w), [got, setGot] = React.useState<{ key: string; html: string; failed?: boolean }>({ key: '', html: '' })
  React.useEffect(() => {
    let on = true
    const real = REAL.clientLook
    void (real ? real(w) : import('@/lib/clientpage').then((m) => m.renderClient(viewHere(useStore.getState(), w)))).then((html) => { if (on) setGot({ key, html: html ? still(html) : '', failed: !html }) }).catch(() => { if (on) setGot({ key, html: '', failed: true }) })
    return () => { on = false }
  }, [key, s.money, s.diary, s.jobs]) // eslint-disable-line react-hooks/exhaustive-deps
  return got.key === key ? got : { html: '' }
}
/** what waits for his yes, in his own words: "CO-004 for 119 Park Place" */
export function waitsFor(s: Store, w: Whose) {
  const of = s.money.filter((m) => coWaits(m) && !m.said?.ok && ('job' in w ? m.jobId === w.job : s.jobs[m.jobId]?.clientId === w.client))
  return { n: of.length, one: of[0] ? `${coWhat(of[0]).no} for ${s.jobs[of[0].jobId]?.name}` : undefined, sum: of[0]?.amount || 0 }
}
/** the message with his link. co: about that change order */
export const pageMsg = (s: Store, w: Whose, p: Reach1, link: string, co?: string): OwnMsg | undefined => {
  const at = waitsFor(s, w)
  return p.phone ? { name: p.name, phone: p.phone, text: clientWords({ first: firstOf(p), link, asks: co ? 1 : at.n, one: co || at.one }), mark: { t: 'page', ...('client' in w ? { client: w.client } : { job: w.job }) } } : undefined
}

/* ================= his page, and sending it ================= */
export function ClientPageModal({ client, job, level }: { client?: string; job?: string; level: number }) {
  const s = useStore(), w: Whose = client ? { client } : { job: job || '' }, name = pageName(s, w), people = pagePeople(s, w), link = usePageLink(w), page = useHisPage(w)
  const [at, setAt] = React.useState(people[0]?.id || ''), [seen, setSeen] = React.useState<Seen>('page'), [busy, setBusy] = React.useState(false)
  const to = people.find((p) => p.id === at) || people[0], who = to?.name || 'them', url = link || `https://cobblestone.lovable.app/p/${'client' in w ? 'g' : 'h'}.page`
  const msg = to && link ? pageMsg(s, w, to, link) : undefined, had = 'client' in w ? s.clients[w.client]?.linked : s.jobs[w.job]?.linked, asks = waitsFor(s, w)
  const words = clientWords({ first: firstOf(to), link: url, asks: asks.n, one: asks.one }), mail = pageMail(s, { name, first: firstOf(to) || 'there', link: url, asks: asks.n, one: asks.one, sum: asks.sum })
  const email = async () => {
    if (!to?.email || busy) return
    if (REAL.cloud && !link) return void noLink()
    setBusy(true)
    const ok = await emailWork([to.email], mail)
    setBusy(false)
    if (!ok) { showPop({ title: 'The email didn’t go', sub: mailLive() ? 'Try again in a minute.' : 'Email isn’t set up yet: Settings, Email.', tone: 'warn' }); return }
    s.commit((st) => { const was = 'client' in w ? st.clients[w.client] : st.jobs[w.job]; if (was) was.linked = { to: to.name, at: new Date().toISOString() } }, `Emailed to ${to.name}`)
  }
  const list = (
    <div role="radiogroup" aria-label="Who gets it" className="flex flex-col gap-1">
      {people.map((p) => (
        <button key={p.id} type="button" role="radio" aria-checked={p.id === to?.id} onClick={() => setAt(p.id)} data-page-to={p.id}
          className={cn('block w-full rounded-[0.875rem] px-3.5 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60', p.id === to?.id ? 'on-paper bg-[#f7f4ed] shadow-[0_0.375rem_1.25rem_-0.5rem_rgba(0,0,0,.35)]' : 'hover:bg-white/[.07]')}>
          <span className="block break-words text-[0.9375rem] font-semibold leading-snug text-ink">{p.name}</span><span className="block break-words text-[0.8125rem] leading-snug text-muted">{[p.role, p.phone ? phoneShown(p.phone) : p.email].filter(Boolean).join(', ')}</span>
        </button>
      ))}
      {!people.length && <p className="m-0 px-3.5 text-[0.9375rem] leading-snug text-ink-2">Nobody here has a phone or an email yet.</p>}
    </div>
  )
  return (
    <PoShell level={level} size="est" onClose={s.close} name={name} sub={had ? `Sent to ${had.to}, ${md(dayHere(had.at) || TODAY)}` : 'Always the same link'} side={list} top={list} title="What they see" always
      tools={<Tabs value={seen} onChange={setSeen} on={{ wa: !!to?.phone, mail: !!to?.email }} page="Their page" />}
      footer={
        <div className="flex w-full items-center justify-end gap-2.5 max-sm:flex-wrap">
          {link && <Button variant="ghost" icon={<Copy />} onClick={() => void copyText(link)} className="mr-auto max-sm:hidden" data-page-copy>Copy the link</Button>}
          {/* (a phone: one button to send it, the rest under More) */}
          {link && to && <span className="contents sm:hidden"><Menu align="start" width={240} trigger={<Button className="max-sm:flex-none sm:hidden" iconRight={<ChevronDown className="h-4 w-4" />} data-page-more>More</Button>}><MenuItem icon={<Copy className="h-4 w-4" />} onSelect={() => void copyText(link)}>Copy the link</MenuItem>{to.email && to.phone && <MenuItem icon={<Mail className="h-4 w-4" />} onSelect={() => void email()}>Email it</MenuItem>}</Menu></span>}
          {!people.length && <Button variant="primary" onClick={() => s.open('client' in w ? { t: 'newclient', id: w.client } : { t: 'jobcontact', jobId: w.job })} className="max-sm:flex-1" data-page-add>Add a phone or email</Button>}
          {to?.email && <Button variant={to.phone ? 'secondary' : 'primary'} icon={<Mail />} disabled={busy} onClick={() => void email()} className={cn('max-sm:flex-1', to.phone && 'max-sm:hidden')} data-page-mail>{busy ? 'Sending' : 'Email it'}</Button>}
          {to?.phone && <SendButton msg={msg} alone go={() => void noLink()} icon={<Send />} className="max-sm:flex-1" data-page-send>{firstOf(to) ? `Send to ${firstOf(to)}` : 'Send it'}</SendButton>}
        </div>
      }>
      {page.failed && seen === 'page' ? <div className="py-10 text-center text-[0.9375rem] text-muted" data-page-failed>Their page can’t be shown right now. Try again in a minute.</div>
        : <Gets seen={seen} name={name} html={page.html} goes={{ text: words, form: 'po', mail }} phone={to?.phone || ''} full={who} project="Your projects" />}
    </PoShell>
  )
}

/** signed in the way a builder would be: there's nothing to sign in to, it's the page his link opens */
export function PortalView() {
  const s = useStore(), mine = s.team.filter((m) => m.role === 'client' && m.clientId && s.clients[m.clientId]), id = (mine.find((m) => m.key === meOf('client')) || mine[0])?.clientId || Object.values(s.jobs).map((j) => j.clientId).find((c) => s.clients[c] && !isMany(s.clients[c].name)) || ''
  const page = useHisPage({ client: id })
  return (
    <div className="flex h-dvh flex-col bg-canvas" data-portal={id}>
      <header className="flex min-h-[3.25rem] shrink-0 items-center gap-3 bg-forest-800 px-4 text-[0.9375rem] text-[#f6f3ec]"><span className="min-w-0 flex-1 break-words">What {pageName(s, { client: id })} sees</span><button type="button" onClick={backToMe} className="inline-flex min-h-[2.5rem] shrink-0 items-center gap-2 rounded-full bg-white/[.12] px-4 font-medium text-white hover:bg-white/[.18]" data-portal-back><LogOut className="h-4 w-4" />Back to me</button></header>
      <iframe title="Their page" sandbox="allow-same-origin" srcDoc={page.html} className="block min-h-0 w-full flex-1 border-0" data-portal-page />
    </div>
  )
}
