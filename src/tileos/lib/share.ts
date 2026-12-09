/* Words sent on: WhatsApp open with the message ready (you pick the chat and send; its own link, official), and words
 * copied to paste anywhere. On their own here so any screen can use them without bringing a page along with them
 * (Dec 9: Settings → QuickBooks taking them from the GC's page changed the order the app's pieces start in) */
import { toast } from '@/tileos/lib/pop'

export const waLink = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`
export function openWhatsApp(text: string) {
  try { window.open(waLink(text), '_blank', 'noopener,noreferrer') } catch { /* a blocked window: Copy is there */ }
}
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); toast('Copied. Paste it where you need it') } catch { toast('Couldn’t copy. Select it and copy') }
}
