/* (Dec 22, Jacob: "Can we connect WhatsApp already?") Settings → Connections: WhatsApp. What's left to do to connect the
 * company's WhatsApp number (through Telnyx), the address to paste in Telnyx (its secret code in it — the admin only),
 * and whether the keys are in. Numbered, the way the screens are: Telnyx's own words for its menus. */
import * as React from 'react'
import { Check, Copy, MessageCircle } from 'lucide-react'
import { Button, CardHeader, IconCircle } from '@/tileos/components/ui/core'
import { Card } from '@/tileos/components/ui/page'
import { REAL } from '@/tileos/lib/save'
import { toast } from '@/tileos/lib/pop'

export function WhatsAppCard() {
  const [st, setSt] = React.useState<{ ok: true; url: string; key: boolean; signed: boolean } | { ok: false; why: string } | null>(null)
  React.useEffect(() => { if (REAL.waSetup) void REAL.waSetup().then(setSt).catch((e) => setSt({ ok: false, why: e?.message || 'Couldn’t check' })) }, [])
  const copy = async (url: string) => { try { await navigator.clipboard.writeText(url) } catch { /* no clipboard */ } toast('Copied. Paste it in Telnyx') }
  const keys = st && st.ok ? st.key : false
  return (
    <Card pad={false} data-wa-card>
      <CardHeader icon={<IconCircle tone="ok" size={34}><MessageCircle className="h-4 w-4" /></IconCircle>} title="WhatsApp"
        sub="Messages to the company’s WhatsApp number land in the Inbox. The AI makes the to-dos they ask for, and a voice note becomes words." />
      <div className="border-t border-line-2 px-6 py-4 text-[0.9375rem] leading-relaxed text-ink-2 max-sm:px-4">
        {!REAL.cloud ? <p className="text-muted">In the real app (signed in), this is where WhatsApp is connected.</p> : (
          <ol className="flex list-decimal flex-col gap-3 pl-5" data-wa-steps>
            <li>In the Telnyx portal, open <b>Messaging</b>, then <b>WhatsApp</b>, then <b>Getting Started</b>. Tap <b>Connect WhatsApp Business</b> and follow Meta’s steps. To keep the number on the phone’s WhatsApp Business app too, pick <b>Coexistence</b>. Meta’s approval usually takes a day or two.</li>
            <li>In Telnyx, under <b>Messaging</b>, then <b>WhatsApp</b>, pick your business account and paste this address as its webhook URL. Save.
              {st && st.ok ? (
                <div className="mt-2 flex min-w-0 items-center gap-2">
                  <input readOnly value={st.url} aria-label="The webhook address" onFocus={(e) => e.target.select()} className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-pure px-3 text-[0.8125rem] text-ink-2 outline-none" data-wa-url />
                  <Button size="sm" icon={<Copy />} onClick={() => copy(st.url)}>Copy</Button>
                </div>
              ) : <div className="mt-1 text-[0.875rem] text-muted">{st ? st.why : 'Getting the address'}</div>}
            </li>
            <li>In Telnyx, make an API key. Then in Lovable, ask: <b>“Add a secret named TELNYX_API_KEY.”</b> Paste the key when it asks.
              <span className={keys ? 'ml-2 inline-flex items-center gap-1 font-semibold text-ok-700' : 'ml-2 text-muted'} data-wa-key={keys ? '1' : '0'}>{keys ? <><Check className="h-4 w-4" />In</> : 'Not in yet'}</span>
            </li>
            <li>Send a WhatsApp message to the number. It shows in the Inbox in a few seconds.</li>
          </ol>
        )}
      </div>
    </Card>
  )
}
