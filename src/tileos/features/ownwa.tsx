/* (Dec 29, 13:07, Jacob: "David said he didn't get a PO, so fix it up, please") A WhatsApp goes from whoever sends it: his chat opens with
 * the message written, and he taps send there. Nothing in between can stop it, and he sees it go.
 * (Dec 30, 20:53: "we rely on WhatsApp, they rely on WhatsApp… you got to think this through") the only way it goes now (lib/wahand): the
 * office's number was closed days after software was connected to it. So it's one press: the button that says Send is the link itself,
 * made while the window is still being looked at (SendButton). Where that can't be, the small window here has the same link.
 * (Dec 29, 17:18: "but I can't use it, right?") an iPhone with both WhatsApps may open the one that's locked: the same words go by text
 * message too, one tap */
import * as React from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { useStore, meOf, clockNow, NOW, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button, buttonClass, type BtnVariant } from '@/tileos/components/ui/core'
import { byHand } from '@/lib/wahand'
import { REAL } from '@/tileos/lib/save'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY } from '@/tileos/lib/today'
import { copyText } from '@/tileos/lib/share'
import { popGone } from '@/tileos/lib/pop'
import { sentDay } from './dayjobs'
import { phoneShown } from './wachat'

const S = () => useStore.getState()
const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)
/** what it's about, to put down that he has it */
export type OwnMark = { t: 'check' | 'po'; id: string; /** and whose, on which job: made before it's sent, it's looked at again then */ jobId?: string; crew?: PersonKey } | { t: 'ask'; id: string; crew: PersonKey } | { t: 'day'; day: string; ids: string[] } | { t: 'job'; jobId: string; entry: string } | { t: 'chat'; id: string; p: string } | /** (Dec 31) asked for this week's bill */ { t: 'bill'; crew: PersonKey } | /** a builder's own page, one project's, or (Jan 1) an installer's */ { t: 'page'; client?: string; job?: string; crew?: PersonKey }
export type OwnMsg = { name: string; phone: string; text: string; mark?: OwnMark }
/** WhatsApp goes by hand (lib/wahand): the way it is, unless another number was connected to Tile OS on purpose */
export const handNow = () => byHand(S().rules)
export const useHand = () => useStore((s) => byHand(s.rules))

/** his chat, with the message written: WhatsApp on a phone, WhatsApp Web on a computer */
export function ownLink(m: Pick<OwnMsg, 'phone' | 'text'>): string {
  const q = encodeURIComponent(m.text), phone = `1${ten(m.phone)}`
  return onPhone() ? `https://wa.me/${phone}?text=${q}` : `https://web.whatsapp.com/send?phone=${phone}&text=${q}`
}
/** the same, in Messages (a phone): his number and the words in it */
export const textLink = (m: Pick<OwnMsg, 'phone' | 'text'>) => `sms:+1${ten(m.phone)}${/iphone|ipad|mac/i.test(typeof navigator === 'undefined' ? '' : navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(m.text)}`
const onPhone = () => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
const keyOf = (k: OwnMark) => (k.t === 'job' ? `job|${k.jobId}|${k.entry}` : k.t === 'chat' ? `chat|${k.id}|${k.p}` : k.t === 'ask' ? `ask|${k.id}|${k.crew}` : k.t === 'day' ? `day|${k.day}` : k.t === 'bill' ? `bill|${k.crew}` : k.t === 'page' ? `page|${k.client || k.job || k.crew}` : `${k.t}|${k.id}`)
/** his chat was opened by the press itself: whatever sends the rest of it (the email) asks here, once, and doesn't open it again */
const opened = new Set<string>()
export const wasOpened = (k: OwnMark): boolean => opened.delete(keyOf(k))
/** one window for all of them, however many there are to send */
export function askOwn(list: OwnMsg[]) {
  if (!list.length) return
  popGone()
  const s = S(), top = s.modals[s.modals.length - 1]
  if (top?.t === 'ownwa') s.swap({ t: 'ownwa', list: [...(top.list as OwnMsg[]), ...list] }); else s.open({ t: 'ownwa', list })
}
/** he opened it: whoever it's to has it, from him. quiet: what sends the rest of it says it all in one line */
function put(m: OwnMsg, texted?: boolean, quiet?: boolean) {
  const k = m.mark
  if (!k) return
  S().commit((s: Store) => {
    if (k.t === 'job') { const e = (s.diary[k.jobId] || []).find((x) => x.id === k.entry); if (e) e.shared = { to: Array.from(new Set([...(e.shared?.to || []), m.name])), day: TODAY, time: clockNow() } }
    else if (k.t === 'chat') { const t = s.chat.find((x) => x.id === k.id)?.to?.find((x) => x.p === k.p); if (t) { t.mine = new Date().toISOString(); delete t.why; delete t.own } }
    else if (k.t === 'ask') { const o = s.asks.find((x) => x.id === k.id)?.list.find((x) => x.crew === k.crew); if (o) delete o.missed }
    else if (k.t === 'bill') s.rules.billAsked = { ...(s.rules.billAsked || {}), [k.crew]: new Date().toISOString() }
    else if (k.t === 'page' && k.crew) s.rules.pageSent = { ...(s.rules.pageSent || {}), [k.crew]: new Date().toISOString() }
    else if (k.t === 'page') { const was = k.client ? s.clients[k.client] : s.jobs[k.job || '']; if (was) was.linked = { to: m.name, at: new Date().toISOString() } }
    else if (k.t === 'day') sentDay(s, k.day, k.ids, m.name, [texted ? 'text' : 'WhatsApp'])
    else {
      const p = s.ipos.find((x) => x.id === k.id), c = k.t === 'check' ? p?.check : undefined
      if (!p || (k.t === 'check' && !c)) return
      const on = c || p
      on.by = Array.from(new Set([...(on.by || []).filter((x) => x !== 'WhatsApp'), texted ? 'text' : 'WhatsApp']))
      delete on.missed; delete on.own
      on.mine = new Date().toISOString()
      if (!quiet) p.log.push({ date: NOW, time: clockNow(), who: meOf(s.role), text: texted ? `Texted to ${m.name}` : `Sent to ${m.name} on WhatsApp` })
    }
  }, undefined, { undo: false })
}

