/* Words sent on: WhatsApp open with the message ready (you pick the chat and send; its own link, official), and words
 * copied to paste anywhere. On their own here so any screen can use them without bringing a page along with them
 * (Dec 9: Settings → QuickBooks taking them from the GC's page changed the order the app's pieces start in) */
import { toast } from '@/tileos/lib/pop'

export const waLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
export function openWhatsApp(text: string) {
  try { window.open(waLink(text), '_blank', 'noopener,noreferrer') } catch { /* a blocked window: Copy is there */ }
}
/** (Dec 21) the person's own chat, the message ready (WhatsApp's own link). A US number without its 1 gets it. No
 *  number: WhatsApp asks which chat */
export const waLinkTo = (phone: string | undefined, text: string) => {
  const d = (phone || '').replace(/\D/g, '')
  const n = d.length === 10 ? '1' + d : d
  return n.length >= 11 ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : waLink(text)
}
export function openWhatsAppTo(phone: string | undefined, text: string) {
  /* (Dec 30) a computer: right into WhatsApp Web, without the "Continue to chat" page between */
  const n = (phone || '').replace(/\D/g, ''), web = !window.matchMedia('(pointer: coarse)').matches && n.length >= 10
  const url = web ? `https://web.whatsapp.com/send?phone=${n.length === 10 ? '1' + n : n}${text ? `&text=${encodeURIComponent(text)}` : ''}` : waLinkTo(phone, text)
  try { window.open(url, '_blank', 'noopener,noreferrer') } catch { /* a blocked window */ }
}
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it where you need it') } catch { toast('Couldn’t copy. Select it and copy') }
}
