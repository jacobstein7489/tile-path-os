/* (Dec 31, 16:57, Jacob, in a touch-up that came from a WhatsApp video: "would I be able to go here back to the message?") The message a to-do
 * or a touch-up was made from: whose, and a tap opens that chat right at it. On WhatsApp or by email. Nobody sees a chat he can't see */
import * as React from 'react'
import { create } from 'zustand'
import { useStore, meOf, type Store } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { maySee, phoneShown } from './wachat'
import { maySeeMail, whoSays, type Mail } from './mails'
import { whoByPhone } from './wain'

/** where the Inbox goes next: a chat (its own word there), and the message in it */
export const useGoTo = create<{ open?: string; msg?: string; n: number }>(() => ({ n: 0 }))
export type From = { name: string; on: 'WhatsApp' | 'email'; go: () => void }
export function cameFrom(s: Store, id: string): From | undefined {
  const me = meOf(s.role)
  const n = s.notices.find((x) => (x.wa?.made?.includes(id) && maySee(s, x, me)) || (x.mail?.made?.includes(id) && maySeeMail(s, x, me)))
  if (!n) return undefined
  const go = (open: string) => () => { useGoTo.setState((x) => ({ open, msg: n.id, n: x.n + 1 })); const st = useStore.getState(); st.closeAll(); st.go({ page: 'inbox' }) }
  if (n.wa) return { name: whoByPhone(s, n.wa.from, n.wa.name).name || phoneShown(n.wa.from), on: 'WhatsApp', go: go(`w${(n.wa.from || '').replace(/\D/g, '').slice(-10) || n.wa.from}`) }
  return { name: whoSays(s, n as Mail), on: 'email', go: go(`m${n.mail!.th}`) }
}
/** what a to-do says about itself, without the words of the message it came from ("Sam on WhatsApp: “…”"): the message is one tap away */
export const withoutQuote = (x = '') => x.replace(/(^|\s*·\s*)[^·“]{1,60} on WhatsApp: “[\s\S]*$/, '').trim()
/** "From Sam on WhatsApp", and a tap goes there */
export function CameFrom({ id, className }: { id: string; className?: string }) {
  const s = useStore(), f = cameFrom(s, id)
  if (!f) return null
  return <button type="button" onClick={(e) => { e.stopPropagation(); f.go() }} className={cn('min-w-0 break-words rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-brand-300', className)} data-came-from={f.on}>From {f.name} {f.on === 'email' ? 'by email' : 'on WhatsApp'}. <span className="whitespace-nowrap font-semibold text-brand-700">See the message</span></button>
}