/** opens his chat from a key (Enter in a chat, on a computer): the browser lets a page open one only right then */
export function goOwn(m: OwnMsg) { try { window.open(ownLink(m), '_blank', 'noopener,noreferrer') } catch { /* a blocked window */ } }

/** his message, made while the window is still being looked at: its page's link is asked for when it opens (key: what it's about; ''
 *  for nothing). Not here yet, or it can't be made: nothing, and the button goes the longer way */
export function useReady(key: string, make: () => Promise<OwnMsg | null | undefined>): OwnMsg | undefined {
  const [got, setGot] = React.useState<{ key: string; m: OwnMsg }>()
  React.useEffect(() => {
    if (!key) return
    let on = true
    void make().then((m) => { if (on && m) setGot({ key, m }) }).catch(() => undefined)
    return () => { on = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return key && got?.key === key ? got.m : undefined
}
/** a PO's message was made before it was sent: it's that PO that just went out, his, on that job */
function fits({ mark: k }: OwnMsg): boolean {
  if (k?.t !== 'po' && k?.t !== 'check') return true
  const p = S().ipos.find((x) => x.id === k.id)
  return !!p && (k.t === 'check' ? !!p.check && p.check.ok === undefined : p.status === 'Sent') && (!k.jobId || k.jobId === p.jobId) && (!k.crew || k.crew === p.crew)
}
/** what makes a link of the button that sends it: his chat opens, written. go: the rest of it (the PO is his, the email goes), then it's
 *  saved right away, before the phone is in the other app. alone: there's nothing else to it, only this */
export const linkTo = (msg: OwnMsg, go?: () => void, alone?: boolean) => ({
  href: ownLink(msg), target: '_blank', rel: 'noopener',
  onClick: (e: React.MouseEvent) => {
    e.stopPropagation()
    if (msg.mark && !alone) opened.add(keyOf(msg.mark))
    go?.()
    /* (not the one it was made for after all: it isn't opened, and the small window has the right one) */
    if (!fits(msg)) { e.preventDefault(); if (msg.mark) wasOpened(msg.mark); return }
    /* (the day's is put down once its page is there: features/sendday) */
    if (alone || msg.mark?.t !== 'day') put(msg, undefined, !alone)
    REAL.saveNow?.()
  },
})
/** the button that sends it: with his message ready it's that link */
export function SendButton({ msg, go, alone, variant = 'primary', icon, disabled, className, children, ...rest }: {
  msg?: OwnMsg; go: () => void; alone?: boolean; variant?: BtnVariant; icon?: React.ReactNode; disabled?: boolean; className?: string; children: React.ReactNode
} & { [k: `data-${string}`]: string | number | boolean | undefined }) {
  if (!msg || disabled) return <Button variant={variant} icon={icon} disabled={disabled} onClick={go} className={className} {...rest}>{children}</Button>
  return <a {...linkTo(msg, alone ? undefined : go, alone)} data-variant={variant} data-send-wa className={buttonClass(variant, className)} {...rest}>{icon}{children}</a>
}

export function OwnWaModal({ list, level }: { list: OwnMsg[]; level: number }) {
  const s = useStore()
  const [gone, setGone] = React.useState<number[]>([])
  const one = list.length === 1 ? list[0] : undefined, all = gone.length === list.length
  /* he's back from WhatsApp, and there's nothing left to send: it closes by itself */
  React.useEffect(() => {
    if (!all) return
    const back = () => { if (document.visibilityState === 'visible') s.close() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [all]) // eslint-disable-line react-hooks/exhaustive-deps
  const open = (i: number, texted?: boolean) => { put(list[i], texted); setGone((l) => (l.includes(i) ? l : [...l, i])) }
  const btn = 'inline-flex shrink-0 items-center justify-center rounded-full font-semibold transition-colors'
  return (
    <Modal level={level} size="sm" fit onClose={s.close} title={one ? `Send it to ${one.name}` : 'Send these on WhatsApp'} sub={one ? phoneShown(one.phone) : 'Each opens his own chat, with it written.'} bodyClass="px-6 pb-6 pt-3 max-sm:px-4" footerClass="px-6 max-sm:flex-wrap max-sm:px-4"
      footer={one ? <><Button onClick={() => { void copyText(one.text) }} className="max-sm:order-2 max-sm:flex-1" data-own-copy>Copy it</Button>{onPhone() && <a href={textLink(one)} onClick={() => open(0, true)} className={cn(btn, 'h-10 bg-wash-2 px-5 text-[0.9375rem] text-ink hover:bg-wash-3 max-sm:order-3 max-sm:h-12 max-sm:flex-1 max-sm:text-[1rem]')} data-own-text>Text it</a>}<a href={ownLink(one)} target="_blank" rel="noopener" onClick={() => open(0)} className={cn(btn, 'ml-auto h-10 min-w-[10rem] bg-[#1f8f53] px-5 text-[0.9375rem] text-white hover:bg-[#197a46] max-sm:order-1 max-sm:ml-0 max-sm:h-12 max-sm:basis-full max-sm:text-[1rem]')} data-own-open>Open WhatsApp</a></> : <Button className="ml-auto" variant={all ? 'primary' : 'secondary'} onClick={s.close}>{all ? 'Done' : 'Close'}</Button>}>
      {one ? (
        <div className="rounded-[1rem] bg-[#ece5da] p-4" data-own-message>
          <p className="m-0 max-w-[24rem] whitespace-pre-wrap break-words rounded-[0.875rem] rounded-tr-[0.25rem] bg-[#e2f6d5] px-3.5 py-2.5 text-[0.9375rem] leading-[1.45] text-ink">{one.text}</p>
          <p className="mb-0 mt-2.5 text-[0.9375rem] leading-snug text-ink-2">{gone.length ? 'It’s written in his chat. Press send there.' : 'WhatsApp opens with this written. Press send there.'}</p>
        </div>
      ) : (
        <div className="overflow-clip rounded-[0.875rem] border border-line bg-pure" data-own-list={list.length}>
          {list.map((m, i) => (
            <div key={`${m.phone}${i}`} className={cn('flex min-h-[3.5rem] items-center gap-3 px-4 py-2', i > 0 && 'border-t border-line-2')}>
              <span className="min-w-0 flex-1"><span className="block text-[1rem] font-medium leading-snug text-ink">{m.name}</span><span className="block text-[0.875rem] leading-snug text-muted">{phoneShown(m.phone)}</span></span>
              <a href={ownLink(m)} target="_blank" rel="noopener" onClick={() => open(i)} className={cn(btn, 'h-10 gap-1.5 px-4 text-[0.9375rem]', gone.includes(i) ? 'bg-wash-2 text-ink-2' : 'bg-[#1f8f53] text-white hover:bg-[#197a46]')} data-own-open={i}>{gone.includes(i) ? <><Check className="h-4 w-4" strokeWidth={2.6} />Opened</> : 'Open WhatsApp'}</a>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}
